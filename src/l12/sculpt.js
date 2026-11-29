import * as THREE from 'three';
import { band, oval, part, rosette, sculptFace } from '../cast-sculpt.js';
import { gateMark, loft, panel, relief, ring, stroke, woven } from '../relief-sculpt.js';

export function garrisonHead(head, M, eye, archer) {
  sculptFace(head, M, eye, { jaw: archer ? 0.077 : 0.098, cheek: 0.103, mouth: 0.04 });
  // A dark kettle brim shades the bowman's sight line. The front rank's helmet has deep cheek guards.
  loft(head, M.steel, [[0.154, 0.114, 0.109], [0.18, archer ? 0.177 : 0.131, archer ? 0.164 : 0.12], [0.198, 0.119, 0.112], [0.245, 0.108, 0.101], [0.282, 0.083, 0.083], [0.312, 0.026, 0.029]], 20);
  band(head, M.gold, 0.198, 0.12, 0.113, 0.009);
  gateMark(head, M, 0, 0.223, 0.111, 0.036);
  for (const s of [-1, 1]) {
    if (archer) {
      panel(head, M.cloth2, s * 0.108, 0.176, -0.034, 0.086, 0.148, 3, 1.12).rotation.y = s * 1.36;
    } else {
      relief(head, M.steel, [[s * 0.084, 0.173, 0.092], [s * 0.124, 0.174, -0.01], [s * 0.124, 0.066, 0.003], [s * 0.077, 0.03, 0.09], [s * 0.086, 0.099, 0.088]], [s * 0.111, 0.112, 0.076]);
      stroke(head, M.gold, [[s * 0.123, 0.072, 0.009], [s * 0.102, 0.047, 0.05], [s * 0.079, 0.032, 0.087]], [0.003, 0.006, 0.003]);
    }
  }
  if (!archer) {
    for (const [x, len] of [[-0.023, 0.15], [0, 0.22], [0.023, 0.17]]) {
      stroke(head, M.cloth, [[x, 0.306, -0.007], [x, 0.365, -0.028], [x, 0.376, -len * 0.57], [x, 0.312, -len]], [0.012, 0.025, 0.021, 0.002]);
    }
  }
}

export function guardDress(r) {
  const { M, chest, hips } = r;
  // Red tabard laid over the cuirass, the badge high enough to see over a raised shield.
  panel(chest, M.cloth, 0, 0.28, 0.127, 0.21, 0.30, 3, 0.85).rotation.x = -0.1;
  gateMark(chest, M, 0, 0.187, 0.156, 0.055);
  panel(hips, M.cloth, 0, 0.065, 0.157, 0.182, 0.43, 4, 1.12).rotation.x = -0.09;
  for (const s of [-1, 1]) {
    relief(chest, M.steel, [[s * 0.199, 0.306, 0.06], [s * 0.29, 0.309, 0.016], [s * 0.334, 0.23, 0.046], [s * 0.252, 0.206, 0.114]], [s * 0.265, 0.268, 0.134]);
  }
}

export function archerDress(r) {
  const { M, chest } = r;
  stroke(chest, M.leather, [[-0.158, 0.274, -0.04], [-0.139, 0.252, 0.085], [-0.079, 0.167, 0.126], [0.108, 0.018, 0.117], [0.152, -0.06, 0.056]], [0.031, 0.036, 0.031, 0.031, 0.016], 8);
  const q = new THREE.Group(); chest.add(q);
  q.position.set(0.087, 0.175, -0.128); q.rotation.z = -0.42;
  loft(q, M.leather, [[-0.215, 0.044, 0.043], [-0.18, 0.062, 0.055], [0.16, 0.072, 0.067], [0.185, 0.071, 0.065]]);
  band(q, M.gold, 0.171, 0.073, 0.066, 0.009);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, x = Math.sin(a) * 0.039, z = Math.cos(a) * 0.038, y = 0.322 + 0.016 * Math.sin(i);
    part(q, new THREE.CylinderGeometry(0.0045, 0.005, 0.19, 5), M.leather, x, y - 0.09, z);
    relief(q, M.bone, [[x, y - 0.01, z], [x + 0.014, y + 0.013, z], [x + 0.018, y + 0.069, z], [x, y + 0.05, z], [x - 0.015, y + 0.064, z], [x - 0.014, y + 0.013, z]], [x, y + 0.025, z + 0.009]);
  }
  panel(r.hips, M.cloth, 0.064, 0.061, 0.116, 0.138, 0.32, 3, 1).rotation.z = 0.2;
}

