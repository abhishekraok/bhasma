// The people on the road and the troops who hold it. All dimensions are in the unscaled rig's joint space.
import * as THREE from 'three';
import { woven } from './relief-sculpt.js';
import { attachRigidParts, band, cord, oval, panel, part, plate, sculptFace, sweepPart } from './cast-sculpt.js';

function wrap(head, mat, rows, tilt = 0, offset = -0.012) {
  // A single turned profile. The rim dips toward one temple and successive folds cross the previous one.
  const geo = new THREE.LatheGeometry(rows.map(([y, r]) => new THREE.Vector2(r, y)), 24);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x, y + tilt * (x * Math.cos(y * 19) + z * Math.sin(y * 19)), z * 0.9 + offset);
  }
  geo.computeVertexNormals();
  return part(head, geo, mat);
}

function hairKnot(head, M, grey = false) {
  const cap = part(head, new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, 1.67), M.hair, 0, 0.158, -0.002);
  cap.scale.set(0.113, 0.114, 0.110); cap.rotation.x = -0.36;
  oval(head, M.hair, 0, 0.267, -0.054, 0.057, 0.055, 0.052);
  for (const s of [-1, 1]) {
    for (const k of [0, 1, 2]) {
      const x = s * (0.028 + k * 0.019);
      cord(head, grey ? M.cloth2 : M.dark, [[x, 0.177, 0.077 - k * 0.012], [x * 1.15, 0.233, 0.040 - k * 0.007],
      [x * 0.68, 0.253, -0.018], [x * 0.53, 0.263, -0.075]], 0.0045);
    }
  }
  band(head, grey ? M.dark : M.gold, 0.250, 0.057, 0.054, 0.006, -0.052);
}

function whiskers(head, M, front, size = 1) {
  for (const s of [-1, 1]) {
    const path = [[0.004, 0.068, 0.007], [0.021, 0.071, 0.011], [0.040, 0.063, 0.009], [0.059, 0.056, 0.002]];
    sweepPart(head, M.hair, path.map(([x, y, r]) => [s * x * size, y, front(x * size, y) + 0.012, r, r * 0.75]));
  }
}

function cowl(head, M) {
  // The front hem arches over the brow. At the ears it comes down to the collar, leaving the eyes clear.
  const sides = 24, pos = [], idx = [];
  for (const [row, [rx, rz, h]] of [[0.142, 0.143, 0], [0.144, 0.143, 0.20], [0.133, 0.138, 0.55],
  [0.109, 0.117, 0.82], [0.062, 0.073, 0.97], [0.008, 0.012, 1]].entries()) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, f = Math.cos(a), w = Math.sin(a);
      const hem = -0.021 + 0.210 * Math.max(0, f) ** 2 - 0.045 * Math.max(0, -f);
      const y = hem + (0.265 - hem) * h, z = -0.016 + rz * f - h * h * 0.047;
      pos.push(w * rx, y, z);
      if (row > 0) { const j = (row - 1) * sides + i, k = (row - 1) * sides + (i + 1) % sides; idx.push(j, k, j + sides, k, k + sides, j + sides); }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); part(head, geo, M.cloth);
  for (const side of [-1, 1]) {
    const hem = Array.from({ length: 9 }, (_, i) => {
      const a = side * i / 8 * 1.95, f = Math.cos(a);
      return [0.143 * Math.sin(a), -0.020 + 0.210 * Math.max(0, f) ** 2 - 0.045 * Math.max(0, -f), -0.016 + 0.144 * f];
    });
    cord(head, M.cloth2, hem, 0.006);
  }
}

