// Level 12, The Fort: a hill fort on the last ridge of the Ghats, under a storm that never leaves it.
// The saddle → a causeway over a sea of cloud → the bent way under the curtain → the first gate and the gate court
// (an ambush) → the outer ward, a street climbing between walls under two bastions → the inner ward (barracks,
// armoury) → the keep stair → the keep's open court and its empty double throne. Same rules as every level:
// 2D walkable shapes minus obstacles, plus a height function. Everything is black basalt laid dry, in big blocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Level, Batch, M4 } from '../level.js';
import { rng, fbm, noise2, lerp, sat, smooth, clamp, angDiff } from '../util.js';
import { buildSpikes } from './trap.js';

const V3 = THREE.Vector3;
export const ARENA12 = { x: 0, z: -156, r: 13, y: 12.6 };
// the height of the way down the level (z falling): flats where a fire, a court or a fight is, ramps and flights between
const PROF = [[60, 0], [-1, 0], [-23, 1.3], [-27.4, 2.0], [-36, 2.6], [-48, 2.6], [-54.6, 3.2], [-62, 3.2], [-68, 5.6], [-76, 5.6], [-82, 8.0], [-92, 8.0], [-98.4, 8.4], [-124, 8.4], [-132, 12.4], [-138.4, 12.4], [-141.2, 12.6], [-400, 12.6]];
const along = (T, z) => { for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { const u = sat((T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return lerp(T[i - 1][1], T[i][1], u); } return T[T.length - 1][1]; };
export const prof = (z) => along(PROF, z);
const SPUR_Y = prof(-12.4);
const sdR = (x, z, x0, x1, z0, z1) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz); };

// Bastions that matter to more than the look: archers stand on these. A perch is a point inside the tower's footprint,
// a step from the walkable edge, where an archer stands on the top; nobody can walk there.
export const TOWERS = {
  barbE: { x: -4.4, z: -28.9, R: 2.6, top: 6.6 }, barbW: { x: -13.6, z: -28.9, R: 2.6, top: 6.6 },
  t1: { x: 2.4, z: -63, R: 2.8, top: 9.6 }, t2: { x: -8, z: -79, R: 2.8, top: 11.8 },
};
const perchOn = (T, ax, az) => { const dx = ax - T.x, dz = az - T.z, d = Math.hypot(dx, dz); return { x: +(T.x + dx / d * (T.R - 0.42)).toFixed(2), z: +(T.z + dz / d * (T.R - 0.42)).toFixed(2), y: T.top, yaw: Math.atan2(dx, dz) }; };
export const PERCHES = {
  barb: perchOn(TOWERS.barbE, 2, -19),
  court: { x: -8.6, z: -48.36, y: 8.6, yaw: 0 }, // on the wall-walk of the second gate, over the gate court
  t1: perchOn(TOWERS.t1, -3, -58),
  t2: perchOn(TOWERS.t2, -1, -70),
};
const PL = Object.values(PERCHES);

export class Level12 extends Level {
  _init() {
    this.arena = ARENA12; this.roofs = [];
    this.shapes = [
      { t: 'c', x: 0, z: 5, r: 6.2, pad: 2.5 },                         // 0 the saddle
      { t: 'p', pts: [[0, 0], [0, -23.6]], w: 2.4, pad: 2 },             // 1 the causeway
      { t: 'p', pts: [[1.4, -10.6], [7.4, -12.6]], w: 1.15, pad: 1.2 },  // 2 out to the spur
      { t: 'c', x: 8.4, z: -13.0, r: 2.3, pad: 1.2 },                    // 3 the hero stone's spur
      { t: 'r', x0: -11, x1: 1.8, z0: -27.2, z1: -23.2, pad: 0.3 },      // 4 the bent way under the curtain
      { t: 'r', x0: -10.6, x1: -7.4, z0: -37.6, z1: -25.0, pad: 0.2 },   // 5 the first gate (neighbours overlap by more than a body)
      { t: 'r', x0: -16, x1: -2, z0: -48, z1: -36, pad: 0.4 },           // 6 the gate court
      { t: 'r', x0: -17.4, x1: -14.6, z0: -43.6, z1: -40.4, pad: 0 },    // 7 west guardroom door
      { t: 'r', x0: -3.4, x1: -0.6, z0: -44.6, z1: -41.4, pad: 0 },      // 8 east guardroom door
      { t: 'r', x0: -7.6, x1: -4.4, z0: -56.2, z1: -46.6, pad: 0.2 },    // 9 the second gate
      { t: 'r', x0: -7, x1: 1, z0: -92, z1: -54.6, pad: 0.4 },           // 10 the outer ward street
      { t: 'r', x0: -1.6, x1: 1.6, z0: -99.8, z1: -90.4, pad: 0.2 },     // 11 the third gate
      { t: 'r', x0: -13, x1: 13, z0: -124, z1: -98.2, pad: 0.4 },        // 12 the inner ward
      { t: 'r', x0: 11.4, x1: 22, z0: -118, z1: -104, pad: 0.3 },        // 13 the armoury court
      { t: 'r', x0: -4.4, x1: 4.4, z0: -133.2, z1: -122.4, pad: 0.3 },   // 14 the keep stair
      { t: 'r', x0: -7, x1: 7, z0: -138.4, z1: -131.6, pad: 0.4 },       // 15 the landing below the keep
      { t: 'r', x0: -2.2, x1: 2.2, z0: -145, z1: -136.8, pad: 0.2 },     // 16 the keep gate
      { t: 'c', x: ARENA12.x, z: ARENA12.z, r: ARENA12.r, pad: 1.2 },    // 17 the keep's court
    ];
    this.gate = { on: false, x0: -2.6, x1: 2.6, z0: -141.0, z1: -140.4, top: 99, dyn: true };
    // the two portcullises of the gate court: A behind you as you come in, B ahead; the ambush works them (index.js)
    this.portBoxes = { A: { on: false, x0: -10.8, x1: -7.2, z0: -35.6, z1: -35.0, top: 99, dyn: true }, B: { on: true, x0: -7.8, x1: -4.2, z0: -49.2, z1: -48.6, top: 99, dyn: true } };
    this.boxes.push(this.portBoxes.A, this.portBoxes.B);
  }

