// Level 9's own kinds. Durgama, the asura king who won the Vedas from the creator by penance and took them away, and
// with them the rain: a sorcerer-king with a staff whose head is an empty water-pot. Four palm-leaf manuscripts turn
// around him as wards; each time his stance breaks one goes free, up into the cloud, and the rain comes nearer. He
// sends whirlwinds of dust across the pan, throws you off with a burst, and in his second half calls up dust-wraiths.
// Dhūli, the dust-wraith: what he calls up, and what the dust of the dead forest stands up as.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { Rig, KINDS, mergeJointMeshes, ball, box, at, std } from '../rig.js';
import { EC, EB, clip, R, P, stag, death } from '../anims.js';
import { pleatGeometry } from '../body.js';
import { visualRandom, clamp, sat, smooth, angDiff, turnToward, yawOf } from '../util.js';
import { asceticFace, asceticMantle, wraithHead, wraithWrap } from './sculpt.js';
import { DUST } from './world.js';
const STORM = { r: 0.075, g: 0.05, b: 0.032 }; // his whirlwinds: dark columns against the pale pan

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3();

// ================= looks =================
KINDS.durgama = {
  scale: 2.0, limb: 1.0, torso: 1.06, shoulder: 1.2, arm: 1.1, leg: 1.02, hunch: 4,
  skin: 0x6e6458, cloth: 0x9a6428, cloth2: 0x4e1a0e, gold: 0xc9a04a, steel: 0x8a7a60, hair: 0x15100c, eye: 0xffb860,
  weapon: 'none', shield: null, head: 'none', boss: true, dhoti: 0.98, look: { head: asceticFace, costume: dressDurgama },
};
KINDS.dhuli = {
  scale: 1.02, limb: 0.74, torso: 0.84, shoulder: 0.96, arm: 1.22, leg: 0.95, hunch: 24,
  skin: 0x8c7456, cloth: 0x5c4430, cloth2: 0x42301e, gold: 0x6a5a3a, steel: 0x6d5a4d, hair: 0x2e2218, eye: 0xffd27a,
  weapon: 'claws', shield: null, head: 'wild', claws: true, ragged: true, look: { head: wraithHead, costume: wraithWrap },
};

// An ascetic who became a king: ash on the brow and the body, a tall crown, a long beard, a cape of dust-ochre,
// and a staff topped with a gold water-pot that has nothing in it.
function dressDurgama(rig) {
  asceticMantle(rig);
  const M = rig.M, bead = std(0x4a2a1a, { roughness: 0.6 });
  rig.mats.push(bead);
  const add = (parent, m, x, y, z, rx = 0, ry = 0, rz = 0) => { at(m, x, y, z, rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const head = rig.head;
  // Open rays leave the dark bindings of the crown visible.
  for (let i = 0; i < 12; i++) { const a = -1.2 + i * (2.4 / 11); add(head, box(0.02, 0.26, 0.01, M.gold), Math.sin(a) * 0.26, 0.3 + Math.cos(a) * 0.26, -0.12, 0, 0, -a); }
  add(head, new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.012, 4, 20, Math.PI * 0.8), M.gold), 0, 0.3, -0.12, 0, 0, Math.PI * 0.1);
  add(head, new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.5, 7), M.hair), 0, -0.02, -0.1, Math.PI + 0.3);
  for (const sx of [-1, 1]) add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10), M.gold), sx * 0.118, 0.07, 0, 0, 0, Math.PI / 2);
  // beads of a penitent over the chest
  for (let i = 0; i < 11; i++) { const a = -1.1 + i * 0.22; add(rig.chest, ball(0.026, bead, 0), Math.sin(a) * 0.2, 0.26 - Math.cos(a) * 0.17, 0.12 + Math.cos(a) * 0.05); }
  // long panels from the waist, and a cape from the shoulders
  const T = KINDS.durgama.torso;
  add(rig.hips, new THREE.Mesh(pleatGeometry(0.2 * T, 0.86, 5, 1.6), M.cloth2), 0, 0.07, 0.13 * T, -0.05);
  add(rig.hips, new THREE.Mesh(pleatGeometry(0.24 * T, 0.8, 5, 1.5), M.cloth), 0, 0.06, -0.15 * T, 0.07, Math.PI);
  for (const sx of [-1, 1]) add(rig.hips, new THREE.Mesh(pleatGeometry(0.12 * T, 0.7, 3, 1.4), M.cloth), sx * 0.16 * T, 0.06, 0, 0, sx * Math.PI / 2);
  add(rig.chest, new THREE.Mesh(pleatGeometry(0.44, 1.15, 6, 1.7), M.cloth), 0, 0.44, -0.13, 0.12, Math.PI);
}

function armDurgama(rig) {
  const M = rig.M, wood = std(0x4a3424, { roughness: 0.75 });
  rig.mats.push(wood);
  const add = (parent, m, x, y, z, rx = 0, ry = 0, rz = 0) => { at(m, x, y, z, rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  // the staff: a long dark shaft bound in gold, its head a water-pot
  const S = rig.weapon;
  add(S, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.027, 1.92, 7), wood), 0, 0, 0.2, Math.PI / 2);
  for (const z of [-0.62, 0.0, 0.55, 1.02]) add(S, new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.04, 8), M.gold), 0, 0, z, Math.PI / 2);
  add(S, new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), M.gold), 0, 0, -0.81, -Math.PI / 2);
  const pot = new THREE.LatheGeometry([[0.001, 0], [0.04, 0.0], [0.085, 0.06], [0.1, 0.12], [0.08, 0.19], [0.045, 0.22], [0.067, 0.25], [0.05, 0.25], [0.042, 0.20], [0.001, 0.135]].map((p) => new THREE.Vector2(p[0], p[1])), 12);
  add(S, new THREE.Mesh(pot, M.gold), 0, 0, 1.13, Math.PI / 2);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(S, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 4), M.gold), Math.cos(a) * 0.04, Math.sin(a) * 0.04, 1.43, Math.PI / 2 - Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); } // dead leaves of gold in its mouth
  rig.wLen = 1.36; rig.wBaseOff = 0.3;
  rig.wShaftBaseOff = -0.86;
  mergeJointMeshes(S);
  return rig;
}

