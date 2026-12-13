// The gear shop: every piece of trekking kit explained and priced, grouped the same way as the
// /gear/ page's categories so the two stay in step. "Add to my kit list" never charges anyone or
// holds stock: it only queues an item in this browser. "Review and send" (client/pages/shop.js)
// turns the list into one request for a quote, the same way the planner turns a plan into a
// request for help with a trek (client/lib/backend.js).

import { html, raw } from '../lib/html.mjs';
import { icon } from '../lib/icons.mjs';
import { ridgeStrip } from '../lib/landscape.mjs';
import { gearArt } from '../lib/gearart.mjs';
import { note } from './partials.mjs';

const head = (ctx, { crumbs, title, lead, seed, extra }) => html`<header class="page-head">
  <div class="wrap">
    <nav aria-label="Breadcrumb"><ol class="breadcrumb"><li><a href="${ctx.u()}">Home</a></li>${crumbs.map(([href, label]) => (href ? html`<li><a href="${ctx.u(href)}">${label}</a></li>` : html`<li aria-current="page">${label}</li>`))}</ol></nav>
    <h1>${title}</h1>
    <p class="lead">${lead}</p>
    ${extra || ''}
  </div>
  ${raw(ridgeStrip({ seed }))}
</header>`;

const MODE = { rent: ['Usually rented', 'badge-ok'], buy: ['Buy', 'badge-info'], bring: ['Bring from home', 'badge-watch'], either: ['Rent or buy', 'badge-ok'] };

export function shopPage(ctx) {
  const { u, content } = ctx;
  const shop = content.shop || { intro: '', note: '', items: [] };
  const categories = content.gear?.categories || [];
  const byCat = new Map(categories.map((c) => [c.id, c]));
  const groups = [];
  for (const c of categories) {
    const items = shop.items.filter((it) => it.category === c.id);
    if (items.length) groups.push({ id: c.id, name: c.name, items });
  }
  const orphans = shop.items.filter((it) => !byCat.has(it.category));
  if (orphans.length) groups.push({ id: 'other', name: 'Other kit', items: orphans });

  const body = html`
${head(ctx, {
  crumbs: [['gear/', 'Gear'], [null, 'Shop']],
  title: 'The gear shop',
  lead: shop.intro,
  seed: 71,
})}
<div class="wrap section-tight">${note('plain', shop.note)}</div>
<div class="wrap"><div class="tabs">${groups.map((g) => html`<a href="#shop-${g.id}">${g.name}</a>`)}</div></div>
${groups.map(
  (g) => html`<section class="section-tight" id="shop-${g.id}" aria-labelledby="shop-${g.id}-h">
  <div class="wrap">
    <div class="section-head"><div><h2 id="shop-${g.id}-h">${g.name}</h2></div>${g.id !== 'other' ? html`<a class="link-arrow" href="${u(`gear/#gear-${g.id}`)}">Rent-or-buy advice${icon('arrow-right', { size: 18 })}</a>` : ''}</div>
    <div class="grid grid-3 shop-grid">
      ${g.items.map((it) => {
        const [label, cls] = MODE[it.mode] || MODE.either;
        const art = gearArt(it.category);
        return html`<article class="card shop-item" data-shop-item="${it.id}" data-shop-name="${it.name}" data-shop-price="${it.price}" data-shop-mode="${it.mode}">
          ${art ? html`<div class="shop-item-art">${raw(art)}</div>` : ''}
          <div class="shop-item-body">
          <div class="shop-item-head"><h3>${it.name}</h3><span class="badge ${cls}">${label}</span></div>
          <p class="small">${it.note}</p>
          <p class="shop-item-price">${it.price}</p>
          <div class="shop-item-actions">
            <div class="stepper" data-shop-stepper hidden>
              <button type="button" class="stepper-btn" data-shop-step="-1" aria-label="One fewer ${it.name}">${icon('minus', { size: 16 })}</button>
              <output data-shop-qty>1</output>
              <button type="button" class="stepper-btn" data-shop-step="1" aria-label="One more ${it.name}">${icon('plus', { size: 16 })}</button>
            </div>
            <button type="button" class="btn btn-sm" data-shop-add>${icon('shopping-bag', { size: 16 })}Add to my kit list</button>
          </div>
          </div>
        </article>`;
      })}
    </div>
  </div>
</section>`,
)}
<p class="wrap small muted">
  <noscript>Building a kit list needs JavaScript. Without it, write down what you need and send it to us by WhatsApp or email instead — the contact details are on the <a href="${u('support/')}">help page</a>.</noscript>
</p>
<div class="shop-bar" data-shop-bar hidden>
  <p class="shop-bar-count" data-shop-count></p>
  <button type="button" class="btn btn-sm" data-shop-review>${icon('list', { size: 16 })}Review and send</button>
</div>`;
  return {
    title: 'The Gear Shop: Trekking Kit for Nepal, Priced and Explained',
    description: 'Thirty-three pieces of trekking kit for Nepal, each priced and explained. Build a kit list and send it to TrekkSewa for a quote on renting or buying each one.',
    section: 'shop',
    scripts: ['shop'],
    crumbs: [['gear/', 'Gear'], [null, 'Shop']],
    body,
  };
}
