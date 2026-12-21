// Settings, reminders, customization, backup / restore / delete.
import { h, toast, download } from './ui.js';
import { settings, put, wipe, importAll, store, requestPersist } from './db.js';
import { MORNING, EVENING, WEEKLY, SIDE_EFFECT_GROUPS, allSideEffects } from './schema.js';
import { sectionItems, customToItem } from './forms.js';
import { go, render } from './app.js';
import { APP_VERSION } from './version.js';
import { today, addDays, startDate, parse } from './dates.js';

export function settingsView() {
  const st = settings();
  const r = st.reminders || {};
  const save = async () => { await put(st); toast('Saved'); };
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return h('div', { class: 'page' },
    h('header', { class: 'top plain' }, h('h1', null, 'Settings')),
    !standalone ? h('div', { class: 'alert info' }, h('b', null, 'Install on your Home Screen: '), 'in Safari tap the Share button, then “Add to Home Screen”. It then opens like an app, works offline, and iOS keeps its storage.') : null,
    h('div', { class: 'card' }, h('h3', null, 'You'),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Name on reports'), h('input', { class: 'text-line', value: st.name || '', onchange: (e) => { st.name = e.target.value.trim(); save(); } })),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Treatment start date'), h('input', { type: 'date', class: 'time-input', value: st.startDate, onchange: (e) => { if (e.target.value) { st.startDate = e.target.value; save(); } } }))),
    h('div', { class: 'card' }, h('h3', null, 'Reminders'),
      h('p', { class: 'fine' }, 'Gentle calendar alerts you can change or delete any time. Missing a check-in is fine; there are no streaks.'),
      h('div', { class: 'q row' }, h('div', { class: 'q-label' }, 'Morning'), h('input', { type: 'time', class: 'time-input', value: r.morning || '', onchange: (e) => { r.morning = e.target.value; st.reminders = r; save(); } })),
      h('div', { class: 'q row' }, h('div', { class: 'q-label' }, 'Evening'), h('input', { type: 'time', class: 'time-input', value: r.evening || '', onchange: (e) => { r.evening = e.target.value; st.reminders = r; save(); } })),
      h('label', { class: 'switch-row' }, h('input', { type: 'checkbox', checked: !!r.weekly, onchange: (e) => { r.weekly = e.target.checked; st.reminders = r; save(); } }), h('span', { class: 'switch' }), h('span', null, `Weekly check-in reminder (${weekdayName()})`)),
      r.weekly ? h('div', { class: 'q row' }, h('div', { class: 'q-label' }, 'Weekly time'), h('input', { type: 'time', class: 'time-input', value: r.weeklyTime || '', onchange: (e) => { r.weeklyTime = e.target.value; st.reminders = r; save(); } })) : null,
      h('button', { type: 'button', class: 'btn secondary block', onclick: () => { download('checkin-reminders.ics', buildICS(st), 'text/calendar'); toast('Open the file to add it to Calendar'); } }, 'Add reminders to my Calendar'),
      h('p', { class: 'fine' }, 'Downloads a calendar file with repeating events. Open it and tap “Add All”. Each alert links back to this app. To change the times later, delete the old “check-in” events in Calendar and add the new file.')),
    h('div', { class: 'card' }, h('h3', null, 'Questions and symptoms'),
      h('a', { class: 'list-row', href: '#/customize' }, h('div', null, h('div', { class: 'lr-main' }, 'Customize questions'), h('div', { class: 'lr-sub' }, 'Add, reorder, archive or restore. History is always kept.')), h('span', { class: 'chev' }, '›'))),
    h('div', { class: 'card' }, h('h3', null, 'Your data'),
      h('a', { class: 'list-row', href: '#/privacy' }, h('div', null, h('div', { class: 'lr-main' }, 'Where your data is stored, and medical safety'), h('div', { class: 'lr-sub' }, 'On this phone only. Nothing is sent anywhere.')), h('span', { class: 'chev' }, '›')),
      h('button', { type: 'button', class: 'btn secondary block', onclick: backup }, 'Download backup'),
      st.lastBackup ? h('p', { class: 'fine' }, `Last backup: ${st.lastBackup.slice(0, 10)}`) : h('p', { class: 'fine' }, 'No backup yet. Back up weekly and keep the file somewhere private.'),
      h('label', { class: 'btn secondary block file-btn' }, 'Restore from a backup', h('input', { type: 'file', accept: '.json,application/json', onchange: restore })),
      h('button', { type: 'button', class: 'btn danger-quiet block', onclick: deleteAll }, 'Delete all data on this phone')),
    h('div', { class: 'card' }, h('h3', null, 'App version'),
      h('p', null, `You’re using version ${APP_VERSION}.`),
      h('button', { type: 'button', class: 'btn secondary block', onclick: getLatest }, 'Get the latest version'),
      h('p', { class: 'fine' }, 'Updates never change or remove your entries.')),
    h('p', { class: 'fine center' }, 'Personal tracking tool, not a medical device.'),
  );
}

