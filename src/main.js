import '@fontsource/rozha-one';
import '@fontsource/noto-serif-kannada/800.css';
import '@fontsource/eczar/400.css';
import '@fontsource/eczar/600.css';
import * as THREE from 'three';
import { Input, GLYPH } from './input.js';
import { GameAudio } from './audio.js';
import { FX } from './fx.js';
import { LEVELS, hardSight, hardWeight, loadLevel } from './levels.js';
import { Player } from './player.js';
import { makeAshMarker } from './rig.js';
import { Enemy, BOSSES, KLASS, Projectiles } from './enemies.js';
import { CameraRig } from './camera.js';
import { HUD } from './hud.js';
import { yawOf, angDiff, sat, damp, visualRandom } from './util.js';
import { N, BIG, fillGlyphs } from './data.js';
import { Menu } from './menu.js';
import { BEACON, COLLECTOR, countVisit } from './collector.js';


const params = new URLSearchParams(location.search);
// ?seed=N (or world.seed(n) later): Math.random repeats run for run, so a bot run or a scripted fight replays exactly.
function seedRandom(n) { // mulberry32
  let a = (+n || 0) >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
if (params.has('seed')) seedRandom(params.get('seed'));
// What the browser remembers between levels: the furthest level reached (the game opens there next time), and, while
// you walk on from a cleared level, the offerings you made beyond what the next level's table gives anyway.
const TESTING = params.has('skip') || params.has('bot') || params.has('demo'); // test runs neither read nor write it
const SIM_ONLY = params.has('skip') && params.has('bot') && params.has('sim'); // batch bot runs step the game themselves
const KEEP = { get(k) { try { return JSON.parse(localStorage.getItem('bhasma.' + k)); } catch { return null; } }, set(k, v) { if (TESTING) return; try { localStorage.setItem('bhasma.' + k, JSON.stringify(v)); } catch { /* a private window */ } } };
const OFFER = { hp: 12, stam: 5, dmg: 0.05 }; // what one offering at a fire gives
// The settings menu's choices, kept like progress (test runs use the defaults). vol and cam run 0 to 10.
const SET = { vol: 10, cam: 5, invert: false, rumble: true, gfx: 'high', share: true, hard: false, ...(TESTING ? {} : KEEP.get('settings')) }; // share: the published game may send its gameplay log (record.js) and count the visit
// Counted before the renderer exists: a browser that cannot draw the game still came. A test run reads no settings,
// so it cannot know the player said no.
if (SET.share && !TESTING) countVisit();
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.12, 900);
const GFX = SET.gfx; // what this page was built with: a change waits for the next level load
let prScale = 1; // lowered by the governor below when frames run long
const PR = () => Math.min(devicePixelRatio || 1, +(params.get('pr') || 1.5)) * prScale;
renderer.setPixelRatio(PR()); renderer.setSize(innerWidth, innerHeight, false);

const LOW = params.has('q') ? params.get('q') === 'low' : GFX === 'low'; // ?q=low turns the heavy passes off for weak GPUs
const fx = new FX(scene, renderer, camera, LOW ? { ao: false, vol: false, fireShadow: false } : {});
{ const draw = fx.render.bind(fx); fx.render = () => visualRandom(draw); }
const hud = new HUD();
const input = new Input(canvas);
const audio = new GameAudio();
function applySettings() {
  audio.setVolume(SET.vol / 10);
  const k = SET.cam / 5; input.sens.mouse = 0.0024 * k; input.sens.padYaw = 2.9 * k; input.sens.padPitch = 1.7 * k;
  input.invertY = SET.invert; input.noRumble = !SET.rumble;
}
applySettings();
const LV = await loadLevel(params.get('level') ?? (TESTING ? null : KEEP.get('reached'))); // ?level=2 loads the second level; the start menu does the same
const SPAWNS = LV.spawns, HINTS = LV.hints.map((h) => ({ ...h })), AREAS = LV.areas, START = LV.start;
document.title = 'Bhasma — ' + LV.name;
const level = new LV.Level(scene, fx, renderer, LOW ? { grass: 0.4, shadow: 2048 } : {});
const cam = new CameraRig(camera);
let manualLockAt = -Infinity;
let pendingTejas = 0;

