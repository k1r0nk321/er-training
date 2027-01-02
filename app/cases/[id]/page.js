'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { authedFetch } from '../../lib/authed-fetch';
import { EXAM_LIST } from '../../lib/test-list';
import { QUICK_QUESTIONS, QUICK_KEY_BY_TEXT, QUICK_LABEL_BY_KEY } from '../../lib/quick-questions';
import PhysicalExamPanel from './PhysicalExamPanel';
// フェーズ定義
// 'info' → 'interview'（問診＋鑑別診断） → 'workup' → 'diagnosis' → 'result'
// 検査リスト定義
const EXAM_CATEGORIES = ['血液', '生理', '画像', 'CT', 'MRI'];
// AIが検査結果を生成するときのプロカルシトニン（PCT）の値の決め方（指導医の指定による）
const PCT_RULE = `- 【プロカルシトニン（PCT）の値の決め方（厳守）】症例に設定済みの検査所見にPCTの値があればそれを使う。なければ診断に応じて次の範囲で生成する
  - 非感染性疾患（アナフィラキシー・熱中症・心血管疾患・中毒・外傷・内分泌疾患など）：0.3 ng/mL以下（基準範囲内）。0.3を上回る値にしない
  - ウイルス性疾患、敗血症・菌血症を伴わない肺炎、単純性膀胱炎などの局所感染：ほとんど上昇しない。基準範囲内〜0.5 ng/mL未満
  - 細菌による敗血症・菌血症をきたしている疾患：0.5 ng/mL以上
  - 閉塞性腎盂腎炎・化膿性胆管炎など敗血症をきたしやすい疾患：10 ng/mL以上。重症例では100 ng/mL以上もありうる`;
