import { createClient } from '@supabase/supabase-js';
import { getAuthedUser } from '../../lib/auth-server';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 症例に登録済みの「基本の問診（定型質問）」の答えを返す。AIは使わない。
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
  const { caseId } = body || {};
  if (!UUID_RE.test(caseId || '')) {
    return Response.json({ error: '症例の指定が正しくありません' }, { status: 400 });
  }

  const { data: rows, error } = await supabase
    .from('case_interview_answers')
    .select('question_key, answer_text')
    .eq('case_id', caseId)
    .eq('review_status', 'approved');
  if (error) {
    console.error('interview answers lookup error:', error);
    return Response.json({ error: '問診の答えの取得に失敗しました' }, { status: 500 });
  }
  return Response.json({ answers: Object.fromEntries((rows || []).map(r => [r.question_key, r.answer_text])) });
}
