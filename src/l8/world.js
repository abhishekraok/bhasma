// Level 8, Badami: a gorge of red sandstone. The approach under the cliffs (boulders, a stream) → a ledge cut into the
// east cliff, past pillared rock-cut verandas → a green lake filling the gorge floor, ghats and a causeway → a stone
// platform at the head of the lake, under the cliffs, where Caṇḍa and Muṇḍa wait.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function. The cliffs are not
// terrain: they are curtains of strata hung along the edges of the gorge, and every curtain uses the same beds of rock,
// so the bands run on unbroken from one side of the gorge to the other.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Level, Batch, M4, twinMirror } from '../level.js';
import { moonTexture } from '../tex.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';
import { buildTrap } from './boulder.js';

const V3 = THREE.Vector3;
export const ARENA8 = { x: 0, z: -153, r: 14, y: 4.4 };
export const LEDGE = 8, GHAT = 3.2, WATER = 2.05, BED = 0.3, CIRQUE = 18.6;
const LAKE = { x0: -15.3, x1: 14.3, z0: -131, z1: -100 }; // the water: west, east, north and south rims
export const MOON8 = new V3(0.26, 0.84, -0.47).normalize(); // high over the head of the gorge, so the cliffs throw short shadows
// tables down the level (z falling)
const FLOOR = [[90, -0.6], [12, 0], [2, 0], [-12, 0.4], [-24, 0.9], [-36.5, 1.5], [-60, 2.0], [-95.1, 2.4]];
const SHX = [[-36.5, 7.0], [-38.5, 7.4], [-44, 8.4], [-50, 9.0], [-84, 9.0], [-90, 8.6], [-95.1, 7.4]]; // where the rock shelf of the ledge begins
const SHY = [[-36.5, 1.5], [-50, LEDGE], [-84, LEDGE], [-95.1, GHAT]];                                    // and how high it stands
const SX = [[90, -13], [30, -10.5], [8, -8.8], [-6, -7.0], [-20, -6.4], [-34, -5.6], [-48, -3.6], [-66, -2.6], [-84, -4.2], [-94.6, -6.0]]; // the stream
export const VER = [{ z0: -61.2, z1: -55.2, d: 4.4, h: 3.7 }, { z0: -82.5, z1: -70.5, d: 7.6, h: 4.6 }]; // rock-cut verandas in the east cliff
const EAST = 14.0; // the face of the east cliff along the ledge
const along = (T, z, ease) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], ease ? smooth(u) : u); }
  return T[T.length - 1][1];
};
export const streamX = (z) => along(SX, z);
// sandstone: the beds of the cliffs, the dressed stone of the ghats
const ROCK = [0x8e3d26, 0xa24a2c, 0xb05c36, 0x9a4630, 0xbd7446, 0x7a3424, 0xa95232, 0x6c2c22, 0xc28a58, 0x93452c];
const SAND = 0xa45a3a, SAND2 = 0x8a4630, SANDL = 0xbb7650, DARK = 0x1c0f0c, IRON = 0x2a221c, BRASS = 0xb08a3e;

// Sandstone, as a texture that tiles: fine beds that wander and cross, and the honeycomb pits the wind cuts in it.
// Built from a lattice noise that wraps, so the tiles meet without a seam. Grey: the vertex colours give the red.
function rockTextures() {
  const S = 512, r = rng(31), A = new Float32Array(64 * 64); for (let i = 0; i < A.length; i++) A[i] = r();
  const pn = (k, nx, ny, u, v) => { // value noise on nx by ny cells (each at most 64) that wraps at the edges of the tile
    const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => A[(((b % ny) + k * 13) % 64) * 64 + (((a % nx) + k * 29) % 64)];
    const p = at(i, j), q = at(i + 1, j), s = at(i, j + 1), t = at(i + 1, j + 1);
    return p + (q - p) * sx + (s - p) * sy + (p - q - s + t) * sx * sy;
  };
  const pits = []; // honeycomb weathering, in two beds only
  for (let i = 0; i < 46; i++) { const band = i % 2 ? 0.12 : 0.58; pits.push([r(), band + (r() - 0.5) * 0.14, (2 + r() * r() * 11) / S, 0.35 + r() * 0.35]); }
  const c = document.createElement('canvas'), hc = document.createElement('canvas'); c.width = c.height = hc.width = hc.height = S;
  const x = c.getContext('2d'), hx = hc.getContext('2d'), img = x.createImageData(S, S), him = hx.createImageData(S, S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S, v = py / S;
    const streaks = (pn(0, 4, 32, u, v) + 0.5 * pn(1, 8, 64, u, v) + 0.25 * pn(2, 16, 64, u, v)) / 1.75;
    const cross = (v > 0.28 && v < 0.44) || (v > 0.7 && v < 0.79) ? 0.35 : 0, warp = pn(3, 2, 8, u, v) * 3 + pn(4, 8, 16, u, v) * 0.8;
    const ph = v * 70 + u * cross * 70 * (Math.floor(u * 4) % 2 ? 1 : -1) + warp, line = Math.pow(1 - Math.abs(Math.sin(ph * Math.PI)), 10);
    let k = 0.7 + streaks * 0.34 - line * 0.2, h = 0.55 + streaks * 0.3 - line * 0.25;
    for (const [cx, cy, rad, deep] of pits) {
      let dx = Math.abs(u - cx), dy = Math.abs(v - cy); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d = Math.hypot(dx, dy * 1.5) / rad; if (d < 1) { const e = 1 - d * d; k -= e * deep * 0.55; h -= e * deep; }
    }
    k += (r() - 0.5) * 0.06;
    const i = (py * S + px) * 4, g = Math.max(0, Math.min(255, k * 235));
    img.data[i] = g; img.data[i + 1] = g * 0.96; img.data[i + 2] = g * 0.92; img.data[i + 3] = 255;
    const hv = Math.max(0, Math.min(255, h * 255)); him.data[i] = him.data[i + 1] = him.data[i + 2] = hv; him.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0); hx.putImageData(him, 0, 0);
  const nc = document.createElement('canvas'); nc.width = nc.height = S; const nx = nc.getContext('2d'), nim = nx.createImageData(S, S), hd = him.data;
  const H = (a, b) => hd[((((b + S) % S) * S) + ((a + S) % S)) * 4] / 255;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const dx = (H(px + 1, py) - H(px - 1, py)) * 3, dy = (H(px, py + 1) - H(px, py - 1)) * 3, l = Math.hypot(dx, dy, 1), i = (py * S + px) * 4;
    nim.data[i] = (-dx / l * 0.5 + 0.5) * 255; nim.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nim.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nim.data[i + 3] = 255;
  }
  nx.putImageData(nim, 0, 0);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const nrm = new THREE.CanvasTexture(nc); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.anisotropy = 4;
  return { map, nrm };
}

