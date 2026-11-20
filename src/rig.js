// Procedural humanoid rig. A pose is a flat set of scalars (see BASE): hips/spine angles plus four IK limbs.
// Hands are placed on a sphere around the shoulder (azimuth/elevation/reach) so linear interpolation gives arcs,
// and the blade direction is authored directly — what you key is what hits.
import * as THREE from 'three';
import { DEG, clamp } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Every joint carries several small meshes (limb, joint ball, ornaments). Merging them per material
// keeps the look and roughly halves draw calls, which is what the frame time is actually bound by.
function mergeJointMeshes(root) {
  const stack = [root];
  while (stack.length) {
    const g = stack.pop(), meshes = [];
    for (const c of g.children) { if (c.isMesh) meshes.push(c); else stack.push(c); }
    if (meshes.length < 2) continue;
    const byMat = new Map();
    for (const m of meshes) {
      m.updateMatrix();
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      geo.applyMatrix4(m.matrix);
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!byMat.has(m.material)) byMat.set(m.material, []);
      byMat.get(m.material).push(geo);
      g.remove(m); m.geometry.dispose();
    }
    for (const [mat, geos] of byMat) {
      const mm = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos, false) : geos[0], mat);
      mm.castShadow = true; mm.receiveShadow = true; g.add(mm);
    }
  }
}

// Body space: +Z forward, +X left, -X right. Angles in degrees.
export const BASE = {
  hipX: 0, hipY: -0.03, hipZ: 0, hipYaw: -14, hipPitch: 2, hipRoll: 0,
  spYaw: -8, spPitch: 4, spRoll: 0,
  hdYaw: 18, hdPitch: 0,
  rAz: 40, rEl: -58, rR: 0.86, bAz: 14, bEl: -22, // right hand around right shoulder, blade direction
  lAz: 24, lEl: -60, lR: 0.82, sAz: 72, sEl: 2,    // left hand around left shoulder, shield facing
  fLx: 0.2, fLy: 0, fLz: 0.17, fRx: -0.2, fRy: 0, fRz: -0.15,
  bodyPitch: 0, bodyRoll: 0, bodyY: 0, pivotY: 0.55,
};
export const PKEYS = Object.keys(BASE);
export const newPose = (src = BASE) => Object.assign({}, src);
export function copyPose(dst, src) { for (let i = 0; i < PKEYS.length; i++) dst[PKEYS[i]] = src[PKEYS[i]]; return dst; }
export function lerpPose(out, a, b, t) {
  for (let i = 0; i < PKEYS.length; i++) { const k = PKEYS[i]; out[k] = a[k] + (b[k] - a[k]) * t; }
  return out;
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _d = V(), _p = V();
const qBody = Q(), qChest = Q(), qHips = Q(), qA = Q(), qB = Q(), qC = Q(), qInv = Q();
const vS = V(), vT = V(), vE = V(), vH = V(), vPole = V(), vDir = V(), vHint = V(), vF = V();

function sph(out, az, el, side) { // side: -1 right-handed convention (az>0 → right), +1 mirrored
  const a = az * DEG, e = el * DEG, c = Math.cos(e);
  return out.set(side * Math.sin(a) * c, Math.sin(e), Math.cos(a) * c);
}
function boneQuat(out, dir, hint) { // local -Y → dir, local +Z ≈ hint
  _y.copy(dir).normalize().multiplyScalar(-1);
  _z.copy(hint).addScaledVector(_y, -hint.dot(_y));
  if (_z.lengthSq() < 1e-5) { _z.set(1, 0, 0).addScaledVector(_y, -_y.x); if (_z.lengthSq() < 1e-5) _z.set(0, 0, 1); }
  _z.normalize(); _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}
function aimQuat(out, zdir, yhint) { // local +Z → zdir, local +Y ≈ yhint
  _z.copy(zdir).normalize();
  _y.copy(yhint).addScaledVector(_z, -yhint.dot(_z));
  if (_y.lengthSq() < 1e-5) { _y.set(0, 1, 0).addScaledVector(_z, -_z.y); if (_y.lengthSq() < 1e-5) _y.set(1, 0, 0); }
  _y.normalize(); _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}
function solve2(S, T, a, b, pole, E, H) {
  _d.subVectors(T, S); let L = _d.length();
  if (L < 1e-5) { _d.set(0, -1, 0); L = 1e-5; } else _d.divideScalar(L);
  L = clamp(L, Math.abs(a - b) + 0.01, (a + b) * 0.999);
  const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1);
  _p.normalize();
  E.copy(S).addScaledVector(_d, a * cosA).addScaledVector(_p, a * Math.sqrt(1 - cosA * cosA));
  H.copy(S).addScaledVector(_d, L);
}

