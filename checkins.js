// The morning, evening and "before Orzeyful" screens. Everything saves as you go.
import { h, toast } from './ui.js';
import { get, saveSoon, flush, put } from './db.js';
import { FORMS, TITLES } from './schema.js';
import { question } from './forms.js';
import { hasAnswers, valueOf } from './analysis.js';
import { go } from './app.js';
import { today, addDays, dayLabel } from './dates.js';

export function checkinView(kind, date) {
  const isBase = kind === 'baseline';
  date = /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date <= today() ? date : today();
  const key = isBase ? 'baseline' : `${kind}:${date}`;
  const rec = get(key) ? structuredClone(get(key)) : { key, type: kind, v: {}, se: {}, created: new Date().toISOString(), ...(isBase ? {} : { date }) };
  rec.v = rec.v || {}; rec.se = rec.se || {};
  const ui = {};
  const root = h('div', { class: 'page checkin' });

  const change = (id, v, quiet, uiOnly) => {
    if (id) { if (v === undefined) delete rec.v[id]; else rec.v[id] = v; }
    if (!uiOnly) saveSoon(rec);
    if (!quiet) draw();
  };
  const done = async () => {
    if (!isBase && hasAnswers(rec)) {
      // Counters show 0 until changed, so finishing the check-in records those zeros.
      for (const it of FORMS[kind]) if (it.type === 'count' && valueOf(rec, it.id) === undefined) rec.v[it.id] = 0;
      if (kind === 'evening') rec.seReviewed = true;
      saveSoon(rec);
      await flush(); await put(rec);
      toast('Saved');
    } else await flush();
    go('#/');
  };
  const other = kind === 'morning' ? 'evening' : 'morning';
  const step = (n) => () => go(`#/${kind}/${addDays(date, n)}`);

  function draw() {
    const y = window.scrollY;
    root.replaceChildren(
      h('header', { class: 'top' }, h('button', { type: 'button', class: 'back', onclick: () => go('#/') }, '‹ Today'), h('h1', null, TITLES[kind]), h('span', { id: 'saved-ind', class: 'saved', role: 'status' })),
      isBase ? h('p', { class: 'muted' }, 'Think of a typical week before you started. Best guesses are fine, and you can skip anything.')
        : h('div', { class: 'datenav' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous day', onclick: step(-1) }, '‹'),
          h('div', null, h('div', { class: 'dn-main' }, dayLabel(date)), h('div', { class: 'dn-sub' }, kind === 'morning' ? 'About the night before' : 'About the day')),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next day', disabled: date >= today(), onclick: step(1) }, '›')),
      h('div', { class: 'card' }, FORMS[kind].map((it) => question(it, rec, change, ui)).filter(Boolean)),
      h('button', { type: 'button', class: 'btn primary block', onclick: done }, 'Done'),
      isBase || date === today() ? '' : h('button', { type: 'button', class: 'btn secondary block', onclick: async () => { await flush(); go(`#/${other}/${date}`); } }, `Go to ${other} for this day`));
    window.scrollTo(0, y);
  }
  draw();
  return root;
}
