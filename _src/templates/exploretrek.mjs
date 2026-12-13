// "Explore in 3D": a trek's most famous place as a landscape you can fly around, by day and by
// night. Only Everest Base Camp has one for now. Everything on the 3D map is also written out
// below it, so the page still works without 3D, without JavaScript, and with a screen reader.

import { html, jsonScript } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { longDate, metres } from '../lib/format.mjs';

export const EXPLORE_PATH = 'explore/everest-base-camp/';
export const exploreFor = (content, slug) => (content.basecamp?.trek === slug && content.basecampMap ? EXPLORE_PATH : null);

const TIMES = [
  ['sunrise', 'Sunrise', 'sunrise'],
  ['day', 'Day', 'sun'],
  ['sunset', 'Sunset', 'sunset'],
  ['night', 'Night', 'moon-star'],
];

/** The 3D view's data file: the mapped ground, and the last legs of the trek. */
export function exploreData(content) {
  const trek = content.treks.find((t) => t.slug === content.basecamp?.trek);
  if (!trek || !content.basecampMap) return null;
  const { area, bounds, grid, buildings, paths, lakes, glaciers } = content.basecampMap;
  const near = ([lat, lon], [a, b]) => Math.hypot(lat - a, lon - b) < 0.004;
  const at = (slug) => {
    const p = content.placeMap.get(slug);
    return [p.lat, p.lon];
  };
  const leg = (from, to) => trek.trail.find((l) => near(l[0], at(from)) && near(l.at(-1), at(to)));
  // the order matters: the second is the one the yak train walks, the third goes up Kala Patthar
  const walk = [leg('lobuche', 'everest-base-camp'), leg('everest-base-camp', 'gorak-shep'), leg('gorak-shep', 'kala-patthar'), leg('thukla', 'lobuche')].filter(Boolean);
  return { map: { area, bounds, grid, buildings, paths, lakes, glaciers }, walk };
}

