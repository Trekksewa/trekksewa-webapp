import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ratingSummary, ratingText, yearsGuiding, guidesForTrek, guideFee } from '../../lib/guides.mjs';

const doc = JSON.parse(readFileSync(new URL('../../content/guides.json', import.meta.url), 'utf8'));
const ids = doc.scores.map((s) => s.id);

test('a rating is worked out from the reviews shown', () => {
  const reviews = [
    { rating: 5, scores: { safety: 5, value: 4 } },
    { rating: 4, scores: { safety: 4 } },
    { rating: 5, scores: { safety: 5, value: 5 } },
  ];
  const s = ratingSummary(reviews, ['safety', 'value']);
  assert.equal(s.count, 3);
  assert.equal(s.average, 4.7);
  assert.deepEqual(s.stars.map((x) => x.count), [2, 1, 0, 0, 0]);
  assert.deepEqual(s.scores, [
    { id: 'safety', average: 4.7, count: 3 },
    { id: 'value', average: 4.5, count: 2 },
  ]);
  assert.equal(ratingText(5), '5.0');
});

test('no reviews means no rating, not a zero-star guide', () => {
  const s = ratingSummary([], ids);
  assert.equal(s.count, 0);
  assert.equal(s.average, 0);
});

test('years of guiding do not change when the site is rebuilt later', () => {
  assert.equal(yearsGuiding(2011, '2026-12'), 15);
  assert.equal(yearsGuiding(2030, '2026-12'), 0);
});

test('every sample guide has reviews of treks they lead, and a counted rating', () => {
  assert.ok(doc.guides.length >= 8);
  for (const g of doc.guides) {
    const s = ratingSummary(g.reviews, ids);
    assert.ok(s.count >= 3, `${g.slug} needs at least three reviews`);
    assert.ok(s.average >= 1 && s.average <= 5);
    for (const r of g.reviews) assert.ok(g.treks.includes(r.trek), `${g.slug}: review of ${r.trek}, which ${g.pronoun} does not lead`);
  }
});

test('guides for a trek come best rated first', () => {
  const guides = doc.guides.map((g) => ({ ...g, rating: ratingSummary(g.reviews, ids) }));
  const ebc = guidesForTrek(guides, 'everest-base-camp');
  assert.ok(ebc.length >= 2);
  for (let i = 1; i < ebc.length; i++) assert.ok(ebc[i - 1].rating.average >= ebc[i].rating.average);
  assert.equal(guideFee(40, 12), 480);
  assert.equal(guideFee(40, 0), 0);
});
