// Physician reports (print / save as PDF) and data exports.
import { h, fmtNum, download, toast, dateInput } from './ui.js';
import { heatStrip, lineChart } from './charts.js';
import { METRICS, COG_METRICS, compare, direction, stats, seSummary, experiencedSideEffects, seObservations, bathroomStats, nightBathroomStats, essTotal, weeklyRecords, quickLogs, checkinCounts, raw, val, evening, insomniaFlag, mean, num, baselineValue, series } from './analysis.js';
import { today, addDays, startDate, treatmentDay, weekOf, weekRange, completedWeeks, daysIn, fmtLong, fmtShort, fmt } from './dates.js';
import { allSideEffects, PGIC, VOLUMES } from './schema.js';
import { all, get, put, settings, store } from './db.js';
import { go } from './app.js';
import { signed, markersFor } from './dashboard.js';

export function reportsHome() {
  const cw = completedWeeks();
  const cur = Math.max(1, weekOf());
  const weeks = [];
  for (let w = cur; w >= 1; w--) weeks.push(w);
  let cFrom = startDate(), cTo = today();
  return h('div', { class: 'page' },
    h('header', { class: 'top plain' }, h('h1', null, 'Physician reports')),
    h('p', { class: 'muted' }, 'Reports are created on this phone. Nothing is ever sent automatically; you choose what to download and share.'),
    h('div', { class: 'card' }, h('h3', null, 'Weekly reports'),
      weeks.map((w) => { const [a, b] = weekRange(w); const ready = w <= cw; const n = get(`narr:${a}:${b}`);
        return h('a', { class: 'list-row', href: `#/report/${a}/${b}/week${w}` }, h('div', null, h('div', { class: 'lr-main' }, `Week ${w}`), h('div', { class: 'lr-sub' }, `${fmtShort(a)} – ${fmtShort(b)}${ready ? '' : ' · in progress'}`)), h('span', { class: 'pill-tag' + (n?.approved ? ' ok' : '') }, n?.approved ? 'Approved' : ready ? 'Ready to review' : 'Partial'), h('span', { class: 'chev' }, '›')); })),
    h('div', { class: 'card' }, h('h3', null, 'Other reports'),
      h('a', { class: 'list-row', href: `#/report/${startDate()}/${today()}/cumulative` }, h('div', null, h('div', { class: 'lr-main' }, 'Cumulative treatment progress'), h('div', { class: 'lr-sub' }, `${fmtShort(startDate())} – today`)), h('span', { class: 'chev' }, '›')),
      h('div', { class: 'list-row col' }, h('div', { class: 'lr-main' }, 'Custom date range'),
        h('div', { class: 'custom-range' }, dateInput(cFrom, (v) => (cFrom = v)), h('span', null, 'to'), dateInput(cTo, (v) => (cTo = v))),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => go(`#/report/${cFrom}/${cTo}/custom`) }, 'Create report'))),
    h('div', { class: 'card' }, h('h3', null, 'Raw data'),
      h('button', { type: 'button', class: 'btn secondary block', onclick: exportCSV }, 'Download all data as CSV (spreadsheet)'),
      h('p', { class: 'fine' }, 'For your physician or your own analysis. Backups and deleting data are in Settings.')),
  );
}

// ---------- narrative ----------
const EFFICACY = ['day_sleepiness', 'afternoon_sleepiness', 'phys_fatigue', 'mental_fatigue', 'nap_count', 'nap_minutes', 'crashes', 'microsleeps', 'cat_count', 'cat_severity', 'sleep_hours', 'sleep_quality', 'sleep_restorative', 'insom_onset', 'insom_maint', 'awakenings', 'hypnagogic', 'hypnopompic', 'sleep_paralysis'];
const NARR_METRICS = ['freedom', 'day_sleepiness', 'afternoon_sleepiness', 'phys_fatigue', 'mental_fatigue', 'cognition', 'mood_avg', 'sleep_quality', 'nap_minutes', 'crashes', 'cat_count', 'energy_left', 'spontaneity', 'daily_activities', 'interference', 'mental_effort', ...COG_METRICS];

