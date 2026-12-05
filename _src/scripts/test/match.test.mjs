import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripDays, readAnswers, answerParams, answered, check, match, saidLine } from '../../lib/match.mjs';

// a small cast of treks in the shape of data/treks.json
const day = (h, extra = {}) => ({ t: 'x', to: 'y', a: 2000, h, k: 'trek', ...extra });
const days = (n, h = [4, 5]) => Array.from({ length: n }, () => day(h));
const trek = (over) => ({
  s: 'x', n: 'X', r: 'annapurna', rn: 'Annapurna', d: 5, dr: [4, 6], g: 'easy', st: ['teahouse'],
  best: [3, 4, 10, 11], good: [2, 5, 9, 12], p: [], ra: 0, gr: 'optional', hi: 2800, gs: 'pokhara', cr: 'quiet', tg: {}, nt: [], it: days(5), ...over,
});
const poonHill = trek({ s: 'poon-hill', n: 'Poon Hill', d: 5, dr: [4, 6], hi: 2860, f: 6, cr: 'busy', tg: { culture: 'Ghorepani' } });
const abc = trek({ s: 'abc', n: 'ABC', d: 9, dr: [7, 11], g: 'moderate', hi: 4130, gr: 'required', f: 2, cr: 'busy', tg: { basecamp: 'Annapurna Base Camp' }, it: days(9, [5, 6]) });
const ebc = trek({ s: 'ebc', n: 'EBC', r: 'everest', rn: 'Everest', d: 12, dr: [12, 15], g: 'challenging', hi: 5164, fl: 1, gs: 'kathmandu', f: 1, cr: 'busy', tg: { basecamp: 'Everest Base Camp' }, it: [...days(10, [5, 6]), day([2, 3], { k: 'acclimatization' })] });
const mustang = trek({ s: 'mustang', n: 'Upper Mustang', r: 'mustang', rn: 'Mustang', d: 12, dr: [10, 14], g: 'moderate', hi: 3810, ra: 1, gr: 'required', best: [5, 6, 7, 8, 9], good: [4, 10], it: days(12, [5, 6]) });
const dolpo = trek({ s: 'dolpo', n: 'Upper Dolpo', r: 'dolpo', rn: 'Dolpo', d: 21, dr: [18, 24], g: 'strenuous', hi: 4900, ra: 1, cg: 1, st: ['camping'], gr: 'required', fl: 1, it: days(21, [6, 7]) });
const langtang = trek({ s: 'langtang', n: 'Langtang', r: 'langtang', rn: 'Langtang', d: 7, dr: [6, 9], g: 'moderate', hi: 3870, gs: 'kathmandu', cr: 'moderate', it: days(7, [5, 6]) });
const all = [poonHill, abc, ebc, mustang, dolpo, langtang];
const ids = (list) => list.map((r) => r.trek.s);
const find = (res, s) => [...res.fits, ...res.near, ...res.other].find((r) => r.trek.s === s);

test('days in Nepal: arrival, a rest day, transfers, the trek, spare days and departure', () => {
  // Kathmandu start by road: land, rest, 7 on the trail, 1 spare, fly home
  assert.deepEqual(tripDays(langtang), { tight: 9, comfortable: 11, spare: 1, transfer: 0 });
  // a Pokhara start adds the trip there and back
  assert.deepEqual(tripDays(abc), { tight: 13, comfortable: 15, spare: 1, transfer: 2 });
  // a mountain flight keeps two spare days in season and three in the monsoon
  assert.equal(tripDays(ebc, 11).spare, 2);
  assert.equal(tripDays(ebc, 7).spare, 3);
  assert.equal(tripDays(ebc, 11).comfortable, 1 + 12 + 1 + 1 + 2);
});

