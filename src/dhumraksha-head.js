import * as THREE from 'three';

// Head joint space, +Z forward. Everything attaches to the bone for the rig's material merge.
export function dressDhumrakshaHead(head, materials, eyeMat) {
  const finish = (color, roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const textile = finish(0x811f25, 0.94);
  const scarlet = finish(0xc03a28, 0.82);
  const lacquer = finish(0x242028, 0.57);
  const brass = finish(0xb67e36, 0.45, 0.44);
  const foil = finish(0xe9b962, 0.37, 0.30);
  const { hair, bone, cloth } = materials;

  const mesh = (geometry, material) => {
    const part = new THREE.Mesh(geometry, material);
    head.add(part);
    return part;
  };
  const bead = (material, x, y, z, width, height, depth, tilt = 0) => {
    const small = width <= 0.012 && height <= 0.014;
    const part = mesh(new THREE.SphereGeometry(1, small ? 6 : 10, small ? 4 : 7), material);
    part.position.set(x, y, z);
    part.scale.set(width, height, depth);
    part.rotation.z = tilt;
    return part;
  };
  const triangles = (positions, material) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return mesh(geo, material);
  };
  const plate = (points, z, material, relief = 0) => {
    const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = relief
      ? new THREE.ExtrudeGeometry(outline, {
          depth: relief, bevelEnabled: true, bevelSize: relief * 0.44,
          bevelThickness: relief * 0.4, bevelSegments: 1,
        })
      : new THREE.ShapeGeometry(outline);
    const positions = geo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      positions.setZ(i, positions.getZ(i) + z(positions.getX(i), positions.getY(i)));
    }
    geo.computeVertexNormals();
    return mesh(geo, material);
  };

  // Broad cloth fan, with layered cord, folded vermilion pleats and stamped foil.
  // The rear bows away from the skull, and the outer edge is visible from either side.
  const fanY = 0.191;
  const fanStart = -28 * Math.PI / 180;
  const fanEnd = Math.PI - fanStart;
  const fanPoint = (angle, radius, depth) => [
    0.287 * radius * Math.cos(angle),
    fanY + 0.279 * radius * Math.sin(angle),
    depth + 0.061 * (1 - radius * radius),
  ];
  const arc = (inner, outer, front, material, segments = 40, start = fanStart, end = fanEnd, outerZ = front) => {
    const vertices = [];
    for (let i = 0; i < segments; i++) {
      const a = start + (end - start) * i / segments;
      const b = start + (end - start) * (i + 1) / segments;
      const v0 = fanPoint(a, inner, front), v1 = fanPoint(a, outer, outerZ);
      const v2 = fanPoint(b, outer, outerZ), v3 = fanPoint(b, inner, front);
      vertices.push(...v0, ...v1, ...v2);
      if (inner) vertices.push(...v0, ...v2, ...v3);
    }
    triangles(vertices, material);
  };
  arc(0, 1, -0.119, textile);
  arc(0, 1, -0.157, cloth, 40, fanEnd, fanStart);
  arc(1, 1, -0.119, lacquer, 40, fanStart, fanEnd, -0.157);
  for (const a of [fanStart, fanEnd]) {
    const edge = [fanPoint(a, 0, -0.119), fanPoint(a, 1, -0.119),
      fanPoint(a, 1, -0.157), fanPoint(a, 0, -0.157)];
    if (a === fanStart) edge.reverse();
    triangles([...edge[0], ...edge[1], ...edge[2], ...edge[0], ...edge[2], ...edge[3]], lacquer);
  }
  arc(0.96, 1.018, -0.114, brass, 40, fanStart, fanEnd, -0.117);
  arc(0.925, 0.961, -0.106, foil);
  arc(0.89, 0.927, -0.107, lacquer);
  arc(0.70, 0.89, -0.111, scarlet);
  arc(0.675, 0.714, -0.100, brass);
  arc(0.637, 0.676, -0.096, foil);
  arc(0.607, 0.641, -0.101, lacquer);
  arc(0.51, 0.61, -0.109, textile);
  arc(0.475, 0.517, -0.099, brass);
  arc(0.895, 0.947, -0.159, brass, 40, fanEnd, fanStart);

  const leaf = (angle, halfWidth, inner, outer, z, material) => {
    const middle = (inner + outer) / 2;
    const tip = fanPoint(angle, outer, z), base = fanPoint(angle, inner, z);
    const right = fanPoint(angle - halfWidth, middle, z);
    const left = fanPoint(angle + halfWidth, middle, z);
    const ridge = fanPoint(angle, middle, z + 0.006);
    triangles([...base, ...right, ...ridge, ...right, ...tip, ...ridge], material);
    triangles([...tip, ...left, ...ridge, ...left, ...base, ...ridge], brass);
  };
  for (let i = 0; i < 19; i++) {
    const a = fanStart + (fanEnd - fanStart) * (i + 0.5) / 19;
    leaf(a, 0.079, 0.69, 0.907, -0.102, i % 2 ? foil : textile);
    leaf(a, 0.049, 0.50, 0.60, -0.096, foil);
    const [x, y, z] = fanPoint(a, 0.982, -0.111);
    bead(scarlet, x, y, z, 0.009, 0.009, 0.005);
  }

  // The solid facial form and paint share the same loft, so it turns with the cheekbones.
  const sections = [
    [-0.014, 0.039, 0.039, 0.033], [0.003, 0.059, 0.061, 0.036],
    [0.035, 0.081, 0.077, 0.034], [0.073, 0.095, 0.088, 0.031],
    [0.112, 0.107, 0.089, 0.023], [0.149, 0.104, 0.088, 0.019],
    [0.190, 0.095, 0.082, 0.017], [0.220, 0.074, 0.069, 0.009],
    [0.238, 0.041, 0.051, 0.000],
  ];
  const profile = [];
  const sides = 16;
  for (const [y, width, depth, center] of sections) {
    for (let i = 0; i < sides; i++) {
      const angle = 2 * Math.PI * i / sides;
      profile.push([width * Math.sin(angle), y, center + depth * Math.cos(angle)]);
    }
  }
  const headSurface = [];
  for (let row = 0; row < sections.length - 1; row++) {
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const a = profile[row * sides + i], b = profile[row * sides + next];
      const c = profile[(row + 1) * sides + i], d = profile[(row + 1) * sides + next];
      headSurface.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  for (let i = 0; i < sides; i++) {
    const far = (sections.length - 1) * sides;
    const next = (i + 1) % sides;
    headSurface.push(0, -0.014, 0.033, ...profile[next], ...profile[i]);
    headSurface.push(0, 0.238, 0, ...profile[far + i], ...profile[far + next]);
  }
  triangles(headSurface, lacquer);
  const front = (x, y) => {
    const index = sections.findIndex(([height]) => height >= y);
    const a = sections[Math.max(0, index - 1)];
    const b = sections[index < 0 ? sections.length - 1 : index];
    const blend = THREE.MathUtils.clamp((y - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1);
    const radius = THREE.MathUtils.lerp(a[1], b[1], blend);
    const depth = THREE.MathUtils.lerp(a[2], b[2], blend);
    return THREE.MathUtils.lerp(a[3], b[3], blend) + depth * Math.sqrt(Math.max(0, 1 - (x / radius) ** 2));
  };
  const paint = (points, material, rise) => {
    const contour = points.map(([x, y]) => new THREE.Vector2(x, y));
    const positions = [];
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      const [a, b, c] = [points[i], points[j], points[k]];
      // Split across the loft so the larger blocks of colour hug the sculpt between outline vertices.
      const sample = (u, v) => {
        const x = a[0] + (b[0] - a[0]) * u / 3 + (c[0] - a[0]) * v / 3;
        const y = a[1] + (b[1] - a[1]) * u / 3 + (c[1] - a[1]) * v / 3;
        return [x, y, front(x, y) + rise];
      };
      for (let u = 0; u < 3; u++) {
        for (let v = 0; v < 3 - u; v++) {
          const left = sample(u, v), right = sample(u + 1, v), top = sample(u, v + 1);
          positions.push(...left, ...right, ...top);
          if (u + v < 2) positions.push(...right, ...sample(u + 1, v + 1), ...top);
        }
      }
    }
    triangles(positions, material);
  };
  const mirrored = (points, side) => points.map(([x, y]) => [x * side, y]);

  for (const side of [-1, 1]) {
    const mask = (points, material, rise = 0.008) => paint(mirrored(points, side), material, rise);
    mask([[0.002, 0.213], [0.062, 0.211], [0.089, 0.185], [0.102, 0.147],
      [0.091, 0.097], [0.064, 0.061], [0.022, 0.077], [0.011, 0.111]], scarlet);
    mask([[0.014, 0.143], [0.035, 0.157], [0.076, 0.169], [0.091, 0.158],
      [0.078, 0.127], [0.047, 0.112], [0.018, 0.121]], hair, 0.013);
    mask([[0.015, 0.128], [0.036, 0.140], [0.063, 0.143], [0.077, 0.149],
      [0.065, 0.127], [0.037, 0.120]], bone, 0.016);
    mask([[0.018, 0.149], [0.041, 0.164], [0.072, 0.179], [0.087, 0.175],
      [0.071, 0.169], [0.042, 0.153], [0.024, 0.143]], bone, 0.014);
    const eyeX = side * 0.042, eyeY = 0.132, eyeZ = front(eyeX, eyeY);
    bead(hair, eyeX, eyeY, eyeZ + 0.019, 0.015, 0.011, 0.006, side * 0.18);
    if (eyeMat) bead(eyeMat, eyeX, eyeY, eyeZ + 0.023, 0.012, 0.011, 0.008, side * 0.18);
    mask([[0.025, 0.113], [0.044, 0.103], [0.063, 0.110], [0.098, 0.143],
      [0.092, 0.121], [0.066, 0.095], [0.039, 0.096]], bone, 0.012);
    for (const [x, y] of [[0.084, 0.156], [0.088, 0.168], [0.078, 0.183], [0.065, 0.195]]) {
      bead(bone, side * x, y, front(x, y) + 0.006, 0.004, 0.0045, 0.003);
    }
    const moustache = [[0.002, 0.079], [0.025, 0.087], [0.051, 0.071], [0.074, 0.074],
      [0.093, 0.089], [0.084, 0.064], [0.062, 0.052], [0.032, 0.062],
      [0.005, 0.060]];
    mask(moustache, hair, 0.015);
    bead(hair, side * 0.026, 0.072, front(0.026, 0.072) + 0.008, 0.026, 0.010, 0.013, side * -0.31);
    mask([[0.046, 0.049], [0.058, 0.047], [0.066, 0.069], [0.073, 0.062],
      [0.067, 0.042], [0.054, 0.032]], bone, 0.016);

    bead(hair, side * 0.123, 0.101, -0.024, 0.037, 0.093, 0.057, -side * 0.31);
    bead(textile, side * 0.146, 0.134, 0.013, 0.034, 0.057, 0.026, -side * 0.27);
    bead(brass, side * 0.134, 0.110, 0.038, 0.036, 0.041, 0.015);
    bead(foil, side * 0.134, 0.110, 0.050, 0.027, 0.030, 0.011);
    bead(lacquer, side * 0.134, 0.110, 0.058, 0.018, 0.020, 0.007);
    bead(scarlet, side * 0.134, 0.110, 0.064, 0.011, 0.013, 0.007);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + i * Math.PI / 4;
      bead(foil, side * (0.134 + 0.029 * Math.cos(a)), 0.110 + 0.032 * Math.sin(a), 0.058, 0.0045, 0.005, 0.004);
    }
  }

  bead(scarlet, 0, 0.110, 0.119, 0.018, 0.028, 0.023);
  bead(textile, 0, 0.087, 0.124, 0.025, 0.012, 0.013);
  for (const side of [-1, 1]) bead(hair, side * 0.013, 0.085, 0.134, 0.008, 0.004, 0.005);
  paint([[-0.057, 0.053], [0, 0.059], [0.057, 0.053], [0.043, 0.027], [0, 0.019], [-0.043, 0.027]], textile, 0.007);
  paint([[-0.051, 0.048], [0, 0.051], [0.051, 0.048], [0.033, 0.031], [0, 0.025], [-0.033, 0.031]], hair, 0.011);
  paint([[-0.038, 0.046], [0, 0.048], [0.038, 0.046], [0.028, 0.037], [0, 0.035], [-0.028, 0.037]], bone, 0.015);
  paint([[0, 0.165], [0.022, 0.195], [0.034, 0.202], [0, 0.152], [-0.034, 0.202], [-0.022, 0.195]], bone, 0.009);
  paint([[0, 0.195], [0.008, 0.185], [0, 0.174], [-0.008, 0.185]], bone, 0.008);

  // Raised brow band, central drop and overlapping foil crest on the textile backing.
  const browZ = (x, y) => 0.097 - 2.3 * x * x - 0.37 * (y - 0.21);
  plate([[-0.134, 0.184], [-0.097, 0.236], [-0.064, 0.256], [0, 0.266], [0.064, 0.256],
    [0.097, 0.236], [0.134, 0.184], [0.106, 0.180], [0.069, 0.208], [0, 0.222],
    [-0.069, 0.208], [-0.106, 0.180]], browZ, brass, 0.014);
  plate([[-0.114, 0.195], [-0.074, 0.244], [0, 0.261], [0.074, 0.244], [0.114, 0.195],
    [0.063, 0.219], [0, 0.233], [-0.063, 0.219]], (x, y) => browZ(x, y) + 0.016, textile, 0.003);
  for (const side of [-1, 1]) {
    for (const [x, y] of [[0.022, 0.246], [0.047, 0.240], [0.072, 0.226], [0.095, 0.208]]) {
      bead(foil, side * x, y, browZ(x, y) + 0.021, 0.010, 0.007, 0.005, side * -0.5);
    }
    const wing = [[0.015, 0.254], [0.068, 0.300], [0.122, 0.317], [0.108, 0.281], [0.071, 0.254]];
    plate(mirrored(wing, side), (x, y) => 0.039 - x * x * 2 - (y - 0.25) * 0.48, brass, 0.010);
  }
  const crestZ = (x, y) => 0.077 - 0.6 * (y - 0.23) - x * x * 3;
  const crest = [[0, 0.210], [-0.034, 0.251], [-0.052, 0.289], [-0.027, 0.327],
    [0, 0.351], [0.027, 0.327], [0.052, 0.289], [0.034, 0.251]];
  plate(crest, crestZ, brass, 0.016);
  plate(crest.map(([x, y]) => [x * 0.78, 0.277 + (y - 0.277) * 0.76]),
    (x, y) => crestZ(x, y) + 0.018, foil, 0.008);
  plate([[0, 0.320], [-0.023, 0.287], [0, 0.251], [0.023, 0.287]],
    (x, y) => crestZ(x, y) + 0.030, scarlet, 0.008);
  bead(brass, 0, 0.222, 0.120, 0.013, 0.017, 0.007);
  bead(foil, 0, 0.222, 0.126, 0.007, 0.011, 0.004);

  return [textile, scarlet, lacquer, brass, foil];
}
