// The trail walk on the home page: one long hand-drawn (well, code-drawn) panorama of a teahouse
// trek, in four layers that slide at different speeds as the visitor scrolls, with a trekker who
// walks along the trail and advertising banners hung beside it.
//
// Without JavaScript, or when the visitor asked for less motion, the same drawing is a strip
// they can scroll sideways, followed by the six stops as cards. trailwalk.js turns it into the
// walk. Everything is measured in world units (see lib/trailwalk.mjs), so the drawing, the
// banners and the walker's feet line up on every screen.

import { html, raw } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { prng, noise, ridge, toPath, flagString, chorten } from '../lib/landscape.mjs';
import { WORLD, LAYERS, BRIDGE, STOPS, SLOTS, OPEN_SLOT, groundY, adState } from '../lib/trailwalk.mjs';

const H = WORLD.h;
const r = (v) => Math.round(v * 10) / 10;
const pts = (list) => list.map(([x, y]) => `${r(x)} ${r(y)}`).join(' L');
const area = (top) => `M${r(top[0][0])} ${H} L${pts(top)} L${r(top[top.length - 1][0])} ${H} Z`;
const metres = (m) => `${m.toLocaleString('en-US')} m`;

function surface(x0, x1, step = 20) {
  const out = [];
  for (let x = x0; x < x1; x += step) out.push([x, groundY(x)]);
  out.push([x1, groundY(x1)]);
  return out;
}

// ------------------------------------------------------------------ the gorge under the bridge
const LEFT_BANK = [[2172, 432], [2192, 468], [2216, 498], [2244, 522], [2276, 542], [2310, 557], [2345, 566]];
const RIGHT_BANK = [[2655, 566], [2692, 552], [2728, 530], [2760, 502], [2788, 470], [2810, 438], [2828, 414]];

/** The main cable of the bridge, from tower top to tower top. */
const CABLE = { a: [BRIDGE.x0, 342], b: [BRIDGE.x1, 332], sag: 64 };
const cableY = (x) => {
  const t = (x - CABLE.a[0]) / (CABLE.b[0] - CABLE.a[0]);
  return CABLE.a[1] + (CABLE.b[1] - CABLE.a[1]) * t + CABLE.sag * Math.sin(Math.PI * t);
};

// The lodge whose eaves carry the teahouse signboard.
const SIGN_X = SLOTS.find((s) => s.kind === 'sign').x;
const SIGN_LODGE = { x: SIGN_X, w: 220, h: 100 };
const lodgeBase = (x) => groundY(x) - 6;

// ------------------------------------------------------------------ small drawings
function tree(x, y, s, rand, { blossom = true } = {}) {
  const k = (v) => r(v * s);
  const lean = (rand() - 0.5) * 6;
  let g = `<g transform="translate(${r(x)} ${r(y)})">`;
  g += `<path d="M${k(-3)} 0 C${k(-2)} ${k(-20)} ${k(lean - 2)} ${k(-34)} ${k(lean)} ${k(-48)} L${k(lean + 3)} ${k(-48)} C${k(lean + 1)} ${k(-32)} ${k(3)} ${k(-18)} ${k(4)} 0 Z" fill="var(--tw-bark)"/>`;
  const blobs = [[-14, -52, 18], [12, -56, 17], [0, -70, 19], [-4, -46, 15], [16, -44, 12]];
  for (const [bx, by, br] of blobs) g += `<circle cx="${k(bx + lean)}" cy="${k(by)}" r="${k(br)}" fill="var(--tw-leaf-${rand() < 0.5 ? 1 : 2})"/>`;
  if (blossom) {
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const d = 6 + rand() * 18;
      g += `<circle cx="${k(lean + Math.cos(a) * d)}" cy="${k(-58 + Math.sin(a) * d * 0.8)}" r="${k(2.6 + rand() * 1.6)}" fill="var(--tw-blossom${i % 3 === 0 ? '-2' : ''})"/>`;
    }
  }
  return g + '</g>';
}

function fir(x, y, s) {
  const k = (v) => r(v * s);
  return `<g transform="translate(${r(x)} ${r(y)})"><rect x="${k(-2)}" y="${k(-10)}" width="${k(4)}" height="${k(10)}" fill="var(--tw-bark)"/><path d="M0 ${k(-74)} L${k(-12)} ${k(-44)} L${k(-6)} ${k(-44)} L${k(-17)} ${k(-22)} L${k(-8)} ${k(-22)} L${k(-20)} ${k(-8)} L${k(20)} ${k(-8)} L${k(8)} ${k(-22)} L${k(17)} ${k(-22)} L${k(6)} ${k(-44)} L${k(12)} ${k(-44)} Z" fill="var(--tw-fir)"/></g>`;
}

function bush(x, y, s, fill = 'var(--tw-leaf-2)') {
  return `<path d="M${r(x - 16 * s)} ${r(y)} C${r(x - 18 * s)} ${r(y - 12 * s)} ${r(x - 6 * s)} ${r(y - 16 * s)} ${r(x)} ${r(y - 13 * s)} C${r(x + 8 * s)} ${r(y - 18 * s)} ${r(x + 19 * s)} ${r(y - 10 * s)} ${r(x + 16 * s)} ${r(y)} Z" fill="${fill}"/>`;
}

