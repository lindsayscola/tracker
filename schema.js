import { settings } from './db.js';

// Question definitions. Values are always stored raw; `good` says which direction is better.
// Unanswered = undefined (missing). 'na' = not applicable. 'unk' = unknown (baseline only).

// ---------- scale helpers ----------
const fn = (id, label, lo, hi, extra = {}) => ({ id, label, type: 'rating', min: 1, max: 10, lo, hi, good: 'up', ...extra });
const neg = (id, label, lo, hi, extra = {}) => ({ id, label, type: 'rating', min: 1, max: 10, lo, hi, good: 'down', ...extra });
const sev = (id, label, extra = {}) => ({ id, label, type: 'rating', min: 0, max: 10, lo: 'Not experienced', hi: 'Very severe', good: 'down', sev: true, ...extra });

export const FUNC_BANDS = [[1, 2, 'Extremely poor or difficult'], [3, 4, 'Poor or difficult'], [5, 6, 'Moderate'], [7, 8, 'Good'], [9, 10, 'Excellent or effortless']];
export const SEV_BANDS = [[0, 0, 'Not experienced'], [1, 2, 'Very mild'], [3, 4, 'Mild'], [5, 6, 'Moderate'], [7, 8, 'Severe'], [9, 10, 'Very severe']];

export function bandLabel(item, v) {
  if (typeof v !== 'number') return '';
  const bands = item.sev ? SEV_BANDS : (item.good === 'up' && item.min === 1 ? FUNC_BANDS : null);
  if (!bands) return '';
  const b = bands.find(([a, z]) => v >= a && v <= z);
  return b ? b[2] : '';
}

const gt0 = (id) => (v) => typeof v[id] === 'number' && v[id] > 0;
const yes = (id) => (v) => v[id] === 'yes';

// ---------- Morning ----------
export const MORNING = [
  { id: 'm_timing', title: 'Sleep timing', open: true, items: [
    { id: 'bedtime', label: 'What time did you go to bed?', type: 'time' },
    { id: 'waketime', label: 'What time did you wake up?', type: 'time' },
    { id: 'sleep_hours', label: 'About how many hours did you sleep?', type: 'number', unit: 'hours', step: 0.25, chips: [5, 6, 7, 8, 9], core: true, good: 'up', hoursHelper: true },
  ] },
  { id: 'm_quality', title: 'Sleep quality', open: true, items: [
    fn('sleep_quality', 'Overall sleep quality', 'Terrible', 'Excellent', { core: true }),
    fn('sleep_restorative', 'How restorative was your sleep?', 'Not restorative', 'Fully restorative'),
    fn('wake_refreshed', 'How refreshed did you feel on waking?', 'Exhausted', 'Fully refreshed'),
    neg('wake_sleepiness', 'Sleepiness on waking', 'Minimal', 'Irresistible'),
  ] },
  { id: 'm_insomnia', title: 'Falling and staying asleep', items: [
    sev('insom_onset', 'Difficulty falling asleep'),
    { id: 'onset_minutes', label: 'About how many minutes did it take to fall asleep?', type: 'number', unit: 'min', chips: [15, 30, 45, 60, 90, 120], when: gt0('insom_onset'), good: 'down' },
    sev('insom_maint', 'Difficulty staying asleep'),
    { id: 'awakenings', label: 'How many times did you wake up during the night?', type: 'counter', when: gt0('insom_maint'), good: 'down' },
    { id: 'awake_minutes', label: 'About how much total time were you awake during the night?', type: 'number', unit: 'min', chips: [10, 20, 30, 60, 90, 120], when: gt0('insom_maint'), good: 'down' },
  ] },
  { id: 'm_bathroom', title: 'Nighttime bathroom visits', open: true, items: [
    { id: 'night_bathroom', label: 'How many times did you wake up to use the bathroom last night?', type: 'counter', core: true, good: 'down' },
    { id: 'bathroom_cause', label: 'Did the need to urinate wake you up, or were you already awake?', type: 'choice', when: gt0('night_bathroom'),
      options: [['urgency', 'Urgency woke me'], ['awake', 'I was already awake'], ['both', 'Both'], ['unsure', 'Unsure']] },
    neg('bathroom_return', 'How hard was it to get back to sleep afterward?', 'Effortless', 'Unable to return to sleep', { when: gt0('night_bathroom') }),
  ] },
  { id: 'm_night', title: 'Other nighttime symptoms', items: [
    sev('sleep_paralysis', 'Sleep paralysis'),
    { id: 'sp_episodes', label: 'Number of episodes (optional)', type: 'counter', when: gt0('sleep_paralysis'), optional: true },
    { id: 'sp_notes', label: 'Details (optional)', type: 'text', when: gt0('sleep_paralysis'), optional: true },
    sev('hypnagogic', 'Hallucinations while falling asleep (hypnagogic)'),
    { id: 'hg_episodes', label: 'Number of episodes (optional)', type: 'counter', when: gt0('hypnagogic'), optional: true },
    { id: 'hg_notes', label: 'Details (optional)', type: 'text', when: gt0('hypnagogic'), optional: true },
    sev('hypnopompic', 'Hallucinations while waking up (hypnopompic)'),
    { id: 'hp_episodes', label: 'Number of episodes (optional)', type: 'counter', when: gt0('hypnopompic'), optional: true },
    { id: 'hp_notes', label: 'Details (optional)', type: 'text', when: gt0('hypnopompic'), optional: true },
    sev('nightmares', 'Disturbing dreams or nightmares'),
    { id: 'nm_episodes', label: 'Number of episodes (optional)', type: 'counter', when: gt0('nightmares'), optional: true },
    { id: 'nm_notes', label: 'Details (optional)', type: 'text', when: gt0('nightmares'), optional: true },
  ] },
];

