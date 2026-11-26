// Kamhāsura, the Mute: a tall ascetic asura with an iron-shod staff, struck dumb before he could ask his boon.
// He makes no sound at all: no growl, no roar when he rises, no cry when he falls, and his staff cuts the air in
// silence. In exchange his body tells you everything: lines of ash on his brow, chest, arms and thighs burn bright
// just before a blow, and the lines that burn say which blow (arms: the staff; brow and chest: the great smash;
// thighs: a stamp or a vault). In the second half the cloud comes over the crown and he steps in and out of it.
// Also here: the piśāca that lies flat in the long grass of the ridge until you are on it.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { Rig, KINDS, mergeJointMeshes, ball, at, std } from '../rig.js';
import { EB, EC, R, P, stag, clip } from '../anims.js';
import { lerp, sat, smooth, damp, angDiff, turnToward, yawOf } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------- the body ----------------
KINDS.kamha = {
  scale: 2.25, limb: 0.95, torso: 0.96, shoulder: 1.12, arm: 1.1, leg: 1.06, hunch: 3,
  skin: 0x30333c, cloth: 0x6a2c16, cloth2: 0x8a7e6a, gold: 0x5a4c34, steel: 0x4a4644, hair: 0x15110e, eye: 0xe6eeff,
  weapon: 'none', shield: null, head: 'jata',
};

// an arc of ash round a limb or the torso: an ellipse (rx across, rz front-back) at height y, centred on the direction `at` (0 = front)
function ashArc(parent, mat, y, rx, rz, arc, atA = 0, cx = 0, cz = 0, thick = 0.011) {
  const g = new THREE.TorusGeometry(1, thick, 3, 14, arc); g.rotateZ(Math.PI / 2 - arc / 2 + atA); g.rotateX(Math.PI / 2);
  g.scale(rx, 1, rz);
  const m = new THREE.Mesh(g, mat); m.position.set(cx, y, cz); m.castShadow = false; parent.add(m); return m;
}

