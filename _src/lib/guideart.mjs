// Illustrated portraits for guide profiles. A guide's look is described in content/guides.json
// ("portrait": skin, hair, hairStyle, headwear, jacket, ...) and drawn here as one small SVG, so
// a profile has a friendly face before (or instead of) a photograph. Every id inside a portrait
// carries the guide's slug, so many portraits can share one page.

const SKIN = {
  light: ['#f2cfb0', '#e2b593'],
  medium: ['#d9a47c', '#c48a62'],
  tan: ['#c58c60', '#ab7148'],
  deep: ['#a26a43', '#875432'],
};

// Sky and ridge colours by the region hue the guide mostly works in.
const SCENE = {
  glacier: ['#bfe3f2', '#e9f6fb', '#8fb8cc', '#5f8aa1'],
  forest: ['#cde9d3', '#eef8f0', '#86b493', '#557f62'],
  ochre: ['#f4dfb6', '#fbf2df', '#cfa66a', '#9d743e'],
  rhodo: ['#f5d3dc', '#fcf0f3', '#c98a9c', '#91586a'],
  indigo: ['#d4d8f3', '#f1f2fb', '#959dd2', '#5f689f'],
  plum: ['#e6d3eb', '#f8f0fa', '#b48cbf', '#7d5788'],
  teal: ['#c8e9e8', '#eef8f8', '#7fb9b8', '#4c8584'],
  slate: ['#d5dfe5', '#f1f5f7', '#9aaeb9', '#677d89'],
  marigold: ['#f6dcb4', '#fdf3e3', '#d9a560', '#a2702f'],
};

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/** Hair drawn behind the head (long styles, buns, ponytails). */
function hairBack(style, color) {
  switch (style) {
    case 'long':
      return `<path d="M64 92C60 58 80 46 100 46s40 12 36 46l4 52c-10 10-70 10-80 0z" fill="${color}"/>`;
    case 'braid':
      return `<path d="M66 92C62 60 80 48 100 48s38 12 34 44l-4 20H70z" fill="${color}"/>` +
        [0, 1, 2, 3, 4].map((i) => `<ellipse cx="${131 + i * 1.2}" cy="${118 + i * 11}" rx="7" ry="7.5" fill="${i % 2 ? shade(color, 0.12) : color}"/>`).join('') +
        `<path d="M131 172l3 8M137 172l-2 8" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
    case 'bun':
      return `<circle cx="100" cy="50" r="14" fill="${color}"/><circle cx="100" cy="50" r="14" fill="none" stroke="${shade(color, 0.15)}" stroke-width="1.5" stroke-dasharray="4 5"/>`;
    case 'ponytail':
      return `<path d="M128 70c18 6 20 40 12 66-4-18-10-34-18-46z" fill="${color}"/>`;
    default:
      return '';
  }
}

/** Hair drawn over the top of the head. */
function hairFront(style, color, grey) {
  const g = grey ? `<path d="M69 96c-2-8-1-14 2-20M131 96c2-8 1-14-2-20" stroke="${grey}" stroke-width="5" stroke-linecap="round" fill="none"/>` : '';
  switch (style) {
    case 'short':
      return `<path d="M69 96C64 62 84 52 100 52c20 0 38 10 32 44-3-13-8-22-14-25-10 6-30 8-44 4-4 5-7 12-5 21z" fill="${color}"/>${g}`;
    case 'side':
      return `<path d="M69 98C62 60 84 50 102 51c20 1 36 14 29 46-2-10-6-18-11-22-16 2-34-2-44-10-4 8-6 20-7 33z" fill="${color}"/>${g}`;
    case 'cropped':
      return `<path d="M70 90c-2-26 14-36 30-36s32 10 30 36c-4-12-14-18-30-18s-26 6-30 18z" fill="${color}"/>${g}`;
    case 'long':
    case 'braid':
    case 'ponytail':
    case 'bun':
      return `<path d="M68 98C64 64 82 52 100 52s36 12 32 46c-4-14-10-24-18-28-6 8-22 10-30 8-6 4-12 12-16 20z" fill="${color}"/>`;
    default:
      return '';
  }
}

function headwear(kind, color, accent) {
  switch (kind) {
    case 'beanie':
      return `<path d="M66 84C64 54 82 44 100 44s36 10 34 40z" fill="${color}"/>` +
        `<path d="M74 58h52M70 68h60" stroke="${accent}" stroke-width="4" opacity=".8"/>` +
        `<rect x="63" y="76" width="74" height="14" rx="7" fill="${shade(color, -0.18)}"/>` +
        `<circle cx="100" cy="42" r="8" fill="${accent}"/>`;
    case 'cap':
      return `<path d="M68 80C68 54 84 46 100 46s32 8 32 34z" fill="${color}"/>` +
        `<path d="M64 80c22-8 52-8 76 2-2 6-8 8-14 7-20-5-40-5-58 0-4-2-5-5-4-9z" fill="${shade(color, -0.22)}"/>` +
        `<circle cx="100" cy="48" r="3" fill="${shade(color, -0.25)}"/>` +
        `<path d="M86 60h28" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
    case 'sunhat':
      return `<ellipse cx="100" cy="76" rx="50" ry="10" fill="${shade(color, -0.15)}"/>` +
        `<path d="M72 76c0-26 12-34 28-34s28 8 28 34z" fill="${color}"/>` +
        `<path d="M72 70h56" stroke="${accent}" stroke-width="5"/>`;
    case 'topi':
      // the Nepali dhaka topi: a tall, slanted cap in patterned cloth
      return `<path d="M72 78l4-28c16-6 34-6 50 2l2 26c-18-4-38-4-56 0z" fill="${color}"/>` +
        `<path d="M80 58l6 6 6-6 6 6 6-6 6 6 6-6 6 6M78 68l6 6 6-6 6 6 6-6 6 6 6-6 6 6 6-6" stroke="${accent}" stroke-width="2" fill="none" opacity=".9"/>`;
    default:
      return '';
  }
}