function banana(x, y) {
  const leaf = (dx, dy, cx, cy) => `<path d="M${x} ${y - 46} Q${x + cx} ${y - 46 + cy} ${x + dx} ${y - 46 + dy}" stroke="var(--tw-leaf-1)" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  return `<path d="M${x - 3} ${y} L${x - 2} ${y - 46} L${x + 2} ${y - 46} L${x + 3} ${y} Z" fill="var(--tw-banana)"/>${leaf(-30, 8, -14, -16)}${leaf(28, 4, 14, -18)}${leaf(-18, -22, -10, -20)}${leaf(20, -20, 10, -22)}`;
}

/** A stone teahouse with a painted tin roof, windows with coloured frames, and chimney smoke. */
function lodge(cx, w, h, roof, { chimney = false, floors = 1 } = {}) {
  const base = lodgeBase(cx);
  const x0 = cx - w / 2;
  const top = base - h;
  let g = `<g>`;
  g += `<rect x="${r(x0)}" y="${r(top)}" width="${w}" height="${h}" fill="var(--tw-wall)"/>`;
  g += `<rect x="${r(x0)}" y="${r(base - 16)}" width="${w}" height="16" fill="var(--tw-wall-stone)"/>`;
  // windows and a door
  const cols = Math.max(2, Math.round(w / 52));
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const wx = x0 + (w / cols) * (i + 0.5) - 9;
      const wy = top + 16 + f * (h / floors);
      if (f === floors - 1 && i === Math.floor(cols / 2)) {
        g += `<rect x="${r(wx)}" y="${r(base - 40)}" width="20" height="40" fill="var(--tw-door)"/>`;
        continue;
      }
      g += `<rect x="${r(wx - 2)}" y="${r(wy - 2)}" width="22" height="22" fill="var(--tw-frame)"/><rect x="${r(wx)}" y="${r(wy)}" width="18" height="18" fill="var(--tw-glass)"/><path d="M${r(wx + 9)} ${r(wy)} v18 M${r(wx)} ${r(wy + 9)} h18" stroke="var(--tw-frame)" stroke-width="2"/>`;
    }
  }
  // roof: a low pitched tin roof with an overhang
  g += `<path d="M${r(x0 - 14)} ${r(top + 2)} L${r(x0 + 10)} ${r(top - 26)} L${r(x0 + w - 10)} ${r(top - 26)} L${r(x0 + w + 14)} ${r(top + 2)} Z" fill="${roof}"/>`;
  g += `<path d="M${r(x0 - 14)} ${r(top + 2)} L${r(x0 + w + 14)} ${r(top + 2)}" stroke="var(--tw-roof-edge)" stroke-width="3"/>`;
  if (chimney) {
    const chx = x0 + w * 0.72;
    g += `<rect x="${r(chx)}" y="${r(top - 40)}" width="10" height="22" fill="var(--tw-wall-stone)"/>`;
    g += `<g class="tw-smoke">`;
    for (let i = 0; i < 3; i++) g += `<circle cx="${r(chx + 5)}" cy="${r(top - 46)}" r="${6 + i * 2}" style="animation-delay:${-i * 1.6}s"/>`;
    g += `</g>`;
  }
  return g + '</g>';
}

function yak(x, y, { graze = false, face = 1 } = {}) {
  const head = graze ? `<path d="M30 -18 C40 -16 44 -8 46 2 L38 4 C34 -4 30 -8 26 -10 Z" fill="var(--tw-yak)"/><path d="M38 -10 c4 -6 10 -6 12 -2 M36 -12 c-2 -6 2 -10 6 -10" stroke="var(--tw-horn)" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : `<path d="M28 -30 C38 -34 46 -28 46 -20 C46 -14 40 -12 34 -14 L26 -18 Z" fill="var(--tw-yak)"/><path d="M36 -30 c2 -8 10 -10 12 -6 M34 -31 c-4 -6 -2 -12 4 -12" stroke="var(--tw-horn)" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M40 -22 l6 1" stroke="var(--tw-yak-face)" stroke-width="3" stroke-linecap="round"/>`;
  return (
    `<g transform="translate(${r(x)} ${r(y)}) scale(${face} 1)">` +
    `<path d="M-30 -12 C-34 -28 -22 -38 -4 -40 C10 -46 26 -40 30 -26 C34 -16 30 -8 28 -4 L24 0 L20 -6 L16 0 L12 -6 L4 0 L0 -6 L-6 0 L-10 -6 L-16 0 L-20 -6 L-26 0 Z" fill="var(--tw-yak)"/>` +
    `<path d="M-22 -4 v6 M-14 -4 v6 M16 -4 v6 M22 -4 v6" stroke="var(--tw-yak)" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M-30 -14 C-38 -12 -40 -2 -36 4" stroke="var(--tw-yak)" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    head +
    `</g>`
  );
}

function tent(x, y, w, fill) {
  const h = w * 0.62;
  return (
    `<path d="M${r(x - w / 2)} ${r(y)} C${r(x - w / 2)} ${r(y - h * 1.25)} ${r(x + w / 2)} ${r(y - h * 1.25)} ${r(x + w / 2)} ${r(y)} Z" fill="${fill}"/>` +
    `<path d="M${r(x - w / 2 + 4)} ${r(y)} C${r(x - w / 4)} ${r(y - h * 1.1)} ${r(x + w / 4)} ${r(y - h * 1.1)} ${r(x + w / 2 - 4)} ${r(y)}" stroke="rgb(0 0 0 / .18)" stroke-width="2" fill="none"/>` +
    `<path d="M${r(x - w * 0.12)} ${r(y)} C${r(x - w * 0.12)} ${r(y - h * 0.6)} ${r(x + w * 0.12)} ${r(y - h * 0.6)} ${r(x + w * 0.12)} ${r(y)} Z" fill="rgb(0 0 0 / .28)"/>`
  );
}

function boulder(x, y, w, h, fill = 'var(--tw-rock)') {
  return `<path d="M${r(x - w / 2)} ${r(y)} C${r(x - w / 2)} ${r(y - h * 0.8)} ${r(x - w * 0.2)} ${r(y - h)} ${r(x + w * 0.05)} ${r(y - h)} C${r(x + w * 0.35)} ${r(y - h)} ${r(x + w / 2)} ${r(y - h * 0.5)} ${r(x + w / 2)} ${r(y)} Z" fill="${fill}"/><path d="M${r(x + w * 0.05)} ${r(y - h)} C${r(x + w * 0.35)} ${r(y - h)} ${r(x + w / 2)} ${r(y - h * 0.5)} ${r(x + w / 2)} ${r(y)} L${r(x + w * 0.15)} ${r(y)} Z" fill="rgb(0 0 0 / .12)"/>`;
}

function jeep(x) {
  const y = groundY(x) + 1;
  return (
    `<g transform="translate(${r(x)} ${r(y)})">` +
    `<path d="M-46 -12 L-46 -30 L-30 -32 L-20 -50 L22 -50 L26 -32 L46 -30 L46 -12 Z" fill="var(--tw-jeep)"/>` +
    `<path d="M-16 -46 L-6 -46 L-6 -34 L-24 -34 Z M0 -46 L18 -46 L20 -34 L0 -34 Z" fill="var(--tw-glass)"/>` +
    `<rect x="-46" y="-16" width="92" height="4" fill="rgb(0 0 0 / .25)"/>` +
    `<path d="M-14 -56 h30 v6 h-30 z" fill="var(--tw-jeep-rack)"/><path d="M-10 -62 h20 v6 h-20 z" fill="var(--tw-pack)"/>` +
    `<circle cx="-28" cy="-10" r="10" fill="#2b2b2b"/><circle cx="-28" cy="-10" r="4" fill="#9a9a9a"/>` +
    `<circle cx="28" cy="-10" r="10" fill="#2b2b2b"/><circle cx="28" cy="-10" r="4" fill="#9a9a9a"/>` +
    `</g>`
  );
}

/** A kani: the gateway with a little chorten on its roof that marks the way into a village. */
function kani(x) {
  const y = groundY(x);
  return (
    `<g transform="translate(${r(x)} ${r(y)})">` +
    `<rect x="-32" y="-70" width="12" height="70" fill="var(--chorten)"/><rect x="20" y="-70" width="12" height="70" fill="var(--chorten)"/>` +
    `<rect x="-36" y="-80" width="72" height="12" fill="var(--chorten-shade)"/>` +
    `<path d="M-40 -80 L0 -96 L40 -80 Z" fill="var(--tw-roof-red)"/>` +
    `</g>` +
    chorten(x, y - 95, 0.7)
  );
}

function house(x) {
  const y = groundY(x) - 10;
  return (
    `<g transform="translate(${r(x)} ${r(y)})">` +
    `<rect x="-46" y="-50" width="92" height="50" fill="var(--tw-wall)"/>` +
    `<rect x="-46" y="-24" width="92" height="24" fill="var(--tw-ochre)"/>` +
    `<rect x="-8" y="-34" width="16" height="34" fill="var(--tw-door)"/>` +
    `<rect x="-36" y="-44" width="14" height="12" fill="var(--tw-door)"/><rect x="22" y="-44" width="14" height="12" fill="var(--tw-door)"/>` +
    `<path d="M-56 -48 L0 -78 L56 -48 Z" fill="var(--tw-thatch)"/>` +
    `</g>`
  );
}

function maniWall(x0, x1) {
  const y = groundY((x0 + x1) / 2) - 3;
  let g = `<path d="M${x0} ${r(y)} L${x0} ${r(y - 18)} Q${x0} ${r(y - 24)} ${x0 + 8} ${r(y - 24)} L${x1 - 8} ${r(y - 24)} Q${x1} ${r(y - 24)} ${x1} ${r(y - 18)} L${x1} ${r(y)} Z" fill="var(--tw-mani)"/>`;
  for (let x = x0 + 8; x < x1 - 10; x += 14) g += `<rect x="${x}" y="${r(y - 21)}" width="10" height="8" rx="2" fill="var(--tw-mani-stone)"/>`;
  return g;
}

/** A painted rock at base camp, the kind every trekker poses beside. */
function campRock(x) {
  const y = groundY(x) + 2;
  return (
    boulder(x, y, 120, 70, 'var(--tw-rock-dark)') +
    `<text class="tw-rock-text" x="${x - 4}" y="${r(y - 40)}" text-anchor="middle">BASE CAMP</text>` +
    `<text class="tw-rock-text tw-rock-small" x="${x - 4}" y="${r(y - 22)}" text-anchor="middle">5,000 m</text>`
  );
}

function stoneSteps(x0, x1) {
  let d = '';
  for (let x = x0; x < x1; x += 16) {
    const y = groundY(x);
    d += `M${x} ${r(y + 1)} h11 `;
  }
  return `<path d="${d}" stroke="var(--tw-stone)" stroke-width="5" stroke-linecap="round"/>`;
}

// ------------------------------------------------------------------ the far range (2,400 wide)
function farLayer() {
  const Wf = LAYERS.far;
  const rand = prng(301);
  const far = ridge({
    rand,
    width: Wf,
    base: 340,
    amp: 46,
    rough: 0.6,
    samples: 260,
    peaks: [
      { c: 0.04, h: 120, w: 0.05, p: 1.3 },
      { c: 0.15, h: 160, w: 0.065, p: 1.35 },
      { c: 0.27, h: 120, w: 0.05 },
      { c: 0.39, h: 190, w: 0.07, p: 1.4 },
      { c: 0.52, h: 140, w: 0.055 },
      { c: 0.65, h: 175, w: 0.065, p: 1.35 },
      { c: 0.77, h: 150, w: 0.05 },
      { c: 0.92, h: 300, w: 0.1, p: 1.55 },
    ],
  });
  const snowline = ridge({ rand, width: Wf, base: 262, amp: 26, rough: 0.7, samples: 260 });
  const cap = far.map(([x, y], i) => [x, Math.max(y, Math.min(snowline[i][1], y + 80))]);
  const capPath = `M${pts(far)} L${pts([...cap].reverse())} Z`;
  let clouds = '';
  const cr = prng(77);
  for (let i = 0; i < 7; i++) {
    const cx = 120 + i * 330 + cr() * 120;
    const cy = 150 + cr() * 110;
    const s = 0.7 + cr() * 0.7;
    clouds += `<g class="tw-cloud" style="animation-delay:${r(-cr() * 40)}s"><ellipse cx="${r(cx)}" cy="${r(cy)}" rx="${r(70 * s)}" ry="${r(16 * s)}"/><ellipse cx="${r(cx - 26 * s)}" cy="${r(cy - 10 * s)}" rx="${r(34 * s)}" ry="${r(18 * s)}"/><ellipse cx="${r(cx + 20 * s)}" cy="${r(cy - 14 * s)}" rx="${r(40 * s)}" ry="${r(22 * s)}"/></g>`;
  }
  return (
    `<svg viewBox="0 0 ${Wf} ${H}" preserveAspectRatio="xMinYMax slice" focusable="false">` +
    `<defs><linearGradient id="tw-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0.25" stop-color="var(--tw-far-top)"/><stop offset="0.6" stop-color="var(--tw-far)"/></linearGradient>` +
    `<linearGradient id="tw-far-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="var(--tw-haze)" stop-opacity="0"/><stop offset="0.75" stop-color="var(--tw-haze)" stop-opacity="0.9"/></linearGradient></defs>` +
    `<g class="tw-clouds" fill="var(--tw-cloud)">${clouds}</g>` +
    `<path d="${toPath(far, H)}" fill="url(#tw-far)"/>` +
    `<path d="${capPath}" fill="var(--tw-snow)"/>` +
    `<path d="${toPath(far, H)}" fill="url(#tw-far-haze)"/>` +
    `</svg>`
  );
}

