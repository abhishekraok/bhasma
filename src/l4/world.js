// Level 4, Kodachadri: the last of the shola → the grass ridge → the saddle with the iron pillar → the crown.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function. The way climbs a
// spine of the peak toward -z; off it the ground falls away on both sides into a sea of cloud, and wherever you
// cannot go there is something standing at the edge: laterite, thorn, a cairn, a standing stone.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { moonTexture } from '../tex.js';
import { rng, fbm, noise2, lerp, sat, smooth, damp } from '../util.js';

const V3 = THREE.Vector3;
export const ARENA4 = { x: 0, z: -154, r: 14.5, y: 17 };
export const MOON4 = new V3(-0.27, 0.49, -0.83).normalize(); // ahead and a little left: over the crown as you climb
export const CLOUD_Y = -9;
const HOR = new THREE.Color(0.07, 0.085, 0.13); // the sky at the horizon, where the cloud sea goes into it
// the height of the way down the level (z falling), and the line it runs along (for the forest's slopes and the trodden earth)
const PROF = [[40, 0], [0, 0], [-10, 0.8], [-21, 1.8], [-30, 3.0], [-39, 4.2], [-44, 4.6], [-50, 5.0], [-54, 5.4], [-59, 6.6], [-65, 8.2], [-68.5, 9.6], [-75.5, 9.6], [-83, 11.2], [-90, 12.6], [-96, 13.8], [-102, 14.7], [-104.5, 15], [-122, 15], [-127.5, 16.2], [-134.5, 16.2], [-139.5, 17], [-220, 17]];
const CX = [[40, 0], [0, 0], [-10, -3], [-21, -2.5], [-30, 1.5], [-40, 1], [-220, 1]];
const TRAIL = [[0, 7.5], [0, -0.5], [-3, -10], [-2.5, -21], [1.5, -30], [1, -39], [1.5, -47], [1, -53.5], [-1.5, -59], [-1, -65], [1, -69], [0.8, -75.5], [2.6, -83], [0.4, -90], [-2, -96], [-1.6, -104], [0, -112], [0.4, -126], [0.6, -131.5], [0, -140]];
const along = (T, z, ease) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], ease ? smooth(u) : u); }
  return T[T.length - 1][1];
};
const segD = (x, z, P) => {
  let best = 1e9;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1], t = sat(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
};

// colours of the peak
const LAT = 0x6e3f2d, LAT2 = 0x603526, LATD = 0x43271b, GRAN = 0x5e6066, GRAND = 0x46474d, LICHEN = 0x8d9480, SHOLA = 0x28422c, SHOLA2 = 0x324a2c, BARK = 0x3a2f28, THORN = 0x2b2c1a, IRON = 0x2c2420, IRON2 = 0x4a3528, SAFF = 0xc0621c, RED = 0x7a1e1c;

