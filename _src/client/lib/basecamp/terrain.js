// The ground of the 3D base camp view: real heights, shaded as rock, snow and glacier, with the
// OpenStreetMap map laid over it. `heightAt` reads the same triangles that are drawn, so tents
// and paths sit on the surface instead of floating above it or sinking in.

import * as THREE from 'three';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const MAP_Z = 14;
const EARTH = 40075016.686;
/** The middle of the Khumbu Icefall, top of base camp to the edge of the Western Cwm. */
export const ICEFALL = [[86.8608, 28.0021], [86.8635, 28.0016], [86.8665, 28.0005], [86.8695, 27.998], [86.872, 27.995], [86.8742, 27.9915], [86.8765, 27.9875]];

async function readHeights(url, [w, h]) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Heights failed to load: ${res.status}`);
  const bytes = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const n = w * h;
  const out = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const residual = ((bytes[i] | (bytes[n + i] << 8)) << 16) >> 16;
      out[i] = residual + (x && y ? out[i - 1] + out[i - w] - out[i - w - 1] : x ? out[i - 1] : y ? out[i - w] : 0);
    }
  }
  return out;
}

/** Whole-metre heights make faint steps on flat ground; one light blur removes them. */
function soften(src, w, h) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w;
    const mid = y * w;
    const down = Math.min(h - 1, y + 1) * w;
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - 1);
      const r = Math.min(w - 1, x + 1);
      out[mid + x] = (src[mid + x] * 4 + (src[mid + l] + src[mid + r] + src[up + x] + src[down + x]) * 2 + src[up + l] + src[up + r] + src[down + l] + src[down + r]) / 16;
    }
  }
  return out;
}

const SHADER_HEAD = /* glsl */ `
uniform sampler2D uNormals;
uniform sampler2D uFeatures;
uniform sampler2D uOsm;
uniform float uMap;
uniform float uContour;
varying vec3 vWorld;
varying vec2 vGrid;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
// noise with its slope: x is the value, yzw how fast it changes in each direction
vec4 noise3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f); vec3 du = 6.0 * f * (1.0 - f);
  float a = hash3(i), b = hash3(i + vec3(1, 0, 0)), c = hash3(i + vec3(0, 1, 0)), d = hash3(i + vec3(1, 1, 0));
  float e = hash3(i + vec3(0, 0, 1)), g = hash3(i + vec3(1, 0, 1)), h = hash3(i + vec3(0, 1, 1)), k = hash3(i + vec3(1, 1, 1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = -a + b + c - d + e - g - h + k;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
// Crags, gullies and stones finer than the height data: sharp ridges from 180 m down to 2 m.
// Each size fades out once it is smaller than a pixel, so distant slopes do not sparkle.
vec4 crags(vec3 w, float pixel) {
  vec4 v = vec4(0.0);
  float size = 180.0;
  for (int i = 0; i < CRAG_STEPS; i++) {
    vec4 q = noise3(w / size + 31.7);
    float s = q.x * 2.0 - 1.0;
    float r = 1.0 - sqrt(s * s + 0.01); // a ridge, very slightly rounded
    float k = (size > 50.0 ? 0.2 : 0.11) * smoothstep(size * 0.45, size * 0.12, pixel);
    v.x += (r * r - 0.45) * size * k;
    v.yzw += 2.0 * r * (-s / sqrt(s * s + 0.01)) * 2.0 * q.yzw * k;
    size *= 0.41;
  }
  return v;
}
vec3 groundColour(vec3 n, float crag) {
  float h = vWorld.y + crag * 2.0;
  vec2 p = vWorld.xz;
  float big = fbm(p / 420.0);
  float mid = fbm(p / 60.0 + crag * 0.05);
  float fine = noise(p / 1.7) * 0.5 + noise(p / 5.3) * 0.5;
  vec3 feature = texture2D(uFeatures, vGrid).rgb;

  vec3 turf = mix(vec3(0.30, 0.25, 0.15), vec3(0.40, 0.35, 0.22), mid);
  vec3 rubble = mix(vec3(0.27, 0.25, 0.23), vec3(0.52, 0.50, 0.46), fine * 0.6 + mid * 0.4);
  vec3 rock = mix(vec3(0.15, 0.13, 0.12), vec3(0.40, 0.35, 0.30), big * 0.6 + mid * 0.5);
  // bands of paler rock run through the upper faces, as they do on Everest and Nuptse
  rock = mix(rock, vec3(0.55, 0.46, 0.34), smoothstep(0.55, 0.8, noise(vec2(h / 90.0, big * 3.0))) * smoothstep(6400.0, 7600.0, h) * 0.5);
  vec3 col = mix(turf, rubble, smoothstep(4950.0, 5250.0, h + (mid - 0.5) * 260.0));
  col = mix(col, rock, smoothstep(0.86, 0.66, n.y));

  // glacier: grey with rubble low down, clean white and cracked with blue higher up
  float clean = smoothstep(5380.0, 5640.0, h + (big - 0.5) * 320.0);
  float cracks = smoothstep(0.62, 0.8, noise(vec2(h / 9.0, big * 14.0))) * smoothstep(0.995, 0.93, n.y);
  vec3 ice = mix(vec3(0.90, 0.94, 0.97), vec3(0.42, 0.66, 0.80), cracks * 0.7);
  vec3 dirty = mix(rubble, vec3(0.74, 0.82, 0.86), smoothstep(0.56, 0.74, mid) * 0.75);
  float fallen = smoothstep(0.56, 0.9, feature.r);
  float seams = smoothstep(0.45, 0.75, noise(p / 13.0)) * 0.45;
  vec3 broken = mix(vec3(0.93, 0.96, 0.98), vec3(0.50, 0.71, 0.82), seams);
  col = mix(col, mix(mix(dirty, ice, clean), broken, fallen), smoothstep(0.15, 0.4, feature.r) * max(fallen, smoothstep(0.35, 0.6, n.y)));

  // snow lies thicker with height and on shaded north slopes, and slides off steep rock
  float line = 5750.0 + n.z * 420.0 + (big - 0.5) * 700.0;
  float hold = smoothstep(0.46, 0.60, n.y + (mid - 0.5) * 0.16 + smoothstep(6000.0, 8200.0, h) * 0.08);
  float snow = smoothstep(line - 90.0, line + 120.0, h) * hold;
  col = mix(col, vec3(0.93, 0.95, 0.98), snow);

  vec3 water = mix(vec3(0.16, 0.42, 0.46), vec3(0.32, 0.62, 0.64), mid);
  col = mix(col, water, smoothstep(0.35, 0.65, feature.g));
  // the trodden paths OpenStreetMap knows about
  col = mix(col, vec3(0.66, 0.58, 0.45), feature.b * 0.75 * (1.0 - snow * 0.6));
  return col * (0.86 + fine * 0.28);
}
`;

export class Ground {
  constructor(doc, { step }) {
    Object.assign(this, { doc, step });
    const { area, grid } = doc;
    const midLat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (area.y + area.h / 2)) / 2 ** area.z))) * 180) / Math.PI;
    const tile = (EARTH * Math.cos((midLat * Math.PI) / 180)) / 2 ** area.z;
    this.width = area.w * tile;
    this.depth = area.h * tile;
    [this.w, this.h] = grid;
    this.uniforms = { uMap: { value: 0 }, uContour: { value: 0 } };
  }

  /** Longitude and latitude to 0..1 across the area, from the north-west corner. */
  uv(lon, lat) {
    const { area } = this.doc;
    const n = 2 ** area.z;
    const r = (lat * Math.PI) / 180;
    return [(((lon + 180) / 360) * n - area.x) / area.w, (((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n - area.y) / area.h];
  }

  /** Longitude and latitude to metres east and south of the middle. */
  xz(lon, lat) {
    const [u, v] = this.uv(lon, lat);
    return [(u - 0.5) * this.width, (v - 0.5) * this.depth];
  }

  /** Metres east and south of the middle back to longitude and latitude. */
  lonLat(x, z) {
    const { area } = this.doc;
    const n = 2 ** area.z;
    const u = x / this.width + 0.5;
    const v = z / this.depth + 0.5;
    const lon = ((u * area.w + area.x) / n) * 360 - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (v * area.h + area.y)) / n))) * 180) / Math.PI;
    return [lon, lat];
  }

  at(lon, lat, lift = 0) {
    const [x, z] = this.xz(lon, lat);
    return new THREE.Vector3(x, this.heightAt(x, z) + lift, z);
  }

  inside(lon, lat) {
    const [u, v] = this.uv(lon, lat);
    return u > 0.003 && u < 0.997 && v > 0.003 && v < 0.997;
  }

  heightAt(x, z) {
    const fx = Math.min(this.nx - 1.001, Math.max(0, (((x / this.width + 0.5) * this.w - 0.5) / this.step)));
    const fz = Math.min(this.nz - 1.001, Math.max(0, (((z / this.depth + 0.5) * this.h - 0.5) / this.step)));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const a = fx - i;
    const b = fz - j;
    const y = (ii, jj) => this.y[jj * this.nx + ii];
    // the two triangles of each square, split the same way as the mesh below
    return a + b <= 1 ? y(i, j) + a * (y(i + 1, j) - y(i, j)) + b * (y(i, j + 1) - y(i, j)) : y(i + 1, j + 1) + (1 - a) * (y(i, j + 1) - y(i + 1, j + 1)) + (1 - b) * (y(i + 1, j) - y(i + 1, j + 1));
  }

  async load(url) {
    const { w, h, step } = this;
    const heights = soften(await readHeights(url, this.doc.grid), w, h);

    this.nx = Math.floor((w - 1) / step) + 1;
    this.nz = Math.floor((h - 1) / step) + 1;
    const { nx, nz } = this;
    this.y = new Float32Array(nx * nz);
    const pos = new Float32Array(nx * nz * 3);
    const uv = new Float32Array(nx * nz * 2);
    const nor = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const u = (i * step + 0.5) / w;
        const v = (j * step + 0.5) / h;
        this.y[k] = heights[j * step * w + i * step];
        pos.set([(u - 0.5) * this.width, this.y[k], (v - 0.5) * this.depth], k * 3);
        uv.set([u, v], k * 2);
        nor[k * 3 + 1] = 1;
      }
    }
    const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let at = 0;
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i;
        index.set([k, k + nx, k + 1, k + 1, k + nx, k + nx + 1], at);
        at += 6;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, this.material(heights));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh, this.sides());
    return group;
  }

  /** Slope at every height sample, finer than the mesh itself, so the light picks out each gully. */
  normals(heights) {
    const { w, h } = this;
    const data = new Uint8Array(w * h * 4);
    const cell = this.width / w;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const l = heights[y * w + Math.max(0, x - 1)];
        const r = heights[y * w + Math.min(w - 1, x + 1)];
        const t = heights[Math.max(0, y - 1) * w + x];
        const b = heights[Math.min(h - 1, y + 1) * w + x];
        const nx = (l - r) / (2 * cell);
        const nz = (t - b) / (2 * cell);
        const s = 127.5 / Math.hypot(nx, 1, nz);
        data.set([nx * s + 127.5, s + 127.5, nz * s + 127.5, 255], (y * w + x) * 4);
      }
    }
    const tex = new THREE.DataTexture(data, w, h);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  /** Glaciers in red, lakes in green and footpaths in blue: one picture the shader reads. */
  features() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1536;
    const c = canvas.getContext('2d');
    c.globalCompositeOperation = 'lighten'; // keep the stronger of two overlapping shapes
    const trace = (line) => {
      line.forEach(([lon, lat], i) => {
        const [u, v] = this.uv(lon, lat);
        if (i) c.lineTo(u * canvas.width, v * canvas.height);
        else c.moveTo(u * canvas.width, v * canvas.height);
      });
    };
    for (const [list, colour] of [[this.doc.glaciers, '#800000'], [this.doc.lakes, '#0f0']]) {
      c.fillStyle = colour;
      for (const ring of list) {
        c.beginPath();
        trace(ring);
        c.fill();
      }
    }
    // where the glacier breaks up the ice is clean and white, so it gets full strength
    c.strokeStyle = '#f00';
    c.lineCap = c.lineJoin = 'round';
    c.filter = 'blur(9px)';
    c.lineWidth = 62;
    c.beginPath();
    trace(ICEFALL);
    c.stroke();
    c.filter = 'none';
    c.strokeStyle = '#00f';
    c.lineWidth = 1.1;
    for (const line of this.doc.paths) {
      c.beginPath();
      trace(line);
      c.stroke();
    }
    return this.picture(canvas, THREE.NoColorSpace);
  }

  picture(canvas, colorSpace) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.colorSpace = colorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  /** The OpenStreetMap map itself. Tiles appear as they arrive; a missing one just stays blank. */
  osm() {
    const { area } = this.doc;
    const f = 2 ** (MAP_Z - area.z);
    const canvas = document.createElement('canvas');
    canvas.width = area.w * f * 256;
    canvas.height = area.h * f * 256;
    const c = canvas.getContext('2d');
    c.fillStyle = '#eef0ee';
    c.fillRect(0, 0, canvas.width, canvas.height);
    const tex = this.picture(canvas, THREE.SRGBColorSpace);
    // fetched only when someone asks to see the map: 48 tiles is a lot to take for nothing
    this.showMap = () => {
      this.showMap = () => {};
      this.fetchTiles(c, tex, f);
    };
    return tex;
  }

  fetchTiles(c, tex, f) {
    const { area } = this.doc;
    let due = 0;
    this.mapTiles = { ok: 0, failed: 0 };
    for (let x = 0; x < area.w * f; x++) {
      for (let y = 0; y < area.h * f; y++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          c.drawImage(img, x * 256, y * 256);
          this.mapTiles.ok++;
          due ||= setTimeout(() => {
            due = 0;
            tex.needsUpdate = true;
            this.onchange?.();
          }, 250);
        };
        img.onerror = () => this.mapTiles.failed++;
        img.src = TILE_URL.replace('{z}', MAP_Z).replace('{x}', area.x * f + x).replace('{y}', area.y * f + y);
      }
    }
  }

  material(heights) {
    Object.assign(this.uniforms, { uNormals: { value: this.normals(heights) }, uFeatures: { value: this.features() }, uOsm: { value: this.osm() } });
    const mat = new THREE.MeshLambertMaterial();
    mat.defines = { CRAG_STEPS: this.step > 1 ? 4 : 6 };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying vec2 vGrid;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = position;\nvGrid = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${SHADER_HEAD}`)
        .replace(
          '#include <color_fragment>',
          `vec3 slope = normalize(texture2D(uNormals, vGrid).xyz * 2.0 - 1.0);
           float pixel = length(fwidth(vWorld));
           vec4 crag = crags(vWorld, pixel);
           float gentle = smoothstep(0.99, 0.8, slope.y);
           vec3 rough = crag.yzw - slope * dot(crag.yzw, slope);
           slope = normalize(slope - rough * mix(0.16, 0.75, gentle) * (1.0 - uMap * 0.75));
           vec3 drawn = texture2D(uOsm, vGrid).rgb;
           vec3 land = groundColour(slope, crag.x);
           diffuseColor.rgb = mix(land, drawn, uMap);
           // height lines: thin every 50 m, thick every 250 m, fading out where they would crowd together
           float perPixel = max(fwidth(vWorld.y), 0.001);
           float thin = 1.0 - smoothstep(0.6, 1.6, abs(fract(vWorld.y / 50.0 + 0.5) - 0.5) * 50.0 / perPixel);
           float thick = 1.0 - smoothstep(1.3, 2.8, abs(fract(vWorld.y / 250.0 + 0.5) - 0.5) * 250.0 / perPixel);
           float lines = max(thin * 0.75 * smoothstep(12.0, 4.0, perPixel), thick * smoothstep(60.0, 18.0, perPixel));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.16, 0.02), lines * uContour);`,
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(slope, 0.0)).xyz);');
    };
    return mat;
  }

  /** The cut edges of the block, dropping into the cloud below. */
  sides() {
    const { nx, nz } = this;
    const pos = [];
    const edge = [];
    for (let i = 0; i < nx; i++) edge.push([i, 0]);
    for (let j = 1; j < nz; j++) edge.push([nx - 1, j]);
    for (let i = nx - 2; i >= 0; i--) edge.push([i, nz - 1]);
    for (let j = nz - 2; j >= 0; j--) edge.push([0, j]);
    const p = ([i, j], y) => [((i * this.step + 0.5) / this.w - 0.5) * this.width, y ?? this.y[j * nx + i], ((j * this.step + 0.5) / this.h - 0.5) * this.depth];
    for (let k = 1; k < edge.length; k++) {
      const [a, b] = [edge[k - 1], edge[k]];
      pos.push(...p(a), ...p(b), ...p(a, 3600), ...p(b), ...p(b, 3600), ...p(a, 3600));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x57504a, side: THREE.DoubleSide }));
  }
}
