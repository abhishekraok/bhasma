// Level 9: Banashankari. A forest a hundred years without rain, and the asura king who keeps the rain from it.
import { Level9, SEEPS } from './world.js';
import { WHIRL } from './foes.js'; // registers Durgama and the dust-wraiths
import { GLYPH } from '../input.js';
import { arriveAt } from '../levels.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way the level runs
const CAP = 2; // what a fire gives back of your tirtha here: two mouthfuls, never more (what you carry you keep)
const SIP = 2; // what a seep gives

// a fire leaves you with at least two mouthfuls, and takes nothing you still had; waking at it after a death gives back at
// least what you had when you last sat there, so a death never leaves you drier than the try before it
const thirst = (w, woke) => {
  const p = w.player, L = w.l9;
  p.soma = Math.min(p.somaMax, Math.max(L.before, CAP, woke ? L.rested || 0 : 0)); L.capped = true;
  if (!woke) L.rested = p.soma;
};
function drink(w, s) {
  const p = w.player;
  p.yaw = Math.atan2(s.x - p.pos.x, s.z - p.pos.z);
  p.startScripted('kindle', null);
  w.after(0.75, () => {
    const got = Math.min(SIP, p.somaMax - p.soma);
    p.soma += got; w.level.setSeep(s, false); w.audio.drink(); w.fx.heal = 0.5; w.l9.drinks = (w.l9.drinks || 0) + got;
    for (let i = 0; i < 8; i++) w.fx.splash({ x: s.x, y: s.y, z: s.z }, 3);
    w.hud.hint(got > 1 ? 'Two mouthfuls of muddy water. The seep will not fill again until you rest at a fire.' : 'One mouthful is all it had. It fills again when you rest at a fire.', 4.5);
  });
}

