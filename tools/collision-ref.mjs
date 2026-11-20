// Collision computed from level.json alone, step for step as src/level.js does it (_sd, _clampInto, _obstacles,
// resolve). It proves the export carries everything the C++ port needs, and is the reference to port from.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sat = (x) => clamp(x, 0, 1);

export function collision(L) {
  let nx = 0, nz = 0; // nearest point on the path, set by sd() for path shapes
  function sd(s, x, z) {
    if (s.t === 'c') return Math.hypot(x - s.x, z - s.z) - s.r;
    if (s.t === 'r') {
      const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1);
      return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz);
    }
    let best = 1e9;
    for (let i = 0; i < s.pts.length - 1; i++) {
      const ax = s.pts[i][0], az = s.pts[i][1], bx = s.pts[i + 1][0], bz = s.pts[i + 1][1];
      const t = sat(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
      const d = Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t));
      if (d < best) { best = d; nx = ax + (bx - ax) * t; nz = az + (bz - az) * t; }
    }
    return best - s.w;
  }
  function clampInto(s, p, r) {
    if (s.t === 'c') {
      const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1e-5, m = Math.max(0.01, s.r - r);
      if (d > m) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; }
    } else if (s.t === 'r') {
      p.x = clamp(p.x, Math.min(s.x0 + r, (s.x0 + s.x1) / 2), Math.max(s.x1 - r, (s.x0 + s.x1) / 2));
      p.z = clamp(p.z, Math.min(s.z0 + r, (s.z0 + s.z1) / 2), Math.max(s.z1 - r, (s.z0 + s.z1) / 2));
    } else {
      sd(s, p.x, p.z);
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz) || 1e-5, m = Math.max(0.01, s.w - r);
      if (d > m) { p.x = nx + dx / d * m; p.z = nz + dz / d * m; }
    }
  }
  function obstacles(p, r, gateOn) {
    for (const c of L.circles) {
      const dx = p.x - c.x, dz = p.z - c.z, m = c.r + r;
      if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-4; p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const b of L.boxes) {
      if (b.dyn && !gateOn) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { // centre inside: out along the shallowest axis
        const l = p.x - b.x0, rr = b.x1 - p.x, n = p.z - b.z0, f = b.z1 - p.z, m = Math.min(l, rr, n, f);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  return {
    walkSd(x, z) { let m = 1e9; for (const s of L.shapes) m = Math.min(m, sd(s, x, z)); return m; },
    resolve(p, r, gateOn) {
      obstacles(p, r, gateOn);
      let best = null, bs = 1e9;
      for (const s of L.shapes) { const d = sd(s, p.x, p.z) + r; if (d <= 0) { best = null; break; } if (d < bs) { bs = d; best = s; } }
      if (best) { clampInto(best, p, r); obstacles(p, r, gateOn); }
      return p;
    },
  };
}

// Largest disagreement, in metres, between this reference and the web game's recorded answers.
export function checkGolden(L, G) {
  const c = collision(L); let walkSd = 0, resolve = 0;
  for (const [x, z, , , want] of G.height.rows) walkSd = Math.max(walkSd, Math.abs(c.walkSd(x, z) - want));
  for (const [x, z, r, gate, ox, oz] of G.resolve.rows) { const p = c.resolve({ x, z }, r, !!gate); resolve = Math.max(resolve, Math.abs(p.x - ox), Math.abs(p.z - oz)); }
  return { walkSd, resolve };
}
