// The trail walk on the home page. Scrolling down through the section walks the trekker along
// the trail: the stage stays pinned while four layers slide sideways at different speeds, the
// caption for each stop appears as the walker reaches it, and the sky warms towards evening.
//
// It only goes live when the visitor has not asked for less motion and the screen is tall
// enough; otherwise the still version (a picture to scroll sideways, and cards) stays as built.

import { WORLD, LAYERS, WALKER_AT, STOPS, groundY, altitudeAt, stopAt, unit, worldX, walkerAt, progressAt } from '../../lib/trailwalk.mjs';

// how many pixels of page scroll per pixel the trail moves: lower is a shorter walk
const PACE = 0.75;
const fmt = new Intl.NumberFormat('en-US');

export function trailWalk(root) {
  const track = root.querySelector('.tw-track');
  const pin = root.querySelector('.tw-pin');
  const stage = root.querySelector('[data-tw-stage]');
  const sky = root.querySelector('.tw-sky');
  const layers = [...root.querySelectorAll('[data-tw-layer]')]; // far, mid, world, front
  const walker = root.querySelector('[data-tw-walker]');
  const fill = root.querySelector('[data-tw-fill]');
  const dots = [...root.querySelectorAll('[data-tw-dot]')];
  const dayOut = root.querySelector('[data-tw-day]');
  const altOut = root.querySelector('[data-tw-alt]');
  const intro = root.querySelector('.tw-intro');
  const stops = [...root.querySelectorAll('[data-tw-stop]')];

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tall = matchMedia('(min-height: 520px)');

  let live = false;
  let near = false;
  let W = 0;
  let H = 0;
  let s = 1;
  let run = 1;
  let widths = [];
  let p = -1;
  let at = -2;
  let frame = 0;
  let walkTimer = 0;
  let day = '';
  let alt = '';

  scheduleAds(root);
  watchAds(root);

  function measure() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    if (!W || !H) return;
    s = unit(H);
    widths = layers.map((el) => el.offsetWidth);
    run = Math.max(1, (LAYERS.main * s - W) * PACE);
    root.style.setProperty('--tw-run', `${Math.round(run)}px`);
    dots.forEach((dot, i) => {
      dot.style.left = `${(progressAt(STOPS[i].x, W, H) * 100).toFixed(2)}%`;
    });
    draw(false);
  }

  function progress() {
    const off = pin.getBoundingClientRect().top - track.getBoundingClientRect().top;
    return Math.min(1, Math.max(0, off / run));
  }

  function draw(moving = true) {
    frame = 0;
    if (!live || !W) return;
    const next = progress();
    if (next === p && moving) return;
    const back = next < p;
    p = next;

    layers.forEach((el, i) => {
      el.style.transform = `translate3d(${(-p * Math.max(0, widths[i] - W)).toFixed(1)}px,0,0)`;
    });
    const x = worldX(p, W, H);
    walker.style.transform = `translate3d(${((walkerAt(p, W, H) - WALKER_AT) * W).toFixed(1)}px,${(-(WORLD.h - groundY(x)) * s).toFixed(1)}px,0)`;
    sky.style.setProperty('--tw-p', p.toFixed(4));
    fill.style.transform = `scaleX(${p.toFixed(4)})`;

    if (moving) {
      walker.classList.add('is-walking');
      walker.classList.toggle('is-back', back);
      clearTimeout(walkTimer);
      walkTimer = setTimeout(() => walker.classList.remove('is-walking'), 180);
    }

    const i = stopAt(x);
    if (i !== at) {
      at = i;
      intro.classList.toggle('is-active', i < 0);
      stops.forEach((el, k) => el.classList.toggle('is-active', k === i));
      dots.forEach((el, k) => el.classList.toggle('is-passed', k <= i));
    }
    const d = `Day ${STOPS[Math.max(0, i)].day}`;
    const a = `${fmt.format(Math.round(altitudeAt(x) / 10) * 10)} m`;
    if (d !== day) dayOut.textContent = day = d;
    if (a !== alt) altOut.textContent = alt = a;
  }

  const onScroll = () => {
    if (live && near && !frame) frame = requestAnimationFrame(() => draw(true));
  };

  function setMode() {
    const want = !reduce.matches && tall.matches;
    if (want === live) return;
    live = want;
    root.classList.toggle('is-live', live);
    if (live) {
      p = -1;
      at = -2;
      measure();
    } else {
      for (const el of [...layers, walker, fill]) el.style.transform = '';
      root.style.removeProperty('--tw-run');
      for (const el of [intro, ...stops]) el.classList.remove('is-active');
    }
  }

  // Keyboard users: focusing a banner or a stop's link walks to it, so it is on screen.
  root.addEventListener('focusin', (e) => {
    if (!live) return;
    const ad = e.target.closest('.tw-ad');
    const stop = e.target.closest('[data-tw-stop]');
    let target = null;
    if (ad) target = progressAt(Number(getComputedStyle(ad).getPropertyValue('--x')), W, H, 0.5);
    else if (stop) target = progressAt(STOPS[Number(stop.dataset.twStop)].x, W, H);
    else if (e.target.closest('.tw-intro')) target = 0;
    if (target == null) return;
    const top = track.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(pin).top || '0');
    scrollTo({ top: Math.round(top + target * run), behavior: 'instant' });
  });

  new IntersectionObserver(
    ([entry]) => {
      near = entry.isIntersecting;
      root.classList.toggle('is-away', !near);
      if (near) onScroll();
    },
    { rootMargin: '200px 0px' },
  ).observe(root);

  new ResizeObserver(() => {
    if (live) requestAnimationFrame(measure);
  }).observe(stage);

  addEventListener('scroll', onScroll, { passive: true });
  reduce.addEventListener('change', setMode);
  tall.addEventListener('change', setMode);
  setMode();
}

// Paid banners carry their dates. The page was built on some earlier day, so the browser decides
// which ones run today, by the date in Nepal, and shows the "Ad space" banner in place of the rest.
function scheduleAds(root) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' });
  for (const el of root.querySelectorAll('[data-ad]')) {
    const { from, until } = el.dataset;
    const on = (!from || today >= from) && (!until || today <= until);
    el.hidden = !on;
    const open = root.querySelector(`[data-ad-open="${el.dataset.ad}"]`);
    if (open) open.hidden = on;
  }
}

// What an advertiser would ask: was the banner seen (most of it on screen for a second), and was
// it clicked. Nothing is sent anywhere yet; the events are there for an analytics tool to pick up.
function watchAds(root) {
  const report = (type, el) =>
    dispatchEvent(
      new CustomEvent(type, {
        detail: { slot: el.dataset.ad || el.dataset.adOpen, advertiser: el.dataset.advertiser || null, open: el.classList.contains('is-open') },
      }),
    );
  const timers = new Map();
  const io = new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio } of entries) {
        if (intersectionRatio >= 0.6) {
          if (!timers.has(target)) {
            timers.set(
              target,
              setTimeout(() => {
                report('ts:ad-seen', target);
                io.unobserve(target);
              }, 1000),
            );
          }
        } else {
          clearTimeout(timers.get(target));
          timers.delete(target);
        }
      }
    },
    { threshold: [0, 0.6] },
  );
  for (const el of root.querySelectorAll('.tw-ad')) io.observe(el);
  root.addEventListener('click', (e) => {
    const el = e.target.closest('.tw-ad');
    if (el) report('ts:ad-click', el);
  });
}
