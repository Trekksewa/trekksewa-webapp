// Everything that stands on the ground in the 3D base camp view. Lodges, paths, the marker rock,
// the stupas and the high camps are where OpenStreetMap has them. The tents, people and animals
// show a typical day in the April and May season; their exact spots are made up, and tents,
// people and yaks are drawn about twice life size so they can be seen.

import * as THREE from 'three';
import { ICEFALL } from './terrain.js';
import { Batch, Lamps, Puffs, box, matt, merge, paint, place, prayerFlags, seeded, snowfall, trackLine } from './parts.js';

// [lat, lon] along the icefall, the Western Cwm, the Lhotse Face, the South Col and the ridge
const CLIMB = [[28.0008, 86.8521], [28.0022, 86.86], [28.001, 86.866], [27.9965, 86.871], [27.9905, 86.8745], [27.98642, 86.87652], [27.9835, 86.888], [27.98156, 86.89914], [27.9765, 86.909], [27.96889, 86.91781], [27.9715, 86.925], [27.97337, 86.93025], [27.98234, 86.92902], [27.98498, 86.9254], [27.98806, 86.92521]];
const CAMP = [[27.9972, 86.8480], [27.9984, 86.8490], [27.9996, 86.8502], [28.0006, 86.8517], [28.0013, 86.8535]];
const JACKETS = ['#d8432f', '#e98b1d', '#2467b3', '#1f8a6b', '#7a3fa0', '#d9b41c', '#202a38'];
const TENTS = ['#f5b81c', '#f08a1a', '#f5b81c', '#e0532b', '#2f7fc1', '#f6cf4a', '#3d9a5c'];

const dome = () => {
  const shell = paint(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.82, 1.15), '#ffffff');
  const porch = paint(new THREE.SphereGeometry(0.55, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0, 0.95), '#c9c9c9');
  const door = paint(new THREE.CircleGeometry(0.34, 8).translate(0, 0.16, 1.51), '#3a3733');
  return merge(shell, porch, door);
};
// a long tent with a rounded roof, one unit wide, high and long
const tunnel = () => {
  const roof = paint(new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 2, 1), '#ffffff');
  const rotated = roof; // half a cylinder lying along z, flat side down
  const door = paint(box(0.3, 0.6, 0.02, 0, 0.3, 0.505), '#55504a');
  return merge(rotated, door);
};
const walker = () =>
  merge(
    paint(box(0.2, 0.8, 0.22, -0.13, 0.4, 0), '#23262c'),
    paint(box(0.2, 0.8, 0.22, 0.13, 0.4, 0), '#23262c'),
    paint(new THREE.SphereGeometry(0.17, 8, 6).translate(0, 1.62, 0), '#a9714b'),
    paint(new THREE.SphereGeometry(0.19, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.64, 0), '#3b3f46'),
  );
const jacket = () => merge(paint(new THREE.CapsuleGeometry(0.27, 0.45, 3, 8).translate(0, 1.1, 0), '#ffffff'), paint(box(0.4, 0.55, 0.26, 0, 1.15, -0.34), '#8a8a8a'));
const yak = () => {
  const coat = '#2c211b';
  const leg = (x, z) => paint(box(0.2, 0.8, 0.2, x, 0.4, z), coat);
  const horn = (x) => paint(new THREE.ConeGeometry(0.06, 0.5, 5).rotateZ(-x * 1.1).translate(x * 0.38, 1.75, 1.35), '#d8cfbd');
  return merge(
    paint(new THREE.SphereGeometry(0.62, 10, 7).scale(0.85, 0.95, 1.75).translate(0, 1.15, 0), coat),
    paint(new THREE.SphereGeometry(0.4, 8, 6).translate(0, 1.6, 0.6), coat),
    paint(new THREE.SphereGeometry(0.3, 8, 6).scale(0.9, 1, 1.3).translate(0, 1.4, 1.4), coat),
    paint(new THREE.ConeGeometry(0.16, 0.9, 6).rotateX(Math.PI).translate(0, 0.9, -1.15), '#4a3a30'),
    leg(-0.3, 0.6), leg(0.3, 0.6), leg(-0.3, -0.6), leg(0.3, -0.6), horn(-1), horn(1),
    paint(box(0.45, 0.6, 0.95, -0.72, 1.35, 0), '#2d6db5'),
    paint(box(0.45, 0.6, 0.95, 0.72, 1.35, 0), '#d8552f'),
    paint(box(0.9, 0.12, 0.9, 0, 1.82, 0), '#c59a3b'),
  );
};
// a leaning block of ice with a broken top
const tower = () => {
  const g = new THREE.CylinderGeometry(0.62, 1, 1.5, 6, 2).translate(0, 0.45, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const j = (k) => Math.sin(Math.round(x * 50) * 1.7 + Math.round(y * 50) * 2.3 + Math.round(z * 50) * 3.1 + k) * 0.19;
    p.setXYZ(i, x + j(0), y + (y > 1 ? j(2) * 2.2 : 0), z + j(4));
  }
  return g;
};
const helicopter = () =>
  merge(
    paint(new THREE.SphereGeometry(1.5, 14, 9).scale(0.85, 0.9, 1.6).translate(0, 1.9, 0.4), '#c9302c'),
    paint(new THREE.SphereGeometry(1.25, 12, 8).scale(0.86, 0.78, 1.2).translate(0, 2.05, 1.45), '#26323f'),
    paint(new THREE.CylinderGeometry(0.16, 0.42, 5.2, 8).rotateX(-Math.PI / 2).translate(0, 2.4, -4), '#f3f3f0'),
    paint(box(0.14, 1.9, 0.8, 0, 3, -6.4), '#c9302c'),
    paint(box(1.9, 0.1, 0.5, 0, 2.5, -5.9), '#f3f3f0'),
    paint(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 6).translate(0, 3.5, 0.1), '#333333'),
    paint(box(0.14, 0.14, 4.2, -1.1, 0.1, 0.4), '#333333'),
    paint(box(0.14, 0.14, 4.2, 1.1, 0.1, 0.4), '#333333'),
    paint(box(0.1, 0.9, 0.1, -1, 0.55, 1), '#333333'),
    paint(box(0.1, 0.9, 0.1, 1, 0.55, 1), '#333333'),
    paint(box(0.1, 0.9, 0.1, -1, 0.55, -0.5), '#333333'),
    paint(box(0.1, 0.9, 0.1, 1, 0.55, -0.5), '#333333'),
  );

