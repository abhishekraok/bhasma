import * as THREE from 'three';
import { band, cord, oval, panel, part, plate, rosette, sculptFace, sweepPart } from './cast-sculpt.js';

const gold = 0xcda85c, blue = 0x193762;

export function dressTrishiraHead(head, M, eyeMat, side = 0) {
  const foil = new THREE.MeshStandardMaterial({ color: gold, roughness: 0.42, metalness: 0.45 });
  const enamel = new THREE.MeshStandardMaterial({ color: blue, roughness: 0.58 });
  const { front, paint } = sculptFace(head, M, eyeMat, side < 0
    ? { jaw: 0.090, cheek: 0.110, nose: 0.136, mouth: 0.051, scowl: 0.006 }
    : side > 0
      ? { jaw: 0.073, cheek: 0.103, nose: 0.128, mouth: 0.032, scowl: 0.022 }
      : { jaw: 0.088, cheek: 0.109, nose: 0.142, mouth: 0.044, scowl: 0.014 });

  // Three expressions share the same kohl, ivory lines and cut-metal work.
  for (const s of [-1, 1]) {
    paint(M.dark, [[s * 0.020, 0.135], [s * 0.065, 0.148], [s * 0.093, 0.157],
      [s * 0.079, 0.126], [s * 0.046, 0.107], [s * 0.019, 0.116]], 0.009);
    cord(head, M.bone, [[0.034, 0.101], [0.06, 0.095], [0.087, 0.117]]
      .map(([x, y]) => [s * x, y, front(x, y) + 0.008]), 0.004);
    const mustache = [[0.007, 0.073], [0.028, 0.076], [0.056, 0.054], [0.080, 0.059], [0.092, 0.074]];
    cord(head, M.hair, mustache.map(([x, y]) => [s * x, y + side * 0.005, front(x, y) + 0.018]), 0.009);
    sweepPart(head, M.bone, [[s * 0.042, 0.035, 0.105, 0.008], [s * 0.051, 0.054, 0.113, 0.007],
      [s * 0.049, 0.073 + (side < 0 ? 0.014 : 0), 0.119, 0.001]]);
    rosette(head, foil, enamel, s * 0.116, 0.077, 0.025, side ? 0.027 : 0.036);
  }
  paint(M.bone, [[0, 0.199], [0.019, 0.177], [0, 0.150], [-0.019, 0.177]], 0.009);
  paint(enamel, [[0, 0.189], [0.008, 0.177], [0, 0.163], [-0.008, 0.177]], 0.011);
  if (side !== 1) {
    sweepPart(head, M.hair, [[0, 0.028, 0.08, 0.055, 0.021], [0, 0.001, 0.076, 0.047, 0.029],
      [0, side ? -0.032 : -0.059, 0.059, 0.011, 0.012]]);
  }
  for (let i = 0; i < (side ? 4 : 7); i++) {
    const x = (i / (side ? 3 : 6) - 0.5) * 0.196;
    sweepPart(head, M.hair, [[x, 0.194, -0.060, 0.024, 0.032],
      [x * 1.1, 0.086, -0.090, 0.024, 0.034], [x * 1.07, -0.026, -0.117, 0.021, 0.023],
      [x * 0.96, -0.091 - (i % 3) * 0.026, -0.138, 0.002, 0.005]]);
  }

  // Concentric rows of lotus petals taper into a single finial on each crown.
  const height = side ? 0.178 : 0.328;
  const crown = part(head, new THREE.LatheGeometry([
    [0.12, 0.19], [0.124, 0.21], [0.109, 0.23], [0.103, 0.25],
    [0.096, 0.252 + height * 0.20], [0.074, 0.25 + height * 0.58],
    [0.046, 0.25 + height * 0.83], [0.02, 0.25 + height * 0.95], [0, 0.25 + height],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 20), enamel, 0, 0, -0.008);
  crown.scale.z = 0.91;
  band(head, foil, 0.204, 0.124, 0.115, 0.008, -0.008);
  band(head, M.gold, 0.235, 0.109, 0.1, 0.008, -0.008);
  for (let row = 0; row < (side ? 2 : 3); row++) {
    const [radius, y] = [[0.109, 0.253], [0.104, 0.265 + height * 0.25], [0.085, 0.266 + height * 0.51]][row];
    band(head, foil, y + 0.009, radius, radius * 0.91, 0.006, -0.008);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      const petal = part(head, new THREE.OctahedronGeometry(1), i % 2 ? M.gold : foil,
        Math.sin(a) * radius, y + 0.021, Math.cos(a) * radius * 0.91 - 0.008);
      petal.rotation.y = a;
      petal.scale.set(0.027 - row * 0.004, 0.039 - row * 0.004, 0.021);
    }
  }
  oval(head, foil, 0, 0.253 + height, -0.008, 0.021, 0.035, 0.020);
  const crest = [[0, 0.173], [-0.043, 0.229], [0, 0.286 + height * 0.20], [0.043, 0.229]];
  plate(head, foil, crest, (x, y) => 0.107 - 0.38 * (y - 0.205) - 1.1 * x * x, 0.015);
  const gem = part(head, new THREE.OctahedronGeometry(1), enamel, 0, 0.23, 0.126);
  gem.scale.set(0.024, 0.052, 0.021);
  return [foil, enamel];
}

