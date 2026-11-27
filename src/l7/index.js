// Level 7, Chamundi Hill: the end of the second act. BUILDING-LEVELS.md is the contract.
import { Level7, AR7 } from './world.js';
import './foes.js';
const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way levels run

export default {
  kn: 'ಚಾಮುಂಡಿ ಬೆಟ್ಟ', name: 'Chamundi Hill',
  lore: `The war camp burns out behind you. Across the plain a granite hill stands alone, a thousand steps cut up its side, and on the summit waits the king the whole host served: Mahiṣa, who drove the gods out of heaven and has never once bowed.<br>Climb. He will meet you in every shape he has.`,
  Level: Level7,
  spawns: [
    // the foot
    { k: 'preta', x: -1.4, z: -6.4, yaw: toXp, idle: 'kneel', aggroR: 3.2 },
    { k: 'kona', x: 6.4, z: -14.6, yaw: toXn, aggroR: 8.5 },
    { k: 'preta', x: -9.0, z: -10.2, yaw: toXp, idle: 'kneel', aggroR: 3.0 },
    { k: 'shula', x: -3.0, z: -24.6, yaw: toS, group: 1, aggroR: 8 },
    { k: 'shula', x: 3.2, z: -25.8, yaw: toS, group: 1, aggroR: 8 },
    // the thousand steps
    { k: 'sentinel', x: -1.4, z: -38.4, yaw: toS, group: 5, aggroR: 7.5 },
    { k: 'shula', x: 2.4, z: -37.6, yaw: toS, group: 5, aggroR: 7.5 },          // a spear and a shield together, an archer over them
    { k: 'archer', x: 3.8, z: -40.6, yaw: toS, leash: 99, aggroR: 15 },
    { k: 'pishacha', x: -3.2, z: -52.2, yaw: toS, group: 2, aggroR: 7 },
    { k: 'pishacha', x: 3.6, z: -51.4, yaw: toS, group: 2, aggroR: 7 },
    { k: 'kona', x: 4.4, z: -53.4, yaw: toXn, group: 2, aggroR: 7 },             // and a buffalo that runs while they leap
    { k: 'preta', x: 10.6, z: -66.4, yaw: toXn, idle: 'kneel', aggroR: 3.0 },
    { k: 'brute', x: 0, z: -81.8, yaw: toS, group: 6, aggroR: 6.5, leash: 10 },
    { k: 'pishacha', x: -4.2, z: -82.6, yaw: toS, group: 6, aggroR: 6.5 },
    { k: 'shula', x: -2.4, z: -94.8, yaw: toS, group: 3, aggroR: 8.5 },
    { k: 'archer', x: 3.6, z: -96.6, yaw: toS, leash: 99, aggroR: 15 },
    // the bull's terrace: the king's guard; the ground between its fire and the summit is left empty
    { k: 'sentinel', x: -2.4, z: -108.6, yaw: toS, group: 4, aggroR: 7.5 },
    { k: 'sentinel', x: 2.6, z: -109.0, yaw: toS, group: 4, aggroR: 7.5 },
    { k: 'kona', x: -9.6, z: -121.4, yaw: toXp, aggroR: 6 },                     // grazing behind the bull, off the way
    { k: 'boss', x: 0, z: -161, yaw: toN },
  ],
  hints: [
    { x: 0, z: 3.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the war camp left you: stronger, and with six mouthfuls of tirtha.` },
    { x: 2.4, z: -8.4, r: 3.2, t: `Mahiṣa's buffalo graze the foot of his hill. One that lowers its horns and paws the ground is about to run, and no shield stops it. Step out of its line with {dodge}.` },
    { x: 0, z: -22.5, r: 3, t: `A thousand steps to the summit. On a stair the one above you has the reach: fight on the landings.` },
    { x: 0, z: -104.5, r: 3, t: `The bull of the hill lies at rest, as it lay before Mahiṣa came. It has never risen for him.` },
    { x: 1.2, z: -129.5, r: 2.4, t: `Above is the summit. He will not fight you in one shape: learn each one as it comes.` },
  ],
  areas: [['ಬೆಟ್ಟದ ಬುಡ', 'The Foot of the Hill'], ['ಸಾವಿರ ಮೆಟ್ಟಿಲು', 'The Thousand Steps'], ['ಬಸವನ ಜಗಲಿ', `The Bull's Terrace`]],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'mahisha', bossKn: 'ಮಹಿಷಾಸುರ', slain: ['ಮಹಿಷ ಪತನ', 'The King Has Fallen'],
  trigger: (p) => p.z < -138.8,
  phase2: 'The buffalo again, and now he runs twice: wait out the second run before you strike.',
  zones: ['foot', 'thousand steps', `bull's terrace`, 'summit'],
  end: { kn: 'ಮಹಿಷ ಪತನ', title: 'Mahiṣa has fallen', lore: `He fell as a king, the sword still in his hand, and the hill keeps his name. Below, the lamps of the plain burn on. But north, beyond the plateau, the twin kings Śumbha and Niśumbha, who hold the three worlds, have heard of it, and they are sending for their generals.` },
  route: [
    { go: [0, 5.4] }, { use: 'shrine' }, { go: [0, -1] }, { go: [2.2, -7] },
    { go: [-3, -10.4], explore: true }, { go: [-8.8, -11.2], explore: true }, { use: 'pickup', explore: true }, { go: [-3, -10.4], explore: true },
    { go: [1.6, -14] }, { go: [-0.4, -19] }, { go: [0, -24] },
    { go: [0, -30] }, { go: [0, -38] }, { go: [1, -44] }, { go: [0.5, -52] }, { go: [0, -58] }, { go: [-2.0, -65.6] }, { use: 'shrine' }, { use: 'rest', cp: 'steps' },
    { go: [4, -66.6], explore: true }, { go: [10.6, -66.8], explore: true }, { use: 'pickup', explore: true }, { go: [4, -66.8], explore: true },
    { go: [-1, -74] }, { go: [-0.5, -82] }, { go: [0, -88] }, { go: [0, -95] }, { go: [0, -101] }, { go: [0.6, -108] }, { go: [1.4, -116] }, { go: [0.6, -123.6] }, { use: 'shrine' }, { use: 'rest', cp: 'terrace' },
    { go: [0, -130] }, { go: [0, -135] }, { boss: true },
  ],
};