const world = {
  scene, level, fx, hud, input, audio, cam, camera, renderer, LV, tier: LV.tier || { hp: 1, dmg: 1 },
  enemies: [], tokens: new Set(), lock: null, time: 0, real: 0, slow: 1, stopT: 0,
  state: 'title', timers: [], fadeT: 0, desatT: 0, checkpoint: null, bossDead: false, bossState: 0, simOnly: SIM_ONLY,
  stats: { deaths: 0, kills: 0, t: 0, offerings: 0 }, stain: null, seenArea: [false, false, false], manual: false, noRender: false,
  hitstop(d) { this.stopT = Math.max(this.stopT, d); },
  shake(a) { fx.shake(a); },
  after(t, fn) { this.timers.push({ t, fn }); },
  guardAutoLock(apply) {
    const requestedAt = this.real;
    return () => { if (!player.dead && manualLockAt < requestedAt) apply(); };
  },
  onEnemyHit(e) { if (e.def.boss) hud.bossHp(e.barFrac ? e.barFrac() : e.hp / e.def.hp); },
  // ---- for level packs (BUILDING-LEVELS.md) ----
  onTick: [], // plug-ins (people.js) that want a turn each tick: fn(dt)
  settings: SET, // for the plug-ins (record.js reads share)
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
    const amt = Math.round(e.def.tejas * (e.def.boss ? 1 : this.tier.tejas || 1));
    pendingTejas += amt;
    this.after(1.0, () => {
      pendingTejas -= amt;
      if (!player.dead) player.tejas += amt;
      else if (amt > 0) {
        this.stain ??= { pos: player.pos.clone(), amount: 0 };
        this.stain.amount += amt;
      }
    });
    this.emit('enemyDeath', e);
    if (this.lock === e) {
      this.lock = null;
      this.after(0.25, this.guardAutoLock(() => { if (!this.lock) this.lock = pickLock(0, 9); }));
    }
    if (e.def.boss && !this.bossDead) bossSlain();
  },
  onPlayerDeath() { playerDied(); this.emit('playerDeath'); },
  onBossPhase() { this.bossState = 2; if (LV.phase2) this.cue(LV.phase2, 3.5); this.emit('bossPhase'); },
  // A line that says what a foe is doing or what to do about it, at its moment. Only the first level shows it in
  // play; in every level it joins the Hints page (text may carry {dodge}-style glyphs).
  cues: [],
  cue(text, dur = 4) { if (!this.cues.includes(text)) this.cues.push(text); if (LV.id === 1) hud.hint((glyphs) => fillGlyphs(text, glyphs), dur); },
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
// Hard is for a second time through: a blow that lands takes more (by how much depends on the level: levels.js,
// hardWeight), the kamandalu holds one mouthful less, and a foe looking your way sees you from further (enemies.js,
// SIGHT; levels.js, hardSight, says on which levels and which foes). The foes are otherwise the same, and a blow the shield takes costs what it always did. The start menu sets it; ?hard forces it for one page (the bot, a check) and ?hard=1.4 tries another
// weight of blow.
const HARD_DMG = +params.get('hard') > 1 ? Math.min(+params.get('hard'), 5) : hardWeight(LV.id);
const SOMA0 = player.soma; // what the level starts you with, which is not always a full kamandalu (Banashankari)
function setHard(on) {
  if (!!on === !!world.hard) return;
  world.hard = !!on; world.hurtMul = on ? HARD_DMG : 1;
  player.somaMax += on ? -1 : 1; player.soma = Math.min(SOMA0, player.somaMax);
}
world.setHard = setHard; world.hardSight = hardSight(LV.id); // 'all', 'lone' or 'none': which of this level's foes see further on Hard
setHard(params.has('hard') || SET.hard);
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
input.menu = true; // the start menu is up

