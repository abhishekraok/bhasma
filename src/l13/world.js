// Level 13, Amaravati: Indra's city on the cloud, which the last king took and keeps. A stair out of the cloud → the
// causeway → the hall of the gods → the round court at the top. The route, the heights and the fights are those of
// the bare summit this level once was; what changed is what it is made of. There is no rock here: marble and gold
// laid on banks of cloud, open air beside them, and through the gaps in the cloud below, the land you crossed.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function.
// It is night, and the east (ahead, toward -z) lightens as you climb. When the king falls the sun comes up.
//
// The last duel leaves the city: the court seems to tear loose and rise. Nothing under the fight moves. The world
// around the disc (everything but the arena) hangs in one group, and that group sinks and turns.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';
import { skyUniforms, buildSky, cloudSea, cloudDeck, farTowers, MOON13, SUN0, SUN1 } from './sky.js';

const V3 = THREE.Vector3;
export const AR13 = { x: 0, z: -152, r: 13.5, y: 31.5 };
export const CLOUD = 7.5; // the top of the cloud you start inside
const RIM = 0.62; // how far the paving runs past where you can walk
const AX = AR13.x, AZ = AR13.z, AY = AR13.y;
const LAND_Y = -640; // the land below: how far under the first step it lies
const DROP = 84, HIGH = AY + 56; // how far the world sinks under the rising court; the cloud deck it rises through
// the height of the way (z falling) and where it runs; flights of the stair are the steep linear runs
const PROF = [[60, 0], [1.5, 0], [-10, 5], [-15.5, 5], [-28, 11.5], [-33, 11.5], [-44, 17], [-50, 17.5], [-60, 19.6], [-68, 21.2], [-74.5, 21.6], [-82.5, 21.6], [-91, 24.2], [-98.5, 26], [-102, 28], [-131, 28], [-137, 31.5], [-260, 31.5]];
const CX = [[60, 0], [1.5, 0], [-10, -2], [-15.5, -2], [-28, 1.5], [-33, 1.5], [-44, 0], [-50, 0.5], [-58, 2.5], [-66, 0], [-72, -2.2], [-78, -2.2], [-84, -0.5], [-92, 1.5], [-99, 0], [-260, 0]];
// what stands beside the way on its left (-x) and right (+x): 1 a cliff going up, -1 a drop; HL is the cliff's height
const KL = [[60, 1], [-41, 1], [-46.5, -1], [-99, -1], [-102.5, 0.6], [-129.5, 0.6], [-132.5, -1], [-260, -1]];
const KR = [[60, 1], [12.5, 1], [7.5, -1], [-260, -1]];
const HL = [[60, 24], [-40, 24], [-47, 8], [-100, 8], [-103, 4], [-260, 4]];
const STAIR = [[0, 1.5], [-2, -10], [-2, -15.5], [1.5, -28], [1.5, -33], [0, -44]];
const RIDGE = [[0, -44], [0.5, -50], [2.5, -58], [0, -66], [-2.2, -72], [-2.2, -78], [-0.5, -84], [1.5, -92], [0, -99], [0, -103.5]];
const along = (T, z) => {
  for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], u); }
  return T[T.length - 1][1];
};
const FIRES = { cloud: [0, 3.6], saddle: [-4.6, -78.6], terrace: [4.8, -126.4] };

