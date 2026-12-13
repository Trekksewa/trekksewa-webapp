// A featured trek, just after the kit marketplace on the home page: one big animated banner —
// the same procedural Himalayan skyline as the hero, this trek's own altitude profile traced
// across it like a route — that is itself the link to that trek's page. client/lib/featuredtrek.js
// only adds the route line's "draw in" entrance and a marker that walks it once the banner comes
// into view; without JavaScript, or with less motion asked for, the line is simply already drawn
// and still, and the banner is still a plain, working link.

import { html, raw } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { heroLandscape } from '../lib/landscape.mjs';
import { profileMini } from '../lib/profile.mjs';
import { grade } from './partials.mjs';
import { daysRange, metres } from '../lib/format.mjs';

const FEATURED_SLUG = 'everest-base-camp';

export function featuredTrek(ctx) {
  const { u, content } = ctx;
  const t = content.treks.find((x) => x.slug === FEATURED_SLUG) || content.treks[0];
  if (!t) return '';
  const route = t.profile && t.profile.length > 1 ? profileMini(t.profile) : '';

  return html`
<section class="ft-section wrap" aria-labelledby="ft-title">
  <a class="ft" href="${u(`treks/${t.slug}/`)}" data-ft>
    <span class="ft-bg" aria-hidden="true">${raw(heroLandscape({ seed: 42 }))}</span>
    <span class="ft-cloud ft-cloud-a" aria-hidden="true"></span>
    <span class="ft-cloud ft-cloud-b" aria-hidden="true"></span>
    <span class="ft-cloud ft-cloud-c" aria-hidden="true"></span>
    ${route ? html`<span class="ft-route" aria-hidden="true" data-ft-route>${raw(route)}<i class="ft-walker" data-ft-walker></i></span>` : ''}
    <span class="ft-scrim" aria-hidden="true"></span>
    <span class="ft-body">
      <span class="eyebrow ft-eyebrow">${icon('sparkles', { size: 16 })}Featured trek</span>
      <h2 id="ft-title">${t.name}</h2>
      <p class="ft-tagline">${t.tagline}</p>
      <span class="ft-stats">
        <span>${icon('calendar-days', { size: 16 })}${daysRange(t.daysRange)}</span>
        <span>${icon('mountain', { size: 16 })}${metres(t.maxAlt.m)}</span>
        ${grade(t.difficulty)}
      </span>
      <span class="btn btn-lg ft-btn">See the full itinerary${icon('arrow-right', { size: 20 })}</span>
    </span>
  </a>
</section>`;
}
