// Level 12's own foes. The kings' guard (bhaṭa): sword and round shield, the toughest ordinary fighter yet. The guard's
// archers (dhanvin), who stand on the walls where nobody can reach them and shoot down into the streets. And Niśumbha,
// the younger king: sword, shield and a thrown disc. When his bar empties he falls, and out of his breast a second
// Niśumbha rises, the bar full again, faster, wilder, without the shield. Only the second fall ends the level.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { Rig, KINDS, newPose } from '../rig.js';
import { garrisonHead, guardDress, archerDress, youngerHead, youngerDress } from './sculpt.js';
import { pleatGeometry } from '../body.js';
import { EB, EC, clip, sample, R, P, stag, death } from '../anims.js';
import { clamp, lerp, sat, smooth, angDiff, turnToward, yawOf, segSegDist } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _p0 = new V3(), _p1 = new V3(), _h = new V3();

// ============================ the kings' guard ============================
KINDS.bhata = {
  scale: 1.12, limb: 1.06, torso: 1.12, shoulder: 1.14, arm: 1.0, leg: 1.0, hunch: 4,
  skin: 0x3c3a42, cloth: 0x7a1416, cloth2: 0x2a1d10, gold: 0xc8962e, steel: 0xa8aeb8, hair: 0x0d0b0b, eye: 0xffc860,
  weapon: 'khanda', shield: 'dhal', head: 'helmet', armor: true, look: { head: (head, M, eye) => garrisonHead(head, M, eye, false), costume: guardDress },
};
{
  const b = EB.bhata = P({ hipYaw: -20, spYaw: -10, hdYaw: 28, hipY: -0.1, rAz: 62, rEl: -34, rR: 0.62, bAz: 18, bEl: 46, lAz: -24, lEl: -12, lR: 0.52, sAz: -6, sEl: 4, fLz: 0.22, fRz: -0.2 });
  EC.bhata = {
    stag: stag(b), death: death(b),
    broken: clip([
      { t: 0.12, e: 'out', spPitch: -26, spYaw: 30, hipY: -0.2, hipZ: -0.18, hdPitch: -20, lAz: 100, lEl: 0, lR: 0.9, sAz: 130, rAz: 85, rEl: -40, rR: 0.85, bAz: 60, bEl: -30, fRz: -0.36 },
      { t: 1.2, e: 'io', spPitch: 16, hipY: -0.3 },
      R(1.6, b),
    ], { base: b }),
    cut: clip([ // the sword over the right shoulder, then down across
      { t: 0.32, e: 'out', hipYaw: -34, spYaw: -36, hdYaw: 58, hipY: -0.14, spPitch: -6, rAz: 96, rEl: 62, rR: 0.8, bAz: 120, bEl: 120, lAz: -10, lEl: -8, lR: 0.55 },
      { t: 0.58, e: 'io', spYaw: -40, rAz: 100, rEl: 70, bAz: 128, bEl: 132 },
      { t: 0.66, e: 'in', hipYaw: -4, spYaw: 4, hdYaw: 6, spPitch: 10, rAz: 40, rEl: 30, rR: 1.0, bAz: 30, bEl: 40, hipZ: 0.12, fLz: 0.4 },
      { t: 0.76, e: 'lin', hipYaw: 14, spYaw: 34, hdYaw: -30, spPitch: 22, hipY: -0.22, rAz: -40, rEl: -24, rR: 0.95, bAz: -70, bEl: -40 },
      { t: 1.0, e: 'out', rAz: -50, rEl: -34, bAz: -90, bEl: -55 },
      R(1.35, b),
    ], { base: b }),
    combo: clip([ // forehand, backhand, a thrust to finish
      { t: 0.3, e: 'out', hipYaw: -32, spYaw: -42, hdYaw: 62, hipY: -0.15, rAz: 112, rEl: 16, rR: 0.82, bAz: 160, bEl: 20, lAz: -6, lEl: -6 },
      { t: 0.5, e: 'io', spYaw: -46, rAz: 118 },
      { t: 0.58, e: 'in', hipYaw: 0, spYaw: 6, hdYaw: -4, rAz: 18, rEl: 2, rR: 1, bAz: 14, bEl: 4, hipZ: 0.12, fLz: 0.38 },
      { t: 0.67, e: 'lin', hipYaw: 16, spYaw: 48, hdYaw: -52, rAz: -62, rEl: -4, bAz: -110, bEl: -2 },
      { t: 0.92, e: 'out', spYaw: 54, rAz: -76, rEl: 4, rR: 0.85, bAz: -150, bEl: 8 },
      { t: 1.0, e: 'io', spYaw: 56, rAz: -80 },
      { t: 1.08, e: 'in', hipYaw: -2, spYaw: 0, hdYaw: 0, rAz: 4, rEl: 0, rR: 1, bAz: 2, bEl: 0, hipZ: 0.2, fRz: 0.2 },
      { t: 1.17, e: 'lin', spYaw: -44, hdYaw: 46, rAz: 80, rEl: -6, bAz: 118, bEl: -4 },
      { t: 1.38, e: 'out', hipYaw: -40, spYaw: -36, hdYaw: 70, hipY: -0.2, hipZ: -0.1, rAz: 100, rEl: -8, rR: 0.5, bAz: 6, bEl: 4 },
      { t: 1.56, e: 'io', rAz: 106, rR: 0.48 },
      { t: 1.64, e: 'snap', hipYaw: 4, spYaw: 22, hdYaw: -22, hipY: -0.26, hipZ: 0.3, spPitch: 14, rAz: 6, rEl: 0, rR: 1.0, bAz: 0, bEl: 0, fLz: 0.6 },
      { t: 1.8, e: 'lin' },
      R(2.1, b),
    ], { base: b }),
    bash: clip([ // the shield punched into you
      { t: 0.3, e: 'out', hipYaw: -40, spYaw: -30, hdYaw: 40, hipY: -0.16, hipZ: -0.1, lAz: 20, lEl: -14, lR: 0.4, sAz: 10, sEl: 0, rAz: 70, rEl: -40, rR: 0.6 },
      { t: 0.4, e: 'io' },
      { t: 0.48, e: 'snap', hipYaw: 10, spYaw: 30, hdYaw: -6, hipY: -0.22, hipZ: 0.32, lAz: -8, lEl: -6, lR: 1.0, sAz: -10, sEl: 0, fLz: 0.55 },
      { t: 0.7, e: 'lin' },
      R(1.1, b),
    ], { base: b }),
    thrust: clip([ // drawn back behind the shield, then a long lunge
      { t: 0.32, e: 'out', hipYaw: -44, spYaw: -32, hdYaw: 70, hipY: -0.18, hipZ: -0.12, rAz: 104, rEl: -8, rR: 0.5, bAz: 4, bEl: 2, lAz: -20, lEl: -8, lR: 0.6 },
      { t: 0.6, e: 'io', hipZ: -0.16, rAz: 110, rR: 0.52 },
      { t: 0.7, e: 'snap', hipYaw: 4, spYaw: 24, hdYaw: -22, hipY: -0.26, hipZ: 0.32, spPitch: 14, rAz: 6, rEl: -2, rR: 1.0, bAz: 0, bEl: -2, fLz: 0.62 },
      { t: 0.96, e: 'lin' },
      R(1.4, b),
    ], { base: b }),
  };
}
// the toughest ordinary foe: a shield that turns light blows (two of them break it, or one heavy), three ways to cut you,
// and a shield bash for one who hides behind his own
EDEF.bhata = {
  rig: 'bhata', name: 'Rājabhaṭa', hp: 106, speed: 2.7, walk: 1.2, turn: 4.4, radius: 0.46, aggro: 10, poise: 60, tejas: 95, circle: [2.6, 3.6], hitR: 0.14, guard: 60, voice: [84, false],
  attacks: [
    { id: 'cut', dur: 1.4, act: [[0.62, 0.76]], dmg: 16, stam: 28, range: 2.7, track: 0.56, lunge: [[0.58, 0.74, 1.0]], cd: [1.0, 1.8], w: 2, kb: 4 },
    { id: 'combo', dur: 2.1, act: [[0.55, 0.67], [1.05, 1.17], [1.58, 1.74]], dmg: 11, stam: 20, range: 2.6, track: 0.5, track2: [0.7, 1.0], track3: [1.2, 1.5], lunge: [[0.5, 0.66, 0.8], [1.0, 1.15, 0.8], [1.52, 1.7, 1.4]], cd: [1.2, 2.0], w: 1.1, kb: 3 },
    { id: 'bash', dur: 1.1, act: [[0.42, 0.56]], hands: ['L'], dmg: 8, stam: 70, range: 2.0, track: 0.4, lunge: [[0.38, 0.54, 1.2]], cd: [0.9, 1.5], w: 1, kb: 6 },
    { id: 'thrust', dur: 1.4, act: [[0.66, 0.8]], dmg: 18, stam: 26, range: 4.0, min: 2.6, track: 0.6, lunge: [[0.6, 0.78, 2.2]], cd: [1.0, 1.7], w: 1.6, kb: 4.5 },
  ],
};

