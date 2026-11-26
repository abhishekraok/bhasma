// Caṇḍa and Muṇḍa, the first generals the twin kings send. One fight, one bar.
// Muṇḍa carries the engine's boss (def.boss): massive, a club, slow, area slams. Caṇḍa is a kind of this pack's own,
// placed in the arena with him: lean and fast, twin blades and a thrown disc, always pressing.
// They take turns: one presses while the other circles wide, and neither starts a blow while the other is in one.
// When one falls the other takes up his rage: faster, harder, and with one move he did not use before (Muṇḍa leaps the
// platform; Caṇḍa whirls through it with both blades out). Which one falls first is yours to choose.
// The level ends when Muṇḍa's body dies, so if he falls first his body is only "fallen" until Caṇḍa follows him.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { Rig, KINDS, makeWeapon, mergeJointMeshes, ball, at, sph, aimQuat } from '../rig.js';
import { EB, EC, clip, R, P, stag } from '../anims.js';
import { Trail } from '../fx.js';
import { clamp, lerp, sat, smooth, angDiff, turnToward, yawOf, segSegDist } from '../util.js';
import { ARENA8 } from './world.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p0 = new V3(), _p1 = new V3(), _h = new V3(), _f = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------- looks ----------------
KINDS.canda = { // tall and spare, blue-black, a short crown with a crest of flame
  scale: 1.55, limb: 0.9, torso: 0.9, shoulder: 1.12, arm: 1.12, leg: 1.1, hunch: 4,
  skin: 0x27304a, cloth: 0x8a1a12, cloth2: 0xb8862a, gold: 0xe0b04a, steel: 0xd0d6e0, hair: 0x08080c, eye: 0xffd27a,
  weapon: 'khanda', shield: null, head: 'kirita2', boss: true,
};
KINDS.munda = { // huge, red-brown, the shaven head of his name, an iron band and tusks
  scale: 2.3, limb: 1.45, torso: 1.42, shoulder: 1.34, arm: 1.05, leg: 0.92, hunch: 12,
  skin: 0x4e2a22, cloth: 0x2c3a26, cloth2: 0x6a1a12, gold: 0xc89238, steel: 0x5a5650, hair: 0x0a0806, eye: 0xff7a2a,
  weapon: 'gada', shield: null, head: 'tusked', boss: true, belly: true,
};

function discMesh(M, s) { // the war disc: a gold rim, a ring of blades
  const g = new THREE.Group();
  const add = (m) => { m.castShadow = true; g.add(m); return m; };
  add(new THREE.Mesh(new THREE.TorusGeometry(0.2 * s, 0.026 * s, 6, 24), M.gold));
  add(new THREE.Mesh(new THREE.TorusGeometry(0.12 * s, 0.013 * s, 4, 18), M.gold));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = add(new THREE.Mesh(new THREE.ConeGeometry(0.032 * s, 0.12 * s, 3), M.steel)); b.position.set(Math.cos(a) * 0.26 * s, Math.sin(a) * 0.26 * s, 0); b.rotation.z = a - Math.PI / 2; }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI, b = add(new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.014 * s, 0.01 * s), M.gold)); b.rotation.z = a; }
  add(ball(0.035 * s, M.gold, 1));
  mergeJointMeshes(g);
  return g;
}

class CandaRig extends Rig {
  constructor() {
    super('canda');
    const M = this.M;
    const lb = makeWeapon('khanda', M); mergeJointMeshes(lb); this.armL.hand.add(lb); this.lBlade = lb; // the second blade
    for (const [dx, hh] of [[-0.075, 0.16], [0, 0.26], [0.075, 0.16]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.026, hh, 4), M.gold); c.position.set(dx, 0.37 + hh / 2, -0.02); c.rotation.z = -dx * 3; c.castShadow = true; this.head.add(c); }
    const d = discMesh(M, 1); d.position.set(0, 0.24, -0.19); this.chest.add(d); this.backDisc = d;
    for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 4), M.cloth); s.position.set(sx * 0.1, 0.0, -0.13); s.rotation.x = Math.PI + 0.25; this.hips.add(s); } // sash ends
    this.lBase = new V3(); this.lDir = new V3(0, 0, 1);
  }
  // the left blade is aimed like the right one: sAz/sEl give its direction in body space
  apply(P) {
    super.apply(P);
    this.body.getWorldQuaternion(_q);
    sph(this.lDir, P.sAz, P.sEl, 1).applyQuaternion(_q);
    this.armL.fo.getWorldQuaternion(_q2);
    _f.subVectors(this.handL, this.armL.fo.getWorldPosition(_h)).normalize().multiplyScalar(-1);
    aimQuat(_q, this.lDir, _f);
    this.armL.hand.quaternion.copy(_q2.invert()).multiply(_q);
    this.lBase.copy(this.handL).addScaledVector(this.lDir, this.wBaseOff * this.scale);
    this.lTip.copy(this.handL).addScaledVector(this.lDir, this.wLen * this.scale);
  }
}
class MundaRig extends Rig {
  constructor() {
    super('munda');
    const M = this.M;
    this.armR.hand.remove(this.weapon);
    const g = new THREE.Group(), add = (m) => { m.castShadow = true; g.add(m); return m; }, PI = Math.PI;
    // the club: a leather grip, an ash shaft, an iron head bound in bronze and studded
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.5, 6), M.dark), 0, 0, 0.05, PI / 2));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.62, 7), M.leather), 0, 0, 0.56, PI / 2));
    add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.72, 8), M.steel), 0, 0, 1.18, PI / 2));
    for (const z of [0.86, 1.16, 1.48]) add(at(new THREE.Mesh(new THREE.TorusGeometry(0.11 + (z - 0.8) * 0.08, 0.022, 5, 12), M.gold), 0, 0, z));
    for (const z of [1.02, 1.32]) for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + z * 3, c = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), M.steel)); c.position.set(Math.cos(a) * (0.1 + (z - 0.8) * 0.08), Math.sin(a) * (0.1 + (z - 0.8) * 0.08), z); c.rotation.z = a - PI / 2; }
    add(at(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 8), M.gold), 0, 0, 1.6, PI / 2));
    mergeJointMeshes(g);
    this.armR.hand.add(g); this.weapon = g; this.wLen = 1.68; this.wBaseOff = 0.8; this.wShaftBaseOff = -0.2;
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 12), M.gold); e.rotation.z = PI / 2; e.position.set(sx * 0.122, 0.06, 0); e.castShadow = true; this.head.add(e); } // ear discs
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), M.cloth2); tl.position.set(0, 0.17, 0.115); this.head.add(tl); // a line of red across the brow
  }
}

