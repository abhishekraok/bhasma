import * as THREE from 'three';
import { band, cord, oval, panel, plate, sculptFace, sweepPart } from '../cast-sculpt.js';

export function dressKamhaHead(head, M, eyeMat) {
  const { front } = sculptFace(head, M, eyeMat, {
    jaw: 0.065, cheek: 0.108, temple: 0.096, mouth: 0.03, chin: 0.007, eye: 0.015, nose: 0.143,
    covered: true,
  });
  // Share the chest tell's material, with each stroke shaped to the sculpted forehead.
  const ash = M.kamhaBrowAsh = new THREE.MeshBasicMaterial({ color: 0xbcbab2, fog: false });
  for (let i = 0; i < 3; i++) {
    const y = 0.179 + i * 0.015, x = 0.072 - i * 0.007;
    const line = [[-x, y - 0.003], [-x * 0.59, y], [0, y - 0.004], [x * 0.61, y], [x, y + 0.002]];
    cord(head, ash, line.map(([u, h]) => [u, h, front(u, h) + 0.006]), 0.0055);
  }
  // The tight upper wrap and drooping lower folds pull back into a knot at the nape.
  const wrap = [[-0.095, 0.087], [-0.057, 0.097], [0.003, 0.084], [0.055, 0.094],
    [0.097, 0.11], [0.097, 0.051], [0.066, 0.026], [0, 0.015], [-0.065, 0.021], [-0.097, 0.039]];
  plate(head, M.cloth2, wrap, (x, y) => Math.max(0.042, front(x, y) + 0.006), 0.013);
  for (let i = 0; i < 3; i++) {
    const row = [[-0.092, 0.033], [-0.063, 0.042], [-0.018, 0.038], [0.036, 0.041], [0.093, 0.062]];
    cord(head, i === 1 ? M.cloth2 : M.leather, row.map(([x, base]) => {
      const y = base + i * 0.014;
      return [x, y, Math.max(0.042, front(x, y)) + 0.023];
    }), i === 1 ? 0.005 : 0.003);
  }
  for (const s of [-1, 1]) {
    cord(head, M.cloth2, [[s * 0.09, 0.06, 0.052], [s * 0.113, 0.065, -0.008],
      [s * 0.087, 0.079, -0.067], [0.024, 0.082, -0.103]], 0.015);
  }
  oval(head, M.cloth2, 0.021, 0.080, -0.111, 0.033, 0.027, 0.020);
  for (const s of [-1, 1]) {
    sweepPart(head, M.cloth2, [[0.02, 0.075, -0.119, 0.011, 0.008],
      [s * 0.022, 0.011, -0.136, 0.015, 0.004], [s * 0.045, -0.081, -0.146, 0.008, 0.003]]);
    oval(head, M.leather, s * 0.111, 0.081, 0.018, 0.016, 0.017, 0.010);
  }

  // A wrapped column of coarse jata above the scalp and separate matted locks behind.
  sweepPart(head, M.hair, [[0.004, 0.126, -0.053, 0.095, 0.054], [0.005, 0.213, -0.035, 0.112, 0.068],
    [0.007, 0.288, -0.045, 0.086, 0.057], [-0.005, 0.37, -0.061, 0.069, 0.046],
    [0.023, 0.439, -0.087, 0.032, 0.031]]);
  const braid = Array.from({ length: 33 }, (_, i) => {
    const p = i / 32, a = i * 0.67, r = 0.094 - p * 0.062;
    return [Math.sin(a) * r + 0.02 * p, 0.249 + p * 0.189, -0.041 - 0.042 * p + Math.cos(a) * r * 0.72];
  });
  cord(head, M.hair, braid, 0.017);
  for (let i = 0; i < 9; i++) {
    const x = (i / 8 - 0.5) * 0.186, curve = (i % 3 - 1) * 0.029;
    sweepPart(head, i % 4 === 0 ? M.dark : M.hair, [[x * 0.78, 0.228, -0.059, 0.021],
      [x, 0.156, -0.106 - 0.015 * (1 - Math.abs(x) * 10), 0.019],
      [x + curve, 0.029, -0.146, 0.018], [x * 0.85 + curve, -0.113 - (i % 3) * 0.057, -0.167, 0.006]]);
  }
  band(head, M.leather, 0.38, 0.064, 0.047, 0.008, -0.067);
  band(head, M.cloth, 0.397, 0.056, 0.043, 0.007, -0.072);
}

export function dressKamha(rig) {
  const { hips, chest, M } = rig;
  // Rough shoulder cloth wraps around the back and leaves the front ash bare.
  const mantle = [[0.024, 0.35], [0.143, 0.328], [0.252, 0.277], [0.273, 0.214],
    [0.233, 0.141], [0.082, 0.09], [-0.168, -0.065], [-0.245, -0.077], [-0.182, 0.016],
    [-0.046, 0.144], [0.094, 0.236]];
  plate(chest, M.cloth, mantle, (x, y) => -0.164 + 0.80 * x * x + 0.17 * Math.max(0, y - 0.23), 0.044);
  const shoulder = [[0.092, 0.318], [0.165, 0.324], [0.248, 0.283], [0.246, 0.237], [0.179, 0.231], [0.126, 0.278]];
  plate(chest, M.cloth, shoulder, (x) => 0.081 - x * x, 0.033);
  for (const y of [0.05, 0.08]) band(hips, M.cloth2, y, 0.19, 0.14, 0.012);
  cord(chest, M.leather, [[0.195, 0.319, -0.077], [0.244, 0.284, -0.105],
    [0.205, 0.201, -0.142], [0.04, 0.075, -0.164], [-0.169, -0.059, -0.128]], 0.006);
  panel(hips, M.cloth, M.leather, 0.158, 0.30, -0.078, 0.071, 0.181, -0.29);
  panel(hips, M.cloth2, M.leather, 0.102, 0.255, 0.064, 0.067, 0.183, 0.26);
  panel(hips, M.cloth, M.leather, 0.236, 0.40, 0, 0.068, -0.153, 0.22, true);
  oval(hips, M.cloth2, 0.092, 0.067, 0.155, 0.05, 0.035, 0.025).rotation.z = 0.37;
}