function textsInRange(from, to, field) {
  return weeklyRecords().filter((w) => { const [a, b] = weekRange(w.week); return b >= from && a <= to; }).map((w) => w.v?.[field] ? `Week ${w.week}: ${w.v[field]}` : null).filter(Boolean);
}

export function generateNarrative(from, to) {
  const rows = NARR_METRICS.map((id) => ({ id, ...compare(id, from, to) })).filter((r) => r.cur.n > 0);
  const scored = rows.map((r) => {
    const ref = r.base !== null ? 'base' : r.prev.mean !== null ? 'prev' : null;
    const d = ref === 'base' ? r.dBase : ref === 'prev' ? r.dPrev : null;
    return { ...r, ref, d, imp: d === null ? null : (r.good === 'up' ? d : -d) };
  });
  const lbl = (id) => METRICS[id].label;
  const scale10 = (r) => METRICS[r.id].max === 10;
  const desc = (r) => {
    const refTxt = `${fmtNum(r.ref === 'base' ? r.base : r.prev.mean)} ${r.ref === 'base' ? 'at baseline' : 'the previous period'}`;
    if (!scale10(r)) return `${lbl(r.id)}: ${fmtNum(r.cur.mean)} vs ${refTxt} (${fmtNum(Math.abs(r.d))}${METRICS[r.id].unit ? ' ' + METRICS[r.id].unit : ''} ${r.d < 0 ? 'fewer' : 'more'}; n=${r.cur.n} days)`;
    return `${lbl(r.id)}: ${fmtNum(r.cur.mean)} this period vs ${refTxt} (${fmtNum(Math.abs(r.d))} points ${r.imp > 0 ? 'better' : 'worse'}; n=${r.cur.n})`;
  };
  const improvements = [...scored.filter((r) => scale10(r) && r.imp !== null && r.imp >= 1).sort((a, b) => b.imp - a.imp).slice(0, 4),
    ...scored.filter((r) => !scale10(r) && r.imp !== null && r.imp > 0.2)];
  const difficulties = scored.filter((r) => METRICS[r.id].max === 10 && ((r.good === 'up' && r.cur.mean <= 4) || (r.good === 'down' && r.cur.mean >= 6))).sort((a, b) => (a.good === 'up' ? a.cur.mean : 11 - a.cur.mean) - (b.good === 'up' ? b.cur.mean : 11 - b.cur.mean)).slice(0, 4);
  const worse = [...scored.filter((r) => scale10(r) && r.imp !== null && r.imp <= -1).sort((a, b) => a.imp - b.imp).slice(0, 3), ...scored.filter((r) => !scale10(r) && r.imp !== null && r.imp < -0.2)];
  const se = experiencedSideEffects(to).map((s) => ({ s, sm: seSummary(s.id, from, to) })).filter(({ sm }) => /New|Worsening|Recurred/.test(sm.status));
  const unexpected = [...textsInRange(from, to, 'unexpected'), ...quickLogs(from, to, 'moment').filter((q) => q.mtype === 'other').map((q) => `${fmtShort(q.date)}: ${q.text}`)];
  const questions = textsInRange(from, to, 'questions');
  const pos = textsInRange(from, to, 'pos_change'), neg = textsInRange(from, to, 'neg_change');
  const bullet = (arr, empty) => (arr.length ? arr.map((t) => '• ' + t).join('\n') : '• ' + empty);
  return [
    'Most significant improvements',
    bullet([...improvements.map(desc), ...pos.map((p) => 'Patient noted: ' + p)], 'No changes of 1 point or more recorded.'),
    '',
    'Ongoing difficulties',
    bullet([...difficulties.map((r) => `${lbl(r.id)} averaged ${fmtNum(r.cur.mean)}/10 (n=${r.cur.n})`), ...neg.map((p) => 'Patient noted: ' + p)], 'None stood out in the recorded ratings.'),
    '',
    'New or worsening symptoms',
    bullet([...se.map(({ s, sm }) => `${s.label}: ${sm.status.toLowerCase()}${sm.peak ? `, peak ${sm.peak}/10` : ''} (first reported ${fmtShort(sm.firstDate)})`), ...worse.map(desc)], 'None recorded.'),
    '',
    'Unexpected observations',
    bullet(unexpected, 'None recorded.'),
    '',
    'Questions and concerns for my physician',
    bullet(questions, 'None recorded.'),
  ].join('\n');
}

