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
    lore: `The asura kings have taken the three worlds, and Khara holds this coast for them: Tulunadu, between the Ghats and the sea. His host has put out the fires below Kroda's hill, and something with smoke for eyes squats in the sage's tirtha.<br>You burned on this ground once already. The Goddess breathed, and the ash stood up.`,
    Level, spawns: L1.SPAWNS, hints: L1.HINTS, areas: L1.AREAS, start: L1.START, orbit: [0, 2.5],
    bossKind: 'boss', slain: L1.BIG.slain, trigger: (p) => p.z < L1.BOSS_GATE_Z, level0: 1, phase2: 'The blade takes fire.',
    zones: ['burning ground / banyan path', 'forecourt', 'kalyani', 'sanctum'],
    end: { kn: 'ಅಧರ್ಮ ನಾಶ', title: 'The Smoke-Eyed is unmade', lore: `The tirtha runs clear again, and a lamp burns on Kroda's hill. The Smoke-Eyed was only the first the kings sent. Khara and Ratta still walk the Ghats; they are not yours to kill.` },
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
      { x: 0, z: 3.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the first night left you: stronger, and with one more mouthful of tirtha.` },
      { x: 0, z: -7, r: 3, t: `The fields are shallow. Fight in them if the bund is too narrow.` },
      { x: 1.5, z: -21.5, r: 3.4, t: `A spear outreaches your sword. Slip past the point with {dodge}, then strike.` },
      { x: 0, z: -58.6, r: 2.2, t: `Under a roof there is less room to swing, and less to see.` },
      { x: 0, z: -86.5, r: 3, t: `Archers hold the landings above. Close the distance, or keep your shield up with {block}.` },
    ],
    areas: ['The Drowned Fields', 'The Guthu Manor', 'The Hill Stair'],
    start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
    bossKind: 'trishira', slain: 'Rakshasa Slain', trigger: (p) => p.z < -134.3, level0: 3, phase2: 'The sky answers him.',
    zones: ['fields', 'manor', 'hill stair', 'penance ground'],
    // as a first-level clear leaves you: two offerings made, both keepsakes found
    arrive: (p) => { p.level = 3; p.maxHp += 24; p.maxStam += 25; p.dmgMul += 0.1; p.somaMax = 4; p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax; },
    tier: { hp: 1.15, dmg: 1.12 },
    end: { kn: 'ತಪೋಭೂಮಿ ಮುಕ್ತ', title: 'The Three-Headed is unmade', lore: `Wind takes the last of him off the hill. The penance ground is the sage's again. From it you can see the whole dark country the kings hold, and all of it is still to cross.` },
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
      { x: 0, z: 3.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the hill left you: stronger again, and with five mouthfuls of tirtha.` },
      { x: -6, z: -16.5, r: 3, t: `A boar scrapes the ground before it runs, and once it runs it cannot turn and no shield will stop it. Roll aside with {dodge}, then strike its flank.` },
      { x: 1.6, z: -74.6, r: 2.4, t: `The pool below is shallow: fight in it. Your shield turns a boar's tusks, never its run.` },
      { x: -0.5, z: -125, r: 2.4, t: `Nothing stops the great one. Stand before a tree, step aside, and let the tree stop it.` },
    ],
    areas: ['The Ghat Trail', 'The Stream', 'The Spirit Grove'],
    start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
    bossKind: 'bhudara', slain: 'The Forest Is Quiet', trigger: (p) => p.z < -137.2, level0: 5, phase2: 'The ash in its hide takes fire.',
    zones: ['ghat trail', 'stream', 'spirit grove', 'wallow'],
    // as a second-level clear leaves you: four offerings made, every keepsake found
    arrive: (p) => { p.level = 5; p.maxHp += 48; p.maxStam += 50; p.dmgMul += 0.2; p.somaMax = 5; p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax; },
    tier: { hp: 1.3, dmg: 1.24 },
    end: { kn: 'ಕಾಡು ಶಾಂತ', title: 'The Earth-Render is at rest', lore: `The ash blows out of its hide, and what lies in the wallow is only a boar, and then only earth. The lamps of the grove burn on. Above the trees the Ghats climb to the high country, and the high country is Mahiṣa's.` },
  },
];
export const levelById = (id) => LEVELS.find((l) => l.id === +id) || LEVELS[0];

