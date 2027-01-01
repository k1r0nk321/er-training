import { createClient } from '@supabase/supabase-js';
import { getAuthedUser } from '../../lib/auth-server';
import master from '../../lib/physical-exam/master.json';

const EXAMS = new Map(master.exams.map(e => [e.id, e]));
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
  const { caseId, examId, side, regionId } = body || {};
  const exam = EXAMS.get(examId);
  if (!UUID_RE.test(caseId || '') || !exam) {
    return Response.json({ error: '症例または手技の指定が正しくありません' }, { status: 400 });
  }
  const reqSide = ['R', 'L', 'BOTH'].includes(side) ? side : 'N';
  const reqRegion = /^REG_\d{3}$/.test(regionId || '') ? regionId : null;

  if (ACTION_EXAMS.has(examId)) {
    return Response.json({ status: 'done', findings: [{ text: '実施しました。', reaction: null }] });
  }

  const { data: rows, error } = await supabase
    .from('case_exam_findings')
    .select('finding_side, region_id, status, finding_text, patient_reaction')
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
      findings: matched.map(r => ({ text: r.finding_text, reaction: r.patient_reaction || null })),
    });
  }

  if (VITAL_EXAMS.has(examId)) {
    const { data: c } = await supabase.from('cases').select('vital_signs').eq('id', caseId).maybeSingle();
    const vitals = c?.vital_signs ? `（来院時：${c.vital_signs}）` : '';
    return Response.json({ status: 'normal', findings: [{ text: `明らかな異常を認めない。${vitals}`, reaction: null }] });
  }
  return Response.json({ status: 'normal', findings: [{ text: '明らかな異常を認めない。', reaction: null }] });
}
