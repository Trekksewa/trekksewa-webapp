// The trail walk on the home page: a typical teahouse trek in six stops, drawn as one long
// panorama that the visitor walks through by scrolling, with advertising banners hung beside
// the trail the way banners hang on bamboo poles, bridges and lodges in Nepal.
//
// Shared by the build (which draws the scene) and the browser (which moves it), so the height
// of the trail under the walker always matches the drawing.
//
// The world is measured in "units": 6,000 wide and 600 high. On screen one unit is the stage
// height / 600, so the scene keeps its proportions on every screen and a phone sees a narrower
// slice of it rather than a smaller one.

export const WORLD = { w: 6000, h: 600 };

/** Width of each layer in units. Wider layers move faster, which is what gives the depth. */
export const LAYERS = { far: 2400, mid: 3600, main: WORLD.w, front: 7200 };

/** Where the walker stands, as a share of the screen width: more trail ahead than behind. */
export const WALKER_AT = 0.34;

// The trail surface as [x, y]; y grows downward, so the trail climbs as it goes right.
const PROFILE = [
  [0, 478],
  [600, 470],
  [1000, 458],
  [1350, 440],
  [1700, 424],
  [2080, 414],
  [2160, 414],
  [2840, 404],
  [2920, 404],
  [3300, 396],
  [3800, 390],
  [4150, 372],
  [4600, 356],
  [5000, 346],
  [5400, 340],
  [6000, 336],
];

/** The suspension bridge: its two ends and how far the deck sags in the middle. */
export const BRIDGE = { x0: 2160, x1: 2840, sag: 16 };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);

/** Height of the trail (y, in units, measured down from the top) at x. */
export function groundY(x) {
  if (x > BRIDGE.x0 && x < BRIDGE.x1) {
    const t = (x - BRIDGE.x0) / (BRIDGE.x1 - BRIDGE.x0);
    const ends = 414 + (404 - 414) * t;
    return ends + BRIDGE.sag * Math.sin(Math.PI * t);
  }
  if (x <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) {
    const [x1, y1] = PROFILE[i];
    if (x <= x1) {
      const [x0, y0] = PROFILE[i - 1];
      return y0 + (y1 - y0) * ease((x - x0) / (x1 - x0 || 1));
    }
  }
  return PROFILE[PROFILE.length - 1][1];
}

/**
 * The six stops. Days and heights are those of a typical teahouse trek, chosen so the walk never
 * breaks the advice it gives: above 3,000 m it gains no more than 500 m of sleeping height a day.
 */
export const STOPS = [
  {
    id: 'trailhead',
    x: 640,
    day: 1,
    alt: 1780,
    title: 'The road ends, the trail begins',
    text: 'Most treks start where the jeep track runs out. From here on everything travels on foot: on your back, a porter’s or a mule’s.',
    link: ['services/', 'Guides and porters'],
  },
  {
    id: 'forest',
    x: 1500,
    day: 2,
    alt: 2620,
    title: 'Stone steps through rhododendron forest',
    text: 'Villages build and mend the stone staircases. In March and April the forest turns red with Nepal’s national flower.',
    link: ['treks/', 'Browse the treks'],
  },
  {
    id: 'bridge',
    x: 2420,
    day: 3,
    alt: 2860,
    title: 'Over the river on a swinging bridge',
    text: 'Steel suspension bridges carry the trail across the gorges. Let mule trains and porters cross first, and wait on the uphill side.',
    link: ['safety/', 'Staying safe on the trail'],
  },
  {
    id: 'teahouse',
    x: 3380,
    day: 4,
    alt: 3340,
    title: 'A bed and dal bhat in a teahouse',
    text: 'Family lodges sit a few hours apart on the main trails. Dal bhat, rice with lentil soup, comes with free refills.',
    link: ['journal/teahouse-trekking/', 'How teahouses work'],
  },
  {
    id: 'pastures',
    x: 4380,
    day: 7,
    alt: 4240,
    title: 'Above the trees, climb slowly',
    text: 'Above 3,000 m, sleep no more than 500 m higher each night and rest a day for every 1,000 m. A headache that will not lift means going down.',
    link: ['safety/acclimatization/', 'Check an itinerary'],
  },
  {
    id: 'basecamp',
    x: 5240,
    day: 10,
    alt: 5000,
    title: 'Base camp. You made it.',
    text: 'Ten days of walking for a morning like this. Now find the trek that fits your days, your month and your group.',
    cta: true,
  },
];

/**
 * Banner places along the trail. `kind` decides how it hangs: between two bamboo poles, on a
 * wooden signpost, under the bridge deck, from a lodge's eaves, or from a prayer-flag line.
 */