// ================= motion =================
const DB = EB.durgama = P({ hipYaw: -12, spYaw: -6, hdYaw: 14, hipY: -0.06, spPitch: 2, hdPitch: 4, fLx: 0.22, fRx: -0.22, fLz: 0.14, fRz: -0.12, rAz: 46, rEl: -44, rR: 0.76, bAz: 2, bEl: 84, lAz: 28, lEl: -56, lR: 0.84, sAz: 60 });
{
  const b = DB, base = { base: b };
  const sweepKeys = [
    { t: 0.36, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 80, hipY: -0.17, rAz: 120, rEl: 8, rR: 0.85, bAz: 170, bEl: 8, lAz: -10, lEl: -10, lR: 0.6 },
    { t: 0.72, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
    { t: 0.83, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 22, hdYaw: -6, hipY: -0.37, rAz: 20, rEl: -35, rR: 1, bAz: 15, bEl: -10, hipZ: 0.2, fLz: 0.45 },
    { t: 0.95, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -32, bAz: -118, bEl: -13 },
  ];
  const sit = { hipY: -0.62, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 8, hdPitch: 18, fLz: 0.3, fRz: 0.3, fLx: 0.3, fRx: -0.3, rAz: 30, rEl: -22, rR: 0.7, bAz: 0, bEl: 88, lAz: 20, lEl: -50, lR: 0.7 };
  const C0 = EC.boss;
  EC.durgama = {
    stag: stag(b),
    death: clip(C0.death.keys.map((k) => Object.assign({ t: k.t }, k.p, k.t < 1 ? {} : { bAz: 30, bEl: -80 })), base),
    sit: P(Object.assign({}, b, sit)), // on the pan where the last water stood, eyes shut, the four turning round him
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, sit),
      { t: 0.9, e: 'io', hdPitch: -6 },
      { t: 2.0, e: 'io', hipY: -0.12, spPitch: -4, fLz: 0.16, fRz: -0.12, fLx: 0.24, fRx: -0.24, rAz: 50, rEl: -30, bEl: 84 },
      { t: 2.5, e: 'out', spPitch: -22, hdPitch: -30, rAz: 24, rEl: 100, rR: 0.98, bAz: 0, bEl: 88, lAz: 100, lEl: 18, lR: 0.9 },
      { t: 3.3, e: 'lin' },
      R(3.9, b),
    ], base),
    roar: clip([
      { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -40, rR: 0.7, bAz: 0, bEl: 88, lAz: 40, lEl: -50, lR: 0.7 },
      { t: 0.75, e: 'snap', hipY: -0.1, spPitch: -26, hdPitch: -36, rAz: 26, rEl: 100, rR: 0.98, bAz: 0, bEl: 88, lAz: 105, lEl: 10, lR: 0.95, fLx: 0.32, fRx: -0.32 },
      { t: 1.9, e: 'lin' },
      R(2.5, b),
    ], base),
    stun: clip([
      { t: 0.3, e: 'out', hipY: -0.52, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 30, bEl: 60, lAz: 20, lEl: -60, lR: 0.9 },
      { t: 2.3, e: 'lin', spPitch: 30 },
      R(2.9, b),
    ], base),
    strike: clip([ // the staff brought down across you from over his right shoulder, after a plain lift and hold
      { t: 0.45, e: 'out', hipYaw: -26, spYaw: -34, hdYaw: 50, hipY: -0.12, spPitch: -12, rAz: 60, rEl: 96, rR: 0.86, bAz: 140, bEl: 120, lAz: 20, lEl: -20, lR: 0.7, fLz: 0.2, fRz: -0.24 },
      { t: 0.84, e: 'io', spYaw: -42, spPitch: -18, rEl: 106, bEl: 136 },
      { t: 0.94, e: 'in', hipYaw: -4, spYaw: 4, hdYaw: 0, spPitch: 12, rAz: 24, rEl: 40, rR: 1.0, bAz: 10, bEl: 30, hipZ: 0.14, fLz: 0.45 },
      { t: 1.06, e: 'lin', hipYaw: 10, spYaw: 26, hdYaw: -20, spPitch: 38, hipY: -0.38, hipZ: 0.24, rAz: -12, rEl: -40, rR: 0.95, bAz: -24, bEl: -42 },
      { t: 1.4, e: 'out', rEl: -32, bEl: -54 },
      R(1.85, b),
    ], base),
    combo: clip([ // swept out level, then back the other way
      ...sweepKeys,
      { t: 1.27, e: 'out', hipYaw: 20, spYaw: 64, spPitch: 3, hdYaw: -70, hipY: -0.17, rAz: -84, rEl: 6, rR: 0.8, bAz: -160, bEl: 10 },
      { t: 1.45, e: 'io', spYaw: 68, rAz: -88 },
      { t: 1.53, e: 'in', hipYaw: 0, spYaw: 0, spPitch: 22, hdYaw: 0, hipY: -0.38, rAz: 10, rEl: -35, rR: 1, bAz: 5, bEl: -9, hipZ: 0.24, fRz: 0.3 },
      { t: 1.65, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 70, rAz: 90, rEl: -30, bAz: 125, bEl: -12 },
      { t: 1.99, e: 'out', rAz: 104, bAz: 150 },
      R(2.6, b),
    ], base),
    fall: clip([ // both hands, high and long, then the whole staff into the ground
      { t: 0.55, e: 'out', spPitch: -20, hipY: -0.04, hipYaw: 0, spYaw: 0, hdYaw: 0, hdPitch: -14, rAz: 16, rEl: 112, rR: 0.88, bAz: 6, bEl: 158, lAz: 12, lEl: 104, lR: 0.84 },
      { t: 1.08, e: 'io', spPitch: -27, rEl: 120, bEl: 168, lEl: 112 },
      { t: 1.16, e: 'in', spPitch: 6, rEl: 62, rR: 1, bEl: 60, lEl: 52, hipZ: 0.12 },
      { t: 1.25, e: 'lin', spPitch: 44, hipY: -0.38, hipZ: 0.26, rAz: -16, rEl: -40, bAz: 0, bEl: -23, lAz: 5, lEl: -34, lR: 0.9, fLz: 0.46 },
      { t: 1.8, e: 'out' },
      R(2.5, b),
    ], base),
    ride: clip([ // the dust takes him up and puts him down on you
      { t: 0.38, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: 60, rR: 0.85, bAz: 0, bEl: 90, lAz: 50, lEl: 30, lR: 0.8 },
      { t: 0.6, e: 'io', hipY: -0.48 },
      { t: 0.92, e: 'out', bodyY: 1.5, hipY: -0.1, spPitch: -10, rAz: 20, rEl: 100, rR: 0.95, bAz: 0, bEl: 150, lAz: 30, lEl: 80, lR: 0.9, fLy: 0.3, fRy: 0.25, fLz: 0.12, fRz: -0.3 },
      { t: 1.25, e: 'in', bodyY: 0, hipY: -0.42, spPitch: 44, rAz: 5, rEl: -30, rR: 1, bAz: 0, bEl: -58, lAz: 5, lEl: -32, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.42, fRz: -0.2 },
      { t: 1.8, e: 'lin' },
      R(2.4, b),
    ], base),
    burst: clip([ // the staff upright in both hands, lifted high and held, then driven down: everything near is thrown off
      { t: 0.4, e: 'out', hipY: -0.02, spPitch: -12, hipYaw: 0, spYaw: 0, hdYaw: 0, hdPitch: -10, rAz: 26, rEl: 44, rR: 0.78, bAz: 0, bEl: 88, lAz: 26, lEl: 36, lR: 0.76, fLx: 0.3, fRx: -0.3 },
      { t: 0.76, e: 'io', rEl: 56, lEl: 48, spPitch: -18 },
      { t: 0.86, e: 'in', hipY: -0.3, spPitch: 18, hdPitch: 6, rEl: -40, rR: 0.76, lEl: -40, bEl: 88 },
      { t: 1.12, e: 'lin' },
      R(1.6, b),
    ], base),
    whirl: clip([ // the staff swung round over his head, then pointed: the dust goes where it points
      { t: 0.3, e: 'out', hipYaw: -30, spYaw: -40, hdYaw: 60, hipY: -0.16, rAz: 40, rEl: 100, rR: 0.9, bAz: 90, bEl: 10, lAz: 40, lEl: 10, lR: 0.7 },
      { t: 0.55, e: 'lin', spYaw: -10, rAz: -20, bAz: -40 },
      { t: 0.78, e: 'lin', spYaw: -50, rAz: 80, bAz: 160 },
      { t: 0.95, e: 'snap', hipYaw: 4, spYaw: 20, hdYaw: -16, hipY: -0.24, hipZ: 0.2, spPitch: 16, rAz: 6, rEl: 4, rR: 1.0, bAz: 0, bEl: 2, fLz: 0.55, lAz: 30, lEl: -40, lR: 0.7 },
      { t: 1.4, e: 'lin' },
      R(2.1, b),
    ], base),
    summon: clip([ // held up to the sky that will not answer him, then struck down into the pan
      { t: 0.5, e: 'out', hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.06, spPitch: -16, hdPitch: -28, rAz: 22, rEl: 100, rR: 0.96, bAz: 0, bEl: 88, lAz: 96, lEl: 24, lR: 0.9, fLx: 0.3, fRx: -0.3 },
      { t: 1.15, e: 'io', rEl: 108, spPitch: -20 },
      { t: 1.3, e: 'snap', hipY: -0.3, spPitch: 20, hdPitch: 10, rEl: -30, rR: 0.8, bEl: 84, lAz: 60, lEl: -20 },
      { t: 1.9, e: 'lin' },
      R(2.4, b),
    ], base),
  };
}
const DH = EB.dhuli = P({ hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.18, spPitch: 10, hdPitch: -16, rAz: 34, rEl: -40, rR: 0.72, bAz: 10, bEl: -20, lAz: 34, lEl: -40, lR: 0.72, fLx: 0.2, fRx: -0.2, fLz: 0.12, fRz: -0.1 });
EC.dhuli = {
  stag: stag(DH), death: death(DH),
  kneel: P(Object.assign({}, DH, { hipY: -0.55, spPitch: 40, hdPitch: 24, fLz: 0.26, fRz: -0.3, rAz: 24, rEl: -60, rR: 0.8, lAz: 20, lEl: -60, lR: 0.8 })),
  claws: EC.pishacha.claws,
  rake: clip([ // both arms high, then down across you as it lunges
    { t: 0.4, e: 'out', hipY: -0.3, spPitch: -6, hdPitch: -10, rAz: 40, rEl: 80, rR: 0.85, bAz: 10, bEl: 90, lAz: 40, lEl: 80, lR: 0.85 },
    { t: 0.66, e: 'io', hipY: -0.34, rEl: 90, lEl: 90 },
    { t: 0.74, e: 'in', hipZ: 0.3, spPitch: 30, rAz: 10, rEl: 0, rR: 1, lAz: 10, lEl: 0, lR: 1, fLz: 0.4 },
    { t: 0.86, e: 'lin', spPitch: 44, hipY: -0.4, rEl: -50, lEl: -50, bEl: -40 },
    { t: 1.1, e: 'out' },
    R(1.5, DH),
  ], { base: DH }),
};

