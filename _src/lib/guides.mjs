// Guide profiles: the sums behind the stars. Ratings are always worked out from the reviews a
// profile actually shows, never typed in, so the number of stars and the number of reviews can
// never disagree with what a visitor can read.

export const LEVELS = { native: 'Native', fluent: 'Fluent', good: 'Good', conversational: 'Conversational', basic: 'Basic' };

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Everything a profile shows about its reviews: the average (one decimal), how many reviews,
 * how many of each star from 5 down to 1, and the average of each sub-score that reviewers gave.
 */
export function ratingSummary(reviews = [], scoreIds = []) {
  const count = reviews.length;
  const stars = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: reviews.filter((r) => r.rating === s).length }));
  const average = count ? round1(reviews.reduce((sum, r) => sum + r.rating, 0) / count) : 0;
  const scores = scoreIds.map((id) => {
    const given = reviews.map((r) => r.scores?.[id]).filter((v) => Number.isFinite(v));
    return { id, average: given.length ? round1(given.reduce((a, b) => a + b, 0) / given.length) : 0, count: given.length };
  });
  return { average, count, stars, scores };
}

/** "4.8" or "5.0": always one decimal, so a list of guides lines up. */
export const ratingText = (n) => n.toFixed(1);

/** Whole years of guiding by a reference month ("2026-12"), so a rebuild next year gives the same page. */
export const yearsGuiding = (since, asOf) => Math.max(0, Number(String(asOf).slice(0, 4)) - since);

/** The guides that lead a trek, best rated first. */
export function guidesForTrek(guides, trekSlug) {
  return guides.filter((g) => g.treks.includes(trekSlug)).sort((a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count);
}

/** A rough guide fee for a trip: days x day rate, before the tip. */
export const guideFee = (rateUsd, days) => (Number.isFinite(days) && days > 0 ? rateUsd * days : 0);
