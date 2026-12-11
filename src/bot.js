// Dev-only helpers (loaded with ?bot): a contact-sheet renderer for checking animation, and a playtest bot
// that plays the level through the virtual input source with human-like reaction delays and mistakes.
import { ATTACKS, CHARGE, RIPOSTE } from './player.js';
import { yawOf, angDiff, clamp } from './util.js';

const SKILLS = {
  novice: { dodge: 0.38, block: 0.22, jitter: 0.13, think: 0.3, greed: 3, healAt: 0.38, patience: 0.5 },
  average: { dodge: 0.66, block: 0.16, jitter: 0.07, think: 0.2, greed: 2, healAt: 0.45, patience: 0.35 },
  good: { dodge: 0.9, block: 0.06, jitter: 0.035, think: 0.12, greed: 2, healAt: 0.5, patience: 0.25 },
  // Controller runs on L3/L4. See docs/owner-bot.md for the held-out playtest.
  owner: { dodge: 0.9, fieldDodge: 0.15, block: 0.65, jitter: 0.13, think: 0.2, greed: 3, healAt: 0.5, patience: 0.35, heavyChance: 0.02 },
};
const ROUTES = { 1: [
  { go: [0, 2.2] }, { use: 'shrine' },
  { go: [0, -9] }, { go: [3, -20] }, { go: [-3, -32] }, { go: [0, -44] }, { go: [0, -49] },
  { go: [-8, -55], explore: true }, { go: [-13.5, -59.5], explore: true }, { go: [-18.6, -59.5], explore: true }, { use: 'pickup', explore: true }, { go: [-12, -59.5], explore: true },
  { go: [5, -54] }, { go: [5, -62] }, { go: [-6.6, -65.4] }, { use: 'shrine' }, { use: 'rest', cp: 'court' }, { go: [0, -66] }, { go: [0, -68] }, { go: [0, -75] }, { go: [0, -82] },
  { go: [5.2, -84.6], explore: true }, { use: 'pickup', explore: true },
  { go: [0, -90] }, { go: [0, -96] }, { go: [0, -104] }, { go: [0, -110] }, { go: [-2.7, -112.3] }, { use: 'shrine' }, { use: 'rest', cp: 'well' },
  { go: [0, -114.5] }, { go: [0, -121] }, { go: [0, -125] }, { boss: true },
], 2: [
  { go: [0, 5.3] }, { use: 'shrine' }, { go: [0, -4] },
  { go: [-6, -12], explore: true }, { go: [-12.2, -19], explore: true }, { use: 'pickup', explore: true }, { go: [-3, -14], explore: true },
  { go: [0, -14] }, { go: [0, -21] }, { go: [7.4, -22] }, { go: [8, -30] }, { go: [8, -38.4] }, { go: [0.6, -39] }, { go: [0, -45.6] }, { go: [0, -49.6] }, { go: [0, -53.5] },
  { go: [0, -57.4] }, { go: [0, -60.6] }, { go: [5.8, -62.4] }, { go: [5.8, -74] },
  { go: [7.2, -74.6], explore: true }, { use: 'pickup', explore: true },
  { go: [0, -75.4] }, { go: [0, -79] }, { go: [-2.3, -81.9] }, { use: 'shrine' }, { use: 'rest', cp: 'manor' },
  { go: [0, -84] }, { go: [0, -92.6] }, { go: [0, -99.4] }, { go: [0, -106.6] }, { go: [0, -113.4] }, { go: [0, -120.6] }, { go: [2.7, -125.4] }, { use: 'shrine' }, { use: 'rest', cp: 'stair' },
  { go: [0, -128.4] }, { go: [0, -133.6] }, { boss: true },
], 3: [
  { go: [0, 5.4] }, { use: 'shrine' }, { go: [0, -1] }, { go: [-4, -12] }, { go: [-9, -24] },
  { go: [-12.6, -26.6], explore: true }, { use: 'pickup', explore: true }, { go: [-9, -24.5], explore: true },
  { go: [-4.5, -36] }, { go: [4, -44] }, { go: [9, -53] }, { go: [9.5, -58.6] },
  { go: [11.9, -57.6], explore: true }, { use: 'pickup', explore: true }, { go: [9.5, -60], explore: true },
  { go: [8, -64] }, { go: [3.6, -69.6] }, { go: [1.9, -70.4] }, { use: 'shrine' }, { use: 'rest', cp: 'ledge' },
  { go: [2.4, -72.6] }, { go: [0.5, -77] }, { go: [0, -85] }, { go: [-1, -92] }, { go: [-5, -99] }, { go: [-3, -106.5] }, { go: [-0.6, -110.4] }, { use: 'shrine' }, { use: 'rest', cp: 'grove' },
  { go: [-1, -122] }, { go: [0, -128] }, { go: [0, -135.4] }, { boss: true },
] };