export class Level13 extends Level {
  _init() {
    this.arena = AR13;
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6, pad: 3 },                                      // 0 the ledge in the cloud
      { t: 'p', pts: STAIR, w: 1.9, pad: 4 },                                     // 1 the stair
      { t: 'c', x: -2, z: -12.8, r: 3.3, pad: 3 },                                // 2 first landing
      { t: 'p', pts: [[-3.5, -12.9], [-8.4, -12.4]], w: 1.05, pad: 0.6 },         // 3 into the hermit's niche
      { t: 'c', x: -8.9, z: -12.3, r: 1.7, pad: 0.5 },                            // 4 the niche
      { t: 'c', x: 1.5, z: -30.5, r: 3.1, pad: 3 },                               // 5 second landing
      { t: 'p', pts: RIDGE, w: 1.6, pad: 6 },                                     // 6 the knife ridge
      { t: 'c', x: 2.4, z: -57.6, r: 2.9, pad: 5 },                               // 7 the banner knoll
      { t: 'p', pts: [[3.5, -56.8], [7.2, -55.2], [10, -54]], w: 1.0, pad: 4 },   // 8 the spur
      { t: 'c', x: 10.6, z: -53.8, r: 1.8, pad: 4 },                              // 9 its end
      { t: 'c', x: -2.6, z: -78.3, r: 4.6, pad: 5 },                              // 10 the saddle
      { t: 'c', x: 1.4, z: -91.6, r: 2.8, pad: 5 },                               // 11 the last knoll
      { t: 'r', x0: -9.5, x1: 9.5, z0: -131, z1: -101.5, pad: 4 },                // 12 the king's terrace
      { t: 'r', x0: -2.5, x1: 2.5, z0: -140.2, z1: -129.5, pad: 3 },              // 13 the last stair
      { t: 'c', x: AX, z: AZ, r: AR13.r, pad: 7 },                                // 14 the summit
    ];
    this.paved = [1, 2, 5, 12, 13, 14].map((i) => this.shapes[i]);
    this.gate = { on: false, x0: -2.8, x1: 2.8, z0: -138.7, z1: -137.9, top: 99, dyn: true };
    this.rise = 0; this.spin = 0; this.day = 0; this.sunK = 0; this.dawnK = 0.1; this.riseOn = false; this.sunOn = false;
  }

  // ---------------- height ----------------
  prof(z) { return along(PROF, z); }
  cx(z) { return along(CX, z); }
  paveSd(x, z) { let m = 1e9; for (const s of this.paved) m = Math.min(m, this._sd(s, x, z)); if (z < -98 && z > -102.5) m = Math.min(m, Math.abs(x) - 1.7); return m; }
  sinkAt(x, z) { return this.paveSd(x, z) < RIM + 0.15 ? 0.35 : 0; } // the deck lies under the laid slabs and steps
  // Off the way there is only cloud. Beside open air it lies a little under the paving's edge, heaps up a pace out,
  // then rolls over and falls away; where the old cliffs stood it towers. The foot of every bank stands in the
  // layer of cloud below.
  terrain(x, z) {
    const P = this.prof(z), sd = this.walkSd(x, z), sink = this.sinkAt(x, z);
    if (sd <= RIM) return P - sink;
    const d = sd - RIM, e = smooth(sat(d / 1.5)), s = smooth(sat((x - this.cx(z)) / 8 + 0.5));
    const k = lerp(along(KL, z), along(KR, z), s), H = along(HL, z) * (x < this.cx(z) ? 1 : 1.1);
    const n = fbm(x * 0.085 + 3.3, z * 0.085 - 1.2, 3) - 0.5, n2 = noise2(x * 0.3, z * 0.3) - 0.5;
    const R = 2.8 + 3.2 * fbm(x * 0.05 - 7, z * 0.05 + 2, 2);
    const lip = -0.55 * (1 - e) + 0.32 * e * (1 - smooth(sat((d - 2) / 2.6)));
    const fall = (d < R ? R - Math.sqrt(R * R - d * d) : R + (d - R) * 2.3) * (1 + n * 0.6) - n2 * 0.7 * e;
    const wd = 0.3 * H + 1.5, back = Math.max(0, d - wd - 5 - H * 0.25), big = fbm(x * 0.033 + 11, z * 0.033 + 5, 3) - 0.5;
    const wall = H * (0.78 + big * 1.1) * Math.sqrt(smooth(sat(d / wd))) - (back < 7 ? 7 - Math.sqrt(49 - back * back) : 7 + (back - 7) * 2.6) + (n * (3 + d * 0.15) + n2 * 1.3) * e - 0.55 * (1 - e);
    const y = P + (k > 0 ? k * wall + (1 - k) * (lip - fall * 0.6) : lip + k * fall) - sink;
    return Math.max(y, -42);
  }
  height(x, z) { return this.walkSd(x, z) <= 0 ? this.prof(z) : this.terrain(x, z); }
  ground(x, z) { return this.height(x, z); }
  groundGroup(p) { // dropped tejas travels with the ground it landed on
    return Math.hypot(p.x - AX, p.z - AZ) <= AR13.r ? this.discG : this.inner;
  }
  camOK(x, y, z) { // the billows beside the way are solid to the eye: the camera keeps out of them as it does out of the bank
    if (!super.camOK(x, y, z)) return false;
    if (this.rise < 0.004) for (const b of this.billows) { const dx = (x - b.x) / b.r, dy = (y - b.y) / b.h, dz = (z - b.z) / b.r; if (dx * dx + dy * dy + dz * dz < 1.15) return false; }
    return true;
  }
  zone(z) { return z > -45 ? 0 : z > -100 ? 1 : z > -138.8 ? 2 : 3; }
  wet() { return false; }
  surface() { return 1; }
  ambience() { return 3; }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, before = new Set(scene.children), r = rng(20261313);
    // the city, the court at the top that does not move, and the cloud. The cloud is a batch of its own, left out of
    // the floating-prop check: cloud may hang in the air.
    const B = new Batch(), BD = new Batch(), BC = new Batch();
    const mats = this._mats(); Object.assign(mats, this._cityMats());
    const { UB, box, cyl, C, circle, wall, pillar, log, dhuni, brazier } = this._kit(B, r);
    const D = this._kit(BD, r);
    const T = (x, z) => this.terrain(x, z), P = (z) => this.prof(z);
    const MARB = 0xcbc7be, MARB2 = 0xb7bcc7, MARBD = 0x9197a5, LAPIS = 0x66749a, CRIMSON = 0x6e1420, GOLD = 0xc2912f, IVORY = 0xc9c0a8, CLOUDC = 0xb4bccd, CLOUDS = 0x98a2ba;
    this.U = skyUniforms(); this.U.uPiv.value.set(AX, AZ); this.U.uLandY.value = LAND_Y;

    this._ground(mats);

    // ---- props of this place ----
    // A billow. Near the way it is round enough to stand beside and solid to the camera (camOK); further off it is
    // coarser. They are batched in bands along the way, so what is behind you is not drawn.
    const PUFF = [1, 2, 3].map((d) => new THREE.IcosahedronGeometry(1, d)); this.billows = [];
    const puff = (x, y, z, s, k = BC) => {
      const a = s * (0.95 + r() * 0.5), h = s * (0.5 + r() * 0.2), b = s * (0.95 + r() * 0.4), sd = k === BC ? this.walkSd(x, z) : 0;
      const det = sd < 10 ? (s > 1.8 ? 2 : s > 0.8 ? 1 : 0) : sd < 24 ? (s > 2.4 ? 1 : 0) : s > 3.4 ? 1 : 0;
      k.add(k === BC ? 'puff' + clamp(Math.floor((16 - z) / 38), 0, 4) : 'puff', PUFF[det], M4(x, y, z, r() * 6, a, h, b), r() < 0.3 ? CLOUDS : CLOUDC, 0);
      if (k === BC && Math.max(a, b) > 0.9 && sd < 8 + Math.max(a, b)) this.billows.push({ x, y, z, r: Math.max(a, b), h });
    };
    const heap = (x, z, s, n = 3, y = null, k = BC) => { // a few billows piled together
      y ??= T(x, z);
      for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i ? s * (0.5 + r() * 0.5) : 0, q = i ? s * (0.5 + r() * 0.35) : s; puff(x + Math.cos(a) * d, y + q * 0.1 + (i ? r() * s * 0.25 : 0), z + Math.sin(a) * d, q, k); }
    };
    const bud = (k, x, y, z, s) => k.add('gilt', new THREE.OctahedronGeometry(s, 0), M4(x, y + s * 1.25, z, r() * 3, 1, 1.25, 1), GOLD, 0.05);
    const post = (x, z, h, y = null, w = 0.17) => { // a slender post of marble with a gilt bud on it
      y ??= T(x, z); box('stone', MARB, x, y - 0.3, z, w, h + 0.3, w); box('gilt', GOLD, x, y + h, z, w * 1.5, 0.05, w * 1.5); bud(B, x, y + h + 0.05, z, w * 0.62);
    };
    const stambha = (x, z, h, y = T(x, z)) => { // a lamp pillar, and the lamp a stone that holds its own light
      box('stone', MARB2, x, y - 0.3, z, 0.46, 0.62, 0.46); cyl('stone', MARB, x, y + 0.3, z, 0.1, 0.16, h, 8); cyl('gilt', GOLD, x, y + h + 0.3, z, 0.22, 0.1, 0.1, 8);
      B.add('glow', new THREE.OctahedronGeometry(0.13, 1), M4(x, y + h + 0.56, z, r() * 3, 1, 1.3, 1), 0xffe6b8, 0);
      circle(x, z, 0.28, y + h + 0.6);
    };
    const urn = (x, z, s = 1, y = T(x, z)) => { // a water jar of marble and gold
      y -= 0.05;
      cyl('stone', MARB2, x, y, z, 0.17 * s, 0.24 * s, 0.2 * s, 8); B.add('gilt', new THREE.SphereGeometry(0.27 * s, 8, 6), M4(x, y + 0.42 * s, z, r() * 3, 1, 0.92, 1), GOLD, 0.06); cyl('gilt', GOLD, x, y + 0.62 * s, z, 0.17 * s, 0.09 * s, 0.12 * s, 8);
      circle(x, z, 0.3, y + 0.8 * s);
    };
    const slab = (k, x, y, z, w, d, ry = 0, col = MARB) => k.add('stone', UB, M4(x, y - 0.6, z, ry, w, 1.2, d), col, 0.05); // a paving stone, top at y
    // a flight of steps up the ramp of PROF between z0 and z1 (z falling), centred on the way, wider than it
    const flight = (z0, z1, half, k = B, x0 = null) => {
      const n = Math.round((z0 - z1) / 0.5);
      for (let i = 0; i < n; i++) {
        const zc = z0 - (i + 0.5) * 0.5, y = P(zc), x = x0 ?? this.cx(zc);
        k.add('stone', UB, M4(x, y - 0.9, zc, 0, half * 2 + 1.4, 1.8, 0.5), i % 2 ? MARB : MARB2, 0.04);
        k.add('gilt', UB, M4(x, y - 0.014, zc + 0.24, 0, half * 2 + 1.3, 0.04, 0.045), GOLD, 0.05); // a thread of gold along each nosing, proud of the tread
      }
    };
    // the king's banners: tall poles with long crimson cloths, torn by the wind. They are his, not the city's.
    this.banners = [];
    const bannerTex = this._bannerTexture();
    const banner = (x, z, h = 5.2, ry = 0, len = 2.6, y = null, k = B) => {
      y ??= T(x, z) - 0.2;
      k.add('bark', new THREE.CylinderGeometry(0.045, 0.06, h, 5), M4(x, y + h / 2, z), 0x2a221c);
      k.add('metal', new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4), M4(x, y + h - 0.15, z, ry, 1, 1, 1, 0, Math.PI / 2), 0x6a5a3a);
      k.add('metal', new THREE.ConeGeometry(0.06, 0.32, 5), M4(x, y + h + 0.15, z), 0xb8893a);
      circle(x, z, 0.16, y + h);
      const g = new THREE.PlaneGeometry(0.8, len, 2, 8); g.translate(0, -len / 2, 0);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bannerTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, flatShading: true }));
      m.position.set(x, y + h - 0.18, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
      this.banners.push({ m, base: g.attributes.position.array.slice(), len, ph: x * 0.7 + z * 0.3 });
    };

    // ================= A. The landing in the cloud =================
    dhuni(FIRES.cloud[0], null, FIRES.cloud[1], 'cloud', 'Homa in the Cloud');
    for (const [x, z, s] of [[-5.9, 7.6, 1.5], [-6.9, 3.2, 1.2], [6.2, 10.1, 1.3], [-3.8, 11.6, 1.7], [3.3, 12.0, 1.4]]) heap(x, z, s);
    for (const [x, z, h] of [[5.4, 1.2, 1.5], [5.9, 5.6, 2.0], [4.8, -0.8, 1.2]]) { post(x, z, h, null, 0.22); circle(x, z, 0.32, T(x, z) + h); } // marker posts where the landing ends in air
    banner(-4.6, 0.6, 4.6, 0.5, 2.2);

    // ================= B. The stair =================
    flight(1.5, -10, 1.9); flight(-15.5, -28, 1.9); flight(-33, -44, 1.9);
    for (const [cx0, cz, rr] of [[-2, -12.8, 3.3], [1.5, -30.5, 3.1]]) { // the landings: flat slabs, and a lotus of gold let into the middle
      const y = P(cz);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = cx0 + i * 1.45, z = cz + j * 1.45; if (Math.hypot(x - cx0, z - cz) > rr + 0.6) continue; slab(B, x, y + (r() - 0.5) * 0.008, z, 1.43, 1.43, 0, (i + j) % 2 ? MARB : MARB2); }
      B.add('gilt', new THREE.RingGeometry(0.72, 0.8, 24), M4(cx0, y + 0.012, cz, 0, 1, 1, 1, -Math.PI / 2), GOLD, 0.05);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; B.add('gilt', new THREE.CircleGeometry(0.2, 3), M4(cx0 + Math.sin(a) * 0.46, y + 0.012, cz + Math.cos(a) * 0.46, a, 1, 1, 1.5, -Math.PI / 2), GOLD, 0.05); }
    }
    // the hermit's niche: an alcove in the cloud with a lamp and a seat of marble, and the bead left there
    {
      const x = -8.9, z = -12.3, y = P(z);
      box('stone', MARBD, x - 1.3, y, z, 0.5, 2.6, 2.6); box('stone', MARB, x - 0.2, y + 2.3, z, 3.0, 0.4, 3.0); box('gilt', GOLD, x - 0.2, y + 2.7, z, 3.1, 0.06, 3.1);
      box('stone', MARB2, x - 0.9, y, z + 0.9, 0.7, 0.42, 0.6); circle(x - 0.9, z + 0.9, 0.42, y + 0.5);
      this._diya(x - 0.8, y + 0.47, z + 0.85, true);
      B.add('cloth', new THREE.PlaneGeometry(0.9, 0.6), M4(x - 1.03, y + 1.3, z - 0.3, Math.PI / 2), 0x9a5a22, 0.1);
      this._pickup(x + 0.2, y, z - 0.5, 'bead');
    }
    banner(3.4, -9.5, 5.0, -0.3, 2.4); banner(-0.6, -18.4, 5.0, 0.4, 2.6); banner(4.2, -27.0, 5.4, 0.2, 2.8); banner(3.3, -40.5, 5.6, -0.2, 3.0);

    // ================= C. The causeway =================
    { // out along the spur, a guard who fell where he stood, with what he carried; from its end you look straight down
      const x = 10.6, z = -53.8, y = P(z);
      for (let i = 0; i < 5; i++) B.add('stone', new THREE.TorusGeometry(0.26, 0.022, 4, 8, Math.PI), M4(x - 0.8 + i * 0.16, y - 0.08, z + 0.6, 0.3, 1 - i * 0.07, 1 - i * 0.07, 1, 0.1 * (i - 2), 0), IVORY, 0.1);
      log('bark', 0x2a221c, x - 1.2, y + 0.04, z - 0.4, 0.03, 0.03, 2.6, 4, 1.2, 0.02);
      B.add('cloth', new THREE.PlaneGeometry(0.8, 1.7), M4(x - 0.6, y + 0.04, z - 0.6, 1.1, 1, 1, 1, -Math.PI / 2, 0), CRIMSON, 0.12);
      this._pickup(x + 0.4, y, z + 0.1, 'soma');
      urn(x + 1.5, z - 0.5, 1.3);
    }
    banner(4.6, -59.2, 6.0, 0.6, 3.0); banner(-0.4, -55.6, 5.4, -0.4, 2.6);
    banner(-3.0, -66.4, 5.6, 0.2, 2.6); banner(2.0, -73.5, 5.2, -0.5, 2.2);
    dhuni(FIRES.saddle[0], null, FIRES.saddle[1], 'saddle', 'Homa under the Tree');
    urn(-6.5, -76.4, 1.5); urn(-6.1, -80.9, 1.1); banner(0.9, -81.6, 6.2, 0.3, 3.2);
    this._wishTree(B, BC, r, -8.4, -78.6);
    banner(-1.4, -88.0, 5.2, 0.8, 2.4); banner(3.6, -93.0, 6.0, -0.2, 3.0); banner(-1.6, -96.2, 5.6, 0.4, 2.6);
    flight(-98.5, -102, 1.7, B, 0);

    // ================= D. The hall of the gods, which he keeps as his terrace =================
    {
      const y = 28, z0 = -101.5, z1 = -131;
      box('stone', MARBD, 0, y - 14, (z0 + z1) / 2, 19.6, 14 - 0.13, 29.8, 0, 0, 0, 0.04); // the plinth under it, down into the cloud
      box('gilt', GOLD, 0, y - 0.55, (z0 + z1) / 2, 19.75, 0.12, 29.95);
      for (let i = 0, x = -9; x < 9.4; x += 2, i++) for (let j = 0, z = z0 - 0.1; z > z1 + 0.4; z -= 2, j++) slab(B, x + 0.5, y + (r() - 0.5) * 0.01, z - 0.95, 1.97, 1.95, 0, Math.abs(x + 0.5) < 1.2 ? LAPIS : (i + j) % 2 ? MARB : MARB2);
      // the colonnade: two rows, whole, a beam of marble along each and gold on the beam. No roof: the hall is open to the stars.
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 6; i++) { const x = sx * 6.6, z = -105 - i * 4.1; pillar(x, y, z, 5.6, MARB, 1.05); box('gilt', GOLD, x, y + 5.42, z, 0.98, 0.07, 0.98); }
        box('stone', MARB2, sx * 6.6, y + 5.52, -115.25, 0.9, 0.5, 22.4); box('gilt', GOLD, sx * 6.6, y + 6.02, -115.25, 1.0, 0.08, 22.5);
      }
      // Indra's seat at the head of the hall, empty: the king who took it does not sit
      { const x = -6.2, z = -128.6; box('stone', MARB2, x, y, z, 3.0, 0.5, 2.2); box('gilt', GOLD, x, y + 0.5, z - 0.5, 1.6, 0.6, 1.0); box('gilt', GOLD, x, y + 1.1, z - 0.95, 1.6, 1.7, 0.25); for (const sx of [-1, 1]) { box('gilt', GOLD, x + sx * 0.7, y + 1.1, z - 0.45, 0.22, 0.45, 1.0); bud(B, x + sx * 0.7, y + 2.8, z - 0.95, 0.13); } wall(x - 1.5, x + 1.5, z - 1.1, z + 1.1, y + 2.7); }
      for (const [x, z, h, len] of [[8.6, -104, 7, 3.6], [8.6, -116, 7.4, 3.8], [8.6, -128, 7, 3.6], [-8.8, -110, 7.2, 3.6], [-8.8, -122, 7.2, 3.6]]) banner(x, z, h, Math.PI / 2, len, y);
      brazier(-3.6, y, -102.6, true, { intensity: 22, dist: 15 }); brazier(3.6, y, -102.6, true, { intensity: 22, dist: 15 });
      dhuni(FIRES.terrace[0], y, FIRES.terrace[1], 'terrace', 'Homa in the Hall of the Gods');
      // the balustrade over the open side: you can lean on it and see the land
      for (let z = z0 - 0.6; z > z1; z -= 1.15) box('stone', MARB, 9.85, y - 0.1, z, 0.2, 0.92, 0.2);
      box('stone', MARB2, 9.85, y + 0.82, (z0 + z1) / 2, 0.34, 0.1, z0 - z1 - 0.4); box('gilt', GOLD, 9.85, y + 0.92, (z0 + z1) / 2, 0.2, 0.035, z0 - z1 - 0.4);
      wall(9.6, 10.1, z1, z0, y + 1);
    }
    flight(-131, -137, 2.5, B, 0);
    for (const sx of [-1, 1]) { box('stone', MARB2, sx * 3.1, 26, -134.3, 1.1, 5.6, 6.8); box('gilt', GOLD, sx * 3.1, 31.6, -134.3, 1.25, 0.14, 6.9); wall(sx * 2.55, sx * 3.7, -137.8, -130.8, 32); }

    // ================= E. The court (the disc: it does not move) =================
    this._disc(BD, D, r, mats, puff);

    // ================= F. The edge of the way =================
    // Wherever the paving stops, something stands: on the open side a low balustrade of marble posts and a rail of
    // gold, with a lamp pillar or a water jar here and there; where a rail is missing, cloud has come up over the
    // edge. On the side where the cloud towers, the wall of cloud itself.
    const edgeAt = (x, z, dir, st) => {
      const skip = () => { st.px = null; };
      if (this.circles.some((c) => c.r > 0.25 && Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) return skip();
      if (Math.hypot(x - AX, z - AZ) < AR13.r + 2.2) return skip();                 // the court has its own rim
      if (z < -101 && z > -131.5 && Math.abs(x) > 8.5) { if (x < 0) { const s = 0.7 + r() * 0.5; heap(x - 0.9, z, s, 2, 28 - s * 0.3); } return skip(); } // the hall: balustrade built above; cloud banked low along the west
      if (z < -129 && z > -140 && Math.abs(x) < 4) return skip();                   // the last stair has its walls
      const y = Math.max(T(x, z), P(z)), q = r(), cx = this.cx(z), drop = z < -44.5 || x > cx || z > 9;
      const gx = this.walkSd(x + 0.2, z) - this.walkSd(x - 0.2, z), gz = this.walkSd(x, z + 0.2) - this.walkSd(x, z - 0.2), gl = Math.hypot(gx, gz) || 1, ox = gx / gl, oz = gz / gl; // outward
      if (!drop) return skip();                                                    // the cloud towers here: nothing more is wanted, and a billow at the foot of it would stand between the camera and you
      if (q < 0.1) { heap(x + ox * 0.5, z + oz * 0.5, 0.42 + r() * 0.2, 2, y - 0.05); return skip(); } // a gap, and cloud in it
      if (q < 0.2 && z < -44) stambha(x, z, 1.5 + r() * 0.9, y);
      else if (q < 0.25) urn(x, z, 0.9 + r() * 0.3, y);
      else post(x, z, 0.74, y);
      if (st.px != null && Math.hypot(x - st.px, z - st.pz) < 1.7) { // the rail from the last post to this one
        const dx = x - st.px, dz = z - st.pz, dy = y - st.py, len = Math.hypot(dx, dz, dy);
        B.add('gilt', UB, M4((x + st.px) / 2, (y + st.py) / 2 + 0.6, (z + st.pz) / 2, Math.atan2(dx, dz), 0.045, 0.045, len, -Math.atan2(dy, Math.hypot(dx, dz))), GOLD, 0.05);
      }
      st.px = x; st.py = y; st.pz = z;
    };
    for (const line of this._outline(-30, 30, -170, 16, 0.42)) {
      let acc = 0, next = r() * 0.5; const st = { px: null };
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az), st); next += 0.95 + r() * 0.3; }
        acc += seg;
      }
    }
    // billows on the banks and the towers of cloud, thinning out downward; and a few adrift beside the way
    for (let i = 0, n = 0; i < 4000 && n < 120; i++) {
      const x = -46 + r() * 92, z = -175 + r() * 190, sd = this.walkSd(x, z); if (sd < 2.6 || sd > 26) continue;
      const y = T(x, z); if (y < CLOUD - 4 || fbm(x * 0.06 + 20, z * 0.06, 2) < 0.47) continue;
      const s = 1.3 + r() * (sd > 7 ? 2.8 : 1.0); if (sd < s * 1.5 + 1.2) continue;
      heap(x, z, s, 2 + Math.floor(r() * 2), y + s * 0.18); n++;
    }
    for (let i = 0, n = 0; i < 600 && n < 40; i++) {
      const x = -60 + r() * 120, z = -190 + r() * 215, sd = this.walkSd(x, z); if (sd < 15 || sd > 55) continue;
      heap(x, z, 1.8 + r() * 3.2, 3 + Math.floor(r() * 2), this.prof(z) - 4 - r() * 16); n++;
    }

    this._sky(renderer);
    this.cloud = cloudSea(this.U, CLOUD, { sdf: this._sdf, box: this._sdfBox }); scene.add(this.cloud);
    this.deck = cloudDeck(this.U, HIGH, true, 0.4); scene.add(this.deck); // a deck high over the court, seen only once the court has risen through it
    this.towers = farTowers(this.U, CLOUD); scene.add(this.towers);
    this.partBoxes = B.boxes.concat(BD.boxes, this._BP.boxes);
    this.meshes = B.build(scene, mats); for (const m of Object.values(BC.build(scene, mats))) m.castShadow = false; // the bank under them casts; a billow's own shadow is not missed
    this._decals();

    // everything built so far, except the disc and the sky, hangs in the world group that can sink and turn
    this.pivot = new THREE.Group(); this.pivot.position.set(AX, 0, AZ); this.inner = new THREE.Group(); this.inner.position.set(-AX, 0, -AZ); this.pivot.add(this.inner);
    for (const o of scene.children.slice()) if (!before.has(o) && o !== this.sky && o !== this.discG && o !== this.veil && o !== this.arenaDecal) this.inner.add(o);
    scene.add(this.pivot);
    this.discMeshes = BD.build(this.discG, mats);
    this.parapetG = new THREE.Group(); this.discG.add(this.parapetG); this._BP.build(this.parapetG, mats);
    this._lights();
  }

  // The tree at the middle fire: silver bark, and blossom that holds a little light of its own. (Nandana, Indra's
  // garden, had trees that gave what was asked of them. This is one, and nobody is asking.)
  _wishTree(B, BC, r, x, z) {
    const y = this.terrain(x, z) - 0.4, BARK = 0xcfc9bb, limb = [];
    B.add('bark', new THREE.CylinderGeometry(0.2, 0.36, 2.6, 7), M4(x, y + 1.3, z, 0, 1, 1, 1, 0.05, -0.06), BARK, 0.08);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + r() * 0.5, len = 1.7 + r() * 0.9, tilt = 0.75 + r() * 0.35, ex = x + Math.sin(a) * Math.sin(tilt) * len, ez = z + Math.cos(a) * Math.sin(tilt) * len, ey = y + 2.4 + Math.cos(tilt) * len;
      B.add('bark', new THREE.CylinderGeometry(0.05, 0.13, len, 5), M4((x + ex) / 2, (y + 2.4 + ey) / 2, (z + ez) / 2, a, 1, 1, 1, tilt, 0), BARK, 0.08);
      limb.push([ex, ey, ez]);
    }
    limb.push([x, y + 4.3, z]);
    const BL = new THREE.IcosahedronGeometry(1, 1);
    for (const [ex, ey, ez] of limb) for (let k = 0; k < 3; k++) {
      const s = 0.55 + r() * 0.5; B.add('bloom', BL, M4(ex + (r() - 0.5) * 0.9, ey + (r() - 0.3) * 0.6, ez + (r() - 0.5) * 0.9, r() * 6, s, s * 0.7, s), r() < 0.5 ? 0xfff0d2 : 0xffdcc8, 0.05);
    }
    this.circles.push({ x, z, r: 0.4, top: y + 6 });
    this.tree = new V3(x, y + 3.8, z);
    this.treeLight = this.fx.addLight({ pos: new V3(x, y + 3.4, z), color: 0xffe2b0, intensity: 9, dist: 13, on: true, prio: 0.6 });
  }

  // the round court at the top: rings of marble, a parapet, the braziers, and under it all a root of cloud that is
  // hidden in the bank until the bank falls away from it
  _disc(BD, D, r, mats, puff) {
    const scene = this.scene; this.discG = new THREE.Group(); scene.add(this.discG);
    const ST = 0xcbc7be, STD = 0x9ba0ad, STL = 0xb7bcc7, GOLD = 0xc2912f, LAPIS = 0x66749a;
    BD.add('stone', new THREE.CylinderGeometry(AR13.r + 0.8, AR13.r + 0.4, 2.4, 48), M4(AX, AY - 0.025 - 1.2, AZ), STD, 0.05); // its top shows as the joints between the paving stones
    BD.add('gilt', new THREE.CylinderGeometry(AR13.r + 0.84, AR13.r + 0.84, 0.16, 48, 1, true), M4(AX, AY - 0.3, AZ), GOLD, 0.05);
    BD.add('stone', new THREE.CylinderGeometry(1.9, 1.9, 0.14, 24), M4(AX, AY - 0.06, AZ), LAPIS, 0.05);
    BD.add('gilt', new THREE.RingGeometry(1.86, 2.0, 32), M4(AX, AY + 0.014, AZ, 0, 1, 1, 1, -Math.PI / 2), GOLD, 0.05);
    for (let i = 0; i < 8; i++) {
      const r0 = 1.9 + i * 1.55, r1 = r0 + 1.55, rm = (r0 + r1) / 2, n = Math.max(10, Math.round(6.283 * rm / 1.7)), off = r() * 6.283;
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * 6.283, w = 6.283 * rm / n * 0.975;
        BD.add('stone', new THREE.BoxGeometry(w, 0.14, 1.52), M4(AX + Math.sin(a) * rm, AY - 0.07 + (r() - 0.5) * 0.008, AZ + Math.cos(a) * rm, a), i === 4 ? (k % 2 ? LAPIS : ST) : (i + k) % 2 ? ST : STL, 0.05);
      }
    }
    // the parapet: open toward the stair. Its upper courses are a mesh of their own: when the court tears loose
    // they go over the edge, and the stumps are what is left round the rim.
    const R = AR13.r + 0.5, BP = this._BP = new Batch();
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * 6.283, x = AX + Math.sin(a) * R, z = AZ + Math.cos(a) * R;
      if (Math.cos(a) > 0.97) continue;
      if (k % 8 === 4) continue; // the braziers stand here
      const h = 0.72, col = k % 2 ? ST : STL;
      BD.add('stone', new THREE.BoxGeometry(1.28, 0.26, 0.5), M4(x, AY + 0.08, z, a), col, 0.05);
      BP.add('stone', new THREE.BoxGeometry(1.24, h - 0.26, 0.42), M4(x, AY + 0.21 + (h - 0.26) / 2, z, a), col, 0.05);
      BP.add('gilt', new THREE.BoxGeometry(1.3, 0.05, 0.5), M4(x, AY + 0.21 + h - 0.26 + 0.025, z, a), GOLD, 0.05);
    }
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) {
      const a = ((i * 8 + 4) / 64) * 6.283, x = AX + Math.sin(a) * R, z = AZ + Math.cos(a) * R;
      const f = D.brazier(x, AY, z, false, { intensity: 40, dist: 24, collide: false, color: 0xff8a40, prio: 1.6 }); f.disc = true; this.arenaFires.push(f);
    }
    // the gate: two posts at the head of the stair and the beam across them
    for (const sx of [-1, 1]) { D.box('stone', STL, sx * 3.25, AY - 0.6, -138.3, 0.95, 5.2, 0.95); D.box('gilt', GOLD, sx * 3.25, AY + 4.6, -138.3, 1.2, 0.3, 1.2); D.circle(sx * 3.25, -138.3, 0.6, AY + 4.6); }
    D.box('stone', ST, 0, AY + 4.9, -138.3, 7.9, 0.5, 0.8); D.box('gilt', GOLD, 0, AY + 5.4, -138.3, 8.2, 0.09, 0.95);
    // the root: a great cone of cloud under the court, narrowing far down
    {
      const g = new THREE.CylinderGeometry(AR13.r + 0.5, 0.6, 30, 24, 8, false), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = (15 - y) / 30;
        const n = fbm(Math.cos(a) * 1.6 + 4, Math.sin(a) * 1.6 + y * 0.1, 3) - 0.5, s = 1 + n * 0.5 * Math.min(1, k * 3);
        if (y > 14.9) continue;
        p.setXYZ(i, x * s, y + n * 2 * k, z * s);
      }
      g.computeVertexNormals(); BD.add('cloud', g, M4(AX, AY - 1.4 - 15, AZ), 0xa9b2c6, 0);
      for (let i = 0; i < 30; i++) { const a = r() * 6.283, d = 5 + r() * 9, y = AY - 3 - r() * 13, s = 1.6 + r() * 2.6, q = 1 - (AY - y) / 34; puff(AX + Math.sin(a) * d * q, y, AZ + Math.cos(a) * d * q, s, BD); }
    }
  }

  _bannerTexture() {
    const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), rr = rng(31);
    g.fillStyle = '#6a1420'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#4a0c16'; for (let i = 0; i < 40; i++) g.fillRect(rr() * W, rr() * H, 1 + rr() * 2, 4 + rr() * 30);
    g.fillStyle = '#b8893a'; g.fillRect(0, 0, W, 6); g.fillRect(3, 0, 3, H * 0.8); g.fillRect(W - 6, 0, 3, H * 0.8);
    g.beginPath(); g.arc(W / 2, 54, 17, 0, 7); g.fill(); g.fillStyle = '#6a1420'; g.beginPath(); g.arc(W / 2, 54, 11, 0, 7); g.fill();
    g.fillStyle = '#b8893a'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.fillRect(W / 2 + Math.cos(a) * 21 - 1.5, 54 + Math.sin(a) * 21 - 1.5, 3, 3); }
    // torn: the lower end ragged, holes worn through
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, H - 30 - rr() * 70 - (x > W * 0.4 && x < W * 0.7 ? 40 : 0)); g.lineTo(W, H); g.closePath(); g.fill();
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(6 + rr() * (W - 12), 90 + rr() * 110, 2 + rr() * 5, 3 + rr() * 9, rr() * 3, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // The ground. A deck of marble over everything you can walk on, cut exactly along the edge of the way (marching
  // squares on the distance to it), with a band of gold down its side; and under and beside it the bank of cloud
  // the city rides on, one smooth skin over terrain(). The same distances, as a texture, tell the layer of cloud
  // below where the banks stand (sky.js).
  _ground(mats) {
    const scene = this.scene, h = 0.5, x0 = -18, x1 = 18, z0 = -170, z1 = 14, nx = Math.round((x1 - x0) / h), nz = Math.round((z1 - z0) / h);
    const V = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) V[j * (nx + 1) + i] = this.walkSd(x0 + i * h, z0 + j * h) - RIM;
    const pos = [], col = [], uv = [], side = [], gold = [];
    const cA = new THREE.Color(0xcbc7be), cB = new THREE.Color(0xb7bcc7), cE = new THREE.Color(0x959baa), tmp = new THREE.Color();
    const top = (p) => { // a point of the deck's top; colour: a paler band along the edge, the body faintly clouded
      const y = this.prof(p[1]) - this.sinkAt(p[0], p[1]), sd = p[2] + RIM, n = fbm(p[0] * 0.3, p[1] * 0.3, 2);
      tmp.copy(cA).lerp(cB, smooth(sat((n - 0.4) / 0.3))).lerp(cE, smooth(sat((sd + 0.34) / 0.2)) * 0.8);
      pos.push(p[0], y, p[1]); col.push(tmp.r, tmp.g, tmp.b); uv.push(p[0] * 0.25, p[1] * 0.25);
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [x0 + a * h, z0 + b * h, V[b * (nx + 1) + a]]);
      if (c.every((q) => q[2] > 0)) continue;
      const poly = [], cross = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4];
        if (a[2] <= 0) poly.push(a);
        if ((a[2] <= 0) !== (b[2] <= 0)) { const t = a[2] / (a[2] - b[2]), q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0]; poly.push(q); cross.push(q); }
      }
      for (let m = 1; m < poly.length - 1; m++) { top(poly[0]); top(poly[m + 1]); top(poly[m]); }
      for (let m = 0; m + 1 < cross.length; m += 2) { // the side of the deck under this stretch of its edge
        const a = cross[m], b = cross[m + 1], ya = this.prof(a[1]) - this.sinkAt(a[0], a[1]), yb = this.prof(b[1]) - this.sinkAt(b[0], b[1]);
        gold.push(a[0], ya, a[1], b[0], yb, b[1], b[0], yb - 0.12, b[1], a[0], ya, a[1], b[0], yb - 0.12, b[1], a[0], ya - 0.12, a[1]);
        side.push(a[0], ya - 0.12, a[1], b[0], yb - 0.12, b[1], b[0], yb - 0.7, b[1], a[0], ya - 0.12, a[1], b[0], yb - 0.7, b[1], a[0], ya - 0.7, a[1]);
      }
    }
    const mesh = (p, mat, c = null, u = null) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const n = p.length / 3, cc = c || new Array(n * 3).fill(0), uu = u || new Array(n * 2).fill(0);
      if (!c) for (let i = 0; i < n; i++) { cc[i * 3] = tmp.r; cc[i * 3 + 1] = tmp.g; cc[i * 3 + 2] = tmp.b; }
      if (!u) for (let i = 0; i < n; i++) { uu[i * 2] = (p[i * 3] + p[i * 3 + 2]) * 0.25; uu[i * 2 + 1] = p[i * 3 + 1] * 0.25; }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; scene.add(m); return m;
    };
    this.groundMesh = mesh(pos, mats.stone, col, uv);
    const two = (m) => { const c = m.clone(); c.side = THREE.DoubleSide; return c; };
    tmp.set(0xa6abb7); mesh(side, two(mats.stone)); tmp.set(0xc2912f); mesh(gold, two(mats.gilt));

    // ---- the bank of cloud ----
    const hc = 0.8, bx0 = -72, bx1 = 72, bz0 = -208, bz1 = 42, mx = Math.round((bx1 - bx0) / hc), mz = Math.round((bz1 - bz0) / hc), FLOOR = CLOUD - 15;
    const N = (mx + 1) * (mz + 1), bp = new Float32Array(N * 3), bc = new Float32Array(N * 3), bu = new Float32Array(N * 2), keep = new Uint8Array(N), idx = [];
    const lit = new THREE.Color(0xbac1d1), shade = new THREE.Color(0x76829f);
    for (let j = 0; j <= mz; j++) for (let i = 0; i <= mx; i++) {
      const k = j * (mx + 1) + i, x = bx0 + i * hc, z = bz0 + j * hc, sd = this.walkSd(x, z), y = sd <= RIM + 0.03 ? this.prof(z) - this.sinkAt(x, z) - 0.62 : this.terrain(x, z);
      bp[k * 3] = x; bp[k * 3 + 1] = Math.max(y, FLOOR); bp[k * 3 + 2] = z; keep[k] = y > FLOOR + 0.05 && sd > RIM - 1.2 ? 1 : 0;
      const n = fbm(x * 0.21 + 5, z * 0.21 - 3, 3), deep = smooth(sat((y - FLOOR) / 15));
      tmp.copy(shade).lerp(lit, sat(0.25 + n * 0.9) * (0.45 + 0.55 * deep));
      bc[k * 3] = tmp.r; bc[k * 3 + 1] = tmp.g; bc[k * 3 + 2] = tmp.b; bu[k * 2] = x * 0.06; bu[k * 2 + 1] = z * 0.06;
    }
    for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) {
      const a = j * (mx + 1) + i, b = a + 1, c = a + mx + 2, d = a + mx + 1;
      if (!(keep[a] || keep[b] || keep[c] || keep[d])) continue;
      idx.push(a, d, c, a, c, b);
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(bu, 2));
    bg.setIndex(idx); bg.computeVertexNormals();
    const bank = new THREE.Mesh(bg, mats.cloud); bank.receiveShadow = true; bank.castShadow = true; scene.add(bank); this.bank = bank;

    // for the layer of cloud below, a metre to a texel: distance from the way (red, out to 50 m), and whether a
    // bank stands there (green), so the layer is whole round the foot of every bank and its hem is never seen
    const S = 1, sx0 = -96, sx1 = 96, sz0 = -232, sz1 = 64, W = (sx1 - sx0) / S, Hh = (sz1 - sz0) / S, data = new Uint8Array(W * Hh * 4);
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const x = sx0 + (i + 0.5) * S, z = sz0 + (j + 0.5) * S, k = (j * W + i) * 4;
      data[k] = Math.round(sat(this.walkSd(x, z) / 50) * 255); data[k + 1] = Math.round(sat((this.terrain(x, z) - (CLOUD - 7)) / 5) * 255); data[k + 3] = 255;
    }
    const t = new THREE.DataTexture(data, W, Hh, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this._sdf = t; this._sdfBox = [sx0, sz0, sx1, sz1];
  }

  // What the city is made of: marble in place of the stock stone (so every stock prop here is marble), gold that
  // holds a little light, lamp stones and blossom that hold more, and cloud.
  _cityMats() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), rr = rng(9);
    const hc = document.createElement('canvas'); hc.width = hc.height = S; const hg = hc.getContext('2d'), himg = hg.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, w = fbm(x * 0.012, y * 0.012, 3) * 6, vein = Math.abs(fbm(x * 0.02 + w, y * 0.02 - w, 4) - 0.5), n = fbm(x * 0.05 + 9, y * 0.05, 3);
      const joint = (x % 256 < 2 || y % 256 < 2) ? 0.8 : 1, v = (218 + n * 30 + rr() * 6) * (vein < 0.012 ? 0.84 : vein < 0.03 ? 0.94 : 1) * joint;
      img.data[i] = v; img.data[i + 1] = v * 0.995; img.data[i + 2] = v * 1.01; img.data[i + 3] = 255;
      const hv = (0.75 + n * 0.25) * 255 * (joint < 1 ? 0.6 : 1) * (vein < 0.012 ? 0.9 : 1); himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = hv; himg.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const nrmOf = (himg, k) => {
      const H = (x, y) => himg.data[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255, nc = document.createElement('canvas'); nc.width = nc.height = S;
      const ng = nc.getContext('2d'), nimg = ng.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255; nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nimg.data[i + 3] = 255; }
      ng.putImageData(nimg, 0, 0); const t = new THREE.CanvasTexture(nc); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    };
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const stone = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrmOf(himg, 2), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.62, flatShading: true });
    // cloud: billows in the normal map, and a rim of light where it turns away from the eye
    const cimg = hg.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, u = x / S * 6.2832, v = y / S * 6.2832, n = fbm(Math.cos(u) * 1.4 + Math.sin(v) * 0.9 + 5, Math.sin(u) * 1.4 + Math.cos(v) * 0.9 + 2, 4); cimg.data[i] = cimg.data[i + 1] = cimg.data[i + 2] = n * 255; cimg.data[i + 3] = 255; }
    const cloud = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: nrmOf(cimg, 5), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1, metalness: 0 });
    this.rimU = { value: new THREE.Color(0.2, 0.25, 0.4) };
    cloud.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = this.rimU;
      sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.2) * diffuseColor.rgb;\n#include <opaque_fragment>');
    };
    const puff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); puff.onBeforeCompile = cloud.onBeforeCompile;
    return {
      stone, cloud, puff, puff0: puff, puff1: puff, puff2: puff, puff3: puff, puff4: puff,
      gilt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.75, flatShading: true, emissive: 0x5a3a0c, emissiveIntensity: 0.3 }),
      glow: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true, emissive: 0xffd9a0, emissiveIntensity: 2.2 }),
      bloom: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xffe0c0, emissiveIntensity: 0.42 }),
    };
  }

  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(AX, AY + 0.09, AZ, 26, 0xb86a34); this.arenaDecal.material.opacity = 0.06;
    this.veil = this._mist(0, AY + 2.4, -138.3, 5.6, 5.0);
  }
  _mist(x, y, z, w, h) { // a curtain of cloud blowing across the gate
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 0.75 }, uNear: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uA,uNear; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vUv*vec2(3.0,4.0); float v=n(p+vec2(-uT*0.6,uT*0.05))*0.5+n(p*2.3+vec2(-uT*0.9,0.0))*0.3+n(p*5.0-vec2(uT*1.3,0.0))*0.2;
          float edge=smoothstep(0.0,0.14,vUv.x)*(1.0-smoothstep(0.86,1.0,vUv.x))*(1.0-smoothstep(0.7,1.0,vUv.y))*smoothstep(0.0,0.1,vUv.y);
          gl_FragColor=vec4(mix(vec3(0.12,0.13,0.2),vec3(0.42,0.43,0.54),v*v), (0.15+v*0.6)*edge*uA*uNear); }`,
    }));
    veil.position.set(x, y, z); veil.renderOrder = 5; this.scene.add(veil); return veil;
  }

  _sky(renderer) {
    const S = buildSky(this.U); this.sky = S.sky; this.skyMat = S.mat; this.stars = S.stars; this.moonS = S.moon; this.sunS = S.sun;
    this.scene.add(this.sky);
    this._env(renderer, 0.35, 0);
    this.renderer = renderer;
  }
  _env(renderer, dawn, day) { // image-based light from the sky alone; made again once when the sun is up
    try {
      const keep = [this.U.uDawn.value, this.U.uDay.value]; this.U.uDawn.value = dawn; this.U.uDay.value = day;
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), this.skyMat));
      const pm = new THREE.PMREMGenerator(renderer);
      if (this.scene.environment) this.scene.environment.dispose();
      this.scene.environment = pm.fromScene(es, 0.04).texture; pm.dispose();
      this.U.uDawn.value = keep[0]; this.U.uDay.value = keep[1];
    } catch (e) { console.warn('env map failed', e); }
    this.scene.environmentIntensity = day > 0.5 ? 0.4 : 1.6;
  }
  _lights() {
    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight(0x4a5cab, 0x1c1824, 2.2); sc.add(this.hemi);
    const moon = this.moon = new THREE.DirectionalLight(0x9ab4ff, 5.6);
    moon.castShadow = true; moon.shadow.mapSize.set(this.q.shadow, this.q.shadow);
    const c = moon.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 180;
    moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06;
    sc.add(moon); sc.add(moon.target);
    sc.fog = new THREE.FogExp2(0x0c1020, 0.02);
    this.lightDir = MOON13.clone(); this._fog = new THREE.Color(); this._c1 = new THREE.Color(); this._c2 = new THREE.Color();
    this.zones = []; this._zf = null;
  }

  // ---------------- the story's controls (driven by the pack's hooks) ----------------
  startRise() { if (this.riseOn || this.sunOn) return; this.riseOn = true; this.riseT = 0; }
  resetStory() {
    if (this.sunOn) return; this.riseOn = false; this.rise = 0; this.spin = 0; this.riseT = 0; this.burst = 0; this._applyRise();
    this.parapetG.position.set(0, 0, 0); this.parapetG.visible = true; this.fallV = null;
  }
  startSunrise() { this.sunOn = true; this.riseOn = false; this.sunT = 0; this.rise0 = this.rise; this.spin0 = this.spin; }
  _applyRise() { this.pivot.position.y = -this.drop(); this.pivot.rotation.y = this.spin; }
  drop() { return DROP * this.rise; }
  story(dt) {
    const was = this.rise;
    if (this.riseOn) {
      this.riseT += dt;
      if (this.fallV == null && this.riseT > 1.4) this.fallV = 0; // torn loose: the parapet goes over the edge
      this.rise = smooth(sat((this.riseT - 1.4) / 13));
      this.spin += dt * (0.012 + 0.07 * Math.sin(Math.PI * Math.min(1, this.rise)) + 0.025 * this.rise);
    } else if (this.sunOn) {
      this.sunT += dt; const e = smooth(sat((this.sunT - 2.5) / 9));
      this.rise = this.rise0 * (1 - e); this.spin = this.spin0 * (1 - e);
      this.day = smooth(sat((this.sunT - 1.0) / 8)); this.sunK = smooth(sat((this.sunT - 0.5) / 11));
      if (!this.envDay && this.day > 0.6) { this.envDay = true; this._env(this.renderer, 1, 1); }
    }
    this.riseV = (this.rise - was) * DROP / Math.max(dt, 1e-4);
    this._applyRise();
    const through = Math.abs(this.drop() - (HIGH - AY - 2)); // passing up through the high deck
    this.burst = this.rise > 0.01 && this.rise < 0.99 ? smooth(sat(1 - through / 10)) * (this.sunOn ? 0.25 : 1) : 0; // going down again at sunrise, only a wisp
    if (this.fallV != null && this.parapetG.visible) {
      this.fallV += dt * 14; this.parapetG.position.y -= this.fallV * dt;
      if (this.parapetG.position.y < -40) this.parapetG.visible = false;
    }
  }
  dawnAt(z) { return lerp(0.12, 0.8, smooth(sat((-z - 18) / 132))); }

  // ---------------- per frame ----------------
  update(dt, focus, camera) {
    this.time += dt; const t = this.time, fx = this.fx, risen = this.rise > 0.004;
    for (const f of this.fires) {
      if (!f.on || (risen && !f.disc)) continue;
      if (f.pos.distanceToSquared(focus) > 55 * 55 || f.noParticles) continue;
      fx.fire(f.pos, f.s, dt, f.rate);
      if (f.smoke && Math.random() < dt * 4) fx.smoke({ x: f.pos.x, y: f.pos.y + 1.2 * f.s, z: f.pos.z }, 0.8 * f.s, 0.08, 0.2);
    }
    for (const f of this.fires) if (!f.disc) f.light.on = f.on && !risen;
    if (this.treeLight) this.treeLight.on = !risen;
    if (this.diyas && !risen) for (const d of this.diyas) {
      if (!d.lit || d.pos.distanceToSquared(focus) > 40 * 40) continue;
      if (Math.random() < dt * 14) fx.add.spawn({ x: d.pos.x, y: d.pos.y + 0.04, z: d.pos.z, vy: 0.22, life: 0.3, s0: 0.2, s1: 0.07, r: 1.6, g: 0.85, b: 0.3, a: 0.9 });
    }
    for (const s of this.shrines) {
      const tgt = s.lit ? 0.36 + Math.sin(t * 1.3) * 0.07 : 0.035;
      s.decal.material.opacity += (tgt - s.decal.material.opacity) * Math.min(1, dt * 2); s.decal.rotation.z = t * 0.03;
      if (!risen && !s.lit && Math.random() < dt * 1.2 && s.pos.distanceToSquared(focus) < 900) fx.add.spawn({ x: s.pos.x + (Math.random() - 0.5) * 0.5, y: s.pos.y + 0.6, z: s.pos.z + (Math.random() - 0.5) * 0.5, vy: 0.5, life: 1.6, s0: 0.07, s1: 0.02, r: 1.2, g: 0.4, b: 0.1 });
    }
    if (!risen) this._pickupGlints(dt, focus);
    const gust = 0.7 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.21 + 1);
    if (this.flags) for (const f of this.flags) {
      const a = f.m.geometry.attributes.position.array, b = f.base;
      for (let i = 0; i < a.length; i += 3) { const u = b[i] / f.w; a[i + 2] = Math.sin(t * 4.6 + u * 6 + f.ph) * 0.18 * u * gust + Math.sin(t * 7.1 + u * 11) * 0.05 * u; a[i + 1] = b[i + 1] - u * u * 0.06 + Math.sin(t * 3.1 + u * 4 + f.ph) * 0.05 * u; }
      f.m.geometry.attributes.position.needsUpdate = true; f.m.geometry.computeVertexNormals();
    }
    for (const f of this.banners) { // long cloths streaming and snapping in the wind off the cloud
      if (f.m.parent && f.m.getWorldPosition(this._v ||= new V3()).distanceToSquared(focus) > 70 * 70) continue;
      const a = f.m.geometry.attributes.position.array, b = f.base;
      for (let i = 0; i < a.length; i += 3) { const v = -b[i + 1] / f.len, w = Math.sin(t * 3.4 + v * 5 + f.ph) * 0.32 * v + Math.sin(t * 6.7 + v * 9 + b[i] * 3) * 0.08 * v; a[i + 2] = w + v * v * 0.9 * gust; a[i] = b[i] + Math.sin(t * 2.3 + v * 3 + f.ph) * 0.1 * v; a[i + 1] = b[i + 1] + v * v * 0.35 * gust; }
      f.m.geometry.attributes.position.needsUpdate = true;
    }
    this._ambient(dt, focus, this.zone(focus.z), fx);

    // ---- the air: in the cloud, above it, toward dawn; daylight at the end; thin high air while the summit rises ----
    const U = this.U, day = this.day, rise = this.rise;
    const cloudK = smooth(sat((CLOUD + 2.8 - focus.y) / 5.5)) * (1 - rise);
    const dz = this.dawnK = this.dawnK + (this.dawnAt(focus.z) - this.dawnK) * Math.min(1, dt * 0.8);
    U.uDawn.value = Math.max(dz, rise * 0.85); U.uDay.value = day; U.uT.value = t; U.uCam.value.copy(camera.position);
    U.uSun.value.copy(SUN0).lerp(SUN1, this.sunK).normalize();
    U.uLandY.value = LAND_Y - this.drop(); U.uSpin.value = this.spin;
    this.lightDir.copy(MOON13).lerp(U.uSun.value.clone().setY(Math.max(0.12, U.uSun.value.y)), day).normalize();
    const fog = this._fog.setRGB(0.045 + dz * 0.07, 0.05 + dz * 0.03, 0.11 + dz * 0.03);
    fog.lerp(this._c1.setRGB(0.085, 0.095, 0.14), cloudK).lerp(this._c2.setRGB(0.78, 0.6, 0.46), day);
    if (this.burst) fog.lerp(this._c2.setRGB(0.28, 0.3, 0.38), this.burst * 0.85);
    this.scene.fog.color.copy(fog); U.uMist.value = cloudK * 0.94; U.uMistCol.value.copy(fog);
    this.scene.fog.density = lerp(lerp(0.0062, 0.075, cloudK) * (1 - 0.65 * rise), 0.0018, day) + (this.burst || 0) * 0.05;
    this.hemi.intensity = lerp(lerp(2.3 + dz * 0.5, 1.7, cloudK), 1.5, day);
    if (fx.bloom) fx.bloom.threshold = lerp(0.86, 1.05, day);
    this.hemi.color.setRGB(0.29 + dz * 0.12, 0.36, 0.67).lerp(this._c1.setRGB(0.55, 0.65, 0.92), day);
    this.hemi.groundColor.setRGB(0.11, 0.094, 0.14).lerp(this._c1.setRGB(0.5, 0.36, 0.26), day);
    this.rimU.value.setRGB(0.16 + dz * 0.2, 0.2 + dz * 0.06, 0.34).lerp(this._c1.setRGB(0.5, 0.36, 0.22), day);
    this.moon.intensity = lerp(lerp(5.6, 3.4, cloudK), 6.0, day);
    this.moon.color.setRGB(0.6, 0.7, 1.0).lerp(this._c1.setRGB(1.0, 0.62 + 0.24 * this.sunK, 0.36 + 0.3 * this.sunK), day);
    const vol = lerp(lerp(0.008, 0.032, cloudK), 0.0025, smooth(sat(day * 2.5)));
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.target.position.set(sx, sy, sz); this.moon.position.set(sx + this.lightDir.x * 90, sy + this.lightDir.y * 90, sz + this.lightDir.z * 90);
    this.sky.position.copy(camera.position);
    U.uMoon.value.copy(MOON13); this.moonS.material.opacity = (1 - day) * (1 - cloudK);
    this.sunS.position.copy(U.uSun.value).multiplyScalar(430); this.sunS.material.opacity = smooth(sat((this.sunK - 0.05) / 0.3)); this.sunS.material.color.setRGB(1.6, 0.55 + 0.45 * this.sunK, 0.25 + 0.4 * this.sunK);
    if (this.stars) { this.starSpin = (this.starSpin || 0) + dt * (0.002 + Math.abs(this.riseV || 0) * 0.0025 + rise * 0.01); this.stars.rotation.set(0.35, this.spin + this.starSpin, 0.2 * rise); }
    // the haze in the light: a low sun ahead would fill it with glare, so by day it carries only a little of the light
    const vl = this._volL ||= { color: new THREE.Color(), intensity: 1, shadow: this.moon.shadow };
    vl.color.copy(this.moon.color); vl.intensity = this.moon.intensity * lerp(1, 0.15, smooth(sat(day * 2.5)));
    fx.setMoon(vl, this.lightDir, vol, focus.y);
    if (this.veil) { const vu = this.veil.material.uniforms; vu.uT.value = t; vu.uNear.value = smooth(sat((camera.position.distanceTo(this.veil.position) - 2) / 6)); }
    if (this.arenaDecal) this.arenaDecal.rotation.z = -t * 0.02;
    // the decks are only drawn from above: below one, skip it rather than shade a screenful of nothing
    const cy = camera.position.y - this.pivot.position.y;
    for (const d of this.cloud.children) d.visible = cy > d.position.y + 0.3;
    this.deck.visible = cy > this.deck.position.y + 0.3;
  }

  _ambient(dt, focus, zn, fx) {
    const R = Math.random, y = focus.y, rise = this.rise;
    if (y < CLOUD + 6 && rise < 0.01 && R() < dt * 14) { // mist moving through and over the stair
      const x = focus.x + (R() - 0.5) * 30, z = focus.z + (R() - 0.5) * 30, top = Math.min(CLOUD + 1.5, y + 4);
      fx.alpha.spawn({ x, y: Math.max(this.terrain(x, z), top - 6) + R() * 6, z, vx: 0.9 + R() * 0.6, vy: (R() - 0.5) * 0.15, vz: (R() - 0.5) * 0.4, life: 7, s0: 3, s1: 6.5, r: 0.28, g: 0.3, b: 0.38, a: 0.06 });
    }
    if (zn >= 1 && zn < 3 && rise < 0.01 && R() < dt * 5) { // motes of light adrift over the causeway and the hall
      fx.add.spawn({ x: focus.x + (R() - 0.5) * 26, y: focus.y + R() * 5, z: focus.z + (R() - 0.5) * 26, vx: 0.5 + R() * 0.5, vy: 0.12 + R() * 0.2, vz: (R() - 0.5) * 0.3, life: 5, s0: 0.035, s1: 0.02, r: 1.3, g: 1.0, b: 0.55, a: 0.7 });
    }
    if (this.tree && rise < 0.01 && R() < dt * 9 && this.tree.distanceToSquared(focus) < 45 * 45) { // blossom coming down from the tree on the wind
      fx.alpha.spawn({ x: this.tree.x + (R() - 0.5) * 3.4, y: this.tree.y + (R() - 0.4) * 1.2, z: this.tree.z + (R() - 0.5) * 3.4, vx: 0.9 + R() * 0.8, vy: -0.35 - R() * 0.3, vz: (R() - 0.5) * 0.5, life: 6, s0: 0.06, s1: 0.05, r: 1.0, g: 0.9, b: 0.82, a: 0.9, drag: 0.4 });
    }
    if (zn >= 1 && rise < 0.01 && R() < dt * 2.2) { // wisps lifting off the cloud below the ridge
      const a = R() * 6.28, d = 8 + R() * 20, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      if (this.walkSd(x, z) > 4) fx.alpha.spawn({ x, y: CLOUD + R() * 3, z, vx: 1.2, vy: 0.4 + R() * 0.3, vz: (R() - 0.5) * 0.3, life: 9, s0: 4, s1: 9, r: 0.32, g: 0.34, b: 0.44, a: 0.05 });
    }
    if (rise > 0.01 && rise < 0.999 || Math.abs(this.riseV || 0) > 1) { // rising: cloud and grit stream down past the rim
      const v = Math.min(40, Math.abs(this.riseV || 0)), sg = Math.sign(this.riseV || 1), n = dt * (4 + v * 2.2);
      for (let k = 0; k < 6; k++) if (R() < n) {
        const a = R() * 6.283, d = AR13.r + 2 + R() * 30, x = AX + Math.sin(a) * d, z = AZ + Math.cos(a) * d, big = R() < 0.4;
        fx.alpha.spawn({ x, y: AY - 10 + R() * 34 + sg * 10, z, vx: (R() - 0.5) * 0.8, vy: -(v + 3) * (0.8 + R() * 0.5) * sg, vz: (R() - 0.5) * 0.8, life: 2.2, s0: big ? 7 + R() * 6 : 1.5 + R() * 2, s1: big ? 12 + R() * 8 : 4 + R() * 3, r: 0.42, g: 0.44, b: 0.56, a: (big ? 0.07 : 0.1) + Math.min(0.1, v * 0.004) });
      }
      if (R() < dt * v * 0.6) { const a = R() * 6.283, d = AR13.r + R() * 1.5; fx.alpha.spawn({ x: AX + Math.sin(a) * d, y: AY - 0.5, z: AZ + Math.cos(a) * d, vx: Math.sin(a) * 0.6, vy: -4 - R() * 6, vz: Math.cos(a) * 0.6, life: 1.6, s0: 0.25, s1: 0.18, r: 0.22, g: 0.21, b: 0.24, a: 0.8, grav: 6 }); } // grit off the broken rim
    }
    if (this.burst > 0.05) for (let k = 0; k < 4; k++) if (R() < dt * 40 * this.burst) { // through the cloud
      const a = R() * 6.283, d = 2 + R() * 18;
      fx.alpha.spawn({ x: focus.x + Math.sin(a) * d, y: focus.y - 2 + R() * 9, z: focus.z + Math.cos(a) * d, vx: (R() - 0.5), vy: -18 - R() * 10, vz: (R() - 0.5), life: 1.4, s0: 3 + R() * 3, s1: 7 + R() * 4, r: 0.45, g: 0.47, b: 0.58, a: 0.12 });
    }
    if (zn === 3 && R() < dt * 4) { // embers off the braziers carried across the disc
      const a = R() * 6.28, d = R() * 13;
      fx.add.spawn({ x: AX + Math.cos(a) * d, y: AY + 0.3 + R() * 3, z: AZ + Math.sin(a) * d, vx: 1.2 + R(), vy: 0.3 + R() * 0.5, vz: (R() - 0.5) * 0.6, life: 2.5, s0: 0.05, s1: 0.02, r: 1.5, g: 0.6, b: 0.2, a: 0.8 });
    }
  }
}
