// 問診の定型質問（全症例で共通）。[キー, ボタンの表示, 質問文]
// 答えは case_interview_answers に症例ごとに登録してあり、定型質問だけの送信ならAIを使わずに返す。
export const QUICK_QUESTIONS = [
  ['onset', '発症', 'いつから、どのように始まりましたか？'],
  ['site', '部位・性状', 'どこが、どのような感じでつらいですか？'],
  ['severity', '強さ・経過', 'どのくらいの強さですか？始まってから良くなったり悪くなったりしていますか？'],
  ['modifying', '増悪・軽快', 'どうすると悪くなり、どうすると楽になりますか？'],
  ['associated', 'ほかの症状', 'ほかに気になる症状はありますか？'],
  ['previous', '以前の経験', '以前にも同じようなことはありましたか？'],
  ['pmh', '既往歴', 'これまでにかかった病気や、受けた手術はありますか？'],
  ['meds', '内服薬', '普段飲んでいる薬やサプリメントはありますか？'],
  ['allergy', 'アレルギー', '薬や食べ物のアレルギーはありますか？'],
  ['habits', '飲酒・喫煙', 'お酒やたばこはどのくらいですか？'],
  ['family', '家族歴', 'ご家族に大きな病気をされた方はいますか？'],
  ['social', '生活・仕事', 'お仕事や普段の生活、最近変わったことを教えてください。'],
];
export const QUICK_KEY_BY_TEXT = new Map(QUICK_QUESTIONS.map(([key, , text]) => [text, key]));
export const QUICK_LABEL_BY_KEY = new Map(QUICK_QUESTIONS.map(([key, label]) => [key, label]));