// ---------------- poses ----------------
// Caṇḍa: a fencer's crouch, both blades forward; Muṇḍa: the club over his shoulder.
const bC = EB.canda = P({ hipYaw: -14, spYaw: -8, hdYaw: 18, hipY: -0.12, fLx: 0.22, fRx: -0.22, fLz: 0.2, fRz: -0.16, spPitch: 8, rAz: 52, rEl: -36, rR: 0.82, bAz: 26, bEl: 14, lAz: 34, lEl: -42, lR: 0.8, sAz: 14, sEl: 22 });
const bM = EB.munda = P({ hipYaw: -8, spYaw: -4, hdYaw: 10, hipY: -0.1, fLx: 0.27, fRx: -0.27, fLz: 0.14, fRz: -0.12, spPitch: 6, rAz: 48, rEl: -18, rR: 0.58, bAz: 150, bEl: 58, lAz: 32, lEl: -58, lR: 0.88 });
const big = (b) => ({ // what both share: falling, rising, roaring, reeling
  death: clip([
    { t: 0.3, e: 'out', spPitch: -26, hdPitch: -30, hipY: -0.2, rAz: 62, rEl: -42, rR: 0.9, bAz: 100, bEl: -40, lAz: 55, lEl: -45, lR: 0.9, sAz: 60, sEl: -40 },
    { t: 1.1, e: 'io', pivotY: 0.1, hipY: -0.55, spPitch: 24, hdPitch: 30, fRz: -0.35, fLz: 0.2, bAz: 60, bEl: -70 },
    { t: 2.2, e: 'io', spPitch: 44, hdPitch: 40 },
    { t: 3.0, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
    { t: 6, e: 'lin' },
  ], { base: b }),
  roar: clip([
    { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, lAz: 40, lEl: -50, lR: 0.7 },
    { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -26, hdPitch: -36, rAz: 105, rEl: 10, rR: 0.95, bAz: 120, bEl: 50, lAz: 105, lEl: 10, lR: 0.95, sAz: 120, sEl: 50, fLx: 0.32, fRx: -0.32 },
    { t: 1.9, e: 'lin' },
    R(2.5, b),
  ], { base: b }),
  stun: clip([
    { t: 0.3, e: 'out', hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 20, bEl: -70, lAz: 20, lEl: -60, lR: 0.9, sAz: 20, sEl: -70 },
    { t: 2.3, e: 'lin', spPitch: 30 },
    R(2.9, b),
  ], { base: b }),
  stag: stag(b),
});
{
  const kneel = { hipY: -0.5, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 10, hdPitch: 22, fLz: 0.34, fRz: -0.42, fLx: 0.22, fRx: -0.2, rAz: 26, rEl: -58, rR: 0.86, bAz: 0, bEl: -82, lAz: 26, lEl: -58, lR: 0.86, sAz: 0, sEl: -82 };
  EC.canda = Object.assign(big(bC), {
    sit: P(Object.assign({}, bC, kneel)), // on one knee, both blades point down into the stone
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, kneel), { t: 0.9, e: 'io', hdPitch: -4 },
      { t: 2.0, e: 'io', hipY: -0.16, spPitch: 0, fLz: 0.2, fRz: -0.16, rAz: 60, rEl: -30, bAz: 40, bEl: 10, lAz: 60, lEl: -30, sAz: 40, sEl: 10 },
      { t: 2.5, e: 'out', spPitch: -18, hdPitch: -28, rAz: 100, rEl: 30, rR: 0.95, bAz: 110, bEl: 60, lAz: 100, lEl: 30, lR: 0.95, sAz: 110, sEl: 60 },
      { t: 3.3, e: 'lin' }, R(3.9, bC),
    ], { base: bC }),
    twin: clip([ // right, then left, across
      { t: 0.28, e: 'out', hipYaw: -32, spYaw: -42, hdYaw: 56, hipY: -0.18, rAz: 118, rEl: 22, rR: 0.76, bAz: 168, bEl: 26, lAz: -18, lEl: -18, lR: 0.62, sAz: -60, sEl: 10, fLz: 0.26, fRz: -0.22 },
      { t: 0.46, e: 'io', spYaw: -48, rAz: 124, bAz: 174 },
      { t: 0.55, e: 'in', hipYaw: 4, spYaw: 22, hdYaw: -18, rAz: -10, rEl: -4, rR: 1.0, bAz: -40, bEl: -4, hipZ: 0.16, fLz: 0.42 },
      { t: 0.63, e: 'lin', spYaw: 44, hdYaw: -40, rAz: -66, rEl: -10, bAz: -128, bEl: -10, lAz: 96, lEl: 14, lR: 0.78, sAz: 150, sEl: 18 },
      { t: 0.74, e: 'io', spYaw: 50, lAz: 104 },
      { t: 0.81, e: 'in', spYaw: -10, hdYaw: 10, lAz: -6, lEl: -4, lR: 1.0, sAz: -40, sEl: -4, rAz: 40, rEl: -30, rR: 0.8, bAz: 30, bEl: 10, hipZ: 0.3, fRz: 0.24 },
      { t: 0.9, e: 'lin', spYaw: -40, hdYaw: 36, lAz: -62, lEl: -10, sAz: -125, sEl: -10 },
      { t: 1.05, e: 'out', lAz: -70, sAz: -140 },
      R(1.35, bC),
    ], { base: bC }),
    flurry: clip([ // right, left, and down from overhead
      { t: 0.24, e: 'out', hipYaw: -26, spYaw: -36, hdYaw: 48, hipY: -0.16, rAz: 108, rEl: 18, rR: 0.76, bAz: 160, bEl: 20, lAz: 10, lEl: -24, lR: 0.66, sAz: 10, sEl: 30, fLz: 0.24, fRz: -0.2 },
      { t: 0.4, e: 'io', rAz: 114 },
      { t: 0.47, e: 'in', hipYaw: 6, spYaw: 26, hdYaw: -20, rAz: -30, rEl: -6, rR: 1, bAz: -80, bEl: -6, hipZ: 0.14, fLz: 0.38 },
      { t: 0.55, e: 'lin', spYaw: 40, rAz: -60, bAz: -120, lAz: 100, lEl: 10, lR: 0.76, sAz: 150, sEl: 14 },
      { t: 0.68, e: 'io', lAz: 106 },
      { t: 0.75, e: 'in', spYaw: -16, lAz: -20, lEl: -6, lR: 1, sAz: -70, sEl: -6, rAz: 50, rEl: 30, rR: 0.7, bAz: 40, bEl: 60, hipZ: 0.26, fRz: 0.24 },
      { t: 0.83, e: 'lin', spYaw: -36, lAz: -56, sAz: -120 },
      { t: 0.98, e: 'io', hipY: -0.1, spPitch: -14, spYaw: 0, rAz: 24, rEl: 112, rR: 0.86, bAz: 10, bEl: 150, lAz: 20, lEl: -30, lR: 0.7, sAz: 20, sEl: 10 },
      { t: 1.07, e: 'in', hipY: -0.3, spPitch: 30, hipZ: 0.4, rAz: 6, rEl: -26, rR: 1, bAz: 0, bEl: -50, fLz: 0.5 },
      { t: 1.16, e: 'lin', spPitch: 36 },
      { t: 1.45, e: 'out' },
      R(1.9, bC),
    ], { base: bC }),
    dash: clip([ // crouched, then the length of the floor in one thrust, both points first
      { t: 0.3, e: 'out', hipY: -0.34, hipZ: -0.16, spPitch: 22, hipYaw: 0, spYaw: 0, hdYaw: 0, hdPitch: -10, rAz: 70, rEl: -10, rR: 0.6, bAz: 10, bEl: 0, lAz: 70, lEl: -10, lR: 0.6, sAz: 10, sEl: 0, fLz: 0.36, fRz: -0.4 },
      { t: 0.54, e: 'io', hipY: -0.38 },
      { t: 0.62, e: 'snap', hipY: -0.24, hipZ: 0.34, spPitch: 26, rAz: 4, rEl: -2, rR: 1.0, bAz: 2, bEl: -4, lAz: 4, lEl: -2, lR: 1.0, sAz: 2, sEl: -4, fLz: 0.62, fRz: -0.5 },
      { t: 0.86, e: 'lin' },
      { t: 1.1, e: 'out', hipZ: 0.1, spPitch: 12 },
      R(1.55, bC),
    ], { base: bC }),
    disc: clip([ // drawn back behind the left shoulder, flung; the hand up again to catch it
      { t: 0.22, e: 'out', hipYaw: 20, spYaw: 34, hdYaw: -30, hipY: -0.14, lAz: 150, lEl: 24, lR: 0.82, sAz: 160, sEl: 30, rAz: 40, rEl: -40, rR: 0.8, bAz: 30, bEl: 0, fLz: 0.12, fRz: -0.26 },
      { t: 0.55, e: 'io', spYaw: 40, lAz: 158 },
      { t: 0.66, e: 'snap', hipYaw: -12, spYaw: -30, hdYaw: 20, lAz: 4, lEl: 6, lR: 1.0, sAz: 0, sEl: 6, hipZ: 0.12, fLz: 0.38 },
      { t: 0.95, e: 'lin' },
      { t: 1.25, e: 'io', hipYaw: -8, spYaw: -10, hdYaw: 14, lAz: 30, lEl: 12, lR: 0.86, sAz: 20, sEl: 50, hipZ: 0 },
      { t: 2.2, e: 'lin' },
      R(2.7, bC),
    ], { base: bC }),
    whirl: clip([ // both blades out, and he goes round twice through the place you stood
      { t: 0.4, e: 'out', hipY: -0.3, spPitch: 18, hipYaw: 30, spYaw: 40, hdYaw: -30, rAz: -30, rEl: -20, rR: 0.6, bAz: -60, bEl: -10, lAz: -20, lEl: -20, lR: 0.6, sAz: 160, sEl: 0, fLz: 0.3, fRz: -0.3 },
      { t: 0.66, e: 'io', spYaw: 46 },
      { t: 0.74, e: 'snap', hipY: -0.16, spPitch: 4, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 92, rEl: -4, rR: 1.0, bAz: 96, bEl: -8, lAz: 92, lEl: -4, lR: 1.0, sAz: 96, sEl: -8, fLx: 0.3, fRx: -0.3, fLz: 0.1, fRz: -0.1 },
      { t: 1.62, e: 'lin', hipY: -0.2 },
      { t: 1.95, e: 'out', rAz: 60, rEl: -30, rR: 0.8, lAz: 60, lEl: -30, lR: 0.8 },
      R(2.3, bC),
    ], { base: bC }),
  });
  const seat = { hipY: -0.56, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 6, hdPitch: 18, fLz: 0.3, fRz: 0.3, fLx: 0.36, fRx: -0.36, rAz: 36, rEl: -46, rR: 0.76, bAz: 84, bEl: -14, lAz: 30, lEl: -50, lR: 0.7 };
  EC.munda = Object.assign(big(bM), {
    sit: P(Object.assign({}, bM, seat)), // seated on the stone, the club across his knees
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, seat), { t: 0.9, e: 'io', hdPitch: -6 },
      { t: 2.0, e: 'io', hipY: -0.14, spPitch: -6, fLz: 0.14, fRz: -0.12, fLx: 0.26, fRx: -0.26, rAz: 60, rEl: -20, bAz: 120, bEl: 40 },
      { t: 2.5, e: 'out', spPitch: -20, hdPitch: -30, rAz: 30, rEl: 110, rR: 0.9, bAz: 10, bEl: 140, lAz: 100, lEl: 20, lR: 0.9 },
      { t: 3.3, e: 'lin' }, R(3.9, bM),
    ], { base: bM }),
    smash: clip([
      { t: 0.55, e: 'out', spPitch: -20, hipY: -0.05, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 108, rR: 0.86, bAz: 8, bEl: 152, lAz: 10, lEl: 98, lR: 0.82 },
      { t: 0.96, e: 'io', spPitch: -26, rEl: 116, bEl: 164, lEl: 106 },
      { t: 1.04, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
      { t: 1.13, e: 'lin', spPitch: 42, hipY: -0.38, hipZ: 0.26, rAz: -16, rEl: -42, bAz: 0, bEl: -22, lAz: 5, lEl: -32, lR: 0.9, fLz: 0.45 },
      { t: 1.7, e: 'out', rEl: -26, bEl: -30 },
      R(2.3, bM),
    ], { base: bM }),
    sweep: clip([
      { t: 0.42, e: 'out', hipYaw: -32, spYaw: -48, hdYaw: 72, hipY: -0.16, rAz: 118, rEl: 10, rR: 0.86, bAz: 168, bEl: 14, lAz: -18, lEl: -2, lR: 0.62 },
      { t: 0.82, e: 'io', spYaw: -56, rAz: 126 },
      { t: 0.92, e: 'in', hipYaw: 0, spYaw: 10, spPitch: 24, hdYaw: -10, hipY: -0.4, rAz: 12, rEl: -36, rR: 1, bAz: 8, bEl: -7, hipZ: 0.22, fLz: 0.42 },
      { t: 1.04, e: 'lin', hipYaw: 16, spYaw: 56, hdYaw: -60, rAz: -66, rEl: -32, bAz: -116, bEl: -12 },
      { t: 1.45, e: 'out', rAz: -80, bAz: -150 },
      R(2.1, bM),
    ], { base: bM }),
    quake: clip([ // the club straight up in both hands, up on his toes, and down into the stone
      { t: 0.75, e: 'out', spPitch: -24, hdPitch: -20, hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.04, rAz: 8, rEl: 128, rR: 0.95, bAz: 4, bEl: 100, lAz: 8, lEl: 124, lR: 0.92, fLx: 0.32, fRx: -0.32 },
      { t: 1.52, e: 'io', bodyY: 0.2, spPitch: -30, rEl: 134, lEl: 130 },
      { t: 1.64, e: 'in', bodyY: 0, hipY: -0.36, spPitch: 40, rAz: 4, rEl: -40, rR: 1, bAz: 0, bEl: -86, lAz: 4, lEl: -42, lR: 1, hipZ: 0.18 },
      { t: 1.72, e: 'lin', hipY: -0.42, spPitch: 46 },
      { t: 2.45, e: 'out' },
      R(3.05, bM),
    ], { base: bM }),
    stomp: clip([
      { t: 0.32, e: 'out', hipY: -0.05, spPitch: -8, fRy: 0.55, fRz: 0.16, hipRoll: -6, rAz: 70, rEl: -10, rR: 0.6, lAz: 70, lEl: -20, lR: 0.8 },
      { t: 0.5, e: 'io', fRy: 0.6 },
      { t: 0.58, e: 'in', hipY: -0.22, spPitch: 16, fRy: 0, fRz: 0.26, hipRoll: 4 },
      { t: 0.85, e: 'lin' },
      R(1.25, bM),
    ], { base: bM }),
    leap: clip([
      { t: 0.38, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 60, rEl: -40, rR: 0.8, bAz: 120, bEl: -10, lAz: 50, lEl: -50, lR: 0.8 },
      { t: 0.58, e: 'io', hipY: -0.48 },
      { t: 0.9, e: 'out', bodyY: 1.7, hipY: -0.12, spPitch: -14, rAz: 20, rEl: 110, rR: 0.9, bAz: 6, bEl: 152, lAz: 20, lEl: 102, lR: 0.85, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 },
      { t: 1.2, e: 'in', bodyY: 0, hipY: -0.4, spPitch: 36, rAz: 5, rEl: -22, rR: 1, bAz: 0, bEl: -26, lAz: 5, lEl: -26, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.4, fRz: -0.2 },
      { t: 1.75, e: 'lin' },
      R(2.4, bM),
    ], { base: bM }),
  });
}

