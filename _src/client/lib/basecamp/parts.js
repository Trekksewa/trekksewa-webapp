// Small building blocks for the 3D base camp view: materials that light up at night, batches of
// repeated objects, prayer flags, lamps, and soft puffs for cloud, smoke and blown snow.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The same "random" layout every visit. */
export const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Give a whole shape one colour, so several shapes can be merged into one object. */
export function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  g.deleteAttribute('uv');
  return g;
}
export const merge = (...parts) => mergeGeometries(parts);
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Matt surface that can shine in its own colour after dark. `lit` is how strongly. */
export function matt(glow, { lit = 0, perItem = false, ...options } = {}) {
  const mat = new THREE.MeshLambertMaterial(options);
  if (!lit) return mat;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uGlow = glow;
    if (perItem) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit;\nvarying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGlow;\n${perItem ? 'varying float vLit;' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * ${(+lit).toFixed(2)}${perItem ? ' * vLit' : ''};`);
  };
  mat.customProgramCacheKey = () => `matt-${lit}-${perItem}`;
  return mat;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
export const place = (pos, { turn = 0, tiltX = 0, tiltZ = 0, size = 1 } = {}) => {
  if (typeof size === 'number') S.set(size, size, size);
  else S.set(...size);
  return M.compose(pos, Q.setFromEuler(E.set(tiltX, turn, tiltZ, 'YXZ')), S).clone();
};

/** Many copies of one shape, drawn in one go. Each copy can belong to a clickable place. */
export class Batch {
  constructor(geo, mat) {
    Object.assign(this, { geo, mat, items: [] });
  }
  add(pos, { colour, lit = 1, id, ...pose } = {}) {
    this.items.push({ m: place(pos, pose), colour, lit, id });
  }
  build() {
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, this.items.length);
    const lit = new Float32Array(this.items.length);
    const c = new THREE.Color();
    this.items.forEach((it, i) => {
      mesh.setMatrixAt(i, it.m);
      if (it.colour !== undefined) mesh.setColorAt(i, c.set(it.colour));
      lit[i] = it.lit;
    });
    this.geo.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
    mesh.userData.ids = this.items.map((it) => it.id);
    mesh.computeBoundingSphere();
    return mesh;
  }
}

/** Strings of prayer flags: blue, white, red, green, yellow, in that order, moving in the wind. */
export function prayerFlags(strings, time, { size = 1 } = {}) {
  const FLAGS = ['#2b62b8', '#f2f2ec', '#c8323a', '#2f8a4e', '#eebb2d'].map((h) => new THREE.Color(h));
  const pos = [];
  const col = [];
  const free = [];
  const rope = [];
  for (const [a, b, sag] of strings) {
    const length = a.distanceTo(b);
    const n = Math.max(5, Math.round(length / (size * 1.25)));
    const along = b.clone().sub(a).setY(0).normalize().multiplyScalar(size * 0.46);
    const at = (t) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * sag);
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n);
      const c = FLAGS[i % 5];
      const corner = (k, down) => [p.x + along.x * k, p.y - down * size, p.z + along.z * k];
      pos.push(...corner(-1, 0), ...corner(-1, 1), ...corner(1, 0), ...corner(1, 0), ...corner(-1, 1), ...corner(1, 1));
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
      free.push(0, 1, 0, 0, 1, 1);
      rope.push(...at(i / n).toArray(), ...at((i + 1) / n).toArray());
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aFree', new THREE.Float32BufferAttribute(free, 1));
  // lit from above on both sides: thin cloth lets the light through
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFree;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat gust = sin(uTime * 5.0 + position.x * 0.7 + position.z * 0.5) * 0.5 + 0.6;\ntransformed += vec3(0.75, 0.35, 0.25) * aFree * gust * ${size.toFixed(2)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => `flags-${size}`;
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(rope, 3));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat), new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0x6b6459 })));
  return group;
}

/** A path drawn on the ground. It keeps a readable width however far away the camera is. */
export function trackLine(points, { colour, dashes = 0, width, dim }) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, points.length * 2, 0.01, 6);
  const mat = new THREE.MeshBasicMaterial({ color: colour });
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uWidth = width;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWidth;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uWidth;');
    s.uniforms.uDim = dim;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDim;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= uDim;\n${dashes ? `if (fract(vUv.x * ${dashes.toFixed(1)}) > 0.58) discard;` : ''}`);
  };
  mat.customProgramCacheKey = () => `track-${dashes}`;
  return new THREE.Mesh(geo, mat);
}

