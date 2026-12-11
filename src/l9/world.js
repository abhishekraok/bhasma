// Level 9, Banashankari: a forest a hundred years without rain. A dry riverbed is the road → the dead forest →
// a dry stepped tank with an empty pavilion beside it → the bed of a dry lake, under a brown-red moon.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function. Where you cannot go
// there is always something standing: a cut bank, thorn, a parapet, the crust where the last water stood.
// Nothing here is green until the end: weather.js brings the rain, and what comes up after it.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth } from '../util.js';
import { Weather } from './weather.js';

const V3 = THREE.Vector3;
export const ARENA9 = { x: 0, z: -157, r: 15, y: 0.6 };
export const TANK = { x: 0, z: -114, h: 13, floor: 5.5 };
export const MOON9 = new V3(0.24, 0.17, -0.956).normalize(); // low over the lake: ahead of you all the way
export const SEEPS = [{ x: 8.4, z: -13.0 }, { x: 6.3, z: -131.4 }]; // under the riverbank's roots; under the empty pavilion's spout
export const FIRE3 = [3.4, -135.0];
export const DUST = { r: 0.15, g: 0.1, b: 0.058 }; // dust on the night air (particles are unlit: kept dark)
// the height of the way down the level (z falling)
const PROF = [[40, 0], [0, 0], [-20, 0.3], [-40, 0.8], [-46, 1.0], [-55, 3.0], [-260, 3.0]];
// the tank: [chebyshev distance from its centre, height] for each flight and landing, rim to floor
const FLIGHTS = [[13, 3.0], [11, 1.5], [9.5, 1.5], [7.5, 0], [6.5, 0], [5.5, -1.0]];
const along = (T, z) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], smooth(u)); }
  return T[T.length - 1][1];
};
// the colours of a country without water
const BONE = 0xd8cfbd, BONE2 = 0xc8bca6, BONE3 = 0xab9f8a, GREYBARK = 0x8c8274, CHAR = 0x1c1511;
const LAT = 0x9a5534, LATD = 0x7c4128, SAND = 0xb08a5e, SANDD = 0x8e6c48, CLAY = 0x8a5236, WOOD = 0x5a4632, DRIFT = 0xa89c88;
const STRAW = 0xb39a64, STRAW2 = 0x957a46, THORN = 0x463a30, THORN2 = 0x5a4a3c, ROCK = 0x8a7a64, ROCK2 = 0x6c5e4c, ROCK3 = 0xa38e70;
const UP = new V3(0, 1, 0);

export class Level9 extends Level {
  _init() {
    this.arena = ARENA9;
    this.bed = [ // the riverbed: the road for the first stretch, cut a body's height into the land
      { t: 'c', x: 0, z: 5, r: 6.5, pad: 3 },                                                              // 0 a dry pool, where you wake
      { t: 'p', pts: [[0, -1], [3, -12], [0, -22], [-4, -31], [-2, -40], [0, -47.5]], w: 3.0, pad: 2.2 },  // 1 the riverbed
      { t: 'c', x: 7.3, z: -12.8, r: 2.6, pad: 1.2 },                                                       // 2 under the roots: a seep
      { t: 'p', pts: [[-5, -31.2], [-8.6, -31.6]], w: 1.7, pad: 1.2 },                                      // 3 a gully
      { t: 'c', x: -9.9, z: -31.8, r: 2.4, pad: 1.2 },                                                      // 4 a hollow under the bank
      { t: 'c', x: 2.8, z: -41.5, r: 2.4, pad: 1.5 },                                                       // 5 a rock shelf in the bed
    ];
    this.shapes = [
      ...this.bed,
      { t: 'p', pts: [[0, -47], [-1, -54], [1.5, -62], [4.2, -69]], w: 2.6, pad: 2.5 },   // 6 up out of the bed, into the trees
      { t: 'c', x: -1.4, z: -56.6, r: 6.2, pad: 2 },                                       // 7 a clearing the dust dances in
      { t: 'c', x: 4.4, z: -75.4, r: 6.6, pad: 2 },                                        // 8 under the dead banyan: the second fire
      { t: 'p', pts: [[4.5, -81], [1, -88], [-1, -96], [0, -102]], w: 2.6, pad: 2.5 },     // 9 on through the trees
      { t: 'p', pts: [[0.5, -88.4], [-6.4, -88.3]], w: 1.6, pad: 1.2 },                    // 10 a path to an old shrine
      { t: 'c', x: -8.4, z: -88.3, r: 2.4, pad: 1.2 },                                     // 11 the shrine
      { t: 'r', x0: TANK.x - TANK.h, x1: TANK.x + TANK.h, z0: TANK.z - TANK.h, z1: TANK.z + TANK.h, pad: 0.4 }, // 12 the tank
      { t: 'p', pts: [[0, -126], [0, -133], [0, -144]], w: 2.6, pad: 2 },                  // 13 out of the tank, down to the lake
      { t: 'c', x: 3.0, z: -133.2, r: 5.4, pad: 1.5 },                                     // 14 before the empty pavilion: the last fire, and a spout that still drips
      { t: 'c', x: ARENA9.x, z: ARENA9.z, r: ARENA9.r, pad: 1.5 },                         // 15 the dry lake
    ];
    this.gate = { on: false, x0: -3.1, x1: 3.1, z0: -140.6, z1: -139.8, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z); }
  tankC(x, z) { return Math.max(Math.abs(x - TANK.x), Math.abs(z - TANK.z)); }
  tankY(c) {
    const F = FLIGHTS;
    if (c >= F[0][0]) return F[0][1];
    for (let i = 1; i < F.length; i++) if (c >= F[i][0]) return lerp(F[i][1], F[i - 1][1], (c - F[i][0]) / (F[i - 1][0] - F[i][0]));
    return F[F.length - 1][1];
  }
  bedSd(x, z) { let m = 1e9; for (const s of this.bed) m = Math.min(m, this._sd(s, x, z)); return m; }
  lakeSd(x, z) { // the old lake: the arena is its last, deepest bay; the open pan runs on beyond it to the south
    const a = Math.hypot(x - ARENA9.x, z - ARENA9.z) - ARENA9.r, e = (Math.hypot(x / 62, (z + 200) / 50) - 1) * 50;
    return Math.min(a, e);
  }
  seepDip(x, z) { let d = 0; for (const s of SEEPS) { const k = Math.hypot(x - s.x, z - s.z); if (k < 2.3) d -= 0.38 * smooth(sat(1.15 - k / 2.0)); } return d; }
  terrain(x, z) {
    const tc = this.tankC(x, z);
    if (tc < TANK.h) return this.tankY(tc) + (tc < TANK.floor ? this.seepDip(x, z) + (noise2(x * 0.5, z * 0.5) - 0.5) * 0.04 : 0);
    const sd = this.walkSd(x, z), n = fbm(x * 0.045 + 3.3, z * 0.045 + 1.7, 4), n2 = noise2(x * 0.37, z * 0.37) - 0.5;
    const out = smooth(sat((sd - 0.3) / 6)), edge = smooth(sat(sd / 1.5));
    let y = this.prof(z) + out * (0.6 + (n - 0.5) * 3.2) + n2 * (0.05 + 0.25 * edge);    // the forest floor: a little above the way, rolling
    const zb = smooth(sat((z + 56) / 11));
    if (zb > 0) { // the riverbed: cut banks, low where it opens at the start, a body's height deep further on
      const bs = this.bedSd(x, z), cut = smooth(sat((bs - 0.15) / 1.9)), far = smooth(sat((bs - 3) / 18)), bank = lerp(0.7, 3.1, smooth(sat((6 - z) / 10)));
      let yb = this.prof(z) + cut * (bank + (n - 0.5) * 1.4) + far * (n - 0.3) * 3 + n2 * (0.04 + 0.3 * cut) + this.seepDip(x, z);
      const sh = Math.hypot(x - 2.8, z + 41.5); if (sh < 2.8) yb += 1.3 * smooth(sat((2.7 - sh) / 1.4)); // the archer's rock shelf
      y = lerp(y, yb, zb);
    }
    if (tc < 20) y = lerp(3.0 + n2 * 0.06, y, smooth(sat((tc - 14) / 6))); // levelled round the tank's rim
    if (z < -126) { // the lake: the pan, the crust round its last bay, the old shore rising to the trees
      const k = (1 - smooth(sat((this.lakeSd(x, z) - 1) / 7))) * smooth(sat((Math.hypot(x - FIRE3[0], z - FIRE3[1]) - 2.4) / 1.6)); // (the last fire's ground kept level)
      if (k > 0) {
        const da = Math.hypot(x - ARENA9.x, z - ARENA9.z);
        let crust = 1.15 * smooth(sat((da - ARENA9.r - 0.25) / 1.1));
        crust *= 1 - smooth(sat((3.4 - Math.abs(x)) / 1.6)) * smooth(sat((z + 147) / 2)); // the channel the last water left by is the way in
        const pan = ARENA9.y + crust + (noise2(x * 0.11, z * 0.11) - 0.5) * 0.3 * smooth(sat((da - 18) / 6)) + n2 * 0.03;
        y = lerp(y, pan, k);
      }
    }
    return y;
  }
  height(x, z) { return this.terrain(x, z); }
  _sunk(x, z) { const c = this.tankC(x, z); return c >= TANK.floor && c < TANK.h + 0.2 ? 0.45 : 0; } // the ground mesh hides under the steps
  zone(z) { return z > -47 ? 0 : z > -99 ? 1 : z > -141.5 ? 2 : 3; }
  wet(x, z) { if (this.weather && this.weather.rain > 0.45) return true; for (const s of SEEPS) if (s.water && Math.hypot(x - s.x, z - s.z) < 0.7) return true; return false; }
  surface(x, z) { const c = this.tankC(x, z); return c >= TANK.floor && c < TANK.h ? 1 : 0; }
  ambience(zn) { return [1, 3, 3, 3][zn]; } // a few crickets in the riverbed; after that, nothing

