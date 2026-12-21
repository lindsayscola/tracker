// All calculations. Rules: unanswered and N/A are excluded; every average carries its n;
// changes are absolute (never percentages); nothing is extrapolated from optional quick logs.
import { get, all, settings } from './db.js';
import { COG_ITEMS, MOOD_ITEMS, allSideEffects, itemIndex } from './schema.js';
import { daysIn, addDays, today, startDate, localDateOfTs, diffDays, treatmentDay } from './dates.js';

export const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
export const mean = (a) => { const x = a.filter((v) => num(v) !== null); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null; };
export const round = (v, d = 1) => (v === null || v === undefined ? null : Math.round(v * 10 ** d) / 10 ** d);

export const morning = (d) => get('morning:' + d);
export const evening = (d) => get('evening:' + d);
export const weekly = (n) => get('weekly:' + n);
export const baseline = () => get('baseline');

export function quickLogs(from, to, kind) {
  return all('ql').filter((q) => q.date >= from && q.date <= to && (!kind || q.kind === kind)).sort((a, b) => a.ts.localeCompare(b.ts));
}

// ---------- Quick logs -> evening values ----------
const NAP_KINDS = { nap: 'necessary', planned_nap: 'planned', necessary_nap: 'necessary', unplanned_sleep: 'irresistible' };

export function derivedEvening(date) {
  const ql = quickLogs(date, date);
  const out = {};
  const naps = ql.filter((q) => q.kind === 'nap' && NAP_KINDS[q.event]);
  if (naps.length) {
    out.napped = 'yes';
    out.nap_count = naps.length;
    const mins = naps.map((n) => num(n.minutes)).filter((v) => v !== null);
    if (mins.length) out.nap_minutes = mins.reduce((a, b) => a + b, 0);
    out.nap_type = [...new Set(naps.map((n) => NAP_KINDS[n.event]))];
    const r = mean(naps.map((n) => n.restorative));
    if (r !== null) out.nap_restorative = Math.round(r);
  }
  const crashes = ql.filter((q) => q.kind === 'nap' && (q.event === 'crash' || q.event === 'sleepiness'));
  if (crashes.length) {
    out.crash = 'yes';
    const t = new Date(crashes[0].ts);
    out.crash_time = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    const mins = crashes.map((n) => num(n.minutes)).filter((v) => v !== null);
    if (mins.length) out.crash_minutes = mins.reduce((a, b) => a + b, 0);
    const sv = crashes.map((n) => num(n.severity)).filter((v) => v !== null);
    if (sv.length) out.crash_severity = Math.max(...sv);
  }
  const micro = ql.filter((q) => q.kind === 'nap' && q.event === 'microsleep');
  if (micro.length) { out.microsleep = 'yes'; out.micro_count = micro.length; }
  const cat = ql.filter((q) => q.kind === 'symptom' && q.event === 'cataplexy');
  if (cat.length) {
    out.cataplexy = 'yes';
    out.cat_count = cat.length;
    const sv = cat.map((n) => num(n.severity)).filter((v) => v !== null);
    if (sv.length) out.cat_severity = Math.max(...sv);
    const sym = [...new Set(cat.flatMap((c) => c.cat_symptoms || []))];
    if (sym.length) out.cat_symptoms = sym;
    const trg = [...new Set(cat.flatMap((c) => c.cat_triggers || []))];
    if (trg.length) out.cat_triggers = trg;
  }
  const se = {};
  for (const q of ql.filter((q) => q.kind === 'symptom' && q.event === 'side_effect' && q.symptom)) {
    const v = num(q.severity);
    if (v !== null) se[q.symptom] = Math.max(se[q.symptom] || 0, v);
  }
  return { v: out, se };
}