// ---------------- numbers ----------------
// They arrive at a level-15 player: 268 health, damage x1.7. Caṇḍa's cuts take about a seventh each and come in twos
// and threes; Muṇḍa's blows a quarter; the quake, the one he raises the club over his head for (the stone glows in a
// ring where it will break), a little over a quarter. Between them
// they carry about 2100 health: less than one boss of this level would, because there are two of them to watch.
EDEF.munda = {
  rig: 'munda', name: 'Caṇḍa and Muṇḍa', hp: 1100, speed: 2.7, walk: 1.3, turn: 3.1, radius: 1.25, aggro: 99, poise: 260, tejas: 3600,
  circle: [4.8, 6.6], hitR: 0.42, heavy: true, boss: true, trail: 0xffa860, voice: [40, true],
  attacks: [
    { id: 'smash', dur: 2.3, act: [[1.0, 1.14]], dmg: 76, stam: 60, range: 5.4, track: 0.92, lunge: [[0.98, 1.12, 1.3]], aoe: { t: 1.14, r: 2.6, dmg: 38, stam: 50, at: 'tip', kb: 6 }, cd: [1.2, 1.9], w: 2, kb: 7, heavyHit: true },
    { id: 'sweep', dur: 2.1, act: [[0.88, 1.08]], dmg: 64, stam: 52, range: 5.2, track: 0.8, lunge: [[0.84, 1.04, 1.2]], cd: [1.1, 1.8], w: 2, kb: 8 },
    { id: 'quake', dur: 3.05, act: [], range: 5.0, track: 1.1, aoe: { t: 1.7, r: 5.0, dmg: 75, stam: 90, at: 'self', kb: 9, heavyHit: true }, cd: [1.4, 2.0], w: 1.3, ring: 0.6 },
    { id: 'stomp', dur: 1.25, act: [], range: 3.0, track: 0.1, aoe: { t: 0.6, r: 3.3, dmg: 30, stam: 40, at: 'self', kb: 9 }, cd: [0.9, 1.4], w: 0, close: true },
    { id: 'leap', dur: 2.4, act: [], range: 18, min: 6.5, track: 0.55, leap: [0.6, 1.2], air: [0.62, 1.15], aoe: { t: 1.2, r: 4.4, dmg: 80, stam: 80, at: 'self', kb: 8, heavyHit: true }, cd: [1.1, 1.7], w: 3, phase: 2 },
  ],
};
EDEF.canda = {
  rig: 'canda', name: 'Caṇḍa', hp: 980, speed: 5.0, walk: 2.3, turn: 6.5, radius: 0.62, aggro: 99, poise: 220, tejas: 900,
  circle: [3.0, 4.6], hitR: 0.2, heavy: true, trail: 0xffe2a8, voice: [92, true],
  attacks: [
    { id: 'twin', dur: 1.35, act: [[0.5, 0.62], [0.76, 0.88]], hands: ['R', 'L'], dmg: 37, stam: 34, range: 3.4, track: 0.46, track2: [0.62, 0.74], lunge: [[0.46, 0.6, 1.2], [0.72, 0.86, 1.0]], cd: [0.9, 1.5], w: 2.2, kb: 4 },
    { id: 'flurry', dur: 1.9, act: [[0.42, 0.52], [0.7, 0.8], [1.0, 1.14]], hands: ['R', 'L', 'R'], dmg: 32, stam: 28, range: 3.2, track: 0.38, track2: [0.52, 0.66], track3: [0.8, 0.96], lunge: [[0.38, 0.5, 0.9], [0.66, 0.78, 0.9], [0.96, 1.1, 1.2]], cd: [1.0, 1.6], w: 1.8, kb: 4 },
    { id: 'dash', dur: 1.55, act: [[0.6, 0.84]], hands: ['B'], dmg: 45, stam: 46, range: 9.5, min: 4.2, track: 0.5, lunge: [[0.56, 0.82, 6.5]], cd: [0.9, 1.5], w: 2.4, kb: 6 },
    { id: 'disc', dur: 2.7, act: [[1.0, 1.1]], thrown: true, release: 0.62, dmg: 44, stam: 40, range: 22, min: 6, track: 0.6, cd: [1.0, 1.6], w: 2.6, kb: 4 },
    { id: 'whirl', dur: 2.3, act: [[0.72, 1.17], [1.17, 1.62]], hands: ['B', 'B'], dmg: 36, stam: 40, range: 6.5, track: 0.7, spin: [0.72, 1.62, Math.PI * 4], whirl: [0.72, 1.62, 4.5], cd: [1.0, 1.6], w: 2.6, kb: 5, phase: 2 },
  ],
};