// ------------------------------------------------------------------ the hills (3,600 wide)
function midLayer() {
  const Wm = LAYERS.mid;
  const rand = prng(523);
  const rise = (list, by) => list.map(([x, y]) => [x, r(y - by * (x / Wm))]);
  const back = rise(ridge({ rand, width: Wm, base: 430, amp: 80, rough: 0.55, samples: 150, peaks: [{ c: 0.2, h: 50, w: 0.1 }, { c: 0.55, h: 70, w: 0.1 }, { c: 0.85, h: 80, w: 0.12 }] }), 80);
  const front = rise(ridge({ rand, width: Wm, base: 488, amp: 84, rough: 0.5, samples: 180, peaks: [{ c: 0.12, h: 40, w: 0.1 }, { c: 0.38, h: 60, w: 0.12 }, { c: 0.66, h: 70, w: 0.1 }, { c: 0.9, h: 60, w: 0.12 }] }), 95);
  const yAt = (list, x) => {
    const i = Math.min(list.length - 1, Math.max(1, Math.round((x / Wm) * (list.length - 1))));
    return list[i][1];
  };
  // rice terraces on the low hills, a forest further on, and a few villages
  let terraces = '';
  for (let k = 1; k <= 9; k++) terraces += `<path d="M${pts(front.filter(([x]) => x < 1150).map(([x, y]) => [x, y + k * 13]))}"/>`;
  let trees = '';
  const tr = prng(9);
  for (let i = 0; i < 70; i++) {
    const x = 1150 + tr() * 1050;
    const y = yAt(front, x) + 6 + tr() * 50;
    const s = 0.5 + tr() * 0.5;
    trees += `<path d="M${r(x)} ${r(y - 26 * s)} L${r(x - 8 * s)} ${r(y)} L${r(x + 8 * s)} ${r(y)} Z"/>`;
  }
  let homes = '';
  for (const x of [420, 470, 520, 900, 1680, 2480, 2530]) {
    const y = yAt(front, x) + 22;
    homes += `<rect x="${x - 7}" y="${r(y - 7)}" width="14" height="7" fill="var(--tw-wall)"/><path d="M${x - 9} ${r(y - 6)} L${x} ${r(y - 12)} L${x + 9} ${r(y - 6)} Z" fill="var(--tw-roof-blue)"/>`;
  }
  return (
    `<svg viewBox="0 0 ${Wm} ${H}" preserveAspectRatio="xMinYMax slice" focusable="false">` +
    `<defs><linearGradient id="tw-hills" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${Wm}" y2="0">` +
    `<stop offset="0" stop-color="var(--tw-hill-1)"/><stop offset="0.38" stop-color="var(--tw-hill-2)"/><stop offset="0.62" stop-color="var(--tw-hill-3)"/><stop offset="0.85" stop-color="var(--tw-hill-4)"/><stop offset="1" stop-color="var(--tw-hill-5)"/></linearGradient>` +
    `<clipPath id="tw-hill-clip"><path d="${toPath(front, H)}"/></clipPath></defs>` +
    `<path d="${toPath(back, H)}" fill="var(--tw-hill-back)"/>` +
    `<path d="${toPath(front, H)}" fill="url(#tw-hills)"/>` +
    `<g clip-path="url(#tw-hill-clip)" fill="none" stroke="var(--tw-terrace)" stroke-width="2.4">${terraces}</g>` +
    `<g fill="var(--tw-fir)" opacity="0.75">${trees}</g>` +
    homes +
    `</svg>`
  );
}