// ---------- Evening ----------
export const COG_ITEMS = [
  ['cog_clarity', 'Mental clarity', 'How clear was your thinking today?'],
  ['cog_initiation', 'Task initiation', 'How easily could you start tasks?'],
  ['cog_attention', 'Sustained attention', 'How easily could you stay focused?'],
  ['cog_completion', 'Task completion', 'How easily could you finish tasks?'],
  ['cog_switching', 'Task switching', 'How easily could you move between activities?'],
  ['cog_memory', 'Working memory', 'How easily could you hold information in your mind?'],
  ['cog_words', 'Word retrieval', 'How easily could you find the words you wanted?'],
  ['cog_speed', 'Processing speed', 'How quickly could you take in and respond to information?'],
  ['cog_planning', 'Planning and organization', 'How easily could you organize your thoughts and actions?'],
  ['cog_stamina', 'Cognitive stamina', 'How well could you keep up mentally demanding activities?'],
  ['cog_decisions', 'Decision-making', 'How easily could you make decisions?'],
  ['cog_creative', 'Creative thinking', 'How easily did ideas and creative connections come to you?'],
].map(([id, label, help]) => fn(id, label, 'Extreme difficulty', 'Effortless', { help, na: true, domain: 'cognition' }));

export const MOOD_ITEMS = [
  fn('motivation', 'Motivation', 'Extremely poor', 'Excellent', { domain: 'mood' }),
  fn('emo_regulation', 'Emotional regulation', 'Extremely poor', 'Excellent', { domain: 'mood' }),
  fn('frustration_tol', 'Frustration tolerance', 'Extremely poor', 'Excellent', { domain: 'mood' }),
  fn('calm', 'Sense of calm', 'Extremely poor', 'Excellent', { domain: 'mood' }),
  fn('mood', 'Overall mood', 'Extremely poor', 'Excellent', { domain: 'mood', core: true }),
];

export const CAT_SYMPTOMS = [['grip', 'Hand or grip weakness'], ['dropping', 'Dropping objects'], ['face', 'Facial weakness or slackness'], ['eyelid', 'Eyelid drooping'], ['jaw', 'Jaw weakness'], ['head', 'Head dropping'], ['speaking', 'Difficulty speaking'], ['slurred', 'Slurred speech'], ['knees', 'Knee buckling'], ['fullbody', 'Full-body weakness'], ['other', 'Other']];
export const CAT_TRIGGERS = [['laughter', 'Laughter'], ['excitement', 'Excitement'], ['surprise', 'Surprise'], ['annoyance', 'Annoyance'], ['anger', 'Anger'], ['other', 'Other'], ['none', 'No identifiable trigger']];
export const AREAS = [['work', 'Work'], ['social', 'Social activities'], ['exercise', 'Exercise'], ['household', 'Household tasks'], ['personal', 'Personal commitments'], ['other', 'Other']];
const CONTEXT_BASE = [['travel', 'Travel'], ['jetlag', 'Jet lag'], ['illness', 'Illness'], ['stress', 'Unusual stress'], ['activity', 'Unusual physical activity']];
// Your own factors are added in Settings → Customize and stored only on the device.
export const contextOptions = (includeArchived = false) => [...CONTEXT_BASE, ...(settings().customContext || []).filter((c) => includeArchived || !c.archived).map((c) => [c.id, c.label]), ['other', 'Other']];