test('answers survive the round trip through the address, and junk is dropped', () => {
  const a = readAnswers('stay=18&month=10&group=family&kids=young&level=steady&alt=mid&likes=lakes,quiet,nonsense,lakes&fly=no&budget=2000');
  assert.deepEqual(a, { stay: 18, days: '', month: 10, group: 'family', kids: 'young', level: 'steady', alt: 'mid', likes: ['lakes', 'quiet'], fly: 'no', budget: '2000' });
  assert.deepEqual(readAnswers(answerParams(a)), a);
  const junk = readAnswers('stay=900&month=13&group=aliens&level=&fly=yes');
  assert.equal(answered(junk), 0);
  // children only go with a family, and days in Nepal replace the old trail-days answer
  assert.equal(answerParams({ ...a, group: 'couple' }).get('kids'), null);
  assert.equal(answerParams({ ...a, days: 'week' }).get('days'), null);
});

test('too few days rules a trek out; up to three short is a near miss that says "Add N days"', () => {
  const short = check(abc, { stay: 11 });
  assert.equal(short.broken.length, 1);
  assert.deepEqual([short.broken[0].near, short.broken[0].fix], [true, 'Add 2 days']);
  assert.equal(check(abc, { stay: 9 }).broken[0].near, false);
  // between tight and comfortable it fits, with a warning about spare days
  const tight = check(abc, { stay: 13 });
  assert.equal(tight.broken.length, 0);
  assert.match(tight.parts.find((p) => p.key === 'time').care, /no spare day/);
  // and that warning comes before the ones every trek carries
  assert.match(match([abc], { stay: 13 }).fits[0].care[0], /no spare day/);
});

test('a long stay ranks a long trek above a short one', () => {
  const res = match([poonHill, abc], { stay: 21, month: 10 });
  assert.deepEqual(ids(res.fits), ['abc', 'poon-hill']);
  assert.ok(res.fits[0].why.some((w) => /of your 21 days/.test(w)));
});

test('a gentle walker is never offered a high or hard trek', () => {
  const res = match(all, { level: 'gentle', month: 10 });
  assert.deepEqual(ids(res.fits), ['poon-hill']);
  assert.match(find(res, 'abc').broken[0].text, /higher or longer/);
});

test('in the monsoon the rain-shadow trek leads and the rest step aside', () => {
  const res = match(all, { month: 7 });
  assert.equal(res.fits[0].trek.s, 'mustang');
  assert.ok(!ids(res.fits).includes('abc'));
  // July has no good month next to it for ABC, so it is not even a near miss
  assert.ok(!ids(res.near).includes('abc'));
  // early October gets a warning on treks that are wet in summer
  assert.ok(check(abc, { month: 10 }).parts.some((p) => /monsoon/.test(p.care || '')));
});

test('children: grade, sleeping height by age, and long days rule treks out', () => {
  const under3 = match(all, { group: 'family', kids: 'baby' });
  assert.deepEqual(ids(under3.fits), []); // Poon Hill sleeps at 2,860 m, above 2,500 m
  assert.match(find(under3, 'poon-hill').broken[0].text, /under 3/);
  const young = match(all, { group: 'family', kids: 'young' });
  assert.deepEqual(ids(young.fits), ['poon-hill']);
  // eight and over: altitude as for adults, but still no hard grades or long days
  const school = match(all, { group: 'family', kids: 'school' });
  assert.deepEqual(ids(school.fits).sort(), ['abc', 'langtang', 'mustang', 'poon-hill']);
  assert.ok(ids(school.other).includes('ebc') && ids(school.other).includes('dolpo'));
  // no child's age given: treated as 8 to 12
  assert.deepEqual(ids(match(all, { group: 'family' }).fits).sort(), ids(school.fits).sort());
  // a long day is a warning to split it; a very long one rules the trek out
  const longDay = { ...poonHill, s: 'long-day', it: [...days(3), day([5, 7])] };
  const veryLong = { ...poonHill, s: 'very-long', it: [...days(3), day([8, 10])] };
  const kids = { group: 'family', kids: 'school' };
  assert.equal(check(longDay, kids).broken.length, 0);
  assert.match(match([longDay], kids).fits[0].care[0], /split it/);
  assert.match(check(veryLong, kids).broken[0].text, /too long/);
  assert.equal(check(veryLong, { group: 'family', kids: 'teen' }).broken.length, 0);
  // safety rules for children are never offered as a "one change" fix
  assert.ok(!school.near.some((r) => r.broken[0].key === 'group'));
});