// ================= numbers =================
EDEF.durgama = {
  rig: 'durgama', name: 'Durgama, Who Holds the Rain', hp: 1950, speed: 3.0, walk: 1.4, turn: 3.4, radius: 1.0, aggro: 99, poise: 185, tejas: 4200, circle: [4.8, 6.6], hitR: 0.32, heavy: true, boss: true, trail: 0xe0b878, voice: [46, true],
  attacks: [
    { id: 'strike', dur: 1.85, act: [[0.89, 1.07]], dmg: 52, stam: 72, range: 5.4, track: 0.8, lunge: [[0.82, 1.04, 1.8]], cd: [0.8, 1.4], w: 2, kb: 6.5 },
    { id: 'combo', dur: 2.6, act: [[0.78, 0.96], [1.48, 1.66]], dmg: 42, stam: 60, range: 5.2, track: 0.7, track2: [1.0, 1.44], lunge: [[0.72, 0.94, 1.7], [1.44, 1.64, 1.9]], cd: [1.15, 1.75], w: 1.8, kb: 6 },
    { id: 'fall', dur: 2.5, act: [[1.15, 1.27]], dmg: 78, stam: 72, range: 5.4, track: 1.02, lunge: [[1.1, 1.25, 1.3]], aoe: { t: 1.26, r: 2.8, dmg: 40, stam: 50, at: 'tip', kb: 6.5 }, cd: [0.9, 1.5], w: 1.3, kb: 7, heavyHit: true },
    { id: 'ride', dur: 2.4, act: [], range: 17, min: 7.5, track: 0.55, leap: [0.6, 1.25], air: [0.62, 1.2], aoe: { t: 1.25, r: 3.6, dmg: 60, stam: 70, at: 'self', kb: 7.5, heavyHit: true }, cd: [0.8, 1.3], w: 2.4 },
    { id: 'burst', dur: 1.6, act: [], range: 3.0, track: 0.1, aoe: { t: 0.86, r: 3.7, dmg: 30, stam: 40, at: 'self', kb: 12, heavyHit: true }, cd: [0.8, 1.2], w: 0, close: true }, // index 4: the close one (Boss.pick); a long, plain lift before it
    { id: 'whirl', dur: 2.1, act: [], range: 20, min: 4.5, track: 1.0, whirl: 0.95, cd: [1.0, 1.6], w: 2.2 },
    { id: 'summon', dur: 2.4, act: [], range: 40, track: 0.6, summon: 1.3, cd: [1.0, 1.5], w: 1.0, phase: 2 },
  ],
};
export const WHIRL = { dmg: 42, stam: 40, kb: 7, speed: 5.4, r: 0.95, life: 4.4, steer: 0.75 };
EDEF.dhuli = {
  rig: 'dhuli', name: 'Dhūli, a Dust-Wraith', hp: 52, speed: 3.9, walk: 1.7, turn: 7, radius: 0.4, aggro: 10, poise: 18, tejas: 40, circle: [2.6, 3.8], hitR: 0.2, voice: [150, false],
  attacks: [
    { id: 'claws', dur: 1.2, act: [[0.37, 0.47], [0.61, 0.71]], hands: ['R', 'L'], dmg: 12, stam: 12, range: 2.0, track: 0.34, track2: [0.48, 0.6], lunge: [[0.34, 0.46, 0.9], [0.58, 0.7, 0.9]], cd: [0.6, 1.2], w: 2, kb: 2 },
    { id: 'rake', dur: 1.5, act: [[0.74, 0.88]], hands: ['B'], dmg: 17, stam: 22, range: 4.6, min: 2.4, track: 0.62, lunge: [[0.64, 0.86, 2.6]], cd: [0.8, 1.5], w: 1.6, kb: 4 },
  ],
};
const WARD_K = [0.72, 0.8, 0.88, 0.94, 1.0]; // what of a blow reaches him with 4, 3, 2, 1, 0 wards still turning