export const EVENING = [
  { id: 'e_day', title: 'Daytime sleepiness and energy', open: true, items: [
    neg('day_sleepiness', 'Overall daytime sleepiness', 'Minimal', 'Irresistible', { core: true, domain: 'daytime' }),
    neg('phys_fatigue', 'Physical fatigue', 'Minimal', 'Extreme', { domain: 'daytime' }),
    neg('mental_fatigue', 'Mental fatigue', 'Minimal', 'Extreme', { domain: 'daytime' }),
    neg('afternoon_sleepiness', 'Afternoon sleepiness (1–3 p.m.)', 'Minimal', 'Irresistible', { domain: 'daytime' }),
    fn('energy_predictability', 'How predictable was your energy?', 'Completely unpredictable', 'Completely predictable'),
    { id: 'napped', label: 'Did you nap today?', type: 'yesno', core: true },
    { id: 'nap_count', label: 'Number of naps', type: 'counter', when: yes('napped'), good: 'down' },
    { id: 'nap_minutes', label: 'Total nap time', type: 'number', unit: 'min', chips: [15, 20, 30, 45, 60, 90, 120], when: yes('napped'), good: 'down' },
    { id: 'nap_type', label: 'Were the naps…', type: 'multi', when: yes('napped'), options: [['optional', 'Optional'], ['planned', 'Planned'], ['necessary', 'Necessary'], ['irresistible', 'Irresistible']] },
    fn('nap_restorative', 'How restorative were the naps?', 'Not restorative', 'Fully restorative', { when: yes('napped') }),
    { id: 'crash', label: 'Did you have an unexpected sleepiness crash?', type: 'yesno' },
    { id: 'crash_time', label: 'Time of crash', type: 'time', when: yes('crash') },
    { id: 'crash_minutes', label: 'How long did it last?', type: 'number', unit: 'min', chips: [10, 20, 30, 60, 90, 120], when: yes('crash'), good: 'down' },
    neg('crash_severity', 'Crash severity', 'Very mild', 'Very severe', { when: yes('crash') }),
    { id: 'microsleep', label: 'Did you have any microsleeps?', type: 'yesno' },
    { id: 'micro_count', label: 'Number of microsleeps', type: 'counter', when: yes('microsleep'), good: 'down' },
    { id: 'micro_notes', label: 'Description (optional)', type: 'text', when: yes('microsleep'), optional: true },
  ] },
  { id: 'e_cog', title: 'Thinking and executive function', note: 'Tap N/A for anything you didn’t do today.', items: [
    ...COG_ITEMS,
    { id: 'cog_notes', label: 'Anything notable about your thinking today? (optional)', type: 'text', optional: true },
  ] },
  { id: 'e_mood', title: 'Mood and emotional regulation', items: MOOD_ITEMS },
  { id: 'e_cat', title: 'Cataplexy', open: true, items: [
    { id: 'cataplexy', label: 'Did you have cataplexy today?', type: 'yesno', core: true },
    { id: 'cat_count', label: 'Number of episodes', type: 'counter', when: yes('cataplexy'), good: 'down' },
    neg('cat_severity', 'Overall severity', 'Very mild', 'Very severe', { when: yes('cataplexy') }),
    { id: 'cat_symptoms', label: 'Symptoms', type: 'multi', options: CAT_SYMPTOMS, when: yes('cataplexy') },
    { id: 'cat_triggers', label: 'Emotional triggers', type: 'multi', options: CAT_TRIGGERS, when: yes('cataplexy') },
    { id: 'cat_notes', label: 'Description (optional)', type: 'text', when: yes('cataplexy'), optional: true },
  ] },
  { id: 'e_se', title: 'Side effects and other symptoms', special: 'sideEffects', items: [] },
  { id: 'e_func', title: 'Daily functioning and quality of life', items: [
    fn('daily_activities', 'How easily could you do ordinary daily activities?', 'Extremely difficult', 'Effortless', { domain: 'function' }),
    fn('energy_left', 'How much energy did you have left at the end of the day?', 'Completely depleted', 'Plenty of energy', { domain: 'function' }),
    { id: 'interference', label: 'How much did narcolepsy interfere with your plans?', type: 'rating', min: 0, max: 10, lo: 'No interference', hi: 'Complete interference', good: 'down', domain: 'function' },
    fn('spontaneity', 'How confident were you in your ability to make spontaneous plans?', 'Not confident', 'Completely confident', { domain: 'function' }),
    neg('mental_effort', 'How much mental effort did ordinary tasks take?', 'Minimal effort', 'Extreme effort', { domain: 'function' }),
    fn('freedom', 'How free did you feel from narcolepsy today?', 'It dictated my entire day', 'I forgot I had it', { core: true }),
    { id: 'plans_modified', label: 'Did you cancel, avoid, or change any plans because of narcolepsy?', type: 'yesno' },
    { id: 'planned_around', label: 'Did you need to plan your day around naps or expected sleepiness?', type: 'yesno' },
    { id: 'areas_affected', label: 'Areas affected (optional)', type: 'multi', options: AREAS, optional: true, when: (v) => v.plans_modified === 'yes' || v.planned_around === 'yes' },
    { id: 'day_notes', label: 'Notes about today (optional)', type: 'text', optional: true },
  ] },
  { id: 'e_context', title: 'Anything unusual today? (optional)', items: [
    { id: 'context', label: 'Things that may have affected symptoms', type: 'multi', options: () => contextOptions(), optional: true },
    { id: 'context_other', label: 'Other, please describe', type: 'text', optional: true, when: (v) => (v.context || []).includes('other') },
  ] },
];