class Bot {
  constructor(world, opt = {}) {
    const skill = opt.skill || 'average';
    if (!Object.hasOwn(SKILLS, skill)) throw new Error(`unknown skill "${skill}"`);
    this.w = world; this.lv = world.LV ? world.LV.id : 1; this.R = (world.LV && world.LV.route) || ROUTES[this.lv]; this.H = (world.LV && world.LV.bot) || {}; this.S = Object.assign({}, SKILLS[skill], opt.skillParams); this.explore = opt.explore ?? true; this.maxT = opt.maxT ?? 1500;
    this.v = { moveX: 0, moveY: 0, lookDX: 0, lookDY: 0, sprint: false, block: false, press: [] };
    world.input.virtual = this.v;
    this.i = 0; this.t = 0; this.done = false; this.plan = null; this.thinkT = 0; this.swings = 0; this.waitT = 0; this.stuckT = 0; this.lastPos = world.player.pos.clone(); this.useT = 0;
    this.log = []; this.m = { hitsBy: {}, deathsBy: {}, deaths: 0, sections: {}, rolls: 0, minFps: 0, stuck: [], nan: 0, oob: 0, kills: 0, soma: 0 };
    this.lastHp = world.player.hp; this.lastSoma = world.player.soma; this.lastZone = -1; this.wasDead = false;
  }
  note(s) { this.log.push(`${this.t.toFixed(1)}s ${s}`); }
  move(dx, dz, k = 1) { // world-space direction → camera-relative stick
    const d = Math.hypot(dx, dz) || 1, cy = this.w.cam.yaw, fx = Math.sin(cy), fz = Math.cos(cy);
    dx /= d; dz /= d;
    this.v.moveY = (dx * fx + dz * fz) * k; this.v.moveX = (-dx * fz + dz * fx) * k;
  }
  stop() { this.v.moveX = this.v.moveY = 0; }
  swing(heavyOpening, chanceWhenOpen = 1) {
    // The owner rarely presses heavy even when the bot sees an opening for it.
    const heavy = this.S.heavyChance != null
      ? this.w.player.stam >= ATTACKS.heavy.stam && Math.random() < this.S.heavyChance
      : heavyOpening && (chanceWhenOpen === 1 || Math.random() < chanceWhenOpen);
    this.v.press.push(heavy ? 'heavy' : 'light');
  }
  lookToward(yaw, k = 0.08) { this.v.lookDX = -angDiff(this.w.cam.yaw, yaw) * k * this.dt * 60; } // same turn rate at any frame rate

