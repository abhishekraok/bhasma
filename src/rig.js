// Procedural humanoid rig. A pose is a flat set of scalars (see BASE): hips/spine angles plus four IK limbs.
// Hands are placed on a sphere around the shoulder (azimuth/elevation/reach) so linear interpolation gives arcs,
// and the blade direction is authored directly — what you key is what hits.
import * as THREE from 'three';
import { DEG, clamp, visualRandom, twinMaterial } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBody, headGeometry, fistGeometry, footGeometry, pleatGeometry } from './body.js';
import { dressDhumrakshaHead } from './dhumraksha-head.js';
import { dressDhumraksha } from './dhumraksha-costume.js';
import { ArcherBow } from './archer-bow.js';
import { roadLook } from './road-cast.js';
import { dressTrishiraHead, dressTrishira } from './trishira-costume.js';

// The skin shares its materials with the rigid parts, so it draws with twins (util.js). Its shadow likewise gets depth
// materials of its own rather than the one every other caster uses.
const SKIN_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), SKIN_DISTANCE = new THREE.MeshDistanceMaterial();
const BODY_ATTRS = ['position', 'normal', 'skinIndex', 'skinWeight', 'color'], PART_ATTRS = ['position', 'normal', 'uv']; // what Rig._foldIntoSkin can carry over

