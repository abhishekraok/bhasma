import '@fontsource/rozha-one';
import '@fontsource/noto-serif-kannada/800.css';
import '@fontsource/eczar/400.css';
import '@fontsource/eczar/600.css';
import * as THREE from 'three';
import { Input, GLYPH } from './input.js';
import { GameAudio } from './audio.js';
import { FX } from './fx.js';
import { LEVELS, loadLevel } from './levels.js';
import { Player } from './player.js';
import { Enemy, BOSSES, KLASS, Projectiles } from './enemies.js';
import { CameraRig } from './camera.js';
import { HUD } from './hud.js';
import { yawOf, angDiff, sat, damp } from './util.js';
import { N, BIG, fillGlyphs } from './data.js';


const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.12, 900);
const params = new URLSearchParams(location.search);
// What the browser remembers between levels: the furthest level reached (the game opens there next time), and, while
// you walk on from a cleared level, the offerings you made beyond what the next level's table gives anyway.
const TESTING = params.has('skip') || params.has('bot') || params.has('demo'); // test runs neither read nor write it
const KEEP = { get(k) { try { return JSON.parse(localStorage.getItem('bhasma.' + k)); } catch { return null; } }, set(k, v) { if (TESTING) return; try { localStorage.setItem('bhasma.' + k, JSON.stringify(v)); } catch { /* a private window */ } } };
const OFFER = { hp: 12, stam: 5, dmg: 0.05 }; // what one offering at a fire gives
let prScale = 1; // lowered by the governor below when frames run long
const PR = () => Math.min(devicePixelRatio || 1, +(params.get('pr') || 1.5)) * prScale;
renderer.setPixelRatio(PR()); renderer.setSize(innerWidth, innerHeight, false);

const LOW = params.get('q') === 'low'; // ?q=low turns the heavy passes off for weak GPUs
const fx = new FX(scene, renderer, camera, LOW ? { ao: false, vol: false, fireShadow: false } : {});
const hud = new HUD();
const input = new Input(canvas);
const audio = new GameAudio();
const LV = await loadLevel(params.get('level') ?? (TESTING ? null : KEEP.get('reached'))); // ?level=2 loads the second level; the start menu does the same
const SPAWNS = LV.spawns, HINTS = LV.hints.map((h) => ({ ...h })), AREAS = LV.areas, START = LV.start;
document.title = 'Bhasma — ' + LV.name;
const level = new LV.Level(scene, fx, renderer, LOW ? { grass: 0.4, shadow: 2048 } : {});
const cam = new CameraRig(camera);

const world = {
  scene, level, fx, hud, input, audio, cam, camera, renderer, LV, tier: LV.tier || { hp: 1, dmg: 1 },
  enemies: [], tokens: new Set(), lock: null, time: 0, real: 0, slow: 1, stopT: 0,
  state: 'title', timers: [], fadeT: 0, desatT: 0, checkpoint: null, bossDead: false, bossState: 0,
  stats: { deaths: 0, kills: 0, t: 0, offerings: 0 }, stain: null, seenArea: [false, false, false], manual: false, noRender: false,
  hitstop(d) { this.stopT = Math.max(this.stopT, d); },
  shake(a) { fx.shake(a); },
  after(t, fn) { this.timers.push({ t, fn }); },
  onEnemyHit(e) { if (e.def.boss) hud.bossHp(e.barFrac ? e.barFrac() : e.hp / e.def.hp); },
  // ---- for level packs (BUILDING-LEVELS.md) ----
  onTick: [], // plug-ins (people.js) that want a turn each tick: fn(dt)
  emit(name, ...a) { const h = LV.hooks && LV.hooks[name]; return h ? h(world, ...a) : undefined; }, // the pack's own say at each turn of the game
  spawn(kind, x, z, opt = {}) { // a foe that joins mid-fight (called help, a copy of itself); it is gone again at the next rest or death
    const e = new (KLASS[kind] || Enemy)(world, kind, { x, z, yaw: 0, ...opt }); e.temp = true; world.enemies.push(e); return e;
  },
  bossBar(frac, name) { if (name) hud.boss(true, name); if (frac != null) hud.bossHp(frac); }, // a fight of several bodies or names draws its own bar
  onPlayerHit() {},
  onDodge() { audio.whoosh(0.7); },
  onEnemyDeath(e) {
    this.stats.kills++;
    fx.motes(e.pos, e.def.boss ? 60 : 8 + Math.round(e.def.tejas / 12), player.pos);
    const amt = Math.round(e.def.tejas * (e.def.boss ? 1 : this.tier.tejas || 1)); this.after(1.0, () => { player.tejas += amt; });
    this.emit('enemyDeath', e);
    if (this.lock === e) this.lock = null, this.after(0.25, () => { if (!this.lock && !player.dead) this.lock = pickLock(0, 9); });
    if (e.def.boss && !this.bossDead) bossSlain();
  },
  onPlayerDeath() { playerDied(); this.emit('playerDeath'); },
  onBossPhase() { this.bossState = 2; if (LV.phase2) hud.hint(LV.phase2, 3.5); this.emit('bossPhase'); },
  onBossStun() {},
};
const player = world.player = new Player(world);
const proj = world.proj = new Projectiles(world);
for (const s of SPAWNS) world.enemies.push(s.k === 'boss' ? new BOSSES[LV.bossKind](world, LV.bossKind, s) : new (KLASS[s.k] || Enemy)(world, s.k, s));
const boss = world.boss = world.enemies.find((e) => e.def.boss);
window.__g = world;
world.emit('init');

