// Level 7, Chamundi Hill: a granite hill standing alone on the plain. The foot (boulders, dry scrub) → the thousand
// steps (a rock-cut stair in flights, landings with lamps) → the bull's terrace (a colossal stone bull at rest, a
// pillared hall) → the summit, a bare table of rock under the whole sky, the lights of the plain far below.
// Same rules as the other levels: walkable shapes minus obstacles, plus a height function. The stair is ramps.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';

const V3 = THREE.Vector3;
export const AR7 = { x: 0, z: -152, r: 15.5, y: 29 };
const PLAIN = -2.5;
// The stair from the foot up: [kind, z at its near end, z at its far end, y there, y here, x centre, half width].
// F a flight (16 steps of 0.25 on 0.5), L a landing, T the bull's terrace.
export const SEG = [
  ['F', -27.5, -35.5, 2, 6, 0, 2.3],
  ['L', -35.5, -41.5, 6, 6, 0, 5.4],
  ['F', -41.5, -49.5, 6, 10, 1.0, 2.3],
  ['L', -49.5, -54.5, 10, 10, 0.5, 5.4],
  ['F', -54.5, -62.5, 10, 14, 0, 2.3],
  ['L', -62.5, -71, 14, 14, 0, 6.4],
  ['F', -71, -79, 14, 18, -1.0, 2.3],
  ['L', -79, -84.5, 18, 18, -0.5, 5.4],
  ['F', -84.5, -92.5, 18, 22, 0, 2.3],
  ['L', -92.5, -97.5, 22, 22, 0, 5.4],
  ['F', -97.5, -105.5, 22, 26, 0, 2.6],
  ['T', -105.5, -131, 26, 26, 0, 11],
  ['F', -131, -137, 26, 29, 0, 2.3],
];
const BUILT = (z) => z < -27.3 && z > -105.7; // flights and landings are laid stone; the terrace and summit are the hill's own rock
// the hill along its spine, eased between keys
const HILL = [[60, 0], [2, 0], [-12, 0.6], [-21, 1.7], [-27.5, 2.2], [-36, 5.6], [-50, 10.4], [-66, 14.4], [-82, 18.4], [-97, 22.6], [-106, 26.1], [-131, 26.6], [-138, 29.3], [-168, 29.5], [-180, 25], [-196, 13], [-222, PLAIN]];
const FOOTP = [[60, 0], [2, 0], [-12, 0.7], [-21, 1.8], [-25, 2], [-27.5, 2]];
const along = (T, z) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], smooth(u)); }
  return T[T.length - 1][1];
};
export const GRANITE = { g: 0x9c847b, gL: 0xb69c90, gD: 0x6f5e59, gP: 0xab877c, gK: 0x4f4243 }; // grey-pink granite, lit to dark