function jacket(kind, color, accent) {
  const dark = shade(color, -0.2);
  const base = `<path d="M24 200c4-30 22-46 52-52h48c30 6 48 22 52 52z" fill="${color}"/>`;
  switch (kind) {
    case 'down':
      return base +
        `<path d="M34 176c40-6 92-6 132 0M28 194c46-6 98-6 144 0M52 160c30-4 66-4 96 0" stroke="${dark}" stroke-width="2.5" fill="none" opacity=".55"/>` +
        `<path d="M100 150v50" stroke="${dark}" stroke-width="3"/>` +
        `<path d="M78 146l22 18 22-18-6-6H84z" fill="${dark}"/>`;
    case 'fleece':
      return base +
        `<path d="M84 146l16 26 16-26" fill="${accent}"/>` +
        `<path d="M100 172v28" stroke="${dark}" stroke-width="3"/>` +
        `<path d="M44 168l22 6M156 168l-22 6" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`;
    case 'shell':
      return base +
        `<path d="M76 146c4 10 14 18 24 18s20-8 24-18l-4-8H80z" fill="${dark}"/>` +
        `<path d="M100 164v36" stroke="${shade(color, 0.3)}" stroke-width="2.5"/>` +
        `<path d="M60 176h22M118 176h22" stroke="${shade(color, 0.3)}" stroke-width="2.5" stroke-linecap="round"/>` +
        `<rect x="128" y="182" width="18" height="10" rx="2" fill="${accent}"/>`;
    default:
      return base;
  }
}

/**
 * One portrait as an SVG string. `look` comes from content/guides.json; `hue` is the region hue
 * used for the background.
 */
