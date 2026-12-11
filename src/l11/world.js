// Level 11, Kateel: areca groves in the monsoon → the Nandini in spate, crossed by bamboo bridges and rock islets →
// the laterite terrace on the island → the great rock in the north channel, ringed with hives of rock-bees.
// The river runs in two channels round the island, west to the sea. The ground is one height function: a profile
// down the level, river beds cut wherever the channels run and no walkable ground is near, and bridge decks over them.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';
import { Rain, overcastSky, riverMaterial, floodMaterial, Bolt } from './weather.js';
import { coracleShelter } from './coracle.js';

const V3 = THREE.Vector3;
export const ARENA11 = { x: 0, z: -153, r: 14, y: 2.6 };
export const WATER = 0;
const BED = -2.4;
// the hive rocks round the rim: angle from the bridge (+z), clockwise seen from above
export const HIVE_ANG = [60, 120, 180, 240, 300].map((d) => d * Math.PI / 180);
// the height of the walkable ground down the level; a third entry 1 = linear (the steps), else eased
const PROF = [[40, 1.8], [12, 1.8], [-1, 1.7], [-10, 1.5], [-16, 1.32], [-20.5, 1.1], [-25.5, 1.1], [-30, 1.42], [-38, 1.9], [-44, 1.8], [-49, 1.4], [-60, 1.3], [-67.6, 1.4], [-75, 1.62], [-78.5, 1.7], [-85, 1.7], [-89, 1.6], [-96.6, 1.42], [-106.2, 1.45], [-114.0, 4.2, 1], [-130, 4.2], [-136.5, 2.6], [-300, 2.6]];
const along = (T, z) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], T[i][2] ? u : smooth(u)); }
  return T[T.length - 1][1];
};
// the banks of the two channels
const bankS = (x) => -55.6 + 1.4 * Math.sin(x * 0.07 + 1.3) + 0.7 * Math.sin(x * 0.21);
const bankN = (x) => -104.6 + 1.6 * Math.sin(x * 0.06 + 0.4) + 0.6 * Math.sin(x * 0.23 + 2);
const bankI = (x) => -130.4 + 1.0 * Math.sin(x * 0.08 + 2.2);
const bankF = (x) => -186 + 5 * Math.sin(x * 0.045) + 2 * Math.sin(x * 0.13 + 1);
// standing water: in the grove, in ruts on the paths, in hollows of the great rock
const FLOODS = [{ x: -1, z: -23, r: 7.2, dip: 0.12 }, { x: -2.2, z: -11.5, r: 1.9, dip: 0.14 }, { x: 4.5, z: -35.6, r: 2.0, dip: 0.13 }, { x: 3.4, z: -44.6, r: 1.6, dip: 0.12 },
  { x: -6.2, z: -148, r: 2.2, dip: 0.12 }, { x: 7.4, z: -158.5, r: 2.6, dip: 0.14 }, { x: -3, z: -162.4, r: 1.6, dip: 0.1 }];