export function youngerHead(head, M, eye) {
  const { paint } = sculptFace(head, M, eye, { jaw: 0.079, cheek: 0.102, nose: 0.142, scowl: 0.008, eye: 0.021 });
  loft(head, M.cloth, [[0.183, 0.112, 0.105], [0.219, 0.133, 0.116], [0.264, 0.124, 0.103], [0.341, 0.084, 0.08], [0.405, 0.055, 0.06], [0.466, 0.024, 0.031]], 18);
  for (const [h, w, d] of [[0.195, 0.122, 0.114], [0.251, 0.128, 0.111], [0.331, 0.092, 0.089], [0.405, 0.059, 0.061]]) band(head, M.gold, h, w, d, 0.009);
  for (const s of [-1, 1]) {
    paint(M.cloth2, [[s * 0.089, 0.151], [s * 0.098, 0.158], [s * 0.085, 0.112], [s * 0.053, 0.081], [s * 0.056, 0.094]], 0.009);
    stroke(head, M.hair, [[s * 0.007, 0.073, 0.119], [s * 0.044, 0.067, 0.123], [s * 0.074, 0.071, 0.106]], [0.005, 0.012, 0.002]);
    ring(head, M.gold, s * 0.119, 0.071, 0.006, 0.034, 0.008, 0.68, 1.2);
    // Upright silver sword-leaves against a red spire; a narrow profile beside his brother's wide crown.
    relief(head, M.gold, [[s * 0.094, 0.211, 0.059], [s * 0.163, 0.283, 0.016], [s * 0.155, 0.407, -0.01], [s * 0.11, 0.356, 0.039]], [s * 0.133, 0.295, 0.073]);
  }
  for (const s of [-1, 1]) {
    stroke(head, M.gold, [[s * 0.078, 0.228, 0.105], [s * 0.066, 0.292, 0.105], [s * 0.039, 0.367, 0.077], [0, 0.467, 0.035]], [0.01, 0.018, 0.011, 0.003]);
    oval(head, M.cloth2, s * 0.043, 0.337, 0.086, 0.013, 0.033, 0.009, -s * 0.28);
  }
  gateMark(head, M, 0, 0.239, 0.121, 0.046);
  oval(head, M.cloth2, 0, 0.176, 0.099, 0.012, 0.023, 0.007);
}

export function youngerDress(r) {
  const { M, chest, hips } = r;
  r.breastHalves = [];
  // The two pieces meet over a deep blue seam. When the second king rises the halves splay out.
  r.breastSeam = new THREE.Group(); chest.add(r.breastSeam);
  relief(r.breastSeam, r.eyeMat, [[0, 0.278, 0.147], [-0.033, 0.193, 0.156], [-0.012, 0.158, 0.162], [-0.025, 0.114, 0.161], [0.005, 0.041, 0.157], [0.024, 0.132, 0.158], [0.018, 0.166, 0.161], [0.04, 0.211, 0.153]], [0, 0.182, 0.175]);
  r.breastSeam.visible = false;
  for (const s of [-1, 1]) {
    const half = new THREE.Group(); chest.add(half); r.breastHalves.push(half);
    const outline = [[s * 0.012, 0.263, 0.139], [s * 0.161, 0.273, 0.11], [s * 0.237, 0.217, 0.084], [s * 0.188, 0.093, 0.118], [s * 0.077, 0.018, 0.139], [s * 0.012, 0.077, 0.155]];
    relief(half, M.steel, outline, [s * 0.111, 0.169, 0.179]);
    stroke(half, M.gold, [outline[0], outline[1], outline[2]], [0.01, 0.017, 0.009]);
    stroke(half, M.gold, [[s * 0.034, 0.235, 0.152], [s * 0.115, 0.201, 0.172], [s * 0.156, 0.143, 0.168], [s * 0.102, 0.075, 0.159]], [0.004, 0.01, 0.008, 0.003]);
    for (let j = 0; j < 3; j++) {
      const dx = 0.02 * j, dy = 0.015 * j;
      stroke(half, M.gold, [[s * (0.151 + dx), 0.225 - dy, 0.148], [s * (0.116 + dx), 0.199 - dy, 0.171], [s * (0.075 + dx), 0.149 - dy, 0.172], [s * (0.043 + dx), 0.112 - dy, 0.159]], [0.002, 0.006, 0.006, 0.002]);
    }
  }
  // White silk picks up either body's dye; the borders stay legible when his shield drops.
  r.royalWeave = woven(r, 0xe9c9b0, 0x573b3b, 0xffedb8);
  for (const s of [-1, 1]) {
    panel(hips, r.royalWeave, s * 0.088, 0.071, 0.161, 0.144, 0.49, 4, 1.02).rotation.set(-0.12, s * 0.28, s * 0.12);
    const shin = s > 0 ? r.legL.sh : r.legR.sh;
    relief(shin, M.steel, [[-0.048, -0.066, 0.048], [0, -0.021, 0.078], [0.048, -0.066, 0.048], [0.03, -0.266, 0.052], [0, -0.31, 0.05], [-0.029, -0.266, 0.052]], [0, -0.119, 0.084]);
    band(shin, M.gold, -0.098, 0.067, 0.074, 0.006, -0.003);
  }
  rosette(hips, M.gold, M.cloth, 0, 0.074, 0.169, 0.053);
}
