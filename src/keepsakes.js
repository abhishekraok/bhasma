import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lathe = (profile, sides) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
const tube = (points, radius, segments) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), segments, radius, 6,
);

function colored(geometry, color, shade = () => 1) {
  const base = new THREE.Color(color), vertices = geometry.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  for (let i = 0; i < vertices.count; i++) {
    const value = shade(vertices.getX(i), vertices.getY(i), vertices.getZ(i));
    colors.set([base.r * value, base.g * value, base.b * value], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function tulasiBead() {
  // The lathe runs through the bore and back to the first end of the bead.
  const wood = lathe([
    [0.035, -0.152], [0.09, -0.149], [0.121, -0.118], [0.134, -0.067], [0.14, 0.015],
    [0.127, 0.092], [0.1, 0.138], [0.068, 0.15], [0.035, 0.15], [0.034, -0.15], [0.035, -0.152],
  ], 12);
  colored(wood, 0xc99a64, (x, y, z) => {
    const radius = Math.hypot(x, z), angle = Math.atan2(x, z);
    if (radius < 0.04) return 0.25;
    return 0.82 + Math.sin(angle * 5 + y * 12) * 0.18 + Math.sin(angle * 11 - y * 18) * 0.10;
  });
  // Uneven sides and an oblong cross-section keep the bead looking cut from a twig.
  wood.scale(1, 1, 0.87).rotateZ(-Math.PI / 2).translate(-0.09, 0.127, 0);

  const loop = tube([
    [0.04, 0.126, 0], [0.115, 0.078, 0.035], [0.245, 0.034, 0.145], [0.353, 0.027, 0.085],
    [0.331, 0.028, -0.062], [0.229, 0.036, -0.1], [0.138, 0.061, -0.022], [0.115, 0.078, 0.035],
  ], 0.024, 20);
  const ends = tube([
    [-0.35, 0.033, 0.105], [-0.282, 0.04, 0.05], [-0.243, 0.12, 0], [-0.074, 0.127, 0],
  ], 0.023, 8);
  const knot = tube([
    [0.118, 0.054, -0.034], [0.161, 0.072, -0.01], [0.133, 0.096, 0.046], [0.091, 0.071, 0.048],
    [0.113, 0.054, 0.01], [0.153, 0.053, -0.04],
  ], 0.023, 10);
  return mergeGeometries([wood, colored(loop, 0x9e4833), colored(ends, 0x9e4833), colored(knot, 0xbb6446)])
    .rotateY(-0.38);
}

function kamandalu() {
  const body = lathe([
    [0, 0], [0.131, 0], [0.145, 0.028], [0.151, 0.062], [0.197, 0.105], [0.225, 0.169],
    [0.228, 0.215], [0.211, 0.266], [0.177, 0.306], [0.118, 0.343], [0.094, 0.363],
    [0.097, 0.385], [0.129, 0.41], [0.105, 0.414], [0.075, 0.385], [0.072, 0.354],
    [0.132, 0.302], [0.17, 0.242], [0.158, 0.169], [0, 0.126],
  ], 20);
  colored(body, 0xc5904e, (x, y, z) => {
    const radius = Math.hypot(x, z);
    const inside = radius < 0.08 || (y > 0.33 && radius < 0.093);
    return (inside ? 0.33 : 0.88) + 0.1 * Math.cos(Math.atan2(x, z) * 5 + y * 11);
  });

  const band = (radius, width, y, color) => colored(
    new THREE.TorusGeometry(radius, width, 5, 20).rotateX(Math.PI / 2).translate(0, y, 0), color,
  );
  const handle = tube([
    [-0.132, 0.327, 0], [-0.159, 0.463, 0], [-0.114, 0.579, 0], [0, 0.616, 0],
    [0.114, 0.579, 0], [0.159, 0.463, 0], [0.132, 0.327, 0],
  ], 0.025, 16);
  const spout = lathe([
    [0.061, 0], [0.06, 0.04], [0.038, 0.16], [0.042, 0.205],
    [0.031, 0.211], [0.023, 0.194], [0.023, 0.104], [0, 0.104],
  ], 10);
  colored(spout, 0xe1b267, (x, y, z) => Math.hypot(x, z) < 0.027 ? 0.24 : 1);
  spout.rotateZ(-Math.PI * 0.32).translate(0.181, 0.266, 0.04);

  return mergeGeometries([
    body, colored(handle, 0xc78f49), spout, band(0.129, 0.012, 0.41, 0xe4b970),
    band(0.218, 0.012, 0.25, 0xaa6836), band(0.151, 0.01, 0.052, 0xddab60),
  ]).rotateY(-0.48);
}

// One mesh per keepsake. Build the shapes before the game's seeded random stream starts.
const models = {
  bead: { geometry: tulasiBead(), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x3e2414, emissiveIntensity: 0.38 }) },
  soma: { geometry: kamandalu(), material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.52, emissive: 0x4c3211, emissiveIntensity: 0.32 }) },
};

export function keepsakeMesh(kind) {
  const model = kind === 'soma' ? models.soma : models.bead;
  // Keep the old pickup's geometry and material UUID draws in seeded level generation.
  const mesh = new THREE.Mesh(model.geometry.clone(), model.material.clone());
  mesh.castShadow = true;
  return mesh;
}
