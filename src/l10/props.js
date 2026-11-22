// Level 10's own building stuff: 3D noise, a granite texture, rounded boulders, banana leaves and cane.
// All procedural. The boulders are the set-piece, so they get smooth normals and their own material.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm } from '../util.js';

// ---------------- 3D value noise ----------------
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => h3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ---------------- granite: coarse speckle of feldspar, quartz and mica, with weathering streaks ----------------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function graniteTextures() {
  const S = 512, c = canvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), hgt = new Float32Array(S * S), r = rng(1010);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = py * S + px;
    const n = fbm(px * 0.012, py * 0.012, 4), m = fbm(px * 0.09 + 7, py * 0.09 + 3, 3), streak = fbm(px * 0.004 + 3, py * 0.05, 3);
    let v = 0.78 + (n - 0.5) * 0.3 + (m - 0.5) * 0.18 - Math.max(0, streak - 0.55) * 0.5;
    let cr = v, cg = v * 0.97, cb = v * 0.93;
    const q = r();
    if (q < 0.022) { cr *= 0.62; cg *= 0.6; cb *= 0.62; }           // mica: dark flecks
    else if (q < 0.1) { cr *= 1.1; cg *= 1.09; cb *= 1.07; }        // quartz: pale grains
    else if (q < 0.28) { cr *= 1.06; cg *= 0.95; cb *= 0.9; }       // feldspar: pink
    img.data[i * 4] = Math.min(255, cr * 235); img.data[i * 4 + 1] = Math.min(255, cg * 235); img.data[i * 4 + 2] = Math.min(255, cb * 235); img.data[i * 4 + 3] = 255;
    hgt[i] = n * 0.6 + m * 0.3 + (q < 0.022 ? -0.05 : 0) + r() * 0.03;
  }
  x.putImageData(img, 0, 0);
  const nc = canvas(S, S), nx = nc.getContext('2d'), nimg = nx.createImageData(S, S), H = (a, b) => hgt[((b + S) % S) * S + ((a + S) % S)];
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const dx = (H(px + 1, py) - H(px - 1, py)) * 3.2, dy = (H(px, py + 1) - H(px, py - 1)) * 3.2, l = Math.hypot(dx, dy, 1), i = (py * S + px) * 4;
    nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255; nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; nimg.data[i + 3] = 255;
  }
  nx.putImageData(nimg, 0, 0);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const nrm = new THREE.CanvasTexture(nc); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.anisotropy = 4;
  return { map, nrm };
}

// ---------------- boulders ----------------
// A rounded, slightly blocky granite boulder of radius ~1 with a flattened seat. Smooth normals.
// k: blockiness (2 = sphere, 3 = rounded box); seed varies the lumps.
export function boulderGeo(seed, detail = 2, k = 2.6, lump = 0.08) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, s = seed * 13.17;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const q = Math.pow(Math.pow(Math.abs(x), k) + Math.pow(Math.abs(y), k) + Math.pow(Math.abs(z), k), 1 / k); // toward a rounded box
    x /= q; y /= q; z /= q;
    const n = 1 + (noise3(x * 1.6 + s, y * 1.6, z * 1.6 - s) - 0.5) * 2 * lump + (noise3(x * 4.3 - s, y * 4.3 + s, z * 4.3) - 0.5) * 0.035;
    x *= n; y *= n; z *= n;
    if (y < -0.62) y = -0.62 + (y + 0.62) * 0.25; // the seat it has worn into whatever it rests on
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  return g;
}
// A set of shapes to pick from, small (cheap) and hero (smoother).
export function boulderSet() {
  const tiny = [], small = [], hero = [];
  for (let i = 0; i < 5; i++) tiny.push(boulderGeo(i + 61, 1, 2.3 + (i % 3) * 0.3, 0.1));
  for (let i = 0; i < 7; i++) small.push(boulderGeo(i + 1, 2, 2.3 + (i % 4) * 0.25, 0.07 + (i % 3) * 0.02));
  for (let i = 0; i < 5; i++) hero.push(boulderGeo(i + 31, 3, 2.4 + (i % 3) * 0.3, 0.08));
  return { tiny, small, hero };
}

// ---------------- plants ----------------
// A banana leaf: a long paddle on a midrib that arches up and droops at the tip; base at the origin, along +Z, flat in XZ.
export function bananaLeafGeo() {
  const N = 7, P = [], I = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = t < 0.12 ? 0.12 + t * 2.5 : Math.sin(Math.min(1, (t - 0.02) / 0.98) * Math.PI) * 0.5 + 0.06 * (1 - t);
    const y = Math.sin(t * Math.PI * 0.8) * 0.18 - t * t * 0.38, z = t; // arch, then droop
    P.push(-w, y - w * 0.12, z, 0, y + 0.015, z, w, y - w * 0.12, z); // the blade folds down a little from the midrib
    if (i) { const a = (i - 1) * 3, b = i * 3; I.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
// One long thin grass-like blade (cane leaves), base at origin along +Z.
export function bladeGeo() {
  const P = [-0.035, 0, 0, 0.035, 0, 0, -0.03, 0.12, 0.5, 0.03, 0.12, 0.5, 0, -0.05, 1.0], I = [0, 2, 1, 1, 2, 3, 2, 4, 3];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