// ---------------- flow ----------------
if (LV.id !== 1) { player.pos.set(START.x, level.height(START.x, START.z), START.z); player.yaw = START.yaw; }
if (LV.arrive) LV.arrive(player);
{ // arriving on foot from the level before: offerings made beyond the table come with you, and your tejas
  const kept = TESTING ? null : KEEP.get('carry');
  if (kept && kept.to === LV.id && params.has('go')) {
    const extra = Math.max(0, Math.min(40, (kept.level | 0) - player.level));
    player.level += extra; player.maxHp += OFFER.hp * extra; player.maxStam += OFFER.stam * extra; player.dmgMul += OFFER.dmg * extra;
    player.hp = player.maxHp; player.stam = player.maxStam; player.tejas = Math.max(0, kept.tejas | 0);
  }
  if (kept) KEEP.set('carry', null);
}
player.state = 'wake'; player.t = 0;
cam.mode = 'orbit'; cam.orbitFocus = new THREE.Vector3(LV.orbit[0], level.height(LV.orbit[0], LV.orbit[1] - 0.5), LV.orbit[1]);
hud.controls('kbm');

function startGame() {
  if (world.state !== 'title') return;
  audio.init(); input.wantLock = true;
  world.state = 'play'; hud.title.classList.add('out'); hud.show(true); setTimeout(() => hud.title.classList.add('hidden'), 1600);
  fx.fade = 1; world.fadeT = 0;
  cam.mode = 'play'; cam.snap(player); cam.yaw = N; cam.pitch = 0.3;
  player.startScripted('wake', () => {
    hud.area(AREAS[0][0], AREAS[0][1]); world.seenArea[0] = true;
    world.after(4.5, () => hud.hint(`${G().move} Move &nbsp;·&nbsp; ${G().look} Look`, 7));
  }, 0);
  player.t = 0.6;
}
const G = () => GLYPH[input.device];
// ---- levels: the start menu lists them; another level is another page load (?level=N&go skips the title) ----
const NEXT = LEVELS[LEVELS.indexOf(LV) + 1] || null;
let chosen = LV;
function gotoLevel(L) { const q = new URLSearchParams(location.search); q.set('level', L.id); q.set('go', '1'); world.state = 'leaving'; fx.fade = 1; world.fadeT = 1; location.search = q.toString(); }
function pickLevel(L) { chosen = L; hud.levels(LEVELS, L, LV); }
function enterLevel() { if (chosen === LV) startGame(); else gotoLevel(chosen); }
hud.levels(LEVELS, LV, LV, (L) => { pickLevel(L); enterLevel(); });

