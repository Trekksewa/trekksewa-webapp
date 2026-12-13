// The kit marketplace on the home page, just after the trail walk: a trekker couple, drawn in
// the same flat code-drawn style as the trail walker, who get dressed for the trail as you scroll
// down past the section. Each item is one of the categories already described in content/gear.json
// (so the advice stays single-sourced); this just gives it a body and a place.
//
// The figure is a bare paper-doll silhouette with every item — even the base layer and boots —
// drawn as an additive layer on top of it. Without JavaScript, with less motion asked for, or on a
// short screen, both trekkers are simply shown already dressed and the ten items are a plain grid
// of cards below them. kitmarket.js pins the stage and brings each item in, one at a time, as the
// visitor scrolls down through the section — the same track/pin/run mechanics as the trail walk.

import { html, raw } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { sectionHead } from './partials.mjs';

/**
 * The capsule kit: ten wearable/carried items, each pinned to a gear.json category (so the price
 * and rent/buy advice on /gear/ stays the one place that gets updated) and a body slot used both
 * to draw the item on the trekkers and to decide which layer appears at which step of the scroll.
 */
export const KIT = [
  { id: 'base', slot: 'torso-base', gear: 'layers', icon: 'layers', name: 'Base layers', price: 'About $25–50 a set', note: 'A quick-dry layer worn against the skin on every day of the trek.' },
  { id: 'legs', slot: 'legs', gear: 'layers', icon: 'layers-2', name: 'Trekking trousers', price: 'About $30–60', note: 'Light and quick-dry, with a waterproof shell pair over the top for rain and wind.' },
  { id: 'down', slot: 'torso-outer', gear: 'down', icon: 'shirt', name: 'Down jacket', price: 'About $1–3 a day to rent', note: 'Expedition-weight, for evenings above 3,500 m where the dining room is warm and the bedroom is not.' },
  { id: 'hands', slot: 'hands', gear: 'layers', icon: 'hand', name: 'Gloves', price: 'From about $15 a pair', note: 'Liner gloves for most days, a warmer insulated pair for passes and cold mornings.' },
  { id: 'head', slot: 'head', gear: 'layers', icon: 'hard-hat', name: 'Sun hat & beanie', price: 'From about $10 each', note: 'A brimmed hat for UV by day, a warm beanie for camp once the sun drops.' },
  { id: 'eyes', slot: 'eyes', gear: 'layers', icon: 'glasses', name: 'Sunglasses', price: 'From about $15', note: 'Full UV protection is not optional above the snow line; glacier-rated lenses on the high passes.' },
  { id: 'boots', slot: 'feet', gear: 'boots', icon: 'footprints', name: 'Boots', price: 'About $130–290 to buy', note: 'Bring boots you have already broken in. New or rented boots are the commonest cause of a ruined trek.' },
  { id: 'traction', slot: 'traction', gear: 'traction', icon: 'snowflake', name: 'Microspikes', price: 'About $1–2 a day to rent', note: 'Strapped over the boot sole for icy passes and moraine, November to March.' },
  { id: 'packs', slot: 'back', gear: 'packs', icon: 'backpack', name: 'Backpack & duffel', price: 'Often lent by your agency', note: 'A well-fitted day pack for yourself; a soft duffel for the porter, not a framed pack.' },
  { id: 'poles', slot: 'hold', gear: 'poles', icon: 'move-vertical', name: 'Trekking poles', price: 'About $1–1.50 a day to rent', note: 'Cheap to rent and worth it on the long descents. Check the locks hold your full weight.' },
];

const SLOT_ORDER = ['legs', 'torso-base', 'torso-outer', 'back', 'hold', 'hands', 'head', 'eyes', 'feet', 'traction'];

