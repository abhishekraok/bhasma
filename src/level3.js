// Level 3, the God's Forest: a ghat trail through rainforest → a stream crossing under a fall → a spirit grove → the wallow.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function. Here the ground itself
// is the floor everywhere (no paving), the land climbs to the east and falls away to the west, and where you cannot
// go there is always something standing: rocks, brush, a fallen log.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Level, Batch, M4 } from './level.js';
import { rng, fbm, noise2, lerp, sat, smooth } from './util.js';

const V3 = THREE.Vector3;
export const ARENA3 = { x: 0, z: -150, r: 14, y: 7 };
const POOL = { x: 0, z: -85, r: 8.2 }, BED = 2.0, WATER = 2.22; // the pool's floor and surface
// tables down the level (z falling): the height of the trail (level where a fire or a fight is, pitched between), and where it runs
const PROF = [[40, 0], [0, 0], [-14, 1.0], [-36, 3.4], [-53, 5.2], [-65, 5.2], [-68.2, 3.8], [-73.2, 3.8], [-77, BED], [-93, BED], [-106, 5.4], [-122, 6.0], [-135, 7], [-168, 7], [-210, 11]];
const CX = [[40, 0], [-1, 0], [-12, -4], [-24, -9], [-36, -4.5], [-44, 4], [-53, 9], [-59, 9.5], [-64, 8], [-70, 3.5], [-77, 0.5], [-85, 0], [-92, -1], [-99, -5], [-106.5, -3], [-114, -2], [-122, -1], [-128, 0], [-210, 0]];
const along = (T, z, ease) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], ease ? smooth(u) : u); }
  return T[T.length - 1][1];
};