// ---------------- the pair ----------------
// What both bodies share: who presses, when the other may strike, and taking up the other's rage.
const NEAR = { canda: [3.0, 4.6], munda: [4.8, 6.6] }, FAR = { canda: [5.6, 7.6], munda: [7.4, 9.4] };
const RAGE = { canda: { ts: 1.08, line: `Caṇḍa stands alone, and his blades go faster than the eye.`, name: 'ಚಂಡ  ·  Caṇḍa, alone' }, munda: { ts: 1.15, line: `Muṇḍa stands alone, and the platform shakes under his rage.`, name: 'ಮುಂಡ  ·  Muṇḍa, alone' } };
const Pair = (Base) => class extends Base {
  get pair() { return (this.w._pair8 ||= { turn: null, n: 0, quota: 2, since: 0 }); }
  findMate() { return (this.mate ||= this.w.enemies.find((e) => e !== this && (e.kind === 'canda' || e.kind === 'munda')) || null); }
  resetPair() {
    this.raged = false; this.fallen = false; this.ts = 1; this.dmgK = 1; this.atkEnd = -9; this.phase = 1; this.dmgTaken = 1;
    if (this.def !== EDEF[this.kind]) this.def.circle = NEAR[this.kind];
    if (this.w._pair8) Object.assign(this.w._pair8, { turn: null, n: 0, quota: 2, since: 0 });
  }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    const stomp = this.def.attacks.find((A) => A.close);
    if (stomp && (dist < 2.9 || (behind && dist < 3.8)) && this.lastId !== stomp.id && Math.random() < 0.7) return stomp;
    return Enemy.prototype.pick.call(this, dist);
  }
  // before the stock update: hold back while the other swings, and while it is not your turn
  pairTick(dt) {
    const m = this.findMate(), w = this.w, p = w.player;
    if (!this.awake || this.dead) return;
    if (!m || m.dead || !m.awake || this.raged) { this.def.circle = NEAR[this.kind]; return; }
    const P = this.pair;
    if (!P.turn || P.turn.dead) { P.turn = this.kind === 'canda' ? this : m; P.n = 0; P.quota = 2; P.since = 0; }
    const mine = P.turn === this, dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (mine) { P.since += dt; if (P.since > 7 && this.state !== 'attack') this.passTurn(); } // could not reach you: the other goes
    if (m.state === 'attack' || w.time - m.atkEnd < 0.5) this.cd = Math.max(this.cd, 0.3); // never both at once, and a breath between
    else if (!mine && dist > this.radius + 2.6) { // the one who waits strikes only if you come to him; Caṇḍa, waiting, may throw from afar,
      const disc = this.def.attacks.find((A) => A.thrown), md = Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z); // but not while Muṇḍa is on you
      if (disc && this.state === 'fight' && dist > 7 && dist < 20 && md > 7 && w.time - m.atkEnd > 1.5 && this.cd < 0.5 && (this.next === disc || Math.random() < dt * 0.25)) { this.next = disc; this.pickT = 1.1; this.cd = Math.min(this.cd, 0); }
      else this.cd = Math.max(this.cd, 0.45);
    }
    this.def.circle = mine ? NEAR[this.kind] : FAR[this.kind];
    if (this.next && this.next.min && dist < this.next.min) this.next = null;
  }
  passTurn() { const P = this.pair, m = this.findMate(); P.turn = m; P.n = 0; P.since = 0; P.quota = m && m.kind === 'canda' ? 2 : 1 + (Math.random() < 0.5 ? 1 : 0); }
  attackEnded() {
    this.atkEnd = this.w.time;
    const P = this.pair; if (P.turn === this) { P.n++; P.since = 0; if (P.n >= P.quota) this.passTurn(); }
  }
  // the other has fallen: his rage comes to this one
  rage() {
    if (this.dead || this.raged) return;
    const w = this.w, R8 = RAGE[this.kind];
    this.raged = true; this.phase = 2; this.dmgK = 1; this.def.circle = NEAR[this.kind]; // the rage is speed and the new move, not weight
    this.release(); this.airborne = false; this.stunned = false;
    this.setState('roar', 0.15); this.dmgTaken = 0.35; this.evRoar = false;
    w.onBossPhase(2);
    w.bossBar(this.barOwner().barFrac(), R8.name);
    w.after(3.8, () => { if (!this.dead) w.hud.hint(R8.line, 4.5); }); // after the level's own line for the moment
  }
  barOwner() { return this.def.boss ? this : this.findMate(); }
  updateExtra(dt, dist, toP) {
    super.updateExtra(dt, dist, toP);
    if (this.raged && this.state === 'fight') this.ts = RAGE[this.kind].ts;
    if (this.state === 'rise' && this.t > 1.0 && this.t < 2.8) this.yaw = turnToward(this.yaw, toP, 2.4 * dt);
  }
};

