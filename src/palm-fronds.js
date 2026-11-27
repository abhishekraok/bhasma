import * as THREE from 'three';

// The frond runs along +Z. Scale the cross-section and reach independently.
function palmFrond(pairs, bend) {
  const positions = [];
  const spine = (t) => t * (0.62 - bend * t);
  const point = (x, t, sag = 0) => [x, spine(t) - sag, t];
  // Keep both faces in the existing foliage batch so a crown reads from below and above.
  const triangle = (a, b, c) => positions.push(...a, ...b, ...c, ...a, ...c, ...b);

  // A narrow rib connects the two combs of leaflets.
  const segments = 5;
  for (let i = 0; i < segments; i++) {
    const a = i / segments, b = (i + 1) / segments;
    const wa = 0.055 * (1 - a) + 0.006, wb = 0.055 * (1 - b) + 0.006;
    const left = point(-wa, a), right = point(wa, a), nextLeft = point(-wb, b), nextRight = point(wb, b);
    triangle(left, right, nextLeft);
    triangle(right, nextRight, nextLeft);
  }

  const spacing = 0.64 / pairs;
  for (let i = 0; i < pairs; i++) {
    for (const side of [-1, 1]) {
      const t = 0.17 + spacing * (i + (side === 1 ? 0.27 : 0));
      const width = Math.pow(Math.sin(Math.PI * (t - 0.04) / 0.91), 0.72);
      const heel = point(0, t - 0.026);
      const tip = point(side * width, t + 0.12 + i / pairs * 0.04, width * 0.08);
      const toe = point(0, t + spacing * 1.08);
      triangle(heel, tip, toe);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export const COCONUT_FROND = palmFrond(7, 0.87);
export const ARECA_FROND = palmFrond(6, 0.73);
export const DISTANT_FROND = palmFrond(3, 0.88);
