import * as THREE from 'three';
import { attachRigidParts, band, cord, oval, panel, part, plate, rosette, sculptFace, sweepPart } from '../cast-sculpt.js';

function goldLeaf() {
  return new THREE.MeshStandardMaterial({ color: 0xd4a560, roughness: 0.43, metalness: 0.40 });
}

export function dressCandaHead(head, M, eyeMat) {
  const leaf = goldLeaf();
  const { front, paint } = sculptFace(head, M, eyeMat, {
    jaw: 0.068, cheek: 0.108, temple: 0.101, nose: 0.139, mouth: 0.036, scowl: 0.020,
  });
  oval(head, M.hair, 0, 0.189, -0.016, 0.109, 0.081, 0.096);
  for (const s of [-1, 1]) {
    paint(M.cloth, [[s * 0.034, 0.094], [s * 0.086, 0.131], [s * 0.104, 0.144],
      [s * 0.088, 0.093], [s * 0.063, 0.066]], 0.011);
    cord(head, leaf, [[0.036, 0.1], [0.071, 0.108], [0.096, 0.138]]
      .map(([x, y]) => [s * x, y, front(x, y) + 0.014]), 0.004);
    sweepPart(head, M.hair, [[s * 0.067, 0.219, -0.063, 0.035, 0.036], [s * 0.103, 0.138, -0.083, 0.025, 0.025],
      [s * 0.11, 0.063, -0.105, 0.021, 0.015], [s * 0.082, -0.094, -0.191, 0.006, 0.012]]);
    rosette(head, leaf, M.cloth, s * 0.105, 0.078, 0.026, 0.023);
    sweepPart(head, M.gold, [[s * 0.114, 0.084, 0.017, 0.007], [s * 0.122, 0.041, 0.018, 0.008],
      [s * 0.105, 0.006, 0.012, 0.006]]);
  }
  band(head, leaf, 0.192, 0.111, 0.100, 0.009, -0.011);
  band(head, M.cloth, 0.207, 0.112, 0.105, 0.014, -0.015);
  // Hammered leaves overlap around a narrow swept flame, readable above a fencer's ducked head.
  for (const s of [-1, 1]) {
    const wings = [[0.025, 0.178], [0.053, 0.261], [0.087, 0.306], [0.133, 0.319],
      [0.105, 0.28], [0.098, 0.212], [0.069, 0.17]];
    plate(head, leaf, wings.map(([x, y]) => [s * x, y]), (x, y) => 0.1 - 2.1 * x * x - (y - 0.19) * 0.48, 0.012);
  }
  const plume = [[0, 0.181], [-0.041, 0.24], [-0.055, 0.35], [-0.028, 0.437],
    [0.019, 0.482], [0.005, 0.398], [0.048, 0.344], [0.056, 0.262], [0.031, 0.191]];
  const crownFace = (x, y) => 0.104 - 0.53 * (y - 0.194) - 1.4 * x * x;
  plate(head, leaf, plume, crownFace, 0.014);
  plate(head, M.cloth, plume.map(([x, y]) => [x * 0.78, 0.32 + (y - 0.32) * 0.87]),
    (x, y) => crownFace(x, y) + 0.014, 0.009);
  cord(head, leaf, [[0, 0.206, 0.119], [-0.017, 0.275, 0.096], [-0.013, 0.34, 0.067], [-0.017, 0.408, 0.019]], 0.007);
  oval(head, leaf, 0, 0.181, 0.112, 0.018, 0.023, 0.009);
  oval(head, M.cloth, 0, 0.182, 0.122, 0.008, 0.011, 0.006);
  return [leaf];
}