// The captain of the gate, in white and gilt among the guard's red. The guard's shield, and he never lowers it: a blow from the front rings on
// it whatever he is doing, and it takes six heavy ones to beat it down. Parried, he is open: two ripostes end him, at
// the strength the level gives a player (note fb-0014). His blows are the guard's own, a third harder.
KINDS.nayaka = Object.assign({}, KINDS.bhata, { scale: 1.24, cloth: 0xd9d3c2, cloth2: 0x8a6a20, gold: 0xe6b84a, steel: 0xb89a52 });
EB.nayaka = EB.bhata; EC.nayaka = EC.bhata;
EDEF.nayaka = Object.assign({}, EDEF.bhata, {
  rig: 'nayaka', name: 'Daṇḍanāyaka', hp: 245, poise: 130, tejas: 300, radius: 0.5, guard: 520, wall: true, chip: 0.06, voice: [70, false],
  attacks: EDEF.bhata.attacks.map((a) => Object.assign({}, a, { dmg: Math.round(a.dmg * 1.3) })),
});

// ============================ the guard's archers, on the walls ============================
KINDS.dhanvi = Object.assign({}, KINDS.archer, { skin: 0x3c3a42, cloth: 0x6a1212, cloth2: 0x2a1d10, gold: 0xb08a3e, eye: 0xffd070, head: 'helmet', limb: 0.9, torso: 0.95, look: { head: (head, M, eye) => garrisonHead(head, M, eye, true), costume: archerDress } });
EB.dhanvi = EB.archer; EC.dhanvi = EC.archer;
EDEF.dhanvi = Object.assign({}, EDEF.archer, { rig: 'dhanvi', name: 'Dhanvin', hp: 40, tejas: 55, aggro: 0, voice: [118, false],
  attacks: [Object.assign({}, EDEF.archer.attacks[0], { cd: [2.4, 3.6] })] }); // slower than the dead archers below the Ghats: these shoot from where you cannot answer
// It stands where its spawn says (a perch on a wall top, see world.js) and wakes and shoots only while you are in the
// stretch of ground it watches (spawn.sight = [x0, x1, z0, z1]): it never sees a fire.
class Dhanvin extends Enemy {
  update(dt) {
    const p = this.w.player, b = this.spawn.sight;
    const see = !p.dead && b && p.pos.x > b[0] && p.pos.x < b[1] && p.pos.z > b[2] && p.pos.z < b[3];
    if (!this.dead) { if (see && this.state === 'idle' && !this.w.bossDead && !this.spawn.hold) this.alert(); if (!see) this.cd = Math.max(this.cd, 0.4); }
    super.update(dt);
  }
  _shoot() { super._shoot(9); }
}
KLASS.dhanvi = Dhanvin;

