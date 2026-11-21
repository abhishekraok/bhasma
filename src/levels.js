// The levels, in order. Each entry is everything main.js needs to run one: the world, who stands where,
// what the screen says, and what the player arrives with. ?level=N picks one; the start menu lists them.
import { Level } from './level.js';
import { Level2 } from './level2.js';
import { Level3 } from './level3.js';
import './boar.js'; // registers the boars of level 3
import * as L1 from './data.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing: N = toward -Z, the way the levels run

export const LEVELS = [
  {
    id: 1, num: 'I', kn: 'ಕಲ್ಯಾಣಿ', name: 'The Sunken Kalyani',
    lore: `Tulunadu, between the Ghats and the sea. Khara's host has put out the fires below Kroda's hill, and something with smoke for eyes squats in the sage's tirtha.<br>You burned on this ground once already. The ash remembers.`,
    Level, spawns: L1.SPAWNS, hints: L1.HINTS, areas: L1.AREAS, start: L1.START, orbit: [0, 2.5],
    bossKind: 'boss', bossKn: L1.BOSS_KN, slain: L1.BIG.slain, trigger: (p) => p.z < L1.BOSS_GATE_Z, level0: 1, phase2: 'The blade takes fire.',
    zones: ['burning ground / banyan path', 'forecourt', 'kalyani', 'sanctum'],
    end: { kn: 'ಅಧರ್ಮ ನಾಶ', title: 'The Smoke-Eyed is unmade', lore: `The tirtha runs clear again, and a lamp burns on Kroda's hill. Khara and Ratta still walk the Ghats; they are not yours to kill.` },
  },
  {
    id: 2, num: 'II', kn: 'ಕ್ರೋಡಗಿರಿ', name: `Kroda's Hill`,
    lore: `The tirtha runs clear, but the lamp on Kroda's hill is not the sage's. Above the drowned fields a stair climbs to his penance ground, and what keeps it now has three heads and one spear.<br>Climb. The ash has not finished with you.`,
    Level: Level2,
    spawns: [
      // the paddies
      { k: 'preta', x: -4.6, z: -9.4, yaw: toXn, idle: 'kneel', aggroR: 3.2 },
      { k: 'preta', x: -8.6, z: -15.2, yaw: toS, group: 1, aggroR: 7 },
      { k: 'pishacha', x: -11.6, z: -18.2, yaw: toXp, group: 1, aggroR: 5.4 },
      { k: 'shula', x: 6.6, z: -22, yaw: toXn, aggroR: 8.5 },
      { k: 'preta', x: 2.4, z: -29.6, yaw: toN, idle: 'kneel', aggroR: 3.2 },
      { k: 'pishacha', x: -4.8, z: -33.2, yaw: toXp, aggroR: 6.5 },
      { k: 'archer', x: 0, z: -50.4, yaw: toS, leash: 99, aggroR: 21 },
      // the yard
      { k: 'sentinel', x: -3.4, z: -55.6, yaw: toS, aggroR: 8 },
      { k: 'shula', x: 5.2, z: -56.4, yaw: toS, group: 2, aggroR: 7.5 },
      // the manor
      { k: 'pishacha', x: -7.4, z: -61.2, yaw: toXp, aggroR: 4.8 },
      { k: 'shula', x: 6.6, z: -68.2, yaw: toS, aggroR: 8 },
      { k: 'archer', x: -7.7, z: -71.6, yaw: toS, leash: 99, aggroR: 13 },
      { k: 'sentinel', x: 0, z: -74.6, yaw: toS, aggroR: 7 },
      // the stair
      // the stair: the last landing, where the fire is, is left empty so the walk back to the boss is free
      { k: 'shula', x: -2.4, z: -96.2, yaw: toS, group: 3, aggroR: 9 },
      { k: 'pishacha', x: 4.9, z: -97.6, yaw: toS, group: 3, aggroR: 7 },
      { k: 'archer', x: 5.4, z: -98.9, yaw: toS, leash: 99, aggroR: 16 },
      { k: 'sentinel', x: -0.6, z: -107.6, yaw: toS, aggroR: 7 },
      { k: 'brute', x: 0.4, z: -112.2, yaw: toS, aggroR: 6.5, leash: 12 },
      { k: 'boss', x: 0, z: -149, yaw: toN },
    ],
    hints: [
      { x: 0, z: 3.5, r: 4.2, t: `Kindle the homa fire with {interact}.<br>You come as the first night left you: stronger, and with one more mouthful of tirtha.` },
      { x: 0, z: -7, r: 3, t: `The fields are shallow. Fight in them if the bund is too narrow.` },
      { x: 1.5, z: -21.5, r: 3.4, t: `A spear outreaches your sword. Slip past the point with {dodge}, then strike.` },
      { x: 0, z: -58.6, r: 2.2, t: `Under a roof there is less room to swing, and less to see.` },
      { x: 0, z: -86.5, r: 3, t: `Archers hold the landings above. Close the distance, or keep your shield up with {block}.` },
    ],
    areas: [['ಗದ್ದೆ ಬಯಲು', 'The Drowned Fields'], ['ಗುತ್ತಿನ ಮನೆ', 'The Guthu Manor'], ['ಘಟ್ಟದ ಮೆಟ್ಟಿಲು', 'The Hill Stair']],
    start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
    bossKind: 'trishira', bossKn: 'ತ್ರಿಶಿರ', slain: ['ತ್ರಿಶಿರ ವಧೆ', 'Rakshasa Slain'], trigger: (p) => p.z < -134.3, level0: 3, phase2: 'The sky answers him.',
    zones: ['fields', 'manor', 'hill stair', 'penance ground'],
    // as a first-level clear leaves you: two offerings made, both keepsakes found
    arrive: (p) => { p.level = 3; p.maxHp += 24; p.maxStam += 25; p.dmgMul += 0.1; p.somaMax = 4; p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax; },
    tier: { hp: 1.15, dmg: 1.12 },
    end: { kn: 'ತಪೋಭೂಮಿ ಮುಕ್ತ', title: 'The Three-Headed is unmade', lore: `Wind takes the last of him off the hill. The penance ground is the sage's again, and from it you can see the whole dark country you have still to cross.` },
  },
  {
    id: 3, num: 'III', kn: 'ದೇವರ ಕಾಡು', name: `The God's Forest`,
    lore: `East of the hill the Ghats begin, and under them a forest no one cuts: it belongs to what keeps it. Khara's fires blew ash into that keeper's hide, and now it gores whatever comes up the trail.<br>You are ash yourself. Go up and quiet it.`,
    Level: Level3,
    spawns: [
      // the ghat trail
      { k: 'preta', x: -2.2, z: -8.5, yaw: toXn, idle: 'kneel', aggroR: 3.2 },
      { k: 'handi', x: -8.2, z: -21.5, yaw: toXp, aggroR: 8.5 },
      { k: 'preta', x: -11.8, z: -25.4, yaw: toXn, idle: 'kneel', aggroR: 3.2 },
      { k: 'pishacha', x: -4.9, z: -34.6, yaw: toS, group: 1, aggroR: 6.5 }, // far enough down the trail not to see into the hollow
      { k: 'pishacha', x: -2.2, z: -38.4, yaw: toXn, group: 1, aggroR: 5.5 },
      { k: 'shula', x: 3.2, z: -43.4, yaw: toS, aggroR: 8.5 },
      { k: 'handi', x: 7.6, z: -50.6, yaw: toS, aggroR: 9 },
      // the hunters' shelf
      { k: 'sentinel', x: 9.2, z: -61.6, yaw: toS, group: 2, aggroR: 7.5 },
      { k: 'handi', x: 6.8, z: -57, yaw: toXn, group: 2, aggroR: 7 },
      { k: 'archer', x: 13.4, z: -62.6, yaw: toS, leash: 99, aggroR: 19 },
      // the pool
      { k: 'preta', x: -2.6, z: -82.4, yaw: toXn, idle: 'kneel', aggroR: 3.4 },
      { k: 'preta', x: 3.4, z: -87.2, yaw: toS, group: 3, aggroR: 7 },
      { k: 'pishacha', x: -4.6, z: -90.2, yaw: toS, group: 3, aggroR: 7 },
      { k: 'archer', x: -2.4, z: -95.6, yaw: toS, leash: 99, aggroR: 15 }, // low on the climb: it sees the pool, not the fire in the grove above
      // the climb to the grove; the grove itself, where the fire is, is left empty so the walk back to the boss is free
      { k: 'handi', x: -0.6, z: -90.4, yaw: toS, aggroR: 9 },
      { k: 'brute', x: -4.4, z: -102.2, yaw: toS, aggroR: 6, leash: 10 },
      { k: 'boss', x: 0, z: -151, yaw: toXp },
    ],
    hints: [
      { x: 0, z: 3.5, r: 4.2, t: `Kindle the homa fire with {interact}.<br>You come as the hill left you: stronger again, and with five mouthfuls of tirtha.` },
      { x: -6, z: -16.5, r: 3, t: `A boar scrapes the ground before it runs, and once it runs it cannot turn. Step aside with {dodge}, then strike its flank.` },
      { x: 1.6, z: -74.6, r: 2.4, t: `The pool below is shallow: fight in it. A raised shield with {block} stops a small boar dead.` },
      { x: -0.5, z: -125, r: 2.4, t: `Nothing stops the great one. Stand before a tree, step aside, and let the tree stop it.` },
    ],
    areas: [['ಘಟ್ಟದ ದಾರಿ', 'The Ghat Trail'], ['ಹೊಳೆ', 'The Stream'], ['ದೈವದ ಬನ', 'The Spirit Grove']],
    start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
    bossKind: 'bhudara', bossKn: 'ಭೂದಾರ', slain: ['ಕಾಡು ಶಾಂತ', 'The Forest Is Quiet'], trigger: (p) => p.z < -137.2, level0: 5, phase2: 'The ash in its hide takes fire.',
    zones: ['ghat trail', 'stream', 'spirit grove', 'wallow'],
    // as a second-level clear leaves you: four offerings made, every keepsake found
    arrive: (p) => { p.level = 5; p.maxHp += 48; p.maxStam += 50; p.dmgMul += 0.2; p.somaMax = 5; p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax; },
    tier: { hp: 1.3, dmg: 1.24 },
    end: { kn: 'ಕಾಡು ಶಾಂತ', title: 'The Earth-Render is at rest', lore: `The ash blows out of its hide, and what lies in the wallow is only a boar, and then only earth. The lamps of the grove burn on. Above the trees the Ghats climb to where Khara keeps his fire.` },
  },
];
export const levelById = (id) => LEVELS.find((l) => l.id === +id) || LEVELS[0];
