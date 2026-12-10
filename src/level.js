// The level: Shmashana (burning ground) → banyan path → temple forecourt → the Vāv (stepwell) → sunken sanctum.
// Collision is 2D (a union of walkable shapes minus obstacles) plus a height function; stairs are ramps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { stoneTextures, grainTexture, mandalaTexture, moonTexture } from './tex.js';
import { rng, fbm, noise2, clamp, lerp, sat, smooth, twinMaterial } from './util.js';
import { keepsakeMesh } from './keepsakes.js';
import { COCONUT_FROND } from './palm-fronds.js';

const V3 = THREE.Vector3;
const sightRay = new THREE.Ray(), sightBox = new THREE.Box3(), sightHit = new V3();
export const MOON_DIR = new V3(0.52, 0.6, -0.61).normalize();
export const ARENA = { x: 0, z: -133, r: 12.5, y: -9 };
const SKY_GLSL = `vec3 skyCol(vec3 d, vec3 uMoon, vec3 uGlow){ float h=d.y;
  vec3 col=mix(vec3(0.085,0.075,0.14),vec3(0.03,0.045,0.12),smoothstep(-0.02,0.22,h));
  col=mix(col,vec3(0.006,0.011,0.035),smoothstep(0.15,0.85,h));
  float gd=max(dot(normalize(vec3(d.x,0.0,d.z)+vec3(1e-5,0.0,0.0)),uGlow),0.0);
  col+=vec3(0.85,0.27,0.08)*pow(gd,2.5)*(1.0-smoothstep(-0.05,0.4,h))*0.75+vec3(0.3,0.08,0.2)*pow(gd,1.2)*(1.0-smoothstep(0.0,0.6,h))*0.22;
  float m=max(dot(d,uMoon),0.0); col+=vec3(0.3,0.38,0.6)*pow(m,60.0)*0.5+vec3(0.08,0.11,0.2)*pow(m,5.0)*0.35;
  return col; }`;

// ---------------- batching of static geometry ----------------
const _c = new THREE.Color();
class Batch {
  constructor() { this.parts = {}; this.seed = 1; this.boxes = []; } // boxes: one bounding box per part, for the floating-object check
  add(key, geo, m, color, vary = 0.1, uvS = 0.25) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    const pos = g.attributes.position, n = pos.count, p = pos.array;
    // A null scale keeps the source geometry's UVs.
    const col = new Float32Array(n * 3), uv = uvS === null ? null : new Float32Array(n * 2);
    _c.set(color);
    const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, key];
    for (let i = 0; i < p.length; i += 3) { if (p[i] < bb[0]) bb[0] = p[i]; if (p[i + 1] < bb[1]) bb[1] = p[i + 1]; if (p[i + 2] < bb[2]) bb[2] = p[i + 2]; if (p[i] > bb[3]) bb[3] = p[i]; if (p[i + 1] > bb[4]) bb[4] = p[i + 1]; if (p[i + 2] > bb[5]) bb[5] = p[i + 2]; }
    this.boxes.push(bb);
    for (let i = 0; i < n; i += 3) {
      const a = i * 3;
      const ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2];
      const vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2];
      const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
      const s = Math.sin(this.seed++ * 12.9898) * 43758.5453, fv = 1 + ((s - Math.floor(s)) - 0.5) * vary * 2;
      for (let k = 0; k < 3; k++) {
        const x = p[a + k * 3], y = p[a + k * 3 + 1], z = p[a + k * 3 + 2];
        const st = 0.72 + 0.56 * fbm(x * 0.23 + y * 0.11, z * 0.23 - y * 0.07, 3);
        const j = (i + k) * 3;
        col[j] = _c.r * fv * st; col[j + 1] = _c.g * fv * st; col[j + 2] = _c.b * fv * st;
        if (uv) {
          const q = (i + k) * 2;
          if (ny >= nx && ny >= nz) { uv[q] = x * uvS; uv[q + 1] = z * uvS; }
          else if (nx >= nz) { uv[q] = z * uvS; uv[q + 1] = y * uvS; }
          else { uv[q] = x * uvS; uv[q + 1] = y * uvS; }
        }
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    (this.parts[key] ||= []).push(g);
  }
  build(scene, mats) {
    const out = {};
    for (const key in this.parts) {
      const merged = mergeGeometries(this.parts[key], false);
      for (const g of this.parts[key]) g.dispose();
      const mesh = new THREE.Mesh(merged, mats[key]);
      mesh.castShadow = key !== 'ground'; mesh.receiveShadow = true;
      scene.add(mesh); out[key] = mesh;
    }
    this.parts = {};
    return out;
  }
}

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
function M4(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new V3(x, y, z), _q, new V3(sx, sy, sz));
}

export { Batch, M4, SKY_GLSL };

// A mirror draws the scene in a nested render whose lights carry another state version than the main render's, so
// three.js re-derived the program of every material in it twice a frame. In the mirror each mesh draws with a twin
// (util.js) instead: only lit ones, which are those three.js checks the lights of. Shader hooks of a level's own may keep
// state per compile, so materials with one keep their own.
const lit = (m) => m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isShadowMaterial || (m.isShaderMaterial && m.lights);
export function twinMirror(water, scene) {
  const draw = water.onBeforeRender, plain = THREE.Material.prototype.onBeforeCompile, twins = new Map(), swapped = [];
  const twin = (m) => { let t = twins.get(m); if (!t) twins.set(m, t = lit(m) && m.onBeforeCompile === plain ? twinMaterial(m) : m); return t; };
  water.onBeforeRender = function (...a) {
    scene.traverseVisible((o) => { if (o.material && o !== water) { swapped.push(o, o.material); o.material = Array.isArray(o.material) ? o.material.map(twin) : twin(o.material); } });
    try { draw.apply(this, a); } finally { for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1]; swapped.length = 0; }
  };
}

export class Level {
  constructor(scene, fx, renderer, quality = {}) {
    this.scene = scene; this.fx = fx; this.q = Object.assign({ grass: 2.2, shadow: 4096, reflect: true }, quality);
    this.circles = []; this.boxes = [];
    this.fires = []; this.shrines = []; this.pickups = []; this.hints = [];
    this.time = 0;
    this._init();
    this.boxes.push(this.gate);
    this._build(renderer);
  }
  // Level data: walkable shapes, the boss gate and the arena. A level overrides this, the height functions and _build.
  _init() {
    this.arena = ARENA;
    this.pathPts = [[0, -9], [3, -20], [-3, -32], [0, -44], [0, -49]];
    this.shapes = [
      { t: 'c', x: 0, z: 0, r: 11, pad: 3 },
      { t: 'p', pts: this.pathPts, w: 3.4, pad: 2.5 },
      { t: 'r', x0: -15, x1: 15, z0: -70, z1: -46, pad: -0.2 },
      { t: 'r', x0: -21.5, x1: -13.5, z0: -61.6, z1: -57.4, pad: -0.2 },
      { t: 'r', x0: -2.7, x1: 2.7, z0: -77, z1: -68, pad: -0.2 },
      { t: 'r', x0: -8, x1: 8, z0: -117, z1: -73.5, pad: -0.25 },
      { t: 'r', x0: -2.1, x1: 2.1, z0: -123, z1: -115.5, pad: -0.2 },
      { t: 'c', x: ARENA.x, z: ARENA.z, r: ARENA.r, pad: 0.6 },
    ];
    this.gate = { on: false, x0: -2.6, x1: 2.6, z0: -120.3, z1: -119.5, top: 99, dyn: true };
  }