// ------------------------------------------------------------------ the trail (6,000 wide)
function mainLayer() {
  const W = WORLD.w;
  const rand = prng(1201);
  const left = surface(0, BRIDGE.x0);
  const right = surface(BRIDGE.x1, W);
  const terrain = [...left, ...LEFT_BANK, [2350, 572], [2650, 572], ...RIGHT_BANK, ...right];
  const gorge = [[BRIDGE.x0 - 30, groundY(BRIDGE.x0 - 30)], [BRIDGE.x0, 414], ...LEFT_BANK, [2350, 572], [2650, 572], ...RIGHT_BANK, [BRIDGE.x1, 404], [BRIDGE.x1 + 30, groundY(BRIDGE.x1 + 30)]];

  // a distant range, shown only in the still version (the moving one has its own far layer)
  const br = prng(88);
  const backdrop = ridge({ rand: br, width: W, base: 340, amp: 40, rough: 0.6, samples: 400, peaks: Array.from({ length: 19 }, (_, i) => ({ c: 0.03 + i * 0.053 + br() * 0.02, h: 90 + br() * 110, w: 0.022 + br() * 0.012, p: 1.35 })) });
  const bline = ridge({ rand: br, width: W, base: 268, amp: 24, rough: 0.7, samples: 400 });
  const bsnow = backdrop.map(([x, y], i) => [x, Math.max(y, Math.min(bline[i][1], y + 60))]);

  let g = '';
  g += `<defs>`;
  g += `<linearGradient id="tw-ground" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="var(--tw-g-low)"/><stop offset="0.17" stop-color="var(--tw-g-low)"/><stop offset="0.24" stop-color="var(--tw-g-forest)"/><stop offset="0.35" stop-color="var(--tw-g-forest)"/><stop offset="0.5" stop-color="var(--tw-g-village)"/><stop offset="0.66" stop-color="var(--tw-g-village)"/><stop offset="0.74" stop-color="var(--tw-g-alpine)"/><stop offset="0.83" stop-color="var(--tw-g-alpine)"/><stop offset="0.88" stop-color="var(--tw-g-moraine)"/></linearGradient>`;
  g += `<linearGradient id="tw-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.16"/></linearGradient>`;
  g += `<linearGradient id="tw-depth" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="var(--tw-depth-1)"/><stop offset="0.95" stop-color="var(--tw-depth-2)"/></linearGradient>`;
  g += `<pattern id="tw-mesh" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0 L8 8 M8 0 L0 8" stroke="var(--tw-steel)" stroke-width="0.7"/></pattern>`;
  g += `</defs>`;

  g += `<g class="tw-backdrop"><path d="${toPath(backdrop, H)}" fill="var(--tw-far)"/><path d="M${pts(backdrop)} L${pts([...bsnow].reverse())} Z" fill="var(--tw-snow)"/></g>`;

  // behind the trail: trees, houses, lodges
  g += house(250) + banana(170, groundY(170) - 6) + banana(345, groundY(345) - 8) + bush(120, groundY(120) - 4, 1.2) + bush(390, groundY(390) - 6, 1);
  g += kani(700);
  for (const [x, s] of [[1150, 1.2], [1240, 1], [1335, 1.35], [1430, 1.05], [1560, 1.3], [1650, 0.95], [1730, 1.15], [1950, 1.25], [2040, 1]]) g += tree(x, groundY(x) - 3, s, rand);
  for (const x of [1490, 1900, 2100]) g += bush(x, groundY(x) - 2, 1.1, 'var(--tw-leaf-1)');
  for (const [x, s] of [[2900, 1], [2960, 0.8], [3900, 1.1], [3950, 0.85]]) g += fir(x, groundY(x) - 4, s);
  g += lodge(3030, 120, 66, 'var(--tw-roof-blue)', { chimney: true });
  g += lodge(3230, 150, 80, 'var(--tw-roof-green)');
  g += lodge(3440, 130, 70, 'var(--tw-roof-red)', { chimney: true });
  g += lodge(SIGN_LODGE.x, SIGN_LODGE.w, SIGN_LODGE.h, 'var(--tw-roof-blue)', { chimney: true, floors: 2 });
  g += maniWall(3990, 4100);
  g += chorten(4170, groundY(4170) - 2, 1.7);
  g += flagString([4170, groundY(4170) - 76], [4290, groundY(4290) - 8], { sag: 14, count: 9, size: 8 });
  // stone walls of a yak pasture
  for (const x of [4330, 4372, 4414]) g += `<rect x="${x}" y="${r(groundY(x) - 14)}" width="40" height="12" rx="3" fill="var(--tw-mani)"/>`;
  g += yak(4300, groundY(4300) - 2, { graze: true });
  g += yak(4480, groundY(4480) - 3, { face: -1 });
  g += yak(4590, groundY(4590) - 2, { graze: true, face: -1 });
  // prayer flags on a knoll, then the moraine
  const knoll = groundY(4900);
  g += `<path d="M4898 ${r(knoll)} v-120" stroke="var(--tw-bark)" stroke-width="4"/>`;
  g += flagString([4898, knoll - 118], [4790, groundY(4790) - 4], { sag: 10, count: 9, size: 9 });
  g += flagString([4898, knoll - 118], [5010, groundY(5010) - 4], { sag: 10, count: 9, size: 9, start: 2 });
  for (const [x, w, h] of [[4980, 50, 22], [5120, 34, 16], [5560, 70, 30], [5700, 46, 20], [5860, 80, 34]]) g += boulder(x, groundY(x) + 2, w, h);
  // the glacier beyond base camp: broken ice, lit on one side
  const gr = prng(512);
  let ice = '';
  let shade = '';
  for (let x = 5600; x < W; ) {
    const w = 46 + gr() * 60;
    const y = groundY(x + w / 2) - 4;
    const h = 22 + gr() * 46;
    const peak = x + w * (0.3 + gr() * 0.4);
    ice += `<path d="M${r(x)} ${r(y)} L${r(x + w * 0.12)} ${r(y - h * 0.7)} L${r(peak)} ${r(y - h)} L${r(x + w * 0.86)} ${r(y - h * 0.62)} L${r(x + w)} ${r(y)} Z"/>`;
    shade += `<path d="M${r(peak)} ${r(y - h)} L${r(x + w * 0.86)} ${r(y - h * 0.62)} L${r(x + w)} ${r(y)} L${r(peak + 4)} ${r(y)} Z"/>`;
    x += w * (0.7 + gr() * 0.25);
  }
  g += `<g fill="var(--tw-ice)">${ice}</g><g fill="var(--tw-ice-shade)">${shade}</g>`;

  // the far wall of the gorge, deep in shadow, seen between the banks
  g += `<path d="M${BRIDGE.x0} 412 L${BRIDGE.x1} 402 L${BRIDGE.x1} 600 L${BRIDGE.x0} 600 Z" fill="url(#tw-depth)"/>`;
  let deep = '';
  for (let i = 0; i < 16; i++) {
    const x = 2200 + gr() * 600;
    const y = 440 + gr() * 100;
    const k = 0.5 + gr() * 0.5;
    deep += `<path d="M${r(x)} ${r(y - 30 * k)} L${r(x - 9 * k)} ${r(y)} L${r(x + 9 * k)} ${r(y)} Z"/>`;
  }
  g += `<g fill="var(--tw-depth-tree)">${deep}</g>`;

  // the ground itself, the gorge and the river
  g += `<path d="${area(terrain)}" fill="url(#tw-ground)"/>`;
  g += `<path d="${area(terrain)}" fill="url(#tw-soil)"/>`;
  g += `<path d="${area(gorge)}" fill="var(--tw-rock)"/>`;
  g += `<path d="M${pts(LEFT_BANK)} M${pts(RIGHT_BANK)}" stroke="var(--tw-rock-dark)" stroke-width="3" fill="none"/>`;
  g += `<path d="M2335 600 L2348 568 L2652 568 L2665 600 Z" fill="var(--tw-river)"/>`;
  g += `<path class="tw-river-flow" d="M2360 576 h90 M2480 582 h120 M2380 590 h70 M2500 594 h110" stroke="var(--tw-river-hi)" stroke-width="3" stroke-linecap="round"/>`;
  for (const [x, w] of [[2400, 26], [2560, 34], [2620, 20]]) g += boulder(x, 574, w, w * 0.45, 'var(--tw-rock-dark)');

  // the ground below the trail: grass tufts lower down, stones on the moraine
  let tufts = '';
  let stones = '';
  for (let i = 0; i < 170; i++) {
    const x = rand() * W;
    if (x > BRIDGE.x0 - 40 && x < BRIDGE.x1 + 40) continue;
    const top = groundY(x) + 26;
    const y = top + rand() * Math.max(0, 548 - top);
    if (x < 4850) tufts += `M${r(x - 4)} ${r(y)} l-2 -7 M${r(x)} ${r(y)} l0 -9 M${r(x + 4)} ${r(y)} l2 -7 `;
    else stones += `<ellipse cx="${r(x)}" cy="${r(y)}" rx="${r(4 + rand() * 9)}" ry="${r(2.5 + rand() * 4)}"/>`;
  }
  g += `<path d="${tufts}" stroke="var(--tw-tuft)" stroke-width="2" stroke-linecap="round"/><g fill="var(--tw-pebble)">${stones}</g>`;

  // the trail: a jeep road to the trailhead, then a footpath; stone steps through the forest
  g += `<path d="M${pts(surface(0, 640))}" stroke="var(--tw-road)" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  g += `<path d="M${pts(surface(620, BRIDGE.x0))} M${pts(right)}" stroke="var(--tw-trail)" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  g += stoneSteps(1120, 2140);
  g += stoneSteps(4980, 5600);
  g += jeep(520);

  // the suspension bridge
  const deck = [];
  for (let x = BRIDGE.x0; x <= BRIDGE.x1; x += 10) deck.push([x, groundY(x)]);
  const rail = deck.map(([x, y]) => [x, Math.min(y - 22, cableY(x))]);
  let hangers = '';
  for (let x = BRIDGE.x0 + 20; x < BRIDGE.x1; x += 20) hangers += `M${x} ${r(cableY(x))} V${r(groundY(x))} `;
  g += `<path d="M${pts(rail)} L${pts([...deck].reverse())} Z" fill="url(#tw-mesh)"/>`;
  g += `<path d="${hangers}" stroke="var(--tw-steel)" stroke-width="1.2"/>`;
  g += `<path d="M${pts(rail)}" stroke="var(--tw-steel)" stroke-width="2" fill="none"/>`;
  g += `<path d="M${pts(deck)}" stroke="var(--tw-deck)" stroke-width="6" fill="none"/>`;
  g += `<path d="M${pts(deck)}" stroke="var(--tw-deck-hi)" stroke-width="4" stroke-dasharray="3 2" fill="none"/>`;
  for (const [x, y0] of [[BRIDGE.x0, 414], [BRIDGE.x1, 404]]) {
    const top = x === BRIDGE.x0 ? CABLE.a[1] : CABLE.b[1];
    g += `<rect x="${x - 8}" y="${top - 6}" width="16" height="${y0 - top + 6}" fill="var(--tw-tower)"/><rect x="${x - 11}" y="${top - 10}" width="22" height="6" fill="var(--tw-steel)"/><rect x="${x - 14}" y="${y0 - 2}" width="28" height="10" fill="var(--tw-wall-stone)"/>`;
  }
  g += `<path d="M${pts(Array.from({ length: 35 }, (_, i) => { const x = BRIDGE.x0 + (i * (BRIDGE.x1 - BRIDGE.x0)) / 34; return [x, cableY(x)]; }))}" stroke="var(--tw-steel)" stroke-width="2.4" fill="none"/>`;
  g += flagString(CABLE.a, CABLE.b, { sag: CABLE.sag, count: 30, size: 9 });

  // the base-camp rock and tents
  g += campRock(5080);
  const tents = [[5190, 54, 'var(--tw-tent-1)'], [5262, 46, 'var(--tw-tent-2)'], [5348, 58, 'var(--tw-tent-3)'], [5430, 48, 'var(--tw-tent-4)'], [5505, 52, 'var(--tw-tent-1)']];
  for (const [x, w, fill] of tents) g += tent(x, groundY(x) + 2, w, fill);

  return `<svg class="tw-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false">${g}</svg>`;
}

