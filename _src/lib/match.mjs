// The trek finder: which treks suit a visitor's trip, best first, with the reasons.
//
// A knowledge-based recommender, the kind the literature suggests for a small catalogue with
// no ratings or history (Felfernig et al.; Burke's "cascade" hybrid):
//   1. check   every trek against each answer: a fit between 0 and 1, or a broken requirement
//   2. score   what passes, as a weighted average of the fits (multi-attribute utility)
//   3. relax   a trek that breaks exactly one requirement, by a margin that can be closed, is a
//              near miss, shown with that one change ("needs 2 more days")
//   4. vary    the top of the list, so it is not five versions of one valley
//   5. explain each pick in two or three plain sentences, plus what to watch for
// Shared by the browser, the build and the tests. The numbers marked [judgement] are design
// choices to be tuned with guides, not research findings.

import { MONTHS, num } from './format.mjs';
import { walkStats } from './plan.mjs';

// ------------------------------------------------------------------ the questions

export const STAY_MIN = 3;
export const STAY_MAX = 60;
// a starting point for the plus and minus buttons only; nothing is preselected
export const STAY_DEFAULT = 14;

export const GROUP_CHOICES = [
  { id: 'solo', short: 'Just me', label: 'Just me', sub: 'You walk with a guide or join others to share one.', icon: 'user-round' },
  { id: 'couple', short: 'Two of us', label: 'Two of us', sub: 'A couple or two friends.', icon: 'users-round' },
  { id: 'friends', short: 'Friends', label: 'A group of friends', sub: 'Three or more adults.', icon: 'users' },
  { id: 'family', short: 'With children', label: 'A family with children', sub: 'We suggest treks that stay lower and keep the days short.', icon: 'baby' },
];

export const KID_CHOICES = [
  { id: 'baby', label: 'Under 3', sub: 'Too young to tell you how they feel, so every night stays below 2,500 m.' },
  { id: 'young', label: '3 to 7', sub: 'Still hard for them to describe symptoms, so we keep every night below 3,000 m.' },
  { id: 'school', label: '8 to 12', sub: 'They feel the altitude like adults do. Easy or moderate treks with walking days of six hours or less.' },
  { id: 'teen', label: '13 or older', sub: 'Most adult treks are possible, climbing slowly.' },
];

export const LEVEL_CHOICES = [
  { id: 'gentle', label: 'Gentle', sub: 'Three to five hours a day on good paths, staying fairly low. Right for a first trek or if you like to take your time.' },
  { id: 'steady', label: 'Steady', sub: 'Five to six hours a day with some long climbs. You walk regularly and are comfortable on hills.' },
  { id: 'tough', label: 'Tough', sub: 'Long days, high passes and thin air. You are very fit and have walked in mountains before.' },
];

export const ALT_CHOICES = [
  { id: 'low', label: 'Below 3,000 m', limit: 3000 },
  { id: 'mid', label: 'Up to about 4,000 m', limit: 4000 },
  { id: 'high', label: 'Higher is fine', limit: 0 },
];

export const LIKE_CHOICES = [
  { id: 'basecamp', label: 'Base camps and glaciers', icon: 'mountain-snow' },
  { id: 'lakes', label: 'Mountain lakes', icon: 'waves' },
  { id: 'passes', label: 'A high pass', icon: 'flag' },
  { id: 'culture', label: 'Villages and monasteries', icon: 'landmark' },
  { id: 'quiet', label: 'Quiet trails', icon: 'leaf' },
];

export const BUDGET_CHOICES = [
  { id: '1000', label: 'Under USD 1,000', cap: 1000 },
  { id: '2000', label: 'Under USD 2,000', cap: 2000 },
];

