// Level 6, the War Camp: Mahiṣa's host camped on the rim of the plateau; his generals Cikṣura and Cāmara.
import { Level6, ARENA6 } from './world.js';
import { SOUNDS } from './foes.js';
import { Rain } from './rain.js';

const toS = 0, toN = Math.PI, toXp = Math.PI / 2, toXn = -Math.PI / 2; // facing; N = toward -z, the way the level runs

// Can the bot walk straight from a to b? Not through a tent, a fence or off the ground.
function lineClear(lv, ax, az, bx, bz, pad = 0.35, obst = true) { // obst false: only the walkable ground counts (props inside it are slid round)
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.4);
  for (let i = 1; i < n; i++) {
    const u = i / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u;
    if (lv.walkSd(x, z) > -pad * 0.6 || (obst && lv.blocked(x, z, pad))) return false;
  }
  return true;
}
// The lanes' crossings: when a fight has carried the bot somewhere its next route point cannot be walked to straight,
// it goes by whichever of these it can see that gets it there soonest.
const HUBS = [[0, 5], [1.4, -9], [0.5, -22.5], [0.3, -34], [0, -48], [0, -58.5], [-8, -58.5], [-15.4, -58.5], [7, -58.5], [12.8, -58.5], [1.2, -63.5], [5.8, -70.6], [2, -82], [-1.6, -84.1], [0.5, -91], [0, -100], [0, -109], [0, -118], [0, -126.6], [0, -134]];
function detour(bot) {
  const w = bot.w, p = w.player, st = bot.R[bot.i], lv = w.level;
  if (!st || !st.go || lineClear(lv, p.pos.x, p.pos.z, st.go[0], st.go[1], 0.15, false)) return false;
  if (w.enemies.some((e) => !e.dead && e.aggro && e.active && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 12)) return false;
  let best = null, bs = 1e9;
  for (const h of HUBS) {
    const dh = Math.hypot(h[0] - p.pos.x, h[1] - p.pos.z); if (dh < 1.0 || !lineClear(lv, p.pos.x, p.pos.z, h[0], h[1], 0.15, false)) continue;
    const sc = dh + Math.hypot(st.go[0] - h[0], st.go[1] - h[1]) + (lineClear(lv, h[0], h[1], st.go[0], st.go[1], 0.15, false) ? 0 : 40);
    if (sc < bs) { bs = sc; best = h; }
  }
  if (!best) return false;
  bot.move(best[0] - p.pos.x, best[1] - p.pos.z); bot.checkStuck(bot.dt, 'detour → ' + best);
  return true;
}
// a step along the route, as the bot's own loop would take it (used while it will not chase a foe it cannot reach)
function followRoute(bot) {
  const p = bot.w.player, st = bot.R[bot.i]; if (!st || !st.go) return false;
  const dx = st.go[0] - p.pos.x, dz = st.go[1] - p.pos.z;
  if (Math.hypot(dx, dz) < 0.9) { bot.i++; return true; }
  bot.move(dx, dz); bot.checkStuck(bot.dt, 'route (foe out of reach) → ' + st.go);
  return true;
}

