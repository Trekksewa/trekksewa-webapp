// "Explore in 3D": the buttons, the place card and the tour around the 3D view in lib/basecamp/.

import { $, $$, h, on } from '../lib/dom.js';
import { num } from '../../lib/format.mjs';
import { describe, failureText, iconEl } from '../lib/weather.js';
import { FRESH, compass, nepalMinutes, skyFor, snowing, weatherNow } from '../lib/basecamp/weather-now.js';

const stage = $('[data-explore]');
const places = JSON.parse($('[data-explore-places]').textContent);
const card = $('[data-card]', stage);
const list = $('[data-list]', stage);
const listButton = $('[data-places]', stage);
const hint = $('[data-hint]', stage);
const wait = $('[data-wait]', stage);
const waitText = $('[data-wait-text]', stage);
const canvas = $('canvas', stage);
const panels = Object.fromEntries($$('[data-panel]', stage).map((el) => [el.dataset.panel, el]));
const weatherBox = $('[data-weather]', stage);
const measureBox = $('[data-measure]', stage);
const readBox = $('[data-readout]', stage);
const aim = $('[data-aim]', stage);
const coarse = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(max-width: 760px), (pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4;
const isNight = (t) => t === 'sunset' || t === 'night';

let view = null;
let time = 'day';
let open = null;
let panel = null; // 'weather' or 'measure', which share the card's corner

// ------------------------------------------------------------------ numbers in words
const distance = (m) => (m < 1000 ? `${num(Math.round(m / (m < 100 ? 1 : 10)) * (m < 100 ? 1 : 10))} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`);
const height = (m) => `${num(Math.round(m))} m`;
const feet = (m) => `${num(Math.round((m * 3.28084) / 10) * 10)} ft`;
const signed = (m) => `${m >= 0 ? '+' : '−'}${num(Math.abs(Math.round(m)))} m`;
const hours = (km, climb) => {
  const h = km / 2 + climb / 400;
  if (h < 0.75) return `${Math.max(10, Math.round((h * 60) / 10) * 10)} min`;
  const half = Math.round(h * 2) / 2;
  return `${Math.floor(half)}${half % 1 ? '½' : ''} h`;
};
const deg = (v) => `${Math.round(v) === 0 ? 0 : Math.round(v)}°`.replace('-', '−');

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
  const alt = p.alt ? `${height(p.alt)} · ${feet(p.alt)}` : view ? `About ${height(view.heightOf(p.id))} · ${feet(view.heightOf(p.id))}` : null;
  card.replaceChildren(
    h('div', { class: 'bx-card-head' }, h('span', { class: `bx-badge bx-pin-${p.group}` }, iconOf(p.id)), h('div', {}, h('h2', {}, p.name), alt ? h('p', { class: 'bx-alt' }, alt) : null), h('button', { type: 'button', class: 'icon-btn', 'data-card-close': true, 'aria-label': 'Close' }, '✕')),
    h(
      'div',
      { class: 'bx-card-body' },
      h('p', {}, h('strong', {}, dark ? 'At night. ' : 'By day. '), dark ? p.night : p.day),
      p.tip ? h('p', {}, p.tip) : null,
      p.lodges.length ? h('p', { class: 'small' }, `Lodges mapped here: ${p.lodges.join(', ')}.`) : null,
      view ? distanceLine(p) : null,
      h('p', { class: 'bx-links' }, h('button', { type: 'button', 'data-flip': true }, dark ? 'See it by day' : 'See it at night'), h('button', { type: 'button', 'data-measure-from': p.id }, 'Measure from here'), p.links.map(([href, label]) => h('a', { href }, label))),
    ),
    h('div', { class: 'bx-card-foot' }, h('button', { type: 'button', 'data-step': '-1' }, '← Back'), h('span', {}, `${i + 1} of ${places.length}`), h('button', { type: 'button', 'data-step': '1' }, 'Next →')),
  );
}