// the trail-days answer the planner used to ask; old links still carry it
export const DAY_CHOICES = [
  { id: 'short', label: 'A short walk', sub: '2 to 5 days', range: [1, 5] },
  { id: 'week', label: 'About a week', sub: '6 to 9 days', range: [6, 9] },
  { id: 'fortnight', label: 'About two weeks', sub: '10 to 15 days', range: [10, 15] },
  { id: 'long', label: 'A long journey', sub: '16 days or more', range: [16, 99] },
];

const GRADE = { easy: 'easy', moderate: 'moderate', challenging: 'challenging', strenuous: 'strenuous' };
const MONSOON = new Set([6, 7, 8, 9]);
const PEAK = new Set([3, 4, 10, 11]);
const listOf = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ------------------------------------------------------------------ the answers

/** Answers from an address or a form: anything unknown or out of range is simply "not said". */
export function readAnswers(params) {
  const q = params instanceof URLSearchParams ? params : new URLSearchParams(params);
  const int = (k, lo, hi) => {
    const v = Math.round(Number(q.get(k)));
    return Number.isFinite(v) && v >= lo && v <= hi ? v : 0;
  };
  const one = (k, list) => (list.some((c) => c.id === q.get(k)) ? q.get(k) : '');
  const likes = (q.get('likes') || '').split(',').filter((id) => LIKE_CHOICES.some((c) => c.id === id));
  return {
    stay: int('stay', STAY_MIN, STAY_MAX),
    days: one('days', DAY_CHOICES),
    month: int('month', 1, 12),
    group: one('group', GROUP_CHOICES),
    kids: one('kids', KID_CHOICES),
    level: one('level', LEVEL_CHOICES),
    alt: one('alt', ALT_CHOICES),
    likes: [...new Set(likes)],
    fly: q.get('fly') === 'no' ? 'no' : '',
    budget: one('budget', BUDGET_CHOICES),
  };
}

/** The same answers as address parameters, leaving out everything not said. */
export function answerParams(a) {
  const q = new URLSearchParams();
  for (const k of ['stay', 'days', 'month', 'group', 'kids', 'level', 'alt', 'fly', 'budget']) if (a[k]) q.set(k, a[k]);
  if (a.group !== 'family') q.delete('kids');
  if (a.stay) q.delete('days');
  if (a.likes?.length) q.set('likes', a.likes.join(','));
  return q;
}

/** How many questions were answered: the "fits 4 of your 5 answers" counts these. */
export const answered = (a) => ['stay', 'month', 'group', 'level', 'alt', 'fly', 'budget'].filter((k) => a[k] || (k === 'stay' && a.days)).length + (a.likes?.length ? 1 : 0);

// ------------------------------------------------------------------ the trip around the trek

/**
 * Days in Nepal a trek needs, from the day you land to the day you fly home.
 * `comfortable` = landing day + a day in Kathmandu for rest, permits and gear + getting to and from
 * the gateway city + the trek + spare days + the day you leave. `tight` drops the rest day and
 * the spare days. Neither ever shortens the trek itself: the itinerary's pace is the safe one.
 * Spare days [research: 1-2 for Lukla in season, more in the monsoon; 1 elsewhere, judgement].
 */
export function tripDays(t, month = 0) {
  const transfer = t.gs && t.gs !== 'kathmandu' ? 2 : 0;
  const spare = t.fl ? (MONSOON.has(month) ? 3 : 2) : 1;
  const tight = 1 + transfer + t.d + 1;
  return { tight, comfortable: tight + 1 + spare, spare, transfer };
}

// ------------------------------------------------------------------ checking one trek

// how much each answer counts [judgement]; unanswered safety questions count half, with a
// cautious default, and unanswered matters of taste do not count at all
const W = { time: 3, season: 3, level: 2.5, alt: 2, group: 2, likes: 2, quiet: 1.5, fly: 1.5, budget: 1.5 };

