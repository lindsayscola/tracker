// Router, Today screen, first-launch screen, privacy.
import { h, toast } from './ui.js';
import { loadAll, settings, put, get, requestPersist, flush } from './db.js';
import { checkinView } from './checkins.js';
import { dashboardView } from './dashboard.js';
import { summaryView } from './report.js';
import { settingsView } from './settings.js';
import { hasAnswers } from './analysis.js';
import { today, addDays, treatmentDay, fmtLong } from './dates.js';

export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

const TABS = [['#/', 'Today', 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z'], ['#/trends', 'Trends', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['#/doctor', 'Doctor', 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8']];
const tabbar = (active) => h('nav', { class: 'tabbar no-print', 'aria-label': 'Main' }, TABS.map(([href, label, d]) =>
  h('a', { href, class: 'tab' + (active === href ? ' on' : ''), 'aria-current': active === href ? 'page' : null },
    h('span', { class: 'tab-ic', html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` }), label)));

export function render() {
  const [r, a] = (location.hash || '#/').replace(/^#\//, '').split(/[/?]/).filter(Boolean);
  let view, tab = null;
  if (!settings().onboarded && r !== 'privacy') view = onboardingView();
  else if (r === 'morning' || r === 'evening' || r === 'baseline') view = checkinView(r, a);
  else if (r === 'trends') { view = dashboardView(); tab = '#/trends'; }
  else if (r === 'doctor') { view = summaryView(); tab = '#/doctor'; }
  else if (r === 'settings') view = settingsView();
  else if (r === 'privacy') view = privacyView();
  else { view = homeView(); tab = '#/'; }
  document.getElementById('app').replaceChildren(view, ...(tab ? [tabbar(tab)] : []));
  document.body.classList.toggle('has-tabs', !!tab);
  window.scrollTo(0, 0);
}

// ---------- Today ----------
function homeView() {
  const t = today(), y = addDays(t, -1), day = treatmentDay(t), hour = new Date().getHours();
  const card = (kind, date, sub, now) => {
    const saved = hasAnswers(get(kind === 'baseline' ? kind : `${kind}:${date}`));
    return h('a', { class: 'ci-card' + (now && !saved ? ' now' : ''), href: kind === 'baseline' ? '#/baseline' : `#/${kind}/${date}` },
      h('div', null, h('div', { class: 'ci-title' }, { morning: 'Morning', evening: 'Evening', baseline: 'Before Orzeyful' }[kind]), h('div', { class: 'ci-sub' }, sub)),
      saved ? h('span', { class: 'ci-status done' }, 'Saved') : null, h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
  };
  return h('div', { class: 'page home' },
    h('header', { class: 'home-head' },
      h('div', null, h('div', { class: 'hh-date' }, fmtLong(t)), h('div', { class: 'hh-day' }, day >= 1 ? `Day ${day}` : 'Not started yet')),
      h('a', { class: 'gear', href: '#/settings' }, 'Settings')),
    card('morning', t, 'How you slept', hour < 14),
    card('evening', t, 'How today went', hour >= 17),
    h('a', { class: 'past-link', href: '#/evening/' + y }, 'Fill in or change a past day'),
    hasAnswers(get('baseline')) ? h('a', { class: 'past-link', href: '#/baseline' }, 'Edit “Before Orzeyful”') : card('baseline', null, 'One time, so you can see what changed'));
}

// ---------- Onboarding & privacy ----------
function onboardingView() {
  const st = settings();
  let name = st.name || '', start = st.startDate;
  return h('div', { class: 'page onboard' },
    h('div', { class: 'ob-hero' }, h('div', { class: 'ob-mark', 'aria-hidden': 'true' }, '◐'), h('h1', null, 'Orzeyful Tracker')),
    h('div', { class: 'card' },
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Your name (only shown on your doctor summary)'), h('input', { class: 'text-line', value: name, autocomplete: 'name', oninput: (e) => (name = e.target.value) })),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Treatment start date'), h('input', { type: 'date', class: 'time-input', value: start, onchange: (e) => (start = e.target.value) }))),
    h('div', { class: 'card' }, h('h3', null, 'Where your data lives'),
      h('p', null, 'Everything stays on this phone, in this app’s private storage. There is no account and no server, and nothing is sent anywhere.'),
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
      h('p', null, 'Persistent sleep difficulty that disrupts your life is worth discussing with your prescribing physician.')));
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
      // Never interrupt a check-in in progress; the update applies next time instead.
      if (/^#\/(morning|evening|baseline)/.test(location.hash)) return;
      reloaded = true; flush().then(() => location.reload()); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
})();