// Muṇḍa: the body the level ends on.
export class Munda extends Pair(Boss) {
  constructor(world, kind, spawn) { super(world, kind, spawn); this.def = Object.assign({}, EDEF[kind]); this.resetPair(); }
  makeRig() { return new MundaRig(); }
  reset() { super.reset(); this.resetPair(); }
  wake() {
    if (this.awake) return;
    super.wake(); const m = this.findMate();
    if (m) this.w.after(0.5, () => { if (!m.dead && this.awake) m.wake(); });
    this.w.after(0.1, () => this.w.bossBar(this.barFrac()));
  }
  barFrac() { const c = this.findMate(); return (Math.max(0, this.hp) + (c ? Math.max(0, c.hp) : 0)) / (this.def.hp + (c ? c.def.hp : 0)); }
  takeHit(h) { return Enemy.prototype.takeHit.call(this, h); } // no stock second phase: his changes when Caṇḍa falls
  die(dir) {
    const m = this.findMate();
    if (m && !m.dead && m.awake) { // he falls, but the fight is not over
      this.dead = true; this.fallen = true; this.release(); this.airborne = false;
      this.setState('dead', 0.08); this.knock.addScaledVector(dir, 2.5);
      this.w.audio.enemyDie(this.kind, this.def.voice); this.rig.setEyeGlow(0.25);
      if (this.w.lock === this) this.w.lock = m;
      this.w.fx.motes(this.pos, 20, this.w.player.pos);
      m.rage();
      return;
    }
    super.die(dir);
  }
  update(dt) {
    const was = this.state;
    this.pairTick(dt);
    super.update(dt);
    if (was === 'attack' && this.state !== 'attack') this.attackEnded();
  }
  aura(dt) { // the club burns once he is alone
    const w = this.w, rig = this.rig, hot = this.raged && !this.dead;
    if (hot) {
      for (let i = 0; i < 2; i++) { _a.lerpVectors(rig.wBase, rig.wTip, 0.5 + Math.random() * 0.5); w.fx.fire(_a, 0.6, dt, 50); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff5a1a, intensity: 40, dist: 20, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.lerpVectors(rig.wBase, rig.wTip, 0.8);
    } else if (this.bladeLight) this.bladeLight.on = false;
    if (this.awake && !this.dead && this.state === 'attack' && this.cur.aoe && Math.random() < dt * 14) w.fx.dust(this.pos, 1, 1.4, 0.3); // dust shaken off the stone as he gathers
    const A = this.cur;
    if (this.state === 'attack' && A && A.ring && this.t > A.ring && this.t < A.aoe.t && !this.dead) { // the quake: the stone glows in a ring where it will break
      const k = (this.t - A.ring) / (A.aoe.t - A.ring), y = w.level.height(this.pos.x, this.pos.z) + 0.08;
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, rr = A.aoe.r * (0.96 + Math.random() * 0.06); w.fx.add.spawn({ x: this.pos.x + Math.cos(a) * rr, y, z: this.pos.z + Math.sin(a) * rr, vy: 0.3 + Math.random() * 0.6 * k, life: 0.35, s0: 0.14 + 0.12 * k, s1: 0.03, r: 1.6, g: 0.6 + 0.3 * k, b: 0.15, a: 0.85 }); }
    }
  }
}

