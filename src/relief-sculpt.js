// Small rigid carvings in joint space. The rig batches the resulting surfaces by material.
import * as THREE from 'three';
import { pleatGeometry } from './body.js';
import { part, oval, plate, sweepPart } from './cast-sculpt.js';

export { oval };

// Section rows are [height, half-width, half-depth, forward offset].
export function loft(parent, mat, rows, sides = 18) {
  return sweepPart(parent, mat, rows.map(([y, w, d, z = 0]) => [0, y, z, w, d]), { around: sides, along: 1, cap: 0 });
}

// A pointed crest, a cheek plane, a shoulder tile. Every outline vertex can follow its own depth.
export function relief(parent, mat, outline, ridge) {
  const points = [];
  const center = new THREE.Vector3(...ridge);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const winding = (a[0] - center.x) * (b[1] - center.y) - (a[1] - center.y) * (b[0] - center.x);
    if (winding < 0) points.push(...b, ...a, ...ridge);
    else points.push(...a, ...b, ...ridge);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.computeVertexNormals();
  return part(parent, geo, mat);
}

// Finite tapered strokes for hair, chased metal, folded bindings and paint.
export function stroke(parent, mat, path, radii, sides = 6) {
  const stations = path.map((p, i) => [...p, radii[i]]);
  return sweepPart(parent, mat, stations, { around: sides, along: 3, cap: 0.3 });
}

export function ring(parent, mat, x, y, z, r, wire, sx = 1, sy = 1) {
  const m = part(parent, new THREE.TorusGeometry(r, wire, 6, 28), mat, x, y, z);
  m.scale.set(sx, sy, 1);
  return m;
}

export function panel(parent, mat, x, y, z, width, height, folds = 5, flare = 1.4) {
  return part(parent, pleatGeometry(width, height, folds, flare), mat, x, y, z);
}

export function eyes(head, M, eye, spacing = 0.05, tilt = 0, level = 0.125) {
  for (const s of [-1, 1]) {
    oval(head, M.hair, s * spacing, level, 0.107, 0.044, 0.021, 0.023, s * tilt);
    oval(head, eye, s * spacing, level, 0.125, 0.027, 0.011, 0.012, s * tilt);
    oval(head, M.hair, s * spacing, level, 0.136, 0.006, 0.011, 0.004);
  }
}

// Woven front panel with a contrasting selvedge, alternating diamonds and bands across the hem.
// The cached texture is independent of the instance's hit flash and phase colours.
const weaves = new Map();
export function woven(rig, field, border, thread) {
  const key = [field, border, thread].join('-');
  if (!weaves.has(key)) {
    const size = 64, pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const edge = Math.min(x, size - x - 1), hem = y < 14, band = edge < 9;
      const diamond = Math.abs(x % 12 - 6) + Math.abs(y % 16 - 8) === 5;
      const yarn = edge === 2 || edge === 6 || y === 3 || y === 11 || (hem && (x + y) % 8 < 2) || (!band && diamond);
      const dye = yarn ? thread : hem || band ? border : field;
      const n = (x + y) % 2 ? 4 : -4, i = 4 * (y * size + x);
      for (let c = 0; c < 3; c++) pixels[i + c] = THREE.MathUtils.clamp(((dye >> (16 - c * 8)) & 255) + n, 0, 255);
      pixels[i + 3] = 255;
    }
    const t = new THREE.DataTexture(pixels, size, size);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    weaves.set(key, t);
  }
  const mat = new THREE.MeshStandardMaterial({ map: weaves.get(key), roughness: 0.94, side: THREE.DoubleSide });
  rig.mats.push(mat);
  return mat;
}

// The guards wear the same stepped gateway as the brothers, stamped on cheaper fittings.
export function gateMark(parent, M, x, y, z, size) {
  const outline = [[-1, -0.5], [-1, 0.57], [-0.65, 0.57], [-0.65, 0.17], [-0.25, 0.17], [-0.25, 0.82],
    [0.25, 0.82], [0.25, 0.17], [0.65, 0.17], [0.65, 0.57], [1, 0.57], [1, -0.5]];
  plate(parent, M.gold, outline.map(([u, v]) => [x + size * u, y + size * v]), () => z, 0.004);
}
