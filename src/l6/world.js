// Level 6, the War Camp: Mahiṣa's host camped on the rim of the plateau at night.
// The outer pickets (thorn hedges, watch fires, scrub) → the tent lanes (canvas, cook fires, banners) → the elephant
// lines and the chariot park → the parade ground before the general's pavilion. The camp does not stop at the edge of
// the walkable ground: tents and fires run on across the plateau to the horizon (instanced far out, never collided with).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Level, Batch, M4, MOON_DIR } from '../level.js';
import { moonTexture } from '../tex.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';

const V3 = THREE.Vector3;
export const ARENA6 = { x: 0, z: -153, r: 15, y: 2.0 };
export const GATE6 = { x: 0, z: -168.7 };       // the pavilion's gate: Cāmara rides in through it
export const FIRES6 = [[0, 3.6], [3.2, -71.4], [0, -126.6]];
const PROF = [[60, 0], [2, 0], [-16, 0.3], [-30, 0.5], [-44, 0.9], [-62, 1.2], [-82, 1.3], [-98, 1.7], [-118, 2.0], [-400, 2.0]];
const RIM = [[60, -29], [-30, -29], [-52, -37], [-90, -42], [-400, -46]]; // where the plateau breaks off to the west
const along = (T, z, ease) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], ease ? smooth(u) : u); }
  return T[T.length - 1][1];
};
// the camp's colours
const P = {
  canvas: 0xa08d6c, canvas2: 0x877358, canvas3: 0x6f5f4b, dark: 0x150f0d, red: 0x8e1d16, red2: 0x6c1510, black: 0x1b1618, gold: 0xc0913c,
  pole: 0x3b2a1d, pole2: 0x4f3a27, rope: 0x7c6a4a, iron: 0x3a3634, thorn: 0x2c2519, thorn2: 0x3a311f, hay: 0x8e7b44, hay2: 0x6c5c33,
  leather: 0x4c2d1b, bone: 0xcfc6b0, char: 0x1a1512, stone: 0x5c5850, stoneD: 0x45423e,
};

