import { settings } from './db.js';

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const startDate = () => settings().startDate;

// Day 1 = start date. Days before start are <= 0.
export const treatmentDay = (s = today()) => diffDays(startDate(), s) + 1;
export const weekOf = (s = today()) => { const d = treatmentDay(s); return d >= 1 ? Math.ceil(d / 7) : 0; };
export const weekRange = (n) => [addDays(startDate(), 7 * (n - 1)), addDays(startDate(), 7 * n - 1)];
export const completedWeeks = () => Math.max(0, Math.floor(treatmentDay() / 7));

export function daysIn(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmt = (s) => { const d = parse(s); return `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`; };
export const fmtLong = (s) => { const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
export const fmtShort = (s) => { const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };
export const fmtTime = (isoTs) => { const d = new Date(isoTs); let h = d.getHours(); const m = pad(d.getMinutes()); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
export const fmtHM = (hhmm) => { if (!hhmm) return ''; let [h, m] = hhmm.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
export const localDateOfTs = (ts) => iso(new Date(ts));
export const nowLocalInput = () => { const d = new Date(); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function dayLabel(s) {
  const t = today();
  if (s === t) return 'Today';
  if (s === addDays(t, -1)) return 'Yesterday';
  return fmt(s);
}