// ---------- mesh helpers ----------
function limb(rTop, rBot, len, mat, seg = 6) {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, seg, 1); g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
function ball(r, mat, detail = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat); m.castShadow = true; return m;
}
function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.castShadow = true; return m;
}
function at(mesh, x, y, z, rx = 0, ry = 0, rz = 0) { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; }
function std(color, o = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0, flatShading: true }, o));
}

// ---------- weapons ----------
function bladeGeo(len, w0, w1, tip, thick) { // along +Z, edges ±Y
  const s = new THREE.Shape();
  s.moveTo(0, -w0 / 2); s.lineTo(len - tip, -w1 / 2); s.lineTo(len, 0); s.lineTo(len - tip, w1 / 2); s.lineTo(0, w0 / 2); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: Math.min(w0, w1) * 0.3, bevelSegments: 1 });
  g.translate(0, 0, -thick / 2); g.rotateY(-Math.PI / 2);
  return g;
}
function makeWeapon(kind, M) {
  const g = new THREE.Group();
  let len = 0.9, base = 0.15;
  const add = (m) => { m.castShadow = true; g.add(m); return m; };
  if (kind === 'khanda') {
    add(at(new THREE.Mesh(bladeGeo(0.82, 0.062, 0.1, 0.11, 0.012), M.steel), 0, 0, 0.1));
    add(at(box(0.035, 0.19, 0.03, M.gold), 0, 0, 0.09));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.17, 6), M.dark), 0, 0, 0, Math.PI / 2));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 8), M.gold), 0, 0, -0.09, Math.PI / 2));
    add(at(new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.09, 5), M.gold), 0, 0, -0.14, -Math.PI / 2));
    len = 0.93; base = 0.16;
  } else if (kind === 'rusty') {
    add(at(new THREE.Mesh(bladeGeo(0.7, 0.05, 0.07, 0.16, 0.012), M.steel), 0, 0, 0.08));
    add(at(box(0.03, 0.13, 0.03, M.dark), 0, 0, 0.07));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 5), M.dark), 0, 0, 0, Math.PI / 2));
    len = 0.8; base = 0.12;
  } else if (kind === 'spear') {
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 2.0, 6), M.dark), 0, 0, 0.45, Math.PI / 2));
    add(at(new THREE.Mesh(bladeGeo(0.36, 0.05, 0.09, 0.22, 0.012), M.steel), 0, 0, 1.44));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 6), M.gold), 0, 0, 1.42, Math.PI / 2));
    len = 1.8; base = 0.7;
  } else if (kind === 'gada') {
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.0, 6), M.dark), 0, 0, 0.4, Math.PI / 2));
    const head = add(at(ball(0.21, M.steel, 1), 0, 0, 0.98)); head.scale.set(1, 1, 1.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(at(box(0.03, 0.1, 0.3, M.gold), Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.98, 0, 0, a + Math.PI / 2));
    }
    add(at(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), M.gold), 0, 0, 1.26, Math.PI / 2));
    len = 1.25; base = 0.55;
  } else if (kind === 'cleaver') { // the Smoke-Eyed's great khanda
    add(at(new THREE.Mesh(bladeGeo(1.3, 0.13, 0.26, 0.2, 0.022), M.steel), 0, 0, 0.14));
    add(at(box(0.05, 0.34, 0.05, M.gold), 0, 0, 0.13));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.3, 6), M.dark), 0, 0, -0.02, Math.PI / 2));
    add(at(ball(0.05, M.gold, 0), 0, 0, -0.19));
    len = 1.46; base = 0.2;
  } else if (kind === 'claws') {
    for (let i = -1; i <= 1; i++) add(at(new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.17, 4), M.bone), i * 0.028, -0.03, 0.09, Math.PI / 2));
    len = 0.3; base = -0.1;
  } else if (kind === 'bow') {
    len = 0.3; base = 0;
  }
  g.userData.len = len; g.userData.base = base;
  return g;
}
function makeShield(kind, M) {
  const g = new THREE.Group();
  if (kind === 'dhal') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 3, 0, Math.PI * 2, 0, 0.68), M.leather);
    dome.rotation.x = Math.PI / 2; dome.position.z = -0.343; dome.castShadow = true; g.add(dome);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.277, 0.016, 5, 16), M.gold); g.add(rim);
    g.add(at(ball(0.05, M.gold, 0), 0, 0, 0.09));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(at(ball(0.026, M.gold, 0), Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.066)); }
  } else if (kind === 'tall') {
    const slab = box(0.5, 0.95, 0.04, M.leather); g.add(slab);
    g.add(at(box(0.54, 0.05, 0.05, M.gold), 0, 0.46, 0)); g.add(at(box(0.54, 0.05, 0.05, M.gold), 0, -0.46, 0));
    g.add(at(ball(0.07, M.gold, 0), 0, 0, 0.04));
  } else if (kind === 'bow') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.016, 5, 14, Math.PI * 0.9), M.dark);
    arc.rotation.set(0, Math.PI / 2, Math.PI * 0.55); arc.castShadow = true; g.add(arc);
  }
  return g;
}