// ---------- Side effects ----------
export const SIDE_EFFECT_GROUPS = [
  ['Urinary', [['se_urinary_freq', 'Urinary frequency'], ['se_urgency', 'Sudden urinary urgency'], ['se_incomplete', 'Feeling of incomplete bladder emptying'], ['se_leakage', 'Urinary leakage'], ['se_dysuria', 'Pain or burning when urinating']]],
  ['Physical', [['se_saliva', 'Excessive saliva'], ['se_headache', 'Headache'], ['se_nausea', 'Nausea'], ['se_abdominal', 'Abdominal discomfort'], ['se_constipation', 'Constipation'], ['se_tingling', 'Tingling or pins and needles'], ['se_rash', 'Rash'], ['se_muscle_pain', 'Muscle pain'], ['se_muscle_weak', 'Unexplained muscle weakness']]],
  ['Nervous system and mood', [['se_tremor', 'Hand tremors'], ['se_jitter', 'Jitteriness'], ['se_wired', 'Feeling overstimulated or wired'], ['se_palpitations', 'Heart palpitations'], ['se_anxiety', 'Anxiety'], ['se_irritability', 'Irritability'], ['se_restless', 'Restlessness']]],
  ['Appetite', [['se_appetite_down', 'Reduced appetite'], ['se_appetite_up', 'Increased appetite']]],
  ['Sleep', [['se_sleep_onset', 'Difficulty falling asleep', 'insom_onset'], ['se_sleep_maint', 'Difficulty staying asleep', 'insom_maint']]],
];

export function allSideEffects(settings) {
  const list = [];
  for (const [group, items] of SIDE_EFFECT_GROUPS) for (const [id, label, source] of items) list.push({ id, label, group, source });
  for (const c of settings?.customSymptoms || []) list.push({ id: c.id, label: c.label, group: 'Added by you', custom: true, archived: c.archived });
  const hidden = settings?.hidden || {};
  return list.map((s) => ({ ...s, archived: s.archived || !!hidden[s.id] }));
}