function pickLock(sw = 0, maxD = 20) {
  const p = player; let best = null, bs = 1e9;
  for (const e of world.enemies) {
    if (e.dead || e.gone || !e.active || (e.def.boss && !e.awake)) continue;
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > maxD || Math.abs(e.pos.y - p.pos.y) > 5) continue;
    const a = angDiff(cam.yaw, yawOf(dx, dz));
    if (sw === 0) { if (Math.abs(a) > 1.2 && d > 3) continue; const sc = Math.abs(a) * 8 + d; if (sc < bs) { bs = sc; best = e; } }
    else if (e !== world.lock && a * sw < -0.02) { const sc = Math.abs(a) + d * 0.02; if (sc < bs) { bs = sc; best = e; } }
  }
  return best;
}

function resetEnemies() {
  for (let i = world.enemies.length - 1; i >= 0; i--) { // foes that joined mid-fight leave
    const e = world.enemies[i]; if (!e.temp) continue;
    world.tokens.delete(e); scene.remove(e.rig.root); if (e.rig.dispose) e.rig.dispose(); if (e.trail && e.trail.mesh) scene.remove(e.trail.mesh); if (e.removed) e.removed(); world.enemies.splice(i, 1);
  }
  for (const e of world.enemies) { if (e.def.boss && world.bossDead) continue; e.reset(); }
  world.tokens.clear(); proj.clear(); world.lock = null;
  level.gate.on = false; level.setArenaFires(false); hud.boss(false); world.bossState = 0;
  if (boss.bladeLight) boss.bladeLight.on = false;
  world.emit('reset');
}
function kindle(s) {
  player.yaw = yawOf(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
  player.startScripted('kindle', null);
  world.after(0.75, () => {
    level.kindle(s); audio.kindle(); world.shake(0.25);
    for (let i = 0; i < 40; i++) fx.ember({ x: s.pos.x, y: s.pos.y + 0.5, z: s.pos.z }, 1.6);
    fx.glow({ x: s.pos.x, y: s.pos.y + 1, z: s.pos.z }, 9, 1.4, 0.7, 0.25, 0.7, 0.6);
    hud.big(...BIG.kindled, 'small', 3.6);
    world.checkpoint = s; player.hp = player.maxHp; player.soma = player.somaMax;
    world.emit('kindle', s);
  });
}
function rest(s) {
  player.yaw = yawOf(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
  player.startScripted('rest', null);
  world.checkpoint = s;
  world.after(0.7, () => { world.fadeT = 0.92; });
  world.after(1.35, () => { player.hp = player.maxHp; player.stam = player.maxStam; player.soma = player.somaMax; resetEnemies(); audio.bell(); world.fadeT = 0; world.emit('rest', s); });
}
const offerCost = () => 200 + (player.level - 1) * 150;
function offer() {
  const c = offerCost(); if (player.tejas < c) return;
  player.tejas -= c; player.level++; player.maxHp += OFFER.hp; player.hp = player.maxHp; player.maxStam += OFFER.stam; player.dmgMul += OFFER.dmg; world.stats.offerings++;
  audio.pickup(); fx.heal = 0.9; fx.glow({ x: player.pos.x, y: player.pos.y + 1, z: player.pos.z }, 5, 1.4, 1.0, 0.4, 0.8, 0.6);
  hud.hint('The fire carries your offering to her. Body, breath and edge grow stronger.', 4.5);
}
function playerDied() {
  world.stats.deaths++; world.slow = 0.4; world.lock = null;
  audio.deathToll(); world.desatT = 0.9;
  world.after(1.0, () => hud.big(...BIG.death, 'death', 3.6));
  if (player.tejas > 0) { world.stain = { pos: player.pos.clone(), amount: player.tejas }; player.tejas = 0; } else if (world.stain) world.stain = null;
  world.after(3.0, () => { world.fadeT = 1; });
  world.after(4.3, respawn);
}
function respawn() {
  const s = world.checkpoint;
  world.slow = 1; world.desatT = 0;
  resetEnemies();
  if (s) { const z = s.pos.z + 2.3; player.revive(s.pos.x + 0.2, z, yawOf(-0.2, -2.3)); } else player.revive(START.x, START.z, START.yaw);
  cam.snap(player); world.fadeT = 0;
  world.emit('respawn');
}
function bossSlain() {
  world.bossDead = true; world.bossState = 0; world.slow = 0.25; world.lock = null;
  KEEP.set('reached', Math.max(KEEP.get('reached') || 1, NEXT ? NEXT.id : LV.id));
  hud.boss(false); level.gate.on = false;
  world.emit('bossSlain');
  world.after(1.3, () => { world.slow = 1; });
  world.after(2.6, () => { audio.conch(); hud.big(...LV.slain, 'win', 6.5); });
  world.after(11, () => {
    const t = Math.round(world.stats.t), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
    hud.end([['time', `${mm}:${ss}`], ['deaths', world.stats.deaths], ['foes unmade', world.stats.kills], ['offerings', world.stats.offerings]], LV.end, NEXT);
    world.state = 'end';
  });
}

// ---------------- frame ----------------
const _v = new THREE.Vector3();
function tick(raw) {
  input.poll(raw);
  world.real += raw;
  hud.controls(input.device);
  if (input.padConnected !== world._pad) { world._pad = input.padConnected; hud.pad(input.padConnected ? input.padName : ''); }
  if (world.state === 'title') {
    const sx = input.pressed.has('targetRight') || (input.move.x > 0.6 && !world._selHeld) ? 1 : input.pressed.has('targetLeft') || (input.move.x < -0.6 && !world._selHeld) ? -1 : 0;
    world._selHeld = Math.abs(input.move.x) > 0.4;
    if (sx) { pickLevel(LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(chosen) + sx))]); audio.init(); audio.ui(); }
    if (input.pressed.has('confirm') || input.pressed.has('interact') || input.pressed.has('light') || input.pressed.has('pause')) enterLevel();
    else { player.t = 0; player._animate(raw); level.update(raw, cam.orbitFocus, camera); cam.update(raw, world); fx.fade = damp(fx.fade, 0, 2, raw); fx.update(raw, raw, cam.orbitFocus); return; }
  }
  if (world.state === 'end') {
    if (input.pressed.has('confirm') || input.pressed.has('interact')) { if (NEXT) { KEEP.set('carry', { to: NEXT.id, level: player.level, tejas: player.tejas }); return gotoLevel(NEXT); } hud.endEl.classList.add('hidden'); world.state = 'play'; }
  }
  if (input.pressed.has('pause') && (world.state === 'play' || world.state === 'pause')) {
    world.state = world.state === 'pause' ? 'play' : 'pause'; hud.pauseEl.classList.toggle('hidden', world.state !== 'pause'); audio.ui();
    if (world.state === 'pause' && document.pointerLockElement) document.exitPointerLock();
  }
  if (world.state === 'pause' || world.state === 'leaving') return;

  let dt = raw * world.slow;
  if (world.stopT > 0) { world.stopT -= raw; dt *= 0.04; }
  world.time += dt; if (!player.dead && !world.bossDead) world.stats.t += raw;
  for (let i = world.timers.length - 1; i >= 0; i--) { const t = world.timers[i]; t.t -= raw; if (t.t <= 0) { world.timers.splice(i, 1); t.fn(); } }

  // lock-on
  if (input.pressed.has('lock') && !player.dead) {
    if (world.lock) world.lock = null;
    else { world.lock = pickLock(); if (!world.lock) { cam.yaw = player.yaw; cam.pitch = 0.24; } else audio.ui(); }
  }
  if (world.lock) {
    const L = world.lock;
    if (L.dead || L.gone || !L.active || Math.hypot(L.pos.x - player.pos.x, L.pos.z - player.pos.z) > 26) world.lock = null;
    else if (input.pressed.has('targetLeft')) world.lock = pickLock(-1) || L;
    else if (input.pressed.has('targetRight')) world.lock = pickLock(1) || L;
  }

  player.update(dt, input);
  for (const e of world.enemies) e.update(dt);
  proj.update(dt);
  world.emit('tick', dt);
  for (const f of world.onTick) f(dt);

  // ---- triggers ----
  const p = player.pos, zn = level.zone(p.z);
  if (!player.dead) {
    if (zn < 3 && !world.seenArea[zn] && world.state === 'play' && player.state !== 'wake') { world.seenArea[zn] = hud.area(AREAS[zn][0], AREAS[zn][1]); }
    for (const h of HINTS) if (!h.done && Math.hypot(p.x - h.x, p.z - h.z) < h.r && player.state !== 'wake') { h.done = true; hud.hint(fillGlyphs(h.t, G()), 9); }
    if (!world.bossDead && !boss.awake && LV.trigger(p)) {
      level.gate.on = true; boss.wake(); level.setArenaFires(true); world.bossState = 1;
      hud.boss(true, LV.bossKn + '  ·  ' + boss.def.name); hud.bossHp(1);
      world.after(1.6, () => { if (!player.dead && !boss.dead) world.lock = boss; });
      world.emit('bossWake');
    }
    if (world.stain) {
      const st = world.stain;
      if (Math.random() < dt * 20) fx.add.spawn({ x: st.pos.x + (Math.random() - 0.5) * 0.5, y: st.pos.y + 0.1, z: st.pos.z + (Math.random() - 0.5) * 0.5, vy: 0.8 + Math.random(), life: 1.2, s0: 0.12, s1: 0.03, r: 1.5, g: 1.1, b: 0.5 });
      if (Math.hypot(p.x - st.pos.x, p.z - st.pos.z) < 1.3 && Math.abs(p.y - st.pos.y) < 2) { player.tejas += st.amount; world.stain = null; audio.pickup(); hud.hint('Tejas reclaimed.', 2.5); }
    }
  }
  // interactions
  let prompt = null, act = null, act2 = null;
  if (!player.dead && player.state === 'move' && world.state === 'play') {
    for (const s of level.shrines) {
      if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > 3.0 || Math.abs(p.y - s.pos.y) > 2) continue;
      if (!s.lit) { prompt = `${G().interact} Kindle the homa fire`; act = () => kindle(s); }
      else {
        prompt = `${G().interact} Rest by the homa fire`; act = () => rest(s);
        const c = offerCost(); if (player.tejas >= c) { prompt += ` &nbsp;·&nbsp; ${G().offer} Offer ${c} tejas`; act2 = offer; }
      }
    }
    for (const k of level.pickups) {
      if (k.taken || Math.hypot(p.x - k.pos.x, p.z - k.pos.z) > 1.9 || Math.abs(p.y - k.pos.y) > 2) continue;
      prompt = `${G().interact} Take the ${k.kind === 'soma' ? 'kamandalu of tirtha' : 'tulasi bead'}`;
      act = () => {
        k.taken = true; k.mesh.visible = false; audio.pickup();
        if (k.kind === 'soma') { player.somaMax++; player.soma++; hud.hint('Kamandalu of Tirtha — one more mouthful of holy water.', 5); }
        else { player.maxStam += 15; player.stam = player.maxStam; hud.hint('Tulasi Bead — breath runs deeper. Stamina increased.', 5); }
      };
    }
  }
  hud.prompt(prompt);
  if (act && input.pressed.has('interact')) act();
  if (act2 && input.pressed.has('offer')) act2();

  // ---- presentation ----
  level.update(dt, p, camera);
  cam.update(raw, world);
  fx.low = player.dead ? 0 : sat(1 - player.hp / (player.maxHp * 0.32));
  fx.fade = damp(fx.fade, world.fadeT, world.fadeT > fx.fade ? 3.5 : 2.2, raw);
  fx.desat = damp(fx.desat, world.desatT, 2, raw);
  fx.update(dt, raw, p);
  // arena reacts to the fight
  const hot = world.bossState === 2 ? 1 : world.bossState === 1 ? 0.45 : 0;
  if (level.water) level.water.material.uniforms.uFire.value = damp(level.water.material.uniforms.uFire.value, hot, 1.5, raw); // a level may have no mirror water, mandala or veil
  if (level.arenaDecal) level.arenaDecal.material.opacity = damp(level.arenaDecal.material.opacity, 0.06 + hot * 0.34, 1.5, raw);
  if (level.veil) level.veil.material.uniforms.uA.value = damp(level.veil.material.uniforms.uA.value, world.bossDead ? 0 : level.gate.on ? 1 : 0.6, 2, raw);

  hud.bars(player); hud.update(raw);
  if (world.lock) { _v.copy(world.lock.rig.chestPos).project(camera); hud.lock((_v.x * 0.5 + 0.5) * innerWidth, (-_v.y * 0.5 + 0.5) * innerHeight, _v.z < 1); } else hud.lock(0, 0, false);
  let fn = 0; for (const f of level.fires) if (f.on && !f.noParticles) fn = Math.max(fn, sat(1 - f.pos.distanceTo(p) / 10) * (f.emberOnly ? 0.3 : 1));
  audio.update(raw, { zone: level.ambience(zn), fireNear: fn, boss: world.bossState > 0 && boss.state !== 'rise' ? world.bossState : 0, dead: player.dead });
}
world.tick = tick;
world.step = (dt, n = 1) => { for (let i = 0; i < n; i++) tick(dt); };