// how a walker's pace suits each grade; a missing grade breaks the "level" requirement
const LEVEL_FIT = {
  gentle: { easy: 1, moderate: 0.55 },
  steady: { easy: 0.7, moderate: 1, challenging: 0.6 },
  tough: { easy: 0.45, moderate: 0.75, challenging: 1, strenuous: 1 },
};
// UIAA Medical Commission: preschool children sleep below 2,500 m where possible and not above
// 3,000 to 4,000 m. We take the lower end; from about 8, altitude illness shows as in adults.
const KID_LIMIT = { baby: 2500, young: 3000, school: 0, teen: 0 };
// when pace was not given: a mild lean towards the middle grades, never a reason to drop a trek
const NOT_SAID_LEVEL = { easy: 0.9, moderate: 1, challenging: 0.85, strenuous: 0.6 };

/**
 * Check one trek against the answers. Returns
 *   { trek, parts: [{ key, w, u, why?, care? }], broken: [{ key, text, fix, gap, near }], stats, need }
 * `u` is how well it fits (0..1). A broken requirement is `near` when one honest change closes it.
 */
export function check(t, a) {
  const parts = [];
  const broken = [];
  const stats = walkStats(t.it || []);
  const need = tripDays(t, a.month);
  const part = (key, w, u, extra = {}) => parts.push({ key, w, u, ...extra });
  const breaks = (key, text, fix, { gap = 0, near = false, u = 0.3, w = W[key] } = {}) => {
    broken.push({ key, text, fix, gap, near });
    part(key, w, u);
  };

  // --- time in Nepal
  if (a.stay) {
    const { tight, comfortable, spare } = need;
    if (a.stay >= comfortable) {
      // a long stay can hold a long trek: a much shorter one fits, but uses little of the time
      // [judgement: up to 30% of the stay left over counts as a full fit]
      const idle = a.stay - comfortable;
      const slack = Math.max(3, Math.round(a.stay * 0.3));
      const u = idle <= slack ? 1 : Math.max(0.6, 1 - (idle - slack) * 0.05);
      const rest = idle >= 4 ? ` That leaves ${idle} days for Kathmandu, Pokhara or Chitwan.` : '';
      part('time', W.time, u, { why: `${t.d} days on the trail: with travel and ${plural(spare, 'spare day')}, about ${comfortable} of your ${a.stay} days in Nepal.${rest}` });
    } else if (a.stay >= tight) {
      const left = a.stay - tight;
      part('time', W.time, 0.6 + (0.3 * left) / (comfortable - tight), {
        why: `${t.d} days on the trail fit into your ${a.stay} days in Nepal.`,
        care: left === 0 ? `It fits only with no spare day: a late ${t.fl ? 'flight' : 'bus'} or a day of rest would eat into your flight home.` : `That leaves ${plural(left, 'spare day')}; ${comfortable - tight} would be safer.`,
        // about this visitor's own dates, so it comes before the warnings every trek carries
        rank: 0.5,
      });
    } else {
      const gap = tight - a.stay;
      breaks('time', `Needs at least ${tight} days in Nepal (${t.d} on the trail); you have ${a.stay}.`, `Add ${plural(gap, 'day')}`, { gap, near: gap <= 3 });
    }
  } else if (a.days) {
    const [lo, hi] = DAY_CHOICES.find((c) => c.id === a.days).range;
    if (t.d >= lo && t.d <= hi) part('time', W.time, 1, { why: `It takes about ${t.d} days, which fits the time you have.` });
    else if (t.dr[0] <= hi && t.dr[1] >= lo) part('time', W.time, 0.75, { why: `It usually takes ${t.d} days, and can be done in ${Math.max(t.dr[0], lo)} to ${Math.min(t.dr[1], hi)}.` });
    else {
      const gap = t.d < lo ? lo - t.d : t.d - hi;
      breaks('time', t.d > hi ? `It takes about ${t.d} days, more than you have.` : `It is shorter than you asked for: about ${t.d} days.`, t.d > hi ? `Allow ${t.d} days` : 'Choose a shorter trip', { gap, near: t.d > hi && gap <= 3 });
    }
  }

  // --- season
  if (a.month) {
    const name = MONTHS[a.month - 1];
    if (t.best.includes(a.month)) part('season', W.season, 1, { why: `${name} is one of the best months for it.` });
    else if (t.good.includes(a.month)) part('season', W.season, 0.75, { why: `${name} is a good month for it.` });
    else {
      const best = t.best.map((m) => MONTHS[m - 1].slice(0, 3));
      // a neighbouring month that works is a change many visitors can make
      const nextTo = [a.month - 1 || 12, (a.month % 12) + 1].some((m) => t.best.includes(m) || t.good.includes(m));
      breaks('season', `${name} is a hard month for it. Best: ${listOf(best)}.`, `Go in ${MONTHS[t.best[0] - 1]}`, { near: nextTo });
    }
    // recent monsoons have ended around mid-October, later than the official 2 October
    if (a.month === 10 && !t.best.includes(7) && !t.good.includes(7)) parts.at(-1).care = 'Early October can still be wet: in recent years the monsoon has ended around the middle of the month.';
  }

  // --- who is going
  if (a.group === 'family') {
    const kids = a.kids || 'school';
    const limit = KID_LIMIT[kids];
    const hard = t.g === 'challenging' || t.g === 'strenuous';
    if (hard && kids !== 'teen') breaks('group', `A ${GRADE[t.g]} trek: too hard for most children.`, '', { near: false });
    else if (limit && t.hi > limit) breaks('group', `You sleep as high as ${num(t.hi)} m: too high for ${kids === 'baby' ? 'children under 3' : 'children under 8'}.`, '', { near: false });
    // day length [judgement]: hours are an adult's pace, and most long stages have lodges part
    // way, so a long day is a warning to split it; only very long ones rule a trek out
    else if (kids !== 'teen' && stats.longest > 8.5) breaks('group', `Some days are ${stats.longest} hours of walking: too long for most children.`, '', { near: false });
    else if (kids !== 'teen' && stats.longest > 6.5) part('group', W.group, 0.65, { care: `The longest day is up to ${stats.longest} hours at an adult's pace: with children, plan to split it at a lodge on the way.`, rank: 0.5 });
    else if (t.cg) part('group', W.group, 0.5, { care: 'A camping trek: harder work with children than lodges.' });
    // a small child who falls ill should be walked down, not kept waiting for a plane (UIAA)
    else if (t.fl && (kids === 'baby' || kids === 'young')) part('group', W.group, 0.6, { care: 'It starts with a mountain flight. With a small child, a trail you can walk down quickly is better.' });
    else part('group', W.group, t.hi <= 3000 ? 1 : 0.8, { why: t.hi <= 3000 ? `You never sleep above ${num(t.hi)} m, which suits children.` : `The highest night is ${num(t.hi)} m: fine for children who climb slowly.` });
  } else if (a.group) {
    const guided = t.ra || t.gr === 'required';
    if (a.group === 'solo') part('group', W.group, guided ? 0.85 : 1, { care: guided ? 'On your own you still walk with a licensed guide. Sharing one with other trekkers cuts the cost.' : undefined });
    else part('group', W.group, 1, { why: a.group === 'friends' && guided ? 'In a group you share the guide, the porter and the permit paperwork.' : undefined });
  }

  // --- pace and fitness (safety: a cautious default at half weight when not answered)
  const level = a.level || 'steady';
  const fit = LEVEL_FIT[level][t.g];
  const gentleTooMuch = level === 'gentle' && t.g === 'moderate' && (t.hi >= 3700 || stats.longest > 7 || t.up);
  if (a.level && (fit === undefined || gentleTooMuch)) {
    const oneStep = level === 'steady' && t.g === 'strenuous';
    breaks('level', gentleTooMuch ? 'Moderate, but higher or longer days than a gentle walk.' : `A ${GRADE[t.g]} trek: harder than the walking you asked for.`, oneStep ? 'Choose "tough"' : '', { near: oneStep });
  } else {
    const hours = stats.walkingDays ? (stats.typical[0] === stats.typical[1] ? `${stats.typical[0]} hours` : `${stats.typical[0]} to ${stats.typical[1]} hours`) : '';
    part('level', a.level ? W.level : W.level / 2, a.level ? fit : NOT_SAID_LEVEL[t.g], a.level && fit >= 0.75 ? { why: `${GRADE[t.g][0].toUpperCase()}${GRADE[t.g].slice(1)}${hours ? `, with ${hours} of walking most days` : ''}: right for a ${level} walker.` } : {});
  }

  // --- altitude (safety: half weight and a gentle preference for lower nights when not answered)
  const limit = ALT_CHOICES.find((c) => c.id === a.alt)?.limit;
  if (limit && t.hi > limit) {
    const over = t.hi - limit;
    breaks('alt', `You sleep as high as ${num(t.hi)} m, above the ${num(limit)} m you chose.`, `Allow ${num(Math.ceil(t.hi / 100) * 100)} m`, { gap: over, near: over <= 400 });
  } else if (limit) part('alt', W.alt, 1, { why: `The highest night is ${num(t.hi)} m, within your limit.` });
  else part('alt', a.alt ? W.alt : W.alt / 2, t.hi < 3000 ? 1 : t.hi < 4000 ? 0.95 : t.hi < 5000 ? 0.85 : 0.75);

  // --- what they would like to see
  const wants = (a.likes || []).filter((x) => x !== 'quiet');
  if (wants.length) {
    const has = wants.filter((x) => t.tg?.[x]);
    const names = has.map((x) => t.tg[x]);
    part('likes', W.likes, has.length / wants.length, has.length ? { why: `It has what you asked for: ${listOf(names)}.` } : {});
  }
  if (a.likes?.includes('quiet') && t.cr) {
    const u = { quiet: 1, moderate: 0.6, busy: 0.15 }[t.cr];
    part('quiet', W.quiet, u, t.cr === 'quiet' ? { why: 'One of the quieter trails, even in the main seasons.' } : t.cr === 'busy' ? { care: 'A busy trail in the main seasons.' } : {});
  } else if (t.cr === 'busy' && (!a.month || PEAK.has(a.month))) parts.push({ key: 'crowd', w: 0, u: 1, care: `Busy${a.month ? ` in ${MONTHS[a.month - 1]}` : ' in the main seasons'}: book beds ahead.` });

  // --- flights
  if (a.fly === 'no' && t.fl) {
    if (t.rd) part('fly', W.fly, 0.4, { care: 'The usual plan flies in; going by road instead adds several days.' });
    else breaks('fly', 'It can only be reached by a mountain flight.', 'Allow a flight', { near: true });
  } else if (a.fly === 'no') part('fly', W.fly, 1, { why: 'No mountain flight: you reach it by road.' });

  // --- budget: what trekking companies publish for a guided trip (missing data stays neutral)
  const cap = BUDGET_CHOICES.find((c) => c.id === a.budget)?.cap;
  if (cap && t.pk) {
    if (t.pk[0] <= cap) part('budget', W.budget, t.pk[1] <= cap ? 1 : 0.8, { why: `Guided trips usually cost USD ${num(t.pk[0])} to ${num(t.pk[1])} a person.` });
    else breaks('budget', `Guided trips usually start at USD ${num(t.pk[0])} a person.`, `Allow USD ${num(Math.ceil(t.pk[0] / 100) * 100)}`, { gap: t.pk[0] - cap, near: t.pk[0] <= cap * 1.35 });
  } else if (cap) part('budget', W.budget / 2, 0.7);

  // --- what to watch for, whatever the answers
  // a current notice (flood damage, a closed bridge) weighs against a trek; a danger notice rules it out
  for (const n of t.nt || []) {
    if (n.l === 'danger') breaks('notice', `${n.t}.`, '', { w: 0 });
    else parts.push({ key: 'notice', w: 1.5, u: 0.55, care: n.t, rank: 0 });
  }
  if (t.ra) parts.push({ key: 'rules', w: 0, u: 1, care: 'A restricted area: a registered agency arranges the permit, and you walk with a licensed guide.', rank: 1 });
  else if (t.gr === 'required' && a.group !== 'solo') parts.push({ key: 'rules', w: 0, u: 1, care: 'A licensed guide is required on this route.', rank: 1 });
  if (t.hi >= 4000) parts.push({ key: 'height', w: 0, u: 1, care: `You sleep as high as ${num(t.hi)} m: the plan climbs slowly, with rest days.`, rank: 2 });
  if (t.fl) parts.push({ key: 'flight', w: 0, u: 1, care: `It starts with a mountain flight that weather often delays${a.stay ? `; the days above include ${plural(need.spare, 'spare day')}` : ': keep spare days'}.`, rank: 3 });
  if (t.cg && a.group !== 'family') parts.push({ key: 'camping', w: 0, u: 1, care: 'You sleep in tents: it needs a camping crew arranged by an agency.', rank: 4 });

  return { trek: t, parts, broken, stats, need };
}