export default {
  kn: 'ರಣಶಿಬಿರ', name: 'The War Camp',
  lore: `Above the Ghats the land opens into the high plateau, and on its rim Mahiṣa's host lies camped: tents past counting and a fire before every one. Three of those fires were homa fires once; his cooks boil rice on them now. Cikṣura, who leads his army, and Cāmara on his war elephant keep the camp for him.<br>Go in by the pickets. Take back the three fires.`,
  Level: Level6,
  spawns: [
    // the outer pickets: a sentry at the gap; a shield and a spear in the yard; a bowman behind his stakes
    { k: 'kunta', x: 2.4, z: -13.6, yaw: toS, aggroR: 8 },
    { k: 'bhata', x: -1.6, z: -24.0, yaw: toS, group: 1, aggroR: 8 },
    { k: 'kunta', x: 1.6, z: -25.6, yaw: toS, group: 1, aggroR: 8 },
    { k: 'dhanvin', x: 6.0, z: -27.6, yaw: -0.4, leash: 99, aggroR: 15 },
    // the palisade gate: a shield in the gateway with a spear behind it
    { k: 'bhata', x: -0.4, z: -46.0, yaw: toS, group: 2, aggroR: 8 },
    { k: 'kunta', x: 0.8, z: -48.6, yaw: toS, group: 2, aggroR: 8 },
    // the tent lanes: a guard at the crossing, a spear waiting in the west lane, a bowman down the east lane
    { k: 'bhata', x: 1.0, z: -55.4, yaw: toS, aggroR: 7 },
    { k: 'kunta', x: -8.0, z: -58.5, yaw: toXp, aggroR: 5 },
    { k: 'dhanvin', x: 12.9, z: -58.5, yaw: toXn, leash: 99, aggroR: 10 }, // notices you only in its own lane: it cannot see the cook fire
    // past the cook fires: a champion, a spear in an alcove between the tents, a shield and a spear in the lane
    { k: 'malla', x: 2.0, z: -81.2, yaw: toS, aggroR: 5, leash: 8 },
    { k: 'kunta', x: -3.0, z: -84.3, yaw: toXp, aggroR: 3.6 },
    { k: 'bhata', x: 0.8, z: -89.0, yaw: toS, group: 3, aggroR: 7 },
    { k: 'kunta', x: -0.8, z: -91.4, yaw: toS, group: 3, aggroR: 7 },
    // the elephant lines; the last fire, past them, is left empty so the walk back to the parade ground is free
    { k: 'malla', x: -6.0, z: -108.4, yaw: toXp, aggroR: 5, leash: 8 }, // by the tethering posts, off the way through: a fight you may choose
    { k: 'kunta', x: 5.6, z: -106.0, yaw: toS, aggroR: 7.5 },
    { k: 'dhanvin', x: 9.6, z: -103.2, yaw: toXn, leash: 99, aggroR: 12 },
    { k: 'bhata', x: 2.0, z: -115.0, yaw: toS, aggroR: 7 },
    // the parade ground: Cikṣura at the pavilion gate; Cāmara, on his elephant, inside the pavilion
    { k: 'ciksura', x: 0, z: -162.5, yaw: toS, leash: 99 },
    { k: 'boss', x: 0, z: -176, yaw: toS },
  ],
  hints: [
    { x: 0, z: 5, r: 4.2, t: `At a homa fire, press {interact} to kindle or rest.<br>The host's fires are only fires. This one was a homa fire once.` },
    { x: 1.0, z: -15.5, r: 3, t: `They stand in pairs here, a shield in front and a spear behind it. A shield gives way to heavy blows ({heavy}), or to a blade from the side.` },
    { x: -15, z: -25.8, r: 2.4, t: `The plateau ends here. Far below is the road you came up by; ahead, the host's fires go on past counting.` },
    { x: 0, z: -37.5, r: 2.6, t: `Arrows do not pass through canvas, stakes or crates. Put something between you and a bowman.` },
    { x: 1.6, z: -65.4, r: 2.6, t: `His cooks made a hearth of the homa fire. Kindle it, and rest by it.` },
    { x: 0, z: -97.5, r: 3, t: `The elephant lines. The great posts stand empty: the beasts are with the generals tonight.` },
    { x: 0, z: -131.5, r: 2.4, t: `Cikṣura shoots before he fights. When the ground under you is marked in red, leave it.` },
  ],
  areas: [['ಹೊರಗಾವಲು', 'The Outer Pickets'], ['ಡೇರೆಗಳ ಸಾಲು', 'The Tent Lanes'], ['ಗಜಶಾಲೆ', 'The Elephant Lines']],
  start: { x: 0, z: 9.2, yaw: toN }, orbit: [0, 3.5],
  bossKind: 'camara', bossKn: 'ಚಿಕ್ಷುರ', slain: ['ಸೇನಾಪತಿಗಳ ವಧೆ', 'The Generals Fall'],
  trigger: (p) => p.z < -140.5,
  phase2: 'The caparison has caught from a brazier. The elephant runs mad with it.',
  zones: ['outer pickets', 'tent lanes', 'elephant lines', 'parade ground'],
  end: {
    kn: 'ಶಿಬಿರ ಭಂಗ', title: 'The generals are unmade',
    lore: `The elephant goes down with its rider, and from somewhere past the pavilion comes a lion's roar. The camp breaks: fires left burning, tents standing empty, the host streaming east across the plain in the dark. Across that plain one hill stands alone against the stars, and its king is waiting on it.`,
  },
  route: [
    { go: [0, 5.6] }, { use: 'shrine' },
    { go: [0.6, -1] }, { go: [1.6, -8] }, { go: [1.2, -14] }, { go: [-2.5, -19.5] },
    { go: [-6, -24.6], explore: true }, { go: [-13, -25.6], explore: true }, { go: [-19.6, -26.4], explore: true }, { use: 'pickup', explore: true }, { go: [-13, -25.6], explore: true }, { go: [-6, -25], explore: true },
    { go: [0.5, -29] }, { go: [0.2, -36] }, { go: [0, -44] }, { go: [0, -52] }, { go: [0, -58.5] },
    { go: [-6, -58.5], explore: true }, { go: [-12.5, -58.5], explore: true }, { go: [-15.4, -58.0], explore: true }, { use: 'pickup', explore: true }, { go: [-8, -58.5], explore: true }, { go: [-1.5, -59.5], explore: true },
    { go: [1, -62] }, { go: [2.6, -66] }, { go: [3.2, -69.2] }, { use: 'shrine' }, { use: 'rest', cp: 'hearth' },
    { go: [5.4, -73.4] }, { go: [4.4, -77.6] }, { go: [2.2, -82] }, { go: [1, -86] }, { go: [0.5, -91] }, { go: [0, -96] }, { go: [1.2, -102] }, { go: [1.5, -112] }, { go: [0.8, -119] }, { go: [1.8, -124.8] }, { use: 'shrine' }, { use: 'rest', cp: 'lines' },
    { go: [2.2, -128.6] }, { go: [0, -133] }, { go: [0, -137] }, { boss: true },
  ],
  bot: {
    // Marked ground: walk out of it in good time (most do), or roll at the last moment, or be caught.
    tick(bot, dt) {
      const w = bot.w, p = w.player, rain = w.l6rain; if (!rain) return false;
      const live = rain.marks.filter((m) => !m.done);
      let mk = null; for (const m of live) if (Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < m.r + 0.6 && (!mk || m.life < mk.life)) mk = m;
      if (!mk) return detour(bot);
      bot.lastThreat = 'ciksura:volley';
      if (mk.plan == null) { const r = Math.random(), S = bot.S; mk.plan = r < 0.3 + S.dodge * 0.6 ? 'walk' : r < 0.55 + S.dodge * 0.45 ? 'roll' : 'none'; mk.react = 0.25 + Math.random() * S.think * 2; }
      if (mk.plan === 'none') return false;
      if (mk.delay - mk.life < mk.react) return false; // a moment to see it
      // which way is clear: the nearest ground outside every mark
      let best = null, bd = 1e9; const AR = w.level.arena;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 6.283, x = p.pos.x + Math.sin(a) * 2.6, z = p.pos.z + Math.cos(a) * 2.6;
        if (Math.hypot(x - AR.x, z - AR.z) > AR.r - 1 || !w.level.inside(x, z, 0.5)) continue;
        let pen = 0; for (const m of live) pen += Math.max(0, m.r + 0.7 - Math.hypot(x - m.x, z - m.z));
        const sc = pen * 10 + Math.hypot(x - mk.x, z - mk.z) * -0.1; if (sc < bd) { bd = sc; best = [x - p.pos.x, z - p.pos.z]; }
      }
      if (!best) return false;
      if (mk.plan === 'walk') { bot.move(best[0], best[1]); bot.v.sprint = p.stam > 30; return true; }
      if (mk.life < 0.32 && !mk.rolled && p.stam > 5) { mk.rolled = true; bot.move(best[0], best[1]); bot.v.press.push('dodge'); return true; }
      return false;
    },
    // A foe the bot cannot walk straight to (behind tents or a fence) is not chased: it keeps to its route, which
    // goes round, until the way is clear or the foe comes to it.
    fight(bot, e, dt) {
      const w = bot.w, p = w.player;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 3.4 || lineClear(w.level, p.pos.x, p.pos.z, e.pos.x, e.pos.z)) return false;
      return followRoute(bot);
    },
  },
  hooks: {
    init(w) { w.l6 = SOUNDS; w.l6rain = new Rain(w); w.l6drum = 4; },
    tick(w, dt) {
      w.l6rain.update(dt);
      // The camp is dense: the engine draws every foe within 52 m, and here that is nearly all of them. A foe that has not
      // noticed you is not drawn past 25 m (tents stand between), and only those near you throw shadows.
      const p = w.player.pos;
      for (const e of w.enemies) {
        if (e.gone || !e.rig) continue;
        const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z), big = e.def.boss || e.kind === 'ciksura';
        if (!big && !e.aggro && d > 25) e.rig.root.visible = false;
        const cast = big || d < 12;
        if (e._cast !== cast) { e._cast = cast; e.rig.root.traverse((o) => { if (o.isMesh) o.castShadow = cast; }); }
      }
      if (w.bossState > 0 && !w.bossDead && w.boss) w.bossBar(w.boss.hp / w.boss.def.hp);
      // the camp is awake: drums somewhere across it, now and then an elephant in the lines
      w.l6drum -= dt;
      if (w.l6drum <= 0 && w.state === 'play') { w.l6drum = 7 + Math.random() * 8; const n = 3 + Math.floor(Math.random() * 4), k = w.bossState ? 0.5 : 0.35; for (let i = 0; i < n; i++) w.after(i * 0.34 + (i === n - 1 ? 0.17 : 0), () => SOUNDS.drum(w, k)); }
    },
    bossWake(w) {
      const c = w.enemies.find((e) => e.kind === 'ciksura');
      if (!c) return;
      c.wake(); w.bossBar(1, 'ಚಿಕ್ಷುರ  ·  ' + c.def.name);
      w.after(1.7, w.guardAutoLock(() => { if (!c.dead && c.aggro) w.lock = c; }));
    },
    enemyDeath(w, e) {
      if (e.kind !== 'ciksura') return;
      const lockOnEntry = w.guardAutoLock(() => { w.lock = w.boss; });
      w.after(2.4, () => { if (!w.player.dead) w.boss.summon(lockOnEntry); });
    },
    bossSlain(w) { w.after(3.4, () => { SOUNDS.lion(w); w.hud.hint('Somewhere past the pavilion, a lion roars.', 6); }); },
    reset(w) { w.l6rain.clear(); w.level.setGate(0); },
  },
};
export { ARENA6 };