/** How far a place is: on foot from the nearest stop on the trail, or across from Base Camp. */
function distanceLine(p) {
  const d = view.distances(p.id);
  const base = places.find((x) => x.id === 'base-camp');
  // the published heights where both are known, since the ground model rounds summits off
  const rise = p.alt && base.alt ? p.alt - base.alt : d.rise;
  const rows = [];
  if (d.walk) {
    const { along, climb, descent, refName, up } = d.walk;
    const way = up ? `From ${refName}` : `To ${refName}`;
    const legs = [climb > 15 ? `${num(Math.round(climb / 10) * 10)} m up` : null, descent > 15 ? `${num(Math.round(descent / 10) * 10)} m down` : null].filter(Boolean).join(', ');
    rows.push(h('li', {}, h('b', {}, `${way} on foot: `), `${distance(along)}, about ${hours(along / 1000, climb)}${legs ? ` (${legs})` : ''}.`));
  }
  if (p.id !== 'base-camp' && (!d.walk || d.walk.ref !== 'base-camp'))
    rows.push(h('li', {}, h('b', {}, 'From Base Camp: '), `${distance(d.straight)} in a straight line, ${Math.abs(rise) < 15 ? 'about level' : `${num(Math.abs(Math.round(rise)))} m ${rise > 0 ? 'higher' : 'lower'}`}.`));
  return rows.length ? h('ul', { class: 'bx-dist' }, rows) : null;
}

/** The corner the card, the weather and the ruler share: keep the view clear of whichever is open. */
function makeRoom() {
  const el = open ? card : panel ? panels[panel] : null;
  const wide = stage.clientWidth > 760;
  stage.classList.toggle('has-card', Boolean(el));
  view.setRoom(el && wide ? el.offsetWidth : 0, el && !wide ? el.offsetHeight : 0);
}

function openPanel(name) {
  if (name && open) {
    open = null;
    drawCard();
    view.clearChoice();
  }
  if (name) {
    toggleList(false);
    hint.hidden = true;
  }
  if (panel === 'measure' && name !== 'measure') view.measure(false);
  if (name === 'measure' && panel !== 'measure') view.measure(true);
  panel = name;
  for (const [key, el] of Object.entries(panels)) el.hidden = key !== name;
  for (const b of $$('[data-open]', stage)) b.setAttribute('aria-pressed', String(b.dataset.open === name));
  stage.classList.toggle('is-measuring', name === 'measure');
  if (name === 'weather') loadWeather();
  makeRoom();
}

function show(id) {
  if (id && panel) openPanel(null);
  open = id;
  hint.hidden = true;
  toggleList(false);
  drawCard();
  makeRoom();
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
  if (want && panel) openPanel(null);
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
  on(stage, 'click', '[data-contours]', (e, b) => view.setContours(press(b)));
  on(stage, 'click', '[data-open]', (e, b) => openPanel(panel === b.dataset.open ? null : b.dataset.open));
  on(stage, 'click', '[data-panel-close]', (e, b) => {
    const name = panel;
    openPanel(null);
    $(`[data-open="${name}"]`, stage).focus({ preventScroll: true });
  });
  on(stage, 'click', '[data-measure-from]', (e, b) => {
    const from = b.dataset.measureFrom;
    show(null);
    openPanel('measure');
    view.measure(true, from);
  });
  on(stage, 'click', '[data-undo-point]', () => view.undoPoint());
  on(stage, 'click', '[data-clear-points]', () => view.clearPoints());
  on(stage, 'click', '[data-weather-refresh]', () => loadWeather({ force: true }));
  on(stage, 'click', '[data-weather-match]', () => matchSky());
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
      else if (panel) {
        const name = panel;
        openPanel(null);
        $(`[data-open="${name}"]`, stage).focus({ preventScroll: true });
      }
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
    view = await start({ canvas, labels: $('.bx-pins', stage), data, places, heightsUrl: stage.dataset.heights, reduced, lite, onpick: show, onlost: () => fail('The 3D map stopped. Reload the page to start it again.'), onreadout: drawReadout, onmeasure: drawMeasure });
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
  drawMeasure({ count: 0 });
  loadWeather();
  // keep it current while the page is open; the cache stops this asking more than every 15 minutes
  setInterval(() => document.hidden || loadWeather(), 60 * 1000);
  document.addEventListener('visibilitychange', () => document.hidden || loadWeather());
}