// ---------------- level packs: levels 4 and up ----------------
// A pack is a folder src/l<N>/ whose index.js default-exports an entry like the ones above. Its code is loaded only
// when that level is played, so a half-built pack cannot break another level. BUILDING-LEVELS.md is the contract.
const PACKS = import.meta.glob('./l*/index.js');
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
// What the start menu shows for a pack before its code is loaded (the pack's own words replace these once it is).
export const PLAN = [
  { id: 4, act: 2, kn: 'ಕೊಡಚಾದ್ರಿ', name: `Kodachadri`, lore: `Above the forest the Ghats go bare, and the one road into the high country crosses the crown of Kodachadri. Kamha keeps it for Mahiṣa. He sat in penance up there for an age to win a boon, and the gods struck him dumb before he could ask it; he has not made a sound since.<br>He will not warn you. Watch him.` },
  { id: 5, act: 2, kn: 'ಯಾಣ', name: `Yana`, lore: `From Kodachadri you saw them: black rocks standing up out of the forest, and smoke among them. They are the crags of Yana, and the asura who keeps them won one gift by his penance: whatever his hand is laid on burns to ash.<br>You are ash already. Meet his hand; do not run from it.` },
  { id: 6, act: 2, kn: 'ರಣಶಿಬಿರ', name: `The War Camp`, lore: `Above the Ghats the land opens into the high plateau, and on its rim Mahiṣa's host lies camped: tents past counting and a fire before every one. Three of those fires were homa fires once; his cooks boil rice on them now. Cikṣura, who leads his army, and Cāmara on his war elephant keep the camp for him.<br>Go in by the pickets. Take back the three fires.` },
  { id: 7, act: 2, kn: 'ಚಾಮುಂಡಿ ಬೆಟ್ಟ', name: `Chamundi Hill`, lore: `The war camp burns out behind you. Across the plain a granite hill stands alone, a thousand steps cut up its side, and on the summit waits the king the whole host served: Mahiṣa, who drove the gods out of heaven and has never once bowed.<br>Climb. He will meet you in every shape he has.` },
  { id: 8, act: 3, kn: 'ಬಾದಾಮಿ', name: `Badami`, lore: `Mahiṣa is fallen. In the north the twin kings, Śumbha and Niśumbha, who hold the three worlds, have heard of a light that unmakes their generals, and they send their own: Caṇḍa and Muṇḍa, brothers of one host. They wait where the Deccan splits open in red stone around a green lake.<br>There are two of them. Go up the gorge.` },
  { id: 9, act: 3, kn: 'ಬನಶಂಕರಿ', name: `Banashankari`, lore: `Badami's gorge opens on a forest that has had no rain for a hundred years. Durgama, a king of the asuras, won the Vedas from the creator by penance and carried them off; with them went every rite, and with the rites the rain. The trees are bone, the tanks are mud, and he sits on the bed of the last lake holding what the sky owes.<br>Your tirtha will not last here. Drink where you find water.` },
  { id: 10, act: 3, kn: 'ಹಂಪಿ', name: `Hampi`, lore: `The rain that ended the drought ran north-east to the Tungabhadra, where it flows between hills of boulders that no hand stacked. Śumbha's general holds the ford: Raktabīja, the Blood-Seed, whose army is his own blood. Every drop of it that reaches the ground stands up as another of him.<br>Cross the river. Do not let him bleed on dry stone.` },
  { id: 11, act: 3, kn: 'ಕಟೀಲು', name: `Kateel`, lore: `Word came down from Hampi to the coast: the Nandini at Kateel runs red, and something that no weapon can kill sits on the rock in its flood. It is Aruṇa, who starved himself until Brahma promised that nothing with two legs or four would ever be his death.<br>You have two legs. Find what has six.` },
  { id: 12, act: 3, kn: 'ಕೋಟೆ', name: `The Fort`, lore: `Kateel's river is far below you now. On the last ridge of the Ghats the twin kings keep their fort: gate inside gate, wall above wall, and a storm that never leaves it. Niśumbha, the younger, holds its door for his brother.<br>Climb to the keep. A king does not always fall the first time.` },
  { id: 13, act: 3, kn: 'ಅಮರಾವತಿ', name: `Amaravati`, lore: `Niśumbha lies in his fort, and from its keep one stair goes on up into the cloud. Above it is Amaravati, the city of the gods. Śumbha took it when he took the three worlds, and he waits in it alone.<br>Climb out of the cloud. It is nearly morning.` },
];
for (const m of PLAN) if (PACKS[`./l${m.id}/index.js`]) LEVELS.push({ lore: '', ...m, num: ROMAN[m.id], pack: true });

