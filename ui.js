// Tiny DOM helpers + the reusable input controls.
import { bandLabel } from './schema.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, v);
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export const fmtNum = (v, d = 1) => (v === null || v === undefined ? '—' : (Math.round(v * 10 ** d) / 10 ** d).toString());

// ---------- controls ----------
// Every control calls onChange(newValue). undefined = cleared (missing data).

export function rating(item, value, onChange) {
  const nums = [];
  for (let i = item.min; i <= item.max; i++) nums.push(i);
  const band = bandLabel(item, value);
  return h('div', { class: 'rating' },
    h('div', { class: 'anchors' }, h('span', null, `${item.min} · ${item.lo}`), h('span', null, `${item.max} · ${item.hi}`)),
    h('div', { class: 'rate-grid' }, nums.map((n) => h('button', {
      type: 'button', class: 'rate-btn' + (value === n ? ' on' : ''), 'aria-pressed': value === n ? 'true' : 'false',
      onclick: () => onChange(value === n ? undefined : n),
    }, n))),
    band ? h('div', { class: 'band' }, band) : null);
}

// Shows 0 until changed.
export function stepper(value, onChange, label) {
  const n = typeof value === 'number' ? value : 0;
  return h('div', { class: 'counter' },
    h('button', { type: 'button', class: 'cnt-btn', 'aria-label': `${label}: one less`, onclick: () => onChange(Math.max(0, n - 1)) }, '−'),
    h('div', { class: 'cnt-val' + (typeof value === 'number' ? '' : ' empty') }, n),
    h('button', { type: 'button', class: 'cnt-btn', 'aria-label': `${label}: one more`, onclick: () => onChange(n + 1) }, '+'));
}

export function yesno(value, onChange) {
  return h('div', { class: 'pills two' },
    ['yes', 'no'].map((v) => h('button', { type: 'button', class: 'pill' + (value === v ? ' on' : ''), onclick: () => onChange(value === v ? undefined : v) }, v === 'yes' ? 'Yes' : 'No')));
}

export function numberInput(item, value, onChange) {
  const input = h('input', {
    type: 'number', inputmode: item.step && item.step < 1 ? 'decimal' : 'numeric', step: item.step || 1, min: 0,
    value: typeof value === 'number' ? value : '', class: 'num-input', placeholder: '–',
    oninput: (e) => { const v = e.target.value === '' ? undefined : Number(e.target.value); onChange(v, true); },
  });
  return h('div', { class: 'num-row' },
    h('div', { class: 'num-wrap' }, input, item.unit ? h('span', { class: 'unit' }, item.unit) : null),
    item.chips ? h('div', { class: 'pills compact' }, item.chips.map((c) => h('button', { type: 'button', class: 'pill sm' + (value === c ? ' on' : ''), onclick: () => onChange(value === c ? undefined : c) }, c))) : null,
  );
}

export function timeInput(value, onChange, label) {
  return h('input', { type: 'time', class: 'time-input', 'aria-label': label, value: value || '', onchange: (e) => onChange(e.target.value || undefined) });
}

export function textArea(value, onChange, placeholder = '') {
  const ta = h('textarea', { class: 'text-input', rows: 2, placeholder: placeholder, oninput: (e) => { autosize(e.target); onChange(e.target.value || undefined, true); } });
  ta.value = value || '';
  requestAnimationFrame(() => autosize(ta));
  return ta;
}
function autosize(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 320) + 'px'; }

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200);
}

export function download(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