function startGame() {
  if (world.state !== 'title') return;
  audio.init(); input.wantLock = true; input.menu = false;
  world.state = 'play'; hud.title.classList.add('out'); hud.show(true); setTimeout(() => hud.title.classList.add('hidden'), 1600);
  fx.fade = 1; world.fadeT = 0;
  cam.mode = 'play'; cam.snap(player); cam.yaw = N; cam.pitch = 0.3;
  player.startScripted('wake', () => {
    hud.area(AREAS[0]); world.seenArea[0] = true;
    const { x, z } = player.pos;
    const remindMove = () => {
      if (world.state !== 'play' || player.dead || Math.hypot(player.pos.x - x, player.pos.z - z) >= 0.5) return;
      const remaining = hud.hintRemaining;
      // Give the current hint its full CSS fade-out before replacing its text.
      if (remaining) world.after(remaining + 0.6, remindMove);
      else hud.hint((glyphs) => `${glyphs.move} Move &nbsp;·&nbsp; ${glyphs.look} Look`, 7);
    };
    if (LV.id === 1) world.after(4.5, remindMove); // past the first level nothing is explained in play
  }, 0);
  player.t = 0.6;
}
const G = () => GLYPH[input.device];
// ---- levels: another level is another page load (?level=N&go skips the start menu). replace(), not a new history
// entry: a tab that has only ever held the game is one the game is allowed to close (Quit to desktop) ----
const NEXT = LEVELS[LEVELS.indexOf(LV) + 1] || null;
function leave(q) { q.delete('hard'); world.state = 'leaving'; fx.fade = 1; world.fadeT = 1; location.replace('?' + q); } // ?hard is for the page it was given to: the next one goes by the start menu's choice
function gotoLevel(L) { const q = new URLSearchParams(location.search); q.set('level', L.id); q.set('go', '1'); leave(q); }
function toTitle() { const q = new URLSearchParams(location.search); q.delete('level'); q.delete('go'); leave(q); } // opens on the furthest level reached
function enterLevel(L) {
  if (L !== LV || (SET.gfx !== GFX && !params.has('q'))) return gotoLevel(L);
  startGame();
  input.lockMouse(); // Begin or Continue provides the browser gesture that a page load cannot
}
function quitGame() {
  world.state = 'leaving'; world.noRender = true; if (audio.ctx) audio.ctx.suspend();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  window.close(); // browsers allow it for a tab that has held only this page; otherwise the farewell screen asks
  setTimeout(() => {
    for (const el of [hud.title, hud.pauseEl, hud.endEl]) el.classList.add('hidden');
    hud.show(false); document.getElementById('bye').classList.remove('hidden'); world.state = 'bye'; byeMenu.root(byeRoot);
  }, 300);
}