// ------------------------------------------------------------------ height under the pointer, and the scale
const SCALES = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
function drawReadout({ at, height: y, lon, lat, perPixel, aim: [ax, ay] }) {
  $('[data-read-label]', readBox).textContent = at === 'pointer' ? 'Pointer' : 'Centre';
  $('[data-read-height]', readBox).textContent = height(y);
  $('[data-read-feet]', readBox).textContent = feet(y);
  $('[data-read-where]', readBox).textContent = `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`;
  const metres = SCALES.filter((m) => m / perPixel <= 110).at(-1) ?? SCALES[0];
  $('[data-scale-bar]', readBox).style.width = `${Math.max(8, metres / perPixel).toFixed(0)}px`;
  $('[data-scale-text]', readBox).textContent = distance(metres);
  aim.hidden = at === 'pointer' || !coarse;
  aim.style.transform = `translate(${ax.toFixed(0)}px, ${ay.toFixed(0)}px)`;
}

// ------------------------------------------------------------------ the ruler
function profile(points, w = 300, hgt = 72) {
  const step = Math.max(1, Math.ceil(points.length / 160));
  const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const ys = pts.map(([, y]) => y);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const span = Math.max(hi - lo, 20);
  const end = pts.at(-1)[0] || 1;
  const xy = pts.map(([d, y]) => `${((d / end) * w).toFixed(1)},${(hgt - 4 - ((y - lo) / span) * (hgt - 10)).toFixed(1)}`);
  // numbers only: nothing in here comes from the visitor or the network
  return h('figure', { class: 'bx-profile' }, h('div', { html: `<svg viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${hgt} ${xy.join(' ')} ${w},${hgt}" /><polyline points="${xy.join(' ')}" vector-effect="non-scaling-stroke" /></svg>` }), h('figcaption', {}, h('span', {}, height(hi)), h('span', {}, `Height along the line · ${distance(end)}`), h('span', {}, height(lo))));
}

function drawMeasure(m) {
  const tap = coarse ? 'Tap' : 'Click';
  const out = [];
  if (!m.count) out.push(h('p', {}, `${tap} the ground, or a place label, to start. Then ${tap.toLowerCase()} more points: the line follows the ground between them.`));
  else if (m.count === 1) out.push(h('p', {}, `Start: ${height(m.heights[0])} (${feet(m.heights[0])}). Now ${tap.toLowerCase()} the next point.`));
  else {
    const slope = m.flat > 0 ? Math.round((Math.abs(m.rise) / m.flat) * 100) : 0;
    const fact = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
    out.push(
      h(
        'dl',
        { class: 'bx-facts' },
        fact('Over the ground', distance(m.along)),
        fact('Straight line', distance(m.straight)),
        fact('Height change', `${signed(m.rise)}, ${slope}% average slope`),
        fact('Climb and drop', `${num(Math.round(m.climb))} m up, ${num(Math.round(m.descent))} m down`),
        fact('Start and end', `${height(m.heights[0])} → ${height(m.heights.at(-1))}`),
        fact('Walking time', `about ${hours(m.along / 1000, m.climb)}, if there is a path`),
      ),
      profile(m.profile),
    );
  }
  out.push(
    h('p', { class: 'bx-panel-actions' }, h('button', { type: 'button', 'data-undo-point': true, disabled: !m.count }, 'Undo last point'), h('button', { type: 'button', 'data-clear-points': true, disabled: !m.count }, 'Clear')),
    h('p', { class: 'bx-quiet' }, 'Heights come from the ground model and can be about 100 m out. For looking around, not for navigation.'),
  );
  measureBox.replaceChildren(...out);
  if (panel === 'measure') makeRoom();
}

// ------------------------------------------------------------------ the weather now
const WEATHER_AT = ['base-camp', 'gorak-shep', 'everest'];
let weather = null;
let weatherAsk = null;
const nepalClock = (iso) => iso.slice(11, 16);

function loadWeather({ force = false } = {}) {
  if (weatherAsk) return weatherAsk;
  if (!force && weather && !weather.stale && Date.now() - weather.fetchedAt < FRESH) return Promise.resolve();
  const points = WEATHER_AT.map((id) => places.find((p) => p.id === id)).filter((p) => p?.alt);
  if (force) weatherBox.setAttribute('aria-busy', 'true');
  weatherAsk = weatherNow(points, { force })
    .then((w) => {
      weather = w;
      drawWeather();
    })
    .catch((e) => {
      if (!weather) weatherBox.replaceChildren(h('p', {}, failureText(e)), h('p', { class: 'bx-panel-actions' }, h('button', { type: 'button', 'data-weather-refresh': true }, 'Try again')));
    })
    .finally(() => {
      weatherAsk = null;
      weatherBox.removeAttribute('aria-busy');
    });
  return weatherAsk;
}