export class Level8 extends Level {
  _init() {
    this.arena = ARENA8;
    this.shapes = [
      { t: 'c', x: 0, z: 5.2, r: 6.2, pad: 3 },                                                                // 0 the mouth of the gorge
      { t: 'p', pts: [[0.4, 0], [2.6, -9], [-1.2, -19], [1.6, -28], [7.0, -33.5]], w: 2.5, pad: 2.5 },       // 1 the approach
      { t: 'p', pts: [[-1.2, -19], [-5, -20.8], [-8.4, -22.6]], w: 1.35, pad: 1.5 },                           // 2 the ford
      { t: 'c', x: -10.2, z: -23.6, r: 2.6, pad: 1.4 },                                                        // 3 the hero stones
      { t: 'p', pts: [[7.0, -33.5], [9.4, -38.5], [10.6, -44], [11.2, -50]], w: 1.6, pad: 1.4 },              // 4 the stair up
      { t: 'p', pts: [[11.2, -50], [11.6, -60], [11.7, -71], [11.4, -84]], w: 1.65, pad: 1.2 },                // 5 the ledge
      { t: 'r', x0: 11.6, x1: EAST + VER[0].d, z0: VER[0].z0, z1: VER[0].z1, pad: 0.2 },                       // 6 the small veranda
      { t: 'r', x0: 11.6, x1: EAST + VER[1].d, z0: VER[1].z0, z1: VER[1].z1, pad: 0.2 },                       // 7 the great veranda
      { t: 'p', pts: [[11.4, -84], [10.8, -90], [9.6, -97]], w: 1.65, pad: 1.2 },                              // 8 the stair down
      { t: 'r', x0: -11.5, x1: 11.5, z0: -99.6, z1: -95.1, pad: 0.6 },                                         // 9 the south ghat
      { t: 'p', pts: [[1.5, -98], [1.5, -111]], w: 1.6, pad: 1.2 },                                            // 10 the causeway
      { t: 'r', x0: -3.6, x1: 6.6, z0: -120.5, z1: -110, pad: 0.6 },                                           // 11 the island
      { t: 'p', pts: [[1.5, -119.5], [1.5, -132.5]], w: 1.6, pad: 1.2 },                                       // 12 the causeway on
      { t: 'r', x0: -9.5, x1: 9.5, z0: -136.9, z1: -131.4, pad: 0.6 },                                         // 13 the north ghat
      { t: 'p', pts: [[0, -133], [0, -141]], w: 2.5, pad: 1.2 },                                               // 14 the stair to the platform
      { t: 'c', x: ARENA8.x, z: ARENA8.z, r: ARENA8.r, pad: 1.4 },                                             // 15 the platform
    ];
    this.gate = { on: false, x0: -2.9, x1: 2.9, z0: -138.6, z1: -137.8, top: 99, dyn: true };
    // the beds of rock, shared by every cliff
    const rb = rng(808); this.bands = [];
    for (let y = -6; y < 90;) { const h = 0.9 + rb() * 3.3; this.bands.push({ y0: y, y1: y + h, rec: rb() < 0.24 ? 0.9 + rb() * 0.4 : rb() * 0.4, col: ROCK[(rb() * ROCK.length) | 0] }); y += h; }
  }
  band(y) { const B = this.bands; let lo = 0, hi = B.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].y1 < y) lo = m + 1; else hi = m; } return B[lo]; }

  // ---------------- height ----------------
  shelfX(z) { return z > -36.5 || z < -95.1 ? 1e9 : along(SHX, z); }
  shelfY(z) { return along(SHY, z); }
  floorY(z) { return along(FLOOR, z); }
  floor(x, z) { // the gorge floor: gravel and boulders, the stream cut into it
    const sd = this.walkSd(x, z), out = smooth(sat((sd - 0.4) / 5));
    let y = along(FLOOR, z) + out * (fbm(x * 0.07 + 3.1, z * 0.07 + 8.2, 3) - 0.38) * 2.4 + (noise2(x * 0.45, z * 0.45) - 0.5) * 0.06;
    if (z > -95) { const ds = Math.abs(x - along(SX, z)); y -= (1 - smooth(sat((ds - 0.55) / 1.1))) * 0.55; }
    return y;
  }
  onCauseway(x, z) { return (x > -0.5 && x < 3.5 && z > -131 && z < -100) || (x > -4 && x < 7 && z > -120.9 && z < -109.6); }
  lakeY(x, z) { const d = Math.min(x - LAKE.x0, z - LAKE.z0, LAKE.z1 - z); return Math.max(BED, 2.75 - d * 0.5) - (x > LAKE.x1 - 5 ? smooth(sat((x - LAKE.x1 + 5) / 3)) * 2 : 0); }
  inLake(x, z) { return x > LAKE.x0 && x < LAKE.x1 && z > LAKE.z0 && z < LAKE.z1; }
  height(x, z) { // where you stand
    if (z < -136.2) {
      if (Math.abs(x) < 2.9 && z > -139.8) return lerp(GHAT, ARENA8.y, (-136.2 - z) / 3.6);
      return z < -137 ? ARENA8.y : GHAT;
    }
    if (z <= -95.1) {
      if (z > LAKE.z1 || z < LAKE.z0 || this.onCauseway(x, z)) return GHAT;
      return this.lakeY(x, z);
    }
    if (z <= -36.5 && x > this.shelfX(z)) return this.shelfY(z);
    return this.floor(x, z);
  }
  meshY(x, z) { // what the ground mesh shows (the ledge, causeway and island are built of blocks over it)
    if (this.inLake(x, z)) return this.lakeY(x, z);
    if (z <= -36.3 && z > -95.1 && x > this.shelfX(z) - 0.3) return this.floor(x, z) - 0.3;
    return this.height(x, z);
  }
  terrain(x, z) { return this.meshY(x, z); }
  ground(x, z) { return this.inLake(x, z) ? Math.max(this.meshY(x, z), WATER) : this.meshY(x, z); } // on the tank, things rest on the water
  zone(z) { return z > -45 ? 0 : z > -95.1 ? 1 : z > -140 ? 2 : 3; }
  wet(x, z) { return z > -95 && Math.abs(x - along(SX, z)) < 0.95 && x < this.shelfX(z); }
  surface(x, z) { return z > -36.5 && !(Math.hypot(x, z - 2.4) < 1.8) ? 0 : 1; }
  ambience(zn) { return [0, 2, 1, 3][zn]; }
  // the camera may not go into the rock
  inRock(x, y, z) {
    if (z < -141.5) return Math.hypot(x - ARENA8.x, z - ARENA8.z) > CIRQUE - 0.3;
    const s = this.sideX(z);
    if (x < s[0] - 0.15) return true;
    if (x > s[1] + 0.15) { for (const v of VER) if (z < v.z1 + 0.1 && z > v.z0 - 0.1 && x < EAST + v.d - 0.2 && y < LEDGE + v.h - 0.2) return false; return true; }
    if (z < -138 && Math.hypot(x - ARENA8.x, z - ARENA8.z) > CIRQUE - 0.3) return true;
    return false;
  }
  sideX(z) { return [along(this._wTab, z), along(this._eTab, z)]; }
  camOK(x, y, z) { return super.camOK(x, y, z) && !this.inRock(x, y, z); }
  terrainBlocksSight(x, y, z) { return this.inRock(x, y, z) || super.terrainBlocksSight(x, y, z); }
  arrowStop(x, y, z) { return this.inRock(x, y, z); }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261208), B = new Batch();
    const mats = this._mats(), rt = rockTextures();
    mats.rock = new THREE.MeshStandardMaterial({ vertexColors: true, map: rt.map, normalMap: rt.nrm, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.93, flatShading: true });
    const { UB, box, cyl, blob, C, circle, wall, addFire, log, dhuni, brazier } = this._kit(B, r);
    const H = (x, z) => this.height(x, z), T = (x, z) => this.meshY(x, z);
    const PI = Math.PI;
    const oct = new THREE.CylinderGeometry(1, 1, 1, 8), cush = new THREE.SphereGeometry(1, 10, 6);
    this.glows = [];

    // ---- the lines of the cliffs ----
    const west = [[-36, 92, 16], [-26, 66, 26], [-19, 46, 36], [-15.8, 28, 46], [-14.2, 12, 52], [-13.6, 0, 54], [-13.3, -12, 56], [-13.7, -22, 57], [-12.8, -34, 58], [-11.6, -48, 59], [-11, -64, 60], [-11.4, -80, 60], [-12.6, -90, 60], [-15.3, -96.5, 58], [-15.3, -131, 58], [-15.3, -142.4, 60]];
    const east = [[14.3, -141.1, 58], [14.3, -131, 54], [14.3, -100, 52], [EAST, -95.1, 52], [EAST, -82.5, 52], [EAST, -70.5, 51], [EAST, -61.2, 50], [EAST, -55.2, 50], [EAST, -40, 50], [13.6, -36.5, 50], [12.6, -30, 48], [12.2, -18, 46], [12.8, -6, 44], [13.6, 6, 42], [15.4, 22, 38], [19, 42, 30], [26, 64, 22], [36, 92, 14]];
    this._wTab = west.map((p) => [p[1], p[0]]); this._eTab = east.slice().reverse().map((p) => [p[1], p[0]]);
    this._wTab.push([-200, -15.3]); this._eTab.push([-200, 14.3]);

    this._terrainMesh(mats, r);
    this._cliffs(mats);

    // ---- props of this country ----
    const torch = (x, z, lit = true, o = {}) => { // an iron cresset on a pole
      const y = o.y ?? H(x, z) - 0.12, h = o.h ?? 2.3;
      cyl('metal', IRON, x, y, z, 0.03, 0.045, h, 5);
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; cyl('metal', IRON, x + Math.cos(a) * 0.1, y + h - 0.02, z + Math.sin(a) * 0.1, 0.012, 0.012, 0.3, 4, 0, Math.sin(a) * 0.35, -Math.cos(a) * 0.35); }
      cyl('metal', 0x3a2c22, x, y + h - 0.06, z, 0.13, 0.06, 0.12, 6);
      if (o.collide !== false) circle(x, z, 0.17, y + h + 0.3);
      return addFire(x, y + h + 0.18, z, 0.5, Object.assign({ on: lit, intensity: 24, dist: 15 }, o));
    };
    const lampPillar = (x, y, z, s = 1, o = {}) => { // a stone lamp-pillar: a small dish of oil on an octagonal shaft
      box('stone', SAND2, x, y, z, 0.5 * s, 0.3 * s, 0.5 * s);
      B.add('stone', oct, M4(x, y + 0.3 * s + 0.75 * s, z, PI / 8, 0.11 * s, 1.5 * s, 0.11 * s), SAND);
      cyl('stone', SANDL, x, y + 1.8 * s, z, 0.3 * s, 0.12 * s, 0.14 * s, 8);
      if (o.collide !== false) circle(x, z, 0.28 * s, y + 2 * s);
      return addFire(x, y + 1.95 * s, z, 0.34 * s, Object.assign({ intensity: 14, dist: 11, prio: 0.8, cast: false, rate: 34 }, o));
    };
    const sqPillar = (x, y, z, h, s = 1, ry = 0, col = SAND, collide = true) => { // rock-cut: square below, octagonal above, a cushion capital and a bracket
      const Hs = h - 0.95 * s; let yy = y;
      box('stone', col, x, yy, z, 0.8 * s, 0.34 * s, 0.8 * s, ry); yy += 0.34 * s;
      box('stone', col, x, yy, z, 0.58 * s, Hs * 0.4, 0.58 * s, ry); yy += Hs * 0.4;
      B.add('stone', oct, M4(x, yy + Hs * 0.15, z, ry + PI / 8, 0.31 * s, Hs * 0.3, 0.31 * s), col); yy += Hs * 0.3;
      box('stone', col, x, yy, z, 0.58 * s, Hs * 0.12, 0.58 * s, ry); yy += Hs * 0.12;
      B.add('stone', oct, M4(x, yy + Hs * 0.09, z, ry + PI / 8, 0.24 * s, Hs * 0.18, 0.24 * s), col); yy += Hs * 0.18;
      B.add('stone', cush, M4(x, yy + 0.18 * s, z, ry, 0.42 * s, 0.19 * s, 0.42 * s), col); yy += 0.36 * s;
      box('stone', col, x, yy, z, 0.74 * s, 0.12 * s, 0.74 * s, ry); yy += 0.12 * s;
      box('stone', col, x, yy, z, 0.5 * s, 0.13 * s, 1.5 * s, ry);
      if (collide) circle(x, z, 0.42 * s, y + h);
    };
    const boulder = (x, z, s, col = null, y = null) => { // a sandstone boulder, rounded by the water
      y ??= T(x, z); const c = col ?? ROCK[(r() * ROCK.length) | 0];
      blob('rock', c, x, y + s * 0.22, z, s, 0.6 + r() * 0.25, 1, 1 + r() * 0.35, 0.85 + r() * 0.3, r() * 6);
      if (this.walkSd(x, z) < s + 2) circle(x, z, s * 0.88, y + s * 0.85);
    };
    const euphorbia = (x, z, s = 1) => { // the spurge that grows out of the rock: a low trunk, a candelabra of ribbed stems
      const y = T(x, z) - 0.1, n = 4 + Math.floor(r() * 5);
      cyl('bark', 0x4a3a2a, x, y, z, 0.06 * s, 0.1 * s, 0.45 * s, 5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r() * 0.6, d = (0.14 + r() * 0.26) * s, h = (0.45 + r() * 0.75) * s, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, by = y + (0.32 + r() * 0.12) * s;
        log('leaf', 0x34442a, (x + bx) / 2, by - 0.02, (z + bz) / 2, 0.028 * s, 0.028 * s, d + 0.04, 4, Math.atan2(bx - x, bz - z));
        cyl('leaf', i % 2 ? 0x3c4e2c : 0x324426, bx, by - 0.04, bz, 0.035 * s, 0.045 * s, h, 5);
        if (r() < 0.6) blob('leaf', 0x6a7a3a, bx, by + h, bz, 0.04 * s, 1.3, 0);
      }
    };
    const scrub = (x, z, s = 1) => { // thorn scrub: a few small dusty clumps on bare twigs
      const y = T(x, z), n = 3 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const a = r() * 6.283, d = r() * 0.55 * s, h = (0.35 + r() * 0.45) * s, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
        cyl('bark', 0x3a2c22, bx, y - 0.05, bz, 0.012, 0.02, h, 4, 0, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
        blob('leaf', r() < 0.5 ? 0x4a4a26 : 0x3c4224, bx, y + h, bz, (0.2 + r() * 0.16) * s, 0.65, 0, 1, 1, r() * 6);
      }
    };
    const tree = (x, z, s = 1) => { // a gnarled tree of the dry country, its roots over the rock
      const y = T(x, z) - 0.3, h = (3.6 + r() * 2) * s, lean = (r() - 0.5) * 0.3, a0 = r() * 6.283;
      cyl('bark', 0x3a2a22, x, y, z, 0.14 * s, 0.32 * s, h, 6, a0, lean, lean * 0.5);
      for (let i = 0; i < 4; i++) { const a = a0 + i * 1.6 + r(); log('bark', 0x3a2a22, x + Math.cos(a) * 1.2 * s, y + h * 0.85, z + Math.sin(a) * 1.2 * s, 0.05 * s, 0.12 * s, 2.6 * s, 5, PI / 2 - a, -0.35); }
      for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = r() * 1.8 * s; blob('leaf', r() < 0.5 ? 0x26341e : 0x303e22, x + Math.cos(a) * d, y + h + r() * 1.3 * s, z + Math.sin(a) * d, (1.3 + r()) * s, 0.55, 1, 1, 1, r() * 6); }
      if (this.walkSd(x, z) < 3) circle(x, z, 0.36 * s, y + h);
    };
    const pot = (x, y, z, s = 1, col = 0x6a4634, key = 'stone') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    const heroStone = (x, z, ry, h = 1.3) => { // a hero stone: three panels of a battle, worn smooth
      const y = T(x, z) - 0.25, fx = Math.sin(ry), fz = Math.cos(ry);
      box('stone', 0x5d5048, x, y, z, 0.7, h + 0.25, 0.18, ry);
      for (let k = 0; k < 3; k++) box('stone', 0x6c5e54, x + fx * 0.1, y + 0.35 + k * h * 0.31, z + fz * 0.1, 0.56, 0.04, 0.05, ry);
      blob('stone', 0x6c5e54, x + fx * 0.08, y + h + 0.25, z + fz * 0.08, 0.36, 0.5, 0, 1, 0.3, ry);
      circle(x, z, 0.4, y + h);
    };
    // a rail along the edge of a path: posts and low coping, following the walking height
    const rail = (pts, w, side, z0, z1, h = 0.62) => {
      const P = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 1.1), nx = -(b[1] - a[1]) / L * side, nz = (b[0] - a[0]) / L * side;
        for (let k = 0; k <= n; k++) { const u = k / n, x = lerp(a[0], b[0], u) + nx * (w + 0.24), z = lerp(a[1], b[1], u) + nz * (w + 0.24); if (z <= z0 && z >= z1 && (!P.length || Math.hypot(x - P[P.length - 1][0], z - P[P.length - 1][1]) > 0.3)) P.push([x, z]); }
      }
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, az] = P[i], [bx, bz] = P[i + 1], ya = H(ax, az), yb = H(bx, bz), L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, my = (ya + yb) / 2;
        B.add('stone', UB, M4(mx, my + h / 2 - 0.15, mz, Math.atan2(bx - ax, bz - az), 0.44, h + 0.3, L + 0.06, -Math.atan2(yb - ya, L), 0), SAND, 0.08);
        B.add('stone', UB, M4(mx, my + h + 0.04, mz, Math.atan2(bx - ax, bz - az), 0.56, 0.1, L + 0.1, -Math.atan2(yb - ya, L), 0), SANDL, 0.06);
        if (i % 3 === 0) { box('stone', SAND2, ax, ya - 0.2, az, 0.6, h + 0.52, 0.6); B.add('stone', cush, M4(ax, ya + h + 0.4, az, 0, 0.2, 0.14, 0.2), SANDL); }
      }
    };
    // a small shrine of no particular temple: a cell on a plinth, a stepped tower, a ribbed stone and a finial on top
    const shrine = (x, z, ry, s = 1, y = null) => {
      y ??= T(x, z) - 0.05; const fx = Math.sin(ry), fz = Math.cos(ry);
      box('stone', SAND2, x, y, z, 2.2 * s, 0.5 * s, 2.2 * s, ry); box('stone', SAND, x, y + 0.5 * s, z, 1.7 * s, 1.5 * s, 1.7 * s, ry);
      box('stone', DARK, x + fx * 0.82 * s, y + 0.55 * s, z + fz * 0.82 * s, 0.6 * s, 1.0 * s, 0.1 * s, ry);
      let yy = y + 2.0 * s, w = 1.9 * s;
      for (let k = 0; k < 4; k++) { box('stone', k % 2 ? SAND : SANDL, x, yy, z, w, 0.34 * s, w, ry); yy += 0.34 * s; w *= 0.8; }
      B.add('stone', new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 0.22 * s, 14), M4(x, yy + 0.11 * s, z), SANDL);
      cyl('metal', BRASS, x, yy + 0.22 * s, z, 0.03 * s, 0.14 * s, 0.42 * s, 8);
      this._diya(x + fx * 1.0 * s, y + 0.55 * s, z + fz * 1.0 * s, true);
      circle(x, z, 1.25 * s, yy);
    };
    // a rock-cut veranda in the east cliff: pillars across the front, a dark cell in the back wall, panels worn past knowing
    const veranda = (v, pillarsZ) => {
      const x0 = EAST, x1 = EAST + v.d, zc = (v.z0 + v.z1) / 2, w = v.z1 - v.z0, yc = LEDGE + v.h;
      box('stone', SAND2, (x0 + x1) / 2 + 0.3, LEDGE - 3, zc, v.d + 0.6, 3, w + 0.6, 0, 0, 0, 0.05);                    // floor
      box('stone', SAND2, (x0 + x1) / 2 + 0.5, yc, zc, v.d + 2.2, 4, w + 3, 0, 0, 0, 0.05);                              // the rock overhead
      box('stone', SANDL, x0 - 0.25, yc - 0.05, zc, 0.7, 0.55, w + 1.4);                                                    // the eave
      for (let i = 0; i < Math.round(w / 0.8); i++) box('stone', SAND, x0 - 0.45, yc - 0.32, v.z0 + 0.4 + i * 0.8, 0.3, 0.28, 0.18); // rafter ends
      for (const [za, zb] of [[v.z0 - 1.6, v.z0], [v.z1, v.z1 + 1.6]]) { box('stone', SAND, (x0 + x1) / 2 + 0.3, LEDGE - 0.2, (za + zb) / 2, v.d + 0.6, v.h + 0.4, zb - za); wall(x0 - 0.05, x1 + 0.3, za, zb); }
      box('stone', SAND, x1 + 0.5, LEDGE - 0.2, zc, 1.0, v.h + 0.4, w + 0.4); wall(x1, x1 + 1, v.z0, v.z1);
      box('stone', DARK, x1 - 0.02, LEDGE, zc, 0.06, Math.min(2.6, v.h - 0.8), 1.5);                                       // the door of the cell
      box('stone', SANDL, x1 - 0.1, LEDGE + Math.min(2.6, v.h - 0.8), zc, 0.25, 0.3, 2.2);
      for (const sz of [-1, 1]) {
        box('stone', SAND, x1 - 0.12, LEDGE, zc + sz * 1.0, 0.28, Math.min(2.6, v.h - 0.8), 0.3);
        for (let k = 0; k < 2; k++) { // panels: a frame, and the worn shapes in it
          const pz = zc + sz * (2.1 + k * 1.7); if (Math.abs(pz - zc) > w / 2 - 0.6) continue;
          box('stone', SANDL, x1 - 0.08, LEDGE + 0.6, pz, 0.18, v.h - 1.4, 1.3); box('stone', SAND2, x1 - 0.12, LEDGE + 0.75, pz, 0.18, v.h - 1.7, 1.0);
          blob('stone', SAND, x1 - 0.2, LEDGE + 1.5 + r() * 0.5, pz + (r() - 0.5) * 0.3, 0.28, 1.5, 0, 0.6, 1, 0); blob('stone', SAND, x1 - 0.18, LEDGE + 2.2 + r() * 0.3, pz, 0.16, 1, 0, 0.6, 1, 0);
        }
        this._diya(x1 - 0.5, LEDGE + 0.05, zc + sz * 0.55, true);
      }
      for (const z of pillarsZ) sqPillar(x0 + 0.55, LEDGE, z, v.h, 1, 0, SAND);
    };

    // ================= A. The mouth of the gorge =================
    dhuni(0, null, 2.4, 'mouth', 'Homa of the Gorge Mouth');
    torch(3.7, 6.6); torch(-3.9, -1.4);
    for (const [x, z, ry, col] of [[-4.6, 8.4, 0.6, C.saffron], [5.2, -2.2, -0.4, C.red]]) { const y = T(x, z); cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 4.4, 5, 0, 0.04, 0.03); this._flag(x, y + 3.2, z, ry, 1.5, 0.8, col); circle(x, z, 0.15, y + 4); }
    tree(-9.4, 11.2, 1.25); tree(9.8, 16.5, 1.0);
    heroStone(-5.8, 3.6, 1.2, 1.1); heroStone(-6.4, 5.4, 1.5, 0.9);

    // ================= B. The approach =================
    torch(4.6, -6.2); torch(-3.7, -15.4); torch(4.4, -23.6); torch(2.0, -33.4); torch(-4.2, -28.4); torch(12.6, -40.6);
    { // the ford: flat stones laid across the stream, and the hero stones under the west cliff
      for (const [x, z] of [[-5.4, -21.0], [-6.5, -21.4], [-7.5, -21.9]]) box('stone', 0x6a5048, x, T(x, z) - 0.05, z, 0.8, 0.45, 0.65, r(), 0, 0, 0.1);
      const cx = -10.2, cz = -23.6;
      heroStone(cx - 1.9, cz - 0.9, 1.25, 1.4); heroStone(cx - 1.4, cz + 1.4, 1.9, 1.2); heroStone(cx - 1.1, cz - 2.2, 0.7, 1.0);
      this._pickup(cx - 0.6, T(cx - 0.6, cz - 0.2), cz - 0.2, 'soma');
      this._diya(cx - 1.4, T(cx - 1.4, cz - 0.6) + 0.06, cz - 0.6, true); this._diya(cx - 0.9, T(cx - 0.9, cz + 0.9) + 0.06, cz + 0.9, true);
      euphorbia(cx - 2.4, cz + 2.6, 1.1);
    }
    // a pillar that fell from somewhere above, long ago
    { const x = -3.6, z = -9.5, y = T(x, z); log('stone', SAND, x, y + 0.3, z, 0.3, 0.3, 3.4, 8, 1.1, 0.05); box('stone', SAND, x + 1.9, y - 0.1, z - 0.9, 0.8, 0.6, 0.8, 0.4, 0.2, 0.1); circle(x, z, 0.9, y + 0.6); circle(x + 1.4, z - 0.6, 0.7, y + 0.6); }

    // ================= C. The ledge and the cliff shrines =================
    { // the shelf of rock: the stair up, the ledge, the stair down; the side toward the gorge is a cliff of its own (_cliffs)
      box('stone', SAND2, 11.95, 0.4, -67, 5.7, LEDGE - 0.4, 34, 0, 0, 0, 0.05);
      const stair = (za, zb, n) => {
        for (let k = 0; k < n; k++) {
          const z1 = lerp(za, zb, k / n), z2 = lerp(za, zb, (k + 1) / n), zc = (z1 + z2) / 2, y = this.shelfY(zc) + Math.abs(this.shelfY(z1) - this.shelfY(z2)) * 0.5, x0 = this.shelfX(zc) + 0.1;
          B.add('stone', UB, M4((x0 + 14.8) / 2, (y + this.floorY(zc) - 1.2) / 2, zc, 0, 14.8 - x0, y - this.floorY(zc) + 1.2, Math.abs(z2 - z1) + 0.02), k % 2 ? SAND : SANDL, 0.06);
        }
      };
      stair(-36.5, -50, 24); stair(-84, -95.1, 21);
      rail([[7.0, -33.5], [9.4, -38.5], [10.6, -44], [11.2, -50]], 1.6, -1, -37.2, -50);
      rail([[11.2, -50], [11.6, -60], [11.7, -71], [11.4, -84]], 1.65, -1, -50, -84);
      rail([[11.4, -84], [10.8, -90], [9.6, -97]], 1.65, -1, -84, -94.6);
    }
    buildTrap(this, { B, box, wall, mats }); // the boulder on its ramp at the head of the stair down, and the slab that lets it go
    veranda(VER[0], [-57.2, -59.2]);
    veranda(VER[1], [-72.8, -75.3, -77.7, -80.2]);
    { // the great veranda: the fire in the hall, two more pillars inside
      sqPillar(EAST + 5.0, LEDGE, -72.6, VER[1].h, 0.9); sqPillar(EAST + 5.0, LEDGE, -80.4, VER[1].h, 0.9);
      dhuni(EAST + 3.4, LEDGE, -76.5, 'veranda', 'Homa of the Rock Hall');
      this._pickup(EAST + 3.0, LEDGE, -58.2, 'bead');
      for (const z of [-71.2, -81.8]) torch(EAST + 1.2, z, true, { y: LEDGE, h: 1.8, intensity: 16, dist: 12 });
    }
    torch(12.8, -46.2); torch(13.55, -65.6); torch(11.6, -88.0, true, { y: LEDGE + 1.9, h: 1.5, collide: false }); // the last stands on the ramp's kerb, beside the boulder

    // ================= D. The lake =================
    { // the south bund: a wall across the gorge, a parapet, and a spout where the lake runs out into the stream
      box('stone', SAND2, -3.9, this.floorY(-95) - 1.2, -95.4, 23.0, GHAT - 0.02 - this.floorY(-95) + 1.2, 1.7, 0, 0, 0, 0.05);
      B.add('stone', UB, M4(-3.9, GHAT + 0.32, -94.85, 0, 23.0, 0.64, 0.5), SAND, 0.06); B.add('stone', UB, M4(-3.9, GHAT + 0.68, -94.85, 0, 23.2, 0.1, 0.62), SANDL, 0.05);
      for (let x = -15; x <= 7; x += 3) box('stone', SAND2, x, GHAT - 0.3, -94.85, 0.62, 1.15, 0.62);
      box('stone', SANDL, -6, GHAT - 0.55, -94.25, 0.42, 0.28, 0.9); // the spout
      // the ghats: steps down into the water on the south, west and north
      const steps = (x0, x1, z0, z1, dir) => { // dir: which way is down
        for (let k = 0; k < 6; k++) {
          const top = 2.9 - k * 0.3, a = k * 0.6, b = a + 0.6;
          let bx0 = x0, bx1 = x1, bz0 = z0, bz1 = z1;
          if (dir === 'n') { bz0 = z0 - b; bz1 = z0 - a; } else if (dir === 's') { bz0 = z1 + a; bz1 = z1 + b; } else { bx0 = x0 + a; bx1 = x0 + b; }
          B.add('stone', UB, M4((bx0 + bx1) / 2, (top + BED - 0.4) / 2, (bz0 + bz1) / 2, 0, bx1 - bx0, top - BED + 0.4, bz1 - bz0), k % 2 ? SAND : SANDL, 0.06);
        }
      };
      steps(LAKE.x0, -0.5, LAKE.z1, LAKE.z1, 'n'); steps(3.5, LAKE.x1 - 2, LAKE.z1, LAKE.z1, 'n');
      steps(LAKE.x0, -0.5, LAKE.z0, LAKE.z0, 's'); steps(3.5, LAKE.x1 - 2, LAKE.z0, LAKE.z0, 's');
      steps(LAKE.x0, LAKE.x0, LAKE.z0 + 3.6, LAKE.z1 - 3.6, 'e');
      // rims: a balustrade where the ghat meets the steps, open where the causeway leaves
      const bal = (x0, x1, z) => { const L = x1 - x0, xc = (x0 + x1) / 2; box('stone', SAND, xc, GHAT - 0.1, z, L, 0.62, 0.36); box('stone', SANDL, xc, GHAT + 0.52, z, L + 0.08, 0.09, 0.48); for (let x = x0 + 0.2; x < x1; x += 2.4) box('stone', SAND2, x, GHAT - 0.1, z, 0.48, 0.82, 0.48); };
      bal(-11.9, -0.5, -99.8); bal(3.5, 11.9, -99.8); bal(-9.9, -0.5, -131.2); bal(3.5, 9.9, -131.2);
      // the causeway and the island, built up out of the water
      box('stone', SAND2, 1.5, BED - 0.4, -104.8, 4.0, GHAT - BED + 0.38, 9.6, 0, 0, 0, 0.05);
      box('stone', SAND2, 1.5, BED - 0.4, -125.95, 4.0, GHAT - BED + 0.38, 10.1, 0, 0, 0, 0.05);
      box('stone', SAND2, 1.5, BED - 0.4, -115.25, 11, GHAT - BED + 0.38, 11.3, 0, 0, 0, 0.05);
      for (const [za, zb] of [[-99.6, -110], [-120.5, -131.4]]) for (const sx of [-0.3, 3.3]) { box('stone', SAND, sx, GHAT - 0.05, (za + zb) / 2, 0.4, 0.42, za - zb, 0, 0, 0, 0.06); }
      for (const z of [-102.4, -107.0, -123.2, -128.2]) for (const sx of [-0.3, 3.3]) lampPillar(sx, GHAT + 0.37, z, 0.95);
      // the island's balustrade and its pavilion
      bal(-4.0, -0.5, -109.8); bal(3.5, 7.0, -109.8); bal(-4.0, -0.5, -120.7); bal(3.5, 7.0, -120.7);
      for (const sx of [-3.8, 6.8]) { box('stone', SAND, sx, GHAT - 0.1, -115.25, 0.36, 0.62, 10.9); box('stone', SANDL, sx, GHAT + 0.52, -115.25, 0.48, 0.09, 11.0); }
      const px = 1.5, pz = -115.3;
      box('stone', SANDL, px, GHAT - 0.02, pz, 5.4, 0.06, 5.4);
      // The island archer fires through the openings. Keep the stepped outline of each stone post.
      const firstPost = this.circles.length;
      this.arrowCoverMeshes = B.stoneCover(() => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) sqPillar(px + sx * 2.1, GHAT + 0.04, pz + sz * 2.1, 3.42, 0.92);
      });
      for (const post of this.circles.slice(firstPost)) post.camera = true; // just under the usual 0.4 m cutoff
      box('stone', SAND, px, GHAT + 3.46, pz, 5.6, 0.3, 5.6); box('stone', SANDL, px, GHAT + 3.76, pz, 6.2, 0.22, 6.2, 0, 0, 0, 0.05);
      B.add('stone', new THREE.CylinderGeometry(2.1, 3.3, 0.5, 4, 1, false, PI / 4), M4(px, GHAT + 4.23, pz, 0, 1, 1, 1), SAND);
      let yy = GHAT + 4.48, w = 2.6;
      for (let k = 0; k < 4; k++) { box('stone', k % 2 ? SAND : SANDL, px, yy, pz, w, 0.36, w); yy += 0.36; w *= 0.78; }
      B.add('stone', new THREE.CylinderGeometry(0.5, 0.5, 0.24, 14), M4(px, yy + 0.12, pz), SANDL); cyl('metal', BRASS, px, yy + 0.24, pz, 0.04, 0.16, 0.5, 8);
      cyl('metal', IRON, px, GHAT + 2.7, pz, 0.01, 0.01, 0.76, 4); B.add('metal', new THREE.CylinderGeometry(0.06, 0.16, 0.26, 10, 1, true), M4(px, GHAT + 2.6, pz), BRASS, 0.1); // a bell
      lampPillar(px - 1.4, GHAT + 0.04, pz + 1.4, 0.7); lampPillar(px + 1.4, GHAT + 0.04, pz - 1.4, 0.7);
      // the ghats' own shrines and lamps
      shrine(-13.0, -97.3, PI / 2, 0.9); shrine(12.8, -97.4, -PI / 2, 0.85);
      shrine(-12.4, -134.4, PI / 2, 1.0); shrine(12.2, -134.2, -PI / 2, 1.0);
      lampPillar(-5.8, GHAT, -95.7); lampPillar(5.4, GHAT, -95.7); lampPillar(-8.6, GHAT, -131.9); lampPillar(8.6, GHAT, -131.9);
      for (const [x, z] of [[-14.95, -103.5], [-14.95, -112], [-14.95, -120.5], [-14.95, -126.6]]) lampPillar(x, 2.9, z, 0.8);
      pot(-4.4, GHAT, -96.0, 0.8, BRASS, 'metal'); pot(-3.8, GHAT, -95.8, 0.6); circle(-4.1, -95.9, 0.5, GHAT + 0.5);
      // lotus in the still corners of the tank: pads on the water, a few flowers shut for the night
      const pad = new THREE.CylinderGeometry(1, 1, 0.02, 10, 1, false, 0.3, Math.PI * 1.85), bud = new THREE.ConeGeometry(0.07, 0.2, 6);
      for (const [cx, cz, n] of [[-10.5, -106, 14], [-11, -125, 12], [8.5, -104, 8], [-6, -114, 6], [6.5, -127, 7]]) for (let k = 0; k < n; k++) {
        const x = cx + (r() - 0.5) * 6, z = cz + (r() - 0.5) * 5;
        if (!this.inLake(x, z) || this.onCauseway(x, z) || this.lakeY(x, z) > WATER - 0.2) continue;
        const s = 0.22 + r() * 0.3; B.add('leaf', pad, M4(x, WATER + 0.012, z, r() * 6.28, s, 1, s), r() < 0.5 ? 0x2c4a22 : 0x385a26, 0.15);
        if (r() < 0.18) { B.add('leaf', bud, M4(x, WATER + 0.12, z, 0, 1, 1, 1, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3), 0xd07a8a, 0.1); }
      }
    }
    dhuni(-5.5, GHAT, -134.4, 'ghat', 'Homa of the Lake Head');

    // ================= E. The platform at the head of the lake =================
    const AX = ARENA8.x, AZ = ARENA8.z, AY = ARENA8.y;
    { // the front wall, the stair, its cheeks
      for (const sx of [-1, 1]) {
        box('stone', SAND2, sx * 8.6, GHAT - 0.6, -137.7, 11.4, AY - GHAT + 0.58, 1.6, 0, 0, 0, 0.05);
        box('stone', SAND, sx * 3.15, GHAT - 0.2, -138.42, 0.5, AY - GHAT + 0.9, 3.04); wall(sx * 2.9, sx * 3.4, -136.9, -139.9, AY + 0.7);
        box('stone', SANDL, sx * 3.15, AY + 0.7, -138.42, 0.62, 0.1, 3.12);
        lampPillar(sx * 3.15, AY + 0.8, -137.3, 0.7, { collide: false });
      }
      for (let k = 0; k < 6; k++) { const z1 = -136.2 - k * 0.6, z2 = z1 - 0.6, top = lerp(GHAT, AY, (k + 1) / 6); box('stone', k % 2 ? SAND : SANDL, 0, GHAT - 0.5, (z1 + z2) / 2, 5.8, top - GHAT + 0.5, 0.62, 0, 0, 0, 0.05); }
    }
    { // the south arc of the platform: a balustrade over the lake; braziers all round for when they wake
      for (let a = 0.24; a < 1.3; a += 0.11) for (const sx of [-1, 1]) {
        const a0 = sx * a, a1 = sx * (a + 0.11), x0 = AX + Math.sin(a0) * 14.4, z0 = AZ + Math.cos(a0) * 14.4, x1 = AX + Math.sin(a1) * 14.4, z1 = AZ + Math.cos(a1) * 14.4;
        B.add('stone', UB, M4((x0 + x1) / 2, AY + 0.31, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), 0.36, 0.62, Math.hypot(x1 - x0, z1 - z0) + 0.05), SAND, 0.06);
        B.add('stone', UB, M4((x0 + x1) / 2, AY + 0.66, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), 0.48, 0.09, Math.hypot(x1 - x0, z1 - z0) + 0.1), SANDL, 0.05);
      }
      this.arenaFires = [];
      for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; this.arenaFires.push(brazier(AX + Math.sin(a) * 15.0, AY, AZ + Math.cos(a) * 15.0, false, { intensity: 46, dist: 26, collide: false, color: 0xff7a3a, prio: 1.6 })); }
    }
    { // the great hall cut into the head of the gorge: four colossal pillars, darkness behind
      const zf = AZ - CIRQUE + 0.4, yb = AY;
      box('stone', SAND2, AX, yb - 0.4, zf - 3.4, 16.5, 0.62, 9.2);
      for (let k = 0; k < 3; k++) box('stone', k % 2 ? SAND : SANDL, AX, yb - 0.3 + k * 0.22, zf + 1.6 - k * 0.5, 15.5, 0.3, 0.5);
      box('stone', DARK, AX, yb, zf - 7.6, 15, 9, 0.4);
      for (const x of [-5.4, -1.8, 1.8, 5.4]) sqPillar(AX + x, yb + 0.22, zf - 0.6, 8.9, 1.85, 0, SAND, false);
      box('stone', SANDL, AX, yb + 9.0, zf - 0.6, 16.2, 0.9, 2.4);
      for (let i = 0; i < 15; i++) box('stone', SAND, AX - 7.0 + i * 1.0, yb + 9.9, zf - 0.2, 0.55, 0.5, 0.5);
      for (const x of [-6, -2, 2, 6]) { box('stone', SAND2, AX + x, yb + 10.4, zf - 0.8, 1.5, 1.3, 1.0); B.add('stone', new THREE.TorusGeometry(0.5, 0.14, 5, 10, PI), M4(AX + x, yb + 11.5, zf - 0.3, 0, 1, 1, 1), SANDL); }
      for (const sx of [-1, 1]) { box('stone', SAND, AX + sx * 8.4, yb - 0.4, zf - 3.4, 1.6, 11.6, 8.5); lampPillar(AX + sx * 6.4, yb + 0.22, zf + 0.8, 1.1, { collide: false }); }
      for (const x of [-4.2, 0, 4.2]) { this._diya(AX + x, yb + 0.06 + 0.22, zf - 6.6, true); }
      for (const sx of [-1, 1]) lampPillar(AX + sx * 3.6, yb + 0.22, zf - 3.2, 1.5, { collide: false, intensity: 18, dist: 13 });
      const g = addFire(AX, yb + 2.5, zf - 5, 0.01, { intensity: 34, dist: 18, rate: 0, color: 0xff6a2a, prio: 1.2 }); g.noParticles = true;
    }
    for (let i = 0; i < 14; i++) { // the rim of the platform: fallen blocks, pillar stumps, boulders at the cliff foot
      const a = 1.15 + (i / 13) * (PI * 2 - 2.3), d = 15.9 + r() * 1.4, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d;
      if (Math.abs(Math.sin(a)) < 0.5 && Math.cos(a) < 0) continue; // the hall
      if (i % 3 === 0) { box('stone', SAND, x, AY - 0.1, z, 0.8, 1.2 + r() * 1.5, 0.8, r()); circle(x, z, 0.5, AY + 2); } else boulder(x, z, 1.0 + r() * 1.1);
    }
    for (const [x, z] of [[-12.6, -142.6], [12.4, -142.0]]) shrine(x, z, Math.atan2(-x, -153 - z) + PI, 0.85, AY - 0.05);

    // ================= F. The gorge floor, the foot of the cliffs =================
    let placed = 0;
    for (let i = 0; i < 3000 && placed < 130; i++) { // boulders down from the cliffs, thick at their feet
      const z = -96 + r() * 180, sides = this.sideX(z), x = lerp(sides[0], sides[1], r()), sd = this.walkSd(x, z);
      if (sd < 2.2 || x > this.shelfX(z) - 1.2 || Math.abs(x - streamX(z)) < 1.3) continue;
      const edge = Math.min(x - sides[0], sides[1] - x), s = edge < 3 ? 1.2 + r() * 2.2 : 0.7 + r() * 1.6;
      if (Math.min(sd, edge + 1) < s * 0.9) continue;
      boulder(x, z, s); placed++;
    }
    placed = 0;
    for (let i = 0; i < 2000 && placed < 60; i++) { const z = -94 + r() * 170, sides = this.sideX(z), x = lerp(sides[0] + 0.5, sides[1] - 0.5, r()), sd = this.walkSd(x, z); if (sd < 1.4 || x > this.shelfX(z) - 1.0 || Math.abs(x - streamX(z)) < 1.1) continue; if (r() < 0.4) euphorbia(x, z, 0.8 + r() * 0.5); else scrub(x, z, 0.8 + r() * 0.6); placed++; }
    for (const [x, z, s] of [[-10.4, -6.0, 1.0], [9.6, -16.4, 1.1], [-8.4, -38.8, 0.9], [-6.8, -60.4, 1.2], [3.2, -78, 1.0]]) tree(x, z, s);
    for (const [x, z] of [[-11.4, -96.6], [-12.8, -131.6], [11.6, -96.8]]) euphorbia(x, z, 1);

    // ================= G. The edge of the way =================
    const edgeAt = (x, z) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.2)) return;
      // the ledge and its stairs, the ghats' rims, the causeway and the island, the stair to the platform and its balustrade over the lake have rails of their own
      if (z < -36.4 && z > -95.1 && (x < 12.3 || x > 13.6)) return;
      if (z <= -99.3 && z >= -131.7) return;
      if (Math.abs(x) < 11 && [-95.1, -99.6, -131.4, -136.9].some((e) => Math.abs(z - e) < 0.75)) return;
      if (Math.abs(x) < 3.7 && z < -136 && z > -140.4) return;
      if (z < -137 && Math.abs(Math.atan2(x - ARENA8.x, z - ARENA8.z)) < 1.45) return;
      const y = T(x, z), q = r();
      if (z < -137) { const s = 0.4 + r() * 0.45; blob('rock', ROCK[(r() * ROCK.length) | 0], x, y + s * 0.2, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); return; }
      if (q < 0.5) { const s = 0.3 + r() * 0.35; blob('rock', ROCK[(r() * ROCK.length) | 0], x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
      else if (q < 0.85) scrub(x, z, 0.7 + r() * 0.3);
      else euphorbia(x, z, 0.55 + r() * 0.3);
    };
    for (const line of this._outline(-20, 24, -172, 16, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u)); next += 0.75 + r() * 0.45; }
        acc += seg;
      }
    }

    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._skyline();
    this._grass(r, this.q.grass);
    this._decals(); this._lake(); this._stream(); this._sky(renderer); this._lights();
  }

  // ---------------- the ground ----------------
  _terrainMesh(mats, r) {
    const x0 = -40, x1 = 40, z0 = -178, z1 = 94, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.meshY(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cA = new THREE.Color(0x553224), cB = new THREE.Color(0x6e4430), cPath = new THREE.Color(0x8a5c3c), cBed = new THREE.Color(0x2a2420), cLake = new THREE.Color(0x14241e);
    const cPave = new THREE.Color(0x8e5a3c), cPave2 = new THREE.Color(0x744630), cRock = new THREE.Color(0x7a3826), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      let v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      if (this.inLake(cx, cz)) tmp.copy(cLake);
      else if (cz < -95.1 || (cz < -36.3 && cx > this.shelfX(cz) - 0.3)) { // paving: slabs two metres square
        const h = Math.sin(Math.floor(cx / 2) * 12.99 + Math.floor(cz / 2) * 78.23) * 43758.5; tmp.copy(cPave).lerp(cPave2, h - Math.floor(h)); v = 0.85 + n * 0.25;
      } else {
        const sd = this.walkSd(cx, cz);
        tmp.copy(cA).lerp(cB, smooth(sat(n * 1.6 - 0.3)));
        tmp.lerp(cPath, 1 - smooth(sat((sd + 1.1 + n * 0.8) / 1.4)));
        if (Math.abs(cx - streamX(cz)) < 1.4) tmp.lerp(cBed, 0.85);
        tmp.lerp(cRock, smooth(sat((slope - 0.8) / 0.8)) * 0.7);
      }
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    const far = new THREE.Mesh(new THREE.CircleGeometry(900, 40), new THREE.MeshBasicMaterial({ color: 0x0c0708 })); far.rotation.x = -Math.PI / 2; far.position.set(0, -4, -40); this.scene.add(far);
  }

  // ---------------- the cliffs ----------------
  // A curtain of rock hung along a line of columns {x, z, y0, y1}: rows at the beds of rock, each bed set back by its own
  // amount, the whole face leaning back as it climbs, and a lip folded back over the top. `sgn` turns the face round.
  _curtain(cols, sgn, o) {
    const B = this.bands, rows = [];
    for (const b of B) { const h = b.y1 - b.y0, n = h > 2.6 ? 2 : 1; rows.push(b.y0 + 0.05); for (let k = 1; k <= n; k++) rows.push(b.y0 + h * k / (n + 1)); rows.push(b.y1 - 0.05); }
    const ymin = Math.min(...cols.map((c) => c.y0)), ymax = Math.max(...cols.map((c) => c.y1));
    const R = rows.filter((y) => y > ymin - 0.5 && y < ymax + 0.5);
    const NR = R.length + 2, P = [], C = [], U = [], I = [], col = new THREE.Color();
    // the rock splits along upright joints into great blocks, each standing a little proud of or back from the next
    const rb = rng(o.seed * 1000 | 0), joints = []; for (let s0 = -rb() * 6; s0 < 900;) { const w = 3 + rb() * 7; joints.push([s0, s0 + w, rb() * rb() * 2.4, rb()]); s0 += w; }
    const block = (s) => { let lo = 0, hi = joints.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (joints[m][1] < s) lo = m + 1; else hi = m; } return joints[lo]; };
    let s = 0;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i], a = cols[Math.max(0, i - 1)], b = cols[Math.min(cols.length - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      if (i) s += Math.hypot(c.x - cols[i - 1].x, c.z - cols[i - 1].z);
      const nx = tz * sgn, nz = -tx * sgn, streak = smooth(sat((noise2(s * 0.55, 3.3) - 0.55) * 5));
      const bk = block(s), edge = Math.min(s - bk[0], bk[1] - s), crack = 1 - smooth(sat(edge / 0.5)); // near a joint the rock is dark and cut back
      const put = (y, off) => { P.push(c.x + nx * off, y, c.z + nz * off); U.push(s * 0.12, y * 0.12); };
      for (let j = 0; j < R.length; j++) {
        const y = clamp(R[j], c.y0, c.y1), bd = this.band(y), t = y - c.y0, bi = this.bands.indexOf(bd);
        const rec = bd.rec * (0.3 + 1.1 * noise2(s * 0.035 + bi * 3.7, bi * 1.3)); // a bed thickens and thins along the face
        const hb = bk[3] < 0.3 ? smooth(sat((y - c.y0 - 6 - bk[3] * 30) / 3)) : 1; // some blocks only stand out above a height
        let off = rec * o.rec + bk[2] * o.blk * hb + crack * 0.5 * o.blk + Math.max(0, fbm(s * 0.03 + o.seed, y * 0.03, 3) - 0.3) * o.und + (noise2(s * 0.5 + o.seed, y * 0.07) - 0.5) * 0.3 + Math.max(0, t) * o.lean;
        off = Math.max(0, off) * smooth(sat(t / 1.4)) * (o.topTaper ? smooth(sat((c.y1 - y) / 1.2)) : 1);
        put(y, off);
        const k = (0.78 + 0.44 * fbm(s * 0.09 + 1.7, y * 0.15, 2) + (bk[3] - 0.5) * 0.18) * (1 - crack * 0.45) - streak * 0.3 * smooth(sat((y - c.y0 - 2) / 6));
        col.set(bd.col).multiplyScalar(k); C.push(col.r, col.g, col.b);
      }
      // the lip: folded back over the top (on the shelf's face, folded under the blocks of the ledge)
      if (o.topTaper) { put(c.y1, -0.25); put(c.y1 - 0.02, -0.8); }
      else { put(c.y1 + 0.05, o.lean * (c.y1 - c.y0) + 0.4); put(c.y1 + 0.3, o.cap); }
      col.set(this.band(c.y1).col).multiplyScalar(0.85); C.push(col.r, col.g, col.b); col.multiplyScalar(0.7); C.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < NR - 1; j++) { const a = i * NR + j, b = a + NR; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I); g.computeVertexNormals();
    return g;
  }
  _cliffs(mats) {
    const base = (x, z) => { // the foot of a cliff: below whatever stands there
      if (z < -137) return ARENA8.y - 0.8;
      if (z < -95.1) return z < LAKE.z1 && z > LAKE.z0 ? BED - 0.8 : GHAT - 0.8;
      if (x > 0 && z < -36.5) return this.shelfY(z) - 0.5;
      return this.floorY(z) - 2.2;
    };
    // the main line: up the west side, round the head of the gorge, back down the east. A pair of columns in one place
    // is a jamb: the face stops short above a veranda, and above the great hall at the head of the gorge.
    const L = [];
    for (const [z, x] of this._wTab.slice(0, -1)) L.push({ x, z });
    const arc = (a) => ({ x: ARENA8.x + Math.sin(a) * CIRQUE, z: ARENA8.z + Math.cos(a) * CIRQUE });
    const aW = Math.atan2(-15.3 - ARENA8.x, -142.4 - ARENA8.z), aE = Math.atan2(14.3 - ARENA8.x, -141.1 - ARENA8.z) - Math.PI * 2;
    const hall = 0.42, a1 = -Math.PI + hall, a2 = -Math.PI - hall, top = ARENA8.y + 11.9; // the great hall's half-angle, and the top of its opening
    const span = (from, to, o) => { const n = Math.max(1, Math.ceil((from - to) / 0.062)); for (let k = 1; k < n; k++) L.push(Object.assign(arc(from + (to - from) * k / n), o)); };
    span(aW, a1, {}); L.push(arc(a1)); L.push(Object.assign(arc(a1), { y0: top }));
    span(a1, a2, { y0: top }); L.push(Object.assign(arc(a2), { y0: top })); L.push(arc(a2));
    span(a2, aE, {});
    for (const [z, x] of [...this._eTab.slice(0, -1)].reverse()) {
      const v0 = VER.find((v) => Math.abs(z - v.z0) < 0.01), v1 = VER.find((v) => Math.abs(z - v.z1) < 0.01);
      if (v0) { L.push({ x, z }); L.push({ x, z, y0: LEDGE + v0.h }); } // going south: into the veranda's mouth,
      else if (v1) { L.push({ x, z, y0: LEDGE + v1.h }); L.push({ x, z }); } // and out of it
      else L.push({ x, z });
    }
    const topAt = (x, z, s) => {
      let t = z > 40 ? lerp(48, 18, sat((z - 40) / 52)) : x < 0 ? 57 : z < -138 ? 60 : 51;
      return t + (fbm(s * 0.018 + 4, 2.2, 3) - 0.5) * 14;
    };
    const cols = [];
    let s = 0;
    for (let i = 0; i < L.length - 1; i++) {
      const a = L[i], b = L[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-4) { cols.push({ x: a.x, z: a.z, y0: a.y0 ?? base(a.x, a.z), y1: 0, s }); continue; }
      const n = Math.max(1, Math.ceil(len / 1.3));
      for (let k = 0; k < n; k++) {
        const u = k / n, x = lerp(a.x, b.x, u), z = lerp(a.z, b.z, u);
        const y0 = k === 0 ? (a.y0 ?? base(x, z)) : (a.y0 != null && b.y0 != null ? lerp(a.y0, b.y0, u) : base(x, z));
        cols.push({ x, z, y0, y1: 0, s: s + len * u });
      }
      s += len;
    }
    const last = L[L.length - 1]; cols.push({ x: last.x, z: last.z, y0: last.y0 ?? base(last.x, last.z), y1: 0, s });
    for (const c of cols) c.y1 = topAt(c.x, c.z, c.s);
    const mat = mats.rock.clone(); mat.side = THREE.DoubleSide; this.cliffMat = mat;
    const g1 = this._curtain(cols, 1, { rec: 1.0, und: 5, lean: 0.05, seed: 3.3, cap: 9, blk: 1 });
    // the face of the shelf the ledge is cut along, toward the gorge (it bulges out, the blocks of the ledge are behind it)
    const lc = [];
    for (let z = -36.4; z >= -95.1; z -= 1.1) lc.push({ x: this.shelfX(z) + 0.02, z, y0: this.floorY(z) - 1.6, y1: this.shelfY(z) - 0.02 });
    lc.push({ x: this.shelfX(-95.1) + 0.02, z: -95.1, y0: this.floorY(-95) - 1.6, y1: GHAT - 0.02 });
    const g2 = this._curtain(lc, 1, { rec: 0.5, und: 1.6, lean: 0, seed: 9.1, cap: 0, topTaper: true, blk: 0.5 });
    const geo = mergeGeometries([g1, g2], false);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); this.cliffs = m;
  }
  _skyline() { // on the cliff tops: the broken line of an old fort, and small towers against the sky
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x3a1c16, roughness: 1, flatShading: true }), bx = new THREE.BoxGeometry(1, 1, 1);
    const add = (geo, x, y, z, sx, sy, sz, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; g.add(m); };
    const rr = rng(77);
    for (let z = -60; z > -176; z -= 2.6) { if (rr() < 0.25) continue; const x = -24 - rr() * 3; add(bx, x, 60 + rr() * 2, z, 2, 2.5 + rr() * 2.5, 2.4); if (rr() < 0.3) add(bx, x, 63, z, 2.6, 1, 2.6); }
    for (let a = -2.2; a < -0.9; a += 0.09) { const x = Math.sin(a) * 29, z = -153 + Math.cos(a) * 29; add(bx, x, 66 + rr(), z, 2.4, 3 + rr() * 2, 2.2, a); }
    const tower = (x, z, y, s) => { add(bx, x, y + 2 * s, z, 3 * s, 4 * s, 3 * s); let yy = y + 4 * s, w = 2.8 * s; for (let k = 0; k < 5; k++) { add(bx, x, yy + 0.4 * s, z, w, 0.8 * s, w); yy += 0.8 * s; w *= 0.84; } add(new THREE.CylinderGeometry(0.9 * s, 0.9 * s, 0.5 * s, 10), x, yy + 0.25 * s, z, 1, 1, 1); };
    tower(-28, -118, 58, 1.4); tower(26, -168, 61, 1.2); tower(-30, -12, 56, 1.0);
    this.scene.add(g); this.skyline = g;
    // and far out, the plain the gorge opens on, and its hills
    const back = new THREE.Group(), bm = new THREE.MeshBasicMaterial({ color: 0x120a0e, fog: false }), ico = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 60; i++) { const a = -1.2 + rr() * 2.4, d = 190 + rr() * 80, h = 10 + rr() * 18; const m = new THREE.Mesh(ico, bm); m.position.set(Math.sin(a) * d, -6 + rr() * 4, Math.cos(a) * d); m.scale.set(h * 1.8, h, h * 1.8); back.add(m); }
    this.scene.add(back); this.backdrop = back;
  }

  // ---------------- water ----------------
  _lake() { // the green tank: still enough to hold every torch on the causeway
    const shader = {
      name: 'JadeWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uMoon: { value: MOON8.clone() }, uFire: { value: 0 }, uCam: { value: new V3() } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUvp; varying vec3 vW; void main(){ vUvp=textureMatrix*vec4(position,1.0); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT,uFire; uniform vec3 uMoon,uCam; varying vec4 vUvp; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float w(vec2 p){ return n(p*0.9+vec2(uT*0.12,uT*0.05))+n(p*2.3-vec2(uT*0.16,-uT*0.11))*0.45; }
        void main(){
          vec2 p=vW.xz; float e=0.08, a=w(p);
          vec3 N=normalize(vec3((a-w(p+vec2(e,0.0)))*0.35,1.0,(a-w(p+vec2(0.0,e)))*0.35));
          vec3 V=normalize(uCam-vW); float fr=pow(1.0-max(dot(N,V),0.0),2.5);
          vec4 uvp=vUvp; uvp.xy+=vec2(N.x*0.03,N.z*0.09)*uvp.w;
          vec3 refl=texture2DProj(tDiffuse,uvp).rgb;
          vec3 R=reflect(-V,N); float spec=pow(max(dot(R,uMoon),0.0),220.0)*1.6;
          vec3 jade=vec3(0.005,0.026,0.02)*(0.8+0.4*n(p*0.25));
          vec3 col=jade+refl*vec3(0.78,1.0,0.88)*(0.62+fr*0.38)+vec3(0.8,0.88,1.0)*spec+vec3(1.0,0.4,0.12)*uFire*0.02;
          gl_FragColor=vec4(col,0.86+fr*0.12);
        }`,
    };
    const W = LAKE.x1 - LAKE.x0, D = LAKE.z1 - LAKE.z0, g = new THREE.PlaneGeometry(W, D);
    const rw = Math.min(1280, Math.max(512, Math.round(innerWidth * 0.5))), rh = Math.max(288, Math.round(rw * innerHeight / Math.max(1, innerWidth)));
    const water = this.water = new Reflector(g, { shader, textureWidth: rw, textureHeight: rh, clipBias: 0.01, multisample: 0 });
    water.material.transparent = true; water.material.depthWrite = false;
    water.rotation.x = -Math.PI / 2; water.renderOrder = 3; water.position.set((LAKE.x0 + LAKE.x1) / 2, WATER, (LAKE.z0 + LAKE.z1) / 2); this.scene.add(water);
    twinMirror(water, this.scene);
    // still water: the mirror is drawn again only every other frame, small, and without the grass (see _grass)
    const draw = water.onBeforeRender; let n = 0;
    water.onBeforeRender = function (...a) {
      const rt = water.getRenderTarget(), w = Math.max(384, Math.round(innerWidth * 0.4)), h = Math.max(216, Math.round(w * innerHeight / Math.max(1, innerWidth)));
      if (rt.width !== w || rt.height !== h) { rt.setSize(w, h); n = 0; }
      if (n++ % 2 === 0) draw.apply(this, a);
    };
    this._waterBox = new THREE.Box3(new V3(LAKE.x0, WATER - 0.1, LAKE.z0), new V3(LAKE.x1, WATER + 0.1, LAKE.z1)); this._fr = new THREE.Frustum(); this._pm = new THREE.Matrix4();
  }
  _stream() { // from the spout in the bund, down the gorge and out of its mouth
    const P = [], U = [], S = [], I = [];
    const pts = [];
    for (let z = 92; z > -93.4; z -= 0.5) { const x = streamX(z); pts.push([x, this.floor(x, z) + 0.3, z, 0.8]); }
    pts.push([-6, GHAT - 0.36, -93.82, 0.2], [-6, GHAT - 0.28, -94.6, 0.18]); // over the lip of the spout
    let len = 0;
    for (let n = 0; n < pts.length; n++) {
      const [x, y, z, w] = pts[n], q = pts[Math.max(0, n - 1)], d = n ? Math.hypot(x - q[0], z - q[2], y - q[1]) : 0, slope = n ? Math.abs(y - q[1]) / Math.max(0.05, Math.hypot(x - q[0], z - q[2])) : 0;
      len += d;
      P.push(x - w, y, z, x + w, y, z); U.push(0, len, 1, len); S.push(slope, slope);
      if (n) { const k = (n - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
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
          float v=vUv.y*0.6+uT*(0.5+steep*1.9);
          float s=n(vec2(vUv.x*5.0,v*1.6))*0.6+n(vec2(vUv.x*13.0,v*4.5))*0.4;
          float edge=smoothstep(0.0,0.25,vUv.x)*(1.0-smoothstep(0.75,1.0,vUv.x))*smoothstep(0.0,2.5,vUv.y)*smoothstep(0.0,0.6,uLen-vUv.y);
          float foam=smoothstep(0.62-steep*0.3,0.85-steep*0.25,s);
          vec3 col=mix(vec3(0.02,0.06,0.05),vec3(0.24,0.3,0.28),foam*(0.4+steep*0.6));
          gl_FragColor=vec4(col,(0.55+foam*0.35)*edge); }`,
    }));
    m.renderOrder = 3; this.scene.add(m); this.streams = [m];
    this._falls(m.material);
  }
  _falls(mat) { // a thread of water off the east cliff into the head of the lake, built from the foot up so the foam runs down
    const F = this.fall = { x: 13.85, z: -127.4, top: 44 }, P = [], U = [], S = [], I = [], N = 48;
    let len = 0, px = 0, py = 0;
    for (let n = 0; n <= N; n++) {
      const u = n / N, y = lerp(WATER - 0.05, F.top, u), x = F.x - 0.5 * (1 - u) * (1 - u) - 0.12 * Math.sin(u * 9), w = 0.22 + 0.55 * (1 - u) * (1 - u);
      if (n) len += Math.hypot(x - px, y - py);
      P.push(x, y, F.z - w, x, y, F.z + w); U.push(0, len, 1, len); S.push(4, 4);
      if (n) { const k = (n - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      px = x; py = y;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('slope', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    const m2 = mat.clone(); m2.uniforms = { uT: { value: 0 }, uLen: { value: len } };
    const m = new THREE.Mesh(g, m2); m.renderOrder = 3; this.scene.add(m); this.streams.push(m);
  }
  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA8.x, ARENA8.y + 0.05, ARENA8.z, 25, 0xff7a3a);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, ARENA8.y + 1.6, -138.2, 5.8, 4.6); // smoke across the stair
  }
  _grass(r, dens) { // the stock tufts, dried to straw; and kept out of the lake's mirror, which is a second drawing of the scene
    super._grass(r, dens);
    if (!this.grass.length) return;
    const g = this.grass[0].geometry, c = g.attributes.color, uv = g.attributes.uv;
    for (let i = 0; i < c.count; i++) { const t = uv.getY(i); c.setXYZ(i, 0.05 + 0.3 * t, 0.045 + 0.2 * t, 0.022 + 0.055 * t); }
    c.needsUpdate = true;
    for (const m of this.grass) m.layers.set(1);
  }
  _scatterGrass(r, dens, put) { // dry grass in the gravel, a little moss and weed in the joints of the paving
    for (let i = 0; i < Math.floor(70000 * dens); i++) {
      const z = -96 + r() * 190, s = this.sideX(z), x = lerp(s[0], s[1], r()), sd = this.walkSd(x, z);
      if (x > this.shelfX(z) - 0.3 || sd > 12) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (sd < 0) { if (Math.hypot(x, z - 2.4) < 2.6 || (sd < -1 && r() < 0.9) || r() > 0.04 + patch * 0.12) continue; put(x, this.height(x, z), z, 0.16 + r() * 0.16, 0.95 + r() * 0.3); }
      else { if (this.wet(x, z) || r() > (0.1 + patch * 0.45) * (1 - 0.8 * smooth(sat((sd - 3) / 6)))) continue; put(x, this.meshY(x, z) - 0.03, z, 0.3 + r() * 0.35, 0.9 + r() * 0.4); }
    }
    for (let i = 0; i < Math.floor(5000 * dens); i++) { // weeds against the rails and walls of the ghats and the platform
      const x = -12 + r() * 24, z = -96 + r() * -64, sd = this.walkSd(x, z);
      if (sd > -0.05 || sd < -0.7 || this.inLake(x, z) && !this.onCauseway(x, z)) continue;
      put(x, this.height(x, z), z, 0.14 + r() * 0.16, 0.7 + r() * 0.3);
    }
  }

  // ---------------- sky and light ----------------
  _sky(renderer) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uMoon: { value: MOON8 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uMoon; varying vec3 vD;
        void main(){ vec3 d=normalize(vD); float h=d.y;
          vec3 col=mix(vec3(0.15,0.06,0.07),vec3(0.05,0.045,0.12),smoothstep(-0.02,0.28,h));
          col=mix(col,vec3(0.008,0.011,0.035),smoothstep(0.22,0.9,h));
          float s=max(dot(normalize(vec3(d.x,0.0,d.z)+vec3(1e-5,0.0,0.0)),normalize(vec3(-0.25,0.0,1.0))),0.0);
          col+=vec3(0.8,0.3,0.1)*pow(s,3.0)*(1.0-smoothstep(-0.05,0.35,h))*0.55;
          float m=max(dot(d,uMoon),0.0); col+=vec3(0.3,0.36,0.55)*pow(m,60.0)*0.5+vec3(0.08,0.1,0.18)*pow(m,6.0)*0.35;
          col=mix(col,vec3(0.02,0.015,0.02),1.0-smoothstep(-0.25,0.0,h));
          gl_FragColor=vec4(col,1.0); }`,
    });
    this.skyMat = mat;
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    const N = 1600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(98);
    for (let i = 0; i < N; i++) {
      const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.97 + 0.03, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.2) * 1.6 + 0.12;
      pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b, b * (0.9 + rr() * 0.15), b * (0.85 + rr() * 0.4)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(2.3, 2.2, 2.0) }));
    moon.scale.setScalar(110); moon.position.copy(MOON8).multiplyScalar(440); sky.add(moon);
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
    this.hemi.color.set(0x8a74a0); this.hemi.groundColor.set(0x6a3020);
    this.moon.color.set(0xaab6ff);
    const c = this.moon.shadow.camera; c.left = -38; c.right = 38; c.top = 38; c.bottom = -38; c.far = 170; c.updateProjectionMatrix();
  }
  _atmos() {
    return [
      { fog: new THREE.Color(0x30171a), d: 0.011, hemi: 2.8, moon: 5.6, vol: 0.008 },
      { fog: new THREE.Color(0x2a1618), d: 0.010, hemi: 2.7, moon: 6.0, vol: 0.008 },
      { fog: new THREE.Color(0x1a1c1a), d: 0.011, hemi: 2.6, moon: 6.2, vol: 0.009 },
      { fog: new THREE.Color(0x2a1515), d: 0.010, hemi: 2.5, moon: 6.0, vol: 0.008 },
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    camera.layers.enable(1);
    const f = this._zf, sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.target.position.set(sx, sy, sz); this.moon.position.set(sx + MOON8.x * 80, sy + MOON8.y * 80, sz + MOON8.z * 80);
    this.fx.setMoon(this.moon, MOON8, f.vol, f.y);
    for (const m of this.streams) m.material.uniforms.uT.value = this.time;
    // the mirror is a second drawing of the scene: only near the lake, and only when it is in view
    this._fr.setFromProjectionMatrix(this._pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.water.visible = camera.position.z < -60 && this._fr.intersectsBox(this._waterBox);
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (zn === 0 && R() < dt * 6) { // fireflies over the stream
      const z = focus.z + (R() - 0.5) * 30, x = streamX(z) + (R() - 0.5) * 6;
      fx.add.spawn({ x, y: this.meshY(x, z) + 0.3 + R() * 1.8, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.075, s1: 0.06, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if (zn < 3 && R() < dt * 3) { // red dust off the cliffs
      fx.alpha.spawn({ x: focus.x + (R() - 0.5) * 24, y: focus.y + 2 + R() * 6, z: focus.z + (R() - 0.5) * 24, vx: 0.3 + (R() - 0.5) * 0.3, vy: -0.2 - R() * 0.2, vz: (R() - 0.5) * 0.4, life: 7, s0: 0.05, s1: 0.05, r: 0.55, g: 0.32, b: 0.24, a: 0.45 });
    }
    if (R() < dt * 2.2) { // bats, out of the caves, high along the faces
      const a = R() * 6.28, d = 6 + R() * 16, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d, sp = 5 + R() * 4, b = R() * 6.28;
      fx.alpha.spawn({ x, y: focus.y + 8 + R() * 18, z, vx: Math.cos(b) * sp, vy: (R() - 0.5) * 1.5, vz: Math.sin(b) * sp, life: 1.6, s0: 0.22, s1: 0.18, r: 0.04, g: 0.03, b: 0.03, a: 0.85 });
    }
    const F = this.fall;
    if (F && Math.abs(focus.z - F.z) < 45 && R() < dt * 14) { // spray where the fall meets the lake
      fx.alpha.spawn({ x: F.x - 0.4 + (R() - 0.5) * 1.2, y: WATER + 0.1 + R() * 0.6, z: F.z + (R() - 0.5) * 1.4, vx: -0.3 - R() * 0.5, vy: 0.4 + R() * 0.7, vz: (R() - 0.5) * 0.5, life: 2.8, s0: 0.6, s1: 2.6, r: 0.42, g: 0.5, b: 0.48, a: 0.08 });
      if (R() < 0.4) fx.add.spawn({ x: F.x - 0.3, y: WATER + 0.05, z: F.z + (R() - 0.5) * 0.8, vx: -R() * 1.5, vy: 1 + R() * 1.6, vz: (R() - 0.5), life: 0.5, s0: 0.06, s1: 0.03, r: 0.5, g: 0.62, b: 0.66, a: 0.7, grav: 9 });
    }
    if (zn === 2 && R() < dt * 3) { // mist on the lake
      const x = LAKE.x0 + R() * (LAKE.x1 - LAKE.x0), z = LAKE.z0 + R() * (LAKE.z1 - LAKE.z0);
      fx.alpha.spawn({ x, y: WATER + 0.25 + R() * 0.5, z, vx: (R() - 0.5) * 0.25, vz: (R() - 0.5) * 0.25, life: 8, s0: 3, s1: 6, r: 0.24, g: 0.34, b: 0.32, a: 0.045 });
    }
    if (zn === 3 && R() < dt * 5) { // embers on the platform
      const a = R() * 6.28, d = R() * 13;
      fx.add.spawn({ x: ARENA8.x + Math.cos(a) * d, y: ARENA8.y + 0.1, z: ARENA8.z + Math.sin(a) * d, vx: (R() - 0.5) * 0.3, vy: 0.3 + R() * 0.6, vz: (R() - 0.5) * 0.3, life: 4 + R() * 3, s0: 0.05, s1: 0.02, r: 1.3, g: 0.5, b: 0.15, a: 0.8 });
    }
  }
}
