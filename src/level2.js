// Level 2, Kroda's Hill: drowned paddies → a courtyard manor (thotti mane) → the hill stair → the penance ground.
// Same rules as level 1: 2D walkable shapes minus obstacles, plus a height function. This one climbs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Level, Batch, M4, MOON_DIR, SKY_GLSL } from './level.js';
import { rng, fbm, noise2, lerp, sat, smooth, visualRandom } from './util.js';
import { ARECA_FROND, DISTANT_FROND } from './palm-fronds.js';
import { strawTexture } from './tex.js';

const V3 = THREE.Vector3;
export const ARENA2 = { x: 0, z: -145, r: 12.5, y: 12 };
const YARD = 1.0;               // the manor stands on a terrace above the fields
const PADDY = -0.38, WATER = -0.15; // field floor and water surface
const HALL = { x0: -9, x1: 9, z0: -77, z1: -59 }, COURT = { x0: -3.5, x1: 3.5, z0: -71.5, z1: -64.5 };
const line = (d, w) => 1 - smooth(sat((Math.abs(d) - w) / 0.9));

export class Level2 extends Level {
  _init() {
    this.arena = ARENA2;
    this.pathPts = [[0, -1], [0, -22], [8, -22], [8, -39], [0, -39], [0, -46.5]];
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 7, pad: 3 },                              // 0 threshing floor
      { t: 'p', pts: this.pathPts, w: 1.7, pad: 2.5 },                    // 1 the bund
      { t: 'r', x0: -14.6, x1: -0.4, z0: -24, z1: -5.6, pad: 1.5 },             // 2 west field, overlapping the next field across the cross-bund
      { t: 'r', x0: -8.6, x1: 7.6, z0: -38.4, z1: -22.6, pad: 1.5 },              // 3 field inside the bend
      { t: 'r', x0: -2.2, x1: 2.2, z0: -51.4, z1: -45.5, pad: 0.4 },      // 4 steps and gatehouse
      { t: 'r', x0: -11, x1: 11, z0: -58.4, z1: -50, pad: -0.2 },         // 5 front yard
      { t: 'r', x0: -1.6, x1: 1.6, z0: -60.4, z1: -57.0, pad: 0.2 },      // 6 front door
      { t: 'r', x0: HALL.x0, x1: HALL.x1, z0: HALL.z0, z1: HALL.z1, pad: -0.25 }, // 7 the hall round the court
      { t: 'r', x0: -1.6, x1: 1.6, z0: -79.4, z1: -75.6, pad: 0.2 },      // 8 back door
      { t: 'r', x0: -7, x1: 7, z0: -85.2, z1: -78, pad: 0.3 },            // 9 back garden
      { t: 'r', x0: -3.4, x1: 3.4, z0: -93.2, z1: -83.8, pad: -0.1 },     // 10 first flight
      { t: 'r', x0: -6.8, x1: 6.8, z0: -100, z1: -92, pad: 0.6 },         // 11 landing
      { t: 'r', x0: -3.4, x1: 3.4, z0: -107.2, z1: -98.8, pad: -0.1 },
      { t: 'r', x0: -6.8, x1: 6.8, z0: -114, z1: -106, pad: 0.6 },
      { t: 'r', x0: -3.4, x1: 3.4, z0: -121.2, z1: -112.8, pad: -0.1 },
      { t: 'r', x0: -6.8, x1: 6.8, z0: -129, z1: -120, pad: 0.6 },
      { t: 'r', x0: -2.2, x1: 2.2, z0: -134.2, z1: -127.8, pad: 0.3 },      // 16 last steps, under the torana
      { t: 'c', x: ARENA2.x, z: ARENA2.z, r: ARENA2.r, pad: 1.2 },        // 17 the penance ground
    ];
    this.gate = { on: false, x0: -2.6, x1: 2.6, z0: -131.5, z1: -130.7, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  // 1 on a bund or dry ground, 0 in a flooded field
  bundK(x, z) {
    let k = Math.max(1 - smooth(sat((this._sd(this.shapes[1], x, z) + 0.3) / 1.0)), 1 - smooth(sat((this._sd(this.shapes[0], x, z) + 0.4) / 1.6)));
    const wob = (noise2(x * 0.11 + 4, z * 0.11) - 0.5) * 1.4;
    for (const bx of [z > -22 ? -15 : -9, -30, -45, -60]) k = Math.max(k, line(x - bx + wob, 0.3));
    for (const bz of [13, -5, -22, -39]) k = Math.max(k, line(z - bz + wob, 0.3));
    k = Math.max(k, line(x - 18 + wob * 0.5, 0.5));
    return Math.max(k, smooth(sat((x - 18.5) / 1.5)), smooth(sat((-43.6 - z) / 1.6)), smooth(sat((z - 26) / 3)));
  }
  stairY(z) {
    if (z > -85) return YARD;
    if (z > -92) return lerp(YARD, 4.5, (-85 - z) / 7);
    if (z > -100) return 4.5;
    if (z > -106) return lerp(4.5, 7.5, (-100 - z) / 6);
    if (z > -114) return 7.5;
    if (z > -120) return lerp(7.5, 10.5, (-114 - z) / 6);
    if (z > -129) return 10.5;
    if (z > -132) return lerp(10.5, 12, (-129 - z) / 3);
    return 12;
  }
  // the spur the stair climbs: terrace of the manor, then up to the summit, then away down the far side
  profile(z) {
    if (z > -84) return YARD;
    if (z > -134) return lerp(YARD, 12, smooth(sat((-84 - z) / 50)) * 0.35 + sat((-84 - z) / 50) * 0.65);
    return lerp(12, 3, smooth(sat((-162 - z) / 24)));
  }
  streamX(z) { return 10.9 + (noise2(z * 0.13, 7) - 0.5) * 1.4; }
  bedY(z) { const st = (a, zc) => a * smooth(sat((zc - z) / 1.3 + 0.5)); return 0.35 + st(3.2, -88.5) + st(3.0, -103) + st(3.0, -117) + st(1.6, -131); }
  terrain(x, z) {
    const n = fbm(x * 0.07 + 3.1, z * 0.07 + 1.7, 4), n2 = noise2(x * 0.33, z * 0.33) - 0.5;
    const k = this.bundK(x, z);
    const east = smooth(sat((x - 20) / 28));
    let low = lerp(PADDY, 0.03 + n2 * 0.1, k) + smooth(sat(1 - Math.hypot(x, z - 5) / 7.6)) * 0.3 + east * (4 + n * 7);
    const t = smooth(sat((-45.6 - z) / 2.6));
    if (t <= 0) return low;
    // hill
    const P = this.profile(z), ax = Math.abs(x);
    const west = smooth(sat((-x - 15) / 22)), eastH = smooth(sat((x - 13) / 30));
    const built = z > -85.5 ? smooth(sat((ax - 12.5) / 2)) : z > -133 ? smooth(sat((ax - 7.6) / 1.6)) : smooth(sat((Math.hypot(x, z + 145) - 15.2) / 2.5));
    const under = z > -85.5 ? YARD - 0.06 : z > -133 ? Math.min(P - 0.45, this.stairY(z) - 0.3) : 11.5; // ground hidden under floors, steps and the summit slab
    let hill = lerp(under, lerp(P, -0.25, west) + eastH * (8 + n * 9) + (n - 0.5) * 2.2 + n2 * 0.5, built);
    const gk = line(x - this.streamX(z), 0.75) * sat((-86.5 - z) / 2) * sat((z + 135.5) / 3); // the stream's bed: pools level with the landings, falls between
    if (gk > 0) hill = lerp(hill, this.bedY(z), gk);
    return lerp(low, hill, t);
  }
  height(x, z) {
    if (z < -85) return this.stairY(z);
    if (z < -48.5) return x > COURT.x0 && x < COURT.x1 && z > COURT.z0 && z < COURT.z1 ? YARD - 0.22 : YARD;
    if (z < -46) return lerp(Math.max(0, this.terrain(x, -46)), YARD, (-46 - z) / 2.5);
    return this.terrain(x, z);
  }
  zone(z) { return z > -58.6 ? 0 : z > -79 ? 1 : z > -130.6 ? 2 : 3; }
  wet(x, z) { return z > -44 && this.terrain(x, z) < WATER - 0.03; }
  surface(x, z) { return z > -46 ? 0 : 1; }
  ground(x, z) { return this.walkSd(x, z) < 1.2 ? Math.max(this.height(x, z), this.terrain(x, z)) : this.terrain(x, z); }
  ambience(zn) { return [0, 1, 1, 3][zn]; }
  // roofs the camera must stay under
  ceil(x, z) {
    if (Math.abs(x) < 3 && (Math.abs(z + 58.7) < 1.1 || Math.abs(z + 77.3) < 1.1)) return YARD + 2.45;
    if (z < HALL.z1 + 0.6 && z > HALL.z0 - 0.6 && Math.abs(x) < 9.6) return x > COURT.x0 - 0.4 && x < COURT.x1 + 0.4 && z > COURT.z0 - 0.4 && z < COURT.z1 + 0.4 ? 99 : YARD + 4.05;
    if (Math.abs(x) < 3.2 && Math.abs(z + 49.8) < 1.4) return YARD + 2.85;
    return 99;
  }
  camOK(x, y, z) { return y < this.ceil(x, z) && super.camOK(x, y, z); }
  arrowStop(x, y, z) { for (const b of this.boxes) if (!b.dyn && y < b.top && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true; return false; }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261121), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, pillar, brokenPillar, addFire, lampPost, brazier, tree, banyan, hip, tiledRoof, palm, nagaKatte, log, rock, dhuni, lampTower } = this._kit(B, r);
    const WOOD = 0x33241a, WOOD2 = 0x4a3324, STRAW = 0x8a7440, BRASS = 0xb08a3e;

    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const areca = (x, z, s = 1) => { // betel-nut palm: a thin straight stem and a small crown
      const y = this.terrain(x, z) - 0.3, h = (8.5 + r() * 4) * s, lean = (r() - 0.5) * 0.08;
      const yaw = r() * 6;
      cyl('bark', 0x4b4a40, x, y, z, 0.055 * s, 0.085 * s, h, 5, yaw, lean, lean);
      const crown = new V3(0, h / 2, 0).applyMatrix4(M4(x, y + h / 2, z, yaw, 1, 1, 1, lean, lean));
      const nf = 7 + Math.floor(r() * 3);
      for (let i = 0; i < nf; i++) {
        const a = (i / nf) * 6.283 + r() * 0.5, droop = 0.95 + r() * 0.7, len = (1.5 + r() * 0.6) * s;
        const pitch = droop - Math.PI / 2 - (i < 2 ? 0.26 : 0);
        B.add('leaf', ARECA_FROND, M4(crown.x, crown.y, crown.z, a, 0.39 * s, len, len, pitch), i % 2 ? 0x345437 : 0x465e39, 0.14);
      }
      blob('leaf', 0x6a5a22, crown.x, crown.y - 0.22 * s, crown.z, 0.16 * s, 1.5, 0);
    };
    const banana = (x, z) => {
      const y = this.terrain(x, z) - 0.1, fg = new THREE.ConeGeometry(0.34, 1, 4);
      for (let k = 0; k < 3; k++) {
        const ox = x + (r() - 0.5) * 0.9, oz = z + (r() - 0.5) * 0.9, h = 1.5 + r() * 1.1;
        cyl('leaf', 0x39502c, ox, y, oz, 0.09, 0.13, h, 6);
        for (let i = 0; i < 5; i++) { const a = r() * 6.283, droop = 0.5 + r() * 0.8, len = 1.5 + r() * 0.7; B.add('leaf', fg, M4(ox + Math.sin(a) * Math.sin(droop) * len / 2, y + h + Math.cos(droop) * len / 2 - 0.1, oz + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.6, len, 0.12, droop, 0), i % 2 ? 0x2f4a2a : 0x3a5a30, 0.18); }
      }
    };
    const scarecrow = (x, z, ry, solid = false) => {
      const y = this.terrain(x, z) - 0.2;
      cyl('bark', WOOD, x, y, z, 0.035, 0.045, 2.3, 5, 0, 0.04, 0.02);
      log('bark', WOOD, x, y + 1.72, z, 0.03, 0.03, 1.7, 5, ry + Math.PI / 2);
      B.add('cloth', new THREE.ConeGeometry(0.42, 1.0, 6, 1, true), M4(x, y + 1.35, z, ry, 1, 1, 0.5), 0x4a3a2c, 0.2);
      B.add('stone', new THREE.SphereGeometry(0.19, 8, 6), M4(x, y + 2.15, z, ry, 1, 0.95, 1), 0x6a4634, 0.12); // an upturned pot for a head
      for (const sx of [-1, 1]) B.add('cloth', new THREE.PlaneGeometry(0.3, 0.55), M4(x + Math.cos(ry) * sx * 0.72, y + 1.45, z - Math.sin(ry) * sx * 0.72, ry, 1, 1, 1, 0, sx * 0.2), 0x4a3a2c, 0.2);
      if (solid) circle(x, z, 0.3, y + 2.4);
    };
    const haystack = (x, z, s = 1) => {
      const y = this.terrain(x, z) - 0.1, color = 0xae9f77;
      B.add('straw', new THREE.CylinderGeometry(0.95 * s, 1.25 * s, 1.5 * s, 9), M4(x, y + 0.75 * s, z, r() * 3), color, 0.07, null);
      const cone = new THREE.ConeGeometry(1.15 * s, 1.5 * s, 9);
      const uv = cone.attributes.uv, side = cone.groups[0], index = cone.index.array;
      // Give each side triangle a centered tip so the straw runs towards the crown.
      for (let i = side.start; i < side.start + side.count; i += 3) {
        uv.setX(index[i + 2], (uv.getX(index[i]) + uv.getX(index[i + 1])) / 2);
      }
      B.add('straw', cone, M4(x, y + 2.25 * s, z, r() * 3), color, 0.07, null);
      cyl('bark', WOOD, x, y + 2.7 * s, z, 0.03, 0.04, 0.9 * s, 5);
      circle(x, z, 1.25 * s, y + 3 * s);
    };
    const pot = (x, y, z, s = 1, col = BRASS, key = 'metal') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    const hangLamp = (x, yTop, z, drop = 1.5, lit = true) => { // brass lamp on a chain
      cyl('metal', 0x3a3531, x, yTop - drop, z, 0.012, 0.012, drop, 4);
      B.add('metal', new THREE.CylinderGeometry(0.2, 0.09, 0.12, 8), M4(x, yTop - drop - 0.06, z), BRASS, 0.1);
      B.add('metal', new THREE.ConeGeometry(0.06, 0.2, 6), M4(x, yTop - drop - 0.22, z, 0, 1, 1, 1, Math.PI), BRASS, 0.1);
      const f = addFire(x, yTop - drop + 0.02, z, 0.28, { on: lit, intensity: 16, dist: 13, rate: 16, cast: false });
      return f;
    };
    // laterite wall with a base course and a tiled coping
    const lwall = (x0, x1, z0, z1, h, y = YARD, coping = true, col = C.sand) => {
      const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box(col === C.sand ? 'stone' : 'bark', col, cx, y - 1.2, cz, w, h + 1.2, d, 0, 0, 0, col === C.sand ? undefined : 0.05);
      if (col !== C.sand) box('stone', C.sand, cx, y - 1.2, cz, w + 0.06, 2.2, d + 0.06);
      box('stone', C.sandD, cx, y - 0.1, cz, w + 0.16, 0.5, d + 0.16);
      if (coping) { box('stone', C.tile, cx, y + h, cz, w + 0.36, 0.13, d + 0.36, 0, 0, 0, 0.16); box('stone', C.tile, cx, y + h + 0.13, cz, w > d ? w + 0.2 : w * 0.45, 0.12, w > d ? d * 0.45 : d + 0.2, 0, 0, 0, 0.16); }
    };
    const woodPost = (x, y, z, h, s = 0.8, collide = true) => { pillar(x, y, z, h, WOOD2, s, false, 'bark'); if (collide) circle(x, z, 0.36 * s + 0.04, y + h); };
    const menhir = (x, z, h, w, ry, lean = 0) => { const y = this.terrain(x, z) - 0.5; B.add('bark', new THREE.CylinderGeometry(w * 0.3, w * 0.55, h + 0.5, 5), M4(x, y + (h + 0.5) / 2, z, ry, 1.2, 1, 0.6, lean, (r() - 0.5) * 0.12), r() < 0.5 ? 0x6c6e76 : 0x55575e, 0.16); };

    // ================= A. The threshing floor =================
    dhuni(0, null, 3.2, 'kana', 'Homa of the Threshing Floor');
    haystack(-4.9, 8.6, 1.0); haystack(5.3, 7.4, 0.85);
    { // a stone roller left on the floor
      const y = this.terrain(3.9, 1.2); log('stone', C.gran, 3.9, y + 0.33, 1.2, 0.33, 0.33, 1.3, 10, 0.7); circle(3.9, 1.2, 0.6, y + 0.8);
    }
    banyan(-11.5, 11.5, 1.15); nagaKatte(-7.6, 10.4, 2.3);
    lampPost(2.4, -0.6); lampPost(-2.2, 10.9, null, false);
    for (const [x, z, ry] of [[-5.9, 2.2, 0.5], [6.4, 3.0, -0.4]]) { const y = this.terrain(x, z); cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 4.2, 5, 0, 0.04, 0.03); this._flag(x, y + 3.0, z, ry, 1.5, 0.8, C.saffron); circle(x, z, 0.15, y + 4); }

    // ================= B. The drowned paddies =================
    scarecrow(-7.6, -12.8, 0.4, true); scarecrow(1.8, -31.5, -0.5, true); scarecrow(-22, -11, 1.0); scarecrow(-24, -30, 0.2); scarecrow(12.5, -30, -1.2); scarecrow(-37, 2, 0.6);
    { // watch-hut on stilts beyond the west field, a lamp left burning in it
      const x = -17.2, z = -13.4, y = this.terrain(x, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('bark', WOOD, x + sx * 0.9, y - 0.3, z + sz * 0.9, 0.05, 0.06, 4.1, 5, 0, sz * 0.03, -sx * 0.03);
      box('bark', WOOD2, x, y + 1.7, z, 2.3, 0.1, 2.3);
      B.add('bark', new THREE.ConeGeometry(2.1, 1.5, 4, 1, false, Math.PI / 4), M4(x, y + 4.35, z), STRAW, 0.16);
      for (let i = 0; i < 4; i++) log('bark', WOOD, x + (i < 2 ? 0 : i === 2 ? -1 : 1) * 0.9, y + 0.9, z + (i >= 2 ? 0 : i === 0 ? -1 : 1) * 0.9, 0.025, 0.025, 1.9, 4, i < 2 ? Math.PI / 2 : 0, 0.5);
      this._diya(x + 0.3, y + 1.86, z + 0.5, true); pot(x - 0.5, y + 1.8, z - 0.4, 0.6, 0x6a4634, 'stone');
    }
    for (let i = 0; i < 26; i++) { const z = 12 - i * 2.3 + (r() - 0.5), x = 18.6 + (r() - 0.5) * 0.9; if (z < -44) break; areca(x, z, 0.9 + r() * 0.3); }
    for (let i = 0; i < 16; i++) { const x = -44 + i * 3.9 + (r() - 0.5), z = 13.2 + (r() - 0.5) * 0.8; if (Math.abs(x) < 9) continue; areca(x, z, 0.9 + r() * 0.3); }
    for (const [x, z] of [[-15.4, -4.6], [-15.6, -22.4], [-30.3, -5.4], [-29.6, -22], [-9.4, -39.4], [-30.4, -39], [-45, -21.6], [17.6, -5.2], [-15, 13.4], [17.9, -39.2], [-45.2, 12.6], [-60, -5]]) palm(x, z, 1.0 + r() * 0.25);
    for (const [x, z] of [[19.6, -14], [20.4, 2], [-10.2, -43.2], [10.8, -43.6], [20.2, -30.5], [-16.3, 9.5]]) banana(x, z);
    lampPost(-1.95, -21.2); lampPost(9.9, -23.2, null, false); lampPost(9.9, -40.2); lampPost(-1.9, -40.6, null, false);
    { // keep the wooden bead above the floodwater
      const x = -12.6, z = -19.4, base = this.terrain(x, z) - 0.1, top = WATER + 0.3;
      cyl('stone', C.basaltD, x, base, z, 0.46, 0.53, top - base, 7, 0.3);
      circle(x, z, 0.46, top);
      this._pickup(x, top, z, 'bead');
    }
    { // boundary stone the bead was left at
      const x = -13.3, z = -20.3, y = this.terrain(x, z);
      box('stone', C.basalt, x, y - 0.2, z, 0.5, 1.25, 0.18, 0.7, 0.06, 0);
      circle(x, z, 0.3, y + 1.2);
      this._diya(x + 0.025, y + 1.1, z + 0.03, true);
    }
    for (let i = 0; i < 70; i++) { // stones along the bunds
      const x = -18 + r() * 38, z = -44 + r() * 54, sd = this.walkSd(x, z);
      if (sd < 0.3 || sd > 1.3 || this.bundK(x, z) < 0.8) continue;
      rock(x, z, 0.2 + r() * 0.3, r() < 0.4 ? C.moss : C.basalt);
    }

    // ================= C. Steps, gatehouse, front yard =================
    for (let i = 0; i < 5; i++) box('stone', i % 2 ? C.sand : C.sandD, 0, -0.6, -46.25 - i * 0.5, 4.6, 0.6 + (i + 0.5) * 0.2, 0.5, 0, 0, 0, 0.06);
    for (const sx of [-1, 1]) { box('stone', C.sandD, sx * 2.75, -0.6, -47.3, 0.9, 2.3, 3.2); wall(sx * 2.3, sx * 3.2, -48.9, -45.7, 2); }
    box('stone', C.sandD, 0, YARD - 0.5, -54, 23.6, 0.5, 9.4, 0, 0, 0, 0.05); // the yard's packed floor
    lwall(-12.2, -2.6, -50.1, -49.5, 2.5); lwall(2.6, 12.2, -50.1, -49.5, 2.5);
    lwall(-12.2, -11.6, -58.7, -49.5, 2.5); lwall(11.6, 12.2, -58.7, -49.5, 2.5);
    wall(-12.2, -2.2, -50.2, -49.4, YARD + 2.6); wall(2.2, 12.2, -50.2, -49.4, YARD + 2.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) woodPost(sx * 2.45, YARD, -49.8 + sz * 0.95, 3.0, 0.7, false);
    box('bark', WOOD, 0, YARD + 3.0, -49.8, 5.8, 0.16, 2.6); tiledRoof(0, YARD + 3.16, -49.8, 5.4, 2.4, 1);
    for (let i = 0; i < 14; i++) { const x = -9.5 + r() * 19, z = -57.5 + r() * 6.5; box('stone', r() < 0.5 ? C.gran : C.granD, x, YARD - 0.02, z, 1.2 + r() * 1.3, 0.04, 1.0 + r() * 1.2, 0, 0, 0, 0.2); }
    { // the well
      const x = 7.2, z = -54.2;
      B.add('stone', new THREE.CylinderGeometry(1.0, 1.05, 0.85, 14, 1, true), M4(x, YARD + 0.42, z), C.sand, 0.1); B.add('stone', new THREE.CylinderGeometry(0.78, 0.78, 0.85, 14, 1, true), M4(x, YARD + 0.42, z, 0, -1, 1, 1), C.sandD, 0.1);
      B.add('stone', new THREE.RingGeometry(0.78, 1.0, 14), M4(x, YARD + 0.85, z, 0, 1, 1, 1, -Math.PI / 2, 0), C.sandD, 0.1);
      B.add('stone', new THREE.CircleGeometry(0.78, 14), M4(x, YARD + 0.12, z, 0, 1, 1, 1, -Math.PI / 2, 0), 0x08090c, 0.02);
      for (const sx of [-1, 1]) cyl('bark', WOOD, x + sx * 1.05, YARD, z, 0.05, 0.06, 2.3, 5);
      log('bark', WOOD, x, YARD + 2.25, z, 0.045, 0.045, 2.5, 5, Math.PI / 2); B.add('bark', new THREE.CylinderGeometry(0.16, 0.16, 0.1, 8), M4(x, YARD + 2.05, z, 0, 1, 1, 1, 0, Math.PI / 2), WOOD2, 0.1);
      circle(x, z, 1.15, YARD + 1);
    }
    pot(-8.8, YARD, -51.3, 1.1, 0x6a4634, 'stone'); pot(-9.7, YARD, -52.1, 0.8, 0x6a4634, 'stone'); circle(-9.2, -51.7, 0.7, YARD + 0.7);
    brazier(-3.4, YARD, -57.3, true, { intensity: 24, dist: 16 }); brazier(3.4, YARD, -57.3, false);
    palm(-15.2, -53.5, 1.1, null, 0.6); palm(15.4, -56, 1.15, null, 0.8); banana(-13.8, -47.4); banana(14, -48);

    // ================= D. The manor: a hall round a court open to the sky =================
    const X = 9.6, Z0 = -58.7, Z1 = -77.3, WH = 4.5;
    box('stone', 0x5e2a1c, 0, YARD - 0.6, -68, 20.4, 0.6, 19.8, 0, 0, 0, 0.05);                                  // red-oxide floor
    box('stone', C.granD, 0, YARD - 0.62, -68, 7, 0.4, 7, 0, 0, 0, 0.06);                                       // sunken court (top at YARD-0.22)
    for (const [x, z, w, d] of [[0, COURT.z1 + 0.18, 7.7, 0.36], [0, COURT.z0 - 0.18, 7.7, 0.36], [COURT.x0 - 0.18, -68, 0.36, 7], [COURT.x1 + 0.18, -68, 0.36, 7]]) box('stone', C.gran, x, YARD - 0.3, z, w, 0.34, d);
    const LIME = 0x9c9482;
    for (const z of [Z0, Z1]) { wall(-X - 0.3, -1.55, z - 0.3, z + 0.3, YARD + WH); wall(1.55, X + 0.3, z - 0.3, z + 0.3, YARD + WH); }
    wall(-X - 0.3, -X + 0.3, Z1, Z0, YARD + WH); wall(X - 0.3, X + 0.3, Z1, Z0, YARD + WH);
    lwall(-X - 0.3, -1.5, Z0 - 0.3, Z0 + 0.3, WH, YARD, false, LIME); lwall(1.5, X + 0.3, Z0 - 0.3, Z0 + 0.3, WH, YARD, false, LIME);
    lwall(-X - 0.3, -1.5, Z1 - 0.3, Z1 + 0.3, WH, YARD, false, LIME); lwall(1.5, X + 0.3, Z1 - 0.3, Z1 + 0.3, WH, YARD, false, LIME);
    lwall(-X - 0.3, -X + 0.3, Z1, Z0, WH, YARD, false, LIME); lwall(X - 0.3, X + 0.3, Z1, Z0, WH, YARD, false, LIME);
    for (const z of [Z0, Z1]) { // doors: wooden frame, laterite above the lintel
      box('bark', LIME, 0, YARD + 2.75, z, 3.0, WH - 2.75, 0.6, 0, 0, 0, 0.05); box('bark', WOOD, 0, YARD + 2.55, z, 3.3, 0.22, 0.8);
      for (const sx of [-1, 1]) box('bark', WOOD, sx * 1.42, YARD, z, 0.2, 2.6, 0.72);
      box('stone', C.gran, 0, YARD - 0.05, z, 2.7, 0.1, 1.0);
    }
    // posts round the court, beams over them, a plank ceiling over the hall
    const PZ = [COURT.z1 + 0.42, COURT.z0 - 0.42], PX = [COURT.x0 - 0.42, COURT.x1 + 0.42];
    for (const z of PZ) for (const x of [PX[0], -1.3, 1.3, PX[1]]) woodPost(x, YARD, z, 3.75);
    for (const x of PX) for (const z of [-66.7, -69.3]) woodPost(x, YARD, z, 3.75);
    for (const z of PZ) box('bark', WOOD, 0, YARD + 3.75, z, 8.6, 0.3, 0.34); for (const x of PX) box('bark', WOOD, x, YARD + 3.75, -68, 0.34, 0.3, 8.2);
    for (let i = -4; i <= 4; i++) { if (Math.abs(i) < 2) continue; box('bark', WOOD, i * 2.15, YARD + 3.95, -68, 0.2, 0.26, 18.4); }
    for (const z of [-60.9, -62.9, -73.1, -75.1]) box('bark', WOOD, 0, YARD + 3.95, z, 8.2, 0.26, 0.2);
    const CY = YARD + 4.2; // ceiling: four slabs round the opening
    box('bark', 0x241a13, 0, CY, (Z0 + PZ[0]) / 2 - 0.1, 19.4, 0.14, Z0 - PZ[0] + 0.5); box('bark', 0x241a13, 0, CY, (Z1 + PZ[1]) / 2 + 0.1, 19.4, 0.14, PZ[1] - Z1 + 0.5);
    box('bark', 0x241a13, (-X + PX[0]) / 2 - 0.1, CY, -68, PX[0] + X + 0.5, 0.14, 8.4); box('bark', 0x241a13, (X + PX[1]) / 2 + 0.1, CY, -68, X - PX[1] + 0.5, 0.14, 8.4);
    { // tiled roof: out to the eaves, and in toward the court so the rain falls there
      const y0 = YARD + WH, w = 2 * X + 3.0, d = Z0 - Z1 + 3.0, rk = 0.6, h = 2.5;
      box('stone', C.wood, 0, y0, -68 + (d / 2 - 0.9), w, 0.14, 1.8); box('stone', C.wood, 0, y0, -68 - (d / 2 - 0.9), w, 0.14, 1.8); box('stone', C.wood, w / 2 - 0.9, y0, -68, 1.8, 0.14, d); box('stone', C.wood, -(w / 2 - 0.9), y0, -68, 1.8, 0.14, d);
      B.add('stone', new THREE.CylinderGeometry(rk, 1, 1, 4, 1, true, Math.PI / 4), M4(0, y0 + 0.14 + h / 2, -68, 0, w / 1.414, h, d / 1.414), C.tile, 0.16, 0.6);
      const ik = (COURT.x1 + 0.9) * 2 / (w * rk); // inner slope: from the ridge down to the edge of the opening
      B.add('stone', new THREE.CylinderGeometry(rk, rk * ik, 1, 4, 1, true, Math.PI / 4), M4(0, y0 - 0.1 + (h + 0.24) / 2, -68, 0, -w / 1.414, h + 0.24, d / 1.414), 0x7e3a22, 0.16, 0.6);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) cyl('stone', C.gold, sx * w * rk / 2, y0 + h + 0.1, -68 + sz * d * rk / 2, 0.04, 0.16, 0.55, 8);
    }
    // the tulasi in the court
    box('stone', C.sandD, 0, YARD - 0.22, -68, 1.5, 0.3, 1.5); box('stone', C.sand, 0, YARD + 0.08, -68, 1.1, 0.75, 1.1); box('stone', C.sandD, 0, YARD + 0.83, -68, 1.3, 0.14, 1.3);
    for (let i = 0; i < 5; i++) blob('leaf', i % 2 ? 0x2f5a30 : 0x24482a, (r() - 0.5) * 0.4, YARD + 1.08 + r() * 0.4, -68 + (r() - 0.5) * 0.4, 0.2 + r() * 0.12, 0.9, 1);
    this._diya(0, YARD + 0.86, -67.45, true); circle(0, -68, 0.95, YARD + 1.6);
    // things left in the hall
    hangLamp(-6.4, CY, -62.2, 1.5, true); hangLamp(6.4, CY, -73.8, 1.5, true); hangLamp(6.4, CY, -62.2, 1.5, false);
    for (const [x, z, s] of [[8.2, -60.2, 1.2], [7.3, -59.9, 0.9], [8.4, -61.1, 0.8], [-8.3, -75.9, 1.15], [-7.5, -76.2, 0.8]]) pot(x, YARD, z, s);
    circle(7.9, -60.4, 0.85, YARD + 0.8); circle(-8, -76, 0.75, YARD + 0.8);
    { // a swing-cot hung from the beams in the west hall
      const x = -6.6, z = -68.6; box('bark', WOOD2, x, YARD + 0.62, z, 1.2, 0.09, 2.5);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('metal', 0x3a3531, x + sx * 0.52, YARD + 0.7, z + sz * 1.15, 0.012, 0.012, CY - YARD - 0.7, 4);
      wall(x - 0.6, x + 0.6, z - 1.25, z + 1.25, YARD + 1);
    }
    box('bark', WOOD2, 7.9, YARD, -67.2, 1.1, 0.7, 2.0); box('bark', WOOD, 7.9, YARD + 0.7, -67.2, 1.2, 0.08, 2.1); wall(7.35, 8.5, -68.25, -66.15, YARD + 0.9); // a chest
    this._pickup(7.7, YARD, -75.6, 'soma');
    for (const [x, z, on] of [[-9.25, -64, true], [-9.25, -72, false], [9.25, -70.5, true], [9.25, -62.6, false], [-4.6, -77, true], [4.6, -59, false]]) {
      const sx = Math.abs(x) > 9 ? Math.sign(x) : 0, sz = sx ? 0 : (z < -70 ? -1 : 1);
      box('stone', 0x18181c, x + sx * 0.02, YARD + 1.3, z + sz * 0.02, sx ? 0.14 : 0.8, 0.9, sx ? 0.8 : 0.14);
      this._diya(x - sx * 0.12, YARD + 1.4, z - sz * 0.12, on); box('stone', C.sandD, x - sx * 0.1, YARD + 1.26, z - sz * 0.1, sx ? 0.34 : 0.9, 0.08, sx ? 0.9 : 0.34);
    }

    // ================= E. Back garden =================
    box('stone', C.sandD, 0, YARD - 0.5, -81.6, 15.4, 0.5, 7.4, 0, 0, 0, 0.05);
    lwall(-7.9, -7.3, -85.3, -77.6, 1.5); lwall(7.3, 7.9, -85.3, -77.6, 1.5);
    lwall(-7.9, -3.6, -85.6, -85.0, 1.5); lwall(3.6, 7.9, -85.6, -85.0, 1.5);
    dhuni(-4.3, YARD, -81.6, 'manor', 'Homa of the Back Garden');
    lampPost(4.9, -84.0, YARD); banana(11.5, -80.5); banana(-11, -83);
    pot(5.6, YARD, -79.2, 1.0, 0x6a4634, 'stone'); circle(5.6, -79.2, 0.45, YARD + 0.6);

    // ================= F. The hill stair =================
    const FL = [[-85, YARD, 4.5, 7], [-100, 4.5, 7.5, 6], [-114, 7.5, 10.5, 6]];
    for (const [z0, y0, y1, run] of FL) {
      const n = Math.round(run / 0.5), rise = (y1 - y0) / n;
      for (let i = 0; i < n; i++) box('stone', i % 2 ? C.basalt : C.basaltD, 0, y0 - 1.4 + (i - 0.5) * rise, z0 - i * 0.5 - 0.25, 7.2, 1.4 + rise, 0.5, 0, 0, 0, 0.06);
      for (const sx of [-1, 1]) { // stepped cheeks either side of the flight
        box('stone', C.sand, sx * 5.4, y0 - 2, z0 - run * 0.25, 3.8, 2 + (y1 - y0) * 0.5 + 1.0, run * 0.5 + 0.02, 0, 0, 0, 0.06);
        box('stone', C.sand, sx * 5.4, y0 - 2, z0 - run * 0.75, 3.8, 2 + (y1 - y0) * 1.0 + 1.0, run * 0.5 + 0.02, 0, 0, 0, 0.06);
        box('stone', C.sandD, sx * 5.4, y0 + (y1 - y0) * 0.5 + 1.0, z0 - run * 0.25, 4.0, 0.16, run * 0.5 + 0.2); box('stone', C.sandD, sx * 5.4, y1 + 1.0, z0 - run * 0.75, 4.0, 0.16, run * 0.5 + 0.2);
      }
    }
    for (const [zc, y, len] of [[-96, 4.5, 8], [-110, 7.5, 8], [-124.5, 10.5, 9]]) {
      box('stone', C.basaltD, 0, y - 2.4, zc, 14.6, 2.4, len, 0, 0, 0, 0.05);
      for (let i = 0; i < 9; i++) { const x = -6 + r() * 12, z = zc + (r() - 0.5) * (len - 1.4); box('stone', r() < 0.5 ? C.basalt : C.gran, x, y - 0.02, z, 1.3 + r() * 1.4, 0.04, 1.1 + r() * 1.2, 0, 0, 0, 0.2); }
      // west parapet, worn but unbroken; the valley lies beyond it
      for (let i = 0; i < Math.floor(len / 1.1); i++) { const worn = r() < 0.2; box('stone', i % 2 ? C.sand : C.sandD, -7.05, y, zc + len / 2 - 0.55 - i * 1.1, 0.5, worn ? 0.7 : 0.8 + r() * 0.25, 1.0, 0, 0, 0, 0.1); }
      box('stone', C.sand, 7.1, y, zc, 0.36, 0.9, len, 0, 0, 0, 0.06); box('stone', C.sandD, 7.1, y + 0.9, zc, 0.52, 0.1, len); // balustrade above the stream
    }
    lampPost(-5.9, -93.0, 4.5); lampPost(5.9, -99.0, 4.5, false); lampPost(5.9, -107.0, 7.5); lampPost(-5.9, -113.0, 7.5, false); lampPost(5.9, -121.2, 10.5);
    lampTower(-5.6, 7.5, -107.4);
    brokenPillar(5.6, 4.5, -93.2, 1.7); brokenPillar(-5.7, 10.5, -121.0, 2.4);
    brazier(-5.4, 10.5, -127.4, true, { intensity: 24, dist: 16 });
    dhuni(4.6, 10.5, -126.2, 'stair', 'Homa of the Last Landing');
    for (const [x, y, z, s] of [[-5.9, 4.5, -98.9, 0.5], [3.1, 7.5, -112.9, 0.45], [6.1, 7.5, -108.3, 0.4], [-3.4, 10.5, -121.2, 0.4]]) blob('stone', C.basaltD, x, y + s * 0.3, z, s, 0.6, 0, 1.2, 1, r() * 6);
    // last steps and the torana
    for (let i = 0; i < 6; i++) box('stone', i % 2 ? C.basalt : C.basaltD, 0, 10.5 - 1.5 + (i - 0.5) * 0.25, -129.25 - i * 0.5, 5.2, 1.5 + 0.25, 0.5, 0, 0, 0, 0.06);
    for (const sx of [-1, 1]) {
      box('stone', C.basalt, sx * 3.5, 9, -130.6, 2.2, 3.6, 4.0, 0, 0, 0, 0.06); wall(sx * 2.4, sx * 4.6, -132.6, -128.6, 13.2);
      pillar(sx * 3.0, 12.4, -131.1, 4.4, C.gran, 1.15, false);
    }
    box('stone', C.gran, 0, 16.75, -131.1, 8.4, 0.42, 1.0); box('stone', C.granD, 0, 17.4, -131.1, 9.6, 0.34, 0.8);
    for (const sx of [-1, 1]) { box('stone', C.granD, sx * 4.95, 17.66, -131.1, 0.7, 0.3, 0.8, 0, 0, sx * 0.5); box('stone', C.gran, sx * 3.0, 17.17, -131.1, 0.5, 0.26, 0.9); }
    B.add('metal', new THREE.CylinderGeometry(0.1, 0.22, 0.34, 8, 1, true), M4(0, 16.3, -131.1), BRASS, 0.1); cyl('metal', 0x3a3531, 0, 16.47, -131.1, 0.012, 0.012, 0.3, 4); // a bell under the lintel

    // ================= G. The penance ground =================
    const AX = ARENA2.x, AZ = ARENA2.z, AY = ARENA2.y;
    B.add('stone', new THREE.CylinderGeometry(15.0, 15.6, 1.6, 44), M4(AX, AY - 0.8, AZ), C.basaltD, 0.07);
    B.add('stone', new THREE.CylinderGeometry(3.3, 3.5, 0.12, 24), M4(AX, AY + 0.06, AZ), C.gran, 0.05);
    for (let i = 0; i < 20; i++) { const a = r() * 6.283, d = 4.5 + r() * 9.5; box('stone', r() < 0.5 ? C.basalt : C.granD, AX + Math.sin(a) * d, AY - 0.02, AZ + Math.cos(a) * d, 1.6 + r() * 2.2, 0.04, 1.3 + r() * 1.8, r() * 3, 0, 0, 0.2); }
    for (let i = 0; i < 14; i++) { // standing stones ring the ground
      const a = (i / 14) * Math.PI * 2 + 0.224, x = AX + Math.sin(a) * 14.2, z = AZ + Math.cos(a) * 14.2;
      if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue;
      const h = 2.4 + r() * 2.3; B.add('bark', new THREE.CylinderGeometry(0.34 + r() * 0.2, 0.62 + r() * 0.2, h, 5), M4(x, AY - 0.3 + h / 2, z, a + (r() - 0.5) * 0.6, 1.25, 1, 0.62, (r() - 0.5) * 0.14, (r() - 0.5) * 0.1), i % 2 ? 0x6c6e76 : 0x55575e, 0.16);
      if (i % 3 === 0) this._diya(AX + Math.sin(a) * 13.3, AY + 0.07, AZ + Math.cos(a) * 13.3, true, true);
    }
    for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 13.3 + r() * 1.5; if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0) continue; blob('stone', r() < 0.5 ? C.basalt : C.basaltD, AX + Math.sin(a) * d, AY + 0.12, AZ + Math.cos(a) * d, 0.3 + r() * 0.45, 0.6, 0, 1.3, 1, r() * 6); }
    { // a low stone rail all round the ground, open only at the torana: where you cannot go, something stands
      const N = 36, RR = 12.85, seg = 2 * Math.PI * RR / N;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, am = a + Math.PI / N, open = (t) => Math.abs(Math.sin(t)) < 0.22 && Math.cos(t) > 0;
        if (!open(a)) box('stone', C.gran, AX + Math.sin(a) * RR, AY, AZ + Math.cos(a) * RR, 0.26, 1.0, 0.26, a, 0, 0, 0.08);
        if (open(a) || open(a + 2 * Math.PI / N)) continue;
        for (const hh of [0.5, 0.9]) B.add('stone', UB, M4(AX + Math.sin(am) * RR, AY + hh, AZ + Math.cos(am) * RR, am, seg - 0.2, hh > 0.6 ? 0.14 : 0.1, 0.16), C.granD, 0.08);
      }
    }
    this.arenaFires = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; this.arenaFires.push(brazier(AX + Math.sin(a) * 13.7, AY, AZ + Math.cos(a) * 13.7, false, { intensity: 46, dist: 26, collide: false, color: 0xff7a3a, prio: 1.6 })); }
    for (const [a, h] of [[2.2, 6.5], [4.1, 7.5], [3.15, 9]]) { // wind-torn flags on the far rim
      const x = AX + Math.sin(a) * 15.6, z = AZ + Math.cos(a) * 15.6;
      cyl('bark', C.bark, x, AY - 0.4, z, 0.05, 0.08, h, 5, 0, 0.03, 0.02); this._flag(x, AY - 0.4 + h - 0.7, z, 0.6 + a, 2.4, 1.0, C.saffron);
    }
    // the sage's seat under the great tree, and a small shrine
    banyan(1.5, -165.5, 1.35);
    box('stone', C.gran, -2.5, this.terrain(-2.5, -161.5) - 0.2, -161.5, 2.2, 0.6, 1.6, 0.3); this._diya(-2.5, this.terrain(-2.5, -161.5) + 0.47, -161.5, true);
    { const x = 11.5, z = -159.5, y = this.terrain(x, z) - 0.3; box('stone', C.sandD, x, y, z, 3.0, 0.5, 3.0); box('stone', C.sand, x, y + 0.5, z, 2.2, 2.2, 2.2); box('stone', 0x121216, x - 0.5, y + 0.6, z + 1.0, 0.8, 1.4, 0.3, 0); tiledRoof(x, y + 2.7, z, 2.4, 2.4, 1); }
    for (let i = 0; i < 9; i++) { const a = 1.2 + i * 0.5 + r() * 0.3, d = 19 + r() * 9; menhir(AX + Math.sin(a) * d, AZ + Math.cos(a) * d, 1.5 + r() * 3, 0.9 + r() * 0.8, a + r(), (r() - 0.5) * 0.3); }

    // ================= H. Trees, rocks, undergrowth =================
    banyan(-13.5, -66, 1.0); banyan(13.2, -84.5, 1.0); banyan(-12.8, -103, 0.95);
    let placed = 0;
    for (let i = 0; i < 2200 && placed < 230; i++) {
      const x = -60 + r() * 124, z = -180 + r() * 212, y = this.terrain(x, z);
      if (z > -44 && z < 27.5 && x < 19.5) continue;                       // fields
      if (z <= -44 && z > -86 && Math.abs(x) < 13.5) continue;             // manor
      if (z <= -86 && z > -134 && Math.abs(x) < 8.2) continue;             // stair
      if (Math.hypot(x, z + 145) < 18.5) continue;                         // summit
      if (z < -132 && y > 9.5 && x < -8) continue;                         // keep the sea view from the summit
      if (y < 0.2 && x < 0) continue;                                      // wet ground west of the hill
      if (r() < 0.2) palm(x, z, 0.9 + r() * 0.4); else tree(x, z, 0.8 + r() * 0.8);
      placed++;
    }
    for (let i = 0; i < 420; i++) { // rocks on the slopes beside the stair and under the summit
      const x = -34 + r() * 68, z = -176 + r() * 92, ax = Math.abs(x);
      if (z > -134 ? (ax < 7.5 || ax > 20) : Math.hypot(x, z + 145) < 15.8) continue;
      const s = 0.4 + r() * (z < -132 ? 1.6 : 1.0); blob('stone', r() < 0.3 ? C.moss : r() < 0.5 ? C.basaltD : C.basalt, x, this.terrain(x, z) + s * 0.15, z, s, 0.5 + r() * 0.35, 0, 1 + r() * 0.5, 0.8 + r() * 0.4, r() * 6);
    }
    for (let i = 0; i < 520; i++) { // undergrowth
      const x = -40 + r() * 84, z = -134 + r() * 150, ax = Math.abs(x);
      if (z > -44 ? x < 19.8 : z > -86 ? ax < 12.8 : ax < 7.6) continue;
      const y = this.terrain(x, z); if (y < 0.15 && x < 0) continue;
      const s0 = 0.45 + r() * 0.7, nb = 1 + Math.floor(r() * 3);
      for (let k = 0; k < nb; k++) blob('leaf', r() < 0.5 ? C.leaf : C.leaf2, x + (r() - 0.5) * s0, y + s0 * 0.35, z + (r() - 0.5) * s0, s0 * (0.6 + r() * 0.5), 0.62, 1, 1, 1, r() * 6);
    }

    // ================= I. Fences =================
    // In the fields nothing but water marks where you may not go, so a bamboo fence runs along the whole edge of the
    // walkable ground: round the threshing floor, along the outer sides of the bund and round the two fields.
    for (const line of this._outline(-22, 24, -45.45, 15, 0.3)) {
      let L = 0; const acc = [0]; for (let i = 1; i < line.length; i++) acc.push(L += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      if (L < 1.2) continue;
      const n = Math.max(1, Math.round(L / 1.85)), posts = [];
      for (let k = 0, i = 1; k <= n; k++) {
        const d = L * k / n; while (i < line.length - 1 && acc[i] < d) i++;
        const u = (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), x = lerp(line[i - 1][0], line[i][0], u), z = lerp(line[i - 1][1], line[i][1], u);
        const inProp = this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.1);
        posts.push(inProp ? null : [x, Math.max(this.terrain(x, z), WATER - 0.1) - 0.12, z]);
      }
      for (let k = 0; k < posts.length; k++) {
        const a = posts[k], b = posts[k + 1]; if (!a) continue;
        cyl('bark', WOOD2, a[0], a[1], a[2], 0.034, 0.046, 1.22 + r() * 0.12, 5, r() * 6, (r() - 0.5) * 0.08, (r() - 0.5) * 0.08);
        if (!b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
        for (const hh of [0.52, 0.98]) log('bark', hh > 0.7 ? 0x8a7a48 : 0x7a6a3e, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + hh + (r() - 0.5) * 0.05, (a[2] + b[2]) / 2, 0.024, 0.03, len + 0.2, 5, Math.atan2(dx, dz), -Math.asin(dy / len));
      }
    }

    this._backdrop();
    visualRandom(() => { // Tie the last bamboo rails into the west haystack.
      const ax = -6.902, az = 7.364, bx = -5.74, bz = 8.42;
      const ay = this.terrain(ax, az) - 0.12, by = this.terrain(bx, bz) - 0.12;
      const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
      for (const h of [0.52, 0.98]) {
        log('bark', h > 0.7 ? 0x8a7a48 : 0x7a6a3e, (ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2,
          0.024, 0.03, len + 0.2, 5, Math.atan2(dx, dz), -Math.asin(dy / len));
      }
    });
    this.partBoxes = B.boxes;
    // Build the extra material batch without shifting the existing seeded mesh allocations.
    const straw = new Batch();
    straw.parts.straw = B.parts.straw;
    delete B.parts.straw;
    this.meshes = B.build(scene, mats);
    visualRandom(() => {
      mats.straw = mats.bark.clone();
      mats.straw.map = strawTexture();
      this.meshes.straw = straw.build(scene, mats).straw;
    });
    this._grass(r, this.q.grass);
    this._decals(); this._paddyWater(); this._sea(); this._farFields(); this._falls(); this._sky(renderer); this._lights();
  }

  _terrainMesh(mats, r) {
    const x0 = -74, x1 = 62, z0 = -192, z1 = 36, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cMud = new THREE.Color(0x2a2a22), cBund = new THREE.Color(0x3a3d2a), cPath = new THREE.Color(0x574736), cMoss = new THREE.Color(0x222c20), cRock = new THREE.Color(0x4c4e54), cEarth = new THREE.Color(0x4a3628), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3);
      if (cz > -45) {
        const k = this.bundK(cx, cz), sd = Math.min(this._sd(this.shapes[0], cx, cz), this._sd(this.shapes[1], cx, cz));
        tmp.copy(cMud).lerp(cBund, smooth(sat(k * 1.4 - 0.2))).lerp(cPath, 1 - smooth(sat((sd + 1.0 + n * 0.8) / 1.2)));
        tmp.lerp(cMoss, smooth(sat((cx - 19) / 5)));
      } else {
        const slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
        tmp.copy(cMoss).lerp(cEarth, cz > -86 ? 1 - smooth(sat((Math.abs(cx) - 12) / 4)) : 0);
        tmp.lerp(cRock, Math.max(smooth(sat((slope - 0.75) / 0.8)), smooth(sat((cy - 9.5) / 2.5)) * smooth(sat((-128 - cz) / 6)) * 0.85));
      }
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    // everything beyond: dark land out to the horizon
    const far = new THREE.Mesh(new THREE.CircleGeometry(900, 40), new THREE.MeshBasicMaterial({ color: 0x0a0f14 })); far.rotation.x = -Math.PI / 2; far.position.set(0, -1.2, -60); this.scene.add(far);
  }

  _scatterGrass(r, dens, put) {
    // rice, in rows, standing in the water
    const rows = (xa, xb, za, zb, step, keep) => {
      for (let x = xa; x < xb; x += step) for (let z = za; z < zb; z += step * 0.62) {
        if (r() > keep) continue;
        const px = x + (r() - 0.5) * 0.12, pz = z + (r() - 0.5) * 0.14;
        if (this.terrain(px, pz) > PADDY + 0.07) continue;
        put(px, PADDY - 0.02, pz, 0.5 + r() * 0.16, 1.25 + r() * 0.5);
      }
    };
    rows(-16, 18, -40, 13, 0.64 / Math.sqrt(dens / 2.2), 0.88);
    rows(-46, -16, -40, 13, 0.85 / Math.sqrt(dens / 2.2), 0.8);
    // grass on the bunds, the yard's edges, the slopes by the stair, and in the cracks of the summit
    for (let i = 0; i < Math.floor(52000 * dens); i++) {
      const x = -34 + r() * 60, z = -44 + r() * 60;
      if (this.bundK(x, z) < 0.75 || x > 26) continue;
      const sd = this.walkSd(x, z); if (sd < -0.9 && r() < 0.8) continue;
      if (Math.hypot(x, z - 5) < 5.6 && r() < 0.9) continue;
      put(x, this.terrain(x, z) - 0.02, z, sd < 0 ? 0.2 + r() * 0.2 : 0.36 + r() * 0.4, 0.75 + r() * 0.45);
    }
    for (let i = 0; i < Math.floor(26000 * dens); i++) {
      const x = -30 + r() * 60, z = -136 + r() * 92, ax = Math.abs(x);
      if (z > -86 ? ax < 12.6 : ax < 7.5) continue;
      if (r() > 0.35 + fbm(x * 0.16 + 9, z * 0.16 + 4, 3) * 0.8) continue;
      const y = this.terrain(x, z); if (y < 0.1) continue;
      put(x, y - 0.03, z, 0.4 + r() * 0.5, 0.65 + r() * 0.5);
    }
    for (let i = 0; i < Math.floor(5000 * dens); i++) { // weeds in the yard and on the landings, thick along the edges
      const z = -129 + r() * 79, y = this.height(0, z), flat = z > -85 || Math.abs(y - Math.round((y - 1.5) / 3) * 3 - 1.5) < 0.01;
      if (!flat || (z < -58.4 && z > -78)) continue;
      const hw = z > -58.4 ? 11 : z > -85 ? 7 : 6.8, x = (r() < 0.5 ? -1 : 1) * (hw - r() * r() * 3.2);
      put(x, y, z, 0.15 + r() * 0.2, 0.55 + r() * 0.35);
    }
    for (let i = 0; i < Math.floor(4200 * dens); i++) {
      const a = r() * 6.283, d = 11.6 + r() * 9, x = ARENA2.x + Math.sin(a) * d, z = ARENA2.z + Math.cos(a) * d;
      if (d < 15.4 && r() < 0.8) continue;
      const y = d < 15.2 ? ARENA2.y : this.terrain(x, z); if (y < 9) continue;
      put(x, y - 0.02, z, 0.18 + r() * 0.26, 0.9 + r() * 0.35);
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA2.x, ARENA2.y + 0.14, ARENA2.z, 23, 0x5a9aff);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, 13.9, -131.1, 5.0, 4.4); // mist across the torana
  }
  _paddyWater() { // the fields mirror the sky and whoever fights in them
    this.water = this._reflector(new THREE.PlaneGeometry(93, 74));
    this.water.position.set(-27.5, WATER, -7.5);
    this._waterBox = new THREE.Box3(new V3(-74, WATER - 0.1, -44.5), new V3(19, WATER + 0.1, 29.5)); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4();
  }
  _sea() { super._sea(); this.sea.position.set(-960, -0.9, -60); }
  _farFields() { // flooded fields out to the sea, seen from the stair and the summit
    const g = new THREE.PlaneGeometry(300, 520); g.rotateX(-Math.PI / 2);
    this.far = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: false,
      uniforms: { uT: { value: 0 }, uMoon: { value: MOON_DIR }, uGlow: { value: new V3(-0.98, 0, 0.2).normalize() }, uCam: { value: new V3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT; uniform vec3 uMoon,uGlow,uCam; varying vec3 vW;
        ${SKY_GLSL}
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec3 V=normalize(uCam-vW); float dist=length(uCam-vW); vec2 p=vW.xz;
          vec2 q=p+vec2(n(p*0.05)*9.0,n(p*0.05+7.0)*9.0);
          vec2 c=abs(fract(q/vec2(15.0,17.0))-0.5); float bund=smoothstep(0.455,0.49,max(c.x,c.y));
          float dry=smoothstep(0.62,0.7,n(floor(q/vec2(15.0,17.0))*3.7));
          vec3 N=normalize(vec3((n(p*1.3+uT*0.2)-0.5)*0.05,1.0,(n(p*1.3-uT*0.17)-0.5)*0.05));
          vec3 R=reflect(-V,N); R.y=abs(R.y)+0.01; R=normalize(R);
          float fr=0.08+0.92*pow(1.0-max(dot(N,V),0.0),4.0);
          vec3 water=mix(vec3(0.006,0.014,0.02),skyCol(R,uMoon,uGlow),clamp(fr*1.6+0.25,0.0,1.0))+vec3(0.9,0.95,1.0)*pow(max(dot(R,uMoon),0.0),300.0)*1.5;
          vec3 col=mix(water,vec3(0.012,0.02,0.016),max(bund,dry*0.85));
          col=mix(col,vec3(0.03,0.045,0.075),smoothstep(120.0,330.0,dist));
          gl_FragColor=vec4(col,1.0); }`,
    }));
    this.far.position.set(-223.9, WATER - 0.01, -70); this.scene.add(this.far);
  }
  _falls() { // the stream comes down beside the stair: a pool level with each landing, a fall between
    const P = [], U = [], S = [], I = [], w = 1.15;
    let len = 0, px = 0, py = 0, pz = 0, n = 0;
    this.fallsAt = [];
    for (let z = -134.5; z <= -86.6; z += 0.4, n++) {
      const x = this.streamX(z), y = this.terrain(x, z) + 0.1, dxz = this.streamX(z + 0.4) - x, dl = Math.hypot(dxz, 0.4);
      const slope = n ? Math.abs(y - py) / 0.4 : 0;
      if (n) len += Math.hypot(x - px, y - py, 0.4);
      if (slope > 1.2 && (!this.fallsAt.length || Math.abs(this.fallsAt[this.fallsAt.length - 1].z - z) > 4)) this.fallsAt.push(new V3(x, this.bedY(z + 1.6) + 0.2, z + 1.2));
      P.push(x - 0.4 / dl * w, y, z + dxz / dl * w, x + 0.4 / dl * w, y, z - dxz / dl * w); U.push(0, len, 1, len); S.push(slope, slope);
      if (n) { const k = (n - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      px = x; py = y; pz = z;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('slope', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    this.falls = new THREE.Mesh(g, new THREE.ShaderMaterial({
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
          vec3 col=mix(vec3(0.025,0.05,0.07),vec3(0.5,0.62,0.75),foam*(0.35+steep*0.65));
          gl_FragColor=vec4(col,(0.55+foam*0.4)*edge); }`,
    }));
    this.falls.renderOrder = 3; this.scene.add(this.falls);
  }
  _backdrop() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x0a0d1a, fog: false });
    const g = new THREE.Group();
    const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
    const pyr = new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), fr = new THREE.CylinderGeometry(0.5, 1, 1, 4, 1, false, Math.PI / 4), bx = new THREE.BoxGeometry(1, 1, 1), cy = new THREE.CylinderGeometry(1, 1, 1, 6), ico = new THREE.IcosahedronGeometry(1, 0);
    // the temple of the first level, behind you now, down by the shore
    const shrine = (x, z, w, h) => { add(bx, x, h * 0.16, z, w * 1.5, h * 0.32, w * 1.5); add(fr, x, h * 0.43, z, w * 1.35, h * 0.22, w * 1.35); add(bx, x, h * 0.59, z, w, h * 0.1, w); add(fr, x, h * 0.72, z, w * 0.95, h * 0.16, w * 0.95); add(pyr, x, h * 0.9, z, w * 0.6, h * 0.2, w * 0.6); };
    shrine(-40, 150, 20, 40); shrine(-70, 142, 12, 22); shrine(-12, 146, 12, 24);
    const rr = rng(7);
    for (let i = 0; i < 70; i++) { // tree line to the south and east; the west stays open to the fields and the sea
      const a = -0.5 + (i / 70) * 3.5, d = 120 + rr() * 60, h = 14 + rr() * 20;
      add(ico, Math.sin(a) * d + 10, -3, Math.cos(a) * d - 40, h * 1.6, h, h * 1.6);
    }
    // A single distant grove batch. The taller crowns break through the wooded ridge behind the paddies.
    const trunks = cy.toNonIndexed().deleteAttribute('normal').deleteAttribute('uv');
    const frond = DISTANT_FROND.clone().deleteAttribute('normal');
    const palms = [];
    for (let i = 0; i < 40; i++) {
      const a = -1.4 + rr() * 4.4, d = 80 + rr() * 90, h = 18 + rr() * 12;
      const x = Math.sin(a) * d, z = Math.cos(a) * d - 20;
      if (x < -55) continue;
      const yaw = rr() * 3, size = 0.80 + h / 100;
      const height = h + 3.5 + Math.max(0, h - 23) * 0.55;
      palms.push(trunks.clone().applyMatrix4(M4(x, height / 2 - 2, z, 0, 0.4, height, 0.4)));
      for (let j = 0; j < 7; j++) {
        const turn = yaw + j * Math.PI * 2 / 7;
        const pitch = -0.43 + (j % 3) * 0.32;
        const reach = (4.4 + (j % 3) * 0.65) * size;
        palms.push(frond.clone().applyMatrix4(M4(x, height - 1.95, z, turn, 0.9 * size, reach, reach, pitch)));
      }
    }
    g.add(new THREE.Mesh(mergeGeometries(palms), mat));
    for (const [dir, R, a0, span, hb, hk, col] of [[1, 520, -0.1, 2.9, 40, 80, 0x0d1226], [1, 760, 0.3, 2.7, 70, 120, 0x0b0f20]]) { // the Ghats: a near ridge and the wall behind it
      const N = 80, pos = [];
      const H = (a) => hb + hk * Math.pow(Math.max(0, Math.sin(((a - a0) / span) * Math.PI)), 0.55) * (0.5 + 0.5 * fbm(a * 3.3 + R * 0.01, 7.7, 3));
      const P = (a, y) => [Math.sin(a) * R * dir, y, -Math.cos(a) * R - 60];
      for (let i = 0; i < N; i++) { const u = a0 + (i / N) * span, v = a0 + ((i + 1) / N) * span; pos.push(...P(u, -30), ...P(v, -30), ...P(v, H(v)), ...P(u, -30), ...P(v, H(v)), ...P(u, H(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    this.scene.add(g); this.backdrop = g;
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x14303a), d: 0.016, hemi: 2.6, moon: 6.4, vol: 0.016 },
      { fog: new THREE.Color(0x12151f), d: 0.008, hemi: 1.2, moon: 8.6, vol: 0.013 },
      { fog: new THREE.Color(0x0f2428), d: 0.013, hemi: 2.3, moon: 6.2, vol: 0.012 },
      { fog: new THREE.Color(0x101a30), d: 0.0065, hemi: 2.4, moon: 7.6, vol: 0.007 },
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    const t = this.time;
    this.far.material.uniforms.uT.value = t; this.far.material.uniforms.uCam.value.copy(camera.position);
    this.falls.material.uniforms.uT.value = t;
    // the mirror is a second drawing of the scene: only when some of the fields are in view, and never from inside the manor
    this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.water.visible = !(focus.z < -59.2 && focus.z > -84) && this._fr.intersectsBox(this._waterBox);
  }
  _ambient(dt, focus, zn, fx) {
    if (zn === 0 && Math.random() < dt * 9) { // fireflies over the fields
      const a = Math.random() * 6.28, d = 3 + Math.random() * 18, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      if (z > -46) fx.add.spawn({ x, y: Math.max(WATER, this.terrain(x, z)) + 0.3 + Math.random() * 1.8, z, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.2, vz: (Math.random() - 0.5) * 0.5, life: 3 + Math.random() * 3, s0: 0.075, s1: 0.06, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if (zn === 0 && Math.random() < dt * 2.5) { // mist lying on the water
      const x = focus.x + (Math.random() - 0.5) * 34, z = focus.z + (Math.random() - 0.5) * 34;
      if (z > -44 && x < 18) fx.alpha.spawn({ x, y: WATER + 0.25 + Math.random() * 0.5, z, vx: 0.12 + (Math.random() - 0.5) * 0.2, vz: (Math.random() - 0.5) * 0.2, life: 8, s0: 3.5, s1: 6, r: 0.24, g: 0.33, b: 0.36, a: 0.045 });
    }
    if (zn === 1 && Math.random() < dt * 5) { // dust in the moonlight that falls into the court
      fx.add.spawn({ x: (Math.random() - 0.5) * 9, y: YARD + 0.3 + Math.random() * 3.4, z: -68 + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 0.08, vy: -0.03 - Math.random() * 0.05, vz: (Math.random() - 0.5) * 0.08, life: 6, s0: 0.03, s1: 0.03, r: 0.5, g: 0.6, b: 0.9, a: 0.55 });
    }
    if (focus.z < -72) for (const f of this.fallsAt) { // spray where the water falls
      if (Math.abs(f.z - focus.z) > 34 || Math.random() > dt * 7) continue;
      fx.alpha.spawn({ x: f.x + (Math.random() - 0.5) * 1.4, y: f.y + Math.random() * 0.6, z: f.z + (Math.random() - 0.5) * 1.2, vx: -0.25 + (Math.random() - 0.5) * 0.4, vy: 0.35 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.4, life: 3.5, s0: 0.7, s1: 2.6, r: 0.45, g: 0.52, b: 0.6, a: 0.07 });
    }
    if (zn === 3 && Math.random() < dt * 9) { // wind over the summit: dust and dry leaves streaming past
      const x = focus.x + 14 + Math.random() * 6, z = focus.z + (Math.random() - 0.5) * 30;
      fx.alpha.spawn({ x, y: ARENA2.y + 0.2 + Math.random() * 3, z, vx: -5 - Math.random() * 3, vy: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 1.5, life: 5, s0: 0.05, s1: 0.05, r: 0.55, g: 0.5, b: 0.4, a: 0.5 });
    }
  }
}
