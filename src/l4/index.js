// Level 4: Kodachadri. The bare peak above the Ghat forest, where the road to the high country crosses the crown.
import { Level4 } from './world.js';
import './foes.js'; // registers Kamhāsura and the piśāca of the grass
import { windAndSilence } from './sound.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way levels run

export default {
  kn: 'ಕೊಡಚಾದ್ರಿ', name: 'Kodachadri',
  lore: `Above the forest the Ghats go bare, and the one road into the high country crosses the crown of Kodachadri. Kamha keeps it for Mahiṣa. He sat in penance up there for an age to win a boon, and the gods struck him dumb before he could ask it; he has not made a sound since.<br>He will not warn you. Watch him.`,
  Level: Level4,
  spawns: [
    // the shola
    { k: 'preta', x: -1.4, z: -12.6, yaw: toXn, idle: 'kneel', aggroR: 3.2 },
    { k: 'preta', x: -2.4, z: -25.6, yaw: toS, group: 1, aggroR: 7 },
    { k: 'shula', x: 1.0, z: -27.6, yaw: toS, group: 1, aggroR: 8 },
    { k: 'pishacha', x: 2.6, z: -34.6, yaw: toS, group: 2, aggroR: 6.5 },
    { k: 'pishacha', x: -0.6, z: -37.4, yaw: toXp, group: 2, aggroR: 5.5 },
    // the meadow: things in the long grass, and an archer on the outcrop above it
    { k: 'trinapishacha', x: -2.6, z: -46.4, yaw: toXp, group: 3, aggroR: 4.6 },
    { k: 'trinapishacha', x: 4.8, z: -50.2, yaw: toXn, group: 3, aggroR: 4.6 },
    { k: 'archer', x: 8.7, z: -43.2, yaw: -1.07, leash: 99, aggroR: 16 },
    // the spine: spearmen where it is narrowest
    { k: 'shula', x: -1.4, z: -59.6, yaw: toS, aggroR: 8.5 },
    { k: 'trinapishacha', x: -2.2, z: -62.2, yaw: toXp, aggroR: 4.2 }, // in the grass at the spine's edge, behind the first spear
    { k: 'shula', x: -0.9, z: -64.0, yaw: toS, aggroR: 7 },
    // the spine above the second fire, and the archer on the shelf at its top
    { k: 'shula', x: 2.4, z: -83.2, yaw: toS, group: 6, aggroR: 8.5 },
    { k: 'shula', x: 1.4, z: -86.8, yaw: toS, group: 6, aggroR: 7 },
    { k: 'trinapishacha', x: 0.2, z: -90.4, yaw: toS, group: 4, aggroR: 4.6 },
    { k: 'shula', x: -1.7, z: -95.6, yaw: toS, group: 4, aggroR: 8 },
    { k: 'archer', x: -6.0, z: -101.6, yaw: 0.52, leash: 99, aggroR: 17 },
    // the saddle and the watch-post; the last ledge, where the fire is, is left empty so the walk back to the crown is free
    { k: 'sentinel', x: 1.0, z: -108.8, yaw: toS, aggroR: 7.5 },
    { k: 'preta', x: -4.0, z: -112.6, yaw: toXp, idle: 'kneel', aggroR: 3.4 }, // knelt at the foot of the pillar
    { k: 'brute', x: 0.8, z: -119.6, yaw: toS, aggroR: 5.5, leash: 9 }, // alone, by the pillar: met on its own, not with the rest
    { k: 'boss', x: 0, z: -165.0, yaw: toS },
  ],
  hints: [
    { x: 0, z: 3.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the forest left you: stronger again, and with six mouthfuls of tirtha.` },
    { x: 1, z: -40.5, r: 3.2, t: `The grass up here is tall enough to lie in, and things do. Watch it where it moves against the wind.` },
    { x: 0.8, z: -54.6, r: 2.6, t: `The spine is narrow and the drop is long. A spear reaches far on it: slip past the point with {dodge}.` },
    { x: 0.6, z: -77.4, r: 2.6, t: `Archers keep the rocks above the ridge, and their arrows fly along it. Close on them, or keep your shield up with {block}.` },
    { x: -1.4, z: -105.4, r: 3, t: `An iron pillar stands at the edge of the saddle, older than the watch-post built beside it. A thousand monsoons have not rusted it through.` },
    { x: 0.6, z: -134.6, r: 2.6, t: `He makes no sound, not even to strike. Watch the ash on his body: the lines that burn bright tell you the blow that is coming.` },
  ],
  areas: [['ಶೋಲಾ ಕಾಡು', 'The Shola Wood'], ['ಹುಲ್ಲುಗಾವಲು', 'The Grass Ridge'], ['ಕಬ್ಬಿಣದ ಕಂಬ', 'The Iron Pillar']],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'kamha', bossKn: 'ಕಂಹಾಸುರ', slain: ['ಶಿಖರ ಮುಕ್ತ', 'The Peak Is Free'],
  trigger: (p) => p.z < -141.4,
  phase2: 'The cloud comes over the crown.',
  zones: ['shola', 'grass ridge', 'saddle', 'crown'],
  end: { kn: 'ಶಿಖರ ಮುಕ್ತ', title: 'The Mute is unmade', lore: `He falls without a sound, as he lived, and the cloud goes off the crown with him. The pass into the high country is open. Below the far side of the peak, black rocks stand up out of the forest, and something among them burns whatever it touches.` },
  route: [
    { go: [0, 4.6] }, { use: 'shrine' }, { go: [0, -0.5] }, { go: [-3, -10] }, { go: [-2.8, -16.2] },
    { go: [-8.6, -18.8], explore: true }, { go: [-10.4, -19.4], explore: true }, { use: 'pickup', explore: true }, { go: [-3.2, -17.2], explore: true },
    { go: [-2.5, -21] }, { go: [1.5, -30] }, { go: [1, -39] }, { go: [1.5, -47] }, { go: [1, -53.5] }, { go: [-1.5, -59] }, { go: [-1, -65] }, { go: [1, -69] }, { go: [0.2, -71.0] }, { use: 'shrine' }, { use: 'rest', cp: 'ridge' },
    { go: [0.8, -75.5] }, { go: [2.6, -83] }, { go: [0.4, -90] }, { go: [-2, -96] }, { go: [-1.6, -104] }, { go: [0.6, -110] },
    { go: [6.8, -113.4], explore: true }, { go: [9.8, -114.2], explore: true }, { use: 'pickup', explore: true }, { go: [5.6, -113.6], explore: true },
    { go: [0, -119.5] }, { go: [0.4, -126] }, { go: [-0.2, -130.2] }, { use: 'shrine' }, { use: 'rest', cp: 'crown' },
    { go: [0.6, -134] }, { go: [0, -140.6] }, { boss: true },
  ],
  hooks: {
    init(w) { windAndSilence(w); },
    bossWake(w) { w.level.cloudWant = 0; },
    bossPhase(w) { w.level.cloudWant = 1; },
    reset(w) { w.level.cloudWant = 0; },
    bossSlain(w) { w.level.cloudWant = 0; },
  },
};