// ------------------------------------------------------------------ the foreground (7,200 wide)
function frontLayer() {
  const Wf = LAYERS.front;
  const rand = prng(64);
  const n = noise(rand, 4);
  const top = [];
  for (let x = 0, i = 0; x <= Wf; x += 9, i++) {
    // thin the grass where the gorge passes behind it
    const gap = x > 2700 && x < 3330 ? 14 : 0;
    const base = 600 - 16 - n(x / Wf, 0.6) * 34 + gap;
    top.push([x, base - (i % 2 ? 7 + rand() * 6 : 0)]);
  }
  let flowers = '';
  for (let i = 0; i < 90; i++) {
    const x = rand() * 2600;
    const y = 580 - rand() * 26;
    flowers += `<circle cx="${r(x)}" cy="${r(y)}" r="${r(2.6 + rand() * 2)}" fill="var(--tw-flower-${1 + (i % 3)})"/>`;
  }
  let stones = '';
  for (let i = 0; i < 26; i++) {
    const x = 5200 + rand() * 2000;
    const w = 20 + rand() * 50;
    stones += boulder(x, 602, w, w * 0.5, 'var(--tw-rock-dark)');
  }
  const ferns = [600, 1500, 2200, 3700, 4400].map((x) => `<path d="M${x} 600 C${x - 6} 560 ${x - 30} 540 ${x - 54} 538 M${x} 600 C${x + 4} 556 ${x + 26} 534 ${x + 52} 530 M${x} 600 C${x} 560 ${x - 4} 530 ${x + 4} 506" stroke="var(--tw-front-2)" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('');
  return (
    `<svg viewBox="0 0 ${Wf} ${H}" preserveAspectRatio="xMinYMax slice" focusable="false">` +
    `<defs><linearGradient id="tw-front" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${Wf}" y2="0"><stop offset="0" stop-color="var(--tw-front-1)"/><stop offset="0.55" stop-color="var(--tw-front-1)"/><stop offset="0.72" stop-color="var(--tw-front-3)"/><stop offset="0.85" stop-color="var(--tw-front-4)"/></linearGradient></defs>` +
    ferns +
    `<path d="${area(top)}" fill="url(#tw-front)"/>` +
    flowers +
    stones +
    `</svg>`
  );
}

