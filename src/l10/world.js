// Level 10, Hampi: banana and cane groves between giant boulders → a maze under balanced rocks and a natural arch →
// a ford across the river on sandbars and stepping stones, a pillared hall half buried on the far bank → a sheet of
// granite sloping down into the shallows, where Raktabīja waits.
// One water surface (y = 0) runs through the level: the river crosses the way at the ford, bends north and runs past
// the arena's east side, so the lower third of the arena is river.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';
import { graniteTextures, boulderSet, bananaLeafGeo, bladeGeo, noise3 } from './props.js';
import { MOON10, makeSky, makeRiver } from './water.js';

const V3 = THREE.Vector3;
export const WATER = 0;
export const ARENA10 = { x: 0, z: -152, r: 15, y: 0.3 };
const AX = ARENA10.x, AZ = ARENA10.z, AR = ARENA10.r;
export const FIRES10 = { grove: [0, 3.6], arch: [6.4, -75.6], hall: [-2.6, -130.2] };
// the height of the way down the level (z falling): level where a fire is, pitched between
const PROF = [[40, 1.2], [0, 1.2], [-18, 1.5], [-30, 1.6], [-46, 2.1], [-56, 2.8], [-61, 3.0], [-66, 3.2], [-72, 3.4], [-80, 3.4], [-86, 3.0], [-89, 2.4], [-92.5, 1.1], [-95.5, 0.3], [-97.2, -0.22],
  [-110.2, -0.22], [-111.7, 0.7], [-124.6, 0.7], [-127, 1.0], [-128, 1.05], [-132.4, 1.05], [-137, 0.32], [-210, 0.32]];
const along = (T, z) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], smooth(u)); }
  return T[T.length - 1][1];
};
// the river's middle, upstream (west) to downstream; half-width by z
const RIV = [[-160, -94], [-90, -99], [-40, -102.5], [-8, -103.6], [10, -105], [22, -112], [28, -126], [28.5, -146], [26.5, -166], [30, -190], [44, -230], [70, -270]];
const rivW = (z) => (z > -112 ? 8.6 : z > -130 ? lerp(8.6, 12, (-112 - z) / 18) : 12.5);
// stepping stones in the ford: flat tops you can stand on [x, z, radius, top]
const STONES = [[-1.2, -97.6, 0.75, 0.04], [0.4, -99.0, 0.7, 0.06], [2.2, -100.1, 0.65, 0.03], [-0.6, -107.4, 0.8, 0.05], [0.9, -108.8, 0.7, 0.04], [-1.6, -109.6, 0.6, 0.05], [4.6, -97.5, 0.6, 0.04], [6.6, -98.3, 0.55, 0.05]];
const BAR = { x: 4.2, z: -102.6, r: 4.0 }, BAR2 = { x: 10.2, z: -99.8, r: 2.3 }; // sandbars

