'use client';
import { useMemo, useState } from 'react';
import master from '../../lib/physical-exam/master.json';
import { bodyArt } from '../../lib/physical-exam/body';
import { SYSTEMS, SYSTEM_BY_ID, SPECIAL_LIMIT, tierOf, sysOf } from '../../lib/physical-exam/tiers';
import learning from '../../lib/physical-exam/learning.json';
import { authedFetch } from '../../lib/authed-fetch';

const SPECIALS = master.exams.filter(e => tierOf(e.id) === 'special');
const REGIONS = new Map(master.regions.map(r => [r.id, r]));
const REGION_ID_BY_NAME = new Map(master.regions.map(r => [r.name, r.id]));
const POSITIONS = new Map(master.positions.map(p => [p.id, p]));
const POINTS = new Map(master.points.map(p => [p.id, p]));
const ALIAS_REGIONS = new Set(master.points.map(p => p.matchRegionId).filter(x => x && x !== 'なし'));

const ROOTS = ['頭部', '咽喉頭', '頸部', '胸部', '腹部', '上肢', '腰背部', '下肢', '骨盤・会陰'];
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

// figure：'male'（既定）| 'female' | 'child'
export default function PhysicalExamPanel({ caseId, onResult, results = [], disabled, figure = 'male' }) {
  const [pose, setPose] = useState('SUP');
  const [view, setView] = useState('front');
  const [root, setRoot] = useState(null);
  const [region, setRegion] = useState('BODY');
  const [side, setSide] = useState('N');
  const [sys, setSys] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const [performing, setPerforming] = useState(null);
  const [shownKey, setShownKey] = useState(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [help, setHelp] = useState(null); // 学習ポイントを表示中の手技

  const keys = useMemo(() => regionKeys(region), [region]);
  const basicDone = useMemo(() => new Map(results.filter(r => r.kind === 'basic').map(r => [r.system, r])), [results]);
  const specialDone = useMemo(() => new Map(results.filter(r => r.kind !== 'basic').map(r => [r.key, r])), [results]);
  const remaining = Math.max(0, SPECIAL_LIMIT - specialDone.size);

  const fitsRegion = e => {
    if (region === regionFor(root)) {
      return e.root === root || ((root === '上肢' || root === '下肢') && e.root === '四肢');
    }
    return keys.has(e.op);
  };
  const fitsSide = e => {
    if (side === 'N') return true;
    return (e.side !== 'R' && e.side !== 'L' && e.side !== 'L>R') || e.side === side || (e.side === 'L>R' && side === 'L');
  };
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return SPECIALS.filter(e => `${e.name} ${e.en} ${e.opName} ${e.category}`.toLowerCase().includes(q));
    if (showAll) return SPECIALS;
    if (root) return SPECIALS.filter(e => fitsRegion(e) && fitsSide(e));
    if (sys) return SPECIALS.filter(e => sysOf(e.id) === sys);
    return [];
  }, [root, region, side, sys, showAll, query]);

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
    if (nextRoot) setSys(null);
    setShowAll(false);
    setQuery('');
  };
  const changePose = p => {
    setPose(p);
    if (p === 'STAND') { setRoot(null); setRegion('BODY'); setSide('N'); }
    // 腹臥位は背面、それ以外の体位に変えたときは前面から始める
    if (p === 'PRONE') setView('back');
    else if (root !== '腰背部') setView('front');
  };

  const bodySvg = useMemo(
    () => bodyArt({ view, pose, root, region, figure }, regionFor),
    [view, pose, root, region, figure]
  );
  const onBodyClick = ev => {
    const g = ev.target.closest('.hot');
    if (g) chooseRegion(g.dataset.region, g.dataset.side);
  };

  const detailRegions = useMemo(() => {
    if (!root) return [];
    return master.regions.filter(x =>
      x.root === root && !ALIAS_REGIONS.has(x.id) &&
      ((x.type !== '大部位' && SPECIALS.some(e => e.op === x.id)) || POINTS.has(x.id))
    );
  }, [root]);

  const posGroup = (() => {
    const tab = POSITIONS.get(pose)?.tab || '臥位';
    return tab === '共通' ? '臥位' : tab;
  })();

  const request = async (key, payload, build) => {
    if (performing || disabled) return;
    setPerforming(key);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await authedFetch('/api/exam', { caseId, ...payload });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || '所見の取得に失敗しました');
      onResult(build(data));
      setShownKey(key);
    } catch (err) {
      setErrorMsg(err?.message || '所見の取得に失敗しました');
    }
    setPerforming(null);
  };

  // 系統ごとの基本診察（視診・触診・打診・聴診・測定）をまとめて行う
  const performBasic = s => {
    setSys(s.id);
    setRoot(null); setRegion('BODY'); setSide('N'); setShowAll(false); setQuery('');
    if (s.id === 'back') setView('back');
    else if (pose !== 'PRONE') setView('front');
    const key = `basic:${s.id}`;
    if (basicDone.has(s.id)) { setShownKey(key); setNotice(''); setErrorMsg(''); return; }
    request(key, { system: s.id }, data => {
      const findings = (data.findings || []).map(f => ({
        id: f.id,
        ids: f.ids,
        text: `${f.exam}（${f.site}）：${STATUS_LABEL[f.status] ? `【${STATUS_LABEL[f.status]}】` : ''}${f.text}`,
        reaction: f.reaction,
      }));
      findings.push({ text: findings.length ? 'ほかに明らかな異常を認めない。' : '明らかな異常を認めない。', reaction: null });
      if (data.vitals) findings.push({ text: `来院時バイタル：${data.vitals}`, reaction: null });
      return {
        role: 'exam', kind: 'basic', key, system: s.id,
        examName: `${s.label}の基本診察`, icon: 'steth',
        site: '視診・触診・打診・聴診', pose: 'まとめて実施',
        status: data.status, findings,
      };
    });
  };

  // 特殊手技：候補をタップしたら、その場で実施する（1症例につき SPECIAL_LIMIT 個まで）
  const performSpecial = e => {
    const current = reg(region);
    const onPoint = !!root && keys.has(e.op) && current.id !== e.op;
    const actual = onPoint ? shortName(current.name) : e.opName;
    const examSide = e.side === 'E' ? (['R', 'L'].includes(side) ? side : 'BOTH') : null;
    const sentSide = e.side === 'E' ? examSide : e.side === 'BOTH' ? 'BOTH' : 'N';
    const regionId = !!root && POINTS.has(current.id) && keys.has(e.op) ? current.id : null;
    const key = `${e.id}|${sentSide}|${regionId || ''}`;
    if (specialDone.has(key)) { setShownKey(key); setNotice(''); setErrorMsg(''); return; }
    if (remaining <= 0) { setErrorMsg(`特殊手技は1症例につき${SPECIAL_LIMIT}つまでです。`); return; }
    const poss = e.positions.includes('ANY') ? [pose] : e.positions;
    // 体位を変える必要があるときは、なるべく今と同じ系統（臥位・座位・立位）の体位を選ぶ
    const sameGroup = poss.find(x => POSITIONS.get(x)?.tab === POSITIONS.get(pose)?.tab);
    const usedPose = poss.includes(pose) ? pose : (sameGroup || poss[0]);
    request(key, { examId: e.id, side: sentSide, regionId }, data => {
      const opRoot = reg(e.op).root;
      const v = onlyView(regionId || e.op, usedPose, root || (opRoot === '全身' ? null : opRoot));
      if (v) setView(v);
      if (usedPose !== pose) {
        setNotice(`この手技は「${POSITIONS.get(usedPose)?.name}」で行います（体位を変更しました）。`);
        setPose(usedPose);
        if (usedPose === 'PRONE') setView('back');
      }
      return {
        role: 'exam', kind: 'special', key,
        examId: e.id, examName: e.name, icon: e.icon,
        site: `${examSide ? SIDE_LABEL[examSide] : ''}${actual}`,
        pose: POSITIONS.get(usedPose)?.name || '',
        status: data.status, findings: data.findings || [],
      };
    });
  };

  const segBtn = (active, activeCls = 'bg-teal-600 text-white') =>
    `px-2 py-1 text-[11px] font-bold ${active ? activeCls : 'bg-white text-gray-600'}`;
  const miniSelect = '!py-1 !pl-2 !pr-6 !text-[11px] border border-gray-200 rounded-md bg-white';
  const shown = results.find(r => r.key === shownKey) || results[results.length - 1];
  const listTitle = query ? '検索結果' : showAll ? '全ての特殊手技' : root ? shortName(reg(region).name) : sys ? SYSTEM_BY_ID.get(sys).label : '';

  return (
    <div className="p-2 border-t border-gray-100 bg-white space-y-1.5">
      {/* ① 基本診察：系統ごとに1タップ */}
      <div>
        <p className="text-[11px] font-bold text-gray-700 mb-1">① 基本診察 <span className="font-normal text-gray-500">— タップすると視診・触診・打診・聴診をまとめて行います</span></p>
        <div className="grid grid-cols-7 gap-1">
          {SYSTEMS.map(s => {
            const done = basicDone.has(s.id);
            const busy = performing === `basic:${s.id}`;
            return (
              <button key={s.id} type="button" disabled={disabled || (!!performing && !busy)} onClick={() => performBasic(s)}
                aria-label={`${s.label}の基本診察`}
                className={`rounded-md border px-0.5 py-1.5 text-[11px] font-bold leading-tight disabled:opacity-50 ${
                  sys === s.id ? 'border-teal-600 ring-1 ring-teal-600 ' : 'border-gray-200 '
                }${done ? 'bg-teal-50 text-teal-800' : 'bg-white text-gray-700'}`}>
                {busy ? '…' : done ? '✓' : ''}{s.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* ② 特殊手技：左＝身体図　右＝手技 */}
      <div className="flex items-center gap-1.5">
        <p className="text-[11px] font-bold text-gray-700 flex-1 min-w-0 truncate">② 特殊手技 <span className={`font-bold ${remaining ? 'text-teal-700' : 'text-red-600'}`}>あと{remaining}つ</span><span className="font-normal text-gray-500 hidden sm:inline">（{SPECIAL_LIMIT}つまで。疑う疾患から選ぶ）</span></p>
        <div className="flex rounded-md overflow-hidden border border-gray-200 flex-shrink-0">
          {[['SUP', '臥位'], ['SIT', '座位'], ['STAND', '立位']].map(([p, label]) => (
            <button key={p} type="button" onClick={() => changePose(p)} className={segBtn(posGroup === label, 'bg-gray-500 text-white')}>{label}</button>
          ))}
        </div>
        <div className="flex rounded-md overflow-hidden border border-gray-200 flex-shrink-0">
          {[['front', '前面'], ['back', '背面']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} className={segBtn(view === v, 'bg-gray-700 text-white')}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 h-[250px]">
        <div className="flex flex-col min-h-0 rounded-lg border border-teal-100 bg-gradient-to-br from-teal-50/60 to-gray-50">
          <div className="flex items-center justify-between px-2 pt-1 text-[10px] text-gray-500">
            <span className="truncate" title="左右は患者から見た向き">{root || '全身'}・{POSITIONS.get(pose)?.name}{root && REFERENCE_POSES.has(pose) ? '（基準図）' : ''}</span>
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
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="手技名で検索" aria-label="手技名で検索"
              className="flex-1 min-w-0 !py-1 !px-2 !text-[11px] border border-gray-200 rounded-md" />
            <button type="button" onClick={() => setShowAll(v => !v)}
              className={`text-[11px] px-2 py-1 rounded-md border font-bold flex-shrink-0 ${showAll ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-600 border-gray-200'}`}>
              全て
            </button>
          </div>
          <div className="flex items-center gap-1 min-h-[24px]">
            <strong className="text-[11px] text-gray-800 truncate flex-1">{listTitle}</strong>
            {root && !query && !showAll && (
              <div className="flex rounded-md overflow-hidden border border-gray-200 flex-shrink-0">
                {[['R', '右'], ['N', '全体'], ['L', '左']].map(([s, label]) => (
                  <button key={s} type="button" onClick={() => setSide(s)} className={segBtn(side === s)}>{label}</button>
                ))}
              </div>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-md">
            {candidates.length === 0 && (
              <p className="text-[11px] text-gray-500 p-2">
                {root || sys || query
                  ? 'この条件の特殊手技はありません。'
                  : '身体図で部位をタップするか、手技名で検索すると、特殊手技の候補が出ます。'}
              </p>
            )}
            {candidates.map(e => {
              const doneKeys = [...specialDone.keys()].some(k => k.startsWith(`${e.id}|`));
              const needPose = !e.positions.includes('ANY') && !e.positions.includes(pose);
              const busy = performing && performing.startsWith(`${e.id}|`);
              return (
                <div key={e.id} className={`flex items-stretch ${doneKeys ? 'bg-teal-50/60' : ''}`}>
                  <button type="button" disabled={disabled || !!performing} onClick={() => performSpecial(e)}
                    className="flex-1 min-w-0 flex items-center gap-1.5 pl-1.5 pr-1 py-1.5 text-left hover:bg-teal-50 active:bg-teal-100 disabled:opacity-50">
                    <img src={iconSrc(e.icon)} alt="" className="w-5 h-5 flex-shrink-0" />
                    <span className="flex-1 min-w-0 text-xs font-medium text-gray-800 leading-tight">{doneKeys ? '✓ ' : ''}{e.name}</span>
                    {busy
                      ? <span className="text-[10px] text-teal-700 flex-shrink-0">診察中…</span>
                      : needPose && <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-orange-100 text-orange-700 flex-shrink-0">{POSITIONS.get(e.positions[0])?.name}</span>}
                  </button>
                  <button type="button" onClick={() => setHelp(e)} aria-label={`${e.name}の学習ポイント`}
                    className="flex-shrink-0 w-8 flex items-center justify-center hover:bg-indigo-50 active:bg-indigo-100">
                    <span className="w-5 h-5 rounded-full border border-indigo-300 bg-white text-indigo-600 text-[11px] font-bold leading-[18px] text-center">?</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 所見と患者の反応 */}
      <div className="h-[128px] overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-2 text-sm" aria-label="診察の所見">
        {errorMsg && <p className="text-xs text-red-600 mb-1">{errorMsg}</p>}
        {!shown && !errorMsg && (
          <p className="text-xs text-gray-400">①で系統をタップすると、その系統の異常所見がまとめてここに出ます。②では、疑う疾患に合わせて特殊手技を{SPECIAL_LIMIT}つまで選べます。</p>
        )}
        {shown && (
          <div>
            <p className="text-[11px] text-gray-500">
              <span className="font-bold text-gray-700">{shown.examName}</span>（{shown.site}{shown.kind === 'basic' ? '' : `・${shown.pose}`}）
              {STATUS_LABEL[shown.status] && <span className="ml-1 font-bold text-red-600">{STATUS_LABEL[shown.status]}</span>}
            </p>
            {(shown.findings || []).map((f, j) => (
              <div key={j}>
                <p className={`leading-snug ${f.id ? 'font-medium text-amber-800' : shown.status === 'contraindicated' || shown.status === 'unable' ? 'font-medium text-red-700' : 'text-gray-700'} ${shown.kind === 'basic' ? 'text-[13px]' : ''}`}>{f.text}</p>
                {f.reaction && <p className="text-xs text-gray-600">患者：「{f.reaction}」</p>}
              </div>
            ))}
            {notice && <p className="text-[11px] text-orange-700 mt-0.5">{notice}</p>}
          </div>
        )}
      </div>

      {/* 学習ポイントのポップアップ（見るだけでは回数を消費しない） */}
      {help && (() => {
        const lp = learning[help.id] || {};
        const rows = [
          ['やり方', lp.how],
          ['陽性・異常の所見', lp.positive],
          ['意味', lp.meaning],
          ['コツ・注意', lp.tip],
          ['観察する項目', help.items],
          ['声かけ', help.instruction],
          ['体位', help.positions.map(x => POSITIONS.get(x)?.name || x).join('・').replace('ANY', 'どの体位でも可')],
        ].filter(([, v]) => v);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog" aria-modal="true"
            aria-label={`${help.name}の学習ポイント`} onClick={() => setHelp(null)}>
            <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-xl bg-white shadow-xl" onClick={ev => ev.stopPropagation()}>
              <div className="flex items-start gap-2 px-4 pt-3 pb-2 border-b border-gray-100">
                <img src={iconSrc(help.icon)} alt="" className="w-7 h-7 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-gray-800 leading-tight">{help.name}</h4>
                  <p className="text-xs text-gray-500">{help.en}</p>
                </div>
                <button type="button" onClick={() => setHelp(null)} aria-label="閉じる" className="text-gray-400 text-xl leading-none px-1">×</button>
              </div>
              <dl className="px-4 py-3 space-y-2">
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[11px] font-bold text-indigo-700">{k}</dt>
                    <dd className="text-sm text-gray-800 leading-snug">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="px-4 pb-3 text-[11px] text-gray-400">学習ポイントを見ても、特殊手技の回数は減りません。</p>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