  // ---------------- collision ----------------
  _sd(s, x, z) {
    if (s.t === 'c') return Math.hypot(x - s.x, z - s.z) - s.r;
    if (s.t === 'r') {
      const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1);
      return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
    }
    let best = 1e9; const P = s.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
      const t = sat(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
      const d = Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t));
      if (d < best) { best = d; s._nx = ax + (bx - ax) * t; s._nz = az + (bz - az) * t; }
    }
    return best - s.w;
  }
  _clampInto(s, p, r) {
    if (s.t === 'c') {
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-5, m = Math.max(0.01, s.r - r);
      if (d > m) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; }
    } else if (s.t === 'r') {
      p.x = clamp(p.x, Math.min(s.x0 + r, (s.x0 + s.x1) / 2), Math.max(s.x1 - r, (s.x0 + s.x1) / 2));
      p.z = clamp(p.z, Math.min(s.z0 + r, (s.z0 + s.z1) / 2), Math.max(s.z1 - r, (s.z0 + s.z1) / 2));
    } else {
      this._sd(s, p.x, p.z);
      const dx = p.x - s._nx, dz = p.z - s._nz, d = Math.hypot(dx, dz) || 1e-5, m = Math.max(0.01, s.w - r);
      if (d > m) { p.x = s._nx + dx / d * m; p.z = s._nz + dz / d * m; }
    }
  }
  _obstacles(p, r) {
    for (const c of this.circles) {
      const dx = p.x - c.x, dz = p.z - c.z, m = c.r + r;
      if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-4; p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const b of this.boxes) {
      if (b.dyn && !b.on) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
      let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { // centre inside: push out along the shallowest axis
        const l = p.x - b.x0, rr = b.x1 - p.x, n = p.z - b.z0, f = b.z1 - p.z, m = Math.min(l, rr, n, f);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  resolve(p, r) {
    this._obstacles(p, r);
    let best = null, bs = 1e9;
    for (const s of this.shapes) { const sd = this._sd(s, p.x, p.z) + r; if (sd <= 0) { best = null; bs = sd; break; } if (sd < bs) { bs = sd; best = s; } }
    if (best) { this._clampInto(best, p, r); this._obstacles(p, r); }
  }
  walkSd(x, z) { let m = 1e9; for (const s of this.shapes) m = Math.min(m, this._sd(s, x, z)); return m; }
  inside(x, z, r = 0) { return this.walkSd(x, z) + r <= 0; }

  sightClear(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const horizontalSq = dx * dx + dz * dz, lengthSq = horizontalSq + dy * dy;
    if (lengthSq === 0) return true;
    const length = Math.sqrt(lengthSq), lowY = Math.min(a.y, b.y);
    sightRay.origin.copy(a);
    sightRay.direction.set(dx, dy, dz).multiplyScalar(1 / length);
    // Authored walls extend up to their collision top. The lower bound can sit below the whole sight segment.
    for (const wall of this.boxes) {
      if ((wall.dyn && !wall.on) || lowY >= wall.top) continue;
      sightBox.min.set(wall.x0, lowY - 1, wall.z0);
      sightBox.max.set(wall.x1, wall.top, wall.z1);
      if (sightBox.containsPoint(a) || (sightRay.intersectBox(sightBox, sightHit) && sightHit.distanceToSquared(a) < lengthSq)) return false;
    }
    for (const post of this.circles) {
      if (lowY >= post.top) continue;
      // Find the closest point to the post on the portion of the segment below its top.
      const tTop = dy === 0 ? 0 : (post.top - a.y) / dy;
      const from = dy < 0 ? Math.max(0, tTop) : 0;
      const to = dy > 0 ? Math.min(1, tTop) : 1;
      const x = a.x - post.x, z = a.z - post.z;
      const t = clamp(-(x * dx + z * dz) / (horizontalSq || 1), from, to);
      if ((x + dx * t) ** 2 + (z + dz * t) ** 2 < post.r ** 2) return false;
    }
    const steps = Math.max(2, Math.ceil(length / 0.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.terrainBlocksSight(a.x + dx * t, a.y + dy * t, a.z + dz * t)) return false;
    }
    return true;
  }
  terrainBlocksSight(x, y, z) { return y < this.ground(x, z) - 0.05; }

  camOK(x, y, z) {
    let ok = false;
    for (const s of this.shapes) if (this._sd(s, x, z) <= s.pad) { ok = true; break; }
    if (!ok) return false;
    for (const c of this.circles) { if (c.r < 0.4 || y > c.top) continue; if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.2) ** 2) return false; }
    for (const b of this.boxes) { if (b.dyn || y > b.top) continue; if (x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return false; }
    return y > this.height(x, z) + 0.3;
  }
  camRay(a, b) { // furthest clear fraction along a→b
    const N = 18; let last = 0;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      if (!this.camOK(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) break;
      last = t;
    }
    return last;
  }

  // ---------------- height ----------------
  terrain(x, z) {
    if (z < -45.5) return 0;
    let sd = Math.min(this._sd(this.shapes[0], x, z), this._sd(this.shapes[1], x, z));
    const out = smooth(sat(sd / 7)), sea = this.seaK(x, z);
    const n = fbm(x * 0.07 + 3.1, z * 0.07 + 1.7, 4);
    const h = out * lerp(0.5 + n * 3.4, -2.5, sea) + (noise2(x * 0.33, z * 0.33) - 0.5) * 0.2 * (1 - out * 0.5);
    return h * (1 - smooth(sat((-39 - z) / 6)));
  }
  seaK(x, z) { return smooth(sat((-x - 12) / 9)) * smooth(sat(1.25 - Math.abs(z - 1) / 14)); }
  stepY(z) {
    if (z > -76) return 0;
    if (z > -82) return lerp(0, -3, (-76 - z) / 6);
    if (z > -90) return -3;
    if (z > -96) return lerp(-3, -6, (-90 - z) / 6);
    if (z > -104) return -6;
    if (z > -110) return lerp(-6, -9, (-104 - z) / 6);
    return -9;
  }
  height(x, z) {
    if (z < -73) return this.stepY(z);
    if (x > 9.5 && x < 15.5 && z < -54) {
      if (z <= -58 && z > -66) return 1.5;
      if (x > 11 && z > -58) return lerp(0, 1.5, (-54 - z) / 4);
    }
    return this.terrain(x, z);
  }
  zone(z) { return z > -45 ? 0 : z > -73 ? 1 : z > -119 ? 2 : 3; }
  wet(x, z) { return this.zone(z) === 3; }           // shallow water underfoot: splashes
  surface(x, z) { return this.zone(z); }             // what a footstep sounds like: 0 earth, else stone
  arrowStop(x, y, z) { return false; }               // true where a wall would stop an arrow
  arrowCoverFraction(a, b) {
    const cover = this.pavilionCover;
    if (!cover) return null;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const horizontalSq = dx * dx + dz * dz, length = Math.sqrt(horizontalSq + dy * dy);
    if (!length) return null;
    sightRay.origin.copy(a);
    sightRay.direction.set(dx, dy, dz).multiplyScalar(1 / length);
    let first = Infinity;
    for (const [x0, y0, z0, x1, y1, z1] of cover.bull) {
      sightBox.min.set(x0, y0, z0);
      sightBox.max.set(x1, y1, z1);
      if (sightBox.containsPoint(a)) return 0;
      if (sightRay.intersectBox(sightBox, sightHit)) first = Math.min(first, a.distanceTo(sightHit) / length);
    }
    // Intersect each finite pillar by overlapping its height interval with the circle's entry and exit.
    for (const post of cover.posts) {
      let enter = 0, exit = Math.min(1, first);
      if (dy === 0) {
        if (a.y < 0.3 || a.y > post.top) continue;
      } else {
        const bottom = (0.3 - a.y) / dy, top = (post.top - a.y) / dy;
        enter = Math.max(enter, Math.min(bottom, top));
        exit = Math.min(exit, Math.max(bottom, top));
      }
      const x = a.x - post.x, z = a.z - post.z, offset = x * x + z * z - post.r ** 2;
      if (horizontalSq === 0) {
        if (offset > 0) continue;
      } else {
        const projection = -(x * dx + z * dz), discriminant = projection ** 2 - horizontalSq * offset;
        if (discriminant < 0) continue;
        const root = Math.sqrt(discriminant);
        enter = Math.max(enter, (projection - root) / horizontalSq);
        exit = Math.min(exit, (projection + root) / horizontalSq);
      }
      if (enter <= exit) first = enter;
    }
    return first <= 1 ? first : null;
  }
  ground(x, z) { return this.height(x, z); }         // where a prop would rest, for the floating-object check
  ambience(zn) { return zn; }                        // which night sounds: 0 loud crickets, 1 quiet, 2 dripping stone, 3 none

  // ---------------- construction ----------------
  _mats() {
    const st = stoneTextures(), grain = grainTexture();
    return this.mats = {
      stone: new THREE.MeshStandardMaterial({ vertexColors: true, map: st.map, normalMap: st.nrm, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.94, flatShading: true }),
      ground: new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, flatShading: true }),
      bark: new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, flatShading: true }),
      leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.85, flatShading: true }),
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }),
    };
  }
  // Building blocks shared by every level: primitives that go into the batch B, and the props made from them.
  // r is the level's random stream; nothing here draws from it until a prop is placed.
  _kit(B, r) {
    const UB = new THREE.BoxGeometry(1, 1, 1);
    const box = (key, col, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, vary) => B.add(key, UB, M4(x, y + h / 2, z, ry, w, h, d, rx, rz), col, vary);
    const cyl = (key, col, x, y, z, rt, rb, h, seg = 8, ry = 0, rx = 0, rz = 0) => B.add(key, new THREE.CylinderGeometry(rt, rb, h, seg), M4(x, y + h / 2, z, ry, 1, 1, 1, rx, rz), col);
    const blob = (key, col, x, y, z, rad, sy = 1, det = 1, sx = 1, sz = 1, ry = 0) => B.add(key, new THREE.IcosahedronGeometry(rad, det), M4(x, y, z, ry, sx, sy, sz), col, 0.16);
    const C = { sand: 0xa85a3c, sandD: 0x7e432e, gran: 0x8c8c90, granD: 0x6a6a70, tile: 0x9a4426, wood: 0x3b2a1e, beach: 0x8a7a5e, basalt: 0x5d5f66, basaltD: 0x44464c, moss: 0x4a5a44, earth: 0x4a3d30, ash: 0x5f5b57, bark: 0x3a2d24, leaf: 0x1f3324, leaf2: 0x29402a, gold: 0xb8893a, char: 0x1a1512, red: 0x7a1e1c, saffron: 0xc0621c };
    const circle = (x, z, rad, top = 99) => this.circles.push({ x, z, r: rad, top });
    const wall = (x0, x1, z0, z1, top = 99) => this.boxes.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), top });

    // ---- pillar (lathe) ----
    const pillarGeos = {};
    const pillar = (x, y, z, h, col = C.gran, s = 1, collide = true, key = 'stone') => {
      const hk = Math.round(h / s * 10);
      if (!pillarGeos[hk]) {
        const H = hk / 10, pts = [], P = (rr, yy) => pts.push(new THREE.Vector2(rr, yy));
        P(0.001, 0.28); P(0.36, 0.28); P(0.36, 0.5); P(0.29, 0.58); P(0.29, H * 0.42); P(0.35, H * 0.44); P(0.35, H * 0.5); P(0.26, H * 0.53); P(0.26, H - 0.95);
        P(0.33, H - 0.9); P(0.42, H - 0.76); P(0.42, H - 0.66); P(0.28, H - 0.58); P(0.28, H - 0.5); P(0.4, H - 0.36); P(0.001, H - 0.36);
        pillarGeos[hk] = new THREE.LatheGeometry(pts, 8);
      }
      B.add(key, pillarGeos[hk], M4(x, y, z, Math.PI / 8, s, s, s), col);
      box(key, col, x, y, z, 0.92 * s, 0.3 * s, 0.92 * s);
      box(key, col, x, y + h - 0.37 * s, z, 1.05 * s, 0.17 * s, 1.05 * s);
      box(key, col, x, y + h - 0.2 * s, z, 0.8 * s, 0.2 * s, 0.8 * s);
      if (collide) circle(x, z, 0.44 * s, y + h);
    };
    const brokenPillar = (x, y, z, h, col = C.gran) => {
      cyl('stone', col, x, y + 0.28, z, 0.3, 0.3, h, 8); box('stone', col, x, y, z, 0.92, 0.3, 0.92);
      cyl('stone', col, x, y + 0.28 + h, z, 0.2, 0.3, 0.25, 6, r() * 3, 0.25, 0.1);
      circle(x, z, 0.46, y + h + 0.5);
    };
    // ---- fire holders ----
    const addFire = (x, y, z, s, o = {}) => {
      const f = { pos: new V3(x, y, z), s, on: o.on ?? true, smoke: o.smoke ?? false, rate: o.rate ?? 55 };
      f.light = this.fx.addLight({ pos: new V3(x, y + 0.5 * s + 0.3, z), color: o.color ?? 0xff8a3c, intensity: o.intensity ?? 28, dist: o.dist ?? 17, on: f.on, prio: o.prio ?? 1, cast: o.cast ?? s >= 0.5 });
      this.fires.push(f); return f;
    };
    const lampPost = (x, z, y = null, lit = true) => {
      y ??= this.height(x, z);
      box('stone', C.granD, x, y - 0.2, z, 0.7, 0.45, 0.7); cyl('stone', C.granD, x, y + 0.25, z, 0.14, 0.2, 1.25, 8); cyl('stone', C.gran, x, y + 1.5, z, 0.34, 0.16, 0.2, 8);
      cyl('stone', C.granD, x, y + 1.7, z, 0.3, 0.34, 0.06, 8);
      circle(x, z, 0.32, y + 1.8);
      return addFire(x, y + 1.76, z, 0.55, { on: lit, intensity: 22, dist: 15 });
    };
    const brazier = (x, y, z, lit = true, o = {}) => {
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; cyl('metal', 0x3a3531, x + Math.cos(a) * 0.22, y, z + Math.sin(a) * 0.22, 0.03, 0.03, 0.95, 5, 0, Math.sin(a) * 0.22, -Math.cos(a) * 0.22); }
      cyl('metal', 0x4a3f33, x, y + 0.9, z, 0.46, 0.26, 0.3, 8);
      if (o.collide !== false) circle(x, z, 0.42, y + 1.3);
      return addFire(x, y + 1.18, z, 0.9, Object.assign({ on: lit, intensity: 34, dist: 20 }, o));
    };
    // ---- trees ----
    const tree = (x, z, s) => {
      const y = this.terrain(x, z) - 0.4, lean = (r() - 0.5) * 0.2, h = (4.6 + r() * 2.5) * s;
      cyl('bark', C.bark, x, y, z, 0.13 * s, 0.3 * s, h, 6, r() * 6, lean, lean * 0.5);
      const nb = 3 + Math.floor(r() * 3);
      for (let i = 0; i < nb; i++) {
        const a = r() * 6.28, d = r() * 1.5 * s, rad = (1.5 + r() * 1.3) * s;
        blob('leaf', r() < 0.5 ? C.leaf : C.leaf2, x + Math.cos(a) * d, y + h - 0.6 + r() * 1.6 * s, z + Math.sin(a) * d, rad, 0.62 + r() * 0.2, 1, 1, 1, r() * 6);
      }
    };
    const banyan = (x, z, s) => {
      const y = this.terrain(x, z) - 0.5, h = 6.5 * s;
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + r(), d = 0.55 * s; cyl('bark', C.bark, x + Math.cos(a) * d, y, z + Math.sin(a) * d, 0.4 * s, 0.75 * s, h, 6, r() * 6, Math.cos(a) * 0.12, Math.sin(a) * 0.12); }
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + r(); log('bark', C.bark, x + Math.cos(a) * 2.5 * s, y + h * 0.9, z + Math.sin(a) * 2.5 * s, 0.16 * s, 0.34 * s, 5.2 * s, 5, Math.PI / 2 - a, -0.2); }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.28 + r() * 0.5, d = (2 + r() * 4.2) * s;
        blob('leaf', i % 2 ? C.leaf : C.leaf2, x + Math.cos(a) * d, y + h + 0.4 + r() * 2 * s, z + Math.sin(a) * d, (2.6 + r() * 1.6) * s, 0.55, 1, 1, 1, r() * 6);
      }
      for (let i = 0; i < 16; i++) { // aerial roots
        const a = r() * 6.28, d = (1.6 + r() * 4.6) * s, rx = x + Math.cos(a) * d, rz = z + Math.sin(a) * d;
        if (this.walkSd(rx, rz) < 0.6) continue;
        const gy = this.terrain(rx, rz) - 0.2;
        cyl('bark', C.bark, rx, gy, rz, 0.035, 0.06, y + h + 0.6 - gy, 4);
      }
    };
    // Tulunadu roofs: steep terracotta tiers with wide eaves and a brass kalasha
    const hip = (x, y, z, w, d, h, col = C.tile) => B.add('stone', new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), M4(x, y + h / 2, z, 0, w / 1.414, h, d / 1.414), col, 0.16, 0.6);
    const frustum = (x, y, z, w, d, h, k, col = C.tile) => B.add('stone', new THREE.CylinderGeometry(k, 1, 1, 4, 1, false, Math.PI / 4), M4(x, y + h / 2, z, 0, w / 1.414, h, d / 1.414), col, 0.16, 0.6);
    const tiledRoof = (x, y, z, w, d, tiers = 2) => {
      const m = Math.min(w, d);
      box('stone', C.wood, x, y, z, w + 1.1, 0.16, d + 1.1);
      if (tiers === 1) { const h = m * 0.4; hip(x, y + 0.16, z, w + 1.3, d + 1.3, h); cyl('stone', C.gold, x, y + h - 0.05, z, 0.04, 0.18, 0.6, 8); return; }
      const h1 = m * 0.24, h2 = m * 0.32;
      frustum(x, y + 0.16, z, w + 1.3, d + 1.3, h1, 0.5);
      box('stone', C.sandD, x, y + 0.16 + h1, z, w * 0.5, 0.55, d * 0.5);
      box('stone', C.wood, x, y + 0.71 + h1, z, w * 0.56 + 0.7, 0.12, d * 0.56 + 0.7);
      hip(x, y + 0.83 + h1, z, w * 0.56 + 0.9, d * 0.56 + 0.9, h2);
      cyl('stone', C.gold, x, y + 0.75 + h1 + h2, z, 0.05, 0.22, 0.7, 8);
    };
    const palm = (x, z, s = 1, leanYaw = null, y0 = null) => { // coconut palm
      const la = leanYaw ?? r() * 6.28, lean = (0.25 + r() * 0.45) * (leanYaw == null ? 0.6 : 1), h = (7.5 + r() * 4) * s, seg = h / 4;
      let px = x, pz = z, py = (y0 ?? this.terrain(x, z)) - 0.4;
      for (let i = 0; i < 4; i++) {
        const t = lean * (i + 1) / 4;
        cyl('bark', 0x4a3d33, px + Math.sin(la) * Math.sin(t) * seg / 2, py, pz + Math.cos(la) * Math.sin(t) * seg / 2, 0.1 * s, 0.14 * s, seg + 0.25, 5, la, t, 0);
        px += Math.sin(la) * Math.sin(t) * seg; pz += Math.cos(la) * Math.sin(t) * seg; py += Math.cos(t) * seg;
      }
      const nf = 9 + Math.floor(r() * 3);
      for (let i = 0; i < nf; i++) {
        const a = (i / nf) * 6.283 + r() * 0.4, droop = 1.15 + r() * 0.75, len = (2.9 + r() * 1.1) * s;
        const pitch = droop - Math.PI / 2 - (i < 2 ? 0.2 : 0);
        B.add('leaf', COCONUT_FROND, M4(px, py + 0.04, pz, a, 0.66 * s, len, len, pitch), i % 2 ? 0x304831 : 0x3d5636, 0.14);
      }
      blob('bark', 0x2e2a20, px, py - 0.15, pz, 0.3 * s, 0.9, 0);
    };
    const nagaKatte = (x, z, ry) => { // serpent stones on a low platform under the trees
      const y = this.terrain(x, z) - 0.12;
      box('stone', C.granD, x, y, z, 2.7, 0.45, 1.5, ry); box('stone', C.gran, x, y + 0.45, z, 2.4, 0.12, 1.25, ry);
      for (let i = -1; i <= 1; i++) {
        const ox = Math.cos(ry) * i * 0.74, oz = -Math.sin(ry) * i * 0.74, hh = i === 0 ? 1.0 : 0.76;
        box('stone', C.basalt, x + ox, y + 0.57, z + oz, 0.42, hh, 0.15, ry);
        blob('stone', C.basalt, x + ox, y + 0.57 + hh, z + oz, 0.29, 1.05, 1, 1, 0.3, ry);
      }
      this._diya(x + Math.sin(ry) * 0.5, y + 0.62, z + Math.cos(ry) * 0.5, true);
    };
    const log = (key, col, x, yc, z, r0, r1, len, seg, ry, tilt = 0) => B.add(key, new THREE.CylinderGeometry(r0, r1, len, seg), M4(x, yc, z, ry, 1, 1, 1, Math.PI / 2 + tilt, 0), col);
    const rock = (x, z, s, col = C.basalt, yOff = 0) => { blob('stone', col, x, this.height(x, z) + s * 0.18 + yOff, z, s, 0.5 + r() * 0.3, 0, 1 + r() * 0.5, 0.8 + r() * 0.4, r() * 6); };
    const pyre = (x, z, ry, glow = true) => {
      const y = this.terrain(x, z);
      for (let l = 0; l < 3; l++) for (let i = -1; i <= 1; i++) {
        const along = l % 2 === 0;
        log('bark', C.char, x + (along ? 0 : i * 0.42) * Math.cos(ry) + (along ? i * 0.42 : 0) * Math.sin(ry), y + 0.11 + l * 0.24, z + (along ? i * 0.42 : 0) * Math.cos(ry) - (along ? 0 : i * 0.42) * Math.sin(ry), 0.12, 0.13, 1.9, 6, ry + (along ? 0 : Math.PI / 2));
      }
      circle(x, z, 1.05, y + 1);
      if (glow) { const f = addFire(x, y + 0.72, z, 0.3, { intensity: 7, dist: 9, color: 0xff4a1a, rate: 7, smoke: true, prio: 0.5 }); f.emberOnly = true; }
    };
    const wallRun = (x0, x1, z0, z1, h = 5.2, col = C.sand, y = 0) => {
      const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box('stone', col, cx, y - 0.4, cz, w, h + 0.4, d);
      box('stone', C.sandD, cx, y, cz, w + 0.3, 0.5, d + 0.3); box('stone', C.sandD, cx, y + h - 0.25, cz, w + 0.34, 0.3, d + 0.34);
      const long = Math.max(w, d), n = Math.floor(long / 1.1);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (r() < 0.12) continue; box('stone', col, w > d ? x0 + (x1 - x0) * t : cx, y + h, w > d ? cz : z0 + (z1 - z0) * t, w > d ? 0.5 : d * 0.8, 0.4 + r() * 0.15, w > d ? d * 0.8 : 0.5); }
    };
    const dhuni = (x, y, z, id, name) => this._dhuni(B, box, cyl, C, x, y, z, id, name, addFire);
    const lampTower = (x, y, z) => { this._lampTower(B, cyl, box, C, x, y, z, addFire); circle(x, z, 0.62, y + 5); };
    return { UB, box, cyl, blob, C, circle, wall, pillar, brokenPillar, addFire, lampPost, brazier, tree, banyan, hip, frustum, tiledRoof, palm, nagaKatte, log, rock, pyre, wallRun, dhuni, lampTower };
  }

  _build(renderer) {
    const scene = this.scene, r = rng(20261119), B = new Batch();
    const mats = this._mats();
    const { UB, box, cyl, blob, C, circle, wall, pillar, brokenPillar, addFire, lampPost, brazier, tree, banyan, hip, tiledRoof, palm, nagaKatte, log, rock, pyre, wallRun } = this._kit(B, r);

    // ================= terrain =================
    {
      const x0 = -52, x1 = 52, z0 = -48, z1 = 34, step = 1.0, nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, this.terrain(p.getX(i), p.getZ(i)));
      const ng = g.toNonIndexed(), pp = ng.attributes.position, col = new Float32Array(pp.count * 3);
      const cPath = new THREE.Color(0x51443a), cMoss = new THREE.Color(0x222c20), cAsh = new THREE.Color(0x66625e), cBeach = new THREE.Color(0x8a7a5e), tmp = new THREE.Color();
      for (let i = 0; i < pp.count; i += 3) {
        const cx = (pp.getX(i) + pp.getX(i + 1) + pp.getX(i + 2)) / 3, cz = (pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2)) / 3;
        const sd = Math.min(this._sd(this.shapes[0], cx, cz), this._sd(this.shapes[1], cx, cz));
        const n = fbm(cx * 0.3, cz * 0.3, 3);
        tmp.copy(cPath).lerp(cMoss, smooth(sat((sd + 2.2 + n * 2) / 3)));
        tmp.lerp(cAsh, smooth(sat(1 - Math.hypot(cx, cz) / 9)) * 0.85);
        tmp.lerp(cBeach, sat(this.seaK(cx, cz) * 1.6));
        const v = 0.8 + n * 0.45 + (r() - 0.5) * 0.12;
        for (let k = 0; k < 3; k++) { col[(i + k) * 3] = tmp.r * v; col[(i + k) * 3 + 1] = tmp.g * v; col[(i + k) * 3 + 2] = tmp.b * v; }
      }
      ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 0.3, pp.getZ(i) * 0.3);
      ng.computeVertexNormals();
      const m = new THREE.Mesh(ng, mats.ground); m.receiveShadow = true; scene.add(m);
    }

    // ================= A. Shmashana =================
    this._dhuni(B, box, cyl, C, 0, 0, 0, 'ghat', 'Homa of the Burning Ground', addFire);
    pyre(-6.6, 3.2, 0.4); pyre(6.2, -4.4, 1.2); pyre(-4.8, -6.6, 2.2, false); pyre(5.6, 5.8, 0.1, false);
    for (const [x, z, s] of [[-7.6, 1.4, 0.3], [-5.3, 4.6, 0.24], [7.4, -3.2, 0.28], [4.6, -5.6, 0.22], [-3.2, -7.4, 0.3], [6.9, 6.6, 0.26], [2.6, 7.6, 0.3]]) {
      const y = this.terrain(x, z); B.add('stone', new THREE.SphereGeometry(s, 7, 5), M4(x, y + s * 0.8, z, r() * 6, 1, 0.9, 1), 0x6a4634, 0.12); cyl('stone', 0x6a4634, x, y + s * 1.5, z, s * 0.45, s * 0.32, s * 0.3, 7);
    }
    for (let i = 0; i < 7; i++) { // hero stones around the rim
      const a = 0.5 + i * 0.83 + r() * 0.2, d = 9.6 + r() * 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (z < -7 && Math.abs(x) < 4) continue;
      const y = this.terrain(x, z), h = 0.9 + r() * 0.7;
      box('stone', C.basalt, x, y - 0.15, z, 0.62, h, 0.2, -a + Math.PI / 2 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.2, (r() - 0.5) * 0.12);
      circle(x, z, 0.36, y + h);
    }
    // tattered flags
    for (const [x, z, ry] of [[-2.6, -8.9, 0.3], [2.9, -8.6, -0.2], [8.2, 2.2, 1.2]]) {
      const y = this.terrain(x, z);
      cyl('bark', C.bark, x, y - 0.2, z, 0.035, 0.05, 4.2, 5, 0, 0.04, 0.03);
      this._flag(x, y + 3.0, z, ry, 1.5, 0.8, C.saffron);
      circle(x, z, 0.15, y + 4);
    }

    // ================= B. Banyan path =================
    banyan(12.5, 9.5, 1.25); banyan(-15.5, -18, 1.1); banyan(9.5, -14, 1.0); banyan(-9, -24, 1.15); banyan(9.5, -33, 1.1); banyan(-12, 13, 1.0); banyan(-8, -41, 0.85);
    let placed = 0;
    for (let i = 0; i < 900 && placed < 150; i++) {
      const x = -46 + r() * 92, z = -45 + r() * 76, sd = this.walkSd(x, z);
      if (sd < 2.4 || sd > 30) continue;
      if (z < -40 && Math.abs(x) < 17) continue;
      if (this.seaK(x, z) > 0.1) continue;
      if (r() < 0.24) palm(x, z, 0.9 + r() * 0.4); else tree(x, z, 0.8 + r() * 0.7);
      placed++;
    }
    for (let i = 0; i < 260; i++) { // rocks and stumps hugging the edge of the walkable ground
      const x = -30 + r() * 60, z = -45 + r() * 62, sd = this.walkSd(x, z);
      if (sd < 0.35 || sd > 2.4 || this.seaK(x, z) > 0.35) continue;
      rock(x, z, 0.35 + r() * 0.75, r() < 0.3 ? C.moss : C.basalt);
    }
    for (let i = 0; i < 520; i++) { // undergrowth just beyond the edge
      const x = -34 + r() * 68, z = -45 + r() * 68, sd = this.walkSd(x, z);
      if (sd < 0.9 || sd > 9 || this.seaK(x, z) > 0.3 || (z < -40 && Math.abs(x) < 17)) continue;
      const y = this.terrain(x, z), s0 = 0.45 + r() * 0.7, nb = 1 + Math.floor(r() * 3);
      for (let k = 0; k < nb; k++) blob('leaf', r() < 0.5 ? C.leaf : C.leaf2, x + (r() - 0.5) * s0, y + s0 * 0.35, z + (r() - 0.5) * s0, s0 * (0.6 + r() * 0.5), 0.62, 1, 1, 1, r() * 6);
    }
    for (let i = 0; i < 34; i++) { // sunken paving of the old road
      const t = i / 33, seg = Math.min(3, Math.floor(t * 4)), u = t * 4 - seg, P = this.pathPts;
      const x = lerp(P[seg][0], P[seg + 1][0], u) + (r() - 0.5) * 3.2, z = lerp(P[seg][1], P[seg + 1][1], u) + (r() - 0.5) * 1.2;
      box('stone', C.granD, x, this.terrain(x, z) - 0.07, z, 0.9 + r() * 0.9, 0.12, 0.7 + r() * 0.6, r() * 0.6 - 0.3, (r() - 0.5) * 0.06, (r() - 0.5) * 0.06);
    }
    nagaKatte(-4.7, -23.0, 1.3);
    for (const [x, z, s] of [[-16.5, -10.5, 1.1], [-19, -7.5, 1.0], [-18, 10.5, 1.15], [-20.5, 13, 0.95], [-15.5, 15, 1.05], [-22, -12, 0.9]]) palm(x, z, s, -Math.PI / 2);
    for (const [x, z] of [[-19.5, -48.5], [19.5, -50], [20.5, -62], [-26, -66], [19, -69.5], [-20, -70.5], [-24, -53]]) palm(x, z, 1.1, null, 0);
    for (const [x, z] of [[12.5, -80], [-12.8, -84], [13.2, -96], [-12.4, -101], [12.6, -111], [-13, -113]]) palm(x, z, 1.05, null, 0);
    lampPost(-2.9, -12.5); lampPost(5.9, -21.5, null, false); lampPost(-5.9, -31); lampPost(2.9, -40.5);
    brokenPillar(5.6, this.terrain(5.6, -26.5) - 0.2, -26.5, 1.6); brokenPillar(-5.4, this.terrain(-5.4, -36.5) - 0.2, -36.5, 2.3);
    // fallen column across the verge
    log('stone', C.gran, 6.2, this.terrain(6.2, -28.6) + 0.24, -28.6, 0.3, 0.3, 3.2, 8, 0.6);

    // mahadwara: laterite gatehouse into the forecourt
    for (const sx of [-1, 1]) {
      box('stone', C.sand, sx * 3.75, 0, -45.3, 1.5, 4.6, 1.9); box('stone', C.sandD, sx * 3.75, 0, -45.3, 1.8, 0.5, 2.2); circle(sx * 3.75, -45.3, 0.9, 5);
      pillar(sx * 2.95, 0, -44.1, 4.4, C.gran, 0.9);
    }
    box('stone', C.wood, 0, 4.45, -45.3, 9.4, 0.4, 2.1);
    for (let i = -4; i <= 4; i++) box('stone', C.wood, i * 1.0, 4.18, -45.3, 0.16, 0.3, 2.6);
    tiledRoof(0, 4.85, -45.3, 8.8, 2.3, 2);

    // ================= C. Forecourt =================
    box('stone', C.granD, -2.5, -0.6, -58, 39.5, 0.6, 25.6, 0, 0, 0, 0.05);
    box('stone', 0x2e2b27, -2.5, -0.35, -58, 66, 0.3, 26, 0, 0, 0, 0.05);
    const courtFloor = B.boxes.at(-1);
    for (let i = 0; i < 46; i++) { const x = -14 + r() * 28, z = -69 + r() * 22; box('stone', r() < 0.5 ? C.gran : C.granD, x, -0.02, z, 1.4 + r() * 1.6, 0.04, 1.2 + r() * 1.4, 0, 0, 0, 0.2); }
    wallRun(-16.2, -4.3, -46, -44.8); wallRun(4.3, 16.2, -46, -44.8);
    wallRun(15, 16.2, -71.2, -46); wallRun(-16.2, -15, -57.4, -46); wallRun(-16.2, -15, -71.2, -61.6);
    wallRun(-16.2, -3.6, -71.2, -70); wallRun(3.6, 16.2, -71.2, -70);
    // alcove (small side shrine)
    wallRun(-22.7, -15, -57.4, -56.2, 4.2); wallRun(-22.7, -15, -62.8, -61.6, 4.2); wallRun(-22.7, -21.5, -61.6, -57.4, 4.2);
    box('stone', C.sandD, -18.6, 4.2, -59.5, 8.4, 0.5, 6.8); tiledRoof(-18.6, 4.7, -59.5, 7.6, 6.0, 1); box('stone', C.sandD, -18.6, -0.3, -59.5, 7.4, 0.3, 4.4);
    box('stone', C.basalt, -20.9, 0, -59.5, 0.9, 1.0, 1.4); cyl('stone', C.basalt, -20.9, 1.0, -59.5, 0.26, 0.34, 0.75, 8); circle(-20.9, -59.5, 0.75, 2);
    box('stone', C.sandD, -15.6, 3.1, -59.5, 1.3, 1.1, 4.2);
    this._pickup(-19.4, 0, -59.5, 'soma');
    // pavilion with the bull of the threshold
    const postStart = this.circles.length;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pillar(sx * 2.3, 0.3, -57 + sz * 2.3, 3.5, C.gran, 1.0);
    const posts = this.circles.slice(postStart);
    box('stone', C.sandD, 0, 0, -57, 6.4, 0.3, 6.4); box('stone', C.sand, 0, 3.8, -57, 6.6, 0.4, 6.6);
    tiledRoof(0, 4.2, -57, 6.4, 6.4, 2);
    const bullStart = B.boxes.length;
    box('stone', C.basaltD, 0, 0.3, -57, 2.5, 0.45, 1.5); box('stone', C.basalt, 0, 0.75, -57.1, 1.9, 0.85, 1.0);
    blob('stone', C.basalt, 0.55, 1.72, -57.1, 0.42, 0.8, 1); box('stone', C.basalt, 1.1, 1.05, -57.1, 0.6, 0.6, 0.62, 0, 0, -0.35);
    this.pavilionCover = { bull: B.boxes.slice(bullStart), posts };
    for (const sz of [-1, 1]) B.add('stone', new THREE.ConeGeometry(0.07, 0.36, 5), M4(1.25, 1.75, -57.1 + sz * 0.22, 0, 1, 1, 1, sz * 0.5, 0), C.sand);
    circle(0, -57, 1.45, 2.2);
    brokenPillar(-9.2, 0, -50.2, 2.2); brokenPillar(-13.2, 0, -63.6, 1.2);
    this._dhuni(B, box, cyl, C, -8.8, 0, -66.6, 'court', 'Homa of the Threshold', addFire); brokenPillar(5.2, 0, -50, 3.0); pillar(-11.5, 0, -57.2, 4.2); pillar(6.5, 0, -64.8, 4.2);
    log('stone', C.gran, -7.2, 0.3, -62.4, 0.32, 0.32, 3.0, 8, 0.9); wall(-8.5, -5.9, -63.4, -61.3, 0.8);
    // archer's terrace
    box('stone', C.sand, 12.25, 0, -62, 5.5, 1.5, 8); box('stone', C.sandD, 12.25, 1.3, -62, 5.8, 0.2, 8.3);
    for (let i = 0; i < 6; i++) box('stone', i % 2 ? C.sand : C.sandD, 13, 0, -57.67 + i * 0.667 - 0.33 + 0.667 * 0 , 4, 1.5 - (i + 0.5) * 0.25, 0.667);
    wall(9.25, 9.6, -66.3, -57.8, 2.2); wall(9.25, 11.1, -58.2, -57.8, 2.2); wall(10.8, 11.1, -58, -54, 1.6); wall(9.25, 15, -66.3, -65.95, 2.2);
    box('stone', C.sandD, 9.42, 1.5, -62, 0.34, 0.55, 8.5); box('stone', C.sandD, 12.2, 1.5, -66.1, 5.6, 0.55, 0.34); box('stone', C.sandD, 10.2, 1.5, -58, 1.8, 0.55, 0.34);
    box('stone', C.sandD, 10.95, 0, -56, 0.3, 1.9, 4.0, 0, 0, 0);
    brazier(13.9, 1.5, -64.9, true, { intensity: 20, dist: 14 });
    // gate to the well + lamp towers
    for (const sx of [-1, 1]) {
      box('stone', C.sand, sx * 4.4, 0, -70.6, 1.9, 7.2, 2.2); box('stone', C.sandD, sx * 4.4, 7.2, -70.6, 2.3, 0.4, 2.6);
      hip(sx * 4.4, 7.6, -70.6, 3.1, 3.4, 1.6); cyl('stone', C.gold, sx * 4.4, 9.1, -70.6, 0.04, 0.14, 0.5, 8);
      this._lampTower(B, cyl, box, C, sx * 5.4, 0, -67.2, addFire); circle(sx * 5.4, -67.2, 0.62, 5);
    }
    box('stone', C.sand, 0, 5.2, -70.6, 7.4, 1.1, 2.0); box('stone', C.sandD, 0, 6.3, -70.6, 8.2, 0.4, 2.4); tiledRoof(0, 6.7, -70.6, 6.2, 2.2, 1);
    for (let i = -3; i <= 3; i++) box('stone', C.sandD, i * 0.95, 4.85, -69.7, 0.3, 0.35, 0.3);
    brazier(-13.2, 0, -48, true); brazier(13.2, 0, -48.2, false);

    // ================= D. The Vāv =================
    const SW = 8;
    const flight = (zTop, yTop, col) => { for (let i = 0; i < 12; i++) box('stone', i % 2 ? col : C.basaltD, 0, yTop - (i + 1) * 0.25 - 0.55 + 0.125, zTop - i * 0.5 - 0.25, SW * 2, 0.8, 0.5, 0, 0, 0, 0.06); };
    box('stone', C.granD, 0, -0.6, -73.5, SW * 2, 0.6, 5.2); flight(-76, 0, C.basalt);
    box('stone', C.basalt, 0, -3.6, -86, SW * 2, 0.6, 8); flight(-90, -3, C.basalt);
    box('stone', C.basalt, 0, -6.6, -100, SW * 2, 0.6, 8); flight(-104, -6, C.basalt);
    box('stone', C.basaltD, 0, -9.6, -114, SW * 2, 0.6, 9);
    for (const sx of [-1, 1]) {
      box('stone', C.basalt, sx * (SW + 1.2), -10, -95.2, 2.4, 11.2, 44.6, 0, 0, 0, 0.05);
      for (const yy of [0.2, -3, -6]) box('stone', C.basaltD, sx * (SW - 0.12), yy - 0.1, -95.2, 0.5, 0.42, 44.6);
      box('stone', C.sandD, sx * (SW + 0.6), 1.2, -95.2, 1.5, 0.35, 44.9);
      // galleries: pillars + beams on each landing, niches with lamps in the wall
      const tiers = [[-3, [-83.3, -86, -88.7]], [-6, [-97.3, -100, -102.7]], [-9, [-111.2, -114]]];
      for (const [ty, zs] of tiers) {
        for (const z of zs) { pillar(sx * 6.5, ty, z, 3.0, C.basalt, 0.95); box('stone', C.basaltD, sx * 7.3, ty + 2.85, z, 1.7, 0.3, 0.5); }
        box('stone', C.basaltD, sx * 6.5, ty + 3.0, (zs[0] + zs[zs.length - 1]) / 2, 0.7, 0.32, zs[0] - zs[zs.length - 1] + 1.4);
        for (let i = 0; i < zs.length - 1; i++) {
          const z = (zs[i] + zs[i + 1]) / 2;
          box('stone', 0x18181c, sx * (SW - 0.02), ty + 0.9, z, 0.3, 1.3, 0.9); box('stone', C.basaltD, sx * (SW - 0.1), ty + 2.2, z, 0.4, 0.2, 1.2);
          this._diya(sx * (SW - 0.32), ty + 0.98, z, (ty === -6 && i === 0) || (ty === -9)); box('stone', C.basaltD, sx * (SW - 0.3), ty + 0.84, z, 0.5, 0.1, 0.9);
        }
      }
      for (let i = 0; i < 9; i++) box('stone', C.basaltD, sx * (SW - 0.05), -9.5 + 0, -75 - i * 5, 0.42, 10.5, 0.7);
      // upper rim ground
      box('stone', 0x33302c, sx * 22, -0.62, -99.5, 25, 0.6, 55.5, 0, 0, 0, 0.05);
    }
    // north wall of the well with the door to the sanctum
    for (const sx of [-1, 1]) box('stone', C.basalt, sx * 5.2, -10, -118.9, 5.8, 11.2, 3.6);
    box('stone', C.basalt, 0, -4.9, -118.9, 4.6, 6.1, 3.6); box('stone', C.sandD, 0, -5.3, -117.05, 5.6, 0.5, 0.5);
    for (const sx of [-1, 1]) { pillar(sx * 2.75, -9, -116.7, 4.1, C.gran, 1.1, false); this.circles.push({ x: sx * 2.95, z: -116.7, r: 0.5, top: 0 }); }
    box('stone', C.sand, 0, -4.9, -116.7, 7.2, 0.55, 1.0);
    for (let i = 0; i < 3; i++) box('stone', C.sandD, 0, -4.35 + i * 0.4, -116.8, 5.6 - i * 1.5, 0.4, 0.8);
    box('stone', C.sandD, 0, 1.2, -118.9, 16, 0.35, 3.9);
    this._dhuni(B, box, cyl, C, -4.6, -9, -113.2, 'well', 'Homa of the Deep Stair', addFire);
    lampPost(4.2, -111.3, -9, true);
    this._pickup(6.9, -3, -84.65, 'bead');
    brazier(-5.2, 0, -74.6, true, { intensity: 22, dist: 15 }); brazier(5.2, 0, -74.6, false);
    brazier(5.4, -6, -97.2, true, { intensity: 24, dist: 15 });
    // rubble
    for (const [x, y, z, s] of [[-6.2, -3, -82.9, 0.5], [3.4, -3, -89.2, 0.4], [-2.6, -6, -103.2, 0.45], [6.6, -9, -115.6, 0.5], [-6.8, -6, -96.6, 0.4]]) blob('stone', C.basaltD, x, y + s * 0.3, z, s, 0.6, 0, 1.2, 1, r() * 6);

    // ================= E. Sanctum of the Smoke-Eyed =================
    const AX = ARENA.x, AZ = ARENA.z, AY = ARENA.y;
    B.add('stone', new THREE.CylinderGeometry(15.2, 15.2, 0.6, 40), M4(AX, AY - 0.3, AZ), C.basaltD, 0.05);
    B.add('stone', new THREE.CylinderGeometry(3.3, 3.5, 0.14, 24), M4(AX, AY + 0.07, AZ), C.gran, 0.05);
    const NS = 26;
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2 + Math.PI / NS, x = AX + Math.sin(a) * 15.4, z = AZ + Math.cos(a) * 15.4;
      const door = Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0;
      if (!door) {
        B.add('stone', UB, M4(x, AY + 5.4, z, a, 3.9, 12.4, 1.6), i % 2 ? C.basalt : C.basaltD, 0.08);
        B.add('stone', UB, M4(AX + Math.sin(a) * 14.75, AY + 2.2, AZ + Math.cos(a) * 14.75, a, 2.0, 2.6, 0.3), 0x15151a, 0.05);
        if (i % 2) { this._diya(AX + Math.sin(a) * 14.45, AY + 1.05, AZ + Math.cos(a) * 14.45, false, true); B.add('stone', UB, M4(AX + Math.sin(a) * 14.5, AY + 0.945, AZ + Math.cos(a) * 14.5, a, 0.9, 0.1, 0.5), C.basaltD, 0.08); }
      } else {
        B.add('stone', UB, M4(x, AY + 8.4, z, a, 3.9, 6.4, 1.6), C.basalt, 0.08);
      }
      const pa = (i / NS) * Math.PI * 2;
      if (!(Math.abs(Math.sin(pa)) < 0.12 && Math.cos(pa) > 0)) pillar(AX + Math.sin(pa) * 13.7, AY, AZ + Math.cos(pa) * 13.7, 5.0, C.gran, 1.3, false);
      B.add('stone', UB, M4(AX + Math.sin(a) * 13.75, AY + 5.0, AZ + Math.cos(a) * 13.75, a, 3.5, 0.5, 1.4), C.sandD, 0.08);
      B.add('stone', UB, M4(AX + Math.sin(a) * 14.3, AY + 8.3, AZ + Math.cos(a) * 14.3, a, 3.8, 0.4, 0.8), C.basaltD, 0.08);
      B.add('stone', UB, M4(AX + Math.sin(a) * 15.0, AY + 10.9, AZ + Math.cos(a) * 15.0, a, 4.0, 0.5, 2.2), C.sandD, 0.08);
      if (i % 2 === 0) pillar(AX + Math.sin(pa) * 14.5, AY + 5.5, AZ + Math.cos(pa) * 14.5, 2.8, C.basalt, 0.8, false);
    }
    // corridor walls
    for (const sx of [-1, 1]) box('stone', C.basaltD, sx * 3.0, -9.3, -119.6, 1.6, 4.6, 3.4);
    this.arenaFires = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      this.arenaFires.push(brazier(AX + Math.sin(a) * 12.9, AY, AZ + Math.cos(a) * 12.9, false, { intensity: 46, dist: 26, collide: false, color: 0xff6a2a, prio: 1.6 }));
    }

    // far temple silhouette (never reached)
    this._silhouette();

    this.partBoxes = B.boxes;
    this.meshes = B.build(scene, mats);
    this._grass(r, this.q.grass);
    this._decals(); this._water(courtFloor); this._sea(); this._sky(renderer); this._lights();
  }

  // ---------------- grass: instanced tufts that sway and part around the player ----------------
  // Outline of the walkable ground inside a box, `off` metres outside its edge: marching squares on walkSd,
  // chained into polylines of [x, z].
  _outline(x0, x1, z0, z1, off, h = 0.5) {
    const nx = Math.round((x1 - x0) / h), nz = Math.round((z1 - z0) / h), V = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) V.push(this.walkSd(x0 + i * h, z0 + j * h) - off);
    const at = (i, j) => V[j * (nx + 1) + i], pts = new Map();
    const P = (i, j, d) => { // the crossing on the edge leaving corner (i, j) along x (d = 0) or z (d = 1); neighbouring cells share it
      const k = (j * (nx + 1) + i) * 2 + d;
      if (!pts.has(k)) { const a = at(i, j), b = d ? at(i, j + 1) : at(i + 1, j), t = a / (a - b); pts.set(k, [x0 + (i + (d ? 0 : t)) * h, z0 + (j + (d ? t : 0)) * h]); }
      return k;
    };
    const segs = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j) > 0, b = at(i + 1, j) > 0, c = at(i + 1, j + 1) > 0, d = at(i, j + 1) > 0, e = [];
      if (a !== b) e.push(P(i, j, 0)); if (b !== c) e.push(P(i + 1, j, 1)); if (c !== d) e.push(P(i, j + 1, 0)); if (d !== a) e.push(P(i, j, 1));
      if (e.length === 2) segs.push(e); else if (e.length === 4) segs.push([e[0], e[1]], [e[2], e[3]]);
    }
    const adj = new Map(); for (const sg of segs) for (const k of sg) { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(sg); }
    const used = new Set(), out = [];
    for (const s0 of segs) {
      if (used.has(s0)) continue; used.add(s0);
      const line = [s0[0], s0[1]];
      for (const fwd of [true, false]) for (let cur = fwd ? line[line.length - 1] : line[0]; ;) {
        const nxt = adj.get(cur).find((sg) => !used.has(sg)); if (!nxt) break;
        used.add(nxt); cur = nxt[0] === cur ? nxt[1] : nxt[0]; if (fwd) line.push(cur); else line.unshift(cur);
      }
      out.push(line.map((k) => pts.get(k)));
    }
    return out;
  }
  _grass(r, dens) {
    const P = [], N = [], C = [], U = [], I = [];
    for (let b = 0; b < 4; b++) { // one tuft = four curved blades
      const a = b * 1.571 + r() * 1.2, ox = (r() - 0.5) * 0.12, oz = (r() - 0.5) * 0.12, h = 0.75 + r() * 0.25, w = 0.034 + r() * 0.014, lean = 0.2 + r() * 0.25;
      const sx = Math.cos(a), sz = Math.sin(a), lx = -sz, lz = sx, base = P.length / 3;
      for (const [t, ww] of [[0, 1], [0.45, 0.8], [1, 0]]) {
        const y = t * h, off = lean * t * t;
        for (const side of ww === 0 ? [0] : [-1, 1]) {
          P.push(ox + sx * w * ww * side + lx * off, y, oz + sz * w * ww * side + lz * off);
          N.push(lx * 0.35, 1, lz * 0.35); U.push(side * 0.5 + 0.5, t);
          C.push(0.03 + 0.15 * t, 0.07 + 0.24 * t, 0.03 + 0.07 * t);
        }
      }
      I.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const U3 = this.grassU = { uTime: { value: 0 }, uPlayer: { value: new V3() } };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U3.uTime; sh.uniforms.uPlayer = U3.uPlayer;
      sh.vertexShader = 'uniform float uTime; uniform vec3 uPlayer;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float gh = uv.y * uv.y;
        float wv = sin( uTime * 1.6 + mvPosition.x * 0.31 + mvPosition.z * 0.23 ) * 0.6 + sin( uTime * 2.9 + mvPosition.x * 0.9 - mvPosition.z * 0.7 ) * 0.25;
        mvPosition.x += ( 0.07 + 0.1 * wv ) * gh; mvPosition.z += 0.06 * wv * gh;
        vec2 away = mvPosition.xz - uPlayer.xz; float pd = length( away );
        float pb = ( 1.0 - smoothstep( 0.2, 1.15, pd ) ) * uv.y * step( abs( mvPosition.y - uPlayer.y ), 2.0 );
        mvPosition.xz += away / max( pd, 0.001 ) * pb * 0.4; mvPosition.y -= pb * 0.2;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    // scatter: thick and tall off the path, short and thin where you fight, none on the ash or the beach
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
        im.setColorAt(i, col.setRGB(t * (0.85 + r() * 0.5), t, t * (0.7 + r() * 0.4)));
      }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.userData.c = im.boundingSphere.center.clone();
      this.scene.add(im); this.grass.push(im); total += n;
    }
    this.grassCount = total;
  }
  _scatterGrass(r, dens, put) { // put(x, y, z, size, tint)
    const n0 = Math.floor(150000 * dens);
    for (let i = 0; i < n0; i++) {
      const x = -42 + r() * 80, z = -46.5 + r() * 76, sd = Math.min(this._sd(this.shapes[0], x, z), this._sd(this.shapes[1], x, z));
      if (sd > 15 || this.seaK(x, z) > 0.4) continue;
      const patch = fbm(x * 0.16 + 9, z * 0.16 + 4, 3);
      if (sd < 0) {
        if (Math.hypot(x, z) < 8.6 && r() < 0.93) continue;
        if (sd < -2.1 && r() < 0.86) continue;
        if (r() > 0.34 + patch * 0.5) continue;
        put(x, this.terrain(x, z), z, 0.2 + r() * 0.2, 0.75 + r() * 0.4);
      } else {
        if (r() > 0.45 + patch * 0.9) continue;
        put(x, this.terrain(x, z) - 0.03, z, 0.42 + r() * 0.5 + Math.min(sd, 6) * 0.03, 0.7 + r() * 0.5);
      }
    }
    for (let i = 0; i < Math.floor(9000 * dens); i++) { // weeds in the forecourt paving, thick along the walls
      const x = -14.8 + r() * 29.6, z = -69.8 + r() * 23.6, edge = Math.min(15 - Math.abs(x), z + 70, -46 - z);
      if (edge > 1.6 && r() < 0.975) continue;
      if (x > 9 && z < -53.5 && z > -66.5) continue;
      put(x, 0, z, 0.16 + r() * 0.22, 0.6 + r() * 0.4);
    }
    for (let i = 0; i < Math.floor(5000 * dens); i++) { // moss and weeds on the landings of the well, near the walls
      const z = -116.5 + r() * 43, x = (r() < 0.5 ? -1 : 1) * (5.6 + r() * 2.3), y = this.stepY(z);
      if (Math.abs(y - Math.round(y / 3) * 3) > 0.01) continue;
      put(x, y, z, 0.14 + r() * 0.2, 0.5 + r() * 0.35);
    }
  }
  _flag(x, y, z, ry, w, h, col) {
    const g = new THREE.PlaneGeometry(w, h, 8, 3); g.translate(w / 2, 0, 0);
    const base = g.attributes.position.array.slice();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide, flatShading: true }));
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; this.scene.add(m);
    (this.flags ||= []).push({ m, base, w, ph: x * 1.3 });
  }
  _diya(x, y, z, lit, glowOnly = false) {
    (this.diyas ||= []).push({ pos: new V3(x, y, z), lit });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8, flatShading: true }));
    m.position.set(x, y - 0.03, z); this.scene.add(m);
    if (lit && !glowOnly) this.fx.addLight({ pos: new V3(x, y + 0.2, z), color: 0xffa050, intensity: 5, dist: 7, on: true, prio: 0.45 });
  }
  _lampTower(B, cyl, box, C, x, y, z, addFire) {
    box('stone', C.granD, x, y, z, 1.3, 0.5, 1.3); cyl('stone', C.gran, x, y + 0.5, z, 0.2, 0.42, 4.2, 8);
    for (let t = 0; t < 4; t++) {
      const yy = y + 1.3 + t * 0.85, rad = 0.62 - t * 0.09;
      cyl('stone', C.granD, x, yy, z, rad, rad * 0.6, 0.1, 8);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + t * 0.5; this._diya(x + Math.cos(a) * rad * 0.9, yy + 0.16, z + Math.sin(a) * rad * 0.9, true, true); }
    }
    cyl('stone', C.gold, x, y + 4.7, z, 0.05, 0.26, 0.5, 8);
    const f = addFire(x, y + 3.0, z, 0.01, { intensity: 30, dist: 18, rate: 0, cast: true }); f.noParticles = true;
  }
  _dhuni(B, box, cyl, C, x, y, z, id, name, addFire) {
    const earth = id === 'ghat' || y == null; if (earth) y = this.terrain(x, z) - 0.05;
    box('stone', C.sandD, x, y, z, 2.3, 0.16, 2.3); box('stone', C.sand, x, y + 0.16, z, 1.75, 0.16, 1.75); box('stone', C.sandD, x, y + 0.32, z, 1.25, 0.16, 1.25);
    box('stone', C.char, x, y + 0.42, z, 0.85, 0.08, 0.85);
    for (let i = 0; i < 4; i++) B.add('bark', new THREE.CylinderGeometry(0.06, 0.07, 0.95, 6), M4(x, y + 0.555 + i * 0.05, z, i * 0.8, 1, 1, 1, Math.PI / 2, 0), C.char);
    // trishula
    const tx = x - 0.2, tz = z - 1.5;
    cyl('metal', 0x5a5650, tx, y, tz, 0.035, 0.045, 2.5, 6);
    box('metal', 0x77726a, tx, y + 2.45, tz, 0.62, 0.05, 0.05);
    for (const dx of [-0.3, 0, 0.3]) B.add('metal', new THREE.ConeGeometry(0.05, dx === 0 ? 0.75 : 0.55, 4), M4(tx + dx, y + 2.5 + (dx === 0 ? 0.37 : 0.27), tz), 0x8a8478);
    this._flag(tx, y + 2.0, tz, 0.4, 0.8, 0.34, 0xc0621c);
    this.circles.push({ x, z, r: 1.15, top: y + 0.6 }, { x: tx, z: tz, r: 0.2, top: y + 3 });
    const fire = addFire(x, y + 0.62, z, 1.15, { on: false, intensity: 44, dist: 24, smoke: true, prio: 2 });
    this.shrines.push({ id, name, pos: new V3(x, y, z), lit: false, fire, decal: null, earth });
  }
  _pickup(x, y, z, kind) {
    const g = new THREE.Group();
    g.add(keepsakeMesh(kind));
    g.position.set(x, y, z); this.scene.add(g);
    this.pickups.push({ kind, pos: new V3(x, y, z), taken: false, mesh: g });
  }
  _pickupGlints(dt, focus) {
    for (const p of this.pickups) {
      if (p.taken || p.pos.distanceToSquared(focus) > 900) continue;
      const { x, y, z } = p.pos, soma = p.kind === 'soma';
      const height = y + (soma ? 0.43 : 0.24), r = soma ? 0.74 : 1.2, g = soma ? 1.15 : 0.83, b = soma ? 1.4 : 0.44;
      if (Math.random() < dt * 9) {
        const a = Math.random() * 6.28;
        this.fx.add.spawn({ x: x + Math.cos(a) * 0.12, y: height, z: z + Math.sin(a) * 0.12, vy: 0.18 + Math.random() * 0.18, life: 0.62, s0: 0.065, s1: 0.013, r, g, b, a: 0.8 });
      }
      if (Math.random() < dt * 5) this.fx.glow({ x, y: height, z }, 0.46, r, g, b, 0.42, 0.24);
    }
  }
  _silhouette() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x0a0d1a, fog: false });
    const g = new THREE.Group();
    const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
    const pyr = new THREE.ConeGeometry(1, 1, 4, 1, false, Math.PI / 4), fr = new THREE.CylinderGeometry(0.5, 1, 1, 4, 1, false, Math.PI / 4), bx = new THREE.BoxGeometry(1, 1, 1), cy = new THREE.CylinderGeometry(1, 1, 1, 6), ico = new THREE.IcosahedronGeometry(1, 0);
    // tiered, wide-eaved roofs of a coastal temple
    const shrine = (x, z, w, h) => {
      add(bx, x, h * 0.16, z, w * 1.5, h * 0.32, w * 1.5);
      add(fr, x, h * 0.43, z, w * 1.35, h * 0.22, w * 1.35);
      add(bx, x, h * 0.59, z, w, h * 0.1, w);
      add(fr, x, h * 0.72, z, w * 0.95, h * 0.16, w * 0.95);
      add(bx, x, h * 0.825, z, w * 0.55, h * 0.05, w * 0.55);
      add(pyr, x, h * 0.925, z, w * 0.6, h * 0.15, w * 0.6);
      add(cy, x, h * 1.03, z, w * 0.035, h * 0.07, w * 0.035);
    };
    shrine(0, -215, 26, 56); shrine(-42, -206, 16, 32); shrine(44, -208, 16, 34); shrine(-74, -198, 10, 19); shrine(76, -198, 10, 21);
    add(bx, 0, 3, -200, 240, 9, 30);
    add(cy, 17, 27, -192, 0.45, 54, 0.45); add(bx, 17, 50, -192, 5.5, 0.7, 0.7); add(bx, 17, 46.5, -192, 3.8, 0.6, 0.6); add(pyr, 17, 55.5, -192, 0.9, 3, 0.9); // dhvajastambha
    add(cy, -16, 13, -190, 1.1, 26, 1.1); for (let k = 0; k < 5; k++) add(cy, -16, 6 + k * 4.4, -190, 2.4 - k * 0.3, 0.5, 2.4 - k * 0.3); // deepastambha
    // dark tree line, with palms standing over it; the west is left open to the sea
    const rr = rng(5);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2, d = 150 + rr() * 50, h = 14 + rr() * 22;
      if (Math.abs(Math.sin(a)) < 0.5 && Math.cos(a) < -0.6) continue;
      if (Math.sin(a) < -0.72) continue;
      add(ico, Math.sin(a) * d, -2, Math.cos(a) * d - 60, h * 1.6, h, h * 1.6);
    }
    for (let i = 0; i < 46; i++) {
      const a = rr() * Math.PI * 2, d = 120 + rr() * 70, h = 20 + rr() * 12, x = Math.sin(a) * d, z = Math.cos(a) * d - 50;
      if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) < -0.6) continue;
      if (Math.sin(a) < -0.9) continue;
      add(cy, x, h / 2 - 2, z, 0.45, h, 0.45); add(ico, x, h - 1.5, z, 6.5, 2.2, 6.5).rotation.y = rr() * 3;
    }
    // the Western Ghats along the eastern horizon
    {
      const N = 72, pos = [], R = 760, a0 = -0.2, span = 2.75;
      const H = (a) => 34 + 62 * Math.pow(Math.max(0, Math.sin(((a - a0) / span) * Math.PI)), 0.55) * (0.5 + 0.5 * fbm(a * 3.3 + 2, 7.7, 3));
      const P = (a, y) => [Math.sin(a) * R, y, -Math.cos(a) * R - 60];
      for (let i = 0; i < N; i++) {
        const u = a0 + (i / N) * span, v = a0 + ((i + 1) / N) * span;
        pos.push(...P(u, -30), ...P(v, -30), ...P(v, H(v)), ...P(u, -30), ...P(v, H(v)), ...P(u, H(u)));
      }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: 0x0d1226, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
    }
    this.scene.add(g); this.backdrop = g;
  }
  _decal(x, y, z, size, color) { // a glowing mandala on the ground
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: this._mandala ||= mandalaTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2; this.scene.add(m); return m;
  }
  _shrineDecals() { for (const s of this.shrines) s.decal = this._decal(s.pos.x, s.pos.y + (s.earth ? 0.2 : 0.03), s.pos.z, 7.5, 0xff9a4a); }
  _veil(x, y, z, w, h) { // a curtain of smoke across a doorway
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uA: { value: 0.75 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uA; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=vUv*vec2(3.0,4.0); float v=n(p+vec2(uT*0.12,-uT*0.5))*0.5+n(p*2.3+vec2(-uT*0.2,-uT*0.8))*0.3+n(p*5.0-vec2(0.0,uT))*0.2;
          float edge=smoothstep(0.0,0.12,vUv.x)*(1.0-smoothstep(0.88,1.0,vUv.x))*(1.0-smoothstep(0.75,1.0,vUv.y));
          gl_FragColor=vec4(mix(vec3(0.02,0.025,0.035),vec3(0.2,0.19,0.2),v*v), (0.3+v*0.7)*edge*uA); }`,
    }));
    veil.position.set(x, y, z); veil.renderOrder = 5; this.scene.add(veil); return veil;
  }
  _decals() {
    this._shrineDecals();
    this.arenaDecal = this._decal(ARENA.x, ARENA.y + 0.16, ARENA.z, 23, 0xff5a2a);
    this.arenaDecal.material.opacity = 0.06;
    this.veil = this._veil(0, ARENA.y + 2.3, -119.9, 4.4, 4.6); // across the sanctum door
    // moon shaft into the sanctum
    const sg = new THREE.CylinderGeometry(5.2, 8.5, 26, 24, 1, true);
    this.shaft = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 0.085 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform float uA; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor=vec4(vec3(0.55,0.68,1.0)*f*uA*smoothstep(0.0,0.35,vY)*(1.0-smoothstep(0.5,1.0,vY))*2.0,1.0); }',
    }));
    this.shaft.position.set(ARENA.x + MOON_DIR.x * 9, ARENA.y + 12.5, ARENA.z + MOON_DIR.z * 9);
    this.shaft.lookAt(this.shaft.position.clone().add(MOON_DIR)); this.shaft.rotateX(Math.PI / 2);
    this.shaft.renderOrder = 6; this.scene.add(this.shaft);
  }
  _reflector(g) { // still water that mirrors the scene (planar reflection); g lies in the XY plane
    const shader = {
      name: 'SanctumWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uMoon: { value: MOON_DIR.clone() }, uFire: { value: 0 }, uCam: { value: new V3() } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUvp; varying vec3 vW; void main(){ vUvp=textureMatrix*vec4(position,1.0); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT,uFire; uniform vec3 uMoon,uCam; varying vec4 vUvp; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float w(vec2 p){ return n(p*1.3+uT*0.25)+n(p*2.9-uT*0.33)*0.5; }
        void main(){
          vec2 p=vW.xz; float e=0.08, a=w(p);
          vec3 N=normalize(vec3((a-w(p+vec2(e,0.0)))*0.5,1.0,(a-w(p+vec2(0.0,e)))*0.5));
          vec3 V=normalize(uCam-vW); float fr=pow(1.0-max(dot(N,V),0.0),3.0);
          vec4 uvp=vUvp; uvp.xy+=N.xz*0.05*uvp.w;
          vec3 refl=texture2DProj(tDiffuse,uvp).rgb;
          vec3 R=reflect(-V,N); float spec=pow(max(dot(R,uMoon),0.0),260.0)*2.0;
          vec3 col=refl*(0.55+fr*0.6)+vec3(0.8,0.88,1.0)*spec+vec3(1.0,0.35,0.1)*uFire*0.03*(0.6+0.4*n(p*3.0+uT));
          gl_FragColor=vec4(col,0.2+fr*0.72);
        }`,
    };
    const rw = Math.min(1920, Math.max(640, Math.round(innerWidth * 0.75))), rh = Math.max(360, Math.round(rw * innerHeight / Math.max(1, innerWidth)));
    const water = new Reflector(g, { shader, textureWidth: rw, textureHeight: rh, clipBias: 0.01, multisample: 2 });
    water.material.transparent = true; water.material.depthWrite = false;
    water.rotation.x = -Math.PI / 2; water.renderOrder = 3; this.scene.add(water); twinMirror(water, this.scene);
    return water;
  }
  _water(courtFloor) { // a film of water on the sanctum floor that mirrors the fight
    const radius = 15.2, water = this.water = this._reflector(new THREE.CircleGeometry(radius, 48));
    const center = water.position.set(ARENA.x, ARENA.y + 0.045, ARENA.z);
    const eye = new V3(), draw = water.onBeforeRender;
    const [courtX0, , courtZ0, courtX1, courtY, courtZ1] = courtFloor;
    // The whole water disk must project inside the opaque surface, with room for rounding at the edges.
    const covered = (y, x0, x1, z0, z1, near) => {
      if (eye.y - y <= near) return false;
      const t = (eye.y - y) / (eye.y - center.y), r = radius * t + 0.01;
      const x = lerp(eye.x, center.x, t), z = lerp(eye.z, center.z, t);
      return x - r > x0 && x + r < x1 && z - r > z0 && z + r < z1;
    };
    const groundHidesWater = (near) => {
      // East of the beach the terrain stays above y = -0.1 and ends flat at z = -48.
      const groundY = -0.12, z0 = -48, z1 = 34;
      const joinsCourt = courtZ0 < z0 && courtZ1 > z0 && courtY > groundY && courtY <= 0;
      // At the overlap, a ray still above the terrain is also above the court slab.
      const x0 = joinsCourt ? Math.max(-12, courtX0) : -12;
      const x1 = joinsCourt ? Math.min(52, courtX1) : 52;
      if (!covered(groundY, x0, x1, joinsCourt ? courtZ0 : z0, z1, near)) return false;
      const a = Math.floor(eye.x - near), b = Math.ceil(eye.x + near);
      const c = Math.floor(eye.z - near), d = Math.ceil(eye.z + near);
      if (a < x0 || b > x1 || c < z0 || d > z1) return false;
      // The terrain is a one-metre grid. The whole near plane must start above the nearby triangles.
      for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) {
        if (this.terrain(x, z) >= eye.y - near - 0.01) return false;
      }
      return true;
    };
    water.onBeforeRender = function (...args) {
      const camera = args[2], p = camera.projectionMatrix.elements;
      if (camera.isPerspectiveCamera && !camera.view?.enabled && !camera.filmOffset) {
        eye.setFromMatrixPosition(camera.matrixWorld);
        const near = camera.near * Math.hypot(1, 1 / p[0], 1 / p[5]);
        if (covered(courtY, courtX0, courtX1, courtZ0, courtZ1, near) || groundHidesWater(near)) return;
      }
      draw.apply(this, args);
    };
  }
  _sea() { // the Arabian Sea, west of the burning ground: a mirror for the afterglow
    const g = new THREE.PlaneGeometry(1200, 1600); g.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: false,
      uniforms: { uT: { value: 0 }, uMoon: { value: MOON_DIR }, uGlow: { value: new V3(-0.98, 0, 0.2).normalize() }, uCam: { value: new V3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT; uniform vec3 uMoon,uGlow,uCam; varying vec3 vW;
        ${SKY_GLSL}
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float w(vec2 p){ return n(p*0.32+vec2(uT*0.3,uT*0.08))+0.5*n(p*0.85-vec2(uT*0.26,-uT*0.17))+0.25*n(p*2.1+vec2(uT*0.4,0.0)); }
        void main(){
          vec3 V=normalize(uCam-vW); float dist=length(uCam-vW); vec2 p=vW.xz; float e=0.3;
          float a=w(p), k=1.5/(1.0+dist*0.035);
          vec3 N=normalize(vec3((a-w(p+vec2(e,0.0)))*k,1.0,(a-w(p+vec2(0.0,e)))*k));
          vec3 R=reflect(-V,N); R.y=abs(R.y)+0.015; R=normalize(R);
          float fr=0.05+0.95*pow(1.0-max(dot(N,V),0.0),5.0);
          vec3 col=mix(vec3(0.004,0.012,0.028),skyCol(R,uMoon,uGlow),clamp(fr*1.5+0.3,0.0,1.0));
          col+=vec3(0.9,0.95,1.0)*pow(max(dot(R,uMoon),0.0),320.0)*2.0;
          float surf=smoothstep(26.0,19.0,-vW.x)*(0.5+0.5*sin(vW.z*0.9+uT*1.3+a*4.0)); // a little foam where it meets the sand
          col+=vec3(0.10,0.13,0.17)*surf*step(0.55,n(p*1.7+uT*0.2));
          gl_FragColor=vec4(col,1.0); }`,
    }));
    this.sea.position.set(-618, -1.3, -40); this.scene.add(this.sea);
  }
  _sky(renderer) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uMoon: { value: MOON_DIR }, uGlow: { value: new V3(-0.98, 0, 0.2).normalize() } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uMoon,uGlow; varying vec3 vD;
        ${SKY_GLSL}
        void main(){ vec3 d=normalize(vD); vec3 col=skyCol(d,uMoon,uGlow);
          col=mix(col,vec3(0.02,0.025,0.045),1.0-smoothstep(-0.25,0.0,d.y));
          gl_FragColor=vec4(col,1.0); }`,
    });
    this.skyMat = mat;
    const sky = this.sky = new THREE.Group();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
    const N = 1500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(99);
    for (let i = 0; i < N; i++) {
      const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.97 + 0.03, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.2) * 1.5 + 0.12;
      pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b, b, b * (0.9 + rr() * 0.4)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(2.3, 2.25, 2.1) }));
    moon.scale.setScalar(120); moon.position.copy(MOON_DIR).multiplyScalar(440); sky.add(moon);
    sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
    this.scene.add(sky);
    // image-based ambient from the sky alone (gives the metals something to reflect)
    try {
      const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
      const pm = new THREE.PMREMGenerator(renderer);
      this.scene.environment = pm.fromScene(es, 0.04).texture; this.scene.environmentIntensity = 1.3; pm.dispose();
    } catch (e) { console.warn('env map failed', e); }
  }
  _lights() {
    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight(0x5a74b8, 0x2a1e16, 0.5); sc.add(this.hemi);
    const moon = this.moon = new THREE.DirectionalLight(0x9ab4ff, 1.5);
    moon.castShadow = true; moon.shadow.mapSize.set(this.q.shadow, this.q.shadow);
    const c = moon.shadow.camera; c.left = -34; c.right = 34; c.top = 34; c.bottom = -34; c.near = 1; c.far = 160;
    moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06;
    sc.add(moon); sc.add(moon.target);
    sc.fog = new THREE.FogExp2(0x0c1622, 0.02);
    this.zones = this._atmos();
    const Z = this.zones[0];
    this._zf = { fog: Z.fog.clone(), d: Z.d, hemi: Z.hemi, moon: Z.moon, vol: Z.vol, y: 0 };
  }
  _atmos() { // fog colour and density, sky and moon light, and haze in the moonbeams, per zone
    return [
      { fog: new THREE.Color(0x12283c), d: 0.022, hemi: 2.5, moon: 5.4, vol: 0.014 },
      { fog: new THREE.Color(0x18243f), d: 0.013, hemi: 2.2, moon: 7.0, vol: 0.009 },
      { fog: new THREE.Color(0x10282b), d: 0.018, hemi: 2.2, moon: 5.6, vol: 0.012 },
      { fog: new THREE.Color(0x1c151c), d: 0.014, hemi: 2.0, moon: 6.4, vol: 0.011 },
    ];
  }

  kindle(shrine) {
    shrine.lit = true; shrine.fire.on = true; shrine.fire.light.on = true;
  }
  setArenaFires(on) { for (const f of this.arenaFires) { f.on = on; f.light.on = on; } }

  // ---------------- per-frame ----------------
  update(dt, focus, camera) {
    this.time += dt; const t = this.time, fx = this.fx;
    // fires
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
    this._pickupGlints(dt, focus);
    if (this.flags) for (const f of this.flags) {
      const a = f.m.geometry.attributes.position.array, b = f.base;
      for (let i = 0; i < a.length; i += 3) { const u = b[i] / f.w; a[i + 2] = Math.sin(t * 2.6 + u * 5 + f.ph) * 0.14 * u + Math.sin(t * 4.1 + u * 9) * 0.04 * u; a[i + 1] = b[i + 1] - u * u * 0.16 + Math.sin(t * 2.1 + u * 4 + f.ph) * 0.04 * u; }
      f.m.geometry.attributes.position.needsUpdate = true; f.m.geometry.computeVertexNormals();
    }
    // ambient life
    const zn = this.zone(focus.z);
    this._ambient(dt, focus, zn, fx);
    // atmosphere blend
    const Z = this.zones[zn], f = this._zf, k = Math.min(1, dt * 0.9);
    f.fog.lerp(Z.fog, k); f.vol += (Z.vol - f.vol) * k; f.y += (focus.y - f.y) * Math.min(1, dt * 1.5); f.d += (Z.d - f.d) * k; f.hemi += (Z.hemi - f.hemi) * k; f.moon += (Z.moon - f.moon) * k;
    this.scene.fog.color.copy(f.fog); this.scene.fog.density = f.d; this.hemi.intensity = f.hemi; this.moon.intensity = f.moon;
    // moon shadow follows the player (snapped to reduce shimmer)
    const sx = Math.round(focus.x / 2) * 2, sy = Math.round(focus.y / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.moon.target.position.set(sx, sy, sz); this.moon.position.set(sx + MOON_DIR.x * 80, sy + MOON_DIR.y * 80, sz + MOON_DIR.z * 80);
    this.sky.position.copy(camera.position);
    this.grassU.uTime.value = t; this.grassU.uPlayer.value.copy(focus);
    for (const g of this.grass) g.visible = g.userData.c.distanceToSquared(camera.position) < 78 * 78;
    this.fx.setMoon(this.moon, MOON_DIR, f.vol, f.y);
    if (this.shaft) this.shaft.visible = !this.fx.vol;
    if (this.veil) this.veil.material.uniforms.uT.value = t;
    if (this.water) { this.water.material.uniforms.uT.value = t; this.water.material.uniforms.uCam.value.copy(camera.position); }
    if (this.sea) { this.sea.material.uniforms.uT.value = t; this.sea.material.uniforms.uCam.value.copy(camera.position); }
    if (this.arenaDecal) this.arenaDecal.rotation.z = -t * 0.02;
  }
  _ambient(dt, focus, zn, fx) { // fireflies, ash, mist, embers
    if (zn === 0 && Math.random() < dt * 7) { // fireflies
      const a = Math.random() * 6.28, d = 3 + Math.random() * 16, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d;
      fx.add.spawn({ x, y: this.terrain(x, z) + 0.4 + Math.random() * 2.2, z, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.2, vz: (Math.random() - 0.5) * 0.5, life: 3 + Math.random() * 3, s0: 0.075, s1: 0.06, r: 0.85, g: 1.3, b: 0.3, a: 0.9 });
    }
    if ((zn === 0 || zn === 1) && Math.random() < dt * 6) { // drifting ash
      const x = focus.x + (Math.random() - 0.5) * 22, z = focus.z + (Math.random() - 0.5) * 22;
      fx.alpha.spawn({ x, y: focus.y + 3 + Math.random() * 3, z, vx: 0.4 + Math.random() * 0.3, vy: -0.35 - Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.4, life: 6, s0: 0.05, s1: 0.05, r: 0.5, g: 0.5, b: 0.52, a: 0.5 });
    }
    if (zn === 2 && Math.random() < dt * 3.5) { // mist pooling in the well
      const x = (Math.random() - 0.5) * 15, z = focus.z + (Math.random() - 0.5) * 26;
      if (z < -76 && z > -117) fx.alpha.spawn({ x, y: this.stepY(z) + 0.3 + Math.random() * 0.8, z, vx: (Math.random() - 0.5) * 0.25, vz: (Math.random() - 0.5) * 0.25, life: 7, s0: 3, s1: 5.5, r: 0.2, g: 0.3, b: 0.32, a: 0.05 });
    }
    if (zn === 3 && Math.random() < dt * 5) {
      const a = Math.random() * 6.28, d = Math.random() * 12;
      fx.add.spawn({ x: ARENA.x + Math.cos(a) * d, y: ARENA.y + 0.1, z: ARENA.z + Math.sin(a) * d, vx: (Math.random() - 0.5) * 0.3, vy: 0.3 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.3, life: 4 + Math.random() * 3, s0: 0.05, s1: 0.02, r: 1.3, g: 0.5, b: 0.15, a: 0.8 });
    }
  }
}