function drawWeather() {
  const { spots, fetchedAt, stale } = weather;
  const camp = spots[0];
  $('[data-chip-temp]', stage).textContent = deg(camp.temp);
  const spot = (s) => {
    const w = describe(s.code, s.isDay);
    const notes = [`Feels ${deg(s.feels)}`, `wind ${Math.round(s.wind)} km/h from ${compass(s.windFrom)}, gusts ${Math.round(s.gust)}`, `cloud ${Math.round(s.cloud)}%`];
    if (snowing(s.code, s.snow)) notes.push(s.snow > 0 ? `snowing, ${s.snow.toFixed(1)} cm in the last 15 minutes` : 'snow about');
    return h(
      'li',
      { class: 'bx-wx-spot' },
      iconEl(w.icon, 30),
      h('div', {}, h('p', { class: 'bx-wx-name' }, h('b', {}, s.name), ' ', h('small', {}, height(s.alt))), h('p', { class: 'bx-wx-desc' }, w.label), h('p', { class: 'bx-wx-notes' }, `${notes.join(', ')}.`), s.id === 'everest' && s.jet != null ? h('p', { class: 'bx-wx-notes' }, h('b', {}, 'Jet stream'), ` at about 9,000 m: ${Math.round(s.jet)} km/h from ${compass(s.jetFrom)}. `, s.jet > 100 ? 'Far too strong to climb in.' : s.jet > 50 ? 'Too strong for a summit day.' : 'Light enough for a summit window.') : null),
      h('strong', { class: 'bx-wx-temp' }, deg(s.temp)),
    );
  };
  const when = new Date(fetchedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  weatherBox.replaceChildren(
    h('ul', { class: 'bx-wx' }, spots.map(spot)),
    h('p', { class: 'bx-wx-day' }, `Today at Base Camp: low ${deg(camp.low)}, high ${deg(camp.high)}. Sunrise ${nepalClock(camp.sunrise)}, sunset ${nepalClock(camp.sunset)}, Nepal time.${camp.freezing != null ? ` Freezing level about ${height(Math.round(camp.freezing / 10) * 10)}.` : ''}`),
    h('p', { class: 'bx-panel-actions' }, h('button', { type: 'button', class: 'is-main', 'data-weather-match': true }, 'Show this on the 3D map'), h('button', { type: 'button', 'data-weather-refresh': true }, 'Refresh')),
    h('p', { class: 'bx-quiet' }, stale ? `Offline: these are the conditions saved at ${when}. ` : `Conditions at ${nepalClock(camp.time)} Nepal time, checked at ${when} your time. They update every 15 minutes. `, 'A computer model from ', h('a', { href: 'https://open-meteo.com/', rel: 'noopener', target: '_blank' }, 'Open-Meteo'), ', not a weather station: ask locally before you set off.'),
  );
  if (panel === 'weather') makeRoom();
}

/** Set the sky to Nepal's time of day now, and the snow to whether it is snowing at Base Camp. */
function matchSky() {
  const camp = weather.spots[0];
  const sky = skyFor(nepalMinutes(), camp.sunrise, camp.sunset);
  if (sky !== time) setTime(sky);
  const snow = snowing(camp.code, camp.snow);
  const b = $('[data-snow]', stage);
  if ((b.getAttribute('aria-pressed') === 'true') !== snow) {
    press(b);
    view.setSnow(snow);
  }
  const clock = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kathmandu', hour: '2-digit', minute: '2-digit' });
  const said = $('.bx-wx-said', weatherBox) || $('.bx-panel-actions', weatherBox).insertAdjacentElement('afterend', h('p', { class: 'bx-wx-said', role: 'status' }));
  said.textContent = `Done: it is ${clock} in Nepal, so the map shows ${{ sunrise: 'sunrise', day: 'daylight', sunset: 'sunset', night: 'night' }[sky]}${snow ? ' with snow falling' : ', with no snow falling'}.`;
}

begin();