// ---------- character kinds ----------
export const KINDS = {
  player: {
    scale: 1, limb: 1.14, torso: 1.06, shoulder: 1.04, arm: 1, leg: 0.97, hunch: 0,
    skin: 0x9c6a45, cloth: 0xc9601c, cloth2: 0x7d1522, gold: 0xe0b04a, steel: 0xcfd6e2, hair: 0x120d0a, eye: null,
    weapon: 'khanda', shield: 'dhal', head: 'topknot',
  },
  preta: {
    scale: 1.0, limb: 0.72, torso: 0.82, shoulder: 0.92, arm: 1.08, leg: 0.98, hunch: 20,
    skin: 0x77726c, cloth: 0x2c2520, cloth2: 0x3a2a22, gold: 0x6b5a3a, steel: 0x6d5a4d, hair: 0x1a1512, eye: 0xff7a22,
    weapon: 'rusty', shield: null, head: 'bald',
  },
  archer: {
    scale: 1.0, limb: 0.72, torso: 0.82, shoulder: 0.92, arm: 1.05, leg: 0.98, hunch: 8,
    skin: 0x6f7178, cloth: 0x2a2d3a, cloth2: 0x3b2f2a, gold: 0x6b5a3a, steel: 0x6d5a4d, hair: 0x1a1512, eye: 0xffb040,
    weapon: 'bow', shield: 'bow', head: 'hood',
  },
  sentinel: {
    scale: 1.08, limb: 1.0, torso: 1.08, shoulder: 1.08, arm: 1, leg: 1, hunch: 6,
    skin: 0x55585e, cloth: 0x5a1a1a, cloth2: 0x2a2222, gold: 0x9a7b3c, steel: 0x8f9499, hair: 0x15110f, eye: 0xffd98a,
    weapon: 'spear', shield: 'tall', head: 'helmet', armor: true,
  },
  pishacha: {
    scale: 0.98, limb: 0.8, torso: 0.9, shoulder: 1.05, arm: 1.32, leg: 0.86, hunch: 34,
    skin: 0x232744, cloth: 0x15131c, cloth2: 0x15131c, gold: 0x3a3a4a, steel: 0x3a3a4a, hair: 0x0c0c12, eye: 0xff2a2a,
    weapon: 'claws', shield: null, head: 'wild', claws: true,
  },
  brute: {
    scale: 1.42, limb: 1.4, torso: 1.5, shoulder: 1.22, arm: 1.05, leg: 0.92, hunch: 12,
    skin: 0x5a3328, cloth: 0x2a1c18, cloth2: 0x4a1616, gold: 0x8a6a2c, steel: 0x54504c, hair: 0x100c0a, eye: 0xff8a2a,
    weapon: 'gada', shield: null, head: 'tusked', belly: true,
  },
  boss: {
    scale: 2.15, limb: 1.25, torso: 1.25, shoulder: 1.32, arm: 1.08, leg: 0.96, hunch: 10,
    skin: 0x262a38, cloth: 0x4d1212, cloth2: 0x1a1414, gold: 0xd9a441, steel: 0x7a7f8a, hair: 0x0a0a0c, eye: 0xf2f6ff,
    weapon: 'cleaver', shield: null, head: 'crown', armor: false, boss: true,
  },
};

