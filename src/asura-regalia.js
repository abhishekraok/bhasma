// The two commanders of the buffalo host. Mahiṣa wears a horned ceremonial
// headdress. Cāmara has a swept horsehair crest and a short coat for riding.
import * as THREE from 'three';
import { headGeometry, pleatGeometry } from './body.js';
import { sweep } from './organic.js';

function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m);
  return m;
}
function oval(parent, mat, x, y, z, rx, ry, rz, tilt = 0) {
  const radius = Math.max(rx, ry, rz);
  const segments = radius < 0.014 ? 6 : radius < 0.06 ? 9 : 14;
  const m = part(parent, new THREE.SphereGeometry(1, segments, Math.ceil(segments / 2)), mat, x, y, z);
  m.scale.set(rx, ry, rz); m.rotation.z = tilt;
}
function cord(parent, mat, points, around = 8) {
  return part(parent, sweep(points, { around, along: 3, cap: 0.2 }), mat);
}

function face(head, M, eyes, painted) {
  part(head, headGeometry(), M.skin, 0, 0.115, 0.012);
  oval(head, M.skin, 0, 0.108, 0.124, 0.021, 0.042, 0.026);
  for (const s of [-1, 1]) {
    oval(head, M.skin, s * 0.107, 0.107, 0, 0.019, 0.037, 0.019);
    oval(head, painted ? M.cloth : M.hair, s * 0.052, 0.132, 0.099, 0.053, 0.028, 0.015, s * 0.24);
    oval(head, M.bone, s * 0.044, 0.129, 0.114, 0.03, 0.012, 0.008, s * 0.16);
    oval(head, eyes || M.hair, s * 0.043, 0.13, 0.121, 0.009, 0.01, 0.006);
    cord(head, M.hair, [[s * 0.013, 0.144, 0.119, 0.007], [s * 0.055, 0.16, 0.107, 0.011],
      [s * 0.094, 0.155, 0.073, 0.002]]);
    cord(head, M.hair, [[s * 0.008, 0.08, 0.133, 0.009], [s * 0.052, 0.072, 0.12, 0.012],
      [s * 0.086, 0.076, 0.09, 0.007], [s * 0.099, painted ? 0.1 : 0.082, 0.072, 0.001]]);
    if (painted) {
      cord(head, M.bone, [[s * 0.018, 0.104, 0.115, 0.004], [s * 0.07, 0.111, 0.098, 0.006],
        [s * 0.10, 0.139, 0.07, 0.002]]);
      part(head, new THREE.TorusGeometry(0.037, 0.007, 6, 16), M.gold, s * 0.122, 0.053, 0.018);
    }
  }
  oval(head, M.cloth, 0, 0.177, 0.101, 0.009, 0.024, 0.012);
}

export function kingHead(head, M, eyes) {
  face(head, M, eyes, true);
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a155, metalness: 0.49, roughness: 0.46 });
  const horn = new THREE.MeshStandardMaterial({ color: 0x39332d, roughness: 0.52 });
  // The cloth fan bows outwards over its rigid backing. Alternating gores and
  // embossed rims stay legible behind the dark buffalo horns.
  const centerY = 0.27, centerZ = -0.12, radius = 0.345;
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, b = (i + 1) * Math.PI / 16;
    const panel = part(head, new THREE.CircleGeometry(radius, 2, a, b - a), i % 2 ? M.cloth : M.cloth2, 0, centerY, centerZ);
    panel.material.side = THREE.DoubleSide;
    if (i % 2) oval(head, M.bone, 0.312 * Math.cos(a), centerY + 0.312 * Math.sin(a), centerZ + 0.014, 0.013, 0.013, 0.008);
  }
  for (const r of [radius, 0.281, 0.217]) part(head, new THREE.TorusGeometry(r, 0.012, 6, 48), brass, 0, centerY, centerZ + 0.012);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -0.043 - i * 0.027;
      cord(head, M.hair, [[s * 0.092, 0.16, z, 0.036], [s * 0.136, 0.027, z, 0.039],
        [s * (0.143 + i * 0.007), -0.12 - i * 0.017, z - 0.027, 0.006]]);
    }
    const p = [[s * 0.105, 0.194, 0.012, 0.057], [s * 0.238, 0.244, 0.025, 0.052],
      [s * 0.356, 0.326, 0.03, 0.043], [s * 0.417, 0.446, 0.03, 0.033], [s * 0.407, 0.57, 0.034, 0.021],
      [s * 0.35, 0.67, 0.042, 0.002]];
    cord(head, horn, p.slice(0, -1), 16);
    cord(head, brass, p.slice(-2), 14);
    oval(head, brass, s * 0.143, 0.21, 0.015, 0.045, 0.064, 0.062, s * 1.1);
  }
  for (const [y, r, h] of [[0.207, 0.133, 0.055], [0.25, 0.116, 0.043], [0.29, 0.091, 0.037]]) {
    part(head, new THREE.CylinderGeometry(r * 0.87, r, h, 24), brass, 0, y, -0.004);
  }
  oval(head, M.cloth, 0, 0.209, 0.126, 0.031, 0.032, 0.012);
  oval(head, M.bone, 0, 0.21, 0.137, 0.012, 0.017, 0.007);
  return [brass, horn];
}