export function dressMundaHead(head, M, eyeMat) {
  const edge = goldLeaf();
  const { front, paint } = sculptFace(head, M, eyeMat, {
    jaw: 0.126, cheek: 0.127, temple: 0.114, chin: 0.008, brow: 0.259, depth: 1.07, mouth: 0.062, nose: 0.147, eye: 0.02,
  });
  // A bare, bruised scalp shows through a low iron brow band.
  const darkIron = new THREE.MeshStandardMaterial({ color: 0x464245, roughness: 0.44, metalness: 0.51 });
  for (const [y, radius] of [[0.191, 0.119], [0.208, 0.112], [0.225, 0.105]]) {
    band(head, y === 0.208 ? darkIron : M.steel, y, radius, radius * 0.90, y === 0.208 ? 0.013 : 0.007);
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    oval(head, edge, Math.sin(a) * 0.122, 0.208, Math.cos(a) * 0.107, 0.009, 0.009, 0.009);
  }
  paint(M.cloth2, [[-0.066, 0.166], [-0.021, 0.169], [-0.012, 0.181], [0.038, 0.168],
    [0.067, 0.166], [0.058, 0.150], [0.016, 0.155], [-0.024, 0.153], [-0.060, 0.155]], 0.015);
  const scar = [[0.094, 0.149], [0.068, 0.134], [0.071, 0.108], [0.052, 0.091]];
  cord(head, M.bone, scar.map(([x, y]) => [x, y, front(x, y) + 0.010]), 0.004);
  for (const s of [-1, 1]) {
    sweepPart(head, M.bone, [[s * 0.065, 0.036, 0.078, 0.021, 0.018],
      [s * 0.089, 0.065, 0.103, 0.020, 0.015], [s * 0.108, 0.098, 0.114, 0.015, 0.012],
      [s * 0.114, 0.124, 0.120, 0.009, 0.009], [s * 0.107, 0.142 + s * 0.016, 0.126, 0.003]]);
    const ear = new THREE.Group();
    ear.position.set(s * 0.128, 0.073, 0.005);
    ear.rotation.y = s * 0.715;
    rosette(ear, edge, darkIron, 0, 0, 0, 0.048);
    attachRigidParts(head, ear);
    oval(head, M.dark, s * 0.076, 0.045, 0.068, 0.019, 0.014, 0.018);
  }
  return [edge, darkIron];
}

function twinBuckle(parent, M, leaf, y, z, size) {
  rosette(parent, leaf, M.cloth2, 0, y, z, size);
  for (const s of [-1, 1]) {
    const mark = part(parent, new THREE.OctahedronGeometry(1), M.bone, s * size * 0.29, y + size * 0.13, z + size * 0.25);
    mark.scale.set(size * 0.15, size * 0.42, size * 0.10);
  }
}

export function dressCanda(rig) {
  const { chest, hips, armL, armR, M } = rig, leaf = goldLeaf();
  rig.mats.push(leaf);
  const torso = (x, y) => 0.116 + Math.min(0.037, y * 0.15) - 1.78 * x * x;
  const sash = [[-0.222, 0.237], [-0.188, 0.29], [-0.083, 0.224], [0.035, 0.152],
    [0.133, 0.054], [0.132, -0.005], [0.098, -0.063], [-0.032, 0.08]];
  plate(chest, leaf, sash, torso, 0.008);
  const red = sash.map(([x, y]) => [x * 0.956, 0.112 + (y - 0.112) * 0.948]);
  plate(chest, M.cloth, red, (x, y) => torso(x, y) + 0.009, 0.007);
  for (const sign of [-1, 1]) {
    const arm = sign < 0 ? armR : armL;
    const spaulder = [[-0.039, 0.044], [0.012, 0.084], [0.058, 0.025], [0.055, -0.048], [0.006, -0.086], [-0.051, -0.031]];
    plate(arm.up, leaf, spaulder, (x) => 0.074 - 2 * x * x, 0.013);
    const inset = spaulder.map(([x, y]) => [x * 0.71, y * 0.78]);
    plate(arm.up, M.cloth, inset, (x) => 0.086 - 2 * x * x, 0.010);
    cord(arm.up, leaf, [[0.009, 0.055, 0.104], [0.027, 0.014, 0.099], [0.007, -0.046, 0.105]], 0.006);
    band(arm.fo, M.cloth, -0.16, 0.046, 0.049, 0.015);
    band(arm.fo, leaf, -0.131, 0.049, 0.052, 0.007);
  }
  twinBuckle(hips, M, leaf, 0.082, 0.143, 0.043);
  panel(hips, M.cloth, leaf, 0.139, 0.44, -0.032, 0.074, 0.188, -0.29);
  panel(hips, M.cloth2, M.cloth, 0.091, 0.30, 0.083, 0.070, 0.161, 0.36);
  for (const s of [-1, 1]) panel(hips, M.cloth, leaf, 0.10, 0.37 - 0.045 * s, s * 0.082, 0.057, -0.133, s * 0.42, true);
}

