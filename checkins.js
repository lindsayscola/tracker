// Check-in screens (morning, evening, weekly, baseline) and quick logs.
import { h, rating, choice, multi, numberInput, textArea, toast, yesno } from './ui.js';
import { MORNING, EVENING, WEEKLY, BASELINE, NAP_EVENTS, VOLUMES, RELIEF, MOMENT_TYPES, MOMENT_TAGS, FIRST_IDEAS, NAP_EVENT_IS_NAP, CAT_SYMPTOMS, CAT_TRIGGERS, allSideEffects } from './schema.js';
import { get, put, del, saveSoon, flush, settings } from './db.js';
import { renderSections, uiState } from './forms.js';
import { applyAuto, derivedEvening, quickLogs, bathroomSafety, essTotal } from './analysis.js';
import { today, addDays, dayLabel, fmtLong, weekRange, weekOf, treatmentDay, nowLocalInput, localDateOfTs, fmtTime, fmtShort, startDate } from './dates.js';
import { go } from './app.js';

const TITLES = { morning: 'Morning check-in', evening: 'Evening check-in', weekly: 'Weekly check-in', baseline: 'Pre-treatment baseline' };
uiState.minimal = uiState.minimal || {};

function blankRec(kind, param) {
  const key = kind === 'baseline' ? 'baseline' : `${kind}:${param}`;
  const rec = { key, type: kind, v: {}, se: {}, seNotes: {}, auto: [], autoSe: [], created: new Date().toISOString() };
  if (kind === 'weekly') rec.week = Number(param); else if (kind !== 'baseline') rec.date = param;
  return rec;
}

