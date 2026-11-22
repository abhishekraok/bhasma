// Bhasmāsura, the Ash-Handed. By his penance he won one gift: whatever his hand is laid on burns to ash. Here he keeps
// the bowl between the crags of Yana, standing on one leg in the ash as he did through his penance.
//
// The fight is his touch. He draws the burning hand back beside his head, the palm goes white, and he reaches: a long
// lunge that no shield turns and that takes three quarters of a life. Roll INTO it (the roll's i-frames: takeHit says
// 'dodged') and the reach carries on past you, round, and onto his own head: he burns himself, loses a share of his
// bar and kneels a long while. That is the quick way to beat him; a patient player can also wear him down between
// touches. In the second half both hands burn and he dances before he reaches, with feints. However he falls, he
// ends with his own hand on his own head.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES } from '../enemies.js';
import { Rig, KINDS, ball, box, at, limb } from '../rig.js';
import { EC, EB, sample, clip, R, P, stag } from '../anims.js';
import { sat, smooth, angDiff, turnToward, yawOf, segSegDist } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _d = new V3(), _p0 = new V3(), _p1 = new V3(), _hit = new V3();
export const TOUCH = 0.75;     // of the player's health bar, when the touch lands
export const TURN_DMG = 0.06;  // of his own, when it is turned back on him (and he kneels, open, a while after)
export const TURN_STUN = 4.0;  // seconds he kneels after burning himself
const SKIN = new THREE.Color(0x8e8a83), ASHEN = new THREE.Color(0xd2cdc4);

// ---------------- the body ----------------
KINDS.bhasmasura = {
  scale: 2.05, limb: 1.12, torso: 1.12, shoulder: 1.26, arm: 1.1, leg: 1.02, hunch: 4,
  skin: SKIN.getHex(), cloth: 0x161211, cloth2: 0x5e1410, gold: 0xa8823a, steel: 0x6a6a70, hair: 0x0b0a09, eye: 0xffa040,
  weapon: 'none', shield: null, head: 'bare', boss: true,
};

// ---------------- poses ----------------
const b = EB.bhasmasura = P({
  hipYaw: -10, spYaw: -6, hdYaw: 12, hipY: -0.07, spPitch: 3, hdPitch: 4, fLx: 0.23, fRx: -0.23, fLz: 0.14, fRz: -0.12,
  rAz: 50, rEl: -26, rR: 0.72, bAz: 10, bEl: 62, lAz: 26, lEl: -62, lR: 0.86, sAz: 60, sEl: 0,
});
const FEET = { fLx: 0.23, fRx: -0.23, fLy: 0, fRy: 0, hipRoll: 0, bodyY: 0 };
// penance: on the left leg, the right foot against the left knee, the hands joined over the head
const TAPAS = { hipX: 0.03, hipY: -0.02, hipYaw: 0, spYaw: 0, hdYaw: 0, hipRoll: 3, spPitch: -2, hdPitch: 8, fLx: 0.07, fLz: 0.02, fLy: 0, fRx: 0.0, fRz: 0.1, fRy: 0.4,
  rAz: -55, rEl: 66, rR: 0.9, bAz: 0, bEl: 90, lAz: -55, lEl: 66, lR: 0.9, sAz: 0, sEl: 90 };
const ON_HEAD = { rAz: -92, rEl: 50, rR: 0.6, bAz: -90, bEl: -10 };
const BOTH_HEAD = Object.assign({ lAz: -92, lEl: 50, lR: 0.6, sAz: -90, sEl: -10 }, ON_HEAD);
// the touch: the burning hand drawn back beside the head, then the long reach down onto yours
const COIL = Object.assign({ hipYaw: -34, spYaw: -42, hdYaw: 50, hipY: -0.16, hipZ: -0.12, spPitch: -6, rAz: 118, rEl: 40, rR: 0.58, bAz: 160, bEl: 60, lAz: 30, lEl: -8, lR: 0.86, sAz: 40, sEl: 0, fLz: 0.3, fRz: -0.34 }, FEET);
const HOLD = { hipYaw: -38, spYaw: -48, rAz: 124, rEl: 46, hipY: -0.2 };
const LOOSE = { hipYaw: -10, spYaw: -12, rAz: 70, rEl: 16, rR: 0.86, hipZ: 0.04 };
const REACH = { hipYaw: 8, spYaw: 20, hdYaw: -10, spPitch: 30, hipY: -0.32, hipZ: 0.32, rAz: 6, rEl: -30, rR: 1.0, bAz: 0, bEl: -20, lAz: 60, lEl: -40, lR: 0.7, fLz: 0.66, fRz: -0.4 };
// the dance: open arms, a lifted knee, a low wide stance, the arms raised over a lifted foot
const WIDE = Object.assign({ hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.12, hipZ: 0, spPitch: -4, hdPitch: -4, rAz: 96, rEl: 10, rR: 0.95, bAz: 120, bEl: 30, lAz: 96, lEl: 10, lR: 0.95, sAz: 120, sEl: 30 }, FEET, { fRx: -0.32, fRz: 0.2, fRy: 0.04, fLx: 0.16, fLz: -0.04 });
const KNEE = { hipYaw: 20, spYaw: 14, hdYaw: -20, hipY: -0.06, hipRoll: -6, rAz: -14, rEl: 78, rR: 0.82, lAz: 74, lEl: -26, lR: 0.9, fLy: 0.34, fLz: 0.16, fLx: 0.1, fRy: 0, fRx: -0.12, fRz: -0.02 };
const LOW = { hipYaw: 0, spYaw: 0, hdYaw: 0, hipRoll: 0, hipY: -0.34, spPitch: 6, fLx: 0.4, fRx: -0.4, fLy: 0, fLz: 0.04, fRz: -0.04, rAz: -24, rEl: 12, rR: 0.82, lAz: -24, lEl: 12, lR: 0.82 };
const RAISED = { hipY: -0.04, spPitch: -10, fRy: 0.5, fRz: 0.14, fRx: -0.1, rAz: 40, rEl: 88, rR: 0.9, lAz: 40, lEl: 88, lR: 0.9 };
const HALF = { hipYaw: 0, spYaw: 6, spPitch: 14, hipZ: 0.12, hipY: -0.24, rAz: 18, rEl: -8, rR: 0.84, fLz: 0.4 };
const K = (t, e, ...o) => Object.assign({ t, e }, ...o);
const base = { base: b };

