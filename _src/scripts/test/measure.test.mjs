import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { walkOver, Trail } from '../../client/lib/basecamp/measure.js';
import { Ground } from '../../client/lib/basecamp/terrain.js';

// a made-up ground: a slope rising 1 m for every 10 m east, and a bump in the middle
const slope = { heightAt: (x) => 5000 + x / 10 };
const bump = { heightAt: (x) => 5000 + Math.max(0, 50 - Math.abs(x - 500) / 2) };
const on = (g, x, z = 0) => new THREE.Vector3(x, g.heightAt(x, z), z);

test('a measured line follows the ground, so it is longer than its map distance', () => {
  const r = walkOver(slope, [on(slope, 0), on(slope, 1000)]);
  assert.ok(Math.abs(r.along - Math.hypot(1000, 100)) < 0.5);
  assert.ok(Math.abs(r.climb - 100) < 5);
  assert.equal(r.descent, 0);
  assert.equal(r.profile.at(-1)[1], 5100);
});

test('climb and drop count both sides of a hill, ignoring tiny wobbles', () => {
  const r = walkOver(bump, [on(bump, 0), on(bump, 1000)]);
  assert.ok(Math.abs(r.climb - 50) < 5, `climb ${r.climb}`);
  assert.ok(Math.abs(r.descent - 50) < 5, `descent ${r.descent}`);
  const flat = walkOver({ heightAt: (x) => 5000 + Math.sin(x) * 1.5 }, [new THREE.Vector3(0, 5000, 0), new THREE.Vector3(800, 5000, 0)]);
  assert.equal(flat.climb, 0);
});

test('the walk between two places goes along the trail, joining legs that meet', () => {
  // a fake ground in plain metres: points are [metres north, metres east], as trails are [lat, lon]
  const ground = { heightAt: slope.heightAt, inside: () => true, at: (lon, lat) => on(slope, lon, -lat) };
  // an L-shaped trail, 600 m east then 800 m north, drawn as two legs that nearly touch at the corner
  const trail = new Trail(ground, [
    [[0, 0], [0, 600]],
    [[0, 605], [800, 605]],
  ]);
  const walk = trail.between(on(slope, 0, 0), on(slope, 600, -605));
  assert.ok(walk, 'the legs are joined');
  assert.ok(walk.along > 1190 && walk.along < 1230, `along ${walk.along}`);
  assert.equal(trail.between(on(slope, 0, 0), on(slope, 5000, -5000)), null, 'nowhere near the trail');
});

test('ground positions turn back into the same longitude and latitude', () => {
  const g = new Ground({ area: { z: 13, x: 6070, y: 3430, w: 4, h: 3 }, grid: [64, 48] }, { step: 1 });
  for (const [lon, lat] of [[86.85, 27.9992], [86.8, 27.95], [86.9, 28.02]]) {
    const [x, z] = g.xz(lon, lat);
    const [lon2, lat2] = g.lonLat(x, z);
    assert.ok(Math.abs(lon - lon2) < 1e-9 && Math.abs(lat - lat2) < 1e-9);
  }
});