export const RED_FLAGS = [
  ['retention', 'Unable to urinate, or only a trickle despite a strong urge'],
  ['abdo_pain', 'Severe lower abdominal or pelvic pain'],
  ['dark_urine', 'Dark (tea- or cola-colored) urine'],
  ['blood_urine', 'Blood in urine'],
  ['fever', 'Fever or chills with urinary symptoms'],
  ['chest', 'Chest pain, fainting, or a racing heartbeat that won’t settle'],
];

// ---------- Weekly ----------
export const ESS_ITEMS = [
  'Sitting and reading',
  'Watching TV',
  'Sitting, inactive in a public place (e.g. a theatre or a meeting)',
  'As a passenger in a car for an hour without a break',
  'Lying down to rest in the afternoon when circumstances permit',
  'Sitting and talking to someone',
  'Sitting quietly after a lunch without alcohol',
  'In a car, while stopped for a few minutes in the traffic',
];
export const ESS_OPTIONS = [[0, 'would never doze'], [1, 'slight chance of dozing'], [2, 'moderate chance of dozing'], [3, 'high chance of dozing']];
export const ESS_INSTRUCTIONS = 'How likely are you to doze off or fall asleep in the following situations, in contrast to feeling just tired? This refers to your usual way of life in recent times. Even if you haven’t done some of these things recently, try to work out how they would have affected you.';
export const ESS_COPYRIGHT = 'Epworth Sleepiness Scale © M.W. Johns 1990–1997. Used here for personal, non-commercial tracking.';

export const PGIC = [[1, 'Very much improved'], [2, 'Much improved'], [3, 'Minimally improved'], [4, 'No change'], [5, 'Minimally worse'], [6, 'Much worse'], [7, 'Very much worse']];

export const WEEKLY = [
  { id: 'w_ess', title: 'Epworth Sleepiness Scale', open: true, special: 'ess', items: [] },
  { id: 'w_overall', title: 'Overall this week', open: true, items: [
    { id: 'pgic', label: 'Since starting Orzeyful, how would you describe the change (if any) in your narcolepsy overall?', type: 'choice', options: PGIC, vertical: true },
    fn('satisfaction', 'Overall satisfaction with treatment', 'Not at all satisfied', 'Completely satisfied'),
    fn('qol', 'Overall quality of life', 'Extremely poor', 'Excellent'),
  ] },
  { id: 'w_reflect', title: 'Reflections', items: [
    { id: 'pos_change', label: 'Most significant positive change', type: 'text', optional: true },
    { id: 'neg_change', label: 'Most significant negative change', type: 'text', optional: true },
    { id: 'unexpected', label: 'Anything unexpected?', type: 'text', optional: true },
    { id: 'questions', label: 'Questions or concerns for your physician', type: 'text', optional: true },
  ] },
  { id: 'w_measure', title: 'Optional measurements', note: 'All optional. Skip anything you don’t have.', items: [
    { id: 'weight', label: 'Weight', type: 'number', unit: 'lb', step: 0.1 },
    { id: 'bp_sys', label: 'Blood pressure: systolic (top number)', type: 'number', unit: 'mmHg' },
    { id: 'bp_dia', label: 'Blood pressure: diastolic (bottom number)', type: 'number', unit: 'mmHg' },
    { id: 'rhr', label: 'Resting heart rate', type: 'number', unit: 'bpm' },
    { id: 'ck', label: 'Creatine kinase (CK/CPK)', type: 'number', unit: 'U/L' },
    { id: 'ldl', label: 'LDL cholesterol', type: 'number', unit: 'mg/dL' },
    { id: 'lab_date', label: 'Lab date (if lab results entered)', type: 'date' },
  ] },
];

