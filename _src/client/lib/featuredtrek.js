// The featured-trek banner on the home page. By default its route line across the mountains is
// already fully drawn and still, so the banner works the same with no JavaScript. Only once the
// visitor has not asked for less motion do we arm it (is-live) to draw that line in, and walk a
// marker along it, the first time the banner scrolls into view (is-seen) — played once.

/** Walk the marker along the altitude line itself, up and down every day's height. */
function walk(root) {
  const marker = root.querySelector('[data-ft-walker]');
  const line = root.querySelector('.pf-mini-line')?.getAttribute('d');
  if (!marker || !line || !marker.animate) return;
  // the line is drawn in a box 100 wide and 40 high, stretched over the marker's parent
  const points = [...line.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), (Number(m[2]) / 40) * 100]);
  const frames = points.map(([x, y]) => ({ left: `${x}%`, top: `${y}%`, offset: x / 100, opacity: x < 1 || x > 99 ? 0 : 1 }));
  marker.animate(frames, { duration: 14000, delay: 2000, iterations: Infinity });
}

export function featuredTrek(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('is-live');

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      root.classList.add('is-seen');
      walk(root);
      io.disconnect();
    },
    { threshold: 0.35 },
  );
  io.observe(root);
}
