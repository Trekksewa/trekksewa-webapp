// Plan my trek: a few questions, one per screen, then the treks that fit (with the reasons,
// the near misses and a side-by-side comparison), then a complete plan for the chosen trek.
// Everything lives in the address (?stay=…&month=…&trek=…&start=…), so the browser's Back
// button works, a search or a plan can be bookmarked or shared as a link, and nothing has to be
// remembered between visits. Answers are also kept on this device to fill the forms next time.

import { $, h } from '../lib/dom.js';
import { url } from '../lib/site.js';
import * as store from '../lib/store.js';
import { toast, share, copyText, download } from '../lib/ui.js';
import { requestChannel, submitTripRequest } from '../lib/backend.js';
import { MONTHS, num } from '../../lib/format.mjs';
import { HELP_CHOICES, walkStats, helpOptions, estimate, permitTotal, startIdeas, isoDate, parseDate, addDays } from '../../lib/plan.mjs';
import { match, check, readAnswers, answerParams, saidLine, tripDays, STAY_MIN, STAY_MAX, STAY_DEFAULT, GROUP_CHOICES, KID_CHOICES, LEVEL_CHOICES, ALT_CHOICES, LIKE_CHOICES, BUDGET_CHOICES } from '../../lib/match.mjs';

const root = $('[data-plan]');
if (root) init();

