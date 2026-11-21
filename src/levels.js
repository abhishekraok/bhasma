// The levels, in order. Each entry is everything main.js needs to run one: the world, who stands where,
// what the screen says, and what the player arrives with. ?level=N picks one; the start menu lists them.
import { Level } from './level.js';
import { Level2 } from './level2.js';
import * as L1 from './data.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing: N = toward -Z, the way the levels run

export const LEVELS = [
  {
    id: 1, num: 'I', kn: 'ಕಲ್ಯಾಣಿ', name: 'The Sunken Kalyani',
    lore: `Tulunadu, between the Ghats and the sea. Khara's host has put out the fires below Kroda's hill, and something with smoke for eyes squats in the sage's tirtha.<br>You burned on this ground once already. The ash remembers.`,
    Level, spawns: L1.SPAWNS, hints: L1.HINTS, areas: L1.AREAS, start: L1.START, orbit: [0, 2.5],
    bossKind: 'boss', bossKn: L1.BOSS_KN, slain: L1.BIG.slain, trigger: (p) => p.z < L1.BOSS_GATE_Z,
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
    bossKind: 'trishira', bossKn: 'ತ್ರಿಶಿರ', slain: ['ತ್ರಿಶಿರ ವಧೆ', 'Rakshasa Slain'], trigger: (p) => p.z < -134.3,
    zones: ['fields', 'manor', 'hill stair', 'penance ground'],
    // as a first-level clear leaves you: two offerings made, both keepsakes found
    arrive: (p) => { p.level = 3; p.maxHp += 24; p.maxStam += 25; p.dmgMul += 0.1; p.somaMax = 4; p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax; },
    tier: { hp: 1.15, dmg: 1.12 },
    end: { kn: 'ತಪೋಭೂಮಿ ಮುಕ್ತ', title: 'The Three-Headed is unmade', lore: `Wind takes the last of him off the hill. The penance ground is the sage's again, and from it you can see the whole dark country you have still to cross.` },
  },
];
export const levelById = (id) => LEVELS.find((l) => l.id === +id) || LEVELS[0];
