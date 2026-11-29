import * as THREE from 'three';
import { pleatGeometry } from './body.js';

function weaveTexture() {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  const goldThread = [188, 118, 48], hem = [76, 18, 22], field = [114, 25, 29];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const edge = Math.min(x, size - 1 - x);
    const border = edge < 10 || y < 14;
    const zari = (edge >= 2 && edge < 4) || (edge >= 6 && edge < 8) || (y >= 4 && y < 6) || (y >= 9 && y < 11);
    const warp = x % 32 >= 20, weft = y % 32 >= 20;
    const thread = (x + y) % 2 ? -4 : 3;
    const i = (y * size + x) * 4;
    const base = zari ? goldThread : border ? hem : field;
    const check = border ? 0 : (warp ? 17 : -10) + (weft ? 13 : -5);
    pixels[i] = base[0] + check + thread;
    pixels[i + 1] = base[1] + Math.round(check * 0.56) + thread;
    pixels[i + 2] = base[2] + Math.round(check * 0.24) + thread;
    pixels[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(pixels, size, size);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function vestGeometry() {
  const rows = [ // y above the chest joint, half-width, front and back depth
    [0.334, 0.094, 0.091, 0.091], [0.274, 0.190, 0.115, 0.123],
    [0.206, 0.304, 0.155, 0.158], [0.148, 0.346, 0.173, 0.172],
    [0.068, 0.312, 0.172, 0.161], [-0.032, 0.224, 0.16, 0.153],
  ];
  const sides = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i < rows.length; i++) for (let j = 0; j <= sides; j++) {
    const [y, w, f, b] = rows[i];
    const a = (j / sides * 2 - 1) * Math.PI, c = Math.cos(a); // seam down the back
    pos.push(Math.sin(a) * w, y, c * (c > 0 ? f : b));
    uv.push(j / sides, 1 - 0.86 * i / (rows.length - 1));
    if (i === rows.length - 1 || j === sides) continue;
    const k = i * (sides + 1) + j, n = k + sides + 1;
    idx.push(k, n, k + 1, k + 1, n, n + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function relief(outline, side, depth, bevel) {
  const shape = new THREE.Shape();
  shape.moveTo(side * outline[0][0], outline[0][1]);
  for (const [x, y] of outline.slice(1)) shape.lineTo(side * x, y);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: !!bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
}

// Bannada Vesha uses carved wood faced with foil, conical ornaments on cloth shoulder pads, and woven checked cloth.
// See NID Bengaluru's Kase Seere and Jewellery of Yakshagaana at dsource.in.
export function dressDhumraksha(rig) {
  const { chest, hips, M } = rig;
  const cloth = new THREE.MeshStandardMaterial({ map: weaveTexture(), roughness: 0.92, side: THREE.DoubleSide });
  const foil = new THREE.MeshStandardMaterial({ color: 0xd29a4c, roughness: 0.43, metalness: 0.48 });
  rig.mats.push(cloth, foil);

  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const bead = (mat, x, y, z, r) => add(chest, new THREE.IcosahedronGeometry(r, 0), mat, x, y, z);
  function roundel(parent, x, y, z, r) {
    const rim = add(parent, new THREE.CylinderGeometry(r, r * 1.06, 0.012, 12), M.dark, x, y, z);
    rim.rotation.x = Math.PI / 2;
    add(parent, new THREE.TorusGeometry(r * 0.85, r * 0.11, 4, 12), foil, x, y, z + 0.01);
    const mirror = add(parent, new THREE.OctahedronGeometry(r * 0.54), M.bone, x, y, z + 0.014);
    mirror.scale.z = 0.30;
  }

  add(chest, vestGeometry(), cloth);
  const bib = [[0.027, 0.238], [0.090, 0.274], [0.177, 0.277], [0.251, 0.251], [0.287, 0.210],
    [0.252, 0.156], [0.194, 0.121], [0.113, 0.106], [0.047, 0.134], [0.026, 0.185]];
  const pad = [[0.227, 0.277], [0.267, 0.328], [0.332, 0.352], [0.419, 0.307], [0.395, 0.227], [0.319, 0.198]];
  const chestFace = (x) => 0.175 - 0.080 * (x / 0.287) ** 2;
  for (const side of [-1, 1]) {
    // Two shaped wooden breastplates sit on the vest, with a visible lacquer edge around the foil.
    const inset = bib.map(([x, y]) => [0.156 + (x - 0.156) * 0.88, 0.192 + (y - 0.192) * 0.83]);
    for (const [outline, depth, mat] of [[bib, 0.019, M.dark], [inset, 0.023, foil]]) {
      const geo = relief(outline, side, depth, 0.005), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + chestFace(pos.getX(i)));
      geo.computeVertexNormals();
      add(chest, geo, mat);
    }
    const cx = side * 0.151, cy = 0.193;
    roundel(chest, cx, cy, chestFace(cx) + 0.030, 0.037);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, x = cx + Math.cos(a) * 0.059;
      const boss = bead(M.gold, x, cy + Math.sin(a) * 0.051, chestFace(x) + 0.025, 0.012);
      boss.scale.set(1, 0.66, 0.42);
      boss.rotation.z = a;
    }

    // Bhujakeerthi: a triangular padded shoulder piece with rows of low, foil-covered cones.
    add(chest, relief(pad, side, 0.13, 0.014), M.cloth, 0, 0, -0.068);
    add(chest, relief(pad.map(([x, y]) => [0.326 + (x - 0.326) * 0.85, 0.278 + (y - 0.278) * 0.8]), side, 0.012, 0.005), M.dark, 0, 0, 0.073);
    for (const [x, y, r, h] of [[0.280, 0.287, 0.026, 0.083], [0.326, 0.311, 0.032, 0.115],
      [0.373, 0.286, 0.026, 0.083], [0.326, 0.250, 0.026, 0.069], [0.368, 0.240, 0.021, 0.052]]) {
      const cone = add(chest, new THREE.ConeGeometry(r, h, 7), foil, side * x, y + h * 0.28, 0.097 + h * 0.30);
      cone.rotation.set(0.79, 0, -side * 0.24);
    }
    bead(M.cloth, side * 0.304, 0.213, 0.099, 0.022);
    bead(M.dark, side * 0.342, 0.205, 0.100, 0.020);
    bead(M.cloth, side * 0.376, 0.217, 0.096, 0.021);
  }
  roundel(chest, 0, 0.131, 0.211, 0.053);
  bead(foil, 0, 0.061, 0.211, 0.025).scale.set(0.85, 1.28, 0.48);

  roundel(hips, 0, 0.082, 0.183, 0.053);
  // The checks and twin zari borders are woven into the hanging panels, which follow the hips.
  add(hips, pleatGeometry(0.24, 0.49, 5, 1.48), cloth, 0, 0.062, 0.170).rotation.x = -0.14;
  add(hips, pleatGeometry(0.30, 0.34, 5, 1.5), cloth, 0, 0.061, -0.191).rotation.set(0.10, Math.PI, 0);
}