  // ---------------- construction ----------------
  _build(renderer) {
    // static geometry merges per material and per 30 m along the way, so the camera and the fires' shadows can skip what is far off
    const scene = this.scene, r = rng(20261209), BB = new Batch(), B = { add: (key, geo, m, col, vary, uvS) => BB.add(key + Math.floor((m.elements[14] + 270) / 30), geo, m, col, vary, uvS), boxes: BB.boxes };
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, addFire, pillar, log, dhuni } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z), AX = ARENA9.x, AZ = ARENA9.z, TX = TANK.x, TZ = TANK.z;
    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const tubes = {}, _q = new THREE.Quaternion(), _v = new V3(), _p = new V3(), _s = new V3();
    const seg = (key, col, a, b, r0, taper = 0.62, n = 5, vary = 0.08) => { // a tapered limb from a to b
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz); if (len < 1e-4) return;
      const g = tubes[taper.toFixed(2) + ':' + n] ||= new THREE.CylinderGeometry(taper, 1, 1, n, 1, true);
      _q.setFromUnitVectors(UP, _v.set(dx / len, dy / len, dz / len));
      B.add(key, g, new THREE.Matrix4().compose(_p.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), _q, _s.set(r0, len, r0)), col, vary);
    };
    const near = (x, z, m) => this.walkSd(x, z) < m;
    // a tree dead so long its bark has gone: bone-white limbs reaching up, nothing on them
    const deadTree = (x, z, s = 1, collide = true) => {
      const y = T(x, z) - 0.3, h = (4.2 + r() * 3.4) * s, rad = (0.13 + r() * 0.08) * s, col = [BONE, BONE2, BONE3][Math.floor(r() * 3)];
      const lean = (r() - 0.5) * 0.3, la = r() * 6.283;
      const top = new V3(x + Math.cos(la) * Math.sin(lean) * h * 0.5, y + h * 0.5, z + Math.sin(la) * Math.sin(lean) * h * 0.5);
      seg('bark', GREYBARK, new V3(x, y, z), top, rad, 0.78, 6);
      const grow = (p, d, len, rr, depth) => {
        const e = p.clone().addScaledVector(d, len);
        seg('bark', col, p, e, rr, 0.6);
        if (depth <= 0) return;
        const nb = depth >= 2 ? 3 : 2;
        for (let i = 0; i < nb; i++) {
          const nd = d.clone(); nd.x += (r() - 0.5) * 1.4; nd.z += (r() - 0.5) * 1.4; nd.y += 0.1 + r() * 0.4; nd.normalize();
          grow(e, nd, len * (0.52 + r() * 0.22), rr * 0.6, depth - 1);
        }
      };
      const nb = 2 + Math.floor(r() * 2);
      for (let i = 0; i < nb; i++) { const a = la + i * 2.3 + r() * 0.8, d = new V3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize(); grow(top, d, h * (0.28 + r() * 0.1), rad * 0.7, 2); }
      if (collide && near(x, z, rad + 3.5)) circle(x, z, rad + 0.1, y + h);
    };
    const stump = (x, z, s = 1, col = GREYBARK) => { const y = T(x, z) - 0.15; cyl('bark', col, x, y, z, 0.16 * s, 0.24 * s, (0.5 + r() * 0.6) * s, 6, r() * 3, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2); };
    // a stump still burning from the fires the drought brought: the only warm light in the forest
    const smolder = (x, z, s = 1) => {
      const y = T(x, z);
      cyl('bark', CHAR, x, y - 0.15, z, 0.2 * s, 0.32 * s, 0.9 * s, 7, r() * 3, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12);
      for (let i = 0; i < 3; i++) { const a = r() * 6.283, l = (0.8 + r() * 0.6) * s; log('bark', CHAR, x + Math.cos(a) * l * 0.5, y + 0.1, z + Math.sin(a) * l * 0.5, 0.06 * s, 0.08 * s, l, 5, Math.PI / 2 - a); }
      if (near(x, z, 2)) circle(x, z, 0.35 * s, y + 1);
      const f = addFire(x, y + 0.85 * s, z, 0.32 * s, { intensity: 11, dist: 11, color: 0xff5a1a, rate: 8, smoke: true, prio: 0.7, cast: false }); f.emberOnly = true;
    };
    const rock = (x, z, s, col) => { const y = T(x, z); blob('stone', col ?? [ROCK, ROCK2, ROCK3][Math.floor(r() * 3)], x, y + s * 0.15, z, s, 0.5 + r() * 0.3, 0, 1 + r() * 0.5, 0.8 + r() * 0.4, r() * 6); };
    const thorn = (x, z, s = 1) => { // a dry thorn bush: dark tangle, spikes
      const y = T(x, z);
      for (let k = 0; k < 2; k++) blob('leaf', k ? THORN : THORN2, x + (r() - 0.5) * 0.5 * s, y + (0.3 + k * 0.25) * s, z + (r() - 0.5) * 0.5 * s, (0.45 + r() * 0.25) * s, 0.75, 0, 1, 1, r() * 6);
      for (let i = 0; i < 5; i++) { const a = r() * 6.283, e = 0.4 + r() * 0.8; seg('bark', 0x3a3028, new V3(x, y + 0.3 * s, z), new V3(x + Math.cos(a) * 0.8 * s, y + (0.3 + e * 0.6) * s, z + Math.sin(a) * 0.8 * s), 0.025 * s, 0.3, 3); }
    };
    const reeds = (x, z, s = 1) => { // reeds that died standing
      const y = T(x, z), n = 7 + Math.floor(r() * 8), cg = new THREE.ConeGeometry(0.022, 1, 4);
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = r() * 0.4 * s, h = (0.8 + r() * 1.0) * s, tl = (r() - 0.5) * 0.5; B.add('leaf', cg, M4(x + Math.cos(a) * d, y + h / 2 - 0.16, z + Math.sin(a) * d, r() * 6, 1, h, 1, tl, (r() - 0.5) * 0.4), r() < 0.5 ? STRAW : STRAW2, 0.15); }
    };
    const skull = (x, z, ry, s = 1) => { // a bullock's skull, long bleached
      const y = T(x, z), fx = Math.sin(ry), fz = Math.cos(ry);
      blob('stone', BONE, x + fx * 0.1 * s, y + 0.08 * s, z + fz * 0.1 * s, 0.13 * s, 0.65, 1, 0.85, 1.9, ry);
      blob('stone', BONE2, x - fx * 0.12 * s, y + 0.13 * s, z - fz * 0.12 * s, 0.14 * s, 0.85, 1, 1.35, 0.9, ry);
      for (const sx of [-1, 1]) {
        const bx = x - fx * 0.17 * s + fz * sx * 0.13 * s, bz = z - fz * 0.17 * s - fx * sx * 0.13 * s, by = y + 0.18 * s;
        const m = new V3(bx + fz * sx * 0.22 * s, by + 0.08 * s, bz - fx * sx * 0.22 * s);
        seg('stone', BONE2, new V3(bx, by, bz), m, 0.04 * s, 0.7, 5);
        seg('stone', BONE3, m, new V3(m.x + fz * sx * 0.05 * s + fx * 0.06 * s, m.y + 0.26 * s, m.z - fx * sx * 0.05 * s + fz * 0.06 * s), 0.028 * s, 0.25, 5);
      }
    };
    const ribs = (x, z, ry, s = 1) => { // what is left of something that died of thirst
      const y = T(x, z), fx = Math.sin(ry), fz = Math.cos(ry), g = new THREE.TorusGeometry(0.42 * s, 0.03 * s, 4, 8, Math.PI);
      for (let i = 0; i < 6; i++) B.add('stone', g, M4(x + fx * i * 0.2 * s, y - 0.08, z + fz * i * 0.2 * s, ry, 1 - i * 0.07, 0.85 - i * 0.07, 1, 0.12 * (i - 2.5), 0), BONE, 0.1);
      log('stone', BONE2, x + fx * 0.5 * s, y + 0.02, z + fz * 0.5 * s, 0.03 * s, 0.035 * s, 1.6 * s, 5, ry);
    };
    const fishBones = (x, z, ry, s = 1) => {
      const y = T(x, z) + 0.02, fx = Math.sin(ry), fz = Math.cos(ry);
      log('stone', BONE, x, y, z, 0.012 * s, 0.018 * s, 0.9 * s, 4, ry);
      for (let i = -3; i <= 3; i++) for (const sx of [-1, 1]) seg('stone', BONE2, new V3(x + fx * i * 0.1 * s, y, z + fz * i * 0.1 * s), new V3(x + fx * (i * 0.1 - 0.06) * s + fz * sx * 0.13 * s, y, z + fz * (i * 0.1 - 0.06) * s - fx * sx * 0.13 * s), 0.008 * s, 0.4, 3);
      blob('stone', BONE3, x + fx * 0.5 * s, y + 0.03, z + fz * 0.5 * s, 0.09 * s, 0.6, 0, 0.8, 1.3, ry);
    };
    const pot = (x, y, z, s = 1, col = CLAY, broken = false) => {
      const prof = broken ? [[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.28], [0.3, 0.36]] : [[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]];
      B.add('stone', new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y - 0.02, z, r() * 3, 1, 1, 1, broken ? (r() - 0.5) * 0.5 : 0, broken ? (r() - 0.5) * 0.5 : 0), col, 0.1);
    };
    const driftwood = (x, z, ry, len = 3, rad = 0.16) => { const y = T(x, z); log('bark', DRIFT, x, y + rad * 0.5, z, rad * 0.7, rad, len, 6, ry, (r() - 0.5) * 0.1); seg('bark', DRIFT, new V3(x, y + rad, z), new V3(x + Math.cos(ry) * 0.7, y + rad + 0.5, z - Math.sin(ry) * 0.7), rad * 0.4, 0.4, 4); };
    // roots the riverbank has given up: bleached, hanging down the cut face
    const roots = (x, z, dirx, dirz, len = 2.6) => {
      const sx = -dirz, sz = dirx, wob = r() * 6, topY = T(x, z) - 0.05;
      let p = new V3(x, topY, z), rad = 0.08 + r() * 0.06;
      for (let i = 1; i <= 6; i++) { // it snakes down the face, thinning, now and then forking
        const k = i / 6, d = 0.2 + k * len, side = Math.sin(k * 4 + wob) * 0.45;
        const qx = x - dirx * d + sx * side, qz = z - dirz * d + sz * side, g = T(qx, qz);
        const q = new V3(qx, Math.max(g + 0.05, lerp(topY - 0.15, g, Math.pow(k, 1.5)) + 0.12 * (1 - k)), qz);
        seg('bark', i < 3 ? BONE3 : BONE2, p, q, rad, 0.82, 5);
        if (i > 1 && r() < 0.3) { const fx = q.x + sx * (r() - 0.5) * 1.4 - dirx * 0.5, fz = q.z + sz * (r() - 0.5) * 1.4 - dirz * 0.5; seg('bark', BONE2, q, new V3(fx, Math.max(T(fx, fz) + 0.04, q.y - 0.5), fz), rad * 0.6, 0.4, 4); }
        p = q; rad *= 0.8;
      }
    };

    // ================= A. The dry riverbed =================
    dhuni(0, null, 3.4, 'riverbed', 'Homa of the Dry River');
    for (const [x, z, s] of [[-4.2, 0.4, 0.9], [4.6, -1.2, 0.7], [-3.4, 8.6, 1.0], [3.8, 9.8, 0.8], [-6.0, 4.6, 0.6], [5.2, 2.0, 0.55]]) rock(x, z, s, r() < 0.5 ? ROCK3 : 0xb8a684); // cobbles the river left
    driftwood(-4.6, 6.4, 0.7, 3.2, 0.18); reeds(-5.6, 1.8, 1.1); reeds(5.4, 6.6, 0.9);
    { const x = 3.4, z = -4.2, y = T(x, z); B.add('bark', new THREE.SphereGeometry(0.85, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), M4(x, y - 0.06, z, 0.6, 1, 0.5, 1, 0.16, 0.08), 0x7a6648, 0.12); circle(x, z, 0.8, y + 0.6); } // a coracle, upturned where it was left
    fishBones(-1.6, -5.4, 0.8); skull(-2.2, -15.6, 2.4); fishBones(1.8, -26.4, -0.4, 1.2);
    // the seep under the roots
    { const s = SEEPS[0], y = T(s.x, s.z);
      deadTree(s.x + 2.9, s.z - 0.6, 1.25, false);
      for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3, x = s.x + 3.0 + Math.cos(a) * 0.4, z = s.z + Math.sin(a) * 2.4; roots(x, z, 1, (z - s.z) * 0.12, 2.4 + r() * 0.8); }
      for (const [dx, dz, ss] of [[0.9, 0.9, 0.35], [-0.7, 1.0, 0.28], [1.1, -0.8, 0.4], [-0.2, -1.2, 0.3]]) rock(s.x + dx, s.z + dz, ss, 0x5e5040);
      pot(s.x - 1.2, y + 0.02, s.z + 0.4, 0.7, CLAY, true); }
    // the hollow under the west bank, and the bead in it
    { const x = -10.6, z = -32.2, y = T(x, z);
      box('stone', 0x6a6256, x - 0.9, y - 0.3, z - 0.2, 0.5, 1.6, 0.2, 1.4, 0.04, 0); circle(x - 0.9, z - 0.2, 0.32, y + 1.3); // a hero stone, sunk to the waist
      this._pickup(x + 0.4, y, z + 0.3, 'bead'); skull(x - 0.1, z + 1.4, 0.4, 0.8); }
    // the archer's shelf: slabs of the old bed rock
    for (const [x, z, s] of [[4.6, -40.2, 0.55], [4.8, -43.0, 0.6], [1.2, -43.6, 0.45]]) rock(x, z, s, ROCK2);
    smolder(-5.4, -8.6); smolder(6.2, -25.0, 0.9); smolder(-6.6, -40.6);

    // ================= B. The dead forest =================
    smolder(4.8, -51.4, 1.1); smolder(-7.0, -63.2);
    ribs(-4.4, -58.6, 1.1, 1.1); skull(2.2, -53.8, 3.6); skull(-6.2, -54.0, 1.0, 0.9); ribs(3.4, -60.8, -0.5, 0.9);
    // the dead banyan the second fire is kindled under: white trunks, aerial roots hanging to the ground and holding nothing up
    dhuni(5.6, null, -74.6, 'banyan', 'Homa of the Dead Banyan');
    { const bx = 11.8, bz = -80.6, by = T(bx, bz) - 0.4;
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.4, d = 0.7; seg('bark', i % 2 ? BONE2 : BONE3, new V3(bx + Math.cos(a) * d, by, bz + Math.sin(a) * d), new V3(bx + Math.cos(a) * d * 0.5, by + 6.8, bz + Math.sin(a) * d * 0.5), 0.5, 0.7, 7); }
      circle(bx, bz, 1.5, by + 7);
      const crown = new V3(bx, by + 6.6, bz);
      for (let i = 0; i < 7; i++) { // boughs spreading out over the clearing, and down from them the roots
        const a = i * 0.9 + 2.1 + r() * 0.3, L = 5 + r() * 3.5, e = new V3(bx + Math.cos(a) * L, by + 7.6 + r() * 1.6, bz + Math.sin(a) * L);
        seg('bark', BONE, crown, e, 0.34, 0.4, 6);
        if (i < 3) { const f = crown.clone().lerp(e, 0.62); this._flag(f.x, f.y - 0.62, f.z, a, 0.28, 1.2, 0x8a6a4a); } // strips of cloth people tied here once, gone the colour of dust
        for (let k = 0; k < 2; k++) { const d = new V3(Math.cos(a + (r() - 0.5)), 0.4, Math.sin(a + (r() - 0.5))).normalize(); seg('bark', BONE2, e, e.clone().addScaledVector(d, 2 + r() * 2), 0.12, 0.4, 5); }
        for (let k = 0; k < 4; k++) { const u = 0.35 + r() * 0.6, rx = lerp(bx, e.x, u), rz = lerp(bz, e.z, u); if (near(rx, rz, 0.7)) continue; const ry = lerp(crown.y, e.y, u); seg('bark', BONE3, new V3(rx, ry, rz), new V3(rx + (r() - 0.5) * 0.3, T(rx, rz) - 0.1, rz + (r() - 0.5) * 0.3), 0.045, 0.6, 4); }
      }
    }
    smolder(-1.6, -71.0, 0.8);
    skull(1.0, -84.6, 1.9); ribs(3.6, -89.2, 2.4); fishBones(-3.0, -93.2, 0.4);
    // the old shrine off the path: a serpent stone under a slab, and a kamandalu nobody came back for
    { const x = -9.2, z = -88.6, y = T(x, z);
      box('stone', SANDD, x - 0.6, y - 0.3, z, 1.6, 0.55, 1.6); box('stone', SAND, x - 0.6, y + 0.25, z, 1.3, 0.1, 1.3);
      for (const sz of [-1, 1]) { box('stone', SANDD, x - 1.1, y + 0.35, z + sz * 0.5, 0.18, 1.3, 0.18); } box('stone', SAND, x - 0.85, y + 1.65, z, 1.0, 0.14, 1.5);
      box('stone', 0x6a6256, x - 1.0, y + 0.35, z, 0.36, 0.8, 0.12, Math.PI / 2); blob('stone', 0x6a6256, x - 1.0, y + 1.15, z, 0.24, 1.05, 1, 0.3, 1, Math.PI / 2);
      circle(x - 0.7, z, 0.85, y + 1.8);
      this._pickup(x + 0.5, y, z + 0.2, 'soma'); pot(x + 0.3, y, z - 0.7, 0.6, CLAY, true); skull(x + 1.1, z + 1.3, 2.8, 0.7);
      this._diya(x - 0.55, y + 0.35, z + 0.4, true); } // someone still keeps a lamp lit here
    smolder(3.4, -94.8, 0.9);

    // ================= C. The dry tank =================
    {
      const highWater = 0.82, saltBand = 0.12;
      const bleached = [0xb0a18b, 0xb8ab94], salt = 0xd2c7ad, worn = 0x947c63;
      const face = new THREE.PlaneGeometry(1, 1), steps = [];
      const plane = (col, x, y, z, w, h, yaw = 0, pitch = 0) => B.add('stone', face, M4(TX + x, y, TZ + z, yaw, w, h, 1, pitch), col, 0.05);
      const panels = (span, track, col, rubbed, draw) => {
        if (!track) { draw(-span, span, col); return; }
        const [left, right] = track;
        draw(-span, left, col); draw(left, right, rubbed); draw(right, span, col);
      };
      for (const [cO, yO, cI, yI] of [[13, 3.0, 11, 1.5], [9.5, 1.5, 7.5, 0], [6.5, 0, 5.5, -1.0]]) {
        const n = Math.round((yO - yI) / 0.25), run = (cO - cI) / n;
        for (let k = 0; k < n; k++) {
          const co = cO - k * run;
          steps.push({ ci: co - run, co, y: yO - (k + 0.5) * (yO - yI) / n + 0.03, red: k % 2 ? LAT : LATD });
        }
        if (cI === 11) steps.push({ ci: 9.5, co: 11, y: 1.53, red: SANDD });
        if (cI === 7.5) steps.push({ ci: 6.5, co: 7.5, y: 0.03, red: SANDD });
      }
      for (const [i, { ci, co, y, red }] of steps.entries()) {
        // The old water left a pale skin. Only the two routes through the gates have worn it away.
        const pale = bleached[i % bleached.length], col = y < highWater ? pale : red;
        const m = (ci + co) / 2, depth = co - ci, base = steps[i + 1]?.y ?? -1.6;
        for (const side of [-1, 1]) {
          const drift = 0.38 * Math.sin(i * 0.72 + side), width = 1.65 + 0.42 * Math.cos(i * 0.55 + side);
          const track = [drift - width, drift + width];
          plane(col, side * m, y, 0, depth, 2 * ci, 0, -Math.PI / 2);
          panels(co, y < highWater && track, col, worn, (x0, x1, tint) => plane(tint, (x0 + x1) / 2, y, side * m, x1 - x0, depth, 0, -Math.PI / 2));
          const risers = (lo, hi, tint, rubbed) => {
            const mid = (lo + hi) / 2, h = hi - lo;
            plane(tint, side * ci, mid, 0, 2 * ci, h, -side * Math.PI / 2);
            panels(ci, rubbed && track, tint, worn, (x0, x1, color) => plane(color, (x0 + x1) / 2, mid, side * ci, x1 - x0, h, side > 0 ? Math.PI : 0));
          };
          if (base < highWater && y > highWater) {
            risers(highWater, y, red, false);
            risers(highWater - saltBand, highWater, salt, true);
            risers(base, highWater - saltBand, pale, true);
          } else risers(base, y, col, y < highWater);
        }
      }
      for (const side of [-1, 1]) { // coping outside the steps
        box('stone', SANDD, TX, 1, TZ + side * 13.3, 27.2, 2.1, 0.6, 0, 0, 0, 0.05);
        box('stone', SANDD, TX + side * 13.3, 1, TZ, 0.6, 2.1, 26, 0, 0, 0, 0.05);
      }
      // the parapet, open to the north and the south where the way goes through
      const par = (x0, x1, z0, z1) => { box('stone', LATD, (x0 + x1) / 2, 3.0, (z0 + z1) / 2, Math.abs(x1 - x0), 0.72, Math.abs(z1 - z0), 0, 0, 0, 0.06); box('stone', SAND, (x0 + x1) / 2, 3.72, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.1, 0.1, Math.abs(z1 - z0) + 0.1); };
      for (const sz of [-1, 1]) { par(TX - 13.5, TX - 2.6, TZ + sz * 13.25 - 0.25, TZ + sz * 13.25 + 0.25); par(TX + 2.6, TX + 13.5, TZ + sz * 13.25 - 0.25, TZ + sz * 13.25 + 0.25); }
      for (const sx of [-1, 1]) par(TX + sx * 13.25 - 0.25, TX + sx * 13.25 + 0.25, TZ - 13.0, TZ + 13.0);
      // small towers at the corners, stepped roofs going up to a pot of stone
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x = TX + sx * 14.3, z = TZ + sz * 14.3, y = T(x, z);
        box('stone', SANDD, x, y - 0.4, z, 2.4, 1.2, 2.4); box('stone', SAND, x, y + 0.8, z, 1.8, 1.7, 1.8);
        for (let i = 0; i < 4; i++) box('stone', i % 2 ? SANDD : SAND, x, y + 2.5 + i * 0.42, z, 2.0 - i * 0.42, 0.42, 2.0 - i * 0.42);
        cyl('stone', SAND, x, y + 4.18, z, 0.12, 0.32, 0.4, 8); blob('stone', SAND, x, y + 4.7, z, 0.24, 0.8, 1);
      }
      // a gateway at each mouth
      for (const sz of [-1, 1]) {
        const z = TZ + sz * 13.25;
        for (const sx of [-1, 1]) pillar(TX + sx * 3.0, 3.0, z, 3.4, SAND, 0.82, false);
        box('stone', SANDD, TX, 6.3, z, 7.2, 0.4, 0.9); box('stone', SAND, TX, 6.7, z, 5.0, 0.35, 0.7);
      }
      // a lamp pillar standing in the middle of the floor, its lamps long dry
      { const x = TX, z = TZ + 0.4, y = T(x, z);
        const bottom = y + 0.35, top = bottom + 4.4;
        const radius = (h) => lerp(0.4, 0.22, (h - bottom) / (top - bottom));
        for (const [lo, hi, col] of [[bottom, highWater - saltBand, bleached[0]], [highWater - saltBand, highWater, salt], [highWater, top, LAT]]) {
          const shaft = new THREE.CylinderGeometry(radius(hi), radius(lo), hi - lo, 8, 1, hi < top);
          B.add('stone', shaft, M4(x, (lo + hi) / 2, z), col, 0.05);
        }
        box('stone', bleached[0], x, y - 0.2, z, 1.4, 0.55, 1.4);
        for (let t = 0; t < 4; t++) {
          const h = y + 1.4 + t * 0.9;
          cyl('stone', h < highWater ? bleached[1] : LATD, x, h, z, 0.62 - t * 0.09, 0.36 - t * 0.05, 0.1, 8);
        }
        blob('stone', SAND, x, y + 5.0, z, 0.3, 0.9, 1); circle(x, z, 0.6, y + 5); }
      // its well, in the floor's corner: mud, and a rope that reaches nothing
      { const x = -3.9, z = -118.3, y = T(x, z);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box('stone', i % 2 ? SAND : SANDD, x + Math.cos(a) * 0.95, y - 0.3, z + Math.sin(a) * 0.95, 0.62, 0.62, 0.3, Math.PI / 2 - a); }
        cyl('stone', 0x1a120c, x, y - 0.25, z, 0.85, 0.85, 0.3, 10); circle(x, z, 1.25, y + 0.4);
        for (const sx of [-1, 1]) cyl('bark', WOOD, x + sx * 1.0, y - 0.1, z, 0.05, 0.06, 1.9, 5); log('bark', WOOD, x, y + 1.75, z, 0.05, 0.05, 2.3, 5, Math.PI / 2);
        seg('bark', 0x6a5a40, new V3(x, y + 1.72, z), new V3(x + 0.05, y + 0.25, z), 0.015, 1, 3);
        pot(x + 1.7, T(x + 1.7, z - 0.9), z - 0.9, 0.7, CLAY, true); }
      // what the water left: pots, lotus stems, fish
      for (const [x, z] of [[-6.8, -108.2], [7.2, -121.4], [-8.4, -120.8], [9.6, -104.8]]) pot(x, T(x, z), z, 0.55 + r() * 0.3, CLAY, r() < 0.6);
      for (let i = 0; i < 9; i++) { const x = TX + (r() - 0.5) * 9, z = TZ + (r() - 0.5) * 9; if (Math.hypot(x - TX, z - TZ) < 1.2) continue; reeds(x, z, 0.45); }
      fishBones(2.6, -110.2, 1.2); fishBones(-1.6, -116.6, 2.6, 0.8); fishBones(3.8, -118.2, -0.6, 1.1);
      smolder(4.3, -118.9, 0.9); smolder(-4.4, -109.2, 0.8); // the last of the lotus beds, burnt where they dried
    }
    // ================= the empty pavilion and the last fire =================
    dhuni(FIRE3[0], null, FIRE3[1], 'pavilion', 'Homa of the Empty Pavilion');
    { const x = 9.6, z = -133.6, y = T(x, z), py = y + 0.62;
      // the spout the offering water ran out by: it still weeps a little into a stone basin
      { const s = SEEPS[1], sy = T(s.x, s.z);
        box('stone', SANDD, 7.0 - 0.32, py - 0.42, s.z, 0.7, 0.14, 0.26); box('stone', SAND, 7.0 - 0.32, py - 0.3, s.z - 0.1, 0.7, 0.08, 0.05); box('stone', SAND, 7.0 - 0.32, py - 0.3, s.z + 0.1, 0.7, 0.08, 0.05);
        for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; if (Math.cos(a) > 0.8) continue; const bx = s.x + Math.cos(a) * 1.3, bz = s.z + Math.sin(a) * 1.3; box('stone', i % 2 ? SAND : SANDD, bx, T(bx, bz) - 0.2, bz, 0.5, 0.36, 0.28, Math.PI / 2 - a); }
        this.spout = new V3(7.0 - 0.64, py - 0.36, s.z); void sy; }
      wall(x - 2.6, x + 2.7, z - 2.7, z + 2.7, py + 5); wall(x - 3.65, x - 2.6, z - 1.15, z + 1.15, y + 0.6);
      box('stone', SANDD, x, y - 0.6, z, 5.2, 1.22, 5.2); box('stone', SAND, x, py - 0.08, z, 5.4, 0.1, 5.4);
      for (let i = 0; i < 3; i++) box('stone', i % 2 ? SAND : SANDD, x - 2.9 - i * 0.3, y - 0.4, z, 0.3, 0.98 - i * 0.2, 2.2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) pillar(x + sx * 1.95, py, z + sz * 1.95, 3.1, SAND, 0.85, false);
      for (const sz of [-1, 1]) pillar(x + 0.2, py, z + sz * 0.8, 3.1, SANDD, 0.6, false);
      box('stone', SANDD, x, py + 3.1, z, 5.4, 0.36, 5.4); box('stone', SAND, x, py + 3.46, z, 4.6, 0.3, 4.6);
      for (let i = 0; i < 3; i++) box('stone', i % 2 ? SAND : SANDD, x, py + 3.76 + i * 0.32, z, 3.6 - i * 0.9, 0.32, 3.6 - i * 0.9);
      cyl('stone', SAND, x, py + 4.7, z, 0.1, 0.3, 0.42, 8);
      box('stone', 0x6a6256, x + 1.4, py, z, 1.0, 0.5, 1.0); box('stone', 0x5a544a, x + 1.4, py + 0.5, z, 1.2, 0.12, 1.2); // a pedestal; what stood on it has gone
      this._diya(x + 1.0, py + 0.62, z + 0.3, false); this._diya(x + 1.0, py + 0.62, z - 0.3, false); }
    for (const [x, z, s] of [[-4.6, -131.2, 0.7], [-5.2, -135.8, 0.9], [5.4, -138.6, 0.6]]) rock(x, z, s);
    deadTree(-6.8, -129.4, 1.2); deadTree(-7.6, -137.6, 1.0);

    // ================= D. The dry lake =================
    { // the crust round the last bay: driftwood, stranded boats, the stakes of old fish-traps standing in the pan
      const hullG = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true, -Math.PI / 2, Math.PI), capG = new THREE.CircleGeometry(0.5, 10, Math.PI, Math.PI);
      const boat = (x, z, ry, len = 4.6) => { // a dugout, stranded when the water went
        const y = T(x, z) + 0.34;
        B.add('bark', hullG, M4(x, y, z, ry, 1, len, 0.72, Math.PI / 2, 0), WOOD, 0.1);
        for (const e of [-1, 1]) B.add('bark', capG, M4(x + Math.sin(ry) * e * len / 2, y, z + Math.cos(ry) * e * len / 2, ry + (e > 0 ? 0 : Math.PI), 1, 0.72, 1), 0x4a3a2a, 0.1);
        circle(x, z, 1.0, y + 1);
      };
      boat(-16.6, -150.8, 0.5); boat(15.2, -166.4, 2.2, 4.0);
      for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 18 + r() * 22, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; if (z > -145 || this.lakeSd(x, z) > 0) continue; const y = T(x, z); seg('bark', WOOD, new V3(x, y - 0.2, z), new V3(x + (r() - 0.5) * 0.3, y + 1.2 + r() * 1.2, z + (r() - 0.5) * 0.3), 0.045, 0.7, 4); }
      for (let i = 0; i < 7; i++) { const a = r() * 6.283, d = 20 + r() * 16, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; if (z > -150 || this.lakeSd(x, z) > 0) continue; r() < 0.5 ? fishBones(x, z, r() * 6, 1.6) : ribs(x, z, r() * 6, 1.4); }
      // a temple the lake once drowned, standing up out of the mud far out on the pan
      { const x = 16, z = -205, y = T(x, z) - 1.2;
        box('stone', SANDD, x, y, z, 5.2, 2.6, 5.2); for (let i = 0; i < 5; i++) box('stone', i % 2 ? SANDD : SAND, x, y + 2.6 + i * 0.9, z, 4.6 - i * 0.75, 0.9, 4.6 - i * 0.75);
        cyl('stone', SAND, x, y + 7.1, z, 0.3, 0.7, 0.8, 8); blob('stone', SAND, x, y + 8.2, z, 0.5, 0.8, 1); }
      deadTree(-20, -146.2, 1.3); deadTree(19.4, -148.8, 1.15); deadTree(-22.4, -165, 1.0); deadTree(23.6, -160.4, 1.2);
    }
    this.arenaFires = [];
    for (let i = 0; i < 7; i++) { // driftwood piled on the crust; his fires, lit when he wakes
      const a = (i / 7) * Math.PI * 2 + Math.PI / 7; if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue;
      const x = AX + Math.sin(a) * 16.4, z = AZ + Math.cos(a) * 16.4, y = T(x, z);
      for (let k = 0; k < 4; k++) { const b = k * 1.57 + r() * 0.4; seg('bark', DRIFT, new V3(x + Math.cos(b) * 0.6, y - 0.05, z + Math.sin(b) * 0.6), new V3(x, y + 1.6, z), 0.07, 0.6, 5); }
      this.arenaFires.push(addFire(x, y + 1.35, z, 0.6, { on: false, intensity: 40, dist: 26, color: 0xff7a3a, prio: 1.6, smoke: true }));
    }

    // ================= E. The dead forest itself =================
    const view = (x, z) => x > 1.5 && x < 18 && z > -2 && z < 17; // the title camera stands here, looking in at the fire
    const big = [];
    for (let i = 0; i < 6000 && big.length < 140; i++) {
      const x = -60 + r() * 120, z = -235 + r() * 262, sd = this.walkSd(x, z);
      if (sd < 2.4 || sd > 40 || view(x, z) || this.tankC(x, z) < 15.5 || this.lakeSd(x, z) < 4) continue;
      if (big.some((b) => Math.hypot(b[0] - x, b[1] - z) < 4.6)) continue;
      big.push([x, z]); deadTree(x, z, 0.9 + r() * 0.75);
    }
    for (let i = 0, n = 0; i < 2000 && n < 60; i++) { const x = -40 + r() * 80, z = -180 + r() * 196, sd = this.walkSd(x, z); if (sd < 1.6 || sd > 16 || view(x, z) || this.tankC(x, z) < 14.5 || this.lakeSd(x, z) < 1) continue; stump(x, z, 0.8 + r() * 0.6); n++; }
    for (let i = 0, n = 0; i < 2000 && n < 34; i++) { const x = -36 + r() * 72, z = -150 + r() * 160, sd = this.walkSd(x, z); if (sd < 2 || sd > 14 || view(x, z) || this.tankC(x, z) < 14.5) continue; const a = r() * 3.14, l = 2.5 + r() * 3; if (this.walkSd(x + Math.sin(a) * l / 2, z + Math.cos(a) * l / 2) < 0.6 || this.walkSd(x - Math.sin(a) * l / 2, z - Math.cos(a) * l / 2) < 0.6) continue; driftwood(x, z, a, l, 0.14 + r() * 0.12); n++; }
    for (let i = 0; i < 360; i++) { const x = -44 + r() * 88, z = -185 + r() * 205, sd = this.walkSd(x, z); if (sd < 1.2 || this.tankC(x, z) < 14.5 || view(x, z)) continue; rock(x, z, 0.3 + r() * 1.0); }
    for (let i = 0, n = 0; i < 1500 && n < 90; i++) { const x = -34 + r() * 68, z = -150 + r() * 165, sd = this.walkSd(x, z); if (sd < 1.4 || sd > 10 || this.tankC(x, z) < 14.5 || view(x, z)) continue; thorn(x, z, 0.8 + r() * 0.6); n++; }
    for (let i = 0, n = 0; i < 800 && n < 22; i++) { const x = -30 + r() * 60, z = -140 + r() * 150, sd = this.walkSd(x, z); if (sd < 1.2 || sd > 9 || this.tankC(x, z) < 14.5) continue; r() < 0.5 ? skull(x, z, r() * 6) : ribs(x, z, r() * 6, 0.8 + r() * 0.4); n++; }

    // ================= F. The edge of the way =================
    const edgeAt = (x, z, dir) => {
      if (this.tankC(x, z) < 13.9) return;                                   // the tank has its parapet
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.25)) return;
      const y = T(x, z), q = r(), da = Math.hypot(x - AX, z - AZ);
      if (da < ARENA9.r + 2.5) { // the crust: driftwood, boulders, dead reeds, bones
        if (q < 0.14) { const l = 1.8 + r() * 1.6; if (this.walkSd(x + Math.sin(dir) * l / 2, z + Math.cos(dir) * l / 2) > 0.25 && this.walkSd(x - Math.sin(dir) * l / 2, z - Math.cos(dir) * l / 2) > 0.25) { driftwood(x, z, dir, l, 0.13 + r() * 0.08); return; } }
        if (q < 0.55) { const s = 0.45 + r() * 0.5; blob('stone', r() < 0.5 ? ROCK3 : 0x9a8a70, x, y + s * 0.15, z, s, 0.55 + r() * 0.25, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else if (q < 0.85) reeds(x, z, 0.8 + r() * 0.5); else thorn(x, z, 0.9);
        return;
      }
      if (z > -48) { // the riverbed: the cut bank is the wall; at its foot, stones, roots, drift
        if (q < 0.3) { const s = 0.3 + r() * 0.45; blob('stone', r() < 0.5 ? ROCK3 : ROCK, x, y + s * 0.15, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else if (q < 0.62) { // roots down the bank face, from its lip toward the bed
          let ox = this.walkSd(x + 0.3, z) - this.walkSd(x - 0.3, z), oz = this.walkSd(x, z + 0.3) - this.walkSd(x, z - 0.3); const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
          roots(x + ox * 1.7, z + oz * 1.7, ox, oz);
        }
        else if (q < 0.82) thorn(x, z, 0.8 + r() * 0.3); else reeds(x, z, 0.8);
        return;
      }
      if (q < 0.4) { const s = 0.3 + r() * 0.4; blob('stone', [ROCK, ROCK2, ROCK3][Math.floor(r() * 3)], x, y + s * 0.15, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
      else if (q < 0.9) thorn(x, z, 0.85 + r() * 0.35); else reeds(x, z, 0.9);
    };
    for (const line of this._outline(-36, 36, -176, 16, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], sg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + sg && sg > 1e-6) { const u = (next - acc) / sg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.75 + r() * 0.45; }
        acc += sg;
      }
    }

    this._backdrop();
    this.partBoxes = BB.boxes;
    for (const k of Object.keys(BB.parts)) mats[k] ||= mats[k.replace(/-?\d+$/, '')]; // every chunk shares its material
    this.meshes = BB.build(scene, mats);
    this._grass(r, this.q.grass);
    for (const im of this.grass) { const a = im.instanceColor.array; for (let i = 0; i < a.length; i += 3) { a[i] *= 2.5; a[i + 1] *= 1.06; a[i + 2] *= 1.2; } im.instanceColor.needsUpdate = true; } // straw: no blade of it is green
    this._seeps();
    this._decals(); this._sky(renderer); this._lights();
    this.weather = new Weather(this);
  }

  _terrainMesh(mats, r) {
    const x0 = -64, x1 = 64, z0 = -244, z1 = 34, nx = 128, nz = 278;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, this.terrain(x, z) - this._sunk(x, z)); }
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3), ck = new Float32Array(pp.count * 2);
    const cDust = new THREE.Color(0x6c5238), cLitter = new THREE.Color(0x5a4636), cPath = new THREE.Color(0x7e6240), cBed = new THREE.Color(0x76583a), cBank = new THREE.Color(0x8c6236),
      cTank = new THREE.Color(0x5a4230), cPan = new THREE.Color(0x9c8668), cBay = new THREE.Color(0x76604a), cDamp = new THREE.Color(0x2e241c), cRock = new THREE.Color(0x7a6a58), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      let cs = 0.22, cc = 1.7; // crack strength and cells per metre
      tmp.copy(cDust).lerp(cLitter, smooth(sat(n * 1.6 - 0.3)));
      tmp.lerp(cPath, 1 - smooth(sat((sd + 1.0 + n * 0.8) / 1.3)));
      if (cz > -50 && this.bedSd(cx, cz) < 0.6) { tmp.lerp(cBed, 0.8); cs = 0.85; cc = 1.25; }
      tmp.lerp(cBank, smooth(sat((slope - 0.7) / 0.7)) * (cz > -56 ? 1 : 0.4));
      tmp.lerp(cRock, smooth(sat((slope - 1.6) / 0.8)));
      const tc = this.tankC(cx, cz);
      if (tc < TANK.floor) { tmp.copy(cTank); cs = 0.95; cc = 0.8; }
      if (cz < -128) {
        const ls = this.lakeSd(cx, cz), da = Math.hypot(cx - ARENA9.x, cz - ARENA9.z);
        if (ls < 1.5) { tmp.lerp(cPan, smooth(sat((1.5 - ls) / 2))); cs = 1; cc = 0.5; }
        if (da < ARENA9.r + 0.3) { tmp.copy(cBay); cc = 0.62; }
      }
      for (const s of SEEPS) { const k = Math.hypot(cx - s.x, cz - s.z); if (k < 2.6) { tmp.lerp(cDamp, 1 - smooth(sat((k - 0.6) / 2.0))); if (k < 2) cs *= 0.3; } }
      const v = 0.82 + n * 0.4 + (r() - 0.5) * 0.1;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; ck[(i + k) * 2] = cs; ck[(i + k) * 2 + 1] = cc; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3)); ng.setAttribute('crack', new THREE.BufferAttribute(ck, 2));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    // the ground cracks into plates where water stood; when the rain comes it darkens, and the cracks fill
    const U = this.groundU = { uWet: { value: 0 } };
    const gm = this.groundMat = mats.ground.clone();
    gm.onBeforeCompile = (sh) => {
      sh.uniforms.uWet = U.uWet;
      sh.vertexShader = 'attribute vec2 crack; varying vec2 vCrack; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vCrack = crack; vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `uniform float uWet; varying vec2 vCrack; varying vec3 vWp;
        vec2 ch2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
        float crackD(vec2 x){ vec2 n=floor(x), f=fract(x), mg=vec2(0.0), mr=vec2(0.0); float md=8.0;
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 rr=g+ch2(n+g)-f; float d=dot(rr,rr); if(d<md){ md=d; mr=rr; mg=g; } }
          md=8.0;
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 rr=g+ch2(n+g)-f; if(dot(mr-rr,mr-rr)>0.00001) md=min(md,dot(0.5*(mr+rr),normalize(rr-mr))); }
          return md; }
        ` + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float cEdge = 0.0;
          { float fade = 1.0 - smoothstep(22.0, 55.0, length(vWp - cameraPosition));
            float k = vCrack.x * fade;
            if (k > 0.01) { float d = crackD(vWp.xz * vCrack.y); cEdge = (1.0 - smoothstep(0.025, 0.075, d)) * k;
              diffuseColor.rgb *= 1.0 - cEdge * 0.7;
              diffuseColor.rgb *= 1.0 + smoothstep(0.08, 0.16, d) * (1.0 - smoothstep(0.16, 0.34, d)) * k * 0.1; } }
          diffuseColor.rgb *= 1.0 - uWet * 0.45;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.014, 0.018), uWet * cEdge * 0.95);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, mix(0.62, 0.34, cEdge), uWet);`);
    };
    const m = new THREE.Mesh(ng, gm); m.receiveShadow = true; this.scene.add(m); this.groundMesh = m;
    { // the land on out to the haze, coarse: the pan to the south, dead forest everywhere else
      const S = 4, X0 = -220, X1 = 220, Z0 = -420, Z1 = 200, P = [], Cc = [], cF = new THREE.Color(0x4e3a28), cP = new THREE.Color(0x8a7458), c = new THREE.Color();
      const inner = (x, z) => x > x0 + 1 && x < x1 - 1 && z > z0 + 1 && z < z1 - 1;
      for (let x = X0; x < X1; x += S) for (let z = Z0; z < Z1; z += S) {
        if (inner(x, z) && inner(x + S, z) && inner(x, z + S) && inner(x + S, z + S)) continue;
        const q = [[x, z], [x + S, z], [x + S, z + S], [x, z + S]].map(([a, b]) => [a, this.terrain(a, b) - (inner(a, b) ? 0.25 : 0), b]);
        for (const i of [0, 2, 1, 0, 3, 2]) { P.push(...q[i]); c.copy(cF).lerp(cP, 1 - smooth(sat((this.lakeSd(q[i][0], q[i][2]) - 1) / 10))).multiplyScalar(0.8 + fbm(q[i][0] * 0.1, q[i][2] * 0.1, 2) * 0.4); Cc.push(c.r, c.g, c.b); }
      }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); fg.computeVertexNormals();
      const fm = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })); fm.receiveShadow = true; this.scene.add(fm);
    }
  }
  ground(x, z) { return this.height(x, z); }

  _scatterGrass(r, dens, put) { // a little dead grass on the banks and in the trees; none on the way, the tank or the pan
    for (let i = 0; i < Math.floor(70000 * dens); i++) {
      const x = -42 + r() * 84, z = -150 + r() * 168, sd = this.walkSd(x, z);
      if (sd < 0.5 || sd > 14 || this.tankC(x, z) < 14.5 || this.lakeSd(x, z) < 3) continue;
      if (fbm(x * 0.13 + 4, z * 0.13 + 9, 3) < 0.45 + r() * 0.25) continue;
      put(x, this.terrain(x, z) - 0.03, z, 0.32 + r() * 0.42 + Math.min(sd, 6) * 0.03, 0.8 + r() * 0.4);
    }
  }

  _seeps() { // two places where water still stands: a mouthful or two, and then mud until the next rest
    const mat = this.seepMat = new THREE.ShaderMaterial({ // dark water; the rust sky in it at a low angle; rings from the drip
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vW;
        void main(){ vec2 c=vUv-0.5; float r=length(c)*2.0;
          vec3 V=normalize(cameraPosition-vW); float fr=pow(1.0-max(V.y,0.0),2.5);
          vec3 col=mix(vec3(0.014,0.02,0.028),vec3(0.2,0.085,0.04),fr);
          float ring=sin(r*24.0-uT*2.6)*0.5+0.5; col+=vec3(0.06,0.08,0.1)*pow(ring,10.0)*(1.0-r);
          gl_FragColor=vec4(col,(1.0-smoothstep(0.7,1.0,r))*0.95); }`,
    });
    this.seeps = SEEPS;
    for (const s of SEEPS) {
      const y = this.terrain(s.x, s.z) + 0.15, m = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(s.x, y, s.z); m.renderOrder = 1; this.scene.add(m);
      s.mesh = m; s.y = y; s.water = true;
    }
  }
  setSeep(s, full) { s.water = full; s.mesh.position.y = s.y - (full ? 0 : 0.06); s.mesh.scale.setScalar(full ? 1 : 0.55); }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA9.x, ARENA9.y + 0.12, ARENA9.z, 24, 0x7a4220);
    this.arenaDecal.material.opacity = 0.05;
    this.veil = this._dustVeil(0, this.terrain(0, -140.2) + 2.3, -140.2, 6.6, 5.0);
  }
  _dustVeil(x, y, z, w, h) { // a curtain of blowing dust across the way down to the lake
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uA: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uA; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vUv*vec2(3.0,4.0); float v=n(p+vec2(uT*0.7,-uT*0.1))*0.5+n(p*2.3+vec2(uT*1.1,-uT*0.2))*0.3+n(p*5.0+vec2(uT*1.6,0.0))*0.2;
          float edge=smoothstep(0.0,0.12,vUv.x)*(1.0-smoothstep(0.88,1.0,vUv.x))*(1.0-smoothstep(0.6,1.0,vUv.y))*smoothstep(0.0,0.08,vUv.y);
          gl_FragColor=vec4(mix(vec3(0.025,0.014,0.008),vec3(0.15,0.09,0.05),v*v), (0.12+v*0.5)*edge*uA); }`,
    }));
    veil.position.set(x, y, z); veil.renderOrder = 5; this.scene.add(veil); return veil;
  }

  _backdrop() { // the Deccan's flat-topped hills, and on the skyline the dead forest, black against the haze
    const g = new THREE.Group(), rr = rng(919);
    for (const [R, hb, hk, col, k] of [[300, 10, 30, 0x1c0e08, 4.1], [560, 22, 52, 0x140906, 6.3]]) {
      const N = 160, pos = [];
      const H = (a) => { const f = fbm(a * k + R * 0.013, 3.7, 4); return hb + hk * (0.25 + 0.75 * smooth(sat((f - 0.42) * 7))) + f * 6; };
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 90];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -40), ...P(v, -40), ...P(v, H(v)), ...P(u, -40), ...P(v, H(v)), ...P(u, H(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    const parts = [], tg = new THREE.CylinderGeometry(0.6, 1, 1, 4, 1, true), q = new THREE.Quaternion(), v = new V3();
    const limb = (a, b, rad) => { const d = v.subVectors(b, a), len = d.length(); q.setFromUnitVectors(UP, d.normalize()); const gg = tg.clone(); gg.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new V3(rad, len, rad))); parts.push(gg); };
    for (let i = 0; i < 90; i++) {
      const a = rr() * 6.283, d = 185 + rr() * 60, x = Math.sin(a) * d, z = Math.cos(a) * d - 90, h = 16 + rr() * 16, base = new V3(x, -6, z), top = new V3(x + (rr() - 0.5) * 3, h * 0.55, z);
      limb(base, top, 0.9);
      for (let k = 0; k < 4; k++) { const b = rr() * 6.283, e = new V3(top.x + Math.cos(b) * h * 0.3, top.y + h * (0.2 + rr() * 0.3), top.z + Math.sin(b) * h * 0.3); limb(top, e, 0.45); limb(e, new V3(e.x + Math.cos(b + 0.6) * h * 0.15, e.y + h * 0.15, e.z + Math.sin(b + 0.6) * h * 0.15), 0.22); }
    }
    const trees = new THREE.Mesh(mergeAll(parts), new THREE.MeshBasicMaterial({ color: 0x0e0604, fog: false })); trees.frustumCulled = false; g.add(trees);
    this.scene.add(g); this.backdrop = g;
  }

  _sky(renderer) {
    const U = this.skyU = { uMoon: { value: MOON9 }, uCloud: { value: 0 }, uFlash: { value: 0 }, uRain: { value: 0 }, uT: { value: 0 } };
    const mat = this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uMoon; uniform float uCloud,uFlash,uRain,uT; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){
          vec3 d=normalize(vD); float y=d.y;
          vec3 col=mix(vec3(0.085,0.028,0.01),vec3(0.02,0.007,0.004),smoothstep(-0.03,0.24,y));   // rust haze, hot at the horizon
          col=mix(col,vec3(0.003,0.002,0.002),smoothstep(0.2,0.85,y));
          float m=max(dot(d,uMoon),0.0);
          vec3 rt=normalize(cross(uMoon,vec3(0.0,1.0,0.0))), up=cross(rt,uMoon);
          vec2 q=vec2(dot(d,rt),dot(d,up))/0.085; float rr=length(q);
          float disc=(1.0-smoothstep(0.95,1.0,rr))*step(0.0,dot(d,uMoon));
          float mar=fb(q*2.2+3.0);
          vec3 moon=vec3(1.0,0.3,0.12)*(1.1-0.45*smoothstep(0.38,0.68,mar))*(0.7+0.3*sqrt(max(0.0,1.0-rr*rr)));
          vec3 halo=vec3(0.6,0.15,0.04)*(pow(m,110.0)*0.45+pow(m,14.0)*0.1+pow(m,3.0)*0.015);
          vec2 cp=d.xz/(max(y,0.0)+0.12)*0.9+vec2(uT*0.015,uT*0.006);
          float cf=fb(cp)+fb(cp*2.3-uT*0.01)*0.35;
          float cov=smoothstep(0.95-uCloud*0.8,1.08-uCloud*0.62,cf)*smoothstep(-0.04,0.1,y);
          cov=max(cov,uCloud*uCloud*0.9*smoothstep(-0.06,0.12,y));
          vec3 ccol=vec3(0.012,0.008,0.007)+vec3(0.3,0.08,0.025)*pow(m,6.0)*0.4*(1.0-uCloud*0.6)+vec3(0.5,0.55,0.72)*uFlash*(0.35+cf*0.8);
          col+=halo*(1.0-cov*0.9);
          col=mix(col,moon*vec3(0.95,0.6,0.5),disc*(1.0-cov*0.97));
          col=mix(col,ccol,cov);
          col=mix(col,col*vec3(0.7,0.76,0.88)+vec3(0.004,0.005,0.007),uRain*0.7);
          col=mix(col,vec3(0.012,0.006,0.004),1.0-smoothstep(-0.25,0.0,y));
          gl_FragColor=vec4(col,1.0); }`,
    });
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat));
    const N = 700, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(97);
    for (let i = 0; i < N; i++) { // few stars get through the dust, and those warm
      const u = rr(), a = rr() * 6.283, y = 0.18 + u * 0.82, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3) * 0.9 + 0.08;
      pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b, b * 0.82, b * 0.66], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starMat = new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false });
    sky.add(new THREE.Points(sg, this.starMat));
    sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
    this.scene.add(sky);
    try {
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pm.fromScene(es, 0.04).texture; this.scene.environmentIntensity = 1.1; pm.dispose();
    } catch (e) { console.warn('env map failed', e); }
  }
  _lights() {
    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight(0x9a7054, 0x2a180e, 0.5); sc.add(this.hemi);
    const moon = this.moon = new THREE.DirectionalLight(0xff9864, 1.5);
    moon.castShadow = true; moon.shadow.mapSize.set(this.q.shadow, this.q.shadow);
    const c = moon.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 160;
    moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06;
    sc.add(moon); sc.add(moon.target);
    sc.fog = new THREE.FogExp2(0x2c1a10, 0.02);
    this.zones = this._atmos(); this.zones0 = this._atmos(); // zones0 keeps the dry night; the weather pulls zones away from it
    const Z = this.zones[0];
    this._zf = { fog: Z.fog.clone(), d: Z.d, hemi: Z.hemi, moon: Z.moon, vol: Z.vol, y: 0 };
  }
  _atmos() { // fog colour and density, sky and moon light, and haze in the moonlight, per zone: rust and dust
    return [
      { fog: new THREE.Color(0x24150c), d: 0.019, hemi: 1.7, moon: 4.4, vol: 0.009 },
      { fog: new THREE.Color(0x2a180c), d: 0.022, hemi: 1.6, moon: 4.2, vol: 0.013 },
      { fog: new THREE.Color(0x22140c), d: 0.019, hemi: 1.6, moon: 4.2, vol: 0.01 },
      { fog: new THREE.Color(0x2c170c), d: 0.015, hemi: 1.7, moon: 5.0, vol: 0.01 },
    ];
  }

  // ---------------- per-frame ----------------
  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.position.set(sx + MOON9.x * 80, sy + MOON9.y * 80, sz + MOON9.z * 80); // the base level keeps its own moon; this one is low and ahead
    this.fx.setMoon(this.moon, MOON9, this._zf.vol, this._zf.y);
    this.skyU.uT.value = this.time; this.seepMat.uniforms.uT.value = this.time;
    this.weather.update(dt, focus, camera);
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random, W = this.weather, dry = 1 - (W ? W.rain : 0);
    if (zn < 3 && R() < dt * 9 * dry) { // dust motes on the air
      const x = focus.x + (R() - 0.5) * 24, z = focus.z + (R() - 0.5) * 24;
      fx.alpha.spawn({ x, y: focus.y + 0.3 + R() * 4, z, vx: 0.6 + R() * 0.4, vy: (R() - 0.5) * 0.15, vz: (R() - 0.5) * 0.4, life: 6, s0: 0.05, s1: 0.05, r: 0.36, g: 0.26, b: 0.16, a: 0.45 });
    }
    // dust devils: little whirlwinds that wander the dead forest and fall apart
    const D = this.devils ||= [];
    if (zn < 3 && dry > 0.5 && D.length < (zn === 1 ? 3 : 1) && R() < dt * 0.5) {
      const a = R() * 6.283, d = 9 + R() * 18; D.push({ x: focus.x + Math.cos(a) * d, z: focus.z + Math.sin(a) * d, vx: (R() - 0.5) * 1.6, vz: (R() - 0.5) * 1.6, life: 0, dur: 7 + R() * 6, k: 0.7 + R() * 0.6, ph: R() * 6 });
    }
    for (let i = D.length - 1; i >= 0; i--) {
      const d = D[i]; d.life += dt; if (d.life > d.dur || Math.hypot(d.x - focus.x, d.z - focus.z) > 40) { D.splice(i, 1); continue; }
      d.vx += (R() - 0.5) * dt * 2; d.vz += (R() - 0.5) * dt * 2; d.x += d.vx * dt; d.z += d.vz * dt;
      const fade = Math.min(1, d.life / 1.5, (d.dur - d.life) / 2);
      this.whirl(fx, d.x, d.z, d.k, fade * dt * 34, d.life * 7 + d.ph, 0.16);
    }
    for (const s of SEEPS) if (s.water && R() < dt * 7 && Math.hypot(s.x - focus.x, s.z - focus.z) < 26) { // glints on standing water
      const a = R() * 6.283, d = R() * 0.55; fx.add.spawn({ x: s.x + Math.cos(a) * d, y: s.y + 0.02, z: s.z + Math.sin(a) * d, life: 0.5, s0: 0.1, s1: 0.02, r: 0.7, g: 0.85, b: 1.0, a: 0.8 });
    }
    if (this.spout && R() < dt * 5 && this.spout.distanceToSquared(focus) < 900) { const s = SEEPS[1]; // drops from the pavilion's spout
      fx.add.spawn({ x: this.spout.x, y: this.spout.y, z: this.spout.z, vx: -0.15, vy: -0.2, life: 0.32, s0: 0.05, s1: 0.04, r: 0.5, g: 0.55, b: 0.6, a: 0.8, grav: 9.8 });
      if (R() < 0.4) fx.splash({ x: s.x + 0.1, y: s.y - 0.02, z: s.z }, 1); }
    if (zn === 3 && R() < dt * 7 * dry) { // dust running low over the pan
      const a = R() * 6.28, d = R() * 15, x = ARENA9.x + Math.cos(a) * d, z = ARENA9.z + Math.sin(a) * d;
      fx.alpha.spawn({ x, y: ARENA9.y + 0.15 + R() * 0.5, z, vx: 2.2 + R(), vy: 0.05, vz: (R() - 0.5) * 0.6, life: 2.6, s0: 0.5, s1: 1.9, ...DUST, a: 0.09, drag: 0.3 });
    }
  }
  // one frame of a whirl of dust standing at (x, z): used by the devils here and by Durgama's whirlwinds
  whirl(fx, x, z, k, n, ph, a = 0.2, lift = 1, col = DUST) {
    let m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    const y0 = this.height(x, z);
    while (m-- > 0) {
      const h = Math.random() * 4.6 * k * lift, ang = ph + Math.random() * 6.283, rad = (0.2 + h * 0.24) * (0.7 + Math.random() * 0.5);
      const ca = Math.cos(ang), sa = Math.sin(ang), sp = 2.6 + h * 0.6;
      fx.alpha.spawn({ x: x + ca * rad, y: y0 + h, z: z + sa * rad, vx: -sa * sp, vy: 0.9 + Math.random() * 0.8, vz: ca * sp, life: 0.7 + Math.random() * 0.4, s0: 0.3 + h * 0.1, s1: 0.9 + h * 0.25, r: col.r, g: col.g, b: col.b, a, drag: 1.6 });
    }
  }
}

function mergeAll(geos) { // one geometry from many (positions and normals only), for the skyline
  let n = 0; for (const g of geos) n += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return out;
}
