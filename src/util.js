import * as THREE from 'three';

// Rendering and cosmetic geometry allocate Three.js UUIDs. Keep those draws out of seeded fights.
const nativeRandom = Math.random;
export function visualRandom(fn) {
  const saved = Math.random;
  Math.random = nativeRandom;
  try { return fn(); } finally { Math.random = saved; }
}

// three.js keeps one compiled program per material and re-derives it whenever a material is next drawn on another kind
// of mesh, or in another render (a mirror's), than last time. A twin gives one of those uses a material of its own
// that reads and writes every property of the original (its id too, so it draws in the same order): whatever game
// code sets on either is set on both. Object.create(original) would do the same, but V8 reads an object far more
// slowly once it is a prototype, so the twins share one prototype per class, of accessors.
const twinProtos = new Map(), LINKED = ['id', 'onBeforeCompile', 'customProgramCacheKey', 'onBeforeRender'];
export function twinMaterial(m) {
  m = m.twinOf || m;
  const proto = Object.getPrototypeOf(m);
  let tp = twinProtos.get(proto); if (!tp) twinProtos.set(proto, tp = Object.create(proto));
  for (const k of [...Object.keys(m), ...LINKED]) if (k !== '_listeners' && !Object.prototype.hasOwnProperty.call(tp, k)) Object.defineProperty(tp, k, { get() { return this.twinOf[k]; }, set(v) { this.twinOf[k] = v; } });
  const t = Object.create(tp); t.twinOf = m; t._listeners = undefined; return t;
}

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = (x) => clamp(x, 0, 1);
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const smooth = (t) => t * t * (3 - 2 * t);
export const remap = (x, a, b, c, d) => c + (d - c) * sat((x - a) / (b - a));

export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const dampAngle = (a, b, lambda, dt) => a + angDiff(a, b) * (1 - Math.exp(-lambda * dt));
export function turnToward(a, b, maxStep) {
  return a + clamp(angDiff(a, b), -maxStep, maxStep);
}
// yaw convention everywhere: forward = (sin(yaw), 0, cos(yaw))
export const yawOf = (dx, dz) => Math.atan2(dx, dz);

export const EASE = {
  lin: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  io: (t) => t * t * (3 - 2 * t),
  in3: (t) => t * t * t,
  out3: (t) => 1 - Math.pow(1 - t, 3),
  snap: (t) => 1 - Math.pow(1 - t, 4),
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// cheap deterministic value noise
function h2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); a *= 0.5; f *= 2.03; }
  return s;
}

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// distance between segment (a0,a1) and segment (b0,b1) in 3D
const _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3(), _r = new THREE.Vector3();
const _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3();
export function segSegDist(a0, a1, b0, b1, outA) {
  _d1.subVectors(a1, a0); _d2.subVectors(b1, b0); _r.subVectors(a0, b0);
  const a = _d1.dot(_d1), e = _d2.dot(_d2), f = _d2.dot(_r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) { s = 0; t = 0; }
  else if (a <= 1e-9) { s = 0; t = sat(f / e); }
  else {
    const c = _d1.dot(_r);
    if (e <= 1e-9) { t = 0; s = sat(-c / a); }
    else {
      const b = _d1.dot(_d2), den = a * e - b * b;
      s = den > 1e-9 ? sat((b * f - c * e) / den) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = sat(-c / a); }
      else if (t > 1) { t = 1; s = sat((b - c) / a); }
    }
  }
  _c1.copy(a0).addScaledVector(_d1, s);
  _c2.copy(b0).addScaledVector(_d2, t);
  if (outA) outA.copy(_c1);
  return _c1.distanceTo(_c2);
}