export class Level7 extends Level {
  _init() {
    this.arena = AR7;
    this.stairShapes = [];
    for (const s of SEG) {
      const [k, za, zb, , , xc, hw] = s;
      if (k === 'T') continue;
      const ext = k === 'F' ? 0.9 : 0; // a flight reaches into the landings above and below it
      const sh = { t: 'r', x0: xc - hw, x1: xc + hw, z0: zb - ext - (zb < -136 ? 1.8 : 0), z1: za + ext, pad: k === 'F' ? -0.1 : 0.5 };
      this.stairShapes.push(sh);
    }
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 7, pad: 3 },                                          // the clearing where you wake
      { t: 'p', pts: [[0, -1], [2.4, -7], [1.6, -14], [-0.4, -19], [0, -22]], w: 2.4, pad: 2.5 }, // the track through the scrub
      { t: 'c', x: 5.2, z: -13.2, r: 5.0, pad: 2 },                                 // the grazing ground
      { t: 'p', pts: [[0.6, -10.6], [-4.4, -10.2], [-7.8, -10.6]], w: 1.5, pad: 1.5 }, // between boulders to the hollow
      { t: 'c', x: -9.6, z: -11.0, r: 2.6, pad: 1.5 },                               // the hollow
      { t: 'r', x0: -6, x1: 6, z0: -28.4, z1: -20.2, pad: 1 },                       // the forecourt at the foot of the stair
      ...this.stairShapes,
      { t: 'r', x0: 4.2, x1: 12.6, z0: -68.4, z1: -65.2, pad: 0.3 },                 // a cleft in the rock off the third landing
      { t: 'r', x0: -13, x1: 11, z0: -131.6, z1: -104.8, pad: 1 },                   // the bull's terrace
      { t: 'c', x: AR7.x, z: AR7.z, r: AR7.r, pad: 1.5 },                            // the summit
    ];
    this.gate = { on: false, x0: -2.7, x1: 2.7, z0: -136.4, z1: -135.6, top: 99, dyn: true };
    this.HALL = { x0: 5.2, x1: 10.6, z0: -128.6, z1: -117.4, y: 26 };
  }

  // ---------------- height ----------------
  stairY(z) {
    if (z >= -27.5) return along(FOOTP, z);
    for (const s of SEG) if (z <= s[1] && z >= s[2]) return s[0] === 'F' ? lerp(s[3], s[4], (s[1] - z) / (s[1] - s[2])) : s[3];
    return AR7.y;
  }
  hill(z) { return along(HILL, z); }
  stairSd(x, z) { let m = 1e9; for (const s of this.stairShapes) m = Math.min(m, this._sd(s, x, z)); return m; }
  // the hill's own surface: the spine falls steeply to the west and gently to the east, where a shoulder of rock stands
  // over the stair; beyond both the plain
  natural(x, z) {
    const n = fbm(x * 0.045 + 3.3, z * 0.045 + 1.1, 4), P = this.hill(z), hk = sat((P - 1) / 6) * (1 - smooth(sat((-128 - z) / 10)));
    const dx = x - (z < -27 && z > -100 ? 0.3 * Math.sin(z * 0.05) : 0);
    const fall = (dx < 0 ? 0.78 * Math.max(0, -dx - 4.5) ** 1.08 : 0.42 * Math.max(0, dx - 6) ** 1.1) * sat(P / 8);
    const shoulder = hk * (3.2 + n * 5) * smooth(sat((dx - 3.2) / 4.5)) * (1 - smooth(sat((dx - 13) / 9)));
    let y = P - fall + shoulder + (n - 0.5) * (2 + Math.min(4, P * 0.15));
    // round the summit the rock falls away on every side
    const da = Math.hypot(x - AR7.x, z - AR7.z) - AR7.r;
    if (da > 0 && z < -134) y = Math.min(y, AR7.y + 0.4 - da * 0.62 - Math.max(0, da - 8) * 0.3 + (n - 0.5) * 2);
    return Math.max(PLAIN + (n - 0.5) * 1.2, y);
  }
  terrain(x, z) {
    const sd = this.walkSd(x, z), path = this.stairY(z), n2 = noise2(x * 0.31, z * 0.31) - 0.5;
    if (BUILT(z)) {
      const ss = this.stairSd(x, z);
      if (ss < 1.0) return path - 0.45 - Math.max(0, ss) * 0.2;            // under the laid stone and its kerbs
      if (sd < 0) return path + n2 * 0.04;                                   // the cleft's floor
      return lerp(path - 0.6, this.natural(x, z), smooth(sat((Math.min(ss, sd + 1) - 1) / 3.5)));
    }
    if (sd < 0) return path + (z > -27.5 ? n2 * 0.08 : n2 * 0.03);
    return lerp(path + n2 * 0.1, this.natural(x, z), smooth(sat((sd - 0.1) / 4.2)));
  }
  height(x, z) {
    if (z < -27.3 && z > -139.5 && this.walkSd(x, z) < 1.2) return this.stairY(z);
    return this.terrain(x, z);
  }
  ground(x, z) { return this.walkSd(x, z) < 1.0 ? Math.max(this.height(x, z), this.terrain(x, z)) : this.terrain(x, z); }
  zone(z) { return z > -27.5 ? 0 : z > -105.5 ? 1 : z > -136.4 ? 2 : 3; }
  wet() { return false; }
  surface(x, z) { return z > -20 ? 0 : 1; }
  ambience(zn) { return [0, 1, 1, 3][zn]; }
  // the rest hall's roof: the camera stays under it
  ceil(x, z) { return x > this.HALL.x0 - 0.5 && x < this.HALL.x1 + 0.5 && z > this.HALL.z0 - 0.5 && z < this.HALL.z1 + 0.5 ? this.HALL.y + 3.6 : 99; }
  camOK(x, y, z) { return y < this.ceil(x, z) && super.camOK(x, y, z); }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261127), B = new Batch();
    const mats = this._mats();
    mats.rock = new THREE.MeshStandardMaterial({ vertexColors: true, map: graniteTexture(), roughness: 0.88, flatShading: true });
    const { UB, box, cyl, blob, C, circle, wall, addFire, log, dhuni } = this._kit(B, r);
    const G = GRANITE, T = (x, z) => this.terrain(x, z), H = (x, z) => this.height(x, z);
    const WOOD = 0x3a2a1e, BRASS = 0xb08a3e, SCRUB = 0x4a4a26, SCRUB2 = 0x5e5428, STRAW = 0x8a7440;
    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const rk = (x, y, z, s, col, sy = 0.7, sx = 1, sz = 1, det = 1) => B.add('rock', new THREE.IcosahedronGeometry(s, det), M4(x, y, z, r() * 6, sx, sy, sz, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3), col ?? [G.g, G.gL, G.gD, G.gP][Math.floor(r() * 4)], 0.14);
    // a granite boulder sunk a little into the ground; solid if big enough
    const boulder = (x, z, s, o = {}) => {
      const y = o.y ?? T(x, z), sy = o.sy ?? 0.62 + r() * 0.25;
      rk(x, y + s * sy * 0.45, z, s, o.col, sy, 1 + r() * 0.3, 0.85 + r() * 0.3, s > 1.4 ? 2 : 1);
      if (o.solid !== false && s > 0.45) circle(x, z, s * 0.88, y + s * sy * 1.3);
    };
    // a tor: rounded boulders piled on each other, the way granite weathers
    const tor = (x, z, s) => { // never quite stacked: each stone has slid a little off the one below
      const y = T(x, z); boulder(x, z, s, { y: y - 0.25, sy: 0.62 + r() * 0.2 });
      const n = 1 + Math.floor(r() * 2.6); let top = y - 0.25 + s * 0.62, cx = x, cz = z;
      for (let i = 0; i < n; i++) {
        const ss = s * (0.45 + r() * 0.4), a = r() * 6.283, d = s * (0.25 + r() * 0.35), sy = 0.55 + r() * 0.3;
        cx += Math.cos(a) * d; cz += Math.sin(a) * d; top -= ss * 0.12;
        rk(cx, top + ss * sy * 0.9, cz, ss, null, sy, 1.1 + r() * 0.4, 0.8 + r() * 0.3, 2); top += ss * sy * 1.75;
      }
    };
    const twigG = new THREE.ConeGeometry(0.05, 1, 4);
    const shrub = (x, z, s = 1) => { // dry scrub: low dusty clumps and a few bare twigs
      const y = T(x, z), n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) blob('leaf', [SCRUB, SCRUB2, 0x3a3420, 0x50462a][Math.floor(r() * 4)], x + (r() - 0.5) * s * 0.9, y + s * (0.18 + r() * 0.2), z + (r() - 0.5) * s * 0.9, s * (0.28 + r() * 0.22), 0.6, 1, 1.2, 1, r() * 6);
      for (let i = 0; i < 4; i++) { const a = r() * 6.283, ln = 0.3 + r() * 0.4, h = s * (0.7 + r() * 0.6); B.add('bark', twigG, M4(x + Math.cos(a) * Math.sin(ln) * h * 0.5, y + Math.cos(ln) * h * 0.5, z + Math.sin(a) * Math.sin(ln) * h * 0.5, Math.PI / 2 - a, 0.5, h, 0.5, ln, 0), 0x4a3a28, 0.2); }
    };
    // a clay lamp, batched with the level; its flame comes from the particles near you and a glow seen from far off
    const DIYA = new THREE.CylinderGeometry(0.09, 0.05, 0.05, 6), glowPts = this._glowPts = [];
    const diya = (x, y, z) => { B.add('stone', DIYA, M4(x, y - 0.03, z), 0x8a5a36, 0.1); (this.diyas ||= []).push({ pos: new V3(x, y, z), lit: true }); glowPts.push(x, y + 0.1, z); };
    // a pole of any length leaning `ln` radians toward the compass direction a, standing on (bx, by, bz)
    const stalk = (key, col, bx, by, bz, rt, rb, h, a, ln, seg = 5) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, by + Math.cos(ln) * h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), col);
    const thorn = (x, z, s = 1) => { // a thorn tree: a short crooked trunk forking into a few limbs, each holding up a thin flat crown
      const y = T(x, z) - 0.2, h = (1.4 + r() * 0.8) * s, a0 = r() * 6.283, ln0 = r() * 0.2;
      stalk('bark', 0x34281f, x, y, z, 0.09 * s, 0.15 * s, h, a0, ln0, 6);
      const tx = x + Math.cos(a0) * Math.sin(ln0) * h, ty = y + Math.cos(ln0) * h, tz = z + Math.sin(a0) * Math.sin(ln0) * h, nb = 2 + Math.floor(r() * 2);
      for (let i = 0; i < nb; i++) {
        const a = a0 + (i / nb) * 6.283 + r() * 0.8, ln = 0.45 + r() * 0.35, L = (1.6 + r() * 1.2) * s;
        stalk('bark', 0x3a2c22, tx, ty - 0.1, tz, 0.035 * s, 0.07 * s, L, a, ln, 5);
        const cx2 = tx + Math.cos(a) * Math.sin(ln) * L, cy = ty + Math.cos(ln) * L, cz2 = tz + Math.sin(a) * Math.sin(ln) * L;
        for (let k = 0; k < 2; k++) blob('leaf', k ? 0x2a331c : 0x323a1e, cx2 + (r() - 0.5) * 0.8 * s, cy + 0.1 + k * 0.15, cz2 + (r() - 0.5) * 0.8 * s, (0.9 + r() * 0.5) * s, 0.22, 1, 1.3, 1, r() * 6);
      }
      circle(x, z, 0.2 * s, y + h);
    };
    // a granite lamp post: a square shaft, a bowl, the oil burning in it
    const lamp = (x, z, y = null, lit = true, h = 1.7, o = {}) => {
      y ??= H(x, z);
      box('rock', G.gD, x, y - 0.3, z, 0.52, 0.55, 0.52); box('rock', G.g, x, y + 0.2, z, 0.28, h - 0.35, 0.28);
      cyl('rock', G.gL, x, y + h - 0.15, z, 0.3, 0.14, 0.18, 8); cyl('metal', BRASS, x, y + h + 0.03, z, 0.16, 0.1, 0.07, 8);
      if (o.collide !== false) circle(x, z, 0.3, y + h + 0.2);
      if (lit) glowPts.push(x, y + h + 0.25, z, x, y + h + 0.25, z);
      return addFire(x, y + h + 0.1, z, 0.34, Object.assign({ on: lit, intensity: 16, dist: 13, rate: 22, cast: false, color: 0xffa04a }, o));
    };
    // a tall lamp pillar ringed with ledges of little lamps (a deepastambha)
    const lampPillar = (x, z, y, h = 5.2) => {
      box('rock', G.gD, x, y - 0.3, z, 1.2, 0.7, 1.2); cyl('rock', G.g, x, y + 0.35, z, 0.22, 0.34, h, 8);
      for (let t = 0; t < 5; t++) { const yy = y + 1.2 + t * (h - 1.6) / 4, rad = 0.62 - t * 0.08; cyl('rock', G.gL, x, yy, z, rad, rad * 0.55, 0.1, 8); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + t * 0.5; diya(x + Math.cos(a) * rad * 0.88, yy + 0.16, z + Math.sin(a) * rad * 0.88); } }
      cyl('metal', BRASS, x, y + h + 0.3, z, 0.05, 0.24, 0.6, 8);
      circle(x, z, 0.7, y + h);
      const f = addFire(x, y + h * 0.6, z, 0.01, { intensity: 34, dist: 20, rate: 0, cast: true, color: 0xffa24c }); f.noParticles = true; return f;
    };

    // ================= A. The foot =================
    dhuni(0, null, 3.4, 'foot', 'Homa of the Foot');
    for (const [x, z, s] of [[-7.4, 6.8, 1.6], [6.2, 12.4, 1.3], [-8.6, 1.2, 1.1], [7.6, -0.2, 1.0], [-5.8, 11.4, 1.0], [12.2, 14.2, 1.8], [-11.2, 9.8, 2.2]]) boulder(x, z, s);
    tor(-13, 2, 2.4); tor(14.2, 2.6, 2.0);
    // the hollow: boulders leaning together, a bead left on a flat stone
    tor(-13.6, -11.8, 1.6); tor(-11.2, -7.0, 1.4); tor(-8.6, -15.0, 1.4); boulder(-6.2, -7.9, 1.0);
    { const x = -10.6, z = -11.8, y = T(x, z); box('rock', G.gD, x, y - 0.2, z, 1.1, 0.55, 0.8, 0.4); circle(x, z, 0.5, y + 0.4); this._pickup(x, y + 0.35, z, 'bead'); diya(x + 0.32, y + 0.38, z + 0.18); }
    // scrub round the grazing ground; a thorn tree or two
    thorn(9.8, -18.6, 1.1); thorn(-6.2, -3.4, 0.9); thorn(12.6, -8.2, 1.2);
    // the forecourt: two lamp pillars at the foot of the stair, paving worn into the earth
    for (const sx of [-1, 1]) lampPillar(sx * 4.4, -25.6, H(sx * 4.4, -25.6));
    for (let i = 0; i < 22; i++) { const x = (r() - 0.5) * 11, z = -21 - r() * 6.8; box('stone', r() < 0.5 ? G.g : G.gD, x, H(x, z) - 0.06, z, 0.9 + r() * 1.0, 0.1, 0.7 + r() * 0.8, r() * 0.6 - 0.3, 0, 0, 0.12); }

    // ================= B. The thousand steps =================
    SEG.forEach((s, si) => {
      const [k, za, zb, ya, yb, xc, hw] = s;
      if (k === 'F') {
        const n = Math.round((za - zb) / 0.5), rise = (yb - ya) / n;
        for (let i = 0; i < n; i++) {
          const zc = za - i * 0.5 - 0.25, top = ya + (i + 0.5) * rise;
          box('stone', i % 2 ? G.g : G.gP, xc, top - 1.2, zc, hw * 2 + 0.1, 1.2, 0.54, 0, 0, 0, 0.08);
          box('stone', G.gD, xc, top - 0.04, zc + 0.22, hw * 2 + 0.12, 0.05, 0.12, 0, 0, 0, 0.05); // the worn nosing
          for (const sx of [-1, 1]) box('rock', i % 2 ? G.gD : G.g, xc + sx * (hw + 0.24), top - 1.4, zc, 0.5, 2.0, 0.52, 0, 0, 0, 0.1); // the kerb, stepped with the stair
          if (i % 4 === 2) for (const sx of [-1, 1]) diya(xc + sx * (hw + 0.24), top + 0.6, zc); // lamps left on the kerbs by whoever climbed before
        }
      } else if (k === 'L') {
        box('stone', G.gD, xc, ya - 2.5, (za + zb) / 2, hw * 2 + 0.4, 2.5, za - zb + 0.2, 0, 0, 0, 0.05);
        for (let i = 0; i < 10; i++) { const x = xc + (r() - 0.5) * (hw * 2 - 1.2), z = (za + zb) / 2 + (r() - 0.5) * (za - zb - 1.2); box('stone', r() < 0.5 ? G.g : G.gP, x, ya - 0.02, z, 1.0 + r() * 1.2, 0.04, 0.9 + r() * 1.1, r() * 0.5 - 0.25, 0, 0, 0.12); }
        // a parapet all round, open only where the flights come and go (and where a cleft runs into the rock)
        const pb = (x, z, w, d, i) => { if (this.walkSd(x, z) < 0.05) return; box('rock', i % 2 ? G.g : G.gP, x, ya - 2, z, w, 2.75 + (r() < 0.15 ? -0.25 : 0), d, 0, 0, 0, 0.1); };
        const n = Math.floor((za - zb) / 1.05);
        for (let i = 0; i < n; i++) { pb(xc - hw - 0.3, za - 0.5 - i * 1.05, 0.55, 1.0, i); pb(xc + hw + 0.3, za - 0.5 - i * 1.05, 0.55, 1.0, i + 1); }
        const lo = SEG[si - 1], hi = SEG[si + 1];
        for (let x = xc - hw - 0.3; x <= xc + hw + 0.31; x += 1.05) {
          if (Math.abs(x - lo[5]) > lo[6] + 0.6) pb(x, za + 0.3, 1.0, 0.55, Math.round(x));
          if (Math.abs(x - hi[5]) > hi[6] + 0.6) pb(x, zb - 0.3, 1.0, 0.55, Math.round(x) + 1);
        }
        lamp(xc - hw + 0.45, za - 0.6, ya); lamp(xc + hw - 0.45, zb + 0.6, ya, r() < 0.7);
      }
    });
    dhuni(-3.4, 14, -66.8, 'steps', 'Homa of the Thousand Steps');
    { // the cleft: a passage split into the rock, a stone daubed red at its end, a kamandalu left beside it
      const x = 12.0, z = -66.8, y = 14;
      box('rock', G.gD, x + 0.2, y - 0.2, z, 0.9, 0.5, 1.6); box('rock', 0x6a2a22, x + 0.35, y + 0.3, z - 0.1, 0.32, 0.8, 0.45, 0, 0, 0.05);
      this.boxes.push({ x0: x - 0.25, x1: x + 0.65, z0: z - 0.8, z1: z + 0.8, top: y + 0.4 });
      this._pickup(x - 0.1, y + 0.3, z + 0.45, 'soma'); this._diya(x + 0.05, y + 0.3, z - 0.5, true);
    }

    // ================= C. The bull's terrace =================
    this._dy = diya;
    for (let i = 0; i < 30; i++) { const x = -12 + r() * 22.6, z = -106 - r() * 25; if (Math.hypot(x + 6.8, z + 115.5) < 5.5 || (x > 4.6 && z < -116.8 && z > -129.2)) continue; box('rock', r() < 0.5 ? G.gD : G.g, x, 25.97, z, 1.2 + r() * 1.8, 0.06, 1.0 + r() * 1.6, r() * 3, 0, 0, 0.12); } // the sheet rock split into slabs
    this._bull(B, -6.8, -115.5, 26, 0.55, 1.0);
    this._hall(B, box, cyl, circle);
    dhuni(1.4, 26, -125.6, 'terrace', `Homa of the Bull's Terrace`);
    lamp(-9.8, -106.4, 26); lamp(9.8, -106.4, 26); lamp(-2.8, -130.6, 26); lamp(2.8, -130.6, 26);

    // ================= D. The summit =================
    const AX = AR7.x, AZ = AR7.z, AY = AR7.y, mouth = (a) => Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0;
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; this.arenaFires.push(lamp(AX + Math.sin(a) * (AR7.r + 0.9), AZ + Math.cos(a) * (AR7.r + 0.9), AY, false, 1.9, { intensity: 40, dist: 26, prio: 1.6, collide: false })); }
    // the gateway at the top of the last steps
    for (const sx of [-1, 1]) { box('rock', G.gD, sx * 3.1, 27.4, -135.9, 1.3, 1.0, 1.3); cyl('rock', G.g, sx * 3.1, 28.4, -135.9, 0.36, 0.42, 4.4, 8); box('rock', G.gL, sx * 3.1, 32.8, -135.9, 1.0, 0.3, 1.0); circle(sx * 3.1, -135.9, 0.65, 34); }
    box('rock', G.g, 0, 33.1, -135.9, 8.2, 0.55, 0.9); box('rock', G.gD, 0, 33.65, -135.9, 6.6, 0.4, 0.7);
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 3 + r() * 11.5, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; box('rock', r() < 0.5 ? G.gD : G.gK, x, AY - 0.03, z, 1.4 + r() * 2.4, 0.06, 1.1 + r() * 2.0, r() * 3, 0, 0, 0.14); } // the table of rock, split and weathered
    { // his standard at the north edge of the summit: a pole, a pair of buffalo horns, a long pennant
      const x = AX + 1.2, z = AZ - AR7.r - 1.6, y = this.terrain(x, z);
      box('rock', G.gD, x, y - 0.3, z, 1.2, 0.8, 1.2); cyl('metal', 0x2a2420, x, y + 0.4, z, 0.07, 0.1, 9.6, 6);
      log('metal', 0x2a2420, x, y + 9.4, z, 0.04, 0.04, 2.4, 5, Math.PI / 2);
      for (const sx of [-1, 1]) { const pts = [[0.1, 0], [0.5, 0.05], [0.85, 0.3], [0.95, 0.7], [0.8, 1.0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b2 = pts[i + 1], len = Math.hypot(b2[0] - a[0], b2[1] - a[1]); B.add('metal', new THREE.CylinderGeometry(0.06 - i * 0.012, 0.07 - i * 0.012, len, 6), M4(x + sx * (a[0] + b2[0]) / 2, y + 10.1 + (a[1] + b2[1]) / 2, z, 0, 1, 1, 1, 0, -sx * Math.atan2(b2[0] - a[0], b2[1] - a[1])), i < 3 ? 0x2a221c : 0xe2b44c, 0.05); } }
      cyl('metal', 0xe2b44c, x, y + 9.95, z, 0.16, 0.12, 0.3, 8);
      this._flag(x + 0.05, y + 8.6, z, 0.3, 3.4, 1.2, 0x6a1616); this._flag(x + 0.05, y + 7.4, z, 0.4, 2.6, 0.7, 0x17110f);
      this.circles.push({ x, z, r: 0.6, top: y + 10 });
    }
    this._edge(B, rk, boulder, shrub, lamp, mouth);

    // ================= E. The hill itself =================
    // granite breaking out of the slopes in tors and whalebacks, dry scrub between; the title camera's ground is kept clear
    const view = (x, z) => x > 2 && x < 14 && z > -1 && z < 13;
    const tors = [];
    for (let i = 0; i < 3000 && tors.length < 90; i++) {
      const x = -60 + r() * 120, z = -205 + r() * 225, sd = this.walkSd(x, z);
      if (sd < 3.2 || sd > 40 || view(x, z) || Math.hypot(x - AX, z - AZ) < AR7.r + 4) continue;
      if (tors.some((t) => Math.hypot(t[0] - x, t[1] - z) < 7)) continue;
      const s = 1.2 + r() * (z < -20 ? 2.6 : 1.4); tors.push([x, z]);
      if (r() < 0.55) tor(x, z, s); else boulder(x, z, s * 1.3, { y: T(x, z) - s * 0.5, sy: 0.45 + r() * 0.2, solid: sd < 6 }); // a whaleback half buried
    }
    for (let i = 0, n = 0; i < 2500 && n < 220; i++) {
      const x = -45 + r() * 90, z = -190 + r() * 205, sd = this.walkSd(x, z);
      if (sd < 1.6 || sd > 24 || view(x, z) || Math.hypot(x - AX, z - AZ) < AR7.r + 2.5) continue;
      shrub(x, z, 0.6 + r() * 0.7); n++;
    }
    for (let i = 0, n = 0; i < 400 && n < 14; i++) { const x = -40 + r() * 80, z = -100 + r() * 115, sd = this.walkSd(x, z); if (sd < 4 || sd > 26 || view(x, z)) continue; thorn(x, z, 0.8 + r() * 0.5); n++; }

    this._backdrop();
    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    { // every lamp on the hill as a point of light that carries a long way: the stair climbing ahead of you
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(glowPts, 3));
      const tex = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,220,160,0.55)'); gr.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c; })());
      this.lampGlow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, map: tex, color: new THREE.Color(1.6, 0.95, 0.45), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      this.lampGlow.renderOrder = 4; scene.add(this.lampGlow);
    }
    this._grass(r, this.q.grass * 0.8);
    if (this.grass[0]) { // matte blades: looking toward the moon, a standard material's sheen bleached the whole slope white
      const lam = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); lam.onBeforeCompile = this.grass[0].material.onBeforeCompile;
      for (const im of this.grass) im.material = lam;
    }
    for (const im of this.grass) { const c = im.instanceColor; for (let i = 0; i < c.count; i++) { c.setXYZ(i, c.getX(i) * 1.75, c.getY(i) * 0.78, c.getZ(i) * 0.22); } c.needsUpdate = true; } // dry gold, not green, and dark enough that moonlight does not bleach it
    this._decals(); this._sky(renderer); this._lights();
  }

  // Wherever the walkable ground stops something stands: kerbs and parapets on the stair (built with it), boulders and
  // scrub at the foot and in the cleft, a parapet along the terrace's drop, a rim of rock and lamps round the summit.
  _edge(B, rk, boulder, shrub, lamp, mouth) {
    const r = rng(77), G = GRANITE, T = (x, z) => this.terrain(x, z);
    const at = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.25 && Math.hypot(x - c.x, z - c.z) < c.r + 0.2)) return;
      if (z < -136 && this.arenaFires.some((f) => Math.hypot(x - f.pos.x, z - f.pos.z) < 0.9)) return;
      if (BUILT(z) && this.stairSd(x, z) < 0.9) return; // the stair has its own kerbs
      const da = Math.hypot(x - AR7.x, z - AR7.z), q = r();
      if (da < AR7.r + 2.5 && z < -136.3) { // the summit's rim: low rock, here and there a slab set on edge
        if (q < 0.7) boulder(x, z, 0.45 + r() * 0.5, { y: AR7.y - 0.1, sy: 0.5 + r() * 0.3 });
        else { const a = Math.atan2(x - AR7.x, z - AR7.z); B.add('rock', new THREE.BoxGeometry(1.2, 1.0, 0.35), M4(x, AR7.y + 0.3, z, a + Math.PI / 2 + (r() - 0.5) * 0.4, 1, 1, 1, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2), r() < 0.5 ? G.g : G.gD, 0.1); this.circles.push({ x, z, r: 0.5, top: AR7.y + 0.9 }); }
        return;
      }
      if (z < -104.5 && z > -131.8) { // the terrace: a parapet on the west over the drop, rock on the east
        if (x < 0) { B.add('rock', new THREE.BoxGeometry(0.55, 1.4, 1.0), M4(x, 26.2, z, dir, 1, 1, 1), r() < 0.5 ? G.g : G.gP, 0.1); this.circles.push({ x, z, r: 0.45, top: 26.9 }); }
        else boulder(x, z, 0.6 + r() * 0.6, { y: Math.min(T(x, z), 26.6) - 0.1 });
        return;
      }
      if (q < 0.45) boulder(x, z, 0.35 + r() * 0.55);
      else if (q < 0.9) shrub(x, z, 0.7 + r() * 0.5);
      else boulder(x, z, 0.8 + r() * 0.6);
    };
    for (const line of this._outline(-30, 30, -170, 16, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; at(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.75 + r() * 0.4; }
        acc += seg;
      }
    }
  }

  // A bull carved from one stone, lying at rest: legs folded, head up, a hump, a bell on its chest. Older than the stair.
  _bull(B, x, z, y, ry, s) {
    const G = GRANITE, col = 0x2e2a2c, colL = 0x3c3638, fx = Math.sin(ry), fz = Math.cos(ry);
    const P = (f, l = 0, u = 0) => [x + (fx * f + fz * l) * s, y + u * s, z + (fz * f - fx * l) * s];
    const add = (geo, f, l, u, sx, sy, sz, rx = 0, rz = 0, c = col, k = 'rock') => { const p = P(f, l, u); B.add(k, geo, M4(p[0], p[1], p[2], ry, sx * s, sy * s, sz * s, rx, rz), c, 0.06); };
    const S = new THREE.SphereGeometry(1, 18, 12), CY = new THREE.CylinderGeometry(1, 1, 1, 14);
    // the plinth
    B.add('rock', new THREE.BoxGeometry(1, 1, 1), M4(x, y + 0.45 * s, z, ry, 5.6 * s, 0.9 * s, 9.4 * s), G.gD, 0.08);
    B.add('rock', new THREE.BoxGeometry(1, 1, 1), M4(x, y + 0.95 * s, z, ry, 5.0 * s, 0.12 * s, 8.8 * s), G.g, 0.06);
    const b = 1.0; // the body sits on the plinth at y + 1
    add(S, -0.2, 0, b + 1.55, 2.0, 1.55, 3.4);                 // barrel
    add(S, -2.2, 0, b + 1.35, 1.7, 1.45, 1.6);                 // haunch
    add(S, 1.5, 0, b + 1.9, 1.75, 1.7, 1.7);                   // chest and withers
    add(S, 0.9, 0, b + 3.05, 1.05, 0.95, 1.25, -0.3);          // the hump
    for (const sl of [-1, 1]) { // folded legs: forelegs tucked forward, hind legs along the flank
      add(S, 2.2, sl * 1.0, b + 0.45, 0.62, 0.42, 1.25, 0, 0, colL); add(CY, 3.15, sl * 0.95, b + 0.3, 0.36, 0.55, 0.36, Math.PI / 2, 0, colL);
      add(S, -1.6, sl * 1.75, b + 0.75, 0.75, 0.62, 1.4, 0, 0, colL); add(S, -0.4, sl * 1.65, b + 0.35, 0.48, 0.3, 1.1, 0, 0, colL);
    }
    // a rod between two points given as [forward, left, up] on the bull
    const seg = (a, c, r0, r1, colr = col) => {
      const pa = P(...a), pc = P(...c), d = new V3(pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]), len = d.length();
      const m = new THREE.Matrix4().compose(new V3((pa[0] + pc[0]) / 2, (pa[1] + pc[1]) / 2, (pa[2] + pc[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, 1, 1));
      B.add('rock', new THREE.CylinderGeometry(r1 * s, r0 * s, len, 12), m, colr, 0.06);
    };
    add(S, 2.55, 0, b + 2.15, 0.85, 1.0, 0.8, 0.35);           // the dewlap
    seg([2.2, 0, b + 2.6], [3.1, 0, b + 3.4], 0.85, 0.7);      // the neck, carried high
    add(S, 3.25, 0, b + 3.55, 0.7, 0.72, 0.78, -0.1);          // the brow
    seg([3.4, 0, b + 3.5], [4.25, 0, b + 2.75], 0.56, 0.4);    // the long face, down to the muzzle
    add(S, 4.32, 0, b + 2.68, 0.44, 0.36, 0.34, 0.3, 0, colL); // the muzzle
    for (const sl of [-1, 1]) {
      seg([3.15, sl * 0.4, b + 4.05], [3.0, sl * 0.72, b + 4.45], 0.15, 0.1); seg([3.0, sl * 0.72, b + 4.45], [3.12, sl * 0.78, b + 4.95], 0.1, 0.03); // horns, out and up
      add(S, 3.05, sl * 0.82, b + 3.82, 0.42, 0.13, 0.2, 0, sl * 0.5);                                        // ears, held out
      add(new THREE.SphereGeometry(0.09, 8, 6), 3.62, sl * 0.46, b + 3.55, 1, 1, 1, 0, 0, 0x121012);        // eyes
    }
    add(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 14), 3.55, 0, b + 3.86, 1, 1, 1, -1.0, 0, 0x6a5232);   // a carved boss on the brow
    add(new THREE.TorusGeometry(1.15, 0.09, 6, 22), 2.2, 0, b + 2.5, 1, 1.05, 1, 0.5, 0, 0x6a5232); // carved garland of bells
    add(new THREE.SphereGeometry(0.32, 10, 8), 2.85, 0, b + 1.7, 1, 1.1, 0.9, 0, 0, 0x6a5232);
    add(new THREE.TorusGeometry(1.4, 0.07, 5, 22), -0.2, 0, b + 2.9, 1.25, 1, 1, Math.PI / 2, 0, 0x6a5232);
    add(new THREE.CylinderGeometry(0.06, 0.1, 2.4, 6), -3.4, 0.7, b + 1.0, 1, 1, 1, 0.2, 0.6);          // tail along the haunch
    const p = P(0, 0, 0); this.circles.push({ x: p[0], z: p[2], r: 2.8 * s, top: y + 5 * s }); for (const f of [-3.2, 3.2]) { const q = P(f); this.circles.push({ x: q[0], z: q[2], r: 2.4 * s, top: y + 4 * s }); }
    this.bullAt = new V3(x, y, z);
    // offerings at its forefeet: lamps, a garland of marigold
    for (let i = -3; i <= 3; i++) { const q = P(5.1 - Math.abs(i) * 0.15, i * 0.62, 0); this._dy(q[0], y + 0.04, q[2]); }
    { const q = P(5.0); this.fx.addLight({ pos: new V3(q[0], y + 0.6, q[2]), color: 0xffa050, intensity: 9, dist: 10, on: true, prio: 0.8 }); }
    add(new THREE.TorusGeometry(0.75, 0.13, 6, 16), 2.6, 0, b + 2.05, 1, 1, 1, 0.55, 0, 0xd07a1c, 'cloth');
  }

  // A rest hall of granite: square pillars, beams, a roof of long slabs. Open on every side.
  _hall(B, box, cyl, circle) {
    const G = GRANITE, h = this.HALL, y = h.y, cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, w = h.x1 - h.x0, d = h.z1 - h.z0;
    box('rock', G.gD, cx, y - 0.5, cz, w + 1.2, 0.62, d + 1.2, 0, 0, 0, 0.05);
    for (const x of [h.x0 + 0.3, h.x1 - 0.3]) for (let i = 0; i < 4; i++) {
      const z = h.z0 + 0.3 + i * (d - 0.6) / 3;
      box('rock', G.g, x, y + 0.12, z, 0.5, 3.4, 0.5); box('rock', G.gL, x, y + 0.12, z, 0.66, 0.35, 0.66); box('rock', G.gL, x, y + 3.2, z, 0.72, 0.32, 0.72);
      for (const k of [1.1, 2.2]) box('rock', G.gP, x, y + k, z, 0.56, 0.2, 0.56);
      circle(x, z, 0.38, y + 3.6);
    }
    for (const x of [h.x0 + 0.3, h.x1 - 0.3]) box('rock', G.gD, x, y + 3.5, cz, 0.6, 0.45, d - 0.2);
    for (let i = 0; i < 8; i++) box('rock', i % 2 ? G.g : G.gP, cx, y + 3.95, h.z0 + 0.2 + (i + 0.5) * (d - 0.4) / 8, w + 1.4, 0.32, (d - 0.4) / 8 - 0.05, 0, 0, 0, 0.08);
    box('rock', G.gD, cx, y + 4.25, cz, w + 1.0, 0.2, d + 0.4);
    // a stone seat along the back, a lamp, pots of water for whoever climbs
    box('rock', G.g, h.x1 - 0.9, y, cz, 0.8, 0.45, d - 1.6); this.boxes.push({ x0: h.x1 - 1.3, x1: h.x1 - 0.5, z0: h.z0 + 0.8, z1: h.z1 - 0.8, top: y + 0.5 });
    this._diya(h.x1 - 0.9, y + 0.5, cz - 1.5, true); this._diya(h.x1 - 0.9, y + 0.5, cz + 2.0, true);
  }

  _terrainMesh(mats, r) {
    const x0 = -80, x1 = 80, z0 = -236, z1 = 44, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), edge = Math.min(x - x0, x1 - x, z - z0, z1 - z); p.setY(i, lerp(PLAIN - 0.3, this.terrain(x, z), smooth(sat(edge / 14)))); }
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cSoil = new THREE.Color(0x3e3024), cDry = new THREE.Color(0x56452a), cPath = new THREE.Color(0x5e4e3e), cRock = new THREE.Color(0x6e6260), cRockD = new THREE.Color(0x443c3d), cSheet = new THREE.Color(0x564b4a), cLichen = new THREE.Color(0x3a3535), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.21, cz * 0.21, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      tmp.copy(cSoil).lerp(cDry, smooth(sat(n * 1.8 - 0.4)));
      tmp.lerp(cRock, smooth(sat((slope - 0.6) / 0.9)) * 0.9);                                 // the hill's bones show where it is steep
      tmp.lerp(cRockD, smooth(sat((slope - 1.6) / 1.2)) * 0.6);
      tmp.lerp(cRock, smooth(sat((cy - 4) / 10)) * smooth(sat(n * 2.2 - 0.5)) * 0.7);          // high up it is mostly bare rock
      if (sd < 0.4) tmp.lerp(cz > -27.5 ? cPath : cSheet, smooth(sat((0.4 - sd) / 1.4 + n * 0.3)) * (cz > -27.5 ? 0.8 : 1));
      if (cz < -104 && sd < 0.6) tmp.lerp(cLichen, smooth(sat((fbm(cx * 0.4 + 7, cz * 0.4, 3) - 0.48) * 5)) * 0.8); // dark lichen on the bare rock
      tmp.multiplyScalar(lerp(1, 0.5, smooth(sat((sd - 18) / 40))));                          // the plain below goes dark: its lamps are what you see of it
      const v = 0.82 + n * 0.4 + (r() - 0.5) * 0.1;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    // the plain below: dark earth in a patchwork of fields and scrub, fading into the haze the lamps warm at the horizon
    const far = new THREE.Mesh(new THREE.CircleGeometry(1400, 48), new THREE.ShaderMaterial({
      fog: false, uniforms: { uCam: { value: new V3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform vec3 uCam; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vW.xz; float d=length(p-uCam.xz);
          vec2 r=mat2(0.88,-0.47,0.47,0.88)*p; vec2 q=r+vec2(n(r*0.008)*90.0,n(r*0.008+5.0)*90.0); vec2 sz=vec2(46.0,31.0); vec2 c=floor(q/sz);
          float field=h(c), scrub=smoothstep(0.55,0.8,n(p*0.012+2.0)), edge=smoothstep(0.44,0.5,max(abs(fract(q.x/sz.x)-0.5),abs(fract(q.y/sz.y)-0.5)))*(1.0-scrub);
          vec3 col=mix(vec3(0.008,0.007,0.005),vec3(0.032,0.025,0.013),field*field*(1.0-scrub))*(0.7+0.6*n(p*0.09));
          float trees=smoothstep(0.62,0.7,n(p*0.35+n(p*0.05)*3.0))*(0.4+scrub);                 // clumps of trees and thorn scrub, darker than the fields
          col=mix(col,vec3(0.004,0.005,0.004),trees*(1.0-smoothstep(300.0,700.0,d)));
          col=mix(col,vec3(0.007,0.007,0.006),edge*0.6*(1.0-smoothstep(150.0,450.0,d)));
          col=mix(col,vec3(0.03,0.023,0.024),smoothstep(300.0,1300.0,d));
          gl_FragColor=vec4(col,1.0); }`,
    }));
    far.rotation.x = -Math.PI / 2; far.position.set(0, PLAIN - 0.35, -90); this.scene.add(far); this.farPlain = far;
  }

  _scatterGrass(r, dens, put) {
    for (let i = 0; i < Math.floor(110000 * dens); i++) {
      const x = -36 + r() * 72, z = -172 + r() * 196, sd = this.walkSd(x, z);
      if (sd > 14) continue;
      const patch = fbm(x * 0.13 + 9, z * 0.13 + 4, 3), y = this.terrain(x, z);
      if (sd < 0) {
        if (BUILT(z) || z < -104) { if (r() > 0.04) continue; } // a little in the cracks of the rock
        else if ((sd < -1.4 && r() < 0.8) || r() > 0.3 + patch * 0.5) continue;
        put(x, BUILT(z) ? this.height(x, z) : y, z, 0.16 + r() * 0.18, 0.75 + r() * 0.4);
      } else {
        if (BUILT(z) && this.stairSd(x, z) < 0.8) continue;
        if (r() > 0.35 + patch * 0.9) continue;
        put(x, y - 0.03, z, 0.36 + r() * 0.5 + Math.min(sd, 6) * 0.03, 0.7 + r() * 0.5);
      }
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(AR7.x, AR7.y + 0.08, AR7.z, 24, 0xb0682e);
    this.arenaDecal.material.opacity = 0.05;
    this.veil = this._veil(0, AR7.y + 1.4, -135.9, 5.6, 4.6);
  }
  _backdrop() { // the plain all round, its villages' lamps, and a few far hills
    const g = new THREE.Group(), rr = rng(17);
    // villages strung along roads across the plain, and the city out beyond the foot a carpet of them behind its palace
    const towns = [];
    for (let i = 0; i < 46; i++) { const a = rr() * 6.283, d = 180 + Math.pow(rr(), 0.7) * 950; towns.push([Math.sin(a) * d, Math.cos(a) * d - 120, 5 + rr() * 22, 60 + rr() * 140]); }
    towns.push([-250, 670, 220, 1400], [-90, -640, 90, 500], [380, -520, 60, 260]);
    const P = [], Cc = [], Pb = [], Cb = [];
    const lamp = (x, z, w, big) => { if (Math.abs(x) < 95 && z > -260 && z < 70) return; const k = rr(), c = k < 0.75 ? [1.0 * w, 0.6 * w, 0.26 * w] : k < 0.92 ? [0.95 * w, 0.85 * w, 0.62 * w] : [0.7 * w, 0.8 * w, 1.0 * w]; (big ? Pb : P).push(x, PLAIN - 0.2, z); (big ? Cb : Cc).push(...c); };
    for (const t of towns) for (let i = 0; i < t[3]; i++) { const a = rr() * 6.283, d = Math.pow(rr(), 1.5) * t[2], big = rr() < 0.05; lamp(t[0] + Math.sin(a) * d, t[1] + Math.cos(a) * d * 0.8, (0.32 + rr() * 0.4) * (big ? 0.75 : 1), big); }
    for (let i = 0; i < 26; i++) { // roads: a lamp every so often between two towns
      const A = towns[Math.floor(rr() * towns.length)], Bt = towns[Math.floor(rr() * towns.length)], n = Math.floor(Math.hypot(A[0] - Bt[0], A[1] - Bt[1]) / 26);
      for (let k = 0; k < n; k++) { const u = k / n; lamp(lerp(A[0], Bt[0], u) + (rr() - 0.5) * 6, lerp(A[1], Bt[1], u) + (rr() - 0.5) * 6, 0.4 + rr() * 0.4, false); }
    }
    for (const [p, c, size] of [[P, Cc, 2.0], [Pb, Cb, 2.8]]) {
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.add(new THREE.Points(sg, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    }
    // a few low hills far out on the plain, barely darker than the sky behind them
    const mat = new THREE.MeshBasicMaterial({ color: 0x08090f, fog: false }), ico = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 16; i++) { const a = rr() * 6.283, d = 900 + rr() * 300, h = 12 + rr() * 30; const m = new THREE.Mesh(ico, mat); m.position.set(Math.sin(a) * d, PLAIN - h * 0.5, Math.cos(a) * d - 100); m.scale.set(h * (3 + rr() * 3), h, h * 2.5); g.add(m); }
    this._palace(g);
    this.scene.add(g); this.backdrop = g;
  }
  // Mysuru's palace out on the plain, lit for Dasara: a dark mass drawn in rows of lamps. It stands at the near edge of
  // the city and faces the hill, so it is in sight from the foot (look back, to the right), from every landing and
  // from the summit.
  // Local frame: x along the front, z toward the hill, metres before the scale.
  _palace(g) {
    const S = 1.5, X = -180, Z = 480, STONE = 0x3a2a1c, PINK = 0x4a2a2c, GOLD = 0x7a5c22, o = 0.4; // o: how far the lamps stand off the stone
    const parts = [], P = [], C = [], rr = rng(23), c = new THREE.Color();
    const add = (geo, hex) => { c.set(hex); const n = geo.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(geo); };
    const box = (w, h, d, x, y, z) => add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), STONE);
    const drum = (r, h, x, y, z) => add(new THREE.CylinderGeometry(r, r, h, 8).translate(x, y + h / 2, z), STONE);
    const lamp = (x, y, z, w = 1) => { const k = (0.5 + rr() * 0.3) * w; P.push(x, y, z); C.push(k, 0.66 * k, 0.26 * k); };
    const line = (x0, y0, z0, x1, y1, z1, step = 1.2) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / step)); for (let i = 0; i <= n; i++) { const u = i / n; lamp(lerp(x0, x1, u), lerp(y0, y1, u), lerp(z0, z1, u)); } };
    const arch = (x, y, z, w, h) => { // two jambs and a round head
      const r = w / 2, hj = h - r, n = Math.max(4, Math.round(Math.PI * r));
      line(x - r, y, z, x - r, y + hj, z); line(x + r, y, z, x + r, y + hj, z);
      for (let i = 1; i < n; i++) { const a = (i / n) * Math.PI; lamp(x - Math.cos(a) * r, y + hj + Math.sin(a) * r, z); }
    };
    const ring = (x, y, z, r, n) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; lamp(x + Math.sin(a) * r, y, z + Math.cos(a) * r); } };
    const dome = (r, x, y, z, hex = PINK, w = 1) => { // a dome and its finial, a ring of lamps at the foot and eight strings up it
      add(new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.2, 1).translate(x, y, z), hex);
      add(new THREE.ConeGeometry(r * 0.12, r * 0.9, 5).translate(x, y + r * 1.6, z), GOLD);
      ring(x, y, z, r + o, Math.round(r * 5));
      for (let m = 0; m < 8; m++) for (let i = 1; i <= 4; i++) { const a = (m / 8) * Math.PI * 2, t = (i / 5) * Math.PI / 2, q = Math.cos(t) * (r + o); lamp(x + Math.sin(a) * q, y + Math.sin(t) * (r + o) * 1.2, z + Math.cos(a) * q, w); }
      lamp(x, y + r * 2.1, z, 1.6 * w);
    };
    const tower = (x, z, r, h, floors) => { // eight-sided, a string of lamps up each corner and round each floor
      drum(r, h, x, 0, z); dome(r * 1.06, x, h, z);
      for (const y of floors) ring(x, y, z, r + o, Math.round(r * 4));
      for (let m = 0; m < 8; m++) { const a = (m / 8) * Math.PI * 2, tx = x + Math.sin(a) * (r + o), tz = z + Math.cos(a) * (r + o); line(tx, 0.5, tz, tx, h, tz, 1.6); }
    };
    const zf = 13 + o, zp = 19 + o, zt = 13 + o; // the fronts of the wings, the portico and the great tower
    box(75, 17, 26, 0, 0, 0); box(24, 20, 8, 0, 0, 15); box(10, 13, 10, 0, 20, 8);
    for (const sx of [-1, 1]) {
      for (const y of [6, 11.5, 17]) { line(sx * 12, y, zf, sx * 37.5, y, zf); line(sx * (37.5 + o), y, -13, sx * (37.5 + o), y, 13); }
      for (const cx of [21, 25.6, 30.2]) { arch(sx * cx, 0.6, zf, 3.6, 4.8); arch(sx * cx, 6.6, zf, 3.2, 4.3); arch(sx * cx, 12.1, zf, 3.2, 4.3); }
      tower(sx * 37.5, 10, 4.6, 23, [6, 11.5, 17, 23]); tower(sx * 14.5, 16, 3.2, 25, [7, 13.5, 20, 25]);
      for (const [x, y, z] of [[26, 17, 9], [7, 20, 14]]) { drum(1.6, 2.6, sx * x, y, z); dome(1.9, sx * x, y + 2.6, z); }
      // the portico: its edge, a lesser arch beside the great one on two floors, the tower's corner above
      line(sx * 12, 0.5, zp, sx * 12, 20, zp); line(sx * 3.9, 7, zp, sx * 12, 7, zp);
      arch(sx * 7.9, 0.6, zp, 4, 6); arch(sx * 7.9, 7.6, zp, 4, 5.3); arch(sx * 7.9, 14.1, zp, 3.6, 5);
      line(sx * 5, 20, zt, sx * 5, 33, zt); for (const y of [26.5, 33]) line(sx * (5 + o), y, 3, sx * (5 + o), y, 13);
    }
    for (const y of [13.5, 20]) line(-12, y, zp, 12, y, zp);
    arch(0, 0.6, zp, 7.5, 12.2); arch(0, 14.1, zp, 3.6, 5);
    for (const y of [26.5, 33]) line(-5, y, zt, 5, y, zt);
    arch(0, 20.8, zt, 4, 5); arch(0, 27.2, zt, 4, 5);
    drum(4.2, 3, 0, 33, 8); ring(0, 34.5, 8, 4.2 + o, 18); dome(4.6, 0, 36, 8, GOLD, 1.3); // the gilded dome over it all
    line(-46, 0.4, 40, 46, 0.4, 40, 3); // the fort wall before it
    const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const lamps = new THREE.Points(pg, new THREE.PointsMaterial({ size: 2.0, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pal = new THREE.Group(); pal.add(body, lamps);
    pal.position.set(X, PLAIN - 0.3, Z); pal.rotation.y = Math.atan2(-X, -60 - Z); pal.scale.setScalar(S); g.add(pal);
  }
  _sky(renderer) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {},
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=d.y;
          vec3 col=mix(vec3(0.03,0.035,0.075),vec3(0.008,0.012,0.04),smoothstep(0.0,0.5,y));
          col=mix(col,vec3(0.003,0.005,0.016),smoothstep(0.45,1.0,y));
          col+=vec3(0.3,0.15,0.06)*pow(1.0-abs(y),14.0)*0.4;                      // the lamps of the plain warm the haze at the horizon
          // the river of heaven: a band of light across the sky, dark lanes in it
          vec3 ax=normalize(vec3(0.35,0.25,-0.9)); float b=dot(d,ax), band=exp(-b*b*12.0);
          vec2 q=vec2(atan(d.x,d.z)*3.0, d.y*6.0+b*4.0);
          float m=fb(q*1.6)*0.8+fb(q*5.0)*0.35, lane=smoothstep(0.45,0.7,fb(q*2.2+3.0));
          col+=vec3(0.15,0.15,0.21)*band*m*m*1.4*(1.0-lane*0.8)*smoothstep(-0.05,0.25,y);
          col=mix(col,vec3(0.012,0.012,0.022),1.0-smoothstep(-0.2,0.0,y));
          gl_FragColor=vec4(col,1.0); }`,
    });
    this.skyMat = mat;
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    const rr = rng(71), ax = new V3(0.35, 0.25, -0.9).normalize();
    for (const [N, size, pw] of [[6500, 1.5, 3.6], [900, 2.4, 2.4], [70, 3.6, 1.2]]) { // more stars than any night so far: no moon, no cloud, no fire to dim them
      const pos = new Float32Array(N * 3), col = new Float32Array(N * 3); let k = 0;
      for (let i = 0; i < N * 3 && k < N; i++) {
        const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.98 + 0.02, s = Math.sqrt(1 - y * y), d = new V3(Math.cos(a) * s, y, Math.sin(a) * s);
        const inBand = Math.exp(-(d.dot(ax) ** 2) * 14); if (rr() > 0.35 + inBand * 0.65) continue; // thick along the band
        const b = Math.pow(rr(), pw) * 1.6 + 0.1, tint = rr();
        pos.set([d.x * 470, d.y * 470, d.z * 470], k * 3); col.set(tint < 0.2 ? [b, b * 0.85, b * 0.7] : tint < 0.4 ? [b * 0.8, b * 0.9, b * 1.2] : [b, b, b], k * 3); k++;
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, k * 3), 3)); sg.setAttribute('color', new THREE.BufferAttribute(col.slice(0, k * 3), 3));
      sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    }
    { // now and then a star falls
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([1.5, 1.4, 1.2, 0, 0, 0], 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      line.visible = false; sky.add(line); this.meteor = { line, t: 2.5, on: false, a: new V3(), v: new V3() };
    }
    sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
    this.scene.add(sky);
    try {
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pm.fromScene(es, 0.04).texture; this.scene.environmentIntensity = 1.2; pm.dispose();
    } catch (e) { console.warn('env map failed', e); }
  }
  _lights() {
    super._lights();
    this.hemi.color.set(0x767ea6); this.hemi.groundColor.set(0x3e2e24);
    this.moon.color.set(0xb4bcdc); // starlight and a moon below the hills: cool and soft
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x141216), d: 0.012, hemi: 2.6, moon: 5.0, vol: 0.006 },
      { fog: new THREE.Color(0x111116), d: 0.0085, hemi: 2.5, moon: 5.3, vol: 0.004 },
      { fog: new THREE.Color(0x101016), d: 0.007, hemi: 2.3, moon: 5.4, vol: 0.0035 },
      { fog: new THREE.Color(0x0e0e15), d: 0.0045, hemi: 2.0, moon: 5.2, vol: 0.003 },
    ];
  }
  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    this.farPlain.material.uniforms.uCam.value.copy(camera.position);
    const m = this.meteor; m.t -= dt;
    if (!m.on && m.t <= 0) { // a start high in the sky, a short fall across it
      m.on = true; m.k = 0; const az = Math.random() * 6.283, el = 0.45 + Math.random() * 0.6;
      m.a.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
      m.v.set(-Math.sin(az), -0.35 - Math.random() * 0.3, Math.cos(az)).multiplyScalar(Math.random() < 0.5 ? 1 : -1); m.v.y = -Math.abs(m.v.y); m.v.normalize().multiplyScalar(0.22 + Math.random() * 0.15);
    }
    if (m.on) {
      m.k += dt / 0.7; const p = m.line.geometry.attributes.position, c = m.line.geometry.attributes.color, f = Math.sin(Math.min(1, m.k) * Math.PI);
      const hx = m.a.x + m.v.x * m.k, hy = m.a.y + m.v.y * m.k, hz = m.a.z + m.v.z * m.k, L = 0.35 * Math.min(1, m.k * 3);
      p.setXYZ(0, hx * 450, hy * 450, hz * 450); p.setXYZ(1, (hx - m.v.x * L) * 450, (hy - m.v.y * L) * 450, (hz - m.v.z * L) * 450); p.needsUpdate = true;
      c.setXYZ(0, 1.5 * f, 1.4 * f, 1.2 * f); c.needsUpdate = true; m.line.visible = true;
      if (m.k >= 1) { m.on = false; m.line.visible = false; m.t = 5 + Math.random() * 12; }
    }
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (zn < 2 && R() < dt * 3) { // a few fireflies in the scrub
      const a = R() * 6.28, d = 3 + R() * 14, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: this.terrain(x, z) + 0.3 + R() * 1.8, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.07, s1: 0.05, r: 1.1, g: 1.2, b: 0.35, a: 0.9 });
    }
    if (R() < dt * (zn === 3 ? 10 : 4)) { // wind off the plain: chaff and dust
      const x = focus.x - 14 - R() * 6, z = focus.z + (R() - 0.5) * 28;
      fx.alpha.spawn({ x, y: focus.y + 0.2 + R() * 3, z, vx: 4 + R() * 3, vy: (R() - 0.5) * 0.5, vz: (R() - 0.5) * 1.2, life: 5, s0: 0.05, s1: 0.05, r: 0.6, g: 0.52, b: 0.36, a: 0.5 });
    }
  }
}