  // ---------------- height ----------------
  prof(z) { return prof(z); }
  height(x, z) {
    for (const p of PL) if ((x - p.x) ** 2 + (z - p.z) ** 2 < 0.3) return p.y; // an archer's place on a wall top
    if (z < -23.2 && z > -27.6 && x > -10.5) return lerp(1.3, 2.0, sat((1.2 - x) / 9.6)); // the bent way rises west along the wall
    if (x > 2.2 && z < -9.4 && z > -16) return lerp(prof(z), SPUR_Y, smooth(sat((x - 2.2) / 1.6))); // the spur is level
    return prof(z);
  }
  footSd(x, z) { // the ground the fort and its approach stand on; beyond it the ridge falls into the cloud
    return Math.min(sdR(x, z, -21, 5, -50, -21.6), sdR(x, z, -11.5, 6, -98.5, -48), sdR(x, z, -24, 26, -140, -96), sdR(x, z, -20, 20, -182, -136),
      sdR(x, z, -3.6, 3.6, -22, 1) + 0.4, Math.hypot(x, z - 5) - 8.4, Math.hypot(x - 8.4, z + 13) - 3.0);
  }
  terrain(x, z) {
    const base = this.height(x, z), d = Math.min(this.walkSd(x, z) - 0.7, this.footSd(x, z));
    if (d <= 0) return base - 0.02;
    const n = fbm(x * 0.05 + 3.1, z * 0.05 + 1.7, 4), n2 = noise2(x * 0.31, z * 0.31) - 0.5;
    return base - 0.02 - d * (1.0 + n * 1.1) - d * d * 0.045 + n2 * 0.5 * sat(d / 2) + sat(1 - d / 1.5) * 0.15;
  }
  ground(x, z) { return this.walkSd(x, z) < 1.2 ? Math.max(this.height(x, z), this.terrain(x, z)) : this.terrain(x, z); }
  zone(z) { return z > -48 ? 0 : z > -95 ? 1 : z > -141 ? 2 : 3; }
  wet(x, z) { return this.puddles ? this.puddles.some((p) => (x - p[0]) ** 2 + (z - p[1]) ** 2 < p[2] * p[2]) : false; }
  surface(x, z) { return z > -21 && (Math.abs(x) > 2.5 || z > -0.6) ? 0 : 1; }
  ambience(zn) { return [2, 2, 2, 3][zn]; }
  ceil(x, z) { for (const c of this.roofs) if (x > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.3 && z < c.z1 + 0.3) return c.y - 0.3; return 99; }
  camOK(x, y, z) {
    if (y >= this.ceil(x, z) || !super.camOK(x, y, z)) return false;
    // Follow the moving grilles so they cannot come between the camera and a fight.
    for (const k in this.ports) {
      const p = this.ports[k], b = k === 'K' ? this.gate : this.portBoxes[k];
      if (y >= p.cur + p.bottom - 0.15 && y <= p.cur + p.top + 0.15 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return false;
    }
    return true;
  }
  resolve(p, r) { for (const q of PL) if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 0.09) return; super.resolve(p, r); } // an archer on a wall top stays there
  arrowStop(x, y, z) {
    for (const b of this.boxes) if (!(b.dyn && !b.on) && y < b.top && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
    for (const c of this.circles) if (c.r > 0.5 && y < c.top && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
    return false;
  }

  // ---------------- construction ----------------
  _build(renderer) {
    const scene = this.scene, r = rng(20261212);
    // static parts are merged in bands along the way, not as one mesh per material for the whole fort: so a fire's
    // cube shadow and the camera can leave out what is far away
    const EDGES = [-30, -62, -96, -128], BANDS = EDGES.map(() => new Batch()).concat(new Batch());
    const B = { add: (key, geo, m, ...rest) => { const z = m.elements[14]; let i = 0; while (i < EDGES.length && z < EDGES[i]) i++; BANDS[i].add(key, geo, m, ...rest); } };
    const mats = this._mats();
    mats.stone.roughness = 0.8; // rain on the basalt
    mats.wet = mats.stone.clone(); mats.wet.roughness = 0.42; // the paving and the treads run with water: they catch the lamps and the sky
    const { UB, box, cyl, blob, circle, wall, addFire, dhuni } = this._kit(B, r);
    const H = (x, z) => this.height(x, z), T = (x, z) => this.terrain(x, z);
    const BAS = [0x25272d, 0x2b2d34, 0x212328, 0x31333b, 0x282b31, 0x2e3036, 0x262929, 0x363840];
    const bas = () => BAS[Math.floor(r() * BAS.length)];
    // blocks for laying dry: boxes whose four corners on the face are pushed about, so no joint runs true (cyclopean work)
    const BLK = [];
    for (let k = 0; k < 16; k++) {
      const g = new THREE.BoxGeometry(1, 1, 1), p = g.attributes.position, off = {};
      for (let i = 0; i < p.count; i++) { const key = Math.sign(p.getX(i)) + ',' + Math.sign(p.getY(i)); off[key] ??= [(r() - 0.5) * 0.26, (r() - 0.5) * 0.3]; p.setX(i, p.getX(i) + off[key][0]); p.setY(i, p.getY(i) + off[key][1]); }
      g.computeVertexNormals(); BLK.push(g);
    }
    const blk = () => BLK[Math.floor(r() * BLK.length)];
    const CORE = 0x222429, PAVE = 0x2a2c31, WOOD = 0x2b1d14, WOODL = 0x46301f, IRON = 0x2a2b2f, GOLD = 0xc8962e, RED = 0x7c1416;
    const PYR = new THREE.ConeGeometry(0.71, 1, 4, 1, false, Math.PI / 4), SPIKE = new THREE.ConeGeometry(0.045, 0.42, 6);
    this.bannerList = []; this.puddles = [];

    this._terrainMesh(mats, r);

    // ---------------- masonry ----------------
    // a face of dry-stone masonry: courses of big irregular blocks along a→b, the face looking along n
    const courses = (ax, az, bx, bz, nx, nz, y0, y1, big = 1) => {
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.25 || y1 - y0 < 0.25) return;
      const tx = (bx - ax) / L, tz = (bz - az) / L, ry = Math.atan2(-tz, tx);
      let y = y0, row = 0;
      while (y < y1 - 0.1) {
        let ch = (0.5 + r() * 0.48) * big * (row === 0 ? 1.25 : 1); if (y1 - (y + ch) < 0.32) ch = y1 - y;
        let u = -r() * big;
        while (u < L - 0.05) {
          const bl = (0.8 + r() * 1.25) * big, u0 = Math.max(0, u), u1 = Math.min(L, u + bl);
          if (u1 - u0 > 0.2) {
            const cu = (u0 + u1) / 2, pr = 0.03 + r() * 0.1, dep = 0.42, hh = ch * (0.9 + r() * 0.12);
            B.add('stone', blk(), M4(ax + tx * cu + nx * (pr - dep / 2), y + ch / 2 + (r() - 0.5) * 0.06, az + tz * cu + nz * (pr - dep / 2), ry, u1 - u0 + 0.02, hh, dep, (r() - 0.5) * 0.04, (r() - 0.5) * 0.12), bas(), 0.1);
          }
          u += bl;
        }
        y += ch; row++;
      }
    };
    // a row of merlons on the outer edge of a wall top (n points out)
    const merlons = (ax, az, bx, bz, y, nx, nz, skip) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.55)), tx = (bx - ax) / L, tz = (bz - az) / L, ry = Math.atan2(-tz, tx);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n * L, x = ax + tx * u - nx * 0.32, z = az + tz * u - nz * 0.32;
        if (skip && skip(x, z)) continue;
        B.add('stone', UB, M4(x, y + 0.5, z, ry, 0.92, 1.0, 0.56), bas(), 0.08);
        B.add('stone', PYR, M4(x, y + 1.2, z, ry, 0.66, 0.4, 0.4), bas(), 0.08);
      }
    };
    // a solid mass of wall: a core, masonry on the faces asked for ('x' the -x face, 'X' +x, 'z' -z, 'Z' +z), merlons on the
    // edges asked for (o.cren, same letters), a coping, and a box to collide with
    const mass = (x0, x1, z0, z1, yb, yt, faces = '', o = {}) => {
      box('stone', CORE, (x0 + x1) / 2, yb, (z0 + z1) / 2, x1 - x0, yt - yb, z1 - z0, 0, 0, 0, 0.04);
      const big = o.big ?? 1, fy = (k) => (o.fy != null && typeof o.fy === 'object' ? o.fy[k] : o.fy) ?? yb;
      if (faces.includes('x')) courses(x0, z1, x0, z0, -1, 0, fy('x'), yt, big);
      if (faces.includes('X')) courses(x1, z0, x1, z1, 1, 0, fy('X'), yt, big);
      if (faces.includes('z')) courses(x0, z0, x1, z0, 0, -1, fy('z'), yt, big);
      if (faces.includes('Z')) courses(x1, z1, x0, z1, 0, 1, fy('Z'), yt, big);
      box('stone', bas(), (x0 + x1) / 2, yt - 0.1, (z0 + z1) / 2, x1 - x0 + 0.22, 0.24, z1 - z0 + 0.22, 0, 0, 0, 0.06);
      const cr = o.cren || '';
      if (cr.includes('x')) merlons(x0, z1, x0, z0, yt + 0.14, -1, 0, o.skip);
      if (cr.includes('X')) merlons(x1, z0, x1, z1, yt + 0.14, 1, 0, o.skip);
      if (cr.includes('z')) merlons(x0, z0, x1, z0, yt + 0.14, 0, -1, o.skip);
      if (cr.includes('Z')) merlons(x1, z1, x0, z1, yt + 0.14, 0, 1, o.skip);
      if (o.collide !== false) wall(x0, x1, z0, z1, yt);
    };
    // a round bastion with a batter, laid in courses, merlons round the top (o.gap: the bearing where an archer stands)
    const tower = (x, z, R, yb, yt, o = {}) => {
      const n = Math.max(12, Math.round(R * 6));
      B.add('stone', new THREE.CylinderGeometry(R - 0.12, R + (o.batter ?? 0.22), yt - yb, n), M4(x, (yb + yt) / 2, z), CORE, 0.04);
      let y = o.fy ?? yb;
      while (y < yt - 0.15) {
        let ch = 0.5 + r() * 0.45; if (yt - (y + ch) < 0.3) ch = yt - y;
        const k = 1 - (y - yb) / (yt - yb), Rr = R + (o.batter ?? 0.22) * k, circ = 2 * Math.PI * Rr, nb = Math.max(8, Math.round(circ / (0.95 + r() * 0.45))), a0 = r() * 6.283;
        for (let i = 0; i < nb; i++) {
          const a = a0 + (i / nb) * Math.PI * 2, rr = Rr + 0.03 + r() * 0.07 - 0.2;
          B.add('stone', blk(), M4(x + Math.sin(a) * rr, y + ch / 2, z + Math.cos(a) * rr, a, circ / nb * 1.06, ch * (0.92 + r() * 0.1), 0.42, 0, (r() - 0.5) * 0.12), bas(), 0.1);
        }
        y += ch;
      }
      B.add('stone', new THREE.CylinderGeometry(R + 0.12, R + 0.1, 0.26, n), M4(x, yt - 0.12, z), bas(), 0.05);
      const nm = Math.max(6, Math.round(2 * Math.PI * R / 1.55));
      for (let i = 0; i < nm; i++) {
        const a = (i + 0.5) / nm * Math.PI * 2; if (o.gap != null && Math.abs(angDiff(a, o.gap)) < 0.42) continue;
        const mx = x + Math.sin(a) * (R - 0.22), mz = z + Math.cos(a) * (R - 0.22);
        B.add('stone', UB, M4(mx, yt + 0.48, mz, a, 0.9, 1.0, 0.52), bas(), 0.08); B.add('stone', PYR, M4(mx, yt + 1.18, mz, a, 0.64, 0.4, 0.38), bas(), 0.08);
      }
      if (o.collide !== false) circle(x, z, R + 0.1, yt);
    };
    // a pointed (two-centred) arch on a face: voussoirs round an opening w wide springing at ys, the spandrels filled
    const archRise = (w) => { const Rr = w * 0.82, half = w / 2; return Math.sqrt(Rr * Rr - (Rr - half) ** 2); };
    const arch = (cx, cz, nx, nz, w, ys, deep = 0.7) => {
      const tx = -nz, tz = nx, ry = Math.atan2(-tz, tx), half = w / 2, Rr = w * 0.82, uc = Rr - half, thA = Math.acos(uc / Rr), N = 7, top = Math.sqrt(Rr * Rr - uc * uc);
      const P = (u, v, out) => [cx + tx * u + nx * out, v, cz + tz * u + nz * out];
      for (const s of [-1, 1]) {
        for (let i = 0; i < N; i++) {
          const th = (i + 0.5) / N * thA, rr = Rr + 0.32, u = s * (rr * Math.cos(th) - uc), v = ys + rr * Math.sin(th);
          const p = P(u, v, 0.08 - deep / 2), rz = s > 0 ? th - Math.PI / 2 : Math.PI / 2 - th;
          B.add('stone', UB, M4(p[0], p[1], p[2], ry, Rr * thA / N + 0.06, 0.64, deep, 0, rz), i % 2 ? 0x3c3e46 : 0x34363d, 0.08);
        }
        for (let v = 0; v < top - 0.05; v += 0.3) { // the spandrel: rows of blocks between the arch and the square of the opening
          const vm = Math.min(v + 0.3, top), uo = Math.sqrt(Math.max(0, Rr * Rr - vm * vm)) - uc, wv = half - uo; if (wv < 0.04) continue;
          const p = P(s * (uo + wv / 2), ys + v + (vm - v) / 2, -deep / 2);
          B.add('stone', UB, M4(p[0], p[1], p[2], ry, wv, vm - v, deep - 0.1), CORE, 0.04);
        }
      }
      const p = P(0, ys + top + 0.34, 0.12 - deep / 2); // keystone
      B.add('stone', UB, M4(p[0], p[1], p[2], ry, 0.42, 0.78, deep + 0.08), 0x45474f, 0.08);
    };
    // a gate passage along z, w wide, from zA (+z end) to zB: the roof over it and an arch on each face
    const passage = (cx, zA, zB, w, yFloor, yTop, o = {}) => {
      const ys = yFloor + (o.spring ?? 1.9), rise = archRise(w), soffit = ys + rise;
      box('stone', CORE, cx, soffit, (zA + zB) / 2, w + 0.3, yTop - soffit, zA - zB, 0, 0, 0, 0.04);
      box('stone', 0x1a1b1f, cx, soffit - 0.12, (zA + zB) / 2, w + 0.1, 0.14, zA - zB - 0.6, 0, 0, 0, 0.04); // the soffit, sooted
      if (o.front !== false) { arch(cx, zA, 0, 1, w, ys); courses(cx + w / 2 + 0.15, zA, cx - w / 2 - 0.15, zA, 0, 1, soffit + 0.72, yTop); }
      if (o.back !== false) { arch(cx, zB, 0, -1, w, ys); courses(cx - w / 2 - 0.15, zB, cx + w / 2 + 0.15, zB, 0, -1, soffit + 0.72, yTop); }
      for (let z = zB + 1.2; z < zA - 0.8; z += 2.2) box('stone', bas(), cx, soffit - 0.34, z, w + 0.2, 0.3, 0.42); // ribs under the roof
      this.roofs.push({ x0: cx - w / 2, x1: cx + w / 2, z0: zB, z1: zA, y: soffit - 0.34 });
      return soffit;
    };
    // two leaves of heavy timber, iron-banded, swung in against the passage sides; the spikes against elephants stand above a man's head
    const doors = (cx, z, w, y, h, open = 1.45) => {
      for (const s of [-1, 1]) {
        const hx = cx + s * (w / 2 - 0.12), lw = w / 2 - 0.1, dx = -s * Math.cos(open), dz = -Math.sin(open), nx = s * dz, nz = -s * dx;
        const mx = hx + dx * lw / 2, mz = z + dz * lw / 2, ry = Math.atan2(-dz, dx);
        B.add('bark', UB, M4(mx, y + h / 2, mz, ry, lw, h, 0.18), WOOD, 0.12);
        for (const hb of [0.5, h * 0.5, h - 0.5]) B.add('metal', UB, M4(mx + nx * 0.1, y + hb, mz + nz * 0.1, ry, lw, 0.12, 0.03), IRON, 0.1);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const u = (i + 0.5) / 3 - 0.5, px = mx + dx * u * lw * 0.85 + nx * 0.28, pz = mz + dz * u * lw * 0.85 + nz * 0.28;
          B.add('metal', SPIKE, M4(px, y + 2.1 + j * (h - 2.5) / 2, pz, Math.atan2(nx, nz), 1, 1, 1, Math.PI / 2, 0), 0x55575c, 0.1);
        }
        wall(Math.min(hx, hx + dx * lw) - 0.12, Math.max(hx, hx + dx * lw) + 0.12, Math.min(z, z + dz * lw) - 0.05, Math.max(z, z + dz * lw) + 0.05, y + h);
      }
    };
    // pavement: a bed and big flags on it, at a level y
    const court = (x0, x1, z0, z1, y, n = null) => {
      box('wet', PAVE, (x0 + x1) / 2, y - 0.6, (z0 + z1) / 2, x1 - x0, 0.58, z1 - z0, 0, 0, 0, 0.05);
      const k = n ?? Math.round((x1 - x0) * (z1 - z0) / 5);
      for (let i = 0; i < k; i++) { const w = 1.0 + r() * 1.6, d = 0.9 + r() * 1.4, x = clamp(x0 + r() * (x1 - x0), x0 + w / 2, x1 - w / 2), z = clamp(z0 + r() * (z1 - z0), z0 + d / 2, z1 - d / 2); box('wet', r() < 0.5 ? 0x303237 : 0x26282c, x, y - 0.05, z, w, 0.06, d, (r() - 0.5) * 0.3, 0, 0, 0.12); }
    };
    // a flight of steps from (z0, y0) down the level to (z1, y1), x0..x1 wide
    const flight = (x0, x1, z0, z1, y0, y1) => { // treads a shade lighter than the walls, so a stair reads in the dark
      const n = Math.round((z0 - z1) / 0.5), rise = (y1 - y0) / n;
      for (let i = 0; i < n; i++) { box('wet', i % 2 ? 0x45474f : 0x3b3d44, (x0 + x1) / 2, y0 - 1.4 + (i - 0.5) * rise, z0 - i * 0.5 - 0.25, x1 - x0, 1.4 + rise, 0.5, 0, 0, 0, 0.06); box('wet', 0x5d5f66, (x0 + x1) / 2, y0 + (i + 0.5) * rise - 0.04, z0 - i * 0.5 - 0.06, x1 - x0 - 0.1, 0.06, 0.1, 0, 0, 0, 0.05); } // and a worn nosing
    };
    // a ramp of flags along a sloping way
    const ramp = (x0, x1, z0, z1, hz) => {
      for (let z = z0; z > z1 + 0.05; z -= 1.15) {
        const zb = Math.max(z1, z - 1.15), zm = (z + zb) / 2, y = hz(zm), sl = (hz(z) - hz(zb)) / (z - zb);
        box('wet', PAVE, (x0 + x1) / 2, y - 0.62, zm, x1 - x0, 0.6, z - zb + 0.02, 0, Math.atan(sl), 0, 0.05);
        let x = x0; while (x < x1 - 0.2) { const w = Math.min(x1 - x, 0.9 + r() * 1.3); box('wet', r() < 0.5 ? 0x34363b : 0x2a2c30, x + w / 2, y - 0.08, zm, w - 0.06, 0.1, z - zb - 0.08, 0, Math.atan(sl), 0, 0.12); x += w; }
      }
    };
    // The storm never leaves this fort, so no fire in it burns bare: out of doors each has an iron hood over it (note fb-0017).
    const open = (x, z) => this.ceil(x, z) > 90;
    // an iron fire-basket on a pole, under a pointed cap on three stays
    const cresset = (x, z, y = null, lit = true, h = 2.5, o = {}) => {
      y ??= H(x, z);
      if (open(x, z)) {
        B.add('stone', new THREE.ConeGeometry(0.46, 0.26, 8), M4(x, y + h + 1.12, z), 0x131315, 0.1); // sooted: matt, or the fire a hand below it would make a lamp of it
        for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.5; B.add('metal', UB, M4(x + Math.sin(a) * 0.31, y + h + 0.66, z + Math.cos(a) * 0.31, a, 0.022, 0.7, 0.022, 0.266, 0), IRON, 0.1); } // from the basket's rim out to the cap's
      }
      cyl('metal', IRON, x, y - 0.1, z, 0.035, 0.05, h + 0.1, 6);
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; B.add('metal', UB, M4(x + Math.sin(a) * 0.16, y + h + 0.17, z + Math.cos(a) * 0.16, a, 0.025, 0.4, 0.025, 0.32, 0), IRON, 0.1); }
      cyl('metal', IRON, x, y + h - 0.02, z, 0.2, 0.1, 0.06, 8);
      cyl('bark', 0x1a120c, x, y + h + 0.03, z, 0.14, 0.12, 0.16, 6);
      if (o.collide !== false) circle(x, z, 0.18, y + h);
      return addFire(x, y + h + 0.3, z, 0.5, Object.assign({ on: lit, intensity: 24, dist: 16 }, o));
    };
    // a torch in an iron bracket on a wall face (n points out of the wall)
    const sconce = (x, y, z, nx, nz, lit = true) => {
      const ry = Math.atan2(nx, nz);
      B.add('metal', UB, M4(x + nx * 0.22, y, z + nz * 0.22, ry, 0.06, 0.06, 0.48), IRON, 0.1);
      if (open(x + nx * 0.42, z + nz * 0.42)) B.add('stone', UB, M4(x + nx * 0.33, y + 0.9, z + nz * 0.33, ry, 0.46, 0.03, 0.7, 0.3, 0), 0x131315, 0.1); // a sooted plate set in the wall above it, sloped to shed the rain
      cyl('metal', IRON, x + nx * 0.42, y - 0.02, z + nz * 0.42, 0.13, 0.07, 0.22, 7);
      return addFire(x + nx * 0.42, y + 0.25, z + nz * 0.42, 0.4, { on: lit, intensity: 15, dist: 12, cast: false, rate: 40 });
    };
    // a long banner hanging from a wall top: red, gold-bordered, a gold sun on it (built with the cloth shader later)
    const banner = (x, y, z, ry, w = 1.3, h = 4.6) => this.bannerList.push({ x, y, z, ry, w, h });
    const rack = (x, z, ry, y = null) => { // a rack of spears
      y ??= H(x, z); const fx = Math.cos(ry), fz = -Math.sin(ry);
      for (const s of [-1, 1]) cyl('bark', WOODL, x + fx * s * 0.9, y, z + fz * s * 0.9, 0.05, 0.06, 1.5, 6);
      for (const hh of [0.5, 1.3]) B.add('bark', UB, M4(x, y + hh, z, ry, 2.0, 0.08, 0.1), WOODL, 0.1);
      for (let i = 0; i < 7; i++) { const u = -0.75 + i * 0.25; B.add('bark', new THREE.CylinderGeometry(0.018, 0.02, 2.6, 5), M4(x + fx * u, y + 1.3, z + fz * u, ry, 1, 1, 1, 0.1, 0), WOOD, 0.1); B.add('metal', new THREE.ConeGeometry(0.035, 0.28, 4), M4(x + fx * u, y + 2.72, z + fz * u, ry, 1, 1, 1, 0, 0), 0x8a8e96, 0.1); }
      wall(Math.min(x - fx * 1.0, x + fx * 1.0) - 0.15, Math.max(x - fx * 1.0, x + fx * 1.0) + 0.15, Math.min(z - fz * 1.0, z + fz * 1.0) - 0.15, Math.max(z - fz * 1.0, z + fz * 1.0) + 0.15, y + 2.6);
    };
    const shieldStack = (x, z, y = null) => { y ??= H(x, z); for (let i = 0; i < 4; i++) { const a = r() * 6.283; B.add('metal', new THREE.SphereGeometry(0.42, 10, 3, 0, 6.283, 0, 0.7), M4(x + Math.sin(a) * 0.06, y - 0.115 + i * 0.03, z + Math.cos(a) * 0.06, a, 1, 0.35, 1), i % 2 ? 0x4a3018 : 0x5a3a1c, 0.1); } circle(x, z, 0.5, y + 0.7); };
    const barrel = (x, z, y = null) => { y ??= H(x, z); B.add('bark', new THREE.CylinderGeometry(0.34, 0.34, 0.9, 10), M4(x, y + 0.45, z, r() * 3), WOODL, 0.12); for (const hh of [0.18, 0.72]) B.add('metal', new THREE.CylinderGeometry(0.355, 0.355, 0.06, 10), M4(x, y + hh, z), IRON, 0.1); circle(x, z, 0.4, y + 0.9); };
    const rock = (x, z, s, y = null) => { y ??= T(x, z); blob('stone', r() < 0.5 ? 0x2e3034 : 0x3a3c40, x, y + s * 0.22, z, s, 0.55 + r() * 0.3, 0, 1 + r() * 0.4, 0.8 + r() * 0.35, r() * 6); };

    // ================= A. The saddle =================
    dhuni(0, 0, 3.0, 'saddle', 'Homa of the Saddle');
    for (const [x, z, h, ry] of [[-3.6, -0.6, 1.5, 0.3], [3.4, -0.2, 1.3, -0.25]]) { box('stone', 0x3a3c43, x, -0.3, z, 0.6, h + 0.3, 0.24, ry, 0.04, 0.02); circle(x, z, 0.36, h); } // boundary stones of the kings' land
    { const x = -4.8, z = 8.2; for (let i = 0; i < 9; i++) blob('stone', bas(), x + (r() - 0.5) * 0.25, 0.2 + i * 0.16, z + (r() - 0.5) * 0.25, 0.42 - i * 0.03, 0.7, 0); circle(x, z, 0.9, 1.6); } // a cairn
    cresset(-3.2, 6.2, 0, true, 2.4); cresset(2.6, -1.2, 0, true, 2.4);
    for (const [x, z, ry] of [[-4.4, 2.6, 0.5], [4.6, 2.2, -0.4]]) { cyl('bark', WOOD, x, -0.2, z, 0.035, 0.05, 4.4, 5, 0, 0.03, 0.02); this._flag(x, 3.3, z, ry, 1.6, 0.85, RED); circle(x, z, 0.15, 4.2); }

    // ================= B. The causeway =================
    ramp(-2.4, 2.4, -0.6, -23.8, (z) => prof(z));
    cresset(-2.0, -7.4, null, true, 2.2); cresset(2.0, -17.0, null, true, 2.2);
    for (const [z, s] of [[-4.2, 1], [-15.2, -1]]) { const x = s * 2.05, y = prof(z); cyl('bark', WOOD, x, y - 0.2, z, 0.04, 0.055, 5.2, 5, 0, 0.02, 0.02); this._flag(x, y + 4.1, z, s > 0 ? -0.3 : 0.3 + Math.PI, s > 0 ? 2.2 : 1.8, s > 0 ? 1.0 : 0.85, s > 0 ? RED : 0x9a6a18); circle(x, z, 0.15, y + 5); }
    // the spur and its hero stone: a guard who held the causeway once, cut in stone; the bead was left at his feet
    { const x = 9.4, z = -13.6, y = SPUR_Y; box('stone', 0x2a2c31, x, y - 0.4, z, 1.6, 0.6, 1.0, 0.4); box('stone', 0x3a3c43, x, y + 0.2, z, 1.1, 2.1, 0.26, 0.4, 0.04, 0);
      for (const [hy, k] of [[0.55, 0.8], [1.15, 0.7], [1.75, 0.6]]) box('stone', 0x2a2c31, x + Math.sin(0.4) * 0.14, y + hy, z + Math.cos(0.4) * 0.14, k, 0.05, 0.04, 0.4);
      circle(x, z, 0.75, y + 2.3); this._diya(x - 0.55, y + 0.06, z + 0.75, true); this._pickup(x - 0.9, y, z + 1.1, 'bead');
      cyl('bark', WOOD, x + 1.1, y - 0.2, z + 0.4, 0.03, 0.045, 3.2, 5, 0, 0.05, 0.03); this._flag(x + 1.1, y + 2.5, z + 0.4, -1.2, 1.1, 0.5, RED); circle(x + 1.1, z + 0.4, 0.14, y + 3);
    }

    // ================= C. The bent way and the first gate =================
    for (let x = -10.6; x < 1.6; x += 1.15) { const y = H(x + 0.55, -25.2); box('wet', r() < 0.5 ? 0x34363b : 0x2a2c30, x + 0.55, y - 0.08, -25.2, 1.1, 0.1, 3.9, 0, 0, 0, 0.12); box('wet', PAVE, x + 0.55, y - 0.7, -25.2, 1.16, 0.62, 4.0, 0, 0, 0, 0.05); }
    // the curtain the causeway runs at, and along which it must turn: blank, high, merloned, slit for bows
    mass(-21, -13.6, -29.0, -27.2, -6, 6.9, 'Z', { cren: 'Z', fy: 0 });
    mass(-4.4, 5, -29.0, -27.2, -6, 6.9, 'Z', { cren: 'Z', fy: 0 });
    for (let x = -1.6; x < 4.5; x += 2.2) box('stone', 0x0d0e10, x, 3.0, -27.18, 0.14, 1.1, 0.06);
    mass(1.8, 5, -27.2, -20.6, -6, 5.3, 'xZ', { cren: 'xZ', fy: 0 });   // the east closing wall: the causeway can only turn west
    mass(-13, -2.6, -23.2, -21.6, -6, 4.6, 'zZ', { cren: 'Z', fy: { z: 1.0, Z: -2 } }); // the low wall on the left of the bent way
    mass(-14.6, -11, -27.2, -21.6, -6, 6.2, 'X', { cren: 'Z', fy: 1.5 });
    tower(TOWERS.barbW.x, TOWERS.barbW.z, TOWERS.barbW.R, -6, TOWERS.barbW.top, { fy: 0.6 });
    tower(TOWERS.barbE.x, TOWERS.barbE.z, TOWERS.barbE.R, -6, TOWERS.barbE.top, { fy: 0.6, gap: PERCHES.barb.yaw });
    // the gatehouse: a passage through the curtain and the body behind it, rising over both bastions
    mass(-13.6, -10.6, -36, -27.2, -2, 10.4, 'XZ', { fy: 1.8, cren: 'xZ' }); mass(-7.4, -4.4, -36, -27.2, -2, 10.4, 'xZ', { fy: 1.8, cren: 'XZ' });
    passage(-9, -27.2, -36.2, 3.2, 2.0, 10.4);
    doors(-9, -28.0, 3.2, 1.95, 4.1, 1.47);
    for (const s of [-1, 1]) sconce(-9 + s * 1.62, 4.4, -32.0, -s, 0, true);
    buildSpikes(this, { B, mats }); // the step trap in the passage floor (trap.js)
    sconce(-11.15, 4.7, -27.2, 0, 1, true); sconce(-6.85, 4.7, -27.2, 0, 1, true); sconce(1.7, 4.1, -27.2, 0, 1, true); sconce(-5.6, 3.9, -23.2, 0, -1, true); // torches along the bent way
    banner(-11.9, 10.3, -27.12, 0, 1.3, 4.8); banner(-6.1, 10.3, -27.12, 0, 1.3, 4.8);

    // ================= D. The gate court =================
    court(-16, -2, -48, -36, 2.6);
    mass(-19, -16, -40.4, -34.6, -2, 9.1, 'X', { cren: 'x', fy: 2.4 }); mass(-19, -16, -50.4, -43.6, -2, 9.1, 'X', { cren: 'x', fy: 2.4 });
    mass(-19.4, -17.4, -43.6, -40.4, -2, 9.1, '');
    mass(-2, 1, -41.4, -34.6, -2, 9.1, 'x', { cren: 'X', fy: 2.4 }); mass(-2, 1, -50.4, -44.6, -2, 9.1, 'x', { cren: 'X', fy: 2.4 });
    mass(-0.6, 2.6, -44.6, -41.4, -2, 9.1, '');
    mass(-16, -13.6, -36, -34.6, -2, 9.1, 'z', { fy: 2.4 }); mass(-4.4, -2, -36, -34.6, -2, 9.1, 'z', { fy: 2.4 });
    courses(-13.6, -36, -10.6, -36, 0, -1, 2.4, 10.4); courses(-7.4, -36, -4.4, -36, 0, -1, 2.4, 10.4); // the gatehouse's inner face
    for (const [x0, x1, nx] of [[-17.4, -15.9, 1], [-2.1, -0.6, -1]]) { // the guardroom doors: deep and dark, a lintel over each
      const xm = (x0 + x1) / 2, z0 = nx > 0 ? -43.6 : -44.6, z1 = nx > 0 ? -40.4 : -41.4, xb = nx > 0 ? x0 : x1;
      box('stone', 0x0b0c0e, xb - nx * 0.05, 2.6, (z0 + z1) / 2, 0.1, 3.4, z1 - z0); box('stone', 0x3a3c43, xm, 2.6 + 3.2, (z0 + z1) / 2, x1 - x0 + 0.2, 0.5, z1 - z0 + 0.6);
      box('stone', CORE, xm, 2.6 + 3.7, (z0 + z1) / 2, x1 - x0, 2.9, z1 - z0);
    }
    // gate B: the gatehouse into the outer ward, its wall-walk over the court where an archer watches; a chamber for the portcullis
    mass(-19, -7.6, -54.6, -48, -2, PERCHES.court.y, 'Zz', { cren: 'Z', fy: { Z: 2.4, z: 3.0 }, skip: (x) => Math.abs(x - PERCHES.court.x) < 0.7 });
    mass(-4.4, 1, -54.6, -48, -2, PERCHES.court.y, 'Zz', { cren: 'Z', fy: { Z: 2.4, z: 3.0 } });
    passage(-6, -48, -54.6, 3.2, 2.6, PERCHES.court.y);
    for (const s of [-1, 1]) sconce(-6 + s * 1.62, 5.0, -51.8, -s, 0, true);
    mass(-7.8, -4.2, -49.8, -48.2, PERCHES.court.y - 0.2, 10.4, 'Z', { cren: 'zZ', collide: false });
    banner(-12.4, 8.5, -47.92, 0, 1.4, 4.2); banner(-0.6, 8.5, -47.92, 0, 1.3, 4.0);
    sconce(-15.9, 5.2, -38.2, 1, 0); sconce(-2.1, 5.2, -38.6, -1, 0); sconce(-15.9, 5.2, -46.2, 1, 0); sconce(-2.1, 5.2, -46.8, -1, 0);
    for (const x of [-12.1, -5.9]) cresset(x, -37.0, 2.6, true, 2.2, { cast: false }); // braziers (no shadow: a cube shadow here cost 1-2 ms a frame) either side of the gate's inner mouth: they light the passage and the court's near half
    barrel(-14.6, -46.6, 2.6); barrel(-3.4, -46.4, 2.6);
    for (let i = 0; i < 5; i++) blob('stone', bas(), -14.8 + r() * 0.8, 2.75, -37.1 + r() * 0.8, 0.22 + r() * 0.1, 0.7, 0); // sling stones heaped by the wall
    circle(-14.4, -36.7, 0.7, 3.2);
    this.puddles.push([-9.5, -42, 1.4], [-5, -39.5, 0.9], [-12, -45.5, 1.0]);

    // ================= E. The outer ward street =================
    // the street climbs in two flights between the curtain (west) and the inner wall (east); two bastions jut into it
    court(-7, 1, -62, -54.6, 3.2); flight(-7, 1, -62, -68, 3.2, 5.6); court(-7, 1, -76, -68, 5.6); flight(-7, 1, -76, -82, 5.6, 8.0); court(-7, 1, -92, -82, 8.0);
    for (const [za, zb, y] of [[-54.6, -62, 3.2], [-62, -68, 4.4], [-68, -76, 5.6], [-76, -82, 6.8], [-82, -92, 8.0]]) { // wall tops step up with the street
      mass(-11.5, -7, zb, za, -4, y + 4.0, 'X', { cren: 'xX', fy: y - 1.3 });
      mass(1, 6, zb, za, -4, y + 4.0, 'x', { cren: 'xX', fy: y - 1.3 });
    }
    tower(TOWERS.t1.x, TOWERS.t1.z, TOWERS.t1.R, 1, TOWERS.t1.top, { fy: 3.0, gap: PERCHES.t1.yaw });
    tower(TOWERS.t2.x, TOWERS.t2.z, TOWERS.t2.R, 3, TOWERS.t2.top, { fy: 5.2, gap: PERCHES.t2.yaw });
    for (const [x, z, nx] of [[-7, -58.2, 1], [1, -72.2, -1], [-7, -71.4, 1], [1, -86.8, -1]]) sconce(x, H(x, z) + 2.4, z, nx, 0, true);
    banner(-6.92, 7.1, -57.2, Math.PI / 2, 1.2, 3.4); banner(0.92, 9.5, -73.8, -Math.PI / 2, 1.2, 3.6); banner(-6.92, 9.5, -70.2, Math.PI / 2, 1.2, 3.4); banner(0.92, 11.9, -84.8, -Math.PI / 2, 1.3, 4.0);
    barrel(0.2, -60.8, 3.2);
    blob('stone', 0x33353b, -5.9, 3.45, -61.2, 0.42, 0.6, 0); circle(-5.9, -61.2, 0.45, 3.8); // a fallen merlon
    this.puddles.push([-1.6, -59.2, 1.1], [-1.8, -72, 1.0], [-1.6, -85.5, 0.9], [-4.2, -88.4, 1.0]);
    // fire 2, just through the second gate: once the gate court is cleared its gate stays open behind you
    dhuni(-4.8, 3.2, -57.0, 'ward', 'Homa of the Outer Ward');

    // ================= F. The third gate =================
    mass(-11.5, -1.6, -98, -92, -2, 15.4, 'Z', { cren: 'Z', fy: 7.6 }); mass(1.6, 6, -98, -92, -2, 15.4, 'Z', { cren: 'Z', fy: 7.6 });
    passage(0, -92, -98, 3.2, 8.0, 15.4, { spring: 2.2 });
    doors(0, -92.6, 3.2, 8.0, 4.3, 1.47);
    for (const s of [-1, 1]) sconce(s * 1.62, 10.6, -95.8, -s, 0, true);
    for (const s of [-1, 1]) { B.add('stone', new THREE.ConeGeometry(1.25, 1.6, 12), M4(s * 3.0, 11.6, -92.5, 0, 1, 1, 1, Math.PI, 0), CORE, 0.04); tower(s * 3.0, -92.5, 1.1, 12.4, 17.4, { fy: 12.4, collide: false, batter: 0 }); } // corbelled turrets
    banner(-1.75, 15.3, -91.92, 0, 0.8, 3.8); banner(1.75, 15.3, -91.92, 0, 0.8, 3.8);
    { const y = 15.4; for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('stone', 0x3a3c43, sx * 1.4, y, -95 + sz * 1.4, 0.16, 0.2, 2.4, 8); // a pavilion over the gate
      box('stone', 0x34363c, 0, y + 2.4, -95, 3.6, 0.3, 3.6); B.add('stone', new THREE.SphereGeometry(1.5, 12, 6, 0, 6.283, 0, Math.PI / 2), M4(0, y + 2.7, -95), 0x2e3036, 0.06);
      cyl('metal', GOLD, 0, y + 4.1, -95, 0.05, 0.2, 0.7, 8); cyl('bark', WOOD, 0, y + 4.6, -95, 0.03, 0.04, 2.8, 5); this._flag(0, y + 6.6, -95, 0.5, 1.8, 0.8, RED); }

    // ================= G. The inner ward =================
    court(-13, 13, -124, -98.2, 8.4, 90);
    mass(-13, -1.6, -98.4, -98, -2, 15.4, 'z', { fy: 8.0 }); mass(1.6, 13, -98.4, -98, -2, 15.4, 'z', { fy: 8.0 }); // the gatehouse's inner face
    { // the barracks: a long hall behind a raised verandah of posts
      const x0 = -24, z0 = -124, z1 = -98.2, y = 8.4;
      mass(x0, -14.6, z0, z1, 2, y + 4.6, 'X', { fy: y + 0.8, collide: false }); wall(x0, -13.0, z0, z1, y + 4.6);
      box('stone', 0x2c2e33, -13.8, y - 0.2, (z0 + z1) / 2, 1.6, 1.0, z1 - z0); box('stone', 0x3a3c43, -13.05, y + 0.66, (z0 + z1) / 2, 0.14, 0.14, z1 - z0);
      for (let z = z0 + 1.6; z < z1 - 1; z += 3.2) { cyl('bark', WOODL, -13.4, y + 0.8, z, 0.14, 0.16, 3.6, 8); box('bark', WOOD, -13.4, y + 0.8, z, 0.42, 0.18, 0.42); box('bark', WOOD, -13.4, y + 4.25, z, 0.5, 0.2, 0.5); }
      box('bark', WOOD, -13.4, y + 4.45, (z0 + z1) / 2, 0.36, 0.3, z1 - z0);
      B.add('stone', new THREE.CylinderGeometry(0.62, 1, 1, 4, 1, false, Math.PI / 4), M4(-18.4, y + 4.6 + 0.9, (z0 + z1) / 2, 0, 12.2 / 1.414, 1.8, (z1 - z0 + 1.0) / 1.414), 0x3a1612, 0.14, 0.6); // a red-tiled roof
      for (let z = z0 + 3.2; z < z1 - 2; z += 6.4) { box('stone', 0x0b0c0e, -14.58, y + 0.8, z, 0.06, 2.6, 1.6); box('bark', WOOD, -14.5, y + 3.4, z, 0.2, 0.2, 2.0); }
      for (let z = z0 + 6.4; z < z1 - 4; z += 6.4) sconce(-14.6, y + 3.0, z, 1, 0, z > -112);
      for (const z of [-104.6, -110.8, -117.0]) rack(-12.2, z, Math.PI / 2, y);
    }
    // the east wall and the door to the armoury
    mass(13, 26, -104, -96, -2, 15.0, 'x', { cren: 'X', fy: 8.0 }); mass(13, 14.6, -109.4, -104, -2, 15.0, 'x', { fy: 8.0 });
    mass(13, 14.6, -118, -112.6, -2, 15.0, 'x', { fy: 8.0 }); mass(13, 26, -126, -118, -2, 15.0, 'x', { cren: 'X', fy: 8.0 });
    box('stone', CORE, 13.8, 12.4, -111, 1.6, 2.6, 3.2); box('stone', 0x3a3c43, 13.8, 12.0, -111, 1.8, 0.5, 3.6); // over the armoury door
    tower(-13.6, -124.6, 2.8, -2, 17.0, { fy: 8.0 }); tower(13.6, -124.6, 2.8, -2, 17.0, { fy: 8.0 });
    tower(-13.4, -97.8, 2.4, -2, 17.6, { fy: 8.0 }); tower(13.4, -97.8, 2.4, -2, 17.6, { fy: 8.0 });
    cresset(-6.5, -101.0, 8.4, true, 2.6); cresset(6.5, -101.0, 8.4, false, 2.6); cresset(-8.5, -121.0, 8.4, true, 2.6); cresset(8.5, -121.0, 8.4, true, 2.6);
    { // the parade ground's pillar of the kings: a black column ringed with two gold suns
      const x = 0, z = -112, y = 8.4; box('stone', 0x2c2e33, x, y - 0.1, z, 1.6, 0.7, 1.6); box('stone', 0x34363c, x, y + 0.6, z, 1.2, 0.3, 1.2);
      cyl('stone', 0x2a2c32, x, y + 0.9, z, 0.36, 0.44, 6.8, 10); box('stone', 0x34363c, x, y + 7.7, z, 1.0, 0.3, 1.0);
      for (const sy of [5.0, 6.6]) B.add('metal', new THREE.TorusGeometry(0.45, 0.06, 6, 16), M4(x, y + sy, z), GOLD, 0.1);
      for (const sy of [5.0, 6.6]) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box('metal', GOLD, x + Math.sin(a) * 0.4, y + sy - 0.05, z + Math.cos(a) * 0.4, 0.06, 0.1, 0.06); } // the suns' brackets
      B.add('metal', new THREE.SphereGeometry(0.3, 10, 8), M4(x, y + 8.25, z), GOLD, 0.1); circle(x, z, 0.85, y + 8);
    }
    this.puddles.push([5, -104, 1.3], [-6, -116, 1.5], [8.5, -117.5, 1.1], [-2, -102, 0.9]);
    // ---- the armoury court ----
    court(12.6, 22, -118, -104, 8.4, 20);
    mass(22, 26, -118, -104, -2, 15.0, 'x', { cren: 'X', fy: 8.0 });
    mass(14.6, 22, -104.4, -104, -2, 15.0, 'z', { fy: 8.0 }); mass(14.6, 22, -118, -117.6, -2, 15.0, 'Z', { fy: 8.0 });
    rack(18.2, -105.0, 0, 8.4); rack(21.2, -110, -Math.PI / 2, 8.4); shieldStack(16.2, -116.8, 8.4); shieldStack(17.4, -116.9, 8.4); barrel(21.0, -105.4, 8.4); barrel(15.6, -105.2, 8.4);
    box('metal', IRON, 18.6, 8.4, -113.6, 0.5, 0.6, 0.3); box('metal', 0x3a3b40, 18.6, 9.0, -113.6, 0.9, 0.22, 0.38); circle(18.6, -113.6, 0.55, 9.2); // an anvil, cold for the storm
    box('stone', 0x2c2e33, 16.0, 8.4, -112.6, 1.2, 0.7, 0.8); box('stone', 0x0f1216, 16.0, 9.1, -112.6, 1.0, 0.04, 0.6); circle(16.0, -112.6, 0.75, 9.1); // the quenching trough
    this._pickup(20.8, 8.4, -116.6, 'soma'); cresset(14.4, -115.4, 8.4, true, 2.2);
    sconce(22, 11.2, -111.6, -1, 0, true);

    // ================= H. The keep stair and the landing =================
    flight(-4.4, 4.4, -123.6, -132, 8.4, 12.4);
    for (const s of [-1, 1]) { sconce(s * 4.4, H(0, -125.6) + 2.3, -125.6, -s, 0, true); cresset(s * 5.0, -129.6, 12.4, true, 1.1, { collide: false, prio: 1.3 }); } // torches up the stair's sides, fires on the terrace above it
    for (const s of [-1, 1]) cresset(s * 5.2, -122.8, 8.4, true, 2.4); // braziers at the stair's foot
    for (const s of [-1, 1]) {
      mass(s > 0 ? 4.4 : -13, s > 0 ? 13 : -4.4, -131.6, -124, -2, 12.4, 'Z' + (s > 0 ? 'x' : 'X'), { cren: 'zZ', fy: 8.0, skip: (x) => Math.abs(x) < 4.7 });
      cresset(s * 4.75, -124.6, 12.4, true, 0.4, { collide: false }); // fires on the terrace's edge, either side of the stair's head
    }
    for (const s of [-1, 1]) mass(s > 0 ? 7 : -17, s > 0 ? 17 : -7, -140, -131.6, -2, 17.2, s > 0 ? 'x' : 'X', { cren: 'zZ', fy: 12.0 });
    court(-7, 7, -138.4, -131.6, 12.4, 14);
    dhuni(-4.4, 12.4, -135.2, 'keep', 'Homa Below the Keep');
    sconce(-7, 15.0, -133.2, 1, 0); sconce(7, 15.0, -133.2, -1, 0);

    // ================= I. The keep =================
    const AX = ARENA12.x, AZ = ARENA12.z, AY = ARENA12.y, AP = 14.6; // the court is an octagon, AP from the centre to each wall
    mass(-20, -2.2, -141.4, -138.4, -2, 26, 'Zz', { cren: 'Z', fy: { Z: 12.0, z: 12.4 }, big: 1.3 }); mass(2.2, 20, -141.4, -138.4, -2, 26, 'Zz', { cren: 'Z', fy: { Z: 12.0, z: 12.4 }, big: 1.3 });
    passage(0, -138.4, -141.4, 4.4, 12.4, 26, { spring: 2.4 });
    for (const s of [-1, 1]) { tower(s * 17.5, -139.6, 3.6, -2, 30.5, { fy: 11 }); tower(s * 17.5, -172.4, 3.6, -2, 30.5, { fy: 11 }); }
    banner(-4.4, 25.6, -138.32, 0, 2.0, 8.6); banner(4.4, 25.6, -138.32, 0, 2.0, 8.6); banner(-11, 24.6, -138.32, 0, 1.6, 6.4); banner(11, 24.6, -138.32, 0, 1.6, 6.4);
    B.add('wet', new THREE.CylinderGeometry(15.2, 15.2, 0.7, 48), M4(AX, AY - 0.36, AZ), PAVE, 0.05);
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 2 + r() * 10.2; box('wet', r() < 0.5 ? 0x303237 : 0x26282c, AX + Math.sin(a) * d, AY - 0.05, AZ + Math.cos(a) * d, 1.4 + r() * 1.8, 0.06, 1.2 + r() * 1.6, r() * 3, 0, 0, 0.12); }
    B.add('wet', new THREE.RingGeometry(3.2, 3.6, 32), M4(AX, AY + 0.02, AZ, 0, 1, 1, 1, -Math.PI / 2, 0), 0x45474f, 0.04);
    const BAY = 4.8; // the open bay on the north side where the thrones are
    for (let k = 1; k < 8; k++) { // seven walls of the octagon (the eighth is the south face, with the gate)
      const a = k * Math.PI / 4, nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a), L = 2 * AP * Math.tan(Math.PI / 8), th = 2.6;
      const pieces = k === 4 ? [[-L / 2 - 1.1, -BAY], [BAY, L / 2 + 1.1]] : [[-L / 2 - 1.1, L / 2 + 1.1]];
      for (const [u0, u1] of pieces) {
        const um = (u0 + u1) / 2, cx = AX + nx * (AP + th / 2) + tx * um, cz = AZ + nz * (AP + th / 2) + tz * um, ry = Math.atan2(-tz, tx);
        B.add('stone', UB, M4(cx, AY + 5.9, cz, ry, u1 - u0, 14.2, th), CORE, 0.04);
        const ix = AX + nx * AP, iz = AZ + nz * AP, cu0 = Math.max(u0, -L / 2), cu1 = Math.min(u1, L / 2);
        courses(ix + tx * cu0, iz + tz * cu0, ix + tx * cu1, iz + tz * cu1, -nx, -nz, AY + 0.4, AY + 4.8, 1.15);
        B.add('stone', UB, M4(ix + tx * (cu0 + cu1) / 2 - nx * 0.06, AY + 7.9, iz + tz * (cu0 + cu1) / 2 - nz * 0.06, ry, cu1 - cu0, 6.2, 0.14), 0x3a3530, 0.06); // the upper storey, plastered and sooted
        B.add('stone', UB, M4(ix + tx * (cu0 + cu1) / 2 - nx * 0.2, AY + 11.2, iz + tz * (cu0 + cu1) / 2 - nz * 0.2, ry, cu1 - cu0, 0.5, 0.5), bas(), 0.06);
        merlons(ix + tx * u0 + nx * th, iz + tz * u0 + nz * th, ix + tx * u1 + nx * th, iz + tz * u1 + nz * th, AY + 12.4, nx, nz);
        if (k !== 4) for (const w of [-0.3, 0.3]) { const wx = ix + tx * L * w - nx * 0.08, wz = iz + tz * L * w - nz * 0.08; box('stone', 0x0b0c0e, wx, AY + 6.8, wz, 1.0, 1.7, 0.05, ry); box('stone', 0x3a3c43, wx - nx * 0.06, AY + 8.6, wz - nz * 0.06, 1.4, 0.24, 0.16, ry); }
        if (k !== 4) banner(ix - nx * 0.18, AY + 10.9, iz - nz * 0.18, Math.atan2(-nx, -nz), 1.2, 5.0);
      }
    }
    for (const s of [-1, 1]) { mass(s > 0 ? 14.6 : -20, s > 0 ? 20 : -14.6, -176, -141.4, -2, 25, '', { cren: s > 0 ? 'X' : 'x', collide: false }); mass(s > 0 ? BAY : -9, s > 0 ? 9 : -BAY, -176.5, -170.6, -2, 25, s > 0 ? 'x' : 'X', { fy: AY, collide: false }); }
    // the gallery round the court: a plinth (the edge of the floor), posts, a lean-to roof; open at the gate and the bay
    const arcs = [[0.17, Math.PI - 0.37 - 0.17], [Math.PI + 0.37, Math.PI - 0.37 - 0.17]];
    for (const [p0, pl] of arcs) {
      B.add('wet', new THREE.LatheGeometry([[13.05, 0.55], [13.05, -0.4], [16.4, -0.4], [16.4, 0.55], [13.05, 0.55]].map((p) => new THREE.Vector2(p[0], p[1])), 40, p0, pl), M4(AX, AY, AZ), 0x44464e, 0.06); // pale enough to show where the floor ends
      B.add('stone', new THREE.LatheGeometry([[13.3, 4.6], [13.3, 4.35], [16.0, 5.25], [16.0, 5.5], [13.3, 4.6]].map((p) => new THREE.Vector2(p[0], p[1])), 40, p0, pl), M4(AX, AY, AZ), 0x3a1612, 0.12);
    }
    for (let i = 0; i < 24; i++) { const a = (i + 0.5) / 24 * Math.PI * 2; if (Math.abs(angDiff(a, 0)) < 0.3 || Math.abs(angDiff(a, Math.PI)) < 0.5) continue; const x = AX + Math.sin(a) * 13.6, z = AZ + Math.cos(a) * 13.6; cyl('stone', 0x34363c, x, AY + 0.5, z, 0.2, 0.24, 3.95, 8); box('stone', 0x3e4048, x, AY + 4.25, z, 0.56, 0.3, 0.56, a); }
    this.arenaFires = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; if (Math.abs(angDiff(a, 0)) < 0.3 || Math.abs(angDiff(a, Math.PI)) < 0.5) continue; this.arenaFires.push(cresset(AX + Math.sin(a) * 13.9, AZ + Math.cos(a) * 13.9, AY + 0.55, false, 1.5, { collide: false, intensity: 40, dist: 24, color: 0xff7a3a, prio: 1.6 })); }
    this.courtLamps = []; // lamps in the gallery, burning before the court's fires come up: they show where its floor ends
    for (const k of [2, 3, 5, 6]) { const a = k * Math.PI / 4, nx = Math.sin(a), nz = Math.cos(a), f = sconce(AX + nx * AP, AY + 2.6, AZ + nz * AP, -nx, -nz, true); Object.assign(f.light, { intensity: 30, dist: 17, prio: 2.6 }); this.courtLamps.push(f); }
    // the thrones: two seats side by side on a dais under one canopy, both empty
    { const y = AY, zc = -173.6;
      box('stone', 0x2c2e33, 0, y - 0.3, zc, 9.6, 0.75, 5.8); box('stone', 0x34363c, 0, y + 0.45, zc - 0.5, 7.6, 0.4, 4.6); box('stone', 0x3a3c43, 0, y + 0.85, zc - 0.9, 6.2, 0.4, 3.6);
      for (let i = 0; i <= 8; i++) { const a = Math.PI - 0.36 + i * 0.09, x = AX + Math.sin(a) * 13.3, z = AZ + Math.cos(a) * 13.3; cyl('stone', 0x3e4048, x, y, z, 0.12, 0.14, 0.95, 8); B.add('stone', new THREE.SphereGeometry(0.15, 8, 6), M4(x, y + 1.02, z), 0x3e4048, 0.06); if (i < 8) { const a2 = a + 0.045; box('stone', 0x3e4048, AX + Math.sin(a2) * 13.3, y + 0.78, AZ + Math.cos(a2) * 13.3, 1.22, 0.12, 0.18, a2); } } // the balustrade before them
      for (const s of [-1, 1]) {
        const x = s * 1.25, yy = y + 1.25, z = zc - 0.9;
        box('stone', 0x2a2c31, x, yy, z, 1.5, 0.55, 1.3); box('cloth', RED, x, yy + 0.55, z, 1.3, 0.16, 1.1); // seat and cushion
        box('stone', 0x2a2c31, x, yy, z - 0.75, 1.5, 2.6, 0.24); B.add('metal', new THREE.TorusGeometry(0.62, 0.07, 6, 20), M4(x, yy + 2.6, z - 0.75), GOLD, 0.08); // back, and a sun behind the head
        B.add('metal', new THREE.CircleGeometry(0.55, 16), M4(x, yy + 2.6, z - 0.62), 0x8a6420, 0.08);
        for (const t of [-1, 1]) { box('stone', 0x2a2c31, x + t * 0.68, yy, z + 0.05, 0.16, 1.0, 1.0); blob('metal', GOLD, x + t * 0.68, yy + 1.1, z + 0.5, 0.13, 1, 1); } // arms, gold lion knobs
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('stone', 0x34363c, sx * 3.1, y + 1.25, zc - 0.9 + sz * 1.7, 0.14, 0.16, 4.2, 8);
      box('stone', 0x2e3036, 0, y + 5.45, zc - 0.9, 7.0, 0.3, 4.2); B.add('stone', new THREE.SphereGeometry(2.0, 14, 7, 0, 6.283, 0, Math.PI / 2), M4(0, y + 5.72, zc - 0.9, 0, 1.4, 0.9, 1), 0x2a2c32, 0.06);
      cyl('metal', GOLD, 0, y + 7.45, zc - 0.9, 0.06, 0.26, 0.9, 8);
    }
    // behind the thrones the keep is open: an arch, a grille, and the stair going on up into the cloud
    mass(-20, -2.8, -183, -176.5, -2, 26, '', { cren: 'z', collide: false }); mass(2.8, 20, -183, -176.5, -2, 26, '', { cren: 'z', collide: false });
    passage(0, -176.5, -183, 5.6, AY, 26, { back: false, spring: 2.4 });
    { const g = new THREE.Mesh(this._grille(5.6, 6.2), new THREE.MeshStandardMaterial({ color: 0x2c2d31, roughness: 0.55, metalness: 0.8, flatShading: true })); g.position.set(0, AY, -177.0); this.scene.add(g); }
    court(-2.8, 2.8, -183, -176.5, AY, 4);
    for (let i = 0; i < 110; i++) { const z = -183 - i * 0.5, y = AY + 0.1 + i * 0.27; box('stone', i % 2 ? 0x2e3036 : 0x26282d, 0, y - 1.6, z - 0.25, 4.4, 1.6 + 0.27, 0.5, 0, 0, 0, 0.05); }
    for (let i = 0; i < 12; i++) { const z = -185 - i * 4.4, y = AY + 0.3 + (i * 4.4 + 2) * 0.54; for (const s of [-1, 1]) box('stone', bas(), s * 2.4, y - 0.4, z, 0.5, 1.4, 4.4, 0, -Math.atan(0.54), 0, 0.06); }
    for (let i = 0; i < 18; i++) { const z = -184 - i * 3.2, y = AY - 4 + i * 1.73; blob('stone', i % 2 ? 0x24262b : 0x2c2e33, (r() - 0.5) * 2, y, z, 4.0 + r() * 1.5, 1.0, 0, 1.0, 1.1, r() * 6); }

    // ================= J. The ridge: rock, wind-bent scrub, and where the ground ends something stands =================
    for (let i = 0, n = 0; i < 2000 && n < 220; i++) {
      const x = -50 + r() * 100, z = -150 + r() * 175, d = Math.min(this.walkSd(x, z) - 0.7, this.footSd(x, z));
      if (d < 0.6 || d > 22) continue;
      const y = T(x, z); if (y < -11) continue;
      if (x > 2.5 && x < 17 && z > -3 && z < 16) continue; // kept open for the title camera
      rock(x, z, 0.5 + r() * 1.6 * sat(d / 4 + 0.3), y); n++;
    }
    for (let i = 0, n = 0; i < 900 && n < 46; i++) { // stunted trees bent by the wind, near the saddle
      const x = -20 + r() * 40, z = -24 + r() * 40, d = Math.min(this.walkSd(x, z) - 0.7, this.footSd(x, z));
      if (d < 1.4 || d > 7 || (x > 2.5 && x < 17 && z > -3 && z < 16)) continue;
      const y = T(x, z), h = 1.6 + r() * 1.8, lean = 0.35 + r() * 0.3;
      B.add('bark', new THREE.CylinderGeometry(0.05, 0.12, h, 5), M4(x + Math.sin(lean) * h * 0.35, y + Math.cos(lean) * h / 2 - 0.1, z, 0, 1, 1, 1, 0, -lean), 0x2a2420, 0.1);
      const topX = x + Math.sin(lean) * h * 0.85, topY = y + Math.cos(lean) * h - 0.1;
      for (let k = 0; k < 3; k++) blob('leaf', k % 2 ? 0x1c2a22 : 0x223024, topX + (r() - 0.3) * 0.6, topY + r() * 0.25, z + (r() - 0.5) * 0.7, 0.5 + r() * 0.35, 0.5, 1, 1.6, 1, r() * 6);
      n++;
    }
    const edgeAt = (x, z, dir) => {
      if (this.circles.some((c) => c.r > 0.5 && Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) return;
      if (this.boxes.some((b) => !b.dyn && x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3)) return;
      const y = Math.min(T(x, z), this.ground(x, z)), onCauseway = z < -0.4 && z > -23 && Math.abs(x) < 3.4;
      if (onCauseway) { // a parapet of single great blocks
        const ry = Math.atan2(-Math.cos(dir), Math.sin(dir)), h = 0.85 + r() * 0.3;
        B.add('stone', UB, M4(x, y - 0.3 + (h + 0.3) / 2, z, ry + (r() - 0.5) * 0.08, 1.15 + r() * 0.15, h + 0.3, 0.7, (r() - 0.5) * 0.04, (r() - 0.5) * 0.06), bas(), 0.1);
        return;
      }
      if (r() < 0.7) rock(x, z, 0.35 + r() * 0.45, y);
      else { const s = 0.35 + r() * 0.3; blob('leaf', r() < 0.5 ? 0x1c2a22 : 0x24301f, x, y + s * 0.4, z, s, 0.7, 1, 1.2, 1, r() * 6); }
    };
    for (const line of this._outline(-14, 14, -27, 14, 0.4)) {
      let acc = 0, next = r() * 0.4;
      for (let i = 1; i < line.length; i++) {
        const ax = line[i - 1][0], az = line[i - 1][1], bx = line[i][0], bz = line[i][1], seg = Math.hypot(bx - ax, bz - az);
        while (next <= acc + seg && seg > 1e-6) { const u = (next - acc) / seg, x = lerp(ax, bx, u), z = lerp(az, bz, u); edgeAt(x, z, Math.atan2(bx - ax, bz - az)); next += z < -0.4 && z > -23 && Math.abs(x) < 3.4 ? 1.22 : 0.75 + r() * 0.4; }
        acc += seg;
      }
    }

    this._backdrop();
    this.partBoxes = BANDS.flatMap((b) => b.boxes);
    this.meshes = {};
    BANDS.forEach((b, i) => { const ms = b.build(scene, mats); for (const k in ms) this.meshes[k + i] = ms[k]; });
    this._grass(r, this.q.grass * 0.45);
    this._banners(); this._ports(); this._decals(); this._clouds(); this._rain(); this._bolts(); this._sky(renderer); this._lights();
  }

  // ---------------- the ground ----------------
  _terrainMesh(mats, r) {
    const x0 = -64, x1 = 64, z0 = -192, z1 = 34, nx = x1 - x0, nz = z1 - z0;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, this.footSd(x, z) < -0.5 && this.walkSd(x, z) > 0.4 ? this.prof(z) - 1.5 : this.terrain(x, z)); }
    const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
    const cRock = new THREE.Color(0x2c2e33), cDark = new THREE.Color(0x1d1f23), cGrass = new THREE.Color(0x232a22), cPath = new THREE.Color(0x3c3b3a), tmp = new THREE.Color();
    mats.ground.roughness = 0.62; // wet: the rain lies on everything
    for (let i = 0; i < pp.count; i += 3) {
      const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
      const n = fbm(cx * 0.25, cz * 0.25, 3), sd = this.walkSd(cx, cz), slope = Math.abs(pp.getY(i) - pp.getY(i + 1)) + Math.abs(pp.getY(i) - pp.getY(i + 2));
      tmp.copy(cGrass).lerp(cRock, smooth(sat(n * 1.6 - 0.3)));
      tmp.lerp(cPath, 1 - smooth(sat((sd + 0.8 + n * 0.6) / 1.2)));
      tmp.lerp(cDark, smooth(sat((slope - 0.9) / 1.2)));
      const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
      for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
    }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
    ng.computeVertexNormals();
    const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; this.scene.add(m);
  }
  _scatterGrass(r, dens, put) { // wiry grass on the saddle and the ridge, flattened by the wind; none inside the fort
    for (let i = 0; i < Math.floor(70000 * dens); i++) {
      const x = -22 + r() * 44, z = -22 + r() * 42, sd = this.walkSd(x, z);
      if (sd > 9) continue;
      const d = Math.min(sd - 0.7, this.footSd(x, z)), patch = fbm(x * 0.2 + 9, z * 0.2 + 4, 3);
      if (sd < 0) { if ((Math.abs(x) < 2.6 && z < 0) || r() > 0.03 + patch * 0.12 + sat(sd + 1.5) * 0.25) continue; put(x, this.height(x, z), z, 0.14 + r() * 0.14, 0.45 + r() * 0.25); }
      else { if (r() > 0.2 + patch * 0.5 || (d > 4 && r() < 0.6)) continue; put(x, this.terrain(x, z) - 0.03, z, 0.26 + r() * 0.3, 0.45 + r() * 0.3); }
    }
  }
  _grille(w, h) {
    const parts = [], bar = new THREE.BoxGeometry(1, 1, 1), sp = new THREE.ConeGeometry(0.06, 0.34, 4);
    for (let x = -w / 2 + 0.15; x <= w / 2 - 0.1; x += 0.32) { const g = bar.clone(); g.scale(0.08, h, 0.08); g.translate(x, h / 2, 0); parts.push(g); const s = sp.clone(); s.rotateX(Math.PI); s.translate(x, -0.16, 0); parts.push(s); }
    for (let y = 0.5; y < h; y += 0.62) { const g = bar.clone(); g.scale(w, 0.07, 0.1); g.translate(0, y, 0); parts.push(g); }
    return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  }
  // far ridges of the Ghats standing out of the cloud; to the north one peak higher than the rest, lost in the storm
  _backdrop() {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x0b0e16, fog: false });
    for (const [R, hb, hk, col, k] of [[300, 10, 60, 0x0c0f18, 3.1], [520, 18, 110, 0x0a0d15, 4.3], [800, 30, 160, 0x090b12, 5.7]]) {
      const N = 140, pos = [];
      const Hh = (a) => hb + hk * Math.pow(0.5 + 0.5 * Math.cos(a), 0.7) * (0.35 + 0.65 * fbm(a * k + R * 0.01, 3.3, 4)) + (R > 400 ? 90 * Math.exp(-((a - Math.PI) ** 2) * 30) : 0);
      const P = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
      for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...P(u, -20), ...P(v, -20), ...P(v, Hh(v)), ...P(u, -20), ...P(v, Hh(v)), ...P(u, Hh(u))); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    const crag = new THREE.ConeGeometry(1, 1, 6, 3), cp = crag.attributes.position, rq = rng(13);
    for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); if (y < 0.49) { cp.setX(i, cp.getX(i) * (0.8 + rq() * 0.4)); cp.setZ(i, cp.getZ(i) * (0.8 + rq() * 0.4)); cp.setY(i, y + (rq() - 0.5) * 0.08); } }
    crag.computeVertexNormals();
    const rr = rng(12);
    for (let i = 0; i < 40; i++) { // nearer crags: black teeth standing out of the cloud
      const a = rr() * 6.283, d = 185 + rr() * 80, h = 18 + rr() * 30; if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue;
      const m = new THREE.Mesh(crag, mat); m.position.set(Math.sin(a) * d, -14 + h * 0.5, Math.cos(a) * d - 80); m.scale.set(h * 0.55, h, h * 0.6); m.rotation.y = rr() * 3; g.add(m);
    }
    this.scene.add(g); this.backdrop = g;
  }

  // ---------------- banners: red and gold, hung from the walls, flogged by the wind (one mesh, moved in the shader) ----------------
  _banners() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const c = cv.getContext('2d');
    const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#6e1012'); gr.addColorStop(1, '#8a1a18'); c.fillStyle = gr; c.fillRect(0, 0, 64, 256);
    c.fillStyle = '#d4a03a'; c.fillRect(0, 0, 64, 10); c.fillRect(0, 0, 5, 236); c.fillRect(59, 0, 5, 236); c.fillRect(0, 196, 64, 6);
    c.strokeStyle = '#d4a03a'; c.lineWidth = 3; c.beginPath(); c.arc(32, 92, 16, 0, 6.283); c.stroke(); c.beginPath(); c.arc(32, 92, 6, 0, 6.283); c.fill();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; c.beginPath(); c.moveTo(32 + Math.cos(a) * 19, 92 + Math.sin(a) * 19); c.lineTo(32 + Math.cos(a) * 26, 92 + Math.sin(a) * 26); c.stroke(); }
    c.fillRect(16, 140, 32, 3); c.fillRect(22, 150, 20, 3);
    c.clearRect(0, 202, 64, 54); c.fillStyle = '#8a1a18'; c.beginPath(); c.moveTo(0, 202); c.lineTo(64, 202); c.lineTo(64, 252); c.lineTo(32, 226); c.lineTo(0, 252); c.closePath(); c.fill(); // a swallowtail
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const geos = [];
    for (const b of this.bannerList) {
      const g = new THREE.PlaneGeometry(b.w, b.h, 2, 10); g.translate(0, -b.h / 2, 0.06);
      const n = g.attributes.position.count, hang = new Float32Array(n), ph = new Float32Array(n);
      for (let i = 0; i < n; i++) { hang[i] = -g.attributes.position.getY(i) / b.h; ph[i] = b.x * 0.7 + b.z * 0.3; }
      g.setAttribute('aHang', new THREE.BufferAttribute(hang, 1)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
      g.applyMatrix4(M4(b.x, b.y, b.z, b.ry)); geos.push(g);
    }
    if (!geos.length) return;
    const U = this.bannerU = { uT: { value: 0 } };
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide, alphaTest: 0.5 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = U.uT;
      sh.vertexShader = 'uniform float uT; attribute float aHang; attribute float aPh;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = vec3( position );
        float k = pow( aHang, 1.4 );
        float w = sin( uT * 2.3 + aPh + aHang * 3.1 ) * 0.55 + sin( uT * 5.1 + aPh * 1.7 + aHang * 6.0 ) * 0.2;
        transformed += objectNormal * k * ( 0.32 + 0.22 * w );
        transformed.y += k * 0.08 * sin( uT * 3.3 + aPh );`);
    };
    const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); this.bannerMesh = m;
  }

  // ---------------- the portcullises: the gate court's two, and the keep's (the boss gate) ----------------
  _ports() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2c2d31, roughness: 0.55, metalness: 0.8, flatShading: true });
    const mk = (x, z, w, h, y0, lift) => {
      const geometry = this._grille(w, h);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      const m = new THREE.Mesh(geometry, mat);
      m.castShadow = true;
      m.position.set(x, y0 + lift, z);
      this.scene.add(m);
      return { m, bottom: min.y, top: max.y, y0, y1: y0 + lift, cur: y0 + lift, open: true };
    };
    this.ports = { A: mk(-9, -35.3, 3.3, 3.9, 2.6, 3.5), B: mk(-6, -48.9, 3.3, 3.9, 2.6, 3.4), K: mk(0, -140.7, 4.5, 5.6, 12.6, 5.0) };
    this.ports.B.open = false; this.ports.B.cur = this.ports.B.y0; this.ports.B.m.position.y = this.ports.B.y0;
  }
  setPort(name, open) { const P = this.ports[name]; if (!P || P.open === open) return; P.open = open; if (name !== 'K' && !open) this.portBoxes[name].on = true; this.portEvent = { name, open }; }
  _portsTick(dt) {
    this.setPort('K', !this.gate.on);
    for (const k in this.ports) {
      const P = this.ports[k], want = P.open ? P.y1 : P.y0;
      P.cur = P.open ? Math.min(want, P.cur + dt * 1.6) : Math.max(want, P.cur - dt * 11);
      P.m.position.y = P.cur;
      if (k !== 'K' && P.open && P.cur > P.y0 + 2.4) this.portBoxes[k].on = false;
    }
  }

  // ---------------- the storm ----------------
  _clouds() { // the sea of cloud the ridge stands in, lit from inside when the lightning goes
    const g = new THREE.PlaneGeometry(1800, 1800); g.rotateX(-Math.PI / 2);
    this.cloudU = { uT: { value: 0 }, uFlash: { value: 0 }, uFP: { value: new V3() }, uCam: { value: new V3() } };
    this.cloudSea = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.cloudU, fog: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uFlash; uniform vec3 uFP,uCam; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){ // billows lit from above, dark in the folds; the strike lights them from inside
          vec2 p=vW.xz*0.012+vec2(uT*0.005,uT*0.002);
          float v=fb(p), vx=fb(p+vec2(0.04,0.0)), vz=fb(p+vec2(0.0,0.04)), v2=fb(p*3.1+vec2(-uT*0.012,uT*0.004));
          vec3 nn=normalize(vec3((v-vx)*7.0,1.0,(v-vz)*7.0));
          float lit=clamp(0.5+0.7*dot(nn,normalize(vec3(-0.3,0.8,-0.5))),0.0,1.5);
          float dens=smoothstep(0.26,0.74,v*0.8+v2*0.32);
          vec3 col=mix(vec3(0.008,0.011,0.018),vec3(0.055,0.062,0.084)*lit,dens);
          float dist=length(vW.xz-uCam.xz);
          float fl=uFlash*(0.15+1.8*exp(-length(vW.xz-uFP.xz)*0.012));
          col+=vec3(0.35,0.42,0.62)*fl*dens*lit;
          col=mix(col,vec3(0.028,0.034,0.05),smoothstep(220.0,760.0,dist));
          gl_FragColor=vec4(col,1.0); }`,
    }));
    this.cloudSea.position.set(0, -9.5, -80); this.cloudSea.renderOrder = -5; this.scene.add(this.cloudSea);
    const bm = new THREE.ShaderMaterial({ // a bank of cloud the stair behind the keep climbs into
      uniforms: { uT: this.cloudU.uT, uFlash: this.cloudU.uFlash }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uFlash; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vUv*vec2(5.0,2.0)+vec2(uT*0.03,0.0); float v=n(p)*0.55+n(p*2.3+3.0)*0.3+n(p*5.1)*0.15;
          float e=smoothstep(0.0,0.25,vUv.x)*(1.0-smoothstep(0.75,1.0,vUv.x))*smoothstep(0.0,0.45,vUv.y)*(1.0-smoothstep(0.6,1.0,vUv.y));
          vec3 col=mix(vec3(0.05,0.058,0.078),vec3(0.11,0.12,0.15),v)+vec3(0.3,0.36,0.5)*uFlash*v;
          gl_FragColor=vec4(col,smoothstep(0.25,0.7,v)*e*0.92); }`,
    });
    for (const [y, z, w, hh] of [[38, -230, 90, 34], [44, -248, 120, 40], [30, -216, 60, 22]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), bm); m.position.set(0, y, z); m.renderOrder = 4; this.scene.add(m); }
  }
  _rain() { // streaks falling round the camera, slanted by the wind (one draw, moved in the shader)
    const N = 3600, pos = new Float32Array(N * 6), seed = new Float32Array(N * 6), end = new Float32Array(N * 2), rr = rng(77);
    for (let i = 0; i < N; i++) { const s = [rr(), rr(), rr()]; for (let k = 0; k < 2; k++) { seed.set(s, (i * 2 + k) * 3); end[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainU = { uT: { value: 0 }, uCam: { value: new V3() }, uFlash: { value: 0 } };
    const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: `uniform float uT; uniform vec3 uCam; attribute vec3 aSeed; attribute float aEnd; varying float vA;
        void main(){ vec3 box=vec3(34.0,20.0,34.0); vec3 p=aSeed*box; p.y-=uT*15.0*(0.85+aSeed.z*0.3); p.x+=uT*3.2;
          p=mod(p-uCam+box*0.5,box)-box*0.5+uCam; p+=vec3(-0.15,0.62,0.0)*aEnd;
          vA=1.0-aEnd*0.85; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: 'uniform float uFlash; varying float vA; void main(){ gl_FragColor=vec4(vec3(0.42,0.47,0.58)*(1.0+uFlash*2.5),0.2*vA); }',
    }));
    m.frustumCulled = false; m.renderOrder = 9; this.scene.add(m); this.rainMesh = m;
  }
  _bolts() { // a handful of lightning shapes, made once; a strike puts one where it falls
    const mat = this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.5, 5.0), fog: false, transparent: true, depthWrite: false });
    this.bolts = [];
    const rr = rng(31);
    for (let b = 0; b < 6; b++) {
      const parts = [];
      const branch = (x, y, z, len, rad, depth) => {
        let px = x, py = y, pz = z;
        const n = Math.round(len / 4);
        for (let i = 0; i < n; i++) {
          const nx = px + (rr() - 0.5) * 5, ny = py - len / n, nz = pz + (rr() - 0.5) * 5, dx = nx - px, dy = ny - py, dz = nz - pz, L = Math.hypot(dx, dy, dz);
          const g = new THREE.CylinderGeometry(rad, rad, L, 4, 1, true); g.translate(0, L / 2, 0);
          g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(dx / L, dy / L, dz / L))); g.translate(px, py, pz); parts.push(g);
          if (depth < 2 && rr() < 0.18) branch(nx, ny, nz, len * (0.25 + rr() * 0.2), rad * 0.55, depth + 1);
          px = nx; py = ny; pz = nz;
        }
      };
      branch(0, 0, 0, 90, 0.55, 0);
      const m = new THREE.Mesh(mergeGeometries(parts, false), mat); m.visible = false; m.frustumCulled = false; m.renderOrder = -4; this.scene.add(m); this.bolts.push(m);
    }
    this.storm = { next: 2.5, t: 9, flash: 0, bolt: null, pos: new V3(0, 0, -300), dist: 200, thunder: [], rate: 1 };
  }
  strike(x, y, z, big = false) { // a strike now, ending at (x, y, z)
    const S = this.storm, b = this.bolts[Math.floor(Math.random() * this.bolts.length)], f = this._focus || { x: 0, z: 0 };
    if (S.bolt) S.bolt.visible = false;
    const top = Math.max(70, y + 60), sc = (top - y) / 90, w = big ? 0.8 : 1.3;
    b.position.set(x, top, z); b.scale.set(sc * w, sc, sc * w); b.rotation.y = Math.random() * 6.28; b.visible = true;
    S.bolt = b; S.t = 0; S.pos.set(x, y, z); S.dist = Math.hypot(x - f.x, z - f.z);
    S.thunder.push(S.dist);
  }
  _stormTick(dt) {
    const S = this.storm; S.t += dt; S.next -= dt * S.rate;
    if (S.next <= 0) {
      S.next = 6 + Math.random() * 9;
      const f = this._focus;
      if (Math.random() < 0.2) { const P = [[0, 31.5, -172.4], [17.5, 32, -139.6], [-17.5, 32, -172.4], [0, 18, -95], [-13.6, 18.5, -124.6]][Math.floor(Math.random() * 5)]; this.strike(P[0], P[1], P[2], true); }
      else { const a = Math.random() * 6.283, d = 140 + Math.random() * 220; this.strike(f.x + Math.sin(a) * d, -9, f.z + Math.cos(a) * d); }
    }
    const t = S.t; // the flash: a hard first stroke, a second, a last flicker
    S.flash = t < 1.2 ? Math.max(Math.exp(-t * 16), t > 0.13 ? 0.85 * Math.exp(-(t - 0.13) * 9) : 0, t > 0.38 ? 0.45 * Math.exp(-(t - 0.38) * 7) : 0) * (S.dist < 90 ? 1.4 : 1) : 0;
    if (S.bolt) { S.bolt.visible = t < 0.55 && (t < 0.08 || (t > 0.13 && t < 0.3) || (t > 0.38 && t < 0.5)); this.boltMat.opacity = Math.min(1, S.flash * 1.2); }
  }

  _sky(renderer) {
    this.skyU = { uT: { value: 0 }, uFlash: { value: 0 }, uFD: { value: new V3(0, 0.2, -1) } };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uFlash; uniform vec3 uFD; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){ vec3 d=normalize(vD); float y=d.y;
          vec3 col=mix(vec3(0.045,0.052,0.075),vec3(0.012,0.015,0.028),smoothstep(-0.02,0.55,y));
          vec2 p=d.xz/max(y+0.16,0.06)*1.3+vec2(uT*0.012,uT*0.005);
          float c=fb(p), c2=fb(p*2.4+vec2(4.0,uT*0.02));
          float dens=smoothstep(0.32,0.72,c*0.75+c2*0.35)*smoothstep(-0.04,0.12,y);
          vec3 cl=mix(vec3(0.03,0.035,0.05),vec3(0.085,0.092,0.115),c2);
          col=mix(col,cl,dens);
          float fd=max(dot(d,normalize(uFD)),0.0);
          col+=uFlash*(vec3(0.5,0.6,0.85)*pow(fd,5.0)*(0.3+dens*1.6)+vec3(0.06,0.075,0.11)*(0.4+dens));
          col=mix(col,vec3(0.02,0.024,0.034),1.0-smoothstep(-0.22,0.0,y));
          gl_FragColor=vec4(col,1.0); }`,
    });
    this.skyMat = mat;
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
    this.scene.add(sky);
    try {
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pm.fromScene(es, 0.04).texture; this.scene.environmentIntensity = 1.6; pm.dispose();
    } catch (e) { console.warn('env map failed', e); }
  }
  _lights() {
    super._lights();
    this.hemi.color.set(0x5a7cc0); this.hemi.groundColor.set(0x2a2d36); // the wet stone throws back a little of the sky
    this.moon.color.set(0xa6c2ff);
  }
  setArenaFires(on) { super.setArenaFires(on); for (const f of this.courtLamps || []) f.light.prio = on ? 1.0 : 2.6; } // once the court's fires are up, its lamps give way to them
  _atmos() { // a notch above black between the flashes: floor, treads and wall edges read without the lightning
    return [
      { fog: new THREE.Color(0x141b2a), d: 0.0105, hemi: 3.0, moon: 6.0, vol: 0.011 },
      { fog: new THREE.Color(0x141b2a), d: 0.013, hemi: 3.1, moon: 6.2, vol: 0.012 },
      { fog: new THREE.Color(0x151b2a), d: 0.012, hemi: 3.1, moon: 6.4, vol: 0.011 },
      { fog: new THREE.Color(0x161a2b), d: 0.01, hemi: 3.1, moon: 6.4, vol: 0.01 },
    ];
  }
  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA12.x, ARENA12.y + 0.06, ARENA12.z, 24, 0x3554a0);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, ARENA12.y + 2.4, -141.6, 4.6, 4.6);
    const geos = []; // puddles: dark mirrors of the sky on the paving
    for (const [x, z, rad] of this.puddles) { const g = new THREE.CircleGeometry(1, 14), p = g.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 0.75 + 0.35 * noise2(Math.cos(a) * 2 + x, Math.sin(a) * 2 + z); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } g.scale(rad, rad, 1); g.rotateX(-Math.PI / 2); g.translate(x, this.height(x, z) + 0.012, z); geos.push(g); }
    const m = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.06, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true; this.scene.add(m);
  }

  update(dt, focus, camera) {
    this._focus = focus;
    super.update(dt, focus, camera);
    const t = this.time;
    this._stormTick(dt); this._portsTick(dt);
    const S = this.storm, fl = S.flash;
    this.hemi.intensity *= 1 + fl * 1.6; this.moon.intensity *= 1 + fl * 2.2;
    this.skyU.uT.value = t; this.skyU.uFlash.value = fl; this.skyU.uFD.value.set(S.pos.x - camera.position.x, S.pos.y + 40 - camera.position.y, S.pos.z - camera.position.z);
    this.cloudU.uT.value = t; this.cloudU.uFlash.value = fl; this.cloudU.uFP.value.copy(S.pos); this.cloudU.uCam.value.copy(camera.position);
    this.cloudSea.position.x = Math.round(camera.position.x / 50) * 50;
    this.rainU.uT.value = t; this.rainU.uCam.value.copy(camera.position); this.rainU.uFlash.value = fl;
    if (this.bannerU) this.bannerU.uT.value = t;
  }
  _ambient(dt, focus, zn, fx) {
    const R = Math.random;
    if (R() < dt * 10) { // spray off the rain where it hits the stone
      const x = focus.x + (R() - 0.5) * 14, z = focus.z + (R() - 0.5) * 14;
      if (this.walkSd(x, z) < 0) fx.add.spawn({ x, y: this.height(x, z) + 0.04, z, vx: (R() - 0.5) * 0.6, vy: 0.8 + R() * 0.6, vz: (R() - 0.5) * 0.6, life: 0.25, s0: 0.05, s1: 0.02, r: 0.4, g: 0.46, b: 0.6, a: 0.6, grav: 8 });
    }
    if (zn < 3 && R() < dt * 2.6) { // cloud blowing over the walls
      const x = focus.x - 20 + R() * 8, z = focus.z + (R() - 0.5) * 36;
      fx.alpha.spawn({ x, y: focus.y + 2 + R() * 8, z, vx: 3.5 + R() * 2, vy: (R() - 0.5) * 0.3, vz: (R() - 0.5) * 0.8, life: 9, s0: 4, s1: 8, r: 0.12, g: 0.14, b: 0.18, a: 0.05 });
    }
    if (zn === 3 && R() < dt * 4) { // sparks off the braziers carried round the court
      const a = R() * 6.28, d = 12 + R() * 1.5;
      fx.add.spawn({ x: ARENA12.x + Math.sin(a) * d, y: ARENA12.y + 2 + R() * 1.5, z: ARENA12.z + Math.cos(a) * d, vx: 2 + R(), vy: 0.6 + R(), vz: (R() - 0.5), life: 1.4, s0: 0.06, s1: 0.02, r: 1.6, g: 0.7, b: 0.25, a: 0.9 });
    }
  }
}
