// The kit marketplace on the home page. By default both trekkers are already dressed, and the
// ten items are a plain grid of cards below them. This only switches on when the visitor has not
// asked for less motion and the screen is tall enough: it pins the stage and brings each item in
// — with a little bounce — as the visitor scrolls down through the section, one step at a time.
// The scroll-progress math mirrors trailwalk.js: a tall empty .mk-run sets how far the page has to
// scroll while .mk-pin stays stuck, and progress is how far through that distance we are.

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

  let live = false;
  let near = false;
  let at = -2;
  let frame = 0;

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
    const i = Number(stop.dataset.mkStop);
    const total = run.getBoundingClientRect().height;
    const top = track.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(pin).top || '0');
    scrollTo({ top: Math.round(top + ((i + 0.5) / stops.length) * total), behavior: 'instant' });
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
  reduce.addEventListener('change', setMode);
  tall.addEventListener('change', setMode);
  setMode();
}
