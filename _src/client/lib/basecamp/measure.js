// Heights and distances on the 3D map: walking distances along the mapped trail between two
// places, and the measuring tool that draws a line over the ground between points you choose.
// The ground is in true metres (x east, z south, y up), so distances come straight from it.

import * as THREE from 'three';
import { trackLine } from './parts.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Walk a list of ground points, sampling the ground every `step` metres between them.
 * Returns the samples with the distance walked so far, and the totals: slope distance,
 * climb and descent. Climb ignores wobbles under `noise` metres, as the height model has some.
 */
export function walkOver(ground, points, { step = 12, noise = 4 } = {}) {
  const samples = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    if (i === 0) {
      samples.push(a.clone());
      continue;
    }
    const b = points[i - 1];
    const n = Math.max(1, Math.ceil(flat(a, b) / step));
    for (let k = 1; k <= n; k++) {
      const x = b.x + ((a.x - b.x) * k) / n;
      const z = b.z + ((a.z - b.z) * k) / n;
      samples.push(new THREE.Vector3(x, k === n ? a.y : ground.heightAt(x, z), z));
    }
  }
  let along = 0;
  let climb = 0;
  let descent = 0;
  let anchor = samples[0]?.y ?? 0;
  const profile = [[0, anchor]];
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1], samples[i]];
    along += Math.hypot(flat(a, b), b.y - a.y);
    if (b.y - anchor > noise) {
      climb += b.y - anchor;
      anchor = b.y;
    } else if (anchor - b.y > noise) {
      descent += anchor - b.y;
      anchor = b.y;
    }
    profile.push([along, b.y]);
  }
  return { samples, along, climb, descent, profile };
}

/**
 * The mapped trail as a network: every leg of the walk, sampled finely, with legs joined where
 * they meet. `between(a, b)` gives the shortest walk on it between two ground points.
 */
export class Trail {
  constructor(ground, legs) {
    this.ground = ground;
    this.nodes = [];
    this.links = [];
    for (const leg of legs) {
      const pts = leg.filter(([lat, lon]) => ground.inside(lon, lat)).map(([lat, lon]) => ground.at(lon, lat));
      if (pts.length < 2) continue;
      const { samples } = walkOver(ground, pts, { step: 15 });
      let prev = -1;
      for (const p of samples) {
        const id = this.nodes.push(p) - 1;
        this.links.push([]);
        if (prev >= 0) this.join(prev, id);
        prev = id;
      }
    }
    // legs drawn separately meet at villages and camps: join points closer than 30 m
    for (let i = 0; i < this.nodes.length; i++)
      for (let j = i + 1; j < this.nodes.length; j++) if (!this.links[i].some(([k]) => k === j) && flat(this.nodes[i], this.nodes[j]) < 30) this.join(i, j);
  }

  join(i, j) {
    const [a, b] = [this.nodes[i], this.nodes[j]];
    const d = Math.hypot(flat(a, b), b.y - a.y);
    this.links[i].push([j, d]);
    this.links[j].push([i, d]);
  }

  nearest(p) {
    let best = [Infinity, -1];
    this.nodes.forEach((n, i) => {
      const d = flat(n, p);
      if (d < best[0]) best = [d, i];
    });
    return best;
  }

  /** How far a point is from the trail, in metres. */
  gap(p) {
    return this.nearest(p)[0];
  }

  /** The shortest walk between two points near the trail: { along, climb, descent } or null. */
  between(a, b) {
    const [ga, from] = this.nearest(a);
    const [gb, to] = this.nearest(b);
    if (from < 0 || ga > 200 || gb > 200) return null;
    const dist = new Float64Array(this.nodes.length).fill(Infinity);
    const prev = new Int32Array(this.nodes.length).fill(-1);
    const done = new Uint8Array(this.nodes.length);
    dist[from] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === to) break;
      done[u] = 1;
      for (const [v, d] of this.links[u])
        if (dist[u] + d < dist[v]) {
          dist[v] = dist[u] + d;
          prev[v] = u;
        }
    }
    if (dist[to] === Infinity) return null;
    const path = [];
    for (let k = to; k >= 0; k = prev[k]) path.unshift(this.nodes[k]);
    const { along, climb, descent } = walkOver(this.ground, path, { step: 1e9 });
    return { along, climb, descent };
  }
}

/** The measuring tool: a line over the ground through the points chosen so far. */
export class Ruler {
  constructor(ground, { width, dim }) {
    Object.assign(this, { ground, width, dim });
    this.points = [];
    this.root = new THREE.Group();
    this.root.userData.skip = true;
    this.line = null;
    this.dots = new THREE.Group();
    this.dotShape = new THREE.SphereGeometry(1, 16, 10);
    this.dotPaint = [new THREE.MeshBasicMaterial({ color: '#ffffff' }), new THREE.MeshBasicMaterial({ color: '#ffd166' })];
    this.root.add(this.dots);
  }

  /** Keep the dots a steady size on screen as the view zooms. */
  resize(width) {
    for (const d of this.dots.children) d.scale.setScalar(width * 4.5);
  }

  add(p) {
    this.points.push(p.clone());
    this.redraw();
  }

  undo() {
    this.points.pop();
    this.redraw();
  }

  clear() {
    this.points = [];
    this.redraw();
  }

  redraw() {
    if (this.line) {
      this.root.remove(this.line);
      this.line.geometry.dispose();
      this.line.material.dispose();
      this.line = null;
    }
    this.dots.clear();
    this.points.forEach((p, i) => {
      const dot = new THREE.Mesh(this.dotShape, this.dotPaint[i === 0 ? 0 : 1]);
      dot.position.copy(p).setY(p.y + 4);
      dot.scale.setScalar(this.width.value * 4.5);
      this.dots.add(dot);
    });
    this.result = this.points.length ? walkOver(this.ground, this.points) : null;
    if (this.points.length < 2) return;
    const lifted = this.result.samples.map((s) => s.clone().setY(s.y + 3));
    this.line = trackLine(lifted, { colour: '#ffd166', width: this.width, dim: this.dim });
    this.line.renderOrder = 2;
    this.root.add(this.line);
  }

  /** What the measurement says so far, for the panel. */
  summary() {
    const r = this.result;
    if (!r) return { count: 0 };
    const ys = r.profile.map(([, y]) => y);
    const [first, last] = [this.points[0], this.points.at(-1)];
    return {
      count: this.points.length,
      along: r.along,
      straight: Math.hypot(flat(first, last), last.y - first.y),
      flat: flat(first, last),
      rise: last.y - first.y,
      climb: r.climb,
      descent: r.descent,
      high: Math.max(...ys),
      low: Math.min(...ys),
      heights: this.points.map((p) => p.y),
      profile: r.profile,
    };
  }
}