// ------------------------------------------------------------------ the trekker
function walker() {
  return (
    `<svg viewBox="0 0 64 96" focusable="false">` +
    `<ellipse class="tw-shadow" cx="32" cy="94" rx="18" ry="2.6"/>` +
    `<g class="tw-body">` +
    `<g class="tw-limb tw-leg-b"><path d="M28 58 L26 78 L27 90" stroke="var(--tw-trousers-dark)" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M23 88 h11 a3 3 0 0 1 3 3 v2 h-14 z" fill="var(--tw-boot)"/></g>` +
    `<g class="tw-limb tw-arm-b"><path d="M30 34 L26 46 L28 54" stroke="var(--tw-jacket-dark)" stroke-width="5.5" stroke-linecap="round" fill="none"/><path d="M28 54 L20 94" stroke="var(--tw-pole)" stroke-width="1.8" stroke-linecap="round"/></g>` +
    `<path d="M14 30 C14 26 18 24 22 24 L28 24 L28 56 L18 56 C15 56 13 54 13 51 Z" fill="var(--tw-pack)"/>` +
    `<rect x="12" y="20" width="18" height="6" rx="3" fill="var(--tw-mat)"/>` +
    `<path d="M24 28 C24 25 27 23 31 23 L35 23 C39 23 41 26 41 30 L41 58 L24 58 Z" fill="var(--tw-jacket)"/>` +
    `<path d="M27 24 L29 40" stroke="var(--tw-pack-strap)" stroke-width="2.4"/>` +
    `<g class="tw-limb tw-leg-a"><path d="M34 58 L36 78 L35 90" stroke="var(--tw-trousers)" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M31 88 h11 a3 3 0 0 1 3 3 v2 h-14 z" fill="var(--tw-boot)"/></g>` +
    `<circle cx="34" cy="15" r="6.6" fill="var(--tw-skin)"/>` +
    `<path d="M22 11.5 C22 10 46 10 46 11.5 C46 13 22 13 22 11.5 Z" fill="var(--tw-hat)"/><path d="M28 11 C28 4 40 4 40 11 Z" fill="var(--tw-hat)"/><path d="M28.4 9.2 h11.2" stroke="var(--tw-hat-band)" stroke-width="1.6"/>` +
    `<g class="tw-limb tw-arm-a"><path d="M35 33 L40 45 L44 50" stroke="var(--tw-jacket)" stroke-width="5.5" stroke-linecap="round" fill="none"/><circle cx="44.5" cy="50.5" r="2.2" fill="var(--tw-skin)"/><path d="M44 50 L52 94" stroke="var(--tw-pole)" stroke-width="1.8" stroke-linecap="round"/></g>` +
    `</g>` +
    `</svg>`
  );
}