class KamhaRig extends Rig {
  constructor() {
    super('kamha');
    const M = this.M;
    // the stock weapon is nothing: give him his staff, ironwood bound and capped in iron
    this.armR.hand.remove(this.weapon);
    const staff = this.weapon = new THREE.Group(), wood = std(0x2c2119, { roughness: 0.9 }), iron = M.steel;
    const piece = (geo, mat, z) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = Math.PI / 2; m.position.z = z; m.castShadow = true; staff.add(m); return m; };
    piece(new THREE.CylinderGeometry(0.03, 0.034, 2.56, 8), wood, 0.66);
    piece(new THREE.CylinderGeometry(0.046, 0.04, 0.2, 8), iron, 1.85); piece(new THREE.CylinderGeometry(0.04, 0.046, 0.16, 8), iron, -0.56);
    for (const z of [1.62, 1.5, 1.1, 0.24, -0.3]) piece(new THREE.CylinderGeometry(0.039, 0.039, 0.035, 8), iron, z);
    const rag = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.34), M.cloth); rag.position.set(0, -0.15, 1.42); rag.castShadow = true; staff.add(rag); // a strip of his cloth tied below the head
    this.armR.hand.add(staff); this.wLen = 1.95; this.wBaseOff = 0.25;
    this.wShaftBaseOff = -0.64;

    // the ash: three materials, so each set of lines can burn on its own
    const mk = () => new THREE.MeshBasicMaterial({ color: 0xbcbab2, fog: false });
    const A = this.ash = { arms: mk(), core: mk(), legs: mk() };
    this.ashK = { arms: 0.5, core: 0.5, legs: 0.5 };
    if (this.eyeMat) this.eyeMat.fog = false; // in the cloud, his eyes and his ash are what you see
    const L = KINDS.kamha.limb, Tk = KINDS.kamha.torso, SH = KINDS.kamha.shoulder;
    for (let i = 0; i < 3; i++) ashArc(this.head, A.core, 0.152 + i * 0.016, 0.094, 0.108, 1.7, 0, 0, 0.012, 0.0055);          // the brow
    for (let i = 0; i < 3; i++) ashArc(this.chest, A.core, 0.07 + i * 0.045, 0.172 * Tk * SH * 1.06, 0.13 * Tk * 1.08, 2.3, 0, 0, 0.0, 0.012); // the chest
    for (const side of [-1, 1]) {
      const arm = side < 0 ? this.armR : this.armL, leg = side < 0 ? this.legR : this.legL, out = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      for (let i = 0; i < 3; i++) ashArc(arm.up, A.arms, -0.1 - i * 0.04, 0.066 * L + 0.006, 0.066 * L + 0.006, 2.6, out, 0, 0, 0.009);
      for (let i = 0; i < 3; i++) ashArc(arm.fo, A.arms, -0.08 - i * 0.035, 0.05 * L + 0.006, 0.05 * L + 0.006, 2.6, out, 0, 0, 0.008);
      for (let i = 0; i < 3; i++) ashArc(leg.th, A.legs, -0.3 - i * 0.045, 0.078 * L + 0.008, 0.078 * L + 0.008, 2.4, 0, 0, 0.008, 0.009);
    }
    // a string of rudraksha down the chest, and a band of it round each arm
    const bead = std(0x3e2418, { roughness: 0.7 }), bg = new THREE.IcosahedronGeometry(0.019, 0);
    for (let i = 0; i <= 18; i++) { const a = (i / 18 - 0.5) * Math.PI * 0.94, m = new THREE.Mesh(bg, bead); m.position.set(Math.sin(a) * 0.15, 0.3 - Math.cos(a) * 0.2, 0.06 + Math.cos(a) * 0.085); this.chest.add(m); }
    for (const arm of [this.armR, this.armL]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.072 * L, 0.013, 5, 14), bead); t.rotation.x = Math.PI / 2; t.position.y = -0.045; arm.up.add(t); }
    mergeJointMeshes(this.body);
    // everything that fades when he steps into the cloud (the ash and the eyes do not)
    this.fadeMats = [...this.mats, wood, bead]; this._vis = 1; this._cast = true;
  }
  _buildHead(K, M, head) {
    if (K.head !== 'jata') return super._buildHead(K, M, head);
    const add = (m) => { m.castShadow = true; head.add(m); return m; };
    const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.124, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), M.hair)); cap.position.set(0, 0.13, -0.018); cap.rotation.x = -0.34;
    for (let i = 0; i < 4; i++) add(at(new THREE.Mesh(new THREE.TorusGeometry(0.075 - i * 0.011, 0.03 - i * 0.004, 6, 12), M.hair), 0, 0.255 + i * 0.048, -0.045 - i * 0.006, Math.PI / 2)); // the matted coil of his hair
    add(at(ball(0.036, M.hair, 1), 0, 0.43, -0.07));
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.4, l = add(new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.36, 4), M.hair)); l.position.set(Math.sin(a) * 0.1, 0.02, -0.065 - Math.cos(a) * 0.045); l.rotation.set(Math.PI + 0.22, 0, -Math.sin(a) * 0.3); } // locks down his back
    const band = add(new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.096, 0.05, 16, 1, true, -Math.PI * 0.6, Math.PI * 1.2), M.cloth2)); // the cloth bound over his mouth
    band.position.set(0, 0.07, 0.006); band.scale.set(1.0, 1, 1.24);
    const knot = add(new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 4), M.cloth2)); knot.position.set(0, 0.06, -0.12); knot.rotation.x = Math.PI + 0.4;
  }
  setVis(v) { // fade the body (not the ash, not the eyes) into the cloud
    if (Math.abs(v - this._vis) < 0.004) return;
    const was = this._vis < 0.999; this._vis = v; const tr = v < 0.999;
    for (const m of this.fadeMats) { m.opacity = v; m.depthWrite = v > 0.5; if (tr !== was) { m.transparent = tr; m.needsUpdate = true; } }
    const cast = v > 0.6; if (cast !== this._cast) { this._cast = cast; this.root.traverse((o) => { if (o.isMesh && !this.isAsh(o)) o.castShadow = cast; }); }
  }
  isAsh(o) { const A = this.ash; return o.material === A.arms || o.material === A.core || o.material === A.legs || o.material === this.eyeMat; }
  setAsh(k) { // k: { arms, core, legs }, 0.5 resting, up to ~4 at the height of a tell
    for (const key in this.ash) {
      const v = k[key], warm = sat((v - 0.6) / 2.4), m = this.ash[key];
      m.color.setRGB(v * lerp(0.74, 1.0, warm), v * lerp(0.74, 0.9, warm), v * lerp(0.7, 0.66, warm));
    }
  }
}