test('an altitude limit a little too low gives a near miss; far too low does not', () => {
  const r = check(abc, { alt: 'mid' });
  assert.deepEqual([r.broken[0].near, r.broken[0].fix], [true, 'Allow 4,200 m']);
  assert.equal(check(ebc, { alt: 'mid' }).broken[0].near, false);
});

test('no flights: a trek with a road option stays, a flight-only one is one change away', () => {
  const withRoad = { ...ebc, s: 'ebc-road', rd: 1, g: 'moderate' };
  const a = { fly: 'no' };
  assert.equal(check(withRoad, a).broken.length, 0);
  assert.ok(check(withRoad, a).parts.some((p) => /by road instead/.test(p.care || '')));
  const res = match([ebc, poonHill], a);
  assert.deepEqual(ids(res.near), ['ebc']);
  assert.equal(res.near[0].broken[0].fix, 'Allow a flight');
});

test('no fix ever shortens a trek or speeds up the climb', () => {
  const asks = [{ stay: 8 }, { stay: 12, month: 7 }, { alt: 'low' }, { level: 'steady' }, { fly: 'no' }, { budget: '1000' }];
  for (const a of asks) {
    for (const r of match(all.map((t) => ({ ...t, pk: [1200, 2400] })), a).near) {
      assert.doesNotMatch(r.broken[0].fix, /fewer|faster|skip|shorter/i);
    }
  }
});

test('"Great fit" only when every answer fits', () => {
  const res = match(all, { stay: 21, month: 10, level: 'steady' });
  const great = res.fits.filter((r) => r.label === 'Great fit');
  assert.ok(great.length > 0);
  for (const r of great) assert.equal(r.fits, r.of);
  for (const r of res.fits) assert.ok(r.fits <= r.of && r.of === 3);
  // and the labels never go up as you read down the list, whatever the region cap does
  const tier = { 'Great fit': 0, 'Good fit': 1, 'Worth a look': 2 };
  for (const a of [{ stay: 10, month: 4, group: 'family', kids: 'young' }, { stay: 21, month: 10, level: 'steady' }, { month: 3, likes: ['lakes'] }]) {
    const labels = match(all, a).fits.map((r) => tier[r.label]);
    assert.deepEqual(labels, [...labels].sort((x, y) => x - y));
  }
});

test('a warning notice counts against a trek and is shown first; a danger notice rules it out', () => {
  const warned = { ...langtang, s: 'warned', nt: [{ l: 'warn', t: 'A bridge is out above Lama Hotel' }] };
  const shut = { ...langtang, s: 'shut', nt: [{ l: 'danger', t: 'The trail is closed by a landslide' }] };
  const res = match([langtang, warned, shut], { month: 10, level: 'steady' });
  assert.deepEqual(ids(res.fits), ['langtang', 'warned']);
  assert.equal(res.fits[1].care[0], 'A bridge is out above Lama Hotel');
  assert.ok(ids(res.other).includes('shut'));
});

test('with nothing answered the classics lead, in featured order', () => {
  const res = match(all, {});
  assert.equal(res.answered, 0);
  assert.deepEqual(ids(res.fits).slice(0, 3), ['ebc', 'abc', 'poon-hill']);
});

test('the top of the list is not all one region', () => {
  // four equally good treks, three from one valley: at most two of them make the first three
  const twin = (s, r = 'annapurna') => ({ ...poonHill, s, n: s, r, f: undefined });
  const res = match([twin('a1'), twin('a2'), twin('a3'), twin('elsewhere', 'langtang')], { month: 10 });
  assert.deepEqual(ids(res.fits), ['a1', 'a2', 'elsewhere', 'a3']);
  // a cap never lifts a weaker trek from a new region above a stronger one when the cap is not hit
  const weaker = { ...twin('weaker', 'langtang'), best: [11], good: [10] };
  assert.deepEqual(ids(match([twin('a1'), weaker, twin('a2')], { month: 10 }).fits), ['a1', 'a2', 'weaker']);
});

test('the summary of answers reads as plain words', () => {
  assert.deepEqual(saidLine(readAnswers('stay=14&month=11&group=family&kids=young&likes=lakes')), ['14 days in Nepal', 'November', 'children 3 to 7', 'mountain lakes']);
});
