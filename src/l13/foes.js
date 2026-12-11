// Śumbha, king of the three worlds, alone in the city he took. First half: he goes through his weapons and each poise break
// shatters what he holds; he takes up the next (bow → sword and shield → mace → bare hands). Second half: the court
// rises, and the broken weapons come back to him as fire; he fights with all of them at once. He has six arms: the two
// in front strike, and each of the four behind carries a weapon the front pair is not using (makeRig, `arms`).
import * as THREE from 'three';
import { Boss, EDEF, BOSSES } from '../enemies.js';
import { Rig, KINDS, Ribbon, makeWeapon, makeShield, mergeJointMeshes } from '../rig.js';
import { summitHead, summitDress } from './sculpt.js';
import { EC, EB, clip, sample, R, P, stag } from '../anims.js';
import { sat, smooth, angDiff, turnToward, yawOf, clamp } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _q = new THREE.Quaternion();
const rand = (a, b) => a + Math.random() * (b - a);

KINDS.shumbha = {
  scale: 2.06, limb: 1.2, torso: 1.18, shoulder: 1.32, arm: 1.08, leg: 1.0, hunch: 0,
  skin: 0x332e40, cloth: 0x4e1018, cloth2: 0xd8ceb6, gold: 0xe2b24c, steel: 0xc9ced8, hair: 0x0a0a0c, eye: 0xffd890,
  weapon: 'bow', shield: null, head: 'crown', boss: true, armor: true, dhoti: 1.04, look: { head: summitHead, costume: summitDress },
};

// ---------------- poses ----------------
const B_BOW = P({ hipYaw: -28, spYaw: -12, hdYaw: 36, hipY: -0.08, rAz: 34, rEl: -62, rR: 0.86, bAz: 0, bEl: -40, lAz: 30, lEl: -38, lR: 0.86, sAz: 60, sEl: 30, fLz: 0.2, fRz: -0.16, fLx: 0.22, fRx: -0.22 });
const B_SWORD = P({ hipYaw: -24, spYaw: -12, hdYaw: 34, hipY: -0.1, rAz: 58, rEl: -34, rR: 0.72, bAz: 24, bEl: 38, lAz: -16, lEl: -14, lR: 0.56, sAz: 0, sEl: 0, fLz: 0.22, fRz: -0.2, fLx: 0.24, fRx: -0.24 });
const B_MACE = P({ hipYaw: -10, spYaw: -6, hdYaw: 14, hipY: -0.1, fLx: 0.26, fRx: -0.26, fLz: 0.14, fRz: -0.12, rAz: 45, rEl: -22, rR: 0.55, bAz: 150, bEl: 55, lAz: 35, lEl: -55, lR: 0.85, sAz: 60 });
const B_HANDS = P({ hipYaw: -20, spYaw: -10, hdYaw: 28, hipY: -0.15, spPitch: 8, rAz: 34, rEl: -12, rR: 0.48, bAz: 0, bEl: 70, lAz: 8, lEl: -6, lR: 0.52, sAz: 40, sEl: 40, fLz: 0.24, fRz: -0.2, fLx: 0.26, fRx: -0.26 });
const STAND = { hipY: -0.03, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: -2, hdPitch: -8, fLz: 0.06, fRz: -0.06, fLx: 0.2, fRx: -0.2, rAz: 30, rEl: -66, rR: 0.86, bAz: 0, bEl: -60, lAz: 22, lEl: -62, lR: 0.86, sAz: 60, sEl: 20 };
EB.shumbha = B_BOW;

