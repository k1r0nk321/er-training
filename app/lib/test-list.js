// Step 3 で選べる検査（選択式）。結果は case_test_results に症例ごとに登録してあり、登録済みならAIを使わずに返す。
export const EXAM_LIST = [
  { id: 'blood_gas', label: '血液ガス', category: '血液' },
  { id: 'blood_test', label: '一般採血', category: '血液' },
  { id: 'urinalysis', label: '検尿', category: '血液' },
  { id: 'ecg', label: '心電図', category: '生理' },
  { id: 'chest_xray', label: '胸部X線', category: '画像' },
  { id: 'abdominal_xray', label: '腹部X線', category: '画像' },
  { id: 'echo_cardiac', label: '心エコー', category: '画像' },
  { id: 'echo_abdominal', label: '腹部エコー', category: '画像' },
  { id: 'ct_head', label: '頭部単純CT', category: 'CT' },
  { id: 'ct_chest', label: '胸部単純CT', category: 'CT' },
  { id: 'ct_chest_contrast', label: '胸部造影CT', category: 'CT' },
  { id: 'ct_abdomen', label: '腹部単純CT', category: 'CT' },
  { id: 'ct_abdomen_contrast', label: '腹部造影CT', category: 'CT' },
  { id: 'mri_head', label: '頭部MRI', category: 'MRI' },
];
