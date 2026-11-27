// Level 5, Yana. Entry for the pack loader (BUILDING-LEVELS.md).
import { Level5 } from './world.js';
import './foes.js'; // registers Bhasmāsura

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way the level runs

export default {
  kn: 'ಯಾಣ', name: 'Yana',
  lore: `From Kodachadri you saw them: black rocks standing up out of the forest, and smoke among them. They are the crags of Yana, and the asura who keeps them won one gift by his penance: whatever his hand is laid on burns to ash.<br>You are ash already. Meet his hand; do not run from it.`,
  Level: Level5,
  spawns: [
    // the black stream
    { k: 'preta', x: -0.8, z: -8.2, yaw: toXp, idle: 'kneel', aggroR: 3.2 },
    { k: 'pishacha', x: 6.0, z: -13.6, yaw: toXn, aggroR: 5 },                       // keeps the hollow
    { k: 'pishacha', x: 0.6, z: -16.5, yaw: toS, aggroR: 6 },
    { k: 'handi', x: -2.2, z: -35, yaw: toS, aggroR: 9 },                             // runs at you as you come off the ford
    { k: 'shula', x: -0.4, z: -26.8, yaw: toS, aggroR: 6.5 },                        // meets you in the water at the ford
    { k: 'sentinel', x: -2.0, z: -30.2, yaw: toS, group: 1, aggroR: 7 },
    { k: 'shula', x: 0.2, z: -40.5, yaw: toS, group: 1, aggroR: 8 },
    { k: 'preta', x: -2.4, z: -43.6, yaw: toS, group: 1, aggroR: 7 },
    { k: 'archer', x: 0, z: -49.5, yaw: toS, leash: 99, aggroR: 22 },                 // at the mouth of the clefts, looking down the trail
    // the clefts
    { k: 'sentinel', x: -3.0, z: -59.4, yaw: toS, group: 2, aggroR: 7 },              // no way round him in the cleft
    { k: 'pishacha', x: -1.8, z: -64.6, yaw: toS, group: 2, aggroR: 6 },
    { k: 'preta', x: 12.4, z: -80.4, yaw: toXn, idle: 'kneel', aggroR: 3.4 },        // by the hermit's ledge
    { k: 'brute', x: 1.2, z: -81.6, yaw: toS, aggroR: 6, leash: 9 },                   // at the court's far side
    { k: 'shula', x: -0.6, z: -84.5, yaw: toS, group: 3, aggroR: 7 },
    { k: 'preta', x: -1.1, z: -87.2, yaw: toS, group: 3, aggroR: 6 },
    { k: 'handi', x: -1.0, z: -90.8, yaw: toS, aggroR: 10 },                          // a run down a cleft too narrow to step out of
    { k: 'pishacha', x: 0.0, z: -94.6, yaw: toS, aggroR: 6 },
    // the cave; the chamber with the fire, and the way out to the bowl, are left empty
    { k: 'preta', x: 0.0, z: -98.6, yaw: toXp, idle: 'kneel', aggroR: 3.2 },
    { k: 'brute', x: -1.4, z: -103.4, yaw: toS, aggroR: 6.5, leash: 9 },
    { k: 'boss', x: 0, z: -153, yaw: toS },
  ],
  hints: [
    { x: 0, z: 6.6, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come down from Kodachadri stronger, with six mouthfuls of tirtha.` },
    { x: -1.2, z: -20.5, r: 3.2, t: `There is ash on the water, and on the trail. Upstream, something burns what it touches.` },
    { x: -0.6, z: -47.2, r: 2.8, t: `No room to circle here. Break the guard with {heavy}.<br>Or tap {parry} just before the spear hits, then {light} to riposte.` },
    { x: 1.2, z: -80.6, r: 2.4, t: `In a cleft this narrow nothing stops a boar's run. Roll through it with {dodge}, not away.` },
    { x: -1.0, z: -110.6, r: 3.0, t: `The lesser crag is called the Enchantress's. They say she danced on this ground, and he followed the dance until his own hand came down on his own head.` },
    { x: 0, z: -129.5, r: 2.6, t: `No shield turns his touch. Roll into the burning hand with {dodge}, not away from it, and see where it goes.` },
  ],
  areas: [['ಕಪ್ಪು ಹೊಳೆ', 'The Black Stream'], ['ಕಲ್ಲಿನ ಸಂದುಗಳು', 'The Clefts'], ['ಗುಹೆ', 'The Cave']],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'bhasmasura', bossKn: 'ಭಸ್ಮಾಸುರ', slain: ['ತನ್ನ ಕೈಯಿಂದಲೇ ಭಸ್ಮ', 'Ash by His Own Hand'],
  trigger: (p) => p.z < -138.4,
  phase2: 'Both his hands take fire, and he begins to dance.',
  zones: ['black stream', 'clefts', 'cave', 'ash bowl'],
  end: {
    kn: 'ಭಸ್ಮ', title: 'The Ash-Handed is ash',
    lore: `His own hand found his own head, as the old telling says it must, and the bowl took him as it took everything he touched. The Ghats are behind you now. Past the crags the land opens onto the high plateau, and along its edge burn the fires of a great camp: Mahiṣa's army, waiting.`,
  },
  route: [
    { go: [0, 4.7] }, { use: 'shrine' }, { go: [0.3, -4] }, { go: [0.7, -9.5] },
    { go: [3.6, -12.8], explore: true }, { go: [8.6, -14.6], explore: true }, { go: [10.2, -15.0], explore: true }, { use: 'pickup', explore: true }, { go: [5.6, -13.6], explore: true }, { go: [1.0, -11.6], explore: true },
    { go: [-1.4, -18] }, { go: [-1.8, -25] }, { go: [-2.6, -32] }, { go: [-1.2, -40] }, { go: [0, -46] }, { go: [-1.4, -53] }, { go: [-3.4, -60] }, { go: [-1.2, -66.5] }, { go: [1.5, -70.5] },
    { go: [2.9, -73.9] }, { use: 'shrine' }, { use: 'rest', cp: 'court' },
    { go: [5.6, -74.0], explore: true }, { go: [6.8, -76.6], explore: true }, { go: [10, -78.4], explore: true }, { go: [12.8, -80.8], explore: true }, { use: 'pickup', explore: true }, { go: [10, -78.4], explore: true }, { go: [6.8, -76.6], explore: true },
    { go: [1.4, -80] }, { go: [-1.2, -86] }, { go: [-0.8, -92] }, { go: [0.3, -97] }, { go: [-1.4, -102.5] }, { go: [-1.3, -108] }, { go: [-1.8, -111.9] }, { use: 'shrine' }, { use: 'rest', cp: 'cave' },
    { go: [-0.7, -119] }, { go: [0, -125.5] }, { go: [0, -133] }, { boss: true },
  ],
  bot: {
    // A player who has read the hint rolls INTO the burning hand rather than away from it. Rolling in under a reach is
    // harder to time than stepping aside, so the bot takes the roll over from its own dodge and times it with an error
    // that grows with its jitter: a novice is sometimes early or late, and then the touch finds it.
    tick(bot, dt) {
      const w = bot.w, e = w.boss, p = w.player, pl = bot.plan;
      if (!e || !e.awake || e.dead || e.state !== 'attack' || !e.cur.touch || !pl || pl.kind !== 'roll') return false;
      if (bot.planKey !== e.atkSeq + ':' + e.cur.act[0][0] + ':' + e.spawn.x) return false;
      if (!pl.into) { const s = bot.S.jitter * 1.3, n = Math.random() + Math.random() + Math.random() - 1.5; pl.into = { L: pl.lead + n * 2 * s, done: false }; pl.fired = true; }
      if (pl.into.done) return false;
      const tw = (e.cur.act[0][0] - e.t) / e.ts;
      if (tw - dt * e.ts > pl.into.L) return false;
      bot.move(e.pos.x - p.pos.x, e.pos.z - p.pos.z); bot.v.press.push('dodge'); pl.into.done = true; bot.m.rolls++;
      return true;
    },
  },
  hooks: {
    bossSlain(world) { world.level.ashStorm = 14; }, // the wind takes his ash off the bowl
  },
};
