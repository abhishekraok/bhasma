// Gameplay recorder. A plug-in like feedback.js: it finds the running game on window.__g and needs nothing from main.js.
// While you play it keeps a log good enough to rebuild the session later: ten times a second, where the player and the
// enemies near them are and what each is doing; and every combat event at the moment it happens. The log goes to the
// local server in chunks and is saved as feedback/runs/<id>.jsonl, one JSON object per line. Played from your own
// server it never leaves this machine. The published game has no server: built with a collector's address it sends
// the log there instead (collector.js), gzipped and less often, unless the player switches that off in Settings.
//
// Lines (t is seconds since the page loaded, the game's own clock):
//   {k:'start', ...}  once: level, the commit the game was built from ("+changes" if the tree was not clean; set by
//        vite.config.js), initial enemies (index = `i` everywhere else), shrines, player stats, hard (on Hard, how much more a blow takes; else false)
//   {k:'e', t, e:'spawn', i, kind, x, z, hp}   a summoned enemy joins the list; its slot may be reused after a rest
//   {k:'s', t, p:[x,y,z,yaw], st, hp, sm, c:[camYaw,camPitch], f, lk, e:[[i,x,y,z,yaw,state,hp],...]}   a sample
//        st: player state ('attack:light2'), sm: stamina, f: 1 sprinting | 2 guarding | 4 dead, lk: locked enemy or -1,
//        e: enemies within 26 m that changed since their last sample (an idle one is written once)
//   {k:'e', t, e:'swing'|'roll'|'heal'|'struck'|'hit'|'foe'|'kill'|'death'|... , ...}   an event
//   {k:'e', t, e:'charge', c, a}   a held heavy let go, c of the way to full; a: what the swing then is ('heavy' or 'charged')
// Bot runs (?bot, ?demo, ?skip, ?export) are not recorded unless ?record is given; ?norecord switches it off.
import { COLLECTOR, gzip, query } from './collector.js';
const HZ = 10, FLUSH_S = 4, NEAR = 26;
const FAR_FLUSH_S = 25; // to the collector: each send is one of its 1,000 writes a day, and 25 s of log still fits the 64 KB a closing page may send
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const turn = (a) => r2(Math.atan2(Math.sin(a), Math.cos(a)));

export class Recorder {
  constructor(world, { manual = false } = {}) {
    this.w = world; this.manual = manual; this.lines = []; this.nextS = 0; this.lastFlush = performance.now(); this.started = false; this.last = new Map();
    this.sentLines = 0; this.sentBytes = 0; this.failed = 0; this.prev = {};
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    this.base = `run-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}-L${world.LV ? world.LV.id : 1}`;
    this.far = !!COLLECTOR; // far: the log goes to the collector, not to a server of our own
    this.held = false; // held: the player is not sharing, so nothing is recorded
    this._name();
    this._hook();
    if (manual) return;
    const loop = () => { requestAnimationFrame(loop); this.tick(); };
    requestAnimationFrame(loop);
    addEventListener('pagehide', () => this.flush(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(!this.far); }); // far: a hidden tab can still send properly and hear the answer
  }
  // A run's name, and for the collector a fresh one each time: many players send there, and a log that starts again
  // after sharing was off is a new log.
  _name() {
    this.id = this.far ? this.base + '-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('') : this.base;
    this.seq = 0; this.waiting = []; // chunks not yet known to have arrived
  }
  ev(e, o) { if (this.started && !this.held) this.lines.push(JSON.stringify(Object.assign({ k: 'e', t: r2(this.w.real), e }, o))); }