/** A standing trekker, bare but for hair and a face, every item of kit an additive layer on top. */
function person({ sex, skin, lean = 0 }) {
  const cx = 100; // the figure's own centre line, in its 200×410 viewbox
  const sw = sex === 'f' ? 50 : 56; // shoulder width — the body under the clothes
  const hw = sex === 'f' ? 46 : 48; // hip width
  const aw = sw / 2 + 24; // hand x-offset from centre: well clear of any garment's shoulder

  const hair =
    sex === 'f'
      ? `<path d="M${cx - 33} 70 C${cx - 37} 38 ${cx - 14} 16 ${cx} 16 C${cx + 15} 16 ${cx + 39} 37 ${cx + 35} 72 C${cx + 43} 80 ${cx + 41} 106 ${cx + 29} 116 L${cx + 25} 82 C${cx + 9} 92 ${cx - 9} 92 ${cx - 25} 82 L${cx - 29} 118 C${cx - 41} 106 ${cx - 41} 80 ${cx - 33} 70 Z" fill="var(--mk-hair)"/>`
      : `<path d="M${cx - 31} 64 C${cx - 35} 33 ${cx - 13} 15 ${cx} 15 C${cx + 15} 15 ${cx + 36} 31 ${cx + 32} 62 C${cx + 32} 48 ${cx + 10} 39 ${cx} 39 C${cx - 10} 39 ${cx - 32} 48 ${cx - 31} 64 Z" fill="var(--mk-hair)"/>`;

  // ---- the bare figure: head, torso, arms, legs, hands and feet, all in skin tone. The arms
  // swing out to `aw` so a sliver of them always shows beside even the widest garment.
  const bare = `
    <ellipse class="mk-shadow" cx="${cx}" cy="400" rx="44" ry="7"/>
    <path d="M${cx - hw / 2} 226 L${cx - 16} 388 a8 8 0 0 0 8 10 h8 a6 6 0 0 0 6 -6 L${cx - 4} 226 Z" fill="${skin}"/>
    <path d="M${cx + hw / 2} 226 L${cx + 16} 388 a8 8 0 0 0 -8 10 h-8 a6 6 0 0 0 -6 -6 L${cx + 4} 226 Z" fill="${skin}"/>
    <path d="M${cx - sw / 2 + 4} 112 C${cx - aw + 6} 140 ${cx - aw} 190 ${cx - aw + 2} 224 a10 10 0 0 0 10 8 a10 10 0 0 0 10 -10 C${cx - sw / 2 + 10} 186 ${cx - sw / 2 + 12} 148 ${cx - sw / 2 + 16} 120 Z" fill="${skin}"/>
    <path d="M${cx + sw / 2 - 4} 112 C${cx + aw - 6} 140 ${cx + aw} 190 ${cx + aw - 2} 224 a10 10 0 0 1 -10 8 a10 10 0 0 1 -10 -10 C${cx + sw / 2 - 10} 186 ${cx + sw / 2 - 12} 148 ${cx + sw / 2 - 16} 120 Z" fill="${skin}"/>
    <path d="M${cx - sw / 2} 100 C${cx - hw / 2 - 4} 134 ${cx - hw / 2} 184 ${cx - hw / 2 + 2} 226 L${cx + hw / 2 - 2} 226 C${cx + hw / 2} 184 ${cx + hw / 2 + 4} 134 ${cx + sw / 2} 100 C${cx + sw / 2 - 10} 92 ${cx + 12} 86 ${cx} 86 C${cx - 12} 86 ${cx - sw / 2 + 10} 92 ${cx - sw / 2} 100 Z" fill="${skin}"/>
    ${hair}
    <circle cx="${cx}" cy="56" r="29" fill="${skin}"/>
    <path d="M${cx - 10} 60 a3 3 0 0 0 6 0 M${cx + 4} 60 a3 3 0 0 0 6 0" stroke="var(--mk-brow)" stroke-width="2" stroke-linecap="round" fill="none"/>
  `;

  // ---- what each kit item draws as a layer on top of the bare figure, keyed by body slot
  const layers = {
    legs: `<path d="M${cx - hw / 2 - 2} 224 L${cx - 18} 386 a7 7 0 0 0 7 9 h6 l5 -162 h8 l5 162 h6 a7 7 0 0 0 7 -9 L${cx + hw / 2 + 2} 224 Z" fill="var(--mk-trouser)"/><path d="M${cx - 6} 240 v140 M${cx + 6} 240 v140" stroke="var(--mk-trouser-dark)" stroke-width="1.5" opacity="0.5"/>`,
    'torso-base': `<path d="M${cx - sw / 2 + 10} 110 C${cx - hw / 2 - 2} 140 ${cx - hw / 2 + 2} 172 ${cx - hw / 2 + 4} 198 L${cx + hw / 2 - 4} 198 C${cx + hw / 2 - 2} 172 ${cx + hw / 2 + 2} 140 ${cx + sw / 2 - 10} 110 C${cx + sw / 2 - 18} 102 ${cx + 12} 96 ${cx} 96 C${cx - 12} 96 ${cx - sw / 2 + 18} 102 ${cx - sw / 2 + 10} 110 Z" fill="var(--mk-base)"/>
      <path d="M${cx - sw / 2 + 10} 110 C${cx - sw / 2 + 2} 118 ${cx - sw / 2 - 2} 126 ${cx - sw / 2 + 2} 134 M${cx + sw / 2 - 10} 110 C${cx + sw / 2 - 2} 118 ${cx + sw / 2 + 2} 126 ${cx + sw / 2 - 2} 134" fill="var(--mk-base)"/>`,
    'torso-outer': `<path d="M${cx - sw / 2 - 2} 112 C${cx - hw / 2 - 14} 146 ${cx - hw / 2 - 9} 192 ${cx - hw / 2 - 5} 227 L${cx + hw / 2 + 5} 227 C${cx + hw / 2 + 9} 192 ${cx + hw / 2 + 14} 146 ${cx + sw / 2 + 2} 112 C${cx + sw / 2 - 6} 102 ${cx + 15} 94 ${cx} 94 C${cx - 15} 94 ${cx - sw / 2 + 6} 102 ${cx - sw / 2 - 2} 112 Z" fill="var(--mk-jacket)"/>
      <path d="M${cx} 98 v126" stroke="var(--mk-jacket-dark)" stroke-width="2"/>
      <path d="M${cx - sw / 2 + 4} 130 h${sw - 8} M${cx - hw / 2 - 2} 170 h${hw + 4} M${cx - hw / 2 - 5} 204 h${hw + 10}" stroke="var(--mk-jacket-dark)" stroke-width="2" opacity="0.55"/>
      <path d="M${cx - sw / 2 - 1} 118 C${cx - aw + 7} 146 ${cx - aw + 1} 190 ${cx - aw + 3} 221 a8 8 0 0 0 8 6 a8 8 0 0 0 8 -8 C${cx - sw / 2 + 8} 186 ${cx - sw / 2 + 10} 150 ${cx - sw / 2 + 14} 124 Z" fill="var(--mk-jacket)"/>
      <path d="M${cx + sw / 2 + 1} 118 C${cx + aw - 7} 146 ${cx + aw - 1} 190 ${cx + aw - 3} 221 a8 8 0 0 1 -8 6 a8 8 0 0 1 -8 -8 C${cx + sw / 2 - 8} 186 ${cx + sw / 2 - 10} 150 ${cx + sw / 2 - 14} 124 Z" fill="var(--mk-jacket)"/>`,
    back: `<path d="M${cx - sw / 2 + 6} 128 L${cx - 9} 106 M${cx + sw / 2 - 6} 128 L${cx + 9} 106" stroke="var(--mk-pack-strap)" stroke-width="7" stroke-linecap="round"/>
      <path d="M${cx - sw / 2 - 14} 144 C${cx - sw / 2 - 27} 146 ${cx - sw / 2 - 31} 180 ${cx - sw / 2 - 22} 208 C${cx - sw / 2 - 16} 221 ${cx - sw / 2 - 2} 222 ${cx - sw / 2 + 2} 215 L${cx - sw / 2} 144 Z" fill="var(--mk-pack)"/>
      <path d="M${cx + sw / 2 + 14} 144 C${cx + sw / 2 + 27} 146 ${cx + sw / 2 + 31} 180 ${cx + sw / 2 + 22} 208 C${cx + sw / 2 + 16} 221 ${cx + sw / 2 + 2} 222 ${cx + sw / 2 - 2} 215 L${cx + sw / 2} 144 Z" fill="var(--mk-pack)"/>
      <rect x="${cx - sw / 2 - 19}" y="182" width="9" height="15" rx="3" fill="var(--mk-bottle)"/>`,
    hold: `<path d="M${cx - aw + 1} 230 L${cx - aw - 16} 398" stroke="var(--mk-pole)" stroke-width="3" stroke-linecap="round"/><path d="M${cx + aw - 1} 230 L${cx + aw + 16} 398" stroke="var(--mk-pole)" stroke-width="3" stroke-linecap="round"/>`,
    hands: `<circle cx="${cx - aw}" cy="230" r="11" fill="var(--mk-glove)"/><circle cx="${cx + aw}" cy="230" r="11" fill="var(--mk-glove)"/>`,
    head: `<path d="M${cx - 29} 44 C${cx - 31} 20 ${cx - 13} 6 ${cx} 6 C${cx + 13} 6 ${cx + 31} 20 ${cx + 29} 44 C${cx + 19} 36 ${cx - 19} 36 ${cx - 29} 44 Z" fill="var(--mk-hat)"/><path d="M${cx - 29} 42 C${cx - 15} 34 ${cx + 15} 34 ${cx + 29} 42" stroke="var(--mk-hat-band)" stroke-width="3" fill="none"/>`,
    eyes: `<rect x="${cx - 19}" y="52" width="38" height="11" rx="5.5" fill="var(--mk-glass)"/><path d="M${cx - 21} 56 h-6 M${cx + 21} 56 h6" stroke="var(--mk-glass)" stroke-width="2.4" stroke-linecap="round"/>`,
    feet: `<path d="M${cx - 25} 384 h19 a8 8 0 0 1 8 8 v8 h-32 a4 4 0 0 1 -4 -4 Z" fill="var(--mk-boot)"/><path d="M${cx + 6} 384 h19 l8 8 v8 h-32 a4 4 0 0 1 -4 -4 Z" fill="var(--mk-boot)"/><path d="M${cx - 25} 390 h28 M${cx + 6} 390 h28" stroke="var(--mk-boot-dark)" stroke-width="2"/>`,
    traction: `<path d="M${cx - 24} 401 l4 -3 4 3 4 -3 4 3 4 -3" stroke="var(--mk-spike)" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M${cx + 4} 401 l4 -3 4 3 4 -3 4 3 4 -3" stroke="var(--mk-spike)" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  };

  const overlays = SLOT_ORDER.map((slot) => html`<g class="mk-slot" data-slot="${slot}">${raw(layers[slot])}</g>`).join('');

  return html`<svg class="mk-figure" viewBox="0 0 200 410" style="${lean ? `--lean:${lean}` : ''}" aria-hidden="true" focusable="false">${raw(bare)}${raw(overlays)}</svg>`;
}

export function kitMarket(ctx) {
  const { u, content } = ctx;
  const gear = content.gear?.categories || [];
  const modeOf = (id) => gear.find((c) => c.id === id)?.mode || 'either';
  const MODE = { rent: 'badge-ok', buy: 'badge-info', bring: 'badge-watch', either: 'badge-ok' };

  return html`
<section class="mk" aria-labelledby="mk-title" data-kitmarket>
  <header class="mk-intro wrap">
    ${sectionHead({
      eyebrow: 'The kit marketplace',
      title: html`<span id="mk-title">Everything on their backs, before they leave Kathmandu</span>`,
      text: 'A capsule kit for a teahouse trek. Shop every piece below, or read the full rent-or-buy guide.',
      action: html`<div class="cluster" style="--gap:1rem"><a class="btn" href="${u('shop/')}">${icon('shopping-bag', { size: 18 })}Shop the kit</a><a class="link-arrow" href="${u('gear/')}">Full gear guide${icon('arrow-right', { size: 18 })}</a></div>`,
    })}
    <p class="mk-hint" aria-hidden="true"><span class="mk-hint-live">${icon('mouse', { size: 18 })}Keep scrolling, and the kit goes on</span><span class="mk-hint-still">${icon('info', { size: 18 })}Every piece of the kit is below</span></p>
  </header>
  <div class="mk-track" data-mk-track>
    <div class="mk-pin" data-mk-pin>
      <div class="mk-stage" data-mk-stage>
        <div class="mk-cast" aria-hidden="true">
          <div class="mk-char mk-char-f">${person({ sex: 'f', skin: 'var(--mk-skin-2)', lean: -1 })}</div>
          <div class="mk-char mk-char-m">${person({ sex: 'm', skin: 'var(--mk-skin-1)', lean: 1 })}</div>
        </div>
        <div class="mk-meter">
          <p class="mk-meter-read" aria-hidden="true"><span data-mk-count>1</span><span>of ${KIT.length}</span></p>
          <div class="mk-meter-bar" aria-hidden="true"><span class="mk-meter-fill" data-mk-fill></span>${KIT.map(() => html`<i data-mk-dot></i>`)}</div>
          <a class="mk-skip" href="#after-trail">Skip the kit${icon('arrow-down', { size: 16 })}</a>
        </div>
      </div>
      <ol class="mk-stops">
        ${KIT.map(
          (item, i) => html`<li class="mk-stop" data-mk-stop="${i}" data-mk-item="${item.slot}">
            <span class="mk-stop-icon">${icon(item.icon, { size: 22 })}</span>
            <h3>${item.name}</h3>
            <span class="badge ${MODE[modeOf(item.gear)]}">${item.price}</span>
            <p>${item.note}</p>
            <a class="link-arrow small" href="${u(`shop/#shop-${item.gear}`)}">Shop this piece${icon('arrow-right', { size: 16 })}</a>
          </li>`,
        )}
      </ol>
    </div>
    <div class="mk-run" data-mk-run style="${`--mk-steps:${KIT.length}`}"></div>
  </div>
</section>`;
}
