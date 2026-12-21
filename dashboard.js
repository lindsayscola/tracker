// Progress dashboard.
import { h, fmtNum, dateInput } from './ui.js';
import { lineChart, heatStrip } from './charts.js';
import { METRICS, COG_METRICS, MOOD_METRICS, series, stats, compare, direction, baselineValue, bathroomStats, nightBathroomStats, experiencedSideEffects, seSummary, seObservations, weeklyRecords, essTotal, insomniaFlag, raw, quickLogs, checkinCounts, morning, evening } from './analysis.js';
import { today, addDays, startDate, treatmentDay, weekOf, daysIn, fmtShort } from './dates.js';
import { allSideEffects, contextOptions, PGIC } from './schema.js';
import { all, settings } from './db.js';

const state = { range: '7', from: null, to: null, open: {} };

export function rangeDates() {
  const t = today(), s = startDate();
  let from, to = t;
  if (state.range === '7') from = addDays(t, -6);
  else if (state.range === '30') from = addDays(t, -29);
  else if (state.range === 'custom') { from = state.from || s; to = state.to || t; }
  else from = s;
  if (from < s) from = s;
  if (to > t) to = t;
  if (to < from) to = from;
  return [from, to];
}

export function deltaChip(delta, good, label, unit = '') {
  if (delta === null) return h('span', { class: 'delta none' }, `${label}: —`);
  const dir = direction(delta, good, 0.05);
  const arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '•';
  const word = dir === 'better' ? 'better' : dir === 'worse' ? 'worse' : 'same';
  return h('span', { class: 'delta ' + dir }, `${label}: ${arrow} ${fmtNum(Math.abs(delta))}${unit} ${word}`);
}

export function markersFor(from, to) {
  const m = {};
  const add = (d, t) => (m[d] = m[d] || []).push(t);
  const ctxName = Object.fromEntries(contextOptions(true));
  for (const d of daysIn(from, to)) {
    const e = evening(d);
    const ctx = e?.v?.context;
    if (ctx?.length) add(d, 'Context: ' + ctx.map((c) => (c === 'other' && e.v.context_other ? e.v.context_other : ctxName[c])).join(', '));
    if (e?.v?.day_notes) add(d, 'Note: ' + trim(e.v.day_notes));
  }
  for (const q of quickLogs(from, to, 'moment')) add(q.date, (q.first ? '★ ' : '') + trim(q.text));
  return m;
}
const trim = (t, n = 90) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t);