/** Points of light that come on with the dark: lamps in tents, windows, headlamps. */
export class Lamps {
  constructor(glow, time) {
    this.items = [];
    this.uniforms = { uGlow: glow, uTime: time, uScale: { value: 800 } };
  }
  add(pos, { colour = '#ffb45e', size = 6, flicker = 0.12 } = {}) {
    this.items.push({ pos, c: new THREE.Color(colour), size, flicker });
    return this.items.length - 1;
  }
  build() {
    const n = this.items.length;
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.Float32BufferAttribute(this.items.flatMap((i) => i.pos.toArray()), 3);
    geo.setAttribute('position', this.positions);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.items.flatMap((i) => i.c.toArray()), 3));
    geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.items.flatMap((i, k) => [i.size, i.flicker, (k * 7.31) % 6.28]), 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 color; attribute vec3 aInfo;
        uniform float uTime, uScale, uGlow;
        varying vec3 vC;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          float px = aInfo.x * uScale / -p.z;
          vC = color * (1.0 - aInfo.y * (0.5 + 0.5 * sin(uTime * 3.1 + aInfo.z))) * uGlow * min(1.0, 0.35 + px / 6.0);
          p.z += aInfo.x * 0.6; // in front of the thing it lights
          gl_Position = projectionMatrix * p;
          gl_PointSize = clamp(px, 2.5, 220.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = smoothstep(0.28, 0.0, d);
          gl_FragColor = vec4(vC * (core + pow(max(0.0, 1.0 - d), 2.5) * 0.55), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.userData.skip = true;
    return this.points;
  }
  move(i, v) {
    this.positions.setXYZ(i, v.x, v.y, v.z);
    this.positions.needsUpdate = true;
  }
}

/** Soft puffs that drift and fade: clouds, smoke, and snow blown off the summits. */
export class Puffs {
  constructor(time, tint) {
    this.items = [];
    this.uniforms = { uTime: time, uTint: tint, uCloud: { value: 1 } };
  }
  add(from, drift, { size = [10, 30], speed = 0.1, phase = 0, alpha = 0.5, shade = 1, cloud = 0 }) {
    this.items.push({ from, drift, v: [...size, speed, phase], w: [alpha, shade, cloud] });
  }
  build() {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    const inst = (name, size, pick) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(this.items.flatMap(pick)), size));
    inst('aFrom', 3, (i) => i.from.toArray());
    inst('aDrift', 3, (i) => i.drift.toArray());
    inst('aV', 4, (i) => i.v);
    inst('aW', 3, (i) => i.w);
    geo.instanceCount = this.items.length;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aFrom, aDrift, aW; attribute vec4 aV;
        uniform float uTime, uCloud;
        varying vec2 vP; varying float vA; varying float vShade; varying float vSeed;
        void main() {
          float life = fract(uTime * aV.z + aV.w);
          vec4 p = modelViewMatrix * vec4(aFrom + aDrift * life, 1.0);
          float size = mix(aV.x, aV.y, life);
          p.xy += position.xy * size * vec2(1.0, mix(1.0, 0.42, aW.z));
          vP = position.xy * 2.0; vSeed = aV.w * 37.0; vShade = aW.y;
          // thin out when the camera flies into one
          vA = aW.x * sin(life * 3.14159) * mix(1.0, uCloud, aW.z) * smoothstep(size * 0.3, size * 1.1, -p.z);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint;
        varying vec2 vP; varying float vA; varying float vShade; varying float vSeed;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float edge = 1.0 - smoothstep(0.15, 1.0, length(vP));
          float wisps = n(vP * 2.2 + vSeed) * 0.6 + n(vP * 5.0 + vSeed) * 0.4;
          float a = edge * smoothstep(0.2, 0.75, wisps + edge * 0.35) * vA;
          gl_FragColor = vec4(uTint * vShade * (0.86 + vP.y * 0.14), a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.userData.skip = true;
    mesh.renderOrder = 5;
    return mesh;
  }
}

/** Falling snow in a box that travels with the camera. */
export function snowfall(time, count) {
  const rnd = seeded(91);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, rnd), 3));
  const uniforms = { uTime: time, uScale: { value: 800 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale; varying float vA;
      void main() {
        const float B = 110.0;
        vec3 fall = position * B + vec3(uTime * 7.0 + sin(uTime + position.y * 30.0) * 2.0, -uTime * (9.0 + position.x * 6.0), uTime * 2.5);
        vec3 w = cameraPosition + mod(fall - cameraPosition, B) - B * 0.5;
        vec4 p = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * p;
        gl_PointSize = clamp(0.4 * uScale / -p.z, 2.0, 16.0);
        vA = smoothstep(B * 0.5, B * 0.25, -p.z) * smoothstep(2.0, 8.0, -p.z);
      }`,
    fragmentShader: 'uniform vec3 uTint; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uTint, (1.0 - smoothstep(0.3, 1.0, d)) * vA);\n#include <colorspace_fragment>\n}',
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.userData.skip = true;
  return { points, uniforms };
}
