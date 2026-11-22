// How the playtest bot fights Aruṇa. Swinging at him does nothing, so: stand under the nearest comb still hanging, between
// him and it; roll out of his run or along the rim from his leap so that he meets the rock instead; strike him if he comes
// close (his stance breaks beside the hive); and when the bees are on him, go in and cut for as long as they stay.
import { ARENA11 } from './world.js';

const recovering = (e) => {
  if (e.state !== 'attack') return false;
  const A = e.cur, lastAct = A.act.length ? A.act[A.act.length - 1][1] : 0, aoeT = A.aoe ? A.aoe.t : 0;
  return e.t > Math.max(lastAct, aoeT) + 0.04 && (A.dur - e.t) / e.ts > 0.3;
};
const spotOf = (h, d = 12.3) => [ARENA11.x + Math.sin(h.a) * d, ARENA11.z + Math.cos(h.a) * d];

export const arunaBot = {
  // before the stock dodge decides on his leap: roll along the rim, never out against it (that would turn the roll round into him)
  tick(bot, dt) {
    const w = bot.w, e = w.boss, p = w.player;
    if (!e || !e.awake || e.dead || w.bossDead || e.state !== 'attack' || !e.cur.leap) return false;
    const A = e.cur, key = e.atkSeq + ':' + (A.aoe.t - 0.02) + ':' + e.spawn.x;
    if (bot.planKey !== key) {
      bot.planKey = key;
      bot.plan = { kind: Math.random() < bot.S.dodge && p.stam > 5 ? 'rim' : 'none', lead: 0.13 + (Math.random() + Math.random() - 1) * bot.S.jitter * 1.6 };
      bot.lastThreat = 'aruna:leap';
    }
    const tw = (A.aoe.t - e.t) / e.ts, dd = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
    if (bot.plan.kind === 'rim' && !bot.plan.fired && tw <= bot.plan.lead && tw > -0.1 && dd < A.aoe.r + 4) {
      const ox = p.pos.x - ARENA11.x, oz = p.pos.z - ARENA11.z, ol = Math.hypot(ox, oz) || 1;
      let tx = -oz / ol, tz = ox / ol; // along the rim
      const ex = e.pos.x - p.pos.x, ez = e.pos.z - p.pos.z; if (tx * ex + tz * ez > 0) { tx = -tx; tz = -tz; } // away from where he comes down
      tx -= ox / ol * 0.25; tz -= oz / ol * 0.25;
      if (!w.level.inside(p.pos.x + tx * 3.2, p.pos.z + tz * 3.2, 0.4)) { tx = -tx; tz = -tz; }
      bot.move(tx, tz); bot.v.press.push('dodge'); bot.plan.fired = true; bot.m.rolls++;
      return true;
    }
    return false;
  },
  fight(bot, e, dt) {
    if (!e.def.boss) return false;
    const w = bot.w, p = w.player, v = bot.v, S = bot.S;
    w.lock = e;
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz), reach = 1.7 + e.radius;
    bot.thinkT -= dt; bot.waitT -= dt;
    const st = e.state, rec = recovering(e), winding = st === 'attack' && !rec, bees = e.stungT > 0;
    // drink when hurt and he is not on top of us
    if (p.hp < p.maxHp * S.healAt && p.soma > 0 && p.state === 'move' && (d > 5.5 || st === 'stung' || st === 'stun' || rec) && !winding) { v.press.push('heal'); bot.move(-dx, -dz, 0.6); return true; }
    if (p.state === 'heal') { bot.move(-dx, -dz, 0.8); return true; }
    const open = st === 'stung' || st === 'stun' || rec || (st === 'fight' && e.cd > S.patience);
    if (p.state === 'attack') { // keep cutting while he is open
      const A = p.atk, greed = bees && S.dodge > 0.5 ? S.greed + 1 : S.greed;
      if (bot.swings < greed && open && p.stam > 14 && p.t > A.combo - 0.12 && bot.thinkT <= 0 && d < reach + 1.2) { v.press.push(bot.swings === greed - 1 && A.nextH && p.stam > 34 && Math.random() < 0.4 ? 'heavy' : 'light'); bot.swings++; bot.thinkT = 0.25; }
      return true;
    }
    const strike = () => { v.press.push(st === 'stun' && p.stam > 40 ? 'heavy' : 'light'); bot.swings = 1; bot.thinkT = S.think; };
    if (bees) { // the bees are on him: in, and cut
      if (open && p.stam > 22 && bot.waitT <= 0) { if (d > reach) { bot.move(dx, dz); v.sprint = d > 5 && p.stam > 45; bot.checkStuck(dt, 'closing on aruna'); } else if (bot.thinkT <= 0) strike(); else bot.stop(); }
      else { if (bot.swings > 0 && !open) { bot.swings = 0; bot.waitT = 0.15 + Math.random() * 0.3; } const side = Math.sin(bot.t * 0.6) > 0 ? 1 : -1; let mx = -dz * side * 0.7, mz = dx * side * 0.7; if (d < 3.8) { mx -= dx; mz -= dz; } else if (d > 5) { mx += dx; mz += dz; } bot.move(mx, mz, 0.8); }
      return true;
    }
    // no bees: under a comb. Which one, and how close to the rim, is judgement: a careless player now and then makes for a
    // comb already spent, or waits too far out from the rock for his run to carry him into it, or swings at him anywhere.
    const sloppy = 1 - S.dodge; // novice 0.62, average 0.34, good 0.1
    bot.hvT = (bot.hvT ?? 0) - dt;
    if (!bot.hv || bot.hvT <= 0 || (bot.hv.used && !bot.hvWrong)) {
      let h = null, bd = 1e9;
      for (const q of w.level.hives) { if (q.used) continue; const [sx, sz] = spotOf(q), dd = Math.hypot(sx - p.pos.x, sz - p.pos.z) + Math.hypot(q.x - e.pos.x, q.z - e.pos.z) * 0.15; if (dd < bd) { bd = dd; h = q; } }
      if (!h) return false;
      const H = w.level.hives, wrong = Math.random() < sloppy * 0.25;
      bot.hv = wrong ? H[Math.floor(Math.random() * H.length)] : h; bot.hvWrong = bot.hv.used;
      bot.hvR = 12.3 - (Math.random() < sloppy * 0.4 ? 2.5 + Math.random() * 4 : 0);
      bot.hvT = 7 + Math.random() * 7 + S.think * 10;
    }
    const h = bot.hv, [sx, sz] = spotOf(h, bot.hvR), toS = Math.hypot(sx - p.pos.x, sz - p.pos.z);
    const byHive = Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < 5.4 && !h.used;
    if (open && d < reach + 0.3 && p.stam > 30 && (byHive || Math.random() < sloppy * dt * 0.5)) { if (bot.thinkT <= 0) strike(); else bot.stop(); return true; } // shake him where he stands, beside the comb
    if (toS > 0.9) { bot.move(sx - p.pos.x, sz - p.pos.z); v.sprint = toS > 4 && p.stam > 60 && !winding; bot.checkStuck(dt, 'going to a hive'); return true; }
    bot.stop(); return true; // wait for him to come
  },
};
