// 診察手技の分類
//  - 系統（sys）：基本診察を「まとめて実施」する単位
//  - 区分（tier）：basic＝系統の基本診察に含まれる／special＝自分で選んで行う特殊手技／action＝所見のない共通行動
import master from './master.json';

export const SYSTEMS = [
  { id: 'general', name: '全身', label: '全身・バイタル', root: null },
  { id: 'head', name: '頭頸部', label: '頭頸部', root: '頭部' },
  { id: 'chest', name: '胸部', label: '胸部', root: '胸部' },
  { id: 'abdomen', name: '腹部', label: '腹部', root: '腹部' },
  { id: 'back', name: '背部', label: '背部・脊柱', root: '腰背部' },
  { id: 'limbs', name: '四肢', label: '四肢', root: null },
  { id: 'neuro', name: '神経', label: '神経', root: null },
];
export const SYSTEM_BY_ID = new Map(SYSTEMS.map(s => [s.id, s]));
export const SPECIAL_LIMIT = 5;

const CATEGORY_SYSTEM = {
  '全身・バイタル': 'general', '高齢者': 'general',
  '頭頸部': 'head', '口腔・咽喉頭': 'head', '頸部': 'head',
  '胸部・循環': 'chest', '胸部・呼吸': 'chest', '乳房・腋窩': 'chest',
  '腹部': 'abdomen', '直腸診': 'abdomen', '鼠径・男性生殖器': 'abdomen', '女性生殖器・妊婦': 'abdomen',
  '脳神経': 'neuro', '神経・上肢運動': 'neuro', '神経・下肢運動': 'neuro', '神経・感覚': 'neuro',
  '神経・反射': 'neuro', '髄膜刺激・意識認知': 'neuro', '起立・歩行': 'neuro',
  '四肢・関節': 'limbs', '脊柱・腰背部': 'back',
};

// 視診・触診・打診・聴診・測定に使う道具
const BASIC_ICONS = new Set([
  'eye', 'hand', 'steth', 'fist', 'light', 'depressor', 'smell',
  'thermometer', 'timer', 'oximeter', 'bp', 'measure',
]);
// 基本診察に含めない領域（羞恥への配慮が要る診察・生活機能評価）
const SPECIAL_CATEGORIES = new Set(['直腸診', '鼠径・男性生殖器', '女性生殖器・妊婦', '乳房・腋窩', '高齢者']);
// 神経のスクリーニング（意識・瞳孔・眼球運動・顔面・構音・Barré・項部硬直）
const NEURO_BASIC = new Set([
  'EX_GCS', 'EX_JCS', 'EX_CONSCIOUS_RESPONSE', 'EX_ORIENTATION',
  'EX_DIRECT', 'EX_EOM', 'EX_SMILE', 'EX_DYSARTHRIA',
  'EX_BARRE_UPPER', 'EX_BARRE_LOWER', 'EX_NECK_STIFF',
]);
// 規則の例外
const FORCE_BASIC = new Set([
  'EX_BP_AUTO', 'EX_CRT', 'EX_CHEST_PALP', 'EX_SHOULDER_PALP', 'EX_HIP_EYE', 'EX_HIP_PALP', 'EX_PRESSURE_ULCER',
]);
const FORCE_SPECIAL = new Set([
  'EX_CVA', 'EX_LIVER_TAP', 'EX_SPLEEN_TAP', 'EX_SHIFTING', 'EX_SUCCUSSION', 'EX_SPINE_PERC',
  'EX_ABI', 'EX_THIGH_BP', 'EX_FEM', 'EX_HEIGHT', 'EX_WEIGHT', 'EX_BMI',
]);

function classify(e) {
  if (e.category === '共通診察行動') return { sys: 'general', tier: 'action' };
  let sys = CATEGORY_SYSTEM[e.category] || 'general';
  if (e.category === '全身・バイタル' && e.root === '下肢') sys = 'limbs';
  let tier;
  if (FORCE_BASIC.has(e.id)) tier = 'basic';
  else if (FORCE_SPECIAL.has(e.id)) tier = 'special';
  else if (sys === 'neuro') tier = NEURO_BASIC.has(e.id) ? 'basic' : 'special';
  else if (SPECIAL_CATEGORIES.has(e.category)) tier = 'special';
  else tier = BASIC_ICONS.has(e.icon) && e.level !== '追加手技' ? 'basic' : 'special';
  return { sys, tier };
}

export const EXAM_CLASS = new Map(master.exams.map(e => [e.id, classify(e)]));
export const tierOf = id => EXAM_CLASS.get(id)?.tier || 'special';
export const sysOf = id => EXAM_CLASS.get(id)?.sys || 'general';