// Every joint carries several small meshes (limb, joint ball, ornaments). Merging them per material
// keeps the look and roughly halves draw calls, which is what the frame time is actually bound by. Merged
// geometry stays indexed, so corners stay shared.
export function mergeJointMeshes(root) {
  const stack = [root];
  while (stack.length) {
    const g = stack.pop(), meshes = [];
    for (const c of g.children) { if (c.isMesh) meshes.push(c); else stack.push(c); }
    if (meshes.length < 2) continue;
    const byMat = new Map();
    for (const m of meshes) {
      m.updateMatrix();
      const geo = m.geometry.index && !m.geometry.attributes.normal ? m.geometry.toNonIndexed() : new THREE.BufferGeometry().copy(m.geometry); // faceted if it has no normals
      geo.applyMatrix4(m.matrix);
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.index) { const c = geo.attributes.position.count, I = new (c > 65535 ? Uint32Array : Uint16Array)(c); for (let i = 0; i < c; i++) I[i] = i; geo.setIndex(new THREE.BufferAttribute(I, 1)); }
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
function ridgedBlade(sections) { // each section gives distance, half-width and spine thickness
  const rings = sections.map(([z, w, r]) => [[0, -w, z], [r, 0, z], [0, w, z], [-r, 0, z]]);
  const positions = [];
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      positions.push(...a[k], ...a[j], ...b[k]);
      if (i + 1 < rings.length) positions.push(...a[j], ...b[j], ...b[k]);
    }
  }
  const [a, b, c, d] = rings[0];
  positions.push(...a, ...c, ...b, ...a, ...d, ...c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}
function makeWeapon(kind, M) {
  const g = new THREE.Group();
  let len = 0.9, base = 0.15, shaftBase;
  const add = (m) => { m.castShadow = true; g.add(m); return m; };
  if (kind === 'khanda') {
    add(new THREE.Mesh(ridgedBlade([[0.10, 0.029, 0.012], [0.23, 0.032, 0.012], [0.61, 0.043, 0.010],
      [0.79, 0.054, 0.008], [0.853, 0.055, 0.007], [0.894, 0.033, 0.006], [0.923, 0, 0]]), M.steel));
    const guard = new THREE.CatmullRomCurve3([V().set(0,-0.092,0.122), V().set(0,-0.045,0.091),
      V().set(0,0,0.086), V().set(0,0.058,0.095), V().set(0,0.10,0.127)]);
    add(new THREE.Mesh(new THREE.TubeGeometry(guard,10,0.013,6,false), M.gold));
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
    len = 1.8; base = 0.7; shaftBase = -0.55;
  } else if (kind === 'gada') {
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.0, 6), M.dark), 0, 0, 0.4, Math.PI / 2));
    const head = add(at(ball(0.21, M.steel, 1), 0, 0, 0.98)); head.scale.set(1, 1, 1.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(at(box(0.03, 0.1, 0.3, M.gold), Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.98, 0, 0, a + Math.PI / 2));
    }
    add(at(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), M.gold), 0, 0, 1.26, Math.PI / 2));
    len = 1.25; base = 0.55; shaftBase = -0.1;
  } else if (kind === 'cleaver') { // the Smoke-Eyed's great khanda
    add(new THREE.Mesh(ridgedBlade([
      [0.14, 0.066, 0.021], [0.29, 0.072, 0.023], [0.67, 0.092, 0.020],
      [1.08, 0.125, 0.016], [1.24, 0.134, 0.014], [1.35, 0.094, 0.010],
      [1.45, 0, 0],
    ]), M.steel));
    const guard = new THREE.CatmullRomCurve3([
      V().set(0, -0.155, 0.18), V().set(0, -0.09, 0.115), V().set(0, 0, 0.105),
      V().set(0, 0.09, 0.115), V().set(0, 0.155, 0.18),
    ]);
    add(new THREE.Mesh(new THREE.TubeGeometry(guard, 14, 0.023, 7, false), M.gold));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.053, 0.035, 12), M.gold), 0, 0, 0.14, Math.PI / 2));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.28, 10), M.dark), 0, 0, -0.035, Math.PI / 2));
    for (const z of [-0.165, -0.116, -0.069, -0.022, 0.025, 0.077]) {
      add(at(new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.005, 5, 12), M.leather), 0, 0, z, 0.25));
    }
    const pommel = add(at(ball(0.047, M.gold, 1), 0, 0, -0.19));
    pommel.scale.set(1, 1.16, 0.64);
    len = 1.46; base = 0.2;
  } else if (kind === 'trishula') { // Triśiras's trident: long shaft, three leaf blades
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.3, 8), M.dark), 0, 0, 0.5, Math.PI / 2));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.12, 8), M.gold), 0, 0, 1.6, Math.PI / 2));
    add(at(box(0.05, 0.52, 0.055, M.steel), 0, 0, 1.68));
    add(at(new THREE.Mesh(bladeGeo(0.52, 0.06, 0.09, 0.24, 0.014), M.steel), 0, 0, 1.68));
    for (const sy of [-1, 1]) add(at(new THREE.Mesh(bladeGeo(0.38, 0.045, 0.06, 0.18, 0.012), M.steel), 0, sy * 0.235, 1.7, -sy * 0.14));
    for (const z of [0.2, 0.9, 1.3]) add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 8), M.gold), 0, 0, z, Math.PI / 2));
    add(at(new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), M.steel), 0, 0, -0.72, -Math.PI / 2));
    len = 2.18; base = 0.35; shaftBase = -0.8;
  } else if (kind === 'claws') {
    for (let i = -1; i <= 1; i++) add(at(new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.17, 4), M.bone), i * 0.028, -0.03, 0.09, Math.PI / 2));
    len = 0.3; base = -0.1;
  } else if (kind === 'bow') {
    len = 0.3; base = 0;
  }
  g.userData.len = len; g.userData.base = base;
  if (shaftBase != null) g.userData.shaftBase = shaftBase;
  return g;
}
function makeShield(kind, M) {
  const g = new THREE.Group();
  const strikeArc = (radius, angle, steps, thickness, rotate) => {
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const a = i * angle / steps;
      const point = V().set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      return rotate ? point.applyQuaternion(rotate) : point;
    });
    const segments = points.slice(1).map((point, i) => [points[i], point]);
    g.userData.strike = { segments, thickness };
    return points;
  };
  if (kind === 'dhal') {
    // Turn the rim back into the bowl: the inside of the shield is visible over the player's shoulder.
    const profile = [[0,0.097],[0.08,0.09],[0.15,0.068],[0.225,0.032],[0.276,0.002],
      [0.28,-0.006],[0.272,-0.015],[0.217,0.017],[0.145,0.05],[0.076,0.071],[0,0.077]];
    const shell = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse().map(([r,h]) => new THREE.Vector2(r,h)),32),M.leather);
    shell.rotation.x = Math.PI/2; g.add(shell);
    for (const [radius, width, z] of [[0.274,0.009,0.002],[0.242,0.004,0.025],[0.090,0.004,0.087]]) {
      g.add(at(new THREE.Mesh(new THREE.TorusGeometry(radius,width,5,32),M.gold),0,0,z));
    }
    const edge = strikeArc(0.277, Math.PI * 2, 8, 0.035);
    const center = V().set(0, 0, 0.09);
    for (const point of edge.slice(0, -1)) g.userData.strike.segments.push([center, point]);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI/2 + Math.PI/4, x=Math.cos(a)*0.148, y=Math.sin(a)*0.148;
      const boss=at(ball(0.038,M.gold,1),x,y,0.069);boss.scale.z=0.61;g.add(boss);
      g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.043,0.0045,5,14),M.gold),x,y,0.067));
    }
    for (const x of [-0.095,0.095]) {
      const strap=new THREE.CatmullRomCurve3([V().set(x,-0.106,0.048),V().set(x,-0.067,-0.035),
        V().set(x,0.066,-0.035),V().set(x,0.105,0.048)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(strap,8,0.013,6,false),M.dark));
    }
  } else if (kind === 'tall') {
    const outline=new THREE.Shape();
    outline.moveTo(-0.19,0.47);outline.quadraticCurveTo(-0.25,0.46,-0.25,0.39);
    outline.lineTo(-0.25,-0.31);outline.quadraticCurveTo(-0.25,-0.42,-0.16,-0.44);
    outline.lineTo(0,-0.475);outline.lineTo(0.16,-0.44);outline.quadraticCurveTo(0.25,-0.42,0.25,-0.31);
    outline.lineTo(0.25,0.39);outline.quadraticCurveTo(0.25,0.46,0.19,0.47);outline.closePath();
    g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:0.029,bevelEnabled:true,
      bevelThickness:0.007,bevelSize:0.007,bevelSegments:1,curveSegments:5}),M.leather));
    for (const y of [-0.32,0.32]) {
      g.add(at(box(0.485,0.036,0.017,M.steel),0,y,0.036));
      for (const x of [-0.202,0,0.202]) g.add(at(ball(0.012,M.gold,1),x,y,0.049));
    }
    const boss=at(ball(0.078,M.steel,1),0,0,0.043);boss.scale.z=0.55;g.add(boss);
  } else if (kind === 'bow') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.016, 5, 14, Math.PI * 0.9), M.dark);
    arc.rotation.set(0, Math.PI / 2, Math.PI * 0.55); arc.castShadow = true; g.add(arc);
    const points = strikeArc(0.5, Math.PI * 0.9, 10, 0.022, arc.quaternion);
    const string = new THREE.LineCurve3(points[0], points.at(-1));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(string, 1, 0.003, 4, false), M.bone));
  }
  return g;
}

