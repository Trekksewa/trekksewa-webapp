// Sun, moon, stars and the colour of the air, for four times of day. Changing the time slides
// every value from where it is now, so the light moves across the mountains.

import * as THREE from 'three';

// az: compass direction the light comes from. el: degrees above the horizon.
const c = (hex) => new THREE.Color(hex);
export const TIMES = {
  sunrise: { az: 96, el: 11, sun: c('#ffc08a'), power: 3.1, sky: c('#8fb4dc'), ground: c('#6b6068'), fill: 1.7, top: c('#3f6fae'), low: c('#ffd2a6'), haze: c('#e8cdbb'), stars: 0.12, glow: 0.45, exposure: 1.0, clouds: 0.5 },
  day: { az: 158, el: 47, sun: c('#fff4e2'), power: 3.7, sky: c('#b9d8f7'), ground: c('#7a6c5c'), fill: 1.25, top: c('#1f62b4'), low: c('#bfdcf2'), haze: c('#cfe2f0'), stars: 0, glow: 0, exposure: 0.92, clouds: 0.75 },
  sunset: { az: 272, el: 9, sun: c('#ffb277'), power: 3.1, sky: c('#93a6dc'), ground: c('#57505c'), fill: 1.25, top: c('#2f4a8c'), low: c('#ffbe92'), haze: c('#dcb0a4'), stars: 0.2, glow: 0.7, exposure: 1.0, clouds: 0.45 },
  night: { az: 205, el: 42, sun: c('#a9c3ff'), power: 0.85, sky: c('#31477f'), ground: c('#10131f'), fill: 0.62, top: c('#050a1c'), low: c('#1a2b54'), haze: c('#141f3d'), stars: 1, glow: 1, exposure: 1.18, clouds: 0.1 },
};

const direction = (az, el) => {
  const a = THREE.MathUtils.degToRad(az);
  const e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

const copy = (t) => ({ ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.isColor ? v.clone() : v])), dir: direction(t.az, t.el) });

export class Sky {
  constructor(scene, renderer, { shadow, radius }) {
    Object.assign(this, { renderer, radius });
    this.glow = { value: 0 }; // shared by every lamp, tent and window
    this.now = copy(TIMES.day);
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadow, shadow);
    Object.assign(this.sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1000, far: 42000 });
    this.sun.shadow.normalBias = 24;
    this.sun.shadow.bias = -0.0006;
    this.fill = new THREE.HemisphereLight();
    scene.add(this.sun, this.sun.target, this.fill);
    scene.fog = this.fog = new THREE.FogExp2(0xffffff, 1 / 62000);
    this.sun.target.position.set(0, 5500, 0);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(70000, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, disc: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, stars: { value: 0 } },
        vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 top, low, haze, disc, dir;
          uniform float stars;
          float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
          void main() {
            vec3 d = normalize(vDir);
            vec3 col = mix(low, top, pow(clamp(d.y * 1.5, 0.0, 1.0), 0.55));
            col = mix(haze, col, smoothstep(-0.04, 0.12, d.y));
            float towards = max(dot(d, dir), 0.0);
            col += disc * (pow(towards, 8.0) * 0.16 + pow(towards, 90.0) * 0.28) * (1.0 - stars * 0.75);
            col = mix(col, mix(vec3(1.0, 0.97, 0.9), vec3(0.92, 0.94, 1.0), stars), smoothstep(0.99955, 0.99975, towards));
            if (stars > 0.01 && d.y > 0.0) {
              vec3 cell = floor(d * 190.0);
              float r = hash(cell);
              float point = smoothstep(0.42, 0.0, length(fract(d * 190.0) - 0.5));
              float band = exp(-pow(dot(d, normalize(vec3(0.55, 0.42, -0.72))), 2.0) * 22.0);
              float size = step(0.9925 - band * 0.02, r);
              col += vec3(0.85, 0.9, 1.0) * point * size * stars * (0.35 + fract(r * 917.0)) * smoothstep(0.0, 0.14, d.y);
              col += vec3(0.10, 0.11, 0.17) * band * stars * smoothstep(0.0, 0.3, d.y);
            }
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // a sea of cloud hides where the block of mountains ends
    this.mist = new THREE.Mesh(new THREE.CircleGeometry(69000, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }));
    this.mist.position.y = 4380;
    scene.add(this.mist);
    this.apply();
  }

  set(name, seconds) {
    this.name = name;
    this.from = copy({ ...this.now });
    this.from.dir = this.now.dir.clone();
    this.to = copy(TIMES[name]);
    this.t = 0;
    this.seconds = seconds;
    if (!seconds) {
      this.now = this.to;
      this.to = null;
      this.apply();
    }
  }

  /** Returns true while the light is still moving. */
  update(dt) {
    if (!this.to) return false;
    this.t = Math.min(1, this.t + dt / this.seconds);
    const k = this.t * this.t * (3 - 2 * this.t);
    for (const key of Object.keys(this.to)) {
      const [a, b] = [this.from[key], this.to[key]];
      if (b.isColor) this.now[key].lerpColors(a, b, k);
      else if (key === 'dir') {
        // always over the top of the sky, never through the ground
        this.now.dir.lerpVectors(a, b, k);
        this.now.dir.y += Math.sin(k * Math.PI) * 0.12;
        this.now.dir.normalize();
      } else this.now[key] = a + (b - a) * k;
    }
    if (this.t === 1) this.to = null;
    this.apply();
    return true;
  }

  apply() {
    const n = this.now;
    this.sun.position.copy(n.dir).multiplyScalar(20000).add(this.sun.target.position);
    this.sun.color.copy(n.sun);
    this.sun.intensity = n.power;
    this.fill.color.copy(n.sky);
    this.fill.groundColor.copy(n.ground);
    this.fill.intensity = n.fill;
    this.fog.color.copy(n.haze);
    this.mist.material.color.copy(n.haze);
    this.renderer.toneMappingExposure = n.exposure;
    this.glow.value = n.glow;
    const u = this.dome.material.uniforms;
    u.top.value.copy(n.top);
    u.low.value.copy(n.low);
    u.haze.value.copy(n.haze);
    u.disc.value.copy(n.sun);
    u.dir.value.copy(n.dir);
    u.stars.value = n.stars;
  }
}
