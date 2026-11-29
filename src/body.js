// Skinned bodies. One continuous mesh per character, generated in the rest pose (standing, arms at the sides)
// and bound to the rig's joints, so elbows, knees, waist and neck bend as skin instead of as stacked cylinders.
// Limbs are muscle-profiled tubes; the torso is an elliptical tube with a shaped chest; cloth is skinned with it.
import * as THREE from 'three';

export const BONE = { hips: 0, spine: 1, chest: 2, head: 3, upR: 4, foR: 5, handR: 6, upL: 7, foL: 8, handL: 9, thR: 10, shR: 11, ftR: 12, thL: 13, shL: 14, ftL: 15 };
export const MAT = { skin: 0, cloth: 1, cloth2: 2, armor: 3 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// Catmull-Rom resample of control rows (each a list of numbers) to n rows
function resample(ctrl, n) {
  const out = [], m = ctrl.length, cols = ctrl[0].length;
  for (let k = 0; k < n; k++) {
    const u = (k / (n - 1)) * (m - 1), i = Math.min(m - 2, Math.floor(u)), t = u - i;
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(m - 1, i + 2)], row = [];
    for (let c = 0; c < cols; c++) row.push(0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t));
    out.push(row);
  }
  return out;
}

class SkinBuilder {
  constructor() { this.pos = []; this.si = []; this.sw = []; this.idx = [[], [], [], []]; }
  vert(x, y, z, w) {
    const i = this.pos.length / 3; this.pos.push(x, y, z);
    const a = w[0], b = w[1] || [0, 0], s = a[1] + b[1] || 1;
    this.si.push(a[0], b[0], 0, 0); this.sw.push(a[1] / s, b[1] / s, 0, 0);
    return i;
  }
  // rings: functions theta → [x, y, z], listed top to bottom; weights come from each vertex's own height
  strip(rings, sides, wf, mat, capTop = false, capBottom = false) {
    const base = [];
    for (const f of rings) { base.push(this.pos.length / 3); for (let j = 0; j < sides; j++) { const p = f((j / sides) * TAU); this.vert(p[0], p[1], p[2], wf(p[1], p[0])); } }
    const I = this.idx[mat];
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) {
      const a = base[i] + j, b = base[i] + (j + 1) % sides, c = base[i + 1] + j, d = base[i + 1] + (j + 1) % sides;
      I.push(a, b, c, b, d, c);
    }
    const cap = (ri, up) => {
      let cx = 0, cy = 0, cz = 0; for (let j = 0; j < sides; j++) { const k = (base[ri] + j) * 3; cx += this.pos[k]; cy += this.pos[k + 1]; cz += this.pos[k + 2]; }
      cx /= sides; cy /= sides; cz /= sides;
      const t = this.vert(cx, cy + (up ? 0.012 : -0.012), cz, wf(cy, cx));
      for (let j = 0; j < sides; j++) { const a = base[ri] + j, b = base[ri] + (j + 1) % sides; if (up) I.push(t, b, a); else I.push(t, a, b); }
    };
    if (capTop) cap(0, true);
    if (capBottom) cap(rings.length - 1, false);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    let all = [], start = 0;
    for (let m = 0; m < 4; m++) { const I = this.idx[m]; if (!I.length) continue; g.addGroup(start, I.length, m); all = all.concat(I); start += I.length; }
    g.setIndex(all); g.computeVertexNormals(); g.computeBoundingSphere();
    g.boundingSphere.radius *= 2.2; // poses move well outside the rest pose
    return g;
  }
}

