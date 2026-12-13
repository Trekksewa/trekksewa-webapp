// The featured-trek banner on the home page. By default its route line across the mountains is
// already fully drawn and still, so the banner works the same with no JavaScript. Only once the
// visitor has not asked for less motion do we arm it (is-live) to draw that line in, and walk a
// marker along it, the first time the banner scrolls into view (is-seen) — played once.

export function featuredTrek(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('is-live');

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      root.classList.add('is-seen');
      io.disconnect();
    },
    { threshold: 0.35 },
  );
  io.observe(root);
}