function roadHead(role, head, M, eye) {
  const hollow = role === 'preta' || role === 'archer', fierce = role === 'pishacha', heavy = role === 'brute';
  const face = sculptFace(head, M, eye, {
    jaw: fierce ? 0.065 : heavy ? 0.109 : hollow ? 0.074 : 0.087, cheek: heavy ? 0.120 : hollow ? 0.100 : 0.105,
    depth: fierce ? 1.12 : 1, nose: heavy ? 0.151 : fierce ? 0.138 : 0.129,
    mouth: heavy ? 0.051 : fierce ? 0.049 : 0.033, scowl: eye ? 0.013 : 0, eye: hollow ? 0.019 : 0.017,
  });
  const { paint, front } = face;
  if (!eye) {
    for (const s of [-1, 1]) {
      const x = s * 0.043, z = front(x, 0.127);
      oval(head, M.bone, x, 0.127, z + 0.015, 0.017, 0.006, 0.005);
      oval(head, M.hair, x, 0.127, z + 0.020, 0.006, 0.006, 0.0035);
    }
  }
  if (role === 'player' || role === 'king' || role === 'sage') hairKnot(head, M, role === 'sage');
  if (role === 'player' || role === 'sage') {
    for (const y of [0.162, 0.173, 0.184]) {
      paint(M.bone, [[-0.040, y + 0.002], [-0.017, y + 0.001], [0.032, y + 0.003], [0.041, y + 0.006], [-0.032, y + 0.006]]);
    }
  }
  if (role === 'king' || role === 'merchant' || role === 'player' || heavy) whiskers(head, M, front, heavy ? 1.4 : 1);
  if (role === 'king') {
    wrap(head, M.gold, [[0.175, 0.112], [0.183, 0.119], [0.191, 0.114], [0.201, 0.114], [0.208, 0.108]], 0, 0.007);
    plate(head, M.gold, [[-0.025, 0.196], [-0.015, 0.225], [0, 0.245], [0.017, 0.223], [0.027, 0.196]], () => 0.092, 0.007);
    for (const s of [-1, 1]) oval(head, M.gold, s * 0.103, 0.065, 0.014, 0.014, 0.022, 0.009);
  }
  if (role === 'merchant') {
    wrap(head, M.cloth, [[0.158, 0.102], [0.172, 0.133], [0.183, 0.138], [0.187, 0.128], [0.198, 0.144],
    [0.213, 0.145], [0.221, 0.134], [0.234, 0.138], [0.250, 0.133], [0.261, 0.109], [0.270, 0.106], [0.292, 0.073], [0.293, 0.004]], 0.20);
    panel(head, M.cloth, M.cloth2, 0.064, 0.148, -0.084, 0.177, -0.099, 0.16, true);
  }
  if (role === 'sage') {
    for (const s of [-1, 0, 1]) {
      const x = s * 0.037;
      sweepPart(head, M.hair, [[x, 0.066, 0.09, 0.033, 0.023], [x * 1.12, 0.017, 0.104, 0.038, 0.032],
      [x * 0.78, -0.051, 0.103, 0.026, 0.026], [x * 0.50, -0.110 - Math.abs(s - 1) * 0.016, 0.087, 0.003, 0.005]]);
    }
  }
  if (role === 'archer') cowl(head, M);
  if (role === 'sentinel') {
    wrap(head, M.steel, [[0.132, 0.130], [0.148, 0.139], [0.160, 0.129], [0.197, 0.125], [0.236, 0.110],
    [0.264, 0.085], [0.283, 0.044], [0.308, 0.025], [0.313, 0.001]]);
    band(head, M.gold, 0.15, 0.134, 0.119, 0.009, -0.012);
    for (const s of [-1, 1]) {
      const p = plate(head, M.steel, [[-0.038, 0.153], [0.034, 0.151], [0.036, 0.078], [-0.004, 0.047], [-0.031, 0.083]], () => 0, 0.011);
      p.rotation.y = s * 1.22; p.position.set(s * 0.108, 0, 0.024);
    }
  }
  if (role === 'shula' || heavy) {
    wrap(head, heavy ? M.leather : M.cloth, [[0.157, 0.103], [0.167, 0.118], [0.178, 0.114], [0.187, 0.119], [0.198, 0.105]], 0.11, 0.009);
    if (!heavy) {
      oval(head, M.hair, 0, 0.224, -0.049, 0.044, 0.059, 0.047);
      panel(head, M.cloth2, M.cloth, 0.055, 0.167, 0.067, 0.166, -0.087, -0.12, true);
    }
  }
  if (hollow || fierce || heavy) {
    for (const s of [-1, 1]) {
      if (hollow) paint(M.cloth2, [[s * 0.067, 0.097], [s * 0.083, 0.105], [s * 0.079, 0.083], [s * 0.053, 0.067]], 0.002);
      if (fierce || heavy) {
        sweepPart(head, M.bone, [[s * 0.050, 0.041, 0.105, 0.013], [s * 0.060, 0.058, 0.119, 0.012],
        [s * (heavy ? 0.067 : 0.058), heavy ? 0.106 : 0.083, 0.126, 0.002]]);
      }
      if (fierce) for (let i = 0; i < 3; i++) {
        const x = 0.048 + i * 0.019;
        sweepPart(head, M.hair, [[s * x, 0.197, -0.030, 0.026], [s * (x + 0.006), 0.17, -0.074, 0.029],
        [s * (x + 0.018), 0.060 - i * 0.02, -0.116 - i * 0.007, 0.023], [s * (x + 0.006), -0.013 - i * 0.025, -0.147, 0.003]]);
      }
    }
  }
}

function quiver(rig) {
  const { M, chest } = rig;
  const g = new THREE.Group(); g.position.set(0, -0.018, -0.119); g.rotation.z = -0.31; g.rotation.x = -0.12;
  sweepPart(g, M.leather, [[0, -0.107, 0, 0.036, 0.031], [0, -0.075, 0, 0.048, 0.040], [0, 0.257, 0, 0.055, 0.047]]);
  for (const y of [-0.058, 0.24]) band(g, M.cloth2, y, 0.053, 0.047, 0.007);
  for (const [i, [x, z]] of [[-0.024, -0.006], [0.015, 0.02], [0.027, -0.021]].entries()) {
    const h = 0.407 - i * 0.024; cord(g, M.dark, [[x, 0.246, z], [x * 1.2, h, z]], 0.005);
    for (const s of [-1, 1]) plate(g, M.bone, [[x, h - 0.058], [x + s * 0.016, h - 0.029], [x + s * 0.015, h + 0.006], [x, h - 0.010]], () => z, 0.0025);
  }
  attachRigidParts(chest, g);
}