export class Level11 extends Level {
  _init() {
    this.arena = ARENA11;
    const A = ARENA11;
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6.5, pad: 3 },                                              // 0 the clearing where you wake
      { t: 'p', pts: [[0, -0.5], [-2.6, -9], [-2, -17.5]], w: 2.2, pad: 2.5 },             // 1 the grove path
      { t: 'c', x: -1, z: -23, r: 5.6, pad: 2 },                                           // 2 the flooded grove
      { t: 'p', pts: [[-0.5, -27.5], [4.2, -34], [5, -41], [2.2, -47]], w: 2.2, pad: 2.5 }, // 3 between the areca rows
      { t: 'p', pts: [[-5, -25.4], [-10.6, -29.6]], w: 1.3, pad: 2 },                      // 4 to the spirit stone
      { t: 'c', x: -13, z: -31.2, r: 2.8, pad: 1.5 },                                      // 5 the spirit stone
      { t: 'p', pts: [[5, -38], [10, -39]], w: 1.3, pad: 2 },                              // 6 to the farmhouse
      { t: 'c', x: 11.6, z: -39.4, r: 2.8, pad: 1.5 },                                     // 7 the farmhouse yard
      { t: 'c', x: 1.2, z: -51, r: 4.6, pad: 2.5 },                                        // 8 the ghat on the south bank
      { t: 'p', pts: [[1.2, -54], [3.6, -65]], w: 1.0, pad: 3, bridge: true, arch: 0.3 },   // 9 first bridge
      { t: 'c', x: 4, z: -67.6, r: 3.1, pad: 2 },                                          // 10 first islet
      { t: 'p', pts: [[3, -70.2], [-1.8, -77.4]], w: 1.0, pad: 3, bridge: true, arch: 0.28 },  // 11 second bridge
      { t: 'c', x: -3, z: -81.6, r: 5.4, pad: 2 },                                         // 12 the middle islet (fire)
      { t: 'p', pts: [[-7.8, -83.6], [-14.2, -87]], w: 0.95, pad: 3, bridge: true, arch: 0.22 }, // 13 side bridge
      { t: 'c', x: -16.2, z: -88, r: 2.6, pad: 1.5 },                                      // 14 the hermit's rock (soma)
      { t: 'p', pts: [[-1, -86.2], [2.8, -94]], w: 1.0, pad: 3, bridge: true, arch: 0.28 },   // 15 third bridge
      { t: 'c', x: 4, z: -96.6, r: 3.1, pad: 2 },                                          // 16 last islet
      { t: 'p', pts: [[3.4, -99.4], [0.6, -107.2]], w: 1.0, pad: 3, bridge: true, arch: 0.3 }, // 17 fourth bridge
      { t: 'p', pts: [[0.6, -106], [0, -115.6]], w: 1.8, pad: 2.5 },                       // 18 the laterite steps
      { t: 'r', x0: -9.5, x1: 9.5, z0: -128.6, z1: -114, pad: 0.6 },                       // 19 the terrace
      { t: 'p', pts: [[0, -127.8], [0, -140.6]], w: 1.1, pad: 3, bridge: true, arch: 0.18 },  // 20 the last bridge
      { t: 'c', x: A.x, z: A.z, r: A.r, pad: 1.5 },                                        // 21 the rock
    ];
    this.landShapes = this.shapes.filter((s) => !s.bridge);
    this.bridges = this.shapes.filter((s) => s.bridge).map((s) => ({ s, a: s.pts[0], b: s.pts[1], w: s.w, arch: s.arch }));
    for (const b of this.bridges) { b.ya = this.terrain(b.a[0], b.a[1]); b.yb = this.terrain(b.b[0], b.b[1]); b.len = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]); }
    this.floods = FLOODS.map((f) => { let y = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; y = Math.min(y, this.terrain(f.x + Math.cos(a) * f.r * 0.92, f.z + Math.sin(a) * f.r * 0.92)); } return { ...f, y: y - 0.025 }; });
    this.gate = { on: false, x0: -1.7, x1: 1.7, z0: -138.4, z1: -137.6, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z); }
  sdLand(x, z) { let m = 1e9; for (const s of this.landShapes) m = Math.min(m, this._sd(s, x, z)); return m; }
  chan(x, z) { // 1 where a channel of the river runs
    const s = smooth(sat((bankS(x) - z) / 2.5)) * smooth(sat((z - bankN(x)) / 2.5));
    const n = smooth(sat((bankI(x) - z) / 2.0)) * smooth(sat((z - bankF(x)) / 4));
    return Math.max(s, n);
  }
  landY(x, z, sd) {
    let y = this.prof(z);
    const out = smooth(sat((sd - 0.4) / 6)), n = fbm(x * 0.07 + 3.3, z * 0.07 + 1.1, 3);
    if (z > -54) y += out * ((n - 0.5) * 1.3 + 0.25);                                       // the groves: near flat, as gardens are
    else if (z < bankN(x) + 1 && z > bankI(x) - 3) y += out * (0.6 + n * 2.6) * smooth(sat((Math.abs(x) - 9) / 9)); // the island rises to either side of the terrace
    if (z < bankF(x) + 4) y += smooth(sat((bankF(x) + 4 - z) / 14)) * (5 + n * 9);           // the far bank and its hills
    for (const f of FLOODS) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) y -= f.dip * smooth(1 - d / f.r); }
    const da = Math.hypot(x - ARENA11.x, z - ARENA11.z);
    if (da < ARENA11.r + 4) y += (fbm(x * 0.21 + 4, z * 0.21 + 9, 2) - 0.5) * 0.22 * (1 - smooth(sat((da - 11) / 3)));            // the rock's back, worn into low swells
    if (da > ARENA11.r - 0.2 && da < ARENA11.r + 4) y += 0.5 * smooth(sat((da - ARENA11.r + 0.2) / 1.2)) * (0.6 + n); // a lip of rock round the top of the great rock
    return y;
  }
  terrain(x, z) {
    const sd = this.sdLand(x, z), land = this.landY(x, z, sd), c = this.chan(x, z);
    if (c < 1e-4) return land;
    const edge = sd + (noise2(x * 0.45, z * 0.45) - 0.5) * 1.1, w = c * smooth(sat((edge - 0.5) / 2.6));
    const bed = BED + (fbm(x * 0.08 + 7, z * 0.08 + 2, 2) - 0.5) * 1.3;
    return lerp(land, bed, w) + w * (1 - w) * 1.6 * (noise2(x * 0.9, z * 0.9) - 0.4); // broken rock where the bank goes down
  }
  deckY(b, x, z) {
    const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], t = sat(((x - b.a[0]) * dx + (z - b.a[1]) * dz) / (b.len * b.len));
    return lerp(b.ya, b.yb, t) + b.arch * Math.sin(t * Math.PI);
  }
  onBridge(x, z, m = 0.35) { for (const b of this.bridges) if (this._sd(b.s, x, z) < m) return b; return null; }
  height(x, z) {
    let y = this.terrain(x, z);
    for (const b of this.bridges) { if (this._sd(b.s, x, z) < 0.35) { const d = this.deckY(b, x, z); if (d > y) y = d; } }
    return y;
  }
  zone(z) { return z > -53.5 ? 0 : z > -107 ? 1 : z > -138.2 ? 2 : 3; }
  wet(x, z) { for (const f of this.floods) if (Math.hypot(x - f.x, z - f.z) < f.r && this.terrain(x, z) < f.y) return true; return false; }
  surface(x, z) { return this.onBridge(x, z) || (z < -114 && z > -129) || z < -138 ? 1 : 0; }
  ambience(zn) { return [1, 3, 2, 3][zn]; }

  _mats() { // everything is wet: a sheen on stone, earth, bark and the big glossy leaves
    const m = super._mats();
    m.stone.roughness = 0.55; m.ground.roughness = 0.66; m.bark.roughness = 0.62; m.leaf.roughness = 0.42; m.leaf.envMapIntensity = 1.3; m.stone.envMapIntensity = 0.9; m.ground.envMapIntensity = 0.7;
    return m;
  }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261211), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, addFire, tree, banyan, tiledRoof, palm, nagaKatte, log, dhuni, lampPost, pillar } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z), A = ARENA11, AX = A.x, AZ = A.z, AY = A.y;
    const LAT = [0x8a3a22, 0x7a321e, 0x9a4428, 0x6e2c1a, 0x84402a], lat = () => LAT[Math.floor(r() * LAT.length)];
    const BAMBOO = 0x7a7444, BAMBOO2 = 0x5e5a34, WOOD = 0x33241a, BRASS = 0xb08a3e, ROCK = 0x3c3532, ROCK2 = 0x2e2a28, MOSS = 0x3a4a2e;
    const LEAF = [0x203f1c, 0x2a4c22, 0x1c3418, 0x2f5426];
    this.riverObs = []; // rocks and posts in the water, for the foam behind them
    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const frondG = new THREE.ConeGeometry(0.3, 1, 4), fernG = new THREE.ConeGeometry(0.2, 1, 4);
    const stalk = (key, col, bx, by, bz, rt, rb, h, a, ln, seg = 5) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, by + Math.cos(ln) * h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), col);
    const areca = (x, z, s = 1, vine = false) => { // the areca palm: a grey pole ringed with old leaf scars, a green crownshaft, a small crown
      const y = T(x, z) - 0.3, h = (9.5 + r() * 4) * s, a = r() * 6.283, ln = r() * 0.05, top = (k) => [x + Math.cos(a) * Math.sin(ln) * h * k, y + Math.cos(ln) * h * k, z + Math.sin(a) * Math.sin(ln) * h * k];
      stalk('bark', r() < 0.5 ? 0x8a857a : 0x7c776c, x, y, z, 0.075 * s, 0.1 * s, h * 0.55, a, ln);
      const m = top(0.55); stalk('bark', 0x6d695f, m[0], m[1] - 0.05, m[2], 0.07 * s, 0.075 * s, h * 0.38, a, ln);
      const c = top(0.93); stalk('leaf', 0x3d6a2a, c[0], c[1] - 0.2, c[2], 0.1 * s, 0.12 * s, 1.1 * s, a, ln, 6);
      const t = [c[0], c[1] + 0.8 * s, c[2]], nf = 7 + Math.floor(r() * 3);
      for (let i = 0; i < nf; i++) {
        const fa = (i / nf) * 6.283 + r() * 0.5, droop = 0.95 + r() * 0.75, len = (2.1 + r() * 0.8) * s;
        B.add('leaf', frondG, M4(t[0] + Math.sin(fa) * Math.sin(droop) * len / 2, t[1] + Math.cos(droop) * len / 2, t[2] + Math.cos(fa) * Math.sin(droop) * len / 2, fa, 1.15 * s, len, 0.16, droop, 0), LEAF[i % 4], 0.18);
      }
      if (r() < 0.7) blob('leaf', r() < 0.5 ? 0x9a6a1c : 0x6a7a2a, c[0] + Math.cos(a) * 0.16, c[1] - 0.25, c[2] + Math.sin(a) * 0.16, 0.22 * s, 1.3, 0); // a bunch of nuts
      if (vine) for (let i = 0; i < 6; i++) { const yy = y + 0.8 + i * 0.7, aa = i * 1.9; blob('leaf', i % 2 ? 0x1d3a1a : 0x27481f, x + Math.cos(aa) * 0.16, yy, z + Math.sin(aa) * 0.16, 0.22 + r() * 0.1, 1.2, 0); } // pepper climbing it
      if (this.walkSd(x, z) < 1.2) circle(x, z, 0.14 * s, y + h);
    };
    const plantain = (x, z, s = 1) => {
      const y = T(x, z) - 0.1, fg = new THREE.ConeGeometry(0.34, 1, 4);
      for (let k = 0; k < 2 + (r() < 0.5 ? 1 : 0); k++) {
        const ox = x + (r() - 0.5) * 0.9, oz = z + (r() - 0.5) * 0.9, h = (1.5 + r() * 1.3) * s;
        cyl('leaf', 0x3d5a2c, ox, y, oz, 0.09, 0.14, h, 6);
        for (let i = 0; i < 5; i++) { const a = r() * 6.283, droop = 0.5 + r() * 0.8, len = (1.5 + r() * 0.7) * s; B.add('leaf', fg, M4(ox + Math.sin(a) * Math.sin(droop) * len / 2, y + h + Math.cos(droop) * len / 2 - 0.1, oz + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.6, len, 0.12, droop, 0), i % 2 ? 0x2f5226 : 0x3e6a2e, 0.18); }
      }
    };
    const fern = (x, z, s = 1, y = null) => {
      y ??= T(x, z) - 0.05; const nf = 6 + Math.floor(r() * 4);
      for (let i = 0; i < nf; i++) { const a = (i / nf) * 6.283 + r() * 0.5, droop = 0.75 + r() * 0.6, len = (0.8 + r() * 0.6) * s; B.add('leaf', fernG, M4(x + Math.sin(a) * Math.sin(droop) * len / 2, y + Math.cos(droop) * len / 2, z + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.3 * s, len, 0.25, droop, 0), i % 2 ? 0x24452a : 0x2f5a30, 0.2); }
    };
    const earS = new THREE.Shape(); earS.moveTo(0, 0); earS.bezierCurveTo(0.36, -0.06, 0.46, 0.5, 0, 0.82); earS.bezierCurveTo(-0.46, 0.5, -0.36, -0.06, 0, 0);
    const earG = new THREE.ExtrudeGeometry(earS, { depth: 0.012, bevelEnabled: false, curveSegments: 5 }); earG.translate(0, -0.05, -0.006);
    { const p = earG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + 0.09 * Math.abs(x) * 2 - 0.05 * Math.sin(y * 3.8)); } earG.computeVertexNormals(); } // cupped, and bowed along the rib
    const bush = (x, z, s = 1) => { // colocasia: broad leaves on soft stalks, bowed by the rain
      const y = T(x, z) - 0.05, n = 4 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r() * 0.6, ln = 0.25 + r() * 0.35, h = (0.55 + r() * 0.6) * s * 1.6, bx = x + Math.cos(a) * 0.12, bz = z + Math.sin(a) * 0.12;
        stalk('leaf', 0x4a6a2e, bx, y, bz, 0.012, 0.022, h, a, ln, 4);
        const tx = bx + Math.cos(a) * Math.sin(ln) * h, ty = y + Math.cos(ln) * h, tz = bz + Math.sin(a) * Math.sin(ln) * h, droop = 1.25 + r() * 0.45, k = s * (0.8 + r() * 0.5);
        B.add('leaf', earG, M4(tx, ty, tz, Math.PI / 2 - a, k, k, k, droop, 0), LEAF[(i + 1) % 4], 0.2); // the blade hangs from the top of its stalk
      }
    };
    const boulder = (x, z, s, y = null, col = null, coll = true) => { y ??= T(x, z); blob('stone', col ?? (r() < 0.5 ? ROCK : ROCK2), x, y + s * 0.25, z, s, 0.62 + r() * 0.2, 1, 1 + r() * 0.3, 0.85 + r() * 0.3, r() * 6); if (coll && this.walkSd(x, z) < s + 0.5) circle(x, z, s * 0.86, y + s * 0.9); };
    const block = (x, y, z, ry, w = 0.58, h = 0.3, d = 0.34, col = null) => box('stone', col ?? lat(), x, y, z, w, h, d, ry + (r() - 0.5) * 0.06, (r() - 0.5) * 0.04, (r() - 0.5) * 0.04, 0.14);
    // a laterite wall laid in courses between two points: the red block of the coast, pitted and mossed
    const latWall = (x0, z0, x1, z1, h = 1.0, y0 = null) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, n = Math.max(1, Math.round(len / 0.6)), rows = Math.round(h / 0.3);
      for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
        const u = (i + 0.5 + (j % 2) * 0.5) / n; if (u > 1) continue;
        const x = lerp(x0, x1, u), z = lerp(z0, z1, u), y = (y0 ?? T(x, z)) - 0.15 + j * 0.3;
        block(x, y, z, ry, len / n - 0.03);
      }
      for (let i = 0; i < n; i += 2) if (r() < 0.6) { const u = (i + 0.5) / n, x = lerp(x0, x1, u), z = lerp(z0, z1, u); blob('leaf', MOSS, x, (y0 ?? T(x, z)) - 0.15 + rows * 0.3, z, 0.22 + r() * 0.12, 0.45, 0); }
    };
    const pot = (x, y, z, s = 1, col = 0x6a3424, key = 'stone') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    const torch = (x, z, lit = true, o = {}) => { // a bamboo pole with a covered oil lamp: a little roof of palm keeps the rain off
      const y = o.y ?? T(x, z) - 0.15, h = o.h ?? 2.3;
      cyl('bark', BAMBOO, x, y, z, 0.035, 0.05, h, 5); cyl('metal', BRASS, x, y + h - 0.05, z, 0.14, 0.06, 0.14, 8);
      B.add('leaf', new THREE.ConeGeometry(0.42, 0.34, 6), M4(x, y + h + 0.62, z), 0x5a4a22, 0.2); cyl('bark', BAMBOO2, x, y + h, z, 0.012, 0.012, 0.48, 4);
      if (o.collide !== false) circle(x, z, 0.18, y + h + 0.3);
      return addFire(x, y + h + 0.16, z, 0.42, Object.assign({ on: lit, intensity: 22, dist: 15, rate: 40 }, o));
    };
    const deckPole = (x, y, z, ry, len, col) => log('bark', col, x, y, z, 0.048, 0.048, len, 5, ry);

    // ---- bamboo bridges: poles lashed side by side across two stringers, posts down into the flood, a rail each side ----
    const bridge = (b) => {
      const [ax, az] = b.a, dx = b.b[0] - ax, dz = b.b[1] - az, L = b.len, ux = dx / L, uz = dz / L, nx = -uz, nz = ux, yaw = Math.atan2(dx, dz), w = b.w;
      const at = (s) => [ax + ux * s, az + uz * s], dy = (s) => this.deckY(b, ax + ux * s, az + uz * s);
      for (let s = 0.06; s < L; s += 0.125) { const [x, z] = at(s); if (T(x, z) > dy(s) + 0.02) continue; deckPole(x, dy(s) - 0.05, z, yaw + Math.PI / 2, 2 * w + 0.28 + (r() - 0.5) * 0.12, r() < 0.5 ? BAMBOO : BAMBOO2); }
      const posts = []; for (let s = 0.5; s <= L - 0.3; s += Math.max(1.4, (L - 0.8) / Math.round((L - 0.8) / 1.8))) posts.push(s);
      let prev = null;
      for (const s of posts) {
        const [x, z] = at(s), yd = dy(s);
        for (const sd of [-1, 1]) {
          const px = x + nx * sd * (w + 0.06), pz = z + nz * sd * (w + 0.06), g = T(px, pz), yb = Math.min(g, WATER) - 0.6;
          stalk('bark', r() < 0.5 ? BAMBOO : BAMBOO2, px, yb, pz, 0.055, 0.065, yd + 1.02 - yb, 0, 0); if (g < WATER) this.riverObs.push([px, pz, 0.35]);
        }
        log('bark', WOOD, x, yd - 0.16, z, 0.05, 0.05, 2 * w + 0.4, 5, yaw + Math.PI / 2);                               // the cross beam the deck rests on
        if (prev) {
          const [qx, qz] = at(prev), yq = dy(prev), len = Math.hypot(x - qx, z - qz, yd - yq), tilt = -Math.atan2(yd - yq, Math.hypot(x - qx, z - qz));
          for (const sd of [-1, 1]) {
            const ox = nx * sd * (w + 0.06), oz = nz * sd * (w + 0.06), mx = (x + qx) / 2 + ox, mz = (z + qz) / 2 + oz;
            log('bark', BAMBOO, mx, (yd + yq) / 2 + 0.95, mz, 0.04, 0.04, len + 0.2, 5, yaw, tilt);      // hand rail
            log('bark', BAMBOO2, mx, (yd + yq) / 2 + 0.45, mz, 0.03, 0.03, len + 0.1, 5, yaw, tilt);     // knee rail
            log('bark', BAMBOO2, mx - nx * sd * 0.5, (yd + yq) / 2 - 0.1, mz - nz * sd * 0.5, 0.05, 0.05, len + 0.1, 5, yaw, tilt); // stringer
          }
        }
        prev = s;
      }
    };
    for (const b of this.bridges) bridge(b);

    // ================= A. The clearing where you wake =================
    dhuni(0, null, 3.2, 'grove', 'Homa of the Areca Grove');
    nagaKatte(-6.4, 9.6, 2.4);
    { // a laterite well with a pulley frame: the rain is filling it to the brim
      const x = -6.4, z = 3.0, y = T(x, z);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; block(x + Math.cos(a) * 0.95, y - 0.2, z + Math.sin(a) * 0.95, a, 0.5, 0.75, 0.3); }
      for (const s of [-1, 1]) cyl('bark', WOOD, x + s * 0.95, y + 0.4, z, 0.05, 0.06, 1.8, 5); log('bark', WOOD, x, y + 2.15, z, 0.04, 0.04, 2.1, 5, Math.PI / 2);
      cyl('bark', 0x4a3220, x, y + 1.9, z, 0.12, 0.12, 0.1, 8, 0, 0, Math.PI / 2); circle(x, z, 1.2, y + 2.2);
      this.wellWater = [x, y + 0.42, z];
    }
    torch(3.6, -0.4); torch(-3.8, 0.2);
    for (const [x, z, ry] of [[4.9, -3.2, -0.5], [-4.6, -3.4, 0.6]]) { const y = T(x, z); cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 4.2, 5, 0, 0.04, 0.03); this._flag(x, y + 3.0, z, ry, 1.5, 0.8, C.saffron); circle(x, z, 0.15, y + 4); }

    // ================= B. The groves =================
    { // the spirit stone: a daiva's seat under a little roof, a brass mask on a laterite plinth, the bead left at its foot
      const x = -14.4, z = -32.2, y = T(x, z);
      box('stone', lat(), x, y - 0.3, z, 1.6, 0.75, 1.4, 0.5); box('stone', 0x6a2a18, x, y + 0.45, z, 1.3, 0.1, 1.1, 0.5);
      box('stone', ROCK, x, y + 0.5, z, 0.4, 0.75, 0.25, 0.5); B.add('metal', new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI), M4(x + Math.sin(0.5) * 0.14, y + 1.0, z + Math.cos(0.5) * 0.14, 0.5, 1, 1.25, 0.7), BRASS, 0.05);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const px = x + sx * 0.95, pz = z + sz * 0.85; cyl('bark', WOOD, px, y - 0.2, pz, 0.05, 0.06, 2.3, 5); }
      circle(x, z, 1.2, y + 2.2); box('bark', WOOD, x, y + 2.05, z, 2.2, 0.1, 2.0); tiledRoof(x, y + 2.15, z, 1.8, 1.6, 1);
      this._diya(x + Math.sin(0.5) * 0.45, y + 0.56, z + Math.cos(0.5) * 0.45, true);
      for (let i = 0; i < 3; i++) pot(x + 0.9 + i * 0.25, y - 0.02, z + 0.95, 0.5);
      this._pickup(-12.2, T(-12.2, -30.6), -30.6, 'bead');
    }
    { // the farmhouse: laterite walls limed white below the eaves, a veranda of posts, a two-tier tiled roof
      const x = 17.4, z = -39.6, y = T(x, z), W = 5.6, D = 6.4;
      box('stone', 0x5a2a1c, x, y - 0.4, z, W + 1.8, 0.85, D + 0.6); // plinth
      for (const [x0, z0, x1, z1] of [[x - W / 2 + 0.8, z - D / 2, x + W / 2, z - D / 2], [x - W / 2 + 0.8, z + D / 2, x + W / 2, z + D / 2], [x + W / 2, z - D / 2, x + W / 2, z + D / 2], [x - W / 2 + 0.8, z - D / 2, x - W / 2 + 0.8, z - 0.7], [x - W / 2 + 0.8, z + 0.7, x - W / 2 + 0.8, z + D / 2]]) {
        const len = Math.hypot(x1 - x0, z1 - z0); box('stone', 0xb8b0a0, (x0 + x1) / 2, y + 0.4, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.3, 1.3, Math.abs(z1 - z0) + 0.3); box('stone', 0x8a3a22, (x0 + x1) / 2, y + 1.7, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.3, 1.3, Math.abs(z1 - z0) + 0.3); void len;
      }
      box('bark', 0x2a1a12, x - W / 2 + 0.8, y + 0.45, z, 0.12, 2.0, 1.3); // the door
      for (const pz of [-2.6, -0.9, 0.9, 2.6]) cyl('bark', WOOD, x - W / 2 - 0.5, y + 0.45, z + pz, 0.09, 0.11, 2.35, 6);
      tiledRoof(x + 0.1, y + 2.8, z, W + 1.4, D + 0.4, 2);
      for (const [px, pz, s] of [[x - W / 2 - 0.2, z + 2.2, 0.8], [x - W / 2 - 0.1, z - 2.4, 0.6]]) pot(px, y + 0.45, pz, s, 0x5a2a1a);
      // areca nuts drying under a sheet of palm-leaf mats, and coconut husks heaped
      for (let i = 0; i < 9; i++) blob('bark', 0x4a3a22, 13.6 + r() * 0.8, T(13.8, -43.3) + 0.12, -43.6 + r() * 0.8, 0.14, 0.8, 0);
    }
    // the groves themselves: areca in rows (the plantation's lines run north-south), coconut over them, plantain between
    const view = (x, z) => x > 2 && x < 16 && z > -2 && z < 16; // kept open for the title camera
    let nA = 0;
    for (let gx = -42; gx <= 42; gx += 2.9) for (let gz = 14; gz > -54; gz -= 3.1) {
      const x = gx + (r() - 0.5) * 0.7, z = gz + (r() - 0.5) * 0.8 + (Math.round(gx / 2.9) % 2) * 1.5, sd = this.walkSd(x, z);
      if (sd < 1.1 || view(x, z) || T(x, z) < WATER + 0.5 || this.chan(x, z) > 0.05 || r() < 0.12) continue;
      if (Math.hypot(x - 17.4, z - 39.6) < 6 || (x > 12 && x < 22 && z < -34 && z > -46)) continue; // the farmhouse
      areca(x, z, 0.9 + r() * 0.25, r() < 0.12); nA++;
    }
    for (let i = 0, n = 0; i < 900 && n < 46; i++) {
      const x = -44 + r() * 88, z = -52 + r() * 68, sd = this.walkSd(x, z);
      if (sd < 1.6 || sd > 22 || view(x, z) || this.chan(x, z) > 0.05) continue;
      palm(x, z, 1.05 + r() * 0.35); n++;
    }
    for (let i = 0, n = 0; i < 900 && n < 60; i++) { const x = -30 + r() * 60, z = -52 + r() * 66, sd = this.walkSd(x, z); if (sd < 3.4 || sd > 12 || view(x, z) || this.chan(x, z) > 0.05) continue; plantain(x, z, 0.9 + r() * 0.4); n++; } // back from the paths, where the camera goes
    torch(-4.9, -8.2); torch(3.5, -19.6); torch(-6.2, -24.6, false); torch(7.4, -31.4); torch(1.6, -41.8); torch(-2.4, -47.4);
    for (const [x, z, ry] of [[6.6, -43.8, 0.4], [-3.2, -15.4, 2.0]]) { const y = T(x, z); log('bark', 0x3a3022, x, y + 0.2, z, 0.2, 0.24, 3.4, 7, ry); } // a felled areca, cut too soon

    // ================= C. The south bank =================
    { // the ghat: steps of laterite down to the flood, a mooring post, a dugout pulled up out of the current
      for (let i = 0; i < 5; i++) { const z = -53.8 - i * 0.55, y = T(-2.4, z); box('stone', lat(), -2.4, Math.max(y, WATER - 0.3) - 0.25 - i * 0.05, z, 2.4, 0.32, 0.56); }
      const y = T(4.6, -50.2); log('bark', 0x3a2a1c, 4.6, y + 0.25, -50.2, 0.32, 0.36, 4.4, 8, 0.4); box('bark', 0x241812, 4.6, y + 0.48, -50.2, 0.42, 0.1, 3.6, 0.4);
      cyl('bark', WOOD, -0.6, T(-0.6, -54.6) - 0.3, -54.6, 0.08, 0.1, 1.8, 6); circle(-0.6, -54.6, 0.14, 2);
      box('stone', ROCK, 4.0, T(4, -46.6) - 0.2, -46.6, 0.5, 1.9, 0.3, 0.3); // a flood stone, its marks cut year on year
      for (let i = 0; i < 5; i++) box('stone', 0xd8d0c0, 4.0 + Math.sin(0.3) * 0.16, T(4, -46.6) + 0.3 + i * 0.3, -46.6 + Math.cos(0.3) * 0.16, 0.36, 0.025, 0.02, 0.3);
      torch(-2.6, -49.8); torch(4.8, -53.2);
    }

    // ================= D. The islets =================
    dhuni(-3.6, null, -81.2, 'islet', 'Homa of the Islet');
    { // the middle islet: an old stone shelf where boatmen left lamps, a heap of river-wrack against it
      nagaKatte(-6.8, -79.2, 1.0); circle(-6.8, -79.2, 1.35, T(-6.8, -79.2) + 1.6);
      blob('stone', ROCK, 0.9, T(0.9, -80) + 0.1, -80, 1.0, 0.55, 1, 1.4, 1, 0.7); circle(0.9, -80, 1.0, T(0.9, -80) + 0.6);
      for (let i = 0; i < 6; i++) { const a = r() * 6.283; log('bark', r() < 0.5 ? 0x3a3022 : 0x4a3a28, 2.2 + Math.cos(a) * 0.4, T(2.2, -84.8) + 0.12 + i * 0.06, -84.8 + Math.sin(a) * 0.4, 0.06 + r() * 0.05, 0.08, 1.6 + r() * 1.6, 5, r() * 3); }
      circle(2.2, -84.8, 0.9, 3);
      torch(1.8, -78.6);
    }
    { // the hermit's rock: the kamandalu left by one who sat out a flood here
      const x = -16.2, z = -88, y = T(x, z);
      blob('stone', ROCK2, x - 1.0, y + 0.05, z - 0.9, 0.75, 0.62, 1, 1.2, 1, 0.6); box('stone', 0x4a4440, x - 1.0, y + 0.34, z - 0.9, 0.5, 0.06, 0.4, 0.6); // a flat stone set on a rock
      this._pickup(x - 0.4, y, z - 0.2, 'soma');
      this._diya(x - 1.0, y + 0.46, z - 0.9, true);
      coracleShelter(B, x - 1.5, y, z - 1.0, T);
      circle(x - 1.65, z - 1.12, 1.13, y + 2.06);
      for (let i = 0; i < 3; i++) { const a = 0.6 + i * 0.5; cyl('bark', WOOD, x + Math.cos(a) * 1.6, y - 0.2, z - 1.6 + Math.sin(a) * 0.3, 0.03, 0.04, 1.1 + r() * 0.5, 4, 0, (r() - 0.5) * 0.3, 0); }
    }
    torch(5.6, -66.2); torch(2.2, -97.8, false); torch(6.3, -95.2);
    { // what is left of an older bridge, swept away: its posts lean in the current downstream of the islets
      for (const [x, z] of [[11, -73], [12.2, -74.6], [13.4, -76.4], [-9.4, -98.4], [-10.6, -100.2]]) { const yb = T(x, z) - 0.3; stalk('bark', BAMBOO2, x, yb, z, 0.05, 0.06, WATER - yb + 0.6 + r() * 0.8, 3.14, 0.25 + r() * 0.2); this.riverObs.push([x, z, 0.4]); }
    }

    // ================= E. The steps and the terrace =================
    const stepX = (z) => lerp(0.6, 0, sat((-106 - z) / 9.6));
    { const n = 13, L = 7.8; for (let i = 0; i < n; i++) { const z0 = -106.2 - i * (L / n), z1 = z0 - L / n, zm = (z0 + z1) / 2, y = this.prof(zm) + 0.08; box('stone', lat(), stepX(zm), y - 0.5, zm, 3.8, 0.5, L / n + 0.04); } }
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) { const z = -106.6 - i * 1.25, x = stepX(z) + sx * 2.25, y = this.prof(z - 0.6); for (let j = 0; j < 3; j++) block(x, y - 0.2 + j * 0.3, z, Math.PI / 2, 1.3, 0.3, 0.42); } // cheek walls
    { // paving: slabs of laterite, some lifted by roots, puddled
      for (let i = 0; i < 16; i++) for (let j = 0; j < 12; j++) {
        const x = -9.0 + i * 1.2, z = -114.6 - j * 1.2;
        box('stone', r() < 0.15 ? 0x5e2618 : lat(), x + (r() - 0.5) * 0.05, 4.2 - 0.12 + (r() - 0.5) * 0.03, z + (r() - 0.5) * 0.05, 1.14, 0.13, 1.14, (r() - 0.5) * 0.03, 0, 0, 0.12);
      }
      for (const [x0, z0, x1, z1] of [[-9.9, -114.0, -9.9, -128.9], [9.9, -114.0, 9.9, -128.9], [-9.9, -114.0, -2.2, -114.0], [2.2, -114.0, 9.9, -114.0], [-9.9, -128.9, -1.6, -128.9], [1.6, -128.9, 9.9, -128.9]]) latWall(x0, z0, x1, z1, 0.6, 4.2); // parapet
      for (let i = 0; i < 9; i++) { // the retaining wall the river beats against
        const x = -9.6 + i * 2.4; box('stone', lat(), x, WATER - 1.6, -129.6 - r() * 0.2, 2.42, 5.7, 1.2, (r() - 0.5) * 0.03);
        this.riverObs.push([x, -130.4, 1.3]);
      }
      for (const [x, z] of [[-9, -114.6], [9, -114.6], [-9, -128.2], [9, -128.2], [-9, -121.4], [9, -121.4], [2.2, -127.6], [-2.2, -127.6]]) lampPost(x, z, 4.2, true);
      // the pavilion: granite pillars, a tiled roof, a stone bench, the bell that calls the boats
      const px = -5.6, pz = -120.4;
      box('stone', 0x6e6a66, px, 4.12, pz, 4.4, 0.12, 6.4);
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) pillar(px + sx * 1.8, 4.2, pz + sz * 2.8, 2.9, 0x8a8682, 0.62);
      box('stone', 0x3a2a1e, px, 7.1, pz, 4.4, 0.16, 6.6); tiledRoof(px, 7.26, pz, 4.2, 6.4, 2);
      box('stone', 0x76726c, px - 1.4, 4.2, pz, 0.6, 0.45, 2.6); circle(px - 1.4, pz - 0.6, 0.45, 4.9); circle(px - 1.4, pz + 0.6, 0.45, 4.9);
      cyl('metal', 0x3a3531, px, 6.5, pz, 0.01, 0.01, 0.6, 4); B.add('metal', new THREE.CylinderGeometry(0.08, 0.2, 0.32, 10, 1, true), M4(px, 6.35, pz), BRASS, 0.08);
    }
    dhuni(5.2, 4.2, -126.2, 'terrace', 'Homa of the Upper Bank');

    // ================= F. The great rock and its hives =================
    this.arenaFires = []; this.hives = [];
    const ring = (a, d) => [AX + Math.sin(a) * d, AZ + Math.cos(a) * d];
    for (const a of HIVE_ANG) { // an outcrop rising out of the flood and leaning in over the rim; under its brow the comb
      const ry = a + Math.PI, [lx, lz] = ring(a, 17.2), [ux, uz] = ring(a, 16.6);
      blob('stone', ROCK, lx, 1.0, lz, 2.7, 1.45, 1, 1.15, 1, r() * 6);
      blob('stone', ROCK2, ux, AY + 3.2, uz, 2.1, 1.2, 1, 1.1, 1, r() * 6);
      const [ox, oz] = ring(a, 15.2), oy = AY + 4.6 + r() * 0.3;
      B.add('stone', new THREE.IcosahedronGeometry(1, 1), M4(ox, oy, oz, ry, 2.2, 0.7, 2.5, -0.18, 0), ROCK, 0.16);
      const [kx, kz] = ring(a, 14.6), comb = this._comb(kx, oy - 0.62, kz, ry);
      const [fx, fz] = ring(a, 13.4);
      this.hives.push({ a, x: fx, z: fz, rim: ring(a, 14.2), comb, used: false, cy: oy - 2.0, cx: kx, cz: kz });
      for (let k = 0; k < 2; k++) { const [x, z] = ring(a + (k ? 0.2 : -0.2), 15.4); boulder(x, z, 0.8 + r() * 0.4, null, null, false); }
      this.riverObs.push([...ring(a, 18.6), 2.4]);
    }
    for (let i = 0; i < 6; i++) { // between the hives: the lamps that light when he wakes, and trees whose roots grip the rock
      const a = (i + 0.5) * Math.PI / 3; if (i === 0 || i === 5) { const [x, z] = ring(a + (i ? 0.1 : -0.1), 15.2); boulder(x, z, 1.1, null, null, false); }
      const [lx, lz] = ring(a, 14.55), ly = T(lx, lz);
      box('stone', ROCK, lx, ly - 0.3, lz, 0.6, 0.5, 0.6); cyl('stone', 0x5a5450, lx, ly + 0.2, lz, 0.1, 0.16, 1.4, 6); cyl('metal', BRASS, lx, ly + 1.6, lz, 0.32, 0.14, 0.18, 8);
      B.add('stone', new THREE.ConeGeometry(0.42, 0.4, 6), M4(lx, ly + 2.25, lz), 0x4a3a2a, 0.2); cyl('stone', 0x5a5450, lx, ly + 1.75, lz, 0.025, 0.025, 0.32, 4);
      this.arenaFires.push(addFire(lx, ly + 1.72, lz, 0.5, { on: false, intensity: 40, dist: 24, color: 0xff8a40, prio: 1.6, rate: 40 }));
      if (i > 0 && i < 5) { const [tx, tz] = ring(a + 0.12, 15.6); tree(tx, tz, 1.15 + r() * 0.25); }
    }
    for (const [x, z] of [ring(-0.34, 15.0), ring(0.34, 15.0)]) palm(x, z, 1.2, 0, null);
    for (const sx of [-1, 1]) this._diya(AX + sx * 1.0, T(AX + sx * 1.0, AZ - 1.9) + 0.05, AZ - 1.9, true); // the lamps of his long fast, still burning before him
    // their glow and the combs' hangs over the whole rock, so it can be read from the bridge before anything wakes
    this.fx.addLight({ pos: new V3(AX, AY + 8.5, AZ + 1), color: 0xffb47a, intensity: 95, dist: 30, on: true, prio: 2.4, flicker: 0.3 });

    // ================= G. The far banks and the island =================
    const big = [];
    for (let i = 0; i < 3000 && big.length < 70; i++) { // the island's own trees, and the banks of both channels
      const x = -60 + r() * 120, z = -200 + r() * 150, sd = this.walkSd(x, z), g = T(x, z);
      if (sd < 3 || g < WATER + 0.6 || Math.hypot(x - AX, z - AZ) < 19 || big.some((b) => Math.hypot(b[0] - x, b[1] - z) < 5)) continue;
      big.push([x, z]); if (r() < 0.45) palm(x, z, 1.1 + r() * 0.4); else if (r() < 0.2) banyan(x, z, 0.9 + r() * 0.3); else tree(x, z, 1.1 + r() * 0.6);
    }
    for (let i = 0, n = 0; i < 2000 && n < 34; i++) { // palms along the water, leaning out over it
      const x = -55 + r() * 110, z = -200 + r() * 150, g = T(x, z), c = this.chan(x, z);
      if (g < WATER + 0.3 || g > WATER + 2.6 || c < 0.02 || this.walkSd(x, z) < 2.5 || Math.hypot(x - AX, z - AZ) < 18) continue;
      palm(x, z, 1.1 + r() * 0.35, Math.atan2(this.chan(x + 2, z) - this.chan(x - 2, z), this.chan(x, z + 2) - this.chan(x, z - 2))); n++;
    }
    for (let i = 0; i < 34; i++) { // rocks in the current: every one makes the water stand up behind it
      const x = -50 + r() * 100, z = -195 + r() * 140, g = T(x, z);
      if (g > WATER - 0.7 || this.walkSd(x, z) < 2.5 || Math.hypot(x - AX, z - AZ) < 17.5) continue;
      const s = 0.5 + r() * 0.9, top = WATER + 0.1 + s * 0.35, bot = g - 0.3; // standing up out of the bed
      blob('stone', r() < 0.5 ? ROCK : ROCK2, x, (top + bot) / 2, z, s, (top - bot) / (2 * s), 1, 1.2, 1, r() * 6); this.riverObs.push([x, z, s * 0.9]);
    }
    for (let i = 0, n = 0; i < 1500 && n < 120; i++) { const x = -44 + r() * 88, z = -190 + r() * 210, sd = this.walkSd(x, z); if (sd < 1.0 || sd > 10 || T(x, z) < WATER + 0.3) continue; fern(x, z, 0.8 + r() * 0.7); n++; }
    for (let i = 0, n = 0; i < 900 && n < 30; i++) { const x = -40 + r() * 80, z = -135 + r() * 30, sd = this.walkSd(x, z); if (sd < 2 || T(x, z) < WATER + 0.5 || Math.abs(x) < 11) continue; plantain(x, z, 1 + r() * 0.3); n++; }

    // ================= H. The edge of the way =================
    // Wherever the walkable ground stops something stands: a laterite wall or a stand of plantain in the groves, boulders
    // on the islets and banks, the parapet on the terrace, rock and brush round the great rock. The bridges have rails.
    const near = (x, z, list, d) => list.some((p) => Math.hypot(x - p[0], z - p[1]) < d);
    const hiveFeet = this.hives.map((h) => h.rim);
    let wallRun = 0;
    const edgeAt = (x, z, dir, step) => {
      const g = T(x, z), b = this.onBridge(x, z, 0.9);
      if (b || g < WATER + 0.12) return;
      if (z < -113.6 && z > -129.2 && Math.abs(x) < 10.4) return; // the parapet
      if (z < -105.5 && z > -116 && Math.abs(x) < 3.2) return;      // the cheek walls of the steps
      const da = Math.hypot(x - AX, z - AZ);
      if (da < A.r + 2.5) { // the great rock
        if (z > AZ + 12 && Math.abs(x) < 2.4) return;
        if (near(x, z, hiveFeet, 2.2)) return;
        if (r() < 0.62) { const s = 0.45 + r() * 0.6; blob('stone', r() < 0.5 ? ROCK : ROCK2, x, g + s * 0.15, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else bush(x, z, 0.55);
        return;
      }
      if (this.chan(x, z) > 0.02 || z < -54) { // banks and islets: wet rock and fern
        const q = r();
        if (q < 0.62) { const s = 0.38 + r() * 0.55; blob('stone', r() < 0.55 ? ROCK : MOSS, x, g + s * 0.18, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else if (q < 0.82) fern(x, z, 0.9); else if (q < 0.9) bush(x, z, 0.6);
        return;
      }
      // the groves: runs of laterite wall with plantain and brush between
      const wv = fbm(x * 0.09 + 3, z * 0.09 + 8, 2);
      if (wv > 0.5) { const y = g - 0.15; for (let j = 0; j < 3; j++) block(x, y + j * 0.3, z, dir - Math.PI / 2, 0.6, 0.3, 0.34); if (r() < 0.3) blob('leaf', MOSS, x, y + 0.9, z, 0.2, 0.45, 0); wallRun++; return; }
      if (step % 2) return;
      const q = r();
      if (q < 0.62) bush(x, z, 0.5 + r() * 0.3);
      else if (q < 0.82) fern(x, z, 1.0);
      else { const s = 0.3 + r() * 0.3; blob('stone', LAT[1], x, g + s * 0.2, z, s, 0.6, 0, 1.2, 0.9, r() * 6); }
    };
    for (const line of this._outline(-30, 30, -170, 14, 0.42)) {
      let acc = 0, next = r() * 0.4, k = 0;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az), k++); next += 0.6; }
        acc += seg;
      }
    }
    this.wallRun = wallRun;

    this._backdrop();
    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass);
    this._decals(); this._river(); this._floods(); this._debris();
    overcastSky(this, renderer); this._lights();
    this.rain = new Rain(scene);
    this.bolt = new Bolt(scene);
    this.flash = 0; this.flashT = 4 + Math.random() * 4; this.flashSeq = null; this.flashDir = new V3(1, 0, 0);
  }

  // Two silhouettes on one rock anchor: a hanging sheet of honey and the torn crown it leaves behind.
  _comb(x, y, z, ry) {
    this._combAssets ||= this._makeCombAssets();
    const m = new THREE.Mesh(this._combAssets.intact, this._combAssets.mat);
    m.position.set(x, y + 0.12, z); m.rotation.y = ry; m.castShadow = true; this.scene.add(m);
    return m;
  }

  setHiveSpent(hive, spent) {
    hive.used = spent;
    hive.comb.geometry = spent ? this._combAssets.torn : this._combAssets.intact;
  }

  _makeCombAssets() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const ctx = c.getContext('2d'), rr = rng(5), R = 6, w = R * Math.sqrt(3);
    ctx.fillStyle = '#563010'; ctx.fillRect(0, 0, S, S);
    for (let j = -1; j < S / (R * 1.5) + 1; j++) for (let i = -1; i < 212 / w + 1; i++) {
      const cx = i * w + (j % 2) * w / 2, cy = j * R * 1.5, q = rr();
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; ctx.lineTo(cx + Math.cos(a) * (R - 0.8), cy + Math.sin(a) * (R - 0.8)); }
      ctx.closePath(); ctx.fillStyle = q < 0.28 ? '#2e1808' : q < 0.76 ? '#c17f32' : '#e7be74'; ctx.fill();
    }
    ctx.fillStyle = '#f2cc7e'; ctx.fillRect(212, 0, S - 212, S); // solid wax for the bevel and the fracture
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.62, emissive: 0x221408 });
    const crown = [[-0.83, -0.2], [-0.67, -0.03], [-0.25, 0.04], [0.22, 0.03], [0.65, -0.05], [0.82, -0.19]];
    const hanging = [[0.97, -0.42], [1.04, -0.9], [1.02, -1.52], [0.9, -2.05], [0.68, -2.41], [0.36, -2.62], [0.08, -2.6],
      [-0.24, -2.7], [-0.53, -2.58], [-0.82, -2.28], [-0.98, -1.8], [-1.03, -1.27], [-1.01, -0.78], [-0.96, -0.42]];
    const fracture = [[0.96, -0.48], [0.89, -0.67], [0.68, -0.62], [0.55, -0.94], [0.33, -0.73], [0.16, -0.76], [0.01, -0.59],
      [-0.14, -0.82], [-0.29, -0.7], [-0.46, -1.01], [-0.62, -0.78], [-0.77, -0.85], [-0.89, -0.63], [-0.95, -0.43]];
    const geometry = (spent) => {
      const shape = new THREE.Shape(crown.concat(spent ? fracture : hanging).map(([x, y]) => new THREE.Vector2(x, y)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelSize: 0.055, bevelThickness: 0.045, bevelSegments: 1 });
      const { position, normal, uv } = g.attributes, colors = new Float32Array(position.count * 3);
      const cells = new THREE.Color(spent ? 0xa48560 : 0xffe8b9), rim = new THREE.Color(spent ? 0xffedba : 0xc69955);
      for (let i = 0; i < position.count; i++) {
        const px = position.getX(i), py = position.getY(i), cellFace = Math.abs(normal.getZ(i)) > 0.99;
        uv.setXY(i, cellFace ? 0.04 + (px + 1.12) * 0.32 : 0.91, cellFace ? 0.08 + (py + 2.78) * 0.30 : 0.5);
        colors.set((cellFace ? cells : rim).toArray(), 3 * i);
      }
      g.translate(0, 0, -0.09); g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    };
    return { intact: geometry(false), torn: geometry(true), mat };
  }

  _terrainMesh(mats, r) {
    const x0 = -72, x1 = 72, z0 = -206, z1 = 36, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cMud = new THREE.Color(0x6e2c18), cMud2 = new THREE.Color(0x4a2014), cGrove = new THREE.Color(0x26301a), cMoss = new THREE.Color(0x1c2a18), cRock = new THREE.Color(0x4a3c35), cRock2 = new THREE.Color(0x2e2826), cBed = new THREE.Color(0x2a1c12), cSilt = new THREE.Color(0x5a3a24), cLat = new THREE.Color(0x70341f), cLichen = new THREE.Color(0x7c7a60), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      tmp.copy(cGrove).lerp(cMoss, smooth(sat(n * 1.6 - 0.3)));
      tmp.lerp(n > 0.5 ? cMud : cMud2, 1 - smooth(sat((sd + 1.2 + n * 0.9) / 1.5)));                        // the red mud of the paths
      if (Math.hypot(cx - ARENA11.x, cz - ARENA11.z) < ARENA11.r + 3) { // bare rock, iron-red where the laterite shows, black where water runs, pale lichen on the swells
        const m2 = fbm(cx * 0.11 + 2, cz * 0.11 + 5, 3), st = noise2(cx * 0.9 + cz * 0.15, cz * 0.12);
        tmp.copy(cRock).lerp(cLat, smooth(sat((m2 - 0.45) * 3)) * 0.8).lerp(cRock2, smooth(sat((st - 0.55) * 4)) * 0.8).lerp(cLichen, smooth(sat((n - 0.62) * 5)) * 0.6);
      }
      tmp.lerp(cRock, smooth(sat((slope - 0.8) / 0.8)));
      if (cy < WATER + 0.25) tmp.lerp(cy < WATER - 0.2 ? cBed : cSilt, smooth(sat((WATER + 0.25 - cy) / 0.5)));      // silt the flood leaves, then the bed
      const v = 0.82 + n * 0.4 + (r() - 0.5) * 0.1;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
  }

  _scatterGrass(r, dens, put) {
    for (let i = 0; i < Math.floor(110000 * dens); i++) {
      const x = -38 + r() * 76, z = -170 + r() * 186, sd = this.walkSd(x, z);
      if (sd > 14 || (z < -113.6 && z > -129.2 && Math.abs(x) < 10.2) || this.onBridge(x, z, 0.6)) continue;
      const y = this.terrain(x, z); if (y < WATER + 0.2) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3), arena = Math.hypot(x - ARENA11.x, z - ARENA11.z) < ARENA11.r + 1;
      if (sd < 0) {
        if (this.wet(x, z) || (arena && r() < 0.96) || (sd < -1.4 && r() < 0.85) || r() > 0.3 + patch * 0.5) continue;
        put(x, y, z, 0.16 + r() * 0.18, 0.6 + r() * 0.35);
      } else {
        if (r() > 0.4 + patch * 0.8) continue;
        put(x, y - 0.03, z, 0.38 + r() * 0.45 + Math.min(sd, 6) * 0.03, 0.55 + r() * 0.4);
      }
    }
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA11.x, ARENA11.y + 0.2, ARENA11.z, 24, 0x8a4a1e);
    this.arenaDecal.material.opacity = 0.05;
    this.veil = this._veil(0, this.deckY(this.bridges[this.bridges.length - 1], 0, -138) + 2.3, -138.0, 4.2, 4.8); // rain mist hanging at the end of the last bridge
  }
  _river() { // one sheet of water over both channels; a map of its depth tells it where to foam
    const x0 = -110, z0 = -246, W = 220, H = 220, N = 256, data = new Uint8Array(N * N * 4), sh = new Float32Array(N * N), dx = W / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = x0 + (i + 0.5) * dx, z = z0 + (j + 0.5) * dx, d = sat((WATER - this.terrain(x, z)) / 2.2);
      data[(j * N + i) * 4] = d * 255; sh[j * N + i] = 1 - smooth(sat(d / 0.3));
    }
    for (const [ox, oz, rr] of this.riverObs) { // posts and rocks in the current
      const ci = Math.floor((ox - x0) / dx), cj = Math.floor((oz - z0) / dx), k = Math.ceil(rr / dx) + 1;
      for (let j = cj - k; j <= cj + k; j++) for (let i = ci - k; i <= ci + k; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const x = x0 + (i + 0.5) * dx, z = z0 + (j + 0.5) * dx, q = 1 - sat((Math.hypot(x - ox, z - oz) - rr * 0.5) / (rr + dx));
        sh[j * N + i] = Math.max(sh[j * N + i], q); data[(j * N + i) * 4] = Math.min(data[(j * N + i) * 4], (1 - q * 0.7) * 255);
      }
    }
    for (let j = 0; j < N; j++) { let w = 0; for (let i = N - 1; i >= 0; i--) { w = Math.max(sh[j * N + i], w * 0.84); data[(j * N + i) * 4 + 1] = w * 255; } } // the wake trails a few metres downstream (west)
    const g1 = new Uint8Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 0; i < N; i++) { const k = j * N + i; g1[k] = (data[k * 4 + 1] * 2 + data[(k - N) * 4 + 1] + data[(k + N) * 4 + 1]) / 4; }
    for (let k = 0; k < N * N; k++) data[k * 4 + 1] = g1[k];
    for (let k = 0; k < N * N; k++) data[k * 4 + 3] = 255;
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    const g = new THREE.PlaneGeometry(900, 700, 1, 1); g.rotateX(-Math.PI / 2);
    const m = this.river = new THREE.Mesh(g, riverMaterial(tex, [x0, z0, W, H])); m.position.set(0, WATER, -150); m.receiveShadow = true; this.scene.add(m);
  }
  _floods() {
    const mat = this.floodMat = floodMaterial();
    for (const f of this.floods) { const m = new THREE.Mesh(new THREE.CircleGeometry(f.r * 1.05, 28), mat); m.rotation.x = -Math.PI / 2; m.position.set(f.x, f.y, f.z); m.renderOrder = 2; this.scene.add(m); }
    if (this.wellWater) { const [x, y, z] = this.wellWater, m = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); this.scene.add(m); }
  }
  _debris() { // what the flood carries: logs, a palm frond, a clump of water hyacinth, coming down from the hills
    const r = rng(77), logG = new THREE.CylinderGeometry(0.16, 0.2, 3.2, 6), mat = new THREE.MeshStandardMaterial({ color: 0x2e241a, roughness: 0.7, flatShading: true });
    const frG = new THREE.ConeGeometry(0.5, 3.4, 4), frM = new THREE.MeshStandardMaterial({ color: 0x3a4a22, roughness: 0.5, flatShading: true });
    const hyG = new THREE.IcosahedronGeometry(0.55, 0), hyM = new THREE.MeshStandardMaterial({ color: 0x2a4a22, roughness: 0.5, flatShading: true });
    this.debris = [];
    const lanes = [-60.5, -63.5, -74, -89.5, -101.5, -134.5, -170, -178, -142];
    for (let i = 0; i < 12; i++) {
      const k = i % 3, m = new THREE.Mesh(k === 0 ? logG : k === 1 ? frG : hyG, k === 0 ? mat : k === 1 ? frM : hyM);
      m.castShadow = true; m.rotation.set(Math.PI / 2, r() * 3, 0); if (k === 1) m.scale.set(1, 1, 0.2);
      this.scene.add(m); this.debris.push({ m, x: -70 + r() * 140, z: lanes[i % lanes.length] + (r() - 0.5) * 2, sp: 2.6 + r() * 1.4, spin: (r() - 0.5) * 0.4, ph: r() * 6 });
    }
  }
  _backdrop() { // the coast's low hills on every side, the Ghats standing over the east, and on the Ghats the fires of a fort
    const g = new THREE.Group(), rr = rng(11), mat = new THREE.MeshBasicMaterial({ color: 0x061012, fog: false }), ico = new THREE.IcosahedronGeometry(1, 0);
    const hills = new THREE.InstancedMesh(ico, mat, 110);
    for (let i = 0; i < hills.count; i++) {
      const a = rr() * 6.283, d = 180 + rr() * 90, h = 14 + rr() * 20, east = Math.max(0, Math.sin(a));
      hills.setMatrixAt(i, M4(Math.sin(a) * d, -6 + east * (10 + rr() * 14), Math.cos(a) * d - 80, rr() * 3, h * 1.6, h, h * 1.6));
    }
    g.add(hills);
    for (const [R, hb, hk, col, k] of [[430, 20, 70, 0x0a1618, 3.3], [720, 50, 190, 0x081214, 5.1]]) {
      const N = 120, pos = [];
      const H = (a) => hb + hk * Math.pow(Math.max(0, Math.sin(a)), 1.6) * (0.45 + 0.55 * fbm(a * k + R * 0.01, 7.7, 3)) + hk * 0.12;
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -40), ...P(v, -40), ...P(v, H(v)), ...P(u, -40), ...P(v, H(v)), ...P(u, H(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
      if (R === 720) { // the fort: a few points of fire on the highest ridge, north-east
        const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.0, 0.35), fog: false });
        for (let i = 0; i < 5; i++) { const a = 1.2 + i * 0.022, f = new THREE.Mesh(new THREE.SphereGeometry(1.5 + (i % 2), 6, 4), fm); const [px, , pz] = P(a, 0); f.position.set(px * 0.995, H(a) - 4 - (i % 3) * 3, pz * 0.995); g.add(f); }
      }
    }
    this.scene.add(g); this.backdrop = g;
  }
  _lights() {
    super._lights();
    this.hemi.color.set(0x5f8f94); this.hemi.groundColor.set(0x3a1e14);
    this.moon.color.set(0xa8b8b0);
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x0e2124), d: 0.026, hemi: 3.0, moon: 2.6, vol: 0.011 },
      { fog: new THREE.Color(0x10232a), d: 0.021, hemi: 2.9, moon: 2.9, vol: 0.01 },
      { fog: new THREE.Color(0x0f2024), d: 0.018, hemi: 2.9, moon: 2.7, vol: 0.009 },
      { fog: new THREE.Color(0x13201f), d: 0.017, hemi: 2.8, moon: 2.5, vol: 0.008 },
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    const t = this.time;
    // lightning: two or three flickers, a long dark, then again; the thunder follows from wherever it struck
    this.flashT -= dt;
    if (this.flashT <= 0 && !this.flashSeq) {
      const n = 2 + Math.floor(Math.random() * 3), seq = []; let tt = 0;
      for (let i = 0; i < n; i++) { const d = 0.05 + Math.random() * 0.08; seq.push([tt, tt + d, i ? 0.35 + Math.random() * 0.65 : 1]); tt += d + 0.04 + Math.random() * 0.14; }
      const a = Math.random() * 6.283; this.flashDir.set(Math.sin(a), 0, Math.cos(a));
      this.flashSeq = { t: 0, seq, end: tt + 0.3, near: Math.random() };
      this.bolt.strike(this.flashDir, camera.position);
      this.flashT = 7 + Math.random() * 11;
      const delay = 0.4 + this.flashSeq.near * 2.6;
      this._thunderAt = t + delay;
    }
    let k = 0;
    if (this.flashSeq) {
      const F = this.flashSeq; F.t += dt;
      for (const s of F.seq) if (F.t >= s[0] && F.t <= s[1] + 0.12) k = Math.max(k, s[2] * (F.t <= s[1] ? 1 : 1 - (F.t - s[1]) / 0.12));
      if (F.t > F.end) this.flashSeq = null;
    }
    this.flash = k;
    if (this._thunderAt && t >= this._thunderAt) { this._thunderAt = 0; this.onThunder?.(); }
    const nearK = this.flashSeq ? 0.5 + 0.5 * (1 - this.flashSeq.near) : 1;
    this.hemi.intensity += k * 5.5 * nearK; this.moon.intensity += k * 10 * nearK;
    this.skyU.uT.value = t; this.skyU.uFlash.value = k; this.skyU.uFlashDir.value.copy(this.flashDir);
    this.bolt.set(this.flashSeq && this.flashSeq.t < 0.3 ? k : 0);
    this.rain.update(t, camera.position, k);
    const RU = this.river.material.userData.U; RU.uT.value = t; this.floodMat.userData.U.uT.value = t;
    if (this.clearing) RU.uClear.value = Math.min(1, RU.uClear.value + dt * 0.06); // with him gone, the red goes out of the water
    for (const d of this.debris) { // carried west on the current, back in upstream when they pass out of sight
      d.x -= d.sp * dt; if (d.x < -75) d.x = 75;
      const g = this.terrain(d.x, d.z); d.m.visible = g < WATER - 0.4;
      d.m.position.set(d.x, WATER + 0.06 + Math.sin(t * 1.7 + d.ph) * 0.05, d.z); d.m.rotation.y += d.spin * dt; d.m.rotation.x = Math.PI / 2 + Math.sin(t * 1.3 + d.ph) * 0.06;
    }
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    for (let i = 0, n = Math.floor(dt * 70 + R()); i < n; i++) { // drops landing round you
      const a = R() * 6.28, d = 0.5 + R() * 10, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d, y = Math.max(this.height(x, z), WATER);
      fx.add.spawn({ x, y: y + 0.03, z, vx: (R() - 0.5) * 0.6, vy: 0.9 + R() * 0.8, vz: (R() - 0.5) * 0.6, life: 0.16 + R() * 0.1, s0: 0.05, s1: 0.02, r: 0.32, g: 0.42, b: 0.44, a: 0.55, grav: 9 });
    }
    if (R() < dt * 3) { // mist off the river, low over the water and the banks
      const x = focus.x + (R() - 0.5) * 40, z = focus.z + (R() - 0.5) * 40, g = this.terrain(x, z);
      if (g < WATER + 1.5) fx.alpha.spawn({ x, y: Math.max(g, WATER) + 0.3 + R() * 0.6, z, vx: -0.6 - R() * 0.4, vz: (R() - 0.5) * 0.2, life: 8, s0: 3, s1: 6, r: 0.24, g: 0.3, b: 0.3, a: 0.05 });
    }
    if (zn === 1 || zn === 2) for (const o of this.riverObs) { // spray where the flood breaks on the posts
      if (R() > dt * 2.4) continue; const dd = Math.hypot(o[0] - focus.x, o[1] - focus.z); if (dd > 24) continue;
      fx.alpha.spawn({ x: o[0] - 0.3, y: WATER + 0.15, z: o[1] + (R() - 0.5) * 0.4, vx: -1.2 - R(), vy: 0.6 + R() * 0.6, vz: (R() - 0.5) * 0.4, life: 1.2, s0: 0.3, s1: 1.1, r: 0.5, g: 0.48, b: 0.42, a: 0.12, grav: 1.5, drag: 1 });
    }
    if (zn === 0 && R() < dt * 4) { // fireflies hide from the rain; only a few under the palms
      const a = R() * 6.28, d = 4 + R() * 14, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 1.8, z, vx: (R() - 0.5) * 0.4, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.4, life: 3 + R() * 2, s0: 0.07, s1: 0.06, r: 0.8, g: 1.2, b: 0.3, a: 0.8 });
    }
  }
}