export function dressTrishira(rig) {
  const { chest, hips, M } = rig;
  const foil = new THREE.MeshStandardMaterial({ color: gold, roughness: 0.43, metalness: 0.43 });
  rig.mats.push(foil);
  const bib = [[0.014, 0.266], [0.161, 0.302], [0.284, 0.249], [0.262, 0.164],
    [0.188, 0.118], [0.043, 0.106], [0.01, 0.157]];
  const shape = (outline, s) => outline.map(([x, y]) => [s * x, y]);
  const shell = (x) => 0.149 - x * x * 0.89;
  for (const s of [-1, 1]) {
    plate(chest, foil, shape(bib, s), shell, 0.015);
    const inset = bib.map(([x, y]) => [0.143 + (x - 0.143) * 0.91, 0.207 + (y - 0.207) * 0.85]);
    plate(chest, M.cloth, shape(inset, s), (x) => shell(x) + 0.013, 0.011);
    for (let i = 0; i < 4; i++) {
      const x = s * (0.073 + i * 0.047), y = 0.231 - i * 0.005;
      const blade = [[x, y + 0.037], [x - 0.017, y + 0.007], [x, y - 0.028], [x + 0.017, y + 0.007]];
      plate(chest, foil, blade, (u) => shell(u) + 0.023, 0.006);
    }
    // Padded cloth rolls over the shoulder and tapers away from the three necks.
    sweepPart(chest, M.cloth, [[s * 0.128, 0.292, -0.054, 0.038, 0.064],
      [s * 0.197, 0.308, -0.049, 0.050, 0.084], [s * 0.270, 0.299, -0.032, 0.056, 0.092],
      [s * 0.331, 0.268, -0.027, 0.045, 0.082], [s * 0.354, 0.246, -0.033, 0.017, 0.048]],
      { around: 14, along: 3, cap: 0.52 });
    const scales = [[0.215, 0.318], [0.263, 0.325], [0.314, 0.302], [0.248, 0.269], [0.296, 0.271]];
    for (const [x, y] of scales) {
      const diamond = part(chest, new THREE.OctahedronGeometry(1), foil, s * x, y, 0.059);
      diamond.rotation.z = -s * 0.29;
      diamond.scale.set(0.041, 0.028, 0.048);
    }
  }
  rosette(chest, foil, M.cloth, 0, 0.181, 0.183, 0.047);
  for (const s of [-1, 1]) {
    cord(chest, foil, [[s * 0.195, 0.115, 0.121], [s * 0.149, 0.074, 0.137], [s * 0.091, 0.033, 0.146],
      [s * 0.041, 0.018, 0.146]], 0.007);
    cord(chest, M.cloth, [[s * 0.181, 0.104, 0.131], [s * 0.139, 0.058, 0.143], [s * 0.087, 0.018, 0.151],
      [s * 0.045, 0.004, 0.148]], 0.010);
  }
  rosette(hips, foil, M.cloth, 0, 0.086, 0.171, 0.05);
  for (const s of [-1, 1]) {
    panel(hips, M.cloth, foil, 0.148, 0.47, s * 0.050, 0.069, 0.192, s * 0.24);
    panel(hips, M.cloth2, foil, 0.118, 0.38, s * 0.099, 0.063, -0.157, s * 0.25, true);
  }
}