// ---------------- menus: start, pause, end ----------------
const $ = (id) => document.getElementById(id);
const menuSound = () => { audio.init(); audio.ui(); };
const titleMenu = new Menu($('tmenu'), hud.title, menuSound), pauseMenu = new Menu($('pmenu'), hud.pauseEl, menuSound);
const endMenu = new Menu($('emenu'), hud.endEl, menuSound), byeMenu = new Menu($('bmenu'), null, menuSound);
const MENUS = [titleMenu, pauseMenu, endMenu, byeMenu];
const ACTS = { 1: 'Act one · The coast', 2: 'Act two · Mahiṣa', 3: 'Act three · The twin kings' };
const backItem = (m) => ({ label: 'Back', act: () => m.back() });
const confirmScreen = (m, title, text, yes, act) => ({ title, body: () => `<p class="lore">${text}</p>`, items: () => [{ label: yes, act }, { label: 'Stay', act: () => m.back() }], start: 1 });
function levelsScreen(m, pick) {
  const items = () => LEVELS.flatMap((L, i) => [
    ...(!i || (L.act || 1) !== (LEVELS[i - 1].act || 1) ? [{ head: true, label: ACTS[L.act || 1] }] : []),
    { label: `<i class="num">${L.num}</i>${L.name}`, L, act: () => pick(L) },
  ]).concat([backItem(m)]);
  return {
    title: 'Choose a level', cls: 'levels', items, start: items().findIndex((it) => it.L === LV),
    detail: (it) => it && it.L ? `<div class="kn">${it.L.kn}</div><h3>${it.L.name}</h3><p class="lore">${it.L.lore.split('<br>').pop()}</p>${it.L === LV && world.state !== 'title' ? '<div class="here">◆ You are here</div>' : ''}` : '',
  };
}
let fsFail = false;
function toggleFull() {
  const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (p && p.catch) p.catch(() => { fsFail = true; for (const m of MENUS) if (m.top) m.render(); }); // a controller button is not a gesture the browser accepts
}
document.addEventListener('fullscreenchange', () => { fsFail = false; for (const m of MENUS) if (m.top) m.render(); });
function settingsScreen(m) {
  const set = (k, v) => { SET[k] = v; applySettings(); KEEP.set('settings', SET); };
  const meter = (v) => `<span class="meter"><span style="width:${v * 10}%"></span></span>`;
  return {
    title: 'Settings', cls: 'settings', items: () => [
      { label: 'Volume', value: () => meter(SET.vol), step: (d) => set('vol', Math.max(0, Math.min(10, SET.vol + d))) },
      { label: 'Camera speed', value: () => meter(SET.cam), step: (d) => set('cam', Math.max(1, Math.min(10, SET.cam + d))) },
      { label: 'Invert camera', value: () => SET.invert ? 'On' : 'Off', step: () => set('invert', !SET.invert) },
      { label: 'Controller rumble', value: () => SET.rumble ? 'On' : 'Off', step: () => set('rumble', !SET.rumble) },
      { label: 'Graphics', sub: SET.gfx !== GFX && !params.has('q') ? 'when a level next loads' : '', value: () => SET.gfx === 'low' ? 'Low' : 'High', step: () => set('gfx', SET.gfx === 'low' ? 'high' : 'low') },
      { label: 'Share how you play', hidden: !COLLECTOR && !BEACON, sub: 'no name, no voice', value: () => SET.share ? 'On' : 'Off', step: () => set('share', !SET.share) },
      { label: 'Full screen', hidden: !document.fullscreenEnabled, sub: fsFail ? 'press F11, or choose this with a key or a click' : '', value: () => document.fullscreenElement ? 'On' : 'Off', step: toggleFull },
      backItem(m),
    ],
  };
}
const controlsScreen = (m) => ({ title: 'Controls', cls: 'controls', body: () => hud.ctlHtml, items: () => [backItem(m)] });
// The level's hints are not shown in play. This page has them, one at a time, up to the furthest one the player has
// reached in the level (kept like progress; a side trip's hint that was walked past is among them), then the cues
// the level has given so far (world.cue), opening on the latest. HINTS runs in the order the way passes them.
let hintsSeen = Math.max(1, Math.min(HINTS.length, TESTING ? 0 : ((KEEP.get('hints') || {})[LV.id]) | 0));
const hintsNow = () => HINTS.slice(0, hintsSeen).map((h) => h.t).concat(world.cues);
const hintsScreen = (m) => {
  let i = hintsNow().length - 1;
  return { title: 'Hints', body: () => `<p class="lore">${fillGlyphs(hintsNow()[i], hud.glyphs)}</p>`, items: () => [
    { label: 'Hint', hidden: hintsNow().length < 2, value: () => `${i + 1} / ${hintsNow().length}`, step: (d) => { const n = hintsNow().length; i = (i + d + n) % n; } },
    backItem(m),
  ] };
};
const REPO = 'github.com/abhishekraok/bhasma';
// the count stops with the next page load: Cloudflare's script, once loaded, reports once more as the page closes
const SHARES = COLLECTOR && BEACON ? 'Visits are counted and play is logged, without your name.<br>Settings turns both off, the count from your next visit.'
  : COLLECTOR ? 'Play is logged without your name. Settings turns it off.' : BEACON ? 'Visits are counted, without your name. Settings turns it off from your next visit.' : '';
const aboutScreen = (m) => ({ title: 'About', body: () => '<p class="lore">Free and open source.<br>© 2026 Abhishek Rao</p>' + (SHARES ? `<p class="mnote">${SHARES}</p>` : ''), items: () => [
  { label: 'Source', sub: REPO, act: () => window.open('https://' + REPO, '_blank', 'noopener') }, // a controller press cannot open a tab: the address is there to read
  backItem(m),
] });
const notesOn = () => { const f = world.feedback; return !!(f && !f.off && f.notes && f.notes.length); };
const notesScreen = (m) => ({ title: 'Your notes', body: () => `<div class="notes">${$('notes').innerHTML}</div>`, items: () => [backItem(m)] });

