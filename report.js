// One-page summary for the doctor, and the spreadsheet export.
import { h, fmtNum, download, toast } from './ui.js';
import { settings, get, store } from './db.js';
import { METRICS, stats, seSummary, usualTime } from './analysis.js';
import { rangeChips, rangeDates, show } from './dashboard.js';
import { today, startDate, fmtLong, fmtShort, treatmentDay, daysIn } from './dates.js';

let range = '30', withNotes = true;
export function summaryView() {
  const root = h('div', { class: 'page' });
  const draw = () => {
    const [from, to] = rangeDates(range);
    const st = settings();
    const se = seSummary(from, to);
    const ds = daysIn(from, to);
    const notes = ds.map((d) => [d, get('evening:' + d)?.v?.day_notes]).filter(([, t]) => t);
    const cell = (m, v) => (v === null ? '—' : m.kind === 'nights' ? `${fmtNum(v)} a week` : show(m, v));
    const rows = METRICS.map((m) => {
      const s = stats(m, from, to), at = usualTime(m, from, to);
      return h('tr', null, h('td', null, m.label, m.note || at ? h('div', { class: 'fine' }, at ? `average time ${at}` : m.note) : null), h('td', { class: 'num' }, cell(m, s.base)),
        h('td', { class: 'num' }, s.n === 0 ? '—' : m.kind === 'nights' ? `${s.sum} of ${s.n} ${m.word || 'night'}s` : show(m, s.mean)), h('td', { class: 'num' }, s.n));
    });
    const table = (heads, body) => h('table', { class: 'tbl r-tbl' }, h('thead', null, h('tr', null, heads.map((t, i) => h('th', { class: i ? 'num' : '' }, t)))), h('tbody', null, body));
    root.replaceChildren(
      h('header', { class: 'top plain no-print' }, h('h1', null, 'For your doctor')),
      rangeChips(range, (v) => { range = v; draw(); }),
      notes.length ? h('label', { class: 'switch-row no-print' }, h('input', { type: 'checkbox', checked: withNotes, onchange: (e) => { withNotes = e.target.checked; draw(); } }), h('span', { class: 'switch' }), h('span', null, 'Include my notes')) : '',
      h('article', { class: 'report' },
        h('div', { class: 'r-head' }, h('div', null, h('h1', null, 'Orzeyful summary'), st.name ? h('div', null, st.name) : null),
          h('div', { class: 'r-meta' }, `${fmtShort(from)} – ${fmtLong(to)}`, h('br'), `Started ${fmtLong(startDate())}`, h('br'), treatmentDay(to) >= 1 ? `Day ${treatmentDay(to)} of treatment` : '')),
        h('section', { class: 'r-sec' }, h('h2', null, 'Sleep, wakefulness and symptoms'), table(['', 'Before', 'Average', 'Days'], rows)),
        h('section', { class: 'r-sec' }, h('h2', null, 'Side effects'),
          se.length ? table(['', 'Days', 'Avg', 'Worst', 'Last'], se.map((s) => h('tr', null, h('td', null, s.label, s.before ? h('div', { class: 'fine' }, 'Also had before treatment') : null), h('td', { class: 'num' }, `${s.days} of ${s.n}`), h('td', { class: 'num' }, fmtNum(s.avg)), h('td', { class: 'num' }, s.worst ?? '—'), h('td', { class: 'num' }, fmtShort(s.last)))))
            : h('p', { class: 'muted' }, 'None recorded in this period.'),
          se.length ? h('p', { class: 'fine' }, 'Severity is 1 (very mild) to 10 (very severe).') : null),
        withNotes && notes.length ? h('section', { class: 'r-sec' }, h('h2', null, 'Notes'), h('ul', null, notes.map(([d, t]) => h('li', null, h('b', null, fmtShort(d) + ': '), t)))) : null,
        h('footer', { class: 'r-foot' }, 'Self-reported. Averages use only days with an entry. “Before” is from memory.')),
      h('button', { type: 'button', class: 'btn primary block no-print', onclick: () => window.print() }, 'Save as PDF or print'),
      h('p', { class: 'fine center no-print' }, 'Nothing is sent for you. You choose where the PDF goes.'));
  };
  draw();
  return root;
}

export function exportCSV() {
  const esc = (v) => { let s = Array.isArray(v) ? v.join('; ') : typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? ''); if (/^[=+@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['type', 'date', 'time', 'question', 'answer']];
  const skip = new Set(['key', 'type', 'updated', 'created', 'auto', 'autoSe', 'v', 'se', 'seNotes', 'seReviewed', 'date', 'week', 'ts', 'kind']);
  const recs = Object.values(store.recs).filter((r) => ['morning', 'evening', 'weekly', 'baseline', 'ql'].includes(r.type)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  for (const r of recs) {
    const base = [r.type === 'ql' ? 'quicklog_' + r.kind : r.type, r.date || (r.week ? 'week ' + r.week : ''), r.ts || ''];
    for (const [k, v] of Object.entries(r.v || {})) rows.push([...base, k, v]);
    for (const [k, v] of Object.entries(r.se || {})) rows.push([...base, 'side_effect:' + k, v]);
    for (const [k, v] of Object.entries(r.seNotes || {})) rows.push([...base, 'side_effect_note:' + k, v]);
    for (const [k, v] of Object.entries(r)) if (!skip.has(k)) rows.push([...base, k, v]);
  }
  download(`orzeyful-data-${today()}.csv`, rows.map((r) => r.map(esc).join(',')).join('\n'), 'text/csv');
  toast('Spreadsheet downloaded');
}