// Fill unanswered evening fields from quick logs. Fields the user edited are left alone.
export function applyAuto(rec) {
  const { v, se } = derivedEvening(rec.date);
  rec.auto = rec.auto || [];
  rec.autoSe = rec.autoSe || [];
  for (const [k, val] of Object.entries(v)) {
    if (rec.v[k] === undefined || rec.auto.includes(k)) { rec.v[k] = val; if (!rec.auto.includes(k)) rec.auto.push(k); }
  }
  for (const [k, val] of Object.entries(se)) {
    if (rec.se[k] === undefined || rec.autoSe.includes(k)) { rec.se[k] = val; if (!rec.autoSe.includes(k)) rec.autoSe.push(k); }
  }
  return rec;
}

// ---------- single values ----------
const MORNING_IDS = new Set(['bedtime', 'waketime', 'sleep_hours', 'sleep_quality', 'sleep_restorative', 'wake_refreshed', 'wake_sleepiness', 'insom_onset', 'onset_minutes', 'insom_maint', 'awakenings', 'awake_minutes', 'night_bathroom', 'bathroom_cause', 'bathroom_return', 'sleep_paralysis', 'hypnagogic', 'hypnopompic', 'nightmares', 'sp_episodes', 'hg_episodes', 'hp_episodes', 'nm_episodes']);

export function raw(date, id) {
  if (MORNING_IDS.has(id)) return morning(date)?.v?.[id];
  const e = evening(date);
  const v = e?.v?.[id];
  if (v !== undefined) return v;
  return derivedEvening(date).v[id];
}
export const val = (date, id) => num(raw(date, id));

export function seVal(date, sid) {
  const s = allSideEffects(settings()).find((x) => x.id === sid);
  if (s?.source) return val(date, s.source);
  const e = evening(date);
  const v = num(e?.se?.[sid]);
  if (v !== null) return v;
  return num(derivedEvening(date).se[sid]);
}

const yesCount = (date, flag, countId) => {
  const f = raw(date, flag);
  if (f === 'no') return 0;
  if (f === 'yes') return val(date, countId) ?? null;
  return null;
};

// ---------- metric catalog ----------
const comp = (ids) => (date) => mean(ids.map((id) => val(date, id)));
const compBase = (ids) => (b) => mean(ids.map((id) => num(b?.[id])));
const COG_IDS = COG_ITEMS.map((i) => i.id);
const MOOD_IDS = MOOD_ITEMS.map((i) => i.id);
const SLEEP_IDS = ['sleep_quality', 'sleep_restorative', 'wake_refreshed'];
const DAYTIME_IDS = ['day_sleepiness', 'phys_fatigue', 'mental_fatigue', 'afternoon_sleepiness'];

const idx = itemIndex();
const simple = (id, extra = {}) => ({ id, label: idx[id]?.label || id, get: (d) => val(d, id), base: (b) => num(b?.[id]), good: idx[id]?.good || 'up', min: idx[id]?.min ?? 0, max: idx[id]?.max ?? 10, ...extra });