// D: { hipH, thighL, shinL, armU, armF, shW, shH, hipW }   K: the kind's build numbers
export function buildBody(kind, K, D) {
  const L = K.limb, T = K.torso, SH = K.shoulder, B = new SkinBuilder();
  const hy = D.hipH, belly = K.belly ? 1 : 0, gaunt = L < 0.8 ? 1 : 0;
  const { hips, spine, chest, head } = BONE;
  const role = K.look?.role;

  // ------------------------------- torso and neck -------------------------------
  // rows: [height above the hip joint, half-width, half-depth front, half-depth back, chest shaping]
  const tc = [
    [-0.115, 0.045, 0.045, 0.045, 0],
    [-0.075, 0.118, 0.088, 0.1, 0],
    [-0.01, 0.166, 0.106, 0.128, 0],
    [0.07, 0.158 + belly * 0.02, 0.106 + belly * 0.07, 0.116, 0],
    [0.16, 0.138 - gaunt * 0.022 + belly * 0.05, 0.1 - gaunt * 0.014 + belly * 0.13, 0.1, 0],
    [0.26, 0.15 - gaunt * 0.01 + belly * 0.04, 0.108 + belly * 0.1, 0.106, 0.25],
    [0.36, 0.176, 0.124 + belly * 0.03, 0.116, 1],
    [0.45, 0.196, 0.122, 0.122, 0.45],
    [0.535, 0.168, 0.098, 0.108, 0],
    [0.595, 0.088, 0.07, 0.078, 0],
    [0.65, 0.054, 0.052, 0.056, 0],
    [0.735, 0.05, 0.05, 0.052, 0],
  ].map((r) => {
    const neck = r[0] >= 0.59, k = neck ? 0.62 + 0.38 * L : T, kx = r[0] > 0.3 && r[0] < 0.58 ? SH : 1;
    return [r[0], r[1] * k * kx, r[2] * k, r[3] * k, r[4]];
  });
  const rows = resample(tc.slice().reverse(), 26); // top to bottom
  const torsoAt = (yRel) => { // interpolated cross-section at a height
    for (let i = 0; i < rows.length - 1; i++) if (yRel <= rows[i][0] && yRel >= rows[i + 1][0]) { const t = (rows[i][0] - yRel) / (rows[i][0] - rows[i + 1][0] || 1); return rows[i].map((v, c) => lerp(v, rows[i + 1][c], t)); }
    return yRel > rows[0][0] ? rows[0] : rows[rows.length - 1];
  };
  const pecMod = (th, k) => 1 + k * (0.085 * (Math.exp(-(((th - (Math.PI / 2 - 0.52)) / 0.36) ** 2)) + Math.exp(-(((th - (Math.PI / 2 + 0.52)) / 0.36) ** 2))) - 0.028 * Math.exp(-(((th - Math.PI / 2) / 0.13) ** 2)));
  const torsoPoint = (yRel, th, grow = 1, pad = 0) => {
    const r = torsoAt(yRel), c = Math.cos(th), s = Math.sin(th), m = pecMod(th, r[4]) * grow;
    return [c * (r[1] * m + pad), hy + yRel, s * ((s > 0 ? r[2] : r[3]) * m + pad)];
  };
  const wTorso = (y) => {
    const rel = y - hy;
    if (rel < 0.14) { const w = sm(0.02, 0.14, rel); return [[hips, 1 - w], [spine, w]]; }
    if (rel < 0.5) { const w = sm(0.2, 0.36, rel); return [[spine, 1 - w], [chest, w]]; }
    const w = sm(0.585, 0.68, rel); return [[chest, 1 - w], [head, w]];
  };
  const ribbed = ['preta', 'archer', 'pishacha'].includes(role);
  const ringAt = (yRel) => (th) => {
    const p = torsoPoint(yRel, th);
    if (ribbed) {
      const front = Math.max(0, Math.sin(th)), side = Math.abs(Math.cos(th));
      const ribs = Math.sin((yRel - side * 0.042) * 89) * sm(0.18, 0.23, yRel) * (1 - sm(0.39, 0.43, yRel));
      p[0] *= 1 + 0.075 * ribs * side;
      p[2] += 0.011 * ribs * front * side + 0.009 * front ** 12 * sm(0.18, 0.33, yRel);
    }
    return p;
  };
  if (K.armor) { // a cuirass: the upper torso takes the armour material
    const k = rows.findIndex((r) => r[0] < 0.2);
    B.strip(rows.slice(0, k + 1).map((r) => ringAt(r[0])), 22, wTorso, MAT.armor, true, false);
    B.strip(rows.slice(k).map((r) => ringAt(r[0])), 22, wTorso, MAT.skin, false, true);
  } else B.strip(rows.map((r) => ringAt(r[0])), 22, wTorso, MAT.skin, true, true);

  // ------------------------------- arms -------------------------------
  const au = D.armU, af = D.armF, shY = hy + 0.28 + D.shH;
  const ac = [[0.072, 0.012, 0], [0.058, 0.044, 0], [0.028, 0.067, 0], [-0.03, 0.075, 0], [-0.33 * au, 0.067, 0.003], [-0.58 * au, 0.062, 0.006], [-0.82 * au, 0.053, 0.002],
    [-au, 0.046, 0], [-au - 0.18 * af, 0.051, 0], [-au - 0.42 * af, 0.047, 0], [-au - 0.72 * af, 0.039, 0], [-au - af, 0.031, 0]];
  const arows = resample(ac, 24);
  for (const side of [-1, 1]) {
    const up = side < 0 ? BONE.upR : BONE.upL, fo = side < 0 ? BONE.foR : BONE.foL, cx = side * D.shW, elY = shY - au;
    const w = (y) => { const k = 1 - sm(elY - 0.04, elY + 0.04, y); return k > 0 ? [[fo, k], [up, 1 - k]] : [[up, 1]]; };
    B.strip(arows.map((r) => (th) => [cx + Math.cos(th) * r[1] * L, shY + r[0], r[2] + Math.sin(th) * r[1] * L * 0.94]), 16, w, MAT.skin, true, true);
  }

  // ------------------------------- legs -------------------------------
  const tl = D.thighL, sl = D.shinL, hjY = hy + 0.02;
  const lc = [[0.07, 0.066, 0], [0, 0.094, 0], [-0.17 * tl, 0.099, 0.004], [-0.43 * tl, 0.089, 0.008], [-0.68 * tl, 0.073, 0.007], [-0.89 * tl, 0.061, 0.007],
    [-tl, 0.057, 0.011], [-tl - 0.13 * sl, 0.052, 0.002], [-tl - 0.31 * sl, 0.062, -0.013], [-tl - 0.53 * sl, 0.052, -0.01], [-tl - 0.8 * sl, 0.038, -0.002], [-tl - sl + 0.01, 0.034, 0]];
  const lrows = resample(lc, 26);
  const wLeg = (side) => {
    const th = side < 0 ? BONE.thR : BONE.thL, sh = side < 0 ? BONE.shR : BONE.shL, knY = hjY - tl;
    return (y) => { const k = 1 - sm(knY - 0.045, knY + 0.045, y); if (k > 0) return [[sh, k], [th, 1 - k]]; const h = sm(hjY - 0.03, hjY + 0.07, y); return [[th, 1 - h], [hips, h]]; };
  };
  for (const side of [-1, 1]) {
    const cx = side * D.hipW;
    B.strip(lrows.map((r) => (th) => [cx + Math.cos(th) * r[1] * L, hjY + r[0], r[2] + Math.sin(th) * r[1] * L]), 18, wLeg(side), MAT.skin, true, true);
  }

  // ------------------------------- cloth -------------------------------
  // wrapped round the waist and each thigh (a dhoti when long, rags when short); pleats ripple the surface
  // a look outside this table sets its own in KINDS: dhoti (length, 1.1 reaches the ankle) and ragged
  const len = K.dhoti ?? { player: 1.2, boss: 1.12, sentinel: 0.66, brute: 0.56, archer: 0.46, preta: 0.38, pishacha: 0.3 }[kind] ?? 0.5;
  const ragged = K.ragged ?? (kind === 'preta' || kind === 'archer' || kind === 'pishacha');
  B.strip([0.105, 0.06, 0.0, -0.06, -0.1].map((yr) => (th) => torsoPoint(yr, th, 1.0, 0.014 + 0.004 * Math.sin(th * 9))), 22, wTorso, MAT.cloth);
  for (const side of [-1, 1]) {
    const cx = side * D.hipW, w = wLeg(side), n = 9, bottom = -tl * len;
    const rings = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), yr = lerp(0.04, bottom, t);
      rings.push((th) => {
        // leg radius at this height, plus a gap that widens toward the hem
        let r = 0.06; for (let k = 0; k < lrows.length - 1; k++) if (yr <= lrows[k][0] && yr >= lrows[k + 1][0]) { r = lerp(lrows[k][1], lrows[k + 1][1], (lrows[k][0] - yr) / (lrows[k][0] - lrows[k + 1][0] || 1)); break; }
        const rr = r * L + 0.016 + t * 0.016 + 0.006 * Math.sin(th * 8 + side) * (0.4 + t);
        const hem = t === 1 && ragged ? 0.035 * Math.sin(th * 5 + side * 2) : 0;
        return [cx + Math.cos(th) * rr, hjY + yr + hem, Math.sin(th) * rr * 1.04];
      });
    }
    if (role === 'player' || role === 'king' || role === 'sage') {
      // A contrasting woven edge follows the same knee bend as the fabric it borders.
      const hem = rings.at(-1), above = rings.at(-2);
      const edge = (f) => (th) => {
        const p = above(th), q = hem(th);
        return p.map((v, i) => lerp(v, q[i], f));
      };
      B.strip([...rings.slice(0,-1), edge(0.52)], 18, w, MAT.cloth);
      B.strip([edge(0.52), edge(0.78)], 18, w, MAT.cloth2);
      B.strip([edge(0.78), hem], 18, w, MAT.cloth);
    } else B.strip(rings, 18, w, MAT.cloth);
  }
  if (role === 'merchant') {
    // A short cotton jacket, cut down at the throat and under the arms, over the merchant's belly.
    const ring = t => th => {
      const front = Math.max(0, Math.sin(th)), side = Math.abs(Math.cos(th));
      const top = 0.541 - 0.084*side**6 - 0.145*front**9;
      const y = lerp(0.075, top, t);
      return torsoPoint(y, th, 1.024, 0.006 + 0.004*Math.sin(th*9 + 0.8*t));
    };
    B.strip([1, 0.98, 0.93, 0.79, 0.61, 0.43, 0.26, 0.12, 0.04, 0].map(ring), 38, wTorso, MAT.cloth);
  }
  // The shoulder cloth follows the same skin weights as the chest, including the back seen from the camera.
  // Alternate the depth of successive folds. Contrasting selvedges run all the way round the woven cloth.
  const drape = {
    player: [0.063, 0.238], king: [0.12, -0.190], merchant: [0.038, 0.225],
    sage: [0.167, 0.166], archer: [0.019, 0.194], shula: [0.038, -0.217],
    brute: [0.072, -0.206], sentinel: [0.024, -0.215],
  }[role];
  if (drape) {
    const [width, slope] = drape;
    const ring = (t) => (th) => {
      const center = 0.33 + slope * Math.cos(th) - 0.035 * Math.sin(th) ** 2;
      const fold = 0.005 * Math.cos(3 * Math.PI * t + 0.65 * Math.sin(th));
      const hang = (role === 'sage' || role === 'king') ? (1-t)*0.040*Math.max(0,-Math.sin(th)) : 0;
      return torsoPoint(center + width * t - hang, th, 1.035, (role === 'merchant' ? 0.025 : 0.014) + fold);
    };
    B.strip([1, 0.86, 0.68, 0.42, 0.18, 0, -0.26, -0.52, -0.72, -0.84].map(ring), 36, wTorso, MAT.cloth2);
    B.strip([-0.84, -0.94].map(ring), 36, wTorso, MAT.cloth);
    B.strip([-0.94, -1].map(ring), 36, wTorso, MAT.cloth2);
  }
  return B.geometry();
}