function init() {
  const view = $('[data-plan-view]', root);
  const live = $('[data-plan-live]', root);
  const iconBank = $('[data-plan-icons]', root).content;
  const ic = (name, size = 22) => {
    const svg = iconBank.querySelector(`[data-i="${name}"] svg`).cloneNode(true);
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    return svg;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const hrs = (r) => (r[0] === r[1] ? `${r[0]} hours` : `${r[0]} to ${r[1]} hours`);
  const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const longFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const usd = (v) => `USD ${num(v)}`;
  const range = (lo, hi) => (lo === hi ? usd(lo) : `${usd(lo)} to ${num(hi)}`);
  const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
  const ANSWER_KEYS = ['stay', 'days', 'month', 'group', 'kids', 'level', 'alt', 'likes', 'fly', 'budget'];

  // ------------------------------------------------------------------ data
  const cache = {};
  const getJson = (path) => (cache[path] ??= fetch(url(path)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))));
  const loadBase = () => Promise.all([getJson('data/treks.json'), getJson('data/plan.json')]);
  const loadTrek = (slug) => getJson(`data/trek/${slug}.json`);

  // ------------------------------------------------------------------ state in the address
  function read() {
    const q = new URLSearchParams(location.search);
    const draft = store.get('plan-draft', {});
    return {
      step: q.get('step') === 'days' ? 'stay' : q.get('step') || '',
      ...readAnswers(q),
      trek: q.get('trek') || '',
      start: /^\d{4}-\d{2}-\d{2}$/.test(q.get('start') || '') ? q.get('start') : '',
      people: clamp(Number(q.get('people')) || draft.people || 2, 1, 16),
      help: HELP_CHOICES.some((c) => c.id === q.get('help')) ? q.get('help') : '',
      spare: q.has('spare') ? clamp(Number(q.get('spare')) || 0, 0, 3) : 1,
    };
  }
  let state = read();
  function address(s) {
    const q = new URLSearchParams();
    if (s.step) q.set('step', s.step);
    for (const [k, v] of answerParams(s)) q.set(k, v);
    for (const k of ['trek', 'start', 'help']) if (s[k]) q.set(k, s[k]);
    if (s.trek) {
      q.set('people', s.people);
      if (s.spare !== 1) q.set('spare', s.spare);
    }
    const text = q.toString();
    return text ? `?${text}` : location.pathname;
  }
  // answers are remembered so they are still marked when someone steps back, and so the home
  // page's quick finder starts where they left off
  const remember = () => {
    const kept = store.get('plan-draft', {});
    const answers = Object.fromEntries(ANSWER_KEYS.map((k) => [k, state[k]]));
    store.set('plan-draft', { ...kept, ...answers, people: state.people });
  };
  function go(patch, { replace = false, draw = true } = {}) {
    state = { ...state, ...patch };
    history[replace ? 'replaceState' : 'pushState'](null, '', address(state));
    remember();
    if (draw) render(true);
  }
  const given = (key) => state[key] || store.get('plan-draft', {})[key] || '';
  window.addEventListener('popstate', () => {
    state = read();
    render(true);
  });

  // which screen: an explicit step, else the first thing a chosen trek still needs
  const stepOf = (s) => s.step || (s.trek ? (!s.start ? 'date' : !s.help ? 'help' : 'summary') : 'stay');
  const FINDER = ['stay', 'month', 'group', 'level', 'likes', 'choose'];
  const PLAN = ['date', 'help', 'summary'];
  function progress(step) {
    const fromFinder = ANSWER_KEYS.some((k) => (Array.isArray(state[k]) ? state[k].length : state[k])) || FINDER.includes(step);
    const steps = fromFinder ? [...FINDER, ...PLAN] : PLAN;
    return { n: steps.indexOf(step) + 1, total: steps.length };
  }

  // ------------------------------------------------------------------ building blocks
  function shell(step, { title, lead, body, back, wide = false, skip = false }) {
    const { n, total } = progress(step);
    const el = h(
      'div',
      { class: `plan-step${wide ? ' plan-step-wide' : ''}` },
      h('p', { class: 'plan-progress' }, `Step ${n} of ${total}`),
      h('div', { class: 'plan-bar', role: 'presentation' }, h('span', { style: `width:${Math.round((n / total) * 100)}%` })),
      h('h1', { tabindex: '-1' }, title),
      lead ? h('p', { class: 'lead' }, lead) : null,
      ...[body].flat(),
      back || skip
        ? h(
            'div',
            { class: 'plan-nav' },
            back ? h('button', { type: 'button', class: 'btn btn-secondary btn-lg', onclick: back }, ic('arrow-left', 20), 'Back') : null,
            // after the first two answers, the treks are always one tap away
            skip ? h('button', { type: 'button', class: 'link-btn plan-skip', onclick: () => go({ step: 'choose' }) }, 'Skip the rest and see the treks', ic('arrow-right', 18)) : null,
          )
        : null,
    );
    el.dataset.step = step;
    return el;
  }
  const choice = ({ label, sub, selected, disabled, why, onpick, badge }) =>
    h(
      'button',
      { type: 'button', class: `choice${selected ? ' is-selected' : ''}`, 'aria-pressed': selected ? 'true' : 'false', disabled: disabled || null, onclick: disabled ? null : onpick },
      h('span', { class: 'choice-text' }, h('strong', {}, label, badge ? h('span', { class: 'choice-badge' }, badge) : null), sub ? h('span', {}, sub) : null, why ? h('span', { class: 'choice-why' }, why) : null),
      disabled ? null : ic(selected ? 'circle-check' : 'chevron-right', 24),
    );
  const fact = (icon, text) => h('li', {}, ic(icon, 18), h('span', {}, text));
  const note = (kind, ...children) => h('div', { class: `note note-${kind}` }, ic(kind === 'warn' ? 'triangle-alert' : 'info', 20), h('div', {}, ...children));

  function show(el, announce) {
    view.replaceChildren(el);
    if (announce) {
      const title = $('h1', el);
      window.scrollTo(0, 0);
      title?.focus({ preventScroll: true });
      live.textContent = `${$('.plan-progress', el)?.textContent || ''}: ${title?.textContent || ''}`;
    }
    document.title = `${$('h1', el)?.textContent || 'Plan my trek'} · TrekkSewa`;
  }
  const failed = () =>
    h(
      'div',
      { class: 'plan-step' },
      h('h1', { tabindex: '-1' }, 'We could not load the planner'),
      h('p', { class: 'lead' }, 'It needs an internet connection the first time. Please check your connection and try again.'),
      h('button', { type: 'button', class: 'btn btn-lg', onclick: () => location.reload() }, ic('refresh-cw', 20), 'Try again'),
    );

  // a number with large minus and plus buttons; the field can also be typed into
  function dayStepper(id, value, onchange, { label = 'Days in Nepal' } = {}) {
    const input = h('input', { class: 'input input-lg stay-input', id, type: 'number', inputmode: 'numeric', min: String(STAY_MIN), max: String(STAY_MAX), placeholder: String(STAY_DEFAULT), value: value ? String(value) : '' });
    const set = (v) => {
      input.value = String(clamp(v, STAY_MIN, STAY_MAX));
      onchange(Number(input.value));
    };
    input.addEventListener('input', () => {
      const v = Math.round(Number(input.value));
      onchange(input.value && v >= STAY_MIN && v <= STAY_MAX ? v : 0);
    });
    const btn = (d, name) => h('button', { type: 'button', class: 'stepper-btn', 'aria-label': `${d < 0 ? 'One day fewer' : 'One day more'}`, onclick: () => set((Number(input.value) || STAY_DEFAULT) + (input.value ? d : 0)) }, ic(name, 24));
    return { el: h('div', { class: 'stepper stay-stepper', role: 'group', 'aria-label': label }, btn(-1, 'minus'), input, btn(1, 'plus')), input, set };
  }

  // ------------------------------------------------------------------ the questions
  function stepStay(treks) {
    let picked = Number(given('stay')) || 0;
    const next = h('button', { type: 'button', class: 'btn btn-lg', disabled: picked ? null : true, onclick: () => go({ stay: picked, days: '', step: 'month' }) }, 'Continue', ic('arrow-right', 20));
    const said = h('p', { class: 'plan-said', 'aria-live': 'polite' });
    const paint = () => {
      next.disabled = !picked;
      for (const b of quick) b.classList.toggle('is-on', Number(b.dataset.n) === picked);
      // a sense of what that length of stay holds, from the catalogue itself
      const fit = picked ? treks.filter((t) => tripDays(t).comfortable <= picked).length : 0;
      said.textContent = picked ? `${picked} days in Nepal leaves room for ${fit === treks.length ? 'any' : fit} of our ${treks.length} treks, with travel and spare days counted.` : '';
    };
    const stepper = dayStepper('plan-stay', picked, (v) => {
      picked = v;
      paint();
    });
    const quick = [7, 10, 14, 18, 21, 30].map((n) =>
      h('button', { type: 'button', class: 'chip', 'data-n': String(n), onclick: () => stepper.set(n) }, n === 7 ? 'A week' : n === 14 ? 'Two weeks' : n === 21 ? 'Three weeks' : n === 30 ? 'A month' : `${n} days`),
    );
    const picker = h('select', { class: 'select select-lg', id: 'plan-known', 'aria-label': 'Choose a trek' }, h('option', { value: '' }, 'Choose a trek…'), ...treks.map((t) => h('option', { value: t.s }, t.n)));
    picker.addEventListener('change', () => picker.value && go({ trek: picker.value, step: 'date' }));
    const el = shell('stay', {
      title: 'How many days will you be in Nepal?',
      lead: 'Count from the day you land to the day you fly home. We set aside the days for getting to the trail, resting and spare days ourselves.',
      body: [
        h('div', { class: 'field field-lg' }, h('label', { for: 'plan-stay' }, 'Days in Nepal'), stepper.el),
        h('div', { class: 'cluster stay-quick', role: 'group', 'aria-label': 'Common lengths' }, ...quick),
        said,
        h('div', { class: 'plan-next plan-next-split' }, next, h('button', { type: 'button', class: 'btn btn-lg btn-ghost', onclick: () => go({ stay: 0, days: '', step: 'month' }) }, 'I do not know yet')),
        h('div', { class: 'plan-aside' }, h('label', { for: 'plan-known' }, 'Already know which trek you want?'), picker),
      ],
    });
    paint();
    return el;
  }

  const SEASON = ['Cold and clear', 'Cold and clear', 'Spring begins', 'Spring flowers', 'Warm and hazy', 'Rains begin', 'Monsoon rain', 'Monsoon rain', 'Rains ease', 'Clear skies', 'Clear and cool', 'Cold and quiet'];
  const POPULAR = new Set([3, 4, 10, 11]);
  function stepMonth() {
    return shell('month', {
      title: 'Which month are you going?',
      lead: 'October, November, March and April have the most settled weather, and are the busiest. In the monsoon, a few rain-shadow valleys come into their own.',
      body: [
        h(
          'div',
          { class: 'choices choices-months' },
          ...MONTHS.map((m, i) => choice({ label: m, sub: SEASON[i], badge: POPULAR.has(i + 1) ? 'Popular' : '', selected: Number(given('month')) === i + 1, onpick: () => go({ month: i + 1, step: 'group' }) })),
        ),
        h('div', { class: 'choices' }, choice({ label: 'I do not know yet', sub: 'Show me treks for every season', selected: false, onpick: () => go({ month: 0, step: 'group' }) })),
      ],
      back: () => go({ step: 'stay' }),
    });
  }

  function stepGroup() {
    const family = state.group === 'family';
    const kids = family
      ? h(
          'div',
          { class: 'plan-follow' },
          h('h2', { class: 'plan-follow-title', id: 'kids-q' }, 'How old is the youngest?'),
          h('p', {}, 'Children feel the altitude like adults do, but younger ones cannot always tell you. This sets how high we go.'),
          h('div', { class: 'choices', role: 'group', 'aria-labelledby': 'kids-q' }, ...KID_CHOICES.map((k) => choice({ label: k.label, sub: k.sub, selected: given('kids') === k.id, onpick: () => go({ kids: k.id, step: 'level' }) }))),
        )
      : null;
    const el = shell('group', {
      title: 'Who is going?',
      lead: 'This changes which treks suit you, how high we suggest you sleep, and how the costs are shared.',
      body: [
        h(
          'div',
          { class: 'choices' },
          ...GROUP_CHOICES.map((g) =>
            choice({
              label: g.label,
              sub: g.sub,
              selected: (state.group || given('group')) === g.id,
              // a family answers one more question here before moving on
              onpick: () => (g.id === 'family' ? go({ group: 'family' }, { replace: true }) : go({ group: g.id, kids: '', step: 'level' })),
            }),
          ),
          choice({ label: 'I would rather not say', selected: false, onpick: () => go({ group: '', kids: '', step: 'level' }) }),
        ),
        kids,
      ],
      back: () => go({ step: 'month' }),
      skip: true,
    });
    if (family) requestAnimationFrame(() => $('.plan-follow', el)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    return el;
  }

  function stepLevel() {
    return shell('level', {
      title: 'How much walking feels right?',
      lead: 'There is no wrong answer. Fitness does not protect you from the altitude, so every plan climbs slowly whatever you choose.',
      body: h(
        'div',
        { class: 'choices' },
        ...LEVEL_CHOICES.map((c) => choice({ label: c.label, sub: c.sub, selected: given('level') === c.id, onpick: () => go({ level: c.id, step: 'likes' }) })),
        choice({ label: 'I am not sure', sub: 'We lean towards the middle grades and tell you how hard each one is', selected: false, onpick: () => go({ level: '', step: 'likes' }) }),
      ),
      back: () => go({ step: 'group' }),
      skip: true,
    });
  }

  function stepLikes() {
    const chosen = new Set(state.likes.length ? state.likes : given('likes') || []);
    const boxes = LIKE_CHOICES.map((c) => {
      const box = h('input', { type: 'checkbox', value: c.id, checked: chosen.has(c.id) || null });
      box.addEventListener('change', () => (box.checked ? chosen.add(c.id) : chosen.delete(c.id)));
      return h('label', { class: 'chip chip-lg' }, box, ic(c.icon, 20), c.label);
    });
    return shell('likes', {
      title: 'Anything you would especially like?',
      lead: 'Choose as many as you like, or none. We use these to order the treks that fit, never to hide one.',
      body: [
        h('fieldset', { class: 'likes' }, h('legend', { class: 'sr-only' }, 'Things you would like on your trek'), h('div', { class: 'cluster likes-chips' }, ...boxes)),
        h('div', { class: 'plan-next' }, h('button', { type: 'button', class: 'btn btn-lg', onclick: () => go({ likes: [...chosen], step: 'choose' }) }, 'Show the treks that fit', ic('arrow-right', 20))),
      ],
      back: () => go({ step: 'level' }),
    });
  }

  // ------------------------------------------------------------------ the treks that fit
  const compare = new Set();
  // the trek whose one-change button was just pressed: shown and scrolled to after the redraw
  let spotlight = '';
  const SEASON_WORD = (t, m) => (t.best.includes(m) ? ['best', 'Best month'] : t.good.includes(m) ? ['good', 'Good month'] : ['hard', 'Hard month']);

  function pickCard(r, { size = 'big', headingTag = 'h3', onCompare } = {}) {
    const t = r.trek;
    const a = state;
    const media = t.ph
      ? h('img', { class: 'pick-photo', src: url(`photos/${t.ph.f}`), alt: t.ph.a || '', loading: 'lazy', width: '720', height: '480', style: `object-position:${t.ph.o || '50% 50%'}` })
      : h('div', { class: 'pick-photo pick-photo-none', 'aria-hidden': 'true' }, ic('mountain', 44));
    const need = r.need;
    const season = a.month ? SEASON_WORD(t, a.month) : null;
    const box = h('input', { type: 'checkbox', checked: compare.has(t.s) || null, 'aria-label': `Compare ${t.n}` });
    box.addEventListener('change', () => {
      if (box.checked && compare.size >= 3) {
        box.checked = false;
        toast('You can compare up to three treks at a time.');
        return;
      }
      box.checked ? compare.add(t.s) : compare.delete(t.s);
      onCompare?.();
    });
    const broken = r.broken[0];
    return h(
      'article',
      { class: `pick card pick-${size}`, 'data-trek': t.s },
      media,
      h(
        'div',
        { class: 'pick-body' },
        h(
          'div',
          { class: 'pick-top' },
          h('p', { class: 'pick-region' }, t.rn),
          broken ? h('span', { class: 'fit fit-near' }, ic('sliders-horizontal', 16), broken.fix || 'Almost') : r.of ? h('span', { class: `fit fit-${r.label === 'Great fit' ? 'great' : r.label === 'Good fit' ? 'good' : 'maybe'}` }, ic(r.label === 'Great fit' ? 'sparkles' : 'check', 16), r.label, h('span', { class: 'fit-count' }, ` · fits ${r.fits} of your ${r.of} ${r.of === 1 ? 'answer' : 'answers'}`)) : null,
        ),
        h(headingTag, {}, h('a', { href: url(`treks/${t.s}/`) }, t.n)),
        t.tag && size === 'big' ? h('p', { class: 'pick-tag' }, t.tag) : null,
        h(
          'ul',
          { class: 'facts' },
          fact('calendar-days', `${t.d} days on the trail${a.stay ? `, ${need.comfortable} in Nepal` : ''}`),
          fact('mountain', `Highest night ${num(t.hi)} m`),
          r.stats.walkingDays ? fact('footprints', `${hrs(r.stats.typical)} a day · ${t.g}`) : fact('footprints', t.g),
          season ? h('li', { class: `season season-${season[0]}` }, ic(season[0] === 'hard' ? 'cloud-rain' : 'sun', 18), h('span', {}, `${MONTHS[a.month - 1]}: ${season[1].toLowerCase()}`)) : t.pk ? fact('wallet', `Guided from about ${usd(t.pk[0])}`) : null,
        ),
        broken ? h('p', { class: 'near-why' }, ic('info', 18), h('span', {}, broken.text)) : null,
        r.why.length ? h('ul', { class: 'why' }, ...r.why.slice(0, size === 'big' ? 3 : 2).map((w) => fact('check', w))) : null,
        r.care.length ? h('ul', { class: 'care' }, ...r.care.slice(0, size === 'big' ? 2 : 1).map((w) => fact('triangle-alert', w))) : null,
        h(
          'div',
          { class: 'pick-actions' },
          h('button', { type: 'button', class: `btn${size === 'big' ? ' btn-lg' : ''}`, onclick: () => go({ trek: t.s, step: 'date' }) }, 'Plan this trek', ic('arrow-right', 20)),
          h('a', { class: `btn btn-secondary${size === 'big' ? ' btn-lg' : ''}`, href: url(`treks/${t.s}/`) }, 'Read the guide'),
          h('label', { class: 'compare-tick' }, box, h('span', {}, 'Compare')),
        ),
      ),
    );
  }

  // what changing one answer would take, as a button that makes the change
  function fixFor(r) {
    const b = r.broken[0];
    const t = r.trek;
    if (b.key === 'time') return state.stay ? { label: `Show it with ${state.stay + b.gap} days`, patch: { stay: state.stay + b.gap } } : { label: `Allow ${t.d} days`, patch: { days: '', stay: tripDays(t, state.month).tight } };
    if (b.key === 'season') {
      const m = [state.month - 1 || 12, (state.month % 12) + 1].find((x) => t.best.includes(x) || t.good.includes(x));
      return m ? { label: `Try ${MONTHS[m - 1]} instead`, patch: { month: m } } : null;
    }
    if (b.key === 'alt') return { label: 'Allow a higher night', patch: { alt: state.alt === 'low' ? 'mid' : 'high' } };
    if (b.key === 'level') return { label: 'I can walk "tough" days', patch: { level: 'tough' } };
    if (b.key === 'fly') return { label: 'A mountain flight is fine', patch: { fly: '' } };
    if (b.key === 'budget') return { label: state.budget === '1000' ? 'Allow up to USD 2,000' : 'Any budget', patch: { budget: state.budget === '1000' ? '2000' : '' } };
    return null;
  }

  function compareTable(treks, slugs) {
    const rows = slugs.map((s) => treks.find((x) => x.s === s)).filter(Boolean);
    const results = rows.map((t) => check(t, state));
    const line = (label, f) => h('tr', {}, h('th', { scope: 'row' }, label), ...results.map((r) => h('td', {}, f(r.trek, r))));
    return h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        { class: 'compare-table' },
        h('caption', { class: 'sr-only' }, 'The treks side by side'),
        h('thead', {}, h('tr', {}, h('td', {}), ...rows.map((t) => h('th', { scope: 'col' }, h('a', { href: url(`treks/${t.s}/`) }, t.n), h('span', {}, t.rn))))),
        h(
          'tbody',
          {},
          line('Days on the trail', (t) => `${t.d} (${t.dr[0]} to ${t.dr[1]})`),
          line('Days in Nepal', (t, r) => `about ${r.need.comfortable}, or ${r.need.tight} with no spare day`),
          line('Highest night', (t) => `${num(t.hi)} m`),
          line('Grade', (t) => t.g),
          line('Walking a day', (t, r) => (r.stats.walkingDays ? hrs(r.stats.typical) : '–')),
          line('Best months', (t) => t.best.map((m) => MONTHS[m - 1].slice(0, 3)).join(', ')),
          state.month ? line(MONTHS[state.month - 1], (t) => SEASON_WORD(t, state.month)[1]) : null,
          line('Getting there', (t) => (t.fl ? (t.rd ? 'Mountain flight (or a longer way by road)' : 'Mountain flight') : 'By road')),
          line('Guide and permits', (t) => (t.ra ? 'Restricted area: agency and guide' : t.gr === 'required' ? 'Licensed guide required' : 'Guide recommended')),
          line('How busy', (t) => ({ busy: 'Busy in season', moderate: 'Some company', quiet: 'Quiet' })[t.cr] || '–'),
          line('Sleeping', (t) => list(t.st)),
          line('Guided trip, per person', (t) => (t.pk ? range(t.pk[0], t.pk[1]) : 'No published prices')),
        ),
      ),
    );
  }

  function refinePanel(onchange) {
    const field = (id, label, control, hint) => h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('span', { class: 'hint' }, hint) : null);
    const select = (id, key, options, empty) => {
      const el = h('select', { class: 'select', id }, h('option', { value: '' }, empty), ...options.map(([v, label]) => h('option', { value: String(v), selected: String(state[key]) === String(v) || null }, label)));
      el.addEventListener('change', () => onchange({ [key]: key === 'month' ? Number(el.value) : el.value, ...(key === 'group' && el.value !== 'family' ? { kids: '' } : {}) }));
      return el;
    };
    const stepper = dayStepper('rf-stay', state.stay, (v) => onchange({ stay: v, days: v ? '' : state.days }));
    const kids = select('rf-kids', 'kids', KID_CHOICES.map((k) => [k.id, `Youngest ${k.label.toLowerCase()}`]), 'Age of the youngest?');
    const kidsField = field('rf-kids', 'Children', kids);
    kidsField.hidden = state.group !== 'family';
    const likes = LIKE_CHOICES.map((c) => {
      const box = h('input', { type: 'checkbox', value: c.id, checked: state.likes.includes(c.id) || null });
      box.addEventListener('change', () => onchange({ likes: LIKE_CHOICES.map((x) => x.id).filter((id) => (id === c.id ? box.checked : state.likes.includes(id))) }));
      return h('label', { class: 'chip' }, box, ic(c.icon, 18), c.label);
    });
    const noFly = h('input', { type: 'checkbox', checked: state.fly === 'no' || null });
    noFly.addEventListener('change', () => onchange({ fly: noFly.checked ? 'no' : '' }));
    const group = select('rf-group', 'group', GROUP_CHOICES.map((g) => [g.id, g.label]), 'Not said');
    group.addEventListener('change', () => (kidsField.hidden = group.value !== 'family'));
    const panel = h(
      'details',
      { class: 'refine card', open: matchMedia('(min-width: 900px)').matches || null },
      h('summary', {}, ic('sliders-horizontal', 20), h('span', {}, 'Change your answers'), h('span', { class: 'refine-said' }, saidLine(state).join(' · ') || 'Nothing chosen yet')),
      h(
        'div',
        { class: 'refine-grid' },
        h('div', { class: 'field' }, h('label', { for: 'rf-stay' }, 'Days in Nepal'), stepper.el),
        field('rf-month', 'Month', select('rf-month', 'month', MONTHS.map((m, i) => [i + 1, m]), 'Any month')),
        field('rf-group', 'Who is going', group),
        kidsField,
        field('rf-level', 'Walking', select('rf-level', 'level', LEVEL_CHOICES.map((c) => [c.id, c.label]), 'Not sure')),
        field('rf-alt', 'Highest night', select('rf-alt', 'alt', ALT_CHOICES.map((c) => [c.id, c.label]), 'Not sure')),
        field('rf-budget', 'Budget for a guided trip', select('rf-budget', 'budget', BUDGET_CHOICES.map((c) => [c.id, `${c.label} a person`]), 'Any budget')),
        h('fieldset', { class: 'refine-likes' }, h('legend', {}, 'I would like'), h('div', { class: 'cluster' }, ...likes)),
        h('label', { class: 'tick' }, noFly, h('span', {}, 'Avoid small mountain planes')),
      ),
    );
    return panel;
  }

  function stepChoose(treks) {
    const results = h('div', { class: 'finder-results' });
    const status = h('p', { class: 'finder-status', role: 'status' });
    const nudge = h(
      'button',
      {
        type: 'button',
        class: 'link-btn finder-nudge',
        onclick: () => {
          panel.open = true;
          $('#rf-stay', panel)?.focus();
        },
      },
      ic('plus', 18),
      'Add how many days you have in Nepal',
    );
    const compareBar = h('div', { class: 'compare-bar', hidden: true });
    const dialog = h('dialog', { class: 'compare-dialog', 'aria-labelledby': 'compare-h' });
    let more = false;

    const paintCompare = () => {
      compareBar.hidden = compare.size < 2;
      compareBar.replaceChildren(
        h('span', {}, `${compare.size} treks chosen`),
        h('button', { type: 'button', class: 'btn', onclick: openCompare }, ic('columns-3', 20), 'Compare them'),
        h('button', { type: 'button', class: 'link-btn', onclick: () => { compare.clear(); paint(); } }, 'Clear'),
      );
    };
    function openCompare() {
      dialog.replaceChildren(
        h('div', { class: 'compare-head' }, h('h2', { id: 'compare-h' }, 'Side by side'), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dialog.close() }, ic('x', 22))),
        compareTable(treks, [...compare]),
        h('p', { class: 'small muted' }, 'Days in Nepal count the day you land, a day to rest and arrange things, travel to the trail and back, spare days and the day you leave.'),
      );
      dialog.showModal();
    }

    function whyNot(other) {
      if (!other.length) return null;
      const out = h('div', { class: 'why-not-out', 'aria-live': 'polite' });
      const pick = h('select', { class: 'select', id: 'why-not' }, h('option', { value: '' }, 'Choose a trek…'), ...other.map((r) => h('option', { value: r.trek.s }, r.trek.n)));
      pick.addEventListener('change', () => {
        const r = other.find((x) => x.trek.s === pick.value);
        out.replaceChildren(...(r ? [h('ul', { class: 'care' }, ...r.broken.map((b) => fact('info', b.text))), h('p', {}, h('a', { href: url(`treks/${r.trek.s}/`) }, `Read about ${r.trek.n} anyway`))] : []));
      });
      return h('div', { class: 'why-not' }, h('label', { for: 'why-not' }, 'Why is a trek not here?'), pick, out);
    }

    function paint() {
      const res = match(treks, state);
      const { fits, near, other } = res;
      // a trek just brought in by a one-change button must be on screen, even if it ranks low
      if (spotlight && fits.findIndex((r) => r.trek.s === spotlight) >= 8) more = true;
      const best = fits.slice(0, 3);
      const also = fits.slice(3, more ? fits.length : 8);
      const hidden = fits.length - 3 - also.length;
      const nearShown = near.slice(0, 3);
      status.textContent = !res.answered ? `All ${treks.length} treks, the classics first.` : fits.length ? `${fits.length} of ${treks.length} treks fit everything you said.${near.length ? ` ${near.length} more need one change.` : ''}` : `No trek fits every answer. ${near.length ? `${near.length} need just one change.` : 'Try changing an answer.'}`;
      // time is the answer that rules out most treks, so ask for it when it is missing
      nudge.hidden = Boolean(state.stay || state.days);
      const head = (title, text) => h('div', { class: 'finder-head' }, h('h2', {}, title), text ? h('p', {}, text) : null);
      // replaceChildren would print a null as the word "null", so the empty sections are dropped
      results.replaceChildren(
        ...[
        best.length ? h('section', { class: 'finder-group', 'aria-labelledby': 'fg-best' }, h('h2', { id: 'fg-best' }, res.answered ? 'The best fits' : 'Where most people start'), h('div', { class: 'picks' }, ...best.map((r) => pickCard(r, { onCompare: paintCompare })))) : null,
        also.length
          ? h(
              'section',
              { class: 'finder-group', 'aria-labelledby': 'fg-also' },
              head(res.answered ? 'Also good' : 'More treks', res.answered ? 'They fit too, but less closely.' : ''),
              h('div', { class: 'picks picks-grid' }, ...also.map((r) => pickCard(r, { size: 'small', onCompare: paintCompare }))),
              hidden > 0 ? h('button', { type: 'button', class: 'btn btn-secondary btn-lg', onclick: () => { more = true; paint(); } }, `Show ${hidden} more ${hidden === 1 ? 'trek' : 'treks'} that fit`) : null,
            )
          : null,
        nearShown.length
          ? h(
              'section',
              { class: 'finder-group finder-near', 'aria-labelledby': 'fg-near' },
              head(fits.length ? 'Almost: one change away' : 'These need one change', 'Each breaks just one of your answers. The button makes that one change.'),
              h(
                'div',
                { class: 'picks picks-grid' },
                ...nearShown.map((r) => {
                  const card = pickCard(r, { size: 'small', onCompare: paintCompare });
                  const fix = fixFor(r);
                  if (fix) $('.pick-actions', card).prepend(h('button', { type: 'button', class: 'btn btn-gold', onclick: () => { spotlight = r.trek.s; update(fix.patch, true); } }, fix.label));
                  return card;
                }),
              ),
            )
          : null,
        !fits.length && !near.length ? note('plain', h('p', {}, h('strong', {}, 'Nothing fits all of that.'), ' Try more days, another month or a higher limit, or ', h('a', { href: url('treks/') }, 'browse every trek'), '.')) : null,
        whyNot(other),
        h(
          'details',
          { class: 'how-rank' },
          h('summary', {}, 'How we choose and order these treks'),
          h('p', {}, 'First we set aside any trek that breaks one of your answers: one that needs more days than you have once travel, a rest day and spare days are counted; a hard month for that trek; a grade or a height beyond what you chose; or one that is too high or too long for children. A trek that breaks just one answer by a little is shown under "Almost".'),
          h('p', {}, 'The rest are ordered by how well they fit everything you said, with the time you have and the month counting most. Among treks that fit equally well, the well-trodden classics come first, and no more than two of the first three come from the same region. Questions you skip do not count against any trek, except that we lean a little towards gentler, lower routes when you have not said how hard or how high.'),
          h('p', {}, 'TrekkSewa is not a trekking company and is not paid to place any trek higher. Spare days and grades are our judgement: check them with your guide or agency.'),
        ),
        ].filter(Boolean),
      );
      paintCompare();
    }

    function update(patch, announce = false) {
      state = { ...state, ...patch };
      history.replaceState(null, '', address(state));
      remember();
      more = false;
      if (announce) {
        // a fix button changed an answer: redraw the panel too, and say what happened
        show(stepChoose(treks), false);
        const card = spotlight && $(`.finder-results [data-trek="${CSS.escape(spotlight)}"]`, view);
        spotlight = '';
        const said = $('.finder-status', view)?.textContent || '';
        if (card) {
          card.classList.add('is-spotlit');
          card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          $('h2 a, h3 a', card)?.focus({ preventScroll: true });
          live.textContent = `${$('h2, h3', card).textContent} now fits. ${said}`;
        } else {
          $('.finder-status', view)?.focus?.();
          live.textContent = said;
        }
        return;
      }
      $('.refine-said', panel).textContent = saidLine(state).join(' · ') || 'Nothing chosen yet';
      paint();
    }
    const panel = refinePanel((patch) => update(patch));
    const el = shell('choose', {
      wide: true,
      title: 'Treks that fit your trip',
      lead: saidLine(state).length ? 'Best first, with the reasons. Change any answer and the list re-orders itself.' : 'Tell us a little about your trip below, and the list re-orders itself.',
      body: [panel, status, nudge, results, compareBar, dialog],
      back: () => go({ step: 'likes' }),
    });
    status.tabIndex = -1;
    paint();
    return el;
  }

  // ------------------------------------------------------------------ dates and people
  function stepDate(t) {
    let picked = state.start;
    let people = state.people;
    const said = h('p', { class: 'plan-said', 'aria-live': 'polite' });
    const input = h('input', { class: 'input input-lg', type: 'date', id: 'plan-start', min: isoDate(new Date()), value: picked || '' });
    const next = h('button', { type: 'button', class: 'btn btn-lg', disabled: picked ? null : true, onclick: () => go({ start: picked, people, step: state.help ? 'summary' : 'help' }) }, 'Continue', ic('arrow-right', 20));
    const ideaBtns = [];
    const paint = () => {
      next.disabled = !picked;
      if (!picked) {
        said.textContent = '';
        return;
      }
      const start = parseDate(picked);
      const end = addDays(start, t.d - 1);
      const m = start.getMonth() + 1;
      const fit = t.best.includes(m) ? 'one of the best months for this trek' : t.good.includes(m) ? 'a good month for this trek' : 'a hard month for this trek';
      said.replaceChildren(h('strong', {}, `You start on ${longFmt.format(start)}`), ` and finish on ${longFmt.format(end)}. ${MONTHS[m - 1]} is ${fit}.`);
      said.className = `plan-said${t.best.includes(m) || t.good.includes(m) ? '' : ' is-warn'}`;
      for (const b of ideaBtns) b.classList.toggle('is-selected', b.dataset.date === picked);
    };
    input.addEventListener('change', () => {
      picked = input.value;
      paint();
    });
    const ideas = startIdeas(t, new Date(), 4, state.month);
    for (const idea of ideas) {
      const quality = idea.best ? 'One of the best months' : idea.good ? 'A good month' : 'A hard month for this trek';
      const b = choice({
        label: idea.label,
        sub: idea.chosen ? `The month you chose. ${quality}.` : quality,
        badge: idea.best ? 'Best' : '',
        onpick: () => {
          picked = idea.date;
          input.value = picked;
          paint();
        },
      });
      b.dataset.date = idea.date;
      ideaBtns.push(b);
    }
    const count = h('output', { class: 'stepper-value', 'aria-live': 'polite' }, String(people));
    const bump = (d) => {
      people = clamp(people + d, 1, 16);
      count.textContent = String(people);
    };
    const el = shell('date', {
      title: `When do you start ${t.n}?`,
      lead: `This is the day the trek itself begins, about ${t.d} days. Plan to arrive in Nepal at least two days before.`,
      body: [
        ideas.length ? h('div', { class: 'choices choices-2' }, ...ideaBtns) : null,
        h('div', { class: 'field field-lg' }, h('label', { for: 'plan-start' }, ideas.length ? 'Or choose the exact day' : 'Choose the day you start'), input, ideas.length ? h('span', { class: 'hint' }, 'The buttons above set the 10th of the month. You can change the day here.') : null),
        said,
        h(
          'div',
          { class: 'field field-lg' },
          h('span', { class: 'label', id: 'plan-people-label' }, 'How many of you are going?'),
          h('div', { class: 'stepper', role: 'group', 'aria-labelledby': 'plan-people-label' }, h('button', { type: 'button', class: 'stepper-btn', 'aria-label': 'One fewer person', onclick: () => bump(-1) }, ic('minus', 24)), count, h('button', { type: 'button', class: 'stepper-btn', 'aria-label': 'One more person', onclick: () => bump(1) }, ic('plus', 24))),
        ),
        h('div', { class: 'plan-next' }, next),
      ],
      back: () => (ANSWER_KEYS.some((k) => (Array.isArray(state[k]) ? state[k].length : state[k])) ? go({ step: 'choose', trek: '' }) : history.length > 1 ? history.back() : (location.href = url('treks/'))),
    });
    paint();
    return el;
  }

  // ------------------------------------------------------------------ who helps
  function stepHelp(t, base) {
    const price = (id) => {
      const g = base.rates.guide;
      const p = base.rates.porter;
      if (id === 'agency') return t.pk ? `Usually ${range(t.pk[0], t.pk[1])} a person for everything on the trek` : 'Ask for a quote: prices depend on the group and the season';
      if (id === 'guide') return `About ${range(g[0], g[1])} a day for the guide`;
      if (id === 'guide-porter') return `About ${range(g[0], g[1])} a day for the guide and ${range(p[0], p[1])} for the porter`;
      if (id === 'porter') return `About ${range(p[0], p[1])} a day`;
      return 'No wages to pay';
    };
    const options = helpOptions(t);
    const open = options.filter((o) => !o.blocked);
    return shell('help', {
      title: 'Who would you like to help you?',
      lead: t.gr === 'required' || t.ra ? 'The rules on this route limit the choice. The options that are not allowed are greyed out, with the reason.' : 'You can change this later. If you are not sure, a trekking company is the simplest choice.',
      body: [
        h('div', { class: 'choices' }, ...options.map((o) => choice({ label: o.label, sub: o.blocked ? '' : o.sub, why: o.blocked || price(o.id), badge: !o.blocked && o.id === open[0].id && o.id === 'agency' ? 'Easiest' : '', selected: state.help === o.id, disabled: Boolean(o.blocked), onpick: () => go({ help: o.id, step: 'summary' }) }))),
        h('p', { class: 'plan-alt' }, h('a', { href: url('services/') }, 'What is the difference between a guide, a porter and an agency?')),
      ],
      back: () => go({ step: 'date' }),
    });
  }

  // ------------------------------------------------------------------ the plan
  const MODE_ICON = { flight: 'plane', bus: 'bus', jeep: 'car', drive: 'car', taxi: 'car' };
  const KIND_LABEL = { acclimatization: 'A rest day to get used to the height', rest: 'Rest day', transfer: 'Travel day', buffer: 'Spare day' };

  function stayLine(d) {
    const s = d.stay;
    if (!s) return null;
    let text;
    if (s.c) text = [h('strong', {}, `${s.c} ${s.c === 1 ? 'place' : 'places'} to stay`), s.n.length ? `, such as ${list(s.n.slice(0, 3))}.` : '.'];
    else if (s.city) text = [h('strong', {}, 'Plenty of hotels'), ' at every price.'];
    else if (s.some) text = [h('strong', {}, s.some === 'homestays' ? 'Homestays here.' : 'Lodges here.'), ' Your guide will know which.'];
    else if (s.camp) text = [h('strong', {}, 'Camping only.'), ' There are no lodges at this stop.'];
    else return null;
    return h('p', { class: 'pday-stay' }, ic('bed-double', 18), h('span', {}, ...text, ' ', s.city ? null : h('a', { href: url(`places/${d.ts}/`) }, `About ${d.to}`)));
  }

  function summary(t, base, detail) {
    const start = parseDate(state.start);
    const trekDays = detail.days.length;
    const total = trekDays + state.spare;
    const end = addDays(start, total - 1);
    const month = start.getMonth() + 1;
    const helpChoice = HELP_CHOICES.find((c) => c.id === state.help);
    // the trip around the trek: every itinerary starts and ends in its gateway city, and
    // people from abroad land in Kathmandu
    const fromKathmandu = detail.gateway === 'Kathmandu';
    const arrive = addDays(start, fromKathmandu ? -2 : -3);
    const flyHome = addDays(end, fromKathmandu ? 1 : 2);
    const permitMap = Object.fromEntries(detail.permits.map((p) => [p.id, p]));
    const permits = permitTotal(detail.permits.map((p) => p.id), trekDays, base.npr, permitMap);
    const cost = estimate({ days: trekDays, people: state.people, help: state.help, rates: { ...base.rates, food: detail.food, npr: base.npr }, permitsUsd: permits.total, transport: detail.transport || [0, 0], transportNote: detail.transportText ? `${detail.transportText}.` : '', pkg: detail.pkg });
    const planUrl = new URL(address({ ...state, step: '' }), location.href).href;
    const title = `${t.n}: ${total} days from ${dayFmt.format(start)}`;

    // --- words for sharing, printing and sending
    const planText = () =>
      [
        `Trek plan: ${t.n} (Nepal)`,
        `Dates: ${longFmt.format(start)} to ${longFmt.format(end)} (${total} days${state.spare ? `, including ${state.spare} spare` : ''})`,
        `People: ${state.people}`,
        `Arrive in Kathmandu by ${longFmt.format(arrive)}; fly home on ${longFmt.format(flyHome)} or later`,
        `Help wanted: ${helpChoice.label.toLowerCase()}`,
        '',
        ...detail.days.map((d, i) => `Day ${i + 1}, ${dayFmt.format(addDays(start, i))}: ${d.t}${d.back ? ` (night in ${detail.gateway})` : d.a ? ` (sleep at ${num(d.a)} m)` : ''}`),
        ...Array.from({ length: state.spare }, (_, i) => `Day ${trekDays + i + 1}, ${dayFmt.format(addDays(start, trekDays + i))}: spare day`),
        '',
        `Rough cost per person: ${range(cost.total[0], cost.total[1])}`,
        `Plan: ${planUrl}`,
      ].join('\n');

    // --- top
    const savePlan = () => {
      const plans = store.get('plans', {});
      plans[t.s] = { start: state.start, name: t.n, days: total, people: state.people, help: state.help, spare: state.spare };
      store.set('plans', plans);
      toast('Saved on this device. You will find it under My trips.');
    };
    const calendar = () => {
      const d8 = (d) => isoDate(d).replace(/-/g, '');
      const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
      const events = [...detail.days, ...Array.from({ length: state.spare }, () => ({ t: 'Spare day', to: '', a: 0, h: null }))].map((d, i) => {
        const day = addDays(start, i);
        const desc = [d.back ? `Night in ${detail.gateway}` : d.to ? `Sleep at ${d.to}${d.a ? ` (${d.a} m)` : ''}` : '', d.h ? `About ${hrs(d.h)}` : '', planUrl].filter(Boolean).join('\n');
        return ['BEGIN:VEVENT', `UID:${t.s}-${i + 1}-${d8(day)}@trekksewa`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(day)}`, `DTEND;VALUE=DATE:${d8(addDays(day, 1))}`, `SUMMARY:${esc(`${t.n} day ${i + 1}: ${d.t}`)}`, `DESCRIPTION:${esc(desc)}`, 'END:VEVENT'].join('\r\n');
      });
      download(`${t.s}.ics`, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TrekkSewa//Plan my trek//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n'), 'text/calendar');
      toast('Calendar file downloaded');
    };
    const actions = h(
      'div',
      { class: 'plan-actions no-print' },
      h('a', { class: 'btn btn-lg', href: '#send' }, ic('send', 20), 'Get help arranging it'),
      h('button', { type: 'button', class: 'btn btn-lg btn-secondary', onclick: () => window.print() }, ic('printer', 20), 'Print'),
      h('button', { type: 'button', class: 'btn btn-lg btn-secondary', onclick: savePlan }, ic('bookmark', 20), 'Save'),
      h('button', { type: 'button', class: 'btn btn-lg btn-secondary', onclick: () => share({ title, text: planText(), url: planUrl }) }, ic('share-2', 20), 'Share'),
    );
    const edit = (label, step) => h('button', { type: 'button', class: 'link-btn no-print', onclick: () => go({ step }) }, ic('pencil', 16), label);
    const head = h(
      'header',
      { class: 'plan-head' },
      h('p', { class: 'plan-progress' }, 'Your trek plan'),
      h('h1', { tabindex: '-1' }, t.n),
      h('div', { class: 'plan-when' }, h('strong', {}, `${longFmt.format(start)} to ${longFmt.format(end)}`), h('div', { class: 'plan-when-meta' }, h('span', {}, `${total} days · ${state.people} ${state.people === 1 ? 'person' : 'people'}`), edit('Change dates or people', 'date'))),
      detail.photo
        ? h(
            'figure',
            { class: 'plan-photo' },
            h('img', { src: url(`photos/${detail.photo.f}`), srcset: `${url(`photos/${detail.photo.sm}`)} 720w, ${url(`photos/${detail.photo.f}`)} ${detail.photo.w}w`, sizes: '(max-width: 760px) 100vw, 56rem', alt: detail.photo.a || '', width: String(detail.photo.w), height: String(detail.photo.h), style: `object-position:${detail.photo.o || '50% 50%'}` }),
            // the credit the licence asks for: who made it, where it came from, under which terms
            h('figcaption', {}, `${detail.photo.c || ''} `, h('span', { class: 'photo-credit' }, 'Photo: ', h('a', { href: detail.photo.src, rel: 'noopener' }, detail.photo.by), ', ', h('a', { href: detail.photo.lu, rel: 'noopener license' }, detail.photo.l))),
          )
        : null,
      h('p', { class: 'lead' }, detail.sum),
      actions,
      h('nav', { class: 'plan-jump no-print', 'aria-label': 'Parts of this plan' }, ...[['days', 'Day by day'], ['help', 'Who helps you'], ['cost', 'What it costs'], ['papers', 'Permits and papers'], ['ready', 'Before you go'], ['send', 'Get help']].map(([id, label]) => h('a', { href: `#${id}` }, label))),
    );

    // --- days
    const hardMonth = !t.best.includes(month) && !t.good.includes(month);
    const spareBtns = [0, 1, 2, 3].map((n) => h('button', { type: 'button', class: `seg${state.spare === n ? ' is-on' : ''}`, 'aria-pressed': String(state.spare === n), onclick: () => go({ spare: n }, { replace: true }) }, n === 0 ? 'None' : String(n)));
    const dayCard = (d, i) => {
      const date = addDays(start, i);
      const kind = KIND_LABEL[d.k];
      const facts = [];
      if (d.h) facts.push(d.m ? `${hrs(d.h)} by ${d.m === 'flight' ? 'air' : d.m}` : `${hrs(d.h)} of walking`);
      if (d.km && !d.m) facts.push(`about ${d.km} km`);
      if (d.back) facts.push(`tonight in ${detail.gateway}`);
      else if (d.a) facts.push(`sleep at ${num(d.a)} m`);
      return h(
        'li',
        { class: `pday pday-${d.k}${d.lvl && d.lvl !== 'ok' ? ' pday-flag' : ''}`, id: `day-${i + 1}` },
        h('div', { class: 'pday-when' }, h('span', { class: 'pday-n' }, `Day ${i + 1}`), h('span', { class: 'pday-date' }, dayFmt.format(date))),
        h(
          'div',
          { class: 'pday-body' },
          h('h3', {}, d.m ? ic(MODE_ICON[d.m] || 'car', 20) : null, d.t),
          kind ? h('p', { class: 'pday-kind' }, kind) : null,
          facts.length ? h('p', { class: 'pday-facts' }, facts.join(' · ')) : null,
          d.note ? h('p', { class: 'pday-note' }, d.note) : null,
          d.lvl && d.lvl !== 'ok' && d.why.length ? h('p', { class: 'pday-alt' }, ic('heart-pulse', 18), h('span', {}, h('strong', {}, 'Go gently tonight. '), d.why.join(' '), ' ', h('a', { href: url(`safety/acclimatization/?trek=${t.s}`) }, 'See the altitude check'))) : null,
          stayLine(d),
          d.med && d.med.length ? h('p', { class: 'pday-med' }, ic('stethoscope', 18), h('span', {}, `Medical help here: ${list(d.med)}.`)) : null,
        ),
      );
    };
    const spareCard = (i) => h('li', { class: 'pday pday-buffer' }, h('div', { class: 'pday-when' }, h('span', { class: 'pday-n' }, `Day ${trekDays + i + 1}`), h('span', { class: 'pday-date' }, dayFmt.format(addDays(start, trekDays + i)))), h('div', { class: 'pday-body' }, h('h3', {}, 'Spare day'), h('p', { class: 'pday-note' }, 'Kept free for a delayed flight, a blocked road, bad weather or a tired body. If you do not need it, it is a day to rest in the city.')));
    const lodgeNights = detail.days.filter((d) => d.stay && d.stay.c).length;
    const daysSection = h(
      'section',
      { class: 'plan-section', id: 'days', 'aria-labelledby': 'days-h' },
      h('h2', { id: 'days-h' }, 'Day by day'),
      hardMonth ? note('warn', h('p', {}, h('strong', {}, `${MONTHS[month - 1]} is a hard month for this trek. `), h('a', { href: url(`treks/${t.s}/#season`) }, 'Read "When to go"'), ' before you book anything.')) : null,
      h('p', {}, `Where you walk and where you sleep each night. ${lodgeNights ? 'Places to stay come from OpenStreetMap; ' : ''}in the busy months, ask your guide or company to reserve beds ahead.`),
      h(
        'ol',
        { class: 'trip-line', 'aria-label': 'Your whole trip, start to finish' },
        h('li', {}, h('strong', {}, `Arrive in Kathmandu by ${dayFmt.format(arrive)}`), h('span', {}, fromKathmandu ? 'That leaves a full day to rest after the flight, change money and collect what you need.' : 'That leaves a full day to rest after the flight and change money before you travel on.')),
        fromKathmandu ? null : h('li', {}, h('strong', {}, `Travel to ${detail.gateway} on ${dayFmt.format(addDays(start, -1))}`), h('span', {}, `The day before the trek. ${detail.reach || ''}`)),
        h('li', {}, h('strong', {}, `Trek from ${dayFmt.format(start)} to ${dayFmt.format(addDays(start, trekDays - 1))}`), h('span', {}, `${trekDays} days, each one set out below. The last day brings you back to ${detail.gateway}.`)),
        state.spare ? h('li', {}, h('strong', {}, state.spare === 1 ? `One spare day, ${dayFmt.format(end)}` : `${state.spare} spare days, to ${dayFmt.format(end)}`), h('span', {}, 'For a delayed flight, a blocked road or a slower pace.')) : null,
        h('li', {}, h('strong', {}, `Fly home on ${dayFmt.format(flyHome)} or later`), h('span', {}, fromKathmandu ? 'Not on the day the trek ends: mountain flights and roads are often late.' : `That allows a day to get back from ${detail.gateway} to Kathmandu.`)),
      ),
      h('ol', { class: 'pdays' }, ...detail.days.map(dayCard), ...Array.from({ length: state.spare }, (_, i) => spareCard(i))),
      h('div', { class: 'spare no-print' }, h('span', { id: 'spare-label' }, 'Spare days at the end'), h('div', { class: 'segs', role: 'group', 'aria-labelledby': 'spare-label' }, ...spareBtns), h('span', { class: 'hint' }, t.fl ? 'This trek begins with a mountain flight. Keep at least one, better two.' : 'One is sensible for any trek.')),
      h('p', { class: 'no-print' }, h('a', { class: 'btn btn-secondary', href: url(`treks/${t.s}/`) }, ic('map', 18), 'See the route on a map'), ' ', h('button', { type: 'button', class: 'btn btn-secondary', onclick: calendar }, ic('calendar-plus', 18), 'Add to my calendar')),
    );

    // --- help
    const helpSection = h(
      'section',
      { class: 'plan-section', id: 'help', 'aria-labelledby': 'help-h' },
      h('h2', { id: 'help-h' }, 'Who helps you'),
      h('div', { class: 'card card-pad plan-help' }, h('h3', {}, helpChoice.label), h('p', {}, helpChoice.sub), edit('Change', 'help')),
      detail.guide?.note ? h('p', {}, detail.guide.note) : null,
      h('p', { class: 'no-print' }, h('a', { href: url('services/guides/') }, 'How to choose a good guide'), ' · ', h('a', { href: url('services/porters/') }, 'How porters should be treated'), ' · ', h('a', { href: url('services/agencies/') }, 'What a registered agency is')),
    );

    // --- cost
    const costSection = h(
      'section',
      { class: 'plan-section', id: 'cost', 'aria-labelledby': 'cost-h' },
      h('h2', { id: 'cost-h' }, 'What it may cost'),
      h('p', { class: 'cost-total' }, h('span', {}, 'For each person, roughly'), h('strong', {}, range(cost.total[0], cost.total[1])), h('span', {}, `about NPR ${num(Math.round((cost.total[0] * base.npr) / 1000) * 1000)} to ${num(Math.round((cost.total[1] * base.npr) / 1000) * 1000)}`)),
      h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          { class: 'cost-table' },
          h('caption', { class: 'sr-only' }, 'Estimated cost per person'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'What'), h('th', { scope: 'col', class: 'num' }, 'Per person'))),
          h('tbody', {}, ...cost.items.map((i) => h('tr', {}, h('td', {}, i.label, i.note ? h('small', {}, i.note) : null), h('td', { class: 'num' }, range(i.low, i.high))))),
        ),
      ),
      cost.packaged && detail.pkg ? h('p', { class: 'small' }, `The package price is the range that ${detail.pkg.sampled ? `${detail.pkg.sampled} trekking companies` : 'several trekking companies'} published for ${detail.pkg.days || 'this trek'} days${base.asOf.market ? `, checked ${base.asOf.market}` : ''}. It usually includes ${list(detail.pkg.includes.slice(0, 5)) || 'guide, permits, beds and meals'}.`) : null,
      !cost.packaged && !(detail.transport && detail.transport[1]) ? h('p', { class: 'small' }, `Not included: getting from ${detail.gateway} to the start and back. ${detail.access}`) : null,
      !cost.packaged && detail.transportExtra ? h('p', { class: 'small' }, `Not included, because we found no reliable fare: ${detail.transportExtra}.`) : null,
      h('p', { class: 'cost-cash' }, ic('wallet', 20), h('span', {}, h('strong', {}, `Carry about NPR ${num(cost.cashNpr)} each in cash on the trail. `), detail.cash.length ? `There are cash machines at ${list(detail.cash)}, but they often run dry.` : `We know of no cash machine on this route, so take it all from ${detail.gateway}.`)),
      h('p', { class: 'small muted' }, `These are estimates in US dollars, at about NPR ${base.npr} to the dollar, not a quote. International flights, your visa and insurance are extra. `, h('a', { class: 'no-print', href: url(`tools/budget/?trek=${t.s}`) }, 'Change the numbers yourself')),
    );

    // --- papers
    const papers = h(
      'section',
      { class: 'plan-section', id: 'papers', 'aria-labelledby': 'papers-h' },
      h('h2', { id: 'papers-h' }, 'Permits and papers'),
      h(
        'ul',
        { class: 'papers' },
        base.visa ? h('li', {}, ic('ticket', 22), h('div', {}, h('h3', {}, 'Tourist visa for Nepal'), h('p', {}, `${base.visa}. Most visitors get it on arrival at Kathmandu airport. Your passport needs six months left.`))) : null,
        ...detail.permits.map((p) => h('li', {}, ic('ticket', 22), h('div', {}, h('h3', {}, p.name), h('p', {}, h('strong', {}, p.fee), p.verified ? '' : ' (fee not confirmed this season)'), h('p', {}, p.where)))),
        h('li', {}, ic('shield-check', 22), h('div', {}, h('h3', {}, 'Travel insurance'), h('p', {}, `It must cover trekking up to at least ${num(detail.insure)} m and rescue by helicopter. The highest point of this trek is ${detail.max.name} at ${num(detail.max.m)} m.`), h('p', { class: 'no-print' }, h('a', { href: url(`safety/insurance/?trek=${t.s}`) }, 'Check your policy line by line')))),
      ),
      state.help === 'agency' ? h('p', {}, 'A trekking company normally arranges the trekking permits for you. The visa and insurance are yours to sort out.') : null,
    );

    // --- checklist
    const ticks = new Set(store.get('plan-checks', {})[t.s] || []);
    const todo = [
      ['flights', `Book flights: arrive in Kathmandu by ${dayFmt.format(arrive)}, fly home on ${dayFmt.format(flyHome)} or later`, null],
      ['doctor', 'Talk to your doctor about walking at altitude and the vaccinations you need', null],
      ['insurance', `Buy insurance that covers trekking to ${num(detail.insure)} m and helicopter rescue`, `safety/insurance/?trek=${t.s}`],
      ['help', state.help === 'self' ? 'Decide where you will sleep each night' : `Arrange ${state.help === 'agency' ? 'your trekking company' : state.help === 'porter' ? 'your porter' : 'your guide'}`, null],
      ['permits', detail.permits.length ? `Get your permits: ${list(detail.permits.map((p) => p.short))}` : 'No trekking permit is needed for this route', 'permits/'],
      ['kit', `Pack for ${MONTHS[month - 1]} at ${num(detail.max.m)} m`, `tools/packing/?trek=${t.s}&month=${month}`],
      ['cash', `Take about NPR ${num(cost.cashNpr)} each in cash from ${detail.gateway}`, null],
      ['card', 'Fill in your emergency card and learn the warning signs of altitude sickness', 'safety/'],
      ['home', 'Leave a copy of this plan with someone at home', null],
    ];
    const countEl = h('p', { class: 'ready-count', 'aria-live': 'polite' });
    const paintCount = () => (countEl.textContent = ticks.size === todo.length ? 'Everything is ticked. Have a wonderful trek.' : `${ticks.size} of ${todo.length} done`);
    const ready = h(
      'section',
      { class: 'plan-section', id: 'ready', 'aria-labelledby': 'ready-h' },
      h('h2', { id: 'ready-h' }, 'Before you go'),
      h(
        'ul',
        { class: 'ready' },
        ...todo.map(([id, text, link]) => {
          const box = h('input', { type: 'checkbox', id: `todo-${id}`, checked: ticks.has(id) || null });
          box.addEventListener('change', () => {
            if (box.checked) ticks.add(id);
            else ticks.delete(id);
            const all = store.get('plan-checks', {});
            all[t.s] = [...ticks];
            store.set('plan-checks', all);
            paintCount();
          });
          return h('li', {}, box, h('label', { for: `todo-${id}` }, text), link ? h('a', { class: 'no-print', href: url(link), 'aria-label': `Open the page for: ${text}` }, 'Open') : null);
        }),
      ),
      countEl,
    );
    paintCount();

    // --- send
    const send = sendSection({ t, detail, base, start, end, total, planUrl, planText, cost, title });
    const el = h('div', { class: 'plan-step plan-step-wide plan-summary' }, head, daysSection, helpSection, costSection, papers, ready, send, h('p', { class: 'plan-foot small muted' }, 'A plan is a starting point. Weather, trails, prices and rules change: check locally, and turn back when that is the right thing to do.'));
    el.dataset.step = 'summary';
    return el;
  }

  // ------------------------------------------------------------------ asking for help with it
  function sendSection({ t, detail, start, end, total, planUrl, planText, cost, title }) {
    const channel = requestChannel();
    const wants = [
      ['package', 'A full package from a trekking company', state.help === 'agency'],
      ['guide', 'A licensed guide', state.help === 'guide' || state.help === 'guide-porter'],
      ['porter', 'A porter', state.help === 'guide-porter' || state.help === 'porter'],
      ['rooms', 'Lodge rooms booked ahead', false],
      ['permits', 'Permits arranged for me', state.help === 'agency'],
      ['city', 'Airport pick-up and a hotel in Kathmandu', false],
    ];
    const shareBtns = h(
      'div',
      { class: 'send-share no-print' },
      h('a', { class: 'btn btn-lg btn-secondary', href: `https://wa.me/?text=${encodeURIComponent(planText())}`, target: '_blank', rel: 'noopener' }, ic('message-circle', 20), 'Send by WhatsApp'),
      h('a', { class: 'btn btn-lg btn-secondary', href: `mailto:?subject=${encodeURIComponent(`Trek plan: ${t.n}`)}&body=${encodeURIComponent(planText())}` }, ic('mail', 20), 'Send by email'),
      h('button', { type: 'button', class: 'btn btn-lg btn-secondary', onclick: async () => toast((await copyText(planText())) ? 'Plan copied. Paste it into a message.' : 'Could not copy. Use Print instead.') }, ic('copy', 20), 'Copy the plan'),
    );
    if (!channel.kind) {
      return h(
        'section',
        { class: 'plan-section', id: 'send', 'aria-labelledby': 'send-h' },
        h('h2', { id: 'send-h' }, 'Get help arranging it'),
        h('p', {}, 'Send this plan to a trekking company or a guide and ask for a price. It tells them everything they need: your dates, your route, how many you are and the help you want.'),
        shareBtns,
        note('plain', h('p', {}, h('strong', {}, 'TrekkSewa\u2019s own booking desk is not open yet. '), 'We are enrolling guides, porters and agencies now. Until then, ', h('a', { href: url('services/agencies/') }, 'here is how to check that a company is registered'), '.')),
      );
    }
    const saved = store.get('plan-contact', {});
    const field = (id, label, attrs = {}, hint = '') => h('div', { class: 'field field-lg' }, h('label', { for: `rq-${id}` }, label), h('input', { class: 'input input-lg', id: `rq-${id}`, name: id, value: saved[id] || '', ...attrs }), hint ? h('span', { class: 'hint' }, hint) : null);
    const status = h('div', { class: 'send-status', role: 'status', 'aria-live': 'polite' });
    const submit = h('button', { type: 'submit', class: 'btn btn-lg' }, ic('send', 20), channel.kind === 'whatsapp' ? 'Send on WhatsApp' : channel.kind === 'email' ? 'Send by email' : 'Send my request');
    const form = h(
      'form',
      { class: 'send-form', novalidate: true },
      h('fieldset', { class: 'send-wants' }, h('legend', {}, 'What would you like arranged?'), ...wants.map(([id, label, on]) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', name: 'wants', value: id, checked: on || null }), h('span', {}, label)))),
      field('name', 'Your name', { autocomplete: 'name', required: true }),
      field('email', 'Email address', { type: 'email', autocomplete: 'email', inputmode: 'email' }, 'Give an email address or a WhatsApp number, whichever you prefer.'),
      field('whatsapp', 'WhatsApp or phone number', { type: 'tel', autocomplete: 'tel', inputmode: 'tel' }, 'Include the country code, for example +44.'),
      field('country', 'Where are you travelling from?', { autocomplete: 'country-name' }),
      h('div', { class: 'field field-lg' }, h('label', { for: 'rq-message' }, 'Anything we should know?'), h('textarea', { class: 'input input-lg', id: 'rq-message', name: 'message', rows: '4', placeholder: 'For example: your age, your walking experience, a health condition, food you cannot eat.' })),
      h('label', { class: 'tick tick-consent' }, h('input', { type: 'checkbox', name: 'consent', required: true }), h('span', {}, 'TrekkSewa may use these details to reply to me about this trek. ', h('a', { href: url('privacy/') }, 'How we handle your details'))),
      status,
      h('div', { class: 'plan-next' }, submit),
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const email = String(data.get('email') || '').trim();
      const whatsapp = String(data.get('whatsapp') || '').trim();
      const problems = [];
      if (!name) problems.push(['name', 'Please tell us your name.']);
      if (!email && !whatsapp) problems.push(['email', 'Please give an email address or a WhatsApp number so we can reply.']);
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) problems.push(['email', 'That email address does not look right. Please check it.']);
      if (!data.get('consent')) problems.push(['consent', 'Please tick the box so we are allowed to reply to you.']);
      if (problems.length) {
        status.className = 'send-status is-error';
        status.replaceChildren(h('strong', {}, 'Almost there.'), h('ul', {}, ...problems.map(([, msg]) => h('li', {}, msg))));
        form.elements[problems[0][0]]?.focus();
        return;
      }
      store.set('plan-contact', { name, email, whatsapp, country: String(data.get('country') || '').trim() });
      const request = {
        trek: t.s,
        trek_name: t.n,
        start_date: state.start,
        end_date: isoDate(end),
        days: total,
        people: state.people,
        help: state.help,
        wants: data.getAll('wants').map(String),
        name,
        email,
        whatsapp,
        country: String(data.get('country') || '').trim(),
        message: String(data.get('message') || '').trim().slice(0, 2000),
        estimate_usd: `${cost.total[0]}-${cost.total[1]}`,
        plan_url: planUrl,
        plan_text: planText(),
      };
      submit.disabled = true;
      status.className = 'send-status';
      status.textContent = 'Sending…';
      const res = await submitTripRequest(request);
      submit.disabled = false;
      if (res.ok) {
        const done =
          res.via === 'database'
            ? ['Thank you. Your request has reached TrekkSewa.', `We will reply ${email ? `to ${email}` : `on ${whatsapp}`}. Keep a copy of your plan: print it or save it below.`]
            : res.via === 'whatsapp'
              ? ['WhatsApp has opened with your plan.', 'Press send there to finish. If it did not open, use the buttons below instead.']
              : ['Your email program has opened with your plan.', 'Press send there to finish. If it did not open, use the buttons below instead.'];
        form.replaceWith(h('div', { class: 'send-done', role: 'status', tabindex: '-1' }, ic('circle-check', 34), h('h3', {}, done[0]), h('p', {}, done[1])));
        $('.send-done', root)?.focus();
      } else {
        status.className = 'send-status is-error';
        status.replaceChildren(h('strong', {}, 'That did not go through. '), res.message || 'Please try again, or send the plan yourself with the buttons below.');
      }
    });
    return h(
      'section',
      { class: 'plan-section', id: 'send', 'aria-labelledby': 'send-h' },
      h('h2', { id: 'send-h' }, 'Get help arranging it'),
      h('p', {}, `Send this plan to TrekkSewa and a person will reply with what it would cost and who can take you. It costs nothing to ask, and you are not committing to anything. ${title}.`),
      form,
      h('h3', { class: 'no-print' }, 'Or send the plan to someone yourself'),
      shareBtns,
    );
  }

  // ------------------------------------------------------------------ draw
  async function render(announce = false) {
    const step = stepOf(state);
    let base;
    try {
      base = await loadBase();
    } catch {
      show(failed(), announce);
      return;
    }
    const [treks, figures] = base;
    const t = state.trek ? treks.find((x) => x.s === state.trek) : null;
    if (state.trek && !t) {
      state = { ...state, trek: '', step: 'days' };
      history.replaceState(null, '', address(state));
      return render(announce);
    }
    if (PLAN.includes(step) && !t) return go({ step: 'days' }, { replace: true });
    if (step === 'summary' && (!state.start || !state.help)) return go({ step: !state.start ? 'date' : 'help' }, { replace: true });
    if (step === 'summary' && helpOptions(t).find((o) => o.id === state.help)?.blocked) return go({ step: 'help', help: '' }, { replace: true });

    if (step === 'month') return show(stepMonth(), announce);
    if (step === 'group') return show(stepGroup(), announce);
    if (step === 'level') return show(stepLevel(), announce);
    if (step === 'likes') return show(stepLikes(), announce);
    if (step === 'choose') return show(stepChoose(treks), announce);
    if (step === 'date') return show(stepDate(t), announce);
    if (step === 'help') return show(stepHelp(t, figures), announce);
    if (step === 'summary') {
      let detail;
      try {
        detail = await loadTrek(t.s);
      } catch {
        show(failed(), announce);
        return;
      }
      show(summary(t, figures, detail), announce);
      if (location.hash && !announce) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      return;
    }
    show(stepStay(treks), announce);
  }
  render(false);
}
