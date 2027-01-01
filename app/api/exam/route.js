import { createClient } from '@supabase/supabase-js';
import { getAuthedUser } from '../../lib/auth-server';
import master from '../../lib/physical-exam/master.json';
import { EXAM_CLASS, SYSTEM_BY_ID } from '../../lib/physical-exam/tiers';

const EXAMS = new Map(master.exams.map(e => [e.id, e]));
const REGION_NAME = new Map(master.regions.map(r => [r.id, r.name.replace('腹部9区：', '')]));
const SIDE_LABEL = { R: '右', L: '左', BOTH: '両側', N: '' };
const siteOf = row => {
  const place = (row.region_id && REGION_NAME.get(row.region_id)) || EXAMS.get(row.exam_id)?.opName || '';
  const side = SIDE_LABEL[row.finding_side] || '';
  return place.startsWith(side) ? place : `${side}${place}`;
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 測定系の手技：異常の登録がなければ来院時バイタルを添えて返す
const VITAL_EXAMS = new Set([
  'EX_TEMPERATURE', 'EX_RR', 'EX_SPO2', 'EX_PULSE',
  'EX_BP_PALP', 'EX_BP_AUSC', 'EX_BP_AUTO', 'EX_GCS', 'EX_JCS',
]);
// 共通行動（所見のない手技）
const ACTION_EXAMS = new Set([
  'EX_IDENTITY', 'EX_CONSENT', 'EX_HAND_HYGIENE', 'EX_PRIVACY', 'EX_SAFETY',
  'EX_PAIN_CHECK', 'EX_CHAPERONE', 'EX_CLEANUP', 'EX_FINISH',
]);

export async function POST(req) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  // ログイン済み、または有効なお試しトークンが必要（診察はAIを使わないので回数は消費しない）
  const user = await getAuthedUser(req);
  if (!user) {
    const trialToken = req.headers.get('x-trial-token') || '';
    if (!UUID_RE.test(trialToken)) {
      return Response.json({ error: 'ログインまたはお試しモードの開始が必要です' }, { status: 401 });
    }
    const { data: session } = await supabase
      .from('trial_sessions')
      .select('id')
      .eq('id', trialToken)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    if (!session) {
      return Response.json({ error: 'お試しモードの有効期限が切れました。新規登録してご利用ください。' }, { status: 401 });
    }
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'リクエストの形式が正しくありません' }, { status: 400 });
  }
  const { caseId, examId, side, regionId, system, review, obtainedIds } = body || {};
  if (!UUID_RE.test(caseId || '')) {
    return Response.json({ error: '症例の指定が正しくありません' }, { status: 400 });
  }

  // ===== 振り返り：鍵となる所見と、とれたかどうか =====
  if (review) {
    const got = new Set(Array.isArray(obtainedIds) ? obtainedIds.filter(x => UUID_RE.test(x || '')) : []);
    const { data: keys, error: keyErr } = await supabase
      .from('case_exam_findings')
      .select('id, exam_id, finding_side, region_id, finding_text')
      .eq('case_id', caseId)
      .eq('is_key', true)
      .eq('status', 'positive')
      .eq('review_status', 'approved');
    if (keyErr) {
      console.error('exam review error:', keyErr);
      return Response.json({ error: '所見の取得に失敗しました' }, { status: 500 });
    }
    const items = (keys || []).filter(r => EXAMS.has(r.exam_id)).map(r => {
      const cls = EXAM_CLASS.get(r.exam_id);
      return {
        text: r.finding_text,
        exam: EXAMS.get(r.exam_id).name,
        site: siteOf(r),
        tier: cls.tier,
        how: cls.tier === 'basic'
          ? `「${SYSTEM_BY_ID.get(cls.sys)?.label}」の基本診察`
          : `特殊手技「${EXAMS.get(r.exam_id).name}」`,
        obtained: got.has(r.id),
      };
    });
    return Response.json({ total: items.length, obtained: items.filter(i => i.obtained).length, items });
  }

  // ===== 系統ごとの基本診察（視診・触診・打診・聴診・測定をまとめて実施） =====
  if (system) {
    const sys = SYSTEM_BY_ID.get(system);
    if (!sys) return Response.json({ error: '系統の指定が正しくありません' }, { status: 400 });
    const ids = master.exams.filter(e => {
      const c = EXAM_CLASS.get(e.id);
      return c.sys === system && c.tier === 'basic';
    }).map(e => e.id);
    const { data: rows, error } = await supabase
      .from('case_exam_findings')
      .select('id, exam_id, finding_side, region_id, status, finding_text, patient_reaction')
      .eq('case_id', caseId)
      .in('exam_id', ids)
      .eq('review_status', 'approved')
      .neq('status', 'unmapped');
    if (error) {
      console.error('exam lookup error:', error);
      return Response.json({ error: '所見の取得に失敗しました' }, { status: 500 });
    }
    const order = new Map(ids.map((id, i) => [id, i]));
    // 同じ手技・同じ文面の行（部位別に登録されたもの）は1つにまとめる
    const merged = new Map();
    for (const r of (rows || []).sort((a, b) => order.get(a.exam_id) - order.get(b.exam_id))) {
      const k = `${r.exam_id}|${r.finding_side}|${r.finding_text}`;
      if (merged.has(k)) { merged.get(k).ids.push(r.id); continue; }
      merged.set(k, {
        id: r.id,
        ids: [r.id],
        exam: EXAMS.get(r.exam_id).name,
        site: siteOf(r),
        status: r.status,
        text: r.finding_text,
        reaction: r.patient_reaction || null,
      });
    }
    const findings = [...merged.values()];
    let vitals = null;
    if (system === 'general') {
      const { data: c } = await supabase.from('cases').select('vital_signs').eq('id', caseId).maybeSingle();
      vitals = c?.vital_signs || null;
    }
    return Response.json({
      status: findings.length > 0 ? 'positive' : 'normal',
      findings,
      vitals,
      covered: ids.length,
    });
  }

  const exam = EXAMS.get(examId);
  if (!exam) {
    return Response.json({ error: '手技の指定が正しくありません' }, { status: 400 });
  }
  const reqSide = ['R', 'L', 'BOTH'].includes(side) ? side : 'N';
  const reqRegion = /^REG_\d{3}$/.test(regionId || '') ? regionId : null;

  if (ACTION_EXAMS.has(examId)) {
    return Response.json({ status: 'done', findings: [{ text: '実施しました。', reaction: null }] });
  }

  const { data: rows, error } = await supabase
    .from('case_exam_findings')
    .select('id, finding_side, region_id, status, finding_text, patient_reaction')
    .eq('case_id', caseId)
    .eq('exam_id', examId)
    .eq('review_status', 'approved')
    .neq('status', 'unmapped');
  if (error) {
    console.error('exam lookup error:', error);
    return Response.json({ error: '所見の取得に失敗しました' }, { status: 500 });
  }

  // 禁忌・評価不能は部位や左右に関係なく優先して返す
  const blocked = (rows || []).filter(r => r.status === 'contraindicated' || r.status === 'unable');
  if (blocked.length > 0) {
    const r = blocked[0];
    return Response.json({
      status: r.status,
      findings: [{ text: r.finding_text, reaction: r.patient_reaction || null }],
    });
  }

  // 選んだ左右・局在に当てはまる異常所見だけを返す
  const matched = (rows || []).filter(r => {
    const sideOk = reqSide === 'N' || reqSide === 'BOTH' || r.finding_side === 'N' || r.finding_side === 'BOTH' || r.finding_side === reqSide;
    const regionOk = !reqRegion || !r.region_id || r.region_id === reqRegion;
    return sideOk && regionOk;
  });
  if (matched.length > 0) {
    return Response.json({
      status: 'positive',
      findings: matched.map(r => ({ id: r.id, text: r.finding_text, reaction: r.patient_reaction || null })),
    });
  }

  if (VITAL_EXAMS.has(examId)) {
    const { data: c } = await supabase.from('cases').select('vital_signs').eq('id', caseId).maybeSingle();
    const vitals = c?.vital_signs ? `（来院時：${c.vital_signs}）` : '';
    return Response.json({ status: 'normal', findings: [{ text: `明らかな異常を認めない。${vitals}`, reaction: null }] });
  }
  return Response.json({ status: 'normal', findings: [{ text: '明らかな異常を認めない。', reaction: null }] });
}
