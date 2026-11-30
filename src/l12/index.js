// Level 12, The Fort (ಕೋಟೆ). See BUILDING-LEVELS.md for the contract, world.js for the ground, foes.js for the
// kings' guard and Niśumbha.
import { Level12, PERCHES } from './world.js';
import './foes.js';
import { spikeHooks, spikeBot } from './trap.js';
import { clamp } from '../util.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2;
const P = PERCHES;

// The gate court is a trap: step into it and the portcullis behind you drops; the one ahead stays down until the
// guard who come out of the guardrooms are dead. Once it has been cleared it stays open (a way back), and the guard
// who stand there again after a rest fight like any other.
const S = { sprung: false, cleared: false, ever: false, rain: null, rumble: null };
const ok = (a) => a.ctx && !a.muted && a.ctx.state === 'running';
function clang(w, down) {
  const a = w.audio; if (!ok(a)) return;
  if (down) { a.slam(2.2); a._noise({ dur: 0.5, type: 'highpass', f0: 2200, f1: 900, gain: 0.35, rev: 0.5 }); for (const f of [420, 610, 890]) a._tone({ f0: f, f1: f * 0.92, dur: 0.9, gain: 0.05, rev: 0.6 }); }
  else { a._noise({ dur: 2.4, f0: 300, fm: 520, f1: 260, q: 2.5, gain: 0.22, a: 0.2, rev: 0.4 }); for (let i = 0; i < 9; i++) a._noise({ dur: 0.05, type: 'highpass', f0: 2600, gain: 0.08, when: a.ctx.currentTime + i * 0.24 }); }
}
function thunder(w, d) { // the further it fell, the later, the lower and the longer
  const a = w.audio; if (!ok(a)) return;
  const k = clamp(1.25 - d / 260, 0.22, 1);
  if (d < 70) a.thunder();
  a._noise({ dur: 2.2 + d / 160, type: 'lowpass', f0: 140 + 900 * k, f1: 55, gain: 0.55 * k, a: 0.03 + d / 1500, rev: 0.7, dest: a.amb });
  a._tone({ f0: 58, f1: 30, dur: 1.6 + d / 300, gain: 0.45 * k, a: 0.05, dest: a.amb });
}
function armTrap(w) {
  const L = w.level; S.sprung = false; S.cleared = S.ever;
  L.setPort('A', true); L.setPort('B', S.ever);
  if (S.ever) for (const e of w.enemies) if (e.spawn.ambush && !e.spawn.perch) e.spawn.aggroR = 7;
}

// How the playtest bot fights the captain: as a player has to. It waits in front of him and never swings at the shield;
// when his blow comes it may turn it with its own shield (how often, and how well timed, goes with its skill) and then
// answers. A blow it does not try to turn it rolls from, blocks or takes, as the stock bot decided.
const captain = (w) => w.enemies.find((e) => e.kind === 'nayaka' && !e.dead && e.active && e.aggro);
function captainTick(bot) {
  const w = bot.w, p = w.player, c = captain(w), S = bot.S;
  if (!c || p.dead) return false;
  if (p.canRiposte) { bot.v.press.push('light'); bot.stop(); return true; }
  if (c.state !== 'attack' || !bot.plan) return false;
  let s = null; for (const a of c.cur.act) if ((a[0] - c.t) / c.ts > -0.02 && (s == null || a[0] < s)) s = a[0]; // his next blow
  if (s == null || bot.planKey !== c.atkSeq + ':' + s + ':' + c.spawn.x) return false; // the stock bot has not looked at it yet
  if (!bot.plan.seen) { // one decision a blow: turn it, or leave the stock bot's own answer standing
    bot.plan.seen = true;
    const chance = S.parry ?? 0.8 * (S.fieldDodge != null ? S.block : S.dodge);
    if (!bot.plan.fired && p.stam > 20 && Math.random() < chance) bot.plan = { kind: 'parry', seen: true, lead: 0.16 + (Math.random() + Math.random() - 1) * S.jitter * 1.6 };
  }
  if (bot.plan.kind !== 'parry' || bot.plan.fired || p.state !== 'move' || (s - c.t) / c.ts > bot.plan.lead) return false;
  w.lock = c; bot.stop(); bot.v.press.push('parry'); bot.plan.fired = true; bot.m.parries = (bot.m.parries || 0) + 1;
  return true;
}
function captainFight(bot, e, dt) {
  if (e.kind !== 'nayaka') return false;
  const w = bot.w, p = w.player, S = bot.S, st = e.state;
  if (st === 'broken' || st === 'stagger' || st === 'parried') return false; // open: cut him as any other
  w.lock = e;
  const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
  if (p.state === 'heal') { bot.move(-dx, -dz, 0.8); return true; }
  if (p.hp < p.maxHp * S.healAt && p.soma > 0 && p.state === 'move' && st !== 'attack' && d > 3.4) { bot.v.press.push('heal'); bot.move(-dx, -dz, 0.6); return true; }
  const want = p.hp < p.maxHp * S.healAt && p.soma > 0 ? 5 : e.radius + 2.3; // in front of him, where his blow can be met; further off to drink
  if (d < want - 0.4) bot.move(-dx, -dz, 0.7); else if (d > want + 0.6) bot.move(dx, dz, 0.9); else bot.stop();
  return true;
}