// ================= the dust-wraith =================
class Dhuli extends Enemy {
  constructor(world, kind, spawn) {
    super(world, kind, spawn);
    // Called up in haste, thinner than the forest's. Set this before the recorder sees the new arrival.
    if (spawn.summoned) { this.hp *= 0.6; this.dmgK *= 0.85; }
  }
  _idlePose() { // a placed one waits half sunk in the dust it is made of
    if (this.spawn.idle === 'kneel' && !this.aggro) { this._sunk ??= P(Object.assign({}, this.clips.kneel, { bodyY: -0.5 })); return this._sunk; }
    return this.base;
  }
  alert(silent) {
    if (this.aggro || this.dead) return;
    const kneel = this.spawn.idle === 'kneel';
    super.alert(silent);
    if (kneel) this.emerge();
  }
  emerge() { this.aggro = true; this.setState('emerge', 0.08); this.w.fx.ring(this.pos, 1.6, 26, 0.18); }
  updateExtra(dt, dist, toP) {
    if (this.state === 'emerge') {
      this.yaw = turnToward(this.yaw, toP, this.def.turn * dt);
      if (Math.random() < dt * 40) this.w.level.whirl(this.w.fx, this.pos.x, this.pos.z, 0.55, 1, this.t * 9, 0.22);
      if (this.t >= 0.95) { this.cd = Math.max(this.cd, 0.3); this.setState('fight', 0.25); }
    }
  }
  animExtra(Pz) {
    if (this.state === 'emerge') { Object.assign(Pz, this.clips.kneel); Pz.bodyY = -0.6 * (1 - smooth(sat(this.t / 0.8))); Pz.spPitch -= 30 * smooth(sat(this.t / 0.9)); return; }
    super.animExtra(Pz);
  }
  update(dt) {
    super.update(dt);
    if (this.gone || !this.active) return;
    const fx = this.w.fx, R = Math.random;
    if (!this.dead && R() < dt * 14) fx.alpha.spawn({ x: this.pos.x + (R() - 0.5) * 0.6, y: this.pos.y + 0.1 + R() * 0.8, z: this.pos.z + (R() - 0.5) * 0.6, vx: (R() - 0.5) * 0.6, vy: 0.3 + R() * 0.4, vz: (R() - 0.5) * 0.6, life: 1.2, s0: 0.3, s1: 0.9, ...DUST, a: 0.2, drag: 1.2 });
    if (this.dead && !this._fell) { this._fell = true; for (let i = 0; i < 18; i++) fx.alpha.spawn({ x: this.pos.x + (R() - 0.5) * 0.8, y: this.pos.y + R() * 1.6, z: this.pos.z + (R() - 0.5) * 0.8, vx: (R() - 0.5) * 1.4, vy: -0.2 + R() * 0.6, vz: (R() - 0.5) * 1.4, life: 1.4 + R(), s0: 0.4, s1: 1.4, ...DUST, a: 0.3, drag: 1.4 }); }
  }
  reset() { super.reset(); this._fell = false; }
}
KLASS.dhuli = Dhuli;