  // ---- events: taken at the source by wrapping the game's own methods ----
  _hook() {
    const w = this.w, p = w.player, E = w.enemies, ev = (e, o) => this.ev(e, o);
    const sa = p.startAttack.bind(p); p.startAttack = (k, mx, mz) => { sa(k, mx, mz); ev('swing', { a: p.atkName, sm: Math.round(p.stam) }); };
    const lo = p.loose.bind(p); p.loose = (c) => { lo(c); if (c > 0) ev('charge', { c: r2(c), a: p.atkName, sm: Math.round(p.stam) }); };
    const sp = p.startRiposte.bind(p); p.startRiposte = (e) => { sp(e); ev('swing', { a: 'riposte', sm: Math.round(p.stam) }); };
    const sr = p.startRoll.bind(p); p.startRoll = (mx, mz) => { sr(mx, mz); ev('roll', { back: !!p.backstep, sm: Math.round(p.stam) }); };
    const sh = p.startHeal.bind(p); p.startHeal = () => { const had = p.soma; sh(); ev(had > 0 ? 'heal' : 'healEmpty', { hp: Math.round(p.hp), left: Math.max(0, had - 1) }); };
    // A fatal blow calls onPlayerDeath inside takeHit, before the struck event can be written.
    let incoming;
    const th = p.takeHit.bind(p); p.takeHit = (h) => {
      const hp0 = p.hp, st = p.state;
      const by = h.from ? { by: h.from.kind, atk: h.attackId ?? h.from.cur?.id ?? null, i: E.indexOf(h.from) } : { by: 'other' };
      incoming = by;
      let r;
      try { r = th(h); } finally { incoming = null; }
      if (r === 'none') return r;
      ev('struck', Object.assign({ res: r, dmg: Math.round(hp0 - p.hp), hp: Math.round(p.hp), was: st }, by));
      return r;
    };
    const watchEnemy = (e, i) => {
      const et = e.takeHit.bind(e); e.takeHit = (h) => { const hp0 = e.hp, r = et(h); if (r !== 'none') ev('hit', Object.assign({ i, res: r, dmg: Math.round(hp0 - e.hp), hp: Math.round(e.hp) }, h.by ? { by: h.by } : { a: p.atkName })); return r; };
      const es = e.startAttack.bind(e); e.startAttack = (A, dist) => { es(A, dist); ev('foe', { i, atk: A.id, d: r1(dist) }); };
    };
    E.forEach(watchEnemy);
    const spawn = w.spawn.bind(w);
    w.spawn = (...args) => {
      const enemy = spawn(...args), i = E.indexOf(enemy);
      this.last.delete(i);
      watchEnemy(enemy, i);
      ev('spawn', { i, kind: enemy.kind, x: r1(enemy.spawn.x), z: r1(enemy.spawn.z), hp: enemy.hp });
      return enemy;
    };
    const wrap = (name, fn) => { if (w[name]) { const o = w[name].bind(w); w[name] = (...a) => { fn(...a); return o(...a); }; } };
    wrap('onEnemyDeath', (e) => ev('kill', { i: E.indexOf(e), kind: e.kind }));
    wrap('onPlayerDeath', () => ev('death', Object.assign({ x: r1(p.pos.x), z: r1(p.pos.z) }, incoming)));
    wrap('onBossPhase', () => ev('bossPhase', {}));
    wrap('onDodge', () => ev('dodged', {}));
  }
  // ---- things with no method to wrap: found by watching for the change ----
  _watch() {
    const w = this.w, p = w.player, L = w.level, P = this.prev, ev = (e, o) => this.ev(e, o);
    const ch = (key, v) => { if (P[key] === v) return false; const first = !(key in P); P[key] = v; return !first; };
    if (ch('state', w.state)) { ev('game', { state: w.state }); if (this.far && w.state !== 'play' && performance.now() - this.lastFlush > 5000) this.flush(false); } // a menu is where pages get left: send before it
    if (ch('device', w.input.device)) ev('device', { d: w.input.device }); // the header's device is only what the page started on
    if (ch('zone', L.zone(p.pos.z))) ev('zone', { z: P.zone });
    if (ch('dead', p.dead) && !p.dead) ev('respawn', { x: r1(p.pos.x), z: r1(p.pos.z) });
    if (ch('rest', p.state === 'rest') && P.rest) ev('rest', { at: w.checkpoint ? w.checkpoint.id : null });
    if (ch('lvl', p.level)) ev('offer', { level: p.level });
    if (ch('lit', L.shrines.filter((s) => s.lit).length)) ev('kindle', { at: w.checkpoint ? w.checkpoint.id : null });
    if (ch('picked', L.pickups.filter((k) => k.taken).length)) ev('pickup', { n: P.picked });
    if (w.boss) { if (ch('bossAwake', !!w.boss.awake) && P.bossAwake) ev('bossWake', {}); if (ch('bossDead', !!w.bossDead) && P.bossDead) ev('bossDead', {}); }
  }

