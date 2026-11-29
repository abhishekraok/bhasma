import * as THREE from 'three';
import { sweep } from './organic.js';
import { pleatGeometry } from './body.js';

export function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function oval(parent, material, x, y, z, width, height, depth, tilt = 0) {
  const mesh = part(parent, new THREE.SphereGeometry(1, 12, 8), material, x, y, z);
  mesh.scale.set(width, height, depth);
  mesh.rotation.z = tilt;
  return mesh;
}

export function sweepPart(parent, material, stations, opts = { around: 9, along: 3 }) {
  return part(parent, sweep(stations, opts), material);
}

export function cord(parent, material, points, radius, radialSegments = 5) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return part(parent, new THREE.TubeGeometry(path, (points.length - 1) * 3, radius, radialSegments, false), material);
}

export function band(parent, mat, y, width, depth, thickness, z = 0) {
  const mesh = part(parent, new THREE.TorusGeometry(1, 0.1, 6, 24), mat, 0, y, z);
  // Stretch the centre line into an oval without also stretching the wire thickness.
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y), wire = (r - 1) * thickness * 10;
    pos.setXYZ(i, x / r * (width + wire), pos.getZ(i) * thickness * 10, -y / r * (depth + wire));
  }
  mesh.geometry.computeVertexNormals();
  return mesh;
}

export function plate(parent, material, points, front, depth = 0.01) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: depth * 0.22, bevelThickness: depth * 0.24, bevelSegments: 1,
  });
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + front(pos.getX(i), pos.getY(i)));
  geometry.computeVertexNormals();
  return part(parent, geometry, material);
}

// Rigid ornaments on the same joint should share its material batches.
export function attachRigidParts(parent, group) {
  group.updateMatrix();
  for (const child of [...group.children]) {
    child.applyMatrix4(group.matrix);
    parent.add(child);
  }
  group.removeFromParent();
}

export function panel(parent, field, trim, width, length, x, y, z, tilt = 0, reverse = false) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.set(reverse ? 0.11 : -0.12, reverse ? Math.PI : 0, tilt);
  const geometry = pleatGeometry(width, length, 4, 1.23);
  part(group, geometry, field);
  const pos = geometry.attributes.position;
  const { widthSegments, heightSegments } = geometry.parameters;
  const stride = widthSegments + 1;
  const point = (row, col, lift = 0) => {
    const i = row * stride + col;
    return [pos.getX(i), pos.getY(i), pos.getZ(i) + lift];
  };
  for (const col of [1, widthSegments - 1]) {
    const seam = Array.from({ length: heightSegments + 1 }, (_, row) => point(row, col, 0.003));
    cord(group, trim, seam, 0.0045, 4);
  }
  const hem = Array.from({ length: stride }, (_, col) => point(heightSegments, col));
  cord(group, trim, hem, 0.0045, 4);
  attachRigidParts(parent, group);
}