// ================= Durgama =================
class Durgama extends Boss {
  constructor(world, kind, spawn) {
    super(world, kind, spawn);
    this.whirls = []; this.freed = 0; this.sinceSummon = 99;
    this._makeWards();
    this.wardLight = world.fx.addLight({ pos: new V3(), color: 0xffc070, intensity: 16, dist: 11, on: false, prio: 2.2 });
  }
  makeRig() { const r = new Rig('durgama'); return visualRandom(() => armDurgama(r)); }
  reset() {
    super.reset();
    this.freed = 0; this.sinceSummon = 99; this.stuns = 0;
    if (this.whirls) this.whirls.length = 0;
    if (this.wards) for (const W of this.wards) { W.free = false; W.flashed = false; W.g.visible = true; }
  }
  _makeWards() { // four bundles of palm leaf between boards, tied with red cord: what he took
    const board = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 }), cord = new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.9 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0xd8c690, roughness: 0.85, emissive: 0x9a6a20, emissiveIntensity: 0.32 });
    this.wards = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.add(at(box(0.72, 0.045, 0.2, board), 0, 0.07, 0)); g.add(at(box(0.72, 0.045, 0.2, board), 0, -0.07, 0)); g.add(at(box(0.66, 0.1, 0.16, leaf), 0, 0, 0));
      for (const x of [-0.2, 0.2]) g.add(at(box(0.03, 0.2, 0.225, cord), x, 0, 0));
      g.scale.setScalar(1.15); this.w.scene.add(g);
      this.wards.push({ g, i, free: false, ft: 0, a0: 0, from: new V3() });
    }
  }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    const A = this.def.attacks;
    if ((dist < 2.7 || (behind && dist < 3.6)) && this.lastId !== 'burst' && Math.random() < 0.55) return A[4];
    const alive = this.w.enemies.filter((e) => e.kind === 'dhuli' && e.temp && !e.dead).length, opts = [];
    for (const a of A) {
      if (a.close || (a.phase && this.phase < a.phase)) continue;
      if (a.min != null && (dist < a.min || dist > a.range)) continue;
      if (a.summon && (alive >= 2 || this.sinceSummon < 18)) continue;
      let w = a.w; if (a.id === this.lastId) w *= 0.4; if (a.whirl && dist > 8) w *= 1.6;
      opts.push([a, w]);
    }
    if (!opts.length) return A[0];
    let tot = 0; for (const o of opts) tot += o[1];
    let r = Math.random() * tot; for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }
  takeHit(h) {
    if (this.awake && !this.dead && !this.invulnerable) {
      const k = WARD_K[this.freed];
      if (k < 1) { // a ward turns part of every blow
        h = Object.assign({}, h, { dmg: h.dmg * k });
        let best = null, bd = 1e9; for (const W of this.wards) { if (W.free) continue; const d = W.g.position.distanceToSquared(h.point); if (d < bd) { bd = d; best = W; } }
        if (best) this.w.fx.sparks(best.g.position, _b.set(0, 1, 0), 5, 2.4, [1.8, 1.4, 0.6]);
      }
    }
    const res = super.takeHit(h);
    // greed is answered: a third blow in a row while he stands between attacks is often met with the burst
    if (res === 'hit' && this.awake) {
      const now = this.w.time; this.chain = now - (this.lastHitT ?? -9) < 1.3 ? (this.chain || 0) + 1 : 1; this.lastHitT = now;
      if (this.chain >= 3 && this.state === 'fight' && Math.random() < 0.6) { this.chain = 0; const p = this.w.player; this.startAttack(this.def.attacks[4], Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z)); }
    }
    return res;
  }
  onPoiseBreak(h) {
    super.onPoiseBreak(h);
    if (this.state === 'stun') {
      this.stuns = (this.stuns || 0) + 1; if (this.freed < 4) this.freeWard();
      for (const e of this.w.enemies) if (e.kind === 'dhuli' && e.temp && !e.dead) e.die(_d.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize()); // when his stance breaks, the dust he called falls back down
    }
  }
  freeWard(quiet) {
    const W = this.wards.find((q) => !q.free); if (!W) return;
    W.free = true; W.ft = 0; W.flashed = false; W.from.copy(W.g.position);
    this.freed++;
    if (quiet) return;
    const w = this.w, wx = w.level.weather;
    wx.stage(this.freed); wx.strike(2.4, 0.55 + this.freed * 0.1);
    this.bar();
    const say = ['', 'One of the four goes up into the dark. Far off, thunder.', 'A second goes free. The cloud is closer.', 'A drop of rain lands on the pan. Then another.', 'The last of them goes up. He holds nothing now but the staff.'][this.freed];
    if (say) w.cue(say, 4.5);
  }
  bar() { this.w.bossBar(null, `${this.def.name}   ${'◆'.repeat(4 - this.freed)}${'◇'.repeat(this.freed)}`); }
  die(dir) {
    super.die(dir);
    for (const W of this.wards) if (!W.free) { W.free = true; W.ft = -Math.random() * 0.6; W.flashed = false; W.from.copy(W.g.position); }
    this.freed = 4;
    for (const q of this.whirls) { q.hit = true; q.life = Math.min(q.life, 0.3); }
    for (const e of this.w.enemies) if (e.kind === 'dhuli' && e.temp && !e.dead) e.die(_d.set(e.pos.x - this.pos.x, 0, e.pos.z - this.pos.z).normalize()); // his dust falls down with him
  }
  updateExtra(dt, dist, toP) {
    if (this.state === 'rise' && this.t > 0.8 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.9 * dt);
    const wasRoar = this.state === 'roar';
    super.updateExtra(dt, dist, toP);
    if (wasRoar && this.state === 'fight') { this.next = this.def.attacks[6]; this.pickT = 1.6; this.cd = 0.35; this.sinceSummon = 99; } // his second half begins with the dust standing up
  }
  update(dt) {
    const was = this.state, prev = this.cur;
    super.update(dt);
    this.sinceSummon += dt;
    // in his second half a staff blow that missed is often followed at once: dust thrown after you, or the burst if you stayed close
    if (was === 'attack' && this.state === 'fight' && this.phase > 1 && prev && (prev.id === 'strike' || prev.id === 'combo') && !this.w.player.dead && Math.random() < 0.35) {
      const p = this.w.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.startAttack(this.def.attacks[d > 4.5 ? 5 : 4], d);
    }
    if (this.state === 'attack' && !this.dead) {
      const A = this.cur;
      if (A.id === 'ride' && !this.evDone.landingDust && this.t >= A.track && this.t < A.aoe.t) {
        this.evDone.landingDust = true;
        this._landingDust(A);
      }
      if (A.whirl && !this.evDone.whirl && this.t >= A.whirl) { this.evDone.whirl = true; this._whirl(); }
      if (A.summon && !this.evDone.summon && this.t >= A.summon) { this.evDone.summon = true; this._summon(); }
    }
    this._updateWhirls(dt); this._updateWards(dt);
  }
  _landingDust(A) {
    // Once his heading locks, three low curls of dust draw together where the staff will land.
    const { level, fx } = this.w, arena = level.arena, [launch, land] = A.leap;
    const remaining = this.leapDist * (1 - sat((this.t - launch) / (land - launch)));
    const dx = this.pos.x + Math.sin(this.yaw) * remaining - arena.x, dz = this.pos.z + Math.cos(this.yaw) * remaining - arena.z;
    const k = Math.min(1, (arena.r - this.radius - 0.2) / (Math.hypot(dx, dz) || 1));
    const x = arena.x + k * dx, z = arena.z + k * dz;
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 15; i++) {
      const u = i / 14, angle = this.yaw + arm * Math.PI * 2 / 3 + u * 1.6;
      const ripple = Math.sin(i * 2.4 + arm);
      const radius = A.aoe.r * (0.66 + 0.31 * u) + ripple * 0.14, c = Math.cos(angle), s = Math.sin(angle);
      const px = x + c * radius, pz = z + s * radius;
      fx.alpha.spawn({ x: px, y: level.height(px, pz) + 0.1, z: pz,
        vx: -s * 1.5 - c * 0.7, vz: c * 1.5 - s * 0.7, vy: 0.14,
        life: (land - this.t) / this.ts + 0.14, s0: 0.4 + u * 0.28, s1: 0.88 + ripple * 0.18,
        r: 0.59, g: 0.36, b: 0.17, a: 0.54 - 0.21 * u, drag: 0.7 });
    }
  }
  _whirl() {
    const w = this.w, n = this.phase > 1 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const a = this.yaw + (i - (n - 1) / 2) * 0.45;
      this.whirls.push({ pos: new V3(this.pos.x + Math.sin(a) * 2.2, this.pos.y, this.pos.z + Math.cos(a) * 2.2), dir: new V3(Math.sin(a), 0, Math.cos(a)), speed: WHIRL.speed, r: WHIRL.r, life: WHIRL.life, t: 0, hit: false, ph: Math.random() * 6 });
    }
    if (w.audio._ok()) w.audio._noise({ dur: 1.8, f0: 260, fm: 900, f1: 380, q: 0.8, gain: 0.32, a: 0.25, rev: 0.3 });
    w.shake(0.2);
  }
  _funnel(i) {
    this.funnels ||= [];
    if (this.funnels[i]) return this.funnels[i];
    // Sand scours a broad foot out of the pan. Closely spaced profile rows pack the
    // shader's UV bands into fine grit at the ground and wider wisps above it.
    const g = this.funnelGeometry ||= new THREE.LatheGeometry([
      [WHIRL.r, 0], [0.90, 0.14], [0.56, 0.40], [0.36, 0.98],
      [0.58, 2.15], [1.03, 3.55], [1.30, 4.9],
    ].map(([radius, height]) => new THREE.Vector2(radius, height)), 18);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: `uniform float uT; varying vec2 vUv;
        void main(){
          vUv = uv;
          vec3 p = position;
          float lift = smoothstep(0.4, 3.8, p.y);
          float billow = sin(uv.x * 18.8496 + uv.y * 12.0 - uT * 3.0);
          p.xz *= 1.0 + (0.045 + 0.18 * lift) * billow;
          p.xz += lift * vec2(0.42 * sin(p.y * 0.8 - uT * 2.0), 0.28 * cos(p.y + uT));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float uT,uA; varying vec2 vUv;
        float grain(vec2 cell){
          vec2 p = fract(vec2(mod(cell.x, 24.0), cell.y) * vec2(0.1031, 0.1137));
          p += dot(p, p.yx + 19.19);
          return fract((p.x + p.y) * p.x);
        }
        void main(){
          float angle = vUv.x * 6.28318, h = vUv.y;
          vec2 drift = vec2(vUv.x * 24.0 + h * 7.0 - uT * 2.0, h * 14.0 - uT * 1.8);
          vec2 cell = floor(drift), f = smoothstep(0.0, 1.0, fract(drift));
          float grit = mix(mix(grain(cell), grain(cell + vec2(1,0)), f.x),
                           mix(grain(cell + vec2(0,1)), grain(cell + vec2(1,1)), f.x), f.y);
          float ribbon = sin(angle * 3.0 - h * 24.0 + uT * 3.0 + 2.6 * grit);
          float wisps = smoothstep(0.20, 0.82, 0.55 * grit + 0.35 * ribbon + 0.20);
          float foot = 1.0 - smoothstep(0.14, 0.42, h);
          vec3 dust = mix(vec3(0.045, 0.027, 0.014), vec3(0.55, 0.32, 0.14), grit * (0.65 + 0.35 * foot));
          float opacity = (0.61 + 0.22 * foot) * wisps + foot * 0.13;
          opacity *= smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(0.65, 1.0, h));
          gl_FragColor = vec4(dust, opacity * uA);
        }`,
    }));
    m.renderOrder = 9; m.frustumCulled = false; m.visible = false; this.w.scene.add(m);
    return (this.funnels[i] = m);
  }
  _updateWhirls(dt) {
    const w = this.w, p = w.player, AR = w.level.arena;
    if (this.funnels) for (const f of this.funnels) f.visible = false;
    for (let i = this.whirls.length - 1; i >= 0; i--) {
      const q = this.whirls[i]; q.t += dt; q.life -= dt;
      if (!this.awake) q.life = Math.min(q.life, 0.3);
      const rx = p.pos.x - q.pos.x, rz = p.pos.z - q.pos.z;
      if (!q.hit && !p.dead && rx * q.dir.x + rz * q.dir.z > 1.0) { const ny = turnToward(yawOf(q.dir.x, q.dir.z), yawOf(rx, rz), WHIRL.steer * dt); q.dir.set(Math.sin(ny), 0, Math.cos(ny)); } // leans after you while you are ahead of it
      const sp = q.speed * Math.min(1, q.t / 0.5);
      q.pos.x += q.dir.x * sp * dt; q.pos.z += q.dir.z * sp * dt;
      if (Math.hypot(q.pos.x - AR.x, q.pos.z - AR.z) > AR.r - 0.3) q.life = Math.min(q.life, 0.25);
      q.pos.y = w.level.height(q.pos.x, q.pos.z);
      const fade = Math.max(0, Math.min(1, q.t / 0.35, q.life / 0.5));
      const f = this._funnel(i);
      f.visible = true; f.position.set(q.pos.x, q.pos.y - 0.04, q.pos.z);
      f.rotation.y = q.t * 2.4; f.scale.y = 0.3 + 0.7 * fade;
      f.material.uniforms.uT.value = q.t + q.ph; f.material.uniforms.uA.value = fade;
      w.level.whirl(w.fx, q.pos.x, q.pos.z, 1.15, fade * dt * 110, q.t * 9 + q.ph, 0.42, 1, STORM);
      if (Math.random() < dt * 30 * fade) { const a = Math.random() * 6.283; w.fx.alpha.spawn({ x: q.pos.x + Math.cos(a) * 0.6, y: q.pos.y + 0.1, z: q.pos.z + Math.sin(a) * 0.6, vx: Math.cos(a) * 2.4 + q.dir.x * 2, vy: 0.2, vz: Math.sin(a) * 2.4 + q.dir.z * 2, life: 0.9, s0: 0.6, s1: 2.0, ...STORM, a: 0.3, drag: 1.8 }); } // the skirt it drags over the pan
      if (Math.random() < dt * 20 * fade) w.fx.add.spawn({ x: q.pos.x + (Math.random() - 0.5) * 1.2, y: q.pos.y + Math.random() * 3, z: q.pos.z + (Math.random() - 0.5) * 1.2, vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 3, life: 0.5, s0: 0.06, s1: 0.03, r: 1.0, g: 0.7, b: 0.35, a: 0.7 }); // grit catching his fires
      const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
      if (!q.hit && !p.dead && fade > 0.5 && d < q.r + p.radius && Math.abs(p.pos.y - q.pos.y) < 2) {
        if (d > 1e-3) _d.set(dx / d, 0, dz / d); else _d.copy(q.dir);
        const res = p.takeHit({ dmg: WHIRL.dmg, stam: WHIRL.stam, dir: _d, kb: WHIRL.kb, unblockable: true, from: this, attackId: 'whirl' });
        if (res !== 'dodged') { q.hit = true; q.life = Math.min(q.life, 0.6); }
      }
      if (q.life <= 0) this.whirls.splice(i, 1);
    }
  }
  _summon() {
    const w = this.w, p = w.player, AR = w.level.arena, base = yawOf(this.pos.x - p.pos.x, this.pos.z - p.pos.z);
    for (const side of [-1, 1]) { // they stand up out of the pan on either side of you
      const a = base + side * (1.5 + Math.random() * 0.5), d = 3.8 + Math.random() * 1.6;
      let x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      const ax = x - AR.x, az = z - AR.z, ad = Math.hypot(ax, az); if (ad > AR.r - 2) { x = AR.x + ax / ad * (AR.r - 2); z = AR.z + az / ad * (AR.r - 2); }
      const e = w.spawn('dhuli', x, z, { yaw: yawOf(p.pos.x - x, p.pos.z - z), idle: 'kneel', summoned: true, aggroR: 99, leash: 99 });
      e.emerge(); e.cd = 0.6;

    }
    this.sinceSummon = 0;
    w.audio.slam(2.2); w.shake(0.45); w.fx.ring(this.pos, 7, 60, 0.2);
  }
  _updateWards(dt) {
    if (!this.wards) return;
    const w = this.w, t = w.time;
    let held = 0;
    for (const W of this.wards) {
      if (W.free) {
        W.ft += dt; if (W.ft < 0) continue;
        const u = W.ft / 2.8;
        if (u >= 1) { W.g.visible = false; continue; }
        W.g.visible = true;
        const a = W.a0 + W.ft * 4;
        W.g.position.set(W.from.x + Math.cos(a) * (0.6 + u * 2.5), W.from.y + 18 * u * u + 2 * u, W.from.z + Math.sin(a) * (0.6 + u * 2.5));
        W.g.rotation.y += dt * 6; W.g.rotation.x += dt * 2.5;
        if (Math.random() < dt * 50) w.fx.add.spawn({ x: W.g.position.x, y: W.g.position.y, z: W.g.position.z, vy: -0.4, life: 0.8, s0: 0.35, s1: 0.05, r: 1.5, g: 1.1, b: 0.5, a: 0.8 });
        if (!W.flashed && u > 0.92) { W.flashed = true; w.fx.glow(W.g.position, 9, 1.4, 1.15, 0.7, 0.6, 0.9); }
        continue;
      }
      held++;
      W.g.visible = !this.gone;
      const sit = this.state === 'sit', a = t * (sit ? 0.35 : 0.95) + W.i * Math.PI / 2;
      const Rr = this.state === 'stun' ? 2.7 + Math.sin(t * 9 + W.i) * 0.25 : 2.35;
      W.a0 = a;
      W.g.position.set(this.pos.x + Math.cos(a) * Rr, this.pos.y + (sit ? 1.7 : 2.8) + Math.sin(t * 1.3 + W.i * 1.7) * 0.2, this.pos.z + Math.sin(a) * Rr);
      W.g.rotation.set(0.2 * Math.sin(t + W.i), -a, 0.12);
    }
    const L = this.wardLight; L.on = held > 0 && !this.dead && this.active; if (L.on) L.pos.set(this.pos.x, this.pos.y + 2.8, this.pos.z);
  }
  aura(dt) {
    const w = this.w, rig = this.rig, R = Math.random;
    if (this.dead) return;
    // dust runs out of the water-pot on his staff
    if (R() < dt * (this.awake ? 16 : 5)) w.fx.alpha.spawn({ x: rig.wTip.x, y: rig.wTip.y, z: rig.wTip.z, vx: (R() - 0.5) * 0.3, vy: -0.4, vz: (R() - 0.5) * 0.3, life: 1.8, s0: 0.12, s1: 0.7, r: 0.22, g: 0.15, b: 0.09, a: 0.34, grav: 1.0, drag: 0.8 });
    if (this.phase > 1 && R() < dt * 14) { const a = R() * 6.283; w.fx.alpha.spawn({ x: this.pos.x + Math.cos(a) * 0.8, y: this.pos.y + 0.1, z: this.pos.z + Math.sin(a) * 0.8, vx: Math.cos(a) * 2.2, vy: 0.3, vz: Math.sin(a) * 2.2, life: 1.2, s0: 0.5, s1: 1.6, ...DUST, a: 0.16, drag: 1.5 }); }
    if (this.state === 'attack' && this.cur.id === 'ride' && this.t > 0.3 && this.t < 1.3) w.level.whirl(w.fx, this.pos.x, this.pos.z, 1.4, dt * 90, this.t * 10, 0.3, 1.2); // the dust he rides
  }
}
BOSSES.durgama = Durgama;
