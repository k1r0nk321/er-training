import { createClient } from '@supabase/supabase-js';
import { getAuthedUser } from '../../lib/auth-server';

import { EXAM_LIST } from '../../lib/test-list';

const VALID_IDS = new Set(EXAM_LIST.map(e => e.id));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 症例に登録済みの検査結果のうち、研修医が選んだ検査の分だけを返す。AIは使わない。
export async function POST(req) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  // ログイン済み、または有効なお試しトークンが必要（AIを使わないので回数は消費しない）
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
  const { caseId, testIds } = body || {};
  if (!UUID_RE.test(caseId || '')) {
    return Response.json({ error: '症例の指定が正しくありません' }, { status: 400 });
  }
  const ids = Array.isArray(testIds) ? testIds.filter(id => VALID_IDS.has(id)) : [];
  if (ids.length === 0) return Response.json({ results: {} });

  const { data: rows, error } = await supabase
    .from('case_test_results')
    .select('test_id, result_text')
    .eq('case_id', caseId)
    .in('test_id', ids)
    .eq('review_status', 'approved');
  if (error) {
    console.error('test results lookup error:', error);
    return Response.json({ error: '検査結果の取得に失敗しました' }, { status: 500 });
  }
  return Response.json({ results: Object.fromEntries((rows || []).map(r => [r.test_id, r.result_text])) });
}
