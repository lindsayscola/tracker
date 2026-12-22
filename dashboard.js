// Trends: one simple chart per thing you track.
import { h, fmtNum } from './ui.js';
import { METRICS, series, stats, seSummary, usualTime } from './analysis.js';
import { lineChart, heatStrip } from './charts.js';
import { fmtHours } from './forms.js';
import { today, addDays, startDate, daysIn } from './dates.js';

export const RANGES = [['7', '7 days'], ['30', '30 days'], ['all', 'All']];
export function rangeDates(r) {
  const t = today();
  const first = startDate() && startDate() <= t ? startDate() : t;
  if (r === 'all') return [first, t];
  const from = addDays(t, 1 - Number(r));
  return [from < first ? first : from, t];
}
export const rangeChips = (value, onChange) => h('div', { class: 'range-row no-print' }, RANGES.map(([v, l]) => h('button', { type: 'button', class: 'chip' + (value === v ? ' on' : ''), 'aria-pressed': value === v ? 'true' : 'false', onclick: () => onChange(v) }, l)));

const days = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const show = (metric, v) => (v === null ? '—' : metric.unit === 'h' ? fmtHours(v) : fmtNum(v));

let range = '30';
export function dashboardView() {
  const root = h('div', { class: 'page' });
  const draw = () => {
    const [from, to] = rangeDates(range);
    const ds = daysIn(from, to);
    const cards = METRICS.filter((m) => m.kind !== 'nights').map((m) => {
      const st = stats(m, from, to);
      if (!st.n) return null;
      const points = series(m, from, to);
      return h('div', { class: 'card' },
        h('div', { class: 'tr-head' }, h('h3', null, m.label), h('span', { class: 'muted' }, m.note)),
        h('div', { class: 'tr-stat' }, h('b', null, show(m, st.mean)), ` average over ${days(st.n, 'day')}`, st.base !== null ? ` · ${show(m, st.base)} before` : ''),
        ds.length > 1 ? lineChart({ title: m.label, days: ds, series: [{ label: m.label, points, rollPoints: series(m, addDays(from, -6), to) }], min: m.min ?? 0, max: m.max, bars: m.kind === 'count', baseline: st.base, unit: m.unit }) : null);
    });
    const yesNo = (word) => METRICS.filter((m) => m.kind === 'nights' && (m.word || 'night') === word).map((m) => {
      const st = stats(m, from, to), at = usualTime(m, from, to);
      return st.n ? { label: m.label, sub: `${st.sum} of ${days(st.n, word)}${at ? `, around ${at}` : ''}`, binary: true, obs: series(m, from, to).filter((p) => p.v !== null) } : null;
    }).filter(Boolean);
    const nights = yesNo('night'), falloff = yesNo('day');
    const se = seSummary(from, to);
    const any = cards.some(Boolean) || nights.length || falloff.length || se.length;
    root.replaceChildren(
      h('header', { class: 'top plain' }, h('h1', null, 'Trends')),
      rangeChips(range, (v) => { range = v; draw(); }),
      ...(any ? [
        se.length ? h('div', { class: 'card' }, h('h3', null, 'Side effects'), heatStrip(se.map((s) => ({ label: s.label, sub: `${s.days} of ${days(s.n, 'day')}`, obs: s.obs })), ds)) : '',
        falloff.length ? h('div', { class: 'card' }, h('h3', null, 'Fall-off'), heatStrip(falloff, ds)) : '',
        ...cards.filter(Boolean),
        nights.length ? h('div', { class: 'card' }, h('h3', null, 'Nights'), heatStrip(nights, ds)) : '',
        h('p', { class: 'fine' }, 'Days you didn’t fill in are left out, never counted as zero.'),
      ] : [h('div', { class: 'card muted' }, 'Your charts will show up here after your first check-in.')]));
  };
  draw();
  return root;
}
