'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import examNames from '../lib/exam-names.json';
import { EXAM_CLASS, SYSTEM_BY_ID } from '../lib/physical-exam/tiers';
import { QUICK_QUESTIONS } from '../lib/quick-questions';
import { EXAM_LIST } from '../lib/test-list';

const ADMIN_EMAIL = 'nakamae@mub.biglobe.ne.jp';

const DIFFICULTY_OPTIONS = [
  { value: 'easy',   label: '易しい', desc: '医師国家試験合格レベル', color: 'bg-green-100 text-green-700' },
  { value: 'medium', label: '普通',   desc: '研修医2年目修了レベル', color: 'bg-yellow-100 text-yellow-700' },
  { value: 'hard',   label: '難しい', desc: '専門医レベル',           color: 'bg-red-100 text-red-700' },
];

const CASE_FIELDS = [
  { key: 'title',            label: 'タイトル',       type: 'input',    required: true },
  { key: 'chief_complaint',  label: '主訴',           type: 'input',    required: false },
  { key: 'history',          label: '現病歴',         type: 'textarea', required: false },
  { key: 'vital_signs',      label: 'バイタルサイン', type: 'textarea', required: false },
  { key: 'physical_exam',    label: '身体所見',       type: 'textarea', required: false },
  { key: 'initial_labs',     label: '初期検査所見',   type: 'textarea', required: false },
  { key: 'answer_diagnosis', label: '正解診断名',     type: 'input',    required: true },
  { key: 'scoring_criteria', label: '採点基準・補足', type: 'textarea', required: false },
  { key: 'category',         label: 'カテゴリ',       type: 'input',    required: false },
];