/** A picture made with canvas text, for the painted marker rock, the clinic cross and the helipad. */
function sign(w, h, draw) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildCamp({ ground, sky, places, data, lite }) {
  const { glow } = sky;
  const time = { value: 0 };
  const width = { value: 2 };
  const dim = { value: 1 };
  const tint = { value: new THREE.Color(1, 1, 1) };
  const rnd = seeded(8848);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const root = new THREE.Group();
  const spot = Object.fromEntries(places.map((p) => [p.id, ground.at(p.lon, p.lat)]));
  const add = (obj, id, parent = root) => {
    if (id) obj.traverse((o) => (o.userData.id = id));
    parent.add(obj);
    return obj;
  };
  const on = (x, z, lift = 0) => new THREE.Vector3(x, ground.heightAt(x, z) + lift, z);
  const by = (p, dx, dz, lift = 0) => on(p.x + dx, p.z + dz, lift);
  const track = (list) => new THREE.CatmullRomCurve3(list.map(([lat, lon]) => ground.at(lon, lat)));
  const steep = (x, z) => Math.max(Math.abs(ground.heightAt(x + 8, z) - ground.heightAt(x - 8, z)), Math.abs(ground.heightAt(x, z + 8) - ground.heightAt(x, z - 8))) / 16;

  const lamps = new Lamps(glow, time);
  const puffs = new Puffs(time, tint);
  const flags = [];
  const stones = new Batch(new THREE.IcosahedronGeometry(1, 0), matt(glow, { flatShading: true }));
  const tents = new Batch(dome(), matt(glow, { vertexColors: true, lit: 0.95, perItem: true }));
  const halls = new Batch(tunnel(), matt(glow, { vertexColors: true, lit: 0.8, perItem: true, side: THREE.DoubleSide }));
  const pads = new Batch(new THREE.CylinderGeometry(1, 1.2, 1, 9), matt(glow, { flatShading: true }));
  const boxes = new Batch(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), matt(glow));
  const poles = new Batch(new THREE.CylinderGeometry(0.08, 0.1, 1, 5).translate(0, 0.5, 0), matt(glow));
  const bodies = new Batch(walker(), matt(glow, { vertexColors: true }));
  const coats = new Batch(jacket(), matt(glow, { vertexColors: true }));
  const person = (pos, turn, id, size = 2) => {
    bodies.add(pos, { turn, size, id });
    coats.add(pos, { turn, size, id, colour: pick(JACKETS) });
  };

  // ------------------------------------------------------------------ base camp
  const line = new THREE.CatmullRomCurve3(CAMP.map(([lat, lon]) => ground.at(lon, lat)));
  const taken = [];
  const free = (x, z, r) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  for (const [id, r] of [['marker-rock', 24], ['puja-altar', 20], ['everest-er', 22], ['radio-tent', 22], ['mess-tent', 26], ['helipad', 30]]) taken.push({ x: spot[id].x, z: spot[id].z, r });

  // nobody pitches a tent on the path
  for (const leg of data.walk.slice(0, 2)) for (const p of track(leg.slice(-9).concat(leg.slice(0, 9)).filter(([lat]) => lat > 27.996)).getSpacedPoints(60)) taken.push({ x: p.x, z: p.z, r: 5 });

  const tent = (x, z, id, size = 3) => {
    const turn = rnd() * Math.PI * 2;
    const p = on(x, z);
    pads.add(p.clone().setY(p.y - 0.1), { turn, size: [size * 1.35, 0.9, size * 1.35], colour: '#8b857c', id });
    const lit = rnd() > 0.32 ? 0.6 + rnd() * 0.5 : 0.04;
    tents.add(p.clone().setY(p.y + 0.3), { turn, size, colour: pick(TENTS), lit, id });
    if (lit > 0.5) lamps.add(p.clone().setY(p.y + size * 0.5), { size: size * 3.6, flicker: 0.08 });
  };
  const hall = (p, { w = 7, h = 4.4, l = 15, turn = 0, colour = '#f4f1e8', id, lit = 0.8 }) => {
    halls.add(p, { turn, size: [w, h, l], colour, lit, id });
    if (lit > 0.2) lamps.add(p.clone().setY(p.y + h * 0.5), { size: 24, colour: '#ffc078', flicker: 0.05 });
  };

  // teams keep together: a dining tent, a kitchen, and small tents around them
  for (let team = 0; team < 17; team++) {
    const c = line.getPoint((team + 0.5) / 17);
    const side = team % 2 ? 1 : -1;
    const cx = c.x + side * (18 + rnd() * 34);
    const cz = c.z + side * (14 + rnd() * 26);
    if (steep(cx, cz) < 0.45 && free(cx, cz, 10)) {
      taken.push({ x: cx, z: cz, r: 11 });
      hall(on(cx, cz), { turn: rnd() * 3, l: 11 + rnd() * 7, colour: pick(['#f4f1e8', '#e9e4d4', '#f3c552', '#3e7fb5', '#d96a36']), id: 'mess-tent' });
    }
    for (let k = 0, tries = 0; k < (lite ? 7 : 10) && tries < 60; tries++) {
      const a = rnd() * Math.PI * 2;
      const r = 13 + rnd() * 30;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (steep(x, z) > 0.45 || !free(x, z, 4.5)) continue;
      taken.push({ x, z, r: 4.5 });
      tent(x, z, 'sleeping-tents');
      k++;
    }
    // a blue toilet tent stands apart from every team
    const t = on(cx + side * 34, cz - 22);
    boxes.add(t, { size: [2, 4, 2], colour: '#2a5f9e', turn: rnd(), id: 'sleeping-tents' });
  }

  // kitchen and dining tents you can fly to, with steam from the stove
  const mess = spot['mess-tent'];
  hall(by(mess, -8, 2), { w: 9, h: 5.4, l: 20, turn: 0.5, colour: '#f3c552', id: 'mess-tent', lit: 1 });
  hall(by(mess, 9, -7), { w: 7, h: 4.6, l: 12, turn: 0.5, colour: '#3e7fb5', id: 'mess-tent', lit: 0.9 });
  for (let i = 0; i < 9; i++) boxes.add(by(mess, 18 + (i % 3) * 2.4, 4 + Math.floor(i / 3) * 2.2), { size: [1.8, 1.5, 1.6], colour: pick(['#2d6db5', '#c9542e', '#d8b23a']), id: 'mess-tent', turn: rnd() * 0.5 });
  for (let i = 0; i < 6; i++) puffs.add(by(mess, 9, -7, 5), new THREE.Vector3(14, 22, 6), { size: [3, 18], speed: 0.09, phase: i / 6, alpha: 0.32 });

  // the clinic: a white tent with a red cross
  const er = spot['everest-er'];
  hall(er, { w: 9, h: 5.6, l: 17, turn: 2.4, colour: '#ffffff', id: 'everest-er', lit: 1 });
  const cross = sign(128, 128, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#c8202f';
    c.fillRect(48, 14, 32, 100);
    c.fillRect(14, 48, 100, 32);
  });
  const crossMat = new THREE.MeshLambertMaterial({ map: cross, side: THREE.DoubleSide });
  for (const [dx, dz] of [[Math.sin(2.4), Math.cos(2.4)], [-Math.sin(2.4), -Math.cos(2.4)]]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), crossMat);
    board.position.copy(er).add(new THREE.Vector3(dx * 8.8, 4, dz * 8.8));
    board.rotation.y = Math.atan2(dx, dz);
    add(board, 'everest-er');
  }
  person(by(er, 11, 9), 2, 'everest-er');
  person(by(er, 13, 7), 4.4, 'everest-er');

  // the radio tent: a dome, a mast, a dish and a row of solar panels
  const radio = spot['radio-tent'];
  tents.add(radio, { size: 5.4, colour: '#f08a1a', lit: 1, id: 'radio-tent' });
  lamps.add(by(radio, 0, 0, 3), { size: 18 });
  poles.add(by(radio, 8, -3), { size: [2, 17, 2], colour: '#d7dbe0', id: 'radio-tent' });
  lamps.add(by(radio, 8, -3, 17), { size: 5, colour: '#ff3b30', flicker: 1 });
  const dish = new THREE.Mesh(new THREE.SphereGeometry(2, 14, 6, 0, Math.PI * 2, 0, 0.9), new THREE.MeshLambertMaterial({ color: 0xf1f1ee, side: THREE.DoubleSide }));
  dish.position.copy(by(radio, -9, 4, 2.6));
  dish.rotation.set(2.2, 0.4, 0);
  add(dish, 'radio-tent');
  for (let i = 0; i < 6; i++) boxes.add(by(radio, 3 + i * 3.4, 10, 0.6), { size: [3, 0.18, 4.4], tiltX: 0.6, colour: '#16264a', id: 'radio-tent' });

  // the puja altar: stacked stones, a tall pole, and flags running out from it
  const altar = spot['puja-altar'];
  for (const [s, y] of [[6, 0], [4.6, 1.7], [3.2, 3.3]]) boxes.add(by(altar, 0, 0, y), { size: [s, 1.9, s], colour: pick(['#8d867c', '#9b9387', '#7f786f']), turn: 0.4, id: 'puja-altar' });
  poles.add(by(altar, 0, 0, 5), { size: [2.4, 11, 2.4], colour: '#6b4a2f', id: 'puja-altar' });
  const top = by(altar, 0, 0, 15.5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const r = 30 + (i % 3) * 9;
    const end = by(altar, Math.cos(a) * r, Math.sin(a) * r, 2.6);
    poles.add(by(altar, Math.cos(a) * r, Math.sin(a) * r), { size: [1.4, 2.8, 1.4], colour: '#6b4a2f' });
    flags.push([top, end, 3]);
  }
  for (let i = 0; i < 6; i++) puffs.add(by(altar, 3, 3, 4), new THREE.Vector3(10, 24, 5), { size: [2, 15], speed: 0.07, phase: i / 6, alpha: 0.4, shade: 0.92 });
  for (let i = 0; i < 9; i++) person(by(altar, Math.cos(i * 0.42 + 0.4) * 11, Math.sin(i * 0.42 + 0.4) * 11), -i * 0.42 - 2, 'puja-altar');
  const second = ground.at(86.85105, 28.00017);
  const stupa = new THREE.Mesh(merge(paint(box(5, 1.6, 5, 0, 0.8, 0), '#e9e6dd'), paint(new THREE.SphereGeometry(2, 14, 8).translate(0, 2.4, 0), '#f7f5ef'), paint(box(1.2, 1, 1.2, 0, 4.6, 0), '#e3b23c'), paint(new THREE.ConeGeometry(0.6, 2.2, 8).translate(0, 6.2, 0), '#e3b23c')), matt(glow, { vertexColors: true }));
  stupa.position.copy(second);
  add(stupa, 'puja-altar');

  // the marker rock, painted and hung with flags, and people waiting to be photographed
  const rock = spot['marker-rock'];
  const big = new THREE.IcosahedronGeometry(5, 2);
  const bp = big.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(bp, i);
    v.multiplyScalar(1 + Math.sin(v.x * 1.3 + v.y) * 0.1 + Math.cos(v.z * 1.7) * 0.08);
    bp.setXYZ(i, v.x * 1.25, v.y * 0.95, v.z);
  }
  big.computeVertexNormals();
  const boulder = new THREE.Mesh(big, matt(glow, { color: 0x77716a, flatShading: true }));
  boulder.position.copy(rock).setY(rock.y + 2.6);
  add(boulder, 'marker-rock');
  const words = new THREE.Mesh(
    new THREE.PlaneGeometry(9.5, 4.7),
    new THREE.MeshLambertMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      map: sign(512, 256, (c) => {
        c.fillStyle = '#c62828';
        c.textAlign = 'center';
        c.font = '800 70px system-ui, sans-serif';
        c.fillText('EVEREST', 256, 84);
        c.fillText('BASE CAMP', 256, 158);
        c.font = '700 54px system-ui, sans-serif';
        c.fillText('5364 m', 256, 226);
      }),
    }),
  );
  // faces the trekkers as they arrive from the south-west
  const facing = new THREE.Vector3(-0.64, 0, 0.77);
  words.position.copy(rock).addScaledVector(facing, 6.9).setY(rock.y + 3.6);
  words.rotation.y = Math.atan2(facing.x, facing.z);
  add(words, 'marker-rock');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.5;
    const end = by(rock, Math.cos(a) * 22, Math.sin(a) * 22, 3);
    poles.add(by(rock, Math.cos(a) * 22, Math.sin(a) * 22), { size: [1.4, 3.2, 1.4], colour: '#6b4a2f' });
    flags.push([by(rock, 0, 0, 7.6), end, 1.6]);
  }
  for (let i = 0; i < 12; i++) person(by(rock, -8 - i * 1.9 + rnd() * 2, 11 + i * 1.3 + rnd() * 3), 2.4 + rnd(), 'marker-rock');

  // people about the camp
  for (let i = 0; i < (lite ? 30 : 60); i++) {
    const c = line.getPoint(rnd());
    person(by(c, (rnd() - 0.5) * 90, (rnd() - 0.5) * 70), rnd() * 6.3, 'base-camp');
  }

  // the helipad and the helicopter that comes and goes by day
  const pad = spot.helipad;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(11, 36).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({
      map: sign(256, 256, (c) => {
        c.fillStyle = '#a39b8f';
        c.fillRect(0, 0, 256, 256);
        c.strokeStyle = '#fff';
        c.lineWidth = 12;
        c.beginPath();
        c.arc(128, 128, 104, 0, 7);
        c.stroke();
        c.fillStyle = '#fff';
        c.font = '800 130px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('H', 128, 174);
      }),
    }),
  );
  const padTop = Math.max(...[0, 1, 2, 3, 4, 5].map((i) => by(pad, Math.cos(i) * 10, Math.sin(i) * 10).y)) + 0.6;
  disc.position.copy(pad).setY(padTop);
  add(disc, 'helipad');
  pads.add(pad.clone().setY(padTop - 2.6), { size: [11.2, 5, 11.2], colour: '#857e74', id: 'helipad' });
  const heli = new THREE.Group();
  heli.add(new THREE.Mesh(helicopter(), matt(glow, { vertexColors: true })));
  const rotor = new THREE.Mesh(merge(paint(box(13, 0.08, 0.4), '#2a2a2a'), paint(box(0.4, 0.08, 13), '#2a2a2a')), matt(glow, { vertexColors: true }));
  rotor.position.set(0, 4, 0.1);
  heli.add(rotor);
  heli.scale.setScalar(1.25);
  add(heli, 'helipad');
  const padSeat = pad.clone().setY(padTop);
  const away = ground.at(86.822, 27.965).setY(5650);

  // ------------------------------------------------------------------ rock and ice
  const scatter = (batch, curve, n, spread, make) => {
    for (let i = 0; i < n; i++) {
      const c = curve.getPoint(rnd());
      const x = c.x + (rnd() + rnd() - 1) * spread;
      const z = c.z + (rnd() + rnd() - 1) * spread;
      if (!make.ok || make.ok(x, z)) batch.add(on(x, z), make(x, z));
    }
  };
  const glacier = track([[28.0015, 86.857], [27.9985, 86.8525], [27.994, 86.849], [27.988, 86.8445], [27.981, 86.8385], [27.972, 86.8325]]);
  const rubble = () => ({ size: [0.5 + rnd() ** 3 * 4, 0.4 + rnd() ** 3 * 3, 0.5 + rnd() ** 3 * 4], turn: rnd() * 6, tiltX: rnd(), colour: pick(['#7c756c', '#8f877b', '#6a645d', '#9a9082', '#5c5650']) });
  scatter(stones, line, lite ? 500 : 1300, 190, rubble);
  scatter(stones, glacier, lite ? 700 : 2200, 420, rubble);

  // light gets into ice, so its shaded sides never go dark by day
  const iceMat = matt(glow, { flatShading: true, emissive: 0x9cc4da });
  const ice = new Batch(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.42, 0), iceMat);
  const iceColour = () => pick(['#eef7fb', '#dceff7', '#c6e4f1', '#f8fcfd', '#b3d9ea']);
  const pinnacle = () => ({ size: [3 + rnd() * 5, 5 + rnd() ** 2 * 15, 3 + rnd() * 5], turn: rnd() * 6, tiltX: (rnd() - 0.5) * 0.25, tiltZ: (rnd() - 0.5) * 0.25, colour: iceColour(), id: 'glacier' });
  pinnacle.ok = (x, z) => free(x, z, 16) && steep(x, z) < 0.6;
  scatter(ice, track([[28.0022, 86.8585], [27.9995, 86.8545], [27.9955, 86.8515], [27.991, 86.8478], [27.9865, 86.8445]]), lite ? 180 : 420, 110, pinnacle);

  // the icefall: towers as big as houses, tightest where the glacier drops
  const fall = track(ICEFALL.slice(0, 6).map(([lon, lat]) => [lat, lon]));
  const serac = new Batch(tower(), iceMat);
  const block = () => {
    const s = 4 + rnd() ** 2.4 * 15;
    return { size: [s * (0.6 + rnd() * 0.5), s * (0.8 + rnd() * 0.9), s * (0.6 + rnd() * 0.5)], turn: rnd() * 6, tiltX: (rnd() - 0.5) * 0.7, tiltZ: (rnd() - 0.5) * 0.7, colour: iceColour(), id: 'khumbu-icefall' };
  };
  scatter(serac, fall, lite ? 800 : 2400, 235, block);

  // ------------------------------------------------------------------ the way up
  const climb = track(CLIMB);
  const climbPoints = climb.getSpacedPoints(420).map((p) => on(p.x, p.z, 5));
  add(trackLine(climbPoints, { colour: '#e2452f', dashes: 170, width, dim }), null).userData.skip = true;
  for (const [id, n, r] of [['camp-1', 14, 45], ['camp-2', 22, 60], ['camp-3', 9, 34], ['south-col', 12, 38]]) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const d = r * Math.sqrt((i + 0.5) / n);
      const p = by(spot[id], Math.cos(a) * d, Math.sin(a) * d);
      tents.add(p, { size: 4.4, turn: rnd() * 6, colour: pick(['#f5b81c', '#f08a1a', '#e0532b']), lit: 1, id });
      lamps.add(p.clone().setY(p.y + 2), { size: 15 });
    }
  }
  // aluminium ladders laid flat across the cracks
  const ladder = new THREE.InstancedMesh(
    merge(...[-0.5, 0.5].map((x) => paint(box(0.14, 0.14, 10, x, 0, 0), '#d5dbe0')), ...Array.from({ length: 11 }, (_, i) => paint(box(1, 0.1, 0.12, 0, 0, i * 0.9 - 4.5), '#d5dbe0'))),
    matt(glow, { vertexColors: true }),
    14,
  );
  for (let i = 0; i < 14; i++) {
    const a = climbPoints[26 + i * 5];
    const b = climbPoints[27 + i * 5];
    ladder.setMatrixAt(i, place(a.clone().setY(a.y + 1), { turn: Math.atan2(b.x - a.x, b.z - a.z), size: 1.8 }));
  }
  add(ladder, 'khumbu-icefall');

  // ------------------------------------------------------------------ the trek
  const walked = data.walk.map((leg) => leg.filter(([lat, lon]) => ground.inside(lon, lat)));
  const smooth = (leg) => track(leg).getSpacedPoints(Math.round(track(leg).getLength() / 22)).map((p) => on(p.x, p.z, 2.5));
  for (const leg of walked) if (leg.length > 2) add(trackLine(smooth(leg), { colour: '#f3b01c', width, dim })).userData.skip = true;

  // lodges from their outlines in OpenStreetMap
  const wallMat = matt(glow, { color: 0xb9aa92 });
  const roofs = ['#2a6f9e', '#3a8f63', '#b23a2c', '#2a6f9e', '#4d7f9c'];
  const windows = new Batch(new THREE.PlaneGeometry(1.5, 1.4), matt(glow, { lit: 1.5, perItem: true, side: THREE.DoubleSide }));
  const ownerOf = (p) => ['gorak-shep', 'lobuche', 'pyramid-lab', 'memorials'].reduce((best, id) => (spot[id].distanceTo(p) < spot[best].distanceTo(p) ? id : best));
  for (const ring of data.map.buildings) {
    const pts = ring.map(([lon, lat]) => ground.xz(lon, lat));
    if (pts.length > 1 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.5) pts.pop();
    if (pts.length < 3) continue;
    const mid = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
    const base = on(mid[0], mid[1]);
    const id = ownerOf(base);
    const tall = 5 + rnd() * 2;
    const solid = (scale, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2((x - mid[0]) * scale, -(z - mid[1]) * scale))), { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
    const walls = new THREE.Mesh(solid(1, tall + 3), wallMat);
    walls.position.copy(base).setY(base.y - 3);
    const roof = new THREE.Mesh(solid(1.08, 0.7), matt(glow, { color: pick(roofs) }));
    roof.position.copy(base).setY(base.y + tall);
    const owner = base.distanceTo(spot[id]) < 450 ? id : null;
    add(walls, owner);
    add(roof, owner);
    const lit = rnd() > 0.3;
    if (lit) lamps.add(base.clone().setY(base.y + 4), { size: 26, colour: '#ffb866', flicker: 0.04 });
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.floor(len / 3.4);
      const [nx, nz] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
      const out = (a[0] + b[0] - 2 * mid[0]) * nx + (a[1] + b[1] - 2 * mid[1]) * nz > 0 ? 0.12 : -0.12;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        windows.add(new THREE.Vector3(a[0] + (b[0] - a[0]) * f + nx * out, base.y + 2.4, a[1] + (b[1] - a[1]) * f + nz * out), { turn: Math.atan2(nx, nz), colour: '#ffcf86', lit: lit && rnd() > 0.35 ? 1 : 0.03, id: owner });
      }
    });
  }
  for (const id of ['gorak-shep', 'lobuche']) {
    for (let i = 0; i < 12; i++) person(by(spot[id], (rnd() - 0.5) * 90, (rnd() - 0.5) * 90), rnd() * 6, id);
    for (let i = 0; i < 4; i++) puffs.add(by(spot[id], 8, 4, 8), new THREE.Vector3(18, 26, 8), { size: [3, 20], speed: 0.06, phase: i / 4, alpha: 0.28, shade: 0.9 });
  }

  // Kala Patthar: flags at the top, and a queue to see the sunrise
  const kala = spot['kala-patthar'];
  poles.add(kala, { size: [2, 10, 2], colour: '#6b4a2f', id: 'kala-patthar' });
  for (let i = 0; i < 6; i++) flags.push([by(kala, 0, 0, 9.5), by(kala, Math.cos(i) * 21, Math.sin(i) * 21, 1.4), 1.5]);
  for (let i = 0; i < 9; i++) person(by(kala, 5 + rnd() * 14, (rnd() - 0.5) * 26), 1.6, 'kala-patthar');

  // the memorials above Thukla
  const cairn = new Batch(new THREE.CylinderGeometry(0.7, 1.5, 1, 7).translate(0, 0.5, 0), matt(glow, { flatShading: true }));
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.3;
    const r = 10 + rnd() * 62;
    cairn.add(by(spot.memorials, Math.cos(a) * r, Math.sin(a) * r), { size: [2, 4 + rnd() * 3.4, 2], colour: pick(['#8f887d', '#a39a8c', '#7a736a']), turn: rnd() * 6, id: 'memorials' });
    if (i % 3 === 0) flags.push([by(spot.memorials, Math.cos(a) * r, Math.sin(a) * r, 6), by(spot.memorials, Math.cos(a + 0.6) * (r + 12), Math.sin(a + 0.6) * (r + 12), 5), 1.6]);
  }

  // the Pyramid laboratory, in glass
  const pyramid = new THREE.Mesh(new THREE.ConeGeometry(11, 12, 4, 4).rotateY(Math.PI / 4).translate(0, 6, 0), matt(glow, { color: 0x7fb4cf, lit: 0.5, flatShading: true }));
  pyramid.position.copy(spot['pyramid-lab']);
  add(pyramid, 'pyramid-lab');
  lamps.add(by(spot['pyramid-lab'], 0, 0, 5), { size: 40, colour: '#bfe6ff', flicker: 0 });

  // ------------------------------------------------------------------ things that move
  // yaks and porters on the path between Gorak Shep and base camp, out and back
  const haul = track(walked[1].slice().reverse());
  const herd = lite ? 10 : 16;
  const yaks = new THREE.InstancedMesh(yak(), matt(glow, { vertexColors: true }), herd);
  add(yaks, 'yak-train');
  const marchers = lite ? 10 : 18;
  const legs = new THREE.InstancedMesh(walker(), matt(glow, { vertexColors: true }), marchers);
  const tops = new THREE.InstancedMesh(jacket(), matt(glow, { vertexColors: true }), marchers);
  const jc = new THREE.Color();
  for (let i = 0; i < marchers; i++) tops.setColorAt(i, jc.set(JACKETS[i % JACKETS.length]));
  add(legs, 'yak-train');
  add(tops, 'yak-train');
  const haulLength = haul.getLength();
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const walkTo = (meshes, i, metres, size, aside, t) => {
    const lap = ((metres % (2 * haulLength)) + 2 * haulLength) % (2 * haulLength);
    const back = lap > haulLength;
    const u = (back ? 2 * haulLength - lap : lap) / haulLength;
    haul.getPointAt(Math.min(0.9999, u), v);
    haul.getTangentAt(Math.min(0.9999, u), w);
    if (back) w.negate();
    const turn = Math.atan2(w.x, w.z);
    v.x += Math.cos(turn) * aside;
    v.z -= Math.sin(turn) * aside;
    v.y = ground.heightAt(v.x, v.z) + Math.abs(Math.sin(t * 4 + i)) * 0.14;
    const m = place(v, { turn, size });
    for (const mesh of meshes) mesh.setMatrixAt(i, m);
  };
  // the flying camera stops where the yak train is, so start the herd there
  const meet = (() => {
    let best = [Infinity, 0];
    for (let i = 0; i <= 200; i++) {
      const d = haul.getPointAt(i / 200, v).distanceTo(spot['yak-train']);
      if (d < best[0]) best = [d, (i / 200) * haulLength];
    }
    return best[1];
  })();

  // headlamps: climbers in the icefall, and people going up Kala Patthar before dawn
  const heads = [];
  for (let i = 0; i < 26; i++) heads.push({ i: lamps.add(new THREE.Vector3(), { size: 13, colour: '#eaf3ff', flicker: 0.3 }), path: climbPoints, at: 8 + i * 4.1 + rnd() * 2, speed: 0.11, from: 6, to: 128 });
  const kp = walked[2] ? smooth(walked[2]) : null;
  if (kp) for (let i = 0; i < 16; i++) heads.push({ i: lamps.add(new THREE.Vector3(), { size: 10, colour: '#fff1d0', flicker: 0.3 }), path: kp, at: i * (kp.length / 17), speed: 0.1, from: 0, to: kp.length - 2 });

  // clouds in the valleys, and snow blowing off the highest summits
  for (let i = 0; i < (lite ? 16 : 30); i++) {
    const x = (rnd() - 0.5) * 17000;
    const z = (rnd() - 0.5) * 13000;
    puffs.add(new THREE.Vector3(x - 1400, 6500 + rnd() * 1300, z), new THREE.Vector3(2800, 60, 900), { size: [1300 + rnd() * 900, 1700 + rnd() * 1100], speed: 0.003 + rnd() * 0.003, phase: rnd(), alpha: 0.42, cloud: 1 });
  }
  for (const [id, n, long] of [['everest', 16, 1900], ['lhotse', 10, 1100], ['nuptse', 7, 600]]) {
    for (let i = 0; i < n; i++) puffs.add(spot[id].clone().add(new THREE.Vector3(20, -10, 0)), new THREE.Vector3(long, 130 + rnd() * 160, long * (0.2 + rnd() * 0.16)), { size: [90, 560], speed: 0.045, phase: i / n, alpha: 0.5, shade: 1.06 });
  }

  // choughs, the black birds that follow every lunch stop
  const flock = new THREE.InstancedMesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.7, -2.2, 0.8, 0, 0, 0, -0.7, 0, 0, 0.7, 0, 0, -0.7, 2.2, 0.8, 0], 3)),
    new THREE.MeshBasicMaterial({ color: 0x15171a, side: THREE.DoubleSide }),
    14,
  );
  flock.frustumCulled = false;
  flock.userData.skip = true;
  root.add(flock);

  const snow = snowfall(time, lite ? 2500 : 6000);
  root.add(snow.points);

  for (const b of [stones, tents, halls, pads, boxes, poles, ice, serac, windows, cairn]) root.add(b.build());
  // after dark people are in their tents and lodges, and the yaks are resting lower down
  const outdoors = [bodies.build(), coats.build(), yaks, legs, tops];
  for (const b of outdoors) root.add(b);
  root.add(lamps.build(), puffs.build(), prayerFlags(flags, time, { size: 1.5 }));

  const tick = (t, name) => {
    time.value = t;
    const day = name === 'day' || name === 'sunrise';
    for (const o of outdoors) o.visible = name !== 'night';
    for (let i = 0; i < herd; i++) walkTo([yaks], i, meet + t * 1.5 - 30 + i * 8.5, 1.9, (i % 3) - 1, t);
    for (let i = 0; i < marchers; i++) walkTo([legs, tops], i, meet - 70 + t * 2.1 - i * 47 + (i % 4) * 7, 2, 3 + (i % 2), t * 1.6);
    for (const m of [yaks, legs, tops]) m.instanceMatrix.needsUpdate = true;
    yaks.computeBoundingSphere();
    legs.computeBoundingSphere();
    tops.computeBoundingSphere();

    for (const h of heads) {
      const span = h.to - h.from;
      const f = h.from + ((h.at + t * h.speed) % span);
      const k = Math.floor(f);
      lamps.move(h.i, v.lerpVectors(h.path[k], h.path[k + 1], f - k).setY(v.y + 3));
    }

    flock.visible = name !== 'night';
    if (flock.visible) {
      for (let i = 0; i < 14; i++) {
        const a = t * (0.22 + i * 0.009) + i * 1.7;
        const r = 60 + (i % 5) * 26;
        v.set(altar.x + Math.cos(a) * r, altar.y + 45 + Math.sin(t * 0.4 + i) * 9 + i * 2, altar.z + Math.sin(a) * r);
        flock.setMatrixAt(i, place(v, { turn: -a, size: [1.3, 1.3 * Math.sin(t * 9 + i * 2), 1.3] }));
      }
      flock.instanceMatrix.needsUpdate = true;
    }

    // 60 seconds: fly in, wait on the pad, fly out
    heli.visible = day;
    if (day) {
      const s = (t + 24) % 60;
      const gone = s < 14 ? 1 - s / 14 : s > 46 ? (s - 46) / 14 : 0;
      const e = gone * gone * (3 - 2 * gone);
      heli.position.lerpVectors(padSeat, away, e);
      heli.position.y += Math.sin(Math.min(1, gone * 2) * Math.PI * 0.5) * 70;
      heli.position.y = Math.max(heli.position.y, ground.heightAt(heli.position.x, heli.position.z) + (gone ? 12 * Math.min(1, gone * 12) : 0));
      const dx = away.x - padSeat.x;
      const dz = away.z - padSeat.z;
      heli.rotation.y = Math.atan2(dx, dz) + (s < 46 ? Math.PI : Math.PI * (1 - Math.min(1, (s - 46) / 3)));
      rotor.rotation.y = s > 18 && s < 40 ? rotor.rotation.y : t * 26;
    }
  };

  return { root, tick, tint, width, dim, iceMat, snow, lamps, puffs, spot };
}
