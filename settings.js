// Settings, reminders, customization, backup / restore / delete.
import { h, toast, download } from './ui.js';
import { settings, put, wipe, importAll, store } from './db.js';
import { allSideEffects } from './schema.js';
import { exportCSV } from './report.js';
import { go, render } from './app.js';
import { APP_VERSION } from './version.js';
import { today, addDays } from './dates.js';

export function settingsView() {
  const st = settings();
  const r = st.reminders || {};
  const save = async () => { await put(st); toast('Saved'); };
  const extras = allSideEffects(st).filter((s) => s.custom || s.archived);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return h('div', { class: 'page' },
    h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/') }, '‹ Today'), h('h1', null, 'Settings'), h('span')),
    !standalone ? h('div', { class: 'alert info' }, h('b', null, 'Install on your Home Screen: '), 'in Safari tap the Share button, then “Add to Home Screen”. It then opens like an app, works offline, and iOS keeps its storage.') : null,
    h('div', { class: 'card' }, h('h3', null, 'You'),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Name on doctor summary'), h('input', { class: 'text-line', value: st.name || '', onchange: (e) => { st.name = e.target.value.trim(); save(); } })),
      h('div', { class: 'q' }, h('div', { class: 'q-label' }, 'Treatment start date'), h('input', { type: 'date', class: 'time-input', value: st.startDate, onchange: (e) => { if (e.target.value) { st.startDate = e.target.value; save(); } } }))),
    h('div', { class: 'card' }, h('h3', null, 'Reminders'),
      h('p', { class: 'fine' }, 'Calendar alerts you can change or delete any time. Missing one is fine.'),
      h('div', { class: 'q row' }, h('div', { class: 'q-label' }, 'Morning'), h('input', { type: 'time', class: 'time-input', value: r.morning || '', onchange: (e) => { r.morning = e.target.value; st.reminders = r; save(); } })),
      h('div', { class: 'q row' }, h('div', { class: 'q-label' }, 'Evening'), h('input', { type: 'time', class: 'time-input', value: r.evening || '', onchange: (e) => { r.evening = e.target.value; st.reminders = r; save(); } })),
      h('button', { type: 'button', class: 'btn secondary block', onclick: () => { download('checkin-reminders.ics', buildICS(st), 'text/calendar'); toast('Open the file to add it to Calendar'); } }, 'Add reminders to my Calendar'),
      h('p', { class: 'fine' }, 'Downloads a calendar file with repeating events. Open it and tap “Add All”. Each alert links back to this app. To change the times later, delete the old “check-in” events in Calendar and add the new file.')),
    extras.length ? h('div', { class: 'card' }, h('h3', null, 'Side effects list'),
      extras.map((s) => h('div', { class: 'cust-row' + (s.archived ? ' archived' : '') }, h('span', null, s.label),
        h('button', { type: 'button', class: 'link-btn', onclick: async () => { if (s.custom) { const c = st.customSymptoms.find((x) => x.id === s.id); c.archived = !c.archived; } else delete st.hidden[s.id]; await save(); render(); } }, s.archived ? 'Show' : 'Hide')))) : null,
    h('div', { class: 'card' }, h('h3', null, 'Your data'),
      h('a', { class: 'list-row', href: '#/privacy' }, h('div', null, h('div', { class: 'lr-main' }, 'Where your data is stored, and medical safety'), h('div', { class: 'lr-sub' }, 'On this phone only. Nothing is sent anywhere.')), h('span', { class: 'chev' }, '›')),
      h('button', { type: 'button', class: 'btn secondary block', onclick: backup }, 'Download backup'),
      st.lastBackup ? h('p', { class: 'fine' }, `Last backup: ${st.lastBackup.slice(0, 10)}`) : h('p', { class: 'fine' }, 'No backup yet. Back up weekly and keep the file somewhere private.'),
      h('button', { type: 'button', class: 'btn secondary block', onclick: exportCSV }, 'Download as a spreadsheet'),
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
  if (r.morning) lines.push(...ev('morning', 'Morning check-in', tomorrow, r.morning, 'FREQ=DAILY', 'How did you sleep? Skip it if today’s not the day.', '#/morning'));
  if (r.evening) lines.push(...ev('evening', 'Evening check-in', today(), r.evening, 'FREQ=DAILY', 'A quick look back at today. Skip it if you need to.', '#/evening'));
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