// ---------------------------------------------------------------------------------------------
// Rigid parts that sit on a single joint.
export function headGeometry() { // a skull-shaped head: narrower jaw, chin forward, flatter face
  const g = new THREE.SphereGeometry(1, 26, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) { const t = -y; x *= 1 - 0.27 * t * t; z = z * (1 - 0.1 * t) + 0.11 * t * t; }
    if (z > 0.3) z = 0.3 + (z - 0.3) * 0.88;
    if (y > 0.05 && y < 0.5 && z > 0.45) z += 0.03 * Math.sin((y - 0.05) / 0.45 * Math.PI); // brow and cheek
    p.setXYZ(i, x * 0.104, y * 0.128, z * 0.114);
  }
  g.computeVertexNormals();
  return g;
}
export function fistGeometry(s = 1) {
  const g = new THREE.SphereGeometry(1, 14, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 0.04 * s, y * 0.05 * s - 0.012, (z > 0 ? z * 1.15 : z) * 0.044 * s); }
  g.computeVertexNormals();
  return g;
}
export function footGeometry(s = 1) { // rounded, flat-soled, longer toward the toes
  const g = new THREE.SphereGeometry(1, 16, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < -0.62) y = -0.62;
    const taper = z > 0 ? 1 - 0.18 * z * z : 0.8; // narrower heel, squarer toes
    y *= z > 0.2 ? 1 - 0.45 * (z - 0.2) : 1;       // the toes sit lower than the instep
    p.setXYZ(i, x * 0.05 * s * taper, y * 0.055 - 0.033, z * (z > 0 ? 0.15 : 0.07) + 0.03);
  }
  g.computeVertexNormals();
  return g;
}
export function pleatGeometry(w, h, folds = 5, flare = 1.5) { // a hanging panel of pleated cloth, top edge at y = 0
  const g = new THREE.PlaneGeometry(w, h, folds * 4, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), v = 0.5 - y / h; // v: 0 at the top, 1 at the hem
    p.setXYZ(i, x * lerp(0.8, flare, v), y - h / 2, 0.011 * Math.sin((x / w) * Math.PI * 2 * folds) * (0.5 + v) + 0.02 * v * v);
  }
  g.computeVertexNormals();
  return g;
}