export const METRICS = {
  freedom: simple('freedom', { label: 'Freedom from narcolepsy' }),
  day_sleepiness: simple('day_sleepiness', { label: 'Daytime sleepiness' }),
  afternoon_sleepiness: simple('afternoon_sleepiness', { label: 'Afternoon sleepiness (1–3 p.m.)' }),
  phys_fatigue: simple('phys_fatigue', { label: 'Physical fatigue' }),
  mental_fatigue: simple('mental_fatigue', { label: 'Mental fatigue' }),
  energy_predictability: simple('energy_predictability', { label: 'Energy predictability' }),
  cognition: { id: 'cognition', label: 'Cognition average', get: comp(COG_IDS), base: compBase(COG_IDS), good: 'up', min: 1, max: 10, composite: true },
  mood_avg: { id: 'mood_avg', label: 'Mood average', get: comp(MOOD_IDS), base: compBase(MOOD_IDS), good: 'up', min: 1, max: 10, composite: true },
  sleep_avg: { id: 'sleep_avg', label: 'Sleep average (quality, restorative, refreshed)', get: comp(SLEEP_IDS), base: compBase(SLEEP_IDS), good: 'up', min: 1, max: 10, composite: true },
  daytime_avg: { id: 'daytime_avg', label: 'Daytime symptom average (higher = worse)', get: comp(DAYTIME_IDS), base: compBase(DAYTIME_IDS), good: 'down', min: 1, max: 10, composite: true },
  sleep_quality: simple('sleep_quality', { label: 'Sleep quality' }),
  sleep_restorative: simple('sleep_restorative', { label: 'Restorative sleep' }),
  sleep_hours: simple('sleep_hours', { label: 'Hours slept', unit: 'h', max: 12 }),
  insom_onset: simple('insom_onset', { label: 'Difficulty falling asleep' }),
  insom_maint: simple('insom_maint', { label: 'Difficulty staying asleep' }),
  awakenings: simple('awakenings', { label: 'Night awakenings', max: null }),
  night_bathroom: simple('night_bathroom', { label: 'Nighttime bathroom visits', max: null }),
  bathroom_return: simple('bathroom_return', { label: 'Difficulty returning to sleep after bathroom' }),
  sleep_paralysis: simple('sleep_paralysis', { label: 'Sleep paralysis' }),
  hypnagogic: simple('hypnagogic', { label: 'Hypnagogic hallucinations' }),
  hypnopompic: simple('hypnopompic', { label: 'Hypnopompic hallucinations' }),
  nightmares: simple('nightmares', { label: 'Nightmares' }),
  nap_count: { id: 'nap_count', label: 'Naps per day', get: (d) => yesCount(d, 'napped', 'nap_count'), base: (b) => (num(b?.b_naps_week) !== null ? b.b_naps_week / 7 : null), good: 'down', min: 0, max: null },
  nap_minutes: { id: 'nap_minutes', label: 'Nap minutes per day', get: (d) => yesCount(d, 'napped', 'nap_minutes'), base: (b) => (num(b?.b_naps_week) !== null && num(b?.b_nap_minutes) !== null ? (b.b_naps_week / 7) * b.b_nap_minutes : null), good: 'down', min: 0, max: null, unit: 'min' },
  crashes: { id: 'crashes', label: 'Sleepiness crashes per day', get: (d) => { const f = raw(d, 'crash'); if (f === 'no') return 0; if (f === 'yes') return Math.max(1, quickLogs(d, d, 'nap').filter((q) => q.event === 'crash' || q.event === 'sleepiness').length); return null; }, base: (b) => (num(b?.b_crashes_week) !== null ? b.b_crashes_week / 7 : null), good: 'down', min: 0, max: null },
  microsleeps: { id: 'microsleeps', label: 'Microsleeps per day', get: (d) => yesCount(d, 'microsleep', 'micro_count'), base: () => null, good: 'down', min: 0, max: null },
  cat_count: { id: 'cat_count', label: 'Cataplexy episodes per day', get: (d) => yesCount(d, 'cataplexy', 'cat_count'), base: (b) => (num(b?.b_cat_week) !== null ? b.b_cat_week / 7 : null), good: 'down', min: 0, max: null },
  cat_severity: simple('cat_severity', { label: 'Cataplexy severity (on days with cataplexy)' }),
  daily_activities: simple('daily_activities', { label: 'Ease of ordinary activities' }),
  energy_left: simple('energy_left', { label: 'Energy left at end of day' }),
  interference: simple('interference', { label: 'Narcolepsy interference with plans' }),
  spontaneity: simple('spontaneity', { label: 'Confidence making spontaneous plans' }),
  mental_effort: simple('mental_effort', { label: 'Mental effort for ordinary tasks' }),
  cog_stamina: simple('cog_stamina', { label: 'Cognitive stamina' }),
  motivation: simple('motivation'),
};
for (const it of [...COG_ITEMS, ...MOOD_ITEMS]) if (!METRICS[it.id]) METRICS[it.id] = simple(it.id);
export const COG_METRICS = COG_IDS;
export const MOOD_METRICS = MOOD_IDS;