$('tsub').textContent = LV.name; $('psub').textContent = `${LV.num} · ${LV.name}`;
titleMenu.root({ items: () => [
  { label: LV.id > 1 ? 'Continue' : 'Begin', act: () => enterLevel(LV) },
  { label: 'Choose a level', act: () => titleMenu.open(levelsScreen(titleMenu, enterLevel)) },
  { label: 'Difficulty', sub: world.hard ? 'harder blows, sharper eyes, one mouthful less' : '', value: () => world.hard ? 'Hard' : 'Normal', step: () => { if (world.state !== 'title') return; setHard(!world.hard); SET.hard = world.hard; KEEP.set('settings', SET); } }, // not once play has begun: the menu still takes a click while it fades
  { label: 'Settings', act: () => titleMenu.open(settingsScreen(titleMenu)) },
  { label: 'Controls', act: () => titleMenu.open(controlsScreen(titleMenu)) },
  { label: 'Hints', hidden: !hintsNow().length, act: () => titleMenu.open(hintsScreen(titleMenu)) },
  { label: 'About', act: () => titleMenu.open(aboutScreen(titleMenu)) },
  { label: 'Quit to desktop', act: quitGame },
] });
const lost = () => world.bossDead ? 'Your tejas and extra offerings stay behind.' : 'Your progress in this level will be lost.';
// Pause can take you onward as soon as the boss falls, even while the tejas motes are still in flight.
const canGoOn = () => NEXT && world.bossDead;
const goOn = {
  label: 'Go on', sub: NEXT ? `${NEXT.num} · ${NEXT.name}` : '', hidden: !NEXT,
  act: () => {
    // On death, in-flight rewards go to the stain.
    const tejas = player.tejas + (player.dead ? 0 : pendingTejas);
    KEEP.set('carry', { to: NEXT.id, level: player.level, tejas });
    gotoLevel(NEXT);
  },
};
const confirmNext = () => pauseMenu.open(confirmScreen(pauseMenu, 'Go on?', `Take your tejas and offerings to ${NEXT.name}?`, 'Go on', goOn.act));
const pauseRoot = { onBack: resume, items: () => [
  { label: 'Resume', act: resume },
  { ...goOn, hidden: !canGoOn(), act: confirmNext },
  { label: 'Settings', act: () => pauseMenu.open(settingsScreen(pauseMenu)) },
  { label: 'Controls', act: () => pauseMenu.open(controlsScreen(pauseMenu)) },
  { label: 'Hints', hidden: !hintsNow().length, act: () => pauseMenu.open(hintsScreen(pauseMenu)) },
  { label: 'Your notes', hidden: !notesOn(), act: () => pauseMenu.open(notesScreen(pauseMenu)) },
  { label: 'Choose a level', act: () => pauseMenu.open(levelsScreen(pauseMenu, (L) => {
    if (L === NEXT && canGoOn()) return confirmNext();
    pauseMenu.open(L === LV
      ? confirmScreen(pauseMenu, 'Start over?', 'The level starts again from the beginning.', 'Start over', () => gotoLevel(L))
      : confirmScreen(pauseMenu, 'Leave this level?', `You go to ${L.name}. ${lost()}`, 'Leave', () => gotoLevel(L)));
  })) },
  { label: 'Quit level', act: () => pauseMenu.open(confirmScreen(pauseMenu, 'Quit level?', `You go back to the start menu. ${lost()}`, 'Quit level', toTitle)) },
  { label: 'Quit to desktop', act: () => pauseMenu.open(confirmScreen(pauseMenu, 'Quit to desktop?', lost(), 'Quit', quitGame)) },
] };
// How the level felt, asked on its end screen and written into the play log (`npm run runs` shows it): the label the
// log's measures of difficulty get fitted to. ◀ ▶ set it; nothing is saved until one is pressed.
const FUN = ['not rated', 'dull', 'so-so', 'fine', 'good', 'great'];
let fun = 0, endAt = 0;
const endRoot = { items: () => [
  { label: 'How fun was that?', value: () => fun ? `${'★'.repeat(fun)}<span style="opacity:.25">${'★'.repeat(5 - fun)}</span> ${FUN[fun]}` : FUN[0], act: () => endMenu.move(1),
    step: (d) => { if (performance.now() - endAt < 800) return; fun = fun ? (fun - 1 + d + 5) % 5 + 1 : d > 0 ? 1 : 5; if (world.recorder) world.recorder.ev('rate', { fun }); } }, // (a stick still held from the fight must not rate it)
  goOn,
  { label: 'Keep wandering', act: () => { hud.endEl.classList.add('hidden'); world.state = 'play'; input.menu = false; input.lockMouse(); } },
  { label: 'Start menu', act: toTitle },
] };
const byeRoot = { items: () => [{ label: 'Back to the start menu', act: toTitle }] };
function openPause() {
  world.state = 'pause'; input.menu = true; hud.pauseEl.classList.remove('hidden'); pauseMenu.root(pauseRoot); audio.ui(); audio.holdVoice(true); // a spoken line waits with its card
  if (document.pointerLockElement) document.exitPointerLock();
}
function resume() {
  world.state = 'play'; input.menu = false; hud.pauseEl.classList.add('hidden'); audio.ui(); audio.holdVoice(false);
  input.lockMouse();
}