export function kingCostume({ hips, chest, M }) {
  for (const s of [-1, 1]) {
    cord(chest, M.cloth, [[s * 0.067, 0.288, 0.087, 0.043], [s * 0.178, 0.26, 0.085, 0.077],
      [s * 0.276, 0.249, 0.031, 0.086], [s * 0.32, 0.215, -0.057, 0.051]], 16);
    for (let i = 0; i < 5; i++) {
      const x = s * (0.079 + i * 0.049), y = 0.22 + 0.038 * Math.sin(i * 0.86), z = 0.168 - 0.02 * i;
      oval(chest, M.gold, x, y, z, 0.033, 0.044, 0.02, -s * i * 0.12);
      oval(chest, M.cloth2, x, y, z + 0.016, 0.018, 0.023, 0.008);
    }
    for (let i = 0; i < 2; i++) cord(chest, M.gold, [[s * 0.15, 0.281, 0.107, 0.009],
      [s * 0.115, 0.201 - i * 0.025, 0.165, 0.009], [s * 0.066, 0.163 - i * 0.033, 0.176, 0.008],
      [0, 0.142 - i * 0.033, 0.177, 0.009]]);
  }
  oval(chest, M.gold, 0, 0.105, 0.177, 0.04, 0.053, 0.015);
  oval(chest, M.cloth, 0, 0.106, 0.19, 0.023, 0.031, 0.012);
  part(hips, pleatGeometry(0.25, 0.5, 8, 1.44), M.cloth, 0, 0.069, 0.151);
  part(hips, pleatGeometry(0.12, 0.43, 4, 1.15), M.cloth2, 0, 0.072, 0.17);
  oval(hips, M.gold, 0, 0.078, 0.183, 0.046, 0.036, 0.017);
}

export function riderHead(head, M, eyes) {
  face(head, M, eyes, false);
  oval(head, M.dark, 0, 0.197, -0.004, 0.133, 0.103, 0.128);
  for (const s of [-1, 1]) {
    cord(head, M.gold, [[0, 0.19, 0.123, 0.008], [s * 0.088, 0.186, 0.096, 0.009],
      [s * 0.126, 0.17, 0.037, 0.01], [s * 0.117, 0.162, -0.067, 0.008]]);
    cord(head, M.leather, [[s * 0.105, 0.181, 0.052, 0.024], [s * 0.115, 0.107, 0.047, 0.021],
      [s * 0.091, 0.052, 0.058, 0.012]]);
    cord(head, M.gold, [[s * 0.094, 0.22, 0, 0.034], [s * 0.163, 0.258, -0.029, 0.023],
      [s * 0.186, 0.32, -0.055, 0.002]]);
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.013;
    cord(head, i % 2 ? M.cloth2 : M.hair, [[x, 0.26, 0.045, 0.024], [x, 0.342, -0.053, 0.038],
      [x * 1.25, 0.331, -0.16, 0.03], [x * 1.4, 0.196 - Math.abs(i) * 0.021, -0.24, 0.003]]);
  }
}

export function riderCostume({ chest, hips, M }) {
  for (let row = 0; row < 4; row++) for (let col = -3; col <= 3; col++) {
    const x = col * 0.05, z = 0.147 - 1.48 * x * x;
    oval(chest, (row + col) % 3 ? M.dark : M.leather, x, 0.212 - row * 0.037, z, 0.032, 0.035, 0.015);
    oval(chest, M.gold, x, 0.222 - row * 0.037, z + 0.016, 0.007, 0.005, 0.005);
  }
  cord(chest, M.cloth2, [[-0.188, 0.276, 0.063, 0.042], [-0.15, 0.243, 0.143, 0.036],
    [-0.025, 0.137, 0.167, 0.031], [0.128, 0.01, 0.134, 0.029]]);
  for (const s of [-1, 1]) {
    const skirt = part(hips, pleatGeometry(0.133, 0.232, 4, 1.12), M.cloth2, s * 0.103, 0.074, 0.145);
    skirt.rotation.z = s * 0.214;
  }
}