// ---------- stats ----------
export const clampRange = (from, to) => [from < startDate() ? startDate() : from, to > today() ? today() : to];

export function series(metricId, from, to) {
  const m = METRICS[metricId];
  return daysIn(from, to).map((d) => ({ d, v: m.get(d) }));
}

export function stats(metricId, from, to) {
  if (from > to) return { mean: null, n: 0, days: 0 };
  const s = series(metricId, from, to);
  const vals = s.map((p) => p.v).filter((v) => v !== null);
  return { mean: mean(vals), n: vals.length, days: s.length, min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null, sum: vals.reduce((a, b) => a + b, 0) };
}

export function baselineValue(metricId) {
  const b = baseline()?.v;
  if (!b) return null;
  return METRICS[metricId].base(b);
}

// Compare a window against the baseline and the window of equal length just before it.
export function compare(metricId, from, to) {
  const cur = stats(metricId, from, to);
  const len = diffDays(from, to) + 1;
  const pFrom = addDays(from, -len), pTo = addDays(from, -1);
  const prev = pTo >= startDate() ? stats(metricId, pFrom < startDate() ? startDate() : pFrom, pTo) : { mean: null, n: 0 };
  const base = baselineValue(metricId);
  const m = METRICS[metricId];
  const delta = (a, b) => (a === null || b === null ? null : a - b);
  return { cur, prev, base, dBase: delta(cur.mean, base), dPrev: delta(cur.mean, prev.mean), good: m.good };
}

// 'better' | 'worse' | 'same' for an absolute change
export function direction(delta, good, threshold = 0.5) {
  if (delta === null || Math.abs(delta) < threshold) return 'same';
  return (delta > 0) === (good === 'up') ? 'better' : 'worse';
}

export function rolling(points, win = 7, minN = 3) {
  return points.map((p, i) => {
    const w = points.slice(Math.max(0, i - win + 1), i + 1).map((x) => x.v).filter((v) => v !== null);
    return { d: p.d, v: w.length >= minN ? mean(w) : null };
  });
}