export function guidePortrait(slug, look = {}, hue = 'slate', { label = '' } = {}) {
  const [skin, skinShade] = SKIN[look.skin] || SKIN.medium;
  const [skyTop, skyLow, ridgeFar, ridgeNear] = SCENE[hue] || SCENE.slate;
  const hair = look.hair || '#1f1a17';
  const id = `gp-${slug}`;
  const style = look.hairStyle || 'short';
  const covered = look.headwear && look.headwear !== 'none';
  const flags = ['#3a7bd5', '#f4f4f4', '#d6453d', '#3f9b55', '#f2c230'];

  const parts = [
    `<defs><linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyLow}"/></linearGradient>` +
      `<clipPath id="${id}-clip"><rect width="200" height="200" rx="0"/></clipPath></defs>`,
    `<g clip-path="url(#${id}-clip)">`,
    `<rect width="200" height="200" fill="url(#${id}-sky)"/>`,
    `<path d="M0 132l26-34 18 14 30-48 22 30 16-12 34 40 22-22 32 30v70H0z" fill="${ridgeFar}" opacity=".75"/>`,
    `<path d="M74 64l-9 13 6-2 4 5 5-8 6 3z" fill="#fff" opacity=".9"/>`,
    `<path d="M0 156l40-26 34 18 40-22 44 24 42-16v66H0z" fill="${ridgeNear}" opacity=".55"/>`,
  ];
  if (look.flags) {
    parts.push(`<path d="M0 34q50 22 100 10t100 6" stroke="#8a7a66" stroke-width="1" fill="none"/>`);
    for (let i = 0; i < 12; i += 1) {
      const x = 6 + i * 16.5;
      const y = 34 + Math.sin((i / 11) * Math.PI) * 10 - (i > 6 ? (i - 6) * 0.6 : 0);
      parts.push(`<path d="M${x} ${y.toFixed(1)}h11l-1 12h-10z" fill="${flags[i % 5]}" opacity=".9"/>`);
    }
  }
  parts.push(hairBack(style, hair));
  // neck and shoulders
  parts.push(`<path d="M86 118h28v34c-8 6-20 6-28 0z" fill="${skinShade}"/>`);
  parts.push(jacket(look.jacket || 'down', look.jacketColor || '#c0392b', look.accent || '#f2c230'));
  if (look.scarf) parts.push(`<path d="M80 142c12 10 28 10 40 0l4 10c-14 12-34 12-48 0z" fill="${look.scarf}"/>`);
  // head
  parts.push(`<circle cx="69" cy="98" r="7.5" fill="${skinShade}"/><circle cx="131" cy="98" r="7.5" fill="${skinShade}"/>`);
  if (look.earrings) parts.push(`<circle cx="69" cy="108" r="2.6" fill="#e2b13c"/><circle cx="131" cy="108" r="2.6" fill="#e2b13c"/>`);
  parts.push(`<ellipse cx="100" cy="92" rx="31" ry="37" fill="${skin}"/>`);
  parts.push(`<path d="M76 116c8 12 40 12 48 0-6 10-18 14-24 14s-18-4-24-14z" fill="${skinShade}" opacity=".5"/>`);
  if (!covered || style === 'long' || style === 'braid') parts.push(hairFront(style, hair, look.grey));
  else if (look.grey) parts.push(`<path d="M69 96c-2-6-1-10 1-14M131 96c2-6 1-10-1-14" stroke="${look.grey}" stroke-width="5" stroke-linecap="round" fill="none"/>`);
  // face
  parts.push(`<path d="M84 86q5-4 10 0M106 86q5-4 10 0" stroke="${shade(hair, 0.1)}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`);
  if (look.squint) parts.push(`<path d="M85 96q4 3 8 0M107 96q4 3 8 0" stroke="#2a1d16" stroke-width="2.6" stroke-linecap="round" fill="none"/>`);
  else parts.push(`<ellipse cx="89" cy="96" rx="3.2" ry="3.8" fill="#2a1d16"/><ellipse cx="111" cy="96" rx="3.2" ry="3.8" fill="#2a1d16"/><circle cx="90.2" cy="94.6" r="1" fill="#fff"/><circle cx="112.2" cy="94.6" r="1" fill="#fff"/>`);
  parts.push(`<path d="M100 99q-3 7 1 9" stroke="${skinShade}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`);
  parts.push(`<circle cx="83" cy="106" r="5" fill="#e8806c" opacity=".22"/><circle cx="117" cy="106" r="5" fill="#e8806c" opacity=".22"/>`);
  if (look.moustache) parts.push(`<path d="M90 112q10-6 20 0q-10 3-20 0z" fill="${look.grey || hair}"/>`);
  parts.push(look.grin ? `<path d="M89 114q11 11 22 0z" fill="#7a2e26"/><path d="M91 114.5h18" stroke="#fff" stroke-width="2.4"/>` : `<path d="M90 115q10 7 20 0" stroke="#7a2e26" stroke-width="2.6" stroke-linecap="round" fill="none"/>`);
  if (look.lines) parts.push(`<path d="M77 100q-3 3-2 7M123 100q3 3 2 7" stroke="${skinShade}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
  if (covered) parts.push(headwear(look.headwear, look.hatColor || '#2f6f8f', look.hatAccent || '#f2c230'));
  if (look.sunglasses) parts.push(`<g transform="translate(0 ${look.headwear === 'cap' ? -14 : -12})"><rect x="78" y="80" width="19" height="10" rx="5" fill="#1d2b33"/><rect x="103" y="80" width="19" height="10" rx="5" fill="#1d2b33"/><path d="M97 84h6" stroke="#1d2b33" stroke-width="2"/></g>`);
  parts.push('</g>');
  const a11y = label ? `role="img" aria-label="${label.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
  return `<svg class="guide-portrait" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" ${a11y} focusable="false">${parts.join('')}</svg>`;
}