// ------------------------------------------------------------------ banners
// Each kind is a box in banner units: its rigging (poles, ropes, a post) is drawn to the box and
// the painted face sits inside it. `hang` says what it hangs from.
const KIND = {
  pole: { w: 260, h: 206, hang: 'ground' },
  post: { w: 170, h: 180, hang: 'ground' },
  bridge: { w: 210, h: 100, hang: 'deck' },
  sign: { w: 184, h: 96, hang: 'eave' },
  flag: { w: 240, h: 196, hang: 'ground' },
};

function anchorY(slot) {
  const { hang } = KIND[slot.kind];
  if (hang === 'eave') return lodgeBase(SIGN_LODGE.x) - SIGN_LODGE.h + 1;
  if (hang === 'deck') return groundY(slot.x) + 3;
  return groundY(slot.x) + 4;
}

function rig(kind) {
  const { w, h } = KIND[kind];
  const rope = 'stroke="var(--tw-rope)" stroke-width="2" fill="none" stroke-linecap="round"';
  let s = '';
  if (kind === 'pole') {
    for (const x of [8, w - 16]) {
      s += `<path d="M${x} ${h} L${x} 8 L${x + 8} 4 L${x + 8} ${h} Z" fill="var(--tw-bamboo)"/>`;
      let nodes = '';
      for (let y = 34; y < h; y += 32) nodes += `M${x} ${y} h8 `;
      s += `<path d="${nodes}" stroke="var(--tw-bamboo-node)" stroke-width="2"/>`;
    }
    s += `<path d="M16 6 L40 12 L16 18 Z" fill="var(--flag-yellow)"/><path d="M${w - 16} 6 L${w - 40} 12 L${w - 16} 18 Z" fill="var(--flag-red)"/>`;
    s += `<path d="M14 22 L22 26 M14 118 L22 116 M${w - 14} 22 L${w - 22} 26 M${w - 14} 118 L${w - 22} 116" ${rope}/>`;
  } else if (kind === 'post') {
    s += `<path d="M80 ${h} L80 6 L90 2 L90 ${h} Z" fill="var(--tw-wood)"/>`;
    s += `<path d="M44 104 L132 104 L132 132 L44 132 L32 118 Z" fill="var(--tw-board)"/><path d="M44 104 L132 104 L132 132 L44 132 L32 118 Z" fill="none" stroke="var(--tw-wood)" stroke-width="2"/>`;
    s += `<circle cx="85" cy="40" r="2" fill="var(--tw-rope)"/><circle cx="85" cy="118" r="2" fill="var(--tw-rope)"/>`;
  } else if (kind === 'bridge') {
    s += `<path d="M18 0 L18 16 M${w - 18} 0 L${w - 18} 16" ${rope}/>`;
  } else if (kind === 'sign') {
    s += `<path d="M30 0 L30 16 M${w - 30} 0 L${w - 30} 16" stroke="var(--tw-steel)" stroke-width="2.4" stroke-dasharray="3 2"/>`;
  } else if (kind === 'flag') {
    for (const x of [6, w - 10]) s += `<path d="M${x} ${h} L${x} 2 L${x + 4} 0 L${x + 4} ${h} Z" fill="var(--tw-wood)"/>`;
    s += `<path d="M8 8 Q${w / 2} 44 ${w - 8} 8" ${rope}/>`;
    const colours = ['blue', 'white', 'red', 'green', 'yellow'];
    for (let i = 0; i < 16; i++) {
      const t = (i + 0.5) / 16;
      const x = 8 + (w - 16) * t;
      if (x > 50 && x < w - 50) continue; // the face hangs here
      const y = 8 + 72 * t * (1 - t);
      s += `<rect x="${r(x - 4)}" y="${r(y)}" width="8" height="10" fill="var(--flag-${colours[i % 5]})"/>`;
    }
    s += `<path d="M62 21 L62 36 M${w - 62} 21 L${w - 62} 36" ${rope}/>`;
  }
  return `<svg class="tw-rig" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${s}</svg>`;
}