export default {
  kn: 'ಬನಶಂಕರಿ', name: 'Banashankari',
  lore: `Badami's gorge opens on a forest that has had no rain for a hundred years. Durgama, a king of the asuras, won the Vedas from the creator by penance and carried them off; with them went every rite, and with the rites the rain. The trees are bone, the tanks are mud, and he sits on the bed of the last lake holding what the sky owes.<br>Your tirtha will not last here. Drink where you find water.`,
  Level: Level9,
  arrive: (p) => { arriveAt(9)(p); p.soma = 4; }, // the usual level 9 arrival, but the kamandalu is down to four of six: the drought began before you came
  spawns: [
    // the dry riverbed
    { k: 'preta', x: 1.2, z: -6.6, yaw: toXp, idle: 'kneel', aggroR: 3.4 },            // licking at mud where a pool was
    { k: 'preta', x: 2.4, z: -19.6, yaw: toS, group: 1, aggroR: 7 },
    { k: 'pishacha', x: -1.4, z: -23.6, yaw: toS, group: 1, aggroR: 6 },
    { k: 'shula', x: -3.4, z: -35.0, yaw: toS, group: 4, aggroR: 8 },
    { k: 'pishacha', x: -0.6, z: -38.6, yaw: toS, group: 4, aggroR: 6 },            // with the spear, under the archer's shelf
    { k: 'archer', x: 2.9, z: -41.8, yaw: toS, leash: 99, aggroR: 17 },               // on the rock shelf, down the bed
    // the dead forest
    { k: 'dhuli', x: -3.4, z: -55.4, yaw: toS, idle: 'kneel', group: 2, aggroR: 6.5 },  // dust standing in the clearing
    { k: 'dhuli', x: 1.8, z: -58.2, yaw: toS, idle: 'kneel', group: 2, aggroR: 6.5 },
    { k: 'dhuli', x: -4.4, z: -60.2, yaw: toXp, idle: 'kneel', group: 2, aggroR: 5 },
    { k: 'sentinel', x: 2.8, z: -66.2, yaw: toS, aggroR: 6 },                       // (out of reach of where the second fire gives you back)
    { k: 'preta', x: 2.4, z: -86.0, yaw: toN, idle: 'kneel', aggroR: 3.4 },
    { k: 'preta', x: -1.8, z: -91.0, yaw: toS, group: 3, aggroR: 7 },
    { k: 'pishacha', x: 0.8, z: -94.0, yaw: toS, group: 3, aggroR: 7 },
    { k: 'shula', x: -2.2, z: -97.0, yaw: toS, group: 3, aggroR: 7 },                // the spear behind them, at the tank's mouth
    // the dry tank (the last fire's ground, beyond its south steps, is left empty)
    { k: 'archer', x: -11.3, z: -103.2, yaw: toXp, leash: 99, aggroR: 12 },           // on the top step, over the way down (it wakes at the tank's mouth, not on the path above)
    { k: 'preta', x: 3.6, z: -106.6, yaw: toN, idle: 'kneel', group: 6, aggroR: 3.5 },
    { k: 'pishacha', x: 6.4, z: -104.0, yaw: toXn, group: 6, aggroR: 6 },          // leaps down the steps while the archer draws
    { k: 'dhuli', x: -2.4, z: -110.4, yaw: toS, idle: 'kneel', aggroR: 5.5 },
    { k: 'brute', x: 1.6, z: -115.0, yaw: toS, aggroR: 7, leash: 10 },
    { k: 'sentinel', x: -1.0, z: -124.2, yaw: toS, aggroR: 7 },
    { k: 'boss', x: 0, z: -159, yaw: toS },
  ],
  hints: [
    { x: 0, z: 5.5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>You come with four mouthfuls of tirtha, not six. In this drought a fire gives back two and no more; what you still carry, you keep.` },
    { x: 4.6, z: -11.2, r: 2.6, t: `Water seeps out under these roots. Drink with {interact}.<br>A seep gives two mouthfuls, then stays dry until you rest at a fire.` },
    { x: -1, z: -50.5, r: 3.2, t: `The dust here stands up and walks. Strike it before it is on its feet.` },
    { x: 0, z: -99.4, r: 3, t: `The tank is dry to its floor, and its well is mud.` },
    { x: 2.2, z: -130.2, r: 3.0, t: `Water still drips from the spout the offerings once ran out by. It fills again whenever you rest.` },
    { x: 0.4, z: -137.4, r: 2.6, t: `He holds what the sky owes. Four wards turn round him: break his stance and one goes free.<br>His whirlwinds lean after you: roll through them with {dodge}. What he raises from the dust falls when his stance breaks.` },
  ],
  areas: [['ಒಣಗಿದ ನದಿ', 'The Dry Riverbed'], ['ಸತ್ತ ಕಾಡು', 'The Dead Forest'], ['ಬತ್ತಿದ ಕಲ್ಯಾಣಿ', 'The Dry Tank']],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'durgama', bossKn: 'ದುರ್ಗಮ', slain: ['ಮಳೆ ಬಂತು', 'The Rain Comes'],
  trigger: (p) => p.z < -143,
  phase2: 'He strikes the pan, and the dust stands up.',
  zones: ['riverbed', 'dead forest', 'dry tank', 'lake bed'],
  end: {
    kn: 'ಮಳೆ', title: 'Durgama is unmade',
    lore: `The four Vedas go up into the cloud, and the cloud opens. The old ones say she wept with a hundred eyes for nine days, and that the rain was her weeping; by morning there is green in the cracks of the pan. North-east the river runs again between hills of boulders, at Hampi, and something waits there whose every drop of blood stands up as an army.`,
  },
  route: [
    { go: [0, 5.6] }, { use: 'shrine' },
    { go: [0.5, -1] }, { go: [2.8, -9] },
    { go: [6.4, -12.4], explore: true }, { seep: 0, explore: true }, { go: [3, -12.8], explore: true },
    { go: [0.6, -20] }, { go: [-3.2, -28.6] },
    { go: [-8.4, -31.4], explore: true }, { use: 'pickup', explore: true }, { go: [-4.4, -31.2], explore: true },
    { go: [-3.0, -37] }, { go: [-1.4, -44] }, { go: [0, -48] }, { go: [-1, -54] }, { go: [1.0, -61] }, { go: [3.6, -68] }, { go: [5.0, -72.2] }, { use: 'shrine' }, { use: 'rest', cp: 'banyan' },
    { go: [4.2, -80] }, { go: [1.2, -87.6] },
    { go: [-6.2, -88.3], explore: true }, { go: [-8.4, -88.4], explore: true }, { use: 'pickup', explore: true }, { go: [-1.0, -88.6], explore: true },
    { go: [-0.8, -95] }, { go: [0, -101.5] }, { go: [0, -106] }, { go: [-1.6, -112] }, { go: [0, -120] }, { go: [0, -126.5] }, { go: [2.6, -133.4] }, { use: 'shrine' }, { use: 'rest', cp: 'pavilion' },
    { go: [4.6, -130.0], explore: true }, { seep: 1, explore: true }, { go: [1.0, -134.5], explore: true },
    { go: [0, -136] }, { go: [0, -141.5] }, { boss: true },
  ],
  bot: {
    tick(bot, dt) {
      const w = bot.w, p = w.player, L = w.l9;
      if (!L.capped && w.checkpoint) { p.soma = Math.min(p.soma, CAP); L.capped = true; } // a run started at the last fire arrives as a thirsty player would: two mouthfuls
      // Durgama's whirlwinds: decide once per whirlwind, as for any blow, then roll across its path or walk out of it
      const B = w.boss;
      if (B && B.whirls && B.whirls.length && p.state === 'move') {
        let best = null, eta = 9;
        for (const q of B.whirls) {
          if (q.hit || q.life < 0.3) continue;
          const dx = p.pos.x - q.pos.x, dz = p.pos.z - q.pos.z, d = Math.hypot(dx, dz);
          if (d > 7.5 || (dx * q.dir.x + dz * q.dir.z) / (d || 1) < 0.25) continue;
          const e = Math.max(0, d - q.r - p.radius) / q.speed; if (e < eta) { eta = e; best = q; }
        }
        if (best) {
          bot.lastThreat = 'boss:whirl';
          if (!best.plan) { best.plan = Math.random() < bot.S.dodge ? 'roll' : Math.random() < 0.5 ? 'step' : 'none'; best.lead = 0.14 + (Math.random() + Math.random() - 1) * bot.S.jitter * 1.6; }
          let sx = -best.dir.z, sz = best.dir.x; if (sx * (p.pos.x - best.pos.x) + sz * (p.pos.z - best.pos.z) < 0) { sx = -sx; sz = -sz; } // the near side of its path
          if (!w.level.inside(p.pos.x + sx * 3, p.pos.z + sz * 3, 0.4)) { sx = -sx; sz = -sz; }
          if (best.plan === 'roll' && eta <= best.lead && p.stam > 5) { bot.move(sx, sz); bot.v.press.push('dodge'); best.plan = 'done'; bot.m.rolls++; return true; }
          if (best.plan === 'step') { bot.move(sx, sz); return true; }
        }
      }
      if (((L.tr ||= { t: 0, log: [] }).t += dt) > 2) { L.tr.t = 0; L.tr.log.push(`${bot.t.toFixed(0)} ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} st${bot.i} ${p.state} ${bot.lastThreat || ''}`); if (L.tr.log.length > 200) L.tr.log.shift(); } // a trace, for finding stalls
      // a side trip a fight has carried us well past is given up: walking back would mean walking into the tank's parapet
      const st = bot.R[bot.i];
      if (st && st.explore && st.go && p.pos.z < st.go[1] - 8) { bot.i++; return true; }
      // a seep on the route: drink if there is anything to drink and room in the kamandalu
      if (st && st.seep != null && p.state === 'move') {
        if (w.enemies.some((e) => e.aggro && !e.dead && e.active && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 10)) return false;
        const s = SEEPS[st.seep];
        if (!s.water || p.soma >= p.somaMax || (bot.sipT || 0) > 8) { bot.i++; bot.sipT = 0; return true; }
        bot.sipT = (bot.sipT || 0) + dt;
        const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z);
        if (d > 1.3) { bot.move(s.x - p.pos.x, s.z - p.pos.z); return true; }
        bot.stop(); if ((bot.useT || 0) <= 0) { bot.v.press.push('interact'); bot.useT = 0.6; } bot.useT -= dt; return true;
      }
      return false;
    },
  },
  hooks: {
    init(w) {
      w.l9 = { before: w.player.soma, capped: false, seep: null, prompt: null };
      w.level.weather.world = w;
      const hud = w.hud, show = hud.prompt.bind(hud);
      hud.prompt = (h) => show(h || w.l9.prompt || null); // the seeps speak when nothing else is asking
    },
    tick(w) {
      const p = w.player, L = w.l9;
      L.before = p.soma; // what you carried a moment ago, for the fire to leave you
      L.prompt = null;
      if (p.dead || p.state !== 'move' || w.state !== 'play') return;
      if (w.level.shrines.some((sh) => Math.hypot(p.pos.x - sh.pos.x, p.pos.z - sh.pos.z) <= 3.05)) return; // a fire's own prompt comes first
      for (const s of SEEPS) {
        if (!s.water || p.soma >= p.somaMax || Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 1.9 || Math.abs(p.pos.y - s.y) > 1.6) continue;
        L.prompt = `${GLYPH[w.input.device].interact} Drink from the seep`;
        if (w.input.pressed.has('interact')) { L.prompt = null; drink(w, s); }
        break;
      }
    },
    playerDeath(w) { const B = w.boss; if (B.awake && !B.dead) (w.l9.log ||= []).push({ loss: true, freed: B.freed, hp: +(B.hp / B.def.hp).toFixed(2), phase: B.phase, stuns: B.stuns || 0, soma: w.l9.before }); },
    kindle(w) { thirst(w); },
    rest(w) { thirst(w); },
    respawn(w) { thirst(w, true); },
    reset(w) { // a rest or a death: the seeps fill again, and if he still lives the sky clears
      for (const s of SEEPS) w.level.setSeep(s, true);
      if (!w.bossDead) w.level.weather.clear();
    },
    bossWake(w) { w.level.weather.stage(0); w.after(0.1, () => w.boss.bar && w.boss.bar()); },
    bossSlain(w) { // the payoff: it pours, and you can drink your fill
      (w.l9.log ||= []).push({ win: true, freed: w.boss.freed, stuns: w.boss.stuns || 0, soma: w.player.soma, hp: +(w.player.hp / w.player.maxHp).toFixed(2) });
      w.level.weather.open();
      w.after(2.8, () => {
        const p = w.player; p.soma = p.somaMax; p.hp = p.maxHp; w.fx.heal = 0.9; w.audio.drink();
        w.hud.hint('Rain. You hold the kamandalu up to it, and it fills.', 6);
      });
    },
  },
};
