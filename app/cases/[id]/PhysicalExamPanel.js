'use client';
import { useMemo, useState } from 'react';
import master from '../../lib/physical-exam/master.json';
import { bodyArt } from '../../lib/physical-exam/body';
import { authedFetch } from '../../lib/authed-fetch';

const EXAMS = master.exams;
const REGIONS = new Map(master.regions.map(r => [r.id, r]));
const REGION_ID_BY_NAME = new Map(master.regions.map(r => [r.name, r.id]));
const POSITIONS = new Map(master.positions.map(p => [p.id, p]));
const ICONS = new Map(master.icons.map(i => [i.id, i]));
const POINTS = new Map(master.points.map(p => [p.id, p]));
const ALIAS_REGIONS = new Set(master.points.map(p => p.matchRegionId).filter(x => x && x !== 'なし'));

const ROOTS = ['頭部', '咽喉頭', '頸部', '胸部', '腹部', '上肢', '腰背部', '下肢', '骨盤・会陰'];
const PINNED_TOOLS = ['eye', 'hand', 'fist', 'steth', 'move', 'special', 'light', 'finger', 'pin', 'muscle', 'hammer', 'fork'];
const PINNED_TOOLS_STAND = ['eye', 'hand', 'walk', 'heel', 'balance', 'rise', 'move', 'muscle', 'special', 'timer', 'bp', 'measure'];
const SIDE_LABEL = { R: '右', L: '左', BOTH: '両側', N: '' };

const regionFor = name => REGION_ID_BY_NAME.get(name) || null;
const reg = id => REGIONS.get(id) || REGIONS.get('BODY');
const shortName = name => name.replace('腹部9区：', '');
const iconSrc = id => `/exam-icons/${id}.svg`;

// 選択中の部位と、その親部位・一致部位（タップ点の場合）
function regionKeys(regionId) {
  const keys = new Set([regionId]);
  const p = POINTS.get(regionId);
  if (p) {
    keys.add(p.parentId);
    if (p.matchRegionId && p.matchRegionId !== 'なし') keys.add(p.matchRegionId);
  }
  return keys;
}

