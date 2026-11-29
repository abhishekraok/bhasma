import * as THREE from 'three';
import { attachRigidParts, band, cord, oval, panel, part, plate, rosette, sculptFace, sweepPart } from '../cast-sculpt.js';

function officerMetal() {
  return new THREE.MeshStandardMaterial({ color: 0x414b50, roughness: 0.53, metalness: 0.39 });
}

export function dressCiksuraHead(head, M, eyeMat) {
  const cuirass = officerMetal();
  const tawny = new THREE.MeshStandardMaterial({ color: 0xc38b56, roughness: 0.47, metalness: 0.39 });
  sculptFace(head, M, eyeMat, { jaw: 0.088, cheek: 0.105, temple: 0.104, nose: 0.127, mouth: 0.039, scowl: 0.009 });
  const profile = [[0.12, 0.14], [0.133, 0.163], [0.129, 0.198], [0.116, 0.242],
    [0.093, 0.283], [0.057, 0.319], [0.021, 0.338], [0, 0.342]];
  const dome = part(head, new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)), 24), cuirass, 0, 0, -0.008);
  dome.scale.z = 0.91;
  band(head, tawny, 0.173, 0.128, 0.117, 0.009, -0.008);
  band(head, M.dark, 0.19, 0.128, 0.118, 0.006, -0.008);
  for (const s of [-1, 1]) {
    const cheek = [[0.068, 0.163], [0.131, 0.171], [0.146, 0.110], [0.128, 0.039],
      [0.090, 0.027], [0.064, 0.071], [0.083, 0.102]];
    plate(head, cuirass, cheek.map(([x, y]) => [s * x, y]), (x) => 0.128 - 4 * x * x, 0.011);
    cord(head, tawny, [[s * 0.067, 0.162, 0.124], [s * 0.085, 0.102, 0.115], [s * 0.063, 0.070, 0.127],
      [s * 0.091, 0.028, 0.11], [s * 0.129, 0.039, 0.072]], 0.005);
    for (const y of [0.05, 0.077, 0.106, 0.135]) oval(head, tawny, s * 0.105, y, 0.106, 0.008, 0.008, 0.007);
    // Mahiṣa's buffalo horns sweep forward at the roots and return at their points.
    sweepPart(head, M.bone, [[s * 0.105, 0.24, -0.014, 0.034, 0.031], [s * 0.157, 0.248, -0.009, 0.035, 0.029],
      [s * 0.209, 0.277, 0.016, 0.028, 0.025], [s * 0.248, 0.315, 0.025, 0.017, 0.016],
      [s * 0.261, 0.354, 0.013, 0.008], [s * 0.248, 0.393, -0.003, 0.001]]);
    rosette(head, tawny, M.dark, s * 0.117, 0.238, 0.018, 0.025);
    cord(head, tawny, [[s * 0.083, 0.184, 0.083], [s * 0.081, 0.236, 0.073], [s * 0.065, 0.278, 0.059],
      [s * 0.048, 0.309, 0.026], [0, 0.335, 0.014]], 0.005);
  }
  const crest = [[0, 0.217], [-0.023, 0.177], [-0.014, 0.135], [0, 0.091], [0.014, 0.135], [0.023, 0.177]];
  plate(head, tawny, crest, (x, y) => 0.123 + 0.047 * Math.sin((0.217 - y) * Math.PI * 6), 0.007);
  oval(head, M.cloth, 0, 0.193, 0.151, 0.01, 0.013, 0.005);
  // A low horsehair crest follows the helmet's fore-aft curve.
  for (let i = 0; i < 14; i++) {
    const a = i / 13 * 2.06, y = 0.29 + Math.sin(a) * 0.054, z = 0.069 - i * 0.015;
    const h = 0.075 + Math.sin(a) * 0.077;
    sweepPart(head, i % 4 ? M.cloth : M.cloth2, [[0, y, z, 0.032, 0.012],
      [0.003 * Math.sin(i), y + h * 0.57, z - 0.024, 0.031, 0.011],
      [0.005 * Math.cos(i), y + h, z - 0.056, 0.021, 0.003]]);
  }
  return [cuirass, tawny];
}

export function dressCiksura(rig) {
  const { chest, hips, armL, armR, M } = rig, cuirass = officerMetal();
  const trim = new THREE.MeshStandardMaterial({ color: 0xbd8856, roughness: 0.48, metalness: 0.41 });
  rig.mats.push(cuirass, trim);
  // Strings of overlapping iron lamellae, each stamped with a centre ridge and two rivets.
  const shells = [[0.258, 0.247, 0.118], [0.201, 0.268, 0.139], [0.146, 0.252, 0.161], [0.091, 0.218, 0.154], [0.039, 0.191, 0.144]];
  for (const [row, [y, width, radius]] of shells.entries()) {
    for (let i = 0; i < 14; i++) {
      const a = (i + (row % 2) * 0.5) / 14 * Math.PI * 2;
      const x = Math.sin(a) * width, z = Math.cos(a) * radius;
      const lamella = [[-0.051, 0.036], [0.049, 0.036], [0.049, -0.019], [0.03, -0.037],
        [-0.024, -0.037], [-0.049, -0.021]];
      const joint = new THREE.Group();
      joint.position.set(x, y, z);
      joint.rotation.y = Math.atan2(Math.sin(a) * radius, Math.cos(a) * width);
      plate(joint, row === 0 ? trim : cuirass, lamella, (u) => -1.2 * u * u, 0.013);
      const rivetZ = 0.014;
      for (const u of [-0.031, 0.031]) part(joint, new THREE.IcosahedronGeometry(0.007, 0), trim, u, 0.012, rivetZ).scale.z = 0.65;
      cord(joint, M.dark, [[-0.042, -0.026, 0.013], [0, -0.036, 0.016], [0.038, -0.026, 0.013]], 0.003);
      attachRigidParts(chest, joint);
    }
  }
  rosette(chest, trim, M.cloth, 0.004, 0.225, 0.169, 0.052);
  for (const s of [-1, 1]) {
    const arm = s < 0 ? armR : armL;
    for (let i = 0; i < 3; i++) {
      const radii = [0.065, 0.078, 0.082];
      band(arm.up, i === 0 ? trim : cuirass, 0.039 - i * 0.027, radii[i] + 0.012, 0.091 + i * 0.003, 0.016, -0.003);
    }
    cord(arm.up, M.cloth, [[s * 0.036, 0.041, 0.076], [s * 0.067, 0.012, 0.068],
      [s * 0.08, -0.023, 0.054], [s * 0.073, -0.051, 0.047]], 0.01);
    band(arm.fo, trim, -0.119, 0.062, 0.059, 0.009);
    band(arm.fo, cuirass, -0.156, 0.057, 0.054, 0.019);
  }
  for (const s of [-1, 1]) {
    panel(hips, M.cloth, trim, 0.160, 0.38, s * 0.070, 0.073, 0.190, s * 0.21);
    panel(hips, M.cloth2, trim, 0.160, 0.36, s * 0.082, 0.067, -0.161, s * 0.16, true);
  }
  rosette(hips, trim, M.cloth, 0, 0.076, 0.165, 0.043);
}
