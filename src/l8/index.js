// Level 8, Badami: the red gorge, the cliff shrines, the green lake, and Caṇḍa and Muṇḍa at its head. Act three begins.
import { Level8 } from './world.js';
import { trapHooks, trapBot } from './boulder.js';
import './foes.js'; // registers Muṇḍa (the boss body) and Caṇḍa (his partner, a kind of this pack's own)

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2;

export default {
  kn: 'ಬಾದಾಮಿ', name: 'Badami',
  lore: `Mahiṣa is fallen. In the north the twin kings, Śumbha and Niśumbha, who hold the three worlds, have heard of a light that unmakes their generals, and they send their own: Caṇḍa and Muṇḍa, brothers of one host. They wait where the Deccan splits open in red stone around a green lake.<br>There are two of them. Go up the gorge.`,
  Level: Level8,
  spawns: [
    // the gorge
    { k: 'preta', x: 0.4, z: -8.6, yaw: toXp, idle: 'kneel', aggroR: 3.4 },
    { k: 'preta', x: 2.0, z: -16.4, yaw: toS, group: 1, aggroR: 7.5 },
    { k: 'pishacha', x: -1.8, z: -21.0, yaw: toS, group: 1, aggroR: 6 },
    { k: 'preta', x: 1.0, z: -23.2, yaw: toXn, group: 1, aggroR: 6 },
    { k: 'preta', x: -9.4, z: -22.4, yaw: toXn, idle: 'kneel', aggroR: 4 },         // at the hero stones, its back to you
    { k: 'brute', x: 3.4, z: -29.8, yaw: toS, aggroR: 7, leash: 12 },
    { k: 'archer', x: 11.0, z: -49.0, yaw: toS, leash: 99, aggroR: 18 },              // at the head of the stair
    // the ledge and the cliff shrines
    { k: 'shula', x: 11.6, z: -63.5, yaw: toS, aggroR: 8.5 },
    { k: 'preta', x: 16.2, z: -59.8, yaw: toXp, idle: 'kneel', aggroR: 3.2 },         // in the small veranda, by the bead
    { k: 'sentinel', x: 11.8, z: -67.6, yaw: toS, group: 2, aggroR: 7.5 },
    { k: 'pishacha', x: 12.4, z: -69.6, yaw: toS, group: 2, aggroR: 6.5 },
    { k: 'preta', x: 10.4, z: -90.0, yaw: toS, aggroR: 6 },                          // on the stair down, beside the boulder's ramp
    // the lake: the ghat, the causeway, the island; the north ghat, where the last fire is, is left empty
    { k: 'preta', x: 4.4, z: -97.4, yaw: toS, group: 3, aggroR: 7 },
    { k: 'shula', x: -2.4, z: -98.2, yaw: toXp, group: 3, aggroR: 7 },
    { k: 'sentinel', x: 1.5, z: -106.0, yaw: toS, aggroR: 8 },                        // holding the causeway
    { k: 'brute', x: 3.8, z: -113.2, yaw: toS, group: 4, aggroR: 7.5, leash: 14 },    // the heavy one and the quick one together
    { k: 'pishacha', x: -1.6, z: -117.4, yaw: toS, group: 4, aggroR: 7.5 },
    { k: 'archer', x: 1.5, z: -118.8, yaw: toS, leash: 99, aggroR: 14 },             // under the pavilion: it sees the causeway, not the fire
    { k: 'preta', x: 1.5, z: -126.4, yaw: toS, aggroR: 6 },
    // the platform
    { k: 'boss', x: -3.4, z: -158.4, yaw: toS },
    { k: 'canda', x: 3.6, z: -157.6, yaw: toS, leash: 99, aggroR: 0 },
  ],
  hints: [
    { x: 0, z: 4.6, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>Mahiṣa's hill is behind you. The kings' own troops are harder than his were.` },
    { x: 1.2, z: -4.4, r: 2.8, t: `A preta kneels with its back to you. Strike before it turns and the blow lands twice as hard.` },
    { x: 2.6, z: -25.8, r: 3, t: `A club that size swings slowly and lands hard. Roll through it with {dodge}, then strike while it is still coming up.` },
    { x: 8.4, z: -36.4, r: 2.6, t: `An archer holds the head of the stair. Climb behind your shield with {block}.` },
    { x: 11.3, z: -53.5, r: 2.4, t: `The ledge is narrow. A spear reaches the length of it: step inside its point.` },
    { x: 1.5, z: -100.6, r: 2.4, t: `No room to circle on the causeway. Break the shield with {heavy}.` },
    { x: -2.6, z: -133.4, r: 3, t: `They are two, and they take turns: while one presses, the other waits. Kill one, and the one left standing takes up his rage. Which falls first is yours to choose.` },
  ],
  areas: ['The Red Gorge', 'The Cliff Shrines', 'The Green Lake'],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 4.5],
  bossKind: 'munda', slain: 'The Generals Fall',
  trigger: (p) => p.z < -140.2,
  phase2: 'The first of them falls. The other takes up his rage.',
  zones: ['red gorge', 'cliff shrines', 'green lake', 'platform'],
  end: {
    kn: 'ಕಣಿವೆ ಮುಕ್ತ', title: 'Caṇḍa and Muṇḍa are unmade',
    lore: `Their ash settles on the green water and sinks, and the lamps in the rock halls burn again. From this night she is called Cāmuṇḍā, for the two who fell here. North of the gorge the forest of Banashankari stands leafless: a hundred years without rain.`,
  },
  route: [
    { go: [0, 4.9] }, { use: 'shrine' },
    { go: [0.6, -1] }, { go: [2.4, -9] }, { go: [-0.4, -17.5] },
    { go: [-4.6, -20.6], explore: true }, { go: [-9.9, -23.6], explore: true }, { use: 'pickup', explore: true }, { go: [-4.8, -20.8], explore: true },
    { go: [-1.0, -19.5] }, { go: [1.4, -27.6] }, { go: [6.6, -33.0] }, { go: [9.3, -38.4] }, { go: [10.6, -44] }, { go: [11.2, -50] },
    { go: [11.4, -56.8] }, { go: [13.6, -58.2], explore: true }, { go: [16.0, -58.2], explore: true }, { use: 'pickup', explore: true }, { go: [12.6, -58.4], explore: true },
    { go: [11.6, -64] }, { go: [11.8, -71] }, { go: [12.8, -76.4] }, { go: [15.2, -76.5] }, { use: 'shrine' }, { use: 'rest', cp: 'veranda' },
    { go: [12.2, -76.5] }, { go: [10.8, -83] }, { go: [10.4, -90] }, { go: [9.6, -96.5] }, { go: [4.0, -97.4] }, { go: [1.5, -99.2] },
    { go: [1.5, -106] }, { go: [1.5, -112] }, { go: [1.5, -119] }, { go: [1.5, -126] }, { go: [1.5, -132] }, { go: [-3.2, -133.4] }, { use: 'shrine' }, { use: 'rest', cp: 'ghat' },
    { go: [0, -134] }, { go: [0, -139.6] }, { boss: true },
  ],
  hooks: trapHooks, // the boulder on the ledge (boulder.js)
  // The stock bot fights whichever of the pair is nearest, which is nearly always Caṇḍa. For testing the other order
  // only: a script sets world.__focus8 = 'munda' and the bot goes after Muṇḍa while both stand.
  bot: {
    tick: trapBot, // and rolls through the boulder
    fight(bot, e, dt) {
      const f = bot.w.__focus8; if (!f || bot._f8) return false;
      const t = bot.w.enemies.find((x) => x.kind === f && !x.dead && x.awake);
      if (!t || t === e || !(e.kind === 'canda' || e.kind === 'munda')) return false;
      bot._f8 = true; bot.fight(t, dt); bot._f8 = false; return true;
    },
  },
};