export function checkinView(kind, param) {
  if (kind === 'morning' || kind === 'evening') param = param || today();
  if (kind === 'weekly') param = Number(param || Math.max(1, weekOf()));
  const key = kind === 'baseline' ? 'baseline' : `${kind}:${param}`;
  let rec = get(key) ? structuredClone(get(key)) : blankRec(kind, param);
  rec.v = rec.v || {}; rec.se = rec.se || {};
  let persisted = !!get(key);

  if (kind === 'evening') {
    const d = derivedEvening(param);
    if (Object.keys(d.v).length || Object.keys(d.se).length) { applyAuto(rec); saveSoon(rec, 50); persisted = true; }
  }

  const root = h('div', { class: 'page checkin' });
  const sections = { morning: MORNING, evening: EVENING, weekly: WEEKLY, baseline: BASELINE }[kind];

  const change = (id, v, quiet) => {
    if (id !== '__se') {
      if (v === undefined) delete rec.v[id]; else rec.v[id] = v;
      rec.auto = (rec.auto || []).filter((k) => k !== id);
    }
    persisted = true;
    saveSoon(rec);
    if (!quiet) rerender();
  };

  const extra = {};
  if (kind === 'morning') extra.sleep_hours = (r, ch) => {
    const b = r.v.bedtime, w = r.v.waketime;
    if (!b || !w) return null;
    const [bh, bm] = b.split(':').map(Number), [wh, wm] = w.split(':').map(Number);
    let mins = wh * 60 + wm - (bh * 60 + bm); if (mins <= 0) mins += 1440;
    const hrs = Math.round((mins / 60) * 4) / 4;
    return h('button', { type: 'button', class: 'link-btn', onclick: () => ch('sleep_hours', hrs) }, `Time in bed was ${Math.floor(mins / 60)}h ${mins % 60}m. Tap to use ${hrs} h, then adjust for time awake`);
  };

  function rerender() {
    const y = window.scrollY;
    root.replaceChildren(...build());
    window.scrollTo(0, y);
  }

  function build() {
    const minimal = (kind === 'morning' || kind === 'evening') && !!uiState.minimal[kind];
    const out = [];
    out.push(h('header', { class: 'top' },
      h('button', { type: 'button', class: 'back', onclick: async () => { await flush(); go('#/'); } }, '‹ Home'),
      h('h1', null, TITLES[kind]),
      h('span', { class: 'saved', id: 'saved-ind' }, persisted ? 'Saved' : '')));

    if (kind === 'morning' || kind === 'evening') {
      const prev = addDays(param, -1), next = addDays(param, 1);
      out.push(h('div', { class: 'datenav' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous day', onclick: async () => { await flush(); go(`#/${kind}/${prev}`); } }, '‹'),
        h('div', null, h('div', { class: 'dn-main' }, dayLabel(param)), h('div', { class: 'dn-sub' }, treatmentDay(param) >= 1 ? `Day ${treatmentDay(param)} · ${kind === 'morning' ? 'about last night' : 'about today'}` : 'Before treatment start')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next day', disabled: next > today(), onclick: async () => { await flush(); go(`#/${kind}/${next}`); } }, '›')));
      out.push(h('label', { class: 'switch-row' },
        h('input', { type: 'checkbox', checked: minimal, onchange: (e) => { uiState.minimal[kind] = e.target.checked; rerender(); } }),
        h('span', { class: 'switch' }), h('span', null, 'Hard day? Show only the essentials')));
    }
    if (kind === 'weekly') {
      const [a, b] = weekRange(param);
      out.push(h('div', { class: 'datenav' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous week', disabled: param <= 1, onclick: async () => { await flush(); go(`#/weekly/${param - 1}`); } }, '‹'),
        h('div', null, h('div', { class: 'dn-main' }, `Week ${param}`), h('div', { class: 'dn-sub' }, `${fmtShort(a)} – ${fmtShort(b)}`)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next week', disabled: param >= Math.max(1, weekOf()), onclick: async () => { await flush(); go(`#/weekly/${param + 1}`); } }, '›')));
    }
    if (kind === 'baseline') {
      out.push(h('div', { class: 'alert info' }, h('b', null, 'Retrospective assessment. '),
        'Think about a typical day in the few weeks before you started Orzeyful. Tap “Don’t know” for anything you can’t recall; it will stay blank rather than guessed.'));
    }
    if (kind === 'evening') {
      const ql = quickLogs(param, param);
      if (ql.length) {
        const c = {}; for (const q of ql) c[q.kind] = (c[q.kind] || 0) + 1;
        const names = { bathroom: 'bathroom', nap: 'nap/sleepiness', symptom: 'symptom', moment: 'moment' };
        out.push(h('div', { class: 'alert info' }, 'Quick logs today: ', Object.entries(c).map(([k, n]) => `${n} ${names[k]}`).join(', '), '. Matching answers are filled in for you; change anything that’s not right.'));
      }
    }
    out.push(renderSections(sections, rec, change, { formKey: kind, minimal, rerender, extra, unknown: kind === 'baseline' }));
    if (kind === 'weekly') { const t = essTotal(rec); if (t !== null) out.push(h('p', { class: 'fine center' }, `Epworth total this week: ${t}/24`)); }
    out.push(h('div', { class: 'done-bar' },
      h('button', { type: 'button', class: 'btn primary block', onclick: async () => { await flush(); toast(persisted ? 'Saved' : 'Nothing entered, and that’s fine'); go('#/'); } }, 'Done'),
      h('p', { class: 'fine center' }, 'Everything saves as you go. Skip anything; you can come back later.')));
    return out;
  }

  root.append(...build());
  return root;
}

// ---------- Quick logs ----------
const QL_TITLES = { bathroom: 'Bathroom visit', nap: 'Nap or sleepiness', symptom: 'Symptom event', moment: 'Notable moment' };

export function quickLogView(kind, id) {
  const existing = id ? get(id) : null;
  const q = existing ? structuredClone(existing) : { kind, type: 'ql', ts: null };
  let tsInput = existing ? toLocalInput(existing.ts) : nowLocalInput();
  if (!existing && kind === 'moment' && location.hash.includes('first=1')) { q.first = true; q.mtype = 'milestone'; }
  const root = h('div', { class: 'page ql' });
  const set = (k, v, quiet) => { if (v === undefined) delete q[k]; else q[k] = v; if (!quiet) rerender(); };
  function rerender() { const y = window.scrollY; root.replaceChildren(...build()); window.scrollTo(0, y); }

  function fields() {
    const f = [];
    const Q = (label, ctl, help) => h('div', { class: 'q' }, h('div', { class: 'q-label' }, label), help ? h('div', { class: 'q-help' }, help) : null, ctl);
    const sev10 = (lo, hi) => ({ type: 'rating', min: 1, max: 10, lo, hi, good: 'down' });
    const dur = (label = 'How long? (minutes)') => Q(label, numberInput({ unit: 'min', chips: [1, 5, 15, 30, 60, 90], step: 0.5 }, q.minutes, (v, quiet) => set('minutes', v, quiet)));
    if (kind === 'bathroom') {
      f.push(Q('How urgent was the need to urinate?', rating({ type: 'rating', min: 0, max: 10, lo: 'No urgency', hi: 'Sudden, irresistible', good: 'down' }, q.urgency, (v) => set('urgency', v))));
      f.push(Q('How much urine did you pass?', choice(VOLUMES, q.volume, (v) => set('volume', v))));
      f.push(Q('Did the urge go away afterward?', choice(RELIEF, q.relief, (v) => set('relief', v))));
      const warn = bathroomSafety(q); if (warn) f.push(h('div', { class: 'alert urgent' }, warn));
    }
    if (kind === 'nap') {
      f.push(Q('What happened?', choice(NAP_EVENTS, q.event, (v) => set('event', v))));
      if (q.event) {
        f.push(Q('How sleepy were you?', rating(sev10('Slightly', 'Irresistible'), q.severity, (v) => set('severity', v))));
        f.push(dur(NAP_EVENT_IS_NAP.has(q.event) ? 'How long did you nap? (minutes)' : 'How long did it last? (minutes)'));
        if (NAP_EVENT_IS_NAP.has(q.event))
          f.push(Q('How restorative was it?', rating({ type: 'rating', min: 1, max: 10, lo: 'Not restorative', hi: 'Fully restorative', good: 'up' }, q.restorative, (v) => set('restorative', v))));
        f.push(Q('Notes (optional)', textArea(q.notes, (v) => set('notes', v, true))));
      }
    }
    if (kind === 'symptom') {
      f.push(Q('What kind of event?', choice([['cataplexy', 'Cataplexy'], ['side_effect', 'Side effect'], ['other', 'Other symptom']], q.event, (v) => set('event', v))));
      if (q.event === 'cataplexy') {
        f.push(Q('Severity', rating(sev10('Very mild', 'Very severe'), q.severity, (v) => set('severity', v))));
        f.push(Q('How long? (minutes)', numberInput({ unit: 'min', chips: [0.25, 0.5, 1, 2, 5], step: 0.25 }, q.minutes, (v, quiet) => set('minutes', v, quiet)), '0.25 = about 15 seconds'));
        f.push(Q('Symptoms', multi(CAT_SYMPTOMS, q.cat_symptoms, (v) => set('cat_symptoms', v))));
        f.push(Q('Trigger', multi(CAT_TRIGGERS, q.cat_triggers, (v) => set('cat_triggers', v))));
        f.push(Q('Description (optional)', textArea(q.notes, (v) => set('notes', v, true))));
      }
      if (q.event === 'side_effect') {
        const list = allSideEffects(settings()).filter((s) => !s.archived && !s.source);
        f.push(Q('Which symptom?', h('div', null,
          h('select', { class: 'select', onchange: (e) => set('symptom', e.target.value || undefined) },
            h('option', { value: '' }, 'Choose…'), list.map((s) => h('option', { value: s.id, selected: q.symptom === s.id }, s.label))),
          h('button', { type: 'button', class: 'link-btn', onclick: async () => {
            const name = prompt('Name of the new symptom');
            if (!name) return;
            const st = settings(); const nid = 'cs_' + Date.now().toString(36);
            st.customSymptoms = [...(st.customSymptoms || []), { id: nid, label: name.trim() }];
            await put(st); set('symptom', nid);
          } }, '+ Add a new symptom'))));
        f.push(Q('Severity', rating(sev10('Very mild', 'Very severe'), q.severity, (v) => set('severity', v))));
        f.push(dur('How long has it lasted? (minutes, optional)'));
        f.push(Q('Notes (optional)', textArea(q.notes, (v) => set('notes', v, true))));
      }
      if (q.event === 'other') {
        f.push(Q('Symptom', h('input', { class: 'text-line', value: q.symptomName || '', placeholder: 'e.g. dizziness', oninput: (e) => set('symptomName', e.target.value || undefined, true) })));
        f.push(Q('Severity', rating(sev10('Very mild', 'Very severe'), q.severity, (v) => set('severity', v))));
        f.push(dur('How long? (minutes, optional)'));
        f.push(Q('Possible trigger (optional)', h('input', { class: 'text-line', value: q.trigger || '', oninput: (e) => set('trigger', e.target.value || undefined, true) })));
        f.push(Q('Description (optional)', textArea(q.notes, (v) => set('notes', v, true))));
      }
    }
    if (kind === 'moment') {
      f.push(Q('What happened?', textArea(q.text, (v) => set('text', v, true), 'Type, or tap 🎤 on your keyboard to dictate')));
      f.push(Q('Type', choice(MOMENT_TYPES, q.mtype, (v) => set('mtype', v))));
      f.push(h('label', { class: 'switch-row first-toggle' }, h('input', { type: 'checkbox', checked: !!q.first, onchange: (e) => set('first', e.target.checked || undefined) }), h('span', { class: 'switch' }), h('span', null, '★ Add to my Firsts')));
      if (q.first && !q.text) f.push(h('div', { class: 'q' }, h('div', { class: 'q-help' }, 'Ideas (tap to use):'),
        h('div', { class: 'pills vertical' }, FIRST_IDEAS.map((t) => h('button', { type: 'button', class: 'pill', onclick: () => { q.text = t; q.mtype = 'milestone'; rerender(); } }, t)))));
      f.push(Q('Tags (optional)', multi(MOMENT_TAGS, q.tags, (v) => set('tags', v))));
    }
    return f;
  }

  function canSave() {
    if (kind === 'nap') return !!q.event;
    if (kind === 'symptom') return q.event === 'cataplexy' || (q.event === 'side_effect' && q.symptom) || (q.event === 'other' && q.symptomName);
    if (kind === 'moment') return !!q.text;
    return q.urgency !== undefined || q.volume || q.relief;
  }

  async function save() {
    q.ts = new Date(tsInput).toISOString();
    q.date = localDateOfTs(q.ts);
    q.key = q.key || 'ql:' + q.ts + ':' + Math.random().toString(36).slice(2, 7);
    await put(q);
    if (kind === 'symptom' && q.event === 'side_effect' && q.symptom && q.severity > 0) {
      const reg = get('symptoms') || { key: 'symptoms', type: 'symptoms', list: {} };
      const cur = reg.list[q.symptom];
      if (!cur || cur.firstDate > q.date) { reg.list[q.symptom] = { ...(cur || {}), firstDate: q.date, onsetTime: cur?.onsetTime || fmtTime(q.ts), source: cur?.source || 'quicklog' }; await put(reg); }
    }
    toast(`Logged · ${fmtTime(q.ts)}`);
    go(q.first ? '#/firsts' : '#/');
  }

  function build() {
    return [
      h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => history.length > 1 ? history.back() : go('#/') }, '‹ Back'), h('h1', null, QL_TITLES[kind]), h('span')),
      h('div', { class: 'q when' }, h('div', { class: 'q-help' }, 'When'), h('input', { type: 'datetime-local', class: 'time-input', value: tsInput, max: nowLocalInput(), onchange: (e) => { tsInput = e.target.value || nowLocalInput(); } })),
      ...fields(),
      h('div', { class: 'done-bar' },
        h('button', { type: 'button', class: 'btn primary block', disabled: !canSave(), onclick: save }, existing ? 'Save changes' : 'Save'),
        existing ? h('button', { type: 'button', class: 'btn danger-quiet block', onclick: async () => { if (confirm('Delete this log entry?')) { await del(existing.key); toast('Deleted'); go('#/history'); } } }, 'Delete this entry') : null),
    ];
  }
  root.append(...build());
  return root;
}

function toLocalInput(ts) {
  const d = new Date(ts); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
