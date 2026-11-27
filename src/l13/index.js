// Level 13, the Summit: the last level. Above the cloud, at the end of the night, Śumbha waits alone.
import { Level13 } from './world.js';
import './foes.js';
const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2;

export default {
  kn: 'ಶಿಖರ', name: 'The Summit',
  lore: `Niśumbha lies in his fort, and from its keep one stair goes on up into the cloud. Above it his brother waits alone: Śumbha, who took the three worlds and now holds a mountain top and what is left of the night.<br>Climb out of the cloud. It is nearly morning.`,
  Level: Level13,
  spawns: [
    // the stair in the cloud: you see them late
    { k: 'preta', x: -1.4, z: -5.6, yaw: toS, idle: 'kneel', aggroR: 3.4 },
    { k: 'preta', x: -1.2, z: -14.6, yaw: toS, group: 1, aggroR: 6 },
    { k: 'pishacha', x: -3.4, z: -15.4, yaw: toS, group: 1, aggroR: 5.5 },
    { k: 'shula', x: 1.6, z: -29.6, yaw: toS, aggroR: 8.5 },
    { k: 'preta', x: 3.4, z: -31.8, yaw: toXn, idle: 'kneel', aggroR: 3.4 },
    { k: 'archer', x: 0.3, z: -45.8, yaw: toS, leash: 99, aggroR: 15 }, // at the head of the stair; the fire below is out of its reach
    // the knife ridge: no room to go round anything
    { k: 'sentinel', x: 1.0, z: -52.4, yaw: toS, group: 2, aggroR: 8 },
    { k: 'shula', x: 2.6, z: -57.8, yaw: toS, group: 2, aggroR: 8 },
    { k: 'pishacha', x: 3.6, z: -59.6, yaw: toS, group: 2, aggroR: 6 }, // leaps in over the shield while the spear keeps you off
    { k: 'pishacha', x: 0.4, z: -65.6, yaw: toS, group: 3, aggroR: 7 },
    { k: 'pishacha', x: -1.8, z: -68.6, yaw: toS, group: 3, aggroR: 6 },
    { k: 'brute', x: 1.4, z: -91.4, yaw: toS, aggroR: 6.5, leash: 10 },
    { k: 'preta', x: 0.2, z: -97.6, yaw: toS, idle: 'kneel', aggroR: 3.4 },
    // the king's terrace: the last of his guard. The fire at its head is left clear, and so is the stair beyond it.
    { k: 'sentinel', x: -2.6, z: -105.4, yaw: toS, group: 4, aggroR: 8.5 },
    { k: 'sentinel', x: 2.6, z: -105.8, yaw: toS, group: 4, aggroR: 8.5 },
    { k: 'shula', x: -4.8, z: -113.4, yaw: toXp, group: 6, aggroR: 7 },
    { k: 'pishacha', x: 3.8, z: -114.6, yaw: toS, group: 6, aggroR: 6 },
    { k: 'brute', x: 0, z: -117.6, yaw: toS, aggroR: 7, leash: 9 }, // his captain; the ground from the fire to the gate stays clear
    { k: 'boss', x: 0, z: -160.5, yaw: toN },
  ],
  hints: [
    { x: 0, z: 3.6, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come as the fort left you: as strong as you will be, and with six mouthfuls of tirtha.` },
    { x: -0.8, z: -3, r: 2.6, t: `In the cloud you see them late. Climb with {block} ready.` },
    { x: 0.3, z: -46.5, r: 3, t: `The ridge is too narrow to go round a foe. Roll through with {dodge}, or break a shield with {heavy}.` },
    { x: -2.6, z: -78.3, r: 4.4, t: `The east is turning. The sun has not risen on the three worlds since the kings took them.` },
    { x: 0, z: -103.5, r: 3.2, t: `His last guard keeps his terrace. They have nothing left to guard but him.` },
    { x: 0, z: -133.5, r: 2.6, t: `He carries every weapon a king carries. Stagger him, and what he holds will break.` },
  ],
  areas: [['ಮೋಡದ ಮೆಟ್ಟಿಲು', 'The Stair out of the Cloud'], ['ಕತ್ತಿಯಂಚು', 'The Knife Ridge'], ['ರಾಜನ ಅಂಗಳ', "The King's Terrace"]],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [-2.6, -78.3], // the title looks out from the saddle of the ridge over the cloud
  bossKind: 'shumbha', bossKn: 'ಶುಂಭ', slain: ['ಶುಂಭ ವಧೆ', 'The Last King Falls'],
  trigger: (p) => p.z < -139.4,
  phase2: 'The summit tears loose and rises into the sky.',
  zones: ['cloud stair', 'knife ridge', "king's terrace", 'summit'],
  end: {
    kn: 'ಬೆಳಗಾಯಿತು', title: 'Morning',
    lore: `The kings are fallen, and the sun comes up over the three worlds for the first time since they took them. Every fire you lit is burning, and what was gathered at them is hers. The ash that stood up on the coast can lie down now. There is nothing left that needs it.`,
  },
  route: [
    { go: [0, 5.8] }, { use: 'shrine' },
    { go: [-0.6, 1.0] }, { go: [-1.6, -6] }, { go: [-2, -10.5] },
    { go: [-3.6, -12.9], explore: true }, { go: [-7.9, -12.4], explore: true }, { use: 'pickup', explore: true }, { go: [-3.6, -12.9], explore: true },
    { go: [-2, -15.5] }, { go: [0, -22] }, { go: [1.5, -28] }, { go: [1.5, -33] }, { go: [0.7, -38.5] }, { go: [0, -44] },
    { go: [0.5, -50] }, { go: [2.4, -56.8] },
    { go: [5.4, -56.0], explore: true }, { go: [9.6, -54.2], explore: true }, { use: 'pickup', explore: true }, { go: [5.4, -56.0], explore: true }, { go: [2.6, -58.2], explore: true },
    { go: [1.2, -62] }, { go: [0, -66] }, { go: [-2.2, -72] }, { go: [-2.9, -77.2] }, { use: 'shrine' }, { use: 'rest', cp: 'saddle' },
    { go: [-2.2, -80.5] }, { go: [-0.5, -84] }, { go: [1.5, -92] }, { go: [0, -99] }, { go: [0, -104] }, { go: [0, -110] }, { go: [0, -117] }, { go: [3.0, -124.8] }, { use: 'shrine' }, { use: 'rest', cp: 'terrace' },
    { go: [0, -129.5] }, { go: [0, -134] }, { go: [0, -138] }, { boss: true },
  ],
  hooks: {
    tick(w, dt) {
      const L = w.level; L.story(dt);
      if (w.people && !L.adopted && L.rise === 0) { // the people at the last fire sit on the mountain, so they go down with it
        for (const o of w.people.list || []) for (const m of [o.rig && o.rig.root, o.seat, o.prop]) if (m) L.inner.attach(m);
        L.adopted = true;
      }
      if (L.rise > 0.004) for (const e of w.enemies) if (!e.def.boss) e.rig.root.visible = false; // the world they stand in has fallen away
      // wind: a high hiss over the ridge and the summit, gusting, loudest while the summit rises
      const A = w.audio;
      if (A.ctx && !A.muted && A.ctx.state === 'running') {
        A.l13wind ||= A._bed(1100, 0.35, 0, A.amb);
        const zn = L.zone(w.player.pos.z), g = (zn === 0 ? (w.player.pos.y > 8 ? 0.05 : 0.015) : 0.07) * (0.5 + 0.6 * Math.max(0, Math.sin(L.time * 0.43) * Math.sin(L.time * 0.17 + 2)));
        A.l13wind.g.gain.setTargetAtTime((g + Math.min(0.12, Math.abs(L.riseV || 0) * 0.004)) * (1 - L.day * 0.6), A.ctx.currentTime, 0.5);
        A.l13wind.f.frequency.setTargetAtTime(900 + 500 * Math.sin(L.time * 0.29) + Math.abs(L.riseV || 0) * 25, A.ctx.currentTime, 0.6);
      }
    },
    bossPhase(w) { w.level.startRise(); w.after(1.4, () => { w.shake(1); w.audio.slam(4); w.audio.thunder(); }); },
    bossSlain(w) {
      w.level.startSunrise();
      w.after(4.2, () => { // the first daylight: a long open chord, as the sun clears the cloud
        const A = w.audio; if (!A._ok()) return; const n = A.ctx.currentTime;
        [[1, 0.09, 0], [1.5, 0.06, 0.6], [2, 0.05, 1.2], [3, 0.03, 1.9], [4, 0.018, 2.6]].forEach(([m, gn, d]) => A._tone({ f0: 146.83 * m, dur: 9 - d, gain: gn, a: 1.4, hold: 3, type: m === 1 ? 'sawtooth' : 'triangle', lp: 900, lp1: 2600, lpT: 4, vib: 4.5, vibD: 1.5, when: n + d, dest: A.mus, rev: 0.9 }));
      });
    },
    reset(w) { w.level.resetStory(); },
  },
};
