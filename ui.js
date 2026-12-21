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

export function rating(item, value, onChange, opts = {}) {
  const nums = [];
  for (let i = Math.max(1, item.min); i <= item.max; i++) nums.push(i);
  const isNum = typeof value === 'number';
  const btn = (n) => h('button', {
    type: 'button', class: 'rate-btn' + (value === n ? ' on' : ''), 'aria-pressed': value === n ? 'true' : 'false',
    'aria-label': `${n}${item.lo && n === item.min ? ' ' + item.lo : ''}${item.hi && n === item.max ? ' ' + item.hi : ''}`,
    onclick: () => onChange(value === n ? undefined : n),
  }, n);
  const band = isNum ? bandLabel(item, value) : '';
  return h('div', { class: 'rating' },
    item.min === 0 ? h('button', { type: 'button', class: 'zero-btn' + (value === 0 ? ' on' : ''), onclick: () => onChange(value === 0 ? undefined : 0) }, item.sev ? '0 · Not experienced' : `0 · ${item.lo}`) : null,
    h('div', { class: 'anchors' }, h('span', null, item.min === 0 ? (item.sev ? '1 · Very mild' : '1 · Slight') : `${item.min} · ${item.lo}`), h('span', null, `${item.max} · ${item.hi}`)),
    h('div', { class: 'rate-grid' }, nums.map(btn)),
    (isNum || item.na || opts.unknown || value === 'na' || value === 'unk') && h('div', { class: 'rating-foot' },
      h('span', { class: 'band' }, isNum ? `${value}${band ? ' · ' + band : ''}` : value === 'na' ? 'Not applicable' : value === 'unk' ? 'Unknown' : ''),
      h('span', { class: 'chips-inline' },
        item.na ? h('button', { type: 'button', class: 'chip sm' + (value === 'na' ? ' on' : ''), onclick: () => onChange(value === 'na' ? undefined : 'na') }, 'N/A') : null,
        opts.unknown ? h('button', { type: 'button', class: 'chip sm' + (value === 'unk' ? ' on' : ''), onclick: () => onChange(value === 'unk' ? undefined : 'unk') }, 'Don’t know') : null,
      )),
  );
}

export function counter(value, onChange) {
  const n = typeof value === 'number' ? value : null;
  return h('div', { class: 'counter' },
    h('button', { type: 'button', class: 'cnt-btn', 'aria-label': 'Decrease', onclick: () => onChange(n === null ? 0 : Math.max(0, n - 1)) }, '−'),
    h('div', { class: 'cnt-val' + (n === null ? ' empty' : '') }, n === null ? '–' : n),
    h('button', { type: 'button', class: 'cnt-btn', 'aria-label': 'Increase', onclick: () => onChange(n === null ? 1 : n + 1) }, '+'),
    n === null ? h('button', { type: 'button', class: 'chip', onclick: () => onChange(0) }, 'None (0)') : h('button', { type: 'button', class: 'link-btn', onclick: () => onChange(undefined) }, 'Clear'),
  );
}

export function yesno(value, onChange) {
  return h('div', { class: 'pills two' },
    ['yes', 'no'].map((v) => h('button', { type: 'button', class: 'pill' + (value === v ? ' on' : ''), onclick: () => onChange(value === v ? undefined : v) }, v === 'yes' ? 'Yes' : 'No')));
}

export function choice(options, value, onChange, vertical) {
  return h('div', { class: 'pills' + (vertical ? ' vertical' : '') },
    options.map(([v, label]) => h('button', { type: 'button', class: 'pill' + (value === v ? ' on' : ''), onclick: () => onChange(value === v ? undefined : v) }, label)));
}

export function multi(options, value, onChange) {
  const set = new Set(value || []);
  return h('div', { class: 'pills' },
    options.map(([v, label]) => h('button', {
      type: 'button', class: 'pill' + (set.has(v) ? ' on' : ''), 'aria-pressed': set.has(v) ? 'true' : 'false',
      onclick: () => { set.has(v) ? set.delete(v) : set.add(v); onChange(set.size ? [...set] : undefined); },
    }, label)));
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

export function timeInput(value, onChange) {
  return h('div', { class: 'num-row' },
    h('input', { type: 'time', class: 'time-input', value: value || '', onchange: (e) => onChange(e.target.value || undefined) }),
    value ? h('button', { type: 'button', class: 'link-btn', onclick: () => onChange(undefined) }, 'Clear') : null);
}

export function dateInput(value, onChange) {
  return h('input', { type: 'date', class: 'time-input', value: value || '', onchange: (e) => onChange(e.target.value || undefined) });
}

export function textArea(value, onChange, placeholder = '') {
  const ta = h('textarea', { class: 'text-input', rows: 2, placeholder: placeholder || 'Type, or tap the 🎤 on your keyboard to dictate', oninput: (e) => { autosize(e.target); onChange(e.target.value || undefined, true); } });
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

export function card(...kids) { return h('div', { class: 'card' }, ...kids); }

export function download(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
