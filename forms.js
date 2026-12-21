// Generic check-in renderer: sections, conditional items, customization, side effects, ESS.
import { h, rating, counter, yesno, choice, multi, numberInput, timeInput, dateInput, textArea } from './ui.js';
import { allSideEffects, RED_FLAGS, ESS_ITEMS, ESS_OPTIONS, ESS_INSTRUCTIONS, ESS_COPYRIGHT, SEV_BANDS } from './schema.js';
import { settings, get, put } from './db.js';
import { seObservations, symptomRegistry, safetyMessages, val, num } from './analysis.js';
import { addDays, fmtShort, startDate } from './dates.js';

export const uiState = { open: {}, seOpen: {}, noteOpen: {} };

// Apply the user's customizations (added, hidden/archived, reordered questions).
export function sectionItems(section) {
  const st = settings();
  const custom = (st.customItems || []).filter((c) => c.section === section.id).map(customToItem);
  let items = [...section.items, ...custom].filter((i) => !st.hidden?.[i.id]);
  const order = st.order?.[section.id];
  if (order) items.sort((a, b) => idxOr(order, a.id) - idxOr(order, b.id));
  return items;
}
const idxOr = (arr, id) => { const i = arr.indexOf(id); return i === -1 ? 999 : i; };

export function customToItem(c) {
  const base = { id: c.id, label: c.label, custom: true };
  if (c.scale === 'func') return { ...base, type: 'rating', min: 1, max: 10, lo: c.lo || 'Extremely poor', hi: c.hi || 'Excellent', good: 'up', na: true };
  if (c.scale === 'neg') return { ...base, type: 'rating', min: 1, max: 10, lo: c.lo || 'Minimal', hi: c.hi || 'Extreme', good: 'down', na: true };
  if (c.scale === 'sev') return { ...base, type: 'rating', min: 0, max: 10, lo: 'Not experienced', hi: 'Very severe', good: 'down', sev: true };
  if (c.scale === 'yesno') return { ...base, type: 'yesno' };
  if (c.scale === 'counter') return { ...base, type: 'counter' };
  return { ...base, type: 'text', optional: true };
}

const answered = (v) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);

export function control(item, value, set, opts = {}) {
  switch (item.type) {
    case 'rating': return rating(item, value, set, opts);
    case 'counter': return opts.unknown ? numberInput(item, value, set) : counter(value, set);
    case 'yesno': return yesno(value, set);
    case 'choice': return choice(item.options, value, set, item.vertical);
    case 'multi': return multi(typeof item.options === 'function' ? item.options() : item.options, value, set);
    case 'number': return numberInput(item, value, set);
    case 'time': return timeInput(value, set);
    case 'date': return dateInput(value, set);
    case 'text': return textArea(value, set);
  }
  return h('div', null, '?');
}

function itemCard(item, rec, change, opts) {
  const v = rec.v[item.id];
  const isAuto = (rec.auto || []).includes(item.id) && answered(v);
  const extra = opts.extra?.[item.id];
  return h('div', { class: 'q' + (item.optional ? ' optional' : ''), 'data-id': item.id },
    h('div', { class: 'q-label' }, item.label, isAuto ? h('span', { class: 'badge' }, 'from quick logs') : null),
    item.help ? h('div', { class: 'q-help' }, item.help) : null,
    control(item, v, (nv, quiet) => change(item.id, nv, quiet), opts),
    extra ? extra(rec, change) : null,
  );
}