// Granite: a pale ground speckled with pink feldspar, glassy quartz and black mica.
function graniteTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), img = x.createImageData(S, S), r = rng(5);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = (py * S + px) * 4, n = fbm(px * 0.02, py * 0.02, 4), v = 178 + n * 50 + (r() - 0.5) * 22;
    img.data[i] = v; img.data[i + 1] = v * 0.97; img.data[i + 2] = v * 0.95; img.data[i + 3] = 255;
  }
  const put = (px, py, col, k) => { const i = ((((py % S) + S) % S) * S + (((px % S) + S) % S)) * 4; for (let j = 0; j < 3; j++) img.data[i + j] = img.data[i + j] * (1 - k) + col[j] * k; };
  for (let n = 0; n < 26000; n++) { // grains: pink feldspar, glassy quartz, black mica; small, a little soft at the edge
    const px = Math.floor(r() * S), py = Math.floor(r() * S), q = r();
    const col = q < 0.38 ? [208, 168, 156] : q < 0.62 ? [226, 223, 218] : q < 0.86 ? [92, 86, 88] : [150, 140, 140];
    put(px, py, col, 0.85); if (r() < 0.6) put(px + 1, py, col, 0.5); if (r() < 0.6) put(px, py + 1, col, 0.5); if (q > 0.62 && q < 0.86 && r() < 0.3) put(px + 1, py + 1, col, 0.6);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
