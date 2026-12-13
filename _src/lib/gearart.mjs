// Small flat illustrations for the gear shop (templates/shop.mjs), one per gear.json category,
// drawn in the same flat, code-drawn style as the trail-walk and kit-marketplace characters: a
// few solid shapes and a darker shade of the same colour for folds and seams, no photographs.
// Each one is tinted with one of the site's existing .hue-* classes (styles/tokens.css), so the
// same three custom properties — --hue, --hue-ink, --hue-tint — already carry their own light and
// dark values (styles/dark.css) the way every other hue-tagged card on the site does.

const HUE = {
  layers: 'plum',
  down: 'marigold',
  boots: 'ochre',
  traction: 'teal',
  packs: 'forest',
  sleep: 'indigo',
  poles: 'slate',
  light: 'ochre',
  water: 'glacier',
  safety: 'rhodo',
  maps: 'forest',
};

const TILE = `<rect x="4" y="4" width="112" height="112" rx="26" fill="var(--hue-tint)"/>`;

const ART = {
  // a folded short-sleeve tee: the base and mid layers worn under everything else
  layers: `
    <path d="M40 34 L24 44 L35 60 L41 54 L41 94 Q60 100 79 94 L79 54 L85 60 L96 44 L80 34 Q73 28 60 28 Q47 28 40 34 Z" fill="var(--hue)"/>
    <path d="M40 34 Q47 28 60 28 Q73 28 80 34" stroke="var(--hue-ink)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M41 60 v34 M79 60 v34" stroke="var(--hue-ink)" stroke-width="2" opacity="0.5"/>`,

  // a quilted, hooded down jacket
  down: `
    <path d="M38 32 L22 42 L33 60 L39 54 L37 96 Q60 103 83 96 L81 54 L87 60 L98 42 L82 32 Q74 26 60 26 Q46 26 38 32 Z" fill="var(--hue)"/>
    <path d="M38 32 Q46 26 60 26 Q74 26 82 32" stroke="var(--hue-ink)" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M60 36 v62" stroke="var(--hue-ink)" stroke-width="2.5"/>
    <path d="M44 48 Q60 52 76 48 M42 64 Q60 69 78 64 M41 80 Q60 85 79 80" stroke="var(--hue-ink)" stroke-width="2" fill="none" opacity="0.6"/>`,

  // a trekking boot, side profile, laced
  boots: `
    <path d="M30 88 h16 V54 q0 -8 8 -8 h8 q6 0 10 5 l10 11 q7 7 17 7 h5 q6 0 6 6 v6 q0 8 -8 8 h-52 q-6 0 -6 -6 Z" fill="var(--hue)"/>
    <path d="M46 54 v18 M54 52 v20 M62 52 v20" stroke="var(--hue-ink)" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M30 88 h62" stroke="var(--hue-ink)" stroke-width="4" stroke-linecap="round"/>`,

  // microspikes/crampons: a boot sole seen from below, studded with traction points
  traction: `
    <rect x="30" y="34" width="60" height="52" rx="26" fill="var(--hue)"/>
    <path d="M60 34 v52" stroke="var(--hue-ink)" stroke-width="2" opacity="0.5"/>
    <circle cx="45" cy="48" r="4" fill="var(--hue-ink)"/><circle cx="60" cy="44" r="4" fill="var(--hue-ink)"/><circle cx="75" cy="48" r="4" fill="var(--hue-ink)"/>
    <circle cx="42" cy="62" r="4" fill="var(--hue-ink)"/><circle cx="60" cy="62" r="4" fill="var(--hue-ink)"/><circle cx="78" cy="62" r="4" fill="var(--hue-ink)"/>
    <circle cx="45" cy="76" r="4" fill="var(--hue-ink)"/><circle cx="60" cy="78" r="4" fill="var(--hue-ink)"/><circle cx="75" cy="76" r="4" fill="var(--hue-ink)"/>`,

  // a daypack: rounded body, lid flap, two straps, a side bottle pocket
  packs: `
    <path d="M38 50 q-10 1 -11 16 q-1 16 8 22 q7 5 25 5 q18 0 25 -5 q9 -6 8 -22 q-1 -15 -11 -16 Z" fill="var(--hue)"/>
    <path d="M44 50 q0 -16 16 -16 q16 0 16 16 Z" fill="var(--hue-ink)" opacity="0.85"/>
    <path d="M46 36 q2 -8 14 -8 M74 36 q-2 -8 -14 -8" stroke="var(--hue-ink)" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="50" y="58" width="20" height="22" rx="5" fill="var(--hue-ink)" opacity="0.35"/>
    <rect x="30" y="58" width="9" height="20" rx="4" fill="var(--hue)" stroke="var(--hue-ink)" stroke-width="2"/>`,

  // a mummy sleeping bag, hood open, zip down the side
  sleep: `
    <path d="M60 22 a16 16 0 0 1 16 16 v8 q10 6 10 24 q0 22 -26 30 q-26 -8 -26 -30 q0 -18 10 -24 v-8 a16 16 0 0 1 16 -16 Z" fill="var(--hue)"/>
    <circle cx="60" cy="38" r="10" fill="var(--hue-ink)" opacity="0.5"/>
    <path d="M72 48 q8 8 8 22 q0 16 -14 24" stroke="var(--hue-ink)" stroke-width="2.5" fill="none" opacity="0.7"/>`,

  // two crossed trekking poles with grips and baskets
  poles: `
    <path d="M32 30 L84 94" stroke="var(--hue)" stroke-width="7" stroke-linecap="round"/>
    <path d="M88 30 L36 94" stroke="var(--hue)" stroke-width="7" stroke-linecap="round"/>
    <rect x="25" y="23" width="16" height="11" rx="5" fill="var(--hue-ink)" transform="rotate(38 33 28)"/>
    <rect x="79" y="23" width="16" height="11" rx="5" fill="var(--hue-ink)" transform="rotate(-38 87 28)"/>
    <circle cx="70" cy="76" r="7" fill="none" stroke="var(--hue-ink)" stroke-width="3"/>
    <circle cx="50" cy="76" r="7" fill="none" stroke="var(--hue-ink)" stroke-width="3"/>`,

  // a headlamp: elastic strap and a lensed lamp housing that glows in its own hue
  light: `
    <path d="M22 60 q38 -16 76 0" stroke="var(--ink-3)" stroke-width="7" fill="none" stroke-linecap="round" opacity="0.5"/>
    <rect x="40" y="42" width="40" height="30" rx="9" fill="var(--ink-2)"/>
    <circle cx="60" cy="57" r="11" fill="var(--hue)"/>
    <circle cx="60" cy="57" r="6" fill="var(--hue-tint)"/>`,

  // a water bottle, part full
  water: `
    <path d="M51 24 h18 v10 h4 q5 0 5 5 v49 q0 8 -8 8 H50 q-8 0 -8 -8 V39 q0 -5 5 -5 h4 Z" fill="var(--hue)"/>
    <path d="M46 62 h28 v22 q0 8 -8 8 H54 q-8 0 -8 -8 Z" fill="var(--hue-tint)"/>
    <rect x="49" y="30" width="22" height="7" rx="2" fill="var(--hue-ink)"/>`,

  // a first-aid kit: a pale box with a cross in the category's hue
  safety: `
    <rect x="28" y="38" width="64" height="48" rx="8" fill="var(--card)" stroke="var(--hue-ink)" stroke-width="2.5"/>
    <path d="M46 38 v-6 q0 -6 6 -6 h16 q6 0 6 6 v6" fill="none" stroke="var(--hue-ink)" stroke-width="4"/>
    <path d="M52 50 h16 v14 h14 v16 h-14 v14 h-16 v-14 H38 V64 h14 Z" fill="var(--hue)"/>`,

  // a folded trail map with a dashed route and a compass rose
  maps: `
    <path d="M30 32 L50 26 L70 32 L90 26 V88 L70 94 L50 88 L30 94 Z" fill="var(--card)" stroke="var(--hue-ink)" stroke-width="1.5"/>
    <path d="M50 26 v62 M70 32 v62" stroke="var(--hue-ink)" stroke-width="2" opacity="0.4"/>
    <path d="M38 76 q14 -18 22 -4 q8 14 20 -10" stroke="var(--hue)" stroke-width="2.5" fill="none" stroke-dasharray="1 6" stroke-linecap="round"/>
    <circle cx="60" cy="48" r="10" fill="none" stroke="var(--hue)" stroke-width="2.5"/>
    <path d="M60 41 v6 M60 49 v6 M53 48 h6 M61 48 h6" stroke="var(--hue)" stroke-width="2" stroke-linecap="round"/>`,
};

/** A small flat illustration for a gear.json category id, or null if there is none drawn yet. */
export function gearArt(category, { size = 96 } = {}) {
  const body = ART[category];
  if (!body) return null;
  const hue = HUE[category] || 'slate';
  return `<svg class="gear-art hue-${hue}" data-gear-art="${category}" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">${TILE}${body}</svg>`;
}