export function dashboardView() {
  const root = h('div', { class: 'page dash' });
  const rerender = () => { const y = window.scrollY; root.replaceChildren(...build()); window.scrollTo(0, y); };

  function tile(label, metricId, from, to, opts = {}) {
    const c = compare(metricId, from, to);
    const m = METRICS[metricId];
    return h('div', { class: 'tile' },
      h('div', { class: 'tile-label' }, label),
      h('div', { class: 'tile-val' }, fmtNum(c.cur.mean), h('span', { class: 'tile-unit' }, opts.unit || (m.max === 10 ? '/10' : ''))),
      h('div', { class: 'tile-n' }, `${c.cur.n} of ${c.cur.days} days recorded`, m.good === 'down' ? ' · lower is better' : ''),
      h('div', { class: 'tile-deltas' }, deltaChip(c.dBase, c.good, 'vs baseline'), deltaChip(c.dPrev, c.good, 'vs previous')));
  }

  function chartCard(key, title, contentFn, sub) {
    const open = state.open[key] ?? ['freedom', 'sleepy', 'cog'].includes(key);
    return h('section', { class: 'sec chart-sec' + (open ? ' open' : '') },
      h('button', { type: 'button', class: 'sec-head', onclick: () => { state.open[key] = !open; rerender(); } },
        h('span', { class: 'sec-title' }, title), sub ? h('span', { class: 'sec-count' }, sub) : null, h('span', { class: 'chev' }, '›')),
      open ? h('div', { class: 'sec-body' }, contentFn()) : null);
  }

  function metricChart(ids, from, to, markers, extra = {}) {
    const days = daysIn(from, to);
    const rf = addDays(from, -6) < startDate() ? startDate() : addDays(from, -6);
    const sers = ids.map((id) => ({ label: METRICS[id].label, points: series(id, from, to), rollPoints: series(id, rf, to) }));
    const m = METRICS[ids[0]];
    const base = ids.length === 1 ? baselineValue(ids[0]) : null;
    const st = ids.map((id) => { const c = compare(id, from, to); return h('div', { class: 'stat-line' }, h('b', null, METRICS[id].label + ': '), `avg ${fmtNum(c.cur.mean)} (n=${c.cur.n})`, ' · ', `baseline ${fmtNum(c.base)}`, ' · ', deltaChip(c.dPrev, c.good, 'vs prev')); });
    return [lineChart({ days, series: sers, min: m.min === 1 ? 1 : 0, max: m.max ?? null, baseline: base, markers, ...extra }), h('div', { class: 'stats' }, st)];
  }

  function build() {
    const [from, to] = rangeDates();
    const days = daysIn(from, to);
    const markers = markersFor(from, to);
    const out = [];
    out.push(h('header', { class: 'top plain' }, h('h1', null, 'Progress'), h('span', { class: 'muted' }, `Day ${Math.max(0, treatmentDay())} · Week ${Math.max(1, weekOf())}`)));
    out.push(h('div', { class: 'range-row' },
      [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All'], ['custom', 'Custom']].map(([k, l]) => h('button', { type: 'button', class: 'chip' + (state.range === k ? ' on' : ''), onclick: () => { state.range = k; rerender(); } }, l))));
    if (state.range === 'custom') out.push(h('div', { class: 'custom-range' }, dateInput(state.from || startDate(), (v) => { state.from = v; rerender(); }), h('span', null, 'to'), dateInput(state.to || today(), (v) => { state.to = v; rerender(); })));
    out.push(h('p', { class: 'fine' }, `${fmtShort(from)} – ${fmtShort(to)} · ${days.length} day${days.length > 1 ? 's' : ''}. Tap a chart to see each day.`));

    const flag = insomniaFlag();
    if (flag) out.push(h('div', { class: 'alert notice' }, `Significant sleep difficulty (7+/10) on ${flag.severe} of your last ${flag.recorded} recorded nights. This is worth discussing with your prescribing physician.`));
    if (!get_baseline()) out.push(h('a', { class: 'alert info link', href: '#/baseline' }, 'Add your pre-treatment baseline to see comparisons →'));

    const cc = checkinCounts(from, to);
    const nap = days.map((d) => raw(d, 'napped'));
    const noNap = nap.filter((v) => v === 'no').length, napAns = nap.filter((v) => v === 'yes' || v === 'no').length;
    const cat = stats('cat_count', from, to);
    const active = experiencedSideEffects().map((s) => seSummary(s.id)).filter((x) => x.status && !['Resolved', 'Not experienced', 'No data'].includes(x.status));
    const wk = weeklyRecords();
    const lastQ = [...wk].reverse().find((w) => typeof w.v?.qol === 'number');

    out.push(h('div', { class: 'tiles' },
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, 'Days on treatment'), h('div', { class: 'tile-val' }, Math.max(0, treatmentDay())), h('div', { class: 'tile-n' }, `Week ${Math.max(1, weekOf())} · started ${fmtShort(startDate())}`), h('div', { class: 'tile-n' }, `Check-ins in range: ${cc.morning} morning, ${cc.evening} evening`)),
      tile('Freedom from narcolepsy', 'freedom', from, to),
      tile('Daytime sleepiness', 'day_sleepiness', from, to),
      tile('Afternoon sleepiness', 'afternoon_sleepiness', from, to),
      tile('Cognition average', 'cognition', from, to),
      tile('Sleep quality', 'sleep_quality', from, to),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, 'Days without naps'), h('div', { class: 'tile-val' }, noNap, h('span', { class: 'tile-unit' }, ` of ${napAns}`)), h('div', { class: 'tile-n' }, `evenings answered (of ${days.length} days)`)),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, 'Cataplexy episodes'), h('div', { class: 'tile-val' }, cat.n ? fmtNum(cat.sum, 0) : '—'), h('div', { class: 'tile-n' }, `${cat.n} of ${cat.days} days recorded`), deltaChip(compare('cat_count', from, to).dBase, 'down', 'per day vs baseline')),
      h('a', { class: 'tile link', href: '#/reports' }, h('div', { class: 'tile-label' }, 'Active side effects'), h('div', { class: 'tile-val' }, active.length), h('div', { class: 'tile-n' }, active.slice(0, 3).map((a) => labelOf(a.sid)).join(', ') || 'None currently active')),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, 'Quality of life (weekly)'), h('div', { class: 'tile-val' }, lastQ ? lastQ.v.qol : '—', h('span', { class: 'tile-unit' }, '/10')), h('div', { class: 'tile-n' }, lastQ ? `Week ${lastQ.week}` : 'From the weekly check-in'), deltaChip(lastQ && typeof get_baseline()?.v?.qol === 'number' ? lastQ.v.qol - get_baseline().v.qol : null, 'up', 'vs baseline')),
    ));

    // Domain averages table
    out.push(h('div', { class: 'card' }, h('h3', null, 'Domain averages'),
      h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Now'), h('th', null, 'Prev'), h('th', null, 'Baseline'), h('th', null, 'n'))),
        h('tbody', null, ['cognition', 'mood_avg', 'sleep_avg', 'daytime_avg', 'freedom'].map((id) => {
          const c = compare(id, from, to);
          return h('tr', null, h('td', null, METRICS[id].label), h('td', { class: 'num ' + direction(c.dBase, c.good) }, fmtNum(c.cur.mean)), h('td', { class: 'num' }, fmtNum(c.prev.mean)), h('td', { class: 'num' }, fmtNum(c.base)), h('td', { class: 'num muted' }, c.cur.n));
        }))),
      h('p', { class: 'fine' }, 'Personal tracking scores, not validated clinical assessments. Changes are absolute points on the 1–10 scale. Unanswered and N/A are excluded. “Prev” is the same-length period just before.')));

    out.push(chartCard('freedom', 'Freedom from narcolepsy', () => metricChart(['freedom'], from, to, markers)));
    out.push(chartCard('sleepy', 'Daytime and afternoon sleepiness', () => metricChart(['day_sleepiness', 'afternoon_sleepiness'], from, to, markers), 'lower = better'));
    out.push(chartCard('fatigue', 'Physical and mental fatigue', () => metricChart(['phys_fatigue', 'mental_fatigue'], from, to, markers), 'lower = better'));
    out.push(chartCard('cog', 'Thinking and executive function', () => [
      ...metricChart(['cognition'], from, to, markers),
      h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'Metric'), h('th', null, 'Avg'), h('th', null, 'vs base'), h('th', null, 'vs prev'), h('th', null, 'n'))),
        h('tbody', null, COG_METRICS.map((id) => { const c = compare(id, from, to); return h('tr', null, h('td', null, METRICS[id].label), h('td', { class: 'num' }, fmtNum(c.cur.mean)), h('td', { class: 'num ' + direction(c.dBase, 'up') }, signed(c.dBase)), h('td', { class: 'num ' + direction(c.dPrev, 'up') }, signed(c.dPrev)), h('td', { class: 'num muted' }, c.cur.n)); }))),
      h('details', { class: 'mini' }, h('summary', null, 'Individual metric charts'), COG_METRICS.map((id) => h('div', null, h('h4', { class: 'sub' }, METRICS[id].label), lineChart({ days, series: [{ label: METRICS[id].label, points: series(id, from, to) }], min: 1, max: 10, baseline: baselineValue(id), markers })))),
    ]));
    out.push(chartCard('mood', 'Mood and emotional regulation', () => [...metricChart(['mood_avg'], from, to, markers),
      h('div', { class: 'stats' }, MOOD_METRICS.map((id) => { const c = compare(id, from, to); return h('div', { class: 'stat-line' }, h('b', null, METRICS[id].label + ': '), `${fmtNum(c.cur.mean)} (n=${c.cur.n})`, ' ', deltaChip(c.dBase, 'up', 'vs base')); }))]));
    out.push(chartCard('sleep', 'Nighttime sleep', () => [
      h('h4', { class: 'sub' }, 'Hours slept'), lineChart({ days, series: [{ label: 'Hours', points: series('sleep_hours', from, to) }], bars: true, min: 0, max: 12, baseline: baselineValue('sleep_hours'), unit: 'h', markers }),
      h('h4', { class: 'sub' }, 'Sleep quality and restorative sleep'), ...metricChart(['sleep_quality', 'sleep_restorative'], from, to, markers),
      h('h4', { class: 'sub' }, 'Difficulty falling / staying asleep'), ...metricChart(['insom_onset', 'insom_maint'], from, to, markers, { min: 0 }),
    ]));
    out.push(chartCard('urinary', 'Urinary symptoms', () => {
      const nb = nightBathroomStats(from, to), bs = bathroomStats(from, to);
      const dayPts = days.map((d) => ({ d, v: bs.byDay[d] ? bs.byDay[d].length : null }));
      const urgPts = days.map((d) => { const l = (bs.byDay[d] || []).map((q) => q.urgency).filter((v) => typeof v === 'number'); return { d, v: l.length ? l.reduce((a, b) => a + b, 0) / l.length : null }; });
      return [
        h('h4', { class: 'sub' }, 'Nighttime bathroom visits (morning check-in)'),
        lineChart({ days, series: [{ label: 'Night visits', points: series('night_bathroom', from, to) }], bars: true, min: 0, baseline: baselineValue('night_bathroom'), markers }),
        h('div', { class: 'stats' }, h('div', { class: 'stat-line' }, `Average ${fmtNum(nb.avg)} per night (n=${nb.n}) · range ${nb.min ?? '—'}–${nb.max ?? '—'} · ${nb.zeroNights} night(s) with none`)),
        h('h4', { class: 'sub' }, 'Daytime visits you logged'),
        lineChart({ days, series: [{ label: 'Logged visits', points: dayPts }], bars: true, min: 0, markers }),
        h('div', { class: 'stats' },
          h('div', { class: 'stat-line' }, `${bs.count} logged visits on ${bs.daysLogged} day(s). Quick logs are optional, so these are logged visits, not necessarily all visits.`),
          h('div', { class: 'stat-line' }, `Average time between logged visits: ${bs.avgGap === null ? '—' : fmtNum(bs.avgGap / 60) + ' h'} (n=${bs.gapN} gaps)`),
          h('div', { class: 'stat-line' }, `Urgency: avg ${fmtNum(bs.avgUrgency)} · peak ${bs.peakUrgency ?? '—'} (n=${bs.urgN})`),
          h('div', { class: 'stat-line' }, `Small volume (drops or small): ${bs.pctSmall === null ? '—' : fmtNum(bs.pctSmall, 0) + '%'} of ${bs.volN} · Incomplete relief: ${bs.pctIncomplete === null ? '—' : fmtNum(bs.pctIncomplete, 0) + '%'} of ${bs.relN}`)),
        h('h4', { class: 'sub' }, 'Average urgency of logged visits'),
        lineChart({ days, series: [{ label: 'Urgency', points: urgPts }], min: 0, max: 10, rollingAvg: false, markers }),
        h('h4', { class: 'sub' }, 'Daily urinary ratings (evening check-in)'),
        lineChart({ days, series: [{ label: 'Frequency', points: days.map((d) => ({ d, v: seObs(d, 'se_urinary_freq') })) }, { label: 'Urgency', points: days.map((d) => ({ d, v: seObs(d, 'se_urgency') })) }, { label: 'Incomplete emptying', points: days.map((d) => ({ d, v: seObs(d, 'se_incomplete') })) }], min: 0, max: 10, markers }),
      ];
    }));
    out.push(chartCard('se', 'Side-effect timelines', () => {
      const exp = experiencedSideEffects(to);
      if (!exp.length) return h('p', { class: 'muted' }, 'No side effects recorded yet.');
      return [heatStrip(exp.map((s) => { const sm = seSummary(s.id, from, to); return { label: s.label, sub: `· ${sm.status}`, obs: seObservations(s.id, from, to) }; }), days),
        h('p', { class: 'fine' }, 'Each square is a day. A blank outline means no entry, which is never treated as “resolved”.')];
    }));
    out.push(chartCard('naps', 'Naps, crashes and microsleeps', () => [
      lineChart({ days, series: [{ label: 'Naps', points: series('nap_count', from, to) }, { label: 'Crashes', points: series('crashes', from, to) }, { label: 'Microsleeps', points: series('microsleeps', from, to) }], bars: true, min: 0, markers }),
      h('h4', { class: 'sub' }, 'Nap minutes per day'),
      lineChart({ days, series: [{ label: 'Nap minutes', points: series('nap_minutes', from, to) }], bars: true, min: 0, baseline: baselineValue('nap_minutes'), unit: 'min', markers }),
    ]));
    out.push(chartCard('cat', 'Cataplexy', () => [
      lineChart({ days, series: [{ label: 'Episodes', points: series('cat_count', from, to) }], bars: true, min: 0, baseline: baselineValue('cat_count'), markers }),
      h('div', { class: 'stats' }, h('div', { class: 'stat-line' }, `Severity on days with cataplexy: avg ${fmtNum(stats('cat_severity', from, to).mean)} (n=${stats('cat_severity', from, to).n})`)),
    ]));
    out.push(chartCard('func', 'Daily functioning', () => [
      ...metricChart(['daily_activities', 'energy_left', 'spontaneity'], from, to, markers),
      h('h4', { class: 'sub' }, 'Interference and effort (lower = better)'),
      ...metricChart(['interference', 'mental_effort'], from, to, markers, { min: 0 }),
      h('div', { class: 'stats' }, h('div', { class: 'stat-line' }, `Days you changed plans because of narcolepsy: ${days.filter((d) => raw(d, 'plans_modified') === 'yes').length} of ${days.filter((d) => raw(d, 'plans_modified')).length} answered`),
        h('div', { class: 'stat-line' }, `Days you planned around sleepiness: ${days.filter((d) => raw(d, 'planned_around') === 'yes').length} of ${days.filter((d) => raw(d, 'planned_around')).length} answered`)),
    ]));
    out.push(chartCard('weekly', 'Weekly measures', () => {
      if (!wk.length) return h('p', { class: 'muted' }, 'Weekly check-ins will appear here.');
      const pg = Object.fromEntries(PGIC);
      return [h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', null, 'Week'), h('th', null, 'Epworth'), h('th', null, 'Change since start'), h('th', null, 'QoL'), h('th', null, 'Satisfaction'))),
        h('tbody', null, wk.map((w) => h('tr', null, h('td', null, w.week), h('td', { class: 'num' }, essTotal(w) ?? '—'), h('td', null, pg[w.v?.pgic] || '—'), h('td', { class: 'num' }, w.v?.qol ?? '—'), h('td', { class: 'num' }, w.v?.satisfaction ?? '—'))))),
        h('p', { class: 'fine' }, 'Epworth (validated, 0–24, higher = sleepier) and Change since start (PGIC) are kept separate from your custom daily ratings.')];
    }));
    out.push(h('a', { class: 'btn secondary block', href: '#/firsts' }, '★ View your Firsts'));
    return out;
  }
  root.append(...build());
  return root;
}

const signed = (v) => (v === null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmtNum(Math.abs(v)));
const labelOf = (sid) => allSideEffects(settings()).find((s) => s.id === sid)?.label || sid;
const get_baseline = () => all('baseline')[0];
function seObs(d, sid) { const e = evening(d); const v = e?.se?.[sid]; return typeof v === 'number' ? v : null; }
export { signed, labelOf };