export function renderSections(sections, rec, change, opts = {}) {
  const wrap = h('div', { class: 'sections' });
  for (const sec of sections) {
    if (sec.special === 'sideEffects') { wrap.append(sideEffectsSection(sec, rec, change, opts)); continue; }
    if (sec.special === 'baselineSE') { wrap.append(baselineSESection(sec, rec, change, opts)); continue; }
    if (sec.special === 'ess') { wrap.append(essSection(sec, rec, change, opts)); continue; }
    let items = sectionItems(sec).filter((i) => !i.when || i.when(rec.v));
    if (opts.minimal) { items = items.filter((i) => i.core); if (!items.length) continue; }
    const done = items.filter((i) => answered(rec.v[i.id])).length;
    const key = opts.formKey + ':' + sec.id;
    const isOpen = opts.minimal || (uiState.open[key] ?? !!sec.open);
    const body = h('div', { class: 'sec-body' }, sec.note && !opts.minimal ? h('p', { class: 'sec-note' }, sec.note) : null, items.map((i) => itemCard(i, rec, change, opts)));
    wrap.append(h('section', { class: 'sec' + (isOpen ? ' open' : '') },
      opts.minimal ? null : h('button', { type: 'button', class: 'sec-head', 'aria-expanded': String(isOpen), onclick: () => { uiState.open[key] = !isOpen; opts.rerender(); } },
        h('span', { class: 'sec-title' }, sec.title),
        h('span', { class: 'sec-count' + (done && done === items.length ? ' full' : '') }, done ? `${done}/${items.length}` : 'Optional'),
        h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
      isOpen ? body : null));
  }
  return wrap;
}

// ---------- side effects (evening) ----------
function sevBand(v) { const b = SEV_BANDS.find(([a, z]) => v >= a && v <= z); return b ? b[2] : ''; }

function priorInfo(sid, date) {
  const obs = seObservations(sid, startDate(), addDays(date, -1)).filter((o) => o.v > 0);
  const reg = symptomRegistry()[sid];
  if (obs.length) { const l = obs[obs.length - 1]; return { seen: true, text: `Last: ${l.v} on ${fmtShort(l.d)}` }; }
  if (reg && reg.firstDate < date) return { seen: true, text: `First noted ${fmtShort(reg.firstDate)} · not yet rated` };
  return { seen: false };
}

async function registerSymptom(sid, date, value, onsetTime) {
  const rec = get('symptoms') || { key: 'symptoms', type: 'symptoms', list: {} };
  const reg = rec.list[sid];
  if (value > 0 && (!reg || reg.firstDate > date)) rec.list[sid] = { ...(reg || {}), firstDate: date, source: reg?.source || 'checkin' };
  else if (!(value > 0) && reg && reg.firstDate === date && reg.source === 'checkin') delete rec.list[sid];
  if (onsetTime !== undefined && rec.list[sid]) rec.list[sid].onsetTime = onsetTime;
  await put(rec);
}

function sideEffectsSection(sec, rec, change, opts) {
  const key = opts.formKey + ':' + sec.id;
  const isOpen = opts.minimal ? true : (uiState.open[key] ?? true);
  const list = allSideEffects(settings()).filter((s) => !s.archived);
  const se = rec.se || (rec.se = {});
  const setSe = (sid, v, quiet) => {
    if (v === undefined) delete se[sid]; else se[sid] = v;
    rec.autoSe = (rec.autoSe || []).filter((k) => k !== sid);
    registerSymptom(sid, rec.date, v);
    change('__se', null, quiet);
  };
  const linked = list.filter((s) => s.source);
  const rated = list.filter((s) => !s.source);
  const withInfo = rated.map((s) => ({ ...s, info: priorInfo(s.id, rec.date) }));
  const seen = withInfo.filter((s) => s.info.seen || se[s.id] > 0);
  const rest = withInfo.filter((s) => !seen.includes(s));
  const unanswered = withInfo.filter((s) => se[s.id] === undefined && !uiState.seOpen[rec.date + s.id]);
  const restUnanswered = rest.filter((s) => unanswered.includes(s));
  const answeredN = withInfo.length - unanswered.length;

  const row = (s) => {
    const v = se[s.id];
    const openKey = rec.date + s.id;
    const showGrid = v > 0 || uiState.seOpen[openKey];
    const reg = symptomRegistry()[s.id];
    const isNew = !s.info.seen && (v > 0 || showGrid);
    const isAuto = (rec.autoSe || []).includes(s.id);
    return h('div', { class: 'se-row' + (v > 0 ? ' active' : '') },
      h('div', { class: 'se-top' },
        h('div', { class: 'se-name' }, s.label, s.info.text ? h('div', { class: 'q-help' }, s.info.text) : null, isAuto ? h('span', { class: 'badge' }, 'from quick logs') : null),
        h('div', { class: 'se-btns' },
          h('button', { type: 'button', class: 'pill sm' + (v === 0 ? ' on' : ''), onclick: () => { uiState.seOpen[openKey] = false; setSe(s.id, v === 0 ? undefined : 0); } }, 'No'),
          h('button', { type: 'button', class: 'pill sm' + (showGrid ? ' on' : ''), onclick: () => { if (showGrid) { uiState.seOpen[openKey] = false; setSe(s.id, undefined); } else { uiState.seOpen[openKey] = true; opts.rerender(); } } }, 'Yes'))),
      showGrid ? h('div', { class: 'se-detail' },
        h('div', { class: 'q-help' }, 'How severe?'),
        h('div', { class: 'rate-grid' }, Array.from({ length: 10 }, (_, i) => i + 1).map((n) => h('button', { type: 'button', class: 'rate-btn' + (v === n ? ' on' : ''), onclick: () => setSe(s.id, n) }, n))),
        h('div', { class: 'anchors' }, h('span', null, '1 · Very mild'), h('span', { class: 'band' }, v > 0 ? `${v} · ${sevBand(v)}` : ''), h('span', null, '10 · Very severe')),
        isNew ? h('div', { class: 'se-new' }, h('div', { class: 'q-help' }, 'New symptom: about what time did it start? (optional)'),
          timeInput(reg?.onsetTime, (t) => registerSymptom(s.id, rec.date, v ?? 1, t || null).then(opts.rerender))) : null,
        (uiState.noteOpen[openKey] || rec.seNotes?.[s.id])
          ? textArea(rec.seNotes?.[s.id], (t) => { rec.seNotes = rec.seNotes || {}; if (t) rec.seNotes[s.id] = t; else delete rec.seNotes[s.id]; change('__se', null, true); }, 'Note (optional)')
          : h('button', { type: 'button', class: 'link-btn', onclick: () => { uiState.noteOpen[openKey] = true; opts.rerender(); } }, '+ Add a note'),
      ) : null);
  };

  const linkedRows = linked.map((s) => {
    const mv = val(rec.date, s.source);
    return h('div', { class: 'se-row linked' }, h('div', { class: 'se-name' }, s.label),
      h('div', { class: 'q-help' }, mv === null ? 'Not answered in this morning’s check-in' : `From this morning: ${mv} · ${sevBand(mv)}`));
  });

  const safety = safetyMessages(rec);
  const body = h('div', { class: 'sec-body' },
    safety.map((m) => h('div', { class: 'alert ' + m.level, role: 'alert' }, m.text)),
    h('p', { class: 'sec-note' }, 'Tap Yes for anything you noticed today. This list includes symptoms that may or may not be related to treatment.'),

    seen.length ? [h('h4', { class: 'sub' }, 'You’ve had these before'), seen.map(row)] : null,
    h('h4', { class: 'sub' }, seen.length ? 'Everything else' : 'Symptoms'),
    restUnanswered.length ? h('button', { type: 'button', class: 'btn secondary block', onclick: () => { for (const s of restUnanswered) se[s.id] = 0; change('__se'); } },
      opts.minimal ? `Nothing else today (mark ${restUnanswered.length} others as not experienced)` : `None of these: mark ${restUnanswered.length === rest.length ? 'all' : 'the remaining'} ${restUnanswered.length} as not experienced`) : null,
    opts.minimal ? h('p', { class: 'fine' }, 'Essentials mode: anything new can be logged with the Symptom quick log, or by turning essentials off.') : groupRows(rest, row),
    opts.minimal ? null : [h('h4', { class: 'sub' }, 'Sleep (from your morning check-in)'), linkedRows],
    h('div', { class: 'redflags' },
      h('div', { class: 'q-label' }, 'Rare but important: tick any that apply'),
      multi(RED_FLAGS, rec.v.redflags, (v) => change('redflags', v))),
  );
  return h('section', { class: 'sec' + (isOpen ? ' open' : '') },
    h('button', { type: 'button', class: 'sec-head', 'aria-expanded': String(isOpen), onclick: () => { uiState.open[key] = !isOpen; opts.rerender(); } },
      h('span', { class: 'sec-title' }, opts.minimal ? 'Side effects (quick)' : sec.title),
      h('span', { class: 'sec-count' + (!unanswered.length ? ' full' : '') }, `${answeredN}/${withInfo.length}`),
      h('span', { class: 'chev' }, '›')),
    isOpen ? body : null);
}

function groupRows(items, row) {
  const groups = {};
  for (const s of items) (groups[s.group] = groups[s.group] || []).push(s);
  return Object.entries(groups).map(([g, ss]) => h('div', { class: 'se-group' }, h('div', { class: 'se-group-title' }, g), ss.map(row)));
}

// ---------- baseline pre-existing symptoms ----------
function baselineSESection(sec, rec, change, opts) {
  const key = opts.formKey + ':' + sec.id;
  const isOpen = uiState.open[key] ?? false;
  const se = rec.se || (rec.se = {});
  const list = allSideEffects(settings()).filter((s) => !s.archived && !s.source);
  const done = list.filter((s) => se[s.id] !== undefined).length;
  const set = (sid, v) => { if (v === undefined) delete se[sid]; else se[sid] = v; change('__se'); };
  const row = (s) => {
    const v = se[s.id];
    const open = typeof v === 'number' && v > 0 || uiState.seOpen['b' + s.id];
    return h('div', { class: 'se-row' },
      h('div', { class: 'se-top' }, h('div', { class: 'se-name' }, s.label),
        h('div', { class: 'se-btns' },
          h('button', { type: 'button', class: 'pill sm' + (v === 0 ? ' on' : ''), onclick: () => { uiState.seOpen['b' + s.id] = false; set(s.id, v === 0 ? undefined : 0); } }, 'No'),
          h('button', { type: 'button', class: 'pill sm' + (open ? ' on' : ''), onclick: () => { if (open) { uiState.seOpen['b' + s.id] = false; set(s.id, undefined); } else { uiState.seOpen['b' + s.id] = true; opts.rerender(); } } }, 'Yes'),
          h('button', { type: 'button', class: 'pill sm' + (v === 'unk' ? ' on' : ''), onclick: () => set(s.id, v === 'unk' ? undefined : 'unk') }, '?'))),
      open ? h('div', { class: 'se-detail' }, h('div', { class: 'q-help' }, 'Typical severity before treatment'),
        h('div', { class: 'rate-grid' }, Array.from({ length: 10 }, (_, i) => i + 1).map((n) => h('button', { type: 'button', class: 'rate-btn' + (v === n ? ' on' : ''), onclick: () => set(s.id, n) }, n)))) : null);
  };
  return h('section', { class: 'sec' + (isOpen ? ' open' : '') },
    h('button', { type: 'button', class: 'sec-head', onclick: () => { uiState.open[key] = !isOpen; opts.rerender(); } },
      h('span', { class: 'sec-title' }, sec.title), h('span', { class: 'sec-count' }, done ? `${done}/${list.length}` : 'Optional'), h('span', { class: 'chev' }, '›')),
    isOpen ? h('div', { class: 'sec-body' }, h('p', { class: 'sec-note' }, sec.note + ' “?” = can’t recall.'), groupRows(list, row)) : null);
}

// ---------- Epworth ----------
function essSection(sec, rec, change, opts) {
  const key = opts.formKey + ':' + sec.id;
  const isOpen = uiState.open[key] ?? true;
  const vals = ESS_ITEMS.map((_, i) => num(rec.v['ess_' + (i + 1)]));
  const done = vals.filter((v) => v !== null).length;
  const total = done === 8 ? vals.reduce((a, b) => a + b, 0) : null;
  return h('section', { class: 'sec' + (isOpen ? ' open' : '') },
    h('button', { type: 'button', class: 'sec-head', onclick: () => { uiState.open[key] = !isOpen; opts.rerender(); } },
      h('span', { class: 'sec-title' }, sec.title), h('span', { class: 'sec-count' + (done === 8 ? ' full' : '') }, `${done}/8`), h('span', { class: 'chev' }, '›')),
    isOpen ? h('div', { class: 'sec-body' },
      h('p', { class: 'sec-note' }, ESS_INSTRUCTIONS),
      h('div', { class: 'ess-legend' }, ESS_OPTIONS.map(([n, l]) => h('span', null, h('b', null, n), ' = ', l))),
      ESS_ITEMS.map((label, i) => {
        const id = 'ess_' + (i + 1);
        return h('div', { class: 'q' }, h('div', { class: 'q-label' }, `${i + 1}. ${label}`),
          h('div', { class: 'pills four' }, ESS_OPTIONS.map(([n, l]) => h('button', { type: 'button', class: 'pill' + (rec.v[id] === n ? ' on' : ''), 'aria-label': `${n}, ${l}`, onclick: () => change(id, rec.v[id] === n ? undefined : n) }, n))));
      }),
      h('div', { class: 'ess-total' }, total === null ? `Total appears when all 8 are answered (${done}/8).` : h('span', null, 'Epworth total: ', h('b', null, total), ' / 24')),
      h('p', { class: 'fine' }, ESS_COPYRIGHT),
    ) : null);
}