async function getLatest() {
  toast('Checking for updates…');
  try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch {}
  setTimeout(() => location.reload(), 800);
}

function weekdayName() { return parse(addDays(startDate(), 6)).toLocaleDateString('en-US', { weekday: 'long' }) + 's'; }

async function backup() {
  const st = settings();
  st.lastBackup = new Date().toISOString();
  await put(st);
  const data = { app: 'orzeyful-tracker', version: 1, exported: new Date().toISOString(), records: Object.values(store.recs) };
  download(`orzeyful-backup-${today()}.json`, JSON.stringify(data, null, 1), 'application/json');
  toast('Backup downloaded');
  render();
}

async function restore(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'orzeyful-tracker' || !Array.isArray(data.records)) throw new Error('Not a tracker backup');
    if (!confirm(`Replace everything on this phone with the backup from ${String(data.exported).slice(0, 10)} (${data.records.length} records)?`)) return;
    await importAll(data.records);
    toast('Backup restored');
    go('#/');
  } catch (err) { alert('Could not restore: ' + err.message); }
}

async function deleteAll() {
  const typed = prompt('This permanently deletes every entry on this phone and cannot be undone. Download a backup first if you might want it.\n\nType DELETE to confirm.');
  if (typed !== 'DELETE') { toast('Nothing deleted'); return; }
  await wipe();
  toast('All data deleted');
  go('#/');
}