// ---------- check-in completeness ----------
export function countAnswered(rec) {
  if (!rec) return 0;
  return Object.entries(rec.v || {}).filter(([k, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).length + Object.keys(rec.se || {}).length;
}
export function checkinCounts(from, to) {
  const days = daysIn(from, to);
  return {
    days: days.length,
    morning: days.filter((d) => countAnswered(morning(d)) > 0).length,
    evening: days.filter((d) => countAnswered(evening(d)) > 0).length,
  };
}

// ---------- side effects ----------
export function seObservations(sid, from = startDate(), to = today()) {
  return daysIn(from, to).map((d) => ({ d, v: seVal(d, sid) })).filter((o) => o.v !== null);
}

export function symptomRegistry() { return get('symptoms')?.list || {}; }

export function seSummary(sid, from = startDate(), to = today()) {
  const allObs = seObservations(sid, startDate(), to);
  const obs = allObs.filter((o) => o.d >= from);
  const reg = symptomRegistry()[sid];
  const pos = allObs.filter((o) => o.v > 0);
  const posIn = obs.filter((o) => o.v > 0);
  const firstDate = [reg?.firstDate <= to ? reg.firstDate : null, pos[0]?.d].filter(Boolean).sort()[0] || null;
  const base = num(baseline()?.se?.[sid]);
  if (!firstDate) return { sid, firstDate: null, status: obs.length ? 'Not experienced' : 'No data', obs, base };

  // Episodes: resolved only after 3 consecutive *recorded* zero observations.
  let status = 'Active', wasResolved = false, zeros = 0, active = !!reg?.firstDate;
  for (const o of allObs) {
    if (o.v > 0) { if (!active && wasResolved) status = 'Recurred'; active = true; zeros = 0; }
    else if (active) { zeros++; if (zeros >= 3) { active = false; wasResolved = true; status = 'Resolved'; } }
  }
  const last = allObs[allObs.length - 1];
  const recent = allObs.filter((o) => o.d > addDays(to, -7)).map((o) => o.v);
  const prior = allObs.filter((o) => o.d <= addDays(to, -7) && o.d > addDays(to, -14)).map((o) => o.v);
  let trend = '—';
  const mr = mean(recent), mp = mean(prior);
  if (mr !== null && mp !== null) trend = mr - mp <= -1 ? 'Improving' : mr - mp >= 1 ? 'Worsening' : 'Unchanged';
  if (active) {
    if (status !== 'Recurred') {
      if (diffDays(firstDate, to) < 7) status = 'New';
      else status = trend === '—' ? 'Unchanged' : trend;
    }
  }
  const awaiting = !pos.length && reg?.firstDate;
  return {
    sid, firstDate, onsetTime: reg?.onsetTime, obs, base,
    daysReported: posIn.length, recorded: obs.length,
    avg: mean(posIn.map((o) => o.v)), peak: posIn.length ? Math.max(...posIn.map((o) => o.v)) : null,
    recent: last ? last.v : null, recentDate: last?.d, trend, status: awaiting ? 'New (awaiting rating)' : status,
    lastSeen: pos[pos.length - 1]?.d,
  };
}

export function experiencedSideEffects(to = today()) {
  const reg = symptomRegistry();
  return allSideEffects(settings()).filter((s) => (reg[s.id] && reg[s.id].firstDate <= to) || seObservations(s.id, startDate(), to).some((o) => o.v > 0));
}

// ---------- urinary ----------
export function bathroomStats(from, to) {
  const logs = quickLogs(from, to, 'bathroom');
  const byDay = {};
  for (const l of logs) (byDay[l.date] = byDay[l.date] || []).push(l);
  const gaps = [];
  for (const ls of Object.values(byDay)) for (let i = 1; i < ls.length; i++) gaps.push((new Date(ls[i].ts) - new Date(ls[i - 1].ts)) / 60000);
  const urg = logs.map((l) => num(l.urgency)).filter((v) => v !== null);
  const volN = logs.filter((l) => l.volume).length;
  const relN = logs.filter((l) => l.relief).length;
  const vol = {}; for (const l of logs) if (l.volume) vol[l.volume] = (vol[l.volume] || 0) + 1;
  return {
    count: logs.length, daysLogged: Object.keys(byDay).length,
    perLoggedDay: Object.keys(byDay).length ? logs.length / Object.keys(byDay).length : null,
    avgGap: mean(gaps), gapN: gaps.length,
    avgUrgency: mean(urg), peakUrgency: urg.length ? Math.max(...urg) : null, urgN: urg.length,
    pctSmall: volN ? (logs.filter((l) => l.volume === 'drops' || l.volume === 'small').length / volN) * 100 : null, volN, vol,
    pctIncomplete: relN ? (logs.filter((l) => l.relief === 'partial' || l.relief === 'none').length / relN) * 100 : null, relN,
    byDay,
  };
}

export function nightBathroomStats(from, to) {
  const days = daysIn(from, to);
  const vals = days.map((d) => ({ d, v: val(d, 'night_bathroom') })).filter((x) => x.v !== null);
  const causes = {};
  for (const d of days) { const c = raw(d, 'bathroom_cause'); if (c) causes[c] = (causes[c] || 0) + 1; }
  return {
    n: vals.length, avg: mean(vals.map((x) => x.v)),
    min: vals.length ? Math.min(...vals.map((x) => x.v)) : null, max: vals.length ? Math.max(...vals.map((x) => x.v)) : null,
    zeroNights: vals.filter((x) => x.v === 0).length, causes,
    returnAvg: mean(days.map((d) => val(d, 'bathroom_return'))), returnN: days.filter((d) => val(d, 'bathroom_return') !== null).length,
  };
}

// ---------- weekly ----------
export function essTotal(rec) {
  if (!rec?.v) return null;
  const vals = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => num(rec.v['ess_' + i]));
  return vals.every((v) => v !== null) ? vals.reduce((a, b) => a + b, 0) : null;
}
export function weeklyRecords() { return all('weekly').sort((a, b) => a.week - b.week); }

// ---------- flags ----------
export function insomniaFlag(to = today()) {
  const days = daysIn(addDays(to, -13), to);
  const rec = days.map((d) => Math.max(val(d, 'insom_onset') ?? -1, val(d, 'insom_maint') ?? -1)).filter((v) => v >= 0);
  const severe = rec.filter((v) => v >= 7).length;
  return rec.length >= 3 && severe >= Math.max(3, Math.ceil(rec.length * 0.4)) ? { severe, recorded: rec.length } : null;
}

export function firstsSuggestions() {
  const s = settings();
  const firsts = all('ql').filter((q) => q.kind === 'moment' && q.first).map((q) => (q.text || '').toLowerCase());
  const out = [];
  const days = daysIn(startDate(), today());
  const noNap = days.find((d) => raw(d, 'napped') === 'no');
  if (noNap && !s.dismissed['first_nonap'] && !firsts.some((t) => t.includes('nap'))) out.push({ key: 'first_nonap', date: noNap, text: 'First day without needing a nap' });
  const noCrash = days.find((d) => raw(d, 'crash') === 'no' && (val(d, 'afternoon_sleepiness') ?? 10) <= 4);
  if (noCrash && !s.dismissed['first_nocrash'] && !firsts.some((t) => t.includes('crash'))) out.push({ key: 'first_nocrash', date: noCrash, text: 'First afternoon without a sleepiness crash' });
  return out;
}

// ---------- safety ----------
export function safetyMessages(rec) {
  const msgs = [];
  if (!rec) return msgs;
  const se = rec.se || {};
  const rf = rec.v?.redflags || [];
  if (rf.includes('retention') || rf.includes('abdo_pain'))
    msgs.push({ level: 'urgent', text: 'Being unable to urinate, or severe lower abdominal pain, can need prompt care. Contact your prescriber or an urgent care clinic today. If it is severe or you can’t pass urine at all, go to an emergency department.' });
  if (rf.includes('dark_urine') || ((se.se_muscle_pain ?? 0) >= 5 && (se.se_muscle_weak ?? 0) > 0))
    msgs.push({ level: 'urgent', text: 'Dark urine, or significant unexplained muscle pain or weakness, should be checked by a clinician promptly (they may want a CK blood test). Contact your prescriber today.' });
  else if ((se.se_muscle_pain ?? 0) >= 5 || (se.se_muscle_weak ?? 0) >= 3)
    msgs.push({ level: 'notice', text: 'Unexplained muscle pain or weakness is worth reporting to your prescriber soon, especially if it’s new or getting worse.' });
  if (rf.includes('blood_urine') || rf.includes('fever'))
    msgs.push({ level: 'urgent', text: 'Blood in your urine, or fever or chills with urinary symptoms, should be checked by a clinician today.' });
  if (rf.includes('chest'))
    msgs.push({ level: 'urgent', text: 'Chest pain or fainting needs emergency care: call 911. A racing heartbeat that won’t settle should be assessed promptly.' });
  if ((se.se_dysuria ?? 0) >= 4)
    msgs.push({ level: 'notice', text: 'Pain or burning when urinating can have several causes. Consider contacting your clinician, especially if it continues.' });
  if ((se.se_abdominal ?? 0) >= 7)
    msgs.push({ level: 'notice', text: 'Severe abdominal discomfort is worth discussing with a clinician promptly.' });
  return msgs;
}

export function bathroomSafety(q) {
  if (q.volume === 'drops' && q.relief === 'none')
    return 'Passing only drops with no relief can be a sign of urinary retention. If you can’t empty your bladder or feel increasing pain or fullness, contact your prescriber or urgent care today.';
  return null;
}

export { treatmentDay };