export class Level4 extends Level {
  _init() {
    this.arena = ARENA4;
    this.KNOBS = [{ x: 8.7, z: -43.2, r: 1.7, h: 1.6 }, { x: -6.0, z: -101.6, r: 1.6, h: 1.5 }]; // the archers' outcrops
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6.5, pad: 3 },                                                            // 0 the clearing at the top of the forest
      { t: 'p', pts: [[0, -0.5], [-3, -10], [-2.5, -21], [1.5, -30], [1, -39]], w: 2.4, pad: 3 },        // 1 the trail through the shola
      { t: 'p', pts: [[-2.8, -16.5], [-8.6, -18.8]], w: 1.4, pad: 2 },                                   // 2 a way in under the trees
      { t: 'c', x: -10.4, z: -19.4, r: 2.6, pad: 1.5 },                                                   // 3 the hollow
      { t: 'c', x: 1.5, z: -47, r: 7.6, pad: 3 },                                                         // 4 the meadow
      { t: 'c', x: 8.7, z: -43.2, r: 1.7, pad: 1.5 },                                                     // 5 an outcrop
      { t: 'p', pts: [[1, -53.5], [-1.5, -59], [-1, -65], [1, -69]], w: 2.0, pad: 6 },                   // 6 the spine
      { t: 'c', x: 0.8, z: -72.2, r: 4.0, pad: 3 },                                                       // 7 the hollow of the second fire
      { t: 'p', pts: [[0.8, -75.5], [2.6, -83], [0.4, -90], [-2, -96], [-1.6, -104]], w: 2.0, pad: 6 },  // 8 the spine again
      { t: 'c', x: -4.4, z: -102.4, r: 3.0, pad: 2 },                                                     // 9 a shelf of rock at the top of it
      { t: 'c', x: 0, z: -112, r: 8.8, pad: 3 },                                                          // 10 the saddle
      { t: 'c', x: 9.6, z: -114.2, r: 2.4, pad: 1.5 },                                                    // 11 the guardroom
      { t: 'p', pts: [[0, -119.5], [0.4, -126], [0.6, -131.5], [0, -142]], w: 2.3, pad: 3 },              // 12 up to the crown
      { t: 'c', x: 0.6, z: -131.2, r: 3.4, pad: 2 },                                                      // 13 the last ledge
      { t: 'c', x: ARENA4.x, z: ARENA4.z, r: ARENA4.r, pad: 2.5 },                                        // 14 the crown
    ];
    this.gate = { on: false, x0: -2.9, x1: 2.9, z0: -138.9, z1: -138.1, top: 99, dyn: true };
    this.veilK = 0; this.cloudWant = 0;
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z, true); }
  cx(z) { return along(CX, z, false); }
  knobs(x, z) { let y = 0; for (const k of this.KNOBS) { const d = Math.hypot(x - k.x, z - k.z); if (d < k.r + 1.4) y = Math.max(y, k.h * smooth(sat((k.r + 0.4 - d) / 1.4))); } return y; }
  terrain(x, z) {
    const sd = this.walkSd(x, z), e = Math.max(0, sd - 0.5), n = fbm(x * 0.05 + 5.3, z * 0.05 + 2.1, 4), n2 = noise2(x * 0.37, z * 0.37) - 0.5;
    // in the shola the mountain rises to the east and falls to the west; up on the ridge it falls away on both sides
    const out = smooth(sat((sd - 0.4) / 7)), cx = this.cx(z);
    const east = smooth(sat((x - cx - 3) / 22)), west = smooth(sat((cx - x - 3) / 26));
    const slope = out * (east * 8 - west * 15 + (n - 0.5) * 5);
    const crown = smooth(sat((-136 - z) / 6)), drop = Math.min(e, 4) * (1 + crown * 0.6) + Math.max(0, e - 4) * 1.3 + smooth(sat(e / 10)) * 6 + (n - 0.5) * 5 * smooth(sat(e / 6));
    const k = smooth(sat((-30 - z) / 14));
    let y = this.prof(z) + lerp(slope, -drop, k) + n2 * (0.06 + 0.3 * smooth(sat(sd / 1.3)));
    y -= smooth(sat((sd - 24) / 22)) * 42; // and everything far out goes down under the cloud
    return y + this.knobs(x, z);
  }
  height(x, z) { return this.terrain(x, z); }
  zone(z) { return z > -42 ? 0 : z > -104 ? 1 : z > -139.6 ? 2 : 3; }
  wet() { return false; }
  surface() { return 0; }
  ambience(zn) { return [0, 1, 1, 3][zn]; }
  trailD(x, z) { return segD(x, z, TRAIL); }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261205), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, addFire, log, dhuni } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z);
    const AX = ARENA4.x, AZ = ARENA4.z;
    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const strandG = new THREE.CylinderGeometry(0.014, 0.004, 1, 3), frondG = new THREE.ConeGeometry(0.2, 1, 4), frustG = new THREE.CylinderGeometry(0.62, 1, 1, 4, 1, false, Math.PI / 4);
    // a pole of any length leaning `ln` radians toward the compass direction a, standing on (bx, by, bz)
    const stalk = (key, col, bx, by, bz, rt, rb, h, a, ln, seg = 5) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, by + Math.cos(ln) * h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), col);
    const tip = (bx, by, bz, h, a, ln) => [bx + Math.cos(a) * Math.sin(ln) * h, by + Math.cos(ln) * h, bz + Math.sin(a) * Math.sin(ln) * h];
    // a shola tree: a short crooked bole that splits into two or three limbs, each under a flat cushion of dark leaf, lichen hanging below
    const sholaTree = (x, z, s = 1, bent = 0) => {
      const y = T(x, z) - 0.25, a0 = bent ? 0 : r() * 6.283, lean = bent ? 0.35 + r() * 0.2 : 0.06 + r() * 0.2, h0 = (1.3 + r() * 1.1) * s;
      stalk('bark', BARK, x, y, z, 0.12 * s, 0.2 * s, h0 + 0.3, a0, lean * 0.5, 6);
      const [tx, ty, tz] = tip(x, y, z, h0, a0, lean * 0.5), nb = 2 + Math.floor(r() * 2);
      for (let i = 0; i < nb; i++) {
        const a = bent ? (r() - 0.5) * 1.6 : a0 + (i - (nb - 1) / 2) * 1.5 + (r() - 0.5) * 0.6, ln = bent ? 0.9 + r() * 0.35 : 0.42 + r() * 0.4, l = (1.4 + r() * 1.4) * s;
        stalk('bark', BARK, tx, ty - 0.12, tz, 0.05 * s, 0.1 * s, l, a, ln, 5);
        const [ex, ey, ez] = tip(tx, ty - 0.12, tz, l, a, ln), cs = s * (0.85 + r() * 0.3), ox = bent ? 0.45 * s : 0;
        blob('leaf', SHOLA, ex + ox, ey + 0.32 * cs, ez, 0.85 * cs, 0.62, 1, 1.1, 1, r() * 6); // a domed cushion of small hard leaves,
        for (let k = 0; k < 5; k++) { const b = (k / 5) * 6.283 + r() * 0.8, d = (0.55 + r() * 0.35) * cs; blob('leaf', k % 2 ? SHOLA2 : 0x283c26, ex + ox + Math.cos(b) * d * (bent ? 1.5 : 1), ey + 0.05 + r() * 0.25 * cs, ez + Math.sin(b) * d, (0.45 + r() * 0.3) * cs, 0.68, 1, 1, 1, r() * 6); } // lumped round its rim
        for (let k = 0; k < 4; k++) { const len = 0.35 + r() * 0.8; B.add('leaf', strandG, M4(ex + (r() - 0.5) * 0.9 * s + (bent ? 0.5 : 0), ey - len / 2 + 0.12, ez + (r() - 0.5) * 0.9 * s, 0, 1, len, 1), LICHEN, 0.25); }
      }
      if (this.walkSd(x, z) < 3) circle(x, z, 0.2 * s + 0.08, y + h0);
    };
    const thorn = (x, z, s = 1) => { // a thorn bush: a dark knot with spines sticking out of it
      const y = T(x, z);
      blob('leaf', r() < 0.5 ? THORN : 0x34331f, x, y + 0.22 * s, z, 0.4 * s, 0.7, 0, 1.2, 1, r() * 6);
      for (let i = 0; i < 8; i++) stalk('bark', 0x3e3626, x + (r() - 0.5) * 0.3 * s, y + 0.1, z + (r() - 0.5) * 0.3 * s, 0.005, 0.018, (0.5 + r() * 0.45) * s, r() * 6.283, 0.45 + r() * 0.8, 3);
    };
    const shrub = (x, z, s = 1) => { const y = T(x, z); for (let k = 0; k < 2; k++) blob('leaf', k ? SHOLA2 : 0x283a26, x + (r() - 0.5) * 0.5, y + (0.3 + k * 0.35) * s, z + (r() - 0.5) * 0.5, (0.45 + r() * 0.25) * s, 0.75, 1, 1, 1, r() * 6); };
    const fern = (x, z, s = 1) => {
      const y = T(x, z) - 0.05, nf = 6 + Math.floor(r() * 4);
      for (let i = 0; i < nf; i++) { const a = (i / nf) * 6.283 + r() * 0.5, droop = 0.75 + r() * 0.6, len = (0.7 + r() * 0.5) * s; B.add('leaf', frondG, M4(x + Math.sin(a) * Math.sin(droop) * len / 2, y + Math.cos(droop) * len / 2, z + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.3 * s, len, 0.25, droop, 0), i % 2 ? 0x24402a : 0x2c4a2c, 0.2); }
    };
    const rock = (x, z, s, col = null, y = null, collide = true) => { y ??= T(x, z); blob('stone', col ?? (r() < 0.55 ? LAT2 : r() < 0.5 ? LATD : GRAND), x, y + s * 0.18, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.8 + r() * 0.4, r() * 6); if (collide && s > 0.45 && this.walkSd(x, z) < s + 1) circle(x, z, s * 0.85, y + s * 0.8); };
    const cairn = (x, z, s = 1) => { let y = T(x, z) - 0.05; for (let i = 0; i < 5; i++) { const rr = (0.34 - i * 0.055) * s, hh = rr * 0.55; blob('stone', i % 2 ? GRAN : LAT2, x + (r() - 0.5) * 0.04, y + hh, z + (r() - 0.5) * 0.04, rr, 0.55, 0, 1, 1, r() * 6); y += hh * 1.8; } circle(x, z, 0.36 * s, y); };
    const tor = (x, z, h, w = 1.6, col = LAT2) => { // a pile of weathered laterite standing off the ridge, block on block
      const y = T(x, z) - 0.5; let yy = y, px = x, pz = z;
      while (yy < y + h) {
        const ww = w * (0.75 + r() * 0.4) * (1 - 0.35 * (yy - y) / h), hh = ww * (0.55 + r() * 0.35);
        blob('stone', r() < 0.5 ? col : LATD, px, yy + hh * 0.5, pz, ww * 0.5, hh / ww, 0, 1, 0.65 + r() * 0.35, r() * 6);
        yy += hh * 0.82; px += (r() - 0.5) * 0.3 * w; pz += (r() - 0.5) * 0.3 * w;
      }
      if (this.walkSd(x, z) < w + 1.5) circle(x, z, w * 0.55, yy);
    };
    const torch = (x, z, lit = true, o = {}) => { // a pole with an iron cup of burning rag
      const y = o.y ?? T(x, z) - 0.15, h = o.h ?? 2.2;
      cyl('bark', 0x3a2c20, x, y, z, 0.035, 0.05, h, 5); cyl('metal', 0x3a3028, x, y + h - 0.12, z, 0.14, 0.06, 0.24, 6);
      if (o.collide !== false) circle(x, z, 0.16, y + h + 0.3);
      return addFire(x, y + h + 0.16, z, 0.5, Object.assign({ on: lit, intensity: 22, dist: 15 }, o));
    };
    const menhir = (x, z, h, w = 0.95, ry = 0, lean = 0, col = null) => { // a standing stone, a little tapered
      const y = T(x, z) - 0.5;
      B.add('bark', frustG, M4(x, y + (h + 0.5) / 2, z, ry, w / 1.414, h + 0.5, w * 0.48 / 1.414, lean, lean * 0.4), col ?? (r() < 0.5 ? GRAN : GRAND), 0.14); // rough stone, not dressed: the grain, not the blocks
      circle(x, z, w * 0.5, y + h);
    };
    const pot = (x, y, z, s = 1, col = 0x6a4634, key = 'stone') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    const ruin = (x0, z0, x1, z1, h, seed) => { // a wall of laterite blocks, broken along its top; axis-aligned
      const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0), n = Math.max(1, Math.round(len / 0.62)), bl = len / n;
      let top = 0;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, cx = lerp(x0, x1, u), cz = lerp(z0, z1, u), hh = h * (0.3 + 0.7 * noise2(i * 0.55 + seed, seed * 1.7)), rows = Math.max(1, Math.round(hh / 0.32)), y0 = T(cx, cz) - 0.12;
        for (let k = 0; k < rows; k++) { const off = (k % 2) * 0.1 - 0.05; box('stone', (i + k) % 3 ? LAT : LATD, cx + (ax ? off : 0), y0 + k * 0.32, cz + (ax ? 0 : off), ax ? bl - 0.05 : 0.48, 0.32, ax ? 0.48 : bl - 0.05, (r() - 0.5) * 0.04); }
        top = Math.max(top, y0 + rows * 0.32);
      }
      wall(Math.min(x0, x1) - (ax ? 0 : 0.26), Math.max(x0, x1) + (ax ? 0 : 0.26), Math.min(z0, z1) - (ax ? 0.26 : 0), Math.max(z0, z1) + (ax ? 0.26 : 0), top);
    };

    // ================= A. The top of the forest =================
    dhuni(0, null, 2.6, 'shola', 'Homa of the Shola');
    torch(-3.9, 6.4);
    for (const [x, z, ry] of [[-4.9, 9.4, 0.5], [5.2, -1.2, -0.4]]) { const y = T(x, z); cyl('bark', BARK, x, y - 0.2, z, 0.035, 0.05, 4.2, 5); this._flag(x, y + 3.0, z, ry, 1.5, 0.8, SAFF); circle(x, z, 0.15, y + 4); }
    const view = (x, z) => x > 2.5 && x < 18 && z > -3 && z < 16; // kept open: the title screen's camera stands here, looking west over the cloud
    for (const [x, z, s] of [[-7.4, 11.2, 1.15], [-8.8, 3.2, 0.9], [7.6, -4.6, 1.1], [-7.2, -3.8, 1.0], [-5.2, 13.6, 0.9]]) sholaTree(x, z, s);
    rock(-6.8, 7.4, 0.8, GRAND); rock(6.9, 1.6, 0.6); rock(-3.4, 11.9, 0.5);

    // ================= B. The trail through the shola =================
    torch(-4.9, -6.4); torch(1.0, -17.6); torch(4.0, -29.6); torch(-1.8, -36.0);
    { // the hollow: an old tree over a mossed shelf, and what was left there
      sholaTree(-12.6, -21.6, 1.5); rock(-12.8, -17.6, 0.9, LATD); rock(-8.8, -21.6, 0.6, LATD);
      const x = -10.9, z = -20.2, y = T(x, z);
      box('stone', GRAND, x - 0.6, y - 0.2, z - 0.9, 0.5, 1.25, 0.18, 0.4); this._diya(x - 0.3, y + 0.06, z - 0.6, true, true);
      this._pickup(-11.0, T(-11.0, -19.6), -19.6, 'bead');
    }

    // ================= C. The meadow =================
    torch(-4.4, -41.8);
    { const k = this.KNOBS[0]; tor(k.x + 2.0, k.z - 0.6, 3.4, 1.8); tor(k.x + 0.9, k.z + 2.1, 2.2, 1.2, LATD); rock(k.x - 1.4, k.z - 2.0, 0.6); }
    rock(-5.6, -50.5, 0.9); rock(7.6, -51.8, 0.7); cairn(-4.8, -44.4);

    // ================= D. The spine =================
    tor(-5.6, -61.5, 4.6, 2.0); tor(5.0, -57.0, 3.0, 1.6, LATD); tor(4.8, -66.6, 3.8, 1.8);
    cairn(1.8, -61.6, 0.9); cairn(-2.8, -66.0, 0.8);

    // ================= E. The hollow of the second fire =================
    dhuni(1.4, null, -72.4, 'ridge', 'Homa of the Ridge');
    torch(-2.6, -70.2); torch(4.2, -75.4);
    sholaTree(-3.6, -75.0, 0.9, 1); sholaTree(-4.2, -69.0, 0.75, 1);
    for (const [x, z, s] of [[-4.6, -72.6, 1.1], [-5.0, -74.2, 0.8], [5.2, -70.2, 0.9]]) rock(x, z, s, LATD);

    // ================= F. The spine again, the archer's shelf =================
    tor(6.6, -86.0, 5.4, 2.2); tor(-5.2, -90.4, 3.6, 1.7, LATD); tor(5.2, -95.6, 2.8, 1.5);
    cairn(-1.6, -86.6, 1.0); cairn(2.4, -97.6, 0.85);
    { const k = this.KNOBS[1]; tor(k.x - 1.9, k.z - 0.8, 3.0, 1.6); rock(k.x - 0.4, k.z + 1.9, 0.7); rock(k.x + 0.6, k.z - 1.7, 0.6); }

    // ================= G. The saddle: the watch-post and the iron pillar =================
    { // what is left of the watch-post: a tower's foot, broken walls, the guardroom (where the kamandalu was left)
      const tx = 6.4, tz = -106.6, ty = T(tx, tz);
      for (let k = 0; k < 7; k++) { // the walls of the tower's foot, broken down on the side that took the wind
        const w = 3.2; let i = 0;
        for (const [dx, dz, ww, dd] of [[0, -w / 2 + 0.24, w, 0.48], [0, w / 2 - 0.24, w, 0.48], [-w / 2 + 0.24, 0, 0.48, w - 0.96], [w / 2 - 0.24, 0, 0.48, w - 0.96]]) {
          i++; if ((i === 3 && k > 2) || (i === 1 && k > 4) || (k > 5 && r() < 0.5)) continue;
          box('stone', r() < 0.45 ? LATD : r() < 0.5 ? LAT2 : LAT, tx + dx, ty - 0.15 + k * 0.32, tz + dz, ww, 0.32, dd, 0, 0, 0, 0.18);
        }
      }
      box('stone', LATD, tx, ty - 0.15, tz, 2.3, 1.4, 2.3); wall(tx - 1.6, tx + 1.6, tz - 1.6, tz + 1.6, ty + 2.1);
      for (let i = 0; i < 6; i++) { const a = 2.4 + r() * 1.6, d = 2.0 + r() * 1.4, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d; box('stone', r() < 0.5 ? LATD : LAT, x, T(x, z) - 0.1, z, 0.6, 0.32, 0.45, r() * 3, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3); } // blocks fallen out of it
      log('bark', 0x3a2a1c, tx - 2.6, ty + 0.2, tz - 0.4, 0.12, 0.13, 3.6, 6, 0.9, 0.06); // a fallen beam
      ruin(12.4, -111.4, 12.4, -117.0, 1.7, 3); ruin(8.4, -111.4, 12.4, -111.4, 1.4, 5); ruin(8.2, -117.0, 12.4, -117.0, 1.5, 7);
      const y = T(10.6, -114.4); box('stone', LATD, 10.9, y - 0.1, -114.4, 0.9, 0.4, 0.9); pot(11.6, y, -115.9, 0.7); pot(11.7, y, -113.0, 0.55);
      this._pickup(10.9, y + 0.3, -114.4, 'soma');
      for (const [x, z] of [[4.4, -117.6], [7.0, -119.2], [-6.2, -106.2]]) { const yy = T(x, z); box('stone', LAT, x, yy - 0.08, z, 0.6, 0.32, 0.45, r() * 3); }
      torch(3.6, -104.4); torch(4.6, -118.6);
      for (const [x, z, ry, col] of [[8.6, -109.0, 0.4, SAFF], [-3.2, -104.8, 1.0, RED]]) { const yy = T(x, z); cyl('bark', BARK, x, yy - 0.2, z, 0.035, 0.05, 4.6, 5); this._flag(x, yy + 3.4, z, ry, 1.6, 0.75, col); circle(x, z, 0.15, yy + 4.4); }
    }
    { // the iron pillar, at the brink of the saddle with the cloud behind it
      const x = -7.2, z = -114.6, y = T(x, z) - 0.1;
      box('stone', GRAND, x, y - 0.35, z, 2.7, 0.6, 2.7, 0.12); box('stone', GRAN, x, y + 0.25, z, 2.05, 0.3, 2.05, 0.12); box('stone', GRAND, x, y + 0.55, z, 1.45, 0.3, 1.45, 0.12);
      const y0 = y + 0.85, H = 12.5;
      B.add('metal', new THREE.CylinderGeometry(0.26, 0.4, H, 12), M4(x, y0 + H / 2, z), IRON, 0.12);
      for (const [hh, rr] of [[0.1, 0.48], [0.62, 0.45], [1.1, 0.43], [H * 0.55, 0.36], [H * 0.55 + 0.3, 0.355]]) cyl('metal', IRON2, x, y0 + hh, z, rr, rr, 0.16, 12);
      cyl('metal', IRON2, x, y0 + H - 0.1, z, 0.38, 0.28, 0.3, 12);
      B.add('metal', new THREE.SphereGeometry(0.46, 12, 6), M4(x, y0 + H + 0.32, z, 0, 1, 0.55, 1), IRON2); // a ribbed bulb,
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; box('metal', IRON, x + Math.cos(a) * 0.4, y0 + H + 0.1, z + Math.sin(a) * 0.4, 0.07, 0.44, 0.12, -a); }
      cyl('metal', IRON, x, y0 + H + 0.5, z, 0.08, 0.13, 1.1, 6);
      box('metal', IRON, x, y0 + H + 1.5, z, 1.2, 0.12, 0.12, 0.5);                                   // and a fork of three tines
      for (const dx of [-0.54, 0, 0.54]) B.add('metal', new THREE.ConeGeometry(0.075, dx ? 0.9 : 1.35, 5), M4(x + Math.cos(0.5) * dx, y0 + H + 1.6 + (dx ? 0.45 : 0.67), z - Math.sin(0.5) * dx), IRON);
      circle(x, z, 1.45, y0 + H);
      for (const [a, col] of [[0.8, RED], [2.6, SAFF], [4.4, RED]]) { const fx = x + Math.cos(a) * 0.3, fz = z + Math.sin(a) * 0.3; this._flag(fx, y0 + 1.6 + a * 0.12, fz, a + 1.2, 0.5, 0.16, col); } // cloth tied round it
      this._diya(x + 0.55, y + 0.86, z + 0.5, true);
    }

    // ================= H. The last ledge and the gate stones =================
    dhuni(1.6, null, -131.2, 'crown', 'Homa of the Crown');
    torch(-2.6, -128.6);
    menhir(-3.5, -138.4, 6.6, 1.4, 0.08, 0.04, 0x36373c); menhir(3.5, -138.4, 6.0, 1.3, -0.1, -0.05, 0x36373c);

    // ================= I. The crown =================
    const open = (a) => Math.abs(Math.sin(a)) < 0.22 && Math.cos(a) > 0;
    for (let i = 0; i < 19; i++) { // the ring of standing stones: tall, dark, leaning a little out over the drop
      let a = (i / 19) * Math.PI * 2 + 0.17; if (open(a)) continue;
      const cup = Math.round((a - Math.PI / 6) / (Math.PI / 3)) * (Math.PI / 3) + Math.PI / 6; if (Math.abs(a - cup) < 0.16) a = cup + Math.sign(a - cup || 1) * 0.17; // leave the lamp stones room
      const d = 15.7 + r() * 0.5, h = 4.6 + r() * 3.0 + (Math.cos(a) < -0.6 ? 1.2 : 0), x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d;
      if (r() < 0.1) { const y = T(x, z); B.add('bark', frustG, M4(x, y + 0.45, z, a + 1.2, 1.2 / 1.414, h, 0.6 / 1.414, Math.PI / 2 - 0.1, 0), 0x34353a, 0.14); circle(x, z, 0.9, y + 1); } // fallen
      else menhir(x, z, h, 1.1 + r() * 0.5, a + (r() - 0.5) * 0.3, (r() - 0.5) * 0.1, r() < 0.5 ? 0x3c3d42 : 0x303136);
    }
    this.arenaFires = [];
    for (let i = 0; i < 6; i++) { // stone cups between the stones, lit when he stands
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = AX + Math.sin(a) * 15.0, z = AZ + Math.cos(a) * 15.0, y = T(x, z) - 0.2;
      cyl('stone', GRAND, x, y, z, 0.2, 0.28, 1.45, 6); cyl('stone', GRAN, x, y + 1.42, z, 0.36, 0.19, 0.26, 7);
      this.arenaFires.push(addFire(x, y + 1.7, z, 0.6, { on: false, intensity: 40, dist: 24, color: 0xffa060, prio: 1.6 }));
    }
    { // where he sits: a mat of grass, his water pot, the ash of a fire long out
      const x = 0, z = -165.4, y = T(x, z);
      box('cloth', 0x7a6a40, x, y - 0.03, z, 2.0, 0.06, 1.7, 0.08);
      pot(2.5, T(2.5, -166.8), -166.8, 0.55, 0x8a6a3a, 'metal');
      const fx = -2.9, fz = -166.4, fy = T(fx, fz);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; blob('stone', GRAND, fx + Math.cos(a) * 0.62, fy + 0.06, fz + Math.sin(a) * 0.62, 0.16, 0.6, 0); }
      blob('stone', 0x8a8884, fx, fy - 0.04, fz, 0.5, 0.18, 1);
    }
    for (let i = 0; i < 30; i++) { // the crown's bare rock: slabs of it showing through
      const a = r() * 6.283, d = 2 + r() * 9.5, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; if (Math.hypot(x, z + 165.4) < 2.6) continue;
      const y = T(x, z), w = 1.0 + r() * 2.0; blob('bark', r() < 0.4 ? LATD : r() < 0.5 ? 0x313238 : 0x2b2826, x, y - 0.05, z, w * 0.5, 0.16, 0, 1, 0.55 + r() * 0.5, r() * 3); // low and worn, nothing to trip on
    }

    // ================= J. The slopes =================
    // the forest below the clearing and along the trail; on the west it opens on the cloud
    const big = [];
    for (let i = 0; i < 4000 && big.length < 150; i++) {
      const x = -46 + r() * 92, z = -40 + r() * 70, sd = this.walkSd(x, z);
      if (sd < 2.2 || sd > 30 || view(x, z) || T(x, z) < CLOUD_Y + 2) continue;
      if (x < -6 && z > -8 && r() < 0.85) continue; // thin to the west of the clearing: the view over the cloud
      if (z < -30 && r() < smooth(sat((-30 - z) / 8))) continue; // and thinning out where the grass begins
      if (big.some((b) => Math.hypot(b[0] - x, b[1] - z) < 3.6)) continue;
      big.push([x, z]); sholaTree(x, z, 0.75 + r() * 0.6);
    }
    for (let i = 0, n = 0; i < 900 && n < 70; i++) { const x = -34 + r() * 68, z = -40 + r() * 54, sd = this.walkSd(x, z); if (sd < 1.2 || sd > 12 || view(x, z)) continue; if (r() < 0.5) fern(x, z, 0.8 + r() * 0.6); else shrub(x, z, 0.8 + r() * 0.5); n++; }
    // up on the ridge: a few trees bent flat by the wind, thorn, rock everywhere
    for (let i = 0, n = 0; i < 1200 && n < 26; i++) { const x = -26 + r() * 52, z = -140 + r() * 92, sd = this.walkSd(x, z); if (sd < 2.5 || sd > 9 || T(x, z) < CLOUD_Y + 3 || Math.hypot(x - AX, z - AZ) < 19) continue; sholaTree(x, z, 0.55 + r() * 0.4, 1); n++; }
    for (let i = 0, n = 0; i < 2000 && n < 150; i++) { const x = -30 + r() * 60, z = -172 + r() * 130, sd = this.walkSd(x, z); if (sd < 1.4 || sd > 16 || T(x, z) < CLOUD_Y + 1) continue; thorn(x, z, 0.7 + r() * 0.6); n++; }
    for (let i = 0; i < 520; i++) {
      const x = -40 + r() * 80, z = -185 + r() * 210, sd = this.walkSd(x, z); if (sd < 1.3 || T(x, z) < CLOUD_Y - 1) continue;
      const s = 0.35 + r() * (sd > 6 ? 1.8 : 0.9); rock(x, z, s, null, null, false);
    }
    for (let i = 0, n = 0; i < 800 && n < 22; i++) { const x = -34 + r() * 68, z = -175 + r() * 130, sd = this.walkSd(x, z); if (sd < 5 || sd > 22 || T(x, z) < CLOUD_Y + 4 || Math.hypot(x - AX, z - AZ) < 20) continue; tor(x, z, 3 + r() * 5, 1.5 + r() * 1.4, r() < 0.5 ? LAT2 : LATD); n++; }

    // ================= K. The edge of the way =================
    // Wherever the walkable ground stops, something stands there: laterite, thorn, a cairn, in the forest fern and brush.
    const edgeAt = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.25)) return;
      const q = r(), inArena = Math.hypot(x - AX, z - AZ) < ARENA4.r + 2.5, shola = z > -36;
      if (inArena) { if (q < 0.55) rock(x, z, 0.4 + r() * 0.5, r() < 0.5 ? GRAN : GRAND, null, false); else thorn(x, z, 0.9 + r() * 0.4); return; }
      if (shola) { if (q < 0.3) rock(x, z, 0.3 + r() * 0.3, null, null, false); else if (q < 0.75) shrub(x, z, 0.8 + r() * 0.4); else fern(x, z, 0.9 + r() * 0.4); return; }
      if (q < 0.035) { cairn(x, z, 0.75 + r() * 0.3); return; }
      if (q < 0.5) rock(x, z, 0.28 + r() * 0.34, null, null, false); else thorn(x, z, 0.75 + r() * 0.4);
    };
    for (const line of this._outline(-30, 30, -172, 14, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.7 + r() * 0.45; }
        acc += seg;
      }
    }

    this._backdrop();
    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass);
    this._decals(); this._cloudSea(); this._sky(renderer); this._lights();
  }

  _terrainMesh(mats, r) {
    const x0 = -76, x1 = 76, z0 = -206, z1 = 40, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cGrassD = new THREE.Color(0x3a3620), cGrass = new THREE.Color(0x5c5230), cLitter = new THREE.Color(0x2a271b), cMoss = new THREE.Color(0x1e2a1b), cTrail = new THREE.Color(0x5e3724),
      cLat = new THREE.Color(0x66331f), cRock = new THREE.Color(0x45464b), cCrown = new THREE.Color(0x1a1917), cCloud = new THREE.Color(0x46506a), tmp = new THREE.Color(), tmp2 = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      const shola = smooth(sat((cz + 34) / 10)), tr = this.trailD(cx, cz);
      tmp.copy(cGrassD).lerp(cGrass, smooth(sat(n * 1.6 - 0.3)));                                           // the grass floor
      tmp.lerp(tmp2.copy(cLitter).lerp(cMoss, smooth(sat(n * 1.7 - 0.35))), shola);                          // the forest floor
      if (sd < 1) tmp.lerp(cTrail, (1 - smooth(sat((tr - 0.5 + n * 0.9) / 1.3))) * (0.5 + 0.5 * (1 - shola))); // trodden laterite along the way
      if (Math.hypot(cx - ARENA4.x, cz - ARENA4.z) < ARENA4.r + 1.5) { tmp.copy(cCrown).multiplyScalar(0.85 + 0.3 * n); tmp.lerp(cLat, smooth(sat((fbm(cx * 0.09 + 3, cz * 0.09, 3) - 0.52) * 5)) * 0.45); } // dark bare rock, rust where the laterite shows
      tmp.lerp(n > 0.48 ? cLat : cRock, smooth(sat((slope - 0.9) / 0.9)));                                   // bare rock where it is steep
      tmp.lerp(cCloud, smooth(sat((CLOUD_Y + 7 - cy) / 7)) * 0.85);                                        // wet with cloud where it goes into it
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
  }

  // ---------------- grass: Level._grass, copied and changed: pale gold blades laid over by a wind off the west ----------------
  _grass(r, dens) {
    const P = [], N = [], Cc = [], U = [], I = [];
    for (let b = 0; b < 5; b++) { // one tuft = five long blades
      const a = b * 1.257 + r() * 1.0, ox = (r() - 0.5) * 0.14, oz = (r() - 0.5) * 0.14, h = 0.8 + r() * 0.3, w = 0.024 + r() * 0.012, lean = 0.1 + r() * 0.2;
      const sx = Math.cos(a), sz = Math.sin(a), lx = -sz, lz = sx, base = P.length / 3;
      for (const [t, ww] of [[0, 1], [0.45, 0.8], [1, 0]]) {
        const y = t * h, off = lean * t * t;
        for (const side of ww === 0 ? [0] : [-1, 1]) {
          P.push(ox + sx * w * ww * side + lx * off, y, oz + sz * w * ww * side + lz * off);
          N.push(lx * 0.35, 1, lz * 0.35); U.push(side * 0.5 + 0.5, t);
          Cc.push(0.06 + 0.56 * t, 0.045 + 0.42 * t, 0.018 + 0.14 * t);
        }
      }
      I.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const U3 = this.grassU = { uTime: { value: 0 }, uPlayer: { value: new V3() } };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U3.uTime; sh.uniforms.uPlayer = U3.uPlayer;
      sh.vertexShader = 'uniform float uTime; uniform vec3 uPlayer;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        float sc = 1.0;
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          sc = length( instanceMatrix[1].xyz );
        #endif
        float gh = uv.y * uv.y;
        float gust = 0.5 + 0.5 * sin( uTime * 0.9 - mvPosition.x * 0.11 + mvPosition.z * 0.035 );
        float wv = sin( uTime * 2.3 + mvPosition.x * 0.43 + mvPosition.z * 0.31 ) * 0.5 + sin( uTime * 3.9 + mvPosition.x * 0.9 - mvPosition.z * 0.7 ) * 0.2;
        float lee = 0.35 + 0.65 * smoothstep( -28.0, -44.0, mvPosition.z );
        float bend = ( 0.22 + 0.34 * gust * gust + 0.08 * wv ) * gh * sc * lee;
        mvPosition.x += bend; mvPosition.y -= bend * bend * 0.5; mvPosition.z += 0.06 * wv * gh * sc;
        vec2 away = mvPosition.xz - uPlayer.xz; float pd = length( away );
        float pb = ( 1.0 - smoothstep( 0.2, 1.15, pd ) ) * uv.y * step( abs( mvPosition.y - uPlayer.y ), 2.0 );
        mvPosition.xz += away / max( pd, 0.001 ) * pb * 0.4; mvPosition.y -= pb * 0.2;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    const cells = new Map(), put = (x, y, z, s, tint) => { const k = Math.floor(x / 16) + ',' + Math.floor(z / 16); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(x, y, z, s, tint); };
    this._scatterGrass(r, dens, put);
    this.grass = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new V3(), ps = new V3(), col = new THREE.Color();
    let total = 0;
    for (const arr of cells.values()) {
      const n = arr.length / 5, im = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) {
        const s = arr[i * 5 + 3], t = arr[i * 5 + 4];
        e.set((r() - 0.5) * 0.3, r() * 6.283, (r() - 0.5) * 0.3); q.setFromEuler(e); sc.set(s * (0.9 + r() * 0.5), s, s * (0.9 + r() * 0.5)); ps.set(arr[i * 5], arr[i * 5 + 1], arr[i * 5 + 2]);
        im.setMatrixAt(i, m4.compose(ps, q, sc));
        const g = r(), kind = r(); // most of it gold, some gone to rust, some still green at the root
        if (kind < 0.16) im.setColorAt(i, col.setRGB(t * 1.08, t * 0.7, t * 0.48)); else if (kind < 0.3) im.setColorAt(i, col.setRGB(t * 0.8, t * 0.9, t * 0.62));
        else im.setColorAt(i, col.setRGB(t * (1.0 + g * 0.2), t * (0.88 + g * 0.16), t * (0.62 + r() * 0.25)));
      }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.userData.c = im.boundingSphere.center.clone();
      this.scene.add(im); this.grass.push(im); total += n;
    }
    this.grassCount = total;
  }
  _scatterGrass(r, dens, put) {
    const AX = ARENA4.x, AZ = ARENA4.z;
    for (let i = 0; i < Math.floor(130000 * dens); i++) {
      const x = -34 + r() * 68, z = -172 + r() * 188, sd = this.walkSd(x, z);
      if (sd > 13) continue;
      const y = this.terrain(x, z); if (y < CLOUD_Y + 1.5) continue;
      const shola = smooth(sat((z + 34) / 9)), patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (r() < 0.85 * shola) continue; // little grass under the trees
      const ad = Math.hypot(x - AX, z - AZ);
      if (ad < ARENA4.r - 0.4) { if (patch < 0.5 || r() > 0.8) continue; put(x, y, z, 0.3 + r() * 0.3 + (patch - 0.5) * 2.2, 0.75 + r() * 0.4); continue; } // the crown: grass in thick clumps, bare dark rock between
      if (sd < 0) {
        const tr = this.trailD(x, z), meadow = Math.hypot(x - 1.5, z + 47) < 7.4 ? 1 : 0;
        if (tr < 0.9 && r() < 0.92) continue;
        if (r() > 0.32 + patch * 0.5 + meadow * 0.4) continue;
        put(x, y, z, 0.28 + r() * 0.3 + meadow * smooth(sat((tr - 1) / 2)) * (0.6 + r() * 0.5), 0.75 + r() * 0.4); // the meadow's grass stands high
      } else {
        if (r() > 0.42 + patch * 0.8) continue;
        put(x, y - 0.03, z, 0.55 + r() * 0.55 + Math.min(sd, 6) * 0.04, 0.75 + r() * 0.45);
      }
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA4.x, ARENA4.y + 0.14, ARENA4.z, 25, 0x343c4c); // his ground: a ring drawn in ash
    this.arenaDecal.material.opacity = 0.05;
    this.veil = this._veil(0, this.prof(-138.5) + 2.4, -138.5, 6.0, 5.0); // cloud between the gate stones
  }

  // ---------------- the cloud sea ----------------
  _cloudSea() {
    const NOISE = `float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p, float lod){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p)*(i>1?1.0-lod:1.0); p=p*2.07+vec2(3.1,1.7); a*=0.5; } return s; }`;
    const U = this.cloudU = { uT: { value: 0 }, uMoon: { value: MOON4 }, uCam: { value: new V3() }, uHor: { value: HOR.clone() }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Color() } };
    const vs = 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
    const g = new THREE.PlaneGeometry(4000, 4000); g.rotateX(-Math.PI / 2);
    const sea = this.cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: false, uniforms: U, vertexShader: vs,
      fragmentShader: `uniform float uT,uVeil; uniform vec3 uMoon,uCam,uHor,uVeilCol; varying vec3 vW;
        ${NOISE}
        float bl(vec2 p, float lod){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*abs(n(p)*2.0-1.0)*(i>1?1.0-lod:1.0); p=p*2.11+vec2(5.3,2.9); a*=0.5; } return s; }
        float cl(vec2 p, float lod){ return fb(p,lod)*0.75+bl(p*2.3,lod)*0.55; } // great banks, and the puffs and creases on their tops
        void main(){
          vec3 V=uCam-vW; float dist=length(V); V/=dist; float lod=clamp((dist-140.0)/300.0,0.0,1.0);
          vec2 q=vW.xz*0.0105+vec2(uT*0.006,uT*0.002);
          float w=fb(q*0.45+vec2(uT*0.0015,0.0),lod);
          vec2 p=q+vec2(w,w*0.7)*1.5;
          float c=cl(p,lod), e=0.035, cx=cl(p+vec2(e,0.0),lod), cz=cl(p+vec2(0.0,e),lod);
          vec3 N=normalize(vec3((c-cx)*15.0*(1.0-lod*0.6),1.0,(c-cz)*15.0*(1.0-lod*0.6)));
          float lit=clamp(dot(N,uMoon)*0.8+0.2,0.0,1.0), bil=smoothstep(0.42,0.82,c);
          vec3 col=mix(vec3(0.03,0.04,0.068),vec3(0.34,0.38,0.5),bil*(0.45+0.55*lit)+lit*0.12);
          vec3 R=reflect(-V,N); col+=vec3(0.16,0.18,0.24)*pow(max(dot(R,uMoon),0.0),8.0)*bil;
          col+=vec3(0.06,0.07,0.1)*pow(max(dot(normalize(vec3(-V.x,0.0,-V.z)),normalize(vec3(uMoon.x,0.0,uMoon.z))),0.0),6.0)*lod;
          float fade=max(1.0-exp(-dist*0.0017),smoothstep(600.0,890.0,dist));
          col=mix(col,uHor,fade);
          col=mix(col,uVeilCol,uVeil);
          gl_FragColor=vec4(col,1.0); }`,
    }));
    sea.position.y = CLOUD_Y; sea.frustumCulled = false; this.scene.add(sea);
    // wisps a few metres higher, where the slopes go down into it: they soften the line
    const g2 = new THREE.PlaneGeometry(700, 700); g2.rotateX(-Math.PI / 2);
    const wisp = this.wisps = new THREE.Mesh(g2, new THREE.ShaderMaterial({
      fog: false, transparent: true, depthWrite: false, uniforms: U, vertexShader: vs,
      fragmentShader: `uniform float uT,uVeil; uniform vec3 uMoon,uCam,uHor; varying vec3 vW;
        ${NOISE}
        void main(){
          float dist=length(uCam-vW), lod=clamp((dist-80.0)/200.0,0.0,1.0);
          vec2 q=vW.xz*0.03+vec2(uT*0.02,uT*0.006);
          float c=fb(q+fb(q*0.5,lod)*0.8,lod);
          float a=smoothstep(0.42,0.78,c)*0.55*(1.0-smoothstep(220.0,340.0,dist));
          vec3 col=mix(vec3(0.16,0.19,0.25),vec3(0.36,0.4,0.5),smoothstep(0.5,0.9,c));
          col=mix(col,uHor,1.0-exp(-dist*0.003));
          gl_FragColor=vec4(col,a*(1.0-uVeil)); }`,
    }));
    wisp.position.set(0, CLOUD_Y + 3.2, -70); wisp.renderOrder = 4; wisp.frustumCulled = false; this.scene.add(wisp);
  }
  _backdrop() { // peaks of the Ghats standing out of the cloud, far out on every side
    const rr = rng(41), geos = [], moon = MOON4.clone(), shade = new THREE.Color(), dark = new THREE.Color(0x070a12), rim = new THREE.Color(0x242c44), _n = new V3(), _a = new V3(), _b = new V3(), _c = new V3();
    const add = (geo, x, y, z, sx, sy, sz, ry) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(M4(x, y, z, ry, sx, sy, sz));
      const p = g.attributes.position, col = new Float32Array(p.count * 3), d = Math.hypot(x, z + 70), far = sat((d - 180) / 420);
      for (let i = 0; i < p.count; i += 3) {
        _a.fromBufferAttribute(p, i); _b.fromBufferAttribute(p, i + 1); _c.fromBufferAttribute(p, i + 2);
        _n.subVectors(_c, _b).cross(_b.clone().sub(_a)).normalize(); if (_n.y < 0) _n.negate();
        const lit = Math.pow(sat(_n.dot(moon) * 0.9 + 0.1), 1.6), hy = sat(((_a.y + _b.y + _c.y) / 3 - CLOUD_Y) / 40);
        shade.copy(dark).lerp(rim, lit * (0.5 + 0.5 * hy)).lerp(HOR, 0.12 + far * 0.45);
        for (let k = 0; k < 3; k++) col.set([shade.r, shade.g, shade.b], (i + k) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal');
      geos.push(g);
    };
    const crag = (seed, cone) => { // a rough peak: a cone (or a dome) pushed in and out by noise, so its ridges are broken
      const g0 = cone ? new THREE.ConeGeometry(1, 2, 9, 6) : new THREE.IcosahedronGeometry(1, 2), g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, v = new V3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); if (cone) v.y += 0.6;
        const k = 1 + (fbm(v.x * 1.9 + seed, v.z * 1.9 + v.y * 1.4, 3) - 0.5) * (cone ? 0.7 : 0.9); v.x *= k; v.z *= k; v.y *= 1 + (k - 1) * 0.5;
        if (v.y > 0.3) v.y += (v.y - 0.3) * 0.5 * noise2(v.x * 3 + seed, v.z * 3); p.setXYZ(i, v.x, v.y, v.z);
      }
      return g;
    };
    const crags = [crag(1.3, true), crag(7.7, true), crag(13.1, true)];
    for (let i = 0; i < 30; i++) { // islands and massifs: low and many to the sides, a few great ones far off
      const a = rr() * 6.283, d = 260 + rr() * 260, big = rr() < 0.22, h = (big ? 34 + rr() * 34 : 7 + rr() * 16) * 0.62, w = h * (1.2 + rr() * 1.6);
      const x = Math.sin(a) * d, z = Math.cos(a) * d - 70;
      add(crags[i % 3], x, CLOUD_Y - h * 0.3, z, w, h, w * (0.5 + rr() * 0.6), rr() * 3);
      if (big) for (let k = 0; k < 2; k++) add(crags[(i + k + 1) % 3], x + (rr() - 0.5) * w * 1.6, CLOUD_Y - h * 0.4, z + (rr() - 0.5) * w, w * 0.6, h * (0.45 + rr() * 0.3), w * 0.5, rr() * 3);
    }
    const ring = [];
    for (let i = 0; i < 160; i++) { // a far line of hills just above the cloud, all round
      const u = (i / 160) * 6.2832, v = ((i + 1) / 160) * 6.2832, R = 720, H = (a) => CLOUD_Y + 6 + 34 * Math.pow(fbm(a * 3.1 + 2, 7.7, 3), 1.6) * (0.5 + 0.5 * Math.sin(a * 2 + 1) ** 2);
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 70];
      ring.push(...P(u, CLOUD_Y - 20), ...P(v, CLOUD_Y - 20), ...P(v, H(v)), ...P(u, CLOUD_Y - 20), ...P(v, H(v)), ...P(u, H(u)));
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
    const rc = new Float32Array(ring.length), hc = new THREE.Color(0x0c101a).lerp(HOR, 0.55); for (let i = 0; i < rc.length; i += 3) rc.set([hc.r, hc.g, hc.b], i);
    rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); geos.push(rg);
    const merged = new THREE.BufferGeometry(); // merge by hand: position + colour only
    const tot = geos.reduce((s, gg) => s + gg.attributes.position.count, 0), mp = new Float32Array(tot * 3), mc = new Float32Array(tot * 3);
    let o = 0; for (const gg of geos) { mp.set(gg.attributes.position.array, o * 3); mc.set(gg.attributes.color.array, o * 3); o += gg.attributes.position.count; }
    merged.setAttribute('position', new THREE.BufferAttribute(mp, 3)); merged.setAttribute('color', new THREE.BufferAttribute(mc, 3));
    const m = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; this.scene.add(m); this.backdrop = m;
  }
  _sky(renderer) { // Level._sky with this level's colours: a cold sky over the cloud, and a white moon
    const mat = this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uMoon: { value: MOON4 }, uHor: { value: HOR.clone() }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uMoon,uHor,uVeilCol; uniform float uVeil; varying vec3 vD;
        void main(){ vec3 d=normalize(vD); float h=d.y;
          vec3 col=mix(uHor,vec3(0.026,0.04,0.085),smoothstep(-0.02,0.28,h));
          col=mix(col,vec3(0.006,0.01,0.028),smoothstep(0.22,0.9,h));
          float m=max(dot(d,uMoon),0.0);
          col+=vec3(0.5,0.58,0.78)*pow(m,120.0)*0.5+vec3(0.1,0.13,0.22)*pow(m,7.0)*0.55+vec3(0.04,0.05,0.08)*pow(m,2.0)*0.5;
          col=mix(col,uHor,1.0-smoothstep(-0.2,0.0,h));
          col=mix(col,uVeilCol,uVeil*(1.0-smoothstep(0.55,1.0,h)*0.4));
          gl_FragColor=vec4(col,1.0); }`,
    });
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    const N = 1800, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(99);
    for (let i = 0; i < N; i++) {
      const u = rr(), a = rr() * 6.283, y = 0.03 + u * 0.97, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.2) * 1.6 + 0.1;
      pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b * 0.92, b * 0.96, b * (1 + rr() * 0.3)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false }));
    sky.add(this.stars);
    const moon = this.moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(1.45, 1.55, 1.8) }));
    moon.scale.setScalar(150); moon.position.copy(MOON4).multiplyScalar(440); sky.add(moon);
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
    this.moon.color.set(0xc4d2ff); this.hemi.color.set(0x5c6e9c); this.hemi.groundColor.set(0x2a2218);
    this.clearAir = this.zones[3]; this.cloudAir = { fog: new THREE.Color(0x4a5368), d: 0.046, hemi: 3.2, moon: 3.0, vol: 0.012 };
    this.air3 = { fog: this.clearAir.fog.clone(), d: this.clearAir.d, hemi: this.clearAir.hemi, moon: this.clearAir.moon, vol: this.clearAir.vol };
    this.zones[3] = this.air3;
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x141c22), d: 0.016, hemi: 2.5, moon: 6.2, vol: 0.007 },
      { fog: new THREE.Color(0x161e2e), d: 0.0095, hemi: 2.4, moon: 6.6, vol: 0.0022 },
      { fog: new THREE.Color(0x171f30), d: 0.011, hemi: 2.1, moon: 6.6, vol: 0.003 },
      { fog: new THREE.Color(0x161c2a), d: 0.0105, hemi: 1.7, moon: 5.8, vol: 0.003 },
    ];
  }

  // ---------------- per-frame: Level.update with this level's moon, and the cloud that can come over the crown ----------------
  update(dt, focus, camera) {
    this.time += dt; const t = this.time, fx = this.fx;
    for (const f of this.fires) {
      if (!f.on) continue;
      const d2 = f.pos.distanceToSquared(focus);
      if (d2 > 55 * 55 || f.noParticles) continue;
      if (f.emberOnly) { if (Math.random() < dt * 2.2) fx.ember(f.pos, 0.6); if (Math.random() < dt * 1.3) fx.smoke(f.pos, 0.7, 0.12, 0.16); continue; }
      fx.fire(f.pos, f.s, dt, f.rate);
      if (f.smoke && Math.random() < dt * 4) fx.smoke({ x: f.pos.x, y: f.pos.y + 1.2 * f.s, z: f.pos.z }, 0.8 * f.s, 0.08, 0.2);
    }
    if (this.diyas) for (const d of this.diyas) {
      if (!d.lit || d.pos.distanceToSquared(focus) > 40 * 40) continue;
      if (Math.random() < dt * 14) fx.add.spawn({ x: d.pos.x, y: d.pos.y + 0.04, z: d.pos.z, vy: 0.22, life: 0.3, s0: 0.2, s1: 0.07, r: 1.6, g: 0.85, b: 0.3, a: 0.9 });
    }
    for (const s of this.shrines) {
      const tgt = s.lit ? 0.36 + Math.sin(t * 1.3) * 0.07 : 0.035;
      s.decal.material.opacity += (tgt - s.decal.material.opacity) * Math.min(1, dt * 2); s.decal.rotation.z = t * 0.03;
      if (!s.lit && Math.random() < dt * 1.2 && s.pos.distanceToSquared(focus) < 900) fx.add.spawn({ x: s.pos.x + (Math.random() - 0.5) * 0.5, y: s.pos.y + 0.6, z: s.pos.z + (Math.random() - 0.5) * 0.5, vy: 0.5, life: 1.6, s0: 0.07, s1: 0.02, r: 1.2, g: 0.4, b: 0.1 });
    }
    for (const p of this.pickups) {
      if (p.taken || p.pos.distanceToSquared(focus) > 900) continue;
      if (Math.random() < dt * 9) { const a = Math.random() * 6.28; fx.add.spawn({ x: p.pos.x + Math.cos(a) * 0.15, y: p.pos.y + 0.4, z: p.pos.z + Math.sin(a) * 0.15, vy: 0.5 + Math.random() * 0.5, life: 1.1, s0: 0.1, s1: 0.02, r: 1.3, g: 1.2, b: 0.7 }); }
      if (Math.random() < dt * 5) fx.glow({ x: p.pos.x, y: p.pos.y + 0.45, z: p.pos.z }, 0.9, 0.8, 0.7, 0.35, 0.5, 0.35);
    }
    if (this.flags) for (const f of this.flags) { // flags stream out downwind, harder up here
      const a = f.m.geometry.attributes.position.array, b = f.base;
      for (let i = 0; i < a.length; i += 3) { const u = b[i] / f.w; a[i + 2] = Math.sin(t * 3.4 + u * 6 + f.ph) * 0.12 * u + Math.sin(t * 5.3 + u * 11) * 0.05 * u; a[i + 1] = b[i + 1] - u * u * 0.06 + Math.sin(t * 2.7 + u * 5 + f.ph) * 0.05 * u; }
      f.m.geometry.attributes.position.needsUpdate = true; f.m.geometry.computeVertexNormals();
    }
    // the cloud over the crown: rolls in when he turns, goes when he falls
    this.veilK = damp(this.veilK, this.cloudWant, this.cloudWant > this.veilK ? 0.45 : 0.3, dt);
    const v = this.veilK, A3 = this.air3, CA = this.clearAir, CL = this.cloudAir;
    A3.fog.copy(CA.fog).lerp(CL.fog, v); A3.d = lerp(CA.d, CL.d, v); A3.hemi = lerp(CA.hemi, CL.hemi, v); A3.moon = lerp(CA.moon, CL.moon, v); A3.vol = lerp(CA.vol, CL.vol, v);
    const zn = this.zone(focus.z);
    this._ambient(dt, focus, zn, fx);
    const Z = this.zones[zn], f = this._zf, k = Math.min(1, dt * (zn === 3 ? 2.5 : 0.9));
    f.fog.lerp(Z.fog, k); f.vol += (Z.vol - f.vol) * k; f.y += (focus.y - f.y) * Math.min(1, dt * 1.5); f.d += (Z.d - f.d) * k; f.hemi += (Z.hemi - f.hemi) * k; f.moon += (Z.moon - f.moon) * k;
    this.scene.fog.color.copy(f.fog); this.scene.fog.density = f.d; this.hemi.intensity = f.hemi; this.moon.intensity = f.moon;
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.target.position.set(sx, sy, sz); this.moon.position.set(sx + MOON4.x * 80, sy + MOON4.y * 80, sz + MOON4.z * 80);
    this.sky.position.copy(camera.position);
    const veil = zn === 3 ? v : 0; // only on the crown is the sky lost in it
    this.skyMat.uniforms.uVeil.value = veil * 0.92; this.skyMat.uniforms.uVeilCol.value.copy(f.fog);
    this.cloudU.uT.value = t; this.cloudU.uCam.value.copy(camera.position); this.cloudU.uVeil.value = veil * 0.95; this.cloudU.uVeilCol.value.copy(f.fog);
    this.backdrop.visible = veil < 0.6; this.stars.visible = veil < 0.5; this.moonSprite.material.opacity = 1 - veil * 0.85;
    this.grassU.uTime.value = t; this.grassU.uPlayer.value.copy(focus);
    for (const g of this.grass) g.visible = g.userData.c.distanceToSquared(camera.position) < 80 * 80;
    this.fx.setMoon(this.moon, MOON4, f.vol, f.y);
    if (this.veil) this.veil.material.uniforms.uT.value = t;
    if (this.arenaDecal) this.arenaDecal.rotation.z = -t * 0.02;
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (zn === 0 && R() < dt * 4) { // a few fireflies still, under the last trees
      const a = R() * 6.28, d = 3 + R() * 14, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      if (z > -34) fx.add.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 2, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.07, s1: 0.055, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if (zn === 0 && R() < dt * 2) { // mist in the forest
      const x = focus.x + (R() - 0.5) * 30, z = focus.z + (R() - 0.5) * 30;
      fx.alpha.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 0.8, z, vx: 0.3 + R() * 0.3, vz: (R() - 0.5) * 0.2, life: 8, s0: 3, s1: 6, r: 0.24, g: 0.3, b: 0.32, a: 0.045 });
    }
    if (zn >= 1 && R() < dt * 9) { // chaff and seed off the grass, on the wind
      fx.alpha.spawn({ x: focus.x - 9 + (R() - 0.5) * 8, y: focus.y + 0.3 + R() * 2.6, z: focus.z + (R() - 0.5) * 24, vx: 5 + R() * 3, vy: (R() - 0.3) * 0.7, vz: (R() - 0.5), life: 3, s0: 0.045, s1: 0.035, r: 0.72, g: 0.62, b: 0.4, a: 0.75 });
    }
    if (zn >= 1 && R() < dt * 2.2) { // cloud coming up over the ridge
      const x = focus.x - 16 - R() * 12, z = focus.z + (R() - 0.5) * 34;
      fx.alpha.spawn({ x, y: focus.y - 2.5 + R() * 4, z, vx: 3.2 + R() * 2, vy: 0.35 + R() * 0.4, vz: (R() - 0.5) * 0.6, life: 10, s0: 4, s1: 9, r: 0.4, g: 0.45, b: 0.56, a: 0.055 });
    }
    if (zn === 3 && this.veilK > 0.05 && R() < dt * 14 * this.veilK) { // the cloud over the crown, streaming across it
      const a = R() * 6.28, d = R() * 16, x = ARENA4.x + Math.cos(a) * d - 6, z = ARENA4.z + Math.sin(a) * d;
      fx.alpha.spawn({ x, y: ARENA4.y + 0.3 + R() * 3.2, z, vx: 2.4 + R() * 1.6, vy: 0.1 + R() * 0.2, vz: (R() - 0.5) * 0.8, life: 6, s0: 3, s1: 7, r: 0.5, g: 0.54, b: 0.62, a: 0.07 });
    }
  }
}
