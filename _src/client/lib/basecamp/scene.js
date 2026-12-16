// The 3D view of Everest Base Camp: camera, controls, labels and the drawing loop.
// Loaded only when the explore page opens, because it brings the 3D library with it.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Ground } from './terrain.js';
import { Sky } from './sky.js';
import { buildCamp } from './camp.js';
import { Ruler, Trail } from './measure.js';

const FAR = { 1: 30000, 2: 11000, 3: 3400, 4: 1300 }; // how far away a label of each rank still shows
const HOME = { lon: 86.861, lat: 27.9985, look: 95, up: 8, dist: 3400, exact: true };
const rad = THREE.MathUtils.degToRad;
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

export async function start({ canvas, labels, data, places, heightsUrl, reduced, lite, onpick, onlost, onreadout, onmeasure }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let ratio = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 5, 160000);
  const ground = new Ground(data.map, { step: lite ? 2 : 1 });
  scene.add(await ground.load(heightsUrl));
  const sky = new Sky(scene, renderer, { shadow: lite ? 2048 : 4096, radius: 9500 });
  const camp = buildCamp({ ground, sky, places, data, lite });
  scene.add(camp.root);
  const ruler = new Ruler(ground, { width: camp.width, dim: camp.dim });
  scene.add(ruler.root);
  const trail = new Trail(ground, data.walk);
  // nothing that stands on the ground casts a shadow: at this scale only the mountains do
  let dirty = true;
  ground.onchange = () => (dirty = true);

  // ------------------------------------------------------------------ camera
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    screenSpacePanning: false,
    enableDamping: !reduced,
    dampingFactor: 0.08,
    minDistance: 45,
    maxDistance: 15000,
    maxPolarAngle: rad(88),
    zoomSpeed: 1.1,
    rotateSpeed: 0.55,
    mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
    touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE },
  });
  controls.addEventListener('change', () => (dirty = true));
  controls.addEventListener('start', () => (flight = null));

  let flight = null;
  let size = { w: 1, h: 1 };
  const narrow = () => Math.min(1.9, Math.max(1, 1.15 / camera.aspect));
  const poseOf = ({ lon, lat, look, up, dist, exact }) => {
    const r = exact ? dist : dist * narrow();
    return { target: ground.at(lon, lat), s: new THREE.Spherical(r, Math.PI / 2 - rad(up), -rad(look)) };
  };
  // Spherical angles: theta is measured from +z (south), so looking north means standing south.
  const standAt = (target, s) => {
    const p = new THREE.Vector3().setFromSpherical(s);
    camera.position.set(target.x + p.x, target.y + p.y, target.z + p.z);
    controls.target.copy(target);
  };
  const spherical = () => new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const clear = () => {
    const floor = ground.heightAt(camera.position.x, camera.position.z) + 5;
    if (camera.position.y < floor) camera.position.y = floor;
  };
  const flyTo = (pose, seconds) => {
    if (reduced || !seconds) {
      standAt(pose.target, pose.s);
      clear();
      dirty = true;
      return;
    }
    const from = { target: controls.target.clone(), s: spherical() };
    let turn = pose.s.theta - from.s.theta;
    turn = ((((turn + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const far = from.target.distanceTo(pose.target);
    flight = { from, to: pose, turn, t: 0, seconds, hop: Math.min(2600, far * 0.45) };
  };
  const stepFlight = (dt) => {
    flight.t = Math.min(1, flight.t + dt / flight.seconds);
    const k = ease(flight.t);
    const { from, to, turn, hop } = flight;
    const target = from.target.clone().lerp(to.target, k);
    const s = new THREE.Spherical(Math.exp(THREE.MathUtils.lerp(Math.log(from.s.radius), Math.log(to.s.radius), k)) + Math.sin(Math.PI * k) * hop, THREE.MathUtils.lerp(from.s.phi, to.s.phi, k), from.s.theta + turn * k);
    standAt(target, s);
    clear();
    if (flight.t === 1) flight = null;
    dirty = true;
  };

  // keep the point being looked at on the ground, and inside the area we have heights for
  const settle = () => {
    const t = controls.target;
    const keepX = THREE.MathUtils.clamp(t.x, -ground.width * 0.47, ground.width * 0.47) - t.x;
    const keepZ = THREE.MathUtils.clamp(t.z, -ground.depth * 0.47, ground.depth * 0.47) - t.z;
    const dy = (ground.heightAt(t.x + keepX, t.z + keepZ) - t.y) * 0.12;
    const move = new THREE.Vector3(keepX, Math.abs(dy) > 0.02 ? dy : 0, keepZ);
    if (move.lengthSq() > 0) {
      t.add(move);
      camera.position.add(move);
      dirty = true;
    }
  };

  // keep what is being looked at clear of the open card, by sliding the picture sideways or up
  const room = { left: 0, bottom: 0, x: 0, y: 0 };
  // and a little below the middle otherwise, so there is sky above the summits
  const frame = () => camera.setViewOffset(size.w, size.h, -room.x / 2, room.y / 2 - size.h * 0.17 * (1 - Math.min(1, room.y / 200)), size.w, size.h);
  const makeRoom = (dt) => {
    const k = reduced ? 1 : Math.min(1, dt * 5);
    const [dx, dy] = [room.left - room.x, room.bottom - room.y];
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    room.x += dx * k;
    room.y += dy * k;
    frame();
    dirty = true;
  };

  // ------------------------------------------------------------------ labels
  const pins = places.map((p) => {
    const el = labels.querySelector(`[data-pin="${p.id}"]`);
    el.addEventListener('click', () => (measuring ? addPoint(camp.spot[p.id]) : onpick(p.id)));
    const lift = p.group === 'peaks' ? 130 : p.group === 'climb' ? 30 : 15;
    return { ...p, el, pos: camp.spot[p.id].clone().setY(camp.spot[p.id].y + lift), shown: false };
  });
  let chosen = null;
  const known = new Map();
  const v = new THREE.Vector3();
  const hidden = (pos) => {
    // walk from the camera towards the label and see whether a ridge is in the way
    const far = camera.position.distanceTo(pos);
    const n = Math.min(70, Math.max(16, Math.ceil(far / 70)));
    for (let i = 1; i < n - 1; i++) {
      v.lerpVectors(camera.position, pos, (i / n) ** 1.4);
      if (ground.heightAt(v.x, v.z) > v.y + 2) return true;
    }
    return false;
  };
  // the buttons and the card are in the way too
  const chromeOf = () => ['.bx-head', '.bx-time', '.bx-tools', '.bx-bar', '.bx-card', '.bx-list', '.bx-hint', '.bx-panel:not([hidden])', '.bx-readout'].map((c) => canvas.parentElement.querySelector(c));
  let blocked = [];
  let blockedAt = -1e9;
  const measure = () => {
    if (performance.now() - blockedAt < 400) return;
    blockedAt = performance.now();
    const o = canvas.getBoundingClientRect();
    blocked = chromeOf().filter(Boolean).map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]);
  };
  const drawLabels = () => {
    measure();
    const boxes = [...blocked];
    const ordered = pins
      .map((p) => ({ p, d: camera.position.distanceTo(p.pos) }))
      .sort((a, b) => (b.p.id === chosen) - (a.p.id === chosen) || a.p.rank - b.p.rank || a.d - b.d);
    for (const { p, d } of ordered) {
      v.copy(p.pos).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.w;
      let y = (-v.y * 0.5 + 0.5) * size.h;
      let at = null;
      const wide = (p.wide ||= p.el.offsetWidth || 120);
      let show = v.z < 1 && x > wide * 0.3 && x < size.w - wide * 0.3 && y > 36 && y < size.h - 10;
      if (show && p.id !== chosen) show = d < FAR[p.rank] * (p.group === 'peaks' ? 2.6 : 1);
      // a label can slide down a little to get out from under a button
      if (show) {
        show = [0, 20, 40, 60, 80].some((drop) => {
          const b = [x - wide / 2 - 5, y + drop - 44, x + wide / 2 + 5, y + drop + 2];
          const fits = boxes.every((o) => b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]);
          if (fits) [at, y] = [b, y + drop];
          return fits;
        });
      }
      if (show && hidden(p.pos)) show = false;
      if (show) {
        boxes.push(at);
        p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      if (show !== p.shown) {
        p.shown = show;
        p.el.classList.toggle('is-on', show);
      }
    }
  };

  // ------------------------------------------------------------------ clicking on things
  const ray = new THREE.Raycaster();
  const skipping = (o) => {
    for (let k = o; k; k = k.parent) if (k.userData.skip) return true;
    return false;
  };
  const targets = [];
  camp.root.traverse((o) => {
    if (o.isMesh && !skipping(o) && (o.userData.id || o.userData.ids?.some(Boolean))) targets.push(o);
  });
  const pickAt = (px, py) => {
    const ndc = new THREE.Vector2((px / size.w) * 2 - 1, -(py / size.h) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(targets, false)[0];
    const id = hit && (hit.object.userData.id || hit.object.userData.ids?.[hit.instanceId]);
    if (id && places.some((p) => p.id === id) && !hidden(hit.point.clone().setY(hit.point.y + 3))) return id;
    // small things are hard to hit: take the nearest one that is showing, within a fingertip
    let best = [34, null];
    for (const p of pins) {
      const d = camera.position.distanceTo(p.pos);
      if (d > FAR[p.rank] * (p.group === 'peaks' ? 2.6 : 1)) continue;
      v.copy(camp.spot[p.id]).project(camera);
      if (v.z > 1) continue;
      const gap = Math.hypot((v.x * 0.5 + 0.5) * size.w - px, (-v.y * 0.5 + 0.5) * size.h - py);
      if (gap < best[0] && !hidden(p.pos)) best = [gap, p.id];
    }
    return best[1];
  };
  // where a ray from the screen meets the ground: walk along it, then close in on the crossing
  const ndc = (px, py) => new THREE.Vector2((px / size.w) * 2 - 1, -(py / size.h) * 2 + 1);
  const p = new THREE.Vector3();
  const outside = (q) => Math.abs(q.x) > ground.width * 0.497 || Math.abs(q.z) > ground.depth * 0.497;
  const groundAt = (px, py) => {
    ray.setFromCamera(ndc(px, py), camera);
    const { origin, direction } = ray.ray;
    const above = (t) => {
      p.copy(origin).addScaledVector(direction, t);
      return p.y - ground.heightAt(p.x, p.z);
    };
    let [before, t] = [0, camera.near];
    for (let i = 0; i < 500 && t < 70000; i++) {
      const gap = above(t);
      // past the edge of the block and heading further out: it will not come back
      if (outside(p) && p.x * direction.x + p.z * direction.z > 0) return null;
      if (gap < 0) {
        let [a, b] = [before, t];
        for (let k = 0; k < 14; k++) {
          const m = (a + b) / 2;
          if (above(m) < 0) b = m;
          else a = m;
        }
        above(b);
        return outside(p) ? null : new THREE.Vector3(p.x, ground.heightAt(p.x, p.z), p.z);
      }
      before = t;
      t += Math.max(1.5, gap * 0.4);
    }
    return null;
  };

  // ------------------------------------------------------------------ heights and distances
  let measuring = false;
  const reportMeasure = () => onmeasure?.(ruler.summary());
  const addPoint = (q) => {
    ruler.add(q);
    dirty = true;
    reportMeasure();
  };
  let hover = null;
  let readAt = 0;
  let lastRead = '';
  const readout = (force) => {
    if (!onreadout || (!force && performance.now() - readAt < 120)) return;
    readAt = performance.now();
    const spot = hover && groundAt(hover[0], hover[1]);
    const q = spot || controls.target;
    const [lon, lat] = ground.lonLat(q.x, q.z);
    // how many metres a pixel covers where the view is pointed, for the scale bar
    const perPixel = (2 * camera.position.distanceTo(controls.target) * Math.tan(rad(camera.fov / 2))) / size.h;
    v.copy(controls.target).project(camera);
    const aim = [(v.x * 0.5 + 0.5) * size.w, (-v.y * 0.5 + 0.5) * size.h];
    const now = { at: spot ? 'pointer' : 'middle', height: q.y, lon, lat, perPixel, aim };
    const key = `${now.at}${Math.round(q.y)}${lon.toFixed(4)}${lat.toFixed(4)}${perPixel.toFixed(2)}${aim.map(Math.round)}`;
    if (key === lastRead) return;
    lastRead = key;
    onreadout(now);
  };
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    readout(true);
  });

  let down = null;
  canvas.addEventListener('pointerdown', (e) => (down = e.isPrimary && e.button === 0 ? [e.offsetX, e.offsetY, performance.now()] : null));
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const still = Math.hypot(e.offsetX - down[0], e.offsetY - down[1]) < 7 && performance.now() - down[2] < 600;
    down = null;
    if (!still) return;
    if (measuring) {
      const q = groundAt(e.offsetX, e.offsetY);
      if (q) addPoint(q);
      return;
    }
    const id = pickAt(e.offsetX, e.offsetY);
    if (id) onpick(id);
  });
  let hoverAt = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || performance.now() - hoverAt < 90) return;
    hoverAt = performance.now();
    hover = [e.offsetX, e.offsetY];
    readout(true);
    canvas.style.cursor = measuring ? 'crosshair' : pickAt(e.offsetX, e.offsetY) ? 'pointer' : '';
  });

  // ------------------------------------------------------------------ drawing
  const resize = () => {
    const r = canvas.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    size = { w: r.width, h: r.height };
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    frame();
    const scale = (size.h * ratio) / (2 * Math.tan(rad(camera.fov / 2)));
    camp.lamps.uniforms.uScale.value = scale;
    camp.snow.uniforms.uScale.value = scale;
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  let clock = 0;
  let last = performance.now();
  let frames = 0;
  let slow = 0;
  let onScreen = true;
  let mapTo = 0;
  let running = true;
  new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(canvas);

  const draw = (dt) => {
    makeRoom(dt);
    if (flight) stepFlight(dt);
    else {
      controls.update();
      settle();
      clear();
    }
    camera.lookAt(controls.target);
    const dist = camera.position.distanceTo(controls.target);
    const above = camera.position.y - ground.heightAt(camera.position.x, camera.position.z);
    const near = THREE.MathUtils.clamp(Math.min(dist * 0.1, above * 0.5), 1.5, 60);
    if (Math.abs(near - camera.near) / camera.near > 0.1) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    sky.dome.position.copy(camera.position);
    camp.width.value = THREE.MathUtils.clamp(dist * 0.0017, 0.7, 14);
    ruler.resize(camp.width.value);
    if (sky.update(dt)) {
      renderer.shadowMap.needsUpdate = true;
      dirty = true;
    }
    const m = ground.uniforms.uMap;
    if (m.value !== mapTo) {
      m.value = reduced ? mapTo : THREE.MathUtils.clamp(m.value + Math.sign(mapTo - m.value) * dt * 2, 0, 1);
      dirty = true;
    }
    const n = sky.now;
    camp.tint.value.copy(n.haze).lerp(new THREE.Color(1, 1, 1), 0.45 * (1 - n.stars));
    camp.puffs.uniforms.uCloud.value = n.clouds * (camp.snow.points.visible ? 1.3 : 1);
    camp.iceMat.emissiveIntensity = 0.34 * (1 - n.stars * 0.88);
    camp.dim.value = 1 - n.stars * 0.62;
    camp.snow.uniforms.uTint.value.copy(camp.tint.value);
    if (reduced && !dirty) return;
    dirty = false;
    camp.tick(clock, sky.name);
    renderer.render(scene, camera);
    drawLabels();
    readout();
  };

  const loop = (now) => {
    if (!running) return;
    requestAnimationFrame(loop);
    const gap = Math.max(0, (now - last) / 1000); // the first frame's time can be a little before ours
    last = now;
    if (document.hidden || !onScreen) return;
    // flights and the light keep to real time even when frames are slow
    if (!reduced) clock += Math.min(0.1, gap);
    draw(Math.min(1, gap));
    // too slow on this device: draw fewer pixels
    if (gap < 0.5 && ++frames > 20) slow = slow * 0.95 + gap * 0.05;
    if (frames > 80 && slow > 0.034 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.78);
      frames = 0;
      slow = 0;
      resize();
    }
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    running = false;
    onlost?.();
  });

  sky.set('day', 0);
  flyTo(poseOf(HOME), 0);
  renderer.shadowMap.needsUpdate = true;
  draw(0.016);
  requestAnimationFrame(loop);

  const nudge = (fn) => {
    const s = flight ? flight.to.s.clone() : spherical();
    const target = flight ? flight.to.target.clone() : controls.target.clone();
    fn(s, target);
    s.radius = THREE.MathUtils.clamp(s.radius, controls.minDistance, controls.maxDistance);
    s.phi = THREE.MathUtils.clamp(s.phi, rad(6), rad(88));
    flyTo({ target, s }, 0.45);
    if (flight) flight.hop = 0;
  };

  return {
    goTo(id) {
      const p = places.find((x) => x.id === id);
      chosen = id;
      for (const pin of pins) pin.el.classList.toggle('is-chosen', pin.id === id);
      const pose = poseOf({ ...p, ...p.view });
      const far = controls.target.distanceTo(pose.target);
      flyTo(pose, THREE.MathUtils.clamp(1.4 + far / 3800, 1.6, 3.6));
      dirty = true;
    },
    clearChoice() {
      chosen = null;
      for (const pin of pins) pin.el.classList.remove('is-chosen');
      dirty = true;
    },
    setRoom(left, bottom) {
      Object.assign(room, { left, bottom });
    },
    home: () => flyTo(poseOf(HOME), 2.2),
    setTime(name) {
      sky.set(name, reduced ? 0 : 2.6);
      renderer.shadowMap.needsUpdate = true;
      dirty = true;
    },
    setMap(on) {
      if (on) ground.showMap();
      mapTo = on ? 1 : 0;
      // a map reads best from above
      if (on) flyTo(poseOf({ lon: 86.846, lat: 27.991, look: 20, up: 58, dist: 5200 }), 2.4);
    },
    setSnow(on) {
      camp.snow.points.visible = on;
      sky.fog.density = on ? 1 / 5200 : 1 / 62000;
      dirty = true;
    },
    zoom: (f) => nudge((s) => (s.radius *= f)),
    turn: (deg) => nudge((s) => (s.theta += rad(deg))),
    tilt: (deg) => nudge((s) => (s.phi += rad(deg))),
    move: (right, ahead) =>
      nudge((s, t) => {
        const d = s.radius * 0.22;
        const [sin, cos] = [Math.sin(s.theta), Math.cos(s.theta)];
        t.x += (cos * right - sin * ahead) * d;
        t.z += (-sin * right - cos * ahead) * d;
        t.y = ground.heightAt(t.x, t.z);
      }),
    mapTiles: () => ground.mapTiles,
    setContours(on) {
      ground.uniforms.uContour.value = on ? 1 : 0;
      dirty = true;
    },
    measure(on, from) {
      measuring = on;
      ruler.clear();
      if (on && from) ruler.add(camp.spot[from]);
      canvas.style.cursor = on ? 'crosshair' : '';
      dirty = true;
      reportMeasure();
    },
    undoPoint() {
      ruler.undo();
      dirty = true;
      reportMeasure();
    },
    clearPoints() {
      ruler.clear();
      dirty = true;
      reportMeasure();
    },
    /** The ground model's height at a place, in metres. */
    heightOf: (id) => camp.spot[id].y,
    /**
     * How far a place is from where people stay: on foot along the mapped trail when it is near
     * the trail, otherwise in a straight line from Base Camp.
     */
    distances(id) {
      if (known.has(id)) return known.get(id);
      const here = camp.spot[id];
      const byName = (x) => places.find((q) => q.id === x);
      const out = {};
      if (trail.gap(here) < 120) {
        const ref = id === 'gorak-shep' ? 'base-camp' : 'gorak-shep';
        const there = camp.spot[ref];
        // describe the walk uphill, the way people mostly do it
        const up = here.y >= there.y;
        const walk = up ? trail.between(there, here) : trail.between(here, there);
        if (walk && walk.along > 60) out.walk = { ...walk, ref, refName: byName(ref).name, up };
      }
      const base = camp.spot['base-camp'];
      out.straight = Math.hypot(here.x - base.x, here.z - base.z);
      out.rise = here.y - base.y;
      known.set(id, out);
      return out;
    },
  };
}
