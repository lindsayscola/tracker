// Every question in the app. Keep this short on purpose.
// Answers are stored raw. Unanswered = undefined (missing), never counted as 0.

export const SEV_BANDS = [[1, 2, 'Very mild'], [3, 4, 'Mild'], [5, 6, 'Moderate'], [7, 8, 'Severe'], [9, 10, 'Very severe']];
export function bandLabel(item, v) {
  if (typeof v !== 'number' || !item.sev) return '';
  const b = SEV_BANDS.find(([a, z]) => v >= a && v <= z);
  return b ? b[2] : '';
}

const rate = (id, label, lo, hi) => ({ id, label, type: 'rating', min: 1, max: 10, lo, hi });
export const SEVERITY = { id: 'severity', type: 'rating', min: 1, max: 10, lo: 'Very mild', hi: 'Very severe', sev: true };

export const MORNING = [
  { id: 'asleep', label: 'Fell asleep at', type: 'time' },
  { id: 'waketime', label: 'Woke up at', type: 'time' },
  { id: 'awake_night', label: 'Awake in the middle of the night?', type: 'yesno' },
  { id: 'awake_minutes', label: 'About how long, in total?', type: 'minutes', unit: 'min', chips: [15, 30, 60, 90, 120], when: (get) => get('awake_night') === 'yes' },
  { id: 'hours', type: 'hours' },
  { id: 'hallu', label: 'Hallucinations or sleep paralysis?', type: 'yesno' },
  { id: 'night_bathroom', label: 'Bathroom visits overnight', type: 'count' },
];

export const EVENING = [
  rate('day_sleepiness', 'Sleepiness', 'None', 'High'),
  { id: 'falloff', label: 'Afternoon or evening fall-off?', type: 'yesno' },
  { id: 'falloff_time', label: 'Around what time?', type: 'time', when: (get) => get('falloff') === 'yes' },
  rate('brainfog', 'Brain fog', 'None', 'High'),
  rate('mood', 'Mood', 'Very low', 'Very good'),
  { id: 'cat_count', label: 'Cataplexy', type: 'count' },
  { id: 'attacks', label: 'Sleep attacks', type: 'count' },
  { id: 'nap_count', label: 'Naps', type: 'count' },
  { id: 'sideEffects', label: 'Side effects', help: 'Tap any you had today.', type: 'sideEffects' },
  { id: 'day_notes', label: 'Notes (optional)', type: 'text' },
];

export const BASELINE = [
  { id: 'sleep_hours', label: 'Hours of sleep on a typical night', type: 'number', unit: 'hours', step: 0.25 },
  { id: 'night_bathroom', label: 'Bathroom visits on a typical night', type: 'number', unit: 'per night', step: 0.5 },
  { id: 'b_awake_week', label: 'Nights awake in the middle of the night', type: 'number', unit: 'nights a week' },
  { id: 'b_hallu_week', label: 'Nights with hallucinations or sleep paralysis', type: 'number', unit: 'nights a week' },
  rate('day_sleepiness', 'Sleepiness on a typical day', 'None', 'High'),
  rate('brainfog', 'Brain fog on a typical day', 'None', 'High'),
  rate('mood', 'Mood on a typical day', 'Very low', 'Very good'),
  { id: 'b_cat_week', label: 'Cataplexy episodes', type: 'number', unit: 'a week' },
  { id: 'b_attacks_week', label: 'Sleep attacks', type: 'number', unit: 'a week' },
  { id: 'b_naps_week', label: 'Naps', type: 'number', unit: 'a week' },
  { id: 'sideEffects', label: 'Symptoms you already had', help: 'Tap any you had before starting, so new ones stand out.', type: 'sideEffects' },
];

export const FORMS = { morning: MORNING, evening: EVENING, baseline: BASELINE };
export const TITLES = { morning: 'Morning', evening: 'Evening', baseline: 'Before Orzeyful' };

// [group, items, shown up front?]
export const SIDE_EFFECT_GROUPS = [
  ['Bladder', [['se_urgency', 'Sudden urgency'], ['se_urinary_freq', 'Going often'], ['se_hesitancy', 'Trouble starting'], ['se_incomplete', 'Not emptying fully'], ['se_leakage', 'Leaking'], ['se_dysuria', 'Pain or burning']], true],
  ['Other', [['se_insomnia', 'Insomnia'], ['se_headache', 'Headache'], ['se_nausea', 'Nausea'], ['se_saliva', 'Extra saliva'], ['se_anxiety', 'Anxiety'], ['se_irritability', 'Irritability'], ['se_jitter', 'Jittery or wired'], ['se_palpitations', 'Heart palpitations']], true],
  ['More', [['se_abdominal', 'Abdominal discomfort'], ['se_constipation', 'Constipation'], ['se_appetite_down', 'Less appetite'], ['se_appetite_up', 'More appetite'], ['se_tremor', 'Hand tremors'], ['se_tingling', 'Tingling'], ['se_restless', 'Restlessness'], ['se_rash', 'Rash'], ['se_muscle_pain', 'Muscle pain'], ['se_muscle_weak', 'Muscle weakness'], ['se_wired', 'Overstimulated']], false],
];
export const BLADDER = new Set(SIDE_EFFECT_GROUPS[0][1].map(([id]) => id));

export function allSideEffects(settings) {
  const hidden = settings?.hidden || {};
  const list = [];
  for (const [group, items, front] of SIDE_EFFECT_GROUPS) for (const [id, label] of items) list.push({ id, label, group, front, archived: !!hidden[id] });
  for (const c of settings?.customSymptoms || []) list.push({ id: c.id, label: c.label, group: 'Other', front: true, custom: true, archived: !!c.archived });
  return list;
}

// Shown only when a related side effect is checked.
export function safetyNotes(se) {
  const has = (id) => se[id] !== undefined && se[id] !== 0;
  const out = [];
  if ([...BLADDER].some(has)) out.push('Get medical help right away if you can’t pee at all, or have fever, back pain, severe lower belly pain, or blood in your urine.');
  if (has('se_muscle_pain') || has('se_muscle_weak')) out.push('If your urine is dark (tea or cola colored), get medical care today.');
  if (has('se_palpitations')) out.push('For chest pain or fainting, call 911.');
  if (Object.values(se).some((v) => typeof v === 'number' && v >= 8)) out.push('You rated something as severe. Contact your prescriber about it.');
  return out;
}