// ============================ Niśumbha ============================
KINDS.nishumbha = {
  scale: 2.05, limb: 1.15, torso: 1.16, shoulder: 1.3, arm: 1.06, leg: 1.0, hunch: 0,
  skin: 0x34405a, cloth: 0x8e1418, cloth2: 0xc8952c, gold: 0xe2b252, steel: 0xc4ccd8, hair: 0x0a0a0d, eye: 0xffd27a,
  weapon: 'khanda', shield: 'dhal', head: 'kirita', armor: true, boss: true, dhoti: 0.86, look: { head: youngerHead, costume: youngerDress },
};
const H1 = 2300, H2 = 1750;
const LIFE1 = { dmg: 0.85, rest: 1.15 }; // the first body hits a little softer and rests a little longer between blows than the second // the two lives: one pool, the first fall comes when it is down to H2
// life 1: a king's stance, shield before him; life 2: low, the sword held back, the empty hand reaching
const NB = P({ hipYaw: -16, spYaw: -8, hdYaw: 20, hipY: -0.08, fLx: 0.22, fRx: -0.22, fLz: 0.18, fRz: -0.14, rAz: 58, rEl: -30, rR: 0.7, bAz: 26, bEl: 52, lAz: -18, lEl: -14, lR: 0.55, sAz: -4, sEl: 4 });
const NB2 = P({ hipYaw: -24, spYaw: -14, hdYaw: 30, hipY: -0.17, spPitch: 10, fLx: 0.27, fRx: -0.27, fLz: 0.26, fRz: -0.2, rAz: 84, rEl: -8, rR: 0.74, bAz: 128, bEl: 16, lAz: 28, lEl: -18, lR: 0.78, sAz: 60, sEl: 0 });
EB.nishumbha = NB;
const sitPose = P(Object.assign({}, NB, { hipY: -0.03, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 0, hdPitch: 12, fLx: 0.2, fRx: -0.2, fLz: 0.04, fRz: -0.04, rAz: 6, rEl: -54, rR: 0.62, bAz: 0, bEl: -88, lAz: -6, lEl: -52, lR: 0.6, sAz: 50, sEl: -10 }));
const blades = (b) => ({
  cut: clip([ // over the right shoulder and down across: measured, heavy
    { t: 0.5, e: 'out', hipYaw: -30, spYaw: -34, hdYaw: 50, hipY: -0.14, spPitch: -8, rAz: 70, rEl: 72, rR: 0.85, bAz: 100, bEl: 130, lAz: -20, lEl: -6, lR: 0.55 },
    { t: 0.8, e: 'io', spYaw: -38, rAz: 74, rEl: 78, bAz: 108, bEl: 140 },
    { t: 0.9, e: 'in', hipYaw: -6, spYaw: 0, hdYaw: 6, spPitch: 12, rAz: 34, rEl: 22, rR: 1.0, bAz: 30, bEl: 10, hipZ: 0.14, fLz: 0.42 },
    { t: 1.02, e: 'lin', hipYaw: 14, spYaw: 32, hdYaw: -26, spPitch: 28, hipY: -0.3, rAz: -36, rEl: -34, rR: 0.95, bAz: -70, bEl: -58 },
    { t: 1.3, e: 'out', rAz: -46, rEl: -40, bAz: -88, bEl: -66 },
    R(1.9, b),
  ], { base: b }),
  combo: clip([ // a sweep right to left, and back; he is twice your height, so it comes in low, at your waist
    { t: 0.45, e: 'out', hipYaw: -34, spYaw: -48, hdYaw: 70, hipY: -0.2, spPitch: 10, rAz: 116, rEl: -4, rR: 0.85, bAz: 166, bEl: -10, lAz: -14, lEl: -8 },
    { t: 0.76, e: 'io', spYaw: -54, rAz: 122, bAz: 174 },
    { t: 0.86, e: 'in', hipYaw: 0, spYaw: 6, hdYaw: -4, spPitch: 24, hipY: -0.3, rAz: 18, rEl: -28, rR: 1, bAz: 14, bEl: -32, hipZ: 0.14, fLz: 0.44 },
    { t: 1.0, e: 'lin', hipYaw: 18, spYaw: 54, hdYaw: -60, rAz: -66, rEl: -28, bAz: -116, bEl: -30 },
    { t: 1.36, e: 'out', hipYaw: 20, spYaw: 62, hdYaw: -68, spPitch: 12, hipY: -0.2, rAz: -84, rEl: -6, rR: 0.8, bAz: -160, bEl: -8 },
    { t: 1.62, e: 'io', spYaw: 68, rAz: -90 }, // a held breath before the backhand: the gap you have to see
    { t: 1.72, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 24, hipY: -0.32, rAz: 10, rEl: -28, rR: 1, bAz: 5, bEl: -32, hipZ: 0.24, fRz: 0.3 },
    { t: 1.88, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 66, rAz: 92, rEl: -26, bAz: 126, bEl: -30 },
    { t: 2.21, e: 'out', rAz: 104, rEl: -20, bAz: 150, bEl: -24 },
    R(2.86, b),
  ], { base: b }),
  thrust: clip([ // drawn far back, then the whole weight behind the point, down at you
    { t: 0.5, e: 'out', hipYaw: -44, spYaw: -36, hdYaw: 74, hipY: -0.24, hipZ: -0.16, spPitch: 10, rAz: 104, rEl: -22, rR: 0.5, bAz: 6, bEl: -24, lAz: -10, lEl: -8, lR: 0.55, fLz: 0.24, fRz: -0.24 },
    { t: 0.84, e: 'io', hipZ: -0.2, rAz: 112, rR: 0.5 },
    { t: 0.96, e: 'snap', hipYaw: 6, spYaw: 26, hdYaw: -24, hipY: -0.41, hipZ: 0.34, spPitch: 30, rAz: -6, rEl: -38, rR: 1.0, bAz: 0, bEl: -28, fLz: 0.66 },
    { t: 1.3, e: 'lin' },
    R(2.0, b),
  ], { base: b }),
  throw: clip([ // the disc swung across the body and flung from the left hand; caught again as it comes back
    { t: 0.55, e: 'out', hipYaw: 26, spYaw: 40, hdYaw: -50, hipY: -0.16, lAz: -70, lEl: -10, lR: 0.6, sAz: -60, sEl: 0, rAz: 60, rEl: -40, rR: 0.7, bAz: 40, bEl: 40 },
    { t: 0.88, e: 'io', spYaw: 46, lAz: -78 },
    { t: 1.0, e: 'snap', hipYaw: -16, spYaw: -24, hdYaw: 10, lAz: 26, lEl: 4, lR: 1.0, sAz: 30, hipZ: 0.1, fLz: 0.36 },
    { t: 1.5, e: 'lin', hdYaw: 0 },
    { t: 1.95, e: 'io', lAz: 10, lEl: 0, lR: 0.9 },
    { t: 2.15, e: 'out', lAz: -18, lEl: -14, lR: 0.55 },
    R(2.5, b),
  ], { base: b }),
  stag: stag(b),
  stun: clip([
    { t: 0.3, e: 'out', hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 20, bEl: -70, lAz: 20, lEl: -60, lR: 0.9 },
    { t: 2.3, e: 'lin', spPitch: 30 },
    R(2.9, b),
  ], { base: b }),
  death: clip([
    { t: 0.3, e: 'out', spPitch: -26, hdPitch: -30, hipY: -0.2, rAz: 62, rEl: -42, rR: 0.9, bAz: 100, bEl: -40, lAz: 55, lEl: -45, lR: 0.9 },
    { t: 1.1, e: 'io', pivotY: 0.1, hipY: -0.55, spPitch: 24, hdPitch: 30, fRz: -0.35, fLz: 0.2, bAz: 60, bEl: -70 },
    { t: 2.2, e: 'io', spPitch: 44, hdPitch: 40 },
    { t: 3.0, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
    { t: 6, e: 'lin' },
  ], { base: b }),
});
const C1 = EC.nishumbha = Object.assign(blades(NB), {
  sit: sitPose,
  rise: clip([ // stands guard before the thrones; lifts his head, raises the sword before his face, and names himself
    Object.assign({ t: 0, e: 'lin' }, sitPose),
    { t: 1.0, e: 'io', hdPitch: -6 },
    { t: 1.9, e: 'io', hipY: -0.06, rAz: 24, rEl: 30, rR: 0.62, bAz: 0, bEl: 88, lAz: -14, lEl: -16, lR: 0.55, sAz: -4, sEl: 4 },
    { t: 2.45, e: 'out', spPitch: -10, hdPitch: -14, rAz: 30, rEl: 66, rR: 0.86, bAz: 6, bEl: 100 },
    { t: 3.2, e: 'lin' },
    R(3.9, NB),
  ], { base: NB }),
  bash: clip([ // the shield driven down into you
    { t: 0.36, e: 'out', hipYaw: -40, spYaw: -30, hdYaw: 40, hipY: -0.2, hipZ: -0.12, spPitch: 8, lAz: 24, lEl: -20, lR: 0.4, sAz: 12, sEl: -10, rAz: 70, rEl: -30, rR: 0.6 },
    { t: 0.5, e: 'io' },
    { t: 0.58, e: 'snap', hipYaw: 12, spYaw: 32, hdYaw: -6, hipY: -0.34, hipZ: 0.34, spPitch: 28, lAz: -4, lEl: -42, lR: 1.0, sAz: -8, sEl: -20, fLz: 0.56 },
    { t: 0.84, e: 'lin' },
    R(1.3, NB),
  ], { base: NB }),
});
C1.disc = C1.throw;
const lying = sample(C1.death, 99, newPose());
const C2 = Object.assign(blades(NB2), {
  reborn: clip([ // out of the fallen body: up off the ground, onto the knees, standing, chest thrown open
    Object.assign({ t: 0, e: 'lin' }, lying, { bodyPitch: 76 }),
    { t: 1.0, e: 'io', bodyPitch: 24, pivotY: 0.1, hipY: -0.52, spPitch: 40, hdPitch: 26, rAz: 30, rEl: -40, rR: 0.8, bAz: 0, bEl: -75, lAz: 20, lEl: -60, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.26, fRz: -0.3 },
    { t: 1.7, e: 'io', bodyPitch: 0, hipY: -0.46, spPitch: 24 },
    { t: 2.5, e: 'out', pivotY: 0.55, hipY: -0.12, spPitch: -22, hdPitch: -30, rAz: 96, rEl: 6, rR: 0.95, bAz: 120, bEl: 30, lAz: 96, lEl: 6, lR: 0.95, fLz: 0.2, fRz: -0.18, fLx: 0.3, fRx: -0.3 },
    { t: 3.1, e: 'lin' },
    R(3.4, NB2),
  ], { base: NB2 }),
  roar: clip([
    { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, bAz: 40, bEl: -60, lAz: 40, lEl: -50, lR: 0.7 },
    { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -26, hdPitch: -36, rAz: 105, rEl: 10, rR: 0.95, bAz: 120, bEl: 30, lAz: 105, lEl: 10, lR: 0.95, fLx: 0.32, fRx: -0.32 },
    { t: 1.9, e: 'lin' },
    R(2.5, NB2),
  ], { base: NB2 }),
  fury: clip([ // four cuts, faster than the eye likes, the last from overhead with both hands
    { t: 0.4, e: 'out', hipYaw: -30, spYaw: -44, hdYaw: 60, hipY: -0.22, spPitch: 14, rAz: 112, rEl: 0, rR: 0.85, bAz: 160, bEl: -6 },
    { t: 0.58, e: 'io', rAz: 118 },
    { t: 0.66, e: 'in', hipYaw: 2, spYaw: 10, hdYaw: 0, spPitch: 24, hipY: -0.32, rAz: 10, rEl: -28, rR: 1, bAz: 8, bEl: -32, hipZ: 0.12 },
    { t: 0.74, e: 'lin', hipYaw: 16, spYaw: 50, hdYaw: -50, rAz: -70, rEl: -28, bAz: -120, bEl: -30 },
    { t: 0.98, e: 'io', rAz: -84, rEl: -8, bAz: -160, bEl: -10 },
    { t: 1.06, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 8, rEl: -28, rR: 1, bAz: 4, bEl: -32, hipZ: 0.2 },
    { t: 1.14, e: 'lin', hipYaw: -18, spYaw: -50, hdYaw: 60, rAz: 96, rEl: -26, bAz: 130, bEl: -30 },
    { t: 1.38, e: 'io', rAz: 112, rEl: -6, bAz: 160, bEl: -8 },
    { t: 1.46, e: 'in', hipYaw: 2, spYaw: 8, hdYaw: 0, rAz: 10, rEl: -28, rR: 1, bAz: 8, bEl: -32, hipZ: 0.22 },
    { t: 1.54, e: 'lin', hipYaw: 16, spYaw: 50, hdYaw: -50, rAz: -70, rEl: -28, bAz: -120, bEl: -30 },
    { t: 1.8, e: 'out', hipYaw: -6, spYaw: -10, hdYaw: 10, spPitch: -16, hipY: -0.08, rAz: 20, rEl: 100, rR: 0.85, bAz: 8, bEl: 150, lAz: 20, lEl: 70, lR: 0.7 },
    { t: 1.96, e: 'io', rEl: 108, bEl: 160 },
    { t: 2.08, e: 'in', spPitch: 10, rEl: 50, rR: 1, bEl: 50, hipZ: 0.2 },
    { t: 2.2, e: 'lin', hipYaw: 4, spYaw: 12, spPitch: 44, hipX: 0.05, hipY: -0.39, hipZ: 0.27, rAz: -26, rEl: -41, bAz: 0, bEl: -23, lAz: 10, lEl: -35, fLz: 0.5 },
    { t: 2.5, e: 'out' },
    R(3.0, NB2),
  ], { base: NB2 }),
  leap: clip([ // up off the stone and down, the blade first; the storm comes down where he lands
    { t: 0.35, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 60, rEl: -40, rR: 0.8, bAz: 120, bEl: -10, lAz: 50, lEl: -50, lR: 0.8 },
    { t: 0.58, e: 'io', hipY: -0.48 },
    { t: 0.88, e: 'out', bodyY: 1.5, hipY: -0.12, spPitch: -14, rAz: 20, rEl: 108, rR: 0.9, bAz: 6, bEl: 150, lAz: 20, lEl: 100, lR: 0.85, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 },
    { t: 1.18, e: 'in', bodyY: 0, hipY: -0.4, spPitch: 44, rAz: 5, rEl: -32, rR: 1, bAz: 0, bEl: -50, lAz: 5, lEl: -35, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.4, fRz: -0.2 },
    { t: 1.7, e: 'lin' },
    R(2.4, NB2),
  ], { base: NB2 }),
  kick: clip([ // a stamp that throws you off him
    { t: 0.28, e: 'out', hipY: -0.05, spPitch: -8, fRy: 0.5, fRz: 0.15, hipRoll: -6, rAz: 70, rEl: -20, lAz: 70, lEl: -20, lR: 0.8 },
    { t: 0.42, e: 'io', fRy: 0.56 },
    { t: 0.5, e: 'in', hipY: -0.22, spPitch: 16, fRy: 0, fRz: 0.25, hipRoll: 4 },
    { t: 0.75, e: 'lin' },
    R(1.1, NB2),
  ], { base: NB2 }),
});
C2.twin = C2.throw;
EDEF.nishumbha = {
  rig: 'nishumbha', name: 'Niśumbha, the Younger King', hp: H1 + H2, h1: H1, h2: H2, speed: 3.2, walk: 1.6, turn: 3.8, radius: 0.95, aggro: 99, poise: 165, tejas: 5200,
  circle: [4.4, 6.2], hitR: 0.34, heavy: true, boss: true, trail: 0xffd890, voice: [52, true],
  attacks: [
    { id: 'cut', dur: 1.9, act: [[0.86, 1.02]], dmg: 92, stam: 40, range: 4.8, track: 0.74, lunge: [[0.8, 1.0, 1.7]], cd: [0.82, 1.5], w: 2, kb: 6 },
    { id: 'combo', dur: 2.86, act: [[0.84, 1.0], [1.7, 1.88]], dmg: 63, stam: 34, range: 4.8, track: 0.74, track2: [1.06, 1.6], lunge: [[0.78, 0.98, 1.6], [1.64, 1.84, 1.9]], cd: [0.92, 1.6], w: 1.8, kb: 5 },
    { id: 'thrust', dur: 2.0, act: [[0.92, 1.1]], dmg: 108, stam: 42, range: 8, min: 4.6, track: 0.82, lunge: [[0.86, 1.06, 4.4]], cd: [0.92, 1.5], w: 1.5, kb: 7 },
    { id: 'bash', dur: 1.3, act: [[0.52, 0.68]], hands: ['L'], dmg: 52, stam: 100, range: 3.2, track: 0.32, lunge: [[0.48, 0.66, 1.5]], cd: [0.8, 1.3], w: 0, close: true, life: 1, kb: 9 },
    { id: 'disc', dur: 2.5, act: [[1.2, 1.38], [1.68, 1.88]], range: 19, min: 3, track: 0.98, lunge: [[0.1, 0.5, -3.0]], /* a step back first, then the throw */ disc: { t: 1.0, out: 0.42, hang: 0.22, back: 0.5, r: 0.6 }, dmg: 82, stam: 40, cd: [1.02, 1.7], w: 1.4, life: 1, kb: 5 },
    { id: 'fury', dur: 3.0, act: [[0.62, 0.74], [1.02, 1.14], [1.42, 1.54], [2.02, 2.22]], dmg: 38, stam: 26, range: 4.6, track: 0.56, track2: [0.76, 1.0], track3: [1.16, 1.4], lunge: [[0.58, 0.72, 1.2], [0.98, 1.12, 1.2], [1.38, 1.52, 1.2], [1.96, 2.18, 2.2]], cd: [1.55, 2.25], w: 1.4, kb: 4, phase: 2 },
    { id: 'leap', dur: 2.4, act: [], range: 16, min: 6.5, track: 0.56, leap: [0.6, 1.18], air: [0.62, 1.14], aoe: { t: 1.18, r: 3.8, dmg: 132, stam: 90, at: 'self', kb: 8, heavyHit: true }, cd: [0.95, 1.55], w: 2.2, phase: 2 },
    { id: 'kick', dur: 1.1, act: [], range: 3.0, track: 0.12, aoe: { t: 0.5, r: 3.1, dmg: 46, stam: 50, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true, phase: 2 },
    { id: 'twin', dur: 2.5, act: [[1.24, 1.44]], range: 19, min: 3, track: 0.98, lunge: [[0.1, 0.45, -3.4]], disc: { t: 1.0, out: 0.5, hang: 0.18, back: 0.55, r: 0.6, twin: true }, dmg: 60, stam: 40, cd: [1.02, 1.7], w: 1.6, phase: 2, kb: 5 },
  ],
};

// a chakra: a gold ring edged with blades
function discGeo() {
  const parts = [new THREE.TorusGeometry(0.42, 0.045, 6, 28), new THREE.CylinderGeometry(0.34, 0.34, 0.025, 24)];
  parts[0].rotateX(Math.PI / 2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, g = new THREE.ConeGeometry(0.05, 0.2, 4); g.rotateZ(-Math.PI / 2); g.rotateY(-a); g.translate(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52); parts.push(g); }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false);
}
const LOOK1 = { skin: 0x34405a, cloth: 0x8e1418, cloth2: 0xc8952c, gold: 0xe2b252, eye: 0xffd27a, trail: 0xffd890 };
const LOOK2 = { skin: 0x161b2e, cloth: 0x2c0a10, cloth2: 0x5a6a90, gold: 0xb8c4dc, eye: 0xaee6ff, trail: 0x8fd0ff };

class Nishumbha extends Boss {
  _mkRig() {
    const r = new Rig('nishumbha'), M = r.M;
    r.capeMat = new THREE.MeshStandardMaterial({ color: 0x4e0c10, roughness: 0.95, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(pleatGeometry(0.27, 0.62, 5, 1.35), r.capeMat); cape.position.set(0, 0.4, -0.13); cape.rotation.set(0.14, Math.PI, 0); cape.castShadow = true; r.chest.add(cape);
    r.royalWeave.color.set(0xd75d4c);
    r.emis = new Map(); // a base glow per material, under the flash of a hit
    r.updateFlash = (dt) => { r.flash = Math.max(0, r.flash - dt * 7); const f = r.flash; for (const m of r.mats) { const e = r.emis.get(m); m.emissive.setRGB(f * 1.6 + (e ? e[0] : 0), f * 1.1 + (e ? e[1] : 0), f * 0.7 + (e ? e[2] : 0)); } };
    return r;
  }
  makeRig() {
    const r = this._mkRig();
    this.husk = this._mkRig(); this.husk.root.visible = false; this.w.scene.add(this.husk.root);
    this.held = new THREE.Mesh(discGeo(), r.M.gold); this.held.scale.setScalar(0.5); this.held.position.set(0, -0.04, 0.06); this.held.visible = false; r.armL.hand.add(this.held);
    const dm = new THREE.MeshStandardMaterial({ color: 0xe2b252, metalness: 0.9, roughness: 0.3, emissive: 0x3a2a08, flatShading: true });
    this.discMat = dm; this.discPool = [0, 1].map(() => { const m = new THREE.Mesh(discGeo(), dm); m.scale.setScalar(1.35); m.visible = false; m.castShadow = true; this.w.scene.add(m); return m; });
    return r;
  }
  reset() {
    this.clips = C1; this.base = NB; this.life = 1;
    super.reset();
    this.ts = 1; this.dmgTaken = 1; this.phase = 1; this.refill = 0; this.dmgK = LIFE1.dmg; // the first body is the more measured
    this._look(1);
    if (this.husk) { this.husk.root.visible = false; this.husk.root.scale.setScalar(this.husk.scale); }
    this._clearDiscs();
  }
  _look(n) {
    const L = n === 1 ? LOOK1 : LOOK2, r = this.rig, M = r.M;
    M.skin.color.set(L.skin); M.cloth.color.set(L.cloth); M.cloth2.color.set(L.cloth2); M.gold.color.set(L.gold); r.eyeColor.set(L.eye); r.capeMat.color.set(n === 1 ? 0x4e0c10 : 0x14131c);
    r.emis.clear(); if (n === 2) { r.emis.set(M.skin, [0.02, 0.05, 0.14]); r.emis.set(M.gold, [0.04, 0.08, 0.16]); }
    r.royalWeave.color.set(n === 1 ? 0xd75d4c : 0x95a7ce);
    r.breastSeam.visible = n === 2;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      r.breastHalves[i].position.x = n === 2 ? side * 0.036 : 0;
      r.breastHalves[i].rotation.z = n === 2 ? -side * 0.10 : 0;
    }
    if (r.shield) r.shield.visible = n === 1;
    r.root.scale.setScalar(r.scale * (n === 1 ? 1 : 1.06));
    if (this.trail) this.trail.mesh.material.uniforms.uColor.value.set(L.trail);
    this.discMat.color.set(n === 1 ? 0xe2b252 : 0xc8e0ff); this.discMat.emissive.set(n === 1 ? 0x8a5a10 : 0x3a6ac0);
    r.updateFlash(0);
  }
  barFrac() { return this.life === 1 ? sat((this.hp - H2) / H1) : this.state === 'reborn' ? this.refill : sat(this.hp / H2); }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    const ok = (A) => (A.life == null || A.life === this.life) && (!A.phase || this.phase >= A.phase);
    const close = this.def.attacks.find((A) => A.close && ok(A));
    if (close && (dist < 2.8 || (behind && dist < 3.8)) && this.lastId !== close.id && Math.random() < 0.7) return close;
    const opts = []; let tot = 0;
    for (const A of this.def.attacks) {
      if (!ok(A) || A.close || (A.min != null && (dist < A.min || dist > A.range))) continue;
      let w = A.w; if (A.id === this.lastId) w *= 0.4; if (A.disc && dist > 8) w *= 1.6;
      opts.push([A, w]); tot += w;
    }
    if (!opts.length) return this.def.attacks[0];
    let r = Math.random() * tot; for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }
  takeHit(h) {
    const r = Enemy.prototype.takeHit.call(this, h); // (not Boss's: he has no turn at half; his turn is the fall)
    if (this.life === 1 && !this.dead && this.hp <= H2 && this.state !== 'fall') this._fall();
    return r;
  }
  onPoiseBreak(h) { if (this.state === 'fall' || this.state === 'reborn') { this.poise = this.def.poise; return; } super.onPoiseBreak(h); }
  _fall() { // the first death: he goes down as a king goes down, and lies still
    const w = this.w;
    this.hp = H2; this.release(); this.airborne = false; this.stunned = false; this.invulnerable = true; this.knock.set(0, 0, 0); this.next = null; this.pickT = 0;
    this.setState('fall', 0.1); this._clearDiscs(); this.held.visible = false;
    w.hitstop(0.14); w.shake(0.6); w.audio.enemyDie(this.kind, this.def.voice); w.bossBar(0);
    w.slow = 0.35; w.after(1.1, () => { if (!w.player.dead && w.slow < 1) w.slow = 1; });
    w.level.setArenaFires(false);
    w.emit('bossFall', this);
  }
  _rise2() { // out of his breast a second Niśumbha
    const w = this.w, hk = this.husk;
    hk.root.position.copy(this.rig.root.position); hk.root.rotation.y = this.yaw; hk.root.scale.setScalar(hk.scale); hk.apply(this.pose); hk.setEyeGlow(0.05); hk.root.visible = true; this.huskT = 0;
    this.life = 2; this.phase = 2; this.base = NB2; this.clips = C2; this.refill = 0; this.dmgK = 1.0; this.next = null; this.pickT = 0; this.lastId = null; // nothing chosen by the first body carries over
    this._look(2);
    if (w.level.strike) w.level.strike(this.pos.x, this.pos.y, this.pos.z, true);
    w.audio.thunder(); w.shake(0.9); w.fx.ring(this.pos, 6, 70);
    for (let i = 0; i < 30; i++) w.fx.sparks(_a.set(this.pos.x, this.pos.y + 1.2, this.pos.z), _b.set(Math.random() - 0.5, 1, Math.random() - 0.5), 1, 6, [0.9, 1.4, 3.0]);
    this.setState('reborn', 0.05);
    w.onBossPhase(2); w.bossBar(0, 'Niśumbha, Risen from His Own Breast');
    w.level.setArenaFires(true);
  }
  updateExtra(dt, dist, toP) {
    const w = this.w;
    if (this.state === 'rise') {
      if (this.t > 0.8 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.4 * dt);
      if (!this.evRise && this.t > 2.45) { this.evRise = true; this._call(); w.shake(0.4); w.fx.ring(this.pos, 4, 50); }
      if (this.t >= 3.9) { this.invulnerable = false; this.evRise = false; this.cd = 0.5; this.setState('fight', 0.2); }
      return;
    }
    if (this.state === 'fall') { if (this.t >= 3.4) this._rise2(); return; }
    if (this.state === 'reborn') {
      this.refill = smooth(sat((this.t - 0.4) / 2.6)); w.bossBar(this.refill);
      const k = 1 + 0.06 * smooth(sat(this.t / 2.5)); this.rig.root.scale.setScalar(this.rig.scale * lerp(0.88, k, smooth(sat(this.t / 2.5))));
      if (this.t > 1.2 && this.t < 3.0) this.yaw = turnToward(this.yaw, toP, 2.2 * dt);
      if (this.t >= 3.4) { this.invulnerable = false; this.dmgTaken = 0.35; this.evRoar = false; this.poise = this.def.poise; this.setState('roar', 0.15); }
      return;
    }
    super.updateExtra(dt, dist, toP);
    if (this.life === 2 && this.state === 'fight') this.ts = 1.1; // after the roar: faster than the first
  }
  animExtra(P) {
    if (this.state === 'fall') sample(C1.death, this.t, P);
    else if (this.state === 'reborn') sample(C2.reborn, this.t, P);
    else super.animExtra(P);
  }
  _animate(dt, speed) {
    super._animate(dt, speed);
    if (this.state === 'fall') this.rig.setEyeGlow(Math.max(0.03, 1 - this.t * 0.6));
    else if (this.state === 'reborn') this.rig.setEyeGlow(0.3 + 3 * smooth(sat(this.t / 2.4)));
  }
  _call() { // a king's horn and his own voice: he names himself
    const a = this.w.audio; if (!a._ok || !a._ok()) return;
    for (const [f, g] of [[98, 0.2], [147, 0.08], [196, 0.05]]) a._tone({ f0: f * 0.97, f1: f, dur: 2.6, type: 'sawtooth', gain: g, a: 0.25, hold: 1.2, lp: 500, lp1: 1600, lpT: 0.9, q: 2, vib: 4.5, vibD: 2, rev: 0.8 });
    a._tone({ f0: 62, f1: 48, dur: 1.4, type: 'sawtooth', gain: 0.22, lp: 380, q: 3, vib: 7, vibD: 5, rev: 0.6, a: 0.06, when: a.ctx.currentTime + 0.5 });
  }
  _hits(dist, dy) {
    if (this.cur.disc) { this.hadPrev = false; return; }
    super._hits(dist, dy);
  }
  _aoe(o) {
    super._aoe(o);
    if (this.life === 2 && this.cur && this.cur.id === 'leap' && this.w.level.strike) this.w.level.strike(this.pos.x, this.pos.y, this.pos.z, true); // the storm comes down with him
  }
  die(dir) { this._clearDiscs(); this.held.visible = false; super.die(dir); }

  // ---- the disc ----
  _clearDiscs() { if (!this.discs) this.discs = []; for (const d of this.discs) { d.mesh.visible = false; if (d.light) this.w.fx.removeLight(d.light); } this.discs.length = 0; }
  _throw(A) {
    const w = this.w, p = w.player, D = A.disc, AR = w.level.arena;
    const from = this.rig.handL.clone();
    let tx = p.pos.x + p.vel.x * 0.3, tz = p.pos.z + p.vel.z * 0.3, dx = tx - this.pos.x, dz = tz - this.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    tx += dx * 3.2; tz += dz * 3.2; // it flies on past where you stood
    const ax = tx - AR.x, az = tz - AR.z, ad = Math.hypot(ax, az); if (ad > AR.r - 0.6) { tx = AR.x + ax / ad * (AR.r - 0.6); tz = AR.z + az / ad * (AR.r - 0.6); }
    const to = new V3(tx, p.pos.y + 1.0, tz);
    for (const s of D.twin ? [-1, 1] : [0]) {
      const mesh = this.discPool[this.discs.length % 2]; mesh.visible = true; mesh.position.copy(from);
      const ctrl = new V3((from.x + to.x) / 2 - dz * s * 5.5, Math.max(from.y, to.y) + 0.4, (from.z + to.z) / 2 + dx * s * 5.5);
      const light = w.fx.addLight({ pos: from.clone(), color: this.life === 1 ? 0xffc060 : 0x8fc8ff, intensity: 30, dist: 11, on: true, prio: 2.5 });
      this.discs.push({ mesh, from, ctrl, to, t: 0, ph: 0, D, hit: [false, false], dmg: A.dmg, A, prev: from.clone(), pos: from.clone(), light, s, dx, dz });
    }
    w.audio.whoosh(2.2, true);
  }
  _discs(dt) {
    if (!this.discs || !this.discs.length) return;
    const w = this.w, p = w.player, hand = this.rig.handL;
    const bez = (out, a, c, b, u) => { const v = 1 - u; return out.set(v * v * a.x + 2 * v * u * c.x + u * u * b.x, v * v * a.y + 2 * v * u * c.y + u * u * b.y, v * v * a.z + 2 * v * u * c.z + u * u * b.z); };
    for (let i = this.discs.length - 1; i >= 0; i--) {
      const q = this.discs[i], D = q.D; q.t += dt * this.ts; q.prev.copy(q.pos);
      if (q.ph === 0) { // going out it bends after you a little, as a chakra does
        const AR = w.level.arena, k = Math.min(1, dt * 2.5); let tx = p.pos.x + q.dx * 2.4, tz = p.pos.z + q.dz * 2.4;
        const ax = tx - AR.x, az = tz - AR.z, ad = Math.hypot(ax, az); if (ad > AR.r - 0.6) { tx = AR.x + ax / ad * (AR.r - 0.6); tz = AR.z + az / ad * (AR.r - 0.6); }
        if (!p.dead) { q.to.x += (tx - q.to.x) * k; q.to.z += (tz - q.to.z) * k; }
        const u = sat(q.t / D.out); bez(q.pos, q.from, q.ctrl, q.to, 1 - (1 - u) * (1 - u)); if (u >= 1) { q.ph = 1; q.t = 0; }
      }
      else if (q.ph === 1) { q.pos.copy(q.to); q.pos.y += Math.sin(q.t * 30) * 0.05; if (q.t >= D.hang) { q.ph = 2; q.t = 0; q.back = q.pos.clone(); q.ctrl2 = new V3(q.ctrl.x * 0.4 + q.to.x * 0.6 + (Math.random() - 0.5) * 2, q.to.y + 0.6, q.ctrl.z * 0.4 + q.to.z * 0.6); } }
      else { const u = sat(q.t / D.back); bez(q.pos, q.back, q.ctrl2, hand, u * u); if (u >= 1 || this.dead || this.state === 'fall') { q.mesh.visible = false; if (q.light) w.fx.removeLight(q.light); this.discs.splice(i, 1); continue; } }
      q.mesh.position.copy(q.pos); q.mesh.rotation.set(0.15 * Math.sin(q.t * 3), q.mesh.rotation.y + dt * 26, 0.1);
      if (q.light) q.light.pos.copy(q.pos);
      const L1 = this.life === 1; // a ring of light where it spins, and sparks thrown off its edge
      w.fx.glow(q.pos, 1.5, L1 ? 1.3 : 0.6, L1 ? 0.9 : 1.0, L1 ? 0.35 : 2.0, 0.05, 0.5);
      for (let k = 0; k < 2; k++) { const a = Math.random() * 6.283; w.fx.add.spawn({ x: q.pos.x + Math.cos(a) * 0.7, y: q.pos.y, z: q.pos.z + Math.sin(a) * 0.7, vx: -Math.sin(a) * 4, vy: Math.random() * 0.6, vz: Math.cos(a) * 4, life: 0.25, s0: 0.12, s1: 0.03, r: L1 ? 2.0 : 0.9, g: L1 ? 1.3 : 1.4, b: L1 ? 0.4 : 2.8, a: 0.9, drag: 3 }); }
      // what it cuts: one blow going out, one coming back
      const k = q.ph === 2 ? 1 : 0;
      if (!q.hit[k] && !p.dead) {
        _p0.copy(p.pos); _p0.y += 0.15; _p1.copy(p.pos); _p1.y += p.state === 'roll' ? 0.9 : p.height;
        if (segSegDist(q.prev, q.pos, _p0, _p1, _h) < D.r + p.radius) {
          _d.set(p.pos.x - q.prev.x, 0, p.pos.z - q.prev.z); if (_d.lengthSq() < 1e-4) _d.set(1, 0, 0); _d.normalize();
          const res = p.takeHit({ dmg: q.dmg * this.dmgK, stam: q.A.stam ?? 40, dir: _d, kb: q.A.kb, from: this, attackId: q.A.id });
          (this.discLog ||= {})[res] = (this.discLog[res] || 0) + 1; // (read by the test scripts)
          if (res !== 'dodged') q.hit[k] = true;
          if (res === 'hit' || res === 'dead') w.onPlayerHit(this, q.A);
          if (res === 'blocked') w.fx.sparks(q.pos, _b.set(0, 1, 0), 14, 6, [1.8, 1.4, 0.8]);
        }
      }
    }
  }
  update(dt) {
    const was = this.state;
    super.update(dt);
    if (this.gone) return;
    if (was === 'attack' && this.state === 'fight' && this.life === 1) this.cd *= LIFE1.rest;
    const A = this.cur, w = this.w;
    if (this.state === 'attack' && A && A.disc) {
      this.held.visible = this.t > 0.25 && this.t < A.disc.t;
      if (!this.evDone.disc && this.t >= A.disc.t) { this.evDone.disc = true; this._throw(A); }
    } else this.held.visible = false;
    this._discs(dt);
    if (this.husk && this.husk.root.visible) { // the body he left crumbles to ash
      this.huskT += dt; const k = sat((this.huskT - 0.8) / 2.4);
      if (k > 0 && Math.random() < dt * 30) w.fx.crumble(this.husk, 6);
      this.husk.root.scale.setScalar(this.husk.scale * Math.max(0.02, 1 - k)); this.husk.root.position.y = this.pos.y - k * 0.4;
      if (k >= 1) this.husk.root.visible = false;
    }
  }
  aura(dt) { // in the second life the storm is in him: the blade crackles, a cold light in his chest
    const w = this.w, rig = this.rig;
    if (this.life === 2 && !this.dead) {
      if (Math.random() < dt * 34) { _a.lerpVectors(rig.wBase, rig.wTip, 0.2 + Math.random() * 0.8); w.fx.sparks(_a, _b.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5), 2, 3, [0.9, 1.4, 3.0]); }
      if (Math.random() < dt * 8) w.fx.glow(rig.chestPos, 0.9, 0.5, 0.8, 1.8, 0.2, 0.5);
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0x7ab8ff, intensity: 30, dist: 18, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.copy(rig.chestPos);
    } else if (this.bladeLight) this.bladeLight.on = false;
  }
}
BOSSES.nishumbha = Nishumbha;