// ---------- report view ----------
export function reportView(from, to, kind) {
  const nKey = `narr:${from}:${to}`;
  const root = h('div', { class: 'page report-page' });
  let includeCharts = false;
  const rerender = () => { const y = window.scrollY; root.replaceChildren(...build()); window.scrollTo(0, y); };

  function build() {
    const narr = get(nKey);
    const text = narr?.text ?? generateNarrative(from, to);
    let draft = text;
    const title = kind.startsWith('week') ? `Weekly report · Week ${kind.slice(4)}` : kind === 'cumulative' ? 'Cumulative treatment progress' : 'Custom range report';
    const controls = h('div', { class: 'no-print report-controls' },
      h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/reports') }, '‹ Reports'), h('h1', null, 'Review report'), h('span')),
      h('div', { class: 'card' },
        h('h3', null, '1. Review the summary'),
        h('p', { class: 'fine' }, 'Generated only from what you recorded. Edit anything you like, then approve.'),
        narr?.approved
          ? [h('div', { class: 'alert ok' }, `Approved ${fmtShort(narr.approvedAt.slice(0, 10))}`), h('button', { type: 'button', class: 'btn secondary', onclick: async () => { await put({ ...narr, approved: false }); rerender(); } }, 'Edit summary')]
          : [h('textarea', { class: 'text-input narr', rows: 14, oninput: (e) => (draft = e.target.value) }, text),
            h('div', { class: 'btn-row' },
              h('button', { type: 'button', class: 'btn primary', onclick: async () => { await put({ key: nKey, type: 'narrative', text: draft, approved: true, approvedAt: new Date().toISOString() }); toast('Summary approved'); rerender(); } }, 'Approve summary'),
              h('button', { type: 'button', class: 'btn secondary', onclick: async () => { if (confirm('Replace your edits with a freshly generated draft?')) { await put({ key: nKey, type: 'narrative', text: generateNarrative(from, to), approved: false }); rerender(); } } }, 'Regenerate'))],
        h('h3', null, '2. Export'),
        h('label', { class: 'switch-row' }, h('input', { type: 'checkbox', checked: includeCharts, onchange: (e) => { includeCharts = e.target.checked; rerender(); } }), h('span', { class: 'switch' }), h('span', null, 'Include detailed charts (adds pages)')),
        h('button', { type: 'button', class: 'btn primary block', disabled: !narr?.approved, onclick: () => window.print() }, narr?.approved ? 'Save as PDF / Print' : 'Approve the summary to export'),
        h('p', { class: 'fine' }, 'On iPhone: tap Save as PDF / Print, then the Share button at the top of the print screen, then Save to Files. Or pinch out on the preview to open it as a PDF.')));
    return [controls, buildReport(from, to, { title, kind, narrative: narr?.approved ? narr.text : text, approved: !!narr?.approved, includeCharts })];
  }
  root.append(...build());
  return root;
}

const dirWord = (d, good) => { const dir = direction(d, good, 0.05); return dir === 'same' ? 'no change' : dir; };
const deltaCell = (d, good) => h('td', { class: 'num ' + direction(d, good, 0.05) }, d === null ? '—' : `${signed(d)} (${dirWord(d, good)})`);

