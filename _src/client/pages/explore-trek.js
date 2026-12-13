// "Explore in 3D": the buttons, the place card and the tour around the 3D view in lib/basecamp/.

import { $, $$, h, on } from '../lib/dom.js';
import { num } from '../../lib/format.mjs';

const stage = $('[data-explore]');
const places = JSON.parse($('[data-explore-places]').textContent);
const card = $('[data-card]', stage);
const list = $('[data-list]', stage);
const listButton = $('[data-places]', stage);
const hint = $('[data-hint]', stage);
const wait = $('[data-wait]', stage);
const waitText = $('[data-wait-text]', stage);
const canvas = $('canvas', stage);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(max-width: 760px), (pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4;
const isNight = (t) => t === 'sunset' || t === 'night';

let view = null;
let time = 'day';
let open = null;

const iconOf = (id) => {
  const svg = $(`[data-pin="${id}"] svg`, stage);
  return svg ? svg.cloneNode(true) : null;
};

function drawCard() {
  const i = places.findIndex((p) => p.id === open);
  card.hidden = i < 0;
  stage.classList.toggle('has-card', i >= 0);
  if (i < 0) return;
  const p = places[i];
  const dark = isNight(time);
  card.replaceChildren(
    h('div', { class: 'bx-card-head' }, h('span', { class: `bx-badge bx-pin-${p.group}` }, iconOf(p.id)), h('div', {}, h('h2', {}, p.name), p.alt ? h('p', { class: 'bx-alt' }, `${num(p.alt)} m`) : null), h('button', { type: 'button', class: 'icon-btn', 'data-card-close': true, 'aria-label': 'Close' }, '✕')),
    h(
      'div',
      { class: 'bx-card-body' },
      h('p', {}, h('strong', {}, dark ? 'At night. ' : 'By day. '), dark ? p.night : p.day),
      p.tip ? h('p', {}, p.tip) : null,
      p.lodges.length ? h('p', { class: 'small' }, `Lodges mapped here: ${p.lodges.join(', ')}.`) : null,
      h('p', { class: 'bx-links' }, h('button', { type: 'button', 'data-flip': true }, dark ? 'See it by day' : 'See it at night'), p.links.map(([href, label]) => h('a', { href }, label))),
    ),
    h('div', { class: 'bx-card-foot' }, h('button', { type: 'button', 'data-step': '-1' }, '← Back'), h('span', {}, `${i + 1} of ${places.length}`), h('button', { type: 'button', 'data-step': '1' }, 'Next →')),
  );
}

function show(id) {
  open = id;
  hint.hidden = true;
  toggleList(false);
  drawCard();
  const wide = stage.clientWidth > 760;
  view.setRoom(id && wide ? card.offsetWidth : 0, id && !wide ? card.offsetHeight : 0);
  if (id) view.goTo(id);
  else view.clearChoice();
}

function setTime(name) {
  time = name;
  stage.dataset.now = name;
  for (const b of $$('[data-time]', stage)) b.setAttribute('aria-pressed', String(b.dataset.time === name));
  view.setTime(name);
  drawCard();
}

function toggleList(want) {
  list.hidden = !want;
  listButton.setAttribute('aria-expanded', String(want));
  if (want) $('button[data-go]', list).focus({ preventScroll: true });
}

const press = (button) => {
  const now = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(now));
  return now;
};

const VIEW = {
  in: () => view.zoom(0.6),
  out: () => view.zoom(1.65),
  left: () => view.turn(30),
  right: () => view.turn(-30),
  lower: () => view.tilt(12),
  higher: () => view.tilt(-12),
  home: () => {
    show(null);
    view.home();
  },
  full: () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()),
};

function wire() {
  on(stage, 'click', '[data-time]', (e, b) => setTime(b.dataset.time));
  on(stage, 'click', '[data-view]', (e, b) => VIEW[b.dataset.view]());
  on(stage, 'click', '[data-tour]', () => show(places[0].id));
  on(stage, 'click', '[data-places]', () => toggleList(list.hidden));
  on(stage, 'click', '[data-list-close]', () => {
    toggleList(false);
    listButton.focus();
  });
  on(stage, 'click', '[data-map-look]', (e, b) => {
    if (press(b)) {
      show(null);
      view.setMap(true);
    } else view.setMap(false);
  });
  on(stage, 'click', '[data-snow]', (e, b) => view.setSnow(press(b)));
  on(stage, 'click', '[data-card-close]', () => {
    show(null);
    canvas.focus({ preventScroll: true });
  });
  on(stage, 'click', '[data-flip]', () => {
    setTime(isNight(time) ? 'day' : 'night');
    $('[data-flip]', card).focus({ preventScroll: true });
  });
  on(stage, 'click', '[data-step]', (e, b) => {
    const step = b.dataset.step;
    const i = places.findIndex((p) => p.id === open);
    show(places[(i + Number(step) + places.length) % places.length].id);
    $(`[data-step="${step}"]`, card).focus({ preventScroll: true });
  });
  on(document, 'click', '[data-go]', (e, b) => {
    if (!stage.contains(b)) stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    show(b.dataset.go);
  });
  on(stage, 'keydown', (e) => {
    if (e.key === 'Escape' && !document.fullscreenElement) {
      if (!list.hidden) {
        toggleList(false);
        listButton.focus();
      } else if (open) show(null);
    }
    if (e.target !== canvas || e.ctrlKey || e.metaKey || e.altKey) return;
    const keys = {
      ArrowUp: () => view.move(0, 1),
      ArrowDown: () => view.move(0, -1),
      ArrowLeft: () => view.move(-1, 0),
      ArrowRight: () => view.move(1, 0),
      '+': VIEW.in,
      '=': VIEW.in,
      '-': VIEW.out,
      q: VIEW.left,
      e: VIEW.right,
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });
  canvas.addEventListener('pointerdown', () => (hint.hidden = true), { once: true });
}

const fail = (message) => {
  wait.hidden = false;
  waitText.textContent = message;
  $('[data-wait-link]', wait).hidden = false;
  for (const el of $$('[data-needs-scene]')) el.hidden = true;
  card.hidden = true;
  hint.hidden = true;
};

async function begin() {
  if (!('DecompressionStream' in window) || !document.createElement('canvas').getContext('webgl2')) {
    fail('This browser cannot draw the 3D map. Everything on it is described below.');
    return;
  }
  waitText.textContent = 'Building the mountains…';
  $('[data-wait-link]', wait).hidden = true;
  try {
    const [{ start }, data] = await Promise.all([
      import('../lib/basecamp/scene.js'),
      fetch(stage.dataset.src).then((r) => {
        if (!r.ok) throw new Error(`Map data failed to load: ${r.status}`);
        return r.json();
      }),
    ]);
    view = await start({ canvas, labels: $('.bx-pins', stage), data, places, heightsUrl: stage.dataset.heights, reduced, lite, onpick: show, onlost: () => fail('The 3D map stopped. Reload the page to start it again.') });
  } catch (error) {
    console.error(error);
    fail(navigator.onLine ? 'The 3D map could not be loaded. Everything on it is described below.' : 'The 3D map needs a connection the first time. Everything on it is described below.');
    return;
  }
  wire();
  for (const el of $$('[data-needs-scene]')) el.hidden = false;
  if (stage.requestFullscreen) $('[data-view="full"]', stage).hidden = false;
  hint.hidden = false;
  stage.dataset.now = time;
  wait.hidden = true;
}

begin();
