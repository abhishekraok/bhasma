// Level 7's own kinds: the kona (a buffalo of Mahiṣa's herds) and Mahiṣāsura, five bodies in one fight.
// The boss is one Boss that changes its body: each change is a burst of smoke and a different rig on the same foe,
// with its own numbers and its own two or three blows. Bar: one bar in five parts.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { Rig, KINDS, newPose, copyPose, lerpPose } from '../rig.js';
import { EB, EC, R, P, stag, clip, sample } from '../anims.js';
import { QuadRig, Quad, quadAnimate, quadHits, QREST } from './quad.js';
import { fillGlyphs } from '../data.js';
import { GLYPH } from '../input.js';
import { clamp, lerp, sat, smooth, angDiff, turnToward, yawOf } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _q = new THREE.Quaternion(), _up = new V3(0, 1, 0);
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------- the kona: a buffalo of the herds ----------------
EDEF.kona = {
  rig: 'kona', quad: true, name: 'Kōṇa', hp: 84, speed: 4.2, walk: 1.8, turn: 4.8, radius: 0.62, aggro: 11, poise: 46, tejas: 70, circle: [4.4, 6.4], hitR: 0.2, bounce: true, voice: [70, false],
  attacks: [
    { id: 'charge', dur: 2.5, act: [[0.9, 1.65]], body: [1.9, 1.0], dmg: 23, stam: 36, range: 10, min: 3.4, track: 0.85, charge: [0.9, 1.65, 9.6], steer: 0.8, over: 2.4, cd: [1.4, 2.4], w: 3, kb: 6, unblockable: true },
    { id: 'hook', dur: 1.3, act: [[0.55, 0.72]], cone: { off: 0.85, r: 1.0 }, dmg: 15, stam: 20, range: 2.5, track: 0.5, lunge: [[0.48, 0.66, 0.9]], cd: [0.6, 1.3], w: 2, kb: 4 },
  ],
};
KLASS.kona = class Kona extends Quad(Enemy) {};

