// Guide profiles (templates/guides.mjs). On /guides/: filter and sort the cards, with the
// choices kept in the address so a filtered list can be shared or linked from a trek page
// (?trek=everest-base-camp). On a profile: "Ask to book" opens a short form and sends one
// request through the same channel as the planner (client/lib/backend.js). Nothing is paid.

import { $, $$, h, on } from '../lib/dom.js';
import * as store from '../lib/store.js';
import { toast, copyText } from '../lib/ui.js';
import { requestChannel, submitGuideBooking } from '../lib/backend.js';

// ------------------------------------------------------------------ the list

const form = $('[data-guide-filters]');
const list = $('[data-guide-list]');
if (form && list) initFilters();

function initFilters() {
  const cards = $$('.guide-card', list);
  const count = $('[data-guide-count]');
  const empty = $('[data-guide-empty]');
  // Which treks each guide leads (the cards show only a few words, so the page carries the list).
  const treksByGuide = JSON.parse($('#guide-treks')?.textContent || '{}');

  const params = new URLSearchParams(location.search);
  for (const name of ['region', 'trek', 'lang', 'sort']) if (params.get(name) && form.elements[name]) form.elements[name].value = params.get(name);
  if (params.get('women')) form.elements.women.checked = true;
  form.hidden = false;

  const SORTS = {
    rating: (a, b) => b.dataset.rating - a.dataset.rating || b.dataset.reviews - a.dataset.reviews,
    years: (a, b) => b.dataset.years - a.dataset.years,
    rate: (a, b) => a.dataset.rate - b.dataset.rate || b.dataset.rating - a.dataset.rating,
    reviews: (a, b) => b.dataset.reviews - a.dataset.reviews || b.dataset.rating - a.dataset.rating,
  };

  function apply() {
    const f = Object.fromEntries(new FormData(form));
    let shown = 0;
    for (const c of cards) {
      const ok =
        (!f.region || c.dataset.regions.split(' ').includes(f.region)) &&
        (!f.trek || (treksByGuide[c.dataset.guide] || []).includes(f.trek)) &&
        (!f.lang || c.dataset.languages.split('|').includes(f.lang)) &&
        (!f.women || c.dataset.woman === '1');
      c.hidden = !ok;
      if (ok) shown += 1;
    }
    cards.sort(SORTS[f.sort] || SORTS.rating).forEach((c) => list.append(c));
    count.textContent = shown === cards.length ? `${cards.length} guides` : `${shown} of ${cards.length} guides`;
    empty.hidden = shown > 0;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v && !(k === 'sort' && v === 'rating')) q.set(k, v);
    history.replaceState(null, '', q.toString() ? `?${q}` : location.pathname);
  }
  form.addEventListener('change', apply);
  form.addEventListener('submit', (e) => e.preventDefault());
  on(document, 'click', '[data-guide-reset]', () => {
    form.reset();
    apply();
  });
  apply();
}

// ------------------------------------------------------------------ asking to book

const bookingData = $('#guide-booking');
if (bookingData) initBooking(JSON.parse(bookingData.textContent));

function initBooking(guide) {
  let dialog = null;
  const open = () => {
    if (!dialog) dialog = buildDialog(guide);
    dialog.showModal();
  };
  on(document, 'click', '[data-guide-book]', open);
  if (location.hash === '#book') open();
}

const today = () => new Date().toISOString().slice(0, 10);

