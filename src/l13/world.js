// Level 13, the Summit: a stair out of the cloud → the knife ridge → the king's terrace → the round terrace at the top.
// Same rules as the other levels: 2D walkable shapes minus obstacles, plus a height function. Here the ground falls
// away on both sides of the way for most of the climb, into a sea of cloud: every edge is a drop lined with rock.
// It is night, and the east (ahead, toward -z) lightens as you climb. When the king falls the sun comes up.
//
// The last duel leaves the ground: the summit seems to tear loose and rise. Nothing under the fight moves. The world
// around the disc (everything but the arena) hangs in one group, and that group sinks and turns.
import * as THREE from 'three';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp } from '../util.js';
import { skyUniforms, buildSky, cloudSea, cloudDeck, farPeaks, MOON13, SUN0, SUN1 } from './sky.js';

const V3 = THREE.Vector3;
export const AR13 = { x: 0, z: -152, r: 13.5, y: 31.5 };
export const CLOUD = 7.5; // the top of the cloud you start inside
const AX = AR13.x, AZ = AR13.z, AY = AR13.y;
const DROP = 84, HIGH = AY + 56; // how far the world sinks under the rising summit; the cloud deck it rises through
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
  terrain(x, z) {
    const P = this.prof(z), sd = this.walkSd(x, z), sink = this.paveSd(x, z) < 0.45 ? 0.35 : 0;
    if (sd <= 0) return P - sink;
    const out = smooth(sat(sd / 3.2)), s = smooth(sat((x - this.cx(z)) / 8 + 0.5));
    const k = lerp(along(KL, z), along(KR, z), s), H = along(HL, z) * (x < this.cx(z) ? 1 : 1.1);
    const n = fbm(x * 0.07 + 3.3, z * 0.07 - 1.2, 4), n2 = noise2(x * 0.45, z * 0.45) - 0.5;
    const wd = 0.5 * H + 1, wall = H * smooth(sat(sd / wd)) - Math.max(0, sd - wd - 3) * 1.5 + (n - 0.5) * (3 + sd * 0.25);
    const drop = sd * 1.2 + sd * sd * 0.05 + (n - 0.5) * (2 + sd * 0.2);
    const y = P + out * (k > 0 ? k * wall + (1 - k) * -drop * 0.6 : k * drop) + n2 * 0.3 * out - sink;
    return Math.max(y, -42);
  }
  height(x, z) { return this.walkSd(x, z) <= 0 ? this.prof(z) : this.terrain(x, z); }
  ground(x, z) { return this.height(x, z); }
  zone(z) { return z > -45 ? 0 : z > -100 ? 1 : z > -138.8 ? 2 : 3; }
  wet() { return false; }
  surface() { return 1; }
  ambience() { return 3; }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, before = new Set(scene.children), r = rng(20261313);
    const B = new Batch(), BD = new Batch(); // the world, and the disc at the top that does not move
    const mats = this._mats(); mats.rock = this._rockMat();
    const { UB, box, cyl, blob, C, circle, wall, pillar, brokenPillar, addFire, log, dhuni, brazier } = this._kit(B, r);
    const D = this._kit(BD, r);
    const T = (x, z) => this.terrain(x, z), P = (z) => this.prof(z);
    const ROCK = 0x595b62, ROCKD = 0x3c3e45, ROCKL = 0x777a82, LICHEN = 0x6d6a4e, CRIMSON = 0x6e1420, GOLD = 0xb8893a, IVORY = 0xc9c0a8;
    this.U = skyUniforms();

    this._terrainMesh(mats, r);

    // ---- props of this place ----
    const rockAt = (x, z, s, col = null, y = null, k = B) => { y ??= T(x, z); k.add('rock', new THREE.IcosahedronGeometry(s, 0), M4(x, y + s * 0.2, z, r() * 6, 1 + r() * 0.4, 0.55 + r() * 0.35, 0.85 + r() * 0.3), col ?? (r() < 0.5 ? ROCK : ROCKD), 0.16, 0.6); };
    const tooth = (x, z, h, w = 0.4, lean = 0) => { // a standing blade of rock along the ridge
      const y = T(x, z) - 0.3; B.add('rock', new THREE.IcosahedronGeometry(1, 0), M4(x, y + (h + 0.3) * 0.42, z, r() * 6, w * 1.3, (h + 0.3) * 0.62, w * (0.6 + r() * 0.4), lean * (r() - 0.5), lean * (r() - 0.5)), r() < 0.5 ? ROCK : ROCKD, 0.14, 0.6);
      circle(x, z, w * 0.7, y + h);
    };
    const cairn = (x, z, n = 4) => { let y = T(x, z); for (let i = 0; i < n; i++) { const s = 0.26 - i * 0.04; B.add('rock', new THREE.IcosahedronGeometry(s, 0), M4(x + (r() - 0.5) * 0.06, y + s * 0.55, z + (r() - 0.5) * 0.06, r() * 6, 1.25, 0.6, 1.1), i % 2 ? ROCKL : ROCK, 0.1, 0.6); y += s * 1.05; } circle(x, z, 0.3, y); };
    const slab = (k, x, y, z, w, d, ry = 0, col = ROCKL) => k.add('stone', UB, M4(x, y - 0.6, z, ry, w, 1.2, d), col, 0.08); // a paving stone, top at y
    // a flight of steps up the ramp of PROF between z0 and z1 (z falling), centred on the way, wider than it
    const flight = (z0, z1, half, k = B, x0 = null) => {
      const n = Math.round((z0 - z1) / 0.5);
      for (let i = 0; i < n; i++) {
        const zc = z0 - (i + 0.5) * 0.5, y = P(zc), x = x0 ?? this.cx(zc);
        k.add('stone', UB, M4(x, y - 0.9, zc, 0, half * 2 + 1.4, 1.8, 0.5), i % 2 ? ROCKL : 0x6c6e75, 0.06);
        k.add('stone', UB, M4(x, y - 0.03, zc + 0.22, 0, half * 2 + 1.3, 0.06, 0.08), ROCKD, 0.05); // the worn nosing
      }
    };
    // the king's banners: tall poles with long crimson cloths, torn by the wind
    this.banners = [];
    const bannerTex = this._bannerTexture();
    const banner = (x, z, h = 5.2, ry = 0, len = 2.6, y = null, k = B) => {
      y ??= T(x, z) - 0.2;
      k.add('bark', new THREE.CylinderGeometry(0.045, 0.06, h, 5), M4(x, y + h / 2, z), 0x2a221c);
      k.add('metal', new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4), M4(x, y + h - 0.15, z, ry, 1, 1, 1, 0, Math.PI / 2), 0x6a5a3a);
      k.add('metal', new THREE.ConeGeometry(0.06, 0.32, 5), M4(x, y + h + 0.15, z), GOLD);
      circle(x, z, 0.16, y + h);
      const g = new THREE.PlaneGeometry(0.8, len, 2, 8); g.translate(0, -len / 2, 0);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bannerTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, flatShading: true }));
      m.position.set(x, y + h - 0.18, z); m.rotation.y = ry; m.castShadow = true; scene.add(m);
      this.banners.push({ m, base: g.attributes.position.array.slice(), len, ph: x * 0.7 + z * 0.3 });
    };

    // ================= A. The ledge in the cloud =================
    dhuni(FIRES.cloud[0], null, FIRES.cloud[1], 'cloud', 'Homa in the Cloud');
    for (const [x, z, s] of [[-5.4, 7.2, 1.2], [-6.2, 3.4, 0.9], [5.6, 9.6, 1.0], [-3.6, 10.6, 1.4], [3.1, 11.2, 1.1]]) rockAt(x, z, s);
    for (const [x, z, h] of [[5.4, 1.2, 1.6], [5.9, 5.6, 2.2], [4.8, -0.8, 1.2]]) { const y = T(x, z); box('stone', ROCKD, x, y - 0.4, z, 0.5, h + 0.4, 0.22, r() * 3, (r() - 0.5) * 0.1, (r() - 0.5) * 0.1); circle(x, z, 0.32, y + h); } // old marker stones at the drop
    banner(-4.6, 0.6, 4.6, 0.5, 2.2);

    // ================= B. The stair =================
    flight(1.5, -10, 1.9); flight(-15.5, -28, 1.9); flight(-33, -44, 1.9);
    for (const [cx0, cz, rr] of [[-2, -12.8, 3.3], [1.5, -30.5, 3.1]]) { // the landings: flat slabs
      const y = P(cz);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = cx0 + i * 1.45 + (r() - 0.5) * 0.2, z = cz + j * 1.45 + (r() - 0.5) * 0.2; if (Math.hypot(x - cx0, z - cz) > rr + 0.6) continue; slab(B, x, y + (r() - 0.5) * 0.02, z, 1.4, 1.4, (r() - 0.5) * 0.12, r() < 0.5 ? ROCKL : 0x6c6e75); }
    }
    // the hermit's niche: a cut in the cliff with a lamp and a seat of stone, and the bead left there
    {
      const x = -8.9, z = -12.3, y = P(z);
      box('stone', ROCKD, x - 1.3, y, z, 0.5, 2.6, 2.6); box('stone', ROCK, x - 0.2, y + 2.3, z, 3.0, 0.5, 3.0, 0.1);
      box('stone', ROCKL, x - 0.9, y, z + 0.9, 0.7, 0.42, 0.6); circle(x - 0.9, z + 0.9, 0.42, y + 0.5);
      this._diya(x - 0.8, y + 0.47, z + 0.85, true);
      B.add('cloth', new THREE.PlaneGeometry(0.9, 0.6), M4(x - 1.03, y + 1.3, z - 0.3, Math.PI / 2), 0x9a5a22, 0.1);
      this._pickup(x + 0.2, y, z - 0.5, 'bead');
    }
    banner(3.4, -9.5, 5.0, -0.3, 2.4); banner(-0.6, -18.4, 5.0, 0.4, 2.6); banner(4.2, -27.0, 5.4, 0.2, 2.8); banner(3.3, -40.5, 5.6, -0.2, 3.0);

    // ================= C. The knife ridge =================
    { // the banner knoll and, out along the spur, a guard who fell where he stood, with what he carried
      const x = 10.6, z = -53.8, y = P(z);
      for (let i = 0; i < 5; i++) B.add('stone', new THREE.TorusGeometry(0.26, 0.022, 4, 8, Math.PI), M4(x - 0.8 + i * 0.16, y - 0.08, z + 0.6, 0.3, 1 - i * 0.07, 1 - i * 0.07, 1, 0.1 * (i - 2), 0), IVORY, 0.1);
      log('bark', 0x2a221c, x - 1.2, y + 0.04, z - 0.4, 0.03, 0.03, 2.6, 4, 1.2, 0.02);
      B.add('cloth', new THREE.PlaneGeometry(0.8, 1.7), M4(x - 0.6, y + 0.04, z - 0.6, 1.1, 1, 1, 1, -Math.PI / 2, 0), CRIMSON, 0.12);
      this._pickup(x + 0.4, y, z + 0.1, 'soma');
      cairn(x + 1.6, z - 0.4, 5);
    }
    banner(4.6, -59.2, 6.0, 0.6, 3.0); banner(-0.4, -55.6, 5.4, -0.4, 2.6);
    banner(-3.0, -66.4, 5.6, 0.2, 2.6); banner(2.0, -73.5, 5.2, -0.5, 2.2);
    dhuni(FIRES.saddle[0], null, FIRES.saddle[1], 'saddle', 'Homa of the Saddle');
    cairn(-6.6, -76.6, 6); cairn(-6.1, -80.8, 4); banner(0.9, -81.6, 6.2, 0.3, 3.2);
    banner(-1.4, -88.0, 5.2, 0.8, 2.4); banner(3.6, -93.0, 6.0, -0.2, 3.0); banner(-1.6, -96.2, 5.6, 0.4, 2.6);
    flight(-98.5, -102, 1.7, B, 0);

    // ================= D. The king's terrace =================
    {
      const y = 28, z0 = -101.5, z1 = -131;
      box('stone', 0x4c4e55, 0, y - 14, (z0 + z1) / 2, 19.6, 14 - 0.13, 29.8, 0, 0, 0, 0.05); // the built shelf under it, down the cliff
      for (let x = -9; x < 9.4; x += 2) for (let z = z0 - 0.1; z > z1 + 0.4; z -= 2) slab(B, x + 0.5 + (r() - 0.5) * 0.08, y + (r() - 0.5) * 0.025, z - 0.95, 1.96, 1.94, 0, r() < 0.12 ? ROCKD : r() < 0.5 ? 0x7a7469 : 0x6e695f);
      // the colonnade: two rows, most broken, drums where they fell
      const whole = (sx, i) => (sx < 0 && i <= 1) || (sx > 0 && (i === 3 || i === 4));
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
        const x = sx * 6.6, z = -105 - i * 4.1;
        if (whole(sx, i)) pillar(x, y, z, 5.6, 0x8a847a, 1.05);
        else { brokenPillar(x, y, z, 0.8 + r() * 2.6, 0x8a847a); if (r() < 0.6) { const a = r() * 6.28, d = 1.4 + r() * 0.6; log('stone', 0x7e786e, x + Math.cos(a) * d * -sx * 0.4 - sx * 0.6, y + 0.3, z + Math.sin(a) * d, 0.3, 0.3, 0.8, 8, a); } }
      }
      box('stone', 0x7e786e, -6.6, y + 5.5, -107.05, 0.9, 0.55, 5.2); box('stone', 0x7e786e, 6.6, y + 5.5, -119.35, 0.9, 0.55, 5.2); // lintels still standing
      // his empty seat, at the head of the terrace
      { const x = -6.2, z = -128.6; box('stone', 0x6a645a, x, y, z, 3.0, 0.5, 2.2); box('stone', 0x8a847a, x, y + 0.5, z - 0.5, 1.6, 0.6, 1.0); box('stone', 0x8a847a, x, y + 1.1, z - 0.95, 1.6, 1.6, 0.25); for (const sx of [-1, 1]) box('stone', 0x8a847a, x + sx * 0.7, y + 1.1, z - 0.45, 0.22, 0.45, 1.0); wall(x - 1.5, x + 1.5, z - 1.1, z + 1.1, y + 2.7); }
      for (const [x, z, h, len] of [[8.6, -104, 7, 3.6], [8.6, -116, 7.4, 3.8], [8.6, -128, 7, 3.6], [-8.8, -110, 7.2, 3.6], [-8.8, -122, 7.2, 3.6]]) banner(x, z, h, Math.PI / 2, len, y);
      brazier(-3.6, y, -102.6, true, { intensity: 22, dist: 15 }); brazier(3.6, y, -102.6, true, { intensity: 22, dist: 15 });
      dhuni(FIRES.terrace[0], y, FIRES.terrace[1], 'terrace', "Homa of the King's Terrace");
      // the parapet on the drop side, broken, and the rock bank on the other
      for (let z = z0 - 0.6; z > z1; z -= 1.15) { if (r() < 0.16) continue; const h = 0.6 + r() * 0.4; box('stone', r() < 0.5 ? 0x7a7469 : 0x6a645a, 9.85, y - 0.1, z, 0.5, h + 0.1, 1.05, (r() - 0.5) * 0.06); }
      wall(9.6, 10.1, z1, z0, y + 1);
    }
    flight(-131, -137, 2.5, B, 0);
    for (const sx of [-1, 1]) { box('stone', 0x6a645a, sx * 3.1, 26, -134.3, 1.1, 5.6, 6.8); box('stone', 0x7a7469, sx * 3.1, 31.6, -134.3, 1.25, 0.2, 6.9); wall(sx * 2.55, sx * 3.7, -137.8, -130.8, 32); }

    // ================= E. The summit (the disc: it does not move) =================
    this._disc(BD, D, r, mats);

    // ================= F. The edge of the way =================
    // Wherever the walkable ground stops, something stands: a parapet of rough stones along the stair, blades of rock
    // and cairns along the ridge, and on the cliff side the foot of the cliff itself.
    const edgeAt = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.25 && Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) return;
      if (Math.hypot(x - AX, z - AZ) < AR13.r + 2.2) return;                       // the disc has its own rim
      if (z < -101 && z > -131.5 && Math.abs(x) > 8.5) { if (x < 0) rockAt(x - 0.3, z, 0.5 + r() * 0.5); return; } // terrace: parapet built above; a bank of rock on the west
      if (z < -129 && z > -140 && Math.abs(x) < 4) return;                         // the last stair has its walls
      const y = T(x, z), q = r(), cx = this.cx(z), drop = z < -44.5 || x > cx || z > 9;
      if (z > -44.5 && z < 2 && x > cx) { const h = 0.45 + r() * 0.4; box('stone', r() < 0.5 ? ROCK : 0x6c6e75, x, y - 0.25, z, 0.55 + r() * 0.2, h + 0.25, 0.9 + r() * 0.3, dir + Math.PI / 2 + (r() - 0.5) * 0.2); return; } // the stair's parapet
      if (!drop) { rockAt(x, z, x < -4 && z < -9 && z > -16 ? 0.22 + r() * 0.2 : 0.45 + r() * 0.6); return; }
      if (q < 0.16 && z < -44) { tooth(x, z, 0.9 + r() * 1.3, 0.3 + r() * 0.2, 0.3); return; }
      if (q < 0.22) { cairn(x, z, 3 + Math.floor(r() * 3)); return; }
      rockAt(x, z, 0.3 + r() * 0.42, r() < 0.15 ? LICHEN : null);
    };
    for (const line of this._outline(-30, 30, -170, 16, 0.42)) {
      let acc = 0, next = r() * 0.5;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg; edgeAt(lerp(ax, bx, u), lerp(az, bz, u), Math.atan2(bx - ax, bz - az)); next += 0.75 + r() * 0.5; }
        acc += seg;
      }
    }
    // loose rock on the slopes and the cliff, thinning out down toward the cloud
    for (let i = 0, n = 0; i < 3000 && n < 520; i++) {
      const x = -46 + r() * 92, z = -175 + r() * 190, sd = this.walkSd(x, z); if (sd < 1.4 || sd > 26) continue;
      const y = T(x, z); if (y < CLOUD - 2) continue;
      const s = 0.3 + r() * (sd > 6 ? 1.6 : 0.8); rockAt(x, z, s, r() < 0.1 ? LICHEN : r() < 0.5 ? ROCKD : ROCK, y - s * 0.25); n++;
    }

    this._sky(renderer);
    this.cloud = cloudSea(this.U, CLOUD); scene.add(this.cloud);
    this.deck = cloudDeck(this.U, HIGH, true, 0.4); scene.add(this.deck); // a deck high over the summit, seen only once the summit has risen through it
    this.peaks = farPeaks(this.U, CLOUD); scene.add(this.peaks);
    const far = new THREE.Mesh(new THREE.CircleGeometry(1600, 24), new THREE.MeshBasicMaterial({ color: 0x0a0d18 })); far.rotation.x = -Math.PI / 2; far.position.set(0, -44, -80); scene.add(far);
    this.partBoxes = B.boxes.concat(BD.boxes, this._BP.boxes);
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass); for (const g of this.grass) g.material.color.setRGB(1.5, 0.95, 0.75); // dry, frost-bitten tufts
    this._decals();

    // everything built so far, except the disc and the sky, hangs in the world group that can sink and turn
    this.pivot = new THREE.Group(); this.pivot.position.set(AX, 0, AZ); this.inner = new THREE.Group(); this.inner.position.set(-AX, 0, -AZ); this.pivot.add(this.inner);
    for (const o of scene.children.slice()) if (!before.has(o) && o !== this.sky && o !== this.discG && o !== this.veil && o !== this.arenaDecal) this.inner.add(o);
    scene.add(this.pivot);
    this.discMeshes = BD.build(this.discG, mats);
    this.parapetG = new THREE.Group(); this.discG.add(this.parapetG); this._BP.build(this.parapetG, mats);
    this._lights();
  }

  // the round terrace at the top: rings of paving, a broken parapet, the braziers, and under it all a root of rock
  // that is hidden in the mountain until the mountain falls away from it
  _disc(BD, D, r, mats) {
    const scene = this.scene; this.discG = new THREE.Group(); scene.add(this.discG);
    const ST = 0x7a7469, STD = 0x5e5950, STL = 0x8f897d;
    BD.add('stone', new THREE.CylinderGeometry(AR13.r + 0.8, AR13.r + 0.4, 2.4, 48), M4(AX, AY - 0.12 - 1.2, AZ), STD, 0.06);
    BD.add('stone', new THREE.CylinderGeometry(1.9, 1.9, 0.14, 24), M4(AX, AY - 0.06, AZ), STL, 0.05);
    for (let i = 0; i < 8; i++) {
      const r0 = 1.9 + i * 1.55, r1 = r0 + 1.55, rm = (r0 + r1) / 2, n = Math.max(10, Math.round(6.283 * rm / 1.7)), off = r() * 6.283;
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * 6.283, w = 6.283 * rm / n * 0.965;
        BD.add('stone', new THREE.BoxGeometry(w, 0.14, 1.5), M4(AX + Math.sin(a) * rm, AY - 0.07 + (r() - 0.5) * 0.018, AZ + Math.cos(a) * rm, a), r() < 0.1 ? STD : i % 2 ? ST : 0x837d72, 0.07);
      }
    }
    // the parapet: open toward the stair, a gap here and there where it has fallen. Its upper courses are a mesh of
    // their own: when the summit tears loose they go over the edge, and the stumps are what is left round the rim.
    const R = AR13.r + 0.5, BP = this._BP = new Batch();
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * 6.283, x = AX + Math.sin(a) * R, z = AZ + Math.cos(a) * R;
      if (Math.cos(a) > 0.97) continue;
      if (k % 8 === 4) continue; // the braziers stand here
      if (r() < 0.2) { if (r() < 0.6) BD.add('stone', new THREE.BoxGeometry(1.25, 0.4, 0.45), M4(x + Math.sin(a) * 0.5, AY + 0.02, z + Math.cos(a) * 0.5, a + 0.4, 1, 1, 1, 0, 0.3), STD, 0.1); continue; }
      const h = 0.5 + r() * 0.28, col = r() < 0.5 ? ST : STD;
      BD.add('stone', new THREE.BoxGeometry(1.28, 0.26, 0.5), M4(x, AY + 0.08, z, a), col, 0.08);
      BP.add('stone', new THREE.BoxGeometry(1.24, h - 0.26, 0.48), M4(x, AY + 0.21 + (h - 0.26) / 2, z, a), col, 0.08);
    }
    this.arenaFires = [];
    for (let i = 0; i < 8; i++) {
      const a = ((i * 8 + 4) / 64) * 6.283, x = AX + Math.sin(a) * R, z = AZ + Math.cos(a) * R;
      const f = D.brazier(x, AY, z, false, { intensity: 40, dist: 24, collide: false, color: 0xff8a40, prio: 1.6 }); f.disc = true; this.arenaFires.push(f);
    }
    // the gate: two posts at the head of the stair and what is left of the arch between them
    for (const sx of [-1, 1]) { D.box('stone', STD, sx * 3.25, AY - 0.6, -138.3, 0.95, 5.2, 0.95); D.box('stone', ST, sx * 3.25, AY + 4.6, -138.3, 1.2, 0.35, 1.2); D.circle(sx * 3.25, -138.3, 0.6, AY + 4.6); }
    D.box('stone', ST, -1.6, AY + 4.95, -138.3, 3.6, 0.5, 0.7, 0, 0, 0.12);
    // the root: a crag of rock under the disc, jagged, narrowing far down
    {
      const g = new THREE.CylinderGeometry(AR13.r + 0.5, 0.6, 30, 18, 6, false), p = g.attributes.position, rr = rng(5);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = (15 - y) / 30;
        const n = fbm(a * 2.2, y * 0.12, 3) - 0.5, s = 1 + n * 0.55 * Math.min(1, k * 3);
        if (y > 14.9) continue;
        p.setXYZ(i, x * s, y + n * 2.5 * k, z * s);
      }
      void rr; BD.add('rock', g, M4(AX, AY - 1.4 - 15, AZ), 0x4a4c53, 0.18, 0.15);
      for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 4 + r() * 9, y = AY - 3 - r() * 12, s = 1.2 + r() * 2.4; BD.add('rock', new THREE.IcosahedronGeometry(s, 0), M4(AX + Math.sin(a) * d * (1 - (AY - y) / 34), y, AZ + Math.cos(a) * d * (1 - (AY - y) / 34), r() * 6, 1, 1.4, 1), r() < 0.5 ? 0x4a4c53 : 0x3c3e45, 0.16); }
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

  _terrainMesh(mats, r) {
    const x0 = -64, x1 = 64, z0 = -200, z1 = 34, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cRock = new THREE.Color(0x4e5058), cDark = new THREE.Color(0x2e3036), cFrost = new THREE.Color(0x7c8496), cPath = new THREE.Color(0x6a655e), cLichen = new THREE.Color(0x5a5638), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3, cy = (pp.getY(i) + pp.getY(i + 1) + pp.getY(i + 2)) / 3;
      const n = fbm(cx * 0.25, cz * 0.25, 3), sd = this.walkSd(cx, cz);
      const ux = pp.getX(i + 1) - pp.getX(i), uy = pp.getY(i + 1) - pp.getY(i), uz = pp.getZ(i + 1) - pp.getZ(i), vx = pp.getX(i + 2) - pp.getX(i), vy = pp.getY(i + 2) - pp.getY(i), vz = pp.getZ(i + 2) - pp.getZ(i);
      const nxv = uy * vz - uz * vy, nyv = uz * vx - ux * vz, nzv = ux * vy - uy * vx, up = Math.abs(nyv) / (Math.hypot(nxv, nyv, nzv) || 1);
      tmp.copy(cRock).lerp(cDark, smooth(sat((0.8 - up) / 0.5)) * 0.8 + (n - 0.5) * 0.3);
      tmp.lerp(cFrost, smooth(sat((up - 0.82) / 0.12)) * smooth(sat((sd - 1.5) / 3)) * (0.35 + n * 0.5));       // frost in the flat hollows off the way
      tmp.lerp(cLichen, smooth(sat((n - 0.62) / 0.1)) * 0.5);
      tmp.lerp(cPath, 1 - smooth(sat((sd + 0.9 + n * 0.6) / 1.2)));                                         // the worn line of the way
      tmp.multiplyScalar(cy < CLOUD ? 0.6 + 0.4 * smooth(sat((cy - CLOUD + 12) / 12)) : 1);
      const v = 0.82 + n * 0.4 + (r() - 0.5) * 0.1;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3 + pp.getY(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.rock); m.receiveShadow = true; m.castShadow = true; this.scene.add(m); this.groundMesh = m;
  }
  _rockMat() { // bare mountain rock: no courses of blocks, only grain, lichen-dark speckle and cracks
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), rr = rng(9);
    const hc = document.createElement('canvas'); hc.width = hc.height = S; const hg = hc.getContext('2d'), himg = hg.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, n = fbm(x * 0.035, y * 0.035, 5), m = fbm(x * 0.16 + 9, y * 0.16, 3), crack = Math.abs(fbm(x * 0.02 + 4, y * 0.05, 4) - 0.5) < 0.01 ? 0.72 : 1;
      const v = (120 + n * 110 + m * 30 + rr() * 14) * crack; img.data[i] = v; img.data[i + 1] = v * 0.99; img.data[i + 2] = v * 1.02; img.data[i + 3] = 255;
      const h = (n * 0.7 + m * 0.3) * 255 * crack; himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h; himg.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); hg.putImageData(himg, 0, 0);
    const H = (x, y) => himg.data[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255, nc = document.createElement('canvas'); nc.width = nc.height = S;
    const ng = nc.getContext('2d'), nimg = ng.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4; nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255; nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nimg.data[i + 3] = 255; }
    ng.putImageData(nimg, 0, 0);
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const nrm = new THREE.CanvasTexture(nc); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.96, flatShading: true });
  }

  _scatterGrass(r, dens, put) { // sparse tufts in the lee of rocks, on the ledge and the ridge; none on paving
    for (let i = 0; i < Math.floor(26000 * dens); i++) {
      const x = -24 + r() * 48, z = -150 + r() * 165, sd = this.walkSd(x, z);
      if (sd > 3 || this.paveSd(x, z) < 0.6) continue;
      const patch = fbm(x * 0.2 + 9, z * 0.2 + 4, 3); if (r() > patch * patch * 1.6) continue;
      if (sd < 0 && r() < 0.6) continue;
      put(x, this.terrain(x, z) - 0.03, z, 0.18 + r() * 0.24, 0.6 + r() * 0.4);
    }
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
    if (this.diyas && !risen) for (const d of this.diyas) {
      if (!d.lit || d.pos.distanceToSquared(focus) > 40 * 40) continue;
      if (Math.random() < dt * 14) fx.add.spawn({ x: d.pos.x, y: d.pos.y + 0.04, z: d.pos.z, vy: 0.22, life: 0.3, s0: 0.2, s1: 0.07, r: 1.6, g: 0.85, b: 0.3, a: 0.9 });
    }
    for (const s of this.shrines) {
      const tgt = s.lit ? 0.36 + Math.sin(t * 1.3) * 0.07 : 0.035;
      s.decal.material.opacity += (tgt - s.decal.material.opacity) * Math.min(1, dt * 2); s.decal.rotation.z = t * 0.03;
      if (!risen && !s.lit && Math.random() < dt * 1.2 && s.pos.distanceToSquared(focus) < 900) fx.add.spawn({ x: s.pos.x + (Math.random() - 0.5) * 0.5, y: s.pos.y + 0.6, z: s.pos.z + (Math.random() - 0.5) * 0.5, vy: 0.5, life: 1.6, s0: 0.07, s1: 0.02, r: 1.2, g: 0.4, b: 0.1 });
    }
    if (!risen) for (const p of this.pickups) {
      if (p.taken || p.pos.distanceToSquared(focus) > 900) continue;
      if (Math.random() < dt * 9) { const a = Math.random() * 6.28; fx.add.spawn({ x: p.pos.x + Math.cos(a) * 0.15, y: p.pos.y + 0.4, z: p.pos.z + Math.sin(a) * 0.15, vy: 0.5 + Math.random() * 0.5, life: 1.1, s0: 0.1, s1: 0.02, r: 1.3, g: 1.2, b: 0.7 }); }
      if (Math.random() < dt * 5) fx.glow({ x: p.pos.x, y: p.pos.y + 0.45, z: p.pos.z }, 0.9, 0.8, 0.7, 0.35, 0.5, 0.35);
    }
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
    this.moon.intensity = lerp(lerp(5.6, 3.4, cloudK), 6.0, day);
    this.moon.color.setRGB(0.6, 0.7, 1.0).lerp(this._c1.setRGB(1.0, 0.62 + 0.24 * this.sunK, 0.36 + 0.3 * this.sunK), day);
    const vol = lerp(lerp(0.008, 0.032, cloudK), 0.0025, smooth(sat(day * 2.5)));
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.target.position.set(sx, sy, sz); this.moon.position.set(sx + this.lightDir.x * 90, sy + this.lightDir.y * 90, sz + this.lightDir.z * 90);
    this.sky.position.copy(camera.position);
    U.uMoon.value.copy(MOON13); this.moonS.material.opacity = (1 - day) * (1 - cloudK);
    this.sunS.position.copy(U.uSun.value).multiplyScalar(430); this.sunS.material.opacity = smooth(sat((this.sunK - 0.05) / 0.3)); this.sunS.material.color.setRGB(1.6, 0.55 + 0.45 * this.sunK, 0.25 + 0.4 * this.sunK);
    if (this.stars) { this.starSpin = (this.starSpin || 0) + dt * (0.002 + Math.abs(this.riseV || 0) * 0.0025 + rise * 0.01); this.stars.rotation.set(0.35, this.spin + this.starSpin, 0.2 * rise); }
    if (this.grassU) { this.grassU.uTime.value = t; this.grassU.uPlayer.value.copy(focus); for (const g of this.grass) g.visible = !risen && g.userData.c.distanceToSquared(camera.position) < 70 * 70; }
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
    if (zn >= 1 && zn < 3 && R() < dt * 7) { // wind off the cloud: grit and frost blown across the ridge
      fx.alpha.spawn({ x: focus.x - 12 + R() * 4, y: focus.y + R() * 4, z: focus.z + (R() - 0.5) * 22, vx: 6 + R() * 4, vy: (R() - 0.3) * 0.6, vz: (R() - 0.5) * 1.2, life: 3, s0: 0.04, s1: 0.04, r: 0.62, g: 0.66, b: 0.76, a: 0.55 });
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