export class Level10 extends Level {
  _init() {
    this.arena = ARENA10;
    this.pathPts = [[0, -0.5], [-2.5, -9], [-3, -18], [1.5, -26], [4.5, -33], [3, -40.5], [0, -46.5]];
    this.shapes = [
      { t: 'c', x: 0, z: 5.4, r: 6.5, pad: 3 },                                         // 0 the clearing by the first fire
      { t: 'p', pts: this.pathPts, w: 2.5, pad: 2.5 },                                  // 1 through the groves
      { t: 'p', pts: [[-3.5, -17.6], [-8.4, -20.4]], w: 1.4, pad: 1.5 },                // 2 a gap in the boulders
      { t: 'c', x: -10.8, z: -21.2, r: 2.9, pad: 1.5 },                                 // 3 the hollow behind it
      { t: 'c', x: 3.6, z: -30.4, r: 6.0, pad: 2 },                                     // 4 the cut cane field
      { t: 'p', pts: [[0, -46.5], [-2.6, -52], [-2, -56.5]], w: 1.9, pad: 2 },          // 5 into the boulders
      { t: 'c', x: -1.5, z: -61, r: 5.0, pad: 2 },                                      // 6 a chamber among them
      { t: 'p', pts: [[-0.6, -65.4], [3, -71]], w: 1.9, pad: 2 },                       // 7 under the balanced slab
      { t: 'c', x: 3.6, z: -76.4, r: 5.8, pad: 2 },                                     // 8 the fire under the arch
      { t: 'p', pts: [[3, -80.5], [1.5, -86], [-0.5, -91.5]], w: 2.0, pad: 2 },         // 9 through the arch, down to the river
      { t: 'c', x: -0.5, z: -94.4, r: 4.2, pad: 2 },                                    // 10 the near bank
      { t: 'p', pts: [[-0.5, -96], [1.5, -100], [1, -106], [-0.5, -111.6]], w: 3.0, pad: 2.5 }, // 11 the ford
      { t: 'c', x: BAR.x, z: BAR.z, r: BAR.r, pad: 2 },                                 // 12 a sandbar in midstream
      { t: 'p', pts: [[2.6, -96.6], [8.2, -99.1]], w: 1.5, pad: 1.5 },                  // 13 wading downstream
      { t: 'c', x: BAR2.x, z: BAR2.z, r: BAR2.r, pad: 1.5 },                            // 14 a smaller bar
      { t: 'r', x0: -5.4, x1: 5.4, z0: -124.6, z1: -111.8, pad: -0.2 },                 // 15 the pillared hall
      { t: 'p', pts: [[0, -124], [0, -128]], w: 2.4, pad: 2 },                          // 16 out of the hall
      { t: 'c', x: -1.0, z: -130.2, r: 4.2, pad: 2 },                                   // 17 the last fire (room on its west side to be given back)
      { t: 'p', pts: [[0, -131], [0, -139]], w: 2.3, pad: 1.5 },                        // 18 between the gate boulders
      { t: 'c', x: AX, z: AZ, r: AR, pad: 1.5 },                                        // 19 the rock by the river
    ];
    this.gate = { on: false, x0: -2.8, x1: 2.8, z0: -134.6, z1: -133.8, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z); }
  rivDist(x, z) {
    let best = 1e9;
    for (let i = 0; i < RIV.length - 1; i++) {
      const ax = RIV[i][0], az = RIV[i][1], bx = RIV[i + 1][0], bz = RIV[i + 1][1];
      const t = sat(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
      best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    }
    return best;
  }
  shoreX(z) { return 3.4 + Math.sin(z * 0.23 + 1) * 1.1 + Math.sin(z * 0.61) * 0.35; }
  arenaY(x, z) { // a sheet of granite tilted down to the east, into the shallows
    const xs = this.shoreX(z), n = (noise2(x * 0.35, z * 0.35) - 0.5) * 0.06;
    return x < xs ? 0.075 * (xs - x) + n : -0.33 * smooth(sat((x - xs) / 4.5)) + n * 0.5;
  }
  pathY(x, z) {
    let y = this.prof(z);
    const ad = Math.hypot(x - AX, z - AZ);
    if (ad < AR + 4) y = lerp(y, this.arenaY(x, z), 1 - smooth(sat((ad - AR) / 4)));
    if (z < -95 && z > -112) { // the ford: sandbars standing out of it, stepping stones
      for (const b of [BAR, BAR2]) { const d = Math.hypot(x - b.x, z - b.z); if (d < b.r + 1.5) y = Math.max(y, lerp(0.14, -0.22, smooth(sat((d - b.r * 0.55) / (b.r * 0.45 + 1.5))))); }
      for (const s of STONES) if (Math.hypot(x - s[0], z - s[1]) < s[2]) y = Math.max(y, s[3]);
    }
    if (z < -111.8 && z > -124.6 && x < -2.2) y += 0.75 * smooth(sat((-2.2 - x) / 3.2)) * smooth(sat((-111.8 - z) / 2)); // sand drifted in against the west side
    return y;
  }
  terrain(x, z) {
    const sd = this.walkSd(x, z), off = smooth(sat((sd - 0.2) / 5));
    const n = fbm(x * 0.05 + 3.3, z * 0.05 + 8.1, 4), n2 = noise2(x * 0.4, z * 0.4) - 0.5;
    let y = this.pathY(x, z) + off * (1.2 + n * 6.5 * smooth(sat(sd / 9))) + n2 * (0.03 + 0.25 * off);
    const rd = this.rivDist(x, z), rw = rivW(z);
    const cut = smooth(sat((rw + 6 - rd) / 6)) * smooth(sat((sd + 0.5) / 2.5));
    if (cut > 0) y = lerp(y, -1.5 + 1.2 * smooth(sat((rd - rw * 0.2) / (rw * 0.8))), cut);
    return y;
  }
  height(x, z) { return this.terrain(x, z); }
  zone(z) { return z > -46 ? 0 : z > -92 ? 1 : z > -134.6 ? 2 : 3; }
  wet(x, z) { return this.terrain(x, z) < WATER - 0.03; }
  surface(x, z) { const zn = this.zone(z); return zn === 0 ? 0 : zn === 2 ? (z < -111.8 && z > -124.6 && x > -2 ? 1 : 0) : 1; }
  ambience(zn) { return [0, 1, 0, 3][zn]; }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261210);
    // static geometry merged in bands along the way, so the view, the moon's shadow and a fire's shadow can each skip what is far
    const bands = new Map(), shared = [];
    const B = { boxes: shared, add(key, geo, m, color, vary, uvS) {
      const k = Math.floor(m.elements[14] / 28); let b = bands.get(k);
      if (!b) { b = new Batch(); b.boxes = shared; bands.set(k, b); }
      b.add(key, geo, m, color, vary, uvS);
    } };
    const mats = this._mats();
    const gt = graniteTextures();
    mats.granite = new THREE.MeshStandardMaterial({ vertexColors: true, map: gt.map, normalMap: gt.nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.9 });
    mats.frond = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
    const { UB, box, cyl, blob, C, circle, wall, addFire, lampPost, palm, log, dhuni } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z);
    const GR = { pink: 0xc29c86, tan: 0xb89c7e, rose: 0xb48c7a, grey: 0x9c9088, dark: 0x7c6c62, sand: 0xa89478, wet: 0x5a4c42 };
    const granCol = () => { const q = r(); return q < 0.35 ? GR.pink : q < 0.6 ? GR.tan : q < 0.8 ? GR.rose : q < 0.93 ? GR.grey : GR.dark; };
    const BS = boulderSet();
    this._terrainMesh(mats, r);

    // ---- boulders ----
    // put one boulder: radius s (metres), stretched by sx/sy/sz, sunk into the ground; returns where its top is
    const boulder = (x, z, s, o = {}) => {
      const sx = o.sx ?? 1, sy = o.sy ?? (0.75 + r() * 0.3), sz = o.sz ?? (0.85 + r() * 0.3), ry = o.ry ?? r() * 6.283, sd = this.walkSd(x, z) - s;
      const set = o.hero && sd < 16 ? BS.hero : s < 0.9 || sd > 30 ? BS.tiny : BS.small;
      const g = set[Math.floor(r() * set.length)];
      const y = o.y ?? T(x, z) - s * sy * (o.sink ?? 0.3);
      B.add('granite', g, M4(x, y + s * sy * 0.62, z, ry, s * sx, s * sy, s * sz, o.rx ?? 0, o.rz ?? 0), o.col ?? granCol(), 0.12);
      if (o.collide !== false && sd < 3) circle(x, z, s * Math.min(sx, sz) * 0.92, y + s * sy * 1.6);
      return y + s * sy * 1.6;
    };
    // a big boulder that never reaches over the walkable ground
    const big = (x, z, s, o = {}) => {
      o.sx ??= 0.9 + r() * 0.2; o.sz ??= 0.88 + r() * 0.24;
      const room = (this.walkSd(x, z) - 0.15) * 0.92, k = Math.max(o.sx, o.sz); if (room < 0.4) return null;
      return boulder(x, z, Math.min(s, room / k), o);
    };
    // a stack: each stone sits on the crown of the one under it, the top one often too big for its seat
    const stack = (x, z, sizes, o = {}) => {
      let y = null, px = x, pz = z;
      for (let i = 0; i < sizes.length; i++) {
        const s = sizes[i], sy = 0.72 + r() * 0.22, tilt = i ? 0.12 + r() * 0.2 : 0, ta = r() * 6.28;
        const by = y == null ? T(x, z) - s * sy * 0.3 : y - s * sy * 0.08;
        y = boulder(px, pz, s, { y: by, sy, sx: 0.9 + r() * 0.3, sz: 0.85 + r() * 0.25, rx: Math.cos(ta) * tilt, rz: Math.sin(ta) * tilt, hero: s > 2.2, collide: i === 0 && o.collide !== false, col: granCol() });
        const off = s * (0.18 + r() * 0.2), oa = r() * 6.28; px += Math.cos(oa) * off; pz += Math.sin(oa) * off; // the next one sits off-centre
      }
      return y;
    };
    // a great stone balanced on a small one: the thing Hampi's hills are full of
    const perch = (x, z, s, o = {}) => {
      const ped = s * 0.42, py = boulder(x, z, ped, { sy: 0.8, sx: 1.1, sz: 1.0, collide: o.collide, col: GR.grey });
      boulder(x + (r() - 0.5) * ped * 0.4, z + (r() - 0.5) * ped * 0.4, s, { y: py - s * 0.09, sy: 0.62 + r() * 0.12, sx: 1.25 + r() * 0.2, sz: 0.95, rz: (r() - 0.5) * 0.3, rx: (r() - 0.5) * 0.2, hero: true, collide: false, col: granCol() });
    };

    // ================= A. The groves =================
    dhuni(FIRES10.grove[0], null, FIRES10.grove[1], 'grove', 'Homa of the Groves');
    this._lamp = (x, z, lit = true) => { const f = lampPost(x, z, T(x, z) - 0.1, lit); f.light.cast = false; return f; }; // only the homa fires throw shadows
    this._lamp(-3.4, 8.4); this._lamp(-4.4, -5.4); this._lamp(1.2, -14.2); this._lamp(-5.6, -26.8, false); this._lamp(9.8, -33); this._lamp(6.6, -38.4); this._lamp(-2.8, -43.6);
    // the hollow behind the gap: a tulasi bead left on a stone
    stack(-14.6, -22.6, [2.6, 1.9, 1.4]); big(-12.8, -17.2, 2.2); big(-9.6, -25.6, 2.0); big(-13.9, -19.6, 1.6);
    { const x = -11.4, z = -22.4, y = T(x, z); box('granite', GR.tan, x, y - 0.3, z, 0.9, 0.75, 0.7, 0.4); circle(x, z, 0.4, y + 0.5); this._pickup(x, y + 0.45, z, 'bead'); this._diya(x + 0.3, y + 0.5, z + 0.18, true); }
    // the boulder piles the groves lie between
    for (const [x, z, s] of [[-13, 3, 3.4], [-15.5, -6, 2.8], [-10, -11.5, 2.6], [9.6, -12.4, 2.9], [12, -5, 2.4], [-11.5, -31, 3.2], [-9.2, -38, 2.7], [13.8, -46, 3.6], [-9, -47, 3.0], [9.2, -44, 2.4]]) big(x, z, s, { hero: true });
    perch(11.5, -19, 2.6); perch(-13.5, -50.5, 3.0); perch(12.8, -70.5, 2.8); perch(-8.6, -97.2, 2.3); perch(9, -172, 3.2); perch(-19.5, -161, 3.0);
    stack(14.5, -16.5, [3.0, 2.3, 2.9]); stack(-17, -12, [2.6, 3.2]); stack(-15, -42, [3.4, 2.4, 1.6]); stack(17, -36, [2.8, 3.6]);

    // ================= B. The boulder maze =================
    // walls of boulders along the narrow ways
    for (const [x, z, s] of [[-5.2, -48.4, 2.0], [3.6, -49.6, 2.2], [-6.6, -53.4, 2.1], [1.4, -53.8, 1.9], [-5.6, -57.6, 1.6], [2.4, -57.4, 1.6],
      [-8.4, -59.6, 2.6], [-8.0, -65.0, 2.4], [-4.8, -67.8, 2.2], [5.6, -59.0, 2.4], [4.4, -64.2, 2.0], [-3.2, -70.8, 1.8], [6.4, -69.4, 1.7]]) big(x, z, s, { hero: s > 2.1, sy: 0.95 + r() * 0.4 });
    // the balanced slab: a huge flat stone laid across two tall ones, and the way runs under it
    { const y0 = this.prof(-67.9); boulder(-4.3, -68.2, 2.2, { sy: 1.7, sx: 1.0, sz: 1.1, ry: 0.3, hero: true, col: GR.tan }); boulder(6.3, -67.6, 2.2, { sy: 1.65, sx: 1.0, sz: 1.1, ry: 2.2, hero: true, col: GR.rose });
      boulder(1.0, -67.9, 3.4, { y: y0 + 4.1, sx: 1.75, sy: 0.42, sz: 0.95, ry: -0.06, hero: true, collide: false, col: GR.pink }); }
    // a chamber ringed by boulders, a nest of smaller ones heaped against them
    stack(-9.4, -61.8, [2.4, 1.6, 2.0]); stack(5.4, -61.6, [2.0, 2.6]);
    // the natural arch the fire sits under: one stone bent over the way
    { const crown = this._arch(B, M4, 2.45, this.prof(-82.7), -82.7, 4.0, 1.05, 0.2); // and on its crown, a stone that should have fallen long ago
      boulder(2.6, -82.75, 1.25, { y: crown - 0.25, sy: 0.85, sx: 1.1, sz: 1.0, collide: false, hero: true, col: GR.pink }); }
    dhuni(FIRES10.arch[0], null, FIRES10.arch[1], 'arch', 'Homa of the Arch');
    for (const [x, z, s] of [[-3.4, -74.2, 2.0], [-2.2, -79.6, 1.8], [9.8, -73.4, 2.4], [9.2, -79.4, 1.9], [-1.8, -84.6, 2.0], [5.6, -86.4, 2.2], [-4.4, -89.2, 2.2], [3.6, -91.4, 1.8]]) big(x, z, s, { hero: true, sy: 0.9 + r() * 0.4 });
    stack(12.5, -76, [2.6, 2.2, 1.5]); stack(-7, -77, [2.4, 3.0]);
    this._lamp(0.2, -60.2); this._lamp(-0.4, -74.8); this._lamp(1.6, -88.6, false);

    // ================= C. The river =================
    // the hall on the far bank: a stone mandapa, its west side drowned in sand
    this._hall(B, box, cyl, circle, wall, C, GR);
    dhuni(FIRES10.hall[0], null, FIRES10.hall[1], 'hall', 'Homa of the Ford');
    this._lamp(2.6, -128.6);
    // stepping stones (what the height function stands you on), and rocks in the stream
    for (const s of STONES) { const y = T(s[0], s[1]); B.add('granite', BS.small[Math.floor(r() * 7)], M4(s[0], s[3] - 0.24, s[1], r() * 6, s[2] * 1.05, 0.28, s[2]), GR.grey, 0.12); void y; }
    // a water pot someone left on the bar downstream
    { const x = BAR2.x + 0.4, z = BAR2.z - 0.3, y = T(x, z); this._pickup(x, y, z, 'soma'); }

    // ================= D. The rock by the river (the arena) =================
    // the gate: two great stones and a third laid across them
    { const y0 = this.prof(-134.2); boulder(-5.0, -134.6, 2.6, { sy: 1.5, hero: true, col: GR.tan }); boulder(5.1, -134.2, 2.6, { sy: 1.45, hero: true, col: GR.pink });
      boulder(0, -134.4, 2.9, { y: y0 + 3.9, sx: 1.9, sy: 0.45, sz: 0.8, ry: 0.06, hero: true, collide: false, col: GR.rose }); }
    this.arenaFires = [];
    const ring = [];
    for (let i = 0; i < 22; i++) { // boulders round the dry side; in the water, river stones
      const a = (i / 22) * Math.PI * 2 + 0.07, x = AX + Math.sin(a) * (AR + 2.4), z = AZ + Math.cos(a) * (AR + 2.4);
      if (Math.abs(Math.sin(a)) < 0.22 && Math.cos(a) > 0) continue; // the way in
      const wetHere = x > this.shoreX(z) + 2;
      const s = wetHere ? 1.3 + r() * 0.8 : 2.0 + r() * 1.4;
      big(x, z, s, { hero: !wetHere, sy: wetHere ? 0.7 : 0.9 + r() * 0.5, sink: wetHere ? 0.45 : 0.3 });
      ring.push([x, z, s, wetHere]);
    }
    stack(-14, -170, [3.4, 2.6, 3.0, 1.8]); stack(-20.5, -150, [3.8, 2.8]); stack(-13, -137, [2.6, 2.2, 1.6]); stack(6, -174, [3.0, 3.3]);
    for (let i = 0; i < 8; i++) { // fire bowls round the dry rim, and on stones out in the river
      const a = [0.95, 1.55, 2.15, 2.75, 3.55, 4.2, 4.9, 5.5][i], wetSide = i < 4, d = wetSide ? AR + 2.2 : AR + 0.9, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d;
      const y = T(x, z);
      if (wetSide) { const top = boulder(x, z, 1.5, { sy: 0.85, sink: 0.25, col: GR.grey, collide: false }); this.arenaFires.push(this._bowl(B, cyl, x, top - 0.12, z, addFire)); }
      else this.arenaFires.push(this._lampStone(B, box, cyl, circle, x, y, z, addFire));
    }
    // what is left of those who came before: broken spears, a shield
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = 6 + r() * 7, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d; if (x > this.shoreX(z) - 1) continue; log('bark', 0x3a2c20, x, T(x, z) + 0.03, z, 0.02, 0.022, 1.2 + r() * 0.8, 5, r() * 6); }

    // ================= E. The country round about =================
    this._country(B, boulder, stack, big, granCol, cyl, blob, palm, GR, BS);
    this._edges(B, boulder, granCol, GR, blob, cyl);

    this._backdrop();
    this.partBoxes = shared;
    this.meshes = {};
    for (const [k, b] of bands) { const ms = b.build(scene, mats); for (const key in ms) this.meshes[key + k] = ms[key]; }
    this._grass(r, this.q.grass * 0.6);
    this._decals();
    this.river = makeRiver(scene, this, -70, 75, -200, -80, WATER, 1);
    const sk = makeSky(scene, renderer); this.sky = sk.sky; this.skyMat = sk.mat;
    this._lights();
  }

  // a stone bent over the way like a bow: a half ring of rock, lumpy, standing on its two feet
  _arch(B, M4f, x, y, z, R, tube, ry) { // returns the height of its crown
    const g = new THREE.TorusGeometry(R, tube, 12, 30, Math.PI); g.deleteAttribute('uv');
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), u = Math.atan2(Math.max(vy, 0), vx);
      const cx = Math.cos(u) * R * 1.04 + Math.sin(u) * 0.45, cy = Math.sin(u) * R * 1.22; // its centre line: taller than round, leaning a little
      const thick = 0.72 + 0.55 * Math.cos(u) ** 2, n = 1 + (noise3(vx * 0.55 + 4, vy * 0.55, vz * 0.9) - 0.5) * 0.7 + (noise3(vx * 1.7, vy * 1.7 + 3, vz * 1.7) - 0.5) * 0.18;
      const ox = vx - Math.cos(u) * R, oy = vy - Math.sin(u) * R;
      p.setXYZ(i, cx + ox * thick * n, cy + oy * thick * n * 0.9, vz * thick * n * 1.6);
    }
    g.computeVertexNormals();
    B.add('granite', g, M4f(x, y - 0.4, z, ry, 1, 1, 1), 0xb08a76, 0.1);
    for (const sx of [-1, 1]) this.circles.push({ x: x + Math.cos(ry) * sx * R * 1.04, z: z - Math.sin(ry) * sx * R * 1.04, r: tube * 1.45, top: y + R * 1.22 + tube });
    return y - 0.4 + R * 1.22 + tube * 0.72 * 0.9;
  }

  // the pillared hall: a plinth, four rows of pillars with brackets, beams and slab roof, half a roof fallen in, sand drifted over the west side
  _hall(B, box, cyl, circle, wall, C, GR) {
    const y0 = 0.7, x0 = -5.4, x1 = 5.4, z1 = -111.8, z0 = -124.6, GRN = 0x9a8878, GRD = 0x7a6a5e;
    box('granite', GRD, 0, y0 - 1.6, (z0 + z1) / 2, x1 - x0 + 1.2, 1.63, z1 - z0 + 0.5, 0, 0, 0, 0.05);        // plinth
    box('granite', GRN, 0, y0 - 0.5, (z0 + z1) / 2, x1 - x0 + 1.5, 0.12, z1 - z0 + 0.8, 0, 0, 0, 0.05);         // its moulding
    for (let i = 0; i < 4; i++) { const zc = -110.25 - (i + 0.5) * 0.36, top = this.prof(zc) + 0.04; box('granite', i % 2 ? GRN : GRD, -0.5, -0.6, zc, 6.2, top + 0.6, 0.36, 0, 0, 0, 0.05); } // steps up from the ford
    for (let i = 0; i < 14; i++) box('granite', i % 2 ? 0x8a7a6c : 0x948272, (i % 2 ? 1.1 : -1.1) * (i % 3), y0 + 0.02, lerp(z1 - 0.6, z0 + 0.6, i / 13), 2.0 + (i % 3) * 0.3, 0.035, 0.9, 0, 0, 0, 0.1); // worn floor slabs
    const xs = [-4.9, -2.6, 2.6, 4.9], zs = [-113.2, -116.3, -119.4, -122.5], H = 3.3;
    const pillar = (x, z, hBuried = 0) => {
      const y = y0;
      box('granite', GRD, x, y, z, 0.74, 0.32, 0.74);
      for (let k = 0; k < 3; k++) { // square blocks with an octagon between
        box('granite', k % 2 ? GRN : 0xa08e7e, x, y + 0.32 + k * 0.92, z, 0.6, 0.56, 0.6);
        B.add('granite', new THREE.CylinderGeometry(0.27, 0.27, 0.36, 8), M4(x, y + 0.32 + k * 0.92 + 0.74, z, Math.PI / 8), GRN, 0.08);
      }
      box('granite', 0xa08e7e, x, y + 3.08, z, 0.66, 0.22, 0.66);
      box('granite', GRN, x, y + H - 0.08, z, 1.3, 0.2, 0.36); box('granite', GRN, x, y + H - 0.08, z, 0.36, 0.2, 1.3); // the bracket
      circle(x, z, 0.42, y + H);
      void hBuried;
    };
    for (const x of xs) for (const z of zs) {
      if (x > 4 && z < -121) { // this one has fallen: its drums lie in the sand
        box('granite', GRD, x, y0, z, 0.74, 0.32, 0.74); box('granite', GRN, x, y0 + 0.32, z, 0.6, 0.56, 0.6); circle(x, z, 0.42, y0 + 1);
        for (let k = 0; k < 3; k++) box('granite', k % 2 ? GRN : 0xa08e7e, x - 0.2 - k * 0.15, y0 + 0.0, z + 0.9 + k * 0.62, 0.6, 0.58, 0.6, 0.3 * k, 0, 1.5);
        continue;
      }
      pillar(x, z);
    }
    // beams along each row and the slab roof; the north-east bay has fallen in
    for (const x of xs) box('granite', GRD, x, y0 + H + 0.02, (zs[0] + zs[3]) / 2, 0.5, 0.42, zs[0] - zs[3] + 1.4);
    for (let i = 0; i < 3; i++) {
      const zc = (zs[i] + zs[i + 1]) / 2;
      for (let j = 0; j < 3; j++) {
        const xc = (xs[j] + xs[j + 1]) / 2, w = xs[j + 1] - xs[j] + 0.5;
        if (j === 2 && i === 2) { box('granite', GRN, xc + 0.4, y0 + 0.1, zc - 0.3, w, 0.3, 3.4, 0.25, 0.12, -0.32); continue; } // fallen slab, propped on its drums
        box('granite', i % 2 ? GRN : 0x8e7c6e, xc, y0 + H + 0.44, zc, w, 0.32, 3.6);
      }
    }
    box('granite', GRD, 0, y0 + H + 0.76, (zs[0] + zs[3]) / 2 + 0.8, 10.8, 0.22, 7.2, 0, 0, 0, 0.05); // a parapet course on the roof
    // low seat-walls between the outer pillars on the east side; the west side is buried
    for (let i = 0; i < 3; i++) { const za = zs[i] + 0.4, zb = zs[i + 1] - 0.4; if (i === 2) continue; box('granite', GRN, 5.15, y0, (za + zb) / 2, 0.35, 0.68, za - zb); wall(4.95, 5.4, zb, za, y0 + 0.7); }
    // the sand drift: long smooth heaps against the west side, over the plinth and up the pillars
    for (let i = 0; i < 6; i++) { const z = lerp(-111.4, -125.2, i / 5), x = -7.6 - (i % 2) * 0.8; B.add('ground', new THREE.SphereGeometry(1, 14, 8), M4(x, y0 - 0.3, z, 0.2, 3.6, 1.4 + (i % 3) * 0.25, 2.6), 0x8c7a60, 0.06); }
  }

  // a fire bowl on a stone in the river
  _bowl(B, cyl, x, y, z, addFire) {
    cyl('metal', 0x3a3531, x, y - 0.15, z, 0.36, 0.22, 0.28, 8);
    return addFire(x, y + 0.12, z, 0.75, { on: false, intensity: 40, dist: 24, color: 0xff6a3a, prio: 1.6, cast: false });
  }
  // a lamp stone on the rim: a squat granite post with a bowl of fire
  _lampStone(B, box, cyl, circle, x, y, z, addFire) {
    box('granite', 0x8a7466, x, y - 0.2, z, 0.8, 0.5, 0.8); cyl('granite', 0x9a8474, x, y + 0.3, z, 0.2, 0.3, 1.5, 8); cyl('granite', 0x8a7466, x, y + 1.8, z, 0.46, 0.22, 0.3, 8);
    circle(x, z, 0.45, y + 2.1);
    return addFire(x, y + 2.12, z, 0.75, { on: false, intensity: 44, dist: 25, color: 0xff7a3a, prio: 1.6, cast: false });
  }

  // banana groves, cane, palms and the boulder hills behind them
  _country(B, boulder, stack, big, granCol, cyl, blob, palm, GR, BS) {
    const r = rng(77), T = (x, z) => this.terrain(x, z), leafG = bananaLeafGeo(), bladeG = bladeGeo();
    const view = (x, z) => x > 2 && x < 18 && z > -3 && z < 16; // the title camera stands here
    const banana = (x, z, s = 1) => {
      const y = T(x, z) - 0.1, h = (1.7 + r() * 0.9) * s, lean = (r() - 0.5) * 0.12, la = r() * 6.28;
      B.add('bark', new THREE.CylinderGeometry(0.1 * s, 0.16 * s, h, 7), M4(x, y + h / 2, z, la, 1, 1, 1, lean, 0), r() < 0.5 ? 0x5e6a36 : 0x6c6a3c, 0.1);
      const nl = 6 + Math.floor(r() * 3);
      for (let i = 0; i < nl; i++) {
        const a = la + i * 2.4 + r() * 0.4, up = 0.25 + r() * 0.75, len = (1.7 + r() * 0.8) * s, w = (0.55 + r() * 0.2) * s;
        const dead = r() < 0.18, col = dead ? 0x6a5a30 : r() < 0.5 ? 0x5f8c34 : 0x4e7a2c;
        B.add('frond', leafG, M4(x, y + h - 0.05, z, a, w, dead ? -1.0 : 1, len, dead ? 0.6 : -up, 0), col, 0.12);
      }
      if (r() < 0.3) { // a hanging bunch, and the purple bud below it
        const a = r() * 6.28, bx = x + Math.sin(a) * 0.3 * s, bz = z + Math.cos(a) * 0.3 * s;
        B.add('bark', new THREE.CylinderGeometry(0.16 * s, 0.11 * s, 0.6 * s, 6), M4(bx, y + h - 0.65 * s, bz, 0, 1, 1, 1, 0.2, 0), 0x6a7a30, 0.12);
        B.add('frond', new THREE.ConeGeometry(0.08 * s, 0.26 * s, 6), M4(bx, y + h - 1.1 * s, bz, 0, 1, 1, 1, Math.PI, 0), 0x5a2438, 0.1);
      }
    };
    const cane = (x, z, s = 1) => {
      const y = T(x, z) - 0.1, n = 5 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = r() * 0.35, h = (2.4 + r() * 1.2) * s, ln = 0.03 + r() * 0.1, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
        B.add('bark', new THREE.CylinderGeometry(0.025, 0.035, h, 4), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, y + h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), r() < 0.5 ? 0x8a8448 : 0x6e5a3e, 0.12);
        const tx = bx + Math.cos(a) * Math.sin(ln) * h, tz = bz + Math.sin(a) * Math.sin(ln) * h;
        for (let k = 0; k < 3; k++) B.add('frond', bladeG, M4(tx, y + h - 0.2 - k * 0.35, tz, r() * 6.28, 1.4, 1, 1.1 + r() * 0.6, -0.5 - r() * 0.5, 0), r() < 0.5 ? 0x6a8a3a : 0x587a34, 0.12);
      }
    };
    this._mkBanana = banana; this._mkCane = cane;
    // banana plantations: rows across the groves, kept off the way and out of the title camera's view
    for (let z = 14; z > -46; z -= 2.6) for (let x = -24; x <= 22; x += 2.7) {
      const px = x + (r() - 0.5) * 1.0, pz = z + (r() - 0.5) * 1.0, sd = this.walkSd(px, pz);
      if (sd < 1.6 || sd > 14 || view(px, pz) || this.circles.some((c) => c.r > 1 && Math.hypot(px - c.x, pz - c.z) < c.r + 0.8)) continue;
      if (px > 8 && pz < -21 && pz > -42) continue; // cane country
      if (r() < 0.82) banana(px, pz, 0.85 + r() * 0.35);
    }
    // standing cane round the cut field
    for (let z = -20; z > -44; z -= 1.15) for (let x = 7; x < 22; x += 1.15) {
      const px = x + (r() - 0.5) * 0.5, pz = z + (r() - 0.5) * 0.5, sd = this.walkSd(px, pz);
      if (sd < 0.9 || this.circles.some((c) => c.r > 1 && Math.hypot(px - c.x, pz - c.z) < c.r + 0.3)) continue;
      cane(px, pz, 0.9 + r() * 0.2);
    }
    // stubble in the cut field
    for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 5.6, x = 3.6 + Math.cos(a) * d, z = -30.4 + Math.sin(a) * d; if (this.walkSd(x, z) > -0.4) continue; B.add('bark', new THREE.CylinderGeometry(0.02, 0.03, 0.18, 4), M4(x, T(x, z) + 0.05, z, 0, 1, 1, 1, (r() - 0.5) * 0.4, 0), 0x7a6a40, 0.2); }
    // coconut palms along the river and over the groves
    for (const [x, z, s] of [[-12, 12, 1.0], [-18, 4, 1.1], [-7, -14, 0.9], [10, -24, 1.0], [-14, -88, 1.1], [9, -93, 1.0], [-9, -116, 1.05], [-8.5, -127, 1.0], [8.4, -125, 1.15], [-14, -101, 1.0]]) if (this.walkSd(x, z) > 2) palm(x, z, s);
    // boulder hills: heaps and stacks on every side, out to where the backdrop takes over
    const placed = [];
    for (let i = 0; i < 4000 && placed.length < 150; i++) {
      const x = -70 + r() * 140, z = -200 + r() * 225, sd = this.walkSd(x, z);
      if (sd < 5 || sd > 48 || view(x, z) || this.rivDist(x, z) < rivW(z) + 2.5 || Math.hypot(x - AX, z - AZ) < AR + 6) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7)) continue;
      placed.push([x, z]);
      const q = r(), s = 2.2 + r() * 2.6;
      if (q < 0.3) stack(x, z, [s, s * (0.6 + r() * 0.6), ...(r() < 0.5 ? [s * (0.5 + r() * 0.7)] : [])], { collide: false });
      else { boulder(x, z, s, { hero: s > 3.6, collide: false, sy: 0.7 + r() * 0.5 }); for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const a = r() * 6.28, d = s * (0.9 + r() * 0.6); boulder(x + Math.cos(a) * d, z + Math.sin(a) * d, s * (0.4 + r() * 0.4), { collide: false }); } }
    }
    // small rock everywhere off the way
    for (let i = 0; i < 380; i++) {
      const x = -50 + r() * 100, z = -190 + r() * 205, sd = this.walkSd(x, z);
      if (sd < 1.5 || sd > 30 || view(x, z)) continue;
      const y = T(x, z); if (y < WATER - 0.4) continue;
      boulder(x, z, 0.3 + r() * 0.8, { collide: false, sink: 0.4 });
    }
    // boulders heaped along both banks, where the water has washed the earth from between them
    for (let i = 0, n = 0; i < 3000 && n < 170; i++) {
      const x = -68 + r() * 140, z = -200 + r() * 125, rd = this.rivDist(x, z), rw = rivW(z), sd = this.walkSd(x, z);
      if (rd < rw - 1 || rd > rw + 7 || sd < 2.2 || view(x, z)) continue;
      const s = 0.8 + r() * 2.2; if (sd < s * 1.2 + 0.4) continue;
      boulder(x, z, s, { collide: false, sink: 0.35, sy: 0.6 + r() * 0.35, sx: 0.9 + r() * 0.4 }); n++;
    }
    // rocks standing out of the river
    for (let i = 0; i < 160; i++) {
      const x = -60 + r() * 130, z = -200 + r() * 120, rd = this.rivDist(x, z);
      if (rd > rivW(z) + 1 || this.walkSd(x, z) < 1.4) continue;
      boulder(x, z, 0.5 + r() * 1.6, { collide: false, sink: 0.35, sy: 0.6 + r() * 0.3, col: r() < 0.5 ? GR.grey : GR.dark });
    }
  }

  // Wherever the walkable ground stops, something stands: boulders, banana and cane, river stones in the water.
  _edges(B, boulder, granCol, GR, blob) {
    const r = rng(31), T = (x, z) => this.terrain(x, z);
    const at = (x, z, dir, far) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.2)) return;
      const y = T(x, z), zn = this.zone(z), q = r(), wetHere = y < WATER - 0.05;
      if (wetHere) { // river stones, of every size, not in a row
        if (!far && q < 0.3) return;
        const s = far ? 0.7 + r() * 1.4 : 0.35 + r() * 0.6, out = far ? r() * 1.6 : r() * 0.5, nx = Math.cos(dir), nz = -Math.sin(dir); // nx,nz: across the edge line
        const px = x + nx * out * (this.walkSd(x + nx, z + nz) > this.walkSd(x, z) ? 1 : -1), pz = z + nz * out * (this.walkSd(x + nx, z + nz) > this.walkSd(x, z) ? 1 : -1);
        const sx = 0.8 + r() * 0.6, room = (this.walkSd(px, pz) + 0.25) / Math.max(sx, 1.15);
        if (room > 0.3) boulder(px, pz, Math.min(s, room), { collide: false, sink: 0.3 + r() * 0.3, sy: 0.5 + r() * 0.35, sx, sz: 0.85 + r() * 0.3, col: r() < 0.5 ? GR.grey : GR.dark });
        return;
      }
      if (zn === 0 && z < 15 && !(x > 2 && x < 18 && z > -3 && z < 16)) { // the groves are walled by their own plants (not in front of the title camera): banana, and cane by the cut field
        const caneHere = x > 7 && z < -20 && z > -43;
        if (far) { if (q < 0.78) { if (caneHere) this._mkCane(x, z, 1); else this._mkBanana(x, z, 0.85 + r() * 0.3); return; } }
        else if (q < 0.62) { if (caneHere) this._mkCane(x, z, 0.8); else this._mkBanana(x, z, 0.4 + r() * 0.25); return; }
      }
      if (zn === 2 && z < -111 && z > -125 && !far) return; // the hall's own walls and the sand line it
      if (far && x > 2 && x < 18 && z > -3 && z < 16) return; // nothing big in front of the title camera
      const s = far ? 1.1 + r() * 1.3 : 0.35 + r() * 0.45;
      boulder(x, z, s, { collide: false, sink: far ? 0.3 : 0.35, hero: far && s > 2 });
    };
    for (const [off, far, gap] of [[0.5, false, 0.75], [1.9, true, 1.9]]) for (const line of this._outline(-30, 30, -172, 16, off)) {
      let acc = 0, next = r() * gap;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; at(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az), far); next += gap * (0.8 + r() * 0.5); }
        acc += seg;
      }
    }
  }

  _terrainMesh(mats, r) {
    const x0 = -72, x1 = 76, z0 = -204, z1 = 34, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cSoil = new THREE.Color(0x3e3024), cPath = new THREE.Color(0x8a725a), cStraw = new THREE.Color(0x6e5e3c), cRock = new THREE.Color(0x9a7868), cRock2 = new THREE.Color(0x7e6458),
      cSand = new THREE.Color(0xa08c70), cWet = new THREE.Color(0x4e443a), cBed = new THREE.Color(0x2a2622), cGrass = new THREE.Color(0x4a4a2a), cLich = new THREE.Color(0x7a7e5e), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2)), zn = this.zone(cz);
      if (zn === 0) tmp.copy(cSoil).lerp(cGrass, smooth(sat(n * 1.6 - 0.4)));
      else tmp.copy(cRock2).lerp(cRock, smooth(sat(n * 1.4 - 0.2)));
      tmp.lerp(zn === 0 ? cPath : cRock, (1 - smooth(sat((sd + 1.0 + n * 0.8) / 1.4))) * (zn === 0 ? 1 : 0.6)); // the trodden way
      if (Math.hypot(cx - 3.6, cz + 30.4) < 6.4) tmp.lerp(cStraw, 0.7);
      const rd = this.rivDist(cx, cz);
      if (rd < rivW(cz) + 4 || cy < 0.6) tmp.lerp(cSand, smooth(sat(1 - (cy - 0.05) / 0.9)) * 0.85);        // sand along the water
      if (cy < WATER + 0.02) tmp.lerp(cWet, 0.7);
      if (cy < WATER - 0.5) tmp.lerp(cBed, smooth(sat((-cy - 0.5) / 0.8)));
      if (Math.hypot(cx - AX, cz - AZ) < AR + 1.5 && cy > WATER - 0.05) { // the sheet of rock: weathered in streaks down its slope, lichen in patches
        const streak = fbm(cx * 0.9 + 3, cz * 0.12 + 1, 3), lich = fbm(cx * 0.5 - 7, cz * 0.5 + 2, 3);
        tmp.copy(cRock).lerp(cRock2, smooth(sat(n * 1.8 - 0.5))).lerp(cBed, smooth(sat((streak - 0.58) * 5)) * 0.55).lerp(cLich, smooth(sat((lich - 0.62) * 6)) * 0.6);
      }
      tmp.lerp(cRock, smooth(sat((slope - 0.9) / 0.9)) * 0.8);
      const v = 0.82 + n * 0.4 + (r() - 0.5) * 0.1;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    const far = new THREE.Mesh(new THREE.CircleGeometry(900, 40), new THREE.MeshBasicMaterial({ color: 0x0c0a0e })); far.rotation.x = -Math.PI / 2; far.position.set(0, -6, -80); this.scene.add(far);
  }

  _scatterGrass(r, dens, put) {
    for (let i = 0; i < Math.floor(90000 * dens); i++) {
      const x = -36 + r() * 72, z = -170 + r() * 186, sd = this.walkSd(x, z);
      if (sd > 10) continue;
      const y = this.terrain(x, z); if (y < WATER + 0.05) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3), zn = this.zone(z);
      if (zn === 3 || (zn === 1 && r() < 0.7) || (z < -111 && z > -125)) continue;
      if (sd < 0) { if ((sd < -1.2 && r() < 0.9) || r() > 0.25 + patch * 0.5) continue; put(x, y, z, 0.16 + r() * 0.18, 0.75 + r() * 0.35); }
      else { if (r() > 0.3 + patch * 0.8) continue; put(x, y - 0.03, z, 0.35 + r() * 0.4, 0.8 + r() * 0.5); }
    }
  }

  _decals() {
    this._shrineDecals();
    this.veil = this._veil(0, this.prof(-134.2) + 2.2, -134.2, 5.8, 4.8);
  }

  _backdrop() { // hills of boulders on every side, far out; in the north-east the river's gap between them
    const g = new THREE.Group(), rr = rng(19), mat = new THREE.MeshBasicMaterial({ color: 0x120e16, fog: false }), mat2 = new THREE.MeshBasicMaterial({ color: 0x0d0b12, fog: false });
    const ico = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 46; i++) { // each hill: a long whaleback with boulders heaped along its crest
      const a = (i / 46) * Math.PI * 2 + rr() * 0.08, d = 185 + rr() * 70, cx = Math.sin(a) * d, cz = Math.cos(a) * d - 80;
      if (Math.abs(a - 2.75) < 0.12) continue; // where the river goes out
      const L = 22 + rr() * 30, H = 10 + rr() * 22, ry = a + Math.PI / 2 + (rr() - 0.5) * 0.6;
      const m = new THREE.Mesh(ico, mat); m.position.set(cx, -6, cz); m.scale.set(L, H, 14 + rr() * 10); m.rotation.y = ry; g.add(m);
      for (let k = 0; k < 7; k++) {
        const u = (rr() - 0.5) * L * 1.3, s = 3 + rr() * 6, bx = cx + Math.cos(ry) * u, bz = cz - Math.sin(ry) * u, top = -6 + H * Math.sqrt(Math.max(0, 1 - (u / L) ** 2)) * 0.95;
        const b = new THREE.Mesh(ico, mat); b.position.set(bx, top + s * 0.5, bz); b.scale.set(s * 1.1, s, s); b.rotation.y = rr() * 3; g.add(b);
        if (rr() < 0.35) { const b2 = new THREE.Mesh(ico, mat); b2.position.set(bx + (rr() - 0.5) * s * 0.4, top + s * 1.6, bz); b2.scale.set(s * 0.8, s * 0.75, s * 0.8); g.add(b2); } // balanced on top
      }
    }
    for (const [R, hb, hk, col, k] of [[480, 20, 46, 0x0b0910, 3.1], [760, 40, 90, 0x09080e, 5.3]]) { // farther ridges
      const N = 120, pos = [];
      const Hh = (a) => hb + hk * (0.3 + 0.7 * fbm(a * k + R * 0.01, 7.7, 3));
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -40), ...P(v, -40), ...P(v, Hh(v)), ...P(u, -40), ...P(v, Hh(v)), ...P(u, Hh(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    void mat2;
    this.scene.add(g); this.backdrop = g;
  }

  _lights() {
    super._lights();
    this.hemi.color.set(0x8a84c0); this.hemi.groundColor.set(0x4a3426);
    this.moon.color.set(0xf2e4d0);
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x261f2e), d: 0.017, hemi: 2.6, moon: 5.8, vol: 0.009 },
      { fog: new THREE.Color(0x28212c), d: 0.014, hemi: 2.5, moon: 6.4, vol: 0.007 },
      { fog: new THREE.Color(0x212436), d: 0.012, hemi: 2.6, moon: 7.0, vol: 0.0045 },
      { fog: new THREE.Color(0x261c26), d: 0.011, hemi: 2.4, moon: 7.2, vol: 0.004 },
    ];
  }

  bleed(x, z) { // he has fallen: his blood goes into the river nearest where he lay
    if (!this.river) return;
    const xs = Math.max(x, this.shoreX(z) + 3); this.river.material.uniforms.uRedC.value.set(xs, z); this.redT = 0;
  }
  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    // the base class aims its moon its own way: aim ours
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.position.set(sx + MOON10.x * 80, sy + MOON10.y * 80, sz + MOON10.z * 80);
    this.fx.setMoon(this.moon, MOON10, this._zf.vol, this._zf.y);
    if (this.river) {
      const u = this.river.material.uniforms; u.uT.value = this.time; u.uCam.value.copy(camera.position);
      if (this.redT != null) { this.redT += dt; u.uRed.value = smooth(sat(this.redT / 4)) * (1 - smooth(sat((this.redT - 14) / 30))); }
    }
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (zn === 0 && R() < dt * 9) { // fireflies in the groves
      const a = R() * 6.28, d = 3 + R() * 16, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 2.2, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.075, s1: 0.06, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if ((zn === 2 || zn === 3) && R() < dt * 3) { // mist on the river
      const x = focus.x + (R() - 0.5) * 40, z = focus.z + (R() - 0.5) * 40, y = this.terrain(x, z);
      if (y < WATER + 0.1) fx.alpha.spawn({ x, y: WATER + 0.3 + R() * 0.5, z, vx: 0.25 + (R() - 0.5) * 0.2, vz: -0.15 + (R() - 0.5) * 0.2, life: 9, s0: 3, s1: 6.5, r: 0.36, g: 0.36, b: 0.42, a: 0.045 });
    }
    if (zn === 1 && R() < dt * 2) { // dust off the stone
      const x = focus.x + (R() - 0.5) * 20, z = focus.z + (R() - 0.5) * 20;
      fx.alpha.spawn({ x, y: focus.y + 2 + R() * 4, z, vx: 0.3, vy: -0.1, vz: (R() - 0.5) * 0.3, life: 6, s0: 0.04, s1: 0.04, r: 0.6, g: 0.52, b: 0.48, a: 0.4 });
    }
  }
}