export class Rig {
  constructor(kindName) {
    const K = KINDS[kindName];
    this.kind = kindName; this.K = K;
    const S = this.scale = K.scale;
    const L = K.limb, T = K.torso;
    const M = this.M = {
      skin: std(K.skin), cloth: std(K.cloth, { roughness: 0.95 }), cloth2: std(K.cloth2, { roughness: 0.95 }),
      gold: std(K.gold, { metalness: 0.85, roughness: 0.38 }), steel: std(K.steel, { metalness: 0.9, roughness: 0.32 }),
      dark: std(0x1c1512, { roughness: 0.9 }), leather: std(0x4a2c1a, { roughness: 0.8 }), hair: std(K.hair, { roughness: 1 }),
      bone: std(0xd8cfbb, { roughness: 0.6 }),
    };
    this.mats = Object.values(M);
    if (K.eye != null) this.eyeMat = new THREE.MeshBasicMaterial({ color: K.eye });
    this.eyeColor = new THREE.Color(K.eye ?? 0);

    const thighL = this.thighL = 0.47 * K.leg, shinL = this.shinL = 0.45 * K.leg, ankleH = this.ankleH = 0.07;
    this.hipH = thighL + shinL + ankleH - 0.03;
    const armU = this.armU = 0.31 * K.arm, armF = this.armF = 0.27 * K.arm;
    const shW = 0.21 * K.shoulder, shH = 0.26, hipW = 0.095 * T;
    this.hunch = K.hunch;
    this.height = (this.hipH + 0.08 + 0.2 + 0.36 + 0.24) * S;

    const G = () => new THREE.Group();
    const root = this.root = G(); root.scale.setScalar(S);
    const body = this.body = G(); root.add(body);
    const hips = this.hips = G(); hips.rotation.order = 'YXZ'; body.add(hips);
    const spine = this.spine = G(); spine.rotation.order = 'YXZ'; spine.position.y = 0.08; hips.add(spine);
    const chest = this.chest = G(); chest.rotation.order = 'YXZ'; chest.position.y = 0.2; spine.add(chest);
    const head = this.head = G(); head.rotation.order = 'YXZ'; head.position.y = 0.36; chest.add(head);

    // torso
    const torsoMat = K.armor ? M.gold : M.skin;
    const pel = limb(0.15 * T, 0.135 * T, 0.17, M.cloth, 8); pel.scale.z = 0.78; pel.position.y = 0.1; hips.add(pel);
    const abd = limb(0.15 * T, 0.148 * T, 0.23, M.skin, 8); abd.scale.z = 0.72; abd.position.y = 0.22; spine.add(abd);
    const chm = limb(0.2 * T * K.shoulder, 0.152 * T, 0.31, torsoMat, 8); chm.scale.z = 0.66; chm.position.y = 0.31; chest.add(chm);
    const neck = limb(0.045 * L, 0.055 * L, 0.1, M.skin); neck.position.y = 0.4; chest.add(neck);
    const belt = limb(0.158 * T, 0.158 * T, 0.045, M.gold, 8); belt.scale.z = 0.8; belt.position.y = 0.12; hips.add(belt);
    if (K.belly) { const b = ball(0.2 * T, M.skin, 1); b.scale.set(1, 0.95, 0.95); b.position.set(0, 0.1, 0.07); spine.add(b); }

    // head
    const hd = ball(0.115, M.skin, 1); hd.scale.set(0.92, 1.1, 1.0); hd.position.set(0, 0.115, 0.012); head.add(hd);
    this._buildHead(K, M, head);
    if (this.eyeMat) {
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(K.boss ? 0.024 : 0.019, 6, 4), this.eyeMat); e.position.set(sx * 0.042, 0.125, 0.105); head.add(e); }
    }

    // arms
    const mkArm = (side) => {
      const up = G(); up.position.set(side * shW, shH, 0); chest.add(up);
      up.add(limb(0.064 * L, 0.05 * L, armU, M.skin));
      up.add(ball(0.078 * L, torsoMat, 0));
      const fo = G(); fo.position.y = -armU; up.add(fo);
      fo.add(limb(0.05 * L, 0.04 * L, armF, M.skin)); fo.add(ball(0.05 * L, M.skin, 0));
      const hand = G(); hand.position.y = -armF; fo.add(hand);
      const hm = box(0.06 * L + 0.015, 0.085, 0.07 * L + 0.01, M.skin); hand.add(hm);
      if (kindName === 'player' || K.boss) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066 * L, 0.014, 5, 10), M.gold); ring.rotation.x = Math.PI / 2; ring.position.y = -armU * 0.35; up.add(ring);
        const cuff = limb(0.05 * L, 0.047 * L, 0.07, M.gold); cuff.position.y = -armF + 0.1; fo.add(cuff);
      }
      return { up, fo, hand };
    };
    this.armR = mkArm(-1); this.armL = mkArm(1);

    // legs
    const mkLeg = (side) => {
      const th = G(); th.position.set(side * hipW, 0.02, 0); hips.add(th);
      th.add(limb(0.088 * L, 0.062 * L, thighL, M.skin));
      const sh = G(); sh.position.y = -thighL; th.add(sh);
      sh.add(limb(0.06 * L, 0.043 * L, shinL, M.skin)); sh.add(ball(0.062 * L, M.skin, 0));
      const ft = G(); ft.position.y = -shinL; sh.add(ft);
      const fm = box(0.09 * L + 0.01, 0.065, 0.25, K.armor || kindName === 'player' ? M.dark : M.skin); fm.position.set(0, -0.035, 0.06); ft.add(fm);
      // wrap of cloth over the thigh (dhoti / rags)
      const wrapLen = kindName === 'pishacha' ? thighL * 0.4 : thighL * 0.82;
      const wr = limb(0.1 * L + 0.012, 0.09 * L + 0.012, wrapLen, M.cloth, 7); wr.position.y = 0.03; th.add(wr);
      return { th, sh, ft };
    };
    this.legL = mkLeg(1); this.legR = mkLeg(-1);

    // cloth panels
    const front = box(0.15 * T, 0.42, 0.025, kindName === 'player' || K.boss ? M.cloth2 : M.cloth); front.position.set(0, -0.16, 0.11 * T); front.rotation.x = -0.08; hips.add(front);
    const back = box(0.2 * T, 0.34, 0.025, M.cloth); back.position.set(0, -0.12, -0.11 * T); back.rotation.x = 0.1; hips.add(back);
    if (kindName === 'player') {
      const sash = box(0.05, 0.56, 0.3, M.cloth2); sash.position.set(0, 0.2, 0); sash.rotation.z = 0.72; sash.scale.z = 0.92; chest.add(sash);
      const neckl = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 5, 12), M.gold); neckl.rotation.x = Math.PI / 2 - 0.5; neckl.position.set(0, 0.36, 0.03); chest.add(neckl);
    }
    if (K.armor) {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const pl = box(0.11, 0.26, 0.02, M.gold); pl.position.set(Math.sin(a) * 0.17, -0.1, Math.cos(a) * 0.14); pl.rotation.y = a; hips.add(pl); }
    }
    if (K.boss) {
      const neckl = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 5, 14), M.gold); neckl.rotation.x = Math.PI / 2 - 0.45; neckl.position.set(0, 0.33, 0.04); chest.add(neckl);
      for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; const sk = ball(0.035, M.bone, 0); sk.position.set(Math.sin(a) * 0.2, 0.24 - Math.cos(a) * 0.1, 0.13 + Math.cos(a) * 0.04); chest.add(sk); }
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 5), M.gold); p.position.set(sx * shW * 1.05, shH + 0.07, 0); p.rotation.z = -sx * 0.5; p.castShadow = true; chest.add(p); }
    }

    // weapon & shield
    this.weapon = makeWeapon(K.weapon, M); this.armR.hand.add(this.weapon);
    this.wLen = this.weapon.userData.len; this.wBaseOff = this.weapon.userData.base;
    if (K.claws) { const c2 = makeWeapon('claws', M); c2.rotation.x = Math.PI / 2; this.armL.hand.add(c2); }
    if (K.shield) {
      this.shield = makeShield(K.shield, M);
      if (K.shield === 'bow') { this.armL.hand.add(this.shield); }
      else { this.shield.position.set(0, -armF * 0.62, 0.075); if (K.shield === 'tall') { this.shield.rotation.z = Math.PI / 2; this.shield.position.z = 0.09; } this.armL.fo.add(this.shield); }
    }
    // soma gourd, shown while drinking
    if (kindName === 'player') {
      const fl = G();
      const gourd = ball(0.05, std(0x7a4a22, { roughness: 0.5 }), 1); gourd.scale.set(1, 1.2, 1); fl.add(gourd);
      const nk = limb(0.018, 0.025, 0.06, M.gold); nk.position.y = 0.11; fl.add(nk);
      fl.position.set(0, -0.03, 0.05); fl.rotation.x = -1.2; fl.visible = false; this.armL.hand.add(fl); this.flask = fl;
    }

    this.wBase = V(); this.wTip = V(); this.handR = V(); this.handL = V(); this.lTip = V(); this.bladeDir = V(0, 0, 1);
    this.headPos = V(); this.chestPos = V();
    this.flash = 0; this._flashOn = false;
    mergeJointMeshes(root);
  }

  _buildHead(K, M, head) {
    const add = (m) => { m.castShadow = true; head.add(m); return m; };
    if (K.head === 'topknot') {
      const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.122, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair)); cap.position.set(0, 0.125, -0.012); cap.rotation.x = -0.35;
      add(at(ball(0.058, M.hair, 0), 0, 0.27, -0.03));
      const band = add(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.012, 5, 12), M.gold)); band.rotation.x = Math.PI / 2 - 0.15; band.position.set(0, 0.155, 0.005);
      add(at(ball(0.02, M.gold, 0), -0.11, 0.08, 0.01)); add(at(ball(0.02, M.gold, 0), 0.11, 0.08, 0.01));
    } else if (K.head === 'helmet') {
      const dome = add(new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.26, 8), M.gold)); dome.position.set(0, 0.25, 0);
      const brim = add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.06, 8), M.gold)); brim.position.set(0, 0.16, 0);
      add(at(box(0.03, 0.14, 0.02, M.gold), 0, 0.11, 0.115));
      add(at(box(0.02, 0.14, 0.12, M.gold), 0.115, 0.09, 0)); add(at(box(0.02, 0.14, 0.12, M.gold), -0.115, 0.09, 0));
    } else if (K.head === 'hood') {
      const hood = add(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 6), M.cloth)); hood.position.set(0, 0.2, -0.03); hood.rotation.x = -0.25;
    } else if (K.head === 'wild') {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const sp = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.26, 4), M.hair)); sp.position.set(Math.cos(a) * 0.07, 0.2, Math.sin(a) * 0.07 - 0.03); sp.rotation.set(Math.sin(a) * 0.9 - 0.4, 0, -Math.cos(a) * 0.9); }
      add(at(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), M.bone), 0.025, 0.045, 0.1, Math.PI)); add(at(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 4), M.bone), -0.025, 0.045, 0.1, Math.PI));
    } else if (K.head === 'tusked') {
      add(at(new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 4), M.bone), 0.05, 0.06, 0.09)); add(at(new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 4), M.bone), -0.05, 0.06, 0.09));
      const band = add(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.016, 5, 10), M.steel)); band.rotation.x = Math.PI / 2; band.position.set(0, 0.17, 0);
    } else if (K.head === 'crown') {
      const band = add(new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.07, 8, 1, true), M.gold)); band.position.set(0, 0.2, 0); band.material.side = THREE.DoubleSide;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const h = i % 2 ? 0.1 : 0.17; add(at(new THREE.Mesh(new THREE.ConeGeometry(0.028, h, 4), M.gold), Math.sin(a) * 0.118, 0.23 + h / 2, Math.cos(a) * 0.118)); }
      // the tatti kirita of a Yakshagana demon king: a wide disc behind the head, rimmed and rayed in gold
      const hz = -0.1, hy = 0.3, HR = 0.42;
      const disc = add(new THREE.Mesh(new THREE.CylinderGeometry(HR, HR, 0.024, 24), M.cloth)); disc.rotation.x = Math.PI / 2; disc.position.set(0, hy, hz);
      const rim = add(new THREE.Mesh(new THREE.TorusGeometry(HR, 0.03, 6, 28), M.gold)); rim.position.set(0, hy, hz);
      const rim2 = add(new THREE.Mesh(new THREE.TorusGeometry(HR * 0.62, 0.017, 5, 24), M.gold)); rim2.position.set(0, hy, hz + 0.016);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        add(at(ball(0.03, M.gold, 0), Math.sin(a) * (HR + 0.03), hy + Math.cos(a) * (HR + 0.03), hz));
        if (i % 2 === 0) add(at(box(0.022, HR * 0.34, 0.012, M.gold), Math.sin(a) * HR * 0.8, hy + Math.cos(a) * HR * 0.8, hz + 0.018, 0, 0, -a));
      }
      add(at(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), M.gold), 0, hy + HR + 0.12, hz));
      for (const sx of [-1, 1]) {
        add(at(new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.075, 4), M.bone), sx * 0.035, 0.035, 0.1, Math.PI));
        const ear = add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 10), M.gold)); ear.rotation.z = Math.PI / 2; ear.position.set(sx * 0.12, 0.09, 0);
      }
      const mane = add(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 6), M.hair)); mane.position.set(0, 0.03, -0.1); mane.rotation.x = Math.PI + 0.35;
    }
  }

  setEyeGlow(k) { if (this.eyeMat) this.eyeMat.color.copy(this.eyeColor).multiplyScalar(k); }

  // Apply a pose. root.position / root.rotation.y must already be set.
  apply(P) {
    const D = DEG, r = this, ws = r.scale;
    r.body.position.set(0, P.pivotY + P.bodyY, 0);
    r.body.rotation.set(P.bodyPitch * D, 0, P.bodyRoll * D);
    r.hips.position.set(P.hipX, r.hipH - P.pivotY + P.hipY, P.hipZ);
    r.hips.rotation.set(P.hipPitch * D, P.hipYaw * D, P.hipRoll * D);
    const sp = (P.spPitch + r.hunch) * 0.5 * D;
    r.spine.rotation.set(sp, P.spYaw * 0.5 * D, P.spRoll * 0.5 * D);
    r.chest.rotation.set(sp, P.spYaw * 0.5 * D, P.spRoll * 0.5 * D);
    r.head.rotation.set((P.hdPitch - r.hunch * 0.8) * D, P.hdYaw * D, 0);
    r.root.updateMatrixWorld(true);
    r.body.getWorldQuaternion(qBody); r.chest.getWorldQuaternion(qChest); r.hips.getWorldQuaternion(qHips);
    const armLen = (r.armU + r.armF) * ws;

    // ---- right arm + weapon ----
    r.armR.up.getWorldPosition(vS);
    sph(vDir, P.rAz, P.rEl, -1).applyQuaternion(qBody);
    vT.copy(vS).addScaledVector(vDir, armLen * P.rR);
    vPole.set(-0.55, -0.7, -0.45).applyQuaternion(qBody);
    solve2(vS, vT, r.armU * ws, r.armF * ws, vPole, vE, vH);
    vHint.set(0, 0, 1).applyQuaternion(qBody);
    boneQuat(qA, _d.subVectors(vE, vS), vHint);
    r.armR.up.quaternion.copy(qInv.copy(qChest).invert()).multiply(qA);
    vF.subVectors(vH, vE);
    boneQuat(qB, vF, vHint);
    r.armR.fo.quaternion.copy(qInv.copy(qA).invert()).multiply(qB);
    sph(r.bladeDir, P.bAz, P.bEl, -1).applyQuaternion(qBody);
    aimQuat(qC, r.bladeDir, vF.normalize().multiplyScalar(-1));
    r.armR.hand.quaternion.copy(qInv.copy(qB).invert()).multiply(qC);
    r.handR.copy(vH);
    r.wBase.copy(vH).addScaledVector(r.bladeDir, r.wBaseOff * ws);
    r.wTip.copy(vH).addScaledVector(r.bladeDir, r.wLen * ws);

    // ---- left arm + shield ----
    r.armL.up.getWorldPosition(vS);
    sph(vDir, P.lAz, P.lEl, 1).applyQuaternion(qBody);
    vT.copy(vS).addScaledVector(vDir, armLen * P.lR);
    vPole.set(0.55, -0.7, -0.45).applyQuaternion(qBody);
    solve2(vS, vT, r.armU * ws, r.armF * ws, vPole, vE, vH);
    boneQuat(qA, _d.subVectors(vE, vS), vHint);
    r.armL.up.quaternion.copy(qInv.copy(qChest).invert()).multiply(qA);
    vF.subVectors(vH, vE);
    sph(vDir, P.sAz, P.sEl, 1).applyQuaternion(qBody);
    boneQuat(qB, vF, vDir);
    r.armL.fo.quaternion.copy(qInv.copy(qA).invert()).multiply(qB);
    r.handL.copy(vH);
    r.lTip.copy(vH).addScaledVector(vF.normalize(), 0.3 * ws);

    // ---- legs ----
    const leg = (lg, fx, fy, fz, side) => {
      lg.th.getWorldPosition(vS);
      vT.set(fx, fy + r.ankleH - P.pivotY - P.bodyY, fz);
      r.body.localToWorld(vT);
      vPole.set(side * 0.22, 0.1, 1).applyQuaternion(qHips);
      solve2(vS, vT, r.thighL * ws, r.shinL * ws, vPole, vE, vH);
      vHint.set(0, 0, 1).applyQuaternion(qHips);
      boneQuat(qA, _d.subVectors(vE, vS), vHint);
      lg.th.quaternion.copy(qInv.copy(qHips).invert()).multiply(qA);
      boneQuat(qB, _d.subVectors(vH, vE), vHint);
      lg.sh.quaternion.copy(qInv.copy(qA).invert()).multiply(qB);
      lg.ft.quaternion.copy(qInv.copy(qB).invert()).multiply(qBody);
    };
    leg(r.legL, P.fLx, P.fLy, P.fLz, 1);
    leg(r.legR, P.fRx, P.fRy, P.fRz, -1);

    r.head.getWorldPosition(r.headPos); r.headPos.y += 0.12 * ws;
    r.chest.getWorldPosition(r.chestPos); r.chestPos.y += 0.15 * ws;
  }

  updateFlash(dt) {
    if (this.flash > 0 || this._flashOn) {
      this.flash = Math.max(0, this.flash - dt * 7);
      const f = this.flash;
      for (const m of this.mats) m.emissive.setRGB(f * 1.6, f * 1.1, f * 0.7);
      this._flashOn = f > 0;
    }
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
}