export class Level3 extends Level {
  _init() {
    this.arena = ARENA3;
    this.pathPts = [[0, -1], [-4, -12], [-9, -24], [-4.5, -36], [4, -44], [9, -53]];
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6.5, pad: 3 },                                    // 0 the trailhead
      { t: 'p', pts: this.pathPts, w: 2.5, pad: 2.5 },                            // 1 the ghat trail
      { t: 'c', x: -12.8, z: -26.6, r: 3.0, pad: 1.5 },                           // 2 a hollow under a great tree
      { t: 'c', x: 9.5, z: -59, r: 6.4, pad: 2 },                                 // 3 the hunters' shelf
      { t: 'p', pts: [[8, -64], [3.5, -70], [0.5, -77]], w: 2.3, pad: 2.5 },      // 4 down to the stream
      { t: 'c', x: 1.4, z: -70.6, r: 3.6, pad: 1.5 },                             // 5 a ledge above the water
      { t: 'c', x: POOL.x, z: POOL.z, r: POOL.r, pad: 2.5 },                      // 6 the pool
      { t: 'p', pts: [[-1, -92], [-5, -99], [-3, -106.5]], w: 2.3, pad: 2.5 },    // 7 up to the grove
      { t: 'c', x: -2, z: -114, r: 8.6, pad: 2 },                                 // 8 the spirit grove
      { t: 'p', pts: [[-1, -122], [0, -128], [0, -136]], w: 2.1, pad: 2 },        // 9 between the gate trees
      { t: 'c', x: ARENA3.x, z: ARENA3.z, r: ARENA3.r, pad: 1.5 },                // 10 the wallow
    ];
    this.gate = { on: false, x0: -2.7, x1: 2.7, z0: -133.6, z1: -132.8, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z, true); }
  cx(z) { return along(CX, z, false); }
  zs(x) { return POOL.z + Math.sin(x * 0.21) * 1.6; } // the stream runs east to west, through the pool
  terrain(x, z) {
    const sd = this.walkSd(x, z), out = smooth(sat((sd - 0.4) / 7)), edge = smooth(sat(sd / 1.3));
    const n = fbm(x * 0.06 + 5.3, z * 0.06 + 2.1, 4), n2 = noise2(x * 0.37, z * 0.37) - 0.5, cx = this.cx(z);
    const east = smooth(sat((x - cx - 3) / 30)), west = smooth(sat((cx - x - 3) / 34)); // the Ghat: up to the east, down to the west
    let y = this.prof(z) + out * (east * 19 - west * 12 + (n - 0.5) * 6) + n2 * (0.08 + 0.3 * edge);
    const sp = Math.hypot(x - POOL.x, z - POOL.z) - POOL.r, pz = Math.abs(z - POOL.z);
    if (sp < 5) y += 0.8 * edge * smooth(sat(sp / 0.9 + 0.2)) * (1 - smooth(sat((sp - 1.4) / 2.6)));           // the pool's bank
    if (x > 8 && pz < 20) y += 5.5 * edge * smooth(sat((x - 9.4) / 1.7)) * (1 - smooth(sat((pz - 9) / 10)));   // the rock face the stream comes over
    const dz = Math.abs(z - this.zs(x));
    if (dz < 2.4 && sp > -0.6) y -= (1 - smooth(sat((dz - 0.7) / 1.5))) * smooth(sat((sp + 0.6) / 1.2)) * (0.75 + 1.8 * smooth(sat((-10.2 - x) / 1.4))); // its bed
    return y;
  }
  height(x, z) { return this.terrain(x, z); }
  zone(z) { return z > -66 ? 0 : z > -95 ? 1 : z > -134.4 ? 2 : 3; }
  wet(x, z) { return Math.hypot(x - POOL.x, z - POOL.z) < POOL.r - 0.4; }
  surface() { return 0; }
  ambience(zn) { return [0, 2, 0, 1][zn]; }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261122), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, addFire, tree, banyan, tiledRoof, palm, nagaKatte, log, pyre, dhuni, lampTower } = this._kit(B, r);
    const WOOD = 0x33241a, WOOD2 = 0x4a3324, BAMBOO = 0x6f6a3a, THATCH = 0x6e5f38, BRASS = 0xb08a3e, FERN = 0x24452a, FERN2 = 0x2f5a30, BONE = 0xc8c0aa;
    const T = (x, z) => this.terrain(x, z);

    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const finG = new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), frondG = new THREE.ConeGeometry(0.2, 1, 4);
    // a pole of any length leaning `ln` radians toward the compass direction a, standing on (bx, by, bz)
    const stalk = (key, col, bx, by, bz, rt, rb, h, a, ln, seg = 5) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, by + Math.cos(ln) * h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), col);
    const giant = (x, z, s = 1) => { // a forest giant: buttressed foot, a bare trunk, the crown far overhead
      const y = T(x, z) - 0.6, h = (15 + r() * 8) * s, rad = (0.5 + r() * 0.35) * s, lean = (r() - 0.5) * 0.05, a0 = r() * 6.283, room = Math.max(rad + 0.3, this.walkSd(x, z) - 0.25);
      cyl('bark', C.bark, x, y, z, rad * 0.72, rad, h, 9, a0, lean, lean * 0.6);
      for (let i = 0; i < 5; i++) { // buttress roots: thin fins, tall at the trunk
        const a = a0 + i * 1.257 + (r() - 0.5) * 0.5, len = Math.min(room, rad * (2.4 + r() * 1.8)), bh = Math.min(len * 1.7, rad * (3.2 + r() * 2.2)); // never out across the way
        B.add('bark', finG, M4(x + Math.sin(a) * rad * 0.3, y + bh / 2 + 0.2, z + Math.cos(a) * rad * 0.3, a, 0.13 * s, bh, len * 1.414), C.bark, 0.12);
      }
      const nb = 6 + Math.floor(r() * 3);
      for (let i = 0; i < nb; i++) { const a = r() * 6.283, d = r() * 4.2 * s, rr = (2.8 + r() * 2.2) * s; blob('leaf', i % 2 ? C.leaf : C.leaf2, x + Math.cos(a) * d, y + h - 1 + r() * 3 * s, z + Math.sin(a) * d, rr, 0.5 + r() * 0.2, 1, 1, 1, r() * 6); }
      for (let i = 0; i < 3; i++) { // lianas hanging from the crown
        const a = r() * 6.283, d = (1.4 + r() * 3) * s, lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d; if (this.walkSd(lx, lz) < 0.6) continue;
        const gy = T(lx, lz) - 0.2; stalk('bark', 0x2a2a1c, lx, gy, lz, 0.02, 0.03, y + h - gy - 0.4, r() * 6.283, r() * 0.04, 4);
      }
      if (this.walkSd(x, z) < rad + 3.2) circle(x, z, rad + 0.12, y + h);
    };
    const bamboo = (x, z, s = 1) => {
      const y = T(x, z) - 0.2, n = 7 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = r() * 0.6 * s, h = (6 + r() * 5) * s, ln = 0.06 + r() * 0.2, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
        stalk('bark', r() < 0.5 ? BAMBOO : 0x57612e, bx, y, bz, 0.03, 0.05, h, a, ln);
        const tx = bx + Math.cos(a) * Math.sin(ln) * h, ty = y + Math.cos(ln) * h, tz = bz + Math.sin(a) * Math.sin(ln) * h;
        for (let k = 0; k < 2; k++) blob('leaf', k ? 0x3a5a2a : 0x2f4a26, tx + (r() - 0.5) * 0.8, ty - 0.5 - k * 1.3 + r() * 0.5, tz + (r() - 0.5) * 0.8, 0.7 + r() * 0.5, 0.5, 0, 1, 1, r() * 6);
      }
    };
    const fern = (x, z, s = 1) => {
      const y = T(x, z) - 0.05, nf = 6 + Math.floor(r() * 4);
      for (let i = 0; i < nf; i++) { const a = (i / nf) * 6.283 + r() * 0.5, droop = 0.75 + r() * 0.6, len = (0.8 + r() * 0.6) * s; B.add('leaf', frondG, M4(x + Math.sin(a) * Math.sin(droop) * len / 2, y + Math.cos(droop) * len / 2, z + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.3 * s, len, 0.25, droop, 0), i % 2 ? FERN : FERN2, 0.2); }
    };
    const plantain = (x, z) => { // wild plantain: a clump of broad leaves
      const y = T(x, z) - 0.1, fg = new THREE.ConeGeometry(0.34, 1, 4);
      for (let k = 0; k < 3; k++) {
        const ox = x + (r() - 0.5) * 0.9, oz = z + (r() - 0.5) * 0.9, h = 1.4 + r() * 1.2;
        cyl('leaf', 0x39502c, ox, y, oz, 0.09, 0.13, h, 6);
        for (let i = 0; i < 5; i++) { const a = r() * 6.283, droop = 0.5 + r() * 0.8, len = 1.5 + r() * 0.7; B.add('leaf', fg, M4(ox + Math.sin(a) * Math.sin(droop) * len / 2, y + h + Math.cos(droop) * len / 2 - 0.1, oz + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.6, len, 0.12, droop, 0), i % 2 ? 0x2f4a2a : 0x3a5a30, 0.18); }
      }
    };
    // a bamboo pole with a bundle of dry fronds burning at the top
    const torch = (x, z, lit = true, o = {}) => {
      const y = o.y ?? T(x, z) - 0.15, h = o.h ?? 2.3;
      cyl('bark', BAMBOO, x, y, z, 0.03, 0.045, h, 5); cyl('bark', 0x2a1c12, x, y + h - 0.12, z, 0.1, 0.05, 0.36, 6);
      if (o.collide !== false) circle(x, z, 0.18, y + h + 0.3);
      return addFire(x, y + h + 0.2, z, 0.55, Object.assign({ on: lit, intensity: 24, dist: 16 }, o));
    };
    // a rope hung with leaves between two points, as over a village gate at a festival
    const festoon = (x0, y0, z0, x1, y1, z1, sag = 0.5) => {
      const n = 10; let px = x0, py = y0, pz = z0;
      for (let i = 1; i <= n; i++) {
        const u = i / n, x = lerp(x0, x1, u), z = lerp(z0, z1, u), y = lerp(y0, y1, u) - Math.sin(u * Math.PI) * sag, dx = x - px, dy = y - py, dz = z - pz, len = Math.hypot(dx, dy, dz);
        log('bark', 0x4a3f2a, (x + px) / 2, (y + py) / 2, (z + pz) / 2, 0.012, 0.012, len + 0.02, 4, Math.atan2(dx, dz), -Math.asin(dy / len));
        if (i < n) B.add('leaf', frondG, M4(x, y - 0.19, z, r() * 3, 0.45, 0.38, 0.12, Math.PI, 0), i % 2 ? 0x3d6a2c : 0x8a7a2a, 0.2);
        px = x; py = y; pz = z;
      }
    };
    const pot = (x, y, z, s = 1, col = 0x6a4634, key = 'stone') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    const boulder = (x, z, s, y = null, col = null) => { y ??= T(x, z); blob('stone', col ?? (r() < 0.5 ? C.moss : C.basaltD), x, y + s * 0.28, z, s, 0.62 + r() * 0.2, 1, 1 + r() * 0.3, 0.85 + r() * 0.3, r() * 6); circle(x, z, s * 0.86, y + s * 0.9); };
    const stone = (x, z, h, ry) => { const y = T(x, z); box('stone', C.basalt, x, y - 0.3, z, 0.55, h + 0.3, 0.2, ry, 0.05, 0); circle(x, z, 0.32, y + h); };
    // a boar roughly cut from one stone, garlanded: what the grove is kept for
    const boarStone = (x, y, z, ry, s = 1) => {
      const fx = Math.sin(ry), fz = Math.cos(ry), at = (f, l = 0) => [x + (fx * f + fz * l) * s, z + (fz * f - fx * l) * s];
      B.add('stone', UB, M4(x, y + 0.6 * s, z, ry, 0.5 * s, 0.52 * s, 1.1 * s), C.basalt, 0.1);
      let p = at(0.22); B.add('stone', UB, M4(p[0], y + 0.92 * s, p[1], ry, 0.4 * s, 0.2 * s, 0.5 * s), C.basalt, 0.1);
      p = at(0.76); B.add('stone', new THREE.CylinderGeometry(0.1 * s, 0.24 * s, 0.6 * s, 6), M4(p[0], y + 0.56 * s, p[1], ry, 1, 1, 1, Math.PI / 2 + 0.15, 0), C.basalt, 0.1);
      for (const sx of [-1, 1]) {
        for (const f of [-0.36, 0.34]) { p = at(f, sx * 0.17); B.add('stone', UB, M4(p[0], y + 0.18 * s, p[1], ry, 0.14 * s, 0.38 * s, 0.16 * s), C.basaltD, 0.1); }
        p = at(0.9, sx * 0.13); B.add('stone', new THREE.ConeGeometry(0.03 * s, 0.2 * s, 5), M4(p[0], y + 0.58 * s, p[1], ry, 1, 1, 1, -0.3, -sx * 0.5), BONE, 0.08);
      }
      p = at(0.5); B.add('cloth', new THREE.TorusGeometry(0.31 * s, 0.04 * s, 5, 12), M4(p[0], y + 0.6 * s, p[1], ry, 1, 1, 1, 0.2, 0), C.saffron, 0.15);
    };
    const ribs = (x, z, ry, s = 1) => { // what is left of something that came here before you
      const y = T(x, z), fx = Math.sin(ry), fz = Math.cos(ry), g = new THREE.TorusGeometry(0.42 * s, 0.03 * s, 4, 8, Math.PI);
      for (let i = 0; i < 5; i++) B.add('stone', g, M4(x + fx * i * 0.22 * s, y - 0.06, z + fz * i * 0.22 * s, ry, 1 - i * 0.07, 1 - i * 0.07, 1, 0.1 * (i - 2), 0), BONE, 0.1);
      log('stone', BONE, x + fx * 0.45 * s, y + 0.02, z + fz * 0.45 * s, 0.03 * s, 0.03 * s, 1.5 * s, 5, ry);
    };
    const glow = []; // caps of the fungus that shines on rotting wood in the rains
    const deadfall = (x, z, ry, len = 4, rad = 0.3, lit = false, near = false) => {
      if (!near && this.walkSd(x, z) < rad + 0.5) return;
      const y = T(x, z) + rad * 0.55, dy = T(x + Math.sin(ry) * len / 2, z + Math.cos(ry) * len / 2) - T(x - Math.sin(ry) * len / 2, z - Math.cos(ry) * len / 2), tilt = -Math.asin(Math.max(-0.9, Math.min(0.9, dy / len)));
      log('bark', r() < 0.5 ? 0x2c3324 : C.bark, x, y, z, rad * 0.85, rad, len, 8, ry, tilt);
      if (!lit) return;
      for (let i = 0; i < 11; i++) {
        const u = (r() - 0.5) * 0.9, a = (r() - 0.5) * 2.2, px = x + Math.sin(ry) * u * len + Math.cos(ry) * Math.sin(a) * rad, pz = z + Math.cos(ry) * u * len - Math.sin(ry) * Math.sin(a) * rad;
        const g = new THREE.SphereGeometry(0.045 + r() * 0.05, 6, 4); g.scale(1, 0.5, 1); g.translate(px, y + u * dy + Math.cos(a) * rad + 0.01, pz); glow.push(g);
      }
      this.fx.addLight({ pos: new V3(x, y + 0.6, z), color: 0x5dffb0, intensity: 3.2, dist: 6.5, on: true, prio: 0.35 });
    };

    // ================= A. The trailhead =================
    dhuni(0, null, 3.4, 'trail', 'Homa of the Trailhead');
    banyan(-10.4, 10.2, 1.1); nagaKatte(-6.6, 10.8, 2.3);
    stone(2.9, -0.3, 1.3, 0.3); stone(-2.9, -0.2, 1.1, -0.2);
    for (const [x, z, ry] of [[4.9, 9.2, -0.5], [-5.6, 1.6, 0.6]]) { const y = T(x, z); cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 4.2, 5, 0, 0.04, 0.03); this._flag(x, y + 3.0, z, ry, 1.5, 0.8, C.saffron); circle(x, z, 0.15, y + 4); }
    torch(3.6, 6.4);

    // ================= B. The ghat trail =================
    torch(-4.8, -5.5); torch(-3.7, -19.2); torch(-9.6, -31.1, false); torch(-2.3, -42.2); torch(9.1, -47.0);
    deadfall(3.6, -9.2, 0.5, 4.6, 0.32, true); deadfall(-14.2, -17.6, -0.4, 5, 0.36); deadfall(-0.4, -32.6, 1.1, 4.4, 0.3, true); deadfall(9.6, -40.6, 0.3, 5.2, 0.38); deadfall(-10.4, -39.4, 1.5, 4, 0.28, true);
    giant(-16.2, -28.4, 1.35); // the tree the hollow lies under
    this._pickup(-13.6, T(-13.6, -27.4), -27.4, 'bead');
    stone(-14.9, -26.0, 1.0, 0.9); this._diya(-14.3, T(-14.3, -26.4) + 0.06, -26.4, true, true);

    // ================= C. The hunters' shelf =================
    torch(4.9, -54.3);
    { // a lean-to of poles and thatch, its back to the slope
      const x = 13.2, z = -57.6, y = T(x, z);
      for (const sz of [-1, 1]) { cyl('bark', WOOD, x - 1.1, y - 0.2, z + sz * 1.15, 0.05, 0.06, 2.4, 5); cyl('bark', WOOD, x + 1.1, y - 0.2, z + sz * 1.15, 0.045, 0.055, 1.5, 5); circle(x - 1.1, z + sz * 1.15, 0.16, y + 2.2); circle(x + 1.1, z + sz * 1.15, 0.16, y + 1.4); }
      box('bark', THATCH, x, y + 1.6, z, 2.9, 0.14, 2.9, 0, 0, -0.39, 0.16); box('bark', WOOD2, x - 1.1, y + 2.12, z, 0.08, 0.08, 2.7);
      pot(x + 0.5, y, z + 0.8, 0.9); pot(x + 0.75, y, z - 0.5, 0.65); circle(x + 0.65, z + 0.2, 0.75, y + 0.6);
      this._pickup(x - 0.9, y, z - 0.1, 'soma');
    }
    pyre(11.4, -62.2, 0.5, true);
    { const x = 5.6, z = -62.3, y = T(x, z); for (const [a, ln] of [[0.4, 0.3], [2.5, 0.28], [4.6, 0.32]]) stalk('bark', WOOD, x - Math.cos(a) * 0.3, y - 0.1, z - Math.sin(a) * 0.3, 0.02, 0.025, 2.1, a, ln); circle(x, z, 0.45, y + 1.9); } // spears stacked against each other
    ribs(12.4, -54.4, 2.2, 0.9);

    // ================= D. The ledge above the water =================
    dhuni(-0.3, null, -70.9, 'ledge', 'Homa of the Ledge');
    torch(6.4, -70.9); torch(-2.6, -67.9, false);

    // ================= E. The pool =================
    boulder(-4.4, -82.2, 1.0, BED - 0.1); boulder(3.6, -88.9, 0.85, BED - 0.1); boulder(5.3, -80.9, 1.1, BED - 0.1);
    for (const [x, z, s] of [[8.9, -83.4, 1.3], [9.3, -87.3, 1.5], [10.4, -81.2, 1.0], [-9.4, -83.2, 1.1], [-9.6, -87.4, 0.9]]) blob('stone', r() < 0.5 ? C.moss : C.basaltD, x, T(x, z) + s * 0.25, z, s, 0.7, 1, 1.2, 1, r() * 6);
    deadfall(-13.4, -86.2, 0.2, 7, 0.42, true); // across the stream below the pool
    torch(-0.4, -97.0);

    // ================= F. The spirit grove =================
    torch(-8.4, -99.8);
    dhuni(1.6, null, -111, 'grove', 'Homa of the Spirit Grove');
    { // the shrine: a tiled roof on four posts over a plinth, the boar stone under it, a row of bells
      const x = -7.4, z = -115.6, y0 = T(x, z), yp = y0 + 0.72;
      box('stone', C.sandD, x, y0 - 0.5, z, 3.0, 1.1, 3.4, 0, 0, 0, 0.06); box('stone', C.sand, x, y0 + 0.6, z, 2.7, 0.12, 3.1, 0, 0, 0, 0.06);
      box('stone', C.sandD, x + 1.8, y0 - 0.4, z, 0.6, 0.7, 1.7); box('stone', C.sandD, x + 2.3, y0 - 0.4, z, 0.5, 0.5, 1.7);
      wall(x - 1.5, x + 1.5, z - 1.7, z + 1.7, yp + 3); wall(x + 1.5, x + 2.1, z - 0.85, z + 0.85, y0 + 0.5);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('bark', WOOD2, x + sx * 1.15, yp, z + sz * 1.35, 0.08, 0.1, 2.2, 6);
      box('bark', WOOD, x, yp + 2.2, z, 2.9, 0.14, 3.3); tiledRoof(x, yp + 2.34, z, 2.7, 3.1, 1);
      boarStone(x - 0.3, yp, z, Math.PI / 2, 0.95);
      for (const sz of [-1, 1]) { box('stone', C.basalt, x - 0.2, yp, z + sz * 1.0, 0.22, 0.7 + (sz > 0 ? 0.15 : 0), 0.14, 0.2, 0, sz * 0.06); this._diya(x + 1.0, yp + 0.05, z + sz * 0.9, true); }
      for (let i = -2; i <= 2; i++) { cyl('metal', 0x3a3531, x + 1.38, yp + 1.84, z + i * 0.45, 0.008, 0.008, 0.36, 4); B.add('metal', new THREE.CylinderGeometry(0.035, 0.085, 0.13, 8, 1, true), M4(x + 1.38, yp + 1.78, z + i * 0.45), BRASS, 0.1); }
      // posts and a leaf rope before it, offerings left at the step
      const yq = T(x + 3.4, z);
      for (const sz of [-1, 1]) { cyl('bark', WOOD2, x + 3.4, yq - 0.2, z + sz * 2.5, 0.05, 0.07, 3.0, 6); circle(x + 3.4, z + sz * 2.5, 0.18, yq + 2.8); }
      festoon(x + 3.4, yq + 2.72, z - 2.5, x + 3.4, yq + 2.72, z + 2.5, 0.55);
      pot(x + 2.9, yq, z + 1.3, 0.7, BRASS, 'metal'); pot(x + 2.8, yq, z - 1.25, 0.55); circle(x + 2.9, z + 1.3, 0.3, yq + 0.5); circle(x + 2.8, z - 1.25, 0.26, yq + 0.4); for (let i = 0; i < 4; i++) blob('bark', 0x4a3a22, x + 2.75 + r() * 0.3, yq + 0.09, z - 0.5 + i * 0.3, 0.09, 1, 1); // coconuts
    }
    lampTower(-5.4, T(-5.4, -120.2), -120.2);
    nagaKatte(6.6, -121.6, -0.7);
    for (const [x, z, ry, col] of [[-11.6, -114.2, 0.4, C.saffron], [-11.2, -118.6, 0.9, C.red]]) { const y = T(x, z); cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 5.2, 5, 0, 0.03, 0.02); this._flag(x, y + 4.0, z, ry, 1.6, 0.8, col); }
    torch(5.1, -108.4); torch(-10.4, -110.0); torch(2.6, -123.6);

    // ================= G. The gate trees and the wallow =================
    giant(-4.4, -133.2, 1.5); giant(4.4, -133.2, 1.5);
    festoon(-3.3, ARENA3.y + 4.3, -133.2, 3.3, ARENA3.y + 4.3, -133.2, 0.9);
    torch(-2.9, -129.8); torch(2.9, -129.8);
    const AX = ARENA3.x, AZ = ARENA3.z, AY = ARENA3.y, open = (a) => Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0;
    for (let i = 0; i < 12; i++) { // the ring of trees it runs into
      const a = (i / 12) * Math.PI * 2 + 0.26; if (open(a)) continue;
      giant(AX + Math.sin(a) * (16.1 + r() * 0.5), AZ + Math.cos(a) * (16.1 + r() * 0.5), 1.1 + r() * 0.3);
      const b = a + Math.PI / 12, s = 1.2 + r() * 0.6, bx = AX + Math.sin(b) * (15.3 + r() * 0.5), bz = AZ + Math.cos(b) * (15.3 + r() * 0.5); // and a boulder in each gap
      if (!open(b)) blob('stone', r() < 0.5 ? C.moss : C.basaltD, bx, T(bx, bz) + s * 0.3, bz, s, 0.75, 1, 1.2, 1, r() * 6);
    }
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; this.arenaFires.push(torch(AX + Math.sin(a) * 14.8, AZ + Math.cos(a) * 14.8, false, { h: 2.8, intensity: 46, dist: 26, collide: false, color: 0xff7a3a, prio: 1.6 })); }
    ribs(AX - 9.2, AZ + 9.4, 0.7, 1.2); ribs(AX + 11.6, AZ - 6.4, 2.6, 1.0); ribs(AX + 3.5, AZ - 13.1, 1.6, 1.4);
    for (let i = 0; i < 9; i++) { const a = 0.6 + i * 0.63 + r() * 0.3, d = 12.6 + r() * 1.0; if (open(a)) continue; const x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; stalk('bark', WOOD, x, T(x, z) - 0.2, z, 0.018, 0.022, 1.5 + r() * 0.7, r() * 6.283, 0.15 + r() * 0.4); } // spears left standing in the mud
    { const z = -167.8, y = T(0.4, z); box('stone', C.granD, 0.4, y - 0.4, z, 1.7, 3.0, 0.45, 0.1, -0.06, 0); this._diya(0.3, y + 0.05, z + 0.6, true, true); } // an older stone, beyond the ring
    deadfall(8.5, -169.5, 1.2, 11, 0.7);

    // ================= H. The forest =================
    const view = (x, z) => x > 2.5 && x < 17 && z > -3 && z < 16; // kept open: the title screen's camera stands here, looking in at the fire
    const big = [];
    for (let i = 0; i < 5000 && big.length < 120; i++) {
      const x = -58 + r() * 118, z = -188 + r() * 214, sd = this.walkSd(x, z);
      if (sd < 3.0 || sd > 36 || Math.abs(z - this.zs(x)) < 2.8 || Math.hypot(x - AX, z - AZ) < 19.5 || view(x, z)) continue;
      if (x > 8 && x < 13 && Math.abs(z - POOL.z) < 12) continue; // the rock face stays bare
      if (big.some((b) => Math.hypot(b[0] - x, b[1] - z) < 6.5)) continue;
      big.push([x, z]); giant(x, z, 0.85 + r() * 0.5);
    }
    let placed = 0;
    for (let i = 0; i < 3000 && placed < 200; i++) {
      const x = -52 + r() * 108, z = -184 + r() * 208, sd = this.walkSd(x, z);
      if (sd < 2.6 || Math.abs(z - this.zs(x)) < 2.2 || Math.hypot(x - AX, z - AZ) < 16.5 || view(x, z)) continue;
      if (r() < 0.1) palm(x, z, 0.9 + r() * 0.4); else tree(x, z, 1.0 + r() * 0.7);
      placed++;
    }
    for (let i = 0, n = 0; i < 600 && n < 26; i++) { const x = -40 + r() * 84, z = -170 + r() * 186, sd = this.walkSd(x, z); if (sd < 2.4 || sd > 15 || Math.abs(z - this.zs(x)) < 2.4 || view(x, z)) continue; bamboo(x, z, 0.8 + r() * 0.5); n++; }
    for (let i = 0, n = 0; i < 900 && n < 46; i++) { const x = -34 + r() * 70, z = -168 + r() * 182, sd = this.walkSd(x, z); if (sd < 1.3 || sd > 9 || Math.abs(z - this.zs(x)) < 2.0 || view(x, z)) continue; plantain(x, z); n++; }
    for (let i = 0, n = 0; i < 4000 && n < 560; i++) { const x = -40 + r() * 84, z = -172 + r() * 190, sd = this.walkSd(x, z); if (sd < 0.7 || sd > 18 || Math.abs(z - this.zs(x)) < 1.4) continue; fern(x, z, 0.8 + r() * 0.8); n++; }
    for (let i = 0; i < 420; i++) { // rock in the slopes, mossed over
      const x = -44 + r() * 96, z = -180 + r() * 200, sd = this.walkSd(x, z); if (sd < 1.2) continue;
      const s = 0.35 + r() * (x > 6 ? 1.5 : 0.9); blob('stone', r() < 0.55 ? C.moss : r() < 0.5 ? C.basaltD : C.basalt, x, T(x, z) + s * 0.12, z, s, 0.5 + r() * 0.35, 0, 1 + r() * 0.5, 0.8 + r() * 0.4, r() * 6);
    }
    for (let i = 0, n = 0; i < 400 && n < 14; i++) { const x = -30 + r() * 62, z = -160 + r() * 170, sd = this.walkSd(x, z); if (sd < 1.6 || sd > 12 || Math.abs(z - this.zs(x)) < 3) continue; deadfall(x, z, r() * 3.14, 3 + r() * 3, 0.22 + r() * 0.2); n++; }

    // ================= I. The edge of the way =================
    // Wherever the walkable ground stops, something stands there: rock, brush, fern, here and there a log lying along it.
    const edgeAt = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.25)) return;
      const y = T(x, z), inPool = Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 2.5, inArena = Math.hypot(x - AX, z - AZ) < ARENA3.r + 2.5, q = r();
      if (inPool) { const s = 0.4 + r() * 0.5; blob('stone', r() < 0.6 ? C.moss : C.basaltD, x, y + s * 0.2, z, s, 0.6 + r() * 0.25, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); if (q < 0.3) fern(x + (r() - 0.5), z + (r() - 0.5), 0.8); return; }
      if (inArena) { // thorn and root, shoulder high
        if (q < 0.45) { const s = 0.5 + r() * 0.5; blob('stone', r() < 0.5 ? C.moss : C.basaltD, x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else for (let k = 0; k < 2; k++) blob('leaf', k ? 0x1c2c1e : 0x24361f, x + (r() - 0.5) * 0.6, y + 0.45 + k * 0.5, z + (r() - 0.5) * 0.6, 0.6 + r() * 0.35, 0.8, 1, 1, 1, r() * 6);
        return;
      }
      if (q < 0.06) { const len = 2.4 + r() * 1.8; if (this.walkSd(x + Math.sin(dir) * len / 2, z + Math.cos(dir) * len / 2) > 0.3 && this.walkSd(x - Math.sin(dir) * len / 2, z - Math.cos(dir) * len / 2) > 0.3) { deadfall(x, z, dir, len, 0.2 + r() * 0.08, false, true); return; } }
      if (q < 0.42) { const s = 0.28 + r() * 0.3; blob('stone', r() < 0.5 ? C.moss : C.basalt, x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
      else if (q < 0.85) { const s = 0.42 + r() * 0.34; blob('leaf', r() < 0.5 ? C.leaf2 : 0x2c4a2a, x, y + s * 0.45, z, s, 0.75, 1, 1, 1, r() * 6); }
      else fern(x, z, 0.9 + r() * 0.4);
    };
    for (const line of this._outline(-34, 32, -168, 14, 0.45)) {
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
    if (glow.length) { const m = new THREE.Mesh(mergeGeometries(glow, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.25, 0.75) })); scene.add(m); this.fungus = m; }
    this._grass(r, this.q.grass);
    this._decals(); this._pool(); this._stream(); this._sky(renderer); this._lights();
  }

  _terrainMesh(mats, r) {
    const x0 = -62, x1 = 66, z0 = -196, z1 = 34, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cLitter = new THREE.Color(0x2c2a1c), cMoss = new THREE.Color(0x1f2c1c), cPath = new THREE.Color(0x52412f), cMud = new THREE.Color(0x29241e), cRock = new THREE.Color(0x4a4c50), cBed = new THREE.Color(0x1b2426), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      const sp = Math.hypot(cx - POOL.x, cz - POOL.z) - POOL.r, inStream = Math.abs(cz - this.zs(cx)) < 1.5 && sp > -0.5;
      tmp.copy(cLitter).lerp(cMoss, smooth(sat(n * 1.7 - 0.35)));
      tmp.lerp(cPath, 1 - smooth(sat((sd + 1.1 + n * 0.8) / 1.3)));                                   // trodden earth along the way
      if (Math.hypot(cx - ARENA3.x, cz - ARENA3.z) < ARENA3.r + 1.2) tmp.lerp(cMud, 0.8);             // the wallow: churned mud
      if (sp < 1.5 || inStream) tmp.lerp(cBed, inStream ? 0.85 : smooth(sat(1 - (sp + 0.6) / 2.1)));
      tmp.lerp(cRock, smooth(sat((slope - 0.85) / 0.8)));
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    const far = new THREE.Mesh(new THREE.CircleGeometry(900, 40), new THREE.MeshBasicMaterial({ color: 0x070c0e })); far.rotation.x = -Math.PI / 2; far.position.set(0, -13, -80); this.scene.add(far); // the valley floor, lost in the dark
  }

  _scatterGrass(r, dens, put) {
    for (let i = 0; i < Math.floor(120000 * dens); i++) {
      const x = -40 + r() * 80, z = -170 + r() * 186, sd = this.walkSd(x, z);
      if (sd > 16) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (sd < 0) {
        if (this.wet(x, z) || (Math.hypot(x - ARENA3.x, z - ARENA3.z) < ARENA3.r - 1.2 && r() < 0.97)) continue; // none in the water, almost none in the mud
        if ((sd < -1.5 && r() < 0.85) || r() > 0.3 + patch * 0.5) continue;
        put(x, this.terrain(x, z), z, 0.18 + r() * 0.2, 0.7 + r() * 0.4);
      } else {
        if (Math.abs(z - this.zs(x)) < 1.5 || r() > 0.4 + patch * 0.9) continue;
        put(x, this.terrain(x, z) - 0.03, z, 0.4 + r() * 0.5 + Math.min(sd, 6) * 0.03, 0.65 + r() * 0.5);
      }
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA3.x, ARENA3.y + 0.16, ARENA3.z, 25, 0xff7a3a);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, ARENA3.y + 2.5, -133.2, 6.4, 5.2); // mist between the gate trees
  }
  _pool() { // the pool mirrors the fall and whoever wades through it
    this.water = this._reflector(new THREE.CircleGeometry(9.7, 40));
    this.water.position.set(POOL.x, WATER, POOL.z);
    this._waterBox = new THREE.Box3(new V3(POOL.x - 9.7, WATER - 0.1, POOL.z - 9.7), new V3(POOL.x + 9.7, WATER + 0.1, POOL.z + 9.7)); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4();
  }
  _stream() { // moving water above and below the pool: down the rock face, then away into the valley
    this.streams = []; this.fallsAt = [];
    const strip = (xa, xb) => { // built from the downstream end, so the foam runs the right way
      const P = [], U = [], S = [], I = [], w = 1.0, step = xb > xa ? 0.4 : -0.4, N = Math.round(Math.abs(xb - xa) / 0.4);
      let len = 0, py = 0;
      for (let n = 0; n <= N; n++) {
        const x = xa + n * step, z = this.zs(x), y = this.terrain(x, z) + 0.1, slope = n ? Math.abs(y - py) / 0.4 : 0;
        if (n) len += Math.hypot(0.4, y - py);
        if (slope > 1.2 && (!this.fallsAt.length || Math.abs(this.fallsAt[this.fallsAt.length - 1].x - x) > 4)) this.fallsAt.push(new V3(x - step * 3, Math.min(y, py) + 0.2, z));
        P.push(x, y, z - w, x, y, z + w); U.push(0, len, 1, len); S.push(slope, slope);
        if (n) { const k = (n - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        py = y;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('slope', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uT: { value: 0 }, uLen: { value: len } },
        vertexShader: 'attribute float slope; varying vec2 vUv; varying float vS; void main(){ vUv=uv; vS=slope; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uT,uLen; varying vec2 vUv; varying float vS;
          float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          void main(){
            float steep=smoothstep(0.15,1.2,vS);
            float v=vUv.y*0.6+uT*(0.45+steep*1.9);
            float s=n(vec2(vUv.x*5.0,v*1.6))*0.6+n(vec2(vUv.x*13.0,v*4.5))*0.4;
            float edge=smoothstep(0.0,0.25,vUv.x)*(1.0-smoothstep(0.75,1.0,vUv.x))*smoothstep(0.0,2.5,vUv.y)*smoothstep(0.0,2.5,uLen-vUv.y);
            float foam=smoothstep(0.62-steep*0.3,0.85-steep*0.25,s);
            float streak=0.55+0.45*n(vec2(vUv.x*22.0,v*0.7));
            vec3 col=mix(vec3(0.02,0.04,0.055),vec3(0.2,0.27,0.34),foam*(0.4+steep*0.6)*streak);
            gl_FragColor=vec4(col,(0.5+foam*0.4)*edge); }`,
      }));
      m.renderOrder = 3; this.scene.add(m); this.streams.push(m);
    };
    strip(8.4, 44); strip(-46, -8.4);
  }
  _backdrop() { // forest and ridge on every side; the Ghats stand highest to the east
    const g = new THREE.Group(), rr = rng(11), mat = new THREE.MeshBasicMaterial({ color: 0x080d14, fog: false }), ico = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 120; i++) {
      const a = rr() * 6.283, d = 175 + rr() * 90, h = 16 + rr() * 22, east = Math.max(0, Math.sin(a)); // far enough out that none of them reaches the level
      const m = new THREE.Mesh(ico, mat); m.position.set(Math.sin(a) * d, -8 + east * (12 + rr() * 16), Math.cos(a) * d - 80); m.scale.set(h * 1.5, h, h * 1.5); m.rotation.y = rr() * 3; g.add(m);
    }
    for (const [R, hb, hk, col, k] of [[430, 26, 100, 0x0d1226, 3.3], [720, 55, 170, 0x0a0e1e, 5.1]]) {
      const N = 120, pos = [];
      const H = (a) => hb + hk * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(a))) * (0.45 + 0.55 * fbm(a * k + R * 0.01, 7.7, 3));
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -40), ...P(v, -40), ...P(v, H(v)), ...P(u, -40), ...P(v, H(v)), ...P(u, H(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    this.scene.add(g); this.backdrop = g;
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x12302a), d: 0.021, hemi: 2.8, moon: 6.2, vol: 0.02 },
      { fog: new THREE.Color(0x143038), d: 0.014, hemi: 2.7, moon: 7.0, vol: 0.012 },
      { fog: new THREE.Color(0x1a2a22), d: 0.016, hemi: 2.5, moon: 6.6, vol: 0.016 },
      { fog: new THREE.Color(0x1c1a16), d: 0.013, hemi: 2.3, moon: 7.2, vol: 0.012 },
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    for (const m of this.streams) m.material.uniforms.uT.value = this.time;
    // the mirror is a second drawing of the scene: only near the pool, and only when it is in view
    this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.water.visible = focus.z < -56 && focus.z > -112 && this._fr.intersectsBox(this._waterBox);
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (zn < 3 && R() < dt * (zn === 1 ? 7 : 12)) { // fireflies, thick under the trees
      const a = R() * 6.28, d = 3 + R() * 18, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: (this.wet(x, z) ? WATER : this.terrain(x, z)) + 0.3 + R() * 2.4, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.075, s1: 0.06, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if (zn < 3 && R() < dt * 3.5) { // leaves coming down
      fx.alpha.spawn({ x: focus.x + (R() - 0.5) * 26, y: focus.y + 4 + R() * 5, z: focus.z + (R() - 0.5) * 26, vx: 0.25 + (R() - 0.5) * 0.5, vy: -0.6 - R() * 0.5, vz: (R() - 0.5) * 0.5, life: 8, s0: 0.06, s1: 0.06, r: 0.26, g: 0.33, b: 0.13, a: 0.75 });
    }
    if (zn < 3 && R() < dt * 2.2) { // mist lying in the hollows
      const x = focus.x + (R() - 0.5) * 34, z = focus.z + (R() - 0.5) * 34;
      fx.alpha.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 0.6, z, vx: 0.1 + (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.2, life: 8, s0: 3.5, s1: 6, r: 0.22, g: 0.32, b: 0.3, a: 0.04 });
    }
    if (Math.abs(focus.z - POOL.z) < 36) for (const f of this.fallsAt) { // spray where the water falls
      if (R() > dt * 9) continue;
      fx.alpha.spawn({ x: f.x + (R() - 0.5) * 1.2, y: f.y + R() * 0.8, z: f.z + (R() - 0.5) * 1.6, vx: (R() - 0.5) * 0.5, vy: 0.35 + R() * 0.6, vz: (R() - 0.5) * 0.4, life: 3.5, s0: 0.7, s1: 2.8, r: 0.45, g: 0.52, b: 0.6, a: 0.07 });
    }
    if (zn === 3 && R() < dt * 6) { // ash on the air over the wallow
      const a = R() * 6.28, d = R() * 15;
      fx.alpha.spawn({ x: ARENA3.x + Math.cos(a) * d, y: ARENA3.y + 0.5 + R() * 4, z: ARENA3.z + Math.sin(a) * d, vx: 0.3 + (R() - 0.5) * 0.4, vy: -0.15 - R() * 0.25, vz: (R() - 0.5) * 0.4, life: 7, s0: 0.05, s1: 0.05, r: 0.5, g: 0.5, b: 0.52, a: 0.5 });
    }
  }
}