/** Weighted average of the fits, 0..1. A trek with nothing to weigh scores a neutral 0.7. */
function scoreOf(parts) {
  const w = parts.reduce((s, p) => s + p.w, 0);
  return w ? parts.reduce((s, p) => s + p.w * p.u, 0) / w : 0.7;
}

/** The plain-words verdict on a score, used on cards instead of a percentage. */
export const fitLabel = (score) => (score >= 0.85 ? 'Great fit' : score >= 0.7 ? 'Good fit' : 'Worth a look');

function explain(r, a) {
  const why = r.parts
    .filter((p) => p.why && p.u >= 0.6)
    .sort((x, y) => y.w * y.u - x.w * x.u)
    .map((p) => p.why);
  const care = r.parts
    .filter((p) => p.care)
    .sort((x, y) => (x.rank ?? 9) - (y.rank ?? 9))
    .map((p) => p.care);
  // "fits 4 of your 5 answers": an answer fits when every part it decides fits well. A budget the
  // trek has no price for is left out rather than counted either way.
  const ANSWER = { time: 'stay', season: 'month', group: 'group', level: 'level', alt: 'alt', likes: 'likes', quiet: 'likes', fly: 'fly', budget: 'budget' };
  const worst = {};
  for (const p of r.parts) {
    const k = ANSWER[p.key];
    if (!k || p.w === 0 || (k === 'level' && !a.level) || (k === 'alt' && !a.alt) || (k === 'budget' && !r.trek.pk)) continue;
    worst[k] = Math.min(worst[k] ?? 1, p.u);
  }
  const of = answered(a) - (a.budget && !r.trek.pk ? 1 : 0);
  const fits = Math.min(of, Object.values(worst).filter((u) => u >= 0.7).length);
  return { why: [...new Set(why)].slice(0, 3), care: [...new Set(care)].slice(0, 3), fits, of };
}