// Trailing cloth strip (verlet chain) — used for the player's sash tails.
export class Ribbon {
  constructor(scene, color, n = 8, seg = 0.1, width = 0.1) {
    this.n = n; this.seg = seg; this.width = width;
    this.p = []; this.q = [];
    for (let i = 0; i < n; i++) { this.p.push(V()); this.q.push(V()); }
    const geo = new THREE.BufferGeometry();
    this.posArr = new Float32Array(n * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, flatShading: true }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.ready = false;
  }
  reset(anchor) { for (let i = 0; i < this.n; i++) { this.p[i].copy(anchor).y -= i * this.seg; this.q[i].copy(this.p[i]); } this.ready = true; }
  update(dt, anchor, back, side, time, groundY) {
    if (!this.ready || this.p[0].distanceToSquared(anchor) > 9) this.reset(anchor);
    const p = this.p, q = this.q, n = this.n;
    const g = 9 * dt * dt;
    p[0].copy(anchor);
    for (let i = 1; i < n; i++) {
      _d.subVectors(p[i], q[i]).multiplyScalar(0.94);
      q[i].copy(p[i]);
      p[i].add(_d); p[i].y -= g;
      const w = Math.sin(time * 2.3 + i * 0.7) * 0.6 + 0.5;
      p[i].addScaledVector(back, (1.6 + w) * dt * dt * 3);
      p[i].addScaledVector(side, Math.sin(time * 1.7 + i) * dt * dt * 1.5);
    }
    for (let k = 0; k < 3; k++) {
      for (let i = 1; i < n; i++) {
        _d.subVectors(p[i], p[i - 1]); const l = _d.length() || 1e-5;
        p[i].addScaledVector(_d, (this.seg - l) / l);
        if (p[i].y < groundY + 0.03) p[i].y = groundY + 0.03;
      }
    }
    const a = this.posArr;
    for (let i = 0; i < n; i++) {
      const w = this.width * (1 - i / n * 0.35) * 0.5;
      a[i * 6] = p[i].x + side.x * w; a[i * 6 + 1] = p[i].y + side.y * w; a[i * 6 + 2] = p[i].z + side.z * w;
      a[i * 6 + 3] = p[i].x - side.x * w; a[i * 6 + 4] = p[i].y - side.y * w; a[i * 6 + 5] = p[i].z - side.z * w;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
