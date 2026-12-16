// Guide profiles (content/guides.json): a list of every guide at /guides/, one profile page per
// guide, a card used on the home page and on trek pages, and the "Ask to book" request that
// client/pages/guides.js sends through the same channel as the planner (client/lib/backend.js).
//
// While the profiles are samples ("sample": true) every page says so, the pages are kept out of
// search engines, and no review markup is emitted for them.

import { html, raw, jsonScript } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { ridgeStrip } from '../lib/landscape.mjs';
import { guidePortrait } from '../lib/guideart.mjs';
import { LEVELS, ratingText, guidesForTrek } from '../lib/guides.mjs';
import { MONTHS, metres, num } from '../lib/format.mjs';
import { trekCard, hueClass, note, sectionHead, arrowLink } from './partials.mjs';

export const GUIDES_PATH = 'guides/';
export const guidePath = (g) => `guides/${g.slug}/`;

const firstName = (g) => g.name.split(' ')[0];
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const reviewDate = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
const portrait = (g, opts) => raw(guidePortrait(g.slug, g.portrait, g.regionObjs[0]?.hue, opts));

/** Five stars filled to the exact rating, with the number read out for screen readers. */
export const stars = (rating, { size = '' } = {}) =>
  html`<span class="stars${size ? ` stars-${size}` : ''}" style="--fill:${Math.round((rating / 5) * 1000) / 10}%" role="img" aria-label="Rated ${ratingText(rating)} out of 5"><span aria-hidden="true">★★★★★</span></span>`;

const ratingLine = (g) =>
  g.rating.count
    ? html`<p class="guide-rating">${stars(g.rating.average)}<strong>${ratingText(g.rating.average)}</strong><span class="muted">(${plural(g.rating.count, 'review')})</span></p>`
    : html`<p class="guide-rating muted">No reviews yet</p>`;

export const sampleNote = (ctx) => (ctx.content.guidesDoc?.sample ? note('warn', html`<strong>Sample profiles.</strong> ${ctx.content.guidesDoc.sampleNote}`, { iconName: 'info' }) : '');

/** The card for one guide, used on the home page, the guides page and trek pages. */
export function guideCard(ctx, g, { heading = 'h3' } = {}) {
  const { u } = ctx;
  const H = raw(heading);
  const langs = g.languages.filter((l) => l.level !== 'basic').map((l) => l.name.replace(/ \(.*\)$/, ''));
  return html`<article class="guide-card ${hueClass(g.regionObjs[0])}" data-guide="${g.slug}" data-regions="${g.regions.join(' ')}" data-languages="${g.languages.filter((l) => l.level !== 'basic').map((l) => l.name.toLowerCase().replace(/ \(.*\)$/, '')).join('|')}" data-woman="${g.pronoun === 'she' ? '1' : ''}" data-rating="${g.rating.average}" data-reviews="${g.rating.count}" data-years="${g.years}" data-rate="${g.rateUsd}">
    <a class="guide-card-portrait" href="${u(guidePath(g))}" tabindex="-1" aria-hidden="true">${portrait(g)}</a>
    <div class="guide-card-body">
      <${H} class="guide-card-name"><a href="${u(guidePath(g))}">${g.name}</a></${H}>
      <p class="guide-card-meta">${g.regionObjs.map((r) => r.name).join(' · ')} · ${plural(g.years, 'year')} guiding</p>
      ${ratingLine(g)}
      <p class="guide-card-tagline">${g.tagline}</p>
      <p class="guide-card-langs">${icon('languages', { size: 15 })}${langs.join(', ')}</p>
      <div class="guide-card-foot">
        <p class="guide-rate"><strong>USD ${g.rateUsd}</strong> a day</p>
        <a class="btn btn-sm" href="${u(guidePath(g))}">View profile</a>
      </div>
    </div>
  </article>`;
}

