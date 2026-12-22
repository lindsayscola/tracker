// All calculations. Rules: unanswered days are excluded (never counted as 0), and every
// average carries its n (the number of days it is based on).
import { get, all, settings } from './db.js';
import { allSideEffects } from './schema.js';
import { daysIn, fmtHM } from './dates.js';

export const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
export const mean = (a) => { const x = a.filter((v) => num(v) !== null); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null; };

const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// Hours slept = fell asleep to woke up, minus time awake. Falls back to hours typed in the first version of the app.
export function hoursSlept(rec) {
  const v = rec?.v || {};
  if (!v.asleep || !v.waketime) return num(v.sleep_hours);
  let span = mins(v.waketime) - mins(v.asleep);
  if (span < 0) span += 1440;
  const awake = valueOf(rec, 'awake_night') === 'yes' ? num(v.awake_minutes) || 0 : 0;
  return span > 0 && awake < span ? (span - awake) / 60 : null;
}

// Reads an answer, translating entries made with the first, longer version of the app.
export function valueOf(rec, id) {
  const v = rec?.v || {};
  if (v[id] !== undefined) return v[id];
  if (!rec || rec.type === 'baseline') return undefined;
  if (id === 'awake_night') {
    const seen = [v.awakenings, v.awake_minutes, v.insom_maint].filter((x) => num(x) !== null);
    return seen.length ? (seen.some((x) => x > 0) ? 'yes' : 'no') : undefined;
  }
  if (id === 'hallu') {
    const seen = [v.sleep_paralysis, v.hypnagogic, v.hypnopompic].filter((x) => num(x) !== null);
    if (seen.some((x) => x > 0)) return 'yes';
    return seen.length === 3 ? 'no' : undefined;
  }
  if (id === 'cat_count' && v.cataplexy === 'no') return 0;
  if (id === 'nap_count' && v.napped === 'no') return 0;
  return undefined;
}

// Naps, cataplexy and side effects tapped as quick logs in the first version.
const oldLogs = (date, test) => all('ql').filter((q) => q.date === date && test(q));
const NAPS = ['nap', 'planned_nap', 'necessary_nap', 'unplanned_sleep'];

const morning = (d) => get('morning:' + d);
const evening = (d) => get('evening:' + d);
const m = (id) => (d) => num(valueOf(morning(d), id));
const e = (id) => (d) => num(valueOf(evening(d), id));
const yes = (id, rec = morning) => (d) => { const v = valueOf(rec(d), id); return v === 'yes' ? 1 : v === 'no' ? 0 : null; };
const orLogs = (id, test) => (d) => e(id)(d) ?? (oldLogs(d, test).length || null);
const perDay = (id) => (b) => (num(b[id]) === null ? null : b[id] / 7);
const same = (id) => (b) => num(b[id]);

// kind: line (1–10 or hours), count (per day), nights (yes/no: share of nights, or of days)
export const METRICS = [
  { id: 'day_sleepiness', label: 'Sleepiness', note: '1 none, 10 high', kind: 'line', min: 1, max: 10, get: e('day_sleepiness'), base: same('day_sleepiness') },
  { id: 'falloff', label: 'Afternoon or evening fall-off', kind: 'nights', word: 'day', time: 'falloff_time', get: yes('falloff', evening), base: () => null },
  { id: 'brainfog', label: 'Brain fog', note: '1 none, 10 high', kind: 'line', min: 1, max: 10, get: e('brainfog'), base: same('brainfog') },
  { id: 'mood', label: 'Mood', note: '1 very low, 10 very good', kind: 'line', min: 1, max: 10, get: e('mood'), base: same('mood') },
  { id: 'hours', label: 'Hours slept', note: 'per night', kind: 'line', min: 0, unit: 'h', get: (d) => hoursSlept(morning(d)), base: same('sleep_hours') },
  { id: 'night_bathroom', label: 'Overnight bathroom visits', note: 'per night', kind: 'count', get: m('night_bathroom'), base: same('night_bathroom') },
  { id: 'cat_count', label: 'Cataplexy', note: 'episodes per day', kind: 'count', get: orLogs('cat_count', (q) => q.kind === 'symptom' && q.event === 'cataplexy'), base: perDay('b_cat_week') },
  { id: 'attacks', label: 'Sleep attacks', note: 'per day', kind: 'count', get: e('attacks'), base: perDay('b_attacks_week') },
  { id: 'nap_count', label: 'Naps', note: 'per day', kind: 'count', get: orLogs('nap_count', (q) => q.kind === 'nap' && NAPS.includes(q.event)), base: perDay('b_naps_week') },
  { id: 'awake_night', label: 'Awake in the middle of the night', kind: 'nights', get: yes('awake_night'), base: same('b_awake_week') },
  { id: 'hallu', label: 'Hallucinations or sleep paralysis', kind: 'nights', get: yes('hallu'), base: same('b_hallu_week') },
];

export const series = (metric, from, to) => daysIn(from, to).map((d) => ({ d, v: metric.get(d) }));

export function stats(metric, from, to) {
  const vals = series(metric, from, to).map((p) => p.v).filter((v) => v !== null);
  const b = get('baseline')?.v;
  return { mean: mean(vals), sum: vals.reduce((a, v) => a + v, 0), n: vals.length, base: b ? metric.base(b) : null };
}

// Average time of day for a yes/no item that also records a time, e.g. "3:15 pm" (null if none given).
export function usualTime(metric, from, to) {
  if (!metric.time) return null;
  const at = daysIn(from, to).filter((d) => metric.get(d) === 1).map((d) => evening(d).v[metric.time]).filter(Boolean).map(mins);
  if (!at.length) return null;
  const t = Math.round(mean(at) / 5) * 5;
  return fmtHM(`${Math.floor(t / 60) % 24}:${t % 60}`);
}

export function rolling(points, win = 7, minN = 3) {
  return points.map((p, i) => {
    const w = points.slice(Math.max(0, i - win + 1), i + 1).map((x) => x.v).filter((v) => v !== null);
    return { d: p.d, v: w.length >= minN ? mean(w) : null };
  });
}

// Side effect on a day: a 1–10 severity, 'yes' (had it, not rated), 0 (list reviewed, didn't have it), or null (no entry).
export function seVal(d, id) {
  const rec = evening(d);
  const v = rec?.se?.[id];
  if (v !== undefined) return v;
  if (rec?.seReviewed) return 0;
  const logged = oldLogs(d, (q) => q.kind === 'symptom' && q.event === 'side_effect' && q.symptom === id);
  return logged.length ? Math.max(0, ...logged.map((q) => num(q.severity) || 0)) || 'yes' : null;
}

// Side effects reported at least once in the range, most frequent first.
export function seSummary(from, to) {
  const days = daysIn(from, to);
  const base = get('baseline')?.se || {};
  return allSideEffects(settings()).map((s) => {
    const obs = days.map((d) => ({ d, v: seVal(d, s.id) })).filter((o) => o.v !== null);
    const had = obs.filter((o) => o.v !== 0);
    const rated = had.map((o) => num(o.v)).filter((v) => v !== null);
    return { ...s, obs, days: had.length, n: obs.length, avg: mean(rated), worst: rated.length ? Math.max(...rated) : null, last: had.at(-1)?.d, before: base[s.id] !== undefined && base[s.id] !== 0 };
  }).filter((s) => s.days).sort((a, b) => (b.group === 'Bladder') - (a.group === 'Bladder') || b.days - a.days);
}

export const hasAnswers = (rec) => !!rec && (Object.values(rec.v || {}).some((v) => v !== undefined && v !== '') || Object.keys(rec.se || {}).length > 0);
