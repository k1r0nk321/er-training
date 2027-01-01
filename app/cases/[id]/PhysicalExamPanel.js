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
// 全身表示は体位のイラスト、部位の拡大表示は正面・背面の基準図に切り替える体位
const REFERENCE_POSES = new Set(['SEMI', 'LLD', 'RLD', 'LITH', 'HEADHANG', 'LEAN']);
const SIDE_LABEL = { R: '右', L: '左', BOTH: '両側', N: '' };
const STATUS_LABEL = { contraindicated: '禁忌', unable: '評価不能' };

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

// 身体図上でその部位が前面・背面のどちらに描かれているかを調べる
const hotCache = new Map();
function hotIds(view, pose, root) {
  const key = `${view}|${pose}|${root || ''}`;
  if (!hotCache.has(key)) {
    const svg = bodyArt({ view, pose, root, region: null }, regionFor);
    hotCache.set(key, new Set([...svg.matchAll(/data-region="([^"]+)"/g)].map(m => m[1])));
  }
  return hotCache.get(key);
}
// 片面にしか描かれていない部位なら、その面を返す（両面・不明は null）
function onlyView(regionId, pose, root) {
  for (const r of [root, null]) {
    const f = hotIds('front', pose, r).has(regionId);
    const b = hotIds('back', pose, r).has(regionId);
    if (f && !b) return 'front';
    if (b && !f) return 'back';
    if (f && b) return null;
  }
  return null;
}

export default function PhysicalExamPanel({ caseId, onResult, results = [], disabled }) {
  const [pose, setPose] = useState('SUP');
  const [view, setView] = useState('front');
  const [root, setRoot] = useState(null);
  const [region, setRegion] = useState('BODY');
  const [side, setSide] = useState('N');
  const [tool, setTool] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [performingId, setPerformingId] = useState(null);
  const [notice, setNotice] = useState('');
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
    // 前面（または背面）でしか診察できない部位は、選んだ時点で向きを合わせる
    const v = nextRoot === '腰背部' ? 'back'
      : (nextRoot === '腹部' || nextRoot === '咽喉頭') ? 'front'
      : onlyView(id, pose, nextRoot);
    if (v) setView(v);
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
    // 腹臥位は背面、それ以外の体位に変えたときは前面から始める
    if (p === 'PRONE') setView('back');
    else if (p !== 'STAND' && root !== '腰背部') setView('front');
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

  // 候補をタップしたら、その場で診察を実施する
  const perform = async e => {
    if (performingId || disabled) return;
    const current = reg(region);
    const onPoint = keys.has(e.op) && current.id !== e.op;
    const actual = onPoint ? shortName(current.name) : e.opName;
    const examSide = e.side === 'E' ? (['R', 'L'].includes(side) ? side : 'BOTH') : null;
    const sentSide = e.side === 'E' ? examSide : e.side === 'BOTH' ? 'BOTH' : 'N';
    const regionId = POINTS.has(current.id) && keys.has(e.op) ? current.id : null;
    const poss = e.positions.includes('ANY') ? [pose] : e.positions;
    // 体位を変える必要があるときは、なるべく今と同じ系統（臥位・座位・立位）の体位を選ぶ
    const sameGroup = poss.find(x => POSITIONS.get(x)?.tab === POSITIONS.get(pose)?.tab);
    const usedPose = poss.includes(pose) ? pose : (sameGroup || poss[0]);

    setPerformingId(e.id);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await authedFetch('/api/exam', { caseId, examId: e.id, side: sentSide, regionId });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || '所見の取得に失敗しました');
      onResult({
        role: 'exam',
        examId: e.id,
        examName: e.name,
        icon: e.icon,
        site: `${examSide ? SIDE_LABEL[examSide] : ''}${actual}`,
        pose: POSITIONS.get(usedPose)?.name || '',
        status: data.status,
        findings: data.findings || [],
      });
      const opRoot = reg(e.op).root;
      const v = onlyView(regionId || e.op, usedPose, root || (opRoot === '全身' ? null : opRoot));
      if (v) setView(v);
      if (usedPose !== pose) {
        setNotice(`体位を「${POSITIONS.get(usedPose)?.name}」に変更して実施しました。`);
        setPose(usedPose);
        if (usedPose === 'PRONE') setView('back');
      }
    } catch (err) {
      setErrorMsg(err?.message || '所見の取得に失敗しました');
    }
    setPerformingId(null);
  };

  const pinned = pose === 'STAND' ? PINNED_TOOLS_STAND : PINNED_TOOLS;
  const toolOrder = [...pinned, ...master.icons.map(i => i.id).filter(id => !pinned.includes(id))];
  const toolButton = id => {
    const t = ICONS.get(id);
    if (!t) return null;
    const active = tool === id;
    const avail = availableTools.has(id);
    return (
      <button key={id} type="button" title={t.notes || t.name}
        onClick={() => { setTool(active ? null : id); setQuery(''); setToolsOpen(false); }}
        className={`flex flex-col items-center rounded-md border px-0.5 py-1 ${
          active ? 'border-teal-600 bg-teal-50' : avail ? 'border-gray-200 bg-white' : 'border-gray-100 bg-gray-50 opacity-40'
        }`}>
        <img src={iconSrc(id)} alt="" className="w-5 h-5" />
        <span className="text-[9px] leading-tight text-gray-700 text-center">{t.name}</span>
      </button>
    );
  };

  const segBtn = (active, activeCls = 'bg-teal-600 text-white') =>
    `px-2 py-1 text-[11px] font-bold ${active ? activeCls : 'bg-white text-gray-600'}`;
  const miniSelect = '!py-1 !pl-2 !pr-6 !text-[11px] border border-gray-200 rounded-md bg-white';
  const latest = results[results.length - 1];
  const earlier = results.slice(0, -1).reverse();

  return (
    <div className="p-2 border-t border-gray-100 bg-white space-y-2">
      {/* 体位・向き */}
      <div className="flex items-center gap-1.5">
        <div className="flex rounded-md overflow-hidden border border-gray-200">
          {[['SUP', '臥位'], ['SIT', '座位'], ['STAND', '立位']].map(([p, label]) => (
            <button key={p} type="button" onClick={() => changePose(p)} className={segBtn(posGroup === label)}>{label}</button>
          ))}
        </div>
        {groupPositions.length > 1 && (
          <select value={pose} onChange={e => changePose(e.target.value)} className={miniSelect} aria-label="体位の詳細">
            {groupPositions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <div className="flex rounded-md overflow-hidden border border-gray-200 ml-auto">
          {[['front', '前面'], ['back', '背面']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} className={segBtn(view === v, 'bg-gray-700 text-white')}>{label}</button>
          ))}
        </div>
      </div>

      {/* 左：身体図　右：手技 */}
      <div className="grid grid-cols-2 gap-2 h-[300px]">
        <div className="flex flex-col min-h-0 rounded-lg border border-teal-100 bg-gradient-to-br from-teal-50/60 to-gray-50">
          <div className="flex items-center justify-between px-2 pt-1 text-[10px] text-gray-500">
            <span className="truncate" title="左右は患者から見た向き">{root || '全身'}{root && REFERENCE_POSES.has(pose) ? '（基準図）' : ''}<span className="hidden sm:inline">（左右は患者基準）</span></span>
            {root && <button type="button" onClick={() => chooseRegion('BODY')} className="text-teal-700 font-bold underline flex-shrink-0 whitespace-nowrap">全身へ</button>}
          </div>
          <div className="pe-body flex-1 min-h-0 flex items-center justify-center px-1 overflow-hidden"
            onClick={onBodyClick} dangerouslySetInnerHTML={{ __html: bodySvg }} />
          <select value={region} aria-label="部位"
            onChange={e => {
              const id = e.target.value;
              if (id === 'BODY') chooseRegion('BODY');
              else if (reg(id).type === '大部位') chooseRegion(id, 'N');
              else chooseRegion(id, POINTS.get(id)?.side || 'N', true);
            }}
            className={`${miniSelect} m-1`}>
            <option value="BODY">全身</option>
            {!root && ROOTS.map(n => <option key={n} value={regionFor(n)}>{n}</option>)}
            {root && <option value={regionFor(root)}>{root}（全体）</option>}
            {root && detailRegions.map(x => <option key={x.id} value={x.id}>{shortName(x.name)}</option>)}
          </select>
        </div>

        <div className="flex flex-col min-h-0 gap-1">
          <div className="flex items-center gap-1">
            <strong className="text-[11px] text-gray-800 truncate flex-1">{shortName(reg(region).name)}</strong>
            <div className="flex rounded-md overflow-hidden border border-gray-200 flex-shrink-0">
              {[['R', '右'], ['N', '全体'], ['L', '左']].map(([s, label]) => (
                <button key={s} type="button" onClick={() => setSide(s)} className={segBtn(side === s)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setToolsOpen(v => !v)}
              className={`flex-1 min-w-0 flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${tool ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-gray-200 bg-white text-gray-600'}`}>
              {tool && <img src={iconSrc(tool)} alt="" className="w-4 h-4" />}
              <span className="truncate">{tool ? ICONS.get(tool)?.name : '診察の方法で絞る'}</span>
              <span className="ml-auto">{toolsOpen ? '▲' : '▼'}</span>
            </button>
            {tool && <button type="button" onClick={() => setTool(null)} className="text-[11px] text-gray-500 underline flex-shrink-0">解除</button>}
          </div>
          {toolsOpen ? (
            <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-4 gap-1 content-start border border-gray-100 rounded-md p-1">
              {toolOrder.map(toolButton)}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="検索" aria-label="手技名で検索"
                  className="flex-1 min-w-0 !py-1 !px-2 !text-[11px] border border-gray-200 rounded-md" />
                <button type="button"
                  onClick={() => { const next = !showAll; setShowAll(next); if (next) { setSide('N'); setTool(null); } }}
                  className={`text-[11px] px-2 py-1 rounded-md border font-bold flex-shrink-0 ${showAll ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-600 border-gray-200'}`}>
                  全手技
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-md">
                {candidates.length === 0 && (
                  <p className="text-[11px] text-gray-500 p-2">この条件の手技はありません。部位・体位・診察の方法を変えるか「全手技」から探してください。</p>
                )}
                {candidates.map(e => (
                  <button key={e.id} type="button" disabled={disabled || !!performingId} onClick={() => perform(e)}
                    className="w-full flex items-center gap-1.5 px-1.5 py-1.5 text-left hover:bg-teal-50 active:bg-teal-100 disabled:opacity-50">
                    <img src={iconSrc(e.icon)} alt="" className="w-5 h-5 flex-shrink-0" />
                    <span className="flex-1 min-w-0 text-xs font-medium text-gray-800 leading-tight">{e.name}</span>
                    {performingId === e.id
                      ? <span className="text-[10px] text-teal-700 flex-shrink-0">診察中…</span>
                      : !poseAllowed(e) && <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-orange-100 text-orange-700 flex-shrink-0">体位変更</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 所見と患者の反応 */}
      <div className="h-[104px] overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-sm">
        {errorMsg && <p className="text-xs text-red-600 mb-1">{errorMsg}</p>}
        {!latest && !errorMsg && (
          <p className="text-xs text-gray-400">身体図で部位を選び、右の一覧から手技をタップすると、ここに所見と患者の反応が表示されます。</p>
        )}
        {latest && (
          <div>
            <p className="text-[11px] text-gray-500">
              <span className="font-bold text-gray-700">{latest.examName}</span>（{latest.site}・{latest.pose}）
              {STATUS_LABEL[latest.status] && <span className="ml-1 font-bold text-red-600">{STATUS_LABEL[latest.status]}</span>}
            </p>
            {(latest.findings || []).map((f, j) => (
              <div key={j}>
                <p className={`font-medium ${latest.status === 'positive' ? 'text-amber-800' : latest.status === 'normal' || latest.status === 'done' ? 'text-gray-800' : 'text-red-700'}`}>{f.text}</p>
                {f.reaction && <p className="text-xs text-gray-600">患者：「{f.reaction}」</p>}
              </div>
            ))}
            {notice && <p className="text-[11px] text-orange-700 mt-0.5">{notice}</p>}
          </div>
        )}
        {earlier.length > 0 && (
          <div className="mt-1.5 pt-1.5 border-t border-gray-200 space-y-0.5">
            {earlier.map((r, i) => (
              <p key={i} className="text-[11px] text-gray-500">
                <span className="font-bold">{r.examName}</span>（{r.site}）：{(r.findings || []).map(f => f.text).join(' ')}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
