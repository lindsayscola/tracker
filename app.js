// Router, home screen, history, Firsts, onboarding.
import { h, toast } from './ui.js';
import { loadAll, settings, put, get, all, requestPersist, flush } from './db.js';
import { checkinView, quickLogView } from './checkins.js';
import { dashboardView } from './dashboard.js';
import { reportsHome, reportView } from './report.js';
import { settingsView, customizeView } from './settings.js';
import { countAnswered, morning, evening, weekly, firstsSuggestions, quickLogs, insomniaFlag } from './analysis.js';
import { today, addDays, treatmentDay, weekOf, completedWeeks, fmtLong, fmt, fmtTime, dayLabel, startDate, weekRange, fmtShort, daysIn } from './dates.js';
import { NAP_EVENT_LABELS, NAP_EVENT_IS_NAP, MOMENT_TYPES, VOLUMES, MORNING, EVENING } from './schema.js';

export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

const app = () => document.getElementById('app');
const TABS = [['#/', 'Today', 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z'], ['#/history', 'History', 'M4 5h16M4 12h16M4 19h10'], ['#/progress', 'Progress', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['#/reports', 'Reports', 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8'], ['#/settings', 'Settings', 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7 7 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7 7 0 0 0 1.7-1l2.4 1 2-3.4z']];

function tabbar(active) {
  return h('nav', { class: 'tabbar no-print', 'aria-label': 'Main' }, TABS.map(([href, label, d]) =>
    h('a', { href, class: 'tab' + (active === href ? ' on' : ''), 'aria-current': active === href ? 'page' : null },
      h('span', { class: 'tab-ic', html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` }), label)));
}

export async function render() {
  const hash = location.hash || '#/';
  const parts = hash.replace(/^#\//, '').split(/[/?]/).filter(Boolean);
  const [r, a, b, c] = parts;
  let view, tab = null;
  const st = settings();
  if (!st.onboarded && r !== 'privacy') { view = onboardingView(); }
  else if (!r) { view = homeView(); tab = '#/'; }
  else if (r === 'morning' || r === 'evening') view = checkinView(r, a);
  else if (r === 'weekly') view = checkinView('weekly', a);
  else if (r === 'baseline') view = checkinView('baseline');
  else if (r === 'log') view = quickLogView(a, b && !b.includes('=') ? decodeURIComponent(b) : null);
  else if (r === 'history') { view = historyView(); tab = '#/history'; }
  else if (r === 'progress') { view = dashboardView(); tab = '#/progress'; }
  else if (r === 'reports') { view = reportsHome(); tab = '#/reports'; }
  else if (r === 'report') { view = reportView(a, b, c || 'custom'); }
  else if (r === 'settings') { view = settingsView(); tab = '#/settings'; }
  else if (r === 'customize') view = customizeView();
  else if (r === 'firsts') view = firstsView();
  else if (r === 'privacy') view = privacyView();
  else { view = homeView(); tab = '#/'; }
  const el = app();
  el.replaceChildren(view, ...(tab ? [tabbar(tab)] : []));
  document.body.classList.toggle('has-tabs', !!tab);
  window.scrollTo(0, 0);
}

// ---------- Home ----------
const CORE = { morning: MORNING.flatMap((x) => x.items).filter((i) => i.core).map((i) => i.id), evening: EVENING.flatMap((x) => x.items).filter((i) => i.core).map((i) => i.id), weekly: ['pgic', 'ess_1', 'ess_2', 'ess_3', 'ess_4', 'ess_5', 'ess_6', 'ess_7', 'ess_8'] };
function statusOf(rec) {
  const n = countAnswered(rec);
  if (n === 0) return ['Not started', ''];
  if (rec.type === 'baseline') return n >= 20 ? ['Done', 'done'] : ['Started', 'partial'];
  const core = CORE[rec.type] || [];
  return core.length && core.every((id) => rec.v?.[id] !== undefined) ? ['Done', 'done'] : ['Started', 'partial'];
}

function homeView() {
  const t = today();
  const day = treatmentDay(t), wk = weekOf(t);
  const st = settings();
  const hour = new Date().getHours();
  const [mS, mC] = statusOf(morning(t)), [eS, eC] = statusOf(evening(t));
  const cw = completedWeeks();
  const pendingWeek = cw >= 1 && !weekly(cw) ? cw : null;
  const curWeekly = weekly(Math.max(1, wk));
  const todays = quickLogs(t, t);
  const sugg = firstsSuggestions();
  const flag = insomniaFlag();
  const qlBtn = (kind, label, icon) => h('a', { class: 'ql-btn ql-' + kind, href: '#/log/' + kind }, h('span', { class: 'ql-ic', 'aria-hidden': 'true' }, icon), h('span', null, label));
  const ciCard = (href, title, sub, status, cls, highlight) => h('a', { class: 'ci-card' + (highlight ? ' now' : ''), href },
    h('div', null, h('div', { class: 'ci-title' }, title), h('div', { class: 'ci-sub' }, sub)), h('span', { class: 'ci-status ' + cls }, status), h('span', { class: 'chev' }, '›'));

  return h('div', { class: 'page home' },
    h('header', { class: 'home-head' },
      h('div', { class: 'hh-date' }, fmtLong(t)),
      day >= 1 ? h('div', { class: 'hh-day' }, `Day ${day}`, h('span', null, ` · Week ${wk}`)) : h('div', { class: 'hh-day' }, `${1 - day} day${1 - day === 1 ? '' : 's'} until you start`)),
    h('div', { class: 'ql-grid' },
      qlBtn('bathroom', 'Bathroom', '💧'), qlBtn('nap', 'Nap / sleepiness', '😴'), qlBtn('symptom', 'Symptom', '⚡'), qlBtn('moment', 'Notable moment', '✦')),
    todays.length ? h('div', { class: 'ql-today' }, h('div', { class: 'fine' }, 'Logged today'), todays.slice(-4).reverse().map((q) => h('a', { class: 'ql-item', href: `#/log/${q.kind}/${encodeURIComponent(q.key)}` }, h('span', null, fmtTime(q.ts)), h('span', null, qlSummary(q))))) : null,
    h('h2', { class: 'h-sec' }, 'Check-ins'),
    ciCard('#/morning/' + t, 'Morning', 'About last night · 1–2 min', mS, mC, hour < 14 && mC !== 'done'),
    ciCard('#/evening/' + t, 'Evening', 'About today · 2–3 min', eS, eC, hour >= 17 && eC !== 'done'),
    pendingWeek ? ciCard('#/weekly/' + pendingWeek, `Week ${pendingWeek} check-in`, 'Ready when you are · 3–5 min', 'Ready', 'ready', true)
      : curWeekly ? ciCard('#/weekly/' + Math.max(1, wk), `Week ${Math.max(1, wk)} check-in`, 'Started; finish any time', 'Started', 'partial') : null,
    !get('baseline') ? ciCard('#/baseline', 'Pre-treatment baseline', 'One time · what things were like before', 'Not started', '') : null,
    flag ? h('div', { class: 'alert notice' }, `You’ve rated sleep difficulty 7+ on ${flag.severe} of your last ${flag.recorded} recorded nights. This may be worth raising with your prescribing physician.`) : null,
    sugg.map((sg) => h('div', { class: 'card first-sugg' },
      h('div', null, '★ ', h('b', null, sg.text), '?'), h('div', { class: 'fine' }, `It looks like ${fmt(sg.date)} might have been this. Add it to your Firsts?`),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn primary sm', onclick: async () => { await put({ key: 'ql:' + new Date(sg.date + 'T20:00').toISOString() + ':f', type: 'ql', kind: 'moment', ts: new Date(sg.date + 'T20:00').toISOString(), date: sg.date, text: sg.text, mtype: 'milestone', first: true, tags: ['qol'] }); toast('Added to Firsts ★'); render(); } }, 'Add'),
        h('button', { type: 'button', class: 'btn secondary sm', onclick: async () => { const s = settings(); s.dismissed[sg.key] = true; await put(s); render(); } }, 'Not quite')))),
    h('div', { class: 'home-links' },
      h('a', { class: 'link-card', href: '#/firsts' }, '★ My Firsts'),
      h('a', { class: 'link-card', href: '#/progress' }, 'See progress')),
  );
}

function qlSummary(q) {
  if (q.kind === 'bathroom') return `Bathroom${q.urgency !== undefined ? ` · urgency ${q.urgency}` : ''}${q.volume ? ' · ' + Object.fromEntries(VOLUMES)[q.volume].toLowerCase() : ''}`;
  if (q.kind === 'nap') return `${NAP_EVENT_LABELS[q.event] || 'Sleepiness'}${q.minutes && !NAP_EVENT_IS_NAP.has(q.event) ? ` · ${q.minutes} min` : ''}`;
  if (q.kind === 'symptom') return q.event === 'cataplexy' ? `Cataplexy${q.severity ? ' · ' + q.severity + '/10' : ''}` : q.event === 'side_effect' ? `Side effect${q.severity ? ' · ' + q.severity + '/10' : ''}` : `${q.symptomName || 'Symptom'}`;
  return (q.first ? '★ ' : '') + (q.text || 'Moment').slice(0, 50);
}

// ---------- History ----------
function historyView() {
  const t = today();
  const from = startDate() < addDays(t, -60) ? addDays(t, -60) : addDays(startDate(), -0);
  const days = daysIn(from <= t ? from : t, t).reverse();
  const mark = (rec) => { const [, c] = rec ? statusOf(rec) : ['', '']; return h('span', { class: 'hdot ' + c }, c === '' ? '○' : c === 'partial' ? '◐' : '●'); };
  let pick = t;
  return h('div', { class: 'page' },
    h('header', { class: 'top plain' }, h('h1', null, 'History')),
    h('p', { class: 'muted' }, 'Tap any day to fill in or correct it. Nothing here is required. ○ not started · ◐ started · ● essentials done'),
    h('div', { class: 'card' }, h('div', { class: 'q-label' }, 'Go to an earlier date'),
      h('div', { class: 'custom-range' }, h('input', { type: 'date', class: 'time-input', value: t, max: t, onchange: (e) => (pick = e.target.value) }),
        h('button', { type: 'button', class: 'btn secondary sm', onclick: () => go('#/morning/' + pick) }, 'Morning'), h('button', { type: 'button', class: 'btn secondary sm', onclick: () => go('#/evening/' + pick) }, 'Evening'))),
    days.map((d) => {
      const logs = quickLogs(d, d);
      return h('div', { class: 'hist-day' },
        h('div', { class: 'hd-head' }, h('b', null, dayLabel(d)), h('span', { class: 'muted' }, treatmentDay(d) >= 1 ? ` · Day ${treatmentDay(d)}` : '')),
        h('div', { class: 'hd-links' },
          h('a', { class: 'hd-link', href: '#/morning/' + d }, mark(morning(d)), ' Morning'),
          h('a', { class: 'hd-link', href: '#/evening/' + d }, mark(evening(d)), ' Evening')),
        logs.length ? h('div', { class: 'hd-logs' }, logs.map((q) => h('a', { class: 'ql-item', href: `#/log/${q.kind}/${encodeURIComponent(q.key)}` }, h('span', null, fmtTime(q.ts)), h('span', null, qlSummary(q))))) : null);
    }),
    h('div', { class: 'card' }, h('h3', null, 'Weekly check-ins'),
      Array.from({ length: Math.max(1, weekOf()) }, (_, i) => i + 1).reverse().map((w) => { const [a, b] = weekRange(w); return h('a', { class: 'list-row', href: '#/weekly/' + w }, h('div', null, h('div', { class: 'lr-main' }, `Week ${w}`), h('div', { class: 'lr-sub' }, `${fmtShort(a)} – ${fmtShort(b)}`)), mark(weekly(w)), h('span', { class: 'chev' }, '›')); }),
      h('a', { class: 'list-row', href: '#/baseline' }, h('div', null, h('div', { class: 'lr-main' }, 'Pre-treatment baseline'), h('div', { class: 'lr-sub' }, 'Retrospective, one time')), mark(get('baseline')), h('span', { class: 'chev' }, '›'))),
  );
}

// ---------- Firsts ----------
function firstsView() {
  const firsts = all('ql').filter((q) => q.kind === 'moment' && q.first).sort((a, b) => b.ts.localeCompare(a.ts));
  const others = all('ql').filter((q) => q.kind === 'moment' && !q.first).sort((a, b) => b.ts.localeCompare(a.ts));
  const mt = Object.fromEntries(MOMENT_TYPES);
  return h('div', { class: 'page' },
    h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/') }, '‹ Home'), h('h1', null, 'Firsts'), h('span')),
    h('p', { class: 'muted' }, 'Meaningful moments: the things that show narcolepsy taking up less of your life.'),
    h('a', { class: 'btn primary block', href: '#/log/moment?first=1' }, '★ Add a First'),
    firsts.length ? h('div', { class: 'firsts' }, firsts.map((q) => h('a', { class: 'first-card', href: `#/log/moment/${encodeURIComponent(q.key)}` }, h('div', { class: 'fc-star', 'aria-hidden': 'true' }, '★'), h('div', null, h('div', { class: 'fc-text' }, q.text), h('div', { class: 'fine' }, `${fmtLong(q.date)} · Day ${treatmentDay(q.date)}`)))))
      : h('div', { class: 'card muted' }, 'Your Firsts will collect here.'),
    others.length ? [h('h2', { class: 'h-sec' }, 'Other notable moments'), others.map((q) => h('a', { class: 'ql-item block', href: `#/log/moment/${encodeURIComponent(q.key)}` }, h('span', null, fmtShort(q.date)), h('span', null, `${mt[q.mtype] ? mt[q.mtype] + ': ' : ''}${q.text}`)))] : null,
  );
}

// ---------- Onboarding & privacy ----------
function onboardingView() {
  const st = settings();
  let name = st.name || '', start = st.startDate;
  return h('div', { class: 'page onboard' },
    h('div', { class: 'ob-hero' }, h('div', { class: 'ob-mark', 'aria-hidden': 'true' }, '◐'), h('h1', null, 'Orzeyful Tracker')),
    h('div', { class: 'card' },
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Your name (shown only on reports you export)'), h('input', { class: 'text-line', value: name, autocomplete: 'name', oninput: (e) => (name = e.target.value) })),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Treatment start date'), h('input', { type: 'date', class: 'time-input', value: start, onchange: (e) => (start = e.target.value) }))),
    h('div', { class: 'card' }, h('h3', null, 'Where your data lives'),
      h('p', null, 'Everything stays on this phone, in this app’s private storage. There is no account and no server, and nothing is sent anywhere. Reports and exports are only created when you tap to download them.'),
      h('p', { class: 'fine' }, 'Because it stays on this phone, back up regularly (Settings → Download backup). Add the app to your Home Screen so iOS keeps its data.')),
    h('button', { type: 'button', class: 'btn primary block', onclick: async () => {
      if (!start) { toast('Please choose your treatment start date'); return; }
      const s = settings(); s.name = name.trim(); s.startDate = start; s.onboarded = true;
      await put(s); requestPersist(); go('#/');
    } }, 'Get started'));
}

export function privacyView() {
  return h('div', { class: 'page' },
    h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/settings') }, '‹ Settings'), h('h1', null, 'Privacy and safety'), h('span')),
    h('div', { class: 'card' }, h('h3', null, 'Where your information is stored'),
      h('p', null, 'All entries are stored only on this device, in the browser storage (IndexedDB) that belongs to this app. The app has no account, no server, no analytics and no third-party code. It works fully offline.'),
      h('p', null, 'Data leaves this phone only when you tap a download or export button, and then only as a file you choose where to save or share.'),
      h('p', null, 'Risks to know about: if you delete the app from your Home Screen, clear Safari website data, or lose the phone, the data is gone unless you have a backup. Use Settings → Download backup regularly and keep it somewhere private (for example iCloud Drive or Files).')),
    h('div', { class: 'card' }, h('h3', null, 'Medical safety'),
      h('p', null, 'This app helps you notice patterns and talk with your physician. It does not diagnose conditions or recommend changes to your medication.'),
      h('p', null, 'Seek prompt medical care for: being unable to urinate, severe lower abdominal pain, dark (tea or cola colored) urine, unexplained muscle pain or weakness, blood in your urine, or fever with urinary symptoms. For chest pain, fainting or a medical emergency, call 911.'),
      h('p', null, 'Persistent sleep difficulty that disrupts your life is worth discussing with your prescribing physician. The app will flag it when it shows up in your entries.')));
}

// ---------- boot ----------
window.addEventListener('hashchange', async () => { await flush(); render(); });
window.addEventListener('saved', () => { const el = document.getElementById('saved-ind'); if (el) { el.textContent = 'Saved ✓'; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 800); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

(async () => {
  await loadAll();
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // When a new version takes over, reload once so the new files are used straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return;
      // Never interrupt a check-in or quick log in progress; the update applies next time instead.
      if (/^#\/(log|morning|evening|weekly|baseline|report)/.test(location.hash)) return;
      reloaded = true; flush().then(() => location.reload()); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
})();