// Profiles are neck to crown, with a narrow front ridge for the nose and centre of the brow.
export function sculptFace(head, M, eyeMat, {
  jaw = 0.085, cheek = 0.105, temple = 0.104, depth = 1, brow = 0.25,
  eye = 0.016, chin = 0.016, nose = 0.131, mouth = 0.037, scowl = 0.011, covered = false,
} = {}) {
  const rows = [
    [-0.026, 0.043, 0.050, 0.010], [chin, jaw * 0.87, 0.068, 0.023],
    [0.069, jaw, 0.076, 0.023], [0.103, cheek, 0.088, 0.014],
    [0.131, cheek * 0.96, 0.084, 0.012], [0.156, temple, 0.088, 0.012],
    [0.194, temple * 0.96, 0.086, 0.007], [0.221, temple * 0.8, 0.073, 0.0],
    [brow, 0.037, 0.042, -0.005],
  ];
  const zAt = (x, y, radius, center, direction) => {
    const recession = 0.014 * Math.exp(-((Math.abs(x) - 0.042) ** 2 / 0.00057 + (y - 0.128) ** 2 / 0.00022));
    return center + depth * radius * direction - recession * Math.max(0, direction);
  };
  const front = (x, y) => {
    const i = rows.findIndex(([h]) => y <= h);
    const a = rows[Math.max(0, i - 1)], b = rows[i < 0 ? rows.length - 1 : i];
    const t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0] || 1), 0, 1);
    const width = THREE.MathUtils.lerp(a[1], b[1], t);
    return zAt(x, y, THREE.MathUtils.lerp(a[2], b[2], t), THREE.MathUtils.lerp(a[3], b[3], t),
      Math.sqrt(Math.max(0, 1 - (x / width) ** 2)));
  };
  const position = [], index = [], sides = 24;
  for (let row = 0; row < rows.length; row++) {
    const [y, width, radius, center] = rows[row];
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, x = Math.sin(a) * width;
      position.push(x, y, zAt(x, y, radius, center, Math.cos(a)));
      if (row + 1 === rows.length) continue;
      const p = row * sides + i, q = row * sides + (i + 1) % sides;
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const last = (rows.length - 1) * sides;
    index.push(0, i + 1, i, last, last + i, last + i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  part(head, geo, M.skin);

  const paint = (material, points, rise = 0.005) => {
    const vertices = points.map(([x, y]) => new THREE.Vector2(x, y));
    const geo = new THREE.ShapeGeometry(new THREE.Shape(vertices));
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, front(pos.getX(i), pos.getY(i)) + rise);
    geo.computeVertexNormals();
    return part(head, geo, material);
  };
  sweepPart(head, M.skin, [[0, 0.148, front(0, 0.148), 0.011, 0.009],
    [0, 0.114, nose - 0.014, 0.012, 0.017], [0, 0.091, nose, 0.018, 0.014]]);
  if (!covered) {
    cord(head, M.dark, [[-mouth, 0.051 - scowl, front(-mouth, 0.051 - scowl) + 0.003],
      [-mouth * 0.58, 0.051, front(mouth * 0.58, 0.051) + 0.008], [0, 0.049, front(0, 0.049) + 0.012],
      [mouth * 0.58, 0.051, front(mouth * 0.58, 0.051) + 0.008], [mouth, 0.051 - scowl, front(mouth, 0.051 - scowl) + 0.003]], 0.004);
    oval(head, M.skin, 0, 0.038, front(0, 0.038) + 0.005, mouth * 0.65, 0.007, 0.009);
  }
  for (const side of [-1, 1]) {
    const x = side * 0.043, z = front(x, 0.127);
    oval(head, M.skin, side * (cheek + 0.002), 0.106, 0, 0.019, 0.031, 0.021).rotation.z = -side * 0.23;
    oval(head, M.dark, side * (cheek + 0.008), 0.108, 0.015, 0.008, 0.018, 0.005);
    oval(head, M.dark, side * 0.013, 0.09, nose + 0.005, 0.007, 0.004, 0.004);
    oval(head, M.dark, x, 0.127, z + 0.006, eyeMat ? 0.026 : 0.020, eyeMat ? 0.016 : 0.009, 0.011).rotation.z = side * (eyeMat ? 0.25 : 0.08);
    if (eyeMat) oval(head, eyeMat, x, 0.127, z + 0.015, eye, eye * 0.53, 0.008).rotation.z = side * 0.25;
    const edge = [[0.018, 0.139], [0.037, 0.149], [0.059, 0.155 + scowl], [0.082, 0.149 + scowl]];
    cord(head, M.skin, edge.map(([px, y]) => [side * px, y, front(px, y) + 0.005]), 0.011);
    cord(head, M.hair, edge.map(([px, y]) => [side * px, y + 0.003, front(px, y) + 0.014]), 0.0055);
  }
  return { front, paint };
}

export function rosette(parent, edge, center, x, y, z, radius) {
  const rim = part(parent, new THREE.TorusGeometry(radius, radius * 0.13, 5, 12), edge, x, y, z);
  part(parent, new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, radius * 0.24, 12), center, x, y, z - radius * 0.12).rotation.x = Math.PI / 2;
  oval(parent, edge, x, y, z + radius * 0.13, radius * 0.31, radius * 0.31, radius * 0.19);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    oval(parent, edge, x + Math.sin(a) * radius * 0.75, y + Math.cos(a) * radius * 0.75, z + radius * 0.05,
      radius * 0.115, radius * 0.115, radius * 0.11);
  }
  return rim;
}