// ---------- Baseline (retrospective) ----------
const pick = (sections, ids) => {
  const all = sections.flatMap((s) => s.items);
  return ids.map((id) => {
    const it = all.find((i) => i.id === id);
    if (!it) throw new Error('missing ' + id);
    const { when, core, ...rest } = it;
    return rest;
  });
};
export const BASELINE = [
  { id: 'b_day', title: 'Daytime sleepiness and fatigue', open: true, items: [
    ...pick(EVENING, ['day_sleepiness', 'phys_fatigue', 'mental_fatigue', 'afternoon_sleepiness', 'energy_predictability']),
    { id: 'b_naps_week', label: 'Typical number of naps per week', type: 'number', unit: 'naps/week' },
    { id: 'b_nap_minutes', label: 'Typical length of a nap', type: 'number', unit: 'min', chips: [15, 20, 30, 45, 60, 90, 120] },
    { id: 'b_crashes_week', label: 'Unexpected sleepiness crashes per week', type: 'number', unit: 'per week' },
  ] },
  { id: 'b_cog', title: 'Thinking and executive function', items: pick(EVENING, COG_ITEMS.map((i) => i.id)) },
  { id: 'b_sleep', title: 'Nighttime sleep', items: [
    { id: 'sleep_hours', label: 'Typical hours of sleep per night', type: 'number', unit: 'hours', step: 0.25, good: 'up' },
    ...pick(MORNING, ['sleep_quality', 'sleep_restorative', 'wake_refreshed', 'wake_sleepiness', 'insom_onset', 'insom_maint']),
    { id: 'awakenings', label: 'Typical number of awakenings per night', type: 'number', good: 'down' },
    { id: 'night_bathroom', label: 'Typical bathroom visits per night', type: 'number', good: 'down' },
  ] },
  { id: 'b_cat', title: 'Cataplexy, hallucinations and sleep paralysis', items: [
    { id: 'b_cat_week', label: 'Typical cataplexy episodes per week', type: 'number', unit: 'per week' },
    neg('cat_severity', 'Typical cataplexy severity', 'Very mild', 'Very severe'),
    ...pick(MORNING, ['sleep_paralysis', 'hypnagogic', 'hypnopompic', 'nightmares']),
  ] },
  { id: 'b_mood', title: 'Mood and emotional regulation', items: MOOD_ITEMS.map(({ core, ...r }) => r) },
  { id: 'b_se', title: 'Symptoms you already had before starting', special: 'baselineSE', note: 'Typical severity before treatment, so new effects can be told apart from existing ones.', items: [] },
  { id: 'b_func', title: 'Daily functioning and quality of life', items: [
    ...pick(EVENING, ['daily_activities', 'energy_left', 'interference', 'spontaneity', 'mental_effort', 'freedom']),
    fn('qol', 'Overall quality of life', 'Extremely poor', 'Excellent'),
  ] },
];

// ---------- Quick logs ----------
export const NAP_EVENTS = [['sleepiness', 'Excessive sleepiness'], ['nap', 'Nap needed']];
// Older event types are kept so earlier logs still display and count correctly.
export const NAP_EVENT_LABELS = Object.fromEntries([...NAP_EVENTS, ['planned_nap', 'Planned nap'], ['necessary_nap', 'Necessary nap'], ['unplanned_sleep', 'Unplanned sleep'], ['crash', 'Sleepiness crash'], ['microsleep', 'Microsleep']]);
export const NAP_EVENT_IS_NAP = new Set(['nap', 'planned_nap', 'necessary_nap', 'unplanned_sleep']);
export const NAP_EVENT_IS_SLEEPINESS = new Set(['sleepiness', 'crash']);
export const VOLUMES = [['drops', 'Drops'], ['small', 'Small amount'], ['normal', 'Normal amount'], ['large', 'Large amount']];
export const RELIEF = [['complete', 'Completely'], ['partial', 'Partially'], ['none', 'No']];
export const MOMENT_TYPES = [['improvement', 'Improvement'], ['worsening', 'Worsening symptom'], ['milestone', 'Personal milestone'], ['other', 'Other observation']];
export const MOMENT_TAGS = [['wakefulness', 'Wakefulness'], ['cognition', 'Cognition'], ['executive', 'Executive functioning'], ['sleep', 'Nighttime sleep'], ['mood', 'Mood'], ['physical', 'Physical functioning'], ['qol', 'Quality of life'], ['side_effects', 'Side effects']];
export const FIRST_IDEAS = [
  'First day without needing a nap',
  'First afternoon without a sleepiness crash',
  'First time completing a demanding workday without brain fog',
  'First time making spontaneous plans without worrying about sleep',
  'First day without thinking about managing narcolepsy',
];

// ---------- Metric catalog for analysis ----------
export function itemIndex() {
  const idx = {};
  for (const s of [...MORNING, ...EVENING, ...WEEKLY]) for (const it of s.items) idx[it.id] = it;
  return idx;
}