function buildDialog(guide) {
  const channel = requestChannel();
  const saved = store.get('shop-contact', {});
  const status = h('p', { class: 'shop-status', role: 'status', 'aria-live': 'polite', hidden: true });
  const estimate = h('p', { class: 'guide-estimate', 'aria-live': 'polite' });

  const field = (id, label, attrs = {}, hint = '') =>
    h(
      'div',
      { class: `field${attrs.span ? ' span-all' : ''}` },
      h('label', { for: `gb-${id}` }, label),
      h('input', { class: 'input', id: `gb-${id}`, name: id, value: saved[id] || '', ...attrs, span: null }),
      hint ? h('p', { class: 'hint' }, hint) : null,
    );

  const trekSelect = h(
    'select',
    { class: 'select', id: 'gb-trek', name: 'trek' },
    ...guide.treks.map((t) => h('option', { value: t.s }, t.n)),
    h('option', { value: '' }, 'Not sure yet'),
  );
  const days = h('input', { class: 'input', id: 'gb-days', name: 'days', type: 'number', inputmode: 'numeric', min: '1', max: '40', value: String(guide.treks[0]?.d?.[1] || 10) });
  const people = h('input', { class: 'input', id: 'gb-people', name: 'people', type: 'number', inputmode: 'numeric', min: '1', max: String(guide.groupMax), value: '2' });

  const paintEstimate = () => {
    const d = Number(days.value);
    estimate.textContent = d > 0 ? `${guide.first}'s fee for ${d} days at USD ${guide.rate} a day: about USD ${d * guide.rate}, for the whole group, before the tip.` : '';
  };
  trekSelect.addEventListener('change', () => {
    const t = guide.treks.find((x) => x.s === trekSelect.value);
    if (t?.d) days.value = String(t.d[1]);
    paintEstimate();
  });
  days.addEventListener('input', paintEstimate);
  paintEstimate();

  const submitLabel = channel.kind === 'whatsapp' ? 'Send on WhatsApp' : channel.kind === 'email' ? 'Send by email' : channel.kind ? 'Send my request' : 'Copy my request';
  const submitBtn = h('button', { type: 'submit', class: 'btn' }, submitLabel);
  const form = h(
    'form',
    { class: 'form-grid', novalidate: true },
    h('div', { class: 'field span-all' }, h('label', { for: 'gb-trek' }, 'Which trek?'), trekSelect),
    field('start', 'Start date', { type: 'date', min: today(), value: '' }, 'Leave empty if your dates are flexible.'),
    h('div', { class: 'field' }, h('label', { for: 'gb-days' }, `Days with ${guide.first}`), days),
    h('div', { class: 'field' }, h('label', { for: 'gb-people' }, 'How many of you?'), people, h('p', { class: 'hint' }, `${guide.first} takes groups of up to ${guide.groupMax}.`)),
    h('div', { class: 'span-all' }, estimate),
    field('name', 'Your name', { autocomplete: 'name', required: true }),
    field('email', 'Email address', { type: 'email', autocomplete: 'email' }),
    field('whatsapp', 'WhatsApp or phone', { type: 'tel', autocomplete: 'tel' }),
    h('div', { class: 'field span-all' }, h('label', { for: 'gb-message' }, 'Anything we should know?'), h('textarea', { class: 'textarea', id: 'gb-message', name: 'message', rows: '3', placeholder: 'Fitness, experience at altitude, children in the group, a pace you like…' })),
    h('label', { class: 'check span-all' }, h('input', { type: 'checkbox', name: 'consent', required: true }), h('span', {}, 'TrekkSewa may use these details to reply to me about this request.')),
    h('div', { class: 'span-all' }, status, submitBtn),
  );

  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close' }, '×');
  const dlg = h(
    'dialog',
    { class: 'shop-dialog guide-dialog', 'aria-labelledby': 'gb-title' },
    h('div', { class: 'shop-dialog-head' }, h('h2', { id: 'gb-title' }, `Ask to book ${guide.first}`), closeBtn),
    h('p', { class: 'small muted' }, 'No payment now. We check that the guide is free and confirm the dates, permits and trekking agency with you before anything is fixed.'),
    guide.sample ? h('p', { class: 'note note-warn small' }, `${guide.name} is a sample profile. Your request comes to TrekkSewa, and we will suggest a real guide for your trek.`) : null,
    !channel.kind ? h('p', { class: 'small muted' }, 'TrekkSewa is not taking requests online yet. Fill this in and copy it, then send it to us by WhatsApp or email; the contact details are on the help page.') : null,
    form,
  );
  closeBtn.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const val = (k) => String(data.get(k) || '').trim();
    const name = val('name');
    const email = val('email');
    const whatsapp = val('whatsapp');
    const n = Number(val('people'));
    const d = Number(val('days'));
    const problem = !name || (!email && !whatsapp)
      ? 'Please give your name and an email or WhatsApp number.'
      : !(d >= 1 && d <= 40)
        ? 'Please give the number of days, between 1 and 40.'
        : !(n >= 1 && n <= guide.groupMax)
          ? `${guide.first} takes groups of 1 to ${guide.groupMax}.`
          : !data.get('consent')
            ? 'Please tick the box so we may reply to you.'
            : '';
    if (problem) {
      status.hidden = false;
      status.className = 'shop-status is-error';
      status.textContent = problem;
      return;
    }
    store.set('shop-contact', { name, email, whatsapp });
    const trek = guide.treks.find((t) => t.s === val('trek'));
    const booking = {
      guide_slug: guide.slug,
      guide_name: guide.name,
      trek_slug: trek?.s || '',
      trek_name: trek?.n || '',
      start_date: val('start'),
      days: d,
      people: n,
      estimate: d * guide.rate,
      name,
      email,
      whatsapp,
      message: val('message').slice(0, 2000),
    };
    submitBtn.disabled = true;
    status.hidden = false;
    status.className = 'shop-status';
    status.textContent = 'Sending…';
    const res = await submitGuideBooking(booking);
    submitBtn.disabled = false;
    if (res.ok) {
      status.className = 'shop-status is-ok';
      status.textContent = res.via === 'database' ? `Sent. We will reply within a day about ${guide.first}'s dates.` : 'Opened for you. Press send there to finish.';
      setTimeout(() => dlg.close(), 1800);
    } else if (res.mode === 'preview') {
      const copied = await copyText(res.text);
      status.className = copied ? 'shop-status is-ok' : 'shop-status is-error';
      status.textContent = copied ? 'Copied. Paste it into a WhatsApp message or an email to TrekkSewa.' : 'Could not copy. Please write down your request instead.';
      if (copied) toast('Request copied.');
    } else {
      status.className = 'shop-status is-error';
      status.textContent = res.message || 'Something went wrong. Please try again.';
    }
  });

  document.body.append(dlg);
  return dlg;
}