// 問診・診察の記録1件を、AIへ渡すテキスト1行にする
const EXAM_STATUS_LABEL = { positive: '異常所見あり', normal: '異常なし', unable: '評価不能', contraindicated: '禁忌', done: '実施' };
function recordLine(m) {
  if (m.role === 'exam') {
    const findings = (m.findings || []).map(f => f.text).join(' ');
    return `研修医の診察［${m.examName}／${m.site}／${m.pose}］：${findings}`;
  }
  return `${m.role === 'resident' ? '研修医' : '患者/家族'}：${m.text}`;
}
// 症例の文面から、身体図に使う患者像（成人男性・成人女性・小児）を決める
function patientFigure(c) {
  const text = `${c?.history || ''} ${c?.title || ''} ${c?.chief_complaint || ''}`;
  const age = text.match(/([0-9０-９]+)\s*歳/);
  const years = age ? Number(age[1].replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))) : null;
  if ((years !== null && years <= 12) || (years === null && /乳児|幼児|小児|男児|女児|[かヶケカ]月/.test(text))) return 'child';
  const f = text.search(/女性|女児|女子|妊婦|妊娠/), m = text.search(/男性|男児|男子/);
  return f >= 0 && (m < 0 || f < m) ? 'female' : 'male';
}
const INTERVIEW_GUIDE = '5〜6回';
// 鍵となる身体所見の配点（問診・診察25点のうち）
const KEY_FINDING_POINTS = 10;
// ===== アコーディオンコンポーネント =====
// ステップごとの配色（タブとアコーディオン・パネルで統一）
const STEP_THEME = {
  gray:   { head: 'bg-gray-50 hover:bg-gray-100', text: 'text-gray-600', border: 'border-gray-200' },
  blue:   { head: 'bg-blue-50 hover:bg-blue-100', text: 'text-blue-700', border: 'border-blue-200' },
  purple: { head: 'bg-purple-50 hover:bg-purple-100', text: 'text-purple-700', border: 'border-purple-200' },
  indigo: { head: 'bg-indigo-50 hover:bg-indigo-100', text: 'text-indigo-700', border: 'border-indigo-200' },
};
function InfoAccordion({ title, children, defaultOpen = false, color = 'gray' }) {
  const [open, setOpen] = useState(defaultOpen);
  const t = STEP_THEME[color] || STEP_THEME.gray;
  return (
    <div className={`border ${t.border} rounded-xl overflow-hidden`}>
      <button
        onClick={() => setOpen(o => !o)}
        className={`w-full flex items-center justify-between px-4 py-3 ${t.head} transition text-left`}
      >
        <span className={`text-sm font-bold ${t.text}`}>{title}</span>
        <span className={`${t.text} opacity-60 text-xs transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
      </button>
      {open && (
        <div className="px-4 py-3 bg-white">
          {children}
        </div>
      )}
    </div>
  );
}
export default function CaseDetailPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const params = useParams();
  const caseId = params.id;
  const [caseData, setCaseData] = useState(null);
  const [loadingCase, setLoadingCase] = useState(true);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('info');
  // ===== 問診チャット =====
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [roomMode, setRoomMode] = useState('interview'); // 'interview'（問診）| 'exam'（診察）
  const [chatLoading, setChatLoading] = useState(false);
  const [interviewCoaching, setInterviewCoaching] = useState('');
  const [showCoaching, setShowCoaching] = useState(false);
  const [coachingLoading, setCoachingLoading] = useState(false);
  // ===== ヒント機能 =====
  const [interviewHint, setInterviewHint] = useState('');
  const [interviewHintLoading, setInterviewHintLoading] = useState(false);
  const [showInterviewHint, setShowInterviewHint] = useState(false);
  const [differentialHint, setDifferentialHint] = useState('');
  const [differentialHintLoading, setDifferentialHintLoading] = useState(false);
  const [showDifferentialHint, setShowDifferentialHint] = useState(false);
  const chatBottomRef = useRef(null);
  const chatRoomRef = useRef(null); // 「問診・診察ルーム」ヘッダーを含む親要素
  const step2TopRef = useRef(null);
  // ===== Step3指導医コメント =====
  const [workupCoaching, setWorkupCoaching] = useState('');
  const [workupCoachingLoading, setWorkupCoachingLoading] = useState(false);
  const [showWorkupCoaching, setShowWorkupCoaching] = useState(false);
  // ===== 採点用スナップショット（指導コメント取得前の情報を保存） =====
  const [scoreSnapshot, setScoreSnapshot] = useState(null);
  // ===== 鑑別診断 =====
  const [differentials, setDifferentials] = useState(['', '', '', '', '']);
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [analysisDone, setAnalysisDone] = useState(false);
  // ===== 精査計画 =====
  const [selectedExams, setSelectedExams] = useState({});
  const [otherExam, setOtherExam] = useState('');
  const [examResults, setExamResults] = useState({});
  const [examLoading, setExamLoading] = useState(false);
  const [examDone, setExamDone] = useState(false);
  const [otherExamResult, setOtherExamResult] = useState('');
  // ===== 最終診断 =====
  const [finalDiagnosis, setFinalDiagnosis] = useState('');
  // ===== 採点 =====
  const [scoreResult, setScoreResult] = useState(null);
  const [scoringLoading, setScoringLoading] = useState(false);
  // ===== 前回成績 =====
  const [prevResults, setPrevResults] = useState([]);
  useEffect(() => {
    const trial = sessionStorage.getItem('trial_mode') === 'true';
    if (user) sessionStorage.removeItem('trial_mode');
    if (!loading && !user && !trial) router.push('/');
  }, [user, loading, router]);
  useEffect(() => {
    const trial = sessionStorage.getItem('trial_mode') === 'true';
    if (user && caseId) {
      fetchCase();
      fetchPrevResults();
    }
    if (!user && trial && caseId) {
      fetchCase();
    }
  }, [user, caseId]);
  useEffect(() => {
    if (messages.length === 0) return;
    // 送信時・AI返答時とも「問診・診察ルーム」を画面最上部に固定表示する。
    // 最新メッセージへの追従はチャット枠内のスクロールのみで行い、ウィンドウは下へ動かさない。
    setTimeout(() => {
      chatRoomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const box = chatBottomRef.current?.parentElement;
      if (box) box.scrollTop = box.scrollHeight;
    }, 50);
  }, [messages]);
  const fetchCase = async () => {
    setLoadingCase(true);
    const { data, error } = await supabase
      .from('cases')
      .select('*')
      .eq('id', caseId)
      .single();
    if (error || !data) setError('症例が見つかりません');
    else setCaseData(data);
    setLoadingCase(false);
  };
  const fetchPrevResults = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('results')
      .select('*')
      .eq('user_id', user.id)
      .eq('case_id', caseId)
      .order('created_at', { ascending: false })
      .limit(3);
    if (data) setPrevResults(data);
  };
  // ===== 基本の問診（定型質問）の登録済みの答え：症例ごとに1回だけ取得する =====
  const quickAnswersRef = useRef(null);
  const loadQuickAnswers = async () => {
    if (quickAnswersRef.current?.caseId === caseId) return quickAnswersRef.current.answers;
    let answers = {};
    try {
      const res = await authedFetch('/api/interview', { caseId });
      const data = await res.json();
      if (res.ok && data.answers) answers = data.answers;
      else return {}; // 失敗時は保存せず、次回に取り直す
    } catch {
      return {};
    }
    quickAnswersRef.current = { caseId, answers };
    return answers;
  };
  // ===== 問診送信 =====
  const handleSendMessage = async () => {
    if (!inputText.trim() || chatLoading) return;
    const userMsg = inputText.trim();
    setInputText('');
    const newMessages = [...messages, { role: 'resident', text: userMsg }];
    setMessages(newMessages);
    setChatLoading(true);
    const quickAnswers = await loadQuickAnswers();
    // 定型質問だけの送信で、答えがすべて登録済みなら、AIを使わずに返す
    const lines = userMsg.split('\n').map(l => l.trim()).filter(Boolean);
    const keys = lines.map(l => QUICK_KEY_BY_TEXT.get(l));
    if (keys.every(k => k && quickAnswers[k])) {
      setMessages(prev => [...prev, { role: 'patient', text: keys.map(k => quickAnswers[k]).join('\n') }]);
      setChatLoading(false);
      return;
    }
    const quickBlock = Object.keys(quickAnswers).length > 0
      ? `【基本の問診への答え（登録済み）。該当する質問にはこの内容で答え、ほかの質問への返答もこれと矛盾させないこと。聞かれていない項目を自分から話さないこと】
${Object.entries(quickAnswers).map(([k, v]) => `${QUICK_LABEL_BY_KEY.get(k) || k}：${v}`).join('\n')}
`
      : '';
    const conversationHistory = newMessages.map(recordLine).join('\n');
    const prompt = `あなたは救急ERに搬送された患者（または家族）の役を演じています。
【症例情報（演じる際の根拠。研修医には見せない）】
症例タイトル：${caseData.title}
主訴：${caseData.chief_complaint || ''}
現病歴：${caseData.history || ''}
正解の診断：${caseData.answer_diagnosis || ''}
${quickBlock}【ルール】
- 患者または家族として自然に返答（医学用語は使わず一般的な言葉で）
-【診察の依頼への応答（最重要）】身体診察の所見は、画面の「🩺 診察」から研修医が自分で診察して得る仕組みである。研修医が触診・聴診・打診・視診・バイタル測定などの身体診察を文章で指示・質問した場合（例：「腹部を触診します」「呼吸音はどうですか」「Murphy徴候を確認します」）は、所見や結果を一切答えず、「（診察の所見は『🩺 診察』に切り替えて、部位と手技を選んで確認してください）」とだけ返す。自覚症状（どこが痛いか、どんな痛みか等）を尋ねる問診には患者として答えてよい
- 【これまでの問診の流れ】に「研修医の診察［…］」の行がある場合、それは研修医がすでに行った診察とその所見である。患者としてその診察を受けたものとして、矛盾しないように返答する
- 質問が1つなら1〜3文で簡潔に返答する。複数の質問がまとめて送られてきた場合は、聞かれた質問すべてに順番に、それぞれ1〜2文で答える（答え漏らさない。聞かれていないことは自分から話さない）
- 絶対に診断名を自分から言わない
- 検査結果（採血・心電図・画像・培養など）に関する質問には「検査をしてみないとわかりません」と答える。検査結果は次のStep3で提示されるため、このStep2では回答しない
- 治療法・薬剤・診断基準に関する質問も「先生にお任せします」と答える
【これまでの問診の流れ】
${conversationHistory}
研修医の最新の質問/指示に対して患者/家族として返答してください：`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'interview' });
      const data = await response.json();
      setMessages(prev => [...prev, { role: 'patient', text: data.text || data.content || '（回答を取得できませんでした）' }]);
    } catch {
      setMessages(prev => [...prev, { role: 'patient', text: '（通信エラーが発生しました）' }]);
    }
    setChatLoading(false);
  };
  // ===== 指導コメント =====
  const handleGetCoaching = async () => {
    if (messages.length === 0) { alert('まず問診または診察を行ってください'); return; }
    setCoachingLoading(true);
    setShowCoaching(true);
    setInterviewCoaching('');
    const conversationHistory = messages.map(recordLine).join('\n');
    const prompt = `救急・ER専門の指導医として、研修医の問診を評価してください。
【症例】タイトル：${caseData.title}、正解：${caseData.answer_diagnosis || ''}
【問診記録】
${conversationHistory}
以下を200字以内でコメント（採点なし）：
1. 問診で取れている重要な情報
2. まだ聞けていない重要な点（もしあれば）
※検査・処置・診断についてのアドバイスや次のステップの提案は一切しないこと。`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'interview_coaching' });
      const data = await response.json();
      setInterviewCoaching(data.text || data.content || '');
    } catch {
      setInterviewCoaching('コメントの取得に失敗しました。');
    }
    setCoachingLoading(false);
  };
  // ===== 登録済みのヒント・Teaching Point を取得（なければ null。AIは使わない） =====
  const fetchGuide = async (kind) => {
    try {
      const res = await authedFetch('/api/guide', { caseId, kind });
      const data = await res.json();
      return res.ok && data.text ? data.text : null;
    } catch {
      return null;
    }
  };
  // ===== 問診ヒント =====
  const handleGetInterviewHint = async () => {
    setInterviewHintLoading(true);
    setShowInterviewHint(true);
    setInterviewHint('');
    const registeredHint = await fetchGuide('interview_hint');
    if (registeredHint) {
      setInterviewHint(registeredHint);
      setInterviewHintLoading(false);
      return;
    }
    const prompt = `救急・ER専門の指導医として、研修医がこれから問診・身体診察を行う際のヒントを提供してください。
【症例】タイトル：${caseData.title}
主訴：${caseData.chief_complaint || ''}
バイタルサイン：${caseData.vital_signs || ''}
【指示】
- 診断名は絶対に言わないこと
- 「この症例でまず確認すべき問診のポイント」を3点以内で簡潔に示す
- 身体診察で確認すべき点があれば1点だけ追加する
- 100字以内でコンパクトに
- 具体的な検査・治療には触れないこと`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'interview_hint' });
      const data = await response.json();
      setInterviewHint(data.text || data.content || '');
    } catch {
      setInterviewHint('ヒントの取得に失敗しました。');
    }
    setInterviewHintLoading(false);
  };
  // ===== 鑑別診断ヒント =====
  const handleGetDifferentialHint = async () => {
    setDifferentialHintLoading(true);
    setShowDifferentialHint(true);
    setDifferentialHint('');
    const registeredHint = await fetchGuide('differential_hint');
    if (registeredHint) {
      setDifferentialHint(registeredHint);
      setDifferentialHintLoading(false);
      return;
    }
    const prompt = `救急・ER専門の指導医として、研修医が鑑別診断を考える際のヒントを提供してください。
【症例】タイトル：${caseData.title}
主訴：${caseData.chief_complaint || ''}
バイタルサイン：${caseData.vital_signs || ''}
現病歴：${caseData.history || ''}
【指示】
- 疾患名・診断名は絶対に言わないこと（感染性心内膜炎・心筋梗塞・肺塞栓などの具体的な疾患名は一切禁止）
- 検査・治療・処置に関するヒントは一切含めないこと
- 「この症例で意識すべき鑑別の視点」を2〜3点、臨床的な思考の切り口（症状の組み合わせ・リスク因子・病態の方向性）のみで示すこと
- 例：「発熱＋心雑音の組み合わせが示す病態の方向性」「抜歯後に生じた症状が示唆する感染経路の考え方」のように、思考の視点を示すに留める
- 「must not miss」の観点は臓器カテゴリ・病態カテゴリのみで表現すること（例：「循環器系の緊急性」「神経系への波及」）
- 100字以内でコンパクトに`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'differential_hint' });
      const data = await response.json();
      setDifferentialHint(data.text || data.content || '');
    } catch {
      setDifferentialHint('ヒントの取得に失敗しました。');
    }
    setDifferentialHintLoading(false);
  };
  // ===== 検査を選択 =====
  const toggleExam = (examId) => {
    setSelectedExams(prev => ({ ...prev, [examId]: !prev[examId] }));
    setExamDone(false);
  };
  const selectedExamIds = Object.entries(selectedExams).filter(([, v]) => v).map(([k]) => k);
  const selectedExamLabels = EXAM_LIST.filter(e => selectedExams[e.id]).map(e => e.label);
  // ===== 検査を実施してAI結果生成（追加分のみ生成） =====
  const handleRunExams = async () => {
    const examsToRun = [...selectedExamLabels];
    if (otherExam.trim()) examsToRun.push(`その他：${otherExam}`);
    if (examsToRun.length === 0) { alert('検査を1つ以上選択してください'); return; }
    // 既に結果が取得済みの検査を除外（新規追加分のみAIに問い合わせる）
    const newExamsToRun = examsToRun.filter(e => !examResults[e]);
    if (newExamsToRun.length === 0) {
      setExamDone(true);
      return;
    }
    setExamLoading(true);
    setOtherExamResult('');
    // 選択式の検査は、登録済みの結果があればAIを使わずに表示する
    let registered = {};
    const ids = newExamsToRun.map(label => EXAM_LIST.find(e => e.label === label)?.id).filter(Boolean);
    if (ids.length > 0) {
      try {
        const res = await authedFetch('/api/tests', { caseId, testIds: ids });
        const data = await res.json();
        if (res.ok && data.results) {
          registered = Object.fromEntries(Object.entries(data.results)
            .map(([id, text]) => [EXAM_LIST.find(e => e.id === id)?.label, text]).filter(([label]) => label));
        }
      } catch (e) {
        console.warn('登録済みの検査結果の取得に失敗:', e);
      }
    }
    const knownResults = { ...examResults, ...registered };
    const aiExams = newExamsToRun.filter(e => !registered[e]);
    const finish = results => {
      setExamResults(results);
      setExamDone(true);
      // ===== 採点用スナップショットを保存 =====
      setScoreSnapshot({
        differentials: [...differentials],
        messages: [...messages],
        examLabels: [...selectedExamLabels, otherExam ? otherExam : null].filter(Boolean),
        examResults: results,
      });
    };
    if (aiExams.length === 0) {
      finish(knownResults);
      setExamLoading(false);
      return;
    }
    const prompt = `あなたは救急ERの指導医です。以下の症例に対して、研修医が選択した検査の結果を生成してください。
【症例】
タイトル：${caseData.title}
主訴：${caseData.chief_complaint || ''}
現病歴：${caseData.history || ''}
バイタル：${caseData.vital_signs || ''}
正解の診断：${caseData.answer_diagnosis || ''}
症例に設定済みの検査所見：${caseData.initial_labs || '（なし）'}
【研修医が選択した検査】
${aiExams.map((e, i) => `${i + 1}. ${e}`).join('\n')}
以下のルール：
- 症例の診断（${caseData.answer_diagnosis}）に関連する検査は、その疾患に特徴的な所見・数値を生成する
- 症例と直接関係のない検査は「異常なし」と返す
- 症例に設定済みの検査所見がある場合はそれを優先する
- 一般採血（WBC・RBC・Hb・Plt・CRP・肝機能・腎機能・電解質・血糖・凝固検査など）は全て鑑別診断情報と関係なく通常通り提示する
- 研修医の現時点の鑑別診断：${differentials.filter(d => d.trim()).join('、') || '（未入力）'}
- 特殊検査（自己抗体・腫瘍マーカー・ホルモン・遺伝子検査・特殊染色など）は、研修医の鑑別診断に関連する項目のみ提示し、無関係な項目は結果に含めず「鑑別に応じて追加検討」と記載する
- 鑑別診断が未入力の場合は採血結果は一般採血結果のみ生成する
- 【重要：整合性の確保】すでに生成済みの検査結果がある場合は、その数値・所見と矛盾しない結果を生成すること。例えばHbが10.0 g/dLと生成済みなら新たな検査でもHbは同じ値にする
【すでに生成済みの検査結果（これらと矛盾しない結果を生成すること）】
${Object.keys(knownResults).length > 0
  ? Object.entries(knownResults).map(([k, v]) => `${k}：${v}`).join('\n')
  : '（なし）'}
${PCT_RULE}
- 検査結果は数値・所見のみを記載する（解釈・指導コメント・「示唆する」などの解釈的な表現は一切含めない）
- 例：「Hb 7.2 g/dL、WBC 12,400/μL、PLT 18.4万/μL」のような純粋なデータのみ
- 血液検査結果は項目を横並びにして一覧表示すること。例：
  WBC 8500 /μL　RBC 450万/μL　Hb 13.5 g/dL　Ht 40%　Plt 20万/μL　WBC分類：Neut 65%　Lymph 28%　Mono 5%
  TP 7.0 g/dL　Alb 4.0 g/dL　T-Bil 0.8 mg/dL　AST 25 U/L　ALT 20 U/L　γ-GTP 30 U/L
  BUN 15 mg/dL　Cr 0.8 mg/dL　Na 140 mEq/L　K 4.0 mEq/L　Cl 104 mEq/L
  BS 100 mg/dL　CRP 0.5 mg/dL
- 各項目は「項目名 数値 単位」の形式で半角スペースで区切り、同カテゴリをまとめて1行に並べる
- 箇条書き（・や-）は使わない
以下のJSON形式のみで返答（マークダウン記号・コードブロック不要）：
{
  "results": {
    "検査名1": "数値・所見のみ（改行なし・1行で）",
    "検査名2": "数値・所見のみ（改行なし・1行で）"
  }
}
注意：値の中に改行・ダブルクォート・バックスラッシュを含めないこと。血液ガスは「pH 7.32、PaO2 58mmHg、PaCO2 52mmHg、HCO3 24mEq/L、BE -2」のように1行で記載すること。`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'tests' });
      const data = await response.json();
      const raw = (data.text || data.content || '').replace(/```json|```/g, '').trim();
      let parsed = { results: {} };
      try {
        parsed = JSON.parse(raw);
      } catch {
        const firstExam = aiExams[0] || '検査結果';
        parsed = { results: { [firstExam]: raw.substring(0, 500) } };
      }
      // 既存の結果・登録済みの結果とマージ（追加分のみ上書き）
      finish({ ...knownResults, ...(parsed.results || {}) });
    } catch (e) {
      // 登録済みの結果は表示したままにする
      if (Object.keys(registered).length > 0) setExamResults(knownResults);
      alert('検査結果の取得に失敗しました。もう一度お試しください。');
    }
    setExamLoading(false);
  };
  // ===== Step3 指導医コメント =====
  const handleWorkupCoaching = async () => {
    setWorkupCoachingLoading(true);
    setShowWorkupCoaching(true);
    setWorkupCoaching('');
    const examSummary = selectedExamLabels.join('、') + (otherExam ? `、${otherExam}` : '');
    const resultSummary = Object.entries(examResults)
      .map(([k, v]) => `${k}：${v}`)
      .join('\n');
    const prompt = `救急・ERの指導医として、研修医の検査選択と結果解釈の段階に対してコメントしてください。
【症例】タイトル：${caseData.title}、正解：${caseData.answer_diagnosis || ''}
【研修医が選択した検査】
${examSummary || '（なし）'}
【検査結果】
${resultSummary || '（なし）'}
200字以内でコメント（採点なし）：
1. 検査選択の妥当性（良い点）
2. 選択しておくべきだった検査（もしあれば）
※次に何をすべきか・診断名・治療方針についてのアドバイスは一切しないこと。`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'workup_coaching' });
      const data = await response.json();
      setWorkupCoaching(data.text || data.content || '');
    } catch {
      setWorkupCoaching('コメントの取得に失敗しました。');
    }
    setWorkupCoachingLoading(false);
  };
  // ===== 鑑別AIフィードバック =====
  const handleAnalyzeDifferentials = async () => {
    if (differentials.filter(d => d.trim()).length === 0) { alert('鑑別診断を1つ以上入力してください'); return; }
    setAiAnalysis('');
    setAnalysisDone(false);
    const prompt = `救急・ERの指導医として、研修医の鑑別診断を評価してください。
【症例】主訴：${caseData.chief_complaint || ''}、バイタル：${caseData.vital_signs || ''}
【研修医の鑑別診断】
${differentials.filter(d => d.trim()).map((d, i) => `${i + 1}. ${d}`).join('\n')}
150字以内で教育的フィードバック（採点なし）：
- 挙げられた鑑別の妥当性（良い点）
- 見落としていると思われる重要な鑑別（もしあれば1〜2つ）
※次のステップで何をすべきかのアドバイスや、検査・処置の提案は一切しないこと。`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'differential_feedback' });
      const data = await response.json();
      setAiAnalysis(data.text || data.content || '');
      setAnalysisDone(true);
    } catch {
      setAiAnalysis('フィードバックの取得に失敗しました。');
      setAnalysisDone(true);
    }
  };
  // ===== 最終採点 =====
  const handleFinalScore = async () => {
    if (!finalDiagnosis.trim()) { alert('最終診断を入力してください'); return; }
    setScoringLoading(true);
    const snap = scoreSnapshot || {
      differentials,
      messages,
      examLabels: selectedExamLabels,
      examResults,
    };
    const interviewRecord = snap.messages.length > 0
      ? snap.messages.map(recordLine).join('\n')
      : '（問診なし）';
    const examRecord = snap.examLabels.length > 0
      ? snap.examLabels.map(label => `${label}：${snap.examResults[label] || '（結果あり）'}`).join('\n')
      : '（精査なし）';
    // 鍵となる身体所見をとれたか（とれた所見のIDをサーバーで照合する）
    let keyReview = null;
    try {
      const obtainedIds = snap.messages.filter(m => m.role === 'exam')
        .flatMap(m => (m.findings || []).flatMap(f => f.ids || (f.id ? [f.id] : [])));
      const res = await authedFetch('/api/exam', { caseId, review: true, obtainedIds });
      const data = await res.json();
      if (res.ok && !data.error && data.total > 0) keyReview = data;
    } catch (e) {
      console.warn('鍵所見の照合に失敗:', e);
    }
    const keyPoints = keyReview ? Math.round(KEY_FINDING_POINTS * keyReview.obtained / keyReview.total) : 0;
    const interviewMax = keyReview ? 25 - KEY_FINDING_POINTS : 25;
    const keyBlock = keyReview ? `【鍵となる身体所見の取得状況】
この症例で研修医が必ずとるべき身体所見は${keyReview.total}個で、研修医は${keyReview.obtained}個を取得した。
取得できた所見：${keyReview.items.filter(i => i.obtained).map(i => `${i.exam}（${i.text}）`).join('／') || 'なし'}
取得できなかった所見：${keyReview.items.filter(i => !i.obtained).map(i => `${i.exam}（${i.text}）`).join('／') || 'なし'}
- この取得状況は別枠（${KEY_FINDING_POINTS}点満点）で機械的に採点済みである。そのため breakdown の interview は「問診の質と、診察の選び方の妥当性」だけを${interviewMax}点満点で採点し、${interviewMax}点を超える値にしないこと。score は breakdown の合計とすること
- 取得できなかった所見があれば、interview_feedback か improvement で、どの診察をすれば得られたかに触れること
` : '';
    // 解説（Teaching Point）は、症例に登録済みならそれを表示し、AIには書かせない
    const registeredTeaching = await fetchGuide('teaching_point');
    const teachingSpec = registeredTeaching
      ? ''
      : `【Teaching Point】\n本症例で研修医が理解できていなかった点・間違えた点を中心に、以下の3点を詳細に解説してください（各100〜150字）。なお、一般的でない医学略語を使う場合は必ず英語のフルスペルと日本語訳を括弧内に記載してください（例：DVT（Deep Vein Thrombosis：深部静脈血栓症））：\n①診断の核心：この疾患を診断するうえで最も重要な思考プロセスや見落としがちな点\n②検査・問診の要点：適切な問診・検査選択のポイントと、研修医が不足していた観点\n③臨床的知識：治療方針・診断基準・類似疾患との鑑別など、この症例で知っておくべき実践的知識`;
    const prompt = `救急・ERの指導医として研修医の症例対応を100点満点で採点してください。
【重要な採点方針】
- 評価対象は「問診・身体診察・検査選択・鑑別診断・最終診断」の過程のみです
- 治療方針・治療薬・診断基準（スコアリングシステム等）への言及は採点対象外です
${registeredTeaching ? '' : '- 治療や診断基準については、採点後のteaching_pointで「知識として」補足してください\n'}- 減点は問診・検査選択・鑑別・最終診断の質にのみ基づいてください
${registeredTeaching ? '- teaching_point（解説）は別途用意済みである。teaching_point には空文字を返し、解説を書かないこと\n' : ''}- 【検査選択（workup）の評価】診断と鑑別に必要な検査を過不足なく選べているかで評価する。必要な検査が抜けている場合だけでなく、診断・鑑別に寄与しない検査を多数選んでいる場合（網羅的にすべて選ぶなど）も、過剰な検査として workup を減点し、workup_feedback でどの検査が不要だったかに触れること
- 【ステップ境界の厳守（最重要）】各判断は「そのステップまでに得られた情報のみ」で妥当性を評価すること。後のステップで判明した情報を根拠に前段の判断を批判・減点してはならない。具体的には、Step1の判断はStep1情報のみで、Step2の問診・鑑別はStep1＋Step2情報のみで評価する。Step3の検査結果（採血・心電図・画像・心エコー・造影CT・培養など）を用いてStep2までの鑑別診断や問診を評価・批判することは絶対に禁止する。検査結果を使ってよいのは最終診断(final_diagnosis)の評価のみである
- 【Step1提示情報は確認済みとして扱う】Step1（症例確認フェーズ）で研修医に提示された情報（主訴・現病歴・既往歴・バイタルサイン・背景情報）は、研修医がすでに確認済みとして扱うこと。Step2の問診でこれらを再確認しなかったことを減点してはならない。Step2では「Step1で得られなかった追加情報」を引き出す質問・診察を評価する
【鑑別診断の評価方針（最重要）】
- 鑑別診断の評価は「Step1の症例情報（バイタル・主訴・現病歴・初期検査）とStep2の問診・診察」の情報のみに基づいて行うこと
- 検査結果（Step3で選択した採血・心電図・画像など）は鑑別診断の評価に一切使用しないこと
- 例：心電図でVTが確認されても、その情報は鑑別診断の評価に使ってはならない。Step1・Step2の情報から鑑別診断としてVT・不整脈を挙げていれば適切と評価する
- 鑑別診断の順位（第何位か）も、Step1・Step2時点の情報から見て妥当かどうかで判断する。検査結果判明後の視点で「なぜ第一位にしなかったか」と批判してはならない
- 最終診断と鑑別診断の一致度を論評する際も、検査前の時点での思考過程として評価すること
- 【文面への適用】この方針は breakdown の点数だけでなく、comment・improvement・good_points・interview_feedback など全ての出力文にも適用する。いかなるフィードバック文でも、検査結果を引き合いに鑑別診断や問診を否定・批判してはならない
- 禁止例：「心エコーでTRPG正常であり肺高血圧症の根拠不十分」「心電図でVTが確認されたのに鑑別に挙げていない」のように、Step3の検査所見を根拠に鑑別を評価する記述は一切書かない。鑑別の妥当性はStep1・Step2の症状・身体所見・初期検査のみから論じること
【症例】タイトル：${caseData.title}、正解の診断：${caseData.answer_diagnosis || ''}
採点基準：${caseData.scoring_criteria || '総合的に判断'}
【研修医の問診・診察記録（Step2）。「研修医の診察［手技／部位／体位］：所見」の行は、研修医が自分で選んで実施した身体診察とその結果】
${interviewRecord}
${keyBlock}【選択した検査】
${examRecord}
【鑑別診断】
${snap.differentials.filter(d => d.trim()).map((d, i) => `${i + 1}. ${d}`).join('\n') || '（未入力）'}
【最終診断】
${finalDiagnosis}
以下のJSON形式のみで返答（マークダウン記号不要）：
{
  "score": 85,
  "passed": true,
  "breakdown": {
    "interview": ${interviewMax},
    "workup": 25,
    "differential": 25,
    "final_diagnosis": 25
  },
  "comment": "全体フィードバック200字以内（診断過程のみ評価・治療への言及は不要。Step3の検査結果を根拠に鑑別診断や問診を批判しないこと）",
  "interview_feedback": "問診の質1〜2文。Step1で已に提示された情報（主訴・現病歴・既往歴・バイタルサイン・背景情報）はすでに確認済みとして扱い、Step2で再確認しなかったことは減点しないこと。評価は、Step2で新たに引き出した情報（症状の詳細・伴同症状・誰による冒文かどうか・綺当・再現履歴・身体診察所見等）に對して行うこと。またStep2で聞かれなかった重要情報があれば指摘する",
  "workup_feedback": "検査選択の適切さ1〜2文",
  "good_points": "よかった点1〜2文",
  "improvement": "診断過程における改善点1〜2文（Step2までの情報のみに基づく。検査結果を根拠に鑑別が不十分だったと述べる批判は禁止）",
  "teaching_point": "${teachingSpec}"
}`;
    try {
      const response = await authedFetch('/api/score', { prompt, kind: 'scoring' });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || `採点に失敗しました（status ${response.status}）`);
      }
      const text = (data.text || data.content || '').replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(text);
      if (keyReview && parsed.breakdown) {
        // 問診・診察 = AIの採点（上限あり）＋ 鍵となる身体所見の点
        const b = parsed.breakdown;
        b.interview = Math.min(interviewMax, Math.max(0, Number(b.interview) || 0)) + keyPoints;
        parsed.score = ['interview', 'workup', 'differential', 'final_diagnosis']
          .reduce((sum, k) => sum + (Number(b[k]) || 0), 0);
        parsed.key_findings = { ...keyReview, points: keyPoints, max: KEY_FINDING_POINTS };
      }
      if (registeredTeaching) parsed.teaching_point = registeredTeaching;
      parsed.passed = (parsed.score >= 80);
      setScoreResult(parsed);
      setPhase('result');
      window.scrollTo({ top: 0, behavior: 'instant' });
      const isTrial = sessionStorage.getItem('trial_mode') === 'true';
      if (!isTrial && user) {
        await supabase.from('results').insert({
          user_id: user.id,
          case_id: caseId,
          differentials: snap.differentials.filter(d => d.trim()),
          workup_plan: snap.examLabels.join('、'),
          final_diagnosis: finalDiagnosis,
          score: parsed.score,
          passed: parsed.passed,
          feedback: parsed,
          created_at: new Date().toISOString(),
        });
        fetchPrevResults();
      }
    } catch (err) {
      console.error('採点エラー:', err);
      alert(err?.message || '採点に失敗しました。もう一度お試しください。');
    }
    setScoringLoading(false);
  };
  const validDifferentials = differentials.filter(d => d.trim());
  const updateDifferential = (idx, val) => {
    const newList = [...differentials];
    newList[idx] = val;
    setDifferentials(newList);
  };
  const getDifficultyColor = (d) => ({
    easy: 'bg-green-100 text-green-700',
    medium: 'bg-yellow-100 text-yellow-700',
    hard: 'bg-red-100 text-red-700',
  }[d] || 'bg-gray-100 text-gray-600');
  const getDifficultyLabel = (d) => ({ easy: '易', medium: '中', hard: '難' }[d] || '中');
  const phaseLabels = ['Step1 救急隊情報', 'Step2 来院時現症', 'Step3 検査・最終診断'];
  const phaseColors = ['blue', 'purple', 'indigo'];
  const phaseActiveCls = { blue: 'bg-blue-600 text-white', purple: 'bg-purple-600 text-white', indigo: 'bg-indigo-600 text-white' };
  const phaseOrder = ['info', 'interview', 'workup'];
  const currentIdx = phaseOrder.indexOf(phase);
  const resetAll = () => {
    setPhase('info');
    setMessages([]);
    setDifferentials(['', '', '', '', '']);
    setSelectedExams({});
    setOtherExam('');
    setExamResults({});
    setExamDone(false);
    setFinalDiagnosis('');
    setAiAnalysis('');
    setAnalysisDone(false);
    setScoreResult(null);
    setInterviewCoaching('');
    setShowCoaching(false);
    setWorkupCoaching('');
    setShowWorkupCoaching(false);
    setScoreSnapshot(null);
  };
  if (loading || loadingCase) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-gray-500">症例を読み込んでいます...</p>
        </div>
      </div>
    );
  }
  if (error || !caseData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-4xl mb-3">⚠️</p>
          <p className="text-gray-600">{error || '症例が見つかりません'}</p>
          <button onClick={() => router.push('/cases')} className="mt-4 text-blue-600 underline">症例一覧へ</button>
        </div>
      </div>
    );
  }
  // ===== 結果画面 =====
  if (phase === 'result' && scoreResult) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white shadow-sm sticky top-0 z-10">
          <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
            <button onClick={() => router.push('/cases')} className="text-blue-600 text-sm">← 症例一覧</button>
            <h1 className="text-lg font-bold text-gray-800">採点結果</h1>
            <div></div>
          </div>
        </header>
        <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
          {/* スコアカード */}
          <div className={`rounded-2xl p-6 text-center shadow-lg ${scoreResult.passed ? 'bg-blue-600' : 'bg-gray-500'} text-white`}>
            <div className="text-6xl font-black mb-1">{scoreResult.score}</div>
            <div className="text-xl font-bold mb-2">点</div>
            <div className={`inline-block px-4 py-1 rounded-full text-sm font-bold ${scoreResult.passed ? 'bg-white text-blue-600' : 'bg-white text-gray-600'}`}>
              {scoreResult.passed ? '✅ 合格（80点以上）' : '❌ 不合格（再挑戦推奨）'}
            </div>
            {sessionStorage.getItem('trial_mode') === 'true' && (
              <p className="text-xs text-white/70 mt-2">※ お試しモードのため成績は保存されません</p>
            )}
          </div>
          {/* 内訳 */}
          {scoreResult.breakdown && (
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="font-bold text-gray-700 mb-3">採点内訳</h3>
              <div className="space-y-2">
                {[
                  { label: '問診・診察', key: 'interview', max: 25 },
                  { label: '鑑別診断', key: 'differential', max: 25 },
                  { label: '精査・検査', key: 'workup', max: 25 },
                  { label: '最終診断', key: 'final_diagnosis', max: 25 },
                ].map(item => (
                  <div key={item.key} className="flex items-center gap-3">
                    <span className="text-sm text-gray-600 w-28">{item.label}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-3">
                      <div className="bg-blue-500 h-3 rounded-full transition-all" style={{ width: `${(scoreResult.breakdown[item.key] / item.max) * 100}%` }}></div>
                    </div>
                    <span className="text-sm font-bold text-gray-700 w-16 text-right">{scoreResult.breakdown[item.key]} / {item.max}点</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* 鍵となる身体所見の振り返り */}
          {scoreResult.key_findings && (
            <div className="bg-white rounded-xl shadow-sm p-4">
              <div className="flex items-baseline justify-between mb-1">
                <h3 className="font-bold text-gray-700">🩺 鍵となる身体所見</h3>
                <span className="text-sm font-bold text-teal-700">{scoreResult.key_findings.obtained} / {scoreResult.key_findings.total}個（{scoreResult.key_findings.points} / {scoreResult.key_findings.max}点）</span>
              </div>
              <p className="text-xs text-gray-500 mb-2">この症例で必ずとりたい所見です。点数は「問診・診察」に含まれています。</p>
              <ul className="space-y-2">
                {scoreResult.key_findings.items.map((it, i) => (
                  <li key={i} className={`rounded-lg border px-3 py-2 ${it.obtained ? 'border-teal-200 bg-teal-50' : 'border-amber-200 bg-amber-50'}`}>
                    <p className="text-sm text-gray-800">
                      <span className={`font-bold mr-1 ${it.obtained ? 'text-teal-700' : 'text-amber-700'}`}>{it.obtained ? '✓ とれた' : '✗ とれなかった'}</span>
                      {it.text}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {it.exam}（{it.site}）{!it.obtained && <span className="font-bold text-amber-800">　→ {it.how}でとれます</span>}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* AIフィードバック */}
          <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
            <h3 className="font-bold text-gray-700">AIフィードバック</h3>
            {scoreResult.comment && <div className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{scoreResult.comment}</div>}
            {scoreResult.interview_feedback && (
              <div><span className="text-xs font-bold text-purple-600">🗣️ 問診について</span>
                <p className="text-sm text-gray-700 mt-1">{scoreResult.interview_feedback}</p></div>
            )}
            {scoreResult.workup_feedback && (
              <div><span className="text-xs font-bold text-indigo-600">🔬 検査選択について</span>
                <p className="text-sm text-gray-700 mt-1">{scoreResult.workup_feedback}</p></div>
            )}
            {scoreResult.good_points && (
              <div><span className="text-xs font-bold text-green-600">✓ 良かった点</span>
                <p className="text-sm text-gray-700 mt-1">{scoreResult.good_points}</p></div>
            )}
            {scoreResult.improvement && (
              <div><span className="text-xs font-bold text-orange-500">△ 改善点</span>
                <p className="text-sm text-gray-700 mt-1">{scoreResult.improvement}</p></div>
            )}
            {scoreResult.teaching_point && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <span className="text-xs font-bold text-blue-600">📌 Teaching Point</span>
                <div className="mt-2 space-y-3">
                  {scoreResult.teaching_point.includes('①') ? (
                    scoreResult.teaching_point.split(/(?=①|②|③)/).filter(s => s.trim()).map((section, i) => (
                      <p key={i} className="text-sm text-blue-800 leading-relaxed">{section.trim()}</p>
                    ))
                  ) : (
                    <p className="text-sm text-blue-800 leading-relaxed font-medium">{scoreResult.teaching_point}</p>
                  )}
                </div>
              </div>
            )}
          </div>
          {/* 選択した検査と結果 */}
          {Object.keys(examResults).length > 0 && (
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="font-bold text-gray-700 mb-2">実施した検査と結果</h3>
              <div className="divide-y divide-gray-100">
                {Object.entries(examResults).map(([exam, result]) => (
                  <div key={exam} className="py-2">
                    <p className="text-xs font-bold text-indigo-600">{exam}</p>
                    <p className="text-xs text-gray-900 font-mono mt-0.5 whitespace-pre-wrap">{result}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-3 pb-6">
            <button onClick={resetAll} className="flex-1 border border-blue-600 text-blue-600 py-3 rounded-xl font-bold text-sm hover:bg-blue-50 transition">🔄 再挑戦</button>
            <button onClick={() => { window.location.href = '/cases'; }} className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-blue-700 transition">📋 症例一覧へ</button>
          </div>
        </div>
      </div>
    );
  }
  // ===== メイン画面 =====
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => { window.location.href = '/cases'; }} className="text-blue-600 text-sm">← 一覧へ</button>
          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${getDifficultyColor(caseData.difficulty)}`}>
            {getDifficultyLabel(caseData.difficulty)}
          </span>
        </div>
      </header>
      {/* プログレスバー */}
      <div className="bg-white border-b">
        <div className="max-w-2xl mx-auto px-4 py-2">
          <div className="flex items-center gap-1">
            {phaseLabels.map((label, i) => {
              const isActive = i === currentIdx;
              const isDone = i < currentIdx;
              return (
                <div key={i} className="flex items-center gap-1 flex-1">
                  <div className={`w-full text-center text-xs py-1 rounded font-medium transition ${isActive ? phaseActiveCls[phaseColors[i]] : isDone ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                    {isDone ? '✓ ' : ''}{label}
                  </div>
                  {i < 2 && <span className="text-gray-300 text-xs">›</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
        <div>
          <h1 className="text-xl font-black text-gray-900">{caseData.title}</h1>
          {caseData.category && <span className="text-xs text-gray-400">{caseData.category}</span>}
        </div>
        {/* ===== Step1：症例確認 ===== */}
        {phase === 'info' && (
          <>
            {caseData.vital_signs && (
              <div className="bg-red-50 border border-red-100 rounded-xl p-4">
                <h3 className="font-bold text-red-700 text-sm mb-2">🚨 バイタルサイン（救急隊より）</h3>
                <p className="text-sm text-red-800 whitespace-pre-wrap">{caseData.vital_signs}</p>
              </div>
            )}
            {(caseData.chief_complaint || caseData.history) && (
              <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                {caseData.chief_complaint && (
                  <div><h3 className="font-bold text-gray-700 text-sm mb-1">主訴</h3>
                    <p className="text-sm text-gray-800">{caseData.chief_complaint}</p></div>
                )}
                {caseData.history && (
                  <div><h3 className="font-bold text-gray-700 text-sm mb-1">現病歴・既往歴・背景情報</h3>
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">{caseData.history}</p></div>
                )}
              </div>
            )}
            {prevResults.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-100 rounded-xl p-3">
                <p className="text-xs font-bold text-yellow-700 mb-1">📊 前回の成績</p>
                {prevResults.slice(0, 2).map(r => (
                  <p key={r.id} className="text-xs text-yellow-800">
                    {new Date(r.created_at).toLocaleDateString('ja-JP')} — {r.score}点 {r.score >= 80 ? '（合格）' : '（不合格）'}
                  </p>
                ))}
              </div>
            )}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <p className="text-sm text-blue-800 font-medium">🏥 来院前情報と第一印象から鑑別診断を考えてください。</p>
              <p className="text-xs text-blue-600 mt-1">次のステップで患者/家族にAIが代わり応答します。下の鑑別診断欄に現時点での考えを入力できます（任意）。</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-4">
              <h3 className="font-bold text-gray-700 text-sm mb-1">第一印象での鑑別診断</h3>
              <p className="text-xs text-gray-400 mb-3">未記入のまま次に進むこともできますが、採点対象です。</p>
              <div className="space-y-2">
                {differentials.map((d, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-400 w-5">{i + 1}</span>
                    <input type="text" value={d} onChange={e => updateDifferential(i, e.target.value)}
                      placeholder={i === 0 ? '最も可能性が高い診断名' : `鑑別診断 ${i + 1}`}
                      className="flex-1 border-2 border-blue-200 bg-blue-50 rounded-lg px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white placeholder-blue-300" />
                  </div>
                ))}
              </div>
            </div>
            <button onClick={() => setPhase('interview')} className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold text-base hover:bg-blue-700 transition">
              問診・診察を開始する →
            </button>
          </>
        )}
        {/* ===== Step2：問診・診察 ===== */}
        {phase === 'interview' && (
          <>
            <InfoAccordion title="📋 Step1：救急隊情報を確認する" defaultOpen={false} color="blue">
              {caseData.vital_signs && (
                <div className="mb-3">
                  <p className="text-xs font-bold text-red-600 mb-1">🚨 バイタルサイン</p>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{caseData.vital_signs}</p>
                </div>
              )}
              {caseData.chief_complaint && (
                <div className="mb-3">
                  <p className="text-xs font-bold text-gray-600 mb-1">主訴</p>
                  <p className="text-sm text-gray-800">{caseData.chief_complaint}</p>
                </div>
              )}
              {caseData.history && (
                <div className="mb-3">
                  <p className="text-xs font-bold text-gray-600 mb-1">現病歴・既往歴・背景情報</p>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{caseData.history}</p>
                </div>
              )}
              {validDifferentials.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-gray-600 mb-1">第一印象での鑑別診断</p>
                  {validDifferentials.map((d, i) => (
                    <p key={i} className="text-sm text-gray-800">{i + 1}. {d}</p>
                  ))}
                </div>
              )}
            </InfoAccordion>
            <div className="bg-purple-50 border border-purple-100 rounded-xl p-4">
              <h3 className="font-bold text-purple-700 mb-1">Step 2：問診・診察・鑑別診断</h3>
              <p className="text-xs text-purple-600">「💬 問診」では患者または家族にAIが役を演じて応答します。「🩺 診察」に切り替えると、①系統ごとの基本診察（視診・触診・打診・聴診）を1タップでまとめて行い、②疑う疾患に合わせた特殊手技を5つまで選んで行えます。問診と診察は何度でも行き来できます。終わったら、下の鑑別診断欄に現時点での診断を入力してください。</p>
            </div>
            {/* 問診ヒント */}
            <button
              onClick={handleGetInterviewHint}
              disabled={interviewHintLoading}
              className="w-full border border-yellow-400 text-yellow-700 bg-yellow-50 py-2.5 rounded-xl font-bold text-sm hover:bg-yellow-100 disabled:opacity-40 transition flex items-center justify-center gap-2"
            >
              {interviewHintLoading ? '🔍 ヒント取得中...' : '💡 問診・診察のヒントを見る'}
            </button>
            {showInterviewHint && interviewHint && (
              <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-4">
                <h4 className="font-bold text-yellow-700 text-sm mb-2">💡 問診・診察のヒント</h4>
                <p className="text-sm text-yellow-800 whitespace-pre-wrap">{interviewHint}</p>
              </div>
            )}
            <div ref={chatRoomRef} className="bg-white rounded-xl shadow-sm overflow-hidden scroll-mt-14">
              <div className="bg-gray-800 px-4 py-2 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-red-400"></div>
                <div className="w-2 h-2 rounded-full bg-yellow-400"></div>
                <div className="w-2 h-2 rounded-full bg-green-400"></div>
                <span className="text-xs text-gray-300 ml-2">問診・診察ルーム</span>
              </div>
              {messages.length > 0 && roomMode === 'interview' && (
              <div className="h-72 overflow-y-auto p-4 space-y-3 bg-gray-50">
                {messages.map((m, i) => m.role === 'exam' ? (
                  <div key={i} data-msg={i} className="flex justify-center">
                    <div className={`w-full px-3 py-2.5 rounded-xl text-sm border ${m.status === 'positive' ? 'bg-amber-50 border-amber-200' : m.status === 'contraindicated' || m.status === 'unable' ? 'bg-red-50 border-red-200' : 'bg-teal-50 border-teal-100'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <img src={`/exam-icons/${m.icon}.svg`} alt="" className="w-5 h-5" />
                        <span className="text-xs font-bold text-gray-700">診察：{m.examName}</span>
                        <span className="text-[11px] text-gray-400 ml-auto">{m.site}・{m.pose}</span>
                      </div>
                      {(m.status === 'contraindicated' || m.status === 'unable') && (
                        <p className="text-xs font-bold text-red-600 mb-0.5">{EXAM_STATUS_LABEL[m.status]}</p>
                      )}
                      {(m.findings || []).map((f, j) => (
                        <div key={j}>
                          <p className="text-gray-800">{f.text}</p>
                          {f.reaction && <p className="text-xs text-gray-500 mt-0.5">患者：「{f.reaction}」</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div key={i} data-msg={i} className={`flex ${m.role === 'resident' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xs px-4 py-2.5 rounded-2xl text-sm ${m.role === 'resident' ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-white text-gray-800 shadow-sm rounded-bl-sm border border-gray-100'}`}>
                      <div className={`text-xs mb-1 ${m.role === 'resident' ? 'text-blue-200' : 'text-gray-400'}`}>
                        {m.role === 'resident' ? '研修医（あなた）' : '患者/家族'}
                      </div>
                      <div className="whitespace-pre-wrap">{m.text}</div>
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-sm shadow-sm border border-gray-100">
                      <div className="flex gap-1">
                        {[0, 150, 300].map(delay => (
                          <div key={delay} className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: `${delay}ms` }}></div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef}></div>
              </div>
              )}
              <div className="flex border-t border-gray-200">
                {[['interview', '💬 問診'], ['exam', '🩺 診察']].map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setRoomMode(key)}
                    className={`flex-1 py-2.5 text-sm font-bold transition ${roomMode === key ? (key === 'exam' ? 'bg-teal-600 text-white' : 'bg-indigo-600 text-white') : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
              {roomMode === 'interview' ? (
              <div className="p-3 border-t border-gray-100 bg-white">
                <div className="flex items-baseline justify-between mb-1.5">
                  <p className="text-xs font-bold text-gray-700">💬 患者・家族への質問</p>
                  <p className="text-[11px] text-gray-500 flex-shrink-0 ml-2" aria-label="質問した回数">質問 {messages.filter(m => m.role === 'resident').length}回<span className="text-gray-400">（目安 {INTERVIEW_GUIDE}）</span></p>
                </div>
                <div className="flex gap-1 overflow-x-auto pb-1.5 mb-1" aria-label="定型質問">
                  {QUICK_QUESTIONS.map(([, label, text]) => {
                    const used = inputText.includes(text) || messages.some(m => m.role === 'resident' && m.text.includes(text));
                    return (
                      <button key={label} type="button" disabled={chatLoading || inputText.includes(text)}
                        onClick={() => setInputText(prev => (prev.trim() ? `${prev.trim()}\n${text}` : text))}
                        className={`flex-shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold disabled:opacity-60 ${used ? 'border-indigo-200 bg-indigo-50 text-indigo-400' : 'border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50'}`}>
                        {used ? '✓ ' : '＋'}{label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 items-end">
                  <textarea
                    value={inputText}
                    onChange={e => setInputText(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                    placeholder="質問を入力（上のボタンで定型質問を追加できます。複数まとめて送れます）"
                    rows={inputText.includes('\n') ? 4 : 2}
                    className="flex-1 border-2 border-indigo-300 bg-indigo-50 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white resize-none placeholder-gray-400"
                    disabled={chatLoading}
                  />
                  <button onClick={handleSendMessage} disabled={!inputText.trim() || chatLoading}
                    className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-40 transition flex-shrink-0">
                    送信 ▶
                  </button>
                </div>
                <p className="text-xs text-gray-400 mt-1">Enter で送信 / Shift+Enter で改行　・　複数の質問をまとめて送ると、まとめて答えます</p>
              </div>
              ) : (
                <PhysicalExamPanel
                  caseId={caseId}
                  figure={patientFigure(caseData)}
                  disabled={chatLoading}
                  results={messages.filter(m => m.role === 'exam')}
                  onResult={entry => setMessages(prev => [...prev, entry])}
                />
              )}
            </div>
            <button onClick={handleGetCoaching} disabled={coachingLoading || messages.length === 0}
              className="w-full border border-purple-400 text-purple-600 py-3 rounded-xl font-bold text-sm hover:bg-purple-50 disabled:opacity-40 transition">
              {coachingLoading ? '指導コメント取得中...' : '👨‍⚕️ 指導医からコメントをもらう（採点結果に影響なし）'}
            </button>
            {showCoaching && interviewCoaching && (
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                <h4 className="font-bold text-purple-700 text-sm mb-2">👨‍⚕️ 指導医からのコメント</h4>
                <p className="text-sm text-purple-800 whitespace-pre-wrap">{interviewCoaching}</p>
              </div>
            )}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
              <h3 className="font-bold text-blue-700 mb-1">現時点での鑑別診断</h3>
              <p className="text-xs text-blue-600">未記入のまま次に進むこともできますが、採点対象です。</p>
            </div>
            {/* 鑑別診断ヒント */}
            <button
              onClick={handleGetDifferentialHint}
              disabled={differentialHintLoading}
              className="w-full border border-yellow-400 text-yellow-700 bg-yellow-50 py-2.5 rounded-xl font-bold text-sm hover:bg-yellow-100 disabled:opacity-40 transition flex items-center justify-center gap-2"
            >
              {differentialHintLoading ? '🔍 ヒント取得中...' : '💡 鑑別診断のヒントを見る（ヒントを見た後の入力情報は採点対象外）'}
            </button>
            {showDifferentialHint && differentialHint && (
              <div className="bg-yellow-50 border border-yellow-300 rounded-xl p-4">
                <h4 className="font-bold text-yellow-700 text-sm mb-2">💡 鑑別診断のヒント</h4>
                <p className="text-sm text-yellow-800 whitespace-pre-wrap">{differentialHint}</p>
              </div>
            )}
            <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
              {differentials.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-sm font-bold text-gray-400 w-5">{i + 1}</span>
                  <input type="text" value={d} onChange={e => updateDifferential(i, e.target.value)}
                    placeholder={i === 0 ? '最も可能性が高い診断名' : `鑑別診断 ${i + 1}`}
                    className="flex-1 border-2 border-blue-200 bg-blue-50 rounded-lg px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white placeholder-blue-300" />
                </div>
              ))}
            </div>
            {!analysisDone && validDifferentials.length > 0 && (
              <button onClick={handleAnalyzeDifferentials}
                className="w-full border border-blue-400 text-blue-600 py-3 rounded-xl font-bold text-sm hover:bg-blue-50 transition">
                🤖 鑑別診断にAIフィードバックをもらう（任意）
              </button>
            )}
            {aiAnalysis && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
                <h4 className="font-bold text-indigo-700 text-sm mb-2">🤖 AIフィードバック</h4>
                <p className="text-sm text-indigo-800 whitespace-pre-wrap">{aiAnalysis}</p>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => setPhase('info')} className="flex-1 border border-gray-300 text-gray-600 py-3 rounded-xl font-bold text-sm hover:bg-gray-50 transition">← 戻る</button>
              <button onClick={() => setPhase('workup')} className="flex-grow bg-blue-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-blue-700 transition">
                精査・検査へ →
              </button>
            </div>
          </>
        )}
        {/* ===== Step3：精査・検査 ===== */}
        {phase === 'workup' && (
          <>
            <InfoAccordion title="📋 Step1：救急隊情報を確認する" defaultOpen={false} color="blue">
              {caseData.vital_signs && (
                <div className="mb-3">
                  <p className="text-xs font-bold text-red-600 mb-1">🚨 バイタルサイン</p>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{caseData.vital_signs}</p>
                </div>
              )}
              {caseData.chief_complaint && (
                <div className="mb-2">
                  <p className="text-xs font-bold text-gray-600 mb-1">主訴</p>
                  <p className="text-sm text-gray-800">{caseData.chief_complaint}</p>
                </div>
              )}
              {caseData.history && (
                <div>
                  <p className="text-xs font-bold text-gray-600 mb-1">現病歴・既往歴・背景情報</p>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{caseData.history}</p>
                </div>
              )}
            </InfoAccordion>
            <InfoAccordion title="🗣️ Step2：問診・診察の記録を確認する" defaultOpen={false} color="purple">
              {messages.length > 0 ? (
                <div className="space-y-2">
                  {messages.map((m, i) => (
                    m.role === 'exam' ? (
                    <div key={i} className="text-xs px-3 py-2 rounded-lg bg-teal-50 text-teal-900">
                      <span className="font-bold">診察［{m.examName}／{m.site}］：</span>{(m.findings || []).map(f => f.text).join(' ')}
                    </div>
                    ) : (
                    <div key={i} className={`text-xs px-3 py-2 rounded-lg ${m.role === 'resident' ? 'bg-blue-50 text-blue-800' : 'bg-gray-50 text-gray-700'}`}>
                      <span className="font-bold">{m.role === 'resident' ? '研修医' : '患者/家族'}：</span>{m.text}
                    </div>
                    )
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400">問診記録はありません</p>
              )}
              {validDifferentials.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs font-bold text-gray-600 mb-1">鑑別診断</p>
                  {validDifferentials.map((d, i) => (
                    <p key={i} className="text-sm text-gray-800">{i + 1}. {d}</p>
                  ))}
                </div>
              )}
            </InfoAccordion>
            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
              <h3 className="font-bold text-indigo-700 mb-1">Step 3：精査・検査 → 最終診断</h3>
              <p className="text-xs text-indigo-600">必要な検査を選択して「検査を実施する」を押すと結果を表示します。結果確認後に最終診断を入力してください。</p>
              <p className="text-xs font-bold text-indigo-800 mt-1.5">診断と鑑別に必要な検査を選ぶようにお願いします。過剰な検査は採点に影響します。</p>
              <p className="text-xs font-bold text-indigo-800 mt-1">診断確定に重要な特殊な検査は、自由コメント欄で指示してください。</p>
            </div>
            {validDifferentials.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm p-3">
                <p className="text-xs font-bold text-gray-400 mb-1">現時点の鑑別診断</p>
                <div className="flex flex-wrap gap-1">
                  {validDifferentials.map((d, i) => (
                    <span key={i} className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">{i+1}. {d}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="bg-white rounded-xl shadow-sm p-4">
              {EXAM_CATEGORIES.map(cat => (
                <div key={cat} className="mb-4">
                  <p className="text-xs font-bold text-gray-500 mb-2 pb-1 border-b border-gray-100">{cat}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {EXAM_LIST.filter(e => e.category === cat).map(exam => (
                      <button
                        key={exam.id}
                        onClick={() => toggleExam(exam.id)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition text-left ${
                          selectedExams[exam.id]
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'
                        }`}
                      >
                        <span className="flex-shrink-0 w-5 h-5 rounded border flex items-center justify-center text-xs">
                          {selectedExams[exam.id] ? '✓' : ''}
                        </span>
                        {exam.label}
                        {examResults[exam.label] && <span className="ml-auto text-xs opacity-60">✓済</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="mt-2">
                <p className="text-xs font-bold text-gray-500 mb-2 pb-1 border-b border-gray-100">その他（自由コメント欄）</p>
                <input
                  type="text"
                  value={otherExam}
                  onChange={e => { setOtherExam(e.target.value); setExamDone(false); }}
                  placeholder="自由コメント欄：特殊な検査（例：トロポニン、自己抗体）・コンサルト・処置を入力"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            </div>
            {(selectedExamIds.length > 0 || otherExam) && (
              <div className="bg-indigo-50 rounded-xl p-3">
                <p className="text-xs font-bold text-indigo-600 mb-1">選択中の検査（{selectedExamIds.length + (otherExam ? 1 : 0)}件）</p>
                <div className="flex flex-wrap gap-1">
                  {selectedExamLabels.map(label => (
                    <span key={label} className={`text-xs px-2 py-0.5 rounded-full ${examResults[label] ? 'bg-green-100 text-green-700' : 'bg-indigo-100 text-indigo-700'}`}>
                      {examResults[label] ? '✓ ' : ''}{label}
                    </span>
                  ))}
                  {otherExam && <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{otherExam}</span>}
                </div>
              </div>
            )}
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <button
                onClick={handleRunExams}
                disabled={examLoading || (selectedExamIds.length === 0 && !otherExam.trim())}
                className="w-full bg-indigo-600 text-white py-4 font-bold text-base hover:bg-indigo-700 disabled:opacity-40 transition flex items-center justify-center gap-2"
              >
                {examLoading ? (
                  <><div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>検査実施中...</>
                ) : '🔬 検査を実施する'}
              </button>
              {examLoading && (
                <div className="p-4 space-y-2">
                  {[...selectedExamLabels, otherExam].filter(l => l && !examResults[l]).map(label => (
                    <div key={label} className="flex items-center gap-3 py-2 border-b border-gray-100">
                      <div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                      <span className="text-sm text-gray-500">{label}　検査中...</span>
                    </div>
                  ))}
                </div>
              )}
              {Object.keys(examResults).length > 0 && (
                <div className="divide-y divide-gray-100">
                  {Object.entries(examResults).filter(([k]) => k !== '_key_finding').map(([exam, result]) => (
                    <div key={exam} className="px-4 py-3">
                      <p className="text-xs font-bold text-indigo-600 mb-1">{exam}</p>
                      <p className="text-sm text-gray-900 font-mono whitespace-pre-wrap leading-relaxed">{result}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {examDone && (
              <>
                <button
                  onClick={handleWorkupCoaching}
                  disabled={workupCoachingLoading}
                  className="w-full border border-purple-400 text-purple-600 py-3 rounded-xl font-bold text-sm hover:bg-purple-50 disabled:opacity-40 transition"
                >
                  {workupCoachingLoading ? '指導コメント取得中...' : '👨‍⚕️ 指導医からコメントをもらう（採点結果に影響なし）'}
                </button>
                {showWorkupCoaching && workupCoaching && (
                  <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                    <h4 className="font-bold text-purple-700 text-sm mb-2">👨‍⚕️ 指導医からのコメント</h4>
                    <p className="text-sm text-purple-800 whitespace-pre-wrap">{workupCoaching}</p>
                  </div>
                )}
                <div className="bg-green-50 border border-green-100 rounded-xl p-4">
                  <h3 className="font-bold text-green-700 mb-1">最終診断</h3>
                  <p className="text-xs text-green-600">検査結果を踏まえた最終的な診断名を入力してください</p>
                </div>
                <div className="bg-white rounded-xl shadow-sm p-4">
                  <input
                    type="text"
                    value={finalDiagnosis}
                    onChange={e => setFinalDiagnosis(e.target.value)}
                    placeholder="診断名を入力してください"
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-base font-bold focus:outline-none focus:ring-2 focus:ring-green-300"
                  />
                </div>
              </>
            )}
            <div className="flex gap-3">
              <button onClick={() => setPhase('interview')} className="flex-1 border border-gray-300 text-gray-600 py-3 rounded-xl font-bold text-sm hover:bg-gray-50 transition">← 戻る</button>
              {examDone ? (
                <button
                  onClick={handleFinalScore}
                  disabled={!finalDiagnosis.trim() || scoringLoading}
                  className="flex-grow bg-green-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-green-700 disabled:opacity-40 transition flex items-center justify-center gap-2"
                >
                  {scoringLoading ? (
                    <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>採点中...</>
                  ) : '🎯 採点する'}
                </button>
              ) : (
                <div className="flex-grow bg-gray-100 text-gray-400 py-3 rounded-xl font-bold text-sm text-center">
                  検査を実施すると最終診断が入力できます
                </div>
              )}
            </div>
          </>
        )}
        <div className="h-4"></div>
      </div>
    </div>
  );
}
