#!/usr/bin/env node
// Collects what the 3D view of Everest Base Camp is built from.
//
//   NODE_USE_ENV_PROXY=1 node scripts/osm/basecamp.mjs
//
// Writes two files:
//   content/osm-basecamp.json            buildings, paths, lakes and glaciers from OpenStreetMap
//                                        (the Protomaps daily build). © OpenStreetMap contributors, ODbL.
//   static/media/basecamp-terrain.bin    ground heights in metres, from the open Terrain Tiles on AWS.
//
// The height file is a deflated Int16 grid, one row after another from the north-west corner. Each
// value is stored as the difference from a guess made from its neighbours, which packs far smaller.
// client/lib/basecamp/terrain.js reads it back.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { eachTile, layerFeatures, owns, tileOf } from './tiles.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';

// The area, in whole zoom-13 map tiles so heights, map pictures and features line up exactly.
// From Thukla in the south-west to Everest, Lhotse and the Tibetan side in the north-east.
const AREA = { z: 13, x: 6071, y: 3431, w: 4, h: 3 };
const TILE = 256;

const lonOf = (x, z) => (x / 2 ** z) * 360 - 180;
const latOf = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
const bounds = { west: lonOf(AREA.x, 13), east: lonOf(AREA.x + AREA.w, 13), north: latOf(AREA.y, 13), south: latOf(AREA.y + AREA.h, 13) };

// ------------------------------------------------------------------ heights

/** Just enough PNG: 8-bit RGB or RGBA, not interlaced, which is what these tiles are. */
function readPng(buf) {
  let at = 8;
  let head;
  const parts = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString('latin1', at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') head = { w: data.readUInt32BE(0), h: data.readUInt32BE(4), depth: data[8], colour: data[9], interlace: data[12] };
    if (type === 'IDAT') parts.push(data);
    at += 12 + len;
  }
  if (head.depth !== 8 || head.interlace || ![2, 6].includes(head.colour)) throw new Error('Unexpected kind of PNG');
  const n = head.colour === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(parts));
  const stride = head.w * n;
  const out = Buffer.alloc(stride * head.h);
  for (let y = 0; y < head.h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const a = i >= n ? out[y * stride + i - n] : 0;
      const b = y ? out[(y - 1) * stride + i] : 0;
      const c = y && i >= n ? out[(y - 1) * stride + i - n] : 0;
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + i] = raw[y * (stride + 1) + 1 + i] + guess;
    }
  }
  return { ...head, n, data: out };
}

const W = AREA.w * TILE;
const H = AREA.h * TILE;
const heights = new Int16Array(W * H);
for (let ty = 0; ty < AREA.h; ty++) {
  for (let tx = 0; tx < AREA.w; tx++) {
    const res = await fetch(`${DEM}/${AREA.z}/${AREA.x + tx}/${AREA.y + ty}.png`);
    if (!res.ok) throw new Error(`Height tile failed: ${res.status}`);
    const png = readPng(Buffer.from(await res.arrayBuffer()));
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const i = (y * TILE + x) * png.n;
        heights[(ty * TILE + y) * W + tx * TILE + x] = Math.round(png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768);
      }
    }
  }
}
const residual = new Int16Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const a = x ? heights[i - 1] : 0;
    const b = y ? heights[i - W] : 0;
    const c = x && y ? heights[i - W - 1] : 0;
    residual[i] = heights[i] - (x && y ? a + b - c : a || b);
  }
}
// low bytes first, then high bytes: the high ones are nearly all alike and pack to nothing
const split = Buffer.alloc(W * H * 2);
for (let i = 0; i < residual.length; i++) {
  split[i] = residual[i] & 255;
  split[W * H + i] = (residual[i] >> 8) & 255;
}
const packed = deflateSync(split, { level: 9 });
mkdirSync(join(SRC, 'static', 'media'), { recursive: true });
writeFileSync(join(SRC, 'static', 'media', 'basecamp-terrain.bin'), packed);

// ------------------------------------------------------------------ map features

const a = tileOf(bounds.north - 1e-6, bounds.west + 1e-6);
const b = tileOf(bounds.south + 1e-6, bounds.east - 1e-6);
const tiles = [];
for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) tiles.push({ z: 15, x, y });

const r5 = (v) => Math.round(v * 1e5) / 1e5;
const flat = (line) => line.map(([lon, lat]) => [r5(lon), r5(lat)]);
const out = { buildings: [], paths: [], lakes: [], glaciers: [], helipads: [] };
const build = await eachTile(tiles, (t, vt) => {
  for (const f of layerFeatures(vt, 'buildings', t)) {
    if (f.type !== 3) continue;
    const ring = flat(f.lines[0]);
    const mid = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
    if (owns(t, mid[0], mid[1])) out.buildings.push(ring);
  }
  for (const f of layerFeatures(vt, 'roads', t)) if (f.type === 2 && f.props.kind === 'path') for (const l of f.lines) out.paths.push(flat(l));
  for (const f of layerFeatures(vt, 'water', t)) if (f.type === 3) for (const l of f.lines) out.lakes.push(flat(l));
  for (const f of layerFeatures(vt, 'landuse', t)) if (f.type === 3 && f.props.kind === 'glacier') for (const l of f.lines) out.glaciers.push(flat(l));
  for (const f of layerFeatures(vt, 'pois', t)) {
    if (f.type !== 1 || f.props.kind !== 'helipad') continue;
    const [lon, lat] = f.lines[0][0];
    if (owns(t, lon, lat)) out.helipads.push([r5(lon), r5(lat)]);
  }
}, { log: console.log });

const asOf = `${build.slice(0, 4)}-${build.slice(4, 6)}-${build.slice(6, 8)}`;
const doc = { source: 'OpenStreetMap contributors (ODbL), via the Protomaps daily build', asOf, area: AREA, bounds, grid: [W, H], ...out };
writeFileSync(join(SRC, 'content', 'osm-basecamp.json'), JSON.stringify(doc) + '\n');

const at = (lat, lon) => {
  const n = 2 ** 13;
  const r = (lat * Math.PI) / 180;
  const px = (((lon + 180) / 360) * n - AREA.x) * TILE;
  const py = (((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n - AREA.y) * TILE;
  return heights[Math.floor(py) * W + Math.floor(px)];
};
console.log(bounds);
console.log(`heights ${W}×${H}, ${Math.min(...heights.subarray(0, 100000))}+ m, packed ${(packed.length / 1024).toFixed(0)} kB`);
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
for (const [n, lat, lon] of [['Everest 8849', 27.98806, 86.92521], ['Lhotse 8516', 27.96199, 86.93251], ['Base Camp 5364', 27.99966, 86.84879], ['Gorak Shep 5164', 27.98068, 86.82893], ['Kala Patthar 5545-5645', 27.9958, 86.82844], ['Pumori 7161', 28.01585, 86.82735], ['Lobuche 4940', 27.94809, 86.8101]]) console.log(n, '->', at(lat, lon));