export default function PhysicalExamPanel({ caseId, onResult, disabled }) {
  const [pose, setPose] = useState('SUP');
  const [view, setView] = useState('front');
  const [root, setRoot] = useState(null);
  const [region, setRegion] = useState('BODY');
  const [side, setSide] = useState('N');
  const [tool, setTool] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [moreTools, setMoreTools] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [pending, setPending] = useState(null);
  const [dialogPose, setDialogPose] = useState('SUP');
  const [dialogSide, setDialogSide] = useState('BOTH');
  const [performing, setPerforming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const keys = useMemo(() => regionKeys(region), [region]);
  const poseAllowed = e => e.positions.includes('ANY') || e.positions.includes(pose);
  const fitsRegion = e => {
    if (showAll) return true;
    if (!root) {
      return region === 'BODY'
        ? (e.root === '全身' || e.op === 'BODY' || (pose === 'STAND' && e.positions.includes('STAND')))
        : keys.has(e.op);
    }
    if (region === regionFor(root)) {
      return e.root === root || ((root === '上肢' || root === '下肢') && e.root === '四肢');
    }
    return keys.has(e.op);
  };
  const fitsSide = e => {
    if (side === 'N') return true;
    return (e.side !== 'R' && e.side !== 'L' && e.side !== 'L>R') || e.side === side || (e.side === 'L>R' && side === 'L');
  };
  const filterExams = ({ ignoreTool = false, ignorePose = false } = {}) => {
    const q = query.trim().toLowerCase();
    return EXAMS.filter(e =>
      fitsRegion(e) &&
      (ignoreTool || !tool || e.icon === tool) &&
      fitsSide(e) &&
      (ignorePose || poseAllowed(e)) &&
      (!q || `${e.name} ${e.en} ${e.opName} ${e.category}`.toLowerCase().includes(q))
    );
  };

  const candidates = useMemo(() => {
    const strict = filterExams();
    const anyPose = filterExams({ ignorePose: true });
    if (!strict.length && anyPose.length) return anyPose;
    if (showAll || query) return anyPose;
    return strict;
  }, [pose, root, region, side, tool, showAll, query]);
  const availableTools = useMemo(
    () => new Set(filterExams({ ignoreTool: true }).map(e => e.icon)),
    [pose, root, region, side, showAll, query]
  );

  const chooseRegion = (id, s = 'N', retainRoot = false) => {
    if (!id || !REGIONS.has(id)) return;
    const r = reg(id);
    let nextRoot = r.id === 'BODY' ? null : r.type === '大部位' ? r.name : (retainRoot ? root : r.root);
    if (nextRoot === '全身') nextRoot = null;
    if (nextRoot === '腰背部') setView('back');
    if (nextRoot === '腹部' || nextRoot === '咽喉頭') setView('front');
    setRegion(id);
    setRoot(nextRoot);
    setSide(['R', 'L'].includes(s) ? s : 'N');
    setShowAll(false);
    setQuery('');
  };
  const changePose = p => {
    setPose(p);
    setQuery('');
    if (p === 'STAND') {
      setRoot(null); setRegion('BODY'); setTool(null); setSide('N'); setShowAll(false); setView('front');
    }
    if (p === 'PRONE') setView('back');
  };

  const bodySvg = useMemo(
    () => bodyArt({ view, pose, root, region }, regionFor),
    [view, pose, root, region]
  );
  const onBodyClick = ev => {
    const g = ev.target.closest('.hot');
    if (g) chooseRegion(g.dataset.region, g.dataset.side);
  };

  const detailRegions = useMemo(() => {
    if (!root) return [];
    return master.regions.filter(x =>
      x.root === root && !ALIAS_REGIONS.has(x.id) &&
      ((x.type !== '大部位' && EXAMS.some(e => e.op === x.id)) || POINTS.has(x.id))
    );
  }, [root]);

  const posGroup = (() => {
    const tab = POSITIONS.get(pose)?.tab || '臥位';
    return tab === '共通' ? '臥位' : tab;
  })();
  const groupPositions = master.positions.filter(p => p.tab === posGroup);

  const openExam = e => {
    const current = reg(region);
    const onPoint = keys.has(e.op) && current.id !== e.op;
    const actual = onPoint ? shortName(current.name) : e.opName;
    const defaultSide =
      e.side === 'R' ? 'R'
      : (e.side === 'L' || e.side === 'L>R') ? 'L'
      : e.side === 'BOTH' ? 'BOTH'
      : e.side === 'E' ? (['R', 'L'].includes(side) ? side : 'BOTH')
      : 'N';
    const poss = e.positions.includes('ANY') ? [pose] : e.positions;
    setDialogPose(poss.includes(pose) ? pose : poss[0]);
    setDialogSide(defaultSide);
    setErrorMsg('');
    setPending({
      exam: e,
      actual,
      poss,
      regionId: POINTS.has(current.id) && keys.has(e.op) ? current.id : null,
    });
  };

  const perform = async () => {
    if (!pending || performing) return;
    const { exam, actual, regionId } = pending;
    const sentSide = exam.side === 'E' ? dialogSide : exam.side === 'BOTH' ? 'BOTH' : 'N';
    setPerforming(true);
    setErrorMsg('');
    try {
      const res = await authedFetch('/api/exam', { caseId, examId: exam.id, side: sentSide, regionId });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || '所見の取得に失敗しました');
      const sideText = exam.side === 'E' ? SIDE_LABEL[dialogSide] : '';
      onResult({
        role: 'exam',
        examId: exam.id,
        examName: exam.name,
        icon: exam.icon,
        site: `${sideText}${actual}`,
        pose: POSITIONS.get(dialogPose)?.name || '',
        status: data.status,
        findings: data.findings || [],
      });
      setPose(dialogPose);
      setPending(null);
    } catch (err) {
      setErrorMsg(err?.message || '所見の取得に失敗しました');
    }
    setPerforming(false);
  };

  const pinned = pose === 'STAND' ? PINNED_TOOLS_STAND : PINNED_TOOLS;
  const toolButton = id => {
    const t = ICONS.get(id);
    if (!t) return null;
    const active = tool === id;
    const avail = availableTools.has(id);
    return (
      <button key={id} type="button" title={t.notes || t.name}
        onClick={() => { setTool(active ? null : id); setQuery(''); }}
        className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 transition ${
          active ? 'border-teal-600 bg-teal-50' : avail ? 'border-gray-200 bg-white hover:border-teal-300' : 'border-gray-100 bg-gray-50 opacity-40'
        }`}>
        <img src={iconSrc(id)} alt="" className="w-7 h-7" />
        <span className="text-[10px] leading-tight text-gray-700 text-center">{t.name}</span>
      </button>
    );
  };

  return (
    <div className="p-3 border-t border-gray-100 bg-white space-y-3">
      {/* 体位・向き */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg overflow-hidden border border-gray-200">
          {[['SUP', '臥位'], ['SIT', '座位'], ['STAND', '立位']].map(([p, label]) => (
            <button key={p} type="button" onClick={() => changePose(p)}
              className={`px-3 py-1.5 text-xs font-bold ${posGroup === label ? 'bg-teal-600 text-white' : 'bg-white text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
        {groupPositions.length > 1 && (
          <select value={pose} onChange={e => changePose(e.target.value)}
            className="!py-1 !px-2 !text-xs border border-gray-200 rounded-lg bg-white">
            {groupPositions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <div className="flex rounded-lg overflow-hidden border border-gray-200 ml-auto">
          {[['front', '前面'], ['back', '背面']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setView(v)}
              className={`px-3 py-1.5 text-xs font-bold ${view === v ? 'bg-gray-700 text-white' : 'bg-white text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 身体図 */}
      <div className="rounded-xl border border-teal-100 bg-gradient-to-br from-teal-50/60 to-gray-50">
        <div className="flex items-center justify-between px-3 pt-2 text-xs text-gray-500">
          <span>{POSITIONS.get(pose)?.name}・{root || '全身'}<span className="ml-2 text-gray-400">患者の右・左が基準</span></span>
          {root && (
            <button type="button" onClick={() => chooseRegion('BODY')} className="text-teal-700 font-bold underline">全身に戻る</button>
          )}
        </div>
        <div className={`pe-body ${root ? 'h-64' : 'h-80'} flex items-center justify-center px-1 pt-1 overflow-hidden`}
          onClick={onBodyClick} dangerouslySetInnerHTML={{ __html: bodySvg }} />
        <div className="flex flex-wrap gap-1.5 px-3 pb-3 pt-1">
          {!root && ROOTS.map(n => (
            <button key={n} type="button" onClick={() => chooseRegion(regionFor(n), 'N')}
              className="text-xs px-2.5 py-1 rounded-full border border-teal-200 bg-white text-teal-800 font-medium hover:bg-teal-50">
              {n}
            </button>
          ))}
          {root && (
            <>
              <button type="button" onClick={() => chooseRegion(regionFor(root), 'N', true)}
                className={`text-xs px-2.5 py-1 rounded-full border font-medium ${region === regionFor(root) ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-teal-800 border-teal-200'}`}>
                {root}（全体）
              </button>
              {detailRegions.map(x => (
                <button key={x.id} type="button"
                  onClick={() => chooseRegion(x.id, POINTS.get(x.id)?.side || 'N', true)}
                  className={`text-xs px-2.5 py-1 rounded-full border font-medium ${region === x.id ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-teal-800 border-teal-200'}`}>
                  {shortName(x.name)}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* 選択部位・左右 */}
      <div className="flex items-center gap-2 text-xs">
        <span className="text-gray-500">選択部位</span>
        <strong className="text-gray-800">{shortName(reg(region).name)}</strong>
        <div className="flex rounded-lg overflow-hidden border border-gray-200 ml-auto">
          {[['R', '右'], ['N', '全体'], ['L', '左']].map(([s, label]) => (
            <button key={s} type="button" onClick={() => setSide(s)}
              className={`px-3 py-1 font-bold ${side === s ? 'bg-teal-600 text-white' : 'bg-white text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 診察マーク */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-xs font-bold text-gray-700">診察の方法{tool ? `：${ICONS.get(tool)?.name}` : '（選ぶと候補を絞り込めます）'}</p>
          <div className="flex gap-3 text-xs">
            {tool && <button type="button" onClick={() => setTool(null)} className="text-gray-500 underline">解除</button>}
            <button type="button" onClick={() => setMoreTools(v => !v)} className="text-teal-700 underline">{moreTools ? '閉じる' : '全39種類'}</button>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1.5">{pinned.map(toolButton)}</div>
        {moreTools && (
          <div className="grid grid-cols-6 gap-1.5 mt-1.5">
            {master.icons.filter(i => !pinned.includes(i.id)).map(i => toolButton(i.id))}
          </div>
        )}
      </div>

      {/* 候補 */}
      <div>
        <div className="flex items-center gap-2 mb-1.5">
          <input type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="手技名から検索"
            className="flex-1 !py-1.5 !px-3 !text-sm border border-gray-200 rounded-lg" />
          <button type="button"
            onClick={() => { const next = !showAll; setShowAll(next); if (next) { setSide('N'); setTool(null); } }}
            className={`text-xs px-3 py-2 rounded-lg border font-bold flex-shrink-0 ${showAll ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-600 border-gray-200'}`}>
            {showAll ? '部位別に戻す' : '全手技'}
          </button>
        </div>
        <p className="text-xs text-gray-400 mb-1">実施する診察（{candidates.length}件）</p>
        {candidates.length === 0 ? (
          <div className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 text-center">
            この条件の手技はありません。体位・部位・診察の方法を変更するか、「全手技」から探してください。
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-lg">
            {candidates.map(e => (
              <button key={e.id} type="button" disabled={disabled} onClick={() => openExam(e)}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-left hover:bg-teal-50 disabled:opacity-40">
                <img src={iconSrc(e.icon)} alt="" className="w-6 h-6 flex-shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-800 truncate">{e.name}</span>
                  <span className="block text-[11px] text-gray-400 truncate">{e.opName}・{e.iconName}</span>
                </span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${poseAllowed(e) ? 'bg-teal-100 text-teal-800' : 'bg-orange-100 text-orange-700'}`}>
                  {poseAllowed(e) ? '実施' : '体位変更'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 実施ダイアログ */}
      {pending && (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-end sm:items-center justify-center p-3"
          onClick={() => !performing && setPending(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-4 space-y-3 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <img src={iconSrc(pending.exam.icon)} alt="" className="w-8 h-8" />
                <h3 className="font-bold text-gray-800">{pending.exam.name}</h3>
              </div>
              <button type="button" onClick={() => setPending(null)} className="text-gray-400 text-xl leading-none" aria-label="閉じる">×</button>
            </div>
            <p className="text-xs text-gray-500">診察部位：<strong className="text-gray-800">{pending.actual}</strong>（{pending.exam.iconName}）</p>
            <div className="flex flex-wrap gap-3 text-sm">
              <label className="flex items-center gap-1.5 text-xs text-gray-600">体位
                <select value={dialogPose} onChange={e => setDialogPose(e.target.value)}
                  className="!py-1 !px-2 !text-sm border border-gray-200 rounded-lg bg-white">
                  {pending.poss.map(p => <option key={p} value={p}>{POSITIONS.get(p)?.name}</option>)}
                </select>
              </label>
              {pending.exam.side === 'E' && (
                <label className="flex items-center gap-1.5 text-xs text-gray-600">診察側
                  <select value={dialogSide} onChange={e => setDialogSide(e.target.value)}
                    className="!py-1 !px-2 !text-sm border border-gray-200 rounded-lg bg-white">
                    <option value="R">右</option>
                    <option value="L">左</option>
                    <option value="BOTH">両側</option>
                  </select>
                </label>
              )}
            </div>
            {dialogPose !== pose && (
              <p className="text-xs text-orange-700 bg-orange-50 rounded-lg px-3 py-2">この手技は体位を「{POSITIONS.get(dialogPose)?.name}」に変更して実施します。</p>
            )}
            <button type="button" onClick={() => setShowGuide(v => !v)} className="text-xs text-teal-700 underline">
              {showGuide ? '手技の説明を隠す' : '手技の説明を見る（声かけ・確認する所見）'}
            </button>
            {showGuide && (
              <div className="text-xs text-gray-600 bg-gray-50 rounded-lg p-3 space-y-1">
                {pending.exam.instruction && <p><span className="font-bold">患者への声かけ（例）：</span>{pending.exam.instruction}</p>}
                {pending.exam.items && <p><span className="font-bold">確認する所見：</span>{pending.exam.items}</p>}
                {pending.exam.safety && <p><span className="font-bold">注意：</span>{pending.exam.safety}</p>}
                {pending.exam.level && <p className="text-gray-400">区分：{pending.exam.level}</p>}
              </div>
            )}
            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setPending(null)} disabled={performing}
                className="flex-1 border border-gray-300 text-gray-600 py-2.5 rounded-xl font-bold text-sm">戻る</button>
              <button type="button" onClick={perform} disabled={performing}
                className="flex-[2] bg-teal-600 text-white py-2.5 rounded-xl font-bold text-sm hover:bg-teal-700 disabled:opacity-40">
                {performing ? '診察中...' : '🩺 診察を実施'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