let last = performance.now();
const gov = { acc: 0, n: 0, ok: 0, wait: 8 };
world.gov = gov;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.05, (now - last) / 1000); last = now;
  if (!world.manual) { if (world.pre) world.pre(raw); tick(raw); }
  if (!world.noRender) fx.render();
  // resolution governor: shed pixels if we fall under ~50 fps, creep back when it has been smooth for a while
  if (!world.manual && document.visibilityState === 'visible' && raw < 0.05) {
    gov.acc += raw; gov.n++;
    if (gov.n >= 50) {
      const avg = gov.acc / gov.n; gov.acc = 0; gov.n = 0;
      if (avg > 0.0205 && prScale > 0.55) { prScale = Math.max(0.55, prScale * 0.87); gov.ok = 0; gov.wait = Math.min(90, gov.wait * 1.7); resize(); }
      else if (avg < 0.018 && prScale < 1) { gov.ok += avg * 50; if (gov.ok > gov.wait) { prScale = Math.min(1, prScale * 1.1); gov.ok = 0; resize(); } }
    }
  }
  world.frames = (world.frames || 0) + 1; world.lastRaw = raw;
}
function resize() {
  renderer.setPixelRatio(PR()); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  fx.resize(innerWidth, innerHeight, PR());
  if (!level.water) return;
  const rt = level.water.getRenderTarget(), rw = Math.min(1920, Math.max(640, Math.round(innerWidth * PR() * 0.5))); rt.setSize(rw, Math.max(360, Math.round(rw * innerHeight / Math.max(1, innerWidth))));
}
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { last = performance.now(); });
requestAnimationFrame(frame);

// test hooks: ?skip jumps past the title; tp() places the player; shot() steps and renders one frame
world.tp = (x, z, yaw = N, camYaw = yaw, pitch = 0.24) => { player.pos.set(x, level.height(x, z), z); player.yaw = yaw; player.vel.set(0, 0, 0); cam.snap(player); cam.yaw = camYaw; cam.pitch = pitch; };
world.shot = (n = 20) => { world.step(1 / 60, n); fx.render(); return [player.pos.x.toFixed(1), player.pos.y.toFixed(1), player.pos.z.toFixed(1)].join(','); };
if (params.has('skip') || params.has('bot')) audio.muted = true; // test modes stay silent
if (params.has('skip')) { world.manual = true; startGame(); world.step(1 / 60, 240); }
else if (params.has('go')) { hud.title.classList.add('hidden'); startGame(); } // arriving from the start menu or the level before
if (params.has('bot')) import('./bot.js').then((m) => m.install(world));
if (params.has('demo')) import('./bot.js').then((m) => { m.install(world); world.runDemo({ skill: params.get('demo') }); }); // ?demo or ?demo=novice|average|good: watch the bot play
if (params.has('export')) import('./export.js').then((m) => m.install(world)); // ?skip&export: data for the Unreal port