export default function AdminPage() {
  const { user, userProfile, loading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [cases, setCases] = useState([]);
  const [results, setResults] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [appUpdates, setAppUpdates] = useState([]);

  const [newUpdate, setNewUpdate] = useState({ title: '', body: '', category: '機能追加' });
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState(null);
  const [editUpdateData, setEditUpdateData] = useState({});

  const [loadingData, setLoadingData] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [findingStats, setFindingStats] = useState(null);
  const [findingExporting, setFindingExporting] = useState(false);
  const [answerExporting, setAnswerExporting] = useState(false);
  const [testExporting, setTestExporting] = useState(false);
  const [guideExporting, setGuideExporting] = useState(false);

  const [newAnnouncement, setNewAnnouncement] = useState({ title: '', body: '', important: false });
  const [postingAnnounce, setPostingAnnounce] = useState(false);

  const [showCaseForm, setShowCaseForm] = useState(false);
  const [newCase, setNewCase] = useState({
    title: '', chief_complaint: '', history: '', vital_signs: '',
    physical_exam: '', initial_labs: '', answer_diagnosis: '',
    scoring_criteria: '', difficulty: 'medium', category: '', case_number: '',
  });
  const [savingCase, setSavingCase] = useState(false);

  const [editingCase, setEditingCase] = useState(null);
  const [editCaseData, setEditCaseData] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editMessage, setEditMessage] = useState('');
  const [caseSearchText, setCaseSearchText] = useState('');

  const [updatingDifficulty, setUpdatingDifficulty] = useState({});
  const [diffMessage, setDiffMessage] = useState('');

  // ===== 2段階認証（管理者画面のみ） =====
  const [mfaStatus, setMfaStatus] = useState('checking'); // checking | need_enroll | need_challenge | verified
  const [mfaFactorId, setMfaFactorId] = useState(null);
  const [mfaQrCode, setMfaQrCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaError, setMfaError] = useState('');

  useEffect(() => {
    if (!loading) {
      if (!user) { router.push('/'); return; }
      if (user.email !== ADMIN_EMAIL) { router.push('/'); return; }
      checkMfaStatus();
    }
  }, [user, userProfile, loading]);

  const checkMfaStatus = async () => {
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalData?.currentLevel === 'aal2') {
      setMfaStatus('verified');
      fetchAll();
      return;
    }

    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    const verifiedFactor = factorsData?.totp?.find(f => f.status === 'verified');
    if (verifiedFactor) {
      setMfaFactorId(verifiedFactor.id);
      setMfaStatus('need_challenge');
      return;
    }

    // 未完了の登録が残っていれば片付けてから、新しくQRコードを発行する
    const unverifiedFactor = factorsData?.totp?.find(f => f.status === 'unverified');
    if (unverifiedFactor) {
      await supabase.auth.mfa.unenroll({ factorId: unverifiedFactor.id });
    }
    await startMfaEnroll();
  };

  const startMfaEnroll = async () => {
    setMfaError('');
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    if (error) {
      setMfaError('2段階認証の準備に失敗しました: ' + error.message);
      return;
    }
    setMfaFactorId(data.id);
    setMfaQrCode(data.totp.qr_code);
    setMfaSecret(data.totp.secret);
    setMfaStatus('need_enroll');
  };

  const handleMfaEnrollVerify = async () => {
    if (!mfaCode.trim()) return;
    setMfaLoading(true);
    setMfaError('');
    const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
    if (challengeError) {
      setMfaError('認証コードの確認に失敗しました: ' + challengeError.message);
      setMfaLoading(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challengeData.id,
      code: mfaCode.trim(),
    });
    if (verifyError) {
      setMfaError('認証コードが正しくありません');
      setMfaLoading(false);
      return;
    }
    setMfaStatus('verified');
    setMfaLoading(false);
    fetchAll();
  };

  const handleMfaChallengeVerify = async () => {
    if (!mfaCode.trim()) return;
    setMfaLoading(true);
    setMfaError('');
    const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
    if (challengeError) {
      setMfaError('認証コードの確認に失敗しました: ' + challengeError.message);
      setMfaLoading(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challengeData.id,
      code: mfaCode.trim(),
    });
    if (verifyError) {
      setMfaError('認証コードが正しくありません');
      setMfaLoading(false);
      return;
    }
    setMfaStatus('verified');
    setMfaLoading(false);
    fetchAll();
  };


  // ===== 診察所見（症例別の異常所見）一覧の取得とExcel用CSV出力 =====
  const fetchAllFindings = async () => {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('case_exam_findings')
        .select('*')
        .order('id')
        .range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return rows;
  };
  const loadFindingStats = async () => {
    try {
      const rows = await fetchAllFindings();
      setFindingStats({
        total: rows.length,
        cases: new Set(rows.map(r => r.case_id)).size,
        caseText: rows.filter(r => r.basis === 'case_text' && r.status !== 'unmapped').length,
        inferred: rows.filter(r => r.basis === 'inferred').length,
        unmapped: rows.filter(r => r.status === 'unmapped').length,
      });
    } catch (e) {
      setFindingStats({ error: e?.message || '取得に失敗しました' });
    }
  };
  useEffect(() => {
    if (activeTab === 'findings' && !findingStats) loadFindingStats();
  }, [activeTab]);
  const exportFindingsCsv = async () => {
    setFindingExporting(true);
    try {
      const rows = await fetchAllFindings();
      const { data: caseRows, error } = await supabase
        .from('cases')
        .select('id, case_number, title, answer_diagnosis, physical_exam');
      if (error) throw error;
      const caseMap = Object.fromEntries((caseRows || []).map(c => [c.id, c]));
      const sideLabel = { R: '右', L: '左', BOTH: '両側', N: '－' };
      const statusLabel = { positive: '異常・陽性', unable: '評価不能', contraindicated: '禁忌', unmapped: '対応手技なし' };
      const basisLabel = { case_text: '症例記載', inferred: '推定追加' };
      const reviewLabel = { approved: '許可', pending: '未確認', rejected: '却下' };
      const header = ['症例番号', '症例タイトル', '診断', '手技ID', '手技名', '側', '局在', '区分', '所見', '患者の反応', '根拠', '理由', '確認状態', '鍵となる所見', '診察の区分', '症例の身体所見（原文）', '行ID'];
      const sorted = [...rows].sort((a, b) => {
        const ca = Number(caseMap[a.case_id]?.case_number) || 0;
        const cb = Number(caseMap[b.case_id]?.case_number) || 0;
        if (ca !== cb) return ca - cb;
        if (a.basis !== b.basis) return a.basis === 'case_text' ? -1 : 1;
        return (a.exam_id || 'ZZZ').localeCompare(b.exam_id || 'ZZZ');
      });
      const lines = sorted.map(r => {
        const c = caseMap[r.case_id] || {};
        return [
          c.case_number || '', c.title || '', c.answer_diagnosis || '',
          r.exam_id || '', r.exam_id ? (examNames.exams[r.exam_id] || '（マスタにないID）') : '',
          sideLabel[r.finding_side] || r.finding_side,
          r.region_id ? (examNames.regions[r.region_id] || r.region_id) : '',
          statusLabel[r.status] || r.status,
          r.finding_text || '', r.patient_reaction || '',
          basisLabel[r.basis] || r.basis, r.rationale || '',
          reviewLabel[r.review_status] || r.review_status,
          r.is_key ? '鍵' : '',
          r.exam_id && EXAM_CLASS.get(r.exam_id)
            ? `${SYSTEM_BY_ID.get(EXAM_CLASS.get(r.exam_id).sys)?.label}／${{ basic: '基本診察', special: '特殊手技', action: '共通行動' }[EXAM_CLASS.get(r.exam_id).tier]}`
            : '',
          c.physical_exam || '', r.id,
        ];
      });
      const esc = v => `"${String(v).replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [header, ...lines].map(l => l.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `診察所見一覧_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e?.message || '出力に失敗しました');
    }
    setFindingExporting(false);
  };
  // 基本の問診（定型質問）の登録済みの答えをExcel用CSVで出力
  const exportAnswersCsv = async () => {
    setAnswerExporting(true);
    try {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('case_interview_answers').select('*').order('id').range(from, from + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const { data: caseRows, error } = await supabase.from('cases').select('id, case_number, title, answer_diagnosis, history');
      if (error) throw error;
      const caseMap = Object.fromEntries((caseRows || []).map(c => [c.id, c]));
      const order = new Map(QUICK_QUESTIONS.map(([key], i) => [key, i]));
      const qMap = new Map(QUICK_QUESTIONS.map(([key, label, text]) => [key, { label, text }]));
      const header = ['症例番号', '症例タイトル', '診断', '項目', '質問', '登録済みの答え', '答える人', '根拠', '確認状態', '症例の現病歴（原文）', '行ID'];
      const sorted = [...rows].sort((a, b) =>
        (Number(caseMap[a.case_id]?.case_number) || 0) - (Number(caseMap[b.case_id]?.case_number) || 0)
        || (order.get(a.question_key) ?? 99) - (order.get(b.question_key) ?? 99));
      const lines = sorted.map(r => {
        const c = caseMap[r.case_id] || {};
        return [
          c.case_number || '', c.title || '', c.answer_diagnosis || '',
          qMap.get(r.question_key)?.label || r.question_key, qMap.get(r.question_key)?.text || '',
          r.answer_text || '', { patient: '本人', family: '家族' }[r.speaker] || r.speaker,
          { case_text: '症例記載', neutral: '記載なし（無難な答え）' }[r.basis] || r.basis,
          { approved: '許可', pending: '未確認', rejected: '却下' }[r.review_status] || r.review_status,
          c.history || '', r.id,
        ];
      });
      const esc = v => `"${String(v).replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [header, ...lines].map(l => l.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `問診の答え一覧_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e?.message || '出力に失敗しました');
    }
    setAnswerExporting(false);
  };
  // 登録済みの検査結果をExcel用CSVで出力
  const exportTestsCsv = async () => {
    setTestExporting(true);
    try {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('case_test_results').select('*').order('id').range(from, from + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const { data: caseRows, error } = await supabase.from('cases').select('id, case_number, title, answer_diagnosis, initial_labs');
      if (error) throw error;
      const caseMap = Object.fromEntries((caseRows || []).map(c => [c.id, c]));
      const order = new Map(EXAM_LIST.map((e, i) => [e.id, i]));
      const labelOf = new Map(EXAM_LIST.map(e => [e.id, e.label]));
      const header = ['症例番号', '症例タイトル', '診断', '検査', '登録済みの結果', '根拠', '確認状態', '症例に設定済みの検査所見（原文）', '行ID'];
      const sorted = [...rows].sort((a, b) =>
        (Number(caseMap[a.case_id]?.case_number) || 0) - (Number(caseMap[b.case_id]?.case_number) || 0)
        || (order.get(a.test_id) ?? 99) - (order.get(b.test_id) ?? 99));
      const lines = sorted.map(r => {
        const c = caseMap[r.case_id] || {};
        return [
          c.case_number || '', c.title || '', c.answer_diagnosis || '',
          labelOf.get(r.test_id) || r.test_id, r.result_text || '',
          { case_text: '症例記載', generated: '診断から作成', normal: '異常なし' }[r.basis] || r.basis,
          { approved: '許可', pending: '未確認', rejected: '却下' }[r.review_status] || r.review_status,
          c.initial_labs || '', r.id,
        ];
      });
      const esc = v => `"${String(v).replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [header, ...lines].map(l => l.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `検査結果一覧_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e?.message || '出力に失敗しました');
    }
    setTestExporting(false);
  };
  // 登録済みのヒント・Teaching Point をExcel用CSVで出力
  const exportGuidesCsv = async () => {
    setGuideExporting(true);
    try {
      const { data: rows, error: e1 } = await supabase.from('case_guides').select('*');
      if (e1) throw e1;
      const { data: caseRows, error } = await supabase.from('cases').select('id, case_number, title, answer_diagnosis');
      if (error) throw error;
      const caseMap = Object.fromEntries((caseRows || []).map(c => [c.id, c]));
      const header = ['症例番号', '症例タイトル', '診断', '問診・診察のヒント', '鑑別診断のヒント', 'Teaching Point', '確認状態'];
      const sorted = [...(rows || [])].sort((a, b) => (Number(caseMap[a.case_id]?.case_number) || 0) - (Number(caseMap[b.case_id]?.case_number) || 0));
      const lines = sorted.map(r => {
        const c = caseMap[r.case_id] || {};
        return [c.case_number || '', c.title || '', c.answer_diagnosis || '', r.interview_hint || '', r.differential_hint || '', r.teaching_point || '',
          { approved: '許可', pending: '未確認', rejected: '却下' }[r.review_status] || r.review_status];
      });
      const esc = v => `"${String(v).replace(/"/g, '""')}"`;
      const csv = '\uFEFF' + [header, ...lines].map(l => l.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `ヒントと解説一覧_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e?.message || '出力に失敗しました');
    }
    setGuideExporting(false);
  };
  const fetchAll = async () => {
    setLoadingData(true);
    const [
      { data: usersData },
      { data: casesData },
      { data: resultsData },
      { data: announceData },
      { data: updatesData },
    ] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: false }),
      supabase.from('cases').select('*').order('created_at', { ascending: false }),
      supabase.from('results').select('*').order('created_at', { ascending: false }),
      supabase.from('announcements').select('*').eq('app_name', 'er_training').order('created_at', { ascending: false }),
      supabase.from('app_updates').select('*').order('created_at', { ascending: false }),
    ]);
    setUsers(usersData || []);
    setCases(casesData || []);
    setResults(resultsData || []);
    setAnnouncements(announceData || []);
    setAppUpdates(updatesData || []);
    computeStats(usersData || [], casesData || [], resultsData || []);
    setLoadingData(false);
  };

  const computeStats = (usersData, casesData, resultsData) => {
    const totalUsers = usersData.length;
    const totalCases = casesData.length;
    const totalAttempts = resultsData.length;
    const passedCount = resultsData.filter(r => r.passed).length;
    const avgScore = totalAttempts > 0
      ? Math.round(resultsData.reduce((s, r) => s + r.score, 0) / totalAttempts) : 0;
    const roleStats = {};
    usersData.forEach(u => {
      const role = u.role || 'その他';
      if (!roleStats[role]) roleStats[role] = { count: 0, attempts: 0, passed: 0, totalScore: 0 };
      roleStats[role].count++;
    });
    resultsData.forEach(r => {
      const u = usersData.find(u => u.id === r.user_id);
      if (!u) return;
      const role = u.role || 'その他';
      if (!roleStats[role]) return;
      roleStats[role].attempts++;
      if (r.passed) roleStats[role].passed++;
      roleStats[role].totalScore += r.score;
    });
    const monthlyData = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthlyData[`${d.getFullYear()}/${d.getMonth() + 1}`] = 0;
    }
    resultsData.forEach(r => {
      const d = new Date(r.created_at);
      const key = `${d.getFullYear()}/${d.getMonth() + 1}`;
      if (monthlyData[key] !== undefined) monthlyData[key]++;
    });
    setStats({ totalUsers, totalCases, totalAttempts, passedCount, avgScore,
      passRate: totalAttempts > 0 ? Math.round((passedCount / totalAttempts) * 100) : 0,
      roleStats, monthlyData });
  };

  // ===== 基本症例トグル =====
  const handleToggleBasic = async (caseId, currentVal) => {
    const newVal = !currentVal;
    const { error } = await supabase.from('cases').update({ is_basic: newVal }).eq('id', caseId);
    if (!error) {
      setCases(prev => prev.map(c => c.id === caseId ? { ...c, is_basic: newVal } : c));
      setDiffMessage(newVal ? '✅ 基本症例に設定しました' : '✅ 基本症例を解除しました');
      setTimeout(() => setDiffMessage(''), 2000);
    }
  };

  // ===== 難易度変更 =====
  const handleDifficultyChange = async (caseId, newDiff) => {
    setUpdatingDifficulty(prev => ({ ...prev, [caseId]: true }));
    const { error } = await supabase.from('cases').update({ difficulty: newDiff }).eq('id', caseId);
    if (!error) {
      setCases(prev => prev.map(c => c.id === caseId ? { ...c, difficulty: newDiff } : c));
      setDiffMessage('✅ 難易度を更新しました');
      setTimeout(() => setDiffMessage(''), 2000);
    }
    setUpdatingDifficulty(prev => ({ ...prev, [caseId]: false }));
  };

  // ===== 症例編集を開く =====
  const startEditCase = (c) => {
    setEditingCase(c);
    setEditCaseData({ ...c });
    setEditMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditCase = () => {
    setEditingCase(null);
    setEditCaseData({});
    setEditMessage('');
  };

  // ===== 症例編集を保存 =====
  const saveEditCase = async () => {
    if (!editCaseData.title?.trim()) { setEditMessage('❌ タイトルは必須です'); return; }
    if (!editCaseData.answer_diagnosis?.trim()) { setEditMessage('❌ 正解診断名は必須です'); return; }
    setSavingEdit(true);
    setEditMessage('');
    const { error } = await supabase
      .from('cases')
      .update({
        title: editCaseData.title?.trim(),
        chief_complaint: editCaseData.chief_complaint?.trim() || null,
        history: editCaseData.history?.trim() || null,
        vital_signs: editCaseData.vital_signs?.trim() || null,
        physical_exam: editCaseData.physical_exam?.trim() || null,
        initial_labs: editCaseData.initial_labs?.trim() || null,
        answer_diagnosis: editCaseData.answer_diagnosis?.trim(),
        scoring_criteria: editCaseData.scoring_criteria?.trim() || null,
        difficulty: editCaseData.difficulty || 'medium',
        category: editCaseData.category?.trim() || null,
        is_basic: editCaseData.is_basic === true,
        case_number: editCaseData.case_number ? parseInt(editCaseData.case_number) : null,
      })
      .eq('id', editingCase.id);
    if (error) {
      setEditMessage('❌ 保存に失敗しました: ' + error.message);
    } else {
      setCases(prev => prev.map(c => c.id === editingCase.id ? { ...c, ...editCaseData } : c));
      setEditMessage('✅ 保存しました！');
      setTimeout(() => { setEditingCase(null); setEditCaseData({}); setEditMessage(''); }, 1200);
    }
    setSavingEdit(false);
  };

  // ===== お知らせ =====
  const postAnnouncement = async () => {
    if (!newAnnouncement.title.trim()) { alert('タイトルを入力してください'); return; }
    setPostingAnnounce(true);
    const { error } = await supabase.from('announcements').insert({
      title: newAnnouncement.title, body: newAnnouncement.body,
      important: newAnnouncement.important, app_name: 'er_training', created_by: user.id,
      created_at: new Date().toISOString(),
    });
    if (error) { alert('投稿に失敗しました'); }
    else { setNewAnnouncement({ title: '', body: '', important: false }); fetchAll(); alert('お知らせを投稿しました'); }
    setPostingAnnounce(false);
  };

  const deleteAnnouncement = async (id) => {
    if (!confirm('このお知らせを削除しますか？')) return;
    await supabase.from('announcements').delete().eq('id', id);
    fetchAll();
  };

  // ===== 症例追加 =====
  const saveCase = async () => {
    if (!newCase.title.trim()) { alert('症例タイトルを入力してください'); return; }
    setSavingCase(true);
    // 自動採番: 現在の最大番号+1
    const maxNum = cases.length > 0 ? Math.max(...cases.map(c => c.case_number || 0)) : 0;
    const nextNum = newCase.case_number ? parseInt(newCase.case_number) : maxNum + 1;
    const { error } = await supabase.from('cases').insert({
      ...newCase, case_number: nextNum, created_by: user.id, created_at: new Date().toISOString(),
    });
    if (error) { alert('症例の保存に失敗しました'); }
    else {
      setNewCase({ title: '', chief_complaint: '', history: '', vital_signs: '',
        physical_exam: '', initial_labs: '', answer_diagnosis: '',
        scoring_criteria: '', difficulty: 'medium', category: '', case_number: '' });
      setShowCaseForm(false); fetchAll(); alert('症例を追加しました');
    }
    setSavingCase(false);
  };

  // ===== 症例削除 =====
  const deleteCase = async (id) => {
    if (!confirm('この症例を削除しますか？関連する成績も削除されます。')) return;
    await supabase.from('results').delete().eq('case_id', id);
    await supabase.from('cases').delete().eq('id', id);
    fetchAll();
  };

  const getDiffColor = (d) => DIFFICULTY_OPTIONS.find(o => o.value === d)?.color || 'bg-gray-100 text-gray-600';
  const getDiffLabel = (d) => DIFFICULTY_OPTIONS.find(o => o.value === d)?.label || d;
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('ja-JP', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

  const filteredCases = cases.filter(c =>
    !caseSearchText ||
    c.title?.includes(caseSearchText) ||
    c.answer_diagnosis?.includes(caseSearchText) ||
    c.category?.includes(caseSearchText)
  );

  if (loading || mfaStatus === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
      </div>
    );
  }

  if (user && user.email !== ADMIN_EMAIL) {
    return <div className="min-h-screen flex items-center justify-center"><p className="text-gray-500">管理者権限が必要です</p></div>;
  }

  if (mfaStatus === 'need_enroll' || mfaStatus === 'need_challenge') {
    const isEnroll = mfaStatus === 'need_enroll';
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="bg-white rounded-2xl shadow-sm p-6 max-w-sm w-full space-y-4">
          <h1 className="font-bold text-gray-700 text-center">🔒 2段階認証</h1>
          {isEnroll ? (
            <>
              <p className="text-xs text-gray-500 leading-relaxed">
                初回設定です。Google Authenticator等の認証アプリでQRコードを読み取り、表示された6桁のコードを入力してください。
              </p>
              {mfaQrCode && (
                <div className="flex justify-center" dangerouslySetInnerHTML={{ __html: mfaQrCode }} />
              )}
              {mfaSecret && (
                <p className="text-[10px] text-gray-400 text-center break-all">
                  QRが読み取れない場合は手動でキーを入力: {mfaSecret}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-500 leading-relaxed">
              認証アプリに表示されている6桁のコードを入力してください。
            </p>
          )}
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="123456"
            className="w-full border rounded-xl px-4 py-3 text-center text-lg tracking-widest"
          />
          {mfaError && <p className="text-xs text-red-600">{mfaError}</p>}
          <button
            onClick={isEnroll ? handleMfaEnrollVerify : handleMfaChallengeVerify}
            disabled={mfaLoading || mfaCode.length !== 6}
            className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-blue-700 transition disabled:opacity-50"
          >
            {mfaLoading ? '確認中…' : '確認する'}
          </button>
        </div>
      </div>
    );
  }

  if (loadingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ヘッダー */}
      <header className="bg-gray-800 text-white sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => router.push('/')} className="text-gray-300 text-sm">← トップ</button>
          <h1 className="text-lg font-bold">🔧 管理者ダッシュボード</h1>
          <div className="flex items-center gap-2"><a href="https://console.anthropic.com/settings/billing" target="_blank" rel="noopener noreferrer" className="text-xs bg-emerald-600 text-white px-3 py-1 rounded-lg font-bold hover:bg-emerald-500 transition">💳 残高確認</a><div className="text-xs text-gray-400">{userProfile?.name}</div></div>
        </div>
        <div className="max-w-5xl mx-auto px-4 flex gap-1 pb-1 overflow-x-auto">
          {[
            { key: 'overview', label: '📊 概要' },
            { key: 'users',    label: '👥 利用者' },
            { key: 'cases',    label: '📋 症例' },
            { key: 'announce', label: '📢 お知らせ' },
            { key: 'updates',  label: '🆕 更新情報' },
            { key: 'findings', label: '🩺 診察所見' },
            { key: 'settings', label: '⚙️ 設定' },
          ].map(t => (
            <button key={t.key}
              onClick={() => { setActiveTab(t.key); setEditingCase(null); }}
              className={`text-xs px-3 py-1.5 rounded-t font-bold transition flex-shrink-0 ${
                activeTab === t.key ? 'bg-white text-gray-800' : 'text-gray-400 hover:text-white'
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6">

        {/* ==== 概要タブ ==== */}
        {activeTab === 'overview' && stats && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: '登録ユーザー',   value: stats.totalUsers,    icon: '👥', color: 'text-blue-600' },
                { label: '症例数',         value: stats.totalCases,    icon: '📋', color: 'text-indigo-600' },
                { label: '延べ挑戦回数',   value: stats.totalAttempts, icon: '🎯', color: 'text-orange-600' },
                { label: '平均スコア',     value: `${stats.avgScore}点`, icon: '📈', color: 'text-green-600' },
              ].map((kpi, i) => (
                <div key={i} className="bg-white rounded-xl shadow-sm p-4 text-center">
                  <div className="text-2xl mb-1">{kpi.icon}</div>
                  <div className={`text-2xl font-black ${kpi.color}`}>{kpi.value}</div>
                  <div className="text-xs text-gray-500">{kpi.label}</div>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-bold text-gray-700 mb-3">全体合格率</h3>
              <div className="flex items-center gap-4">
                <div className="text-4xl font-black text-green-600">{stats.passRate}%</div>
                <div className="flex-1">
                  <div className="bg-gray-100 rounded-full h-4">
                    <div className="bg-green-500 h-4 rounded-full" style={{ width: `${stats.passRate}%` }}></div>
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>合格：{stats.passedCount}回</span>
                    <span>不合格：{stats.totalAttempts - stats.passedCount}回</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-bold text-gray-700 mb-3">身分別パフォーマンス</h3>
              <table className="w-full text-sm">
                <thead><tr className="border-b">
                  <th className="text-left py-2 text-gray-500 font-medium">身分</th>
                  <th className="text-right py-2 text-gray-500 font-medium">人数</th>
                  <th className="text-right py-2 text-gray-500 font-medium">挑戦数</th>
                  <th className="text-right py-2 text-gray-500 font-medium">平均点</th>
                  <th className="text-right py-2 text-gray-500 font-medium">合格率</th>
                </tr></thead>
                <tbody>
                  {Object.entries(stats.roleStats).map(([role, data]) => (
                    <tr key={role} className="border-b last:border-0">
                      <td className="py-2 font-medium text-gray-700">{role}</td>
                      <td className="py-2 text-right text-gray-600">{data.count}人</td>
                      <td className="py-2 text-right text-gray-600">{data.attempts}回</td>
                      <td className="py-2 text-right font-bold text-gray-700">
                        {data.attempts > 0 ? Math.round(data.totalScore / data.attempts) : '—'}点
                      </td>
                      <td className="py-2 text-right">
                        <span className={`font-bold ${data.attempts > 0 && (data.passed / data.attempts) >= 0.8 ? 'text-green-600' : 'text-orange-500'}`}>
                          {data.attempts > 0 ? Math.round((data.passed / data.attempts) * 100) : '—'}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-white rounded-xl shadow-sm p-5">
              <h3 className="font-bold text-gray-700 mb-4">月別挑戦回数（直近6ヶ月）</h3>
              <div className="flex items-end gap-3 h-32">
                {Object.entries(stats.monthlyData).map(([month, count]) => {
                  const maxVal = Math.max(...Object.values(stats.monthlyData), 1);
                  return (
                    <div key={month} className="flex-1 flex flex-col items-center justify-end gap-1">
                      <span className="text-xs font-bold text-blue-600">{count}</span>
                      <div className="w-full bg-blue-500 rounded-t" style={{ height: `${Math.max((count / maxVal) * 100, 4)}%` }}></div>
                      <span className="text-xs text-gray-400">{month.split('/')[1]}月</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==== 利用者タブ ==== */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <h2 className="font-bold text-gray-700">登録ユーザー一覧（{users.length}人）</h2>
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-4 py-3 text-gray-500 font-medium">名前</th>
                      <th className="text-left px-4 py-3 text-gray-500 font-medium">身分・所属</th>
                      <th className="text-left px-4 py-3 text-gray-500 font-medium">登録日</th>
                      <th className="text-left px-4 py-3 text-gray-500 font-medium">最終利用日</th>
                      <th className="text-right px-4 py-3 text-gray-500 font-medium">挑戦数</th>
                      <th className="text-right px-4 py-3 text-gray-500 font-medium">合格率</th>
                      <th className="text-right px-4 py-3 text-gray-500 font-medium">平均点</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => {
                      const ur = results.filter(r => r.user_id === u.id);
                      const avg = ur.length > 0 ? Math.round(ur.reduce((s, r) => s + r.score, 0) / ur.length) : null;
                      const pr  = ur.length > 0 ? Math.round((ur.filter(r => r.passed).length / ur.length) * 100) : null;
                      const lastUsed = ur.length > 0
                        ? new Date(Math.max(...ur.map(r => new Date(r.created_at).getTime()))) : null;
                      return (
                        <tr key={u.id} className="border-t hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <div className="font-medium text-gray-800">{u.name}</div>
                            <div className="text-xs text-gray-400">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm text-gray-700">{u.role}</div>
                            {u.department && <div className="text-xs text-blue-600 mt-0.5">{u.department}</div>}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500">{fmtDate(u.created_at)}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">
                            {lastUsed ? fmtDate(lastUsed) : <span className="text-gray-300">未利用</span>}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-600">{ur.length}</td>
                          <td className="px-4 py-3 text-right font-bold">
                            {pr !== null ? <span className={pr >= 80 ? 'text-green-600' : 'text-orange-500'}>{pr}%</span> : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-gray-700">
                            {avg !== null ? `${avg}点` : <span className="text-gray-300">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==== 症例タブ ==== */}
        {activeTab === 'cases' && (
          <div className="space-y-4">
            {/* 症例編集フォーム */}
            {editingCase && (
              <div className="bg-white rounded-xl shadow-lg p-5 space-y-4 border-2 border-blue-400">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-blue-700 text-base">✏️ 症例を編集</h3>
                  <button onClick={cancelEditCase} className="text-xs text-gray-400 hover:text-gray-600 px-2 py-1 rounded border border-gray-200">✕ キャンセル</button>
                </div>
                <div className="bg-blue-50 rounded-lg px-3 py-2">
                  <p className="text-xs text-blue-600 font-bold">編集中：{editingCase.title}</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {CASE_FIELDS.map(field => (
                    <div key={field.key} className={field.type === 'textarea' ? 'md:col-span-2' : ''}>
                      <label className="text-xs font-bold text-gray-600 mb-1 block">
                        {field.label}{field.required && <span className="text-red-500 ml-0.5">*</span>}
                      </label>
                      {field.type === 'input' ? (
                        <input value={editCaseData[field.key] || ''}
                          onChange={e => setEditCaseData(prev => ({ ...prev, [field.key]: e.target.value }))}
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                      ) : (
                        <textarea value={editCaseData[field.key] || ''}
                          onChange={e => setEditCaseData(prev => ({ ...prev, [field.key]: e.target.value }))}
                          rows={field.key === 'history' || field.key === 'scoring_criteria' ? 4 : 3}
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-y" />
                      )}
                    </div>
                  ))}
                  {/* 問題番号 */}
                  <div>
                    <label className="text-xs font-bold text-gray-600 mb-1 block">問題番号</label>
                    <input
                      type="number"
                      value={editCaseData.case_number || ''}
                      onChange={e => setEditCaseData(prev => ({ ...prev, case_number: e.target.value }))}
                      placeholder="例：1, 2, 3..."
                      min="1"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
                    />
                    <p className="text-xs text-gray-400 mt-0.5">症例一覧での表示番号（#001形式）</p>
                  </div>
                  {/* 難易度 */}
                  <div>
                    <label className="text-xs font-bold text-gray-600 mb-1 block">難易度</label>
                    <div className="grid grid-cols-3 gap-2">
                      {DIFFICULTY_OPTIONS.map(opt => (
                        <button key={opt.value} type="button"
                          onClick={() => setEditCaseData(prev => ({ ...prev, difficulty: opt.value }))}
                          className={`py-2 rounded-lg border text-xs font-bold transition ${
                            editCaseData.difficulty === opt.value
                              ? opt.color + ' border-current'
                              : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'
                          }`}>
                          {opt.label}<br /><span className="text-xs font-normal opacity-70">{opt.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* 基本症例チェック */}
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-gray-600">救急基本症例</label>
                    <button type="button"
                      onClick={() => setEditCaseData(prev => ({ ...prev, is_basic: !prev.is_basic }))}
                      className={`px-4 py-2 rounded-lg text-xs font-bold border-2 transition ${
                        editCaseData.is_basic
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-gray-500 border-gray-300 hover:border-red-400'
                      }`}>
                      {editCaseData.is_basic ? '🚨 基本症例に設定中' : '基本症例に設定する'}
                    </button>
                  </div>
                </div>
                {editMessage && (
                  <div className={`rounded-xl px-4 py-2 text-sm font-bold ${editMessage.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                    {editMessage}
                  </div>
                )}
                <div className="flex gap-3">
                  <button onClick={cancelEditCase} className="flex-1 border border-gray-300 text-gray-600 py-2.5 rounded-xl text-sm font-bold hover:bg-gray-50">キャンセル</button>
                  <button onClick={saveEditCase} disabled={savingEdit} className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition">
                    {savingEdit ? '保存中...' : '💾 変更を保存する'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-between items-center">
              <h2 className="font-bold text-gray-700">症例管理（{cases.length}件）</h2>
              <button onClick={() => { setShowCaseForm(!showCaseForm); setEditingCase(null); }}
                className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-blue-700">
                ＋ 症例追加
              </button>
            </div>

            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
              <p className="text-xs font-bold text-blue-700 mb-2">📊 難易度の定義</p>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTY_OPTIONS.map(opt => (
                  <div key={opt.value} className={`rounded-lg px-3 py-2 ${opt.color}`}>
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p className="text-xs opacity-80">{opt.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {diffMessage && (
              <div className={`rounded-xl px-4 py-2 text-sm font-bold ${diffMessage.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
                {diffMessage}
              </div>
            )}

            {/* 症例追加フォーム */}
            {showCaseForm && (
              <div className="bg-white rounded-xl shadow-sm p-5 space-y-4 border-2 border-green-200">
                <h3 className="font-bold text-green-700">新規症例追加</h3>
                {CASE_FIELDS.map(field => (
                  <div key={field.key}>
                    <label className="text-xs font-bold text-gray-600 mb-1 block">{field.label}{field.required && ' *'}</label>
                    {field.type === 'input' ? (
                      <input value={newCase[field.key]}
                        onChange={e => setNewCase({ ...newCase, [field.key]: e.target.value })}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-300" />
                    ) : (
                      <textarea value={newCase[field.key]}
                        onChange={e => setNewCase({ ...newCase, [field.key]: e.target.value })}
                        rows={3}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-300 resize-none" />
                    )}
                  </div>
                ))}
                <div>
                  <label className="text-xs font-bold text-gray-600 mb-1 block">問題番号（空欄で自動採番）</label>
                  <input
                    type="number"
                    value={newCase.case_number}
                    onChange={e => setNewCase({ ...newCase, case_number: e.target.value })}
                    placeholder="空欄の場合は自動で最大番号+1"
                    min="1"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-300"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-600 mb-1 block">難易度</label>
                  <select value={newCase.difficulty} onChange={e => setNewCase({ ...newCase, difficulty: e.target.value })}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm">
                    {DIFFICULTY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}（{opt.desc}）</option>)}
                  </select>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowCaseForm(false)} className="flex-1 border border-gray-300 text-gray-600 py-2 rounded-xl text-sm font-bold">キャンセル</button>
                  <button onClick={saveCase} disabled={savingCase} className="flex-1 bg-green-600 text-white py-2 rounded-xl text-sm font-bold hover:bg-green-700 disabled:opacity-50">
                    {savingCase ? '保存中...' : '✓ 保存する'}
                  </button>
                </div>
              </div>
            )}

            <input type="text" value={caseSearchText} onChange={e => setCaseSearchText(e.target.value)}
              placeholder="症例名・診断名・カテゴリで絞り込み..."
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
            <p className="text-xs text-gray-400">{filteredCases.length}件表示</p>

            {/* 症例リスト */}
            <div className="space-y-2">
              {filteredCases.map(c => {
                const caseResults = results.filter(r => r.case_id === c.id);
                const isEditing = editingCase?.id === c.id;
                return (
                  <div key={c.id} className={`bg-white rounded-xl shadow-sm p-4 transition ${isEditing ? 'border-2 border-blue-400' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded flex-shrink-0">#{String(c.case_number || '—').padStart(3, '0')}</span>
                          <h3 className="font-bold text-gray-800 text-sm">{c.title}</h3>
                          {c.is_basic && <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-red-100 text-red-700">🚨 基本</span>}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">正解：{c.answer_diagnosis}</p>
                        <div className="flex gap-2 mt-1 flex-wrap">
                          {c.category && <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{c.category}</span>}
                          <span className="text-xs text-gray-400">挑戦：{caseResults.length}回</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        <select value={c.difficulty} onChange={e => handleDifficultyChange(c.id, e.target.value)}
                          disabled={updatingDifficulty[c.id]}
                          className={`text-xs px-2 py-1 rounded-lg border font-bold cursor-pointer focus:outline-none ${getDiffColor(c.difficulty)} ${updatingDifficulty[c.id] ? 'opacity-50' : ''}`}>
                          {DIFFICULTY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                        </select>
                        <div className="flex gap-1.5 flex-wrap justify-end">
                          {/* 基本症例トグル */}
                          <button
                            onClick={() => handleToggleBasic(c.id, c.is_basic)}
                            className={`text-xs px-2.5 py-1 rounded-lg font-bold transition ${
                              c.is_basic
                                ? 'bg-red-100 text-red-700 hover:bg-red-200'
                                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                            }`}>
                            {c.is_basic ? '🚨 基本解除' : '基本に追加'}
                          </button>
                          {/* 編集ボタン */}
                          <button onClick={() => isEditing ? cancelEditCase() : startEditCase(c)}
                            className={`text-xs px-2.5 py-1 rounded-lg font-bold transition ${
                              isEditing ? 'bg-gray-100 text-gray-500' : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                            }`}>
                            {isEditing ? '編集中' : '✏️ 編集'}
                          </button>
                          {/* 削除ボタン */}
                          <button onClick={() => deleteCase(c.id)}
                            className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 font-bold transition">
                            削除
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==== お知らせタブ ==== */}
        {activeTab === 'announce' && (
          <div className="space-y-4">
            <h2 className="font-bold text-gray-700">お知らせ管理</h2>
            <div className="bg-white rounded-xl shadow-sm p-5 space-y-3 border-2 border-orange-100">
              <h3 className="font-bold text-orange-600">＋ 新規お知らせ</h3>
              <input value={newAnnouncement.title} onChange={e => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                placeholder="タイトル *"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300" />
              <textarea value={newAnnouncement.body} onChange={e => setNewAnnouncement({ ...newAnnouncement, body: e.target.value })}
                placeholder="本文（任意）" rows={3}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300 resize-none" />
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={newAnnouncement.important}
                  onChange={e => setNewAnnouncement({ ...newAnnouncement, important: e.target.checked })} className="w-4 h-4" />
                重要（赤字表示）
              </label>
              <button onClick={postAnnouncement} disabled={postingAnnounce || !newAnnouncement.title.trim()}
                className="w-full bg-orange-500 text-white py-2 rounded-xl text-sm font-bold hover:bg-orange-600 disabled:opacity-50">
                {postingAnnounce ? '投稿中...' : '📢 投稿する'}
              </button>
            </div>
            <div className="space-y-3">
              {announcements.map(a => (
                <div key={a.id} className={`bg-white rounded-xl shadow-sm p-4 ${a.important ? 'border-l-4 border-red-500' : ''}`}>
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <p className={`font-bold text-sm ${a.important ? 'text-red-600' : 'text-gray-800'}`}>{a.important && '🔴 '}{a.title}</p>
                      {a.body && <p className="text-xs text-gray-600 mt-1">{a.body}</p>}
                      <p className="text-xs text-gray-400 mt-1">{new Date(a.created_at).toLocaleDateString('ja-JP')}</p>
                    </div>
                    <button onClick={() => deleteAnnouncement(a.id)} className="text-red-400 hover:text-red-600 text-xs flex-shrink-0">削除</button>
                  </div>
                </div>
              ))}
              {announcements.length === 0 && <p className="text-center text-gray-400 py-8">お知らせはありません</p>}
            </div>
          </div>
        )}

        {/* ==== アップデート情報管理タブ ==== */}
        {activeTab === 'updates' && (
          <div className="space-y-5">
            <h2 className="font-bold text-gray-700">アップデート情報管理</h2>
            <div className="bg-white rounded-xl shadow-sm p-5 space-y-3 border-2 border-emerald-100">
              <h3 className="font-bold text-emerald-700">＋ 新規アップデート情報を追加</h3>
              <input value={newUpdate.title} onChange={e => setNewUpdate({ ...newUpdate, title: e.target.value })}
                placeholder="タイトル *"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300" />
              <textarea value={newUpdate.body} onChange={e => setNewUpdate({ ...newUpdate, body: e.target.value })}
                placeholder="内容（利用者向けに分かりやすく簡潔に）*" rows={3}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 resize-none" />
              <div className="flex gap-2 items-center">
                <label className="text-xs font-bold text-gray-600">カテゴリ：</label>
                <select value={newUpdate.category} onChange={e => setNewUpdate({ ...newUpdate, category: e.target.value })}
                  className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none">
                  {['機能追加', '改善', '修正', '症例追加'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <button onClick={async () => {
                if (!newUpdate.title.trim() || !newUpdate.body.trim()) { alert('タイトルと内容を入力してください'); return; }
                setPostingUpdate(true);
                await supabase.from('app_updates').insert({ title: newUpdate.title, body: newUpdate.body, category: newUpdate.category });
                setNewUpdate({ title: '', body: '', category: '機能追加' });
                fetchAll(); setPostingUpdate(false);
              }} disabled={postingUpdate || !newUpdate.title.trim() || !newUpdate.body.trim()}
                className="w-full bg-emerald-600 text-white py-2 rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
                {postingUpdate ? '追加中...' : '✓ 追加する'}
              </button>
            </div>
            <div className="space-y-3">
              <h3 className="font-bold text-gray-700 text-sm">登録済みアップデート情報（{appUpdates.length}件）</h3>
              {appUpdates.map(u => (
                <div key={u.id} className="bg-white rounded-xl shadow-sm p-4">
                  {editingUpdate?.id === u.id ? (
                    <div className="space-y-2">
                      <input value={editUpdateData.title || ''} onChange={e => setEditUpdateData({ ...editUpdateData, title: e.target.value })}
                        className="w-full border border-blue-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                      <textarea value={editUpdateData.body || ''} onChange={e => setEditUpdateData({ ...editUpdateData, body: e.target.value })}
                        rows={3} className="w-full border border-blue-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
                      <select value={editUpdateData.category || '改善'} onChange={e => setEditUpdateData({ ...editUpdateData, category: e.target.value })}
                        className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm">
                        {['機能追加', '改善', '修正', '症例追加'].map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <div className="flex gap-2">
                        <button onClick={() => { setEditingUpdate(null); setEditUpdateData({}); }}
                          className="flex-1 border border-gray-300 text-gray-600 py-1.5 rounded-lg text-xs font-bold">キャンセル</button>
                        <button onClick={async () => {
                          await supabase.from('app_updates').update({ title: editUpdateData.title, body: editUpdateData.body, category: editUpdateData.category }).eq('id', u.id);
                          setEditingUpdate(null); setEditUpdateData({}); fetchAll();
                        }} className="flex-1 bg-blue-600 text-white py-1.5 rounded-lg text-xs font-bold hover:bg-blue-700">💾 保存</button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                              u.category === '機能追加' ? 'bg-blue-100 text-blue-700' :
                              u.category === '改善'    ? 'bg-green-100 text-green-700' :
                              u.category === '修正'    ? 'bg-orange-100 text-orange-700' :
                                                         'bg-purple-100 text-purple-700'
                            }`}>{u.category}</span>
                            <span className="text-xs text-gray-400">{new Date(u.created_at).toLocaleDateString('ja-JP')}</span>
                          </div>
                          <p className="text-sm font-bold text-gray-800">{u.title}</p>
                          <p className="text-xs text-gray-500 mt-1">{u.body}</p>
                        </div>
                        <div className="flex gap-1 flex-shrink-0">
                          <button onClick={() => { setEditingUpdate(u); setEditUpdateData({ title: u.title, body: u.body, category: u.category }); }}
                            className="text-xs px-2 py-1 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 font-bold">✏️ 編集</button>
                          <button onClick={async () => {
                            if (!confirm('このアップデート情報を削除しますか？')) return;
                            await supabase.from('app_updates').delete().eq('id', u.id); fetchAll();
                          }} className="text-xs px-2 py-1 bg-red-50 text-red-400 rounded-lg hover:bg-red-100 font-bold">削除</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {appUpdates.length === 0 && <p className="text-center text-gray-400 py-6 text-sm">アップデート情報がありません</p>}
            </div>
          </div>
        )}

        {/* ==== 診察所見タブ ==== */}
        {activeTab === 'findings' && (
          <div className="space-y-4 max-w-2xl">
            <h2 className="font-bold text-gray-700">症例別の診察所見（異常所見のみ登録）</h2>
            <p className="text-sm text-gray-500">各症例に登録した異常な身体所見の一覧です。登録のない手技は「異常なし」として扱う前提です。Excelで開けるCSVをダウンロードして内容を確認できます。</p>
            {!findingStats && <p className="text-sm text-gray-400">読み込み中...</p>}
            {findingStats?.error && <p className="text-sm text-red-600">{findingStats.error}</p>}
            {findingStats && !findingStats.error && (
              <div className="bg-white rounded-xl shadow-sm p-4 grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-gray-500">登録行数</span><p className="text-xl font-bold text-gray-800">{findingStats.total}</p></div>
                <div><span className="text-gray-500">登録のある症例</span><p className="text-xl font-bold text-gray-800">{findingStats.cases}</p></div>
                <div><span className="text-gray-500">症例記載に基づく</span><p className="text-xl font-bold text-gray-800">{findingStats.caseText}</p></div>
                <div><span className="text-gray-500">診断から推定して追加</span><p className="text-xl font-bold text-gray-800">{findingStats.inferred}</p></div>
                <div><span className="text-gray-500">対応手技なし</span><p className="text-xl font-bold text-gray-800">{findingStats.unmapped}</p></div>
              </div>
            )}
            <button onClick={exportFindingsCsv} disabled={findingExporting}
              className="bg-emerald-600 text-white px-5 py-3 rounded-xl font-bold text-sm hover:bg-emerald-700 disabled:opacity-40 transition">
              {findingExporting ? '出力中...' : '📥 Excel用CSVをダウンロード'}
            </button>
            <div className="pt-4 border-t border-gray-200">
              <h3 className="font-bold text-gray-700 mb-1">💬 基本の問診（定型質問）の答え</h3>
              <p className="text-sm text-gray-500 mb-3">定型質問12個に対して症例ごとに登録してある答えの一覧です。定型質問だけを送ったときは、AIを使わずにこの答えを返します。</p>
              <button onClick={exportAnswersCsv} disabled={answerExporting}
                className="bg-indigo-600 text-white px-5 py-3 rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-40 transition">
                {answerExporting ? '出力中...' : '📥 問診の答えのCSVをダウンロード'}
              </button>
            </div>
            <div className="pt-4 border-t border-gray-200">
              <h3 className="font-bold text-gray-700 mb-1">🧪 検査結果（選択式の14項目）</h3>
              <p className="text-sm text-gray-500 mb-3">Step 3 で選べる検査に対して、症例ごとに登録してある結果の一覧です。登録済みの検査は、AIを使わずにこの結果を表示します。</p>
              <button onClick={exportTestsCsv} disabled={testExporting}
                className="bg-sky-600 text-white px-5 py-3 rounded-xl font-bold text-sm hover:bg-sky-700 disabled:opacity-40 transition">
                {testExporting ? '出力中...' : '📥 検査結果のCSVをダウンロード'}
              </button>
            </div>
            <div className="pt-4 border-t border-gray-200">
              <h3 className="font-bold text-gray-700 mb-1">💡 ヒントと解説（Teaching Point）</h3>
              <p className="text-sm text-gray-500 mb-3">症例ごとに登録してある、問診・診察のヒント、鑑別診断のヒント、採点結果の解説の一覧です。登録済みのものは、AIを使わずに表示します。</p>
              <button onClick={exportGuidesCsv} disabled={guideExporting}
                className="bg-amber-600 text-white px-5 py-3 rounded-xl font-bold text-sm hover:bg-amber-700 disabled:opacity-40 transition">
                {guideExporting ? '出力中...' : '📥 ヒントと解説のCSVをダウンロード'}
              </button>
            </div>
          </div>
        )}

        {/* ==== 設定タブ ==== */}
        {activeTab === 'settings' && (
          <div className="space-y-4 max-w-lg">
            <h2 className="font-bold text-gray-700">アプリ設定</h2>
            <p className="text-sm text-gray-400">現在、設定項目はありません。</p>
          </div>
        )}

      </div>
    </div>
  );
}