// The player's khanda and dhal, left in a mound of ash until the lost tejas are reclaimed.
export function makeAshMarker() {
  const ash = std(0x655c58, { roughness: 1, flatShading: true });
  const steel = std(0xc6a77a, { emissive: 0xffc265, emissiveIntensity: 1.3, roughness: 0.55 });
  const gold = std(0xc5a269, { emissive: 0xffb247, emissiveIntensity: 0.85 });
  const M = { steel, gold, dark: ash, leather: std(0x493d35, { emissive: 0x382319, side: THREE.DoubleSide }) };
  const g = new THREE.Group();
  g.name = 'Tejas in the ashes';
  const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), ash);
  mound.scale.set(1, 0.29, 0.84);
  const sword = makeWeapon('khanda', M);
  sword.rotation.set(1.31, 1.16, 0, 'YXZ');
  sword.position.set(-0.2, 0.95, 0);
  const shield = makeShield('dhal', M);
  shield.position.set(0.15, 0.31, 0.12);
  shield.rotation.set(-0.38, 0.25, 0);
  g.add(mound, sword, shield);
  mergeJointMeshes(g);
  g.scale.setScalar(1.22);
  return g;
}

// ---------- character kinds ----------
export const KINDS = {
  player: {
    look: roadLook('player'),
    scale: 1, limb: 1.04, torso: 1.03, shoulder: 1.04, arm: 1, leg: 0.97, hunch: 0, // shoulder/arm/leg set the skeleton (and the exported blade paths): unchanged
    skin: 0x9c6a45, cloth: 0xc9601c, cloth2: 0x7d1522, gold: 0xe0b04a, steel: 0xcfd6e2, hair: 0x120d0a, eye: null,
    weapon: 'khanda', shield: 'dhal', head: 'topknot',
  },
  preta: {
    look: roadLook('preta'),
    scale: 1.0, limb: 0.72, torso: 0.82, shoulder: 0.92, arm: 1.08, leg: 0.98, hunch: 20,
    skin: 0x77726c, cloth: 0x2c2520, cloth2: 0x3a2a22, gold: 0x6b5a3a, steel: 0x6d5a4d, hair: 0x1a1512, eye: 0xff7a22,
    weapon: 'rusty', shield: null, head: 'bald',
  },
  archer: {
    look: roadLook('archer'),
    scale: 1.0, limb: 0.72, torso: 0.82, shoulder: 0.92, arm: 1.05, leg: 0.98, hunch: 8,
    skin: 0x6f7178, cloth: 0x2a2d3a, cloth2: 0x3b2f2a, gold: 0x6b5a3a, steel: 0x6d5a4d, hair: 0x1a1512, eye: 0xffb040,
    weapon: 'bow', shield: 'bow', head: 'hood',
  },
  sentinel: {
    look: roadLook('sentinel'),
    scale: 1.08, limb: 1.0, torso: 1.08, shoulder: 1.08, arm: 1, leg: 1, hunch: 6,
    skin: 0x55585e, cloth: 0x5a1a1a, cloth2: 0x2a2222, gold: 0x9a7b3c, steel: 0x8f9499, hair: 0x15110f, eye: 0xffd98a,
    weapon: 'spear', shield: 'tall', head: 'helmet', armor: true,
  },
  pishacha: {
    look: roadLook('pishacha'),
    scale: 0.98, limb: 0.8, torso: 0.9, shoulder: 1.05, arm: 1.32, leg: 0.86, hunch: 34,
    skin: 0x232744, cloth: 0x15131c, cloth2: 0x15131c, gold: 0x3a3a4a, steel: 0x3a3a4a, hair: 0x0c0c12, eye: 0xff2a2a,
    weapon: 'claws', shield: null, head: 'wild', claws: true,
  },
  brute: {
    look: roadLook('brute'),
    scale: 1.42, limb: 1.4, torso: 1.5, shoulder: 1.22, arm: 1.05, leg: 0.92, hunch: 12,
    skin: 0x5a3328, cloth: 0x2a1c18, cloth2: 0x4a1616, gold: 0x8a6a2c, steel: 0x54504c, hair: 0x100c0a, eye: 0xff8a2a,
    weapon: 'gada', shield: null, head: 'tusked', belly: true,
  },
  shula: {
    look: roadLook('shula'),
    scale: 1.06, limb: 0.86, torso: 0.92, shoulder: 1.0, arm: 1.06, leg: 1.04, hunch: 10,
    skin: 0x6e7466, cloth: 0x6a3a12, cloth2: 0x231c18, gold: 0x7a6436, steel: 0x8a8d90, hair: 0x14100d, eye: 0xffc04a,
    weapon: 'spear', shield: null, head: 'band',
  },
  trishira: {
    scale: 1.95, limb: 1.15, torso: 1.15, shoulder: 1.36, arm: 1.1, leg: 1.0, hunch: 6,
    skin: 0x26463c, cloth: 0x1c2452, cloth2: 0x7a5a14, gold: 0xd9a441, steel: 0x9aa3b0, hair: 0x0a0a0c, eye: 0xbfe6ff,
    weapon: 'trishula', shield: null, boss: true, heads: 3, dhoti: 0.8,
    look: { head: dressTrishiraHead, costume: dressTrishira },
  },
  boss: {
    scale: 2.15, limb: 1.25, torso: 1.25, shoulder: 1.32, arm: 1.08, leg: 0.96, hunch: 10,
    skin: 0x262a38, cloth: 0x4d1212, cloth2: 0x1a1414, gold: 0xd9a441, steel: 0x7a7f8a, hair: 0x0a0a0c, eye: 0xf2f6ff,
    weapon: 'cleaver', shield: null, boss: true,
    look: { head: dressDhumrakshaHead, costume: dressDhumraksha },
  },
};