EC.bhasmasura = {
  stag: stag(b),
  sit: P(Object.assign({}, b, TAPAS)),
  rise: clip([
    K(0, 'lin', TAPAS), K(0.9, 'io', { hdPitch: -6 }),
    K(1.9, 'io', FEET, { fLz: 0.14, fRz: -0.12, hipX: 0, rAz: 80, rEl: -10, rR: 0.85, lAz: 80, lEl: -10, lR: 0.85, bAz: 60, bEl: 40, sAz: 60, sEl: 0, hdPitch: 0 }),
    K(2.45, 'out', { spPitch: -18, hdPitch: -28, rAz: 100, rEl: 30, rR: 0.95, lAz: 100, lEl: 30, lR: 0.95, hipY: -0.12 }),
    K(3.2, 'lin'), R(3.9, b),
  ], base),
  roar: clip([
    K(0.4, 'out', { hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: -40, rR: 0.6, lAz: 30, lEl: -40, lR: 0.6 }),
    K(0.75, 'snap', { hipY: -0.12, spPitch: -24, hdPitch: -34, rAz: 100, rEl: 24, rR: 0.98, lAz: 100, lEl: 24, lR: 0.98, fLx: 0.32, fRx: -0.32 }),
    K(1.9, 'lin'), R(2.5, b),
  ], base),
  stun: clip([
    K(0.3, 'out', { hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 30, rEl: -45, rR: 0.8, bAz: 20, bEl: -60, lAz: 20, lEl: -60, lR: 0.9 }),
    K(2.3, 'lin', { spPitch: 30 }), R(2.9, b),
  ], base),
  // the touch turned: the reach carries on, up and over, and comes down on his own head
  selfburn: clip([
    K(0.24, 'out', { hipYaw: 14, spYaw: 34, hdYaw: -20, spPitch: -12, hipZ: 0.1, rAz: 30, rEl: 105, rR: 0.95, bAz: 0, bEl: 120 }),
    K(0.5, 'in', ON_HEAD, { hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 10, hdPitch: 18, lAz: -40, lEl: 20, lR: 0.7 }),
    K(0.62, 'snap', { hdPitch: 26, spPitch: 16, hipY: -0.16 }),
    K(1.15, 'out', BOTH_HEAD, { hipZ: -0.24, hipY: -0.16, spPitch: -20, hdPitch: -26, fRz: -0.36, fLz: 0.2 }),
    K(1.8, 'io', { spPitch: 38, hdPitch: 30, hipY: -0.32, hipZ: 0 }),
    K(2.2, 'io', { hipY: -0.6, spPitch: 30, hdPitch: 34, fLz: 0.36, fRz: -0.32, fLx: 0.26, fRx: -0.2 }),
    K(3.25, 'lin', { spPitch: 26, hdPitch: 30 }),
    R(4.0, b),
  ], base),
  // however he falls, his own hand goes to his own head, and he kneels there and burns to ash
  death: clip([
    K(0.3, 'out', { hipZ: -0.16, spPitch: -14, hdPitch: -20, hipY: -0.12, rAz: 70, rEl: -10, rR: 0.85, lAz: 60, lEl: -30, lR: 0.85, hipYaw: 0, spYaw: 0, hdYaw: 0 }),
    K(0.95, 'io', { hipZ: 0, spPitch: 4, hdPitch: 10, rAz: -30, rEl: 72, rR: 0.82, bAz: 0, bEl: 100 }),
    K(1.25, 'in', ON_HEAD, { hdPitch: 22, spPitch: 12, lAz: -40, lEl: 20, lR: 0.7 }),
    K(1.9, 'out', BOTH_HEAD, { hipZ: -0.18, spPitch: -18, hdPitch: -28, hipY: -0.2 }),
    K(2.9, 'io', { hipY: -0.62, spPitch: 28, hdPitch: 30, fLz: 0.36, fRz: -0.32, hipZ: 0 }),
    K(3.8, 'io', { spPitch: 18, hdPitch: 40, rAz: 30, rEl: -30, rR: 0.6, lAz: 30, lEl: -30, lR: 0.6 }),
    K(6.5, 'lin'),
  ], base),
  burnDeath: clip([ // the turned touch was the last of him: down to his knees with his hands on his head
    K(0.8, 'io', BOTH_HEAD, { hipY: -0.6, spPitch: 30, hdPitch: 32, fLz: 0.36, fRz: -0.32, hipZ: 0 }),
    K(2.2, 'io', { spPitch: 18, hdPitch: 40, rAz: 30, rEl: -30, rR: 0.6, lAz: 30, lEl: -30, lR: 0.6 }),
    K(6.5, 'lin'),
  ], base),
  // a backhand with the cold hand
  swipe: clip([
    K(0.36, 'out', { hipYaw: -26, spYaw: -42, hdYaw: 50, hipY: -0.14, lAz: -66, lEl: 14, lR: 0.7, sAz: 0, sEl: 40, rAz: 70, rEl: -40, rR: 0.7, fLz: 0.24, fRz: -0.22 }),
    K(0.7, 'io', { spYaw: -48, lAz: -74 }),
    K(0.78, 'in', { hipYaw: 0, spYaw: 0, hdYaw: 0, lAz: 20, lEl: 2, lR: 1.0, hipZ: 0.12, fLz: 0.44 }),
    K(0.92, 'lin', { hipYaw: 16, spYaw: 50, hdYaw: -50, lAz: 112, lEl: -4, lR: 0.95 }),
    K(1.1, 'out', { lAz: 122, lEl: -12 }), R(1.45, b),
  ], base),
  // the backhand, then the burning palm driven into your chest (a strike, not the touch)
  combo: clip([
    K(0.36, 'out', { hipYaw: -26, spYaw: -42, hdYaw: 50, hipY: -0.14, lAz: -66, lEl: 14, lR: 0.7, sAz: 0, sEl: 40, rAz: 70, rEl: -40, rR: 0.7, fLz: 0.24, fRz: -0.22 }),
    K(0.7, 'io', { spYaw: -48, lAz: -74 }),
    K(0.78, 'in', { hipYaw: 0, spYaw: 0, hdYaw: 0, lAz: 20, lEl: 2, lR: 1.0, hipZ: 0.12, fLz: 0.44 }),
    K(0.92, 'lin', { hipYaw: 16, spYaw: 50, hdYaw: -50, lAz: 112, lEl: -4, lR: 0.95 }),
    K(1.2, 'io', { hipYaw: -24, spYaw: -36, hdYaw: 44, rAz: 112, rEl: 26, rR: 0.6, bAz: 150, bEl: 50, lAz: 40, lEl: -30, lR: 0.8, fLz: 0.2, fRz: -0.26, hipZ: -0.06 }),
    K(1.4, 'io', { rAz: 118, spYaw: -40 }),
    K(1.48, 'snap', { hipYaw: 6, spYaw: 18, hdYaw: -14, spPitch: 18, hipY: -0.26, hipZ: 0.26, rAz: 4, rEl: -14, rR: 1.0, bAz: 0, bEl: -10, fRz: 0.34, fLz: -0.1 }),
    K(1.7, 'lin'), R(2.15, b),
  ], base),
  // the dancer's stamp: the foot raised high and brought down
  stamp: clip([
    K(0.34, 'out', { hipY: -0.04, spPitch: -10, hipYaw: 0, spYaw: 0, hdYaw: 0, fRy: 0.62, fRz: 0.16, hipRoll: -7, rAz: 90, rEl: 30, rR: 0.85, lAz: 90, lEl: 30, lR: 0.85 }),
    K(0.5, 'io', { fRy: 0.68 }),
    K(0.6, 'in', { hipY: -0.26, spPitch: 18, fRy: 0, fRz: 0.26, hipRoll: 4, rAz: 60, rEl: -20, lAz: 60, lEl: -20 }),
    K(0.8, 'lin'), R(1.15, b),
  ], base),
  // across the bowl in one leap, both palms brought down on the ash where he lands
  pounce: clip([
    K(0.35, 'out', { hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 60, rEl: -40, rR: 0.8, lAz: 50, lEl: -50, lR: 0.8 }),
    K(0.55, 'io', { hipY: -0.48 }),
    K(0.85, 'out', { bodyY: 1.5, hipY: -0.12, spPitch: -14, rAz: 20, rEl: 108, rR: 0.9, lAz: 20, lEl: 100, lR: 0.85, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 }),
    K(1.15, 'in', { bodyY: 0, hipY: -0.42, spPitch: 44, rAz: 5, rEl: -40, rR: 1, lAz: 5, lEl: -40, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.4, fRz: -0.2 }),
    K(1.7, 'lin'), R(2.4, b),
  ], base),
  // after his touch has found you: he steps back and looks at the hand that did it
  gloat: clip([
    K(0.45, 'out', { hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.04, hipZ: 0, spPitch: -6, hdPitch: 14, rAz: 18, rEl: 22, rR: 0.52, bAz: 0, bEl: 95, lAz: 26, lEl: -64, lR: 0.86, fLz: 0.16, fRz: -0.12 }),
    K(2.0, 'lin', { hdPitch: 18, spPitch: -8 }), R(2.6, b),
  ], base),
  touch: clip([K(0.42, 'out', COIL), K(1.24, 'io', HOLD), K(1.4, 'in', LOOSE), K(1.52, 'snap', REACH), K(1.8, 'lin', { spPitch: 34 }), K(2.1, 'out', { spPitch: 20, hipZ: 0.18, rR: 0.85 }), R(2.7, b)], base),
  danceA: clip([
    K(0.35, 'io', WIDE), K(0.95, 'io', KNEE), K(1.45, 'io', LOW),
    K(1.72, 'out', COIL), K(1.9, 'snap', HALF), K(2.2, 'io', WIDE),            // a feint
    K(2.6, 'io', { rEl: 18, lEl: 18, hipY: -0.1 }), K(3.15, 'io', RAISED),      // the turn, then a foot raised
    K(3.5, 'out', COIL), K(3.86, 'io', HOLD), K(3.98, 'in', LOOSE), K(4.1, 'snap', REACH), K(4.36, 'lin'), R(5.0, b),
  ], base),
  danceB: clip([
    K(0.35, 'io', WIDE), K(0.9, 'io', LOW),
    K(1.15, 'out', COIL), K(1.32, 'snap', HALF), K(1.6, 'io', KNEE),            // a feint
    K(2.0, 'out', COIL), K(2.18, 'snap', HALF), K(2.5, 'io', WIDE),             // and another
    K(2.9, 'io', { rEl: 18, lEl: 18, hipY: -0.1 }), K(3.5, 'io', RAISED),
    K(3.95, 'out', COIL), K(4.5, 'io', HOLD), K(4.62, 'in', LOOSE), K(4.74, 'snap', REACH), K(5.0, 'lin'), R(5.8, b),
  ], base),
};