// ---------- ICS ----------
function buildICS(st) {
  const r = st.reminders || {};
  const url = location.href.split('#')[0];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const dt = (date, time) => date.replace(/-/g, '') + 'T' + time.replace(':', '') + '00';
  const tomorrow = addDays(today(), 1);
  const ev = (uid, title, date, time, rrule, desc, hash) => [
    'BEGIN:VEVENT', `UID:${uid}-${stamp}@orzeyful-tracker`, `DTSTAMP:${stamp}`, `DTSTART:${dt(date, time)}`, 'DURATION:PT5M', `RRULE:${rrule}`,
    `SUMMARY:${title}`, `DESCRIPTION:${desc}\\n${url}${hash}`, `URL:${url}${hash}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orzeyful Tracker//EN', 'CALSCALE:GREGORIAN'];
  if (r.morning) lines.push(...ev('morning', 'Morning check-in (1–2 min, optional)', tomorrow, r.morning, 'FREQ=DAILY', 'How did you sleep? Skip it if today’s not the day.', '#/morning'));
  if (r.evening) lines.push(...ev('evening', 'Evening check-in (2–3 min, optional)', today(), r.evening, 'FREQ=DAILY', 'Quick look back at today. The essentials-only version is fine.', '#/evening'));
  if (r.weekly && r.weeklyTime) {
    const days = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    let first = addDays(startDate(), 6);
    while (first < today()) first = addDays(first, 7);
    lines.push(...ev('weekly', 'Weekly check-in (3–5 min)', first, r.weeklyTime, `FREQ=WEEKLY;BYDAY=${days[parse(first).getDay()]}`, 'Weekly reflection and Epworth. Any time this weekend is fine.', '#/weekly'));
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// ---------- Customize ----------
const FORMS = [['Morning', MORNING], ['Evening', EVENING], ['Weekly', WEEKLY]];
const openDetails = new Set();

export function customizeView() {
  const root = h('div', { class: 'page' });
  const rerender = () => { const y = window.scrollY; root.replaceChildren(...build()); window.scrollTo(0, y); };
  const st = settings();
  st.hidden = st.hidden || {}; st.order = st.order || {}; st.customItems = st.customItems || []; st.customSymptoms = st.customSymptoms || [];
  const save = async () => { await put(st); rerender(); };

  function allItemsFor(sec) {
    const custom = st.customItems.filter((c) => c.section === sec.id).map(customToItem);
    let items = [...sec.items, ...custom];
    const order = st.order[sec.id];
    if (order) items.sort((a, b) => (order.indexOf(a.id) + 1 || 999) - (order.indexOf(b.id) + 1 || 999));
    return items;
  }
  function move(sec, id, dir) {
    const ids = allItemsFor(sec).map((i) => i.id);
    const i = ids.indexOf(id), j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    st.order[sec.id] = ids; save();
  }

  function build() {
    let newSec = EVENING[0].id, newLabel = '', newScale = 'func';
    let newSym = '', newCtx = '';
    st.customContext = st.customContext || [];
    return [
      h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/settings') }, '‹ Settings'), h('h1', null, 'Customize'), h('span')),
      h('p', { class: 'muted' }, 'Archiving hides a question from check-ins but keeps all past answers in your charts, reports and exports. Restore it any time.'),
      h('div', { class: 'card' }, h('h3', null, 'Add a question'),
        h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Question'), h('input', { class: 'text-line', placeholder: 'e.g. Ability to drive safely', oninput: (e) => (newLabel = e.target.value) })),
        h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Where'), h('select', { class: 'select', onchange: (e) => (newSec = e.target.value) },
          FORMS.flatMap(([f, secs]) => secs.filter((s) => !s.special).map((s) => h('option', { value: s.id }, `${f}: ${s.title}`))))),
        h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Answer type'), h('select', { class: 'select', onchange: (e) => (newScale = e.target.value) },
          [['func', '1–10, higher is better'], ['neg', '1–10, higher is worse'], ['sev', '0–10 symptom severity'], ['yesno', 'Yes / No'], ['counter', 'Count'], ['text', 'Text note']].map(([v, l]) => h('option', { value: v }, l)))),
        h('button', { type: 'button', class: 'btn primary', onclick: () => { if (!newLabel.trim()) return toast('Type the question first'); st.customItems.push({ id: 'cq_' + Date.now().toString(36), section: newSec, label: newLabel.trim(), scale: newScale }); toast('Question added'); save(); } }, 'Add question')),
      h('div', { class: 'card' }, h('h3', null, 'Side effects and symptoms'),
        allSideEffects(st).filter((s) => !s.source).map((s) => h('div', { class: 'cust-row' + (s.archived ? ' archived' : '') }, h('span', null, s.label, s.custom ? h('span', { class: 'badge' }, 'added') : null),
          h('button', { type: 'button', class: 'link-btn', onclick: () => { if (s.custom) { const c = st.customSymptoms.find((x) => x.id === s.id); c.archived = !c.archived; } else { if (st.hidden[s.id]) delete st.hidden[s.id]; else st.hidden[s.id] = true; } save(); } }, s.archived ? 'Restore' : 'Archive'))),
        h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Add a symptom to track'), h('input', { class: 'text-line', placeholder: 'e.g. Dry mouth', oninput: (e) => (newSym = e.target.value) })),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => { if (!newSym.trim()) return; st.customSymptoms.push({ id: 'cs_' + Date.now().toString(36), label: newSym.trim() }); toast('Symptom added'); save(); } }, 'Add symptom')),
      h('div', { class: 'card' }, h('h3', null, 'Unusual-day factors (evening check-in)'),
        h('p', { class: 'fine' }, 'Built in: travel, jet lag, illness, unusual stress, unusual physical activity. Add your own here; they stay on this device.'),
        st.customContext.map((c) => h('div', { class: 'cust-row' + (c.archived ? ' archived' : '') }, h('span', null, c.label), h('button', { type: 'button', class: 'link-btn', onclick: () => { c.archived = !c.archived; save(); } }, c.archived ? 'Restore' : 'Archive'))),
        h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Add a factor'), h('input', { class: 'text-line', placeholder: 'e.g. Poor sleep the night before', oninput: (e) => (newCtx = e.target.value) })),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => { if (!newCtx.trim()) return; st.customContext.push({ id: 'cc_' + Date.now().toString(36), label: newCtx.trim() }); toast('Factor added'); save(); } }, 'Add factor')),
      ...FORMS.map(([f, secs]) => h('div', { class: 'card' }, h('h3', null, f + ' check-in'),
        secs.filter((s) => !s.special).map((sec) => h('details', { class: 'mini', open: openDetails.has(sec.id), ontoggle: (e) => { e.target.open ? openDetails.add(sec.id) : openDetails.delete(sec.id); } }, h('summary', null, sec.title),
          allItemsFor(sec).map((it) => { const archived = !!st.hidden[it.id]; return h('div', { class: 'cust-row' + (archived ? ' archived' : '') },
            h('span', null, it.label, it.custom ? h('span', { class: 'badge' }, 'added') : null, it.when ? h('span', { class: 'muted' }, ' (follow-up)') : null),
            h('span', { class: 'cust-btns' },
              h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Move up', onclick: () => move(sec, it.id, -1) }, '↑'),
              h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Move down', onclick: () => move(sec, it.id, 1) }, '↓'),
              h('button', { type: 'button', class: 'link-btn', onclick: () => { if (archived) delete st.hidden[it.id]; else st.hidden[it.id] = true; save(); } }, archived ? 'Restore' : 'Archive'))); }))))),
    ];
  }
  root.append(...build());
  return root;
}
