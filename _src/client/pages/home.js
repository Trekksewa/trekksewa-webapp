// Home page: the moving background of the hero, the trail walk, the quick trek finder, and the "conditions"
// teaser with this month's season note and in-season treks.

import { $, $$, h } from '../lib/dom.js';
import { url } from '../lib/site.js';
import * as store from '../lib/store.js';
import { MONTHS } from '../../lib/format.mjs';
import { trailWalk } from '../lib/trailwalk.js';
import { kitMarket } from '../lib/kitmarket.js';
import { featuredTrek } from '../lib/featuredtrek.js';

// ------------------------------------------------------------------ the film behind the hero
// The poster picture is the page's first paint and stays put when there is no video. The film
// is added only after the page has loaded, and never when the visitor asked for less motion or
// less data, is on a 2G connection, or paused it before. It is silent decoration (aria-hidden);
// the button beside the credit pauses it (WCAG 2.2.2) and the choice is remembered.
const media = $('[data-hero-media]');
if (media) heroFilm(media);

// ------------------------------------------------------------------ the trail walk
const walk = $('[data-trailwalk]');
if (walk) trailWalk(walk);

// ------------------------------------------------------------------ the kit marketplace
const market = $('[data-kitmarket]');
if (market) kitMarket(market);

// ------------------------------------------------------------------ the featured trek banner
const featured = $('[data-ft]');
if (featured) featuredTrek(featured);

function heroFilm(box) {
  const button = $('[data-hero-motion]');
  const poster = $('.hero-poster', box);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 879px)');
  const conn = navigator.connection;
  // only Chromium reports these; elsewhere the small files are the protection
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;

  let video = null;
  let running = false; // what the visitor wants: moving or still
  let visible = true;
  let useHevc = false;

  const label = (state) => {
    button.dataset.state = state;
    button.hidden = false;
  };
  const source = () => {
    const kind = narrow.matches ? 'tall' : 'wide';
    return useHevc ? box.dataset[`${kind}Hevc`] : box.dataset[kind];
  };

  function make() {
    video = h('video', { class: 'hero-video', preload: 'auto', tabindex: '-1', 'aria-hidden': 'true', disablepictureinpicture: '', disableremoteplayback: '', poster: poster?.currentSrc || '' });
    video.muted = true; // the property, not only the attribute, is what autoplay rules check
    video.defaultMuted = true;
    video.playsInline = true;
    video.loop = true;
    // HEVC is about a third smaller; Safari and most phones play it, Chrome on many desktops does not
    useHevc = Boolean(video.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'));
    video.addEventListener('playing', () => video.classList.add('is-playing'));
    video.addEventListener('error', () => {
      if (useHevc) {
        useHevc = false; // fall back to H.264 once
        video.src = source();
        if (running && visible) start();
      } else stop({ remember: false, hide: true });
    });
    video.src = source();
    box.append(video);
  }

  async function start() {
    if (!video) make();
    try {
      await video.play();
      label('playing');
    } catch {
      // autoplay refused (iOS Low Power Mode, a strict browser setting): keep the still picture
      if (running) stop({ remember: false, hide: true });
    }
  }
  function stop({ remember = true, hide = false } = {}) {
    if (remember) running = false;
    if (video) video.pause();
    if (hide) {
      video?.remove();
      video = null;
      button.hidden = true;
    } else label('paused');
  }

  button.addEventListener('click', () => {
    if (button.dataset.state === 'paused') {
      running = true;
      store.set('hero-motion', 'on');
      start();
    } else {
      stop();
      store.set('hero-motion', 'off');
    }
  });

  // the film never plays where nobody can see it
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!video) return;
    if (visible && running) video.play().catch(() => {});
    else video.pause();
  }).observe(box.closest('.hero') || box);
  document.addEventListener('visibilitychange', () => {
    if (!video) return;
    if (document.hidden) video.pause();
    else if (running && visible) video.play().catch(() => {});
  });
  // turning a tablet or resizing past the breakpoint swaps to the cut that fits
  narrow.addEventListener('change', () => {
    if (!video) return;
    video.classList.remove('is-playing');
    video.src = source();
    if (running && visible) start();
  });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches && running) stop({ remember: true });
  });

  if (reduceMotion.matches || store.get('hero-motion') === 'off') {
    // offer the film, but do not download it until asked
    label('paused');
    return;
  }
  running = true;
  const later = () => ('requestIdleCallback' in window ? requestIdleCallback(() => start(), { timeout: 2500 }) : setTimeout(start, 600));
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
}

// ------------------------------------------------------------------ quick finder
const finder = $('[data-quick-find]');
if (finder) {
  const stay = finder.elements.stay;
  const min = Number(stay.min) || 3;
  const max = Number(stay.max) || 60;
  // earlier answers come back, so a returning visitor starts where they left off
  const draft = store.get('plan-draft', {});
  if (Number(draft.stay) >= min && Number(draft.stay) <= max) stay.value = String(draft.stay);
  if (Number(draft.month) >= 1 && Number(draft.month) <= 12) finder.elements.month.value = String(draft.month);
  if (draft.group) {
    const radio = $(`input[name="group"][value="${CSS.escape(String(draft.group))}"]`, finder);
    if (radio) radio.checked = true;
  }
  for (const btn of $$('[data-qf-step]', finder)) {
    btn.hidden = false;
    btn.addEventListener('click', () => {
      // an empty box starts from the suggestion shown in it, so the first press lands on it
      const now = Number(stay.value);
      const next = now ? now + Number(btn.dataset.qfStep) : Number(stay.placeholder) || 14;
      stay.value = String(Math.min(max, Math.max(min, next)));
      stay.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  finder.addEventListener('submit', () => {
    // days are optional: left empty, results rank without them and offer to add them
    const n = Math.round(Number(stay.value));
    if (stay.value && Number.isFinite(n)) stay.value = String(Math.min(max, Math.max(min, n)));
    // an unanswered month is left out of the address rather than sent empty
    const empty = [stay, finder.elements.month].filter((el) => !el.value);
    for (const el of empty) el.disabled = true;
    setTimeout(() => empty.forEach((el) => (el.disabled = false)), 0);
  });
}

// ------------------------------------------------------------------ this month's season
const dataEl = $('#season-data');
if (dataEl) {
  try {
    const { seasons, treks } = JSON.parse(dataEl.textContent);
    const m = new Date().getMonth() + 1;
    const season = seasons.find((s) => s.month === m);
    if (season) {
      $('[data-season-eyebrow]').textContent = `${MONTHS[m - 1]} in Nepal`;
      $('[data-season-title]').textContent = season.title;
      $('[data-season-text]').textContent = season.text;
    }
    const inSeason = treks.filter((t) => t.b.includes(m));
    const list = $('[data-season-list]');
    if (inSeason.length && list) {
      $('[data-season-list-title]').textContent = `At their best in ${MONTHS[m - 1]}`;
      list.replaceChildren(
        ...inSeason.slice(0, 6).map((t) => h('li', {}, h('a', { href: url(`treks/${t.s}/`) }, t.n), h('span', { class: 'muted small' }, t.r))),
      );
      const more = $('[data-season-more]');
      if (more) {
        more.href = url(`treks/?month=${m}`);
        more.firstChild.textContent = `All ${inSeason.length} treks for ${MONTHS[m - 1]}`;
      }
    }
  } catch {
    /* keep the static fallback text */
  }
}
