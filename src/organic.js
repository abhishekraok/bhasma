// Smooth skins for the animal rigs (the boar, level 6's elephant, level 7's buffalo, lion and elephant). One mesh is
// swept through a row of ovals, so a leg can swell at the thigh and pinch at the hock, and a torso runs from rump to
// neck in one piece. The straight tubes and stacked balls these replace read as "moving cylinders" at boss size.
import * as THREE from 'three';

const V3 = THREE.Vector3;

// stations: [x, y, z, a, b?] in the parent's space: a point on the centreline and the oval's half-widths there. `a`
// lies across the body (the x axis, for a centreline in the y-z plane) and `b` at right angles to it and to the path;
// b defaults to a (a round section). The skin passes through every station (Catmull-Rom) and each end is closed with
// a dome `cap` times as deep as the oval is wide there, or flat with 0.
//   around: sides round the oval; along: rings between two stations; cap: one number or [start, end]
export function sweep(stations, { around = 18, along = 5, cap = 0.8 } = {}) {
  const n = stations.length, caps = Array.isArray(cap) ? cap : [cap, cap];
  const path = new THREE.CatmullRomCurve3(stations.map((s) => new V3(s[0], s[1], s[2])), false, 'catmullrom', 0.5);
  const size = new THREE.CatmullRomCurve3(stations.map((s) => new V3(s[3], s[4] ?? s[3], 0)), false, 'catmullrom', 0.5);
  const steps = (n - 1) * along, C = [], T = [], R = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps; C.push(path.getPoint(t)); T.push(path.getTangent(t).normalize()); const r = size.getPoint(t); R.push([Math.max(1e-4, r.x), Math.max(1e-4, r.y)]); }
  // The oval's own axes, carried along the path without twisting. A path in the y-z plane keeps `side` on x throughout.
  const side = new V3(1, 0, 0); if (Math.abs(T[0].x) > 0.9) side.set(0, 1, 0);
  side.addScaledVector(T[0], -side.dot(T[0])).normalize();
  const pos = [], idx = [], q = new THREE.Quaternion(), other = new V3(), p = new V3();
  const ring = (c, s, o, a, b) => { for (let k = 0; k < around; k++) { const f = (k / around) * Math.PI * 2; p.copy(c).addScaledVector(s, Math.cos(f) * a).addScaledVector(o, Math.sin(f) * b); pos.push(p.x, p.y, p.z); } };
  const dome = (c, t, s, o, a, b, depth, dir, order) => { // rings shrinking toward a pole `depth` beyond the end
    const h = depth * Math.min(a, b), rows = [];
    for (let j = 1; j <= 3; j++) { const u = (j / 4) * Math.PI / 2; rows.push([p.copy(c).addScaledVector(t, dir * Math.sin(u) * h).clone(), Math.cos(u)]); }
    if (order < 0) rows.reverse();
    for (const [cc, k] of rows) ring(cc, s, o, a * k, b * k);
  };
  let rings = 0;
  for (let i = 0; i <= steps; i++) {
    if (i > 0) { q.setFromUnitVectors(T[i - 1], T[i]); side.applyQuaternion(q); side.addScaledVector(T[i], -side.dot(T[i])).normalize(); }
    other.crossVectors(T[i], side);
    if (i === 0 && caps[0] > 0) { dome(C[0], T[0], side, other, R[0][0], R[0][1], caps[0], -1, -1); rings += 3; }
    ring(C[i], side, other, R[i][0], R[i][1]); rings++;
    if (i === steps && caps[1] > 0) { dome(C[i], T[i], side, other, R[i][0], R[i][1], caps[1], 1, 1); rings += 3; }
  }
  for (let i = 0; i < rings - 1; i++) for (let k = 0; k < around; k++) {
    const a = i * around + k, b = i * around + (k + 1) % around, c = a + around, d = b + around;
    idx.push(a, b, c, b, d, c);
  }
  // a pole (or the middle of a flat end) at each end, joined to its ring by a fan
  const end = (ringStart, c, t, depth, r, dir) => {
    const at = pos.length / 3; p.copy(c).addScaledVector(t, dir * depth * Math.min(r[0], r[1])); pos.push(p.x, p.y, p.z);
    for (let k = 0; k < around; k++) { const a = ringStart + k, b = ringStart + (k + 1) % around; if (dir < 0) idx.push(at, b, a); else idx.push(at, a, b); }
  };
  end(0, C[0], T[0], caps[0], R[0], -1); end((rings - 1) * around, C[steps], T[steps], caps[1], R[steps], 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// A leg in two lengths for a rig whose upper and lower leg each hang from their own joint and swing about x.
// a, b: the two lengths; r: radii at [top, joint, below the joint, ankle]; front: a foreleg (a hind one gets a thigh).
// kind 'slim' is a hoofed or pawed leg, thin below the joint; 'column' an elephant's pillar.
// Returns { up, lo }: geometry hanging from y = 0 to -a and from y = 0 to -b.
export function legSkin({ a, b, r, front, kind = 'slim', around = 16 }) {
  // The upper length starts well above its joint, inside the torso, so the shoulder or thigh slides under the body's
  // skin as the leg swings and no ball-and-socket shows.
  if (kind === 'column') return {
    up: sweep([[0, 0.5 * a, 0, r[0] * 0.86, r[0] * 1.06], [0, 0.05 * a, 0, r[0] * 1.02, r[0] * 1.1], [0, -0.55 * a, front ? 0.01 : -0.01, (r[0] + r[1]) / 2, (r[0] + r[1]) / 2 * 1.04], [0, -a, 0, r[1] * 1.02, r[1] * 1.04]], { around, cap: 0.35 }),
    lo: sweep([[0, 0.03, 0, r[2] * 1.03, r[2] * 1.05], [0, -0.35 * b, 0, r[2] * 0.97, r[2] * 0.98], [0, -0.75 * b, 0, r[3] * 0.96, r[3] * 0.98], [0, -b, 0.01, r[3] * 1.08, r[3] * 1.12]], { around, cap: [0.35, 0] }),
  };
  const up = front
    ? sweep([[0, 0.55 * a, -0.012, r[0] * 0.7, r[0] * 1.2], [0, 0.08 * a, 0.004, r[0] * 0.95, r[0] * 1.3], [0, -0.38 * a, 0.008, r[0] * 0.84, r[0] * 1.02], [0, -0.76 * a, 0.002, r[1] * 1.02, r[1] * 1.08], [0, -a, 0, r[1] * 0.96, r[1] * 1.0]], { around, cap: 0.6 })
    : sweep([[0, 0.6 * a, -0.02, r[0] * 0.9, r[0] * 1.7], [0, 0.1 * a, -0.032, r[0] * 1.24, r[0] * 1.9], [0, -0.4 * a, -0.022, r[0] * 1.08, r[0] * 1.42], [0, -0.8 * a, -0.006, r[1] * 1.1, r[1] * 1.24], [0, -a, 0, r[1] * 0.98, r[1] * 1.04]], { around, cap: 0.6 });
  const lo = sweep([[0, 0.02, front ? 0 : -0.005, r[2] * 1.08, r[2] * (front ? 1.1 : 1.2)], [0, -0.32 * b, 0, r[2] * 0.86, r[2] * 0.93], [0, -0.78 * b, 0.004, r[3] * 0.84, r[3] * 0.9], [0, -b, 0.01, r[3] * 1.16, r[3] * 1.24]], { around, cap: [0.6, 0.4] });
  return { up, lo };
}
