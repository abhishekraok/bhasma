// Level 10: Hampi. Banana groves between giant boulders, a maze under balanced rocks, a ford across the Tungabhadra,
// and Raktabīja on the sheet of rock that slopes into the river. BUILDING-LEVELS.md is the contract.
import { Level10 } from './world.js';
import './foes.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2;
void toN; void toXp;

export default {
  kn: 'ಹಂಪಿ', name: 'Hampi',
  lore: `The rain that ended the drought ran north-east to the Tungabhadra, where it flows between hills of boulders that no hand stacked. Śumbha's general holds the ford: Raktabīja, the Blood-Seed, whose army is his own blood. Every drop of it that reaches the ground stands up as another of him.<br>Cross the river. Do not let him bleed on dry stone.`,
  Level: Level10,
  spawns: [
    // the groves
    { k: 'preta', x: -1.2, z: -11.5, yaw: toXn, idle: 'kneel', aggroR: 3.2 },
    { k: 'preta', x: -4.6, z: -15.4, yaw: toS, group: 1, aggroR: 7 },
    { k: 'pishacha', x: 0.2, z: -22.6, yaw: toS, group: 1, aggroR: 6 },
    { k: 'handi', x: 6.6, z: -31.6, yaw: toXn, aggroR: 9 },
    { k: 'shula', x: 2.8, z: -40.6, yaw: toS, group: 2, aggroR: 8 },
    { k: 'pishacha', x: -0.8, z: -45.0, yaw: toS, group: 2, aggroR: 6 },
    // the boulder maze
    { k: 'preta', x: -2.4, z: -52.4, yaw: toXp, idle: 'kneel', aggroR: 3.4 },
    { k: 'shula', x: -3.6, z: -61.8, yaw: toXp, group: 3, aggroR: 7 },
    { k: 'pishacha', x: 1.6, z: -59.6, yaw: toS, group: 3, aggroR: 6 },
    { k: 'archer', x: -0.6, z: -65.0, yaw: toS, leash: 99, aggroR: 11 },      // at the mouth of the way under the slab, looking down into the chamber
    { k: 'preta', x: 1.4, z: -68.6, yaw: toXn, idle: 'kneel', aggroR: 3.4 },
    { k: 'sentinel', x: 1.7, z: -85.8, yaw: toS, aggroR: 6.5 },
    // the ford and the hall; the last fire's ground, between the hall and the gate, is left empty
    { k: 'brute', x: 0.4, z: -95.2, yaw: toS, aggroR: 5.5, leash: 8 },          // the near bank: dying here costs only the walk from the arch
    { k: 'preta', x: -2.2, z: -98.6, yaw: toXn, idle: 'kneel', aggroR: 3.4 },
    { k: 'handi', x: 5.2, z: -102.4, yaw: toXn, aggroR: 8.5 },
    { k: 'preta', x: -0.4, z: -107.5, yaw: toS, group: 4, aggroR: 7 },
    { k: 'sentinel', x: 1.8, z: -118.4, yaw: toS, group: 5, aggroR: 7 },
    { k: 'tungaarcher', x: 0.6, z: -121.6, yaw: toS, leash: 99, aggroR: 10 },  // a short bow: it cannot reach anyone still fighting on the near bank or in the first half of the ford
    { k: 'boss', x: -4.5, z: -156, yaw: toS },
  ],
  hints: [
    { x: 0, z: 6.2, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the drought left you: harder than you were, and with six mouthfuls of tirtha.` },
    { x: 2.4, z: -25.6, r: 3, t: `A boar in the cut field. When it scrapes the ground, roll aside with {dodge} and strike its flank.` },
    { x: -1.2, z: -48.6, r: 2.6, t: `No hand stacked these stones, and none will topple them. The ways between them are narrow: draw foes out one at a time.` },
    { x: 0.5, z: -89.2, r: 2.6, t: `Below, the river. The ford is knee-deep, a heavy one holds this bank, and an archer keeps the hall on the far one: cross quickly, or behind your shield with {block}.` },
    { x: 0, z: -131.6, r: 2.6, t: `Every drop of Raktabīja's blood that strikes the ground stands up as another of him.<br>The river takes blood and gives nothing back. Draw him into the shallows and fight him there.` },
  ],
  areas: [['ಬಾಳೆಯ ತೋಟ', 'The Banana Groves'], ['ಬಂಡೆಗಳ ದಾರಿ', 'The Way Through the Boulders'], ['ತುಂಗಭದ್ರೆಯ ತೀರ', 'The Tungabhadra Banks']],
  start: { x: 0, z: 9.2, yaw: Math.PI }, orbit: [0, 3.5],
  bossKind: 'raktabija', bossKn: 'ರಕ್ತಬೀಜ', slain: ['ರಕ್ತ ಬತ್ತಿತು', 'The Blood Runs Dry'],
  trigger: (p) => p.z < -138,
  phase2: 'His wounds open wider.',
  zones: ['groves', 'boulder maze', 'ford and hall', 'river rock'],
  end: { kn: 'ರಕ್ತಬೀಜ ನಾಶ', title: 'The Blood-Seed is unmade', lore: `The last of his blood goes down the Tungabhadra, and nothing rises from it. The ford is open, and the kings have lost the general they could not run out of. Word comes up from the coast you left: the river at Kateel runs red, and a thing no weapon can kill sits on its rock.` },
  route: [
    { go: [0, 5.4] }, { use: 'shrine' }, { go: [0, -0.5] }, { go: [-2.5, -9] }, { go: [-3, -16.5] },
    { go: [-6, -19], explore: true }, { go: [-10.6, -21.8], explore: true }, { use: 'pickup', explore: true }, { go: [-5, -18.6], explore: true },
    { go: [-1, -22] }, { go: [1.5, -26] }, { go: [4.5, -33] }, { go: [3, -40.5] }, { go: [0, -46.5] },
    { go: [-2.6, -52] }, { go: [-2, -56.5] }, { go: [-1, -61.5] }, { go: [-0.6, -65.4] }, { go: [3, -71] }, { go: [5.0, -74.4] }, { use: 'shrine' }, { use: 'rest', cp: 'arch' },
    { go: [3, -80.5] }, { go: [1.5, -86] }, { go: [-0.5, -91.5] }, { go: [-0.5, -95.5] },
    { go: [2.6, -96.6], explore: true }, { go: [8.4, -99.2], explore: true }, { go: [9.9, -99.8], explore: true }, { use: 'pickup', explore: true }, { go: [2.6, -96.8], explore: true },
    { go: [1.5, -100] }, { go: [1, -106] }, { go: [-0.5, -111] }, { go: [0, -115] }, { go: [0, -120] }, { go: [0, -124] }, { go: [-1.5, -128.7] }, { use: 'shrine' }, { use: 'rest', cp: 'hall' },
    { go: [0, -133] }, { go: [0, -137] }, { boss: true },
  ],
  hooks: {
    reset(w) { if (w.blood) w.blood.clear(); },
    bossSlain(w) { w.level.bleed(w.boss.pos.x, w.boss.pos.z); },
  },
};