// What you arrive with when you start at level n: as clearing the levels before it leaves you (two offerings and both
// keepsakes a level). Nothing is carried between page loads, so this table IS the game's progression.
export const arriveAt = (n) => (p) => {
  const k = n - 1;
  p.level = 1 + 2 * k; p.maxHp += 24 * k; p.dmgMul += 0.1 * k;
  p.maxStam += k <= 2 ? 25 * k : 50 + 10 * (k - 2); // breath stops growing fast, or stamina would stop mattering
  p.somaMax = Math.min(3 + k, 6);
  p.hp = p.maxHp; p.stam = p.maxStam; p.soma = p.somaMax;
};
// On Hard, how much more a blow that lands takes at level n: most where Normal leaves the most room, least where it is
// already near the edge. Set level by level from owner-bot runs (DEVELOPMENT.md, Difficulty); a new level takes 1.3
// until it has been through the same.
const HARD_WEIGHT = [1.5, 1.25, 1.5, 1.5, 1.15, 1.15, 1.35, 1.05, 1.3, 1.4, 1.35, 1.1, 1.05];
export const hardWeight = (n) => HARD_WEIGHT[n - 1] ?? 1.3;
// On Hard a foe looking at you also sees further (enemies.js, SIGHT), but not on every level alike. 'lone' keeps one of
// a pack (spawn.group) to its waking distance, since the whole pack comes for what one of them sees; 'none' leaves the
// level's foes as they are on Normal. Owner bot on Hard, median deaths over six seeds, with the longer sight for all,
// for lone foes, for none: level 6 (soldiers a few metres apart all the way) 17, 17, 6; level 12 10.5, 5.5, 4.5.
const HARD_SIGHT = { 6: 'none', 12: 'lone' };
export const hardSight = (n) => HARD_SIGHT[n] ?? 'all';
// How much tougher ordinary foes are at level n (bosses carry their own numbers), and how much more tejas they leave,
// so that about two offerings a level stay within reach as an offering's price climbs.
export const tierAt = (n) => ({ hp: +(1.3 + 0.17 * (n - 3)).toFixed(2), dmg: +(1.24 + 0.15 * (n - 3)).toFixed(2), tejas: +((300 * n - 100) / 800).toFixed(2) });

// The entry main.js runs. Levels 1 to 3 are the entries above; a pack is fetched and gets the defaults it left out.
export async function loadLevel(id) {
  const L = levelById(id);
  if (!L.pack || L.Level) return L;
  const mod = await PACKS[`./l${L.id}/index.js`]();
  Object.assign(L, mod.default, { id: L.id, num: L.num, pack: true });
  L.level0 ??= 2 * L.id - 1; L.arrive ??= arriveAt(L.id); L.tier ??= tierAt(L.id);
  L.areas ??= [['', ''], ['', ''], ['', '']]; L.hints ??= []; L.orbit ??= [L.start.x, L.start.z - 5]; L.phase2 ??= '';
  return L;
}