// ---------------- Mahiṣa in his own shape ----------------
KINDS.mahisha = {
  scale: 2.0, limb: 1.15, torso: 1.2, shoulder: 1.3, arm: 1.06, leg: 1.0, hunch: 2,
  skin: 0x4a3226, cloth: 0x6a1616, cloth2: 0x17110f, gold: 0xe2b44c, steel: 0xc8d0dc, hair: 0x0b0908, eye: null,
  weapon: 'khanda', shield: 'dhal', head: 'crown', boss: true,
};
function kingRig() {
  const rig = new Rig('mahisha'), M = rig.M;
  const horn = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.45 }), tip = new THREE.MeshStandardMaterial({ color: 0xe2b44c, roughness: 0.35, metalness: 0.85 });
  const rod = (parent, mat, a, b, r0, r1) => { _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _a.length(); _a.normalize(); const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 8), mat); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.copy(_q.setFromUnitVectors(_up, _a)); m.castShadow = true; parent.add(m); };
  for (const sx of [-1, 1]) { // a buffalo's horns on the king's crown: the sign of his house, worn, not grown
    const p = [[sx * 0.11, 0.2, 0.0], [sx * 0.24, 0.24, -0.02], [sx * 0.36, 0.32, -0.04], [sx * 0.43, 0.45, -0.04], [sx * 0.41, 0.58, -0.01], [sx * 0.35, 0.67, 0.02]];
    for (let i = 0; i < p.length - 2; i++) rod(rig.head, horn, p[i], p[i + 1], lerp(0.04, 0.02, i / 4), lerp(0.04, 0.02, (i + 1) / 4));
    rod(rig.head, tip, p[p.length - 2], p[p.length - 1], 0.02, 0.004);
  }
  return rig;
}
const KB = EB.mahisha = P({ hipYaw: -18, spYaw: -8, hdYaw: 22, hipY: -0.08, fLx: 0.23, fRx: -0.23, fLz: 0.2, fRz: -0.15, rAz: 56, rEl: -40, rR: 0.74, bAz: 26, bEl: 24, lAz: -8, lEl: 8, lR: 0.6, sAz: -6, sEl: 6 });
{
  const b = KB, base = { base: b };
  const stand = { hipY: -0.03, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 2, hdPitch: 10, fLz: 0.06, fRz: -0.06, fLx: 0.2, fRx: -0.2, rAz: 14, rEl: -62, rR: 0.62, bAz: 0, bEl: -86, lAz: 14, lEl: -58, lR: 0.6, sAz: 70, sEl: 0 };
  const sweep = [
    { t: 0.35, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 70, hipY: -0.17, rAz: 120, rEl: 10, rR: 0.85, bAz: 170, bEl: 12, lAz: -10, lEl: 4, lR: 0.6 },
    { t: 0.72, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
    { t: 0.82, e: 'in', hipYaw: 0, spYaw: 6, hdYaw: -6, rAz: 20, rEl: -6, rR: 1, bAz: 15, bEl: -8, hipZ: 0.14, fLz: 0.45 },
    { t: 0.94, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -14, bAz: -118, bEl: -14 },
  ];
  EC.mahisha = {
    stag: stag(b),
    death: clip([
      { t: 0.3, e: 'out', spPitch: -26, hdPitch: -30, hipY: -0.2, rAz: 62, rEl: -42, rR: 0.9, bAz: 100, bEl: -40, lAz: 55, lEl: -45, lR: 0.9 },
      { t: 1.1, e: 'io', pivotY: 0.1, hipY: -0.55, spPitch: 24, hdPitch: 30, fRz: -0.35, fLz: 0.2, bAz: 60, bEl: -70 },
      { t: 2.2, e: 'io', spPitch: 44, hdPitch: 40 },
      { t: 3.0, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
      { t: 6, e: 'lin' },
    ], base),
    sit: P(Object.assign({}, b, stand)), // not sitting: standing at the edge of his hill with his back to the stair, hands on the hilt
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, stand),
      { t: 0.9, e: 'io', hdPitch: -4, hdYaw: 30 },
      { t: 2.0, e: 'io', hipY: -0.12, hdYaw: 0, spPitch: -4, fLz: 0.18, fRz: -0.14, fLx: 0.24, fRx: -0.24, rAz: 40, rEl: 30, rR: 0.9, bAz: 0, bEl: 80, lAz: -8, lEl: 8, lR: 0.6, sAz: -6, sEl: 6 },
      { t: 2.5, e: 'out', spPitch: -18, hdPitch: -26, rAz: 22, rEl: 104, rR: 0.98, bAz: 0, bEl: 96 },
      { t: 3.3, e: 'lin' },
      R(3.9, b),
    ], base),
    roar: clip([
      { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, bAz: 20, bEl: -40, lAz: 40, lEl: -50, lR: 0.7 },
      { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -24, hdPitch: -32, rAz: 24, rEl: 100, rR: 0.98, bAz: 0, bEl: 96, lAz: 96, lEl: 14, lR: 0.95, fLx: 0.32, fRx: -0.32 },
      { t: 1.9, e: 'lin' },
      R(2.5, b),
    ], base),
    stun: clip([
      { t: 0.3, e: 'out', hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 20, bEl: -70, lAz: 20, lEl: -60, lR: 0.9 },
      { t: 2.0, e: 'lin', spPitch: 30 },
      R(2.6, b),
    ], base),
    broken: clip([ // the shield beaten aside
      { t: 0.12, e: 'out', spPitch: -26, spYaw: 30, hipY: -0.2, hipZ: -0.18, hdPitch: -20, lAz: 100, lEl: 0, lR: 0.9, sAz: 130, rAz: 85, rEl: -40, rR: 0.85, bAz: 60, bEl: -30, fRz: -0.36 },
      { t: 1.2, e: 'io', spPitch: 16, hipY: -0.3 },
      R(1.6, b),
    ], base),
    cut: clip([...sweep,
      { t: 1.26, e: 'out', hipYaw: 20, spYaw: 64, hdYaw: -70, rAz: -84, rEl: 6, rR: 0.8, bAz: -160, bEl: 10 },
      { t: 1.44, e: 'io', spYaw: 68, rAz: -88 },
      { t: 1.52, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 10, rEl: -4, rR: 1, bAz: 5, bEl: -6, hipZ: 0.24, fRz: 0.3 },
      { t: 1.64, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 70, rAz: 90, rEl: -8, bAz: 125, bEl: -8 },
      { t: 1.98, e: 'out', rAz: 104, bAz: 150 },
      R(2.55, b),
    ], base),
    thrust: clip([
      { t: 0.34, e: 'out', hipYaw: -46, spYaw: -36, hdYaw: 76, hipY: -0.22, hipZ: -0.14, spPitch: 8, rAz: 106, rEl: -14, rR: 0.5, bAz: 6, bEl: -10, lAz: -16, lEl: 6, lR: 0.7, fLz: 0.2, fRz: -0.2 },
      { t: 0.68, e: 'io', hipZ: -0.18, rAz: 114, rR: 0.54 },
      { t: 0.79, e: 'snap', hipYaw: 6, spYaw: 26, hdYaw: -24, hipY: -0.3, hipZ: 0.32, spPitch: 18, rAz: 6, rEl: -22, rR: 1.0, bAz: 0, bEl: -20, fLz: 0.62, lAz: 34, lEl: -40, lR: 0.6 },
      { t: 1.12, e: 'lin' },
      R(1.8, b),
    ], base),
    bash: clip([ // the shield driven into you
      { t: 0.3, e: 'out', hipYaw: 10, spYaw: 34, hdYaw: -20, hipY: -0.16, hipZ: -0.1, lAz: 46, lEl: 4, lR: 0.42, sAz: 10, sEl: 6, rAz: 70, rEl: -30, rR: 0.7, bAz: 60, bEl: 10 },
      { t: 0.44, e: 'io', spYaw: 38 },
      { t: 0.52, e: 'snap', hipYaw: -24, spYaw: -30, hdYaw: 24, hipY: -0.22, hipZ: 0.3, lAz: -14, lEl: 2, lR: 1.0, sAz: -4, sEl: 4, fLz: 0.55 },
      { t: 0.8, e: 'lin' },
      R(1.25, b),
    ], base),
    // the end: out of the fallen buffalo he rises to the waist, the sword up; then struck, he bows at last over its neck
    emerge: clip([
      { t: 0, e: 'lin', hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 50, hdPitch: 40, hipY: -0.3, rAz: 30, rEl: -60, rR: 0.7, bAz: 0, bEl: -80, lAz: 30, lEl: -60, lR: 0.7, fLy: 0.5, fRy: 0.5, fLz: 0.25, fRz: 0.25 },
      { t: 1.2, e: 'out', spPitch: -6, hdPitch: -8, rAz: 30, rEl: 60, rR: 0.9, bAz: 0, bEl: 70, lAz: 80, lEl: 6, lR: 0.9, sAz: 40 },
      { t: 1.8, e: 'io', spPitch: -14, hdPitch: -20, rAz: 20, rEl: 104, rR: 0.98, bAz: 0, bEl: 100 },
      { t: 3.0, e: 'lin' },
    ], base),
    fallen: clip([
      { t: 0, e: 'lin', hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: -14, hdPitch: -20, hipY: -0.3, rAz: 20, rEl: 104, rR: 0.98, bAz: 0, bEl: 100, lAz: 80, lEl: 6, lR: 0.9, fLy: 0.5, fRy: 0.5, fLz: 0.25, fRz: 0.25 },
      { t: 0.25, e: 'out', spPitch: -26, hdPitch: -34, rEl: 60, bEl: 40 },
      { t: 1.4, e: 'io', spPitch: 64, hdPitch: 40, rAz: 40, rEl: -70, rR: 0.9, bAz: 40, bEl: -60, lAz: 30, lEl: -70, lR: 0.9 },
      { t: 6, e: 'lin', spPitch: 70 },
    ], base),
  };
  // the two-cut combo was the blow that killed the most: hold the sword up a quarter second longer before it comes
  const cut = EC.mahisha.cut; for (const k of cut.keys) if (k.t > 0.36) k.t += 0.25; cut.dur += 0.25;
}