  tick(dt) {
    const w = this.w, p = w.player, v = this.v;
    this.t += dt; this.dt = dt; v.sprint = false; v.block = false; v.lookDX = 0; v.lookDY = 0;
    if (w.state === 'title') { if (this.t >= (this.titleHold || 0)) v.press.push('confirm'); return; }
    if (w.state === 'end') { this.done = true; this.note('END SCREEN'); return; }
    // ---- bookkeeping ----
    if (!Number.isFinite(p.pos.x + p.pos.y + p.pos.z)) this.m.nan++;
    if (w.level.walkSd(p.pos.x, p.pos.z) > 0.2) this.m.oob++;
    if (p.hp < this.lastHp - 0.5 && !p.dead) { const by = this.lastThreat || 'unknown'; this.m.hitsBy[by] = (this.m.hitsBy[by] || 0) + 1; (this.dbg ||= []).push(`${this.t.toFixed(2)} HIT -${(this.lastHp - p.hp) | 0} by ${by} p=${p.state}@${p.t.toFixed(2)} plan=${this.plan && this.plan.kind}${this.plan && this.plan.fired ? '(fired)' : ''}`); }
    this.lastHp = p.hp;
    if (p.soma < this.lastSoma) this.m.soma++; this.lastSoma = p.soma;
    const zn = w.level.zone(p.pos.z);
    if (zn !== this.lastZone) { this.lastZone = zn; if (this.m.sections[zn] == null) { this.m.sections[zn] = +this.t.toFixed(1); this.note('enter zone ' + zn); } }
    if (w.boss.awake && !this.att && !w.bossDead && !p.dead) { this.att = { t0: this.t, hits0: p.stats.hitsDealt, took0: p.stats.hitsTaken, lvl: p.level }; }
    if (this.att && (p.dead || w.bossDead)) { const A = this.att; (this.m.boss ||= []).push({ dur: +(this.t - A.t0).toFixed(0), win: !!w.bossDead, bossHp: +(w.boss.hp / w.boss.def.hp).toFixed(2), dealt: p.stats.hitsDealt - A.hits0, took: p.stats.hitsTaken - A.took0, lvl: A.lvl }); this.att = null; }
    if (p.dead) {
      if (!this.wasDead) { this.wasDead = true; this.m.deaths++; const by = this.lastThreat || 'unknown'; this.m.deathsBy[by] = (this.m.deathsBy[by] || 0) + 1; this.note(`DIED to ${by} at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)} (step ${this.i})`); }
      this.stop(); return;
    }
    if (this.wasDead) { // respawned: go back to the first route step after the checkpoint
      this.wasDead = false; this.plan = null;
      const cp = w.checkpoint; let k = 0;
      k = cp && cp !== w.level.shrines[0] ? this.R.findIndex((s) => s.use === 'rest' && s.cp === cp.id) + 1 : 2;
      this.i = k; this.rested = false;
      this.note('respawn → step ' + this.i);
    }
    if (w.bossDead) { this.stop(); this.bossT = (this.bossT || 0) + dt; if (!this.bk) { this.bk = true; this.note('BOSS DEAD'); this.m.sections.bossDead = +this.t.toFixed(1); } if (this.bossT > 2) this.done = true; return; }
    if (this.t > this.maxT) { this.done = true; this.note('TIMEOUT at step ' + this.i); return; }
    if (p.state === 'wake' || p.state === 'kindle' || p.state === 'rest') { this.stop(); return; }
    if (this.pre) { this.pre(); this.pre = null; return; }
    if (this.setup) { this.setup(); this.setup = null; return; }

    // ---- threats: any enemy attack about to connect ----
    let threat = null, tw = 9, tkey = null;
    for (const e of w.enemies) {
      if (e.dead || !e.active || e.state !== 'attack') continue;
      const A = e.cur, d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (A.id === 'shoot') continue;
      if (A.charge) { // a run: what matters is when it arrives, not when it starts, and whether we stand in its lane
        if (e.t >= A.charge[1]) continue;
        const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = p.pos.x - e.pos.x, rz = p.pos.z - e.pos.z, ahead = rx * fx + rz * fz, off = rx * fz - rz * fx;
        if (ahead < 0 || Math.abs(off) > e.radius * A.body[1] + 1.6) continue;
        const eta = Math.max(0, (A.charge[0] - e.t) / e.ts) + Math.max(0, ahead - e.radius * A.body[0] - 0.5) / (A.charge[2] * e.ts);
        if (eta < 0.55 && eta < tw) { tw = eta; threat = e; tkey = e.atkSeq + ':run:' + e.spawn.x; this.lane = off >= 0 ? 1 : -1; }
        continue;
      }
      const starts = A.act.map((a) => a[0]); if (A.aoe && !A.act.some((a) => Math.abs(a[0] - A.aoe.t) < 0.3)) starts.push(A.aoe.t - 0.02);
      const reach = (A.aoe ? Math.max(A.range, A.aoe.r + 2) : A.range) + (A.leap ? 99 : 1.4);
      if (d > reach) continue;
      for (const s of starts) {
        const dtw = (s - e.t) / e.ts; if (dtw < -0.12 || dtw > 0.55) continue;
        if (dtw < tw) { tw = dtw; threat = e; tkey = e.atkSeq + ':' + s + ':' + e.spawn.x; }
      }
    }
    for (const pr of w.proj.list) { // arrows, fire waves, bolts from the sky
      if (pr.kind === 'flash') continue;
      const d = Math.hypot(pr.pos.x - p.pos.x, pr.pos.z - p.pos.z);
      if (pr.kind === 'wave' && d < 5.5 && !pr.hit) { const eta = d / 13.5; if (eta < tw) { tw = eta; threat = { kind: 'wave', pos: pr.pos, cur: { id: 'wave' }, wave: true }; tkey = pr; } }
      if (pr.kind === 'bolt' && d < pr.r + 0.7 && pr.life < tw) { tw = pr.life; threat = { kind: 'sky', pos: pr.pos, cur: { id: 'bolt', aoe: {} }, bolt: true }; tkey = pr; }
      if (pr.kind === 'arrow' && d < 7) { const eta = d / 24; if (eta < tw) { tw = eta; threat = { kind: 'arrow', pos: pr.pos, cur: { id: 'arrow' }, arrow: true }; tkey = pr; } }
    }
    if (threat) {
      this.lastThreat = threat.kind + ':' + threat.cur.id;
      if (this.planKey !== tkey) { // one decision per incoming blow
        this.planKey = tkey;
        const r = Math.random(), S = this.S;
        const lead = 0.13 + (Math.random() + Math.random() - 1) * S.jitter * 1.6;
        const canBlock = !threat.cur.heavyHit && !threat.cur.unblockable &&!(threat.cur.aoe && threat.cur.aoe.heavyHit) && !threat.wave && !threat.bolt && p.stam > 25;
        const dodge = w.boss.awake ? S.dodge : (S.fieldDodge ?? S.dodge);
        if (r < dodge && p.stam > 5) this.plan = { kind: 'roll', lead };
        else if (r < dodge + S.block && canBlock) this.plan = { kind: 'block' };
        else if (threat.arrow && canBlock && r < 0.8) this.plan = { kind: 'block' };
        else this.plan = { kind: 'none' };
        (this.dbg ||= []).push(`${this.t.toFixed(2)} plan ${this.plan.kind} vs ${this.lastThreat} tw=${tw.toFixed(2)} lead=${lead.toFixed(2)} p=${p.state}@${p.t.toFixed(2)} stam=${p.stam | 0}`);
      }
      if (this.plan.kind === 'roll' && !this.plan.fired && tw <= this.plan.lead) {
        // roll across the line of attack, biased away for area blows
        const dx = threat.pos.x - p.pos.x, dz = threat.pos.z - p.pos.z, side = Math.random() < 0.5 ? 1 : -1;
        let rx = -dz * side, rz = dx * side;
        if (threat.cur && threat.cur.charge) { const fx = Math.sin(threat.yaw), fz = Math.cos(threat.yaw); rx = fz * this.lane; rz = -fx * this.lane; } // out of its lane by the nearer side
        else if (threat.cur && threat.cur.aoe) { rx -= dx * 1.2; rz -= dz * 1.2; } else if (threat.wave) { /* straight sideways */ } else { rx += dx * 0.35; rz += dz * 0.35; }
        // keep the roll inside the walkable area
        const L = Math.hypot(rx, rz) || 1, ok = (cx, cz) => w.level.inside(p.pos.x + cx / L * 3.5, p.pos.z + cz / L * 3.5, 0.4);
        if (!ok(rx, rz)) {
          if (threat.cur && threat.cur.aoe && !threat.cur.charge) { const c = ok(-rz, rx) ? [-rz, rx] : ok(rz, -rx) ? [rz, -rx] : [-rx, -rz]; rx = c[0]; rz = c[1]; } // an area blow at an edge: along the edge, not back into the blow
          else { rx = -rx; rz = -rz; }
        }
        this.move(rx, rz); v.press.push('dodge'); this.plan.fired = true; this.m.rolls++; (this.dbg ||= []).push(`${this.t.toFixed(2)} roll pressed tw=${tw.toFixed(2)} p=${p.state}@${p.t.toFixed(2)}`);
        return;
      }
      if (this.plan.kind === 'block' && tw < 0.3) { v.block = true; this.stop(); return; }
    }
    if (p.state === 'roll' || p.state === 'stagger' || p.state === 'kd' || p.state === 'gbreak') return;

    if (this.H.tick && this.H.tick(this, dt)) return; // a pack's own move this tick (after the dodge and block decisions above)
    // ---- pick a fight ----
    let tgt = null, bd = 1e9;
    for (const e of w.enemies) {
      if (e.dead || !e.active || e.gone) continue;
      if (e.def.boss && !e.awake) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z), dy = Math.abs(e.pos.y - p.pos.y);
      const want = e.aggro ? (e.def.stationary ? 30 : 16) : (e.def.stationary ? 0 : 7.5);
      if (d > want || dy > 4) continue;
      const sc = d + (e.def.stationary ? 6 : 0) + (e.aggro ? 0 : 3);
      if (sc < bd) { bd = sc; tgt = e; }
    }
    if (tgt) { this.fight(tgt, dt); return; }
    if (w.lock) w.lock = null;
    this.swings = 0;