/**
 * Keep the top of the list from being one valley [a per-region cap, the simplest form of
 * diversity re-ranking]: at most two of the first three picks and three of the first six from
 * one region. A trek held back keeps its place at the head of the rest. A cap, rather than a
 * score penalty, never lifts a weaker trek above a stronger one from a region not yet shown.
 */
const TIER = { 'Great fit': 0, 'Good fit': 1, 'Worth a look': 2 };

function vary(list, caps = [[3, 2], [6, 3]]) {
  const top = caps.at(-1)[0];
  const out = [];
  const held = [];
  const room = (r) => out.filter((o) => o.trek.r === r.trek.r).length < (caps.find(([n]) => out.length < n)?.[1] ?? Infinity);
  for (const r of list) {
    // a held trek never ends up below one with a weaker label
    while (held.length && TIER[held[0].label] < TIER[r.label] && out.length < top) out.push(held.shift());
    if (out.length >= top) break;
    if (room(r)) out.push(r);
    else held.push(r);
    // a held trek gets back in once the tighter cap no longer applies
    for (let i = 0; i < held.length && out.length < top; i++) if (room(held[i])) out.push(...held.splice(i--, 1));
  }
  return [...out, ...list.filter((r) => !out.includes(r))];
}

/**
 * Every trek, sorted into
 *   fits:  no broken requirement, best first (the top few varied by region)
 *   near:  one broken requirement that one change closes, best first
 *   other: the rest, each with what rules it out (for "why not this one?")
 */