export function buildReport(from, to, o) {
  const st = settings();
  const days = daysIn(from, to);
  const cc = checkinCounts(from, to);
  const weeksIn = weeklyRecords().filter((w) => { const [a, b] = weekRange(w.week); return b >= from && a <= to; });
  const prevLabel = o.kind.startsWith('week') ? 'Prev. week' : 'Prev. period';
  const sec = (title, ...kids) => h('section', { class: 'r-sec' }, h('h2', null, title), ...kids);
  const metricTable = (ids, { cols = true } = {}) => h('table', { class: 'tbl r-tbl' },
    h('thead', null, h('tr', null, h('th', null, 'Measure'), h('th', null, 'This period'), h('th', null, prevLabel), h('th', null, 'Baseline'), h('th', null, 'vs baseline'), h('th', null, 'vs prev.'))),
    h('tbody', null, ids.map((id) => {
      const c = compare(id, from, to); const m = METRICS[id];
      return h('tr', null, h('td', null, m.label, m.good === 'down' ? h('span', { class: 'muted' }, ' ↓') : null), h('td', { class: 'num' }, `${fmtNum(c.cur.mean)} `, h('span', { class: 'muted' }, `n=${c.cur.n}`)), h('td', { class: 'num' }, fmtNum(c.prev.mean)), h('td', { class: 'num' }, fmtNum(c.base)), deltaCell(c.dBase, c.good), deltaCell(c.dPrev, c.good));
    })));

  // ESS rows
  const essLatest = [...weeksIn].reverse().find((w) => essTotal(w) !== null);
  const essPrev = essLatest ? weeklyRecords().filter((w) => w.week < essLatest.week && essTotal(w) !== null).pop() : null;

  // Side effects
  const exp = experiencedSideEffects(to);
  const seRows = exp.map((s) => ({ s, sm: seSummary(s.id, from, to) }));
  const seCharts = seRows.filter(({ sm }) => sm.daysReported >= 3 || (sm.peak ?? 0) >= 5);

  const nb = nightBathroomStats(from, to), bs = bathroomStats(from, to);
  const seStat = (sid) => { const obs = seObservations(sid, from, to); const v = obs.map((x) => x.v); return { n: v.length, avg: mean(v), peak: v.length ? Math.max(...v) : null }; };
  const uf = seStat('se_urinary_freq'), uu = seStat('se_urgency'), ui = seStat('se_incomplete');
  const causeNames = { urgency: 'urgency woke me', awake: 'already awake', both: 'both', unsure: 'unsure' };
  const volNames = Object.fromEntries(VOLUMES);
  const relief = { complete: 0, partial: 0, none: 0 }; for (const q of quickLogs(from, to, 'bathroom')) if (q.relief) relief[q.relief]++;

  const napAns = days.filter((d) => raw(d, 'napped')).length, noNap = days.filter((d) => raw(d, 'napped') === 'no').length;
  const plansCanceled = days.filter((d) => raw(d, 'plans_modified') === 'yes').length, plansAns = days.filter((d) => raw(d, 'plans_modified')).length;
  const milestones = quickLogs(from, to, 'moment').filter((q) => q.first || q.mtype === 'milestone' || q.mtype === 'improvement');
  const cogNotes = days.map((d) => evening(d)?.v?.cog_notes ? `${fmtShort(d)}: ${evening(d).v.cog_notes}` : null).filter(Boolean);
  const cogRank = COG_METRICS.map((id) => { const c = compare(id, from, to); const ref = c.dBase ?? c.dPrev; return { id, c, ref }; }).filter((x) => x.c.cur.n && x.ref !== null).sort((a, b) => b.ref - a.ref);
  const pg = Object.fromEntries(PGIC);
  const flag = insomniaFlag(to);
  const markers = markersFor(from, to);

  return h('article', { class: 'report' },
    h('div', { class: 'r-head' },
      h('div', null, h('div', { class: 'r-kicker' }, o.title), h('h1', null, 'Treatment tracking report'), o.approved ? null : h('div', { class: 'draft-tag' }, 'DRAFT: summary not yet approved')),
      h('div', { class: 'r-meta' }, `Generated ${fmtLong(today())}`)),
    sec('Treatment overview', h('table', { class: 'kv' }, h('tbody', null,
      kv('Patient', st.name || '(add your name in Settings)'), kv('Diagnosis', 'Narcolepsy type 1'), kv('Treatment', 'Orzeyful (oveporexton)'),
      kv('Treatment start', fmtLong(startDate())), kv('Current treatment week', `Week ${Math.max(1, weekOf(to))} (day ${treatmentDay(to)})`),
      kv('Reporting period', `${fmtLong(from)} – ${fmtLong(to)} (${days.length} days)`),
      kv('Check-ins completed', `${cc.morning}/${days.length} morning · ${cc.evening}/${days.length} evening · ${weeksIn.length} weekly · ${quickLogs(from, to).length} quick logs`),
      kv('Baseline', get('baseline') ? 'Retrospective (patient recall of the weeks before treatment)' : 'Not recorded')))),
    sec('Efficacy summary', metricTable(EFFICACY),
      h('table', { class: 'tbl r-tbl' }, h('tbody', null, h('tr', null, h('td', null, h('b', null, 'Epworth Sleepiness Scale'), ' (validated, 0–24)'), h('td', { class: 'num' }, essLatest ? `${essTotal(essLatest)} (wk ${essLatest.week})` : '—'), h('td', { class: 'num' }, essPrev ? `${essTotal(essPrev)} (wk ${essPrev.week})` : '—'), h('td', { class: 'num' }, essLatest && essPrev ? `${signed(essTotal(essLatest) - essTotal(essPrev))} vs prev.` : '')),
        weeksIn.length ? h('tr', null, h('td', null, h('b', null, 'Change since start (PGIC)')), h('td', { colspan: 3 }, weeksIn.map((w) => `Wk ${w.week}: ${pg[w.v?.pgic] || '—'}`).join(' · '))) : null)),
      h('p', { class: 'fine' }, '↓ = lower is better. Counts are per day. Changes are absolute differences in averages, not percentages. Baseline values for naps, crashes and cataplexy are recalled weekly figures divided by 7.')),
    sec('Cognitive and executive functioning',
      h('p', null, `Average cognitive score: `, h('b', null, fmtNum(stats('cognition', from, to).mean)), `/10 (n=${stats('cognition', from, to).n} days).`),
      metricTable(['cognition', ...COG_METRICS]),
      cogRank.length ? h('p', null, h('b', null, 'Greatest improvement: '), cogRank.slice(0, 3).map((x) => `${METRICS[x.id].label} (${signed(x.ref)})`).join(', '), '. ', h('b', null, 'Least improvement or worsening: '), cogRank.slice(-3).reverse().map((x) => `${METRICS[x.id].label} (${signed(x.ref)})`).join(', '), '.') : null,
      cogNotes.length ? h('div', null, h('b', null, 'Patient observations'), h('ul', null, cogNotes.map((t) => h('li', null, t)))) : null),
    sec('Side-effect summary',
      seRows.length ? h('table', { class: 'tbl r-tbl' },
        h('thead', null, h('tr', null, ['Symptom', 'First reported', 'Days reported', 'Avg', 'Peak', 'Most recent', 'Trend', 'Status', 'Pre-treatment'].map((t) => h('th', null, t)))),
        h('tbody', null, seRows.map(({ s, sm }) => h('tr', null, h('td', null, s.label), h('td', null, sm.firstDate ? fmtShort(sm.firstDate) + (sm.onsetTime ? ` · ${/^\d/.test(sm.onsetTime) ? 'about ' : ''}${sm.onsetTime}` : '') : '—'), h('td', { class: 'num' }, `${sm.daysReported ?? 0} of ${sm.recorded ?? 0}`), h('td', { class: 'num' }, fmtNum(sm.avg)), h('td', { class: 'num' }, sm.peak ?? '—'), h('td', { class: 'num' }, sm.recent ?? '—'), h('td', null, sm.trend), h('td', null, h('b', null, sm.status)), h('td', { class: 'num' }, sm.base ?? '—'))))) : h('p', null, 'No side effects reported.'),
      h('p', { class: 'fine' }, 'Severity 0–10 (patient-rated). “Days reported” = days rated above 0, of days with a recorded rating. A symptom is marked resolved only after 3 recorded days at 0; days without check-ins are not counted. Listed symptoms are patient-reported and not necessarily caused by treatment.'),
      seCharts.length ? h('div', null, h('h3', null, 'Persistent or significant side effects'), heatStrip(seCharts.map(({ s, sm }) => ({ label: s.label, sub: `· peak ${sm.peak ?? '—'}`, obs: seObservations(s.id, from, to) })), days)) : null),
    sec('Urinary symptom summary',
      h('h3', null, 'Daily check-in ratings (0–10)'),
      h('ul', null,
        h('li', null, `Urinary frequency: avg ${fmtNum(uf.avg)}, peak ${uf.peak ?? '—'} (n=${uf.n} days)`),
        h('li', null, `Sudden urgency: avg ${fmtNum(uu.avg)}, peak ${uu.peak ?? '—'} (n=${uu.n} days)`),
        h('li', null, `Feeling of incomplete emptying: avg ${fmtNum(ui.avg)}, peak ${ui.peak ?? '—'} (n=${ui.n} days)`)),
      h('h3', null, 'Optional daytime quick logs'),
      h('p', { class: 'fine' }, 'Logged when convenient. These are logged visits, not a complete count, and frequency is not extrapolated from them.'),
      h('ul', null,
        h('li', null, `${bs.count} logged visits on ${bs.daysLogged} day(s)${bs.perLoggedDay ? ` · ${fmtNum(bs.perLoggedDay)} per logged day` : ''}`),
        h('li', null, `Average interval between logged visits: ${bs.avgGap === null ? '—' : fmtNum(bs.avgGap / 60) + ' hours'} (n=${bs.gapN})`),
        h('li', null, `Urgency: avg ${fmtNum(bs.avgUrgency)}, peak ${bs.peakUrgency ?? '—'} (n=${bs.urgN})`),
        h('li', null, `Volume: ${Object.entries(bs.vol).map(([k, n]) => `${volNames[k]} ${n}`).join(', ') || '—'} · small or drops ${bs.pctSmall === null ? '—' : fmtNum(bs.pctSmall, 0) + '%'}`),
        h('li', null, `Urge resolved afterward: completely ${relief.complete}, partially ${relief.partial}, not at all ${relief.none} · incomplete relief ${bs.pctIncomplete === null ? '—' : fmtNum(bs.pctIncomplete, 0) + '%'}`)),
      h('h3', null, 'Nighttime (morning check-in)'),
      h('ul', null,
        h('li', null, `Bathroom visits per night: avg ${fmtNum(nb.avg)}, range ${nb.min ?? '—'}–${nb.max ?? '—'} (n=${nb.n} nights); ${nb.zeroNights} night(s) with none`),
        h('li', null, `What woke you: ${Object.entries(nb.causes).map(([k, n]) => `${causeNames[k]} ${n}`).join(', ') || '—'}`),
        h('li', null, `Difficulty returning to sleep: avg ${fmtNum(nb.returnAvg)}/10 (n=${nb.returnN})`))),
    sec('Nighttime sleep summary',
      metricTable(['sleep_hours', 'sleep_quality', 'sleep_restorative', 'insom_onset', 'insom_maint', 'awakenings', 'night_bathroom']),
      h('p', null, `Nights with difficulty falling asleep: ${days.filter((d) => (val(d, 'insom_onset') ?? 0) > 0).length}; average time to fall asleep on those nights: ${fmtNum(mean(days.map((d) => val(d, 'onset_minutes'))), 0)} min. Nights with difficulty staying asleep: ${days.filter((d) => (val(d, 'insom_maint') ?? 0) > 0).length}; average time awake: ${fmtNum(mean(days.map((d) => val(d, 'awake_minutes'))), 0)} min.`),
      flag ? h('p', { class: 'r-flag' }, `Flag for discussion: significant sleep difficulty (7+/10) on ${flag.severe} of the last ${flag.recorded} recorded nights.`) : null),
    sec('Functional and quality-of-life outcomes',
      h('ul', null,
        h('li', null, `Days without naps: ${noNap} of ${napAns} days answered`),
        h('li', null, `Days plans were canceled, avoided or changed because of narcolepsy: ${plansCanceled} of ${plansAns} answered`)),
      metricTable(['freedom', 'energy_predictability', 'cog_stamina', 'spontaneity', 'energy_left', 'daily_activities', 'interference', 'mental_effort']),
      h('p', { class: 'fine' }, '“Energy predictability” and “spontaneity” are the closest tracked measures of managing unexpected changes in plans.'),
      weeksIn.some((w) => typeof w.v?.qol === 'number') ? h('p', null, 'Weekly quality of life: ', weeksIn.map((w) => `wk ${w.week}: ${w.v?.qol ?? '—'}/10`).join(' · '), get('baseline')?.v?.qol !== undefined ? ` (baseline ${get('baseline').v.qol})` : '') : null,
      milestones.length ? h('div', null, h('b', null, 'Milestones and improvements noted'), h('ul', null, milestones.map((m) => h('li', null, `${fmtShort(m.date)}: ${m.first ? '★ ' : ''}${m.text}`)))) : null),
    weeksIn.some((w) => ['weight', 'bp_sys', 'rhr', 'ck', 'ldl'].some((k) => w.v?.[k] !== undefined)) ? sec('Optional measurements',
      h('table', { class: 'tbl r-tbl' }, h('thead', null, h('tr', null, ['Week', 'Weight (lb)', 'BP (mmHg)', 'Resting HR', 'CK (U/L)', 'LDL (mg/dL)'].map((t) => h('th', null, t)))),
        h('tbody', null, weeksIn.map((w) => h('tr', null, h('td', null, w.week), h('td', { class: 'num' }, w.v?.weight ?? '—'), h('td', { class: 'num' }, w.v?.bp_sys ? `${w.v.bp_sys}/${w.v.bp_dia ?? '?'}` : '—'), h('td', { class: 'num' }, w.v?.rhr ?? '—'), h('td', { class: 'num' }, w.v?.ck ?? '—'), h('td', { class: 'num' }, w.v?.ldl ?? '—'))))))
      : null,
    sec('Patient narrative', h('div', { class: 'narr-out' }, o.narrative)),
    o.includeCharts ? sec('Detailed charts', ['freedom', 'day_sleepiness', 'afternoon_sleepiness', 'cognition', 'mood_avg', 'sleep_quality', 'night_bathroom'].map((id) => h('div', { class: 'r-chart' }, h('h3', null, METRICS[id].label), lineChart({ days, series: [{ label: METRICS[id].label, points: series(id, from, to) }], min: METRICS[id].min === 1 ? 1 : 0, max: METRICS[id].max ?? null, baseline: baselineValue(id), markers })))) : null,
    h('footer', { class: 'r-foot' }, 'Patient-generated personal tracking data. Daily ratings are personal tracking scores, not validated clinical assessments; the Epworth Sleepiness Scale and PGIC are reported separately. Unanswered and not-applicable items are excluded from averages (n shown). Observed changes are not necessarily caused by treatment.'),
  );
}
const kv = (k, v) => h('tr', null, h('th', null, k), h('td', null, v));