  tick() {
    const w = this.w;
    if (!this.sharing()) { this.lines.length = 0; this.waiting.length = 0; this.held = true; return; } // kept to themselves: nothing is kept here either
    if (!this.started) {
      if (w.state !== 'play') return;
      this.started = true; this.held = false; this._start();
    } else if (this.held) { this.held = false; this.last.clear(); this._name(); this._start(); } // sharing is back on: a new log, with nothing from before it
    this._watch();
    if (w.state === 'play' && w.real >= this.nextS) { this.nextS = Math.max(this.nextS + 1 / HZ, w.real - 0.5 / HZ); this._sample(); }
    if (!this.manual && performance.now() - this.lastFlush > (this.far ? FAR_FLUSH_S : FLUSH_S) * 1000) this.flush(false);
  }
  _start() {
    const w = this.w, p = w.player;
    this.nextS = w.real;
    this.lines.push(JSON.stringify({
      k: 'start', v: 1, id: this.id, at: new Date().toISOString(), t: r2(w.real), level: w.LV ? w.LV.id : 1, name: w.LV ? w.LV.name : '', zones: w.LV ? w.LV.zones : null, zone: w.level.zone(p.pos.z),
      commit: typeof __COMMIT__ === 'string' ? __COMMIT__ : '', url: this.far ? query() : location.search, device: w.input.device, view: [innerWidth, innerHeight], hz: HZ, bot: !!w.input.virtual,
      player: { hp: p.maxHp, stamina: p.maxStam, level: p.level, tirtha: p.somaMax }, hard: w.hard ? w.hurtMul : false,
      enemies: w.enemies.map((e) => [e.kind, r1(e.spawn.x), r1(e.spawn.z), e.def.hp]),
      shrines: w.level.shrines.map((s) => [s.id, r1(s.pos.x), r1(s.pos.z)]),
    }));
  }
  _sample() {
    const w = this.w, p = w.player, E = w.enemies, c = w.cam, near = [];
    for (let i = 0; i < E.length; i++) {
      const e = E[i]; if (!e.active || e.gone) continue;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > NEAR) continue;
      const rec = [i, r1(e.pos.x), r1(e.pos.y), r1(e.pos.z), turn(e.yaw), e.dead ? 'dead' : e.state === 'attack' && e.cur ? 'attack:' + e.cur.id : e.state, Math.round(e.hp)];
      const key = rec.join(','); if (this.last.get(i) === key) continue;
      this.last.set(i, key); near.push(rec);
    }
    const s = {
      k: 's', t: r2(w.real), p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), turn(p.yaw)], st: p.state === 'attack' ? 'attack:' + p.atkName : p.state,
      hp: Math.round(p.hp), sm: Math.round(p.stam), c: [turn(c.yaw), r2(c.pitch)], f: (p.sprinting ? 1 : 0) | (p.guarding ? 2 : 0) | (p.dead ? 4 : 0), lk: w.lock ? E.indexOf(w.lock) : -1,
    };
    if (near.length) s.e = near;
    this.lines.push(JSON.stringify(s));
  }
  // send what has piled up; `last` = the page is going away, so use a beacon that outlives it
  flush(last) {
    if (this.manual) return;
    this.lastFlush = performance.now();
    if (this.off) { this.lines.length = 0; return; } // nowhere to send it (the game hosted as plain files)
    if (this.far) return this._far(last);
    if (!this.lines.length) return;
    const batch = this.lines; this.lines = [];
    const body = batch.join('\n') + '\n', url = '/api/run?id=' + this.id;
    const ok = () => { this.sentLines += batch.length; this.sentBytes += body.length; };
    if (last && navigator.sendBeacon) { if (navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }))) ok(); else this.lines = batch.concat(this.lines); return; }
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: body.length < 60000 })
      .then((r) => { if (r.status === 404 || r.status === 405) { this.off = true; this.lines.length = 0; return; } if (!r.ok) throw new Error(r.status); ok(); })
      .catch(() => { this.failed++; if (this.lines.length < 40000) this.lines = batch.concat(this.lines); }); // keep it for the next try, within reason
  }
  // Only the published game asks: there the player may keep how they play to themselves (Settings).
  sharing() { return !this.far || !this.w.settings || this.w.settings.share !== false; }
  // The same, to the collector: numbered chunks, gzipped. A chunk keeps its number and its lines until it is known to
  // have arrived, so a retry lands where the first try would have and the log reads in order.
  _far(last) {
    if (!this.sharing()) { this.lines.length = 0; this.waiting.length = 0; return; }
    if (this.lines.length) { const batch = this.lines; this.lines = []; this.waiting.push({ n: this.seq++, count: batch.length, body: batch.join('\n') + '\n', gone: false, busy: false }); }
    const url = (c) => `${COLLECTOR}/run?id=${this.id}&n=${c.n}`;
    const stop = () => { this.off = true; this.lines.length = 0; this.waiting.length = 0; };
    const done = (c) => { const i = this.waiting.indexOf(c); if (i < 0) return; this.waiting.splice(i, 1); this.sentLines += c.count; this.sentBytes += c.body.length; this.failed = 0; };
    if (last) { // the page is going away and cannot wait for gzip: what has not left yet goes as it is. A beacon is
      // never answered, so the chunk also stays here: a page that lives on after all sends it again under the same number.
      for (const c of this.waiting.filter((c) => !c.gone)) if (navigator.sendBeacon) navigator.sendBeacon(url(c) + '&raw=1', c.body);
      return;
    }
    return Promise.all(this.waiting.filter((c) => !c.busy).map((c) => {
      c.busy = true;
      return gzip(c.body)
        .then((z) => { if (!this.waiting.includes(c)) return null; c.gone = true; return fetch(url(c), { method: 'POST', body: z, keepalive: z.length < 60000 }); }) // keepalive: it outlives a page that is left meanwhile
        .then((r) => { c.busy = false; if (!r) return; if (r.status >= 400 && r.status < 500) return stop(); if (!r.ok) throw new Error(r.status); done(c); }) // refused: stop asking
        .catch(() => { c.busy = false; c.gone = false; if (++this.failed > 4) stop(); }); // down, or its day's writes are spent: the chunk waits for the next flush
    }));
  }
}

(function install() {
  const q = new URLSearchParams(location.search);
  if (q.has('norecord')) return;
  if (COLLECTOR && typeof CompressionStream !== 'function') return; // the published game on a browser that cannot gzip: no log at all
  if (!q.has('record') && (q.has('bot') || q.has('demo') || q.has('skip') || q.has('export'))) return;
  if (window.__g && window.__g.player && window.__g.enemies.length) { window.__g.recorder = new Recorder(window.__g); return; }
  setTimeout(install, 100);
})();