function pickLock(sw = 0, maxD = 20) {
  const p = player.pos, eye = p.clone(); eye.y += 1.5;
  const anchor = sw ? world.lock?.pos : null;
  const yaw = anchor ? yawOf(anchor.x - p.x, anchor.z - p.z) : cam.yaw;
  let best = null, bs = Infinity;
  for (const e of world.enemies) {
    if ((sw && e === world.lock) || e.dead || e.gone || !e.active || (e.def.boss && !e.awake)) continue;
    const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz);
    if (d > maxD || Math.abs(e.pos.y - p.y) > 5) continue;
    const a = angDiff(yaw, yawOf(dx, dz));
    if (sw ? a * sw >= -0.02 : Math.abs(a) > 1.2 && d > 3) continue;
    const sc = sw ? Math.abs(a) + d * 0.02 : Math.abs(a) * 8 + d;
    if (sc < bs && level.sightClear(eye, e.rig.chestPos)) { bs = sc; best = e; }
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
    hud.big(BIG.kindled, 'small', 3.6);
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
let ashMarker;
function playerDied() {
  world.stats.deaths++; world.slow = 0.4; world.lock = null;
  audio.deathToll(); world.desatT = 0.9;
  world.after(1.0, () => hud.big(BIG.death, 'death', 3.6));
  ashMarker?.removeFromParent();
  world.stain = player.tejas > 0 ? { pos: player.pos.clone(), amount: player.tejas } : null;
  player.tejas = 0;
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
  const stain = world.stain;
  if (stain) {
    ashMarker ??= visualRandom(makeAshMarker);
    ashMarker.position.copy(stain.pos);
    ashMarker.position.y = level.height(stain.pos.x, stain.pos.z);
    ashMarker.rotation.y = yawOf(player.pos.x - stain.pos.x, player.pos.z - stain.pos.z);
    const ground = level.groundGroup?.(stain.pos) ?? scene;
    ground.add(ashMarker);
    const zone = level.zone(stain.pos.z);
    const place = AREAS[zone] || LV.zones?.[zone] || LV.name;
    hud.hint(`<span class="place">${place}</span>Return to the glowing sword for ${stain.amount} tejas.`, 7);
  }
}
function bossSlain() {
  world.bossDead = true; world.bossState = 0; world.slow = 0.25; world.lock = null;
  KEEP.set('reached', Math.max(KEEP.get('reached') || 1, NEXT ? NEXT.id : LV.id));
  hud.boss(false); level.gate.on = false;
  world.emit('bossSlain');
  world.after(1.3, () => { world.slow = 1; });
  world.after(2.6, () => { audio.conch(); hud.big(LV.slain, 'win', 6.5); });
  world.after(11, () => {
    const t = Math.round(world.stats.t), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
    hud.end([['time', `${mm}:${ss}`], ['deaths', world.stats.deaths], ['foes unmade', world.stats.kills], ['offerings', world.stats.offerings]], LV.end);
    world.state = 'end'; input.menu = true; endAt = performance.now(); endMenu.root(endRoot);
    if (document.pointerLockElement) document.exitPointerLock();
  });
}

// ---------------- frame ----------------
const _v = new THREE.Vector3();
const COMBAT_STATES = new Set(['attack', 'parry', 'riposte', 'blockhit', 'stagger', 'gbreak', 'kd']);
function tick(raw) {
  input.poll(raw);
  world.real += raw;
  if (hud.controls(input.device)) for (const m of MENUS) if (m.top && (m.top.cls === 'controls' || m.top.title === 'Hints')) m.render(); // the controls and hints pages follow the device in hand
  if (input.padConnected !== world._pad) { world._pad = input.padConnected; hud.pad(input.padConnected ? input.padName : ''); }
  const lockLost = input.lockLost; input.lockLost = false;
  if (world.state === 'title') {
    titleMenu.update(input.nav);
    if (world.state === 'title') { player.t = 0; player._animate(raw); level.update(raw, cam.orbitFocus, camera); cam.update(raw, world); fx.fade = damp(fx.fade, 0, 2, raw); fx.update(raw, raw, cam.orbitFocus); }
    return;
  }
  if (world.state === 'bye') { byeMenu.update(input.nav); return; }
  if (world.state === 'pause') { if (input.nav.size) pauseMenu.update(input.nav); else if (input.pressed.has('pause')) resume(); return; } // Esc is back; Menu or P resumes from anywhere
  if (world.state === 'end') { // the world goes on behind the end screen, but the sticks and buttons are the menu's
    endMenu.update(input.nav);
    input.pressed.clear(); input.move.x = input.move.y = 0; input.lookDX = input.lookDY = 0; input.sprint = input.block = false;
  }
  if (world.state === 'play' && (input.pressed.has('pause') || lockLost)) { openPause(); return; } // losing the mouse (Esc in the browser, alt-tab) pauses too
  if (world.state === 'leaving') return;

  let dt = raw * world.slow;
  if (world.stopT > 0) { world.stopT -= raw; dt *= 0.04; }
  world.time += dt; if (!player.dead && !world.bossDead) world.stats.t += raw;
  // Resolve manual intent before due handoffs. A failed acquire can still use an automatic lock.
  const priorLock = world.lock;
  const toggleLock = input.pressed.has('lock');
  const chosenLock = toggleLock && !priorLock && !player.dead ? pickLock() : null;
  const switchTarget = priorLock && (input.pressed.has('targetLeft') || input.pressed.has('targetRight'));
  if (!player.dead && ((toggleLock && priorLock) || chosenLock || switchTarget)) manualLockAt = world.real;
  for (let i = world.timers.length - 1; i >= 0; i--) { const t = world.timers[i]; t.t -= raw; if (t.t <= 0) { world.timers.splice(i, 1); t.fn(); } }

  // lock-on
  if (toggleLock && !player.dead) {
    if (priorLock) world.lock = null;
    else if (chosenLock) { world.lock = chosenLock; audio.ui(); }
    else if (!world.lock) { cam.yaw = player.yaw; cam.pitch = 0.24; }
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
    if (zn < 3 && !world.seenArea[zn] && world.state === 'play' && player.state !== 'wake') { world.seenArea[zn] = hud.area(AREAS[zn]); }
    for (let i = hintsSeen; i < HINTS.length; i++) { const h = HINTS[i]; if (Math.hypot(p.x - h.x, p.z - h.z) < h.r) { hintsSeen = i + 1; KEEP.set('hints', { ...KEEP.get('hints'), [LV.id]: hintsSeen }); } } // nothing is shown: the Hints page has them
    if (!world.bossDead && !boss.awake && LV.trigger(p)) {
      level.gate.on = true; boss.wake(); level.setArenaFires(true); world.bossState = 1;
      hud.boss(true, boss.def.name); hud.bossHp(1);
      world.after(1.6, world.guardAutoLock(() => { if (boss.awake && !boss.dead) world.lock = boss; }));
      world.emit('bossWake');
    }
    if (world.stain) {
      const st = world.stain;
      const pos = ashMarker.getWorldPosition(_v);
      if (Math.random() < dt * 20) fx.add.spawn({ x: pos.x + (Math.random() - 0.5) * 0.5, y: pos.y + 0.1, z: pos.z + (Math.random() - 0.5) * 0.5, vy: 0.8 + Math.random(), life: 1.2, s0: 0.12, s1: 0.03, r: 1.5, g: 1.1, b: 0.5 });
      if (Math.hypot(p.x - pos.x, p.z - pos.z) < 1.3 && Math.abs(p.y - pos.y) < 2) {
        player.tejas += st.amount; world.stain = null;
        ashMarker?.removeFromParent();
        visualRandom(() => fx.motes(pos, 20, p));
        audio.pickup(); hud.hint(`${st.amount} tejas reclaimed.`, 2.5);
      }
    }
  }
  // interactions
  let prompt = null, act = null, offering = '', canOffer = false;
  if (!player.dead && player.state === 'move' && world.state === 'play') {
    for (const s of level.shrines) {
      if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > 3.0 || Math.abs(p.y - s.pos.y) > 2) continue;
      if (!s.lit) { prompt = `${G().interact} Kindle the homa fire`; act = () => kindle(s); }
      else {
        prompt = `${G().interact} Rest by the homa fire`; act = () => rest(s);
        const cost = offerCost();
        canOffer = player.tejas >= cost;
        offering = canOffer ? `${G().offer} Offer ${cost} tejas` : `${cost - player.tejas} more tejas for an offering`;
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
  const talk = !player.dead && player.state === 'move' && world.state === 'play' && world.talk && world.talk(G()); // the people at a fire (people.js)
  if (talk) { prompt = talk.prompt; act = talk.act; }
  if (offering) prompt += `<span class="fire-offer">${offering}</span>`; // A talks or rests; an offer keeps its own button
  if (world.state === 'play' && player.canRiposte) prompt = `${prompt ?? ''}<span class="riposte">${G().light} Riposte</span>`;
  hud.prompt(prompt);
  if (act && input.pressed.has('interact')) act();
  if (canOffer && input.pressed.has('offer')) offer();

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

  // Move an arrival title out of the fight once, including if the first attack comes during its fade.
  if (world.state === 'play' && !player.dead && hud.areaCentered
    && (world.lock || COMBAT_STATES.has(player.state)
      || world.enemies.some((e) => !e.dead && e.state === 'attack' && e.pos.distanceToSquared(p) < 81))) hud.compactArea();
  hud.bars(player); hud.update(raw);
  if (world.lock) {
    camera.updateMatrixWorld(); // the HUD projects before the renderer picks up this frame's camera turn
    _v.copy(world.lock.rig.chestPos).project(camera);
    hud.lock((_v.x * 0.5 + 0.5) * innerWidth, (-_v.y * 0.5 + 0.5) * innerHeight, _v.z >= -1 && _v.z <= 1);
  } else hud.lock(0, 0, false);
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
if (!SIM_ONLY) requestAnimationFrame(frame);

// test hooks: ?skip jumps past the title; tp() places the player; shot() steps and renders one frame; seed(n) see above
world.seed = seedRandom;
world.tp = (x, z, yaw = N, camYaw = yaw, pitch = 0.24) => { player.pos.set(x, level.height(x, z), z); player.yaw = yaw; player.vel.set(0, 0, 0); cam.snap(player); cam.yaw = camYaw; cam.pitch = pitch; };
world.shot = (n = 20) => { world.step(1 / 60, n); fx.render(); return [player.pos.x.toFixed(1), player.pos.y.toFixed(1), player.pos.z.toFixed(1)].join(','); };
if (params.has('skip') || params.has('bot')) audio.muted = true; // test modes stay silent
if (params.has('skip')) { world.manual = true; startGame(); world.step(1 / 60, 240); }
else if (params.has('go')) { hud.title.classList.add('hidden'); startGame(); } // arriving from the start menu or the level before
if (params.has('bot')) import('./bot.js').then((m) => m.install(world));
if (params.has('demo')) import('./bot.js').then((m) => { m.install(world); world.runDemo({ skill: params.get('demo') }); }); // ?demo or ?demo=novice|average|good: watch the bot play
