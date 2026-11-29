import * as THREE from 'three';
import { band, part, oval, rosette, sculptFace } from '../cast-sculpt.js';
import { loft, panel, relief, ring, stroke, woven } from '../relief-sculpt.js';

export function arunaHead(head, M, eye) {
  const { paint } = sculptFace(head, M, eye, { jaw: 0.103, cheek: 0.111, mouth: 0.052, nose: 0.138, scowl: 0.014 });
  // Winged white and red paint follows the eye and cheek. The moustache curls clear of it.
  for (const s of [-1, 1]) {
    const stripe = (mat, coords, rise) => paint(mat, coords.map(([x, y]) => [s * x, y]), rise);
    stripe(M.cloth, [[0.011, 0.137], [0.048, 0.166], [0.096, 0.176], [0.088, 0.122], [0.059, 0.102], [0.034, 0.108]], 0.008);
    stripe(M.bone, [[0.014, 0.143], [0.047, 0.17], [0.1, 0.185], [0.081, 0.162], [0.048, 0.156]], 0.014);
    stripe(M.bone, [[0.039, 0.105], [0.078, 0.113], [0.103, 0.14], [0.088, 0.099], [0.065, 0.086]], 0.011);
    stroke(head, M.hair, [[s * 0.006, 0.077, 0.129], [s * 0.045, 0.069, 0.136], [s * 0.092, 0.063, 0.106], [s * 0.12, 0.079, 0.078], [s * 0.123, 0.103, 0.072]], [0.012, 0.021, 0.016, 0.009, 0.002]);
    rosette(head, M.gold, M.cloth, s * 0.134, 0.09, 0.005, 0.053);
    oval(head, M.bone, s * 0.134, 0.018, 0.008, 0.018, 0.028, 0.016);
  }
  const y = 0.31, z = -0.124;
  const disc = part(head, new THREE.CylinderGeometry(0.32, 0.32, 0.036, 48), M.cloth, 0, y, z);
  disc.rotation.x = Math.PI / 2;
  for (const [r, wire, mat] of [[0.315, 0.012, M.gold], [0.252, 0.014, M.bone], [0.225, 0.009, M.gold], [0.161, 0.012, M.gold]]) {
    ring(head, mat, 0, y, z + 0.025, r, wire);
  }
  ring(head, M.gold, 0, y, z - 0.021, 0.298, 0.012);
  // Stamped, folded petals give the disc a scalloped outer silhouette.
  const polar = (a, r, dz) => [Math.sin(a) * r, y + Math.cos(a) * r, z + dz];
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10;
    relief(head, M.gold, [polar(a - 0.135, 0.304, 0.015), polar(a, 0.359, 0.018), polar(a + 0.135, 0.304, 0.015), polar(a, 0.266, 0.029)], polar(a, 0.308, 0.052));
    relief(head, i%2 ? M.cloth2 : M.gold, [polar(a - 0.085, 0.203, 0.025), polar(a, 0.237, 0.027), polar(a + 0.085, 0.203, 0.025), polar(a, 0.169, 0.032)], polar(a, 0.2, 0.045));
    oval(head, M.cloth, ...polar(a, 0.303, 0.054), 0.012, 0.012, 0.008);
  }
  loft(head, M.cloth2, [[0.182, 0.119, 0.10], [0.224, 0.124, 0.107], [0.29, 0.086, 0.077], [0.36, 0.05, 0.046], [0.397, 0.024, 0.025]]);
  for (const [h, w] of [[0.193, 0.119], [0.247, 0.107], [0.305, 0.079], [0.36, 0.049]]) band(head, M.gold, h, w, w * 0.86, 0.009);
  rosette(head, M.gold, M.cloth, 0, 0.222, 0.112, 0.043);
}

export function arunaDress(r) {
  const { M, chest, hips } = r;
  const cloth = woven(r, 0xad291a, 0x311a17, 0xeab35b);
  // Scalloped hip-pieces widen the costume below the bare chest where the boon flares.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = 0.111 + i * 0.043, y = 0.065 + i * 0.016, d = 0.135 - i * 0.026;
      relief(hips, i%2 ? M.cloth2 : M.cloth, [[s * (x - 0.045), y, d], [s * (x + 0.033), y + 0.012, d], [s * (x + 0.088), y - 0.151, d + 0.01], [s * (x + 0.015), y - 0.219, d + 0.035]], [s * (x + 0.03), y - 0.078, d + 0.042]);
    }
    // Brocade collar under the shoulder mirrors; the gold piping descends onto the rudraksha mala.
    const tile = [[s * 0.08, 0.29, 0.091], [s * 0.19, 0.308, 0.075], [s * 0.277, 0.269, 0.05], [s * 0.226, 0.208, 0.118], [s * 0.136, 0.169, 0.148], [s * 0.103, 0.196, 0.144]];
    relief(chest, M.cloth, tile, [s * 0.167, 0.236, 0.165]);
    stroke(chest, M.gold, [tile[2], tile[3], tile[4], tile[5]], [0.006, 0.011, 0.008, 0.003]);
    rosette(chest, M.gold, M.cloth2, s * 0.171, 0.241, 0.16, 0.049);
    for (let i = 0; i < 4; i++) oval(chest, M.bone, s * (0.132 + i * 0.025), 0.171 + i * 0.011, 0.148 - i * 0.01, 0.009, 0.016, 0.009);
    const shin = s > 0 ? r.legL.sh : r.legR.sh;
    band(shin, M.cloth, -0.301, 0.057, 0.058, 0.017);
    for (let i = 0; i < 7; i++) {
      const a = i * 2 * Math.PI / 7;
      oval(shin, M.gold, Math.sin(a) * 0.056, -0.312, Math.cos(a) * 0.055, 0.014, 0.018, 0.014);
    }
  }
  panel(hips, cloth, 0, 0.076, 0.167, 0.265, 0.52, 6, 1.55).rotation.x = -0.16;
  rosette(hips, M.gold, M.cloth, 0, 0.075, 0.188, 0.054);
}
