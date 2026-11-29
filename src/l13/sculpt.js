import { band, oval, plate, sculptFace } from '../cast-sculpt.js';
import { gateMark, loft, panel, relief, ring, stroke, woven } from '../relief-sculpt.js';

export function summitHead(head, M, eye) {
  const { paint } = sculptFace(head, M, eye, { jaw: 0.106, cheek: 0.11, temple: 0.116, eye: 0.02, mouth: 0.054, nose: 0.138, scowl: 0.004 });
  // An older brother with a grey forked moustache, a square chin, and kohl drawn past the eyes.
  for (const s of [-1, 1]) {
    paint(M.hair, [[s * 0.035, 0.117], [s * 0.062, 0.125], [s * 0.094, 0.153], [s * 0.083, 0.122], [s * 0.064, 0.11]], 0.009);
    stroke(head, M.bone, [[s * 0.004, 0.073, 0.13], [s * 0.037, 0.067, 0.132], [s * 0.077, 0.066, 0.115], [s * 0.102, 0.084, 0.092]], [0.008, 0.015, 0.011, 0.001]);
    stroke(head, M.hair, [[s * 0.029, 0.031, 0.112], [s * 0.027, 0.01, 0.099], [s * 0.016, -0.019, 0.082]], [0.008, 0.018, 0.001]);
    ring(head, M.gold, s * 0.12, 0.07, 0.005, 0.041, 0.008, 0.75, 1);
    oval(head, M.bone, s * 0.12, 0.019, 0.005, 0.012, 0.022, 0.012);
  }
  // A folded velvet cap inside an openwork crown with three high gates.
  loft(head, M.cloth, [[0.174, 0.116, 0.104], [0.206, 0.14, 0.12], [0.254, 0.145, 0.121], [0.30, 0.123, 0.103], [0.339, 0.07, 0.067], [0.348, 0.017, 0.019]], 24);
  band(head, M.gold, 0.189, 0.127, 0.112, 0.013);
  band(head, M.gold, 0.219, 0.145, 0.124, 0.008);
  for (const [x, h, d] of [[-0.134, 0.411, 0.063], [0, 0.50, 0.115], [0.134, 0.411, 0.063]]) {
    const s = Math.sign(x), tip = x * 1.47;
    const center = [tip, h, d - 0.047];
    const left = [x - 0.041, 0.227, d], right = [x + 0.041, 0.227, d];
    stroke(head, M.gold, [left, [x - 0.051 + s * 0.025, h - 0.074, d - 0.008], center, [x + 0.051 + s * 0.025, h - 0.074, d - 0.008], right], [0.014, 0.02, 0.012, 0.02, 0.014], 8);
    relief(head, M.cloth2, [[tip, h + 0.043, d - 0.05], [tip - 0.026, h + 0.005, d - 0.045], [tip, h - 0.031, d - 0.039], [tip + 0.026, h + 0.005, d - 0.045]], [tip, h + 0.006, d - 0.026]);
    oval(head, M.gold, x, 0.236, d + 0.012, 0.029, 0.042, 0.013);
  }
  gateMark(head, M, 0, 0.231, 0.138, 0.04);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.105 - i * 0.029);
      stroke(head, M.hair, [[x, 0.19, -0.05], [x * 1.12, 0.089, -0.069], [x * 1.25, -0.012, -0.066], [x * 1.46, -0.101 - i * 0.015, -0.099]], [0.021, 0.033, 0.024, 0.003], 8);
    }
  }
}

export function summitDress(r) {
  const { M, chest, hips } = r;
  const brocade = woven(r, 0x59152c, 0x241725, 0xd5ad68);
  // The ivory sash crosses the breast and fastens under the sword arm; the back stays clear for stowed weapons.
  const sash = [[-0.252, 0.253], [-0.15, 0.309], [-0.063, 0.236], [0.065, 0.15], [0.193, 0.093], [0.159, -0.024], [0.016, 0.051], [-0.146, 0.16]];
  const surface = (x, y) => 0.16 - 0.06 * (x / 0.265)**2 - 0.028 * Math.max(0, y - 0.17) / 0.12;
  plate(chest, M.cloth2, sash, surface, 0.013);
  for (const line of [sash.slice(1, 5), [sash[0], ...sash.slice(5).reverse()]]) {
    stroke(chest, M.gold, line.map(([x, y]) => [x, y, surface(x, y) + 0.015]), line.map(() => 0.004));
  }
  // Three enamel seals descend from the shoulder on the royal sash.
  for (const [x, y, sz] of [[-0.162, 0.225, 0.048], [-0.054, 0.158, 0.039], [0.056, 0.093, 0.032]]) {
    const d = surface(x, y) + 0.022;
    oval(chest, M.cloth, x, y, d, sz, sz, 0.012);
    ring(chest, M.gold, x, y, d + 0.007, sz, 0.006);
    gateMark(chest, M, x, y, d + 0.014, sz * 0.57);
  }
  for (const s of [-1, 1]) {
    const outline = [[s * 0.191, 0.286, 0.07], [s * 0.272, 0.337, 0.039], [s * 0.376, 0.285, 0.016], [s * 0.357, 0.224, 0.064], [s * 0.263, 0.222, 0.118]];
    relief(chest, M.cloth, outline, [s * 0.287, 0.285, 0.138]);
    stroke(chest, M.gold, [outline[0], outline[1], outline[2], outline[3], outline[4]], [0.008, 0.013, 0.01, 0.009, 0.005]);
  }
  panel(hips, brocade, 0, 0.074, 0.174, 0.248, 0.62, 6, 1.42).rotation.x = -0.12;
  for (const s of [-1, 1]) {
    panel(hips, M.cloth2, s * 0.16, 0.075, 0.075, 0.112, 0.36, 3, 1.3).rotation.set(-0.08, s * 0.9, s * 0.15);
  }
  oval(hips, M.cloth, 0, 0.066, 0.182, 0.055, 0.044, 0.015);
  gateMark(hips, M, 0, 0.068, 0.201, 0.037);
}
