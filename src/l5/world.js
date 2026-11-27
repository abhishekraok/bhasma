// Level 5, Yana: a stream through black-soiled forest → narrow clefts between black limestone spires → a cave through
// the foot of the great crag, under a shaft of moonlight → a bowl of ash between the two great crags.
// The rock is blue-black, streaked grey where water runs down it; whatever the asura has touched lies about as ash.
// The owner wanted Yana to look different from the earlier forests (2026-11-22). One outcrop is visible from the homa; the walls start at the ford.
// Same rules as every level: 2D walkable shapes, a height function, and something standing wherever the walkable
// ground stops.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { softDot } from '../tex.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp, visualRandom } from '../util.js';

const V3 = THREE.Vector3;
export const ARENA5 = { x: 0, z: -152, r: 15, y: 1.6 };
const AR = ARENA5;
// where the three fires stand; the ground is levelled under each
export const FIRES = { stream: [0, 3.0], court: [3.2, -75.8], cave: [-3.1, -113.2] };
// the height of the way, down the level
const PROF = [[60, 0], [6, 0], [-10, 0.2], [-30, 0.9], [-46, 1.7], [-56, 2.2], [-75.8, 2.7], [-92, 3.0], [-100, 3.1], [-113.5, 3.0], [-126, 2.5], [-135, 2.15], [-300, 2.15]];
// the stream, from where it leaves the level (south-west) up to where it comes out from under the rocks
const STREAM = [[-15, 44], [-12.5, 20], [-10.6, 6], [-8.6, -6], [-6, -15], [-3.2, -22], [0.6, -27.4], [5, -31.5], [9.2, -38.5], [12.4, -46], [15.5, -52], [20, -56]];
// the passage through the crag, and the hole in the chamber's roof
const CAVE = [[0.3, -95.5], [-1.4, -102.5], [-1.3, -108], [-1, -113.5], [-0.7, -119], [0, -125.5], [0, -131], [0, -137.4]];
export const SHAFT = { x: -1.0, z: -113.5 };
// the two great crags over the bowl, on its far side, either side of the view north: the taller to the west, the lesser to
// the east. From the mouth of the cave they stand to either hand of the way ahead, leaning in over the ash.
export const BHAIRAVA = { x: -31, z: -181, r: 20, h: 124 }, MOHINI = { x: 29, z: -177, r: 15, h: 92 };

const along = (T, z, ease) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], ease ? smooth(u) : u); }
  return T[T.length - 1][1];
};
// nearest point of a polyline: distance, and the z of that point
const near = (x, z, P) => {
  let best = 1e9, bz = 0, bx = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bz = pz; bx = px; }
  }
  return { d: best, x: bx, z: bz };
};
// a polyline resampled every `step` metres along a Catmull-Rom curve through its points
function resample(P, step) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(P[P.length - 1].slice());
  return out;
}
const caveW = (z) => lerp(3.5, 7.0, smooth(sat(1 - Math.abs(z - SHAFT.z) / 6.5)));
const caveH = (z) => lerp(6.6, 11.5, smooth(sat(1 - Math.abs(z - SHAFT.z) / 6.5)));

// A limestone pinnacle: a tapering, fluted, lumpy column h tall on a base r0 across, standing at the origin.
export function spireGeo(h, r0, rr, o = {}) {
  const NS = clamp(Math.round(8 + r0 * 2.6), 8, 34), NH = clamp(Math.round(h / (o.step || 2.4)), 4, 52);
  const ph = rr() * 50, fl = 4 + Math.floor(rr() * 7), lx = o.lx ?? (rr() - 0.5) * 0.06, lz = o.lz ?? (rr() - 0.5) * 0.06;
  const sharp = o.sharp ?? 0.5 + rr() * 0.45, bump = o.bump ?? 0.3, P = [], I = [];
  for (let j = 0; j <= NH; j++) {
    const u = j / NH, y = u * h;
    const R = r0 * Math.pow(1 - u * 0.95, sharp) * (1 + 0.14 * Math.sin(u * 7.3 + ph) * (1 - u));
    const ox = lx * y + Math.sin(u * 4.1 + ph) * r0 * 0.09, oz = lz * y + Math.cos(u * 3.3 + ph * 1.3) * r0 * 0.09;
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const k = 1 + bump * (noise2(ca * 1.3 + ph, sa * 1.3 + y * 0.07 + ph) - 0.5) + 0.06 * Math.sin(a * fl + 3 * noise2(u * 2 + ph, ph));
      P.push(ox + ca * R * k, y, oz + sa * R * k);
    }
  }
  const top = P.length / 3; P.push(lx * h + (rr() - 0.5) * r0 * 0.12, h + r0 * 0.12, lz * h + (rr() - 0.5) * r0 * 0.12);
  for (let j = 0; j < NH; j++) for (let i = 0; i < NS; i++) { const a = j * NS + i, b = j * NS + (i + 1) % NS, c = a + NS, d = b + NS; I.push(a, c, b, b, c, d); }
  for (let i = 0; i < NS; i++) I.push(NH * NS + i, top, NH * NS + (i + 1) % NS);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
// pale streaks running down black stone: what rain leaves on the rock of Yana (tiles both ways)
function streakTexture(dark = 1) {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), d = img.data, r = rng(51), v = new Float32Array(W * H);
  const g = (px, py) => fbm(px * 0.035, py * 0.011, 3);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) { // periodic blend of the noise so it tiles
    const tx = px / W, ty = py / H, a = g(px, py) * (1 - tx) + g(px - W, py) * tx, b = g(px, py - H) * (1 - tx) + g(px - W, py - H) * tx;
    v[py * W + px] = (6 + (a * (1 - ty) + b * ty) * 20) * dark;
  }
  for (let k = 0; k < 70; k++) { // broad pale bands where the water runs most, and fine lines between them
    const broad = k < 26, cx = r() * W, w = broad ? 4 + r() * 9 : 0.8 + r() * 2.2, y0 = r() * H, len = (broad ? 160 : 40) + r() * 340, br = (broad ? 88 : 112) + r() * 62, ph = r() * 9;
    for (let y = 0; y < len; y++) {
      const al = Math.pow(1 - y / len, 0.7) * (0.55 + 0.45 * Math.sin(y * 0.07 + ph)), xc = cx + Math.sin(y * 0.03 + ph) * 1.6, py = Math.floor(y0 + y) % H;
      for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) { const px = ((Math.floor(xc) + dx) % W + W) % W, wt = sat(1 - Math.abs(dx) / w) * al, i = py * W + px; v[i] = lerp(v[i], br * dark, wt * 0.8); }
    }
  }
  for (let k = 0; k < 14; k++) { const y = Math.floor(r() * H), x0 = r() * W, len = 20 + r() * 90; for (let i = 0; i < len; i++) { const px = Math.floor(x0 + i) % W; v[y * W + px] *= 0.45; v[((y + 1) % H) * W + px] *= 0.7; } }
  for (let i = 0; i < W * H; i++) { const q = clamp(v[i], 0, 255); d[i * 4] = q * 0.84; d[i * 4 + 1] = q * 0.91; d[i * 4 + 2] = q; d[i * 4 + 3] = 255; } // cold: blue-black, never brown under the torches
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { map: t, raster: img };
}

function streakNormalMap({ data, width, height }) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(width, height);
  // Smooth the blue channel along the vertical runs and treat dark seams as cuts.
  const intensity = (x, y) => data[4 * (((y + height) % height) * width + (x + width) % width) + 2];
  const flow = (x, y) => intensity(x, y) * 0.5 + (intensity(x, y - 2) + intensity(x, y + 2)) * 0.25;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (flow(x - 1, y) - flow(x + 1, y)) * 0.032;
      const dy = (flow(x, y + 1) - flow(x, y - 1)) * 0.017;
      const scale = 127 / Math.hypot(dx, dy, 1), i = (y * width + x) * 4;
      image.data[i] = 128 + dx * scale;
      image.data[i + 1] = 128 + dy * scale;
      image.data[i + 2] = 128 + scale;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;
  return map;
}

