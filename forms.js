// Draws one question, and the side effects checklist.
import { h, rating, stepper, yesno, numberInput, timeInput, textArea, toast } from './ui.js';
import { SEVERITY, SIDE_EFFECT_GROUPS, allSideEffects, safetyNotes } from './schema.js';
import { settings, put } from './db.js';
import { hoursSlept, valueOf } from './analysis.js';

export const fmtHours = (hrs) => { const t = Math.round(hrs * 60); return `${Math.floor(t / 60)}h${t % 60 ? ` ${t % 60}m` : ''}`; };

export function question(item, rec, change, ui) {
  const value = valueOf(rec, item.id);
  if (item.when && !item.when((id) => valueOf(rec, id))) return null;
  const set = (v, quiet) => change(item.id, v, quiet);
  if (item.type === 'hours') {
    const hrs = hoursSlept(rec);
    const bad = hrs === null && rec.v.asleep && rec.v.waketime;
    return hrs === null && !bad ? null : h('div', { class: 'hours', role: 'status' }, bad ? 'Check those times: they don’t add up.' : [h('b', null, fmtHours(hrs)), ' slept']);
  }
  if (item.type === 'sideEffects') return sideEffects(item, rec, change, ui);
  const label = h('div', { class: 'q-label' }, item.label);
  if (item.type === 'time') return h('div', { class: 'q row' }, label, timeInput(value, set, item.label));
  if (item.type === 'count') return h('div', { class: 'q row' }, label, stepper(value, set, item.label));
  const control = item.type === 'rating' ? rating(item, value, set)
    : item.type === 'yesno' ? yesno(value, set)
    : item.type === 'text' ? textArea(value, set)
    : numberInput(item, value, set);
  return h('div', { class: 'q' }, label, control);
}

function sideEffects(item, rec, change, ui) {
  const st = settings();
  const se = rec.se;
  const list = allSideEffects(st);
  const on = (s) => se[s.id] !== undefined && se[s.id] !== 0;
  const visible = list.filter((s) => !s.archived || on(s));
  const toggle = (s) => {
    if (on(s)) delete se[s.id]; else se[s.id] = 'yes';
    rec.seReviewed = true;
    change(null);
  };
  const pill = (s) => h('button', { type: 'button', class: 'pill' + (on(s) ? ' on' : ''), 'aria-pressed': on(s) ? 'true' : 'false', onclick: () => toggle(s) }, s.label);
  const groups = SIDE_EFFECT_GROUPS.map(([g, , front]) => {
    const items = visible.filter((s) => s.group === g);
    if (!front && !ui.more && !items.some(on)) return h('button', { type: 'button', class: 'link-btn', onclick: () => { ui.more = true; change(null, undefined, false, true); } }, 'More side effects');
    return h('div', null, h('div', { class: 'se-group-title' }, g), h('div', { class: 'pills compact' }, items.map(pill)));
  });
  const add = async (input) => {
    const label = input.value.trim();
    if (!label) return;
    const id = 'cs_' + Date.now().toString(36);
    st.customSymptoms = [...(st.customSymptoms || []), { id, label }];
    await put(st);
    se[id] = 'yes'; rec.seReviewed = true; ui.adding = false;
    toast('Added'); change(null);
  };
  let input;
  const chosen = visible.filter(on);
  return h('div', { class: 'q' },
    h('div', { class: 'q-label' }, item.label), h('div', { class: 'q-help' }, item.help),
    groups,
    ui.adding ? h('div', { class: 'add-row' }, input = h('input', { class: 'text-line', placeholder: 'Name it', 'aria-label': 'New side effect' }), h('button', { type: 'button', class: 'btn secondary', onclick: () => add(input) }, 'Add'))
      : h('button', { type: 'button', class: 'link-btn', onclick: () => { ui.adding = true; change(null, undefined, false, true); } }, '+ Add one that’s not listed'),
    chosen.length ? h('div', { class: 'se-chosen' }, h('div', { class: 'q-label' }, 'How bad? (optional)'),
      chosen.map((s) => h('div', { class: 'se-detail' }, h('div', { class: 'se-name' }, s.label), rating(SEVERITY, se[s.id], (v) => { se[s.id] = v === undefined ? 'yes' : v; rec.seReviewed = true; change(null); })))) : null,
    safetyNotes(se).map((t) => h('div', { class: 'alert urgent' }, t)));
}