// ---------------- Mahiṣāsura: the bodies ----------------
const TOTAL = 3100;
const ORDER = ['buffalo', 'lion', 'king', 'elephant', 'buffalo2'], SHARE = [0.21, 0.17, 0.27, 0.25, 0.1];
const CUM = SHARE.map((s, i) => SHARE.slice(0, i + 1).reduce((a, b) => a + b, 0));
const common = { hp: TOTAL, aggro: 99, tejas: 6000, boss: true, heavy: true };
const KING_ATTACKS = [
  { id: 'cut', dur: 2.8, act: [[1.02, 1.21], [1.72, 1.91]], dmg: 44, stam: 46, range: 4.8, track: 0.93, track2: [1.25, 1.67], lunge: [[0.97, 1.18, 1.6], [1.69, 1.88, 1.8]], cd: [0.9, 1.5], w: 2, kb: 6 },
  { id: 'thrust', dur: 1.8, act: [[0.76, 0.92]], dmg: 60, stam: 50, range: 6.4, track: 0.66, lunge: [[0.7, 0.88, 2.8]], cd: [0.9, 1.5], w: 2, kb: 7 },
  { id: 'bash', dur: 1.25, act: [[0.48, 0.62]], hands: ['L'], dmg: 30, stam: 70, range: 2.9, track: 0.3, lunge: [[0.44, 0.6, 1.0]], cd: [0.7, 1.2], w: 0, close: true, kb: 9 },
];
export const FORMS = {
  king0: { ...common, key: 'king', rig: 'mahisha', name: 'Mahiṣāsura, King of the Asuras', speed: 3.0, walk: 1.5, turn: 3.8, radius: 1.0, poise: 200, circle: [4.4, 6.0], hitR: 0.35, trail: 0xffe0a0, voice: [62, true], attacks: KING_ATTACKS },
  buffalo: {
    ...common, key: 'buffalo', quad: true, rig: 'buffalo', name: 'Mahiṣāsura, the Buffalo', speed: 3.6, walk: 1.7, turn: 3.0, radius: 1.35, poise: 190, circle: [5.4, 7.4], hitR: 0.4, trail: 0xffc890, voice: [48, true], closeR: 3.2,
    hint: `The king is gone into the buffalo. Nothing stops its run, not even your shield: step out of its line with {dodge}, and strike as it pulls up.`,
    attacks: [
      { id: 'horns', dur: 1.8, act: [[0.8, 1.0]], cone: { off: 2.2, r: 2.4 }, dmg: 56, stam: 50, range: 5.0, track: 0.72, lunge: [[0.74, 0.96, 1.8]], cd: [0.9, 1.5], w: 2, kb: 7 },
      { id: 'charge', dur: 3.9, act: [[1.0, 2.3]], body: [1.7, 0.85], dmg: 66, stam: 90, range: 22, min: 4.2, track: 1.0, charge: [1.0, 2.3, 13], steer: 0.6, over: 3, cd: [0.8, 1.4], w: 2.6, kb: 9, heavyHit: true, unblockable: true, blow: true }, // pulls up and stands blowing: that is the opening
      { id: 'stamp', dur: 1.9, act: [], range: 3.4, track: 0.5, aoe: { t: 1.0, r: 3.4, dmg: 34, stam: 50, at: 'self', kb: 8 }, cd: [0.8, 1.3], w: 0, close: true },
    ],
  },
  lion: {
    ...common, key: 'lion', quad: true, rig: 'lion', name: 'Mahiṣāsura, the Lion', speed: 4.6, walk: 2.4, turn: 5.0, radius: 1.2, poise: 150, circle: [3.0, 4.6], hitR: 0.3, trail: 0xffd070, voice: [86, true], closeR: 3.0,
    hint: `A lion now. It springs from far off and lands on you: roll as it comes down, not as it leaves the ground.`,
    attacks: [
      { id: 'claws', dur: 2.5, act: [[0.6, 0.74], [1.0, 1.14]], paw: true, cone: { off: 1.7, r: 1.8 }, dmg: 34, stam: 34, range: 4.4, track: 0.5, track2: [0.76, 0.95], lunge: [[0.55, 0.72, 1.3], [0.95, 1.1, 1.2]], cd: [0.9, 1.5], w: 2, kb: 4 },
      { id: 'pounce', dur: 2.6, act: [], range: 16, min: 5.6, track: 0.62, leap: [0.62, 1.1], air: [0.64, 1.06], aoe: { t: 1.1, r: 2.8, dmg: 62, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [0.7, 1.2], w: 1.6 }, // it lands heavily and is slow to gather itself: that is the opening
      { id: 'swipe', dur: 1.1, act: [[0.4, 0.52]], paw: true, cone: { off: 1.5, r: 1.7 }, dmg: 38, stam: 30, range: 3.0, track: 0.32, lunge: [[0.36, 0.5, 0.8]], cd: [0.6, 1.1], w: 0, close: true, kb: 4 },
    ],
  },
  king: {
    ...common, key: 'king', rig: 'mahisha', name: 'Mahiṣāsura, the King', speed: 3.1, walk: 1.5, turn: 3.8, radius: 1.0, poise: 200, guard: 190, circle: [4.4, 6.0], hitR: 0.35, trail: 0xffe0a0, voice: [62, true], closeR: 2.8,
    hint: `Mahiṣa in his own shape, sword and shield. The shield takes what you aim at it: strike after his blows, or beat it aside with {heavy}.`,
    attacks: KING_ATTACKS,
  },
  elephant: {
    ...common, key: 'elephant', quad: true, rig: 'elephant', name: 'Mahiṣāsura, the Elephant', speed: 2.7, walk: 1.4, turn: 1.7, radius: 1.75, poise: 260, circle: [5.6, 7.6], hitR: 0.5, trail: 0xd8c8a0, voice: [38, true], closeR: 4.2,
    hint: `An elephant: whatever stands before it is struck. Get behind it, where it is slow to turn, and leave when it rears.`,
    attacks: [
      { id: 'trunk', dur: 2.85, act: [], range: 6.6, track: 1.2, lunge: [[1.35, 1.6, 1.2]], aoe: { t: 1.6, r: 2.3, dmg: 54, stam: 80, at: 'tip', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 2 },
      { id: 'trample', dur: 3.1, act: [], range: 7.5, track: 1.2, lunge: [[1.45, 1.7, 2.4]], aoe: { t: 1.75, r: 4.0, dmg: 70, stam: 90, at: 'self', kb: 9, heavyHit: true }, cd: [1.1, 1.7], w: 1.6, big: true },
      { id: 'sweep', dur: 1.7, act: [[0.7, 0.98]], cone: { off: 1.6, r: 3.0 }, dmg: 44, stam: 50, range: 4.2, track: 0.5, cd: [0.8, 1.3], w: 0, close: true, kb: 8 },
    ],
  },
  buffalo2: {
    ...common, key: 'buffalo', quad: true, rig: 'buffalo', name: 'Mahiṣāsura, the Buffalo', speed: 4.0, walk: 1.9, turn: 3.4, radius: 1.35, poise: 210, circle: [5.4, 7.4], hitR: 0.4, trail: 0xff8a50, voice: [44, true], closeR: 3.4, phase: 2, ts: 1.08,
    attacks: [
      { id: 'horns', dur: 2.5, act: [[0.74, 0.94], [1.42, 1.62]], cone: { off: 2.2, r: 2.4 }, dmg: 46, stam: 44, range: 5.0, track: 0.66, track2: [0.98, 1.36], lunge: [[0.68, 0.9, 1.8], [1.36, 1.58, 1.9]], cd: [0.8, 1.3], w: 2, kb: 7 },
      { id: 'charge', dur: 3.5, act: [[0.85, 2.15]], body: [1.7, 0.85], dmg: 70, stam: 90, range: 22, min: 4.2, track: 1.0, charge: [0.85, 2.15, 14], steer: 0.6, over: 3, cd: [0.9, 1.4], w: 3.0, kb: 9, heavyHit: true, unblockable: true, blow: true },
      { id: 'stamp', dur: 2.2, act: [], range: 3.6, track: 0.5, aoe: { t: 1.15, r: 3.8, dmg: 48, stam: 70, at: 'self', kb: 9, heavyHit: true }, cd: [0.8, 1.3], w: 0, close: true, big: true },
    ],
    again: { id: 'again', dur: 3.55, act: [[0.9, 2.05]], body: [1.7, 0.85], dmg: 70, stam: 90, range: 22, track: 0.55, turn: 4.5, charge: [0.9, 2.05, 14.5], steer: 0.55, over: 3, cd: [1.0, 1.5], w: 0, kb: 9, heavyHit: true, unblockable: true, blow: true },
  },
};
{ // the numbers above were set against an older player; tuned with the bot: a little harder and a little quicker
  const seen = new Set();
  for (const F of Object.values(FORMS)) for (const A of [...F.attacks, F.again].filter(Boolean)) {
    if (seen.has(A)) continue; seen.add(A);
    const k = F.phase === 2 ? 1.15 : 1.45; if (A.dmg) A.dmg = Math.round(A.dmg * k); if (A.aoe) A.aoe.dmg = Math.round(A.aoe.dmg * k); A.cd = A.cd.map((c) => +(c * 0.9).toFixed(2));
  }
}
EDEF.mahisha = FORMS.king0;

class Mahisha extends Boss {
  makeRig() {
    const w = this.w;
    this.forms = { king: kingRig(), buffalo: new QuadRig('buffalo'), lion: new QuadRig('lion'), elephant: new QuadRig('elephant') };
    for (const k of ['buffalo', 'lion', 'elephant']) { const f = this.forms[k]; f.root.visible = false; w.scene.add(f.root); }
    this.T = Object.assign({}, QREST); this.F = Object.assign({}, QREST); this.lean = 0; this.side = 1; this.ph0 = 0; this.liftY = 0;
    return this.forms.king;
  }
  setForm(name) {
    const D = FORMS[name], rig = this.forms[D.key];
    if (this.rig !== rig) { this.rig.root.visible = false; this.rig = rig; }
    rig.root.visible = true; rig.root.scale.setScalar(rig.scale);
    this.form = name; this.def = D; this.quad = !!D.quad; this.radius = D.radius; this.height = rig.height * 0.95;
    this.clips = EC[D.rig] || {}; this.base = EB[D.rig];
    if (this.quad) { Object.assign(this.T, QREST); Object.assign(this.F, QREST); Object.assign(rig.P, QREST); this.fade = 1; }
    else { copyPose(this.pose, this.base); copyPose(this.from, this.base); copyPose(this.tgt, this.base); }
    this.poise = D.poise; this.guardHp = D.guard || 0; this.phase = D.phase || 1; this.ts = D.ts || 1; this.chained = false;
    this.next = null; this.pickT = 0; this.lastId = null; // a blow chosen by the last body is not this one's
    if (this.trail) { this.trail.clear(); this.trail.mesh.material.uniforms.uColor.value.set(D.trail); }
  }
  reset() {
    if (this.forms) { for (const k in this.forms) this.forms[k].root.visible = false; this.lastStand = false; this.setForm('king0'); }
    this.part = -1; this.crumbled2 = false;
    super.reset();
    if (this.forms) this.forms.king.root.scale.setScalar(this.forms.king.scale);
  }
  barFrac() { return Math.max(0, this.hp / TOTAL); }
  wake() {
    super.wake();
    const bar = this.w.hud.bossEl.lastElementChild;
    if (!bar.querySelector('.l7tick')) for (let i = 0; i < 4; i++) { // the bar in five parts, one for each body
      const s = document.createElement('span'); s.className = 'l7tick';
      s.style.cssText = `position:absolute;top:-3px;bottom:-3px;width:2px;left:${((1 - CUM[i]) * 100).toFixed(2)}%;background:rgba(240,215,150,.85);box-shadow:0 0 4px #000;pointer-events:none`;
      bar.appendChild(s);
    }
  }
  pick(dist) {
    const D = this.def, p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9, close = D.attacks.find((a) => a.close);
    if (close && (dist < D.closeR || (behind && dist < D.closeR + 1)) && this.lastId !== close.id && Math.random() < 0.7) return close;
    return Enemy.prototype.pick.call(this, dist);
  }
  // ---- damage: a body's end is a change, not a death ----
  takeHit(h) {
    if (this.dead || this.gone) return 'none';
    const w = this.w;
    if (this.lastStand) {
      if (this.invulnerable) { w.fx.sparks(h.point, _a.copy(h.dir).multiplyScalar(-1), 6, 3, [0.8, 0.8, 1]); w.audio.block(0.6); return 'blocked'; }
      this.finalBlow = true; this.hp = 0; this.rig.flash = 1;
      w.fx.sparks(h.point, h.dir, 30, 9, [2.2, 1.0, 0.35]); w.audio.hit(true, true); w.hitstop(0.25); w.shake(0.7);
      w.onEnemyHit(this, 1); this.die(h.dir); return 'killed';
    }
    if (this.state === 'change' || this.state === 'rise' || this.state === 'sit') this.invulnerable = true;
    const floor = this.part >= 0 ? TOTAL * (1 - CUM[this.part]) : TOTAL;
    const r = Enemy.prototype.takeHit.call(this, h);
    if (!this.invulnerable && this.part >= 0 && this.hp <= floor + 0.01) {
      this.hp = Math.max(0, floor);
      if (this.part < ORDER.length - 1) this.startChange(ORDER[this.part + 1]);
      else this.startLast();
    }
    return r;
  }
  die(dir) { if (!this.finalBlow) { this.hp = Math.max(this.hp, 0.01); return; } super.die(dir); }
  onPoiseBreak(h) {
    if (this.state === 'change' || this.lastStand) { this.poise = this.def.poise; return; }
    super.onPoiseBreak(h); this.stunDur = this.quad ? 2.4 : 2.6;
  }
  crash() { // at the summit's rim it pulls up, skidding, and wheels
    const A = this.cur; if (A && A.charge) this.t = Math.max(this.t, A.charge[1]);
    const w = this.w, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    w.shake(0.35); w.audio.slam(1.6);
    for (let i = 0; i < 16; i++) { const a = Math.random() * 6.283; w.fx.alpha.spawn({ x: this.pos.x + fx * 1.4 + Math.cos(a), y: this.pos.y + 0.3, z: this.pos.z + fz * 1.4 + Math.sin(a), vx: fx * 2 + Math.cos(a), vy: 0.6 + Math.random(), vz: fz * 2 + Math.sin(a), life: 1.4, s0: 0.5, s1: 2.2, r: 0.26, g: 0.22, b: 0.18, a: 0.22, drag: 1.4 }); }
  }
  startChange(next) {
    const w = this.w;
    this.release(); this.airborne = false; this.stunned = false; this.cur = null; this.knock.set(0, 0, 0);
    this.nextForm = next; this.swapped = false; this.invulnerable = true; this.dmgTaken = 1;
    this.setState('change', 0.1);
    w.audio.roar(); w.shake(0.6); w.hitstop(0.12);
    this._smoke(70, 1);
  }
  _smoke(n, k) { // a burst of smoke where he stands, embers in it: thick enough to hide one body going and another coming
    const w = this.w, p = this.pos;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, d = Math.random() * 2.0 * k, y = p.y + 0.4 + Math.random() * 4.2 * k, dark = 0.05 + Math.random() * 0.06;
      w.fx.alpha.spawn({ x: p.x + Math.cos(a) * d, y, z: p.z + Math.sin(a) * d, vx: Math.cos(a) * (0.6 + Math.random() * 1.8), vy: 0.8 + Math.random() * 1.8, vz: Math.sin(a) * (0.6 + Math.random() * 1.8), life: 2.2 + Math.random() * 1.8, s0: 2.2 * k, s1: 6.0 * k, r: dark, g: dark * 0.92, b: dark * 1.05, a: 0.62, drag: 0.9 });
      if (i % 3 === 0) w.fx.add.spawn({ x: p.x + Math.cos(a) * d * 0.6, y, z: p.z + Math.sin(a) * d * 0.6, vx: Math.cos(a) * 2.4, vy: 1 + Math.random() * 2.5, vz: Math.sin(a) * 2.4, life: 1.0 + Math.random() * 1.2, s0: 0.1, s1: 0.02, r: 1.7, g: 0.62, b: 0.18, grav: -0.3, drag: 0.7 });
    }
    w.fx.glow({ x: p.x, y: p.y + 2, z: p.z }, 6 * k, 1.4, 0.55, 0.18, 0.35, 0.5);
  }
  startLast() {
    const w = this.w;
    this.release(); this.airborne = false; this.stunned = false; this.cur = null; this.knock.set(0, 0, 0);
    this.lastStand = true; this.invulnerable = true; this.carcass = this.forms.buffalo; this.lastT = 0;
    this.setState('stun', 0.1); this.stunDur = 1e9; this.cutT = 6;
    // the king comes up out of the buffalo; he is what the blows land on now
    const k = this.forms.king; k.root.visible = true; this.rig = k; this.quad = false; this.clips = EC.mahisha; this.base = EB.mahisha; this.height = 4.6;
    copyPose(this.pose, this.clips.emerge.keys[0].p); copyPose(this.from, this.pose); this.fade = 1;
    w.audio.roar(); w.shake(0.5); this._smoke(30, 0.6);
    w.hud.hint(`Out of the fallen buffalo the king rises to the waist, sword in hand, and will not kneel. Strike him down.`, 7);
    w.bossBar(0.003, w.LV.bossKn + '  ·  ' + 'Mahiṣāsura, King of the Asuras');
  }

  update(dt) {
    const p = this.w.player, was = this.state, wasCur = this.cur;
    if (this.form === 'elephant' && this.state === 'fight' && this.cd <= 0 && !p.dead) { // it stamps when you stand behind it
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 4.4 && Math.abs(angDiff(this.yaw, yawOf(dx, dz))) > 1.6 && this.lastId !== 'trample' && Math.random() < dt * 1.0) this.startAttack(this.def.attacks[1], dd);
    }
    super.update(dt);
    if (this.lastStand && this.dead && !this.gone && this.t > 4.6) { // the buffalo goes to ash with him
      const c = this.carcass, k = (this.t - 4.6) / 1.6;
      if (!this.crumbled2) { this.crumbled2 = true; this.w.fx.crumble(c, 200); }
      c.root.scale.setScalar(c.scale * Math.max(0.02, 1 - k)); if (k >= 1) c.root.visible = false;
    }
    if (this.gone || this.dead) return;
    // the second run of a pair (the enraged buffalo), or a second spring (the lion)
    if (was === 'attack' && this.state === 'fight' && wasCur && !this.chained && !p.dead) {
      const dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (this.form === 'buffalo2' && wasCur.charge && Math.random() < 0.4) { this.chained = true; this.startAttack(this.def.again, dist); }
      else if (this.form === 'lion' && wasCur.id === 'pounce' && dist > 5.5 && Math.random() < 0.15) { this.chained = true; this.startAttack(this.def.attacks[1], dist); }
    } else if (this.state !== 'attack') this.chained = false;
  }
  updateExtra(dt, dist, toP) {
    const w = this.w;
    if (this.state === 'rise') {
      if (this.t > 0.8 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.9 * dt);
      if (!this.evRise && this.t > 2.45) { this.evRise = true; w.audio.roar(); w.shake(0.7); w.fx.ring(this.pos, 5, 60); }
      if (this.t >= 3.6) { this.evRise = false; this.startChange(ORDER[0]); }
    } else if (this.state === 'change') {
      this.yaw = turnToward(this.yaw, toP, 2.5 * dt);
      if (Math.random() < dt * 30) this._smoke(2, 0.8);
      if (!this.swapped && this.t > 0.55) {
        this.swapped = true; this.part++; this.setForm(this.nextForm);
        const D = this.def; w.bossBar(this.barFrac(), w.LV.bossKn + '  ·  ' + D.name);
        if (this.part === ORDER.length - 1) w.onBossPhase(2);
        else if (D.hint) w.hud.hint(fillGlyphs(D.hint, GLYPH[w.input.device]), 7);
        this._smoke(40, 1.1);
      }
      if (this.t >= 2.3) { this.invulnerable = false; this.cd = 0.4; this.setState('fight', 0.2); }
    } else if (this.state === 'stun') {
      if (this.lastStand) {
        if (this.t > 1.5) this.invulnerable = false;
        this.yaw = turnToward(this.yaw, toP, 0.6 * dt);
      } else if (this.t >= (this.stunDur || 2.6)) { this.stunned = false; this.cd = 0.25; this.poise = this.def.poise; this.setState('fight', 0.15); }
    }
  }
  animExtra(P) {
    const C = this.clips;
    if (this.state === 'change') sample(C.roar, Math.max(0, this.t - 0.6), P);
    else super.animExtra(P);
  }
  _animate(dt, speed) {
    if (this.lastStand) return this._animateLast(dt);
    if (this.quad) quadAnimate(this, dt, speed); else super._animate(dt, speed);
    if (this.state === 'change' && this.swapped) { const k = smooth(sat((this.t - 0.55) / 0.45)); this.rig.root.scale.setScalar(this.rig.scale * lerp(0.6, 1, k)); }
  }
  startAttack(A, dist) { this.side = -this.side; super.startAttack(A, dist); }
  _animateLast(dt) {
    const c = this.carcass, king = this.rig, st = this.state, t = this.t, dead = this.dead;
    // the buffalo: down for the last time (on its own clock: the king's states come and go above it)
    this.lastT = (this.lastT || 0) + dt;
    this.rig = c; this.state = 'last'; this.dead = false; this.t = this.lastT; quadAnimate(this, dt, 0); this.state = st; this.dead = dead; this.t = t; this.rig = king;
    // the king, half out of it
    const C = this.clips;
    if (this.dead) sample(C.fallen, this.t, this.tgt); else sample(C.emerge, this.t, this.tgt);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / Math.max(0.001, this.fadeDur)); lerpPose(this.pose, this.from, this.tgt, smooth(this.fade)); } else copyPose(this.pose, this.tgt);
    let s = king.scale * 0.85; const rise = smooth(sat(this.lastT / 1.2));
    if (this.dead && this.t > 4.6) s *= Math.max(0.02, 1 - (this.t - 4.6) / 1.6);
    king.root.scale.setScalar(s);
    king.root.position.set(c.hump.x, c.hump.y - king.hipH * king.scale * 0.85 * lerp(1.5, 1.05, rise), c.hump.z);
    king.root.rotation.y = this.yaw;
    king.apply(this.pose); king.updateFlash(dt);
  }
  aura(dt) {
    const w = this.w, rig = this.rig;
    if (this.dead) return;
    const hot = this.form === 'buffalo2' && !this.lastStand;
    if (hot) {
      if (rig.hump) for (let i = 0; i < 2; i++) { _a.lerpVectors(rig.rump, rig.hump, Math.random() * 1.2); w.fx.fire(_a, 0.45, dt, 36); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff5a1a, intensity: 34, dist: 20, on: true, prio: 3 });
      this.bladeLight.on = true; if (rig.hump) this.bladeLight.pos.copy(rig.hump).y += 0.8;
    } else if (this.bladeLight) this.bladeLight.on = false;
    const blowing = this.state === 'attack' && this.cur.blow && this.t > this.cur.charge[1] + 0.3;
    if (this.awake && this.quad && Math.random() < dt * (blowing ? 22 : 4)) w.fx.smoke(rig.wTip, blowing ? 0.6 : 0.35, 0.3, blowing ? 0.22 : 0.12); // breath in the cold air
  }
}
BOSSES.mahisha = Mahisha;
export { TOTAL, ORDER, CUM };