// ---------------- what he does ----------------
EDEF.bhasmasura = {
  rig: 'bhasmasura', name: 'Bhasmāsura, the Ash-Handed', hp: 2875, speed: 3.2, walk: 1.6, turn: 3.8, radius: 1.0, aggro: 99, poise: 210, tejas: 3600, circle: [4.6, 6.4], hitR: 0.42, heavy: true, boss: true, trail: 0xff7a30, voice: [50, true],
  attacks: [
    { id: 'swipe', dur: 1.45, act: [[0.74, 0.92]], hands: ['L'], dmg: 45, stam: 46, range: 4.3, track: 0.68, lunge: [[0.7, 0.9, 1.6]], cd: [0.8, 1.4], w: 2, kb: 6 },
    { id: 'combo', dur: 2.15, act: [[0.74, 0.92], [1.46, 1.64]], hands: ['L', 'R'], dmg: 43, stam: 42, range: 4.3, track: 0.68, track2: [0.95, 1.38], lunge: [[0.7, 0.9, 1.6], [1.42, 1.62, 1.9]], cd: [0.9, 1.5], w: 1.6, kb: 6 },
    { id: 'pounce', dur: 2.4, act: [], range: 17, min: 7.5, track: 0.5, leap: [0.55, 1.15], air: [0.58, 1.1], aoe: { t: 1.15, r: 3.8, dmg: 54, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [0.6, 1.0], w: 3 },
    { id: 'touch', touch: true, dur: 2.7, act: [[1.48, 1.72]], dmg: 0, stam: 0, range: 6.6, track: 1.25, lunge: [[1.36, 1.62, 3.3]], cd: [0.9, 1.4], w: 0, kb: 7, unblockable: true, heavyHit: true },
    { id: 'stamp', dur: 1.15, act: [], range: 2.8, track: 0.12, aoe: { t: 0.6, r: 3.4, dmg: 43, stam: 40, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true },
    { id: 'danceA', touch: true, phase: 2, dur: 5.0, act: [[4.06, 4.3]], dmg: 0, stam: 0, range: 6.4, track: 0, lunge: [[3.94, 4.2, 3.1]], cd: [0.9, 1.4], w: 0, kb: 7, unblockable: true, heavyHit: true,
      dance: { glide: [[0.3, 1.5, 1], [2.2, 3.2, -1]], spin: [2.2, 2.9], feints: [1.82], face: 3.86 } },
    { id: 'danceB', touch: true, phase: 2, dur: 5.8, act: [[4.7, 4.94]], dmg: 0, stam: 0, range: 6.4, track: 0, lunge: [[4.58, 4.84, 3.1]], cd: [0.9, 1.4], w: 0, kb: 7, unblockable: true, heavyHit: true,
      dance: { glide: [[0.2, 0.9, -1], [2.5, 3.5, 1]], spin: [2.5, 3.2], feints: [1.24, 2.1], face: 4.5 } },
  ],
};

// sounds of his own, made the way audio.js makes everything (a = world.audio)
const SND = {
  hiss(a, dur = 1.2) { if (!a._ok('l5hiss', 0.25)) return; a._noise({ dur, type: 'highpass', f0: 1800, f1: 6500, gain: 0.07, a: dur * 0.7 }); a._tone({ f0: 70, f1: 150, dur, gain: 0.22, type: 'sawtooth', lp: 300, lp1: 1000, a: dur * 0.6 }); },
  burst(a) { if (!a._ok('l5burst', 0.1)) return; a._noise({ dur: 0.9, type: 'lowpass', f0: 300, fm: 3200, f1: 400, gain: 0.6, a: 0.01, rev: 0.4 }); a._tone({ f0: 90, f1: 30, dur: 0.8, gain: 0.7 }); },
  sizzle(a) { if (!a._ok('l5siz', 0.2)) return; a._noise({ dur: 2.4, type: 'highpass', f0: 3600, f1: 1400, gain: 0.13, a: 0.02, rev: 0.3 }); a._noise({ dur: 1.6, type: 'lowpass', f0: 900, f1: 120, gain: 0.4, a: 0.01, rev: 0.5 }); },
  bells(a) { if (!a._ok('l5bell', 0.1)) return; const n = a.ctx.currentTime; for (let i = 0; i < 5; i++) a._tone({ f0: 2600 + Math.random() * 2200, dur: 0.16 + Math.random() * 0.14, gain: 0.026, when: n + Math.random() * 0.05, type: 'triangle', rev: 0.4 }); },
  ash(a) { if (!a._ok('l5ash', 0.2)) return; a._noise({ dur: 1.4, type: 'bandpass', f0: 900, fm: 2400, f1: 500, q: 0.6, gain: 0.35, a: 0.02, rev: 0.6 }); a._tone({ f0: 60, f1: 30, dur: 1.2, gain: 0.5 }); },
};

class Bhasmasura extends Boss {
  makeRig() {
    const rig = new Rig(this.def.rig), M = rig.M, h = rig.head;
    M.bone.color.set(0x3a2216); // rudraksha, not bone
    const put = (parent, mesh, x, y, z, rx = 0, ry = 0, rz = 0) => { at(mesh, x, y, z, rx, ry, rz); mesh.castShadow = true; parent.add(mesh); return mesh; };
    // matted hair piled into a crown on the top of the head, locks hanging behind
    put(h, ball(0.116, M.hair, 1), 0, 0.19, -0.04).scale.set(0.95, 0.75, 0.95);
    put(h, new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 6, 12), M.hair), 0, 0.28, -0.035, Math.PI / 2);
    put(h, ball(0.07, M.hair, 1), 0, 0.34, -0.035);
    put(h, new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.022, 6, 10), M.hair), 0, 0.38, -0.03, Math.PI / 2 - 0.3);
    put(h, ball(0.045, M.hair, 1), 0.01, 0.43, -0.025);
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; put(h, limb(0.02, 0.01, 0.34 + (i % 3) * 0.07, M.hair, 5), Math.sin(a) * 0.09, 0.18, -0.05 - Math.cos(a) * 0.06, -0.35, 0, Math.sin(a) * 0.3); }
    // three lines of ash across the brow, and a red mark at their middle
    const ash = new THREE.MeshBasicMaterial({ color: 0xd8d2c4 }), kum = new THREE.MeshBasicMaterial({ color: 0x9a1810 });
    for (let i = 0; i < 3; i++) put(h, box(0.11 - i * 0.008, 0.009, 0.012, ash), 0, 0.166 + i * 0.017, 0.104 - i * 0.004, -0.2);
    put(h, ball(0.009, kum, 0), 0, 0.184, 0.111);
    // the burning palm: a white-hot core in the right hand; the left one wakes in the second half
    this.palmR = new THREE.MeshBasicMaterial({ color: 0xffa050 }); this.palmL = new THREE.MeshBasicMaterial({ color: 0xffa050 });
    put(rig.armR.hand, ball(0.042, this.palmR, 1), 0, -0.035, 0.025);
    this.coreL = put(rig.armL.hand, ball(0.042, this.palmL, 1), 0, -0.035, 0.025);
    rig.wLen = 0.3; rig.wBaseOff = -0.12; // what strikes is the hand itself
    return rig;
  }
  reset() {
    this.clips = EC.bhasmasura;
    super.reset();
    this.turning = false; this.turnHit = false; this.turns = 0; this.sinceTouch = 1; this.landed = false; this.touchT = 3; this.chained = false; this.lit = false; this.litL = false; this.burnFx = false;
    this.coreL.visible = false;
    const M = this.rig.M; M.skin.color.copy(SKIN); M.skin.emissive.setRGB(0, 0, 0); M.cloth.color.set(KINDS.bhasmasura.cloth); M.hair.color.set(KINDS.bhasmasura.hair); M.cloth2.color.set(KINDS.bhasmasura.cloth2);
  }
  pick(dist) {
    const A = this.def.attacks, by = (id) => A.find((a) => a.id === id), p = this.w.player;
    const behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.6 || (behind && dist < 3.8)) && this.lastId !== 'stamp' && Math.random() < 0.7) return by('stamp');
    if (dist < 6.4 && this.touchT > (this.phase > 1 ? 6 : 9)) { // the touch comes round often, and more surely the longer it has been
      const k = this.phase > 1 ? 0.4 + 0.12 * this.sinceTouch : 0.26 + 0.1 * this.sinceTouch;
      if (Math.random() < k) return this.phase > 1 && Math.random() < 0.75 ? by(Math.random() < 0.5 ? 'danceA' : 'danceB') : by('touch');
    }
    return Enemy.prototype.pick.call(this, dist); // the touch and the dances carry no weight there
  }
  startAttack(A, dist) {
    super.startAttack(A, dist);
    this.sinceTouch = A.touch ? 0 : this.sinceTouch + 1;
    if (A.touch) this.touchT = 0;
    if (A.dance) { this.danceFace = this.yaw; this.strafe = Math.random() < 0.5 ? 1 : -1; this.bellStep = -1; }
  }
  takeHit(h) { // the turn to his second half waits until he is back on his feet
    if (this.stunned && this.phase === 1 && !this.dead) return Enemy.prototype.takeHit.call(this, h);
    return super.takeHit(h);
  }
  die(dir) {
    const C = EC.bhasmasura;
    this.clips = Object.assign({}, C, { death: this.turning ? C.burnDeath : C.death });
    this.deathAt = this.turning ? 0 : 1.25; // when his hand is on his head
    super.die(dir);
  }

  update(dt) {
    if (!this.dead && this.state === 'attack' && this.cur.dance) { // while he dances he keeps his face to you, and turns once all the way round
      const D = this.cur.dance, t = this.t, p = this.w.player, toP = yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (t < D.face) this.danceFace = turnToward(this.danceFace, toP, 4.6 * dt);
      const off = t > D.spin[0] && t < D.spin[1] ? smooth((t - D.spin[0]) / (D.spin[1] - D.spin[0])) * Math.PI * 2 : 0;
      this.yaw = this.danceFace + off;
    }
    const was = this.state;
    super.update(dt);
    if (!(this.state === 'attack' && this.cur.touch)) this.touchT += dt;
    if (was === 'attack' && this.state === 'fight' && this.landed && !this.dead) { this.landed = false; this.setState('gloat', 0.25); } // a touch that found you: he stands back to watch
    else if (was === 'attack' && this.state === 'fight' && !this.dead) { // otherwise he presses: a blow is often followed at once by another
      const p = this.w.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), A = this.cur;
      if (!this.chained && !A.touch && A.id !== 'pounce' && !p.dead && d < 4.8 && Math.random() < (this.phase > 1 ? 0.45 : 0.3)) { this.chained = true; this.startAttack(this.def.attacks.find((a) => a.id === (d < 2.6 ? 'stamp' : 'swipe')), d); }
      else this.chained = false;
    }
    if (this.dead || this.gone || this.state !== 'attack' || !this.cur.touch) return;
    const A = this.cur, t = this.t, a0 = A.act[0][0], au = this.w.audio, ev = this.evDone;
    if (!ev.hiss && t >= a0 - 1.2) { ev.hiss = true; SND.hiss(au, 1.25); }
    if (!ev.burst && t >= a0 - 0.06) { ev.burst = true; SND.burst(au); }
    if (A.dance) {
      for (let i = 0; i < A.dance.feints.length; i++) if (!ev['f' + i] && t >= A.dance.feints[i] - 0.3) { ev['f' + i] = true; SND.hiss(au, 0.45); }
      const step = Math.floor(t / 0.3); if (step !== this.bellStep && t < a0 - 0.5) { this.bellStep = step; SND.bells(au); }
    }
  }
  _animate(dt, speed) {
    if (!this.dead && this.state === 'attack' && this.cur.dance) for (const g of this.cur.dance.glide) if (this.t >= g[0] && this.t <= g[1]) { // gliding sideways round you
      const k = Math.sin(Math.PI * (this.t - g[0]) / (g[1] - g[0])) * 2.8 * g[2] * this.strafe * this.ts;
      this.pos.x += Math.cos(this.danceFace) * k * dt; this.pos.z -= Math.sin(this.danceFace) * k * dt;
      const AR = this.w.level.arena, ax = this.pos.x - AR.x, az = this.pos.z - AR.z, ad = Math.hypot(ax, az), mr = AR.r - this.radius - 0.2;
      if (ad > mr) { this.pos.x = AR.x + ax / ad * mr; this.pos.z = AR.z + az / ad * mr; }
      this.pos.y = this.w.level.height(this.pos.x, this.pos.z);
    }
    super._animate(dt, speed);
  }
  animExtra(P) {
    if (this.state === 'stun' && this.turning) { sample(EC.bhasmasura.selfburn, this.t, P); return; }
    if (this.state === 'gloat') { sample(EC.bhasmasura.gloat, this.t, P); return; }
    super.animExtra(P);
  }
  updateExtra(dt, dist, toP) {
    const w = this.w;
    if (this.state === 'rise' && this.t > 0.9 && this.t < 2.6) this.yaw = turnToward(this.yaw, toP, 2.4 * dt); // comes down off the one leg facing you
    if (this.state === 'rise' && !this.lit && this.t > 2.4) { this.lit = true; this._flare(this.rig.handR, 1); }
    if (this.state === 'stun' && this.turning && !this.turnHit && this.t >= 0.55) this._selfTouch();
    if (this.dead) return;
    if (this.state === 'gloat') {
      this.yaw = turnToward(this.yaw, toP, 2 * dt);
      if (this.t < 1.1) { const k = 3.6 * (1 - this.t / 1.1); this.knock.set(-Math.sin(toP) * k, 0, -Math.cos(toP) * k); } // back, away from you
      if (this.t >= 2.6) { this.cd = 0.3; this.setState('fight', 0.2); }
      return;
    }
    const was = this.state;
    super.updateExtra(dt, dist, toP);
    if (was === 'stun' && this.state === 'fight') { // back on his feet
      this.turning = false;
      if (this.phase === 1 && this.hp <= this.def.hp * 0.52) { this.phase = 2; this.release(); this.setState('roar', 0.15); this.dmgTaken = 0.35; this.poise = this.def.poise; this.evRoar = false; w.onBossPhase(2); }
    }
    if (this.state === 'roar' && !this.litL && this.t > 0.72) { this.litL = true; this._flare(this.rig.handL, 1.2); }
  }

  // ---- the touch ----
  _hits(dist, dy) {
    const A = this.cur, t = this.t, rig = this.rig, w = this.w, p = w.player, d = this.def;
    if (A.touch) return this._touchHits(dy);
    if (this.trail && A.act.length) { // the trail follows whichever hand is striking
      let k = 0; while (k < A.act.length - 1 && t > A.act[k][1] + 0.08) k++;
      const a = A.act[k]; if (t >= a[0] - 0.06 && t <= a[1] + 0.08) { if ((A.hands ? A.hands[k] : 'R') === 'L') this.trail.push(rig.handL, rig.lTip); else this.trail.push(rig.wBase, rig.wTip); }
    }
    let live = -1;
    for (let i = 0; i < A.act.length; i++) if (t >= A.act[i][0] && t <= A.act[i][1]) live = i;
    if (live >= 0 && !this.hitDone[live] && this.hadPrev && dist < 9 && Math.abs(dy) < 2.5) {
      const hand = A.hands ? A.hands[live] : 'R';
      _p0.copy(p.pos); _p0.y += 0.15; _p1.copy(p.pos); _p1.y += p.state === 'roll' ? 0.9 : p.height;
      let hit = false; const Rr = p.radius + d.hitR;
      for (let k = 1; k <= 4 && !hit; k++) {
        const u = k / 4;
        if (hand !== 'L') { _a.lerpVectors(this.prevBase, rig.wBase, u); _d.lerpVectors(this.prevTip, rig.wTip, u); if (segSegDist(_a, _d, _p0, _p1, _hit) < Rr) hit = true; }
        if (!hit && hand !== 'R') { _a.lerpVectors(this.prevL0, rig.handL, u); _d.lerpVectors(this.prevL1, rig.lTip, u); if (segSegDist(_a, _d, _p0, _p1, _hit) < Rr) hit = true; }
      }
      if (hit) {
        _d.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize();
        const res = p.takeHit({ dmg: A.dmg * this.dmgK, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, from: this });
        if (res !== 'dodged') this.hitDone[live] = true;
        if (res === 'hit' || res === 'dead') w.onPlayerHit(this, A);
      }
    }
    this.prevBase.copy(rig.wBase); this.prevTip.copy(rig.wTip); this.prevL0.copy(rig.handL); this.prevL1.copy(rig.lTip); this.hadPrev = true;
  }
  // The reach covers a long lane in front of him. A roll that is inside the lane while its i-frames run turns the hand.
  _touchHits(dy) {
    const A = this.cur, t = this.t, w = this.w, p = w.player, a = A.act[0], rig = this.rig;
    if (this.trail && t >= a[0] - 0.08 && t <= a[1] + 0.12) this.trail.push(rig.wBase, rig.wTip);
    if (t < a[0] || t > a[1] || this.hitDone[0] || p.dead) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = p.pos.x - this.pos.x, rz = p.pos.z - this.pos.z, along = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx);
    if (along < -0.3 || along > this.radius + 2.5 + p.radius || side > 1.45 + p.radius || Math.abs(dy) > 2.4) return;
    _d.set(rx, 0, rz); if (_d.lengthSq() < 1e-4) _d.set(fx, 0, fz); _d.normalize();
    // most of a bar, not all: from full it takes three quarters, and it never takes a healthy body below a quarter;
    // a hurt one it burns down to a sliver, and one already low it finishes
    const M = p.maxHp, dmg = p.hp > M * 0.4 ? Math.min(M * TOUCH, p.hp - M * 0.25) : p.hp > M * 0.2 ? p.hp - M * 0.08 : M * TOUCH;
    const res = p.takeHit({ dmg, stam: 999, dir: _d, kb: 7, heavy: true, unblockable: true, from: this, touch: true });
    if (res === 'dodged') { if (p.state === 'roll' && -(p.rollDir.x * _d.x + p.rollDir.z * _d.z) > 0.25) this.turnTouch(); return; } // only a roll in under the hand turns it
    this.hitDone[0] = true;
    if (res === 'hit' || res === 'dead') { w.onPlayerHit(this, A); this._ashen(p); this.landed = res === 'hit'; }
  }
  turnTouch() {
    if (this.turning || this.dead) return;
    this.turning = true; this.turnHit = false; this.stunned = true; this.stunDur = TURN_STUN; this.airborne = false; this.hitDone[0] = true;
    this.release(); this.setState('stun', 0.05); this.turns++;
    this.w.hitstop(0.08); this.w.audio.whoosh(1.9, true);
  }
  _selfTouch() { // his own hand on his own head
    const w = this.w, fx = w.fx, h = this.rig.headPos;
    this.turnHit = true;
    const dmg = this.def.hp * TURN_DMG;
    this.hp -= dmg; this.rig.flash = 0.6;
    this._flare(h, 1.5);
    w.shake(0.9); w.hitstop(0.1); w.audio.roar(); SND.sizzle(w.audio); SND.burst(w.audio);
    w.onEnemyHit(this, dmg);
    if (!this.toldTurn) { this.toldTurn = true; w.hud.hint('His own hand has come down on his own head.', 3.5); }
    if (this.hp <= 0) { this.hp = 0; this.die(_d.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))); }
  }
  _flare(p, s = 1) { // fire bursting out of a hand or a head
    const w = this.w, fx = w.fx;
    for (let i = 0; i < 4; i++) fx.fire(p, 0.7 * s, 0.05, 160);
    fx.glow({ x: p.x, y: p.y, z: p.z }, 1.2 + 0.6 * s, 1.3, 0.65, 0.25, 0.3, 0.55);
    fx.sparks(p, _a.set(0, 1, 0), Math.round(18 * s), 5 * s, [2.2, 1.2, 0.4]);
    const L = fx.addLight({ pos: new V3(p.x, p.y, p.z), color: 0xffa050, intensity: 34 + 14 * s, dist: 22, on: true, prio: 8 });
    w.after(0.32, () => fx.removeLight(L));
  }
  _ashen(p) { // what the touch does to you: a gust of your own ash, and the colour gone out of the world for a moment
    const w = this.w, fx = w.fx;
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 2.2; fx.alpha.spawn({ x: p.pos.x, y: p.pos.y + 0.3 + Math.random() * 1.5, z: p.pos.z, vx: Math.cos(a) * v, vy: 0.4 + Math.random() * 1.4, vz: Math.sin(a) * v, life: 1.2 + Math.random(), s0: 0.2, s1: 1.1, r: 0.5, g: 0.49, b: 0.47, a: 0.4, drag: 1.6 }); }
    fx.desat = Math.max(fx.desat, 0.85); SND.ash(w.audio);
  }

  aura(dt) {
    const w = this.w, rig = this.rig, fx = w.fx, t = this.t, dead = this.dead;
    let k = this.awake ? 1 : 0.3, kL = 1; // how hot the hand burns
    if (this.state === 'rise') k = t < 2.4 ? 0.3 : 1.6;
    if (!dead && this.state === 'attack' && this.cur.touch) {
      const a0 = this.cur.act[0][0]; if (t < a0 + 0.3) k = 1 + 3 * smooth(sat((t - (a0 - 1.2)) / 1.1));
      if (this.cur.dance) for (const f of this.cur.dance.feints) if (t > f - 0.3 && t < f + 0.2) { k = Math.max(k, 3.4); kL = 2; }
    }
    const hot = !dead && (this.phase > 1 || (this.state === 'roar' && t > 0.72));
    this.palmR.color.setRGB(1.0, 0.62, 0.3).multiplyScalar(0.8 + 0.7 * k);
    this.coreL.visible = hot || dead;
    if (hot) this.palmL.color.setRGB(1.0, 0.62, 0.3).multiplyScalar(0.8 + 0.7 * kL);
    if (!dead) {
      fx.fire(rig.handR, 0.2 + 0.1 * k, dt, 14 + 16 * k);
      if (hot) fx.fire(rig.handL, 0.24 + 0.08 * kL, dt, 24);
    }
    this.handLight ??= fx.addLight({ pos: new V3(), color: 0xff6a20, intensity: 18, dist: 12, on: true, prio: 1.2 });
    this.handLight.pos.copy(rig.handR); this.handLight.intensity = 8 + 12 * k; this.handLight.on = !dead || t < 4.4;
    if (this.turning && this.turnHit && this.state === 'stun') { // fire pours off his head while he kneels
      const f = 1 - sat((t - 0.6) / 4.2); fx.fire(rig.headPos, 0.45 + 0.5 * f, dt, 20 + 80 * f);
      if (Math.random() < dt * 6) fx.smoke(rig.headPos, 0.8, 0.12, 0.25);
    }
    if (dead) this._burnAway(dt);
    if (this.awake && !dead && this.state === 'fight' && Math.hypot(this.vel.x, this.vel.z) > 1 && Math.random() < dt * 8) fx.dust(this.pos, 2, 1.4, 0.42); // ash kicked up where he walks
  }
  _burnAway(dt) { // his hand on his head; the fire takes him from the head down, and what kneels there at the end is ash
    const w = this.w, fx = w.fx, rig = this.rig, t = this.t, M = rig.M;
    if (!this.burnFx && t >= this.deathAt) { this.burnFx = true; this._flare(rig.headPos, 2); w.audio.roar(); SND.sizzle(w.audio); }
    if (t < this.deathAt) { fx.fire(rig.handR, 0.4, dt, 40); return; }
    const u = sat((t - this.deathAt) / 2.8), f = Math.sin(Math.min(1, u * 1.4) * Math.PI);
    M.skin.color.copy(SKIN).lerp(ASHEN, u); M.cloth.color.set(0x161211).lerp(ASHEN, u * 0.9); M.cloth2.color.set(0x5e1410).lerp(ASHEN, u * 0.9); M.hair.color.set(0x0b0a09).lerp(ASHEN, u * 0.8);
    M.skin.emissive.setRGB(0.9, 0.3, 0.06).multiplyScalar(f * 0.9);
    if (t < 4.6) for (let i = 0; i < 3; i++) { _a.lerpVectors(this.pos, rig.headPos, 1 - u * Math.random()); _a.x += (Math.random() - 0.5) * 0.8; _a.z += (Math.random() - 0.5) * 0.8; fx.fire(_a, 0.5 + 0.4 * f, dt, 24 * (f + 0.2)); }
    if (Math.random() < dt * 8) fx.smoke(rig.headPos, 1.2, 0.3, 0.2);
  }
}

BOSSES.bhasmasura = Bhasmasura;