const face = (tag, ad) => html`<span class="tw-face"><span class="tw-tag">${tag}</span><strong class="tw-head">${ad.headline}</strong>${ad.text ? html`<span class="tw-text">${ad.text}</span>` : ''}<span class="tw-cta">${ad.cta}${icon('arrow-right', { size: 14 })}</span></span>`;

function banners(ctx, slot, today) {
  const style = `--x:${slot.x};--y:${r(anchorY(slot))}`;
  const open = OPEN_SLOT[slot.id];
  const ad = slot.ad;
  const state = adState(ad, today);
  const out = [];
  // a paid banner, shown or hidden by its dates (trailwalk.js re-checks them in the browser)
  if (state === 'running' || state === 'upcoming') {
    out.push(html`<a class="tw-ad tw-ad-${slot.kind} tw-theme-${ad.theme || open.theme}" href="${ad.url}" target="_blank" rel="sponsored noopener" style="${style}" data-ad="${slot.id}" data-advertiser="${ad.advertiser}" data-from="${ad.from || ''}" data-until="${ad.until || ''}"${state === 'upcoming' ? raw(' hidden') : ''}>${raw(rig(slot.kind))}${face('Ad', ad)}<span class="sr-only"> (advertisement from ${ad.advertiser}, opens in a new tab)</span></a>`);
  }
  // the open slot: an honest "this space is for sale"
  out.push(html`<a class="tw-ad tw-ad-${slot.kind} tw-theme-${open.theme} is-open" href="${ctx.u('partners/?role=other&about=ads')}#advertise" style="${style}" data-ad-open="${slot.id}"${state === 'running' ? raw(' hidden') : ''}>${raw(rig(slot.kind))}${face('Ad space', open)}</a>`);
  return out;
}

// ------------------------------------------------------------------ the section
export function trailWalk(ctx) {
  const { u, content } = ctx;
  const today = ctx.today || new Date().toISOString().slice(0, 10);
  const slots = SLOTS.map((s) => ({ ...s, ad: content.ads?.slots?.[s.id] || null }));
  return html`
<section class="tw" aria-labelledby="tw-title" data-trailwalk>
  <div class="tw-track">
  <div class="tw-pin">
    <header class="tw-intro">
      <p class="eyebrow">The trail walk</p>
      <h2 id="tw-title">Walk a trek before you book one</h2>
      <p class="tw-lead">Ten days on a teahouse trail, from the end of the road to base camp, with what you would see and need to know on the way.</p>
      <p class="tw-hint" aria-hidden="true"><span class="tw-hint-live">${icon('mouse', { size: 18 })}Scroll down, and the trekker walks</span><span class="tw-hint-still">${icon('arrow-right', { size: 18 })}Scroll the picture sideways to walk it</span></p>
    </header>
    <div class="tw-stage" data-tw-stage>
      <div class="tw-sky" aria-hidden="true"><span class="tw-dawn"></span><span class="tw-gold"></span><span class="tw-sun"></span></div>
      <div class="tw-layer tw-far" data-tw-layer aria-hidden="true">${raw(farLayer())}</div>
      <div class="tw-layer tw-mid" data-tw-layer aria-hidden="true">${raw(midLayer())}</div>
      <div class="tw-meter">
        <p class="tw-meter-read" aria-hidden="true"><span data-tw-day>Day 1</span><span data-tw-alt>${metres(STOPS[0].alt)}</span></p>
        <div class="tw-meter-bar" aria-hidden="true"><span class="tw-meter-fill" data-tw-fill></span>${STOPS.map(() => html`<i data-tw-dot></i>`)}</div>
        <a class="tw-skip" href="#after-trail">Skip the walk${icon('arrow-down', { size: 16 })}</a>
      </div>
      <div class="tw-layer tw-world" data-tw-layer>
        ${raw(mainLayer())}
        ${slots.map((s) => banners(ctx, s, today))}
      </div>
      <div class="tw-walker" aria-hidden="true" data-tw-walker>${raw(walker())}</div>
      <div class="tw-layer tw-front" data-tw-layer aria-hidden="true">${raw(frontLayer())}</div>
    </div>
    <ol class="tw-stops">
      ${STOPS.map(
        (s, i) => html`<li class="tw-stop${s.cta ? ' tw-stop-end' : ''}" data-tw-stop="${i}">
        <p class="tw-stop-meta">Day ${s.day} · ${metres(s.alt)}</p>
        <h3>${s.title}</h3>
        <p>${s.text}</p>
        ${s.cta
          ? html`<p class="tw-stop-actions"><a class="btn" href="${u('plan/')}">Find the treks that fit you${icon('arrow-right', { size: 18 })}</a><a class="btn btn-secondary" href="${u('treks/')}">See all ${content.treks.length} treks</a></p>`
          : html`<a class="link-arrow small" href="${u(s.link[0])}">${s.link[1]}${icon('arrow-right', { size: 16 })}</a>`}
      </li>`,
      )}
    </ol>
  </div>
  <div class="tw-run"></div>
  </div>
  <p class="tw-note wrap">${icon('info', { size: 16 })}<span>Banners along the trail are advertisements and are marked “Ad”. Advertisers never change which treks we suggest. <a href="${u('partners/?role=other&about=ads')}#advertise">Advertise on the trail</a></span></p>
</section>`;
}