export function dressMunda(rig) {
  const { chest, hips, armL, armR, M } = rig, leaf = goldLeaf();
  rig.mats.push(leaf);
  // Riveted belly straps and broad iron cheeks echo the weight of his club.
  const strap = [[0.024, -0.030], [0.075, 0.109], [0.134, 0.235], [0.198, 0.296],
    [0.254, 0.278], [0.220, 0.199], [0.172, 0.126], [0.099, -0.068], [0.043, -0.083]];
  for (const s of [-1, 1]) {
    const arm = s < 0 ? armR : armL;
    const surface = (x, y) => 0.319 - 0.55 * y - 0.82 * x * x;
    plate(chest, M.leather, strap.map(([x, y]) => [s * x, y]), surface, 0.014);
    cord(chest, M.dark, strap.slice(0, 5).map(([x, y]) => [s * x, y, surface(s * x, y) + 0.009]), 0.006);
    for (const [x, y] of [[0.074, -0.041], [0.094, 0.026], [0.117, 0.095], [0.147, 0.149], [0.182, 0.209], [0.218, 0.259]]) {
      oval(chest, leaf, s * x, y, surface(x, y) + 0.020, 0.013, 0.013, 0.008);
    }
    const shell = [[-0.104, -0.023], [-0.097, 0.067], [-0.040, 0.103], [0.049, 0.099],
      [0.108, 0.046], [0.119, -0.035], [0.066, -0.093], [-0.055, -0.093]];
    plate(arm.up, leaf, shell, (x) => 0.107 - 1.55 * x * x, 0.019);
    plate(arm.up, M.steel, shell.map(([x, y]) => [x * 0.84, y * 0.79]),
      (x) => 0.124 - 1.55 * x * x, 0.016);
    for (const [x, y] of [[0, 0.065], [0.069, 0.023], [-0.062, 0.023], [0.023, -0.038], [-0.032, -0.043]]) {
      const boss = part(arm.up, new THREE.OctahedronGeometry(1), leaf, x, y, 0.146 - x * x);
      boss.scale.set(0.026, 0.021, 0.031);
    }
    band(arm.fo, M.leather, -0.164, 0.070, 0.069, 0.022);
    band(arm.fo, M.steel, -0.204, 0.073, 0.070, 0.013);
    band(arm.fo, leaf, -0.132, 0.073, 0.072, 0.009);
    panel(hips, M.cloth, M.leather, 0.189, 0.42, s * 0.117, 0.068, 0.23, s * 0.24);
  }
  cord(chest, M.leather, [[-0.188, 0.272, 0.084], [-0.193, 0.318, -0.024], [-0.121, 0.244, -0.125],
    [0, 0.156, -0.192], [0.126, 0.04, -0.153], [0.171, -0.016, -0.101]], 0.027);
  band(hips, M.leather, 0.065, 0.272, 0.217, 0.024);
  panel(hips, M.cloth2, leaf, 0.19, 0.43, 0, 0.053, 0.265);
  panel(hips, M.cloth, M.leather, 0.28, 0.38, 0, 0.062, -0.202, 0, true);
  twinBuckle(hips, M, leaf, 0.077, 0.254, 0.062);
}
