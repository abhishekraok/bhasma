// Small repeatable height fields for animal skins. Sweep meshes and joint-merged meshes
// have no useful UVs, so project each triangle in its joint's local space once at build time.
import * as THREE from 'three';

const hides = new Map();
function grain(kind) {
  if (hides.has(kind)) return hides.get(kind);
  const size = 128, bytes = new Uint8Array(size * size * 4);
  const noise = (x, y, nx, ny) => {
    const hash = (a, b) => {
      const h = Math.imul((a % nx) + 1, 92837111) ^ Math.imul((b % ny) + 1, 689287499);
      return ((Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) / 4294967296);
    };
    const ix = Math.floor(x * nx), iy = Math.floor(y * ny);
    const u = x * nx - ix, v = y * ny - iy;
    const mix = THREE.MathUtils.lerp;
    return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, mottle = noise(u, v, 7, 9);
    const strand = noise(u, (v + 0.025 * Math.sin(u * 6.283) + 1) % 1, 16, 78);
    let relief = mottle * 0.38 + strand * 0.62;
    if (kind === 'elephant') relief = 0.36 + 0.24 * mottle + 0.4 * Math.min(1, Math.abs(noise(u, v, 18, 58) - 0.48) * 7);
    if (kind === 'buffalo') relief = 0.27 + mottle * 0.43 + strand * 0.3;
    if (kind === 'lion') relief = 0.18 + mottle * 0.3 + strand * 0.52;
    const value = Math.round(125 + 130 * relief), i = (y * size + x) * 4;
    bytes.set([value, value, value, 255], i);
  }
  const tex = new THREE.DataTexture(bytes, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  hides.set(kind, tex);
  return tex;
}

export function finishHide(root, materials, kind, tileSize) {
  const tex = grain(kind);
  for (const mat of materials) {
    mat.map = tex; mat.bumpMap = tex; mat.bumpScale = tileSize * 0.012;
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), edge = new THREE.Vector3();
  root.traverse(mesh => {
    if (!mesh.isMesh || !materials.includes(mesh.material)) return;
    const source = mesh.geometry;
    const geometry = source.index ? source.toNonIndexed() : source;
    const pos = geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    mesh.updateMatrix();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(mesh.matrix);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(mesh.matrix);
      n.subVectors(b, a).cross(edge.subVectors(c, a));
      const nx = Math.abs(n.x), ny = Math.abs(n.y), nz = Math.abs(n.z);
      for (let j = 0; j < 3; j++) {
        const p = j === 0 ? a : j === 1 ? b : c;
        uv[(i + j) * 2] = (nz >= nx && nz >= ny ? p.x : p.z) / tileSize;
        uv[(i + j) * 2 + 1] = (ny > nx && ny > nz ? p.x : p.y) / tileSize;
      }
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.geometry = geometry;
    if (source !== geometry) source.dispose();
  });
}

// A folded Indian elephant ear. The top edge rolls forward and the lower lobe
// narrows back into the cheek. Coordinates are relative to the animated ear hinge.
export function elephantEar(side, scale) {
  const edge = [[0.04, 0.24], [-0.17, 0.3], [-0.36, 0.24], [-0.5, 0.08], [-0.48, -0.05],
    [-0.43, -0.09], [-0.43, -0.14], [-0.34, -0.2], [-0.31, -0.29], [-0.19, -0.39],
    [-0.1, -0.43], [-0.04, -0.31], [0.006, -0.14], [0.04, 0.08]];
  const points = [], indices = [];
  for (const radius of [0.012, 0.48, 0.85, 1]) for (const [z, y] of edge) {
    const bend = 0.04 - 0.58 * z * radius + 0.028 * Math.sin(radius * Math.PI) + 0.014 * Math.cos(y * 21) * radius;
    points.push(side * scale * bend, scale * y * radius, scale * (-0.1 + (z + 0.1) * radius));
  }
  const N = edge.length, center = points.length / 3;
  points.push(side * 0.04 * scale, 0, -0.1 * scale);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    if (side > 0) indices.push(center, i, j);
    else indices.push(center, j, i);
  }
  for (let row = 0; row < 3; row++) for (let i = 0; i < N; i++) {
    const a = row * N + i, b = row * N + (i + 1) % N;
    if (side > 0) indices.push(a, b + N, b, a, a + N, b + N);
    else indices.push(a, b, b + N, a, b + N, a + N);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