// ---------- exports ----------
export function exportCSV() {
  const rows = [['record_type', 'date', 'week', 'timestamp', 'field', 'value']];
  const esc = (v) => { const s = Array.isArray(v) ? v.join('; ') : v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const recs = Object.values(store.recs).filter((r) => ['morning', 'evening', 'weekly', 'baseline', 'ql'].includes(r.type)).sort((a, b) => (a.date || a.ts || '').localeCompare(b.date || b.ts || ''));
  const skip = new Set(['key', 'type', 'updated', 'created', 'auto', 'autoSe', 'v', 'se', 'seNotes', 'date', 'week', 'ts']);
  for (const r of recs) {
    const t = r.type === 'ql' ? 'quicklog_' + r.kind : r.type;
    const base = [t, r.date || '', r.week || '', r.ts || ''];
    for (const [k, v] of Object.entries(r.v || {})) rows.push([...base, k, v]);
    for (const [k, v] of Object.entries(r.se || {})) rows.push([...base, 'side_effect:' + k, v]);
    for (const [k, v] of Object.entries(r.seNotes || {})) rows.push([...base, 'side_effect_note:' + k, v]);
    for (const [k, v] of Object.entries(r)) if (!skip.has(k) && k !== 'kind') rows.push([...base, k, v]);
  }
  download(`orzeyful-data-${today()}.csv`, rows.map((r) => r.map(esc).join(',')).join('\n'), 'text/csv');
  toast('CSV downloaded');
}