export function match(treks, a) {
  const all = treks.map((tk) => {
    const r = check(tk, a);
    r.score = scoreOf(r.parts);
    // among near-equals, the well-trodden classics first: more lodges, clearer paths, more help
    // at hand, which matters most to someone who has not said much yet [judgement]
    r.score += tk.f ? 0.05 * Math.max(0, 1 - (tk.f - 1) / 12) : 0;
    Object.assign(r, explain(r, a));
    // "great" only when every answer fits; a trek that strains one answer is at best "good"
    r.label = r.fits < r.of && r.score >= 0.85 ? 'Good fit' : fitLabel(r.score);
    return r;
  });
  // with nothing said yet there is nothing to rank by, so the classics lead
  // on equal scores: with a stay given, the trek that makes more of it; otherwise the shorter one
  const tie = a.stay ? (x, y) => y.need.comfortable - x.need.comfortable : (x, y) => x.trek.d - y.trek.d;
  // the label first, so a "Good fit" never sits above a "Great fit"; then the score
  const byScore = answered(a) ? (x, y) => TIER[x.label] - TIER[y.label] || y.score - x.score || tie(x, y) : (x, y) => (x.trek.f || 99) - (y.trek.f || 99) || x.trek.n.localeCompare(y.trek.n);
  const passed = all.filter((r) => !r.broken.length).sort(byScore);
  // the re-rank works on scores, so it only runs once there is something to score by
  const fits = answered(a) ? vary(passed) : passed;
  const near = all.filter((r) => r.broken.length === 1 && r.broken[0].near).sort(byScore);
  const other = all.filter((r) => !fits.includes(r) && !near.includes(r)).sort((x, y) => x.trek.n.localeCompare(y.trek.n));
  return { fits, near, other, answered: answered(a) };
}

/** A short line of what the visitor said, for the top of the results. */
export function saidLine(a) {
  const bits = [];
  if (a.stay) bits.push(`${a.stay} days in Nepal`);
  else if (a.days) bits.push(`${DAY_CHOICES.find((c) => c.id === a.days).sub} on the trail`);
  if (a.month) bits.push(MONTHS[a.month - 1]);
  const g = GROUP_CHOICES.find((c) => c.id === a.group);
  if (g) bits.push(a.group === 'family' && a.kids ? `children ${KID_CHOICES.find((k) => k.id === a.kids).label.toLowerCase()}` : g.short.toLowerCase());
  if (a.level) bits.push(`${a.level} walking`);
  const alt = ALT_CHOICES.find((c) => c.id === a.alt);
  if (alt) bits.push(alt.id === 'high' ? 'any height' : alt.label.toLowerCase());
  if (a.likes?.length) bits.push(listOf(a.likes.map((id) => LIKE_CHOICES.find((c) => c.id === id).label.toLowerCase())));
  if (a.fly === 'no') bits.push('no flights');
  const b = BUDGET_CHOICES.find((c) => c.id === a.budget);
  if (b) bits.push(b.label.toLowerCase());
  return bits;
}