/** The home page row of guides: a strip that scrolls sideways on a phone. */
export function homeGuides(ctx) {
  const { u, content } = ctx;
  const guides = [...(content.guides || [])].sort((a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count);
  if (!guides.length) return '';
  return html`<section class="section guides-home" aria-labelledby="guides-home-title">
  <div class="wrap">
    ${sectionHead({
      eyebrow: html`${icon('user-round-check', { size: 15 })}Trekking guides`,
      title: html`<span id="guides-home-title">Walk with a guide who knows the way</span>`,
      text: 'Licensed guides from the villages on the routes they lead. Read their story and what trekkers say about them, then ask for your dates.',
      action: arrowLink(u(GUIDES_PATH), `Meet all ${guides.length} guides`),
    })}
    ${content.guidesDoc?.sample ? html`<p class="guides-sample-tag">${icon('info', { size: 15 })}Sample profiles, to show how guide profiles will work. <a href="${u(GUIDES_PATH)}#about-samples">About these profiles</a></p>` : ''}
    <div class="guide-strip" tabindex="0" role="region" aria-label="Guides">${guides.map((g) => guideCard(ctx, g))}</div>
  </div>
</section>`;
}

/** The guides who lead one trek, for the trek page. Empty when nobody does. */
export function trekGuides(ctx, t) {
  const list = guidesForTrek(ctx.content.guides || [], t.slug);
  if (!list.length) return '';
  return html`<div class="trek-guides">
    <h3>Guides for this trek</h3>
    ${ctx.content.guidesDoc?.sample ? html`<p class="small muted">Sample profiles, to show how booking a guide will work.</p>` : ''}
    <div class="grid grid-3 trek-guides-grid">${list.slice(0, 3).map((g) => guideCard(ctx, g, { heading: 'h4' }))}</div>
    ${list.length > 3 ? arrowLink(ctx.u(`${GUIDES_PATH}?trek=${t.slug}`), `All ${list.length} guides for this trek`) : ''}
  </div>`;
}

const pageHead = (ctx, { crumbs, title, lead, seed, extra = '' }) => html`<header class="page-head">
  <div class="wrap">
    <nav aria-label="Breadcrumb"><ol class="breadcrumb"><li><a href="${ctx.u()}">Home</a></li>${crumbs.map(([href, label]) => (href ? html`<li><a href="${ctx.u(href)}">${label}</a></li>` : html`<li aria-current="page">${label}</li>`))}</ol></nav>
    <h1>${title}</h1>
    ${lead ? html`<p class="lead">${lead}</p>` : ''}
    ${extra}
  </div>
  ${raw(ridgeStrip({ seed }))}
</header>`;

// ------------------------------------------------------------------ /guides/

export function guidesIndexPage(ctx) {
  const { u, content, config } = ctx;
  const doc = content.guidesDoc;
  const guides = [...content.guides].sort((a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count);
  const regions = content.regions.filter((r) => guides.some((g) => g.regions.includes(r.slug)));
  const languages = [...new Set(guides.flatMap((g) => g.languages.filter((l) => l.level !== 'basic').map((l) => l.name.replace(/ \(.*\)$/, ''))))].filter((l) => l !== 'Nepali').sort();
  const treks = content.treks.filter((t) => guides.some((g) => g.treks.includes(t.slug)));

  const body = html`
${pageHead(ctx, { crumbs: [[null, 'Guides']], title: 'Meet the guides', lead: doc.intro, seed: 59 })}
<section class="section-tight" aria-labelledby="guides-list-title">
  <div class="wrap">
    <div class="guides-sample" id="about-samples">${sampleNote(ctx)}</div>
    <h2 class="sr-only" id="guides-list-title">All guides</h2>
    <form class="guide-filters card card-pad" data-guide-filters hidden>
      <div class="field"><label for="gf-region">Region</label>
        <select class="select" id="gf-region" name="region"><option value="">Anywhere</option>${regions.map((r) => html`<option value="${r.slug}">${r.name}</option>`)}</select></div>
      <div class="field"><label for="gf-trek">Trek</label>
        <select class="select" id="gf-trek" name="trek"><option value="">Any trek</option>${treks.map((t) => html`<option value="${t.slug}">${t.name}</option>`)}</select></div>
      <div class="field"><label for="gf-lang">Speaks</label>
        <select class="select" id="gf-lang" name="lang"><option value="">Any language</option>${languages.map((l) => html`<option value="${l.toLowerCase()}">${l}</option>`)}</select></div>
      <div class="field"><label for="gf-sort">Sort by</label>
        <select class="select" id="gf-sort" name="sort"><option value="rating">Best rated</option><option value="years">Most experienced</option><option value="rate">Lowest day rate</option><option value="reviews">Most reviews</option></select></div>
      <label class="check guide-filter-women"><input type="checkbox" name="women" value="1"><span>Women guides only</span></label>
      <p class="guide-filter-count" role="status" aria-live="polite" data-guide-count></p>
    </form>
    <div class="grid grid-3 guide-grid" data-guide-list>${guides.map((g) => guideCard(ctx, g, { heading: 'h3' }))}</div>
    <p class="guide-empty" data-guide-empty hidden>No guide matches all of those. <button type="button" class="link-btn" data-guide-reset>Show every guide</button></p>
    <script type="application/json" id="guide-treks">${jsonScript(Object.fromEntries(guides.map((g) => [g.slug, g.treks])))}</script>
  </div>
</section>

<section class="section section-alt" aria-labelledby="guides-how-title">
  <div class="wrap">
    ${sectionHead({ eyebrow: 'Booking a guide', title: html`<span id="guides-how-title">How asking for a guide works</span>` })}
    <ol class="how-steps">
      <li>${icon('user-round-check', { size: 30 })}<h3><span class="how-n">1</span>Choose a guide</h3><p>Read their profile: where they are from, what they have trained in, the treks they lead and what trekkers say.</p></li>
      <li>${icon('calendar-range', { size: 30 })}<h3><span class="how-n">2</span>Ask for your dates</h3><p>Send the trek, the dates and how many of you there are. Nothing is paid and nothing is fixed yet.</p></li>
      <li>${icon('badge-check', { size: 30 })}<h3><span class="how-n">3</span>We confirm it</h3><p>We check the guide is free and arrange the booking through a registered trekking agency, which most routes now require, with the permits you need.</p></li>
    </ol>
    <div class="guide-rate-box card card-pad">
      <h3>What a guide's day rate covers</h3>
      <dl class="kv">
        <dt>Included</dt><dd>${doc.rateIncludes}</dd>
        <dt>Not included</dt><dd>${doc.rateExcludes}</dd>
        <dt>Tip</dt><dd>Expected, and a real part of a guide's pay. A common guide is about a day's rate for every week on the trek, given to the guide directly at the end.</dd>
      </dl>
      <p class="small"><a href="${u('services/guides/')}">How to choose a guide, and what to agree before you start</a></p>
    </div>
  </div>
</section>

<section class="section-tight">
  <div class="wrap">
    <div class="pledge card">
      <div class="pledge-copy">
        <h3>Are you a licensed trekking guide?</h3>
        <p>Put your profile on ${config.name}. Applying is free and takes about five minutes, in English or Nepali.</p>
      </div>
      <a class="btn btn-gold" href="${u('partners/')}">${icon('handshake')}Apply as a guide</a>
    </div>
  </div>
</section>`;

  return {
    title: 'Trekking Guides in Nepal: Profiles, Reviews and Day Rates',
    description: 'Meet licensed trekking guides for Everest, Annapurna, Langtang, Manaslu and Mustang. Read their stories and reviews, compare day rates and ask to book.',
    section: 'guides',
    scripts: ['guides'],
    noindex: !!doc.sample,
    crumbs: [[null, 'Guides']],
    body,
  };
}

// ------------------------------------------------------------------ /guides/<slug>/

const credentialStatus = (doc) =>
  doc.sample ? html`<span class="badge badge-watch">${icon('clock-3', { size: 13 })}Not checked: sample profile</span>` : html`<span class="badge badge-ok">${icon('badge-check', { size: 13 })}Checked by TrekkSewa</span>`;

function reviewSummary(g, scoreDefs) {
  const { rating } = g;
  return html`<div class="review-summary card card-pad">
    <div class="review-score">
      <p class="review-big">${ratingText(rating.average)}</p>
      ${stars(rating.average, { size: 'lg' })}
      <p class="small muted">${plural(rating.count, 'review')}</p>
    </div>
    <ul class="review-bars" aria-label="Reviews by stars">
      ${rating.stars.map((s) => html`<li><span>${s.stars} ★</span><span class="bar" aria-hidden="true"><span style="width:${rating.count ? (s.count / rating.count) * 100 : 0}%"></span></span><span class="muted">${s.count}</span></li>`)}
    </ul>
    <dl class="review-scores">
      ${rating.scores.map((s) => {
        const def = scoreDefs.find((d) => d.id === s.id);
        return html`<div><dt>${def?.label || s.id}</dt><dd><span class="bar" aria-hidden="true"><span style="width:${(s.average / 5) * 100}%"></span></span><strong>${ratingText(s.average)}</strong></dd></div>`;
      })}
    </dl>
  </div>`;
}

function reviewItem(ctx, g, r) {
  const t = ctx.content.trekMap.get(r.trek);
  return html`<article class="review">
    <header>
      <div class="review-head">${stars(r.rating)}<h3>${r.title}</h3></div>
      <p class="small muted">${r.by}, ${r.from} · ${reviewDate(r.date)}${t ? html` · <a href="${ctx.u(`treks/${t.slug}/`)}">${t.name}</a>` : ''}</p>
    </header>
    <p>${r.text}</p>
    ${r.reply ? html`<div class="review-reply"><p class="small"><strong>${firstName(g)} replied:</strong> ${r.reply}</p></div>` : ''}
  </article>`;
}

export function guidePage(ctx, g) {
  const { u, content } = ctx;
  const doc = content.guidesDoc;
  const first = firstName(g);
  const hi = g.highestObj;
  const others = content.guides
    .filter((o) => o.slug !== g.slug)
    .sort((a, b) => Number(b.regions.some((r) => g.regions.includes(r))) - Number(a.regions.some((r) => g.regions.includes(r))) || b.rating.average - a.rating.average)
    .slice(0, 3);
  const booking = {
    slug: g.slug,
    name: g.name,
    first,
    rate: g.rateUsd,
    groupMax: g.groupMax,
    sample: !!doc.sample,
    treks: g.trekObjs.map((t) => ({ s: t.slug, n: t.name, d: t.daysRange })),
  };

  const body = html`
<div class="wrap guide-top">
  <nav aria-label="Breadcrumb"><ol class="breadcrumb"><li><a href="${u()}">Home</a></li><li><a href="${u(GUIDES_PATH)}">Guides</a></li><li aria-current="page">${g.name}</li></ol></nav>
  ${sampleNote(ctx)}
</div>

<header class="guide-hero ${hueClass(g.regionObjs[0])}">
  <div class="wrap guide-hero-inner">
    <div class="guide-hero-portrait">${portrait(g, { label: `Illustrated portrait of ${g.name}` })}</div>
    <div class="guide-hero-copy">
      <p class="eyebrow">${g.regionObjs.map((r) => r.name).join(' · ')} guide</p>
      <h1>${g.name}</h1>
      <p class="guide-name-ne" lang="ne">${g.nameNe}</p>
      ${ratingLine(g)}
      <p class="lead">${g.tagline}</p>
      <ul class="guide-tags">${g.specialties.map((s) => html`<li class="tag tag-plain">${s}</li>`)}</ul>
      <div class="guide-hero-book">
        <button type="button" class="btn" data-guide-book>${icon('calendar-check', { size: 18 })}Ask to book ${first}</button>
        <span><strong>USD ${g.rateUsd}</strong> a day</span>
      </div>
    </div>
  </div>
</header>

<div class="wrap guide-layout">
  <div class="guide-main">
    <section class="guide-facts" aria-label="At a glance">
      <dl>
        <div><dt>${icon('calendar-range', { size: 18 })}Guiding since</dt><dd>${g.since}<span>${plural(g.years, 'year')}${g.porterYears ? `, after ${plural(g.porterYears, 'year')} as a porter` : ''}</span></dd></div>
        <div><dt>${icon('route', { size: 18 })}Treks led</dt><dd>About ${num(g.treksLed)}</dd></div>
        <div><dt>${icon('mountain-snow', { size: 18 })}Highest point guided</dt><dd>${hi ? html`<a href="${u(`places/${hi.slug}/`)}">${hi.name}</a><span>${metres(hi.alt)}</span>` : '—'}</dd></div>
        <div><dt>${icon('house', { size: 18 })}From</dt><dd>${g.homeObj ? html`<a href="${u(`places/${g.homeObj.slug}/`)}">${g.home}</a>` : g.home}<span>${g.community} · based in ${g.base}</span></dd></div>
        <div><dt>${icon('users', { size: 18 })}Group size</dt><dd>Up to ${g.groupMax}</dd></div>
        <div><dt>${icon('messages-square', { size: 18 })}Usually replies</dt><dd>Within ${plural(g.responseHours, 'hour')}</dd></div>
      </dl>
    </section>

    <section class="guide-section" aria-labelledby="g-about">
      <h2 id="g-about">About ${first}</h2>
      ${g.bio.map((p) => html`<p>${p}</p>`)}
      <blockquote class="guide-quote">${icon('quote', { size: 22 })}<p>${g.quote}</p></blockquote>
      <h3>Ask ${first} about</h3>
      <ul class="guide-ask">${g.askMe.map((a) => html`<li>${icon('message-circle-question', { size: 16 })}${a}</li>`)}</ul>
    </section>

    <section class="guide-section" aria-labelledby="g-treks">
      <h2 id="g-treks">Treks ${first} leads</h2>
      <div class="trek-grid guide-treks">${g.trekObjs.map((t) => trekCard(ctx, t))}</div>
    </section>

    <section class="guide-section" aria-labelledby="g-creds">
      <h2 id="g-creds">Training and certificates</h2>
      <ul class="guide-creds">
        ${g.credentials.map((c) => html`<li>${icon(/aid/i.test(c.name) ? 'stethoscope' : /licence/i.test(c.name) ? 'award' : 'graduation-cap', { size: 22 })}<div><strong>${c.name}</strong><span>${c.by}, ${c.year}</span></div>${credentialStatus(doc)}</li>`)}
      </ul>
      <h3>Languages</h3>
      <ul class="guide-langs">
        ${g.languages.map((l) => html`<li><span>${l.name}</span><span class="lang-level lang-${l.level}">${LEVELS[l.level] || l.level}</span></li>`)}
      </ul>
    </section>

    <section class="guide-section" id="reviews" aria-labelledby="g-reviews">
      <h2 id="g-reviews">What trekkers say</h2>
      ${doc.sample ? html`<p class="small muted">These reviews are examples written for a sample profile. Real reviews will come only from trekkers who booked through TrekkSewa.</p>` : ''}
      ${g.rating.count ? reviewSummary(g, doc.scores) : html`<p>No reviews yet.</p>`}
      <div class="review-list">${g.reviews.map((r) => reviewItem(ctx, g, r))}</div>
    </section>
  </div>

  <aside class="guide-side" aria-label="Book ${first}">
    <div class="card card-pad guide-book" id="book">
      <p class="guide-book-rate"><strong>USD ${g.rateUsd}</strong> a day</p>
      ${g.rating.count ? html`<p class="small">${stars(g.rating.average)} ${ratingText(g.rating.average)} · <a href="#reviews">${plural(g.rating.count, 'review')}</a></p>` : ''}
      <dl class="kv small">
        <dt>Included</dt><dd>${doc.rateIncludes}</dd>
        <dt>Not included</dt><dd>${doc.rateExcludes}</dd>
      </dl>
      <button type="button" class="btn btn-block btn-lg" data-guide-book>${icon('calendar-check', { size: 18 })}Ask to book ${first}</button>
      <p class="small muted">No payment now. We confirm the dates, permits and the trekking agency with you first.</p>
      <noscript><p class="small">Asking needs JavaScript. You can also write to us from the <a href="${u('support/')}">help page</a> and name ${first}.</p></noscript>
    </div>
  </aside>
</div>

<section class="section section-alt" aria-labelledby="g-more">
  <div class="wrap">
    ${sectionHead({ title: html`<span id="g-more">More guides</span>`, action: arrowLink(u(GUIDES_PATH), 'All guides') })}
    <div class="grid grid-3">${others.map((o) => guideCard(ctx, o))}</div>
  </div>
</section>
<script type="application/json" id="guide-booking">${jsonScript(booking)}</script>`;

  return {
    title: `${g.name}, ${g.regionObjs[0]?.name || 'Nepal'} Trekking Guide`,
    description: `${g.name}: ${g.tagline} ${plural(g.years, 'year')} guiding, ${g.languages.map((l) => l.name).join(', ')}. Reviews, day rate and how to book.`,
    section: 'guides',
    scripts: ['guides'],
    noindex: !!doc.sample,
    crumbs: [[GUIDES_PATH, 'Guides'], [null, g.name]],
    body,
  };
}