// ---------------- clips ----------------
{
  const b = B_BOW, o = { base: b }, C0 = EC.boss, CT = EC.trishira;
  const nock = (t, e = 'out') => ({ t, e, hipYaw: -62, spYaw: -16, hdYaw: 78, hipY: -0.12, lAz: 0, lEl: 4, lR: 0.98, sAz: 0, sEl: 90, rAz: -4, rEl: 8, rR: 0.98, bAz: 0, bEl: 0, fLz: 0.26, fRz: -0.24 });
  const drawn = (t, e = 'io') => ({ t, e, rAz: -6, rEl: 20, rR: 0.46, spYaw: -22 });
  const loose = (t) => ({ t, e: 'snap', rAz: 24, rEl: 26, rR: 0.42, spYaw: -14 });
  const hands = { base: B_HANDS }, sword = { base: B_SWORD }, mace = { base: B_MACE };
  EC.shumbha = {
    stag: stag(B_SWORD),
    sit: P(Object.assign({}, b, STAND)),
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, STAND),
      { t: 0.9, e: 'io', hdPitch: 2, hdYaw: 40 },
      { t: 2.0, e: 'io', hipY: -0.1, hdYaw: 10, spPitch: -4, fLz: 0.2, fRz: -0.16, fLx: 0.24, fRx: -0.24, lAz: 30, lEl: -20, lR: 0.9, sAz: 60, sEl: 30 },
      { t: 2.5, e: 'out', spPitch: -20, hdPitch: -30, lAz: 40, lEl: 70, lR: 0.95, sEl: 80, rAz: 70, rEl: 30, rR: 0.9 },
      { t: 3.3, e: 'lin' },
      R(3.9, b),
    ], o),
    roar: clip([
      { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, bAz: 40, bEl: -60, lAz: 40, lEl: -50, lR: 0.7 },
      { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -26, hdPitch: -36, rAz: 105, rEl: 22, rR: 0.95, bAz: 120, bEl: 30, lAz: 105, lEl: 22, lR: 0.95, fLx: 0.32, fRx: -0.32 },
      { t: 1.9, e: 'lin' },
      R(2.5, B_SWORD),
    ], sword),
    stun: C0.stun,
    // the king goes down on one knee, turns his face to the east, and is ash before the sun is clear of the cloud
    death: clip([
      { t: 0.3, e: 'out', spPitch: -24, hdPitch: -26, hipY: -0.18, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 62, rEl: -42, rR: 0.9, bAz: 90, bEl: -40, lAz: 55, lEl: -45, lR: 0.9 },
      { t: 1.2, e: 'io', hipY: -0.6, spPitch: 22, hdPitch: 34, fLz: 0.36, fRz: -0.34, fLx: 0.2, fRx: -0.2, rAz: 18, rEl: -64, rR: 0.82, bAz: 0, bEl: -80, lAz: 40, lEl: -38, lR: 0.66 },
      { t: 2.2, e: 'lin', hdPitch: 30 },
      { t: 3.4, e: 'io', spPitch: 6, hdPitch: -16 },
      { t: 8, e: 'lin' },
    ], o),
    // ---- the bow ----
    loose: clip([nock(0.32), { t: 0.5, e: 'io' }, drawn(0.95), { t: 1.02, e: 'lin' }, loose(1.08), { t: 1.25, e: 'lin' }, R(1.6, b)], o),
    volley: clip([nock(0.3), drawn(0.85), loose(0.95), nock(1.08, 'io'), drawn(1.25), loose(1.35), nock(1.48, 'io'), drawn(1.65), loose(1.75), { t: 1.95, e: 'lin' }, R(2.4, b)], o),
    great: clip([nock(0.4), { t: 0.6, e: 'io' }, Object.assign(drawn(1.3), { rR: 0.38, spYaw: -26, hipY: -0.18 }), { t: 1.75, e: 'lin', rR: 0.36 }, loose(1.82), { t: 2.05, e: 'lin' }, R(2.5, b)], o),
    bash: clip([
      { t: 0.3, e: 'out', hipYaw: 30, spYaw: 40, hdYaw: -30, lAz: 110, lEl: 0, lR: 0.7, sAz: 120, sEl: 40, rAz: 40, rEl: -40 },
      { t: 0.5, e: 'io', spYaw: 46, lAz: 118 },
      { t: 0.6, e: 'in', hipYaw: -10, spYaw: -10, spPitch: 22, hdYaw: 10, hipY: -0.35, lAz: 20, lEl: -33, lR: 1.0, hipZ: 0.21, fLz: 0.42 },
      { t: 0.7, e: 'lin', spYaw: -44, lAz: -50, lEl: -33, lR: 0.95 },
      { t: 0.95, e: 'out', lAz: -60 },
      R(1.3, b),
    ], o),
    kick: clip([
      { t: 0.3, e: 'out', hipY: -0.05, spPitch: -10, fLz: 0.5, fLy: 0.55, hipRoll: 6, rAz: 60, rEl: -20, lAz: 40, lEl: -10, lR: 0.8 },
      { t: 0.46, e: 'io', fLy: 0.6, fLz: 0.6 },
      { t: 0.54, e: 'in', hipY: -0.2, spPitch: 14, fLy: 0, fLz: 0.4, hipRoll: -4 },
      { t: 0.8, e: 'lin' },
      R(1.2, b),
    ], o),
    leap: clip([ // springs back out of reach and looses as he lands
      { t: 0.22, e: 'out', hipY: -0.4, spPitch: 20, rAz: 40, rEl: -50, lAz: 30, lEl: -30 },
      { t: 0.45, e: 'out', bodyY: 0.9, hipY: -0.1, spPitch: -14, fLy: 0.25, fRy: 0.3, fLz: 0.3, fRz: 0.1 },
      { t: 0.72, e: 'in', bodyY: 0, hipY: -0.36, spPitch: 10, fLy: 0, fRy: 0, fLz: 0.26, fRz: -0.24 },
      nock(0.9), drawn(1.2), loose(1.28), { t: 1.45, e: 'lin' }, R(1.9, b),
    ], o),
    // ---- the sword and shield ----
    cut: C0.sweep, cuts: C0.combo,
    thrust: CT.thrust,
    plunge: CT.plunge,
    sbash: clip([
      { t: 0.28, e: 'out', hipYaw: -30, spYaw: -24, hdYaw: 30, lAz: -30, lEl: -10, lR: 0.4, sAz: 0, sEl: 0, rAz: 70, rEl: -30 },
      { t: 0.46, e: 'io', lR: 0.36 },
      { t: 0.54, e: 'snap', hipYaw: 4, spYaw: 14, spPitch: 26, hdYaw: -6, hipY: -0.37, hipZ: 0.24, fLz: 0.5, lAz: 6, lEl: -35, lR: 1.0 },
      { t: 0.8, e: 'lin' },
      R(1.15, B_SWORD),
    ], sword),
    // ---- the mace ----
    smash: C0.slam, whirl: CT.spin, quake: C0.leap, stomp: C0.stomp,
    swing: clip([
      { t: 0.4, e: 'out', hipYaw: -30, spYaw: -46, hdYaw: 70, rAz: 115, rEl: 10, rR: 0.85, bAz: 165, bEl: 15, lAz: -20, lEl: 0, lR: 0.6 },
      { t: 0.77, e: 'io', spYaw: -54, rAz: 124 },
      { t: 0.88, e: 'in', hipYaw: 0, spYaw: 10, spPitch: 22, hdYaw: -10, hipY: -0.37, rAz: 10, rEl: -35, rR: 1, bAz: 5, bEl: -7, hipZ: 0.22, fLz: 0.4 },
      { t: 0.98, e: 'lin', hipYaw: 16, spYaw: 56, hdYaw: -60, rAz: -65, rEl: -32, bAz: -115, bEl: -12 },
      { t: 1.38, e: 'out', rAz: -80, bAz: -150 },
      R(1.95, B_MACE),
    ], mace),
    // ---- bare hands ----
    jabs: clip([
      { t: 0.22, e: 'out', hipYaw: -26, spYaw: -24, lAz: 20, lEl: 6, lR: 0.42, rAz: 40, rEl: -6, rR: 0.44 },
      { t: 0.36, e: 'in', spYaw: -28 },
      { t: 0.44, e: 'snap', hipYaw: -10, spYaw: 6, spPitch: 24, hipY: -0.34, lAz: 0, lEl: -38, lR: 1.0, hipZ: 0.21, fLz: 0.36 },
      { t: 0.56, e: 'io', lAz: 10, lEl: -4, lR: 0.5, spYaw: -10 },
      { t: 0.68, e: 'snap', hipYaw: 14, spYaw: 34, hdYaw: -20, rAz: -2, rEl: -38, rR: 1.0, hipZ: 0.24, fRz: 0.1 },
      { t: 0.85, e: 'out' },
      R(1.15, B_HANDS),
    ], hands),
    hook: clip([
      { t: 0.4, e: 'out', hipYaw: -40, spYaw: -50, hdYaw: 60, hipY: -0.22, rAz: 110, rEl: 10, rR: 0.6, bAz: 60, bEl: 60, lAz: 20, lEl: 0, lR: 0.5 },
      { t: 0.68, e: 'io', spYaw: -56, rAz: 118 },
      { t: 0.76, e: 'in', hipYaw: 0, spYaw: 0, spPitch: 24, hdYaw: 0, hipY: -0.38, rAz: 30, rEl: -35, rR: 1.0, hipZ: 0.22, fLz: 0.46 },
      { t: 0.86, e: 'lin', hipYaw: 20, spYaw: 50, hdYaw: -40, rAz: -40, rEl: -33, rR: 0.9 },
      { t: 1.1, e: 'out' },
      R(1.5, B_HANDS),
    ], hands),
    rush: clip([
      { t: 0.4, e: 'out', hipY: -0.32, spPitch: 30, hdPitch: -30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: -30, rR: 0.6, lAz: 60, lEl: -10, lR: 0.5, fLz: 0.36, fRz: -0.36 },
      { t: 0.72, e: 'io', hipY: -0.36 },
      { t: 0.8, e: 'snap', hipY: -0.26, spPitch: 36, spYaw: -24, lAz: 10, lEl: 10, lR: 0.4, fLz: 0.5, fRz: -0.4 },
      { t: 1.32, e: 'lin' },
      R(2.0, B_HANDS),
    ], hands),
    pound: clip([ // both fists into the stone
      { t: 0.5, e: 'out', spPitch: -20, hipY: -0.05, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 108, rR: 0.85, bAz: 0, bEl: 120, lAz: 18, lEl: 108, lR: 0.85 },
      { t: 0.86, e: 'io', spPitch: -26, rEl: 116, lEl: 116 },
      { t: 0.94, e: 'in', spPitch: 10, rEl: 40, lEl: 40, hipZ: 0.1 },
      { t: 1.02, e: 'lin', spPitch: 48, hipY: -0.42, hipZ: 0.18, rAz: 8, rEl: -50, rR: 0.95, lAz: 8, lEl: -50, lR: 0.95, fLz: 0.4 },
      { t: 1.5, e: 'out' },
      R(1.9, B_HANDS),
    ], hands),
  };
  EC.shumbha.kick2 = C0.stomp;
  // the second half's own move: a cut with the sword, the mace brought down where you rolled to, an arrow as you rise
  EC.shumbha.arsenal = clip([
    { t: 0.26, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 80, hipY: -0.17, rAz: 120, rEl: 10, rR: 0.85, bAz: 170, bEl: 12, lAz: -10, lEl: -10, lR: 0.6 },
    { t: 0.5, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
    { t: 0.58, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 22, hdYaw: -6, hipY: -0.37, rAz: 20, rEl: -34, rR: 1, bAz: 15, bEl: -7, hipZ: 0.2, fLz: 0.45 },
    { t: 0.7, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -30, bAz: -118, bEl: -12 },
    { t: 0.95, e: 'out', rAz: -80, bAz: -150 },
    { t: 1.3, e: 'out', spPitch: -20, hipY: -0.06, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 105, rR: 0.85, bAz: 8, bEl: 150, lAz: 10, lEl: 95, lR: 0.8, hipZ: 0, fLz: 0.2 },
    { t: 1.58, e: 'io', spPitch: -26, rEl: 116, bEl: 164, lEl: 105 },
    { t: 1.66, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
    { t: 1.76, e: 'lin', spPitch: 42, hipY: -0.38, hipZ: 0.25, rAz: -16, rEl: -40, bAz: 0, bEl: -25, lAz: 5, lEl: -35, lR: 0.9, fLz: 0.45 },
    { t: 2.05, e: 'out' },
    nock(2.4, 'io'), drawn(2.76), loose(2.86), { t: 3.05, e: 'lin' },
    R(3.6, B_SWORD),
  ], sword);
}

// ---------------- the attack tables ----------------
// Arrival health is 388. The weapon stages below share the melee damage multiplier set on reset.
const ARROW = { dmg: 23, speed: 25, size: 2.4 };
const SETS = [
  [ // the bow: he keeps his distance and looses; up close he strikes with the bow or kicks you away
    { id: 'loose', arm: 'bow', dur: 1.6, act: [], range: 30, min: 3.2, track: 1.0, shots: [1.06], arrow: ARROW, cd: [0.7, 1.3], w: 2 },
    { id: 'volley', arm: 'bow', dur: 2.4, act: [], range: 24, min: 4.5, track: 1.8, shots: [0.95, 1.35, 1.75], arrow: { dmg: 18, speed: 26, size: 2.2 }, cd: [0.9, 1.5], w: 1.1 },
    { id: 'great', arm: 'bow', dur: 2.5, act: [], range: 30, min: 6, track: 1.7, shots: [1.82], arrow: { dmg: 54, speed: 34, size: 3.4, glow: [0.6, 1.8] }, cd: [0.9, 1.5], w: 0.8 },
    { id: 'bash', arm: 'bow', dur: 1.3, act: [[0.58, 0.74]], hands: ['L'], dmg: 76, stam: 40, range: 3.6, track: 0.52, lunge: [[0.55, 0.72, 1.3]], cd: [0.5, 1.0], w: 2.2, kb: 6 },
    { id: 'kick', arm: 'bow', dur: 1.2, act: [], range: 2.9, track: 0.12, aoe: { t: 0.55, r: 3.0, dmg: 42, stam: 36, at: 'self', kb: 11 }, cd: [0.6, 1.1], w: 0, close: true },
    { id: 'leap', arm: 'bow', dur: 1.9, act: [], range: 6.0, track: 0.3, hop: [0.25, 0.72, -7.5], air: [0.3, 0.7], shots: [1.28], arrow: ARROW, cd: [0.6, 1.2], w: 2.6 },
  ],
  [ // the sword and shield
    { id: 'cut', arm: 'sword', dur: 1.8, act: [[0.77, 0.96]], dmg: 84, stam: 46, range: 4.9, track: 0.68, lunge: [[0.72, 0.93, 1.7]], cd: [0.8, 1.5], w: 2, kb: 6.5 },
    { id: 'cuts', arm: 'sword', dur: 2.55, act: [[0.77, 0.96], [1.47, 1.66]], dmg: 70, stam: 42, range: 4.9, track: 0.68, track2: [1.0, 1.42], lunge: [[0.72, 0.93, 1.7], [1.44, 1.63, 1.9]], cd: [1.0, 1.6], w: 1.8, kb: 6 },
    { id: 'thrust', arm: 'sword', dur: 1.7, act: [[0.74, 0.92]], dmg: 88, stam: 44, range: 6.2, track: 0.66, lunge: [[0.68, 0.88, 2.8]], cd: [0.8, 1.5], w: 1.6, kb: 7 },
    { id: 'plunge', arm: 'sword', dur: 2.4, act: [], range: 15, min: 7.2, track: 0.55, leap: [0.6, 1.2], air: [0.62, 1.15], aoe: { t: 1.2, r: 3.5, dmg: 96, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 2.4 },
    { id: 'sbash', arm: 'sword', dur: 1.15, act: [[0.52, 0.66]], hands: ['L'], dmg: 58, stam: 50, range: 3.0, track: 0.4, lunge: [[0.48, 0.64, 1.4]], cd: [0.6, 1.1], w: 0, kb: 9, close: true },
  ],
  [ // the mace: slow, and the ground breaks where it lands
    { id: 'smash', arm: 'mace', dur: 2.35, act: [[1.07, 1.21]], dmg: 84, stam: 70, range: 5.4, track: 0.96, lunge: [[1.04, 1.19, 1.3]], aoe: { t: 1.19, r: 2.9, dmg: 52, stam: 50, at: 'tip', kb: 7 }, cd: [0.9, 1.6], w: 2, kb: 7, heavyHit: true },
    { id: 'swing', arm: 'mace', dur: 1.95, act: [[0.83, 1.01]], dmg: 84, stam: 52, range: 5.2, track: 0.76, lunge: [[0.8, 0.98, 1.0]], cd: [0.9, 1.5], w: 1.8, kb: 8 },
    { id: 'whirl', arm: 'mace', dur: 2.2, act: [[0.94, 1.36]], dmg: 80, stam: 52, range: 4.7, track: 0.84, lunge: [[0.7, 0.9, 1.4]], spin: [0.94, 1.36, Math.PI * 2], cd: [1.0, 1.6], w: 1.5, kb: 8 },
    { id: 'quake', arm: 'mace', dur: 2.3, act: [], range: 17, min: 7.5, track: 0.5, leap: [0.55, 1.15], air: [0.58, 1.1], aoe: { t: 1.15, r: 4.2, dmg: 100, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 2.6 },
    { id: 'stomp', arm: 'mace', dur: 1.2, act: [], range: 2.9, track: 0.1, aoe: { t: 0.55, r: 3.1, dmg: 30, stam: 34, at: 'self', kb: 9 }, cd: [0.7, 1.2], w: 0, close: true },
  ],
  [ // bare hands: quick, close, and a run that no shield turns
    { id: 'jabs', arm: 'hands', dur: 1.15, act: [[0.4, 0.5], [0.64, 0.74]], hands: ['L', 'R'], dmg: 50, stam: 30, range: 3.0, track: 0.36, track2: [0.48, 0.6], lunge: [[0.34, 0.48, 1.0], [0.58, 0.72, 1.0]], cd: [0.5, 1.0], w: 2.2, kb: 3 },
    { id: 'hook', arm: 'hands', dur: 1.5, act: [[0.74, 0.88]], dmg: 86, stam: 48, range: 3.6, track: 0.64, lunge: [[0.68, 0.86, 2.2]], cd: [0.7, 1.3], w: 1.8, kb: 7 },
    { id: 'rush', arm: 'hands', dur: 2.0, act: [], range: 13, min: 4, track: 0.7, charge: [0.8, 1.32, 12], body: [1.3, 0.8], dmg: 58, stam: 80, cd: [1.0, 1.6], w: 1.2, kb: 9, heavyHit: true, unblockable: true },
    { id: 'pound', arm: 'hands', dur: 1.9, act: [], range: 3.8, track: 0.5, aoe: { t: 1.02, r: 3.6, dmg: 72, stam: 60, at: 'self', kb: 8, heavyHit: true }, cd: [0.9, 1.5], w: 1.2 },
    { id: 'kick2', arm: 'hands', dur: 1.2, act: [], range: 2.9, track: 0.1, aoe: { t: 0.55, r: 3.1, dmg: 30, stam: 34, at: 'self', kb: 9 }, cd: [0.6, 1.1], w: 0, close: true },
  ],
];
// the second half: everything at once
const pickIds = (ids) => ids.map((id) => SETS.flat().find((a) => a.id === id));
const ALL = pickIds(['cut', 'cuts', 'thrust', 'smash', 'whirl', 'quake', 'jabs', 'hook', 'rush', 'stomp']).map((a) => (a.id === 'rush' ? { ...a, w: 0.75 } : a)).concat([ // the bow only in the arsenal
  { id: 'arsenal', arm: 'sword', arms: [[1.02, 'mace'], [2.12, 'bow']], dur: 3.6, act: [[0.56, 0.72], [1.64, 1.78]], dmg: 72, stam: 50, range: 4.8, track: 0.5, track2: [0.8, 1.5], track3: [2.1, 2.84],
    lunge: [[0.52, 0.7, 1.4], [1.6, 1.76, 1.3]], aoe: { t: 1.78, r: 2.9, dmg: 50, stam: 46, at: 'tip', kb: 7 }, shots: [2.86], arrow: { dmg: 42, speed: 28, size: 2.6 }, cd: [1.0, 1.6], w: 2.4, kb: 6 },
]);
const STAGE_BASE = [B_BOW, B_SWORD, B_MACE, B_HANDS];
// The next weapon kindles even while it is in a rear hand. Light leaves the previous one after its strike.
const ARSENAL_LIGHT = [
  ['sword', 0, 0.16, 0.72, 0.81],
  ['mace', 0.81, 1.00, 1.78, 1.95],
  ['bow', 1.95, 2.12, 2.86, 3.14],
];

function kindledWeapon(ghost) {
  // Blend back into the same additive ghost. At full strength, hot facets and a dark edge
  // hold the weapon's silhouette over the bright cloud, using the existing mesh and normals.
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { heat: { value: 0 }, ghost: { value: ghost.color }, ghostOpacity: { value: ghost.opacity } }]),
    fog: true, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vFacing, vEye;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vEye = -mvPosition.xyz;
        vFacing = normalMatrix * normal;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 vFacing, vEye;
      uniform float heat, ghostOpacity;
      uniform vec3 ghost;
      void main() {
        vec3 n = normalize(vFacing);
        float front = abs(dot(n, normalize(vEye)));
        float bevel = smoothstep(0.18, 0.75, front);
        float spark = pow(max(dot(n, vec3(-0.40, 0.56, 0.72)), 0.0), 6.0);
        vec3 ember = mix(vec3(0.040, 0.009, 0.012), vec3(0.78, 0.13, 0.020) + spark * vec3(1.58, 0.78, 0.17), bevel);
        gl_FragColor = vec4(mix(ghost, ember, heat), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        gl_FragColor.rgb *= mix(ghostOpacity, 0.96, heat);
        gl_FragColor.a = 0.96 * heat;
      }`,
  });
}

EDEF.shumbha = {
  rig: 'shumbha', name: 'Śumbha, King of the Three Worlds', hp: 2590, speed: 3.3, walk: 1.6, turn: 3.8, radius: 1.05, aggro: 99, poise: 270, tejas: 6000,
  circle: [4.8, 6.6], hitR: 0.36, heavy: true, boss: true, trail: 0xffd28a, voice: [50, true],
  attacks: SETS[1],
};

// ---------------- the king ----------------
export class Shumbha extends Boss {
  constructor(...args) {
    super(...args);
    // A material's UUID draws from Math.random. Let Enemy pick its starting footwork first.
    this.arsenalGlow = kindledWeapon(this.ghost);
  }
  makeRig() {
    const rig = new Rig('shumbha'), M = rig.M;
    rig.armR.hand.remove(rig.weapon);
    const W = this.W = {};
    const mk = (k, g, len, base) => { mergeJointMeshes(g); W[k] = { g, len, base, mats: [] }; g.traverse((o) => { if (o.isMesh) W[k].mats.push([o, o.material]); }); return W[k]; };
    { const g = new THREE.Group(), bow = makeShield('bow', M); bow.scale.setScalar(1.35); g.add(bow); mk('bow', g, 0.12, -0.05).contact = bow; }
    { const g = makeWeapon('khanda', M); mk('sword', g, g.userData.len, g.userData.base); }
    { const g = new THREE.Group(), s = makeShield('dhal', M); s.scale.setScalar(0.85); g.add(s); mk('shield', g, 0, 0).contact = s; }
    { const g = makeWeapon('gada', M); mk('mace', g, g.userData.len, g.userData.base); }
    // Four more arms behind his own two (note fb-0019): an upper pair raised, a lower pair held out. Each carries the
    // weapon the two in front are not using; an arm whose weapon is in front, or broken, shows an empty fist. They are
    // for show: his blows are still struck with the front pair.
    const X = this.arms = {}, L = KINDS.shumbha.limb, sh = rig.armL.up.position, fist = rig.fistGeo;
    const limb = (len, r0, r1) => { const g = new THREE.CylinderGeometry(r0, r1, len, 10); g.translate(0, -len / 2, 0); return g; };
    const mkArm = (key, sx, at, rest, bend) => { // sx: -1 his right, 1 his left; rest/bend: shoulder and elbow turns [x, z] for the right side
      const up = new THREE.Group(); up.position.set(sx * sh.x * at[0], sh.y + at[1], at[2]); rig.chest.add(up);
      up.add(new THREE.Mesh(new THREE.SphereGeometry(0.07 * L, 10, 8), M.skin), new THREE.Mesh(limb(rig.armU, 0.062 * L, 0.05 * L), M.skin));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066 * L, 0.012, 6, 16), M.gold); ring.position.y = -rig.armU * 0.36; ring.rotation.x = Math.PI / 2; up.add(ring);
      const fo = new THREE.Group(); fo.position.y = -rig.armU; up.add(fo);
      fo.add(new THREE.Mesh(new THREE.SphereGeometry(0.053 * L, 10, 8), M.skin), new THREE.Mesh(limb(rig.armF, 0.05 * L, 0.04 * L), M.skin));
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0435 * L, 0.038 * L, 0.058, 12), M.gold); cuff.position.y = -rig.armF + 0.075; fo.add(cuff);
      const hand = new THREE.Group(); hand.position.y = -rig.armF; fo.add(hand); hand.add(new THREE.Mesh(fist, M.skin));
      up.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      X[key] = { up, fo, hand, sx, rest, bend, ph: Object.keys(X).length * 1.7 };
    };
    mkArm('ur', -1, [0.86, 0.0, -0.1], [-0.25, -2.0], [0, -0.85]);  // upper right: the mace, held high
    mkArm('ul', 1, [0.86, 0.0, -0.1], [-0.25, -2.0], [-0.6, 0.2]);  // upper left: the bow, its forearm level and forward as a bow arm is
    mkArm('lr', -1, [0.8, -0.15, -0.07], [-0.3, -1.0], [-0.7, 0]);  // lower right: the sword, low and wide
    mkArm('ll', 1, [0.8, -0.15, -0.07], [-0.3, -1.0], [-0.7, 0]);   // lower left: the shield
    // where each one is: in the front hands (hold), or in the hand of its own arm (stow)
    W.bow.hold = [rig.armL.hand, [0, 0, 0], [0, 0, 0]]; W.bow.stow = [X.ul.hand, [0, 0, 0.675], [Math.PI, 0, -Math.PI / 2]]; // the middle of the stave in the fist (the bow's own origin is at its string), upright, its belly out to his side so that it reads as a bow from in front
    W.sword.hold = [rig.armR.hand, [0, 0, 0], [0, 0, 0]]; W.sword.stow = [X.lr.hand, [0, 0, 0], [0.35, -0.45, 0]];
    W.shield.hold = [rig.armL.fo, [0, -rig.armF * 0.62, 0.09], [0, 0, 0]]; W.shield.stow = [X.ll.fo, [0, -rig.armF * 0.62, 0.09], [0, 0, 0]];
    W.mace.hold = [rig.armR.hand, [0, 0, 0], [0, 0, 0]]; W.mace.stow = [X.ur.hand, [0, 0, 0], [0.7, 0, 0]];
    // a quiver on his back for as long as he has a bow
    const qv = this.quiver = new THREE.Group(); qv.position.set(0.12, 0.22, -0.2); qv.rotation.set(0.25, 0, -0.35); rig.chest.add(qv);
    const qm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 8), M.leather); qv.add(qm);
    for (let i = 0; i < 5; i++) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 4), M.dark); a.position.set(Math.cos(i * 1.3) * 0.035, 0.36, Math.sin(i * 1.3) * 0.035); qv.add(a); const f = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.08, 3), M.cloth2); f.position.set(a.position.x, 0.5, a.position.z); qv.add(f); }
    mergeJointMeshes(qv);
    // the fire his weapons come back as
    this.ghost = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.46, 0.2), transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending });
    // a torn royal cloak from the shoulders
    this.cape = [new Ribbon(this.w.scene, 0x5a1020, 10, 0.27, 0.62), new Ribbon(this.w.scene, 0x6e1420, 9, 0.27, 0.55)];
    return rig;
  }
  _place(k, where) { const w = this.W[k], [par, p, r] = where; par.add(w.g); w.g.position.set(...p); w.g.rotation.set(...r); w.g.scale.setScalar(1); w.g.visible = true; }
  _ghost(k, on) {
    const spirit = k === this.arsenalWeapon ? this.arsenalGlow : this.ghost;
    for (const [m, mat] of this.W[k].mats) m.material = on ? spirit : mat;
  }
  _lightArsenal(t) {
    const beat = ARSENAL_LIGHT.find(([, begin, , , end]) => begin <= t && t < end);
    const weapon = beat?.[0];
    if (weapon !== this.arsenalWeapon) {
      const old = this.arsenalWeapon;
      this.arsenalWeapon = weapon;
      if (old) this._ghost(old, this.phase > 1);
      if (weapon) this._ghost(weapon, true);
    }
    if (beat) {
      const [, begin, bright, fall, end] = beat;
      this.arsenalGlow.uniforms.heat.value = smooth(sat((t - begin) / (bright - begin))) * smooth(sat((end - t) / (end - fall)));
    }
  }
  _hide(k) { const w = this.W[k]; if (w.g.parent) w.g.parent.remove(w.g); w.g.visible = false; }
  // who holds what, from the stage (phase 1) or from the move (phase 2)
  arm(kind) {
    const W = this.W, rig = this.rig, spirit = this.phase > 1;
    this.held = kind;
    const R = (k) => !spirit && this.broken.has(k);
    for (const k of ['bow', 'sword', 'shield', 'mace']) {
      if (R(k)) { this._hide(k); continue; }
      const inHand = (k === kind) || (k === 'shield' && kind === 'sword');
      this._place(k, inHand ? W[k].hold : W[k].stow); // in the front hands, or in its own arm's
      this._ghost(k, spirit);
    }
    const w = kind === 'sword' || kind === 'mace' ? W[kind] : null;
    rig.shield = kind === 'bow' ? W.bow.contact : kind === 'sword' ? W.shield.contact : null;
    rig.wLen = w ? w.len : 0.13; rig.wBaseOff = w ? w.base : -0.06;
    rig.wShaftBaseOff = w?.g.userData.shaftBase;
    this.quiver.visible = !this.broken.has('bow');
    if (this.trail) this.trail.clear();
    this.next = null;
  }
  reset() {
    this.dmgK = 0.7; // the quick weapon changes leave little time to heal between contacts
    this.stage = 0; this.stage0 = 1; this.broken = new Set(); this.shards = this.shards || []; this.held = null; this.swapAt = null; this.evSpirit = false; this.dmgTaken = 1;
    this.arsenalWeapon = undefined;
    super.reset();
    this.base = B_BOW; this.def = Object.assign({}, EDEF.shumbha, { circle: [5, 7.5] });
    this.arm('bow');
    this.poise = this.def.poise;
    for (const c of this.cape) { c.ready = false; c.mesh.visible = true; }
  }
  moves() { return this.phase > 1 ? ALL : SETS[this.stage]; }
  pick(dist) {
    const set = this.moves(), p = this.w.player;
    const behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.7 || (behind && dist < 3.6)) && Math.random() < 0.7) { const c = set.find((a) => a.close && a.id !== this.lastId); if (c) return c; }
    const opts = []; let tot = 0;
    for (const A of set) {
      if (A.min != null && (dist < A.min || dist > A.range)) continue;
      let w = A.close ? (dist < A.range ? 3 : 0) : A.w;
      if (A.id === this.lastId) w *= 0.4;
      if (this.phase > 1 && A.arm === this.held) w *= 0.7; // in the second half he changes weapons often
      if (w > 0) { opts.push([A, w]); tot += w; }
    }
    if (!opts.length) return set[0];
    let r = Math.random() * tot; for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }
  startAttack(A, dist) {
    if (this.phase > 1 && A.arm !== this.held) { this.arm(A.arm); this._flare(); }
    super.startAttack(A, dist);
  }
  _flare() { // a weapon taken out of the fire round him
    const w = this.w, h = this.rig.handR; w.fx.glow(h, 2.4, 2.0, 1.4, 0.6, 0.35, 0.8); w.fx.sparks(h, _a.set(0, 1, 0), 10, 3, [2.2, 1.6, 0.7]);
  }
  _shoot(A = this.cur, k = 0) {
    const w = this.w, p = w.player, o = A.arrow || ARROW, from = _a.copy(this.rig.handL); from.y += 0.1;
    const tof = from.distanceTo(p.pos) / o.speed;
    _b.copy(p.pos); _b.y += 1.0; _b.x += p.vel.x * tof * 0.6; _b.z += p.vel.z * tof * 0.6;
    _b.sub(from).normalize();
    w.proj.arrow(from, _b, o.speed, o.dmg, this);
    const pr = w.proj.list[w.proj.list.length - 1]; if (pr && pr.mesh) pr.mesh.scale.setScalar(o.size || 2.2);
    w.audio.bow(); w.fx.sparks(from, _b, 4, 3, [2, 1.4, 0.6]);
  }
  takeHit(h) {
    const r = super.takeHit(h);
    if (this.phase === 1 && !this.dead) {
      this.poiseT = 1e9; // in the first half what he holds wears down and does not mend
      if (this.stage < 3 && !this.stunned && this.state !== 'rise' && this.hp < this.def.hp * (this.stage0 - [0.1, 0.11, 0.11][this.stage])) this.onPoiseBreak(h);
    }
    return r;
  }
  onPoiseBreak(h) {
    if (this.phase === 1 && this.stage < 3 && this.state !== 'rise' && this.state !== 'roar' && !this.stunned) { this._shatter(); return; }
    super.onPoiseBreak(h);
  }
  _shatter() { // what he holds breaks in his hands; he stands stunned, then takes up the next
    const w = this.w, gone = this.stage === 0 ? ['bow'] : this.stage === 1 ? ['sword', 'shield'] : ['mace'];
    for (const k of gone) {
      const g = this.W[k].g; if (!g.visible) continue;
      g.getWorldPosition(_a);
      const n = k === 'shield' ? 10 : 14;
      for (let i = 0; i < n; i++) {
        if (k === 'sword' || k === 'mace') _a.lerpVectors(this.rig.wBase, this.rig.wTip, Math.random());
        const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.08 + Math.random() * 0.12, 0), k === 'mace' || k === 'sword' ? this.rig.M.steel : k === 'shield' ? this.rig.M.leather : this.rig.M.dark);
        s.position.copy(_a); s.castShadow = true; w.scene.add(s);
        this.shards.push({ m: s, v: new V3((Math.random() - 0.5) * 7, 2 + Math.random() * 5, (Math.random() - 0.5) * 7), spin: new V3(Math.random() * 9, Math.random() * 9, Math.random() * 9), life: 2.6 + Math.random() });
      }
      w.fx.sparks(_a, _b.set(0, 1, 0), 30, 7, [2.2, 1.6, 0.8]); w.fx.glow(_a, 3, 1.6, 1.2, 0.6, 0.3, 0.8);
      this.broken.add(k); this._hide(k);
    }
    w.audio.guardBreak(); w.audio.slam(1.5); w.shake(0.7); w.hitstop(0.12);
    this.stage++; this.release(); this.airborne = false;
    this.stunned = true; this.stunDur = 1.7; this.swapAt = 1.05; this.setState('stun', 0.08); w.onBossStun();
    this.dmgTaken = 0.4; // taking up the next weapon is not an opening to burn half his bar in
    this.stage0 = this.hp / this.def.hp;
    this.poise = this.def.poise;
    (globalThis.__l13 ||= []).push(`${w.time.toFixed(0)} stage ${this.stage} hp${(this.hp / this.def.hp).toFixed(2)}`);
    const names = ['', 'His bow breaks. He takes up sword and shield.', 'Sword and shield break. He takes up the mace.', 'The mace breaks. He has his hands.'];
    w.cue(names[this.stage], 3);
  }
  die(dir) { // the fire his weapons came back as goes out with him
    super.die(dir);
    for (const k of ['bow', 'sword', 'shield', 'mace']) { const g = this.W[k].g; if (!g.visible || !g.parent) continue; g.getWorldPosition(_a); this.w.fx.glow(_a, 1.6, 1.4, 0.9, 0.4, 0.4, 0.6); this.w.fx.motes(_a, 6, this.w.player.pos); this._hide(k); }
    this.rig.wLen = 0.13; this.rig.wBaseOff = -0.06;
  }
  updateExtra(dt, dist, toP) {
    if (this.state === 'rise' && this.t > 0.8 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.6 * dt); // turns from the dawn to face you
    if (this.state === 'stun' && this.swapAt != null && this.t >= this.swapAt) { // takes up the next
      this.swapAt = null; const next = ['bow', 'sword', 'mace', 'hands'][this.stage];
      this.arm(next); this.base = STAGE_BASE[this.stage]; this.def.circle = this.stage === 0 ? [5, 7.5] : [4.6, 6.4];
      const h = next === 'hands' ? this.rig.chestPos : this.rig.handR; this.w.fx.glow(h, 2.2, 1.6, 1.1, 0.5, 0.3, 0.6);
    }
    if (this.state === 'roar' && !this.evSpirit && this.t > 0.7) { // the second half: the broken weapons come back to him as fire
      this.evSpirit = true; this.def.circle = [4.6, 6.4]; (globalThis.__l13 ||= []).push(`${this.w.time.toFixed(0)} phase 2 (stage was ${this.stage})`); this.base = B_SWORD; this.arm('sword');
      this.def.poise = EDEF.shumbha.poise * 1.25;
      const w = this.w; for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, d = 3 + Math.random() * 7; w.fx.add.spawn({ x: this.pos.x + Math.cos(a) * d, y: this.pos.y + Math.random() * 4, z: this.pos.z + Math.sin(a) * d, vx: -Math.cos(a) * d * 1.2, vy: 1 + Math.random(), vz: -Math.sin(a) * d * 1.2, life: 0.8, s0: 0.16, s1: 0.04, r: 2.0, g: 1.4, b: 0.6, drag: 1.2 }); }
    }
    super.updateExtra(dt, dist, toP);
  }
  update(dt) {
    const was = this.state;
    super.update(dt);
    if (this.dmgTaken < 1 && this.state !== 'stun' && this.state !== 'roar') this.dmgTaken = 1;
    // In the second half, an immediate follow-up uses a different weapon.
    if (!this.dead && was === 'attack' && this.state === 'fight') {
      const p = this.w.player, last = this.cur, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (!this.chained && !p.dead && (this.phase > 1 || this.stage > 0) && Math.random() < (this.phase > 1 ? 0.26 : 0.2)) { // follow-ups are blows at hand, not runs, leaps or volleys
        const opts = this.moves().filter((B) => B !== last && !B.close && !B.charge && !B.leap && !(B.shots && !B.act.length) && d <= B.range && (B.min == null || d >= B.min) && (this.phase < 2 || B.arm !== last.arm));
        if (opts.length) { this.chained = true; this.startAttack(opts[Math.floor(Math.random() * opts.length)], d); }
      }
    } else if (this.state !== 'attack') this.chained = false;
    const A = this.cur, w = this.w;
    if (!this.dead && this.state === 'attack' && A) {
      if (A.shots) for (let i = 0; i < A.shots.length; i++) if (!this.evDone['s' + i] && this.t >= A.shots[i]) { this.evDone['s' + i] = true; this._shoot(A, i); }
      if (A.arms) for (let i = 0; i < A.arms.length; i++) if (!this.evDone['a' + i] && this.t >= A.arms[i][0]) { this.evDone['a' + i] = true; this.arm(A.arms[i][1]); this._flare(); }
      if (A.hop && this.t >= A.hop[0] && this.t <= A.hop[1]) { // springs backward
        const sp = A.hop[2] / (A.hop[1] - A.hop[0]) * dt * this.ts, AR = w.level.arena;
        this.pos.x += Math.sin(this.yaw) * sp; this.pos.z += Math.cos(this.yaw) * sp;
        const ax = this.pos.x - AR.x, az = this.pos.z - AR.z, ad = Math.hypot(ax, az), mr = AR.r - this.radius - 0.2; if (ad > mr) { this.pos.x = AR.x + ax / ad * mr; this.pos.z = AR.z + az / ad * mr; }
      }
      if (A.arrow && A.arrow.glow && this.t > A.arrow.glow[0] && this.t < A.arrow.glow[1] && Math.random() < dt * 30) w.fx.glow(this.rig.handL, 0.9 + (this.t - A.arrow.glow[0]), 2.0, 1.3, 0.5, 0.15, 0.7);
    }
    if (!this.dead && this.state === 'attack' && A?.id === 'arsenal') this._lightArsenal(this.t);
    else if (this.arsenalWeapon) this._lightArsenal(-1);
    if (this.dead && this.t < 3) this.yaw = turnToward(this.yaw, Math.PI, 0.9 * dt); // he dies facing the east
    // his other four arms: never still, spread wider while he strikes, hanging when he is stunned or dead
    {
      const st = this.state, k = this.dead || st === 'stun' || st === 'sit' ? 0.45 : st === 'attack' || st === 'roar' ? 1.12 : 1;
      this.armK = this.armK == null ? k : this.armK + (k - this.armK) * (1 - Math.exp(-6 * dt));
      for (const a of Object.values(this.arms)) {
        const s = Math.sin(w.time * 0.9 + a.ph) * 0.06, c = Math.cos(w.time * 0.7 + a.ph) * 0.05;
        a.up.rotation.set(a.rest[0] * this.armK + c, 0, -a.sx * (a.rest[1] * this.armK + s));
        a.fo.rotation.set(a.bend[0] + c, 0, -a.sx * (a.bend[1] - s));
      }
    }
    // in the second half the weapons in his hands burn
    if (this.phase > 1 && !this.dead && this.rig.root.visible) {
      if (Math.random() < dt * 20) { _a.lerpVectors(this.rig.wBase, this.rig.wTip, Math.random()); w.fx.add.spawn({ x: _a.x, y: _a.y, z: _a.z, vy: 0.6, life: 0.4, s0: 0.14, s1: 0.03, r: 2.0, g: 1.3, b: 0.5 }); }
    }
    // broken pieces
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.life -= dt; s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt;
      const gy = w.level.height(s.m.position.x, s.m.position.z);
      if (s.m.position.y < gy + 0.05) { s.m.position.y = gy + 0.05; s.v.multiplyScalar(0.35); s.v.y = Math.abs(s.v.y) * 0.4; s.spin.multiplyScalar(0.5); }
      if (s.life < 0.6) s.m.scale.setScalar(Math.max(0.01, s.life / 0.6));
      if (s.life <= 0) { w.scene.remove(s.m); s.m.geometry.dispose(); this.shards.splice(i, 1); }
    }
    // the cloak
    const vis = this.rig.root.visible && !this.gone && (!this.dead || this.t < 4.8), rig = this.rig;
    for (let i = 0; i < 2; i++) {
      const c = this.cape[i]; c.mesh.visible = vis; if (!vis) continue;
      _a.set(i ? -0.2 : 0.2, 0.34, -0.15); rig.chest.localToWorld(_a);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      _b.set(-fx, 0, -fz); _d.set(fz, 0, -fx);
      c.update(Math.min(dt, 0.033), _a, _b, _d, w.time + i * 1.7, this.pos.y);
    }
  }
  _hits(dist, dy) {
    super._hits(dist, dy);
    const A = this.cur, t = this.t;
    if (A.charge && A.body && !this.evDone.body && t >= A.charge[0] && t <= A.charge[1]) { // the run: whatever is in front of him
      const p = this.w.player, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = p.pos.x - this.pos.x, rz = p.pos.z - this.pos.z;
      const ahead = rx * fx + rz * fz, off = Math.abs(rx * fz - rz * fx);
      if (ahead > -0.4 && ahead < this.radius * A.body[0] + 0.6 && off < this.radius * A.body[1] + p.radius && Math.abs(dy) < 2) {
        _d.set(rx, 0, rz).normalize();
        const res = p.takeHit({ dmg: A.dmg, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, unblockable: !!A.unblockable, from: this });
        if (res !== 'dodged') this.evDone.body = true;
        if (res === 'hit' || res === 'dead') this.w.onPlayerHit(this, A);
      }
    }
  }
}
Shumbha.BASES = STAGE_BASE; // for the contact sheets in shots/l13
BOSSES.shumbha = Shumbha;
