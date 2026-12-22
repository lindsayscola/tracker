// Hand-built SVG charts (no external libraries, works offline).
import { h, s, fmtNum } from './ui.js';
import { fmtShort, fmt } from './dates.js';
import { rolling } from './analysis.js';

const W = 340, H = 150, M = { l: 28, r: 10, t: 12, b: 22 };

function niceMax(v) { if (v <= 5) return 5; if (v <= 10) return 10; return Math.ceil(v / 5) * 5; }

// opts: { days, series:[{label, points:[{d,v}], color:'s1'}], min, max, baseline, markers:{date:[text]}, rollingAvg:true, unit, bars:false, good }
export function lineChart(opts) {
  const { days } = opts;
  const all = opts.series.flatMap((se) => se.points.map((p) => p.v)).filter((v) => v !== null);
  const min = opts.min ?? 0;
  const max = opts.max ?? niceMax(Math.max(1, ...all, opts.baseline ?? 0));
  const n = days.length;
  const iw = W - M.l - M.r, ih = H - M.t - M.b;
  const x = (i) => M.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
  const bw = Math.max(2, Math.min(14, iw / n - 2));
  const xb = (i) => M.l + ((i + 0.5) * iw) / n;
  const y = (v) => M.t + ih - ((v - min) / (max - min || 1)) * ih;
  const X = opts.bars ? xb : x;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': opts.title || 'chart' });

  // grid + y labels
  const ticks = [min, Math.round((min + max) / 2), max];
  for (const t of ticks) {
    svg.append(s('line', { x1: M.l, x2: W - M.r, y1: y(t), y2: y(t), class: 'grid' }));
    svg.append(s('text', { x: M.l - 6, y: y(t) + 3.5, class: 'axis', 'text-anchor': 'end' }, fmtNum(t, 0)));
  }
  // x labels: first, middle, last
  const xl = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : n === 2 ? [0, 1] : [0];
  for (const i of xl) svg.append(s('text', { x: X(i), y: H - 6, class: 'axis', 'text-anchor': i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle' }, fmtShort(days[i])));

  if (opts.baseline !== null && opts.baseline !== undefined) {
    svg.append(s('line', { x1: M.l, x2: W - M.r, y1: y(opts.baseline), y2: y(opts.baseline), class: 'baseline' }));
    svg.append(s('text', { x: W - M.r, y: y(opts.baseline) - 4, class: 'axis base-label', 'text-anchor': 'end' }, `Before ${fmtNum(opts.baseline)}`));
  }

  // markers for context / notes
  if (opts.markers) days.forEach((d, i) => { if (opts.markers[d]?.length) svg.append(s('path', { d: `M${X(i) - 3.5},${M.t - 8} l7,0 l-3.5,5 z`, class: 'marker' })); });

  const rolls = [];
  opts.series.forEach((se, si) => {
    const cls = se.color || 's' + (si + 1);
    const pts = days.map((d, i) => ({ i, v: se.points.find((p) => p.d === d)?.v ?? null }));
    if (opts.bars) {
      const sub = opts.series.length;
      const w = bw / sub;
      pts.forEach((p) => {
        if (p.v === null) return;
        const bx = xb(p.i) - bw / 2 + si * w;
        const top = y(p.v), bot = y(min);
        const hgt = Math.max(p.v > 0 ? 2 : 0, bot - top);
        if (p.v === 0) svg.append(s('line', { x1: bx, x2: bx + w - 1, y1: bot - 0.5, y2: bot - 0.5, class: 'zero-tick ' + cls }));
        else svg.append(s('path', { d: roundedTop(bx, bot - hgt, w - 1, hgt, Math.min(3, (w - 1) / 2)), class: 'bar ' + cls }));
      });
    } else {
      const showRoll = opts.rollingAvg !== false && n >= 7;
      pts.forEach((p) => { if (p.v !== null) svg.append(s('circle', { cx: x(p.i), cy: y(p.v), r: n > 45 ? 2 : 3, class: 'dot ' + cls + (showRoll ? ' faint' : '') })); });
      const line = showRoll ? rolling(se.rollPoints || se.points).filter((p) => days.includes(p.d)).map((p) => ({ i: days.indexOf(p.d), v: p.v })) : pts;
      if (showRoll) rolls[si] = line;
      let d = '', pen = false;
      for (const p of line) { if (p.v === null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`; pen = true; }
      if (d) svg.append(s('path', { d, class: 'line ' + cls }));
    }
  });

  // hover / tap layer
  const wrap = h('div', { class: 'chart-wrap' });
  const tip = h('div', { class: 'tip', role: 'status' });
  const cross = s('line', { y1: M.t, y2: M.t + ih, class: 'cross', visibility: 'hidden' });
  svg.append(cross);
  const showAt = (i) => {
    const d = days[i];
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible');
    const lines = opts.series.map((se, si) => {
      const v = se.points.find((p) => p.d === d)?.v ?? null;
      const r = rolls[si]?.find((p) => p.i === i)?.v ?? null;
      return h('div', null, opts.series.length > 1 ? h('span', { class: 'key ' + (se.color || 's' + (si + 1)) }) : null,
        opts.series.length > 1 ? se.label + ': ' : '', h('b', null, v === null ? 'no entry' : fmtNum(v) + (opts.unit ? ' ' + opts.unit : '')),
        r !== null ? h('span', { class: 'muted' }, ` · 7-day avg ${fmtNum(r)}`) : null);
    });
    tip.replaceChildren(h('div', { class: 'tip-date' }, fmt(d)), ...lines, ...(opts.markers?.[d] || []).map((t) => h('div', { class: 'tip-note' }, t)));
    tip.style.display = 'block';
    const px = (X(i) / W) * 100;
    tip.style.left = px < 50 ? `calc(${px}% + 8px)` : '';
    tip.style.right = px >= 50 ? `calc(${100 - px}% + 8px)` : '';
  };
  const hide = () => { tip.style.display = 'none'; cross.setAttribute('visibility', 'hidden'); };
  const idxFromEvent = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let i = opts.bars ? Math.floor(((px - M.l) / iw) * n) : Math.round(((px - M.l) / iw) * (n - 1));
    return Math.max(0, Math.min(n - 1, i));
  };
  svg.addEventListener('pointermove', (e) => showAt(idxFromEvent(e)));
  svg.addEventListener('pointerdown', (e) => showAt(idxFromEvent(e)));
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  wrap.append(svg, tip);

  const legend = opts.series.length > 1 ? h('div', { class: 'legend' }, opts.series.map((se, si) => h('span', null, h('span', { class: 'key ' + (se.color || 's' + (si + 1)) }), se.label))) : null;
  return h('div', { class: 'chart-box' }, legend, wrap);
}

function roundedTop(x, y, w, hgt, r) {
  r = Math.min(r, hgt);
  return `M${x},${y + hgt} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + hgt} Z`;
}

// Severity strip: one row per symptom, one cell per day. Empty outline = no entry.
export function heatStrip(rows, days) {
  const cell = Math.max(3, Math.min(14, 250 / days.length));
  const wrap = h('div', { class: 'heat' });
  for (const r of rows) {
    const map = Object.fromEntries(r.obs.map((o) => [o.d, o.v]));
    const svg = s('svg', { viewBox: `0 0 ${days.length * cell} ${cell}`, class: 'heat-row', preserveAspectRatio: 'none', role: 'img', 'aria-label': r.label });
    days.forEach((d, i) => {
      const v = map[d];
      const had = v !== undefined && v !== 0;
      const strength = r.binary ? 1 : typeof v === 'number' ? 0.25 + (v / 10) * 0.75 : 0.5;
      const t = s('title', {}, `${fmt(d)}: ${v === undefined ? 'no entry' : !had ? 'no' : r.binary || v === 'yes' ? 'yes' : 'severity ' + v}`);
      const rect = s('rect', { x: i * cell + 0.5, y: 0.5, width: cell - 1.5, height: cell - 1, rx: 1.5, class: v === undefined ? 'cell-missing' : !had ? 'cell-zero' : 'cell-sev', style: had ? `fill-opacity:${strength}` : null }, t);
      svg.append(rect);
    });
    wrap.append(h('div', { class: 'heat-line' }, h('div', { class: 'heat-label' }, r.label, r.sub ? h('span', { class: 'muted' }, ' ' + r.sub) : null), svg));
  }
  const binary = rows.every((r) => r.binary);
  wrap.append(h('div', { class: 'heat-legend' },
    h('span', null, h('i', { class: 'sw missing' }), 'No entry'), h('span', null, h('i', { class: 'sw zero' }), 'No'),
    binary ? h('span', null, h('i', { class: 'sw hi' }), 'Yes') : [h('span', null, h('i', { class: 'sw lo' }), 'Mild'), h('span', null, h('i', { class: 'sw hi' }), 'Severe')]));
  return wrap;
}