export default {
  kn: 'ಕೋಟೆ', name: 'The Fort',
  lore: `Kateel's river is far below you now. On the last ridge of the Ghats the twin kings keep their fort: gate inside gate, wall above wall, and a storm that never leaves it. Niśumbha, the younger, holds its door for his brother.<br>Climb to the keep. A king does not always fall the first time.`,
  Level: Level12,
  spawns: [
    // the causeway: the captain of the gate holds it, and his shield does not come down (foes.js, nayaka): the one foe
    // here to parry rather than to cut at. He is fought alone (the owner's rule): he does not follow far from his post,
    // the three marked `wait` stand down while he fights, and he stands down while the pair at the gate do (hooks.tick)
    { k: 'nayaka', x: 0.4, z: -9.6, yaw: toS, aggroR: 8, leash: 10 },
    { k: 'dhanvi', x: P.barb.x, z: P.barb.z, yaw: P.barb.yaw, perch: true, sight: [-3, 3, -23.2, -15], leash: 99, wait: true }, // the causeway's last stretch: inside the bent way the bastion cannot bear on you
    // the bent way: a shield and a spear behind it, at the mouth of the gate
    { k: 'bhata', x: -5.6, z: -25.4, yaw: toXp, group: 1, aggroR: 7.5, wait: true },
    { k: 'shula', x: -8.6, z: -26.4, yaw: toXp, group: 1, aggroR: 6.5, wait: true },
    // the gate court: the guardrooms, the second gate, and the wall-walk over it
    { k: 'bhata', x: -16.7, z: -42.0, yaw: toXp, group: 2, aggroR: 0, ambush: true },
    { k: 'bhata', x: -1.3, z: -43.0, yaw: toXn, group: 2, aggroR: 0, ambush: true },
    { k: 'shula', x: -6, z: -46.6, yaw: toS, group: 2, aggroR: 0, ambush: true },
    { k: 'dhanvi', x: P.court.x, z: P.court.z, yaw: P.court.yaw, perch: true, sight: [-16.5, -1.5, -48.5, -36.5], group: 2, ambush: true, leash: 99 },
    // the outer ward: the fire at its foot; a mace at the head of the first flight, a shield and a spear on the top
    // landing under the third gate, a bastion over each flight
    { k: 'brute', x: -3, z: -70.2, yaw: toS, aggroR: 7, leash: 14 },
    { k: 'dhanvi', x: P.t1.x, z: P.t1.z, yaw: P.t1.yaw, perch: true, sight: [-7.5, 1.5, -76, -62], leash: 99 },
    { k: 'bhata', x: -4.2, z: -85.8, yaw: toS, group: 3, aggroR: 8 },
    { k: 'shula', x: -0.6, z: -87.6, yaw: toS, group: 3, aggroR: 8 },
    { k: 'dhanvi', x: P.t2.x, z: P.t2.z, yaw: P.t2.yaw, perch: true, sight: [-7.5, 1.5, -83, -74], leash: 99 },
    // the inner ward: a line of the guard across the parade ground; a mace at the barracks door
    { k: 'bhata', x: -4.2, z: -106, yaw: toS, group: 4, aggroR: 9 },
    { k: 'sentinel', x: 0, z: -107.2, yaw: toS, group: 4, aggroR: 9 },
    { k: 'bhata', x: 4.2, z: -106, yaw: toS, group: 4, aggroR: 9 },
    { k: 'brute', x: -10.8, z: -117.4, yaw: toXp, aggroR: 6, leash: 12 },
    // the armoury
    { k: 'bhata', x: 17.4, z: -108.6, yaw: toXn, group: 5, aggroR: 7 },
    { k: 'shula', x: 19.8, z: -113.6, yaw: toXn, group: 5, aggroR: 7 },
    // the foot of the keep stair; the landing above it, where the fire is, is left empty
    { k: 'sentinel', x: 2.6, z: -121.6, yaw: toS, aggroR: 7 },
    { k: 'boss', x: 0, z: -163, yaw: toS },
  ],
  hints: [
    { x: 0, z: 4, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>Above you is the twin kings' last wall. The storm over it is theirs too.` },
    { x: 0, z: -5, r: 3, t: `The captain of the gate does not lower his shield.<br>Turn his blade with {parry}, and answer.` },
    { x: 0.5, z: -19.5, r: 3, t: `The way turns under the wall so that nothing comes at the gate straight, and the bastion watches the turn.<br>Keep moving, or keep your shield up with {block}.` },
    { x: -2.5, z: -25.2, r: 3, t: `The kings' own guard: a shield that turns light blows. Break it with {heavy}, or get round it.` },
    { x: -5.5, z: -53, r: 3, t: `Archers stand on the bastions where no stair reaches. Their arrows stop where the walls do.` },
    { x: 0, z: -121.5, r: 3, t: `The keep. Rest at the fire below its gate before you go in.` },
    { x: 0, z: -139.6, r: 1.8, t: `The king throws a disc. It goes out past you and comes back to his hand: it cuts both ways.` },
  ],
  areas: ['The Great Gate', 'The Outer Ward', 'The Inner Ward'],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'nishumbha', slain: 'The Younger King Falls',
  trigger: (p) => p.z < -142.8,
  phase2: `From his breast a second Niśumbha steps out, crying "Stay!"`,
  zones: ['causeway and gate court', 'outer ward', 'inner ward', 'keep court'],
  end: { kn: 'ಕೋಟೆ ಮೌನ', title: 'Niśumbha is unmade', lore: `The second Niśumbha falls as the first did, and the fort is silent: no drum on the walls, no guard at the gates, only rain on black stone. Behind the empty thrones one stair goes on up out of the keep into the cloud. At its top his brother waits alone.` },
  route: [
    { go: [0, 5.2] }, { use: 'shrine' }, { go: [0, -4] }, { go: [1.6, -8] },
    { go: [3.6, -11.6], explore: true }, { go: [7.6, -12.6], explore: true }, { use: 'pickup', explore: true }, { go: [3, -11.6], explore: true },
    { go: [0, -16] }, { go: [0, -22] }, { go: [-1.5, -25.2] }, { go: [-9, -25.6] }, { go: [-9, -28.4] }, { go: [-9, -36] }, { go: [-9, -41] },
    { go: [-6, -46.6] }, { go: [-6, -52] }, { go: [-3.8, -55.6] }, { use: 'shrine' }, { use: 'rest', cp: 'ward' },
    { go: [-3, -64] }, { go: [-3, -74] }, { go: [-3, -80] }, { go: [-2, -86] },
    { go: [0, -90] }, { go: [0, -96] }, { go: [0, -101] }, { go: [0, -106] },
    { go: [8, -110], explore: true }, { go: [12, -111], explore: true }, { go: [17, -112], explore: true }, { go: [20.2, -115.6], explore: true }, { use: 'pickup', explore: true }, { go: [17, -111.4], explore: true }, { go: [11.5, -111], explore: true },
    { go: [0, -115] }, { go: [0, -121] }, { go: [0, -127] }, { go: [-3.0, -133.6] }, { use: 'shrine' }, { use: 'rest', cp: 'keep' },
    { go: [0, -137.5] }, { go: [0, -142.5] }, { boss: true },
  ],
  bot: {
    // the archers on the walls cannot be reached: the bot walks on under them instead of trying to climb to them
    tick(bot, dt) {
      const w = bot.w, p = w.player, B = w.boss;
      for (const e of w.enemies) if (e.spawn.perch) e.active = false;
      if (captainTick(bot) || spikeBot(bot)) return true;
      // while the king lies fallen and the second rises, do what a player does: step back out of the roar and drink
      if (B && (B.state === 'fall' || B.state === 'reborn') && !p.dead && p.state === 'move') {
        const dx = p.pos.x - B.pos.x, dz = p.pos.z - B.pos.z, d = Math.hypot(dx, dz) || 1;
        bot._l12T = (bot._l12T || 0) - dt;
        if (p.soma > 0 && p.hp < p.maxHp * 0.8 && bot._l12T <= 0) { bot.v.press.push('heal'); bot._l12T = 1.7; bot.stop(); return true; }
        if (d < 7.5) { bot.move(dx, dz); return true; }
        bot.stop(); return true;
      }
      return false;
    },
    fight: captainFight,
  },
  hooks: {
    init(w) { S.ever = false; armTrap(w); },
    reset(w) { armTrap(w); spikeHooks.reset(w); },
    tick(w, dt) {
      const L = w.level, p = w.player;
      spikeHooks.tick(w, dt);
      // The captain is fought alone, whichever way the player goes about it. While he fights, the bastion's archer and
      // the pair at the gate's mouth are held (spawn.hold: they do not wake, and one already fighting walks home). While
      // one of the pair fights (a player who slipped past him, or doubled back), he is held instead. He wins a tie.
      const cap = w.enemies.find((e) => e.kind === 'nayaka' && !e.dead), duel = !!cap && cap.aggro;
      let pair = false;
      for (const e of w.enemies) if (e.spawn.wait) { e.spawn.hold = duel; if (e.aggro && !e.dead && !e.spawn.perch) pair = true; }
      if (cap) cap.spawn.hold = pair && !duel;
      if (!S.sprung && !S.ever && !p.dead && p.pos.z < -40 && p.pos.z > -48.5 && p.pos.x < -1.8 && p.pos.x > -16.5) {
        S.sprung = true; L.setPort('A', false); w.shake(0.35); w.after(0.3, () => { clang(w, true); w.shake(0.5); });
        for (const e of w.enemies) if (e.spawn.ambush && !e.dead) e.alert();
      }
      if (S.sprung && !S.cleared && w.enemies.every((e) => !e.spawn.ambush || e.spawn.perch || e.dead)) {
        S.cleared = S.ever = true; w.after(1.4, () => { L.setPort('A', true); L.setPort('B', true); clang(w, false); });
      }
      // the storm: rain on the stone, wind in the merlons, thunder after each strike; it comes thicker when he rises again
      const T = L.storm.thunder; while (T.length) { const d = T.shift(); w.after(Math.min(2.8, d / 340), () => thunder(w, d)); }
      L.storm.rate = w.bossDead ? 0.12 : w.boss && w.boss.life === 2 && w.boss.awake ? 2.4 : 1;
      const a = w.audio;
      if (ok(a)) {
        if (!S.rain) { S.rain = a._bed(2600, 0.3, 0, a.amb); S.rumble = a._bed(130, 0.8, 0, a.amb); }
        const under = L.ceil(p.pos.x, p.pos.z) < 90, n = a.ctx.currentTime;
        S.rain.g.gain.setTargetAtTime((under ? 0.045 : 0.1) * (w.bossDead ? 0.5 : 1), n, 0.6); S.rumble.g.gain.setTargetAtTime(0.07, n, 1.5);
      }
    },
  },
};