    // heal between fights
    if (p.hp < p.maxHp * 0.6 && p.soma > 0 && p.state === 'move') { this.stop(); if (this.useT <= 0) { v.press.push('heal'); this.useT = 0.5; } this.useT -= dt; return; }

    // ---- follow the route ----
    let st = this.R[this.i];
    while (st && st.explore && !this.explore) st = this.R[++this.i];
    // a fight can carry the bot past steps of its route: drop the ones already behind it (the levels run toward -z)
    while (this.lv !== 1 && st && st.go && !st.explore && this.R[this.i + 1] && this.R[this.i + 1].go && p.pos.z < st.go[1] - 2.5) st = this.R[++this.i]; // (never the way back out of a side room)
    if (!st) { this.done = true; this.note('route finished'); return; }
    if (this.lv === 1 && p.pos.y > 0.25 && p.pos.x > 9 && p.pos.z > -67 && p.pos.z < -52) { // on the archer's terrace: leave by the stairs
      const tz = p.pos.x < 11.6 && p.pos.z < -57.5 ? p.pos.z : -52.6; this.move(13.2 - p.pos.x, tz - p.pos.z); this.checkStuck(dt, 'leaving terrace'); return;
    }
    if (this.lv === 1 && st.go && p.pos.x > 8.8 && p.pos.z > -57.5 && p.pos.z < -50 && st.go[1] < -56) { // foot of the terrace stairs: walk round the terrace, not into it
      this.move(6.5 - p.pos.x, -52.4 - p.pos.z); this.checkStuck(dt, 'rounding terrace'); return;
    }
    if (st.go) {
      if (Math.hypot(st.go[0] - p.pos.x, st.go[1] - p.pos.z) < 0.9) { this.i++; this.stuckT = 0; this.useAge = 0; return; }
      const [x, z] = (this.lv === 2 && this.l2Detour(...st.go)) || st.go;
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      this.move(dx, dz); this.lookToward(yawOf(dx, dz));
      v.sprint = d > 6 && p.stam > 40;
      this.checkStuck(dt, `route step ${this.i} → ${st.go}`);
    } else if (st.use) {
      this.stop(); this.useT -= dt; this.useAge = (this.useAge || 0) + dt;
      if (this.useAge > 12) { this.m.stuck.push('use ' + st.use + ' at step ' + this.i); this.note('USE FAILED ' + st.use); this.useAge = 0; this.i++; return; }
      const sh = w.level.shrines.find((s) => Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z) < 3.2);
      if (sh && st.use === 'rest' && w.talk && w.talk({})) { this.move(sh.pos.x - p.pos.x, sh.pos.z - p.pos.z); return; } // a person is nearer than the fire, so A would talk: go up to the fire
      if (st.use === 'shrine') { if (sh && sh.lit) { this.i++; this.note('kindled ' + sh.id); } else if (this.useT <= 0) { v.press.push('interact'); this.useT = 0.6; } }
      else if (st.use === 'rest') {
        if (!this.rested) { if (w.player.tejas >= 200 + (p.level - 1) * 150) { v.press.push('offer'); this.note('offered tejas → level ' + (p.level + 1)); this.useT = 0.4; return; } if (this.useT <= 0) { v.press.push('interact'); this.rested = true; this.useT = 3.2; } }
        else if (this.useT <= 0) { this.rested = false; this.i++; this.note('rested'); }
      } else if (st.use === 'pickup') {
        const k = w.level.pickups.find((q) => !q.taken && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.2);
        if (!k) { this.i++; } else if (this.useT <= 0) { v.press.push('interact'); this.useT = 0.5; this.note('pickup ' + k.kind); }
      }
    } else if (st.boss) {
      const AR = w.level.arena, dx = AR.x - p.pos.x, dz = AR.z - p.pos.z; this.move(dx, dz); this.checkStuck(dt, 'walking to boss');
    }
  }

  l2Detour(x, z) {
    const p = this.w.player, from = p.pos;
    const dx = x - from.x, dz = z - from.z;
    const doors = dz < 0 ? [-58.7, -77.3] : [-77.3, -58.7];
    for (const door of doors) {
      const side = Math.sign(door - z), exit = door - side * 0.9;
      if ((from.z - exit) * side <= 0 || (z - exit) * side >= 0) continue;
      const xAt = (edge) => from.x + dx * clamp((edge - from.z) / dz, 0, 1);
      if (Math.max(Math.abs(xAt(door + side * 0.7)), Math.abs(xAt(door - side * 0.7))) < 1.1) continue;
      // Line up with the doorway on this side, then cross before turning toward the goal.
      return [0, door + (Math.abs(from.x) > 0.9 ? side : -side) * 1.3];
    }
    if (Math.max(from.z, z) < -78 && Math.min(from.z, z) > -134.2) {
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.5);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (!this.w.level.inside(from.x + dx * t, from.z + dz * t, p.radius)) {
          // The landings are wider than the flights. Move to the centre before leaving a landing.
          return [0, Math.abs(from.x) > 0.9 ? from.z : z];
        }
      }
    }
    return null;
  }

  checkStuck(dt, what) {
    const p = this.w.player;
    if (p.pos.distanceTo(this.lastPos) > 0.6) { this.lastPos.copy(p.pos); this.stuckT = 0; return; }
    this.stuckT += dt;
    if (this.stuckT > 2 && this.stuckT < 4) { this.v.moveX += Math.sin(this.t * 3) > 0 ? 0.9 : -0.9; }
    if (this.stuckT > 8) { this.m.stuck.push(`${what} at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); this.note('STUCK ' + what); this.stuckT = 0; if (this.R[this.i].go) this.i++; }
  }

  fight(e, dt) {
    const w = this.w, p = w.player, v = this.v, S = this.S;
    if (this.H.fight && this.H.fight(this, e, dt)) return; // a pack's own way to fight this foe
    w.lock = e.def.stationary && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 12 ? null : e;
    let dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
    if (!w.lock) this.lookToward(yawOf(dx, dz), 0.1);
    this.thinkT -= dt; this.waitT -= dt;
    // the forecourt archer stands on a terrace: take the stairs
    if (this.lv === 1 && e.def.stationary && e.spawn.x > 9 && e.spawn.z > -70 && p.pos.y < 1.1) {
      if (!this.climb && Math.hypot(13.2 - p.pos.x, -52.6 - p.pos.z) < 0.8) this.climb = true;
      if (this.climb && p.pos.x < 11.5 && p.pos.z < -54) this.climb = false;
      if (this.climb) this.move(13.2 - p.pos.x, -60 - p.pos.z); else this.move(13.2 - p.pos.x, -52.6 - p.pos.z);
      v.sprint = p.stam > 30; this.checkStuck(dt, 'climbing to archer'); return;
    }
    this.climb = false;
    const reach = 1.75 + e.radius, st = e.state;
    const lastAct = st === 'attack' && e.cur.act.length ? e.cur.act[e.cur.act.length - 1][1] : 0;
    const aoeT = st === 'attack' && e.cur.aoe ? e.cur.aoe.t : 0;
    const recovering = st === 'attack' && e.t > Math.max(lastAct, aoeT) + 0.04 && (e.cur.dur - e.t) / e.ts > 0.3;
    const open = recovering || st === 'stagger' || st === 'broken' || st === 'stun' || st === 'alert' || st === 'idle' || st === 'return' || (st === 'fight' && e.cd > S.patience) || e.def.stationary;
    const winding = st === 'attack' && !recovering;
    // heal when hurt and the foe is not on top of us
    if (p.hp < p.maxHp * S.healAt && p.soma > 0 && p.state === 'move' && (d > 5 || recovering || st === 'stun') && !winding) { v.press.push('heal'); this.move(-dx, -dz, 0.6); return; }
    if (p.state === 'heal') { this.move(-dx, -dz, 0.8); return; }
    if (p.state === 'attack') {
      // chain while the opening lasts; sometimes end the chain on a heavy
      const A = p.atk;
      if (this.swings < S.greed && open && p.stam > 14 && p.t > A.combo - 0.12 && this.thinkT <= 0 && d < reach + 1.2) { this.swing(this.swings === S.greed - 1 && A.nextH && p.stam > 34, 0.4); this.swings++; this.thinkT = 0.25; this.m.swingChains = (this.m.swingChains || 0) + 1; }
      return;
    }
    if (open && p.stam > 26 && this.waitT <= 0) {
      if (d > reach) {
        const detour = this.lv === 2 && this.l2Detour(e.pos.x, e.pos.z);
        if (detour) this.move(detour[0] - p.pos.x, detour[1] - p.pos.z);
        else this.move(dx, dz);
        v.sprint = d > 6 && p.stam > 50;
        this.checkStuck(dt, 'closing on ' + e.kind);
      } else if (this.thinkT <= 0) {
        const guarded = e.def.guard && e.guardHp > 0 && st === 'fight';
        this.swing((st === 'idle' || st === 'stun' || guarded || (st === 'broken' && e.t < 0.6)) && p.stam > 40);
        this.swings = 1; this.thinkT = S.think; this.m.swingStarts = (this.m.swingStarts || 0) + 1;
      } else this.stop();
    } else {
      // hover just outside reach, circling
      if (this.swings > 0 && !open) { this.swings = 0; this.waitT = 0.15 + Math.random() * 0.3; }
      const want = e.def.boss ? 4.0 : e.radius + 2.4; // stay close enough to punish, like a locked-on player
      const side = Math.sin(this.t * 0.6) > 0 ? 1 : -1;
      let mx = -dz * side * 0.7, mz = dx * side * 0.7;
      if (d < want - 0.4) { mx -= dx; mz -= dz; } else if (d > want + 0.8) { mx += dx; mz += dz; }
      if (!w.level.inside(p.pos.x + mx * 0.5, p.pos.z + mz * 0.5, 0.5)) { mx = dx * 0.3 - dz * side; mz = dz * 0.3 + dx * side; }
      this.move(mx, mz, 0.8);
      if (p.stam < 30) v.block = false;
    }
  }
}

export function install(world) {
  const { player, cam, camera, fx, renderer } = world;

  world.runBot = (opt = {}) => {
    const bot = world.botRun = new Bot(world, opt);
    if (opt.setup) bot.setup = () => opt.setup(world, bot);
    if (opt.seed != null) world.seed(opt.seed); // the same seed, the same run
    // from: where to start instead of the level's beginning. 'boss' (or any other word): the last fire, as a player
    // arriving at the boss would; a fire's id: that fire; a number: that step of the route; [x, z]: there, joining the
    // route at its nearest point. The fires behind the start are lit, the last of them is the checkpoint.
    if (opt.from != null && opt.from !== '') bot.pre = () => {
      const L = world.level, sh = L.shrines, R = bot.R, f = opt.from, restAt = (s) => R.findIndex((r) => r.use === 'rest' && r.cp === s.id);
      let i, at;
      if (typeof f === 'number') { i = Math.max(0, Math.min(R.length - 1, f)); for (let k = i; k >= 0 && !at; k--) if (R[k].go) at = R[k].go; }
      else if (Array.isArray(f)) { let best = Infinity; R.forEach((r, k) => { const d = r.go ? Math.hypot(r.go[0] - f[0], r.go[1] - f[1]) : Infinity; if (d < best) { best = d; i = k; } }); at = f; }
      else {
        const s = sh.find((q) => q.id === f) || sh[sh.length - 1]; i = restAt(s) + 1;
        if (s === sh[sh.length - 1]) for (const q of sh) L.kindle(q); // every fire, off the route too
        at = bot.lv === 1 && s === sh[sh.length - 1] ? [-2.7, -112.3] : [s.pos.x - 2.0, s.pos.z + 0.6];
      }
      let cp = sh[0];
      if (i > 1) L.kindle(sh[0]);
      for (const s of sh) { const k = restAt(s); if (k >= 0 && k < i) { L.kindle(s); cp = s; } }
      world.checkpoint = cp; bot.i = i;
      if (at) world.tp(at[0], at[1]);
      for (let k = 1; k < (opt.level || 1); k++) { player.level++; player.maxHp += 12; player.maxStam += 5; player.dmgMul += 0.05; }
      if (opt.soma) player.somaMax = opt.soma;
      player.hp = player.maxHp; player.soma = player.somaMax;
    };
    world.manual = true; world.noRender = true; world.audio.muted = true; if (world.audio.master) world.audio.master.gain.value = 0;
    const t0 = performance.now(); let ticks = 0;
    const chunk = () => {
      const c0 = performance.now();
      while (performance.now() - c0 < 180 && !bot.done) { bot.tick(1 / 60); world.step(1 / 60, 1); ticks++; if (opt.until && opt.until(world, bot)) { bot.done = true; bot.note('until hit'); } }
      if (!bot.done) setTimeout(chunk, 0);
      else {
        bot.msPerTick = (performance.now() - t0) / ticks; world.noRender = false;
        if (!world.simOnly) { world.hud.show(true); fx.render(); }
      }
    };
    chunk();
    return 'started';
  };
  // ?demo: the same bot plays in real time, drawn and heard, for watching. It hands the controls back when it is done.
  world.runDemo = (opt = {}) => {
    const skill = SKILLS[opt.skill] ? opt.skill : 'good';
    const bot = world.botRun = new Bot(world, { ...opt, skill });
    bot.titleHold = 3; // let the title be seen
    const tag = document.createElement('div');
    tag.textContent = `Demo · the bot is playing (${skill})`;
    tag.style.cssText = 'position:fixed;right:2.2vh;top:2.2vh;z-index:5;font:15px Eczar,serif;letter-spacing:.06em;color:#e9d9b0;opacity:.75;text-shadow:0 1px 6px #000;pointer-events:none';
    document.body.appendChild(tag);
    // browsers keep sound off until the page is touched: the first click or key turns it on
    const wake = () => { world.audio.init(); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    world.pre = (dt) => { bot.tick(dt); if (bot.done) { world.pre = null; world.input.virtual = null; tag.remove(); } };
    return 'demo ' + skill;
  };
  // Same run, stepped inside the call for at most `ms` of real time (background pages throttle timers). Call again with no opt to continue.
  world.runSync = (opt, ms = 30000) => {
    if (opt) world.runBot(opt);
    const b = world.botRun, t0 = performance.now();
    while (!b.done && performance.now() - t0 < ms) { b.tick(1 / 60); world.step(1 / 60, 1); }
    return b.done ? world.botBrief() : 'running t=' + b.t.toFixed(0);
  };
  world.botBrief = () => { // compact summary for repeated trials
    const b = world.botRun, m = b.m;
    const d = b.dbg || [], none = d.filter((l) => l.includes('plan none')).length, rolls = d.filter((l) => l.includes('plan roll')).length, blocks = d.filter((l) => l.includes('plan block')).length;
    const hitNone = d.filter((l) => l.includes('HIT') && l.includes('plan=none')).length, hitRoll = d.filter((l) => l.includes('HIT') && l.includes('plan=roll')).length;
    m.feel = { swings: (m.swingStarts || 0) + (m.swingChains || 0), landed: player.stats.hitsDealt, planNone: none, hitWhenNone: hitNone, planRoll: rolls, hitDespiteRoll: hitRoll, planBlock: blocks, blocked: player.stats.blocked, dodged: player.stats.dodged };
    return JSON.stringify({ done: b.done, t: Math.round(b.t), feel: m.feel, deaths: m.deaths, deathsBy: m.deathsBy, sec: m.sections, boss: (m.boss || []).map((a) => `${a.dur}s ${a.win ? 'WIN' : 'loss'} hp${a.bossHp} d${a.dealt} t${a.took}`), hitsBy: m.hitsBy, stuck: m.stuck, lvl: player.level, soma: m.soma, nan: m.nan, oob: m.oob });
  };
  world.botReport = () => {
    const b = world.botRun; if (!b) return null;
    return { done: b.done, t: +b.t.toFixed(1), step: b.i, pos: player.pos.toArray().map((x) => +x.toFixed(1)), hp: Math.round(player.hp), soma: player.soma, tejas: player.tejas, level: player.level, m: b.m, pstats: player.stats, kills: world.stats.kills, gameT: +world.stats.t.toFixed(1), msPerTick: b.msPerTick, log: b.log.slice(-40) };
  };

  // Render a row of frames of one action into an overlay canvas (one screenshot shows the whole motion).
  world.sheet = (who, act, times, view = [2.6, 1.3, 2.4], crop = 0.36, start = 0, total = 0) => {
    let ov = document.getElementById('sheet');
    if (!ov) { ov = document.createElement('canvas'); ov.id = 'sheet'; ov.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99;background:#000'; document.body.appendChild(ov); }
    if (!start) { ov.width = innerWidth; ov.height = innerHeight; }
    const ctx = ov.getContext('2d'); if (!start) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, ov.width, ov.height); }
    const subj = who === 'player' ? player : world.enemies[who];
    cam.mode = 'fixed';
    act();
    const n = times.length, N = total || n, cols = Math.min(N, 6), rows = Math.ceil(N / cols), tw = ov.width / cols, th = ov.height / rows;
    const src = renderer.domElement, sw = src.width * crop, sh = sw * (th / tw);
    let i = 0, guard = 0;
    while (i < n && guard++ < 4000) {
      world.step(1 / 240, 1);
      if (subj.t >= times[i] || guard === 4000) {
        const s = Math.sin(subj.yaw), c = Math.cos(subj.yaw), y = subj.pos.y, vw = typeof view === 'function' ? view(i) : view;
        camera.position.set(subj.pos.x + c * vw[0] + s * vw[2], y + vw[1], subj.pos.z - s * vw[0] + c * vw[2]);
        camera.lookAt(subj.pos.x + s * 0.3, y + subj.height * 0.5, subj.pos.z + c * 0.3); camera.fov = 50; camera.updateProjectionMatrix();
        fx.render();
        const j = i + start;
        ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, (j % cols) * tw, Math.floor(j / cols) * th, tw, th);
        ctx.fillStyle = '#fff'; ctx.font = '16px monospace'; ctx.fillText((subj.cur && subj.state === 'attack' ? subj.cur.id : subj.state) + ' t=' + times[i].toFixed(2), (j % cols) * tw + 8, Math.floor(j / cols) * th + 20);
        i++;
      }
    }
    cam.mode = 'play';
    return 'sheet ' + n;
  };
  world.enemySheet = (idx, atkIdx, times, start, total, view = [2.0, 1.4, 3.4], crop = 0.4) => {
    const e = world.enemies[idx]; e.reset();
    const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
    world.tp(e.pos.x + s * 2.6, e.pos.z + c * 2.6, e.yaw + Math.PI); player.invuln = 99; world.step(1 / 60, 2);
    return world.sheet(idx, () => { e.aggro = true; e.startAttack(e.def.attacks[atkIdx], 2.6); }, times, view, crop, start, total);
  };
  // Floating-object check: group static parts that touch each other, then report every group in which
  // nothing reaches the ground (a stack of logs hanging in the air is one group).
  world.floaters = (minGap = 0.12) => {
    const L = world.level, B = L.partBoxes, n = B.length, out = [], e = 0.04;
    const ground = (x, z) => L.ground(x, z);
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (let i = 0; i < n; i++) { const a = B[i]; for (let j = i + 1; j < n; j++) { const b = B[j]; if (a[0] - e < b[3] && a[3] + e > b[0] && a[1] - e < b[4] && a[4] + e > b[1] && a[2] - e < b[5] && a[5] + e > b[2]) { const ri = find(i), rj = find(j); if (ri !== rj) parent[ri] = rj; } } }
    const groups = new Map();
    for (let i = 0; i < n; i++) {
      const a = B[i], cx = (a[0] + a[3]) / 2, cz = (a[2] + a[5]) / 2, r = find(i);
      const g = Math.max(ground(cx, cz), ground(a[0], a[2]), ground(a[3], a[5]), ground(a[0], a[5]), ground(a[3], a[2]));
      let G = groups.get(r); if (!G) groups.set(r, G = { n: 0, gap: 1e9, bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], kinds: new Set() });
      G.n++; G.gap = Math.min(G.gap, a[1] - g); G.kinds.add(a[6]);
      for (let k = 0; k < 3; k++) { G.bb[k] = Math.min(G.bb[k], a[k]); G.bb[k + 3] = Math.max(G.bb[k + 3], a[k + 3]); }
    }
    for (const G of groups.values()) if (G.gap > minGap) out.push({ part: [...G.kinds].join('+') + (G.n > 1 ? ' x' + G.n : ''), at: [(G.bb[0] + G.bb[3]) / 2, (G.bb[1] + G.bb[4]) / 2, (G.bb[2] + G.bb[5]) / 2].map((v) => +v.toFixed(1)), size: [G.bb[3] - G.bb[0], G.bb[4] - G.bb[1], G.bb[5] - G.bb[2]].map((v) => +v.toFixed(2)), gap: +G.gap.toFixed(2) });
    // small props that are not in the merged level mesh: wall lamps (need something under them)
    for (const d of L.diyas || []) {
      const g = ground(d.pos.x, d.pos.z); let under = d.pos.y - 0.06 <= g + 0.1;
      for (let j = 0; j < B.length && !under; j++) { const b = B[j]; if (d.pos.x > b[0] - 0.05 && d.pos.x < b[3] + 0.05 && d.pos.z > b[2] - 0.05 && d.pos.z < b[5] + 0.05 && Math.abs(b[4] - (d.pos.y - 0.055)) < 0.09) under = true; }
      if (!under) out.push({ part: 'lamp', at: d.pos.toArray().map((v) => +v.toFixed(1)), gap: +(d.pos.y - g).toFixed(2) });
    }
    return out;
  };
  world.sheetOff = () => { const ov = document.getElementById('sheet'); if (ov) ov.remove(); };
  world.bot = { ready: true, ATTACKS, CHARGE, RIPOSTE, clamp };
}