// Caṇḍa: placed in the arena kneeling, rises when Muṇḍa does.
export class Canda extends Pair(Boss) {
  constructor(world, kind, spawn) {
    super(world, kind, spawn);
    this.def = Object.assign({}, EDEF[kind]); this.dmgK = 1;
    this.disc = discMesh(this.rig.M, this.rig.scale); this.disc.visible = false; world.scene.add(this.disc);
    this.trail2 = new Trail(world.scene, 0xffe2a8);
    this.reset();
  }
  makeRig() { return new CandaRig(); }
  reset() {
    super.reset(); this.resetPair();
    if (this.def.boss) this.def.boss = false;
    this.flight = null; this.held = false; this.hop = 0; this.hopAt = 0;
    if (this.disc) this.disc.visible = false;
    if (this.rig.lBlade) { this.rig.lBlade.visible = true; this.rig.backDisc.visible = true; }
    if (this.trail2) this.trail2.clear();
    if (this.w.bossDead) { this.dead = true; this.gone = true; this.rig.root.visible = false; } // after the fight he does not come back
  }
  wake() { if (this.awake || this.w.bossDead) return; super.wake(); }
  takeHit(h) {
    const r = Enemy.prototype.takeHit.call(this, h);
    const m = this.findMate(); if (m && this.awake) this.w.bossBar(m.barFrac());
    // he does not stand and take a second cut: often he springs back out of reach
    if (r === 'hit' && this.state === 'fight' && !this.hop && this.w.time > (this.hopAt || 0) && Math.random() < 0.4) {
      this.hop = 0.32; this.hopAt = this.w.time + 2.2; this.hopDir = Math.atan2(h.dir.x, h.dir.z) + (Math.random() - 0.5) * 0.8;
      this.w.fx.dust(this.pos, 4, 0.9, 0.3); this.w.audio.roll();
    }
    return r;
  }
  onPoiseBreak(h) { super.onPoiseBreak(h); if (this.state === 'stun') this.stunDur = 1.7; } // he is up again quickly
  die(dir) {
    super.die(dir);
    this.def.boss = true; // only so that he falls slowly, as a general does (the level has already counted him)
    this._endFlight(); this.trail2.clear();
    const m = this.findMate();
    if (m && m.fallen && !this.w.bossDead) this.w.onEnemyDeath(m); // both down: this is the end
    else if (m && !m.dead) m.rage();
  }
  pick(dist) {
    const A = super.pick(dist);
    if (A.id === 'disc' && this.flight) return this.def.attacks[0];
    return A;
  }
  startAttack(A, dist) {
    if (A.thrown) { // the disc: where it will be and when is worked out now, so a watcher can read it
      const T1 = 0.24 + dist / 30, tOut = A.release + T1, back = (dist + 2) / 20;
      A = Object.assign({}, A, { act: [[tOut - 0.07, tOut + 0.05], [tOut + 0.25, tOut + 0.37]], dur: tOut + 0.16 + back + 0.5, T1, tOut, back });
    }
    if (A.whirl) this.whirlDir = yawOf(this.w.player.pos.x - this.pos.x, this.w.player.pos.z - this.pos.z);
    super.startAttack(A, dist);
  }
  update(dt) {
    if (this.gone) return;
    const was = this.state;
    this.pairTick(dt);
    super.update(dt);
    if (was === 'attack' && this.state !== 'attack') { this.attackEnded(); this._endFlight(); }
    if (this.dead || !this.active) { if (this.disc.visible && !this.flight) this.disc.visible = false; this.trail2.update(dt); return; }
    if (this.hop > 0) { // the spring back
      if (this.state !== 'fight') this.hop = 0;
      else { const k = Math.min(dt, this.hop); this.hop -= dt; this.pos.x += Math.sin(this.hopDir) * 9 * k; this.pos.z += Math.cos(this.hopDir) * 9 * k; this.w.level.resolve(this.pos, this.radius); this.rig.root.position.x = this.pos.x; this.rig.root.position.z = this.pos.z; }
      if (this.hop <= 0) this.hop = 0;
    }
    // the whirl carries him through the place you stood
    if (this.state === 'attack' && this.cur.whirl) {
      const [w0, w1, sp] = this.cur.whirl, t = this.t;
      if (t >= w0 && t <= w1) {
        const p = this.w.player; this.whirlDir = turnToward(this.whirlDir, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 0.7 * dt);
        this.pos.x += Math.sin(this.whirlDir) * sp * this.ts * dt; this.pos.z += Math.cos(this.whirlDir) * sp * this.ts * dt;
        this.w.level.resolve(this.pos, this.radius);
        if (Math.random() < dt * 30) this.w.fx.dust(this.pos, 1, 0.8, 0.3);
      }
    }
    // he never leaves the platform
    const AR = ARENA8, ax = this.pos.x - AR.x, az = this.pos.z - AR.z, ad = Math.hypot(ax, az), mr = AR.r - this.radius - 0.2;
    if (this.awake && ad > mr) { this.pos.x = AR.x + ax / ad * mr; this.pos.z = AR.z + az / ad * mr; this.rig.root.position.x = this.pos.x; this.rig.root.position.z = this.pos.z; }
    this._discTick(dt);
    this.trail2.update(dt);
  }
  _hits(dist, dy) {
    const A = this.cur;
    if (A.thrown) { this.hadPrev = false; return; }
    super._hits(dist, dy);
    let left = false;
    A.act.forEach((a, i) => { const h = A.hands ? A.hands[i] : 'R'; if (h !== 'R' && this.t >= a[0] - 0.06 && this.t <= a[1] + 0.08) left = true; });
    if (left) this.trail2.push(this.rig.lBase, this.rig.lTip);
  }
  // ---- the disc ----
  _endFlight() { this.flight = null; this.held = false; if (this.disc) this.disc.visible = false; if (this.rig.lBlade) { this.rig.lBlade.visible = true; this.rig.backDisc.visible = true; } }
  _discTick(dt) {
    const A = this.cur, rig = this.rig, w = this.w, p = w.player, d = this.disc;
    if (this.state !== 'attack' || !A || !A.thrown) return;
    const t = this.t;
    if (!this.flight && !this.held && t >= 0.12 && t < A.release) { this.held = true; rig.lBlade.visible = false; rig.backDisc.visible = false; d.visible = true; }
    if (this.held && !this.flight && t < A.release) { d.position.copy(rig.handL); d.quaternion.copy(rig.armL.hand.getWorldQuaternion(_q)); }
    if (!this.flight && t >= A.release && t < A.tOut) { // let go: at where you will be
      const from = rig.handL.clone(), lead = Math.min(0.35, A.T1 * 0.5), to = new V3(p.pos.x + p.vel.x * lead, p.pos.y + 1.05, p.pos.z + p.vel.z * lead);
      const dir = new V3(to.x - from.x, 0, to.z - from.z); if (dir.lengthSq() < 1e-4) dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); dir.normalize();
      this.flight = { from, to, far: to.clone().addScaledVector(dir, 2.0), dir, t0: A.release, prev: from.clone(), hit: [false, false], spin: 0 };
      this.held = false; d.visible = true; w.audio.whoosh(1.6, true);
    }
    const F = this.flight; if (!F) return;
    const tA = A.release + A.T1, tB = tA + 0.16, tC = tB + A.back;
    if (t < tA) d.position.lerpVectors(F.from, F.to, sat((t - F.t0) / A.T1));
    else if (t < tB) d.position.lerpVectors(F.to, F.far, smooth(sat((t - tA) / 0.16)) * 0.5 + sat((t - tA) / 0.16) * 0.5);
    else if (t < tC) { // back to his hand, bowed a little to one side
      const u = sat((t - tB) / A.back), e = u * u * (3 - 2 * u);
      d.position.lerpVectors(F.far, rig.handL, e); d.position.x += F.dir.z * Math.sin(u * Math.PI) * 1.1; d.position.z -= F.dir.x * Math.sin(u * Math.PI) * 1.1;
    } else { d.position.copy(rig.handL); F.caught = true; }
    // spin, glint, whistle
    F.spin += dt * 30; d.rotation.set(Math.PI / 2 + 0.25, 0, F.spin);
    if (!F.caught) {
      if (Math.random() < dt * 70) w.fx.add.spawn({ x: d.position.x, y: d.position.y, z: d.position.z, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, life: 0.22, s0: 0.42, s1: 0.05, r: 1.7, g: 1.25, b: 0.55, a: 0.8 });
      const pass = t < tB ? 0 : 1;
      if (!F.hit[pass] && !p.dead) {
        _p0.copy(p.pos); _p0.y += 0.15; _p1.copy(p.pos); _p1.y += p.state === 'roll' ? 0.9 : p.height;
        if (segSegDist(F.prev, d.position, _p0, _p1, _h) < p.radius + 0.34) {
          _d.subVectors(d.position, F.prev); _d.y = 0; if (_d.lengthSq() < 1e-6) _d.copy(F.dir); _d.normalize();
          const res = p.takeHit({ dmg: A.dmg * this.dmgK, stam: A.stam, dir: _d, kb: A.kb, from: this });
          if (res !== 'dodged') F.hit[pass] = true;
          if (res === 'hit' || res === 'dead') w.onPlayerHit(this, A);
        }
      }
    }
    F.prev.copy(d.position);
    if (F.caught && t > tC + 0.25) { this.flight = null; this.held = false; d.visible = false; rig.lBlade.visible = true; rig.backDisc.visible = true; }
  }
  aura(dt) { // once he is alone the blades shed sparks
    const w = this.w, rig = this.rig;
    if (this.raged && !this.dead && Math.random() < dt * 40) {
      _a.lerpVectors(rig.wBase, rig.wTip, Math.random()); w.fx.sparks(_a, _b.set(0, 0.5, 0), 1, 2, [1.8, 1.4, 0.8]);
      _a.lerpVectors(rig.lBase, rig.lTip, Math.random()); w.fx.sparks(_a, _b.set(0, 0.5, 0), 1, 2, [1.8, 1.4, 0.8]);
    }
  }
}

BOSSES.munda = Munda;
KLASS.canda = Canda;