// ---------------- how he moves ----------------
const b = EB.kamha = P({ hipYaw: -16, spYaw: -8, hdYaw: 20, hipY: -0.08, spPitch: 2, hdPitch: 6, fLx: 0.22, fRx: -0.22, fLz: 0.16, fRz: -0.14, rAz: 48, rEl: -40, rR: 0.8, bAz: 8, bEl: 60, lAz: 24, lEl: -52, lR: 0.84, sAz: 60 });
{
  const base = { base: b };
  const SIT = { hipY: -0.58, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 4, hdPitch: 16, fLx: 0.13, fRx: -0.13, fLz: -0.14, fRz: -0.14, fLy: 0, fRy: 0, rAz: 34, rEl: -24, rR: 0.6, bAz: 0, bEl: 88, lAz: 18, lEl: -64, lR: 0.66 };
  // the staff drawn back to his right, then swept through level and low (the tip comes round at the height of your knees)
  const sweepKeys = (o = 0) => [
    { t: 0.42 + o, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 80, hipY: -0.17, rAz: 120, rEl: 8, rR: 0.85, bAz: 170, bEl: -8, lAz: -10, lEl: -10, lR: 0.6 },
    { t: 0.78 + o, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
    { t: 0.9 + o, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 22, hdYaw: -6, hipY: -0.38, rAz: 20, rEl: -35, rR: 1, bAz: 15, bEl: -8, hipZ: 0.2, fLz: 0.45 },
    { t: 1.0 + o, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -30, bAz: -118, bEl: -14 },
  ];
  const draw = (t, e = 'out') => ({ t, e, hipYaw: -46, spYaw: -36, hdYaw: 76, hipY: -0.22, hipZ: -0.14, spPitch: 8, rAz: 106, rEl: -16, rR: 0.52, bAz: 6, bEl: -14, lAz: -6, lEl: -10, lR: 0.92, fLz: 0.2, fRz: -0.2 });
  const stab = (t, reach = 0.32) => ({ t, e: 'snap', hipYaw: 6, spYaw: 26, hdYaw: -24, hipY: -0.39, hipZ: reach, spPitch: 28, rAz: 6, rEl: -39, rR: 1.0, bAz: 0, bEl: -9, fLz: 0.62, lAz: 34, lEl: -44, lR: 0.6 });
  EC.kamha = {
    stag: stag(b),
    death: clip([ // to his knees, the staff going down before him; then over, without a sound
      { t: 0.3, e: 'out', spPitch: -16, hdPitch: -24, hipY: -0.2, rAz: 50, rEl: -40, rR: 0.9, bAz: 0, bEl: -60, lAz: 55, lEl: -45, lR: 0.9 },
      { t: 1.2, e: 'io', pivotY: 0.1, hipY: -0.58, spPitch: 20, hdPitch: 26, fRz: -0.35, fLz: 0.2, rAz: 30, rEl: -50, bAz: 0, bEl: -80 },
      { t: 2.4, e: 'io', spPitch: 40, hdPitch: 34 },
      { t: 3.2, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
      { t: 6, e: 'lin' },
    ], base),
    sit: P(Object.assign({}, b, SIT)),
    rise: clip([ // he lifts his head, stands with the staff upright in his fist, and drives its foot into the rock
      Object.assign({ t: 0, e: 'lin' }, SIT),
      { t: 0.9, e: 'io', hdPitch: -4 },
      { t: 1.9, e: 'io', hipY: -0.1, spPitch: -2, hdPitch: 0, fLx: 0.22, fRx: -0.22, fLz: 0.12, fRz: -0.12, rAz: 36, rEl: -6, rR: 0.84, bAz: 0, bEl: 86, lAz: 22, lEl: -56, lR: 0.84 },
      { t: 2.32, e: 'io', rEl: 12, rR: 0.86, spPitch: -6, hdPitch: -8 },
      { t: 2.45, e: 'snap', rEl: -22, rR: 0.82, hipY: -0.2, spPitch: 8, hdPitch: 4 },
      { t: 3.3, e: 'lin' },
      R(3.9, b),
    ], base),
    roar: clip([ // the turn: the staff lifted level over his head, then down into the rock, and the cloud comes
      { t: 0.42, e: 'out', hipY: -0.22, spPitch: -14, hdPitch: -26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: 64, rR: 0.92, bAz: 90, bEl: 8, lAz: 30, lEl: 64, lR: 0.92 },
      { t: 0.72, e: 'snap', hipY: -0.36, spPitch: 30, hdPitch: 24, rAz: 18, rEl: -36, rR: 0.95, bAz: 0, bEl: -86, lAz: 26, lEl: -30, lR: 0.82, fLz: 0.3 },
      { t: 1.9, e: 'lin', hdPitch: 8 },
      R(2.5, b),
    ], base),
    stun: clip([ // down on one knee, leaning on the staff
      { t: 0.3, e: 'out', hipY: -0.5, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 26, rEl: -22, rR: 0.82, bAz: 0, bEl: -82, lAz: 20, lEl: -55, lR: 0.9 },
      { t: 2.3, e: 'lin', spPitch: 24 },
      R(2.9, b),
    ], base),
    sweep: clip([...sweepKeys(), { t: 1.36, e: 'out', rAz: -80, bAz: -150, bEl: -24 }, R(1.9, b)], base),
    thrust: clip([draw(0.38), { t: 0.74, e: 'io', hipZ: -0.18, rAz: 114, rR: 0.56 }, stab(0.86), { t: 1.18, e: 'lin' }, R(1.75, b)], base),
    combo: clip([
      ...sweepKeys(),
      { t: 1.3, e: 'out', hipYaw: 20, spYaw: 64, spPitch: 2, hdYaw: -70, hipY: -0.18, rAz: -84, rEl: 6, rR: 0.8, bAz: -160, bEl: -6 },
      { t: 1.48, e: 'io', spYaw: 68, rAz: -88 },
      { t: 1.58, e: 'in', hipYaw: 0, spYaw: 0, spPitch: 25, hdYaw: 0, hipY: -0.41, rAz: -6, rEl: -37, rR: 1, bAz: 5, bEl: -8, hipZ: 0.24, fRz: 0.3 },
      { t: 1.7, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 70, rAz: 90, rEl: -30, bAz: 125, bEl: -14 },
      { t: 2.04, e: 'out', rAz: 104, bAz: 150 },
      R(2.65, b),
    ], base),
    slam: clip([ // both hands over his head, held there a long breath, then down
      { t: 0.6, e: 'out', spPitch: -20, hipY: -0.06, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 105, rR: 0.85, bAz: 8, bEl: 150, lAz: 10, lEl: 95, lR: 0.8 },
      { t: 1.24, e: 'io', spPitch: -26, rEl: 116, bEl: 164, lEl: 105 },
      { t: 1.33, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
      { t: 1.42, e: 'lin', spPitch: 44, hipY: -0.39, hipZ: 0.25, rAz: -18, rEl: -41, bAz: 0, bEl: -19, lAz: 5, lEl: -35, lR: 0.9, fLz: 0.45 },
      { t: 1.95, e: 'out' },
      R(2.6, b),
    ], base),
    stomp: clip([
      { t: 0.32, e: 'out', hipY: -0.05, spPitch: -8, fRy: 0.5, fRz: 0.15, hipRoll: -6, rAz: 56, rEl: -18, rR: 0.8, bAz: 0, bEl: 82, lAz: 70, lEl: -20, lR: 0.8 },
      { t: 0.5, e: 'io', fRy: 0.56 },
      { t: 0.58, e: 'in', hipY: -0.22, spPitch: 16, fRy: 0, fRz: 0.25, hipRoll: 4, rEl: -30 },
      { t: 0.84, e: 'lin' },
      R(1.25, b),
    ], base),
    vault: clip([ // he plants the staff, goes up over it and comes down where you stood
      { t: 0.38, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -10, rR: 0.86, bAz: 0, bEl: -70, lAz: 40, lEl: -20, lR: 0.86 },
      { t: 0.6, e: 'io', hipY: -0.48 },
      { t: 0.9, e: 'out', bodyY: 1.6, hipY: -0.12, spPitch: -14, rAz: 20, rEl: 108, rR: 0.9, bAz: 6, bEl: 150, lAz: 20, lEl: 100, lR: 0.85, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 },
      { t: 1.2, e: 'in', bodyY: 0, hipY: -0.4, spPitch: 44, rAz: 5, rEl: -32, rR: 1, bAz: 0, bEl: -50, lAz: 5, lEl: -35, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.4, fRz: -0.2 },
      { t: 1.75, e: 'lin' },
      R(2.4, b),
    ], base),
    whirl: clip([ // the staff out level, and the whole of him goes round once
      { t: 0.4, e: 'out', hipYaw: -30, spYaw: -40, hdYaw: 60, hipY: -0.3, spPitch: 14, rAz: 124, rEl: -22, rR: 0.86, bAz: 150, bEl: -18, lAz: -20, lEl: -8, lR: 0.7, fLx: 0.3, fRx: -0.3 },
      { t: 0.88, e: 'io', spYaw: -48, rAz: 132 },
      { t: 0.98, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 84, rEl: -30, rR: 1.0, bAz: 88, bEl: -22, lAz: 80, lEl: -4, lR: 0.9 },
      { t: 1.42, e: 'lin' },
      { t: 1.68, e: 'out', hipYaw: 14, spYaw: 40, hdYaw: -40, rAz: 20, rEl: -30, bAz: -30, bEl: -12, lAz: 30, lEl: -40, lR: 0.8 },
      R(2.3, b),
    ], base),
    veil: clip([ // he steps back into the cloud, low, the staff across him; comes out of it already swinging
      { t: 0.45, e: 'out', hipY: -0.24, spPitch: 16, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 70, rEl: -12, rR: 0.72, bAz: 92, bEl: 4, lAz: 60, lEl: -12, lR: 0.72, fLz: 0.3, fRz: -0.3 },
      { t: 1.85, e: 'lin' },
      { t: 2.28, e: 'io', hipYaw: -36, spYaw: -54, hdYaw: 80, hipY: -0.17, spPitch: 6, rAz: 124, rEl: 8, rR: 0.85, bAz: 174, bEl: -8, lAz: -10, lEl: -10, lR: 0.6 },
      { t: 2.44, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 22, hdYaw: -6, hipY: -0.38, rAz: 20, rEl: -35, rR: 1, bAz: 15, bEl: -8, hipZ: 0.2, fLz: 0.45 },
      { t: 2.56, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -30, bAz: -118, bEl: -14 },
      { t: 2.9, e: 'out', rAz: -80, bAz: -150 },
      R(3.4, b),
    ], base),
  };
}

// ---------------- what he does ----------------
EDEF.kamha = {
  rig: 'kamha', name: 'Kamhāsura, the Mute', hp: 1520, speed: 3.2, walk: 1.5, turn: 3.6, radius: 1.0, aggro: 99, poise: 185, tejas: 3400, circle: [4.8, 6.6], hitR: 0.36, heavy: true, boss: true, trail: 0x8a94a6, voice: [0, true],
  attacks: [
    // chain: what he often goes straight on into, with no pause between (a sweep, then the jab through the gap it left)
    { id: 'sweep', tell: 'arms', dur: 1.9, act: [[0.82, 1.0]], dmg: 48, stam: 46, range: 5.6, track: 0.72, lunge: [[0.76, 0.98, 1.6]], cd: [0.85, 1.45], w: 2, kb: 6.5, chain: 'thrust' },
    { id: 'thrust', tell: 'arms', dur: 1.75, act: [[0.8, 0.98]], dmg: 47, stam: 44, range: 7.0, track: 0.74, lunge: [[0.72, 0.94, 2.8]], cd: [0.85, 1.45], w: 2, kb: 7, chain: 'sweep' },
    { id: 'combo', tell: 'arms', dur: 2.65, act: [[0.82, 1.0], [1.54, 1.72]], dmg: 40, stam: 40, range: 5.6, track: 0.72, track2: [1.04, 1.48], lunge: [[0.76, 0.98, 1.6], [1.5, 1.7, 1.8]], cd: [0.9, 1.5], w: 1.7, kb: 6, chain: 'slam' },
    { id: 'slam', tell: 'core', dur: 2.6, act: [[1.3, 1.48]], dmg: 69, stam: 80, range: 5.4, track: 1.06, lunge: [[1.26, 1.42, 1.4]], aoe: { t: 1.43, r: 3.0, dmg: 26, stam: 60, at: 'tip', kb: 6.5 }, cd: [0.9, 1.5], w: 1.6, kb: 6.5, heavyHit: true },
    { id: 'stomp', tell: 'legs', dur: 1.25, act: [], range: 3.0, track: 0.1, aoe: { t: 0.6, r: 3.2, dmg: 26, stam: 36, at: 'self', kb: 9 }, cd: [0.7, 1.2], w: 0, close: true, chain: 'thrust' },
    { id: 'vault', tell: 'legs', dur: 2.4, act: [], range: 17, min: 7.5, track: 0.62, leap: [0.62, 1.2], air: [0.64, 1.16], aoe: { t: 1.2, r: 3.8, dmg: 64, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [0.8, 1.4], w: 3, chain: 'sweep' },
    { id: 'whirl', tell: 'arms', dur: 2.3, act: [[0.98, 1.42]], dmg: 50, stam: 52, range: 4.8, track: 0.86, lunge: [[0.72, 0.92, 1.4]], spin: [0.98, 1.42, Math.PI * 2], cd: [0.8, 1.4], w: 1.6, kb: 8, phase: 2, chain: 'thrust' },
    { id: 'veil', tell: 'all', dur: 3.4, act: [[2.38, 2.56]], dmg: 56, stam: 50, range: 30, min: 2.5, track: 0.3, track2: [1.86, 2.4], veil: { out: [0.25, 0.8], glide: [0.78, 1.86], back: [1.86, 2.24] }, cd: [0.8, 1.4], w: 0, kb: 7, phase: 2 },
  ],
};
const ATK = (id) => EDEF.kamha.attacks.find((a) => a.id === id);

export class Kamha extends Boss {
  makeRig() { return new KamhaRig(); }
  reset() {
    super.reset();
    this.veilCd = 4; this.veilTo = null; this.veiled = false; this.vis = 1; this.flareK = 0;
    if (this.rig.setVis) { this.rig.setVis(1); this.ashNow = { arms: 0.25, core: 0.25, legs: 0.25 }; this.rig.setAsh(this.ashNow); }
    if (this.markLight) this.markLight.on = false;
  }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.8 || (behind && dist < 3.8)) && this.lastId !== 'stomp' && Math.random() < 0.75) return ATK('stomp');
    if (this.phase > 1 && this.veilCd <= 0 && dist > 2.5 && this.lastId !== 'veil' && Math.random() < 0.6) return ATK('veil');
    return Enemy.prototype.pick.call(this, dist);
  }
  startAttack(A, dist) {
    super.startAttack(A, dist);
    this.evDone.wh = this.evDone.wh2 = true; // no sound: not his voice, and not his staff in the air
    this.hitsAt = this.w.player.stats.hitsTaken;
    if (A.veil) { this.veilCd = rand(6, 8.5); this.veilTo = null; this.veilSide = Math.random() < 0.5 ? 1 : -1; }
  }
  onPoiseBreak(h) { super.onPoiseBreak(h); this.chain = 0; }
  takeHit(h) {
    if (this.veiled) return 'none'; // nothing there to strike
    const r = super.takeHit(h);
    if (r === 'hit' && !this.dead && this.state !== 'stun') { // a third blow in a breath and he answers it
      const now = this.w.time, q = this.recent ||= []; q.push(now); while (q.length && now - q[0] > 2.6) q.shift();
      if (q.length >= 3) { this.counter = Math.random() < 0.15; q.length = 0; }
    }
    return r;
  }
  die(dir) { const a = this.w.audio, f = a.enemyDie; a.enemyDie = () => {}; super.die(dir); a.enemyDie = f; }
  updateExtra(dt, dist, toP) {
    if (this.state === 'rise' && this.t > 0.9 && this.t < 2.3) this.yaw = turnToward(this.yaw, toP, 2.2 * dt); // stands up facing you
    const a = this.w.audio, f = a.roar; a.roar = () => {}; super.updateExtra(dt, dist, toP); a.roar = f; // rises, and turns, in silence
  }
  update(dt) {
    this.veilCd = Math.max(0, (this.veilCd || 0) - dt);
    const was = this.state, A = this.cur, ph = this.phase;
    super.update(dt);
    if (ph === 1 && this.phase > 1) this.veilCd = 1.2; // the cloud comes, and he is into it as soon as he has turned
    const p = this.w.player;
    if (was === 'attack' && this.state === 'fight' && A && !this.dead && !p.dead) {
      // a blow that landed is followed up at once, while you are still getting up (once a string); otherwise one blow
      // often runs straight on into the next: a sweep into the jab, the pair into the smash (never more than two)
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), landed = p.stats.hitsTaken > (this.hitsAt ?? 1e9);
      let N = null;
      if (landed && !this.punished && Math.random() < 0.8) { N = d > 7.5 ? ATK('vault') : ATK(d < 3.2 ? 'sweep' : 'thrust'); this.punished = true; }
      else if (A.chain && (this.chain || 0) < 1 && Math.random() < (this.phase > 1 ? 0.55 : 0.45)) N = ATK(A.chain);
      if (N && d < N.range + 0.5 && (!N.min || d >= N.min)) { this.chain = (this.chain || 0) + 1; this.startAttack(N, d); return; }
    }
    if (this.state !== 'attack') { this.chain = 0; this.punished = false; }
    if (this.counter && !this.dead && !p.dead) { // the answer to a string of blows: from his recovery, or from his guard
      const A2 = this.cur, rec = this.state === 'attack' && A2 && this.t > Math.max(A2.act.length ? A2.act[A2.act.length - 1][1] : 0, A2.aoe ? A2.aoe.t : 0) + 0.05;
      if (this.state === 'fight' || rec) {
        this.counter = false;
        const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.6;
        if (d < 5.4) { this.chain = 1; this.startAttack(behind || d < 3.4 ? ATK('stomp') : ATK('sweep'), d); return; }
      } else if (this.state !== 'attack') this.counter = false;
    }
    // you drink within his reach: he does not wait for his breath back
    if (p.state === 'heal' && !p.dead && this.state === 'fight' && !this.dead && !this.healSeen) {
      this.healSeen = true;
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), N = d > 7.5 ? ATK('vault') : ATK(d > 5.2 ? 'thrust' : 'sweep');
      if (d < 13 && Math.random() < (this.phase > 1 ? 1 : 0.9)) { this.yaw = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z); this.startAttack(N, d); }
    } else if (p.state !== 'heal') this.healSeen = false;
  }
  _animate(dt, speed) {
    const p = this.w.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    let vis = 1;
    if (!this.dead && this.state === 'attack' && this.cur.veil) vis = this._veil(dt);
    else {
      this.veiled = false;
      if (this.phase > 1 && !this.dead && this.state !== 'attack' && this.state !== 'stun') vis = lerp(1, 0.35, sat((d - 6) / 5) * (this.w.level.veilK || 0)); // further off, he is half cloud
    }
    this.vis = damp(this.vis, vis, 10, dt); this.rig.setVis(this.vis);
    super._animate(dt, speed);
    this._ash(dt);
  }
  _veil(dt) { // into the cloud, round behind you, out again swinging
    const A = this.cur, V = A.veil, t = this.t, w = this.w, p = w.player, AR = w.level.arena;
    const vis = t < V.back[0] ? 1 - smooth(sat((t - V.out[0]) / (V.out[1] - V.out[0]))) : smooth(sat((t - V.back[0]) / (V.back[1] - V.back[0])));
    this.veiled = vis < 0.35;
    if (t >= V.glide[0] && t < V.glide[1]) {
      const ang = p.yaw + Math.PI + this.veilSide * 1.1; // behind your shoulder
      let tx = p.pos.x + Math.sin(ang) * 3.5, tz = p.pos.z + Math.cos(ang) * 3.5;
      const ax = tx - AR.x, az = tz - AR.z, ad = Math.hypot(ax, az), mr = AR.r - this.radius - 0.4;
      if (ad > mr) { tx = AR.x + ax / ad * mr; tz = AR.z + az / ad * mr; }
      const dx = tx - this.pos.x, dz = tz - this.pos.z, dd = Math.hypot(dx, dz), st = Math.min(dd, 18 * dt);
      if (dd > 1e-3) { this.pos.x += dx / dd * st; this.pos.z += dz / dd * st; }
      this.pos.y = w.level.height(this.pos.x, this.pos.z);
      this.yaw = turnToward(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 6 * dt);
      if (Math.random() < dt * 40) { _a.set(this.pos.x + (Math.random() - 0.5) * 2, this.pos.y + 0.5 + Math.random() * 3, this.pos.z + (Math.random() - 0.5) * 2); w.fx.alpha.spawn({ x: _a.x, y: _a.y, z: _a.z, vx: (Math.random() - 0.5), vy: 0.3, vz: (Math.random() - 0.5), life: 1.6, s0: 1.2, s1: 3.2, r: 0.55, g: 0.6, b: 0.68, a: 0.12 }); }
    }
    return vis;
  }
  _ash(dt) { // the tell: the lines for the blow that is coming burn up through its wind-up
    const rig = this.rig, s = this.state, t = this.t, k = { arms: 0.5, core: 0.5, legs: 0.5 }, set = (grp, v) => { if (grp === 'all') k.arms = k.core = k.legs = v; else k[grp] = v; };
    let peak = 0;
    if (this.dead) set('all', 0.5 * Math.max(0, 1 - t / 2.5));
    else if (s === 'sit') set('all', 0.24 + 0.05 * Math.sin(this.w.time * 0.8));
    else if (s === 'rise') { const u = sat((t - 1.7) / 0.7), v = 1 - smooth(sat((t - 2.5) / 1.0)); set('all', 0.24 + u * 3.6 * v + 0.26 * u); }
    else if (s === 'roar') { const u = sat(t / 0.65), v = 1 - smooth(sat((t - 0.8) / 1.2)); set('all', 0.5 + 3.4 * u * v); }
    else if (s === 'stun') set('all', 0.18 + 0.12 * Math.random());
    else if (s === 'attack') {
      const A = this.cur, nxt = A.act.find((a) => t < a[1]), hitT = nxt ? nxt[0] : A.aoe && t < A.aoe.t + 0.1 ? A.aoe.t : null;
      const lead = A.id === 'slam' ? 1.0 : A.veil ? 0.75 : 0.7;
      if (hitT != null) { const u = smooth(sat((t - (hitT - lead)) / (lead - 0.16))); peak = u; set(A.tell, 0.5 + 3.5 * u); }
      else { const end = A.act.length ? A.act[A.act.length - 1][1] : A.aoe ? A.aoe.t : 0; set(A.tell, 0.5 + 3.5 * (1 - smooth(sat((t - end) / 0.35)))); }
    }
    const now = this.ashNow ||= { arms: 0.25, core: 0.25, legs: 0.25 };
    for (const key in now) now[key] = damp(now[key], k[key], k[key] > now[key] ? 16 : 6, dt);
    rig.setAsh(now);
    const top = Math.max(now.arms, now.core, now.legs);
    this.markLight ??= this.w.fx.addLight({ pos: new V3(), color: 0xdfe6ff, intensity: 0, dist: 11, on: false, prio: 2.6 });
    this.markLight.on = !this.dead && s !== 'sit' && top > 0.7; this.markLight.intensity = (top - 0.5) * 9; this.markLight.pos.copy(rig.chestPos);
    this.flareK = peak;
  }
  aura(dt) { // in the second half the cloud comes off him as he moves
    if (this.phase > 1 && !this.dead && Math.random() < dt * 8) {
      const c = this.rig.chestPos, R = Math.random;
      this.w.fx.alpha.spawn({ x: c.x + (R() - 0.5) * 1.6, y: c.y - 1.5 + R() * 2.4, z: c.z + (R() - 0.5) * 1.6, vx: 1 + R() * 0.8, vy: 0.2, vz: (R() - 0.5) * 0.5, life: 2.4, s0: 1.0, s1: 2.8, r: 0.55, g: 0.59, b: 0.66, a: 0.07 });
    }
  }
}
BOSSES.kamha = Kamha;

// ---------------- the piśāca of the long grass ----------------
// It lies flat where the grass is tallest and comes up out of it at a run. Same body and blows as any piśāca.
const LIE = P(Object.assign({}, EB.pishacha, { hipY: -0.62, spPitch: 62, hdPitch: -40, rAz: 30, rEl: -80, rR: 0.6, lAz: 30, lEl: -80, lR: 0.6, fLz: -0.2, fRz: -0.3, fLx: 0.26, fRx: -0.26 }));
EDEF.trinapishacha = Object.assign({}, EDEF.pishacha, { rig: 'pishacha', name: 'Piśāca of the Grass', voice: [170, false] });
KLASS.trinapishacha = class extends Enemy {
  _idlePose() { return this.aggro ? this.base : LIE; }
  alert(silent) { // it does not wait: up and at you
    const was = this.aggro; super.alert(silent);
    if (!was && this.aggro) { this.cd = 0; this.pickT = 0; }
  }
};