export function exploreTrekPage(ctx) {
  const { u, content } = ctx;
  const { groups, places } = content.basecamp;
  const trek = content.treks.find((t) => t.slug === content.basecamp.trek);
  const back = u(`treks/${trek.slug}/`);
  const full = places.map((p) => {
    const known = p.place ? content.placeMap.get(p.place) : null;
    const lodges = (known?.services?.stay || []).map((s) => s.n).filter(Boolean);
    return {
      ...p,
      alt: p.alt ?? known?.alt ?? null,
      links: [known ? [u(`places/${known.slug}/`), `${known.name}: weather and details`] : null, p.link ? [u(p.link[0]), p.link[1]] : null].filter(Boolean),
      lodges,
    };
  });

  const body = html`
<section class="bx" data-explore data-src="${u('data/basecamp.json')}" data-heights="${u('media/basecamp-terrain.bin')}" aria-label="Everest Base Camp in 3D">
  <canvas class="bx-canvas" tabindex="0" aria-label="3D map of Everest Base Camp. Arrow keys move, plus and minus zoom, Q and E turn. Every place on it is listed below the map."></canvas>
  <div class="bx-pins" aria-hidden="true">
    ${full.map((p) => html`<button type="button" class="bx-pin bx-pin-${p.group}" data-pin="${p.id}" tabindex="-1">${icon(p.icon, { size: 15 })}<span>${p.name}</span></button>`)}
  </div>

  <div class="bx-head">
    <a class="bx-back" href="${back}">${icon('arrow-left', { size: 18 })}<span>Back to the trek</span></a>
    <h1>Everest Base Camp in 3D</h1>
  </div>

  <div class="bx-time" role="group" aria-label="Time of day" data-needs-scene hidden>
    ${TIMES.map(([id, label, ic]) => html`<button type="button" data-time="${id}" aria-pressed="${id === 'day' ? 'true' : 'false'}">${icon(ic, { size: 18 })}<span>${label}</span></button>`)}
  </div>

  <div class="bx-tools" role="group" aria-label="Move the view" data-needs-scene hidden>
    <button type="button" data-view="in" aria-label="Zoom in" title="Zoom in">${icon('plus', { size: 20 })}</button>
    <button type="button" data-view="out" aria-label="Zoom out" title="Zoom out">${icon('minus', { size: 20 })}</button>
    <button type="button" data-view="left" aria-label="Turn left" title="Turn left">${icon('rotate-ccw', { size: 18 })}</button>
    <button type="button" data-view="right" aria-label="Turn right" title="Turn right">${icon('rotate-cw', { size: 18 })}</button>
    <button type="button" data-view="lower" aria-label="Look from lower down" title="Look from lower down">${icon('chevron-down', { size: 20 })}</button>
    <button type="button" data-view="higher" aria-label="Look from higher up" title="Look from higher up">${icon('chevron-up', { size: 20 })}</button>
    <button type="button" data-view="home" aria-label="Back to the first view" title="Back to the first view">${icon('house', { size: 18 })}</button>
    <button type="button" data-view="full" aria-label="Full screen" title="Full screen" hidden>${icon('maximize', { size: 18 })}</button>
  </div>

  <div class="bx-bar" data-needs-scene hidden>
    <button type="button" class="bx-chip bx-chip-main" data-tour>${icon('footprints', { size: 18 })}Show me around</button>
    <button type="button" class="bx-chip" data-places aria-expanded="false" aria-controls="bx-list">${icon('list', { size: 18 })}Places</button>
    <button type="button" class="bx-chip" data-map-look aria-pressed="false">${icon('map', { size: 18 })}Map view</button>
    <button type="button" class="bx-chip" data-snow aria-pressed="false">${icon('snowflake', { size: 18 })}Snow</button>
  </div>

  <div class="bx-list" id="bx-list" data-list hidden>
    <div class="bx-list-head"><strong>Where to?</strong><button type="button" class="icon-btn" data-list-close aria-label="Close the list">${icon('x')}</button></div>
    ${groups.map(
      (g) => html`<h2>${g.name}</h2><ul>${full.filter((p) => p.group === g.id).map((p) => html`<li><button type="button" data-go="${p.id}">${icon(p.icon, { size: 18 })}<span>${p.name}</span>${p.alt ? html`<small>${metres(p.alt)}</small>` : ''}</button></li>`)}</ul>`,
    )}
  </div>

  <div class="bx-card" data-card role="region" aria-live="polite" aria-label="About this place" hidden></div>

  <p class="bx-hint" data-hint hidden><span class="bx-mouse">Drag to move. Right-drag to turn. Scroll to zoom. Click anything to find out what it is.</span><span class="bx-touch">Drag to move. Use two fingers to zoom and turn. Tap anything to find out what it is.</span></p>
  <p class="bx-credit">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a> · <a href="${u('credits/#explore')}">Heights</a></p>

  <div class="bx-wait" data-wait>
    <div>
      ${icon('mountain-snow', { size: 40 })}
      <p data-wait-text role="status">The 3D map needs JavaScript. Everything on it is described below.</p>
      <a class="btn btn-secondary" href="#everything" data-wait-link>Read about the places</a>
    </div>
  </div>
</section>

<div class="wrap section bx-text" id="everything">
  <h2>What you are looking at</h2>
  <p class="lead">The mountains, glaciers, lakes, footpaths and lodges are where they really are, taken from OpenStreetMap and open height data. The tents, people, yaks and ice towers show a typical day in the spring climbing season, April and May. Their exact spots are made up, and tents, people and animals are drawn about twice life size so you can see them.</p>
  ${groups.map(
    (g) => html`<section class="bx-group">
      <h2>${g.name}</h2>
      <div class="bx-grid">
        ${full
          .filter((p) => p.group === g.id)
          .map(
            (p) => html`<article class="card bx-item" id="about-${p.id}">
              <h3>${icon(p.icon, { size: 20 })}${p.name}</h3>
              ${p.alt ? html`<p class="muted small">${metres(p.alt)}</p>` : ''}
              <p><strong>By day.</strong> ${p.day}</p>
              <p><strong>At night.</strong> ${p.night}</p>
              ${p.tip ? html`<p>${p.tip}</p>` : ''}
              ${p.lodges.length ? html`<p class="small">Lodges mapped here: ${p.lodges.slice(0, 6).join(', ')}.</p>` : ''}
              <p class="bx-item-links"><button type="button" class="btn btn-secondary btn-sm" data-go="${p.id}" data-needs-scene hidden>${icon('rotate-3d', { size: 16 })}See it in 3D</button>${p.links.map(([href, label]) => html`<a href="${href}">${label}</a>`)}</p>
            </article>`,
          )}
      </div>
    </section>`,
  )}
  <p class="small muted">Map data © OpenStreetMap contributors, as of ${longDate(content.basecampMap.asOf)}. Heights on the labels are the published ones; the ground model is coarser and rounds off sharp summits. This is for looking around, not for navigation.</p>
  <p><a class="btn btn-lg" href="${u(`plan/?trek=${trek.slug}`)}">${icon('calendar-check', { size: 20 })}Plan this trek</a></p>
</div>
<script type="application/json" data-explore-places>${jsonScript(full.map(({ id, group, name, alt, lat, lon, rank, view, day, night, tip, links, lodges }) => ({ id, group, name, alt, lat, lon, rank, view, day, night, tip, links, lodges: lodges.slice(0, 6) })))}</script>`;

  return {
    title: 'Everest Base Camp in 3D, by day and night',
    description: 'Fly around Everest Base Camp on a 3D map: the tents, the Khumbu Icefall, Gorak Shep, Kala Patthar and the summits, at sunrise, in daylight, at sunset and at night.',
    section: 'treks',
    scripts: ['explore-trek'],
    styles: ['exploremap'],
    bodyClass: 'is-explore',
    crumbs: [[`treks/${trek.slug}/`, trek.name], [null, 'In 3D']],
    body,
  };
}