export class Level5 extends Level {
  _init() {
    this.arena = AR;
    this.shapes = [
      { t: 'c', x: 0, z: 4.6, r: 6.6, pad: 3 },                                                                    // 0 where you wake
      { t: 'p', pts: [[0, 0], [0.6, -9.5], [-1.4, -18], [-1.8, -25], [-2.6, -32], [-1.2, -40], [0, -47]], w: 2.3, pad: 2.5 }, // 1 the trail up the stream
      { t: 'p', pts: [[0.8, -11.4], [5.6, -13.6], [8.6, -14.6]], w: 1.25, pad: 1.5 },                             // 2 to the hollow
      { t: 'c', x: 10.2, z: -15.2, r: 2.5, pad: 1.5 },                                                             // 3 the hollow under the tree
      { t: 'p', pts: [[0, -45], [-1.4, -53], [-3.4, -60], [-1.2, -66.5], [1.5, -70.5]], w: 1.75, pad: 1.1 },       // 4 the first cleft
      { t: 'c', x: 2.4, z: -75.4, r: 6.0, pad: 1.4 },                                                              // 5 the court among the spires
      { t: 'p', pts: [[6.8, -76.6], [10, -78.4], [12.6, -80.6]], w: 1.15, pad: 0.9 },                              // 6 a dead-end cleft
      { t: 'c', x: 13.4, z: -81.4, r: 1.8, pad: 0.9 },                                                             // 7 the hermit's ledge at its end
      { t: 'p', pts: [[1.4, -80], [-1.2, -86], [-0.8, -92], [0.3, -97]], w: 1.65, pad: 1.1 },                      // 8 the second cleft
      { t: 'p', pts: CAVE.slice(0, 3), w: 2.3, pad: 0.8 },                                                         // 9 into the crag
      { t: 'c', x: SHAFT.x, z: SHAFT.z, r: 5.4, pad: 0.8 },                                                        // 10 the chamber under the shaft
      { t: 'p', pts: CAVE.slice(4), w: 2.3, pad: 0.8 },                                                            // 11 out to the bowl
      { t: 'c', x: AR.x, z: AR.z, r: AR.r, pad: 1.5 },                                                             // 12 the bowl of ash
    ];
    this.gate = { on: false, x0: -2.7, x1: 2.7, z0: -135.9, z1: -135.1, top: 99, dyn: true };
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z, true); }
  streamD(x, z) { return z > -62 ? near(x, z, STREAM).d : 99; }
  caveAt(x, z) { const n = near(x, z, CAVE); return { l: n.d, zc: n.z, W: caveW(n.z), H: caveH(n.z), floor: this.prof(n.z) }; }
  // the underside of the cave's roof over (x, z), kept low enough that the camera never sees through it; null outside
  caveCeil(x, z) {
    if (z > -94.5 || z < -138.5) return null;
    const c = this.caveAt(x, z); if (c.l > c.W) return null;
    return c.floor + c.H * 0.8 * Math.sqrt(1 - (c.l / c.W) ** 2);
  }
  terrain(x, z) {
    const sd = this.walkSd(x, z), out = smooth(sat((sd - 0.4) / 7)), edge = smooth(sat(sd / 1.3));
    const n = fbm(x * 0.055 + 5.3, z * 0.055 + 2.1, 4), n2 = noise2(x * 0.37, z * 0.37) - 0.5;
    let y = this.prof(z);
    const forest = smooth(sat((z + 28) / 10)), ds = this.streamD(x, z), vale = smooth(sat((ds - 2.2) / 5));
    y += out * forest * vale * (3.2 + (n - 0.5) * 7 + Math.max(0, x - 6) * 0.1); // low wooded hills, higher to the east
    y += out * (1 - forest) * (1.0 + n * 3.0);                                     // broken ground between the spires
    y += n2 * (0.06 + 0.28 * edge);
    if (ds < 2.6) { const ford = smooth(sat((0.8 - sd) / 1.6)); y -= (1 - smooth(sat((ds - 0.8) / 1.6))) * lerp(0.95, 0.36, ford); } // the stream's bed, shallow at the ford
    if (z < -90 && z > -142) { // rock rises on both sides of the passage through the crag
      const c = this.caveAt(x, z);
      y += smooth(sat((c.l - c.W - 0.6) / 3.5)) * smooth(sat((-93 - z) / 4)) * smooth(sat((z + 140) / 3)) * smooth(sat((sd - 0.6) / 2)) * (7 + n * 9);
    }
    const rr = Math.hypot(x - AR.x, z - AR.z);
    if (rr < 26) { // the bowl of ash, its rim heaped up against the crags
      const north = smooth(sat((AR.z - 3 - z) / 9)); // the far side is low: from the bowl you see out over the drop to the plateau
      const yb = AR.y + 0.55 * smooth(sat((rr - 11) / 4)) + smooth(sat((rr - 15.5) / 9)) * (2.4 + n * 3.5) * smooth(sat((sd - 0.3) / 2)) * (1 - 0.85 * north) + n2 * 0.04;
      y = lerp(y, yb, 1 - smooth(sat((rr - 17) / 9)));
    }
    if (z < -166) y -= smooth(sat((-166 - z) / 32)) * 19 * (1 - smooth(sat((Math.abs(x) - 34) / 26))); // beyond the bowl the land falls away
    for (const k in FIRES) { const f = FIRES[k], d = Math.hypot(x - f[0], z - f[1]); if (d < 3.2) y = lerp(this.prof(f[1]), y, smooth(sat((d - 1.7) / 1.5))); }
    return y;
  }
  height(x, z) { return this.terrain(x, z); }
  zone(z) { return z > -28 ? 0 : z > -96 ? 1 : z > -136.4 ? 2 : 3; }
  wet(x, z) { return z > -60 && this.streamD(x, z) < 1.5 && this.terrain(x, z) < this.prof(z) - 0.1; }
  surface(x, z) { const zn = this.zone(z); return zn === 1 || zn === 2 ? 1 : 0; }
  ambience(zn) { return [0, 1, 2, 3][zn]; }
  camOK(x, y, z) {
    if (!super.camOK(x, y, z)) return false;
    const c = this.caveCeil(x, z); return c == null || y < c - 0.45;
  }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261205), B = new Batch();
    const mats = this._mats();
    const { map, raster } = streakTexture();
    mats.crag = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.6, metalness: 0.08, flatShading: true }); // a little wet sheen: torchlight glints off it rather than browning it
    mats.cave = new THREE.MeshStandardMaterial({ vertexColors: true, map: streakTexture(0.8).map, roughness: 0.5, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 0.25 });
    mats.ash = new THREE.MeshStandardMaterial({ vertexColors: true, map: mats.ground.map, roughness: 1, flatShading: true });
    const { box, cyl, blob, C, circle, addFire, tree, log } = this._kit(B, r);
    const T = (x, z) => this.terrain(x, z);
    const ROCK = 0x7f8aa0, ROCKD = 0x646f84, ASH = 0x9d988f, ASHD = 0x77736c, BONE = 0xc8c0aa, IRON = 0x2a2624, FERN = 0x1f4026, FERN2 = 0x2a5230;
    const finG = new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), frondG = new THREE.ConeGeometry(0.2, 1, 4);
    this._terrainMesh(mats, r);

    // ---- props of this country ----
    const stalk = (key, col, bx, by, bz, rt, rb, h, a, ln, seg = 5) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(bx + Math.cos(a) * Math.sin(ln) * h / 2, by + Math.cos(ln) * h / 2, bz + Math.sin(a) * Math.sin(ln) * h / 2, Math.PI / 2 - a, 1, 1, 1, ln, 0), col);
    // a black limestone pinnacle standing on the ground at (x, z); returns nothing, registers its foot for camera and collision
    const spires = this.spireList = [];
    // spires are merged by stretch of the level, so that what is out of view (or out of a fire's shadow) is not drawn
    const cleftRock = visualRandom(() => {
      const material = mats.crag.clone();
      material.normalMap = streakNormalMap(raster);
      material.normalScale.setScalar(0.85);
      material.color.setRGB(0.73, 0.89, 1.07);
      material.roughness = 0.65;
      material.metalness = 0.042;
      return material;
    });
    for (let k = 0; k < 8; k++) mats['crag' + k] = k >= 2 && k <= 4 ? cleftRock : mats.crag;
    mats.leafF = mats.leaf; mats.barkF = mats.bark;
    const spire = (x, z, h, rad, o = {}) => {
      const y = (o.y ?? T(x, z)) - 2.2;
      B.add(o.key || 'crag' + clamp(Math.floor((40 - z) / 30), 0, 7), spireGeo(h + 2.2, rad, r, o), M4(x, y, z, r() * 6.283), o.col ?? (r() < 0.5 ? ROCK : ROCKD), 0.12, o.uv ?? 0.035);
      if (o.collide !== false) circle(x, z, rad * 0.86, y + h);
      spires.push([x, z, rad]);
    };
    // the largest spire that fits at (x, z) without crossing onto the walkable ground (its lumps reach 1.2 radii out)
    const fit = (x, z, want, gap = 0.3) => Math.min(want, (this.walkSd(x, z) - gap) / 1.18);
    const boulder = (x, z, s, key = 'crag', col = null) => { const y = T(x, z); blob(key, col ?? (r() < 0.5 ? ROCK : ROCKD), x, y + s * 0.2, z, s, 0.55 + r() * 0.3, 1, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); if (s > 0.45) circle(x, z, s * 0.8, y + s); };
    const giant = (x, z, s = 1) => { // a forest giant: buttressed foot, a bare trunk, the crown far overhead
      const y = T(x, z) - 0.6, h = (15 + r() * 8) * s, rad = (0.5 + r() * 0.35) * s, lean = (r() - 0.5) * 0.05, a0 = r() * 6.283, room = Math.max(rad + 0.3, this.walkSd(x, z) - 0.25);
      cyl('bark', C.bark, x, y, z, rad * 0.72, rad, h, 9, a0, lean, lean * 0.6);
      for (let i = 0; i < 5; i++) {
        const a = a0 + i * 1.257 + (r() - 0.5) * 0.5, len = Math.min(room, rad * (2.4 + r() * 1.8)), bh = Math.min(len * 1.7, rad * (3.2 + r() * 2.2));
        B.add('bark', finG, M4(x + Math.sin(a) * rad * 0.3, y + bh / 2 + 0.2, z + Math.cos(a) * rad * 0.3, a, 0.13 * s, bh, len * 1.414), C.bark, 0.12);
      }
      const nb = 6 + Math.floor(r() * 3);
      for (let i = 0; i < nb; i++) { const a = r() * 6.283, d = r() * 4.2 * s, rr = (2.8 + r() * 2.2) * s; blob('leaf', i % 2 ? 0x18301f : 0x1f3a24, x + Math.cos(a) * d, y + h - 1 + r() * 3 * s, z + Math.sin(a) * d, rr, 0.5 + r() * 0.2, 1, 1, 1, r() * 6); }
      for (let i = 0; i < 3; i++) { const a = r() * 6.283, d = (1.4 + r() * 3) * s, lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d; if (this.walkSd(lx, lz) < 0.6) continue; const gy = T(lx, lz) - 0.2; stalk('bark', 0x2a2a1c, lx, gy, lz, 0.02, 0.03, y + h - gy - 0.4, r() * 6.283, r() * 0.04, 4); }
      if (this.walkSd(x, z) < rad + 3.2) circle(x, z, rad + 0.12, y + h);
    };
    const fern = (x, z, s = 1) => {
      const y = T(x, z) - 0.05, nf = 6 + Math.floor(r() * 4);
      for (let i = 0; i < nf; i++) { const a = (i / nf) * 6.283 + r() * 0.5, droop = 0.75 + r() * 0.6, len = (0.8 + r() * 0.6) * s; B.add('leaf', frondG, M4(x + Math.sin(a) * Math.sin(droop) * len / 2, y + Math.cos(droop) * len / 2, z + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.3 * s, len, 0.25, droop, 0), i % 2 ? FERN : FERN2, 0.2); }
    };
    const plantain = (x, z) => {
      const y = T(x, z) - 0.1, fg = new THREE.ConeGeometry(0.34, 1, 4);
      for (let k = 0; k < 3; k++) {
        const ox = x + (r() - 0.5) * 0.9, oz = z + (r() - 0.5) * 0.9, h = 1.4 + r() * 1.2;
        cyl('leaf', 0x2f4a28, ox, y, oz, 0.09, 0.13, h, 6);
        for (let i = 0; i < 5; i++) { const a = r() * 6.283, droop = 0.5 + r() * 0.8, len = 1.5 + r() * 0.7; B.add('leaf', fg, M4(ox + Math.sin(a) * Math.sin(droop) * len / 2, y + h + Math.cos(droop) * len / 2 - 0.1, oz + Math.cos(a) * Math.sin(droop) * len / 2, a, 1.6, len, 0.12, droop, 0), i % 2 ? 0x264227 : 0x30502c, 0.18); }
      }
    };
    const deadfall = (x, z, ry, len = 4, rad = 0.3, nearOK = false) => {
      if (!nearOK && this.walkSd(x, z) < rad + 0.5) return;
      const y = T(x, z) + rad * 0.55, dy = T(x + Math.sin(ry) * len / 2, z + Math.cos(ry) * len / 2) - T(x - Math.sin(ry) * len / 2, z - Math.cos(ry) * len / 2), tilt = -Math.asin(clamp(dy / len, -0.9, 0.9));
      log('bark', r() < 0.5 ? 0x26281c : C.bark, x, y, z, rad * 0.85, rad, len, 8, ry, tilt);
    };
    // an iron-shod pole with a bundle of oiled rags burning at the top, wedged into the rock
    const torch = (x, z, lit = true, o = {}) => {
      const y = o.y ?? T(x, z) - 0.15, h = o.h ?? 2.4;
      cyl('metal', IRON, x, y, z, 0.03, 0.045, h, 5); cyl('metal', IRON, x, y + h - 0.16, z, 0.11, 0.06, 0.3, 6); cyl('bark', 0x2a1c12, x, y + h - 0.05, z, 0.08, 0.1, 0.16, 6);
      if (o.collide !== false) circle(x, z, 0.18, y + h + 0.3);
      return addFire(x, y + h + 0.2, z, 0.55, Object.assign({ on: lit, intensity: 26, dist: 17, color: 0xff9440 }, o));
    };
    const pot = (x, y, z, s = 1, col = 0x5a3c2c, key = 'stone') => B.add(key, new THREE.LatheGeometry([[0.001, 0], [0.2, 0], [0.34, 0.16], [0.36, 0.3], [0.24, 0.46], [0.17, 0.5], [0.24, 0.56], [0.001, 0.56]].map((p) => new THREE.Vector2(p[0] * s, p[1] * s)), 10), M4(x, y, z, r() * 3), col, 0.1);
    // what the asura's hand leaves of a tree: the shape of it, standing, all ash
    const ashTree = (x, z, s = 1) => {
      const y = T(x, z) - 0.3, h = (4 + r() * 4) * s, a0 = r() * 6.283;
      cyl('ash', ASH, x, y, z, 0.1 * s, 0.26 * s, h, 6, a0, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12);
      for (let i = 0; i < 4 + Math.floor(r() * 3); i++) {
        const a = a0 + i * 1.9 + r(), by = y + h * (0.45 + r() * 0.5), ln = 0.5 + r() * 0.6, len = (1.2 + r() * 2.2) * s;
        stalk('ash', i % 2 ? ASH : ASHD, x, by, z, 0.02 * s, 0.07 * s, len, a, ln, 4);
        if (r() < 0.6) stalk('ash', ASHD, x + Math.cos(a) * Math.sin(ln) * len * 0.7, by + Math.cos(ln) * len * 0.7, z + Math.sin(a) * Math.sin(ln) * len * 0.7, 0.01, 0.03, len * 0.5, a + 0.8, ln + 0.3, 4);
      }
      blob('ash', ASH, x, y + 0.35, z, 0.9 * s, 0.25, 1, 1.2, 1); // its own ash heaped at the foot
      circle(x, z, 0.3 * s, y + h);
    };
    // a man the hand found: kneeling, or standing with an arm up against it, crumbling where it was touched
    const ashFigure = (x, z, ry, kind = 0, s = 1) => {
      const y = T(x, z), f = (a, b) => [x + (Math.sin(ry) * a + Math.cos(ry) * b) * s, z + (Math.cos(ry) * a - Math.sin(ry) * b) * s];
      const part = (geo, a, b, h, sx, sy, sz, rx = 0, rz = 0, col = ASH) => { const p = f(a, b); B.add('ash', geo, M4(p[0], y + h * s, p[1], ry, sx * s, sy * s, sz * s, rx, rz), col, 0.14); };
      const ball = new THREE.IcosahedronGeometry(1, 1), rod = new THREE.CylinderGeometry(1, 0.8, 1, 6);
      blob('ash', ASHD, x, y + 0.05, z, 0.8 * s, 0.22, 1, 1.3, 1);
      if (kind === 0) { // kneeling, head bowed, both hands raised to the head
        part(ball, 0, 0, 0.75, 0.24, 0.36, 0.18, 0.25); part(ball, 0.12, 0, 1.12, 0.12, 0.14, 0.13);
        for (const sd of [-1, 1]) { part(rod, 0.18, sd * 0.13, 0.25, 0.07, 0.5, 0.07, 1.2); part(rod, 0.08, sd * 0.2, 0.96, 0.045, 0.36, 0.045, -0.4, sd * 0.6); }
      } else if (kind === 1) { // standing, one arm thrown up across the face
        part(ball, 0, 0, 1.1, 0.22, 0.4, 0.16); part(ball, -0.02, 0, 1.6, 0.11, 0.13, 0.12, -0.3);
        for (const sd of [-1, 1]) part(rod, 0, sd * 0.1, 0.42, 0.07, 0.86, 0.07, 0, sd * 0.06);
        part(rod, 0.12, 0.18, 1.45, 0.045, 0.6, 0.045, -0.9, 0.5); part(rod, 0, -0.24, 1.02, 0.045, 0.55, 0.045, 0, -0.25);
        part(ball, 0.3, 0.1, 0.12, 0.2, 0.1, 0.2, 0, 0, ASHD); // a piece already fallen
      } else { // a deer, caught as it turned
        part(ball, 0, 0, 0.95, 0.5, 0.22, 0.22, 0, 0.1); part(rod, 0.4, 0, 1.12, 0.07, 0.38, 0.07, -0.7); part(ball, 0.48, 0, 1.3, 0.11, 0.18, 0.1, 0.6); part(ball, 0.62, 0, 1.36, 0.14, 0.08, 0.08);
        for (const [a, b] of [[0.35, 0.12], [0.35, -0.12], [-0.35, 0.12], [-0.35, -0.12]]) part(rod, a, b, 0.4, 0.035, 0.82, 0.035);
        for (const b of [-0.05, 0.05]) part(rod, 0.5, b, 1.62, 0.012, 0.36, 0.012, -0.3, b * 8);
      }
      circle(x, z, 0.45 * s, y + 1.4 * s);
    };

    // ================= A. Where you wake: the stream =================
    this._dhuni(B, box, cyl, C, FIRES.stream[0], null, FIRES.stream[1], 'stream', 'Homa of the Black Stream', addFire);
    torch(3.8, 6.8); torch(-4.6, -3.6);
    for (const [x, z, rot] of [[-3.4, 7.8, 0.4], [3.2, -1.0, -0.3]]) { const y = T(x, z); box('stone', 0x3a3a3e, x, y - 0.3, z, 0.55, 1.6, 0.22, rot, 0.04, 0); circle(x, z, 0.32, y + 1.3); } // two old marker stones
    giant(-7.4, 12.6, 1.25); giant(7.6, -6.4, 1.0);
    // stepping stones across the ford, and black rock showing through the forest floor
    for (const [x, z, s] of [[-3.6, -22.6, 0.42], [-2.2, -23.6, 0.38], [-0.9, -24.4, 0.4], [0.4, -25.4, 0.36]]) { const y = T(x, z); B.add('crag', new THREE.CylinderGeometry(s, s * 1.15, 0.5, 7), M4(x, y - 0.12, z, r() * 3), ROCKD, 0.1, 0.2); }
    // the hollow: a black rock with a lamp at its foot, under a forest giant
    giant(13.6, -17.4, 1.3);
    spire(13.4, -12.2, 5.5, fit(13.4, -12.2, 1.4, 0.2), { sharp: 0.7 }); spire(8.6, -19.4, 3.2, fit(8.6, -19.4, 0.9, 0.2));
    this._pickup(10.6, T(10.6, -15.6), -15.6, 'bead');
    this._diya(11.6, T(11.6, -14.3) + 0.05, -14.3, true, false);
    for (const [x, z] of [[-7.5, -33], [8.4, -26], [-6.8, -41.5], [6.4, -44], [9.5, -36]]) if (this.walkSd(x, z) > 1.6) spire(x, z, 3 + r() * 6, fit(x, z, 0.8 + r() * 1.2), { sharp: 0.8 });
    torch(2.8, -19.4); torch(-4.6, -29.4); torch(2.4, -38.6);

    // ================= B. The clefts: a stone forest =================
    // the walls of the way: pinnacles hugging the edge of the walkable ground
    const rockLine = this._outline(-26, 28, -100, -20, 0.45);
    for (const line of rockLine) {
      for (let i = 1; i < line.length; i += 3) {
        const [ax, az] = line[i - 1], [bx, bz] = line[i]; if (az > -24 || az < -97.5 || this.streamD(ax, az) < 2.4) continue;
        let nx = bz - az, nz = -(bx - ax); const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
        if (this.walkSd(ax + nx * 0.6, az + nz * 0.6) < this.walkSd(ax - nx * 0.6, az - nz * 0.6)) { nx = -nx; nz = -nz; }
        if (spires.some((s) => Math.hypot(ax - s[0], az - s[1]) < s[2] * 1.1 + 0.5)) continue;
        const want = 1.6 + r() * 3.2, cx = ax + nx * (want * 1.18 + 0.35), cz = az + nz * (want * 1.18 + 0.35), rad = fit(cx, cz, want);
        if (rad < 0.7) continue;
        const court = Math.hypot(cx - 2.4, cz + 75.4) < 11;
        spire(cx, cz, (court ? 9 : 14) + r() * (court ? 14 : 26) + rad * 2, rad, { uv: 0.09 });
      }
    }
    // and behind them, more of the same out to where the eye stops
    for (let i = 0; i < 1300; i++) {
      const x = -48 + r() * 96, z = -24 - r() * 74, sd = this.walkSd(x, z);
      if (sd < 3 || (z > -30 && Math.abs(x) < 14) || this.streamD(x, z) < 3.5) continue;
      const want = 2 + r() * 5, rad = fit(x, z, want, 0.8); if (rad < 1.5) continue;
      if (spires.some((s) => Math.hypot(x - s[0], z - s[1]) < (s[2] + rad) * 0.75)) continue;
      spire(x, z, 12 + r() * 30 + (Math.abs(x) > 25 ? 10 : 0), rad, { uv: 0.06 });
    }
    torch(-2.4, -50.5); torch(-5.0, -59.2); torch(0.6, -66.2);
    torch(6.6, -71.6); torch(-2.4, -77.6); torch(-2.6, -84.4, false, { h: 1.1 }); torch(1.8, -91.4);
    this._dhuni(B, box, cyl, C, FIRES.court[0], null, FIRES.court[1], 'court', 'Homa of the Stone Court', addFire);
    { // the hermit's ledge: a grass mat, a pot, a lamp, and the kamandalu he left
      const x = 13.4, z = -81.4, y = T(x, z);
      box('cloth', 0x6a5a34, x + 0.5, y - 0.04, z + 0.4, 1.0, 0.07, 1.6, 0.6); pot(x - 0.4, y, z + 0.9, 0.7);
      this._diya(x + 0.9, y + 0.05, z - 0.5, true, false);
      this._pickup(x - 0.3, y, z - 0.3, 'soma');
    }

    // ================= C. The cave through the crag =================
    this._caveTube(B, spire, fit, r);
    this._dhuni(B, box, cyl, C, FIRES.cave[0], null, FIRES.cave[1], 'cave', 'Homa of the Moonlit Cave', addFire);
    torch(-2.2, -94.6); torch(2.8, -94.2);
    torch(1.6, -104.2, true, { intensity: 18, dist: 12 });
    { // a niche of lamps by the chamber's fire, as anyone sheltering here would leave
      const x = -5.6, z = -115.6, y = T(x, z);
      box('crag', ROCKD, x, y - 0.2, z, 1.4, 0.95, 0.7, 0.5); for (let i = 0; i < 3; i++) this._diya(x - 0.4 + i * 0.4, y + 0.8, z + 0.05, true, i !== 1);
    }

    // ================= D. The bowl of ash and the two crags =================
    this._crag(BHAIRAVA, spire, fit, r);
    this._crag(MOHINI, spire, fit, r);
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) { // fire bowls on black stones round the rim, cold until he stands up
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = AR.x + Math.sin(a) * 16.3, z = AR.z + Math.cos(a) * 16.3, y = T(x, z);
      cyl('crag', ROCKD, x, y - 0.6, z, 0.34, 0.5, 2.2, 7); cyl('metal', IRON, x, y + 1.6, z, 0.42, 0.22, 0.26, 8);
      circle(x, z, 0.45, y + 2);
      this.arenaFires.push(addFire(x, y + 1.95, z, 0.8, { on: false, intensity: 46, dist: 26, color: 0xff7a34, prio: 1.6 }));
    }
    for (let i = 0; i < 26; i++) { // ash trees round the bowl
      const a = r() * 6.283, d = 17.5 + r() * 9, x = AR.x + Math.sin(a) * d, z = AR.z + Math.cos(a) * d;
      if (this.walkSd(x, z) < 1.2 || spires.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] + 1)) continue;
      ashTree(x, z, 0.9 + r() * 0.5);
    }
    for (const [a, d, k, s] of [[0.5, 16.2, 0, 1.15], [1.7, 16.4, 1, 1.1], [2.7, 16.6, 2, 1.0], [3.9, 16.1, 1, 1.2], [4.6, 16.5, 0, 1.0], [5.6, 16.3, 0, 1.1]]) {
      const x = AR.x + Math.sin(a) * d, z = AR.z + Math.cos(a) * d; ashFigure(x, z, a + Math.PI + (r() - 0.5) * 0.8, k, s);
    }

    // ================= E. The forest =================
    const view = (x, z) => x > 1 && x < 17 && z > -3 && z < 16; // the title camera stands here, looking in at the fire
    const big = [];
    for (let i = 0; i < 5000 && big.length < 110; i++) {
      const x = -62 + r() * 124, z = -58 + r() * 100, sd = this.walkSd(x, z);
      if (sd < 3 || sd > 34 || this.streamD(x, z) < 2.8 || view(x, z) || (z < -24 && Math.abs(x) < 30)) continue;
      if (big.some((b) => Math.hypot(b[0] - x, b[1] - z) < 6.2)) continue;
      big.push([x, z]); giant(x, z, 0.85 + r() * 0.5);
    }
    for (let i = 0, n = 0; i < 3000 && n < 190; i++) {
      const x = -56 + r() * 112, z = -60 + r() * 100, sd = this.walkSd(x, z);
      if (sd < 2.6 || this.streamD(x, z) < 2.2 || view(x, z) || (z < -24 && Math.abs(x) < 26)) continue;
      tree(x, z, 1.0 + r() * 0.7); n++;
    }
    for (let i = 0, n = 0; i < 600 && n < 60; i++) { // the forest below the bowl, where the land falls away to the north: crowns at the rim's height
      const x = -50 + r() * 100, z = -188 - r() * 26; if (spires.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] + 2)) continue;
      const y = T(x, z) - 0.4, h = 6 + r() * 6; cyl('barkF', C.bark, x, y, z, 0.2, 0.4, h, 6, r() * 6); // a tree of its own mesh, far from the rest of the forest
      for (let k = 0; k < 3; k++) blob('leafF', k % 2 ? C.leaf : C.leaf2, x + (r() - 0.5) * 2.5, y + h - 0.5 + r() * 1.5, z + (r() - 0.5) * 2.5, 2 + r() * 1.6, 0.65, 1, 1, 1, r() * 6);
      n++;
    }
    for (let i = 0, n = 0; i < 900 && n < 44; i++) { const x = -34 + r() * 70, z = -52 + r() * 70, sd = this.walkSd(x, z); if (sd < 1.3 || sd > 9 || this.streamD(x, z) < 2.4 || view(x, z) || z < -46) continue; plantain(x, z); n++; }
    for (let i = 0, n = 0; i < 4000 && n < 520; i++) { const x = -40 + r() * 84, z = -54 + r() * 74, sd = this.walkSd(x, z); if (sd < 0.7 || sd > 18 || this.streamD(x, z) < 1.4 || z < -48) continue; fern(x, z, 0.8 + r() * 0.8); n++; }
    for (let i = 0; i < 300; i++) { // black rock through the leaf litter
      const x = -44 + r() * 96, z = -54 + r() * 76, sd = this.walkSd(x, z); if (sd < 1.2 || z < -50) continue;
      const s = 0.35 + r() * 1.1; blob('crag', r() < 0.5 ? ROCK : ROCKD, x, T(x, z) + s * 0.12, z, s, 0.5 + r() * 0.35, 0, 1 + r() * 0.5, 0.8 + r() * 0.4, r() * 6);
    }
    for (let i = 0, n = 0; i < 400 && n < 12; i++) { const x = -30 + r() * 62, z = -46 + r() * 56, sd = this.walkSd(x, z); if (sd < 1.6 || sd > 12 || this.streamD(x, z) < 3) continue; deadfall(x, z, r() * 3.14, 3 + r() * 3, 0.22 + r() * 0.2); n++; }

    // ================= F. The edge of the way =================
    const edgeAt = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.25)) return;
      const y = T(x, z), q = r(), rr = Math.hypot(x - AR.x, z - AR.z);
      if (rr < AR.r + 2.5) { // ash heaped against black stone
        if (q < 0.5) { const s = 0.5 + r() * 0.6; blob('crag', r() < 0.5 ? ROCK : ROCKD, x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 1, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        else { const s = 0.6 + r() * 0.5; blob('ash', r() < 0.5 ? ASH : ASHD, x, y + s * 0.15, z, s, 0.55, 1, 1.3, 1, r() * 6); }
        return;
      }
      if (z < -94 && z > -139) { // the cave: rubble and the stumps of stalagmites along the foot of the wall
        if (q < 0.45) { const h = 0.6 + r() * 1.6; B.add('cave', new THREE.ConeGeometry(0.18 + r() * 0.2, h, 6), M4(x, y + h / 2 - 0.1, z, r() * 3), ROCKD, 0.12, 0.12); }
        else { const s = 0.3 + r() * 0.45; blob('cave', r() < 0.5 ? ROCK : ROCKD, x, y + s * 0.2, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
        return;
      }
      if (z < -44) { const s = 0.3 + r() * 0.45; blob('crag', r() < 0.5 ? ROCK : ROCKD, x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); return; } // the clefts: broken stone
      if (q < 0.06) { const len = 2.4 + r() * 1.8; if (this.walkSd(x + Math.sin(dir) * len / 2, z + Math.cos(dir) * len / 2) > 0.3 && this.walkSd(x - Math.sin(dir) * len / 2, z - Math.cos(dir) * len / 2) > 0.3) { deadfall(x, z, dir, len, 0.2 + r() * 0.08, true); return; } }
      if (q < 0.4) { const s = 0.28 + r() * 0.3; blob('crag', r() < 0.5 ? ROCK : ROCKD, x, y + s * 0.2, z, s, 0.6 + r() * 0.3, 0, 1 + r() * 0.4, 0.85 + r() * 0.3, r() * 6); }
      else if (q < 0.82) { const s = 0.42 + r() * 0.34; blob('leaf', r() < 0.5 ? 0x1f3a24 : 0x264427, x, y + s * 0.45, z, s, 0.75, 1, 1, 1, r() * 6); }
      else fern(x, z, 0.9 + r() * 0.4);
    };
    for (const line of this._outline(-30, 30, -170, 14, 0.45)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.7 + r() * 0.45; }
        acc += seg;
      }
    }

    // Laid limestone leads from the Stone Court into the onward cleft.
    visualRandom(() => {
      for (const [x, z, w, d, yaw] of [
        [1.38, -79.03, 1.9, 0.68, 0.16], [1.12, -79.86, 1.78, 0.67, 0.24],
        [0.87, -80.65, 1.72, 0.63, 0.30], [0.53, -81.50, 1.53, 0.65, 0.35],
        [0.10, -82.35, 1.35, 0.64, 0.43],
      ]) {
        const dx = Math.sin(yaw) * d / 2, dz = Math.cos(yaw) * d / 2;
        const grade = (T(x + dx, z + dz) - T(x - dx, z - dz)) / d;
        box('crag', 0xd6dce2, x, T(x, z) - 0.09, z, w, 0.15, d, yaw, -Math.atan(grade), 0, 0.08);
      }
    });

    // Give the opening homa one exposed limestone face beyond the playable clearing.
    visualRandom(() => {
      const x = -7.1, z = -1.55, y = T(x, z) - 1.4;
      const rock = spireGeo(4.85, 1.65, rng(20261128), { sharp: 0.43, bump: 0.46, step: 1.05, lx: -0.036, lz: -0.018 });
      B.add('crag2', rock, M4(x, y, z, 0.72), 0x97afcd, 0.11, 0.09);
      rock.dispose();
      circle(x, z, 1.5, y + 5.05);
    });

    this._backdrop();
    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass);
    this._decals(); this._stream(); this._shaft(); this._sky(renderer); this._lights(); this._bats();
    this.skyMat.uniforms.uGlow.value.set(0, -1, 0); // no sunset afterglow here: a dark sky, and only the camp's fires to the north
    this._campGlow();
  }
  _campGlow() { // a dull red glow on the northern horizon, behind the far ridges: the fires of a great camp on the plateau
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1500, 260), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; void main(){ vec2 d=vUv-vec2(0.5,0.42); float a=exp(-d.x*d.x*9.0-d.y*d.y*14.0); gl_FragColor=vec4(vec3(0.55,0.16,0.04)*a*0.55,1.0); }',
    }));
    m.position.set(0, 75, -870); m.renderOrder = -9; this.scene.add(m);
  }

  // The passage through the crag: one rough tube of rock along CAVE, wide and tall in the chamber, with a hole in the
  // chamber's roof and a chimney above it; rock heaped and stacked all round it so that from outside it is a cliff.
  _caveTube(B, spire, fit, r) {
    const pts = resample(CAVE, 0.6), NJ = 30, P = [], I = [], ROCK = 0x7e8798;
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const [cx, cz] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if (i) s += Math.hypot(cx - pts[i - 1][0], cz - pts[i - 1][1]);
      const nx = -dz, nz = dx, W = caveW(cz), H = caveH(cz), y0 = this.prof(cz), mouth = Math.min(i, pts.length - 1 - i) < 2 ? 1.06 : 1;
      for (let j = 0; j <= NJ; j++) {
        const th = lerp(-0.34, Math.PI + 0.34, j / NJ), k = (1 + 0.36 * (fbm(th * 1.9 + s * 0.11, s * 0.19 + th * 0.7, 3) - 0.5) + 0.05 * Math.sin(s * 1.3 + th * 5)) * mouth;
        P.push(cx + nx * Math.cos(th) * W * k, y0 + Math.sin(th) * H * k, cz + nz * Math.cos(th) * W * k);
      }
    }
    const R = NJ + 1;
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < NJ; j++) {
      const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
      const mx = (P[a * 3] + P[d * 3]) / 2, my = (P[a * 3 + 1] + P[d * 3 + 1]) / 2, mz = (P[a * 3 + 2] + P[d * 3 + 2]) / 2;
      if (Math.hypot(mx - SHAFT.x, mz - SHAFT.z) < 2.4 && my > this.prof(SHAFT.z) + 7) continue; // the hole in the roof
      I.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    B.add('cave', g, new THREE.Matrix4(), ROCK, 0.12, 0.09);
    // the chimney the moonlight comes down
    const y0 = this.prof(SHAFT.z), ch = spireGeo(26, 2.9, r, { sharp: 0.05, lx: 0, lz: 0, bump: 0.2, step: 2 });
    B.add('cave', ch, M4(SHAFT.x, y0 + 8.6, SHAFT.z), ROCK, 0.12, 0.06);
    // stalactites
    for (let k = 0; k < 140; k++) {
      const i = Math.floor(r() * (pts.length - 1)), [cx, cz] = pts[i], th = lerp(0.55, Math.PI - 0.55, r());
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1;
      const W = caveW(cz) * 0.8, H = caveH(cz) * 0.8, x = cx - dz / L * Math.cos(th) * W, z = cz + dx / L * Math.cos(th) * W, y = this.prof(cz) + Math.sin(th) * H;
      if (Math.hypot(x - SHAFT.x, z - SHAFT.z) < 3.2) continue;
      const len = 0.3 + r() * r() * 2.2;
      // Keep the east-side stalactite above the camera as it turns into the first cave fight.
      const drop = Math.hypot(x - 1.3, z + 100.55) < 0.25 ? Math.min(len, 0.72) : len;
      B.add('cave', new THREE.ConeGeometry(0.06 + len * 0.09, drop, 5), M4(x, y - drop / 2 + 0.3, z, r() * 3, 1, 1, 1, Math.PI, 0), 0x98a0ae, 0.1, 0.2);
    }
    // the crag's own bulk: pinnacles packed round the passage, and the face of it at each mouth
    for (let i = 0; i < 1400; i++) {
      const x = -50 + r() * 100, z = -91 - r() * 50, c = this.caveAt(x, z);
      const want = 3 + r() * 6, rad = Math.min(want, (c.l - c.W - 0.7) / 1.2, fit(x, z, want, 0.5));
      if (rad < 2.2 || Math.hypot(x - SHAFT.x, z - SHAFT.z) < rad * 1.2 + 4.5) continue;
      if (Math.hypot(x - AR.x, z - AR.z) < AR.r + rad * 1.2 + 1) continue;
      if (this.spireList.some((q) => Math.hypot(x - q[0], z - q[1]) < (q[2] + rad) * 0.7)) continue;
      const face = z > -98 || z < -132;
      spire(x, z, (face ? 26 : 30) + r() * 26 + Math.abs(x) * 0.25, rad, { sharp: 0.35 + r() * 0.4, uv: 0.055 });
    }
    // over each mouth, rock lying across like a lintel
    for (const [mz, dir] of [[-95.5, 1], [-137.4, -1]]) {
      const y = this.prof(mz) + 7.2;
      for (let k = 0; k < 6; k++) { const s = 2.2 + r() * 1.8; B.add('crag', new THREE.IcosahedronGeometry(1, 1), M4((k - 2.5) * 1.8, y + s + r() * 2, mz + dir * (0.4 + r() * 1.2), r() * 6, s * 1.3, s, s), 0x7e8798, 0.14, 0.05); }
    }
  }
  // a great crag: one tall central pinnacle and the lesser ones crowded round its foot
  _crag(K, spire, fit, r) {
    spire(K.x, K.z, K.h, fit(K.x, K.z, K.r, 1), { sharp: 0.62, bump: 0.36, step: 2.8, lx: (AR.x - K.x) * 0.0022, lz: (AR.z - K.z) * 0.0022 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.5, d = K.r * (0.6 + r() * 0.5), x = K.x + Math.sin(a) * d, z = K.z + Math.cos(a) * d;
      const rad = fit(x, z, K.r * (0.35 + r() * 0.25), 1); if (rad < 2) continue;
      spire(x, z, K.h * (0.3 + r() * 0.45), rad, { sharp: 0.5 + r() * 0.3, step: 2.6 });
    }
  }

  _terrainMesh(mats, r) {
    const x0 = -76, x1 = 76, z0 = -212, z1 = 44, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cSoil = new THREE.Color(0x15120f), cMoss = new THREE.Color(0x14221a), cPath = new THREE.Color(0x3b3835), cRock = new THREE.Color(0x15181e), cAsh = new THREE.Color(0x58544e), cAshD = new THREE.Color(0x3e3b37), cBed = new THREE.Color(0x0d1214), cWet = new THREE.Color(0x0e0f11), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.3, cz * 0.3, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      const forest = smooth(sat((cz + 28) / 8)), rr = Math.hypot(cx - AR.x, cz - AR.z);
      tmp.copy(cSoil).lerp(cMoss, smooth(sat(n * 1.7 - 0.45)) * forest);
      tmp.lerp(cRock, 1 - forest);
      tmp.lerp(cPath, (1 - smooth(sat((sd + 1.1 + n * 0.8) / 1.3))) * (0.85 - 0.3 * (1 - forest)));                      // ash trodden into the way
      if (cz < -94 && cz > -139) tmp.lerp(cWet, 0.7 * (1 - smooth(sat((sd + 0.2) / 2))));                                   // the cave floor, wet
      if (1 - forest > 0.5 && sd > 0.4 && sd < 3 && n > 0.55 && cz > -94) tmp.lerp(cAshD, 0.5);                          // ash blown into the foot of the rocks
      if (rr < 24) tmp.lerp(n > 0.5 ? cAsh : cAshD, smooth(sat((24 - rr) / 6)));                                           // the bowl: all ash
      if (this.streamD(cx, cz) < 1.6) tmp.lerp(cBed, 0.8);
      tmp.lerp(cRock, smooth(sat((slope - 0.85) / 0.8)) * (rr < 18 ? 0.3 : 1));
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
    const far = new THREE.Mesh(new THREE.CircleGeometry(900, 40), new THREE.MeshBasicMaterial({ color: 0x05080a })); far.rotation.x = -Math.PI / 2; far.position.set(0, -20, -80); this.scene.add(far);
  }
  _scatterGrass(r, dens, put) { // only in the forest: none on the rock, in the cave or on the ash
    for (let i = 0; i < Math.floor(110000 * dens); i++) {
      const x = -42 + r() * 84, z = -50 + r() * 70, sd = this.walkSd(x, z);
      if (sd > 16 || z < -28 + fbm(x * 0.2, 3, 2) * 4 || this.streamD(x, z) < 1.6) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (sd < 0) {
        if ((sd < -1.4 && r() < 0.88) || r() > 0.28 + patch * 0.5) continue;
        put(x, this.terrain(x, z), z, 0.18 + r() * 0.2, 0.6 + r() * 0.35);
      } else {
        if (r() > 0.4 + patch * 0.9) continue;
        put(x, this.terrain(x, z) - 0.03, z, 0.4 + r() * 0.5 + Math.min(sd, 6) * 0.03, 0.55 + r() * 0.45);
      }
    }
  }
  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(AR.x, AR.y + 0.08, AR.z, 25, 0xff6a2a);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, this.prof(-135.5) + 2.6, -135.6, 6.2, 5.4); // ash-smoke across the cave's far mouth
  }
  _stream() { // dark water slipping down past the trail, from under the rocks toward the south-west
    const pts = resample(STREAM.slice().reverse(), 0.4).reverse(), P = [], U = [], I = [], w = 1.75; // built from the downstream end, so the foam runs the right way
    let len = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if (i) len += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const y = this.prof(z) - 0.2;
      P.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w); U.push(0, len, 1, len);
      if (i) { const k = (i - 1) * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = this.streamMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uLen: { value: len } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uLen; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float v=vUv.y*0.6+uT*0.55;
          float s=n(vec2(vUv.x*5.0,v*1.6))*0.6+n(vec2(vUv.x*13.0,v*4.5))*0.4;
          float edge=smoothstep(0.0,0.3,vUv.x)*(1.0-smoothstep(0.7,1.0,vUv.x))*smoothstep(0.0,3.0,vUv.y)*smoothstep(0.0,3.0,uLen-vUv.y);
          float foam=smoothstep(0.7,0.9,s)*(0.55+0.45*n(vec2(vUv.x*22.0,v*0.7)));
          vec3 col=mix(vec3(0.006,0.011,0.016),vec3(0.1,0.12,0.14),foam*0.45);
          gl_FragColor=vec4(col,(0.78+foam*0.15)*edge); }`,
    }));
    m.renderOrder = 3; this.scene.add(m);
  }
  _shaft() { // moonlight down the chimney into the chamber: a cold pool on the floor and a beam to see it by
    const y0 = this.prof(SHAFT.z), g = new THREE.CylinderGeometry(1.5, 2.1, 30, 24, 1, true);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 0.08 }, uT: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vW; void main(){ vY=uv.y; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mv=viewMatrix*w; vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `uniform float uA,uT; varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vW;
        void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.9);
          float dust=0.75+0.25*sin(vW.y*1.7+uT*0.6+vW.x*3.0)*sin(vW.z*2.3-uT*0.4);
          gl_FragColor=vec4(vec3(0.55,0.7,1.0)*f*uA*dust*smoothstep(0.0,0.12,vY)*(1.0-smoothstep(0.55,0.85,vY))*2.0,1.0); }`,
    }));
    this.beam.position.set(SHAFT.x, y0 + 15, SHAFT.z); this.beam.renderOrder = 6; this.scene.add(this.beam);
    this.moonPool = this.fx.addLight({ pos: new V3(SHAFT.x, y0 + 4.5, SHAFT.z), color: 0x8fb0ff, intensity: 30, dist: 11, on: true, prio: 1.4, flicker: 0, cast: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.1, 28), new THREE.MeshBasicMaterial({
      color: 0x5a6a90, map: visualRandom(softDot), transparent: true, opacity: 0.25,
      blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(SHAFT.x, y0 + 0.06, SHAFT.z); disc.renderOrder = 2; this.scene.add(disc);
  }
  // bats: a few flocks wheeling over the clefts and the cave mouth, and some high round the crags
  _bats() {
    const body = new THREE.IcosahedronGeometry(0.07, 0); body.scale(0.8 * 2.2, 0.7 * 2.2, 1.7 * 2.2); // flying foxes: big, a span of a metre and more
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.06, 0.34, 0.03, -0.02, 0.22, 0, -0.1, 0, 0, 0.06, 0.22, 0, -0.1, 0, 0, -0.08].map((v) => v * 2.2), 3)); wing.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b0909, roughness: 1, side: THREE.DoubleSide });
    this.batF = [
      { c: [0, 14, -60], r: 9, n: 10 }, { c: [3, 11, -78], r: 7, n: 8 }, { c: [0.5, 12, -87], r: 5, n: 9 },
      { c: [-30, 60, -150], r: 22, n: 7 }, { c: [30, 48, -140], r: 18, n: 6 },
    ];
    const N = this.batF.reduce((a, f) => a + f.n, 0), rr = rng(77);
    this.batB = new THREE.InstancedMesh(body, mat, N); this.batL = new THREE.InstancedMesh(wing, mat, N); this.batR = new THREE.InstancedMesh(wing, mat, N);
    this.bats = [];
    for (const f of this.batF) for (let i = 0; i < f.n; i++) this.bats.push({ f, ph: rr() * 6.28, sp: (0.5 + rr() * 0.5) * (rr() < 0.5 ? 1 : -1), rk: 0.6 + rr() * 0.6, hy: (rr() - 0.5) * 6, fl: 16 + rr() * 8 });
    for (const m of [this.batB, this.batL, this.batR]) { m.frustumCulled = false; this.scene.add(m); }
    this._mir = new THREE.Matrix4().makeScale(-1, 1, 1); this._bm = new THREE.Matrix4(); this._bw = new THREE.Matrix4(); this._bq = new THREE.Quaternion(); this._be = new THREE.Euler(); this._bp = new V3(); this._bs = new V3(1, 1, 1);
  }
  _backdrop() { // forest falling away on every side; far pinnacles; to the north the long edge of the plateau and its fires
    const g = new THREE.Group(), rr = rng(11), mat = new THREE.MeshBasicMaterial({ color: 0x070b10, fog: false }), dark = new THREE.MeshBasicMaterial({ color: 0x05070a, fog: false }), ico = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 110; i++) {
      const a = rr() * 6.283, d = 180 + rr() * 90, h = 14 + rr() * 20;
      const m = new THREE.Mesh(ico, mat); m.position.set(Math.sin(a) * d, -10 + rr() * 6, Math.cos(a) * d - 80); m.scale.set(h * 1.5, h, h * 1.5); m.rotation.y = rr() * 3; g.add(m);
    }
    for (let i = 0; i < 26; i++) { // other black rocks of the same country, far off
      const a = rr() * 6.283, d = 200 + rr() * 140, x = Math.sin(a) * d, z = Math.cos(a) * d - 80;
      if (z < -250 && Math.abs(x) < 160) continue; // keep the view to the plateau open
      const m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), dark); const h = 40 + rr() * 70; m.position.set(x, h / 2 - 12, z); m.scale.set(h * 0.18, h, h * 0.18); g.add(m);
    }
    for (const [R, hb, hk, col, k] of [[430, 20, 70, 0x0c1122, 3.3], [720, 40, 120, 0x090d1c, 5.1]]) {
      const N = 120, pos = [];
      const H = (a) => { const north = Math.max(0, -Math.cos(a)); return hb + hk * (0.3 + 0.7 * (1 - north * 0.85)) * (0.45 + 0.55 * fbm(a * k + R * 0.01, 7.7, 3)); }; // lower and flatter to the north: the plateau's edge
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -40), ...P(v, -40), ...P(v, H(v)), ...P(u, -40), ...P(v, H(v)), ...P(u, H(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    { // the fires of a great camp along the plateau's edge
      const N = 150, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { // in clusters, as a camp's fires are, along the top of the near ridge
        const c = Math.floor(rr() * 9), a = Math.PI + (c / 8 - 0.5) * 0.6 + (rr() - 0.5) * 0.05, d = 428 + rr() * 2, x = Math.sin(a) * d, z = Math.cos(a) * d - 80, y = 36 + rr() * 3 + Math.abs(a - Math.PI) * 6;
        pos.set([x, y, z], i * 3); const b = 0.6 + rr() * 1.1; col.set([b * 1.6, b * 0.65, b * 0.18], i * 3);
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      this.camp = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.camp.frustumCulled = false; g.add(this.camp);
    }
    this.scene.add(g); this.backdrop = g;
  }
  _lights() { super._lights(); this.hemi.groundColor.set(0x16161a); } // no warm earth under these rocks: the light that comes up off the ground is cold
  _atmos() {
    return [
      { fog: new THREE.Color(0x0c1f1b), d: 0.021, hemi: 2.6, moon: 6.0, vol: 0.018 },  // the stream: green dark under the trees
      { fog: new THREE.Color(0x0c1016), d: 0.012, hemi: 2.0, moon: 6.0, vol: 0.008 },  // the clefts: cold
      { fog: new THREE.Color(0x05070a), d: 0.028, hemi: 0.8, moon: 5.0, vol: 0.006 },  // the cave
      { fog: new THREE.Color(0x161417), d: 0.009, hemi: 1.9, moon: 5.0, vol: 0.011 },  // the bowl: thin ash haze, the crags clear
    ];
  }

  update(dt, focus, camera) {
    super.update(dt, focus, camera);
    const t = this.time;
    if (this.streamMesh) { this.streamMesh.material.uniforms.uT.value = t; this.streamMesh.visible = focus.z > -70; }
    if (this.beam) { this.beam.material.uniforms.uT.value = t; this.beam.visible = focus.z < -85 && focus.z > -142; }
    if (this.camp) this.camp.material.opacity = 0.75 + 0.25 * Math.sin(t * 2.3) * Math.sin(t * 1.1);
    // bats
    if (this.bats) {
      const B = this._bm, Wm = this._bw, q = this._bq, e = this._be, p = this._bp, s = this._bs;
      for (let i = 0; i < this.bats.length; i++) {
        const b = this.bats[i], f = b.f, a = b.ph + t * b.sp * (6 / f.r) * 1.6, R = f.r * b.rk;
        p.set(f.c[0] + Math.cos(a) * R + Math.sin(a * 2.7 + b.ph) * 1.5, f.c[1] + b.hy + Math.sin(a * 1.9 + b.ph) * 1.6, f.c[2] + Math.sin(a) * R * 0.75);
        const yaw = Math.atan2(-Math.sin(a) * Math.sign(b.sp), Math.cos(a) * 0.75 * Math.sign(b.sp));
        e.set(0, yaw, Math.sin(a * 2) * 0.3, 'YXZ'); q.setFromEuler(e); B.compose(p, q, s); this.batB.setMatrixAt(i, B);
        const fl = Math.sin(t * b.fl + b.ph) * 0.95;
        Wm.makeRotationZ(fl); Wm.premultiply(B); this.batL.setMatrixAt(i, Wm);
        Wm.makeRotationZ(fl); Wm.premultiply(this._mir); Wm.premultiply(B); this.batR.setMatrixAt(i, Wm); // the other wing, mirrored
      }
      this.batB.instanceMatrix.needsUpdate = true; this.batL.instanceMatrix.needsUpdate = true; this.batR.instanceMatrix.needsUpdate = true;
    }
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    // ash, everywhere, falling slow: thin in the forest, thick over the bowl
    if (R() < dt * [9, 11, 3, 26][zn]) {
      const x = focus.x + (R() - 0.5) * 26, z = focus.z + (R() - 0.5) * 26;
      fx.alpha.spawn({ x, y: focus.y + 3 + R() * 5, z, vx: 0.25 + (R() - 0.5) * 0.4, vy: -0.25 - R() * 0.3, vz: (R() - 0.5) * 0.4, life: 9, s0: 0.05, s1: 0.06, r: 0.55, g: 0.54, b: 0.52, a: 0.55 });
    }
    if (zn === 0 && R() < dt * 6) { // fireflies by the water
      const a = R() * 6.28, d = 3 + R() * 16, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: this.terrain(x, z) + 0.3 + R() * 2.2, z, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.5, life: 3 + R() * 3, s0: 0.07, s1: 0.055, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if (zn <= 1 && R() < dt * 2) { // mist lying low
      const x = focus.x + (R() - 0.5) * 30, z = focus.z + (R() - 0.5) * 30;
      fx.alpha.spawn({ x, y: this.terrain(x, z) + 0.4 + R() * 0.6, z, vx: 0.1 + (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.2, life: 8, s0: 3.5, s1: 6, r: 0.2, g: 0.26, b: 0.28, a: 0.04 });
    }
    if (zn === 2 || (focus.z < -88 && focus.z > -142)) { // the cave: water dripping from the roof, dust turning in the moonbeam
      if (R() < dt * 9) {
        const zz = clamp(focus.z + (R() - 0.5) * 22, -136, -96), c = near(0, zz, CAVE), W = caveW(c.z) * 0.7, x = c.x + (R() - 0.5) * 2 * W, y0 = this.prof(c.z), top = y0 + caveH(c.z) * 0.72;
        fx.add.spawn({ x, y: top, z: zz, vy: -1, life: Math.sqrt(2 * (top - y0) / 9.8), s0: 0.05, s1: 0.04, r: 0.5, g: 0.6, b: 0.8, a: 0.7, grav: 9.8 });
        if (R() < 0.5) fx.splash({ x: c.x + (R() - 0.5) * 2 * W, y: this.prof(zz), z: zz + (R() - 0.5) }, 2);
      }
      if (Math.abs(focus.z - SHAFT.z) < 24 && R() < dt * 14) {
        const a = R() * 6.28, d = R() * 2.0, y0 = this.prof(SHAFT.z);
        fx.add.spawn({ x: SHAFT.x + Math.cos(a) * d, y: y0 + 0.4 + R() * 9, z: SHAFT.z + Math.sin(a) * d, vx: (R() - 0.5) * 0.08, vy: (R() - 0.5) * 0.08, vz: (R() - 0.5) * 0.08, life: 4 + R() * 3, s0: 0.035, s1: 0.03, r: 0.45, g: 0.55, b: 0.8, a: 0.7 });
      }
    }
    if (zn === 3 && R() < dt * 5) { // embers lifting out of the ash
      const a = R() * 6.28, d = R() * 14;
      fx.add.spawn({ x: AR.x + Math.cos(a) * d, y: AR.y + 0.1, z: AR.z + Math.sin(a) * d, vx: (R() - 0.5) * 0.3, vy: 0.3 + R() * 0.6, vz: (R() - 0.5) * 0.3, life: 4 + R() * 3, s0: 0.05, s1: 0.02, r: 1.3, g: 0.5, b: 0.15, a: 0.8 });
    }
    if (this.ashStorm > 0) { // when he is gone, the wind takes his ash off the bowl
      this.ashStorm -= dt;
      for (let i = 0; i < 3; i++) if (R() < dt * 30) { const a = R() * 6.28, d = R() * 14; fx.alpha.spawn({ x: AR.x + Math.cos(a) * d, y: AR.y + 0.2 + R() * 2, z: AR.z + Math.sin(a) * d, vx: 2 + R() * 2, vy: 0.4 + R(), vz: -1 - R(), life: 4, s0: 0.4, s1: 2.6, r: 0.42, g: 0.41, b: 0.4, a: 0.16, drag: 0.3 }); }
    }
  }
}
