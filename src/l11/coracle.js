import * as THREE from 'three';
import { M4 } from '../level.js';

// A tarred basket boat, turned over with the ferry paddle holding its mouth toward the bridge.
export function coracleShelter(batch, x, y, z, terrain) {
  const hull = M4(x, y + 0.94, z, 1.03, 1, 1, 0.94, -0.82);
  const sections = 16;
  const profile = [[1.48, 0], [1.44, 0.17], [1.2, 0.43], [0.75, 0.66], [0, 0.73]];
  function shell(points, color) {
    const curve = points.map(([radius, height]) => new THREE.Vector2(radius, height));
    batch.add('bark', new THREE.LatheGeometry(curve, sections), hull, color, 0.06);
  }
  shell(profile, 0x3e312a);
  shell(profile.map(([radius, height]) => [radius * 0.96, height - 0.045]).reverse(), 0xa56c36);
  shell([[1.42, -0.045], [1.48, -0.035], [1.5, 0.015], [1.47, 0.065]], 0xc79553);

  const roundSpar = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  function spar(a, b, width, depth, color) {
    const along = b.clone().sub(a);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize());
    const matrix = new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), rotation, new THREE.Vector3(width, along.length(), depth));
    batch.add('bark', roundSpar, matrix, color, 0.06);
  }
  // Split bamboo follows the inside of the hull. Two hoops bind the ribs together.
  for (const [radius, height] of [[1.31, 0.22], [0.89, 0.52]]) {
    shell([[radius + 0.015, height - 0.018], [radius - 0.035, height - 0.025], [radius - 0.035, height + 0.025], [radius + 0.015, height + 0.018]].reverse(), 0xb18a50);
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const rib = profile.map(([radius, height]) => new THREE.Vector3(
      Math.sin(angle) * radius * 0.95, height - 0.07, Math.cos(angle) * radius * 0.95
    ).applyMatrix4(hull));
    for (let j = 1; j < rib.length; j++) spar(rib[j - 1], rib[j], 0.027, 0.027, 0xcd9a5c);
  }
  const brace = new THREE.Vector3(-0.94, -0.02, 1.09).applyMatrix4(hull);
  const foot = new THREE.Vector3(brace.x + 0.18, 0, brace.z + 0.26);
  foot.y = terrain(foot.x, foot.z) - 0.04;
  const shoulder = foot.clone().lerp(brace, 0.69);
  spar(foot, brace, 0.043, 0.043, 0x90643b);
  spar(shoulder, brace, 0.125, 0.055, 0xb07942);
}
