import { Level11 } from './world.js';
import './foes.js';
import { arunaBot } from './bot.js';
const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way levels run

// the monsoon heard: rain on everything, the river's roar near the water, thunder after the flash
function weatherSound(world) {
  const au = world.audio, c = au.ctx; if (!c || c.state !== 'running') return;
  const S = world._l11snd ||= (() => {
    const bed = (type, f, q, g) => { const s = c.createBufferSource(); s.buffer = au.nbuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = c.createGain(); gn.gain.value = g; s.connect(fl); fl.connect(gn); gn.connect(au.amb); s.start(0, Math.random() * 1.5); return gn; };
    return { rain: bed('bandpass', 2400, 0.4, 0), hiss: bed('highpass', 5200, 0.3, 0), river: bed('lowpass', 300, 0.7, 0) };
  })();
  const p = world.player.pos, L = world.level, now = c.currentTime;
  let wd = 99; for (let i = 0; i < 8; i++) { const a = i * 0.785, x = p.x + Math.cos(a) * 7, z = p.z + Math.sin(a) * 7; if (L.terrain(x, z) < 0) wd = Math.min(wd, 7); }
  if (L.terrain(p.x, p.z + 0) < 0.6 || L.onBridge(p.x, p.z)) wd = 0;
  const roof = p.z < -117.6 && p.z > -123.2 && p.x < -3.4 && p.x > -7.8; // under the pavilion the rain drums on tiles instead
  S.rain.gain.setTargetAtTime(au.muted ? 0 : roof ? 0.1 : 0.16, now, 0.5); S.hiss.gain.setTargetAtTime(au.muted ? 0 : roof ? 0.02 : 0.05, now, 0.5);
  S.river.gain.setTargetAtTime(au.muted ? 0 : wd < 8 ? 0.55 - wd * 0.04 : L.zone(p.z) >= 1 ? 0.2 : 0.06, now, 0.8);
}

