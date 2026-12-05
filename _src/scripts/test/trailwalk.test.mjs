import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, BRIDGE, STOPS, SLOTS, OPEN_SLOT, AD_THEMES, groundY, adRuns, adState, adsFor, altitudeAt, stopAt, worldX, walkerAt, progressAt } from '../../lib/trailwalk.mjs';

test('the trail has no steps or gaps the walker could fall through', () => {
  for (let x = 0; x < WORLD.w; x++) {
    const jump = Math.abs(groundY(x + 1) - groundY(x));
    assert.ok(jump < 0.5, `trail jumps ${jump.toFixed(2)} units at x=${x}`);
  }
  // the bridge sags below both of its ends, and the trail climbs overall
  const mid = groundY((BRIDGE.x0 + BRIDGE.x1) / 2);
  assert.ok(mid > groundY(BRIDGE.x0) && mid > groundY(BRIDGE.x1));
  assert.ok(groundY(WORLD.w) < groundY(0));
});

test('the walk keeps the advice it gives about sleeping height', () => {
  for (let i = 1; i < STOPS.length; i++) {
    const a = STOPS[i - 1];
    const b = STOPS[i];
    assert.ok(b.x > a.x && b.day > a.day, `${b.id} comes after ${a.id}`);
    // above 3,000 m, no more than 500 m higher each night
    if (b.alt > 3000) assert.ok((b.alt - Math.max(a.alt, 3000)) / (b.day - a.day) <= 500, `${a.id} to ${b.id} climbs too fast`);
  }
  for (const s of STOPS) {
    assert.ok(s.title && s.text);
    assert.ok(s.cta || (s.link && s.link[0] && s.link[1]), `${s.id} needs a link or the closing buttons`);
  }
});

test('altitude and the caption follow the walker', () => {
  assert.equal(altitudeAt(0), STOPS[0].alt);
  assert.equal(altitudeAt(WORLD.w), STOPS.at(-1).alt);
  for (const s of STOPS) assert.equal(altitudeAt(s.x), s.alt);
  assert.equal(stopAt(0), -1);
  let last = -1;
  for (let x = 0; x <= WORLD.w; x += 10) {
    const i = stopAt(x);
    assert.ok(i >= last, 'captions never go backwards as the walker goes forwards');
    last = i;
  }
  assert.equal(last, STOPS.length - 1);
});

test('progress and position are two views of the same walk, on any screen', () => {
  for (const [W, H] of [[1440, 836], [375, 680], [768, 900], [2560, 1300], [1920, 560], [3440, 900]]) {
    for (const p of [0, 0.25, 0.5, 0.9, 1]) {
      assert.ok(Math.abs(progressAt(worldX(p, W, H), W, H) - p) < 1e-9);
    }
    // the walk starts before the first stop and ends after base camp
    assert.ok(worldX(0, W, H) < STOPS[0].x - 160);
    assert.ok(worldX(1, W, H) >= STOPS.at(-1).x - 160, `base camp is reached on a ${W} x ${H} screen`);
    // and the walker stays on screen
    assert.ok(walkerAt(1, W, H) < 0.9);
  }
  // an ordinary screen keeps the walker in one place
  assert.equal(walkerAt(1, 1440, 836), walkerAt(0, 1440, 836));
});

test('banner places: every one has an honest placeholder and sits off the stops', () => {
  assert.equal(new Set(SLOTS.map((s) => s.id)).size, SLOTS.length);
  for (const s of SLOTS) {
    assert.ok(s.x > 0 && s.x < WORLD.w);
    assert.ok(OPEN_SLOT[s.id] && AD_THEMES.includes(OPEN_SLOT[s.id].theme), `${s.id} has a placeholder`);
  }
});

test('an ad runs between its dates, inclusive, and only in its own place', () => {
  const ad = { advertiser: 'A', headline: 'H', cta: 'Go', url: 'https://example.com', from: '2027-03-01', until: '2027-03-31' };
  assert.equal(adRuns(ad, '2027-02-28'), false);
  assert.equal(adRuns(ad, '2027-03-01'), true);
  assert.equal(adRuns(ad, '2027-03-31'), true);
  assert.equal(adRuns(ad, '2027-04-01'), false);
  assert.equal(adRuns({ ...ad, from: undefined, until: undefined }, '2030-01-01'), true);
  assert.equal(adRuns(null, '2027-03-10'), false);
  assert.deepEqual(['2027-02-01', '2027-03-10', '2027-05-01'].map((d) => adState(ad, d)), ['upcoming', 'running', 'ended']);
  assert.equal(adState(null, '2027-03-10'), 'none');
  const slots = adsFor({ slots: { bridge: ad, nowhere: ad } }, '2027-03-10');
  assert.equal(slots.length, SLOTS.length);
  assert.deepEqual(slots.filter((s) => s.ad).map((s) => s.id), ['bridge']);
  assert.ok(adsFor({ slots: { bridge: ad } }, '2027-04-02').every((s) => s.ad === null));
});
