import { band } from '../cast-sculpt.js';
import { eyes, loft, oval, panel, relief, ring, stroke, woven } from '../relief-sculpt.js';

function bloodFace(head, M, eye, born) {
  // A blunt jaw, split lip and raised cheek-welts repeat in every copy.
  loft(head, M.skin, [[-0.008, 0.065, 0.053, 0.024], [0.016, 0.097, 0.08, 0.026], [0.074, 0.108, 0.089, 0.018], [0.121, 0.119, 0.09, 0.009], [0.172, 0.11, 0.09], [0.208, 0.095, 0.078], [0.235, 0.054, 0.053]]);
  eyes(head, M, eye, 0.054, 0.20);
  for (const s of [-1, 1]) {
    relief(head, M.skin, [[s * 0.009, 0.143, 0.116], [s * 0.075, 0.177, 0.09], [s * 0.12, 0.156, 0.047], [s * 0.081, 0.138, 0.098]], [s * 0.06, 0.156, 0.134]);
    stroke(head, M.cloth, [[s * 0.103, 0.127, 0.071], [s * 0.088, 0.093, 0.107], [s * 0.069, 0.079, 0.115], [s * 0.063, 0.044, 0.119]], [0.003, 0.009, 0.007, 0.001]);
    stroke(head, M.bone, [[s * 0.06, 0.044, 0.115], [s * 0.08, 0.056, 0.136], [s * 0.088, 0.085, 0.14]], [0.012, 0.009, 0.001], 8);
    oval(head, born ? M.skin : M.dark, s * 0.104, 0.087, 0.013, 0.025, 0.044, 0.033, -s * 0.19);
  }
  oval(head, M.skin, 0, 0.102, 0.125, 0.032, 0.036, 0.026);
  stroke(head, M.hair, [[-0.061, 0.055, 0.111], [-0.026, 0.054, 0.124], [0.008, 0.048, 0.129], [0.054, 0.058, 0.116]], [0.002, 0.007, 0.006, 0.002]);
  loft(head, born ? M.skin : M.gold, [[0.18, 0.116, 0.106], [0.194, 0.123, 0.114], [0.214, 0.118, 0.105]], 20);
  for (let i = 0; i < 9; i++) {
    const a = i * 2 * Math.PI / 9, s = Math.sin(a), c = Math.cos(a);
    const h = born ? 0.275 + 0.04 * Math.cos(a * 2) : 0.325 + 0.075 * Math.cos(a * 2);
    const base = [s * 0.107, 0.204, c * 0.093], mid = [s * 0.137, 0.261, c * 0.119], tip = [s * 0.158, h, c * 0.136];
    stroke(head, born ? M.skin : M.dark, [base, mid, tip], [0.021, 0.039, 0.003], 8);
    oval(head, born ? M.cloth : M.gold, s * 0.14, 0.264, c * 0.124, 0.028, 0.049, 0.028, -s * 0.24);
    oval(head, born ? M.skin : M.cloth, s * 0.155, 0.27, c * 0.137, 0.023, 0.034, 0.02, -s * 0.22);
  }
}

export const seedKingHead = (head, M, eye) => bloodFace(head, M, eye, false);
export const bloodBornHead = (head, M, eye) => bloodFace(head, M, eye, true);

export function seedKingDress(r) {
  const { M, chest, hips } = r;
  // Two leather straps frame his open sternum. The wound lights and their particle origins stay exposed.
  for (const s of [-1, 1]) {
    stroke(chest, M.dark, [[s * 0.19, 0.284, -0.09], [s * 0.195, 0.285, 0.035], [s * 0.172, 0.21, 0.145], [s * 0.179, 0.09, 0.145], [s * 0.12, -0.045, 0.151]], [0.029, 0.043, 0.03, 0.036, 0.022], 8);
    for (let i = 0; i < 3; i++) {
      const x = s * (0.178 - 0.012 * i), y = 0.196 - i * 0.073;
      oval(chest, M.gold, x, y, 0.158, 0.036, 0.041, 0.011, -s * 0.28);
      oval(chest, M.cloth, x, y, 0.169, 0.023, 0.031, 0.01, -s * 0.28);
    }
  }
  // Raised scars converge on the particle sockets. The red punctures stay uncovered.
  for (const [x, y, z] of [[0.08, 0.22, 0.16], [-0.1, 0.12, 0.165]]) {
    const side = Math.sign(x);
    stroke(chest, M.cloth2, [[x - side * 0.053, y - 0.034, z - 0.002], [x - side * 0.02, y - 0.018, z + 0.006], [x, y, z + 0.009], [x + side * 0.029, y + 0.044, z - 0.009]], [0.002, 0.008, 0.012, 0.002]);
    stroke(chest, M.cloth, [[x - side * 0.025, y - 0.042, z - 0.002], [x - side * 0.019, y - 0.02, z + 0.009], [x, y, z + 0.015], [x + side * 0.011, y + 0.031, z - 0.003]], [0.002, 0.006, 0.008, 0.001]);
  }
  const shoulder = r.armL.up;
  loft(shoulder, M.dark, [[-0.08, 0.096, 0.094], [-0.043, 0.113, 0.113], [0.028, 0.118, 0.113], [0.07, 0.085, 0.084], [0.084, 0.038, 0.033]]);
  for (const [x, y, z] of [[-0.018, 0.031, 0.103], [0.055, 0.019, 0.088], [0.098, -0.012, 0.056]]) {
    oval(shoulder, M.gold, x, y, z, 0.027, 0.039, 0.012, -0.22);
    oval(shoulder, M.cloth, x, y, z + 0.009, 0.019, 0.029, 0.011, -0.22);
  }
  for (const shin of [r.legL.sh, r.legR.sh]) {
    band(shin, M.leather, -0.133, 0.08, 0.08, 0.018, -0.009);
    band(shin, M.leather, -0.22, 0.071, 0.071, 0.014, -0.007);
  }
  // A split panel leaves room for the heavy forward step.
  const silk = woven(r, 0x791426, 0x28141c, 0xc38c55);
  for (const s of [-1, 1]) {
    panel(hips, silk, s * 0.092, 0.071, 0.16, 0.158, 0.46 + s * 0.055, 4, 1.05).rotation.set(-0.16, s * 0.23, s * 0.12);
  }
  ring(hips, M.gold, 0, 0.062, 0.174, 0.052, 0.012, 0.8, 1.14);
  oval(hips, M.cloth, 0, 0.062, 0.176, 0.036, 0.056, 0.02);
}

export function bloodBornDress(r) {
  const { M, chest, hips } = r;
  // His regalia is still running together. Under the wet skin one can see the same seed shapes.
  for (const s of [-1, 1]) {
    stroke(chest, M.skin, [[s * 0.205, 0.259, 0.034], [s * 0.155, 0.22, 0.113], [s * 0.126, 0.133, 0.153], [s * 0.077, 0.099, 0.149], [s * 0.087, -0.009, 0.143]], [0.037, 0.046, 0.018, 0.027, 0.003], 8);
    for (const [x, y] of [[0.149, 0.199], [0.104, 0.126]]) oval(chest, M.cloth, s * x, y, 0.149, 0.024, 0.033, 0.017, -s * 0.37);
    panel(hips, M.cloth2, s * 0.083, 0.07, 0.134, 0.12, 0.29 + s * 0.061, 3, 0.44).rotation.x = -0.12;
  }
}
