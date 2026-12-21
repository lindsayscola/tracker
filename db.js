// Local-only storage: IndexedDB on this device. Nothing is sent anywhere.

const DB_NAME = 'orzeyful-tracker';
const STORE = 'records';
let dbp;

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}

// In-memory mirror of every record, keyed by record key.
export const store = { recs: {}, loaded: false };

export async function loadAll() {
  const all = await tx('readonly', (s) => s.getAll());
  store.recs = {};
  for (const r of all) store.recs[r.key] = r;
  store.loaded = true;
  if (!store.recs.settings) await put(defaultSettings());
  return store;
}

export function defaultSettings() {
  return {
    key: 'settings', type: 'settings', name: '', startDate: '', onboarded: false,
    reminders: { morning: '08:30', evening: '20:30', weekly: true, weeklyTime: '11:00' },
    hidden: {}, order: {}, customItems: [], customSymptoms: [], dismissed: {},
  };
}

export const settings = () => store.recs.settings || defaultSettings();
export const get = (key) => store.recs[key];
export const all = (type) => Object.values(store.recs).filter((r) => r.type === type);

export async function put(rec) {
  rec.updated = new Date().toISOString();
  store.recs[rec.key] = rec;
  await tx('readwrite', (s) => s.put(rec));
  window.dispatchEvent(new CustomEvent('saved'));
  return rec;
}

export async function del(key) {
  delete store.recs[key];
  await tx('readwrite', (s) => s.delete(key));
}

export async function wipe() {
  await tx('readwrite', (s) => s.clear());
  store.recs = {};
  await put(defaultSettings());
}

export async function importAll(records) {
  await tx('readwrite', (s) => { s.clear(); for (const r of records) if (r && r.key) s.put(r); });
  await loadAll();
}

// Debounced saver for check-in entries being edited.
const timers = {};
export function saveSoon(rec, ms = 350) {
  store.recs[rec.key] = rec;
  clearTimeout(timers[rec.key]);
  timers[rec.key] = setTimeout(() => put(rec), ms);
}
export async function flush() {
  for (const k of Object.keys(timers)) { clearTimeout(timers[k]); delete timers[k]; if (store.recs[k]) await put(store.recs[k]); }
}

export async function requestPersist() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch {}
  return false;
}