export const SLOTS = [
  { id: 'trailhead', kind: 'pole', x: 940, name: 'Trailhead banner' },
  { id: 'signpost', kind: 'post', x: 1830, name: 'Forest signpost' },
  { id: 'bridge', kind: 'bridge', x: 2600, name: 'Bridge banner' },
  { id: 'teahouse', kind: 'sign', x: 3660, name: 'Teahouse signboard' },
  { id: 'flags', kind: 'flag', x: 4720, name: 'High-trail flag' },
];

export const AD_THEMES = ['sky', 'pine', 'marigold', 'rhodo', 'snow'];

/** What fills a slot while nobody has bought it: an honest "this space is for sale". */
export const OPEN_SLOT = {
  trailhead: { headline: 'Your brand at the trailhead', text: 'Every trekker on this page walks past here.', cta: 'Advertise with TrekkSewa', theme: 'sky' },
  signpost: { headline: 'Point trekkers your way', text: 'A signpost on the forest trail.', cta: 'Advertise here', theme: 'marigold' },
  bridge: { headline: 'Your banner on the bridge', text: 'Seen by people planning a trek in Nepal.', cta: 'Advertise here', theme: 'rhodo' },
  teahouse: { headline: 'Your lodge, shop or café', text: 'A painted sign in the teahouse village.', cta: 'Advertise here', theme: 'snow' },
  flags: { headline: 'Fly your flag up high', text: 'A banner on the prayer-flag line.', cta: 'Advertise here', theme: 'pine' },
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** An ad runs from `from` to `until` inclusive (either may be left out). Dates are YYYY-MM-DD. */
export function adRuns(ad, today) {
  if (!ad) return false;
  if (DAY.test(ad.from || '') && today < ad.from) return false;
  if (DAY.test(ad.until || '') && today > ad.until) return false;
  return true;
}

/**
 * Where an ad stands on a given day: 'running', 'upcoming' (starts later), 'ended', or 'none'.
 * The page carries upcoming ads hidden, and the browser shows or hides them by its own date,
 * so a campaign starts and stops on time even if the site was built days before.
 */
export function adState(ad, today) {
  if (!ad) return 'none';
  if (DAY.test(ad.until || '') && today > ad.until) return 'ended';
  if (DAY.test(ad.from || '') && today < ad.from) return 'upcoming';
  return 'running';
}

/** Each slot with the ad running in it today, or null when the slot is open. */
export function adsFor(doc, today) {
  return SLOTS.map((slot) => {
    const ad = doc?.slots?.[slot.id];
    return { ...slot, ad: adRuns(ad, today) ? ad : null };
  });
}

/** The height in metres at a point on the walk, between the stops. */
export function altitudeAt(x) {
  if (x <= STOPS[0].x) return STOPS[0].alt;
  for (let i = 1; i < STOPS.length; i++) {
    const b = STOPS[i];
    if (x <= b.x) {
      const a = STOPS[i - 1];
      return Math.round(a.alt + ((b.alt - a.alt) * (x - a.x)) / (b.x - a.x));
    }
  }
  return STOPS[STOPS.length - 1].alt;
}

/** Index of the stop the walker has reached (a little before arriving), or -1 before the first. */
export function stopAt(x, lead = 160) {
  let at = -1;
  STOPS.forEach((s, i) => {
    if (x >= s.x - lead) at = i;
  });
  return at;
}

/** Scale of one unit in pixels for a stage of this height. */
export const unit = (H) => H / WORLD.h;

/** The walker always starts before the first stop and always gets past the base-camp tents. */
export const START_X = 420;
export const END_X = 5300;

// On a short, very wide screen the walker would start past the trailhead and run out of trail
// before base camp, so there it starts further left and drifts right as the walk goes on. On
// ordinary screens it stays at WALKER_AT the whole way.
function span(W, H) {
  const s = unit(H);
  const from = Math.min(WALKER_AT, (START_X * s) / W);
  const to = Math.max(WALKER_AT, 1 - ((LAYERS.main - END_X) * s) / W);
  return [from, to];
}

/** Where the walker stands, as a share of the screen width, when the walk is `p` (0..1) done. */
export function walkerAt(p, W, H) {
  const [from, to] = span(W, H);
  return from + clamp01(p) * (to - from);
}

/** The point of the world under the walker when the walk is `p` (0..1) done, on a W x H stage. */
export function worldX(p, W, H) {
  const s = unit(H);
  return (walkerAt(p, W, H) * W + clamp01(p) * (LAYERS.main * s - W)) / s;
}

/**
 * The reverse: how far through the walk the walker stands at x. With `at` (a share of the
 * width), how far through the walk the point x is at that place on screen instead.
 */
export function progressAt(x, W, H, at) {
  const s = unit(H);
  const travel = LAYERS.main * s - W;
  if (at !== undefined) return clamp01((x * s - at * W) / travel);
  const [from, to] = span(W, H);
  return clamp01((x * s - from * W) / ((to - from) * W + travel));
}