export class Rig {
  constructor(kindName) {
    const K = KINDS[kindName];
    const dhumraksha = kindName === 'boss';
    this.kind = kindName; this.K = K;
    const S = this.scale = K.scale;
    const L = K.limb, T = K.torso;
    const soft = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.78, metalness: 0 }, o)); // smooth-shaded: skin, cloth, hair
    const M = this.M = {
      skin: soft(K.skin, { roughness: 0.62 }), cloth: soft(K.cloth, { roughness: 0.95, side: THREE.DoubleSide }), cloth2: soft(K.cloth2, { roughness: 0.95, side: THREE.DoubleSide }),
      gold: std(K.gold, { metalness: 0.85, roughness: 0.38 }), steel: std(K.steel, { metalness: 0.9, roughness: 0.32 }),
      dark: std(0x1c1512, { roughness: 0.9 }), leather: std(0x4a2c1a, { roughness: 0.8 }), hair: soft(K.hair, { roughness: 1 }),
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

    // joints are bones: the skin below is bound to them. Built at scale 1 in the rest pose (arms at the sides).
    const G = () => new THREE.Group(), J = () => new THREE.Bone();
    const root = this.root = G();
    const body = this.body = G(); root.add(body);
    const hips = this.hips = J(); hips.rotation.order = 'YXZ'; hips.position.y = this.hipH; body.add(hips);
    const spine = this.spine = J(); spine.rotation.order = 'YXZ'; spine.position.y = 0.08; hips.add(spine);
    const chest = this.chest = J(); chest.rotation.order = 'YXZ'; chest.position.y = 0.2; spine.add(chest);
    const head = this.head = J(); head.rotation.order = 'YXZ'; head.position.y = 0.36; chest.add(head);
    const add = (parent, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };

    const blobGeo = new THREE.SphereGeometry(1, 10, 8);
    const blob = (parent, mat, x, y, z, sx, sy, sz) => { const m = add(parent, new THREE.Mesh(blobGeo, mat), x, y, z); m.scale.set(sx, sy, sz); return m; };
    // Pack-specific sculptors attach rigid details before batching. Three heads share the eye signal.
    const dressHead = (joint, side = 0) => {
      const extra = visualRandom(() => K.look.head(joint, M, this.eyeMat, side));
      if (extra) this.mats.push(...extra);
    };
    if (K.look?.head) {
      dressHead(head);
    } else { // shaped skull, nose, ears, and the generic face or burning eyes
      add(head, new THREE.Mesh(headGeometry(), M.skin), 0, 0.115, 0.012);
      blob(head, M.skin, 0, 0.098, 0.118, 0.014, 0.027, 0.02);
      for (const sx of [-1, 1]) blob(head, M.skin, sx * 0.103, 0.108, 0.002, 0.012, 0.028, 0.02);
      this._buildHead(K, M, head);
      if (this.eyeMat) {
        for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(K.boss ? 0.024 : 0.019, 10, 8), this.eyeMat); e.position.set(sx * 0.042, 0.125, 0.105); head.add(e); }
      } else {
        for (const sx of [-1, 1]) { blob(head, M.dark, sx * 0.039, 0.128, 0.102, 0.013, 0.008, 0.008); blob(head, M.hair, sx * 0.04, 0.148, 0.1, 0.022, 0.006, 0.008); }
        const mo = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0075, 6, 12, Math.PI), M.hair), 0, 0.074, 0.106); mo.scale.set(1, 0.62, 1); mo.rotation.x = -0.25;
      }
    }

    if (K.heads === 3) for (const sx of [-1, 1]) { // two more heads, turned outward on the same neck
      const h2 = G(); h2.position.set(sx * 0.185, -0.012, -0.035); h2.rotation.set(0, sx * 0.86, -sx * 0.1); h2.scale.setScalar(0.88); head.add(h2);
      dressHead(h2, sx);
    }

    // arms and legs: bones only; hands and feet are the rigid parts
    const fistG = fistGeometry(0.82 + 0.22 * L), footG = footGeometry(0.85 + 0.2 * L);
    const mkArm = (side) => {
      const up = J(); up.position.set(side * shW, shH, 0); chest.add(up);
      const fo = J(); fo.position.y = -armU; up.add(fo);
      const hand = J(); hand.position.y = -armF; fo.add(hand);
      add(hand, new THREE.Mesh(fistG, M.skin));
      blob(hand, M.skin, side * 0.018, 0.0, 0.034, 0.016, 0.026, 0.02);
      if (kindName === 'player' || K.boss) {
        const ring = add(up, new THREE.Mesh(new THREE.TorusGeometry(0.069 * L, 0.012, 6, 18), M.gold), 0, -armU * 0.36, 0); ring.rotation.x = Math.PI / 2;
        add(fo, new THREE.Mesh(new THREE.CylinderGeometry(0.0435 * L, 0.038 * L, 0.058, 14), M.gold), 0, -armF + 0.075, 0);
      }
      return { up, fo, hand, shoulderPos: V(), elbowPos: V() };
    };
    this.armR = mkArm(-1); this.armL = mkArm(1);
    const mkLeg = (side) => {
      const th = J(); th.position.set(side * hipW, 0.02, 0); hips.add(th);
      const sh = J(); sh.position.y = -thighL; th.add(sh);
      const ft = J(); ft.position.y = -shinL; sh.add(ft);
      add(ft, new THREE.Mesh(footG, K.armor ? M.dark : M.skin));
      if (kindName === 'player' || K.boss) { const an = add(sh, new THREE.Mesh(new THREE.TorusGeometry(0.041 * L, 0.009, 6, 16), M.gold), 0, -shinL + 0.04, 0); an.rotation.x = Math.PI / 2; }
      return { th, sh, ft };
    };
    this.legL = mkLeg(1); this.legR = mkLeg(-1);

    // the skin: one mesh bound to the joints
    root.updateMatrixWorld(true);
    const bones = [hips, spine, chest, head, this.armR.up, this.armR.fo, this.armR.hand, this.armL.up, this.armL.fo, this.armL.hand, this.legR.th, this.legR.sh, this.legR.ft, this.legL.th, this.legL.sh, this.legL.ft];
    const skin = this.skin = new THREE.SkinnedMesh(buildBody(kindName, K, { hipH: this.hipH, thighL, shinL, armU, armF, shW, shH, hipW }), [M.skin, M.cloth, M.cloth2, M.gold].map(twinMaterial));
    skin.castShadow = true; skin.receiveShadow = true; skin.customDepthMaterial = SKIN_DEPTH; skin.customDistanceMaterial = SKIN_DISTANCE;
    skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.3); // kept round the bones by _boundSkin, so each pass can cull it without re-skinning on the CPU
    root.add(skin);
    skin.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    root.scale.setScalar(S);

    // belt and hanging cloth
    const belt = add(hips, new THREE.Mesh(new THREE.CylinderGeometry(0.168 * T, 0.172 * T, 0.046, 22, 1, true), M.gold), 0, 0.085, 0.004); belt.scale.z = 0.73 + (K.belly ? 0.5 : 0); belt.material.side = THREE.DoubleSide;
    if (!K.look?.costume) {
      const fancy = kindName === 'player' || K.boss;
      const frontLen = fancy ? 0.46 : kindName === 'sentinel' ? 0.34 : 0.26;
      const fp = add(hips, new THREE.Mesh(pleatGeometry(0.15 * T, frontLen, fancy ? 5 : 3, fancy ? 1.5 : 1.2), fancy ? M.cloth2 : M.cloth), 0, 0.07, (0.118 + (K.belly ? 0.09 : 0)) * T); fp.rotation.x = -0.05;
      const bp = add(hips, new THREE.Mesh(pleatGeometry(0.17 * T, frontLen * 0.7, 3, 1.25), M.cloth), 0, 0.06, -0.135 * T); bp.rotation.set(0.07, Math.PI, 0);
    }
    if (kindName === 'player') {
      // The ash-bearer's pendant lies flat against the chest.
      blob(chest, M.gold, 0, 0.192, 0.133, 0.016, 0.021, 0.008);
    }
    if (K.armor && !K.look?.costume) {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const pl = add(hips, box(0.105, 0.25, 0.018, M.gold), Math.sin(a) * 0.178, -0.1, Math.cos(a) * 0.14); pl.rotation.y = a; }
      for (const sx of [-1, 1]) { const pd = blob(chest, M.gold, sx * shW * 1.02, shH + 0.01, 0, 0.1, 0.075, 0.1); pd.rotation.z = -sx * 0.3; }
    }
    if (K.look?.costume) visualRandom(() => K.look.costume(this));
    else if (K.boss) {
      const neckl = add(chest, new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 18), M.gold), 0, 0.33, 0.04); neckl.rotation.x = Math.PI / 2 - 0.45;
      for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; add(chest, ball(0.035, M.bone, 1), Math.sin(a) * 0.21, 0.24 - Math.cos(a) * 0.1, 0.15 + Math.cos(a) * 0.045); }
      for (const sx of [-1, 1]) { const p = add(chest, new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 8), M.gold), sx * shW * 1.05, shH + 0.09, 0); p.rotation.z = -sx * 0.5; }
    }

    // weapon & shield
    this.weapon = dhumraksha ? visualRandom(() => makeWeapon(K.weapon, M)) : makeWeapon(K.weapon, M);
    this.armR.hand.add(this.weapon);
    this.wLen = this.weapon.userData.len; this.wBaseOff = this.weapon.userData.base;
    this.wShaftBaseOff = this.weapon.userData.shaftBase;
    if (K.claws) { const c2 = makeWeapon('claws', M); c2.rotation.x = Math.PI / 2; this.armL.hand.add(c2); }
    if (K.shield && K.shield !== 'bow') {
      this.shield = makeShield(K.shield, M);
      this.shield.position.set(0, -armF * 0.62, 0.075);
      if (K.shield === 'tall') { this.shield.rotation.z = Math.PI / 2; this.shield.position.z = 0.09; }
      this.armL.fo.add(this.shield);
    }
    // gourd of tirtha, shown while drinking
    if (kindName === 'player') {
      const fl = G();
      const gourd = ball(0.05, std(0x7a4a22, { roughness: 0.5, flatShading: false }), 2); gourd.scale.set(1, 1.2, 1); fl.add(gourd);
      const nk = limb(0.018, 0.025, 0.06, M.gold, 10); nk.position.y = 0.11; fl.add(nk);
      fl.position.set(0, -0.03, 0.05); fl.rotation.x = -1.2; fl.visible = false; this.armL.hand.add(fl); this.flask = fl;
    }

    this.wBase = V(); this.wTip = V(); this.handR = V(); this.handL = V(); this.lTip = V(); this.bladeDir = V(0, 0, 1);
    this.wShaftBase = V();
    this.headPos = V(); this.chestPos = V();
    this.flash = 0; this._flashOn = false;
    // Rigid parts only: the skin hangs off the root.
    if (K.look) visualRandom(() => mergeJointMeshes(body));
    else mergeJointMeshes(body);
    this.fistGeo = this.armR.hand.children.find((c) => c.isMesh && c.material === M.skin)?.geometry; // for levels that copy the fist
    if (!K.fades) visualRandom(() => this._foldIntoSkin(bones));
    this._boundSkin();
    if (K.shield === 'bow') {
      this.archerBow = new ArcherBow(M);
      this.armL.hand.add(this.archerBow);
    }
  }

  _buildHead(K, M, head) {
    const add = (m) => { m.castShadow = true; head.add(m); return m; };
    if (K.head === 'topknot') {
      const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair)); cap.position.set(0, 0.125, -0.012); cap.rotation.x = -0.35;
      add(at(ball(0.058, M.hair, 2), 0, 0.27, -0.03));
      const band = add(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.011, 6, 24), M.gold)); band.rotation.x = Math.PI / 2 - 0.15; band.position.set(0, 0.155, 0.005);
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
    } else if (K.head === 'band') { // shaved head, a knot of hair and an iron band
      const band = add(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.013, 5, 14), M.steel)); band.rotation.x = Math.PI / 2 - 0.12; band.position.set(0, 0.165, 0.004);
      add(at(ball(0.045, M.hair, 1), 0, 0.245, -0.05));
      for (const sx of [-1, 1]) add(at(box(0.012, 0.09, 0.012, M.bone), sx * 0.07, 0.135, 0.092, 0, 0, sx * 0.5)); // ash stripes
    } else if (K.head === 'kirita' || K.head === 'kirita2') { // spired crowns; the middle head wears the tall one
      const tall = K.head === 'kirita', tiers = tall ? [[0.128, 0.07], [0.105, 0.075], [0.08, 0.075], [0.055, 0.07]] : [[0.124, 0.06], [0.09, 0.07]];
      let y = 0.19;
      for (const [rr, hh] of tiers) { add(at(new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.82, rr, hh, 10), M.gold), 0, y + hh / 2, -0.005)); y += hh; }
      add(at(new THREE.Mesh(new THREE.ConeGeometry(tall ? 0.04 : 0.06, tall ? 0.2 : 0.12, 6), M.gold), 0, y + (tall ? 0.1 : 0.06), -0.005));
      for (const sx of [-1, 1]) {
        add(at(new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.07, 4), M.bone), sx * 0.034, 0.036, 0.1, Math.PI));
        const ear = add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), M.gold)); ear.rotation.z = Math.PI / 2; ear.position.set(sx * 0.116, 0.085, 0);
      }
      if (tall) { // a three-pointed crest behind the crown, and a mane down the back
        for (const [dx, hh] of [[-0.15, 0.3], [0, 0.44], [0.15, 0.3]]) add(at(new THREE.Mesh(new THREE.ConeGeometry(0.05, hh, 4), M.gold), dx, 0.36 + hh / 2, -0.11, 0, 0, -dx * 1.6));
        const arc = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 5, 16, Math.PI), M.gold)); arc.position.set(0, 0.3, -0.11);
        const mane = add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 7), M.hair)); mane.position.set(0, 0.02, -0.12); mane.rotation.x = Math.PI + 0.3;
      }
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

  // The parts that ride a bone as they are join the skin, bound wholly to that bone, so a body draws once per material
  // rather than once per joint and material. Groups (weapons, shields, extra heads) stay apart, since levels move, swap
  // and hide them, and so do parts whose material or flags the skin cannot share.
  _foldIntoSkin(bones) {
    const skin = this.skin, body = skin.geometry, plain = THREE.Material.prototype.onBeforeCompile, noHook = THREE.Object3D.prototype.onBeforeRender;
    const lit = (m) => m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial;
    if (Object.keys(body.attributes).some((k) => !BODY_ATTRS.includes(k)) || Object.keys(body.morphAttributes).length) return;
    const boneIndex = new Map(bones.map((b, i) => [b, i])), parts = [];
    for (const b of bones) for (const o of b.children) {
      const m = o.material, g = o.geometry;
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(m) || !lit(m) || m.transparent || m.vertexColors || m.onBeforeCompile !== plain ||
        !o.visible || !o.castShadow || !o.receiveShadow || o.renderOrder || !o.frustumCulled || o.layers.mask !== 1 || o.onBeforeRender !== noHook ||
        !g.attributes.normal || Object.keys(g.attributes).some((k) => !PART_ATTRS.includes(k)) || Object.keys(g.morphAttributes).length || g.drawRange.count !== Infinity) continue;
      parts.push(o);
    }
    if (!parts.length) return;

    // material buckets: the body's own first, in order, then each new material as first met
    const buckets = new Map(), bucket = (m) => { const k = m.twinOf || m; let b = buckets.get(k); if (!b) buckets.set(k, b = { mat: null, groups: [], geos: [] }); return b; };
    for (const gr of body.groups) { const b = bucket(skin.material[gr.materialIndex]); b.mat ??= skin.material[gr.materialIndex]; b.groups.push(gr); }
    let n = body.attributes.position.count;
    for (const o of parts) {
      o.updateMatrix();
      const bone = boneIndex.get(o.parent), M = skin.skeleton.boneInverses[bone].clone().invert().multiply(o.matrix); // the part in the skin's rest space
      const b = bucket(o.material); b.mat ??= twinMaterial(o.material);
      b.geos.push({ g: o.geometry, M, bone, at: n }); n += o.geometry.attributes.position.count;
      o.parent.remove(o);
    }

    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const col = body.attributes.color ? new Float32Array(n * 3).fill(1) : null;
    pos.set(body.attributes.position.array); nor.set(body.attributes.normal.array); si.set(body.attributes.skinIndex.array); sw.set(body.attributes.skinWeight.array);
    if (col) col.set(body.attributes.color.array);
    let ni = 0; for (const b of buckets.values()) { for (const gr of b.groups) ni += gr.count; for (const p of b.geos) ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    const idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), src = body.index.array, geo = new THREE.BufferGeometry(), mats = [], v = new THREE.Vector3(), N = new THREE.Matrix3();
    let at = 0;
    for (const b of buckets.values()) {
      const start = at;
      for (const gr of b.groups) { idx.set(src.subarray(gr.start, gr.start + gr.count), at); at += gr.count; }
      for (const { g, M, bone, at: v0 } of b.geos) { // each part moved into rest space as it is copied, its corners still shared
        const P = g.attributes.position, Nm = g.attributes.normal, U = g.attributes.uv, c = P.count, I = g.index?.array, flip = M.determinant() < 0;
        N.getNormalMatrix(M);
        for (let i = 0; i < c; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (v0 + i) * 3);
          v.fromBufferAttribute(Nm, i).applyNormalMatrix(N).toArray(nor, (v0 + i) * 3);
          if (U) { uv[(v0 + i) * 2] = U.getX(i); uv[(v0 + i) * 2 + 1] = U.getY(i); }
          si[(v0 + i) * 4] = bone; sw[(v0 + i) * 4] = 1;
        }
        for (let k = 0, e = I ? I.length : c; k < e; k += 3) { // a mirrored part turns its triangles round, as three.js would at draw time
          const i0 = I ? I[k] : k, i1 = I ? I[k + 1] : k + 1, i2 = I ? I[k + 2] : k + 2;
          idx[at++] = v0 + i0; idx[at++] = v0 + (flip ? i2 : i1); idx[at++] = v0 + (flip ? i1 : i2);
        }
        if (g !== this.fistGeo) g.dispose();
      }
      geo.addGroup(start, at - start, mats.length); mats.push(b.mat);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = body.boundingSphere.clone();
    skin.geometry = geo; skin.material = mats; body.dispose();
  }

  // Poses carry the skin (and what has joined it) far from the rest pose, so its culling sphere is rebuilt from the
  // bones whenever its matrices are: round every bone, wide enough for the farthest vertex that bone moves.
  _boundSkin() {
    const skin = this.skin, bones = skin.skeleton.bones, g = skin.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const rest = skin.skeleton.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
    const R = new Float32Array(bones.length), p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      for (let j = 0; j < 4; j++) if (sw.getComponent(i, j) > 0) { const b = si.getComponent(i, j); R[b] = Math.max(R[b], p.distanceTo(rest[b])); }
    }
    const S = skin.boundingSphere, at = bones.map(() => new THREE.Vector3()), box = new THREE.Box3();
    skin.updateMatrixWorld = function (force) {
      THREE.SkinnedMesh.prototype.updateMatrixWorld.call(this, force); // the bones, earlier children of the root, are already up to date
      box.makeEmpty();
      for (let b = 0; b < bones.length; b++) box.expandByPoint(at[b].setFromMatrixPosition(bones[b].matrixWorld).applyMatrix4(this.bindMatrixInverse));
      box.getCenter(S.center);
      let r = 0; for (let b = 0; b < bones.length; b++) r = Math.max(r, at[b].distanceTo(S.center) + R[b]);
      S.radius = r;
    };
  }

  setEyeGlow(k) { if (this.eyeMat) this.eyeMat.color.copy(this.eyeColor).multiplyScalar(k); }

  // Apply a pose. root.position / root.rotation.y must already be set.
  apply(P, bowAim = null, draw = 0, nocked = false) {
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

    vHint.set(0, 0, 1).applyQuaternion(qBody);

    // ---- left arm + shield ----
    r.armL.up.getWorldPosition(vS);
    sph(vDir, P.lAz, P.lEl, 1).applyQuaternion(qBody);
    vT.copy(vS).addScaledVector(vDir, armLen * P.lR);
    vPole.set(0.55, -0.7, -0.45).applyQuaternion(qBody);
    solve2(vS, vT, r.armU * ws, r.armF * ws, vPole, vE, vH);
    r.armL.shoulderPos.copy(vS); r.armL.elbowPos.copy(vE);
    boneQuat(qA, _d.subVectors(vE, vS), vHint);
    r.armL.up.quaternion.copy(qInv.copy(qChest).invert()).multiply(qA);
    vF.subVectors(vH, vE);
    sph(vDir, P.sAz, P.sEl, 1).applyQuaternion(qBody);
    boneQuat(qB, vF, vDir);
    r.armL.fo.quaternion.copy(qInv.copy(qA).invert()).multiply(qB);
    r.handL.copy(vH);
    r.lTip.copy(vH).addScaledVector(vF.normalize(), 0.3 * ws);

    if (r.archerBow) {
      // Cant the stave across the silhouette as the bow arm rises.
      const lift = clamp((P.lEl + 50) / 52, 0, 1);
      vDir.set(0, -0.45, 1).applyQuaternion(qBody).normalize();
      if (bowAim) vDir.lerp(bowAim, lift).normalize();
      _p.set(Math.sin(P.sAz * D), Math.cos(P.sAz * D), 0).applyQuaternion(qBody);
      aimQuat(qC, vDir, _p);
      r.archerBow.quaternion.copy(qInv.copy(qB).invert()).multiply(qC);
    }

    // ---- right arm + weapon ----
    r.armR.up.getWorldPosition(vS);
    sph(vDir, P.rAz, P.rEl, -1).applyQuaternion(qBody);
    vT.copy(vS).addScaledVector(vDir, armLen * P.rR);
    vPole.set(-0.55, -0.7, -0.45).applyQuaternion(qBody);
    if (draw > 0) {
      // Bring the drawing fingers onto the sight line while the elbow opens away from the ribs.
      const depth = clamp(_d.subVectors(r.handL, vT).dot(bowAim), 0.19 * ws, 0.79 * ws);
      _p.copy(r.handL).addScaledVector(bowAim, -depth); _p.y += 0.05;
      vT.lerp(_p, draw);
      vPole.lerp(_p.set(-0.9, 0.45, -0.8).applyQuaternion(qBody), draw);
    }
    solve2(vS, vT, r.armU * ws, r.armF * ws, vPole, vE, vH);
    r.armR.shoulderPos.copy(vS); r.armR.elbowPos.copy(vE);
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
    if (r.wShaftBaseOff != null) r.wShaftBase.copy(vH).addScaledVector(r.bladeDir, r.wShaftBaseOff * ws);

    if (r.archerBow) r.archerBow.setNock(nocked ? r.handR : null, draw);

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

// For level packs (BUILDING-LEVELS.md): the mesh helpers above, to dress a rig or build a new one in the same style.
export { limb, ball, box, at, std, bladeGeo, makeWeapon, makeShield, sph, boneQuat, aimQuat, solve2 };