function kit(role, r) {
  const { hips, chest, M, K } = r, T = K.torso;
  if (role === 'player' || role === 'shula' || role === 'sentinel') {
    const field = role === 'player' ? woven(r, 0x8f2524, 0x63241a, 0xd4a25b) : M.cloth;
    const trim = role === 'player' ? M.cloth : M.cloth2;
    panel(hips, field, trim, 0.15 * T, role === 'player' ? 0.42 : 0.30, 0, 0.075, 0.125 * T);
  } else if (role === 'preta' || role === 'pishacha' || role === 'brute') {
    const sideLength = role === 'brute' ? 0.285 : 0.19;
    for (const s of [-1, 1]) {
      panel(hips, M.cloth2, M.cloth, 0.103 * T, sideLength + (s + 1) * 0.023, s * 0.073 * T, 0.062, (0.123 + (K.belly ? 0.08 : 0)) * T, s * 0.20);
    }
  }
  if (role === 'player') {
    cord(chest, M.leather, [[-0.073, 0.291, 0.048], [-0.066, 0.254, 0.096], [0, 0.200, 0.133],
    [0.066, 0.254, 0.096], [0.073, 0.291, 0.048]], 0.005);
    // The shoulder cloth gathers in a knot on the hip; its folded end reads from the follower camera.
    oval(hips, M.cloth2, -0.134, 0.061, -0.071, 0.061, 0.047, 0.045);
    panel(hips, M.cloth2, M.cloth, 0.115, 0.284, -0.133, 0.052, -0.097, -0.25, true);
    for (const s of [-1, 1]) {
      const leg = s > 0 ? r.legL : r.legR;
      const strap = band(leg.ft, M.leather, -0.032, 0.049, 0.067, 0.006, 0.079);
      strap.rotation.x = 0.27;
    }
  }
  if (role === 'sage') {
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.19;
      oval(chest, M.leather, Math.sin(a) * 0.084, 0.281 - Math.cos(a) * 0.076, 0.065 + Math.cos(a) * 0.044, 0.0085, 0.010, 0.009);
    }
  }
  if (role === 'archer') {
    quiver(r);
    panel(hips, M.cloth2, M.cloth, 0.105 * T, 0.235, -0.052, 0.062, 0.126 * T, -0.19);
  }
  if (['archer', 'preta', 'pishacha', 'shula', 'brute', 'sentinel'].includes(role)) {
    panel(hips, M.cloth, M.cloth2, 0.16 * T, role === 'sentinel' ? 0.235 : 0.165, 0, 0.062, -0.141 * T, 0.06, true);
  }
  if (role === 'sentinel') {
    // Overlapping shoulder lames keep the gate guard's armoured outline above the shield.
    for (const s of [-1, 1]) {
      const x = s * 0.214 * K.shoulder;
      for (const [i, [y, width]] of [[0.25, 0.105], [0.219, 0.096]].entries()) {
        const shell = oval(chest, i ? M.steel : M.gold, x + s * i * 0.018, y, 0, width, 0.050, 0.112);
        shell.rotation.z = -s * 0.27;
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7;
      const tile = plate(hips, M.steel, [[-0.051, 0.058], [0.051, 0.058], [0.052, -0.081], [0.022, -0.130], [-0.038, -0.116]], () => 0, 0.009);
      tile.position.set(Math.sin(a) * 0.177 * T, -0.027, Math.cos(a) * 0.143 * T);
      tile.rotation.y = a;
    }
  }
  if (role === 'brute' || role === 'sentinel' || role === 'shula') {
    for (const arm of [r.armL, r.armR]) {
      const cuff = part(arm.fo, new THREE.CylinderGeometry(0.047 * K.limb, 0.039 * K.limb, 0.105, 12), role === 'sentinel' ? M.steel : M.leather, 0, -r.armF + 0.095, 0);
      for (const dy of [-0.046, 0.032]) band(arm.fo, role === 'sentinel' ? M.gold : M.cloth2, cuff.position.y + dy, (dy < 0 ? 0.041 : 0.048) * K.limb, (dy < 0 ? 0.041 : 0.048) * K.limb, 0.005);
    }
  }
  if (role === 'player' || role === 'merchant') {
    const x = role === 'merchant' ? 0.149 : 0.158, z = K.belly ? 0.028 : -0.025;
    oval(hips, M.leather, x, 0.010, z, 0.061, 0.070, 0.047);
    oval(hips, M.dark, x + 0.005, 0.040, z + 0.012, 0.061, 0.032, 0.045);
    oval(hips, M.gold, x + 0.028, 0.021, z + 0.048, 0.008, 0.009, 0.005);
  }
}

// Stored on each KINDS entry so the army can inherit a base silhouette and dye it in its own livery.
export function roadLook(role) {
  return { role, head: (joint, M, eye) => roadHead(role, joint, M, eye), costume: rig => kit(role, rig) };
}