export default {
  kn: 'ಕಟೀಲು', name: 'Kateel',
  lore: `Word came down from Hampi to the coast: the Nandini at Kateel runs red, and something that no weapon can kill sits on the rock in its flood. It is Aruṇa, who starved himself until Brahma promised that nothing with two legs or four would ever be his death.<br>You have two legs. Find what has six.`,
  Level: Level11,
  spawns: [
    // the groves
    { k: 'preta', x: -2.9, z: -7.6, yaw: toXp, idle: 'kneel', aggroR: 3.2 },
    { k: 'shula', x: -1.2, z: -21.6, yaw: toS, group: 1, aggroR: 8 },
    { k: 'preta', x: 2.6, z: -24.6, yaw: toXn, group: 1, aggroR: 7 },
    { k: 'pishacha', x: -12.2, z: -32.4, yaw: toXp, aggroR: 5 },
    { k: 'handi', x: 5.0, z: -41.2, yaw: toS, aggroR: 9.5 },
    { k: 'archer', x: 12.6, z: -40.2, yaw: toXn, leash: 99, aggroR: 15 },
    { k: 'sentinel', x: 1.4, z: -49.6, yaw: toS, aggroR: 8 },
    // the river: on the bridges and the rocks between them
    { k: 'shula', x: 2.5, z: -60.4, yaw: toS, aggroR: 8 },
    { k: 'pishacha', x: 4.8, z: -68.8, yaw: toS, group: 2, aggroR: 7 },
    { k: 'preta', x: 2.6, z: -66.4, yaw: toXn, group: 2, aggroR: 6 },
    { k: 'sentinel', x: 1.3, z: -90.6, yaw: toS, aggroR: 7 },
    { k: 'pishacha', x: 3.0, z: -95.6, yaw: toS, group: 3, aggroR: 7 },
    { k: 'archer', x: 5.4, z: -98.2, yaw: toS, leash: 99, aggroR: 12, group: 3 }, // on the last rock: it sees the third bridge, not the fire behind
    // the terrace: a guard at the head of the steps, a brute before the pavilion, two at prayer inside it; the east end,
    // where the fire is and the way to the last bridge, stays quiet
    { k: 'sentinel', x: 1.0, z: -115.4, yaw: toS, aggroR: 7 },
    { k: 'brute', x: -6.6, z: -115.6, yaw: toXp, aggroR: 5.5, leash: 8 },
    { k: 'shula', x: -2.6, z: -120.6, yaw: toXp, group: 4, aggroR: 6 },
    { k: 'preta', x: -5.4, z: -121.0, yaw: toXp, idle: 'kneel', group: 4, aggroR: 3.2 },
    { k: 'boss', x: 0, z: -157, yaw: toS },
  ],
  hints: [
    { x: 0, z: 3.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as Hampi left you, with six mouthfuls of tirtha. The rain does not put the fire out.` },
    { x: 3.8, z: -31.5, r: 3, t: `Between the rows a boar has room to run, and once it runs it cannot turn. Roll aside with {dodge}.` },
    { x: 1.2, z: -48.6, r: 3, t: `The bridges are narrow and the flood is fast. There is no room to step round a spear: roll through its point with {dodge}.` },
    { x: -3.4, z: -78.4, r: 3.2, t: `The boatmen say the river runs red with the earth of the hills every monsoon.<br>This year it ran red before the rain came.` },
    { x: 0, z: -127.4, r: 2.4, t: `Brahma granted Aruṇa that nothing with two legs or four would kill him. Bees have six.<br>Stand before a hive and step aside from his run or his leap, or break his stance beside one.` },
  ],
  areas: [['ಅಡಿಕೆ ತೋಟ', 'The Areca Groves'], ['ನಂದಿನಿ ಹೊಳೆ', 'The Nandini in Spate'], ['ಮುರಕಲ್ಲಿನ ದಂಡೆ', 'The Laterite Bank']],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'aruna', bossKn: 'ಅರುಣ', slain: ['ಅರುಣ ವಧೆ', 'Asura Slain'],
  trigger: (p) => p.z < -139.4,
  phase2: 'Stung and raging, he no longer stops at one run.',
  zones: ['areca groves', 'river', 'laterite bank', 'the rock'],
  end: { kn: 'ಜೇನು ಮರಳಿತು', title: 'Aruṇa is unmade', lore: `The swarm lifts from what is left of him and goes back to its rock, and by morning the Nandini runs clear to the sea. Far above the Ghats, through the last of the rain, the fires of a fort burn on the high ridge: the twin kings' last wall.` },
  route: [
    { go: [0, 5.4] }, { use: 'shrine' }, { go: [0, -0.5] }, { go: [-2.6, -9] }, { go: [-2, -17] }, { go: [-1, -23] },
    { go: [-5, -25.6], explore: true }, { go: [-10.4, -29.6], explore: true }, { go: [-12.4, -30.8], explore: true }, { use: 'pickup', explore: true }, { go: [-5, -25.6], explore: true },
    { go: [-0.5, -27.5] }, { go: [4.2, -34] }, { go: [5, -40] }, { go: [2.2, -47] }, { go: [1.2, -51] },
    { go: [1.4, -55] }, { go: [3.4, -64.4] }, { go: [4, -67.6] }, { go: [3, -70.4] }, { go: [-1.6, -77.2] }, { go: [-3.4, -78.9] }, { use: 'shrine' }, { use: 'rest', cp: 'islet' },
    { go: [-7.6, -83.6], explore: true }, { go: [-14, -86.9], explore: true }, { go: [-16.3, -88.0], explore: true }, { use: 'pickup', explore: true }, { go: [-7.6, -83.6], explore: true },
    { go: [-1, -86.2] }, { go: [2.8, -94] }, { go: [4, -96.6] }, { go: [3.4, -99.4] }, { go: [0.6, -106.6] }, { go: [0.2, -113] }, { go: [0.6, -118] }, { go: [5.2, -123.8] }, { use: 'shrine' }, { use: 'rest', cp: 'terrace' },
    { go: [0, -128.4] }, { go: [0, -136] }, { boss: true },
  ],
  bot: arunaBot,
  hooks: {
    init(world) { world.level.onThunder = () => world.audio.thunder(); },
    tick(world) { weatherSound(world); },
    bossSlain(world) { world.after(3, () => { world.level.clearing = true; }); },
  },
};