export class Level6 extends Level {
  _init() {
    this.arena = ARENA6;
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6.5, pad: 3 },                                      // 0 where you wake: the scrub outside the pickets
      { t: 'p', pts: [[0, 0], [1.6, -8], [1.2, -14.5]], w: 1.9, pad: 2 },          // 1 a gap in the outer thorn
      { t: 'c', x: 0.5, z: -22.5, r: 8.2, pad: 2 },                                // 2 the picket yard
      { t: 'p', pts: [[-6, -24.5], [-13, -25.6], [-17.6, -26.2]], w: 1.5, pad: 1.5 }, // 3 out to the rim
      { t: 'c', x: -19.6, z: -26.4, r: 2.8, pad: 1.5 },                            // 4 the lookout over the edge (bead)
      { t: 'p', pts: [[0.5, -29], [0, -40], [0, -56]], w: 2.0, pad: 2 },           // 5 through the palisade gate and up the first lane
      { t: 'c', x: 0, z: -58.5, r: 3.6, pad: 2 },                                  // 6 the crossing
      { t: 'p', pts: [[-2, -58.5], [-13, -58.5]], w: 1.6, pad: 1.5 },              // 7 the west lane
      { t: 'c', x: -15.4, z: -58.5, r: 2.8, pad: 1.5 },                            // 8 the commander's tent (soma)
      { t: 'p', pts: [[2, -58.5], [10.5, -58.5]], w: 1.6, pad: 1.5 },              // 9 the east lane
      { t: 'c', x: 12.8, z: -58.5, r: 2.7, pad: 1.5 },                             // 10 the bowmen's corner
      { t: 'p', pts: [[0, -61], [2.5, -66]], w: 1.9, pad: 2 },                     // 11 the second lane
      { t: 'c', x: 3.2, z: -72, r: 6.2, pad: 2 },                                  // 12 the cook square (fire)
      { t: 'p', pts: [[3, -77], [1, -86], [0, -96]], w: 2.0, pad: 2 },             // 13 the third lane
      { t: 'p', pts: [[1.2, -83.8], [-3.4, -84.4]], w: 1.4, pad: 1 },              // 14 an alcove between tents
      { t: 'c', x: 0, z: -109, r: 12.5, pad: 2 },                                  // 15 the elephant lines and the chariot park
      { t: 'c', x: 0, z: -126.6, r: 3.7, pad: 2 },                                 // 16 the last fire
      { t: 'p', pts: [[0, -120], [0, -139.5]], w: 2.0, pad: 2 },                   // 17 to the parade ground
      { t: 'c', x: ARENA6.x, z: ARENA6.z, r: ARENA6.r, pad: 1.5 },                 // 18 the parade ground
    ];
    this.gate = { on: false, x0: -2.7, x1: 2.7, z0: -138.5, z1: -137.7, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z, true); }
  rimX(z) { return along(RIM, z, false) + (fbm(z * 0.06 + 2.2, 4.4, 3) - 0.5) * 4; }
  terrain(x, z) {
    const sd = this.walkSd(x, z), out = smooth(sat((sd - 0.5) / 8));
    const n = fbm(x * 0.045 + 3.1, z * 0.045 + 7.7, 4), n2 = noise2(x * 0.4, z * 0.4) - 0.5;
    let y = this.prof(z) + out * (n - 0.42) * 2.4 + n2 * (0.04 + 0.16 * sat(sd / 2));
    for (const [fx, fz] of FIRES6) { const d = Math.hypot(x - fx, z - fz); if (d < 3.6) y = lerp(this.prof(fz), y, smooth(sat((d - 2.0) / 1.6))); } // level under each fire
    const da = Math.hypot(x - ARENA6.x, z - ARENA6.z) - ARENA6.r; if (da < 6) y = lerp(ARENA6.y, y, smooth(sat((da + 0.5) / 6))); // the parade ground is beaten flat
    const k = sat((this.rimX(z) - x) / 10); if (k > 0) y -= 52 * smooth(k) + 6 * k * fbm(x * 0.2, z * 0.2, 2); // the edge of the plateau
    return y;
  }
  height(x, z) { return this.terrain(x, z); }
  farY(x, z) { return -1.4 + Math.max(0, Math.hypot(x - 20, z + 80) - 125) * 0.065; } // the plain past the camp rises toward the horizon, so its fires show over the palisade
  zone(z) { return z > -40.5 ? 0 : z > -94 ? 1 : z > -138.4 ? 2 : 3; }
  wet() { return false; }
  surface() { return 0; }
  ambience(zn) { return [0, 1, 1, 3][zn]; }
  arrowStop(x, y, z) { // canvas, stakes and fences stop arrows
    const G = this._agrid; if (!G) return false;
    const c = G.get(Math.floor(x / 2) + ',' + Math.floor(z / 2)); if (!c) return false;
    for (const o of c) {
      if (y > o.top) continue;
      if (o.r != null) { if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) return true; }
      else if ((!o.dyn || o.on) && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return true;
    }
    return false;
  }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261206), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, addFire, brazier, log, dhuni } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z);
    const keep = this.keep = []; // ground held by built things: no filler tent lands on it
    const hold = (x, z, rad) => keep.push([x, z, rad]);
    const held = (x, z, pad = 0) => keep.some((k) => Math.hypot(x - k[0], z - k[1]) < k[2] + pad);
    this._terrainMesh(mats, r);

    // ---------------- small parts ----------------
    const _q = new THREE.Quaternion(), _up = new V3(0, 1, 0), _dv = new V3(), UC = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    const strut = (key, col, ax, ay, az, bx, by, bz, rad = 0.02) => { // a pole or a rope from a to b
      _dv.set(bx - ax, by - ay, bz - az); const len = _dv.length(); if (len < 1e-4) return; _dv.divideScalar(len); _q.setFromUnitVectors(_up, _dv);
      B.add(key, UC, new THREE.Matrix4().compose(new V3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, new V3(rad, len, rad)), col, 0.05);
    };
    const lowY = (x, z, hw, hd, ry = 0) => { // the lowest ground under a footprint: things are sunk to it, never left floating
      const s = Math.sin(ry), c = Math.cos(ry); let m = T(x, z);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) m = Math.min(m, T(x + a * hw * c + b * hd * s, z - a * hw * s + b * hd * c));
      return m;
    };
    const PRISM = (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0.5, 0); g.scale(1 / 1.732, 1 / 1.5, 1); return g; })(); // base 1 wide at y 0, ridge at y 1, along z
    const PYR = new THREE.ConeGeometry(0.7071, 1, 4, 1, false, Math.PI / 4); PYR.translate(0, 0.5, 0);                                     // a square pyramid, 1 x 1 x 1
    const DISC = new THREE.CylinderGeometry(1, 1, 1, 12, 1), CONE = new THREE.ConeGeometry(1, 1, 6);
    const stake = (x, z, h, lean = 0, ry = 0, y = null) => { // a sharpened stake, leaning `lean` toward the compass direction ry
      y ??= T(x, z) - 0.25; const rad = 0.075 + r() * 0.03;
      const dx = Math.sin(ry) * Math.sin(lean), dy = Math.cos(lean), dz = Math.cos(ry) * Math.sin(lean), tx = x + dx * h, ty = y + dy * h, tz = z + dz * h;
      strut('bark', r() < 0.5 ? P.pole : P.pole2, x, y, z, tx, ty, tz, rad);
      _dv.set(dx, dy, dz); _q.setFromUnitVectors(_up, _dv);
      B.add('bark', CONE, new THREE.Matrix4().compose(new V3(tx + dx * 0.15, ty + dy * 0.15, tz + dz * 0.15), _q, new V3(rad, 0.3, rad)), 0x5a4532, 0.1);
    };
    const thorn = (x, z, s = 1) => { // a heap of cut thorn, the pickets' fence: pale dead branches, a dark tangle at the core
      const y = T(x, z);
      blob('leaf', P.thorn, x, y + 0.18 * s, z, 0.42 * s, 0.6, 1, 1.3, 1, r() * 6);
      for (let k = 0; k < 7; k++) {
        const a = r() * 6.283, el = 0.15 + r() * 1.0, l = (0.7 + r() * 0.7) * s, bx = x + Math.cos(a) * 0.15, by = y + 0.1, bz = z + Math.sin(a) * 0.15;
        const ex = bx + Math.cos(a) * Math.cos(el) * l, ey = by + Math.sin(el) * l * 0.8, ez = bz + Math.sin(a) * Math.cos(el) * l;
        strut('bark', k % 3 ? 0x6a604e : 0x4e4535, bx, by, bz, ex, ey, ez, 0.022);
        const u = 0.45 + r() * 0.3, cx = lerp(bx, ex, u), cy = lerp(by, ey, u), cz = lerp(bz, ez, u), b2 = a + (k % 2 ? 0.9 : -0.9); strut('bark', 0x5c5242, cx, cy, cz, cx + Math.cos(b2) * 0.32 * s, cy + 0.2 * s, cz + Math.sin(b2) * 0.32 * s, 0.012);
      }
    };
    const rock = (x, z, s, col = null) => blob('stone', col ?? (r() < 0.5 ? P.stone : P.stoneD), x, T(x, z) + s * 0.15, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6);
    const pot = (x, z, s = 1, col = 0x6a4634, y = null) => { y ??= T(x, z) - 0.03; B.add('stone', new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 9), M4(x, y, z, r() * 3), col, 0.1); };
    const sack = (x, z, s = 1, y = null) => { y ??= T(x, z); blob('cloth', r() < 0.5 ? 0x8a7656 : 0x766347, x, y + 0.22 * s, z, 0.32 * s, 0.75, 1, 1, 0.8, r() * 6); };
    const crate = (x, z, s = 1, ry = 0, y = null) => { y ??= lowY(x, z, 0.35 * s, 0.35 * s, ry); box('bark', r() < 0.5 ? 0x4d3a28 : 0x5a4430, x, y - 0.05, z, 0.72 * s, 0.62 * s, 0.72 * s, ry); return y + 0.57 * s; };
    // a long banner on a pole: the host's red and black, a buffalo's horns at the top
    const banner = (x, z, h = 6.5, col = P.red, ry = 0, o = {}) => {
      const y = T(x, z) - 0.3;
      cyl('bark', P.pole, x, y, z, 0.05, 0.075, h + 0.3, 6);
      const bx = Math.cos(ry), bz = -Math.sin(ry);
      strut('bark', P.pole2, x - bx * 0.6, y + h - 0.2, z - bz * 0.6, x + bx * 0.6, y + h - 0.2, z + bz * 0.6, 0.03);
      const hb = o.len ?? h * 0.48, cx = x + Math.sin(ry) * 0.09, cz = z + Math.cos(ry) * 0.09; // it hangs just in front of the pole
      box('cloth', col, cx, y + h - 0.25 - hb, cz, 1.1, hb, 0.03, ry, 0, 0, 0.06);
      box('cloth', col === P.black ? P.red : P.black, cx, y + h - 0.25 - hb - 0.22, cz, 1.1, 0.22, 0.035, ry, 0, 0, 0.06); // the hem
      for (const s of [-1, 1]) box('cloth', P.gold, cx + bx * s * 0.53, y + h - 0.25 - hb - 0.22, cz + bz * s * 0.53, 0.05, hb + 0.22, 0.04, ry);
      horns(x, y + h + 0.3, z, ry, 0.42);
      if (o.collide !== false) circle(x, z, 0.12, y + h);
    };
    // a buffalo skull with its horns: Mahiṣa's mark, on gates, poles and the pavilion
    const HORN = new THREE.TorusGeometry(1, 0.13, 5, 10, Math.PI * 0.62);
    const horns = (x, y, z, ry, s = 1) => {
      B.add('stone', new THREE.SphereGeometry(0.2 * s, 7, 5), M4(x, y, z, ry, 1, 1.15, 0.7), P.bone, 0.06);
      for (const sx of [-1, 1]) B.add('stone', HORN, M4(x + Math.cos(ry) * sx * 0.12 * s, y + 0.05 * s, z - Math.sin(ry) * sx * 0.12 * s, ry + (sx > 0 ? 0 : Math.PI), 0.34 * s, 0.34 * s, 0.34 * s, 0, -0.2), 0xd8cfb5, 0.06);
    };
    const flagPole = (x, z, h, col, ry) => { const y = T(x, z) - 0.2; cyl('bark', P.pole, x, y, z, 0.035, 0.05, h, 5); this._flag(x, y + h - 0.55, z, ry, 1.3, 0.6, col); circle(x, z, 0.12, y + h); };
    // the camp's watch lights: an iron basket of fire on a pole
    const cresset = (x, z, lit = true, o = {}) => {
      const y = o.y ?? T(x, z) - 0.15, h = o.h ?? 2.7;
      cyl('bark', P.pole, x, y, z, 0.05, 0.075, h + 0.05, 6);
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; strut('metal', P.iron, x, y + h - 0.1, z, x + Math.cos(a) * 0.26, y + h + 0.38, z + Math.sin(a) * 0.26, 0.014); }
      cyl('metal', P.iron, x, y + h + 0.3, z, 0.27, 0.27, 0.05, 8);
      if (o.collide !== false) circle(x, z, 0.18, y + h + 0.4);
      return addFire(x, y + h + 0.42, z, 0.55, Object.assign({ on: lit, intensity: 34, dist: 20, color: 0xff7a30 }, o));
    };
    // a watch fire on the ground: logs leaned into a cone inside a ring of stones
    const bonfire = (x, z, s = 1, o = {}) => {
      const y = T(x, z);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + r() * 0.4, d = 0.55 * s; strut('bark', P.char, x + Math.cos(a) * d, y - 0.05, z + Math.sin(a) * d, x + Math.cos(a) * 0.08, y + 0.95 * s, z + Math.sin(a) * 0.08, 0.06 * s); }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; blob('stone', P.stoneD, x + Math.cos(a) * 0.82 * s, y + 0.06, z + Math.sin(a) * 0.82 * s, 0.17 * s, 0.6, 0); }
      circle(x, z, 0.95 * s, y + 1.2);
      return addFire(x, y + 0.42 * s, z, 0.9 * s, Object.assign({ intensity: 34, dist: 21, smoke: true }, o));
    };
    const hearth = (x, z, lit = true) => { // three stones and a blackened pot: a cook fire
      const y = T(x, z);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + r(); blob('stone', P.stoneD, x + Math.cos(a) * 0.32, y + 0.08, z + Math.sin(a) * 0.32, 0.16, 0.9, 0); }
      pot(x, z, 0.85, 0x241a15, y + 0.22);
      circle(x, z, 0.5, y + 0.7);
      return addFire(x, y + 0.12, z, 0.42, { on: lit, intensity: 14, dist: 11, prio: 0.6, rate: 30 });
    };
    // ---------------- tents ----------------
    const tentParts = (x, z, ry, w, len, h, col, y, flag) => {
      const fx = Math.sin(ry), fz = Math.cos(ry);
      B.add('cloth', PRISM, M4(x, y, z, ry, w, h, len), col, 0.06);
      B.add('cloth', PRISM, M4(x + fx * (len / 2 + 0.012), y, z + fz * (len / 2 + 0.012), ry, w * 0.42, h * 0.64, 0.02), P.dark, 0.04); // the door, dark inside
      for (const s of [-1, 1]) {
        const px = x + fx * s * len / 2, pz = z + fz * s * len / 2, gy = T(px + fx * s * 1.2, pz + fz * s * 1.2);
        cyl('bark', P.pole, px, y - 0.1, pz, 0.035, 0.04, h + 0.42, 5);
        strut('bark', P.rope, px, y + h, pz, px + fx * s * 1.25, gy - 0.05, pz + fz * s * 1.25, 0.012);
        cyl('bark', P.pole2, px + fx * s * 1.25, gy - 0.15, pz + fz * s * 1.25, 0.025, 0.03, 0.3, 4);
      }
      if (flag) box('cloth', flag, x + fx * (len / 2), y + h + 0.12, z + fz * (len / 2) + 0.0, 0.03, 0.26, 0.5, ry, 0, 0, 0.05);
    };
    const tent = (x, z, ry, o = {}) => {
      const w = o.w ?? 2.9 + r() * 0.5, len = o.len ?? 3.2 + r() * 0.8, h = o.h ?? 2.1 + r() * 0.4;
      const y = lowY(x, z, w / 2, len / 2, ry) - 0.06, col = o.col ?? [P.canvas, P.canvas2, P.canvas3][Math.floor(r() * 3)];
      tentParts(x, z, ry, w, len, h, col, y, o.flag ?? (r() < 0.25 ? (r() < 0.5 ? P.red : P.black) : 0));
      if (o.collide !== false) { const fx = Math.sin(ry), fz = Math.cos(ry), n = Math.max(2, Math.round(len / (w * 0.6))); for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * (len - w * 0.6); circle(x + fx * u, z + fz * u, w * 0.5, y + h); } }
      hold(x, z, Math.max(w, len) * 0.62);
    };
    const roundTent = (x, z, rad = 2.0, h = 3.2, col = P.canvas, o = {}) => { // an officer's round tent, striped
      const y = lowY(x, z, rad, rad) - 0.06, wallH = 1.1;
      cyl('cloth', col, x, y, z, rad, rad, wallH, 12);
      for (let i = 0; i < 6; i++) B.add('cloth', new THREE.CylinderGeometry(rad + 0.012, rad + 0.012, wallH * 0.98, 2, 1, true, i * 1.047, 0.26), M4(x, y + wallH / 2, z), o.stripe ?? P.red, 0.04);
      B.add('cloth', new THREE.ConeGeometry(rad * 1.12, h - wallH, 12), M4(x, y + wallH + (h - wallH) / 2, z), o.roof ?? col, 0.06);
      cyl('bark', P.pole, x, y + h - 0.3, z, 0.04, 0.05, 0.9, 5); cyl('metal', P.gold, x, y + h + 0.6, z, 0.02, 0.09, 0.22, 6);
      const ry = o.ry ?? 0; box('cloth', P.dark, x + Math.sin(ry) * rad, y, z + Math.cos(ry) * rad, 0.9, 1.6, 0.06, ry);
      circle(x, z, rad + 0.05, y + h); hold(x, z, rad + 0.4);
    };
    // an open-sided canopy on poles, its valance striped
    const shamiana = (x, z, w, d, h, roof = P.red, stripe = P.canvas, o = {}) => {
      const y = T(x, z);
      const posts = o.posts ?? [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [a, b] of posts) { const px = x + a * w / 2, pz = z + b * d / 2; cyl('bark', P.pole, px, T(px, pz) - 0.2, pz, 0.05, 0.065, h + 0.2 + (y - T(px, pz)), 6); if (o.collide !== false) circle(px, pz, 0.14, y + h); }
      B.add('cloth', PYR, M4(x, y + h, z, 0, w * 1.08, 1.0, d * 1.08), roof, 0.05);
      const n = Math.round((w + d) * 1.1);
      for (let i = 0; i < n; i++) { // the valance: alternating panels round the edge
        const u = (i + 0.5) / n, per = 2 * (w + d), s = u * per; let px, pz, ry2;
        if (s < w) { px = x - w / 2 + s; pz = z + d / 2; ry2 = 0; } else if (s < w + d) { px = x + w / 2; pz = z + d / 2 - (s - w); ry2 = Math.PI / 2; } else if (s < 2 * w + d) { px = x + w / 2 - (s - w - d); pz = z - d / 2; ry2 = 0; } else { px = x - w / 2; pz = z - d / 2 + (s - 2 * w - d); ry2 = Math.PI / 2; }
        box('cloth', i % 2 ? roof : stripe, px * 1.04 - x * 0.04, y + h - 0.42, pz * 1.04 - z * 0.04, per / n * 1.02, 0.45, 0.03, ry2, 0, 0, 0.04);
      }
      hold(x, z, Math.max(w, d) * 0.6);
    };
    const rack = (x, z, ry, n = 5) => { // a rack of spears and a shield or two leaning on it
      const y = T(x, z) - 0.1, fx = Math.cos(ry), fz = -Math.sin(ry), L = 1.8;
      for (const s of [-1, 1]) cyl('bark', P.pole, x + fx * s * L / 2, y, z + fz * s * L / 2, 0.04, 0.05, 1.5, 5);
      strut('bark', P.pole2, x - fx * L / 2, y + 1.4, z - fz * L / 2, x + fx * L / 2, y + 1.4, z + fz * L / 2, 0.035);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n - 0.5, bx = x + fx * u * L * 0.9 + Math.sin(ry) * 0.35, bz = z + fz * u * L * 0.9 + Math.cos(ry) * 0.35;
        strut('bark', 0x3a2c20, bx, y + 0.05, bz, bx - Math.sin(ry) * 0.3, y + 2.3, bz - Math.cos(ry) * 0.3, 0.017);
        B.add('metal', new THREE.ConeGeometry(0.035, 0.26, 4), M4(bx - Math.sin(ry) * 0.33, y + 2.45, bz - Math.cos(ry) * 0.33, ry, 1, 1, 1, -0.13, 0), 0x8a8d90, 0.08);
      }
      if (r() < 0.7) B.add('stone', DISC, M4(x + Math.sin(ry) * 0.42, y + 0.55, z + Math.cos(ry) * 0.42, ry, 0.38, 0.04, 0.38, Math.PI / 2 - 0.25, 0), P.leather, 0.08);
      circle(x, z, 0.95, y + 2.3); hold(x, z, 1.2);
    };
    const palisade = (x0, x1, z0, h = 2.7) => { // stakes along x at z0, a rail behind them
      for (let x = x0; x < x1; x += 0.34) stake(x + (r() - 0.5) * 0.06, z0 + (r() - 0.5) * 0.08, h + (r() - 0.5) * 0.4, (r() - 0.5) * 0.06, r() * 3);
      for (const hy of [0.9, 2.0]) strut('bark', P.pole2, x0, T(x0, z0 + 0.22) + hy, z0 + 0.22, x1, T(x1, z0 + 0.22) + hy, z0 + 0.22, 0.05);
      wall(x0 - 0.1, x1 + 0.1, z0 - 0.25, z0 + 0.3, 2.6);
      for (let x = x0; x < x1; x += 2) hold(x + 1, z0, 1.4);
    };
    const railFence = (pts, h = 1.15) => { // posts and two rails: the elephant lines' fence
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.2));
        for (let k = 0; k <= n; k++) { const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); cyl('bark', P.pole, x, T(x, z) - 0.25, z, 0.07, 0.09, h + 0.35, 6); circle(x, z, 0.16, T(x, z) + h); }
        for (const hy of [0.45, 0.95]) strut('bark', P.pole2, ax, T(ax, az) + hy * h, az, bx, T(bx, bz) + hy * h, bz, 0.045);
      }
    };
    const fodder = (x, z, s = 1) => { // a heap of cut grass and a bundle or two
      const y = T(x, z);
      blob('leaf', P.hay, x, y + 0.15 * s, z, 1.0 * s, 0.55, 1, 1.3, 1, r() * 6);
      blob('leaf', P.hay2, x + 0.4 * s, y + 0.35 * s, z - 0.2 * s, 0.7 * s, 0.6, 1, 1, 1, r() * 6);
      for (let i = 0; i < 2; i++) { const a = r() * 6.283; log('leaf', P.hay2, x + Math.cos(a) * 1.3 * s, y + 0.18, z + Math.sin(a) * 1.3 * s, 0.2, 0.2, 1.0, 6, a); }
      circle(x, z, 1.15 * s, y + 0.9 * s); hold(x, z, 1.8 * s);
    };
    const chain = (x0, z0, x1, z1) => { // iron links lying on the dust
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.16), a = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i < n; i++) { const u = i / n, x = lerp(x0, x1, u) + Math.sin(u * 9) * 0.08, z = lerp(z0, z1, u); B.add('metal', new THREE.TorusGeometry(0.07, 0.018, 4, 6), M4(x, T(x, z) + 0.03, z, a, 1, 1, 1, i % 2 ? Math.PI / 2 : 0.15, i % 2 ? 0 : Math.PI / 2), P.iron, 0.1); }
    };
    const tether = (x, z, ry) => { // a tethering post for an elephant: a trunk of a tree, iron-banded, its chain run out
      const y = T(x, z) - 0.4;
      cyl('bark', 0x3d2c1f, x, y, z, 0.3, 0.38, 3.9, 8);
      for (const hy of [1.0, 2.6]) B.add('metal', new THREE.TorusGeometry(0.35, 0.045, 4, 12), M4(x, y + hy, z, 0, 1, 1, 1, Math.PI / 2, 0), P.iron, 0.08);
      horns(x, y + 4.05, z, ry, 0.6);
      chain(x + Math.sin(ry) * 0.4, z + Math.cos(ry) * 0.4, x + Math.sin(ry + 0.4) * 3.6, z + Math.cos(ry + 0.4) * 3.6);
      circle(x, z, 0.42, y + 3.9); hold(x, z, 1.2);
    };
    const WHEEL = (() => { const parts = [new THREE.TorusGeometry(0.72, 0.055, 5, 18)]; for (let i = 0; i < 8; i++) { const g = new THREE.BoxGeometry(0.035, 1.38, 0.035); g.rotateZ(i * Math.PI / 8); parts.push(g); } const hub = new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8); hub.rotateX(Math.PI / 2); parts.push(hub); const g = mergeGeometries(parts.map((p) => p.toNonIndexed()), false); return g; })();
    const chariot = (x, z, ry) => { // a war chariot left in its row, its pole on the ground
      const y = T(x, z), fx = Math.sin(ry), fz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
      for (const s of [-1, 1]) B.add('bark', WHEEL, M4(x + sx * s * 0.85, y + 0.7, z + sz * s * 0.85, ry + Math.PI / 2), 0x3a2a1d, 0.08);
      strut('bark', P.pole, x - sx * 0.9, y + 0.7, z - sz * 0.9, x + sx * 0.9, y + 0.7, z + sz * 0.9, 0.05);
      box('bark', 0x5a3e28, x + fx * 0.1, y + 0.72, z + fz * 0.1, 1.5, 0.12, 1.3, ry);
      for (const s of [-1, 1]) box('bark', P.red2, x + sx * s * 0.72 + fx * 0.1, y + 0.84, z + sz * s * 0.72 + fz * 0.1, 0.06, 0.62, 1.2, ry, 0, 0, 0.05);
      box('bark', P.red2, x + fx * 0.72, y + 0.84, z + fz * 0.72, 1.5, 0.62, 0.06, ry);
      box('metal', P.gold, x + fx * 0.74, y + 1.42, z + fz * 0.74, 1.52, 0.05, 0.08, ry);
      strut('bark', P.pole2, x + fx * 0.75, y + 0.75, z + fz * 0.75, x + fx * 3.4, T(x + fx * 3.4, z + fz * 3.4) + 0.06, z + fz * 3.4, 0.05);
      cyl('bark', P.pole, x - fx * 0.5 - sx * 0.6, y + 0.8, z - fz * 0.5 - sz * 0.6, 0.025, 0.03, 2.6, 5);
      this._flag(x - fx * 0.5 - sx * 0.6, y + 2.8, z - fz * 0.5 - sz * 0.6, ry + Math.PI / 2, 0.9, 0.45, r() < 0.5 ? P.red : P.black);
      for (const s of [-0.6, 0.6]) circle(x + fx * s, z + fz * s, 0.95, y + 1.5);
      circle(x + fx * 2.2, z + fz * 2.2, 0.2, y + 0.6); hold(x + fx * 0.8, z + fz * 0.8, 2.2);
    };
    const trough = (x, z, ry) => { const y = T(x, z); box('bark', 0x4a3424, x, y - 0.1, z, 2.6, 0.62, 0.8, ry); box('stone', 0x121a20, x, y + 0.44, z, 2.4, 0.06, 0.6, ry, 0, 0, 0.02); wall(x - 1.3, x + 1.3, z - 0.45, z + 0.45, y + 0.6); hold(x, z, 1.6); };
    const drum = (x, z, s = 1) => { // a war drum, a nagara, on its frame
      const y = T(x, z);
      for (let i = 0; i < 3; i++) { const a = i * 2.094; strut('bark', P.pole, x + Math.cos(a) * 0.55 * s, y - 0.1, z + Math.sin(a) * 0.55 * s, x, y + 0.75 * s, z, 0.04); }
      B.add('bark', new THREE.SphereGeometry(0.6 * s, 12, 6, 0, 6.283, 0, 1.6), M4(x, y + 0.6 * s + 0.22 * s, z, 0, 1, -0.75, 1), 0x5a2a16, 0.08);
      cyl('cloth', 0xc8b896, x, y + 0.81 * s, z, 0.6 * s, 0.6 * s, 0.03, 14);
      circle(x, z, 0.65 * s, y + 1.0 * s); hold(x, z, 1.0);
    };

    // ================= A. Where you wake: scrub outside the pickets =================
    dhuni(FIRES6[0][0], null, FIRES6[0][1], 'pickets', 'Homa of the Pickets'); hold(0, 3.6, 2.5);
    for (const [x, z, s] of [[-5.4, 10.6, 0.9], [6.2, 9.8, 1.1], [-6.4, 4.2, 0.7], [5.8, -0.6, 0.8]]) rock(x, z, s);
    { const x = -4.2, z = 7.4, y = T(x, z); log('bark', P.char, x, y + 0.12, z, 0.1, 0.12, 1.6, 6, 0.6); log('bark', P.char, x + 0.4, y + 0.1, z - 0.5, 0.09, 0.1, 1.2, 6, 2.2); } // a sentry's fire, long cold
    { const x = -3.2, z = 11.3, y = T(x, z); strut('bark', P.pole, x, y - 0.3, z, x + 0.5, y + 2.2, z - 0.3, 0.025); B.add('metal', new THREE.ConeGeometry(0.04, 0.3, 4), M4(x + 0.53, y + 2.3, z - 0.32, 0, 1, 1, 1, -0.2, -0.22), 0x8a8d90); circle(x, z, 0.15, y + 2); } // a spear stuck in the ground
    // the outer thorn: a hedge of cut thorn across the scrub, the gap where the path goes through
    for (let x = -26; x < 34; x += 0.8 + r() * 0.4) { if (x > -0.6 && x < 3.8) continue; const z = -8 + Math.sin(x * 0.4) * 0.6 + (r() - 0.5) * 0.4; if (this.walkSd(x, z) < 0.6) continue; thorn(x, z, 0.9 + r() * 0.4); circle(x, z, 0.5, T(x, z) + 1.0); }
    for (const sx of [-1, 1]) { const x = 1.6 + sx * 2.5, z = -8.2; stake(x, z, 2.6); circle(x, z, 0.15, T(x, z) + 2.4); horns(x, T(x, z) + 2.55, z, 0, 0.42); }
    cresset(-3.2, -11.6); cresset(6.8, -11.0);

    // ================= B. The picket yard =================
    bonfire(0.2, -21.6, 1.0); hold(0.2, -21.6, 2);
    { const x = -5.0, z = -17.0, y = T(x, z); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; strut('bark', P.pole, x + Math.cos(a) * 0.9, y - 0.1, z + Math.sin(a) * 0.9, x, y + 3.0, z, 0.05); } B.add('cloth', new THREE.ConeGeometry(0.5, 0.7, 6, 1, true), M4(x, y + 2.75, z), P.red2); circle(x, z, 0.9, y + 3); hold(x, z, 1.4); } // a lookout's tripod
    rack(6.6, -17.2, -0.9, 4); rack(-6.0, -27.6, 0.7, 5);
    for (const [x, z, s] of [[-6.4, -21.0, 1], [-6.9, -20.2, 0.8]]) { sack(x, z, s); circle(x, z, 0.32 * s, T(x, z) + 0.5); }
    crate(-3.2, -29.6, 1, 0.3); crate(-2.5, -30.1, 0.8, -0.2); circle(-3.2, -29.6, 0.5, T(-3.2, -29.6) + 0.6); circle(-2.5, -30.1, 0.42, T(-2.5, -30.1) + 0.5);
    // the bowman's stand at the back of the yard: a short breastwork of stakes leaning out toward the gap in the thorn
    for (let i = 0; i < 6; i++) { const u = i / 5 - 0.5, x = 5.3 + u * 2.0 * 0.91, z = -26.2 + u * 2.0 * 0.4; stake(x, z, 1.45, 0.5, -0.42); circle(x, z, 0.26, T(x, z) + 1.2); }
    // out to the rim: the scrub thins to rock and the plateau ends; the valley is a long way down
    for (const [x, z, s] of [[-21.8, -24.2, 0.9], [-22.6, -27.2, 1.2], [-21.0, -29.0, 0.8], [-19.4, -23.4, 0.7]]) rock(x, z, s);
    this._pickup(-20.6, T(-20.6, -26.6), -26.6, 'bead');
    { const x = -19.2, z = -28.4, y = T(x, z); box('stone', P.stoneD, x, y - 0.3, z, 0.5, 1.4, 0.2, 0.4, 0.06, 0); this._diya(x + 0.4, y + 0.05, z + 0.3, true, true); circle(x, z, 0.3, y + 1.1); } // a hero stone for the pickets who fell here

    // ================= C. The palisade and its gate =================
    palisade(this.rimX(-40.5) + 1, -2.4, -40.5); palisade(2.4, 46, -40.5);
    for (const sx of [-1, 1]) { const x = sx * 2.75, z = -40.5, y = T(x, z) - 0.3; cyl('bark', 0x34261a, x, y, z, 0.2, 0.26, 4.7, 8); circle(x, z, 0.3, y + 4.7); banner(x + sx * 0.9, z + 0.6, 6.2, sx < 0 ? P.red : P.black, 0); cresset(x + sx * 1.6, z + 1.6, true, { h: 2.4 }); }
    strut('bark', 0x34261a, -3, T(0, -40.5) + 4.1, -40.5, 3, T(0, -40.5) + 4.1, -40.5, 0.14);
    horns(0, T(0, -40.5) + 4.45, -40.5, 0, 0.9);

    // ================= D. The tent lanes =================
    // the commander's canopy at the end of the west lane, his round tent behind it; the soma on a chest under the canopy
    shamiana(-15.6, -58.5, 4.2, 4.2, 2.9, P.black, P.red);
    roundTent(-21.4, -58.5, 2.2, 3.6, P.canvas, { ry: Math.PI / 2, stripe: P.red });
    { const x = -16.4, z = -58.5, y = T(x, z); box('bark', 0x5a3d24, x, y - 0.05, z, 0.62, 0.5, 0.9); circle(x, z, 0.5, y + 0.5); this._pickup(x, y + 0.45, z, 'soma'); cresset(-13.6, -60.7, true, { h: 2.2 }); }
    // the bowmen's corner at the end of the east lane: crates stacked for a breastwork
    for (const [x, z] of [[10.9, -57.0], [10.8, -60.1]]) { const y1 = crate(x, z, 1.05, 0.1); crate(x + 0.05, z, 0.8, 0.5, y1); circle(x, z, 0.55, y1 + 0.5); }
    rack(14.8, -58.5, Math.PI / 2, 6);
    banner(13.6, -61.0, 6.0, P.black, 0); banner(13.6, -56.0, 6.0, P.red, 0);
    // the crossing: a pavilion of the quartermaster, sacks and pots under it
    cresset(-3.0, -61.4); cresset(3.0, -55.6);
    // the cook square: the second homa among the cooks' hearths
    dhuni(FIRES6[1][0], null, FIRES6[1][1], 'hearth', 'Homa of the Cook Fires'); hold(FIRES6[1][0], FIRES6[1][1], 2.4);
    hearth(7.4, -69.6); hearth(-0.6, -74.6); hearth(6.4, -76.4, false);
    shamiana(8.6, -73.8, 3.2, 4.2, 2.6, P.red, P.canvas, { posts: [[-1, -1], [1, -1], [1, 1], [-1, 1]] });
    for (const [x, z, s] of [[9.2, -72.6, 1], [9.6, -74.4, 0.8], [8.4, -75.2, 1.1]]) { pot(x, z, s, r() < 0.5 ? 0x6a4634 : 0x7a5236); circle(x, z, 0.34 * s, T(x, z) + 0.5 * s); }
    for (const [x, z] of [[-2.2, -69.0], [-1.6, -68.2], [-2.7, -67.8]]) { sack(x, z, 1); circle(x, z, 0.34, T(x, z) + 0.5); }
    banner(-2.6, -76.4, 6.6, P.red, 0.3);
    // the third lane: two banners at its head; the alcove between the tents
    banner(-1.6, -79.6, 6.4, P.black, 0); flagPole(5.6, -82.4, 4.2, P.red, 1.6);
    cresset(3.4, -90.6); cresset(-3.2, -94.0);

    // ================= E. The elephant lines and the chariot park =================
    for (const [x, z, ry] of [[-6.4, -101.6, 2.4], [-7.2, -111.8, 1.9], [-3.4, -118.0, 2.6]]) tether(x, z, ry);
    for (const [x, z, s] of [[-9.2, -105.6, 1.0], [-10.2, -115.4, 0.85], [-1.4, -103.8, 0.7]]) fodder(x, z, s);
    for (const [x, z, ry] of [[7.4, -101.4, -1.2], [9.4, -106.8, -1.5], [9.0, -112.6, -1.7], [5.6, -117.2, -2.2]]) chariot(x, z, ry);
    trough(-2.2, -110.6, 0);
    { // a rail fence round the lines, open where the lanes come in and go out
      const pts = []; let run = [];
      for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2, x = Math.sin(a) * 13.35, z = -109 + Math.cos(a) * 13.35, open = this.walkSd(x, z) < 0.6; if (open) { if (run.length > 1) pts.push(run); run = []; } else run.push([x, z]); }
      if (run.length > 1) pts.push(run);
      for (const p of pts) railFence(p.filter((_, i) => i % 3 === 0 || i === p.length - 1));
      this.yardFence = true;
    }
    cresset(-4.6, -96.4); cresset(4.0, -98.0); cresset(-11.0, -109.6); cresset(3.6, -121.2); cresset(-3.6, -121.4);
    // the last fire, among the fodder; nothing waits between it and the parade ground
    dhuni(FIRES6[2][0], null, FIRES6[2][1], 'lines', 'Homa of the Elephant Lines'); hold(FIRES6[2][0], FIRES6[2][1], 2.4);

    // ================= F. The parade ground and the general's pavilion =================
    const AX = ARENA6.x, AZ = ARENA6.z, AY = ARENA6.y, mouthS = (a) => Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0, mouthN = (a) => Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) < 0;
    for (let i = 0; i < 16; i++) { // banners round the ground, red and black by turns
      const a = (i / 16) * Math.PI * 2 + Math.PI / 16; if (mouthS(a) || mouthN(a)) continue;
      banner(AX + Math.sin(a) * 16.6, AZ + Math.cos(a) * 16.6, 7.4, i % 2 ? P.red : P.black, -a + Math.PI / 2);
    }
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; this.arenaFires.push(brazier(AX + Math.sin(a) * 15.6, T(AX + Math.sin(a) * 15.6, AZ + Math.cos(a) * 15.6), AZ + Math.cos(a) * 15.6, false, { intensity: 46, dist: 26, color: 0xff7a3a, prio: 1.6 })); }
    drum(-4.6, -170.4, 1.0); drum(4.6, -170.4, 1.0);
    // the torana: posts, a lintel with the skull of the host, and two gate leaves that open for the elephant
    for (const sx of [-1, 1]) { const x = sx * 2.75, z = GATE6.z, y = T(x, z) - 0.3; cyl('bark', 0x34261a, x, y, z, 0.24, 0.3, 6.2, 8); circle(x, z, 0.34, y + 6.2); cresset(x + sx * 1.2, z + 0.3, true, { h: 3.0, collide: false }); }
    box('bark', 0x34261a, 0, T(0, GATE6.z) + 5.4, GATE6.z, 6.6, 0.4, 0.5); box('cloth', P.red, 0, T(0, GATE6.z) + 4.4, GATE6.z + 0.12, 5.2, 1.0, 0.04, 0, 0, 0, 0.04);
    horns(0, T(0, GATE6.z) + 6.05, GATE6.z + 0.1, 0, 1.4);
    this._torana();
    this._pavilion(B, box, cyl, strut, horns, banner, T);

    // ================= G. The camp: tents to the horizon =================
    this._camp(B, tent, roundTent, held, r);

    // ================= H. The edge of the way =================
    let lastPost = null;
    const busy = (x, z) => this.circles.some((c) => c.r > 0.3 && Math.hypot(x - c.x, z - c.z) < c.r + 0.3) || this.boxes.some((b) => !b.dyn && x > b.x0 - 0.35 && x < b.x1 + 0.35 && z > b.z0 - 0.35 && z < b.z1 + 0.35);
    const edgeAt = (x, z, dir) => {
      if (busy(x, z)) return;
      const zn = this.zone(z), q = r(), y = T(x, z);
      if (Math.hypot(x - GATE6.x, z - GATE6.z) < 3.4) return; // the gate leaves stand there
      if (zn === 3) { // a rail of spears planted butt-down, shields stacked against it
        if (q < 0.5) { const s = 0.9 + r() * 0.3; strut('bark', 0x3a2c20, x, y - 0.1, z, x + (r() - 0.5) * 0.2, y + 2.0 * s, z + (r() - 0.5) * 0.2, 0.02); circle(x, z, 0.25, y + 1.4); }
        else { B.add('stone', DISC, M4(x, y + 0.42, z, dir, 0.4, 0.05, 0.4, Math.PI / 2 - 0.3, 0), r() < 0.5 ? P.leather : P.red2, 0.1); circle(x, z, 0.35, y + 0.8); }
        return;
      }
      if (Math.hypot(x + 20, z + 26) < 5 || x < this.rimX(z) + 6) { const s = 0.4 + r() * 0.5; rock(x, z, s); circle(x, z, s * 0.8, y + s); return; }
      if (zn === 0) { thorn(x, z, 0.75 + r() * 0.35); circle(x, z, 0.45, y + 0.9); return; }
      if (zn === 2 && Math.abs(Math.hypot(x, z + 109) - 12.95) < 0.3) return; // the rail fence lines the lines
      if (zn === 2 && z < -119.5) { // the way to the parade ground is roped off: posts, a rope, rags of the host's colours
        cyl('bark', P.pole, x, y - 0.2, z, 0.05, 0.06, 1.3, 6); box('cloth', r() < 0.5 ? P.red : P.black, x + Math.cos(dir) * 0.06, y + 0.72, z - Math.sin(dir) * 0.06, 0.03, 0.34, 0.2, dir, 0, 0, 0.04); circle(x, z, 0.15, y + 1.1);
        if (lastPost && Math.hypot(x - lastPost[0], z - lastPost[1]) < 1.6) strut('bark', P.rope, lastPost[0], lastPost[2] + 1.0, lastPost[1], x, y + 1.0, z, 0.016);
        lastPost = [x, z, y]; return;
      }
      if (zn === 2) { if (q < 0.55) { blob('leaf', r() < 0.5 ? P.hay : P.hay2, x, y + 0.12, z, 0.5 + r() * 0.3, 0.55, 1, 1.3, 1, r() * 6); circle(x, z, 0.4, y + 0.6); } else { const s = 0.3 + r() * 0.3; rock(x, z, s); circle(x, z, s * 0.8, y + s); } return; }
      // the lanes: what a camp leaves lying between its tents
      if (q < 0.35) { crate(x, z, 0.75 + r() * 0.3, r() * 3); circle(x, z, 0.4, y + 0.6); }
      else if (q < 0.7) { sack(x, z, 0.9 + r() * 0.3); circle(x, z, 0.32, y + 0.5); }
      else if (q < 0.85) { pot(x, z, 0.9 + r() * 0.3); circle(x, z, 0.3, y + 0.5); }
      else { for (let k = 0; k < 4; k++) log('bark', k % 2 ? 0x3e2c1e : 0x4a3524, x, y + 0.1 + k * 0.17, z, 0.08, 0.09, 1.3, 6, dir + (k % 2 ? 0.08 : -0.05)); circle(x, z, 0.5, y + 0.7); } // split firewood, stacked
    };
    for (const line of this._outline(-34, 22, -172, 14, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.75 + r() * 0.35; }
        acc += seg;
      }
    }

    this._backdrop();
    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass * 0.6);
    for (const g of this.grass) { const c = new THREE.Color(); for (let i = 0; i < g.count; i++) { g.getColorAt(i, c); c.r *= 2.3; c.g *= 1.05; c.b *= 0.5; g.setColorAt(i, c); } g.instanceColor.needsUpdate = true; } // dry grass: the plateau before the rains
    this._decals(); this._sky(renderer); this._lights();
    this.hemi.color.set(0x3c3f8c); this.hemi.groundColor.set(0x2a1810); this.moon.color.set(0x98a2ff);
    // a grid of what stops an arrow, for arrowStop
    const G = this._agrid = new Map(), put = (o, x0, x1, z0, z1) => { for (let i = Math.floor(x0 / 2); i <= Math.floor(x1 / 2); i++) for (let j = Math.floor(z0 / 2); j <= Math.floor(z1 / 2); j++) { const k = i + ',' + j; if (!G.has(k)) G.set(k, []); G.get(k).push(o); } };
    for (const c of this.circles) if (c.r >= 0.3 && c.top - this.terrain(c.x, c.z) > 0.9) put(c, c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r);
    for (const b of this.boxes) if (!b.dyn) put(b, b.x0, b.x1, b.z0, b.z1);
    // and of everything that stops a walker, for the bot's straight-line test
    const W = this._wgrid = new Map(), putW = (o, x0, x1, z0, z1) => { for (let i = Math.floor(x0 / 2); i <= Math.floor(x1 / 2); i++) for (let j = Math.floor(z0 / 2); j <= Math.floor(z1 / 2); j++) { const k = i + ',' + j; if (!W.has(k)) W.set(k, []); W.get(k).push(o); } };
    for (const c of this.circles) if (this.walkSd(c.x, c.z) < c.r + 1) putW(c, c.x - c.r - 0.5, c.x + c.r + 0.5, c.z - c.r - 0.5, c.z + c.r + 0.5);
    for (const b of this.boxes) putW(b, b.x0 - 0.5, b.x1 + 0.5, b.z0 - 0.5, b.z1 + 0.5);
  }
  blocked(x, z, pad = 0) { // is there something standing here (within pad)?
    const c = this._wgrid && this._wgrid.get(Math.floor(x / 2) + ',' + Math.floor(z / 2)); if (!c) return false;
    for (const o of c) {
      if (o.r != null) { if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + pad) ** 2) return true; }
      else if ((!o.dyn || o.on) && x > o.x0 - pad && x < o.x1 + pad && z > o.z0 - pad && z < o.z1 + pad) return true;
    }
    return false;
  }

  // the gate leaves of the pavilion: separate meshes, swung open when the elephant comes through
  _torana() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x3e2c1e, roughness: 0.95, flatShading: true }), iron = new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: 0.5, metalness: 0.8, flatShading: true });
    const y = this.terrain(0, GATE6.z) - 0.1, leaves = [];
    for (const sx of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(sx * 2.5, y, GATE6.z); this.scene.add(g);
      const p = new THREE.Mesh(new THREE.BoxGeometry(2.45, 3.6, 0.14), mat); p.position.set(-sx * 1.24, 1.8, 0); p.castShadow = true; p.receiveShadow = true; g.add(p);
      for (const hy of [0.6, 1.8, 3.0]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 0.18), iron); b.position.set(-sx * 1.24, hy, 0); g.add(b); }
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 4), iron); s.position.set(-sx * (0.2 + i * 0.5), 3.75, 0); g.add(s); }
      leaves.push(g);
    }
    this.toranaLeaves = leaves; this.toranaOpen = 0;
  }
  setGate(k) { this.toranaOpen = k; const a = smooth(sat(k)) * 1.55; this.toranaLeaves[0].rotation.y = a; this.toranaLeaves[1].rotation.y = -a; }

  // the general's pavilion beyond the parade ground: a great striped tent on a plinth of beaten earth
  _pavilion(B, box, cyl, strut, horns, banner, T) {
    const x = 0, z = -180, y = T(x, z) - 0.1, W = 17, D = 14, H = 5.2;
    const PYR = new THREE.ConeGeometry(0.7071, 1, 4, 1, false, Math.PI / 4); PYR.translate(0, 0.5, 0);
    const FR = new THREE.CylinderGeometry(0.5 * 0.7071, 0.7071, 1, 4, 1, false, Math.PI / 4); FR.translate(0, 0.5, 0);
    for (let i = 0; i < 17; i++) box('cloth', i % 2 ? P.red : P.black, x - W / 2 + (i + 0.5) * W / 17, y, z, W / 17 + 0.01, H, D, 0, 0, 0, 0.04); // walls striped red and black
    B.add('cloth', FR, M4(x, y + H, z, 0, W * 1.14, 2.6, D * 1.14), P.red2, 0.05);              // a hipped roof in two tiers
    box('cloth', P.black, x, y + H + 2.5, z, W * 0.5, 1.4, D * 0.5);
    B.add('cloth', PYR, M4(x, y + H + 3.9, z, 0, W * 0.62, 3.4, D * 0.62), P.red, 0.05);
    cyl('metal', P.gold, x, y + H + 7.2, z, 0.06, 0.4, 1.4, 8); cyl('bark', P.pole, x, y + H + 8.5, z, 0.05, 0.05, 3.0, 5);
    this._flag(x, y + H + 10.8, z, 0.3, 2.6, 1.2, P.red);
    box('cloth', P.dark, x, y, z + D / 2 + 0.02, 3.4, 3.8, 0.05);       // its door, behind the gate
    for (const hy of [H - 0.35, 0.0]) box('cloth', P.gold, x, y + hy, z + D / 2 + 0.03, W, 0.32, 0.05);
    for (let i = 0; i < 9; i++) { const px = x - W / 2 + i * W / 8; cyl('bark', P.pole2, px, y, z + D / 2 + 0.25, 0.09, 0.11, H + 0.2, 8); } // the posts of its verandah
    box('cloth', P.red, x, y + H - 0.1, z + D / 2 + 0.9, W + 0.6, 0.12, 1.9, 0, -0.18, 0);
    for (let i = 0; i < 26; i++) B.add('cloth', new THREE.ConeGeometry(0.17, 0.42, 4), M4(x - W / 2 - 0.2 + (i + 0.5) * (W + 0.4) / 26, y + H - 0.48, z + D / 2 + 1.78, 0, 1, 1, 0.3, Math.PI, 0), i % 2 ? P.gold : P.black, 0.05); // the valance
    horns(x, y + H + 0.85, z + D / 2 + 0.3, 0, 1.6);
    for (const sx of [-1, 1]) { // a round tent at each wing, and banners
      const wx = x + sx * 12.5, wz = z + 1; cyl('cloth', P.canvas2, wx, T(wx, wz) - 0.1, wz, 3.2, 3.2, 3.0, 14); B.add('cloth', new THREE.ConeGeometry(3.5, 3.4, 14), M4(wx, T(wx, wz) + 2.9 + 1.7, wz), P.black, 0.05); cyl('metal', P.gold, wx, T(wx, wz) + 6.2, wz, 0.03, 0.18, 0.6, 6);
      banner(x + sx * 9.6, z + 8.2, 9.5, P.black, 0); banner(x + sx * 5.2, z + 9.0, 8.4, P.red, 0);
    }
    this.circles.push({ x, z, r: 9.5, top: y + H });
  }

  // tents across the plateau. Near the lanes they are built in full and stand in your way; past that they are
  // instanced, and out to the horizon they are silhouettes with a fire before every few.
  _camp(B, tent, roundTent, held, r) {
    const midT = [], firesFar = [];
    const face = (x, z) => { const e = 0.6, gx = this.walkSd(x + e, z) - this.walkSd(x - e, z), gz = this.walkSd(x, z + e) - this.walkSd(x, z - e); return Math.abs(gx) > Math.abs(gz) ? (gx > 0 ? -Math.PI / 2 : Math.PI / 2) : (gz > 0 ? Math.PI : 0); };
    for (let gz = -42.5; gz > -205; gz -= 5.7) for (let gx = -44; gx < 76; gx += 4.7) {
      const col = Math.round((gx + 44) / 4.7); if (col % 5 === 4) continue; // an alley every fifth row
      const x = gx + (r() - 0.5) * 0.7, z = gz + (r() - 0.5) * 0.7, sd = this.walkSd(x, z);
      if (x < this.rimX(z) + 5 || sd < 2.5 || held(x, z, 2.2)) continue;
      if (Math.hypot(x - ARENA6.x, z - ARENA6.z) < ARENA6.r + 4) continue;
      if (Math.abs(x) < 19 && z < -165 && z > -198) continue; // the pavilion's ground
      if (sd < 17) { if (r() < 0.12 && sd > 3.5) roundTent(x, z, 1.7 + r() * 0.4, 3.0 + r() * 0.5, r() < 0.5 ? P.canvas : P.canvas2, { stripe: r() < 0.5 ? P.red : P.black, ry: face(x, z) }); else tent(x, z, sd < 8 ? face(x, z) : (col % 2 ? Math.PI / 2 : -Math.PI / 2), { collide: sd < 7 }); }
      else midT.push([x, z, col % 2 ? Math.PI / 2 : -Math.PI / 2]);
      if (sd > 6 && r() < 0.05) firesFar.push([x + 2.3, this.terrain(x + 2.3, z) + 1.2, z, 2.2]);
    }
    // the outer camp in the scrub east of the pickets
    for (let gz = 6; gz > -42; gz -= 5.7) for (let gx = 24; gx < 76; gx += 4.7) { const x = gx + (r() - 0.5) * 0.7, z = gz + (r() - 0.5) * 0.7; if (this.walkSd(x, z) < 12) continue; midT.push([x, z, Math.round(gx / 4.7) % 2 ? Math.PI / 2 : -Math.PI / 2]); }
    // regiments camped across the plateau: a block of tents round a fire, out to the horizon
    const farT = [];
    for (let k = 0; k < 200; k++) {
      const a = -0.25 + r() * 2.9, d = 120 + Math.pow(r(), 0.7) * 700, cx = 40 + Math.sin(a) * d, cz = -90 - Math.cos(a) * d * 1.1;
      if (cx < this.rimX(cz) + 30 || Math.hypot(cx - 150, cz + 840) < 320) continue; // not over the edge, nor on the hill
      const n = 3 + Math.floor(r() * 6), m = 3 + Math.floor(r() * 5), ry = r() * 3.14;
      const inMesh = (x, z) => x < 96 && z > -226 && z < 52; // the near ground is the terrain's, and has its own tents
      if (!inMesh(cx, cz)) firesFar.push([cx, this.farY(cx, cz) + 2.4, cz, 5.5 + r() * 2]);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        if (r() < 0.15) continue;
        const u = (i - (n - 1) / 2) * 5, v = (j - (m - 1) / 2) * 6.5, x = cx + u * Math.cos(ry) + v * Math.sin(ry), z = cz - u * Math.sin(ry) + v * Math.cos(ry);
        if (inMesh(x, z)) continue;
        farT.push([x, z, ry + (i % 2 ? Math.PI / 2 : -Math.PI / 2), Math.hypot(x - cx, z - cz)]);
        if (r() < 0.07) firesFar.push([x + 2, this.farY(x + 2, z) + 1.6, z, 3.0]);
      }
    }
    // one tent shape for the instanced camp: canvas and a dark door, in vertex colour
    const g1 = new THREE.CylinderGeometry(1, 1, 1, 3, 1); g1.rotateX(-Math.PI / 2); g1.translate(0, 0.5, 0); g1.scale(3.1 / 1.732, 2.3 / 1.5, 3.6);
    const g2 = g1.clone(); g2.scale(0.42, 0.64, 0.006); g2.translate(0, 0, 1.81);
    const tg = mergeGeometries([g1.toNonIndexed(), g2.toNonIndexed()], false), nv = tg.attributes.position.count, cols = new Float32Array(nv * 3);
    const n1 = g1.toNonIndexed().attributes.position.count;
    for (let i = 0; i < nv; i++) { const k = i < n1 ? 1 : 0.1; cols[i * 3] = k; cols[i * 3 + 1] = k * 0.93; cols[i * 3 + 2] = k * 0.82; }
    tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(), ps = new V3(), c = new THREE.Color();
    // mid: lit like the rest of the scene
    const mid = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }), midT.length);
    midT.forEach(([x, z, ry], i) => { const s = 0.85 + r() * 0.35; e.set(0, ry, 0); q.setFromEuler(e); mid.setMatrixAt(i, m4.compose(ps.set(x, this.terrain(x, z) - 0.08, z), q, sc.set(s, s * (0.9 + r() * 0.25), s))); const k = [P.canvas, P.canvas2, P.canvas3][Math.floor(r() * 3)]; mid.setColorAt(i, c.set(k)); });
    mid.receiveShadow = true; mid.castShadow = false; this.scene.add(mid); this.campMid = mid;
    // far: silhouettes in the haze, warm where a fire is near
    const haze = new THREE.Color(0x15142a), warm = new THREE.Color(0x7a4426);
    const far = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), farT.length);
    farT.forEach(([x, z, ry, dc], i) => {
      const s = 0.9 + r() * 0.4; e.set(0, ry, 0); q.setFromEuler(e); far.setMatrixAt(i, m4.compose(ps.set(x, this.farY(x, z) - 0.1, z), q, sc.set(s, s * (0.9 + r() * 0.3), s)));
      const d = Math.hypot(x, z + 90), lit = Math.exp(-dc / 9) * (1 - sat((d - 150) / 650) * 0.75);
      far.setColorAt(i, c.copy(haze).multiplyScalar(0.55 + 0.25 * r()).lerp(warm, lit));
    });
    far.frustumCulled = false; this.scene.add(far); this.campFar = far;
    // points of fire: the near ones are glows, the far ones pinpricks to the horizon
    const N = firesFar.length, pos = new Float32Array(N * 3), size = new Float32Array(N), ph = new Float32Array(N);
    firesFar.forEach(([x, y, z, s], i) => { pos.set([x, y, z], i * 3); size[i] = s; ph[i] = r() * 6.283; });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); fg.setAttribute('aS', new THREE.BufferAttribute(size, 1)); fg.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    this.fireMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uT: { value: 0 }, uScale: { value: 700 } },
      vertexShader: `attribute float aS; attribute float aPh; uniform float uT, uScale; varying float vF;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float fl = 0.72 + 0.28 * sin(uT * (4.0 + aPh) + aPh * 7.0) * sin(uT * 2.3 + aPh * 3.0);
          vF = fl * clamp(1.5 - (-mv.z) / 900.0, 0.5, 1.0); gl_PointSize = clamp(aS * uScale / -mv.z, 3.0, 64.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vF; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = 1.0 - smoothstep(0.0, 0.5, d); a = a * a * a;
          gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * a * (0.6 + 0.9 * vF) + vec3(1.0, 0.8, 0.45) * smoothstep(0.12, 0.0, d) * vF * 1.4, 1.0); }`,
    });
    const pts = new THREE.Points(fg, this.fireMat); pts.frustumCulled = false; pts.renderOrder = 4; this.scene.add(pts);
  }

  _terrainMesh(mats, r) {
    const x0 = -76, x1 = 84, z0 = -214, z1 = 40, nx = (x1 - x0) / 1.25, nz = (z1 - z0) / 1.25;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cScrub = new THREE.Color(0x1e1a12), cDry = new THREE.Color(0x2c2519), cDust = new THREE.Color(0x372d22), cTrod = new THREE.Color(0x45392b), cParade = new THREE.Color(0x4f4132), cRock = new THREE.Color(0x323036), cAsh = new THREE.Color(0x1a1614), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2)), zn = this.zone(cz);
      tmp.copy(cScrub).lerp(cDry, smooth(sat(n * 1.6 - 0.3)));
      if (zn > 0 && cx > this.rimX(cz) + 4) tmp.lerp(cDust, 0.75);                                               // inside the camp the ground is trodden bare
      tmp.lerp(cTrod, (1 - smooth(sat((sd + 0.9 + n * 0.8) / 1.4))) * 0.85);                                     // the lanes, beaten hardest
      if (Math.hypot(cx - ARENA6.x, cz - ARENA6.z) < ARENA6.r + 1) tmp.lerp(cParade, 0.85);                      // the parade ground: raked sand
      for (const [fx, fz] of FIRES6) { const d = Math.hypot(cx - fx, cz - fz); if (d < 3.2) tmp.lerp(cAsh, 0.5 * (1 - d / 3.2)); }
      tmp.lerp(cRock, smooth(sat((slope - 0.9) / 0.9)));
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    // the plateau beyond, flat to the horizon, and the valley far below the rim to the west
    const pg = new THREE.PlaneGeometry(2400, 3400, 80, 110); pg.rotateX(-Math.PI / 2); pg.translate(1160, 0, -600);
    { const pa = pg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, this.farY(pa.getX(i), pa.getZ(i)) - 0.15); }
    const plain = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0x0d0c16 })); this.scene.add(plain);
    const vale = new THREE.Mesh(new THREE.CircleGeometry(1400, 40), new THREE.MeshBasicMaterial({ color: 0x040509, fog: false })); vale.rotation.x = -Math.PI / 2; vale.position.set(-600, -58, -80); this.scene.add(vale);
  }

  _scatterGrass(r, dens, put) { // dry grass in the scrub and along the edges; none on the beaten lanes or the parade ground
    for (let i = 0; i < Math.floor(110000 * dens); i++) {
      const x = -40 + r() * 76, z = -176 + r() * 196, sd = this.walkSd(x, z), zn = this.zone(z);
      if (sd > 12 || x < this.rimX(z) + 2) continue;
      if (Math.hypot(x - ARENA6.x, z - ARENA6.z) < ARENA6.r + 2.5) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (sd < 0) { if (zn > 0 || r() > 0.25 + patch * 0.4) continue; put(x, this.terrain(x, z), z, 0.22 + r() * 0.2, 0.7 + r() * 0.4); }
      else { if (r() > (zn === 0 ? 0.55 : 0.18) + patch * 0.6) continue; put(x, this.terrain(x, z) - 0.03, z, 0.35 + r() * 0.45, 0.6 + r() * 0.5); }
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA6.x, ARENA6.y + 0.08, ARENA6.z, 27, 0xff5a2a);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, ARENA6.y + 2.4, -138.1, 5.6, 5.0); // smoke across the mouth of the parade ground
  }

  _backdrop() {
    const g = new THREE.Group();
    // the hill across the plain, alone against the stars, a few fires on its top
    // a long hill with a rounded crown and shoulders, its profile broken by outcrops
    const prof = []; for (let i = 0; i <= 12; i++) { const h = i / 12; prof.push(new THREE.Vector2(Math.max(0.001, Math.pow(1 - Math.pow(h, 1.6), 0.75)), h)); }
    const hg = new THREE.LatheGeometry(prof, 48), hp = hg.attributes.position;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = Math.atan2(x, z), bump = 1 + 0.16 * Math.sin(a * 2 + 0.6) + 0.08 * Math.sin(a * 5 + 2) + 0.05 * fbm(a * 3, y * 4, 2); hp.setXYZ(i, x * bump, y + 0.16 * (fbm(a * 6, y * 3, 2) - 0.4) * y * (1 - y) * 4, z * bump); }
    const hill = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: 0x0b0918, fog: false }));
    hill.scale.set(100, 52, 56); hill.position.set(150, this.farY(150, -840) - 8, -840); hill.rotation.y = 0.35; g.add(hill);
    const hy = this.farY(150, -840) - 8 + 52;
    this.hillAt = [150, -840];
    for (const [x, y, z] of [[150, hy + 1.5, -838], [156, hy - 0.8, -835], [144, hy - 0.8, -840]]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff8a3a, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, map: this._glowTex() })); s.position.set(x, y, z); s.scale.setScalar(7); g.add(s); }
    // below the rim to the west, spurs of the Ghats stand out of the valley's mist
    { const rr = rng(606), sm = new THREE.MeshBasicMaterial({ color: 0x06050c, fog: false }), ico = new THREE.IcosahedronGeometry(1, 1);
      for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(ico, sm), a = -2.6 + rr() * 2.0, d = 200 + rr() * 380; m.position.set(-40 + Math.sin(a) * d, -52 + rr() * 10, -60 + Math.cos(a) * d); m.scale.set(90 + rr() * 90, 34 + rr() * 16, 40 + rr() * 30); m.rotation.y = rr() * 3; g.add(m); } }
    // lights on the road up the escarpment, far below: stragglers still climbing from the west
    const lp = [];
    for (let i = 0; i < 40; i++) { const u = i / 40, x = -60 - u * 320 + Math.sin(u * 19) * 30, z = -40 + Math.sin(u * 7) * 90 + u * 140, y = -50 - u * 6 + Math.sin(u * 23) * 2; lp.push(x, y, z); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    g.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffa050, size: 2.4, sizeAttenuation: false, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.scene.add(g); this.backdrop = g;
  }
  _glowTex() {
    if (this._gt) return this._gt;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,200,140,0.5)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return (this._gt = new THREE.CanvasTexture(c));
  }

  _sky(renderer) { // indigo overhead; low along the north and east, the glow of the host's ten thousand fires
    const GL = `vec3 skyCol(vec3 d, vec3 uMoon){ float h=d.y;
      vec3 col=mix(vec3(0.06,0.045,0.11),vec3(0.028,0.03,0.1),smoothstep(-0.02,0.24,h));
      col=mix(col,vec3(0.006,0.008,0.034),smoothstep(0.18,0.85,h));
      float az=atan(d.x,-d.z); float camp=smoothstep(-1.6,-0.6,az)*(1.0-smoothstep(1.9,2.7,az));
      col+=vec3(0.85,0.28,0.06)*camp*(1.0-smoothstep(-0.03,0.09,h))*0.55+vec3(0.3,0.07,0.08)*camp*(1.0-smoothstep(0.0,0.34,h))*0.28;
      float m=max(dot(d,uMoon),0.0); col+=vec3(0.3,0.36,0.62)*pow(m,60.0)*0.5+vec3(0.08,0.1,0.22)*pow(m,5.0)*0.35;
      return col; }`;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uMoon: { value: MOON_DIR } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uMoon; varying vec3 vD; ${GL}
        void main(){ vec3 d=normalize(vD); vec3 col=skyCol(d,uMoon); col=mix(col,vec3(0.02,0.017,0.035),1.0-smoothstep(-0.05,0.0,d.y)); gl_FragColor=vec4(col,1.0); }`,
    });
    this.skyMat = mat;
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    const N = 1700, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(66);
    for (let i = 0; i < N; i++) {
      const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.97 + 0.03, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.2) * 1.5 + 0.12;
      pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b, b * 0.97, b * (0.95 + rr() * 0.3)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(2.2, 2.1, 2.2) }));
    moon.scale.setScalar(105); moon.position.copy(MOON_DIR).multiplyScalar(440); sky.add(moon);
    sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
    this.scene.add(sky);
    try {
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pm.fromScene(es, 0.04).texture; this.scene.environmentIntensity = 0.7; pm.dispose();
    } catch (e) { console.warn('env map failed', e); }
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x100f22), d: 0.017, hemi: 1.8, moon: 4.6, vol: 0.013 },
      { fog: new THREE.Color(0x19121e), d: 0.021, hemi: 1.6, moon: 4.2, vol: 0.016 },
      { fog: new THREE.Color(0x131125), d: 0.018, hemi: 1.7, moon: 4.6, vol: 0.014 },
      { fog: new THREE.Color(0x1d1018), d: 0.015, hemi: 1.6, moon: 4.8, vol: 0.013 },
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    if (this.fireMat) this.fireMat.uniforms.uT.value = this.time;
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (R() < dt * 7) { // ash and sparks blown off the camp's fires
      const x = focus.x + (R() - 0.5) * 26, z = focus.z + (R() - 0.5) * 26;
      fx.alpha.spawn({ x, y: focus.y + 2.5 + R() * 4, z, vx: 0.5 + R() * 0.3, vy: -0.3 - R() * 0.3, vz: (R() - 0.5) * 0.4, life: 6, s0: 0.05, s1: 0.05, r: 0.45, g: 0.43, b: 0.42, a: 0.5 });
    }
    if (zn > 0 && R() < dt * 4) { // sparks rising from somewhere behind the tents
      const x = focus.x + (R() - 0.5) * 30, z = focus.z + (R() - 0.5) * 30;
      fx.add.spawn({ x, y: this.terrain(x, z) + 2 + R() * 2, z, vx: 0.3 + (R() - 0.5) * 0.4, vy: 0.7 + R() * 0.8, vz: (R() - 0.5) * 0.4, life: 2 + R() * 2, s0: 0.06, s1: 0.02, r: 1.6, g: 0.6, b: 0.15, a: 0.9, drag: 0.3 });
    }
    if (zn < 3 && R() < dt * 2) { // smoke lying in the lanes
      const x = focus.x + (R() - 0.5) * 30, z = focus.z + (R() - 0.5) * 30;
      fx.alpha.spawn({ x, y: this.terrain(x, z) + 0.6 + R() * 1.2, z, vx: 0.2 + (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.2, life: 8, s0: 3, s1: 6, r: 0.24, g: 0.2, b: 0.24, a: 0.045 });
    }
    if (zn === 3 && R() < dt * 5) { // embers over the parade ground
      const a = R() * 6.28, d = R() * 14;
      fx.add.spawn({ x: ARENA6.x + Math.cos(a) * d, y: ARENA6.y + 0.1, z: ARENA6.z + Math.sin(a) * d, vx: (R() - 0.5) * 0.3, vy: 0.3 + R() * 0.6, vz: (R() - 0.5) * 0.3, life: 4 + R() * 3, s0: 0.05, s1: 0.02, r: 1.3, g: 0.5, b: 0.15, a: 0.8 });
    }
  }
}
