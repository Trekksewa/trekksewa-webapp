// The kit marketplace on the home page. By default both trekkers are already dressed, and the
// ten items are a plain grid of cards below them. This only switches on when the visitor has not
// asked for less motion and the screen is tall enough: it pins the stage and brings each item in
// — with a little bounce — one at a time, at a pace the visitor controls rather than how fast
// they happen to scroll: one wheel notch or swipe advances exactly one item, and further input is
// held off until that item has finished settling in, so a fast flick never skips past several at
// once. A keyboard, a scrollbar drag or a screen reader still moves through continuously, since
// .mk-run still reserves the scroll distance the pin travels through while it stays stuck — the
// same track/pin/run mechanics as the trail walk, just paced on top.

export function kitMarket(root) {
  const track = root.querySelector('[data-mk-track]');
  const pin = root.querySelector('[data-mk-pin]');
  const run = root.querySelector('[data-mk-run]');
  const stops = [...root.querySelectorAll('.mk-stop[data-mk-stop]')];
  const slots = [...root.querySelectorAll('.mk-slot')];
  const fill = root.querySelector('[data-mk-fill]');
  const dots = [...root.querySelectorAll('[data-mk-dot]')];
  const countOut = root.querySelector('[data-mk-count]');
  if (!track || !pin || !run || !stops.length) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tall = matchMedia('(min-height: 520px)');

  // how long one item's reveal takes to settle (styles/kitmarket.css's slot/stop transitions):
  // input is held off for this long after each step, so a fast flick plays them one at a time.
  const STEP_PACE_MS = 600;

  let live = false;
  let near = false;
  let at = -2;
  let frame = 0;
  let paced = false;
  let touchY = null;

  const bySlot = (name) => slots.filter((el) => el.dataset.slot === name);

  function equip(i) {
    if (i === at) return;
    at = i;
    stops.forEach((el, k) => {
      el.classList.toggle('is-active', k === i);
      for (const s of bySlot(el.dataset.mkItem)) s.classList.toggle('is-on', k <= i);
    });
    dots.forEach((el, k) => el.classList.toggle('is-passed', k <= i));
    if (countOut) countOut.textContent = String(i + 1);
  }

  // how far the pin has travelled from the top of its run, as a 0..1 fraction of the run's length
  function progress() {
    const total = run.getBoundingClientRect().height;
    if (!total) return 0;
    const off = pin.getBoundingClientRect().top - track.getBoundingClientRect().top;
    return Math.min(1, Math.max(0, off / total));
  }

  function draw() {
    frame = 0;
    if (!live) return;
    const p = progress();
    if (fill) fill.style.transform = `scaleX(${p.toFixed(4)})`;
    equip(Math.min(stops.length - 1, Math.floor(p * stops.length)));
  }

  const onScroll = () => {
    if (live && near && !frame) frame = requestAnimationFrame(draw);
  };

  // Scrolls the page so the pin sits exactly at step i's share of the run, the way a keyboard
  // focus jump already did — reused here so a wheel notch or swipe lands precisely on one item.
  function scrollToStep(i, instant) {
    const total = run.getBoundingClientRect().height;
    const top = track.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(pin).top || '0');
    scrollTo({ top: Math.round(top + ((i + 0.5) / stops.length) * total), behavior: instant ? 'instant' : 'smooth' });
  }

  // One notch or swipe moves exactly one item. While paced, further input is dropped rather than
  // queued, so a fast flick still only ever advances one item at a time. At either end, a step
  // that would go further off the list is let through as an ordinary scroll, out of the section.
  function step(dir) {
    if (paced) return true;
    const p = progress();
    if ((p <= 0 && dir < 0) || (p >= 1 && dir > 0)) return false;
    const next = Math.min(stops.length - 1, Math.max(0, at + dir));
    if (next === at) return false;
    paced = true;
    equip(next);
    scrollToStep(next);
    setTimeout(() => {
      paced = false;
    }, STEP_PACE_MS);
    return true;
  }

  function onWheel(e) {
    if (!live || !near) return;
    const dir = Math.sign(e.deltaY);
    if (!dir) return;
    if (step(dir)) e.preventDefault();
  }

  function onTouchStart(e) {
    if (!live || !near) return;
    touchY = e.touches[0].clientY;
  }

  function onTouchMove(e) {
    if (!live || !near || touchY === null) return;
    const y = e.touches[0].clientY;
    const delta = touchY - y; // swiping up (content moving up) is the same "forward" as scrolling down
    if (Math.abs(delta) < 24) return;
    if (step(Math.sign(delta))) {
      e.preventDefault();
      touchY = y;
    } else {
      touchY = null; // handing this gesture to the browser: stop watching it as a step
    }
  }

  function onTouchEnd() {
    touchY = null;
  }

  function setMode() {
    const want = !reduce.matches && tall.matches;
    if (want === live) return;
    live = want;
    root.classList.toggle('is-live', live);
    if (live) {
      at = -2;
      draw();
    } else {
      for (const el of slots) el.classList.remove('is-on');
      for (const el of stops) el.classList.remove('is-active');
      for (const el of dots) el.classList.remove('is-passed');
      if (fill) fill.style.transform = '';
    }
  }

  // Keyboard users: focusing an item's link jumps the scroll to the step that shows it.
  root.addEventListener('focusin', (e) => {
    if (!live) return;
    const stop = e.target.closest('.mk-stop[data-mk-stop]');
    if (!stop) return;
    equip(Number(stop.dataset.mkStop));
    scrollToStep(Number(stop.dataset.mkStop), true);
  });

  new IntersectionObserver(
    ([entry]) => {
      near = entry.isIntersecting;
      if (near) onScroll();
    },
    { rootMargin: '200px 0px' },
  ).observe(root);

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  track.addEventListener('wheel', onWheel, { passive: false });
  track.addEventListener('touchstart', onTouchStart, { passive: true });
  track.addEventListener('touchmove', onTouchMove, { passive: false });
  track.addEventListener('touchend', onTouchEnd, { passive: true });
  track.addEventListener('touchcancel', onTouchEnd, { passive: true });
  reduce.addEventListener('change', setMode);
  tall.addEventListener('change', setMode);
  setMode();
}
