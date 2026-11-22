// Dev-only (loaded with ?level=N&skip&export): everything the Unreal port reads from the web game.
// `npm run export` (tools/export.mjs) opens this page once per level and saves the files to unreal/export/:
// combat.json, sweeps.json and text.json are shared; level.json, golden.json, parts.json and the meshes go
// into one folder per level (l1/, l2/).
// Coordinates stay three.js metres (+Y up, yaw 0 faces +Z); Unreal is (x, z, y) * 100.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOON_DIR } from './level.js';
import { ATTACKS, ROLL, BACK, WALK, RUN, SPRINT } from './player.js';
import { EDEF } from './enemies.js';
import { PC, EC, EB, GUARD, sample } from './anims.js';
import { Rig, BASE, KINDS, PKEYS, newPose } from './rig.js';
import { BIG } from './data.js';
import { LEVELS } from './levels.js';
import { rng, EASE } from './util.js';
import { GameAudio } from './audio.js';

const r4 = (x) => Math.round(x * 1e4) / 1e4, r6 = (x) => Math.round(x * 1e6) / 1e6;
const v3 = (p) => [r4(p.x), r4(p.y), r4(p.z)];
// Where a test on one number changes its answer between a and b. Thresholds are found this way so that they
// are not copied by hand.
const flip = (f, a, b) => { for (let i = 0; i < 48; i++) { const m = (a + b) / 2; if (f(m) === f(a)) a = m; else b = m; } return r4(a); };
const clipName = (c) => Object.keys(PC).find((k) => PC[k] === c);

// ---------------- level.json: the data half of the level, in collision order ----------------
function levelData(world) {
  const lv = world.level, LV = world.LV, lights = world.fx.sources, p = world.player;
  const zoneZ = []; // where level.zone() changes
  for (let z = 40; z > -260; z -= 0.5) if (lv.zone(z) !== lv.zone(z - 0.5)) zoneZ.push(flip((q) => lv.zone(q), z, z - 0.5));
  // a flat sheet of water: a disc (r) or a rectangle (w along x, d along z)
  const sheet = (m) => !m ? undefined : Object.assign({ pos: v3(m.position) }, m.geometry.parameters.radius != null ? { r: m.geometry.parameters.radius } : { w: m.geometry.parameters.width, d: m.geometry.parameters.height });
  // what the screen says when the boss reaches its second phase (main.js picks it per level)
  const was = world.bossState; world.onBossPhase(); const phase2 = world.hud.hintEl.innerHTML; world.bossState = was;
  return {
    id: LV.id, num: LV.num, kn: LV.kn, name: LV.name,
    arena: lv.arena, moonDir: [r6(MOON_DIR.x), r6(MOON_DIR.y), r6(MOON_DIR.z)],
    start: LV.start, orbit: LV.orbit, zoneZ,
    // the boss wakes when the player's z drops below this
    bossGateZ: flip((z) => !!LV.trigger({ x: 0, y: 0, z }), 0, -400), bossKind: LV.bossKind,
    // enemies other than the boss have their health and damage multiplied by these
    tier: world.tier,
    // what the player starts the level with
    arrive: { level: p.level, maxHp: p.maxHp, maxStam: p.maxStam, dmgMul: p.dmgMul, somaMax: p.somaMax },
    // walkable = union of these; a point is resolved against the first shape it is inside
    shapes: lv.shapes.map((s) => s.t === 'c' ? { t: 'c', x: s.x, z: s.z, r: s.r, pad: s.pad } : s.t === 'r' ? { t: 'r', x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1, pad: s.pad } : { t: 'p', pts: s.pts, w: s.w, pad: s.pad }),
    // obstacles, pushed out of in this order: circles, then boxes. dyn = only solid while the boss fight runs
    // (collision numbers are written unrounded: the golden check compares to 1e-5)
    circles: lv.circles.map((c) => ({ x: c.x, z: c.z, r: c.r, top: c.top })),
    boxes: lv.boxes.map((b) => Object.assign({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, top: b.top }, b.dyn ? { dyn: true } : {})),
    spawns: LV.spawns.map((s) => ({ kind: s.k === 'boss' ? LV.bossKind : s.k, x: s.x, z: s.z, yaw: s.yaw, idle: s.idle, aggroR: s.aggroR, group: s.group, leash: s.leash })),
    shrines: lv.shrines.map((s) => ({ id: s.id, name: s.name, pos: v3(s.pos), fire: lv.fires.indexOf(s.fire) })),
    pickups: lv.pickups.map((p) => ({ kind: p.kind, pos: v3(p.pos) })),
    fires: lv.fires.map((f) => ({ pos: v3(f.pos), size: f.s, on: f.on, smoke: f.smoke, rate: f.rate, emberOnly: !!f.emberOnly, noParticles: !!f.noParticles, arena: lv.arenaFires.includes(f), light: lights.indexOf(f.light) })),
    lights: lights.map((l) => ({ pos: v3(l.pos), color: '#' + new THREE.Color(l.color).getHexString(), intensity: l.intensity, dist: l.dist, on: !!l.on, cast: !!l.cast, prio: l.prio })),
    diyas: (lv.diyas || []).map((d) => ({ pos: v3(d.pos), lit: !!d.lit })),
    flags: (lv.flags || []).map((f) => ({ pos: v3(f.m.position), ry: r4(f.m.rotation.y), w: f.m.geometry.parameters.width, h: f.m.geometry.parameters.height, color: '#' + f.m.material.color.getHexString() })),
    water: sheet(lv.water), sea: sheet(lv.sea), far: sheet(lv.far), // far: flooded fields out to the sea (level 2)
    veil: { pos: v3(lv.veil.position), w: lv.veil.geometry.parameters.width, h: lv.veil.geometry.parameters.height },
    zoneLook: lv.zones.map((z) => ({ fog: '#' + z.fog.getHexString(), density: z.d, hemi: z.hemi, moon: z.moon, vol: z.vol })),
    // what the screen says in this level. {name} = input glyph; text is HTML
    text: {
      lore: LV.lore, areas: LV.areas, hints: LV.hints.map((h) => ({ x: h.x, z: h.z, r: h.r, t: h.t })),
      bossKn: LV.bossKn, slain: LV.slain, phase2, end: LV.end,
    },
  };
}

// ---------------- combat.json: the timing tables, with clips named instead of referenced ----------------
// Saved from the first level's page, where the player still has the starting numbers.
function combatData(world) {
  const p = world.player;
  const clipInfo = (set) => Object.fromEntries(Object.entries(set).map(([k, c]) => [k, c.keys ? { dur: c.dur, loop: c.loop, keyT: c.keys.map((q) => q.t) } : { pose: true }]));
  // colours and gear of each character kind, for a stand-in figure
  const hex = (c) => '#' + new THREE.Color(c).getHexString();
  const look = (k) => ({ skin: hex(KINDS[k].skin), cloth: hex(KINDS[k].cloth), steel: hex(KINDS[k].steel), gold: hex(KINDS[k].gold), eye: KINDS[k].eye == null ? null : hex(KINDS[k].eye), weapon: KINDS[k].weapon, shield: KINDS[k].shield });
  const enemies = {};
  for (const [kind, d] of Object.entries(EDEF)) {
    if (d.quad) continue; // four-legged kinds (boar.js) have their own rig; they are not exported yet
    const rig = new Rig(d.rig); // not every kind stands in every level; the height is the Enemy constructor's
    enemies[kind] = Object.assign({}, d, { height: r4(rig.height * 0.95), scale: rig.scale, look: look(d.rig) });
  }
  return {
    player: {
      radius: p.radius, height: p.height, maxHp: p.maxHp, maxStam: p.maxStam, somaMax: p.somaMax, look: look('player'),
      speeds: { walk: WALK, run: RUN, sprint: SPRINT }, roll: ROLL, backstep: BACK,
      // an attack whose clip is not one of the named player clips gets a track under its own name
      attacks: Object.fromEntries(Object.entries(ATTACKS).map(([k, A]) => [k, Object.assign({}, A, { clip: clipName(A.clip) || k })])),
    },
    enemies,
    clips: Object.assign({ player: clipInfo(PC) }, Object.fromEntries(Object.keys(EC).map((k) => [k, clipInfo(EC[k])]))),
  };
}

// ---------------- sweeps.json: where the weapon and hands are during every clip ----------------
// The character stands at the origin facing +Z. Hits in the game are these segments swept against a capsule, so a
// port that replays the tracks hits as the web game does, with or without animation.
// Each clip carries its own sample times `t`: a 60 Hz grid, every keyframe (where the speed changes abruptly), and
// further midpoints until a straight line between neighbours is within TRACK_TOL of the true pose. Fast swings get
// many samples and held poses few. Attack times do fall between game steps: hit-stop and the boss's 1.14x speed.
const POINTS = ['wBase', 'wTip', 'handR', 'handL', 'lTip', 'chestPos', 'headPos'];
const TRACK_TOL = 0.0005; // metres
function trackOf(rig, base, c) {
  const P = newPose(base);
  const at = (t) => { if (c.keys) sample(c, t, P); else Object.assign(P, c); rig.apply(P); return POINTS.map((k) => [rig[k].x, rig[k].y, rig[k].z]); };
  const S = new Map([[0, at(0)]]);
  if (c.keys) {
    for (let i = 1; i <= Math.round(c.dur * 60); i++) S.set(r6(i / 60), null);
    for (const k of c.keys) if (k.t > 0 && k.t < c.dur) S.set(r6(k.t), null);
    S.set(r6(c.dur), null);
    for (const t of S.keys()) S.set(t, at(t));
    const refine = (a, b, depth) => {
      const m = r6((a + b) / 2);
      if (depth > 7 || m <= a || m >= b) return;
      const pa = S.get(a), pb = S.get(b), pm = at(m);
      let e = 0; for (let k = 0; k < pm.length; k++) e = Math.max(e, Math.hypot(pm[k][0] - (pa[k][0] + pb[k][0]) / 2, pm[k][1] - (pa[k][1] + pb[k][1]) / 2, pm[k][2] - (pa[k][2] + pb[k][2]) / 2));
      if (e > TRACK_TOL) { S.set(m, pm); refine(a, m, depth + 1); refine(m, b, depth + 1); }
    };
    const grid = [...S.keys()].sort((a, b) => a - b);
    for (let i = 0; i + 1 < grid.length; i++) refine(grid[i], grid[i + 1], 0);
  }
  const t = [...S.keys()].sort((a, b) => a - b), out = Object.fromEntries(POINTS.map((k) => [k, []]));
  for (const time of t) S.get(time).forEach((p, k) => out[POINTS[k]].push(r4(p[0]), r4(p[1]), r4(p[2])));
  return Object.assign({ n: t.length, t }, out);
}
function sweepData() {
  const out = { tolerance: TRACK_TOL, points: POINTS, kinds: {} };
  for (const kind of Object.keys(KINDS)) {
    const rig = new Rig(kind), base = kind === 'player' ? BASE : EB[kind];
    const own = Object.fromEntries(Object.entries(ATTACKS).filter(([, A]) => !clipName(A.clip)).map(([k, A]) => [k, A.clip]));
    const set = Object.assign({ base }, kind === 'player' ? Object.assign({ GUARD }, PC, own) : EC[kind]);
    out.kinds[kind] = { scale: rig.scale, weaponLen: r4(rig.wLen * rig.scale), clips: Object.fromEntries(Object.entries(set).map(([k, c]) => [k, trackOf(rig, base, c)])) };
  }
  return out;
}

// Plays three attacks in the running game and measures how far the live rig strays from the exported track.
function selfTest(world, sweeps) {
  const p = world.player, res = {}, _v = new THREE.Vector3();
  const err = (rig, tr, t) => {
    let i0 = 0, i1 = tr.n - 1; // the two samples around t, as the port finds them
    while (i1 - i0 > 1) { const mid = (i0 + i1) >> 1; if (tr.t[mid] <= t) i0 = mid; else i1 = mid; }
    const u = i1 > i0 ? Math.min(1, Math.max(0, (t - tr.t[i0]) / (tr.t[i1] - tr.t[i0]))) : 0;
    let m = 0;
    for (const k of ['wBase', 'wTip', 'handL']) {
      _v.copy(rig[k]).sub(rig.root.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -rig.root.rotation.y);
      const a = tr[k], x = a[i0 * 3] + (a[i1 * 3] - a[i0 * 3]) * u, y = a[i0 * 3 + 1] + (a[i1 * 3 + 1] - a[i0 * 3 + 1]) * u, z = a[i0 * 3 + 2] + (a[i1 * 3 + 2] - a[i0 * 3 + 2]) * u;
      m = Math.max(m, Math.hypot(_v.x - x, _v.y - y, _v.z - z));
    }
    return m;
  };
  for (const [btn, name] of [['light', 'light1'], ['heavy', 'heavy']]) {
    world.tp(world.LV.start.x, world.LV.start.z); p.stam = p.maxStam; p.lastAtk = null; p.buf = null; p.setState('move', 0); world.step(1 / 60, 2);
    p.startAttack(btn, 0, 0);
    const tr = sweeps.kinds.player.clips[clipName(ATTACKS[name].clip) || name];
    let m = 0, n = 0;
    for (let i = 0; i < 200 && p.state === 'attack'; i++) { world.step(1 / 60, 1); if (p.state === 'attack' && p.fade >= 1) { m = Math.max(m, err(p.rig, tr, p.t)); n++; } }
    res['player_' + name] = { frames: n, maxErr: r6(m) };
  }
  // enemies: a plain attack, and the boss's sweep at its phase-two speed, whose times fall between samples
  const enemyTest = (e, A, ts, label) => {
    e.reset(); if (e.def.boss) e.awake = true;
    world.tp(e.pos.x + Math.sin(e.yaw) * 2.6, e.pos.z + Math.cos(e.yaw) * 2.6, e.yaw + Math.PI); p.invuln = 99; world.step(1 / 60, 2);
    e.aggro = true; e.startAttack(A, 2.6); e.ts = ts;
    let m = 0, n = 0;
    for (let i = 0; i < 300 && e.state === 'attack'; i++) { world.step(1 / 60, 1); if (e.state === 'attack' && e.fade >= 1) { m = Math.max(m, err(e.rig, sweeps.kinds[e.def.rig].clips[A.id], e.t)); n++; } }
    res[label] = { frames: n, maxErr: r6(m) };
    e.reset();
  };
  const first = world.enemies[0], spear = world.enemies.find((e) => e.kind === 'shula'), boss = world.boss;
  for (const e of spear ? [first, spear] : [first]) enemyTest(e, e.def.attacks[0], 1, e.kind + '_' + e.def.attacks[0].id);
  enemyTest(boss, boss.def.attacks[0], 1.14, `${boss.kind}_${boss.def.attacks[0].id}_at_1.14x`);
  p.invuln = 0;
  return res;
}

// ---------------- golden.json: the web's answers, for an exact check of the C++ port ----------------
// Inputs are rounded before evaluation, so the JSON holds exactly the numbers the functions were given.
function goldenData(world) {
  const lv = world.level, R = rng(20261119), q = (x) => Math.round(x * 1000) / 1000;
  const height = [], resolve = [], camOK = [], camRay = [];
  // the level runs toward -z: sample from a little behind the start to a little past the far rim of the arena
  const z1 = world.LV.start.z + 12, z0 = lv.arena.z - lv.arena.r - 8, g = lv.gate, gx = (g.x0 + g.x1) / 2, gz = (g.z0 + g.z1) / 2;
  const near = () => { for (;;) { const x = q(-30 + R() * 60), z = q(z0 + R() * (z1 - z0)), sd = lv.walkSd(x, z); if (sd > -3.5 && sd < 1.5) return [x, z]; } };
  for (let i = 0; i < 6000; i++) {
    const [x, z] = i < 2500 ? [q(-34 + R() * 68), q(z0 - 3 + R() * (z1 - z0 + 6))] : near();
    height.push([x, z, r6(lv.height(x, z)), r6(lv.terrain(x, z)), r6(lv.walkSd(x, z)), lv.zone(z)]);
  }
  const radii = [0.38, 0.4, 0.46, 0.66];
  const gateWas = g.on;
  for (let i = 0; i < 4000; i++) { // one point in eight lands on the boss gate, with the gate shut
    const [x, z] = i % 8 === 7 ? [q(gx - 3 + R() * 6), q(gz - 3 + R() * 6)] : near(), rad = radii[i % 4], gate = i % 8 >= 6;
    g.on = gate; const p = { x, z }; lv.resolve(p, rad);
    resolve.push([x, z, rad, gate ? 1 : 0, r6(p.x), r6(p.z)]);
  }
  g.on = gateWas;
  for (let i = 0; i < 2000; i++) { const [x, z] = near(), y = q(lv.height(x, z) - 0.5 + R() * 6); camOK.push([x, y, z, lv.camOK(x, y, z) ? 1 : 0, lv.arrowStop(x, y, z) ? 1 : 0]); }
  for (let i = 0; i < 600; i++) {
    let x, z; do { [x, z] = near(); } while (!lv.inside(x, z));
    const a = { x, y: q(lv.height(x, z) + 1.5), z }, yaw = R() * 6.2832, d = 2 + R() * 4.5;
    const b = { x: q(x + Math.sin(yaw) * d), y: q(a.y + R() * 2.5), z: q(z + Math.cos(yaw) * d) };
    camRay.push([a.x, a.y, a.z, b.x, b.y, b.z, r6(lv.camRay(a, b))]);
  }
  return {
    height: { cols: ['x', 'z', 'height', 'terrain', 'walkSd', 'zone'], rows: height },
    resolve: { cols: ['x', 'z', 'radius', 'gateOn', 'outX', 'outZ'], rows: resolve },
    camOK: { cols: ['x', 'y', 'z', 'ok', 'arrowStop'], rows: camOK },
    camRay: { cols: ['ax', 'ay', 'az', 'bx', 'by', 'bz', 'clearFraction'], rows: camRay },
  };
}

// ---------------- text.json: what every level shares; a level's own words are in its level.json ----------------
function textData() {
  const t = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
  return {
    fonts: { kannada: 'Noto Serif Kannada 800', display: 'Rozha One', body: 'Eczar 400/600' },
    big: BIG,
    title: { kn: t('#title .kn'), h1: t('#title h1') },
    pause: { kn: t('#pause .kn'), h2: t('#pause h2') },
    levels: LEVELS.filter((l) => !l.pack).map((l) => ({ id: l.id, num: l.num, kn: l.kn, name: l.name, lore: l.lore })), // the start menu's list
  };
}

// ---------------- grey-box meshes: the merged batches, cut by zone, flat-shaded as the game draws them ----------------
function meshParts(world) {
  const lv = world.level, parts = [];
  const add = (name, kind, zone, pos, col, uv) => {
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); g.computeBoundingBox();
    const b = g.boundingBox;
    parts.push({ name, kind, zone, triangles: pos.length / 9, min: v3(b.min), max: v3(b.max), geo: g });
  };
  const sources = Object.entries(lv.meshes).map(([kind, mesh]) => ({ kind, mesh }));
  world.scene.traverse((o) => { if (o.isMesh && o.material === lv.mats.ground) sources.push({ kind: 'terrain', mesh: o }); });
  for (const { kind, mesh } of sources) {
    const g = mesh.geometry, P = g.attributes.position.array, C = g.attributes.color.array, U = g.attributes.uv ? g.attributes.uv.array : null;
    if (g.index) throw new Error(kind + ': expected non-indexed geometry');
    const z = [0, 1, 2, 3].map(() => ({ pos: [], col: [], uv: [] }));
    for (let i = 0; i < P.length; i += 9) {
      const b = z[lv.zone((P[i + 2] + P[i + 5] + P[i + 8]) / 3)], v = i / 3;
      for (let k = 0; k < 9; k++) { b.pos.push(P[i + k]); b.col.push(C[i + k]); }
      if (U) for (let k = 0; k < 6; k++) b.uv.push(U[v * 2 + k]);
    }
    z.forEach((b, n) => add(`z${n}_${kind}`, kind, n, b.pos, b.col, U ? b.uv : null));
  }
  if (lv.falls) { // level 2: the stream beside the stair, a ribbon the game draws from both sides
    const g = lv.falls.geometry.toNonIndexed(), P = g.attributes.position.array, pos = [], col = [];
    for (let i = 0; i < P.length; i += 9) { // turned over so that the faces look up
      pos.push(P[i], P[i + 1], P[i + 2], P[i + 6], P[i + 7], P[i + 8], P[i + 3], P[i + 4], P[i + 5]);
      for (let k = 0; k < 3; k++) col.push(0.05, 0.1, 0.14);
    }
    add('falls', 'water', -1, pos, col, null);
  }
  // the far temple, tree line and Ghats: unlit dark shapes
  const geos = [];
  lv.backdrop.updateMatrixWorld(true);
  lv.backdrop.traverse((o) => {
    if (!o.isMesh) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g);
  });
  const bd = mergeGeometries(geos, false);
  add('backdrop', 'backdrop', -1, Array.from(bd.attributes.position.array), Array.from(bd.attributes.color.array), null);
  return parts;
}
function glb(part) {
  const mesh = new THREE.Mesh(part.geo, new THREE.MeshStandardMaterial({ name: part.kind, vertexColors: true, roughness: 1 }));
  mesh.name = part.name;
  return new Promise((ok, bad) => new GLTFExporter().parse(mesh, ok, bad, { binary: true }));
}
// ---- the level's build, as a list of props and the primitives each one is made of ----
// For the Unreal art pass, which replaces props with modelled pieces at the same places. The level is built a
// second time into a throwaway scene with its kit wrapped: same seed, so the same trees in the same spots.
function buildLog(world) {
  const Cls = world.LV.Level, P = Cls.prototype, props = [], prims = [];
  let cur = -1;
  const plain = (a) => a === null || ['number', 'string', 'boolean'].includes(typeof a);
  const num = (v) => typeof v === 'number' ? +v.toFixed(5) : v;
  const wrap = (name, fn) => function (...args) {
    const prev = cur; props.push({ name, args: args.filter(plain).map(num), parent: prev }); cur = props.length - 1;
    try { return fn.apply(this, args); } finally { cur = prev; }
  };
  const PRIMS = ['box', 'cyl', 'blob', 'log', 'hip', 'frustum', 'circle', 'wall', 'addFire'];
  const METHODS = ['_dhuni', '_lampTower', '_flag', '_diya', '_pickup', '_decal', '_veil', '_grass', '_silhouette', '_water', '_sea', '_sky'];
  const saved = {};
  for (let o = P; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const k of ['_kit', ...METHODS]) if (Object.prototype.hasOwnProperty.call(o, k) && !saved[k]) saved[k] = [o, o[k]];
  try {
    const [kitOwner, kit0] = saved._kit;
    kitOwner._kit = function (B, r) {
      const kit = kit0.call(this, B, r), add = B.add.bind(B);
      B.add = (key, geo, m, color, vary, uvS) => {
        const p = {};
        for (const [k, v] of Object.entries(geo.parameters || {})) p[k] = Array.isArray(v) ? v.map((q) => q && q.isVector2 ? [num(q.x), num(q.y)] : q) : num(v);
        prims.push({ prop: cur, key, type: geo.type, p, m: Array.from(m.elements, num), color: typeof color === 'number' ? color : new THREE.Color(color).getHex() });
        return add(key, geo, m, color, vary, uvS);
      };
      for (const k of Object.keys(kit)) if (typeof kit[k] === 'function' && !PRIMS.includes(k)) kit[k] = wrap(k, kit[k]);
      return kit;
    };
    for (const k of METHODS) if (saved[k]) saved[k][0][k] = wrap(k, saved[k][1]);
    const stub = new Proxy(function () {}, { get: (t, k) => k === 'then' ? undefined : stub, apply: () => ({}) }); // fx: every call does nothing
    new Cls(new THREE.Scene(), stub, world.renderer, world.level.q);
  } finally {
    for (const k of Object.keys(saved)) saved[k][0][k] = saved[k][1];
  }
  return { note: 'props: name, args (numbers and strings only), parent prop or -1. prims: prop index or -1 for a loose one, batch key, three.js geometry type and parameters, column-major 4x4 matrix, colour.', props, prims };
}

// ---- characters: each kind as one skinned mesh on the game's sixteen joints, and the clips that pose them ----
const JOINTS = ['hips', 'spine', 'chest', 'head', 'upR', 'foR', 'handR', 'upL', 'foL', 'handL', 'thR', 'shR', 'ftR', 'thL', 'shL', 'ftL'];
function charRoot(kind) { // rest pose, scale 1; the rigid parts (head, weapon, shield, jewellery) are bound whole to the joint they hang from
  const rig = new Rig(kind);
  rig.root.scale.setScalar(1); rig.root.updateMatrixWorld(true);
  const bones = rig.skin.skeleton.bones;
  bones.forEach((b, i) => { b.name = JOINTS[i]; });
  for (const [k, m] of Object.entries(rig.M)) m.name = k;
  if (rig.eyeMat) rig.eyeMat.name = 'eye';
  const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'], byMat = new Map();
  const push = (mat, g) => {
    if (!mat.name) mat.name = 'c' + (mat.color ? mat.color.getHexString() : '000000');
    for (const n of Object.keys(g.attributes)) if (!KEEP.includes(n)) g.deleteAttribute(n);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  };
  // the skin, one piece per material
  const sg = rig.skin.geometry, sm = [].concat(rig.skin.material);
  const groups = sg.groups.length ? sg.groups : [{ start: 0, count: sg.index ? sg.index.count : sg.attributes.position.count, materialIndex: 0 }];
  for (const grp of groups) {
    const g = new THREE.BufferGeometry();
    for (const name of KEEP) {
      const a = sg.attributes[name]; if (!a) continue;
      const out = new (name === 'skinIndex' ? Uint16Array : Float32Array)(grp.count * a.itemSize);
      for (let i = 0; i < grp.count; i++) { const v = sg.index ? sg.index.array[grp.start + i] : grp.start + i; for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.array[v * a.itemSize + k]; }
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    push(sm[grp.materialIndex], g);
  }
  // the rigid parts
  const rigid = [];
  rig.body.traverseVisible((o) => { if (o.isMesh && o !== rig.skin) rigid.push(o); });
  for (const o of rigid) {
    let bone = 0;
    for (let p = o; p; p = p.parent) { const i = bones.indexOf(p); if (i >= 0) { bone = i; break; } }
    const mats = [].concat(o.material), src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    src.applyMatrix4(o.matrixWorld);
    const n = src.attributes.position.count;
    const parts = src.groups.length && mats.length > 1 ? src.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const grp of parts) {
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) { const a = src.attributes[name]; if (a) g.setAttribute(name, new THREE.BufferAttribute(a.array.slice(grp.start * a.itemSize, (grp.start + grp.count) * a.itemSize), a.itemSize)); }
      const si = new Uint16Array(grp.count * 4), sw = new Float32Array(grp.count * 4);
      for (let i = 0; i < grp.count; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      push(mats[grp.materialIndex] || mats[0], g);
    }
    o.parent.remove(o);
  }
  const matList = [...byMat.keys()], merged = mergeGeometries(matList.map((m) => mergeGeometries(byMat.get(m), false)), true);
  const skin = new THREE.SkinnedMesh(merged, matList);
  skin.name = 'skin_' + kind;
  rig.root.remove(rig.skin); rig.root.add(skin);
  skin.bind(rig.skin.skeleton, new THREE.Matrix4());
  rig.root.name = kind; rig.body.name = 'body';
  return rig.root;
}
function charGlb(kind) {
  return new Promise((res, rej) => new GLTFExporter().parse(charRoot(kind), res, rej, { binary: true }));
}
function animData() {
  const easeName = (f) => Object.keys(EASE).find((k) => EASE[k] === f) || 'io';
  const pose = (p) => PKEYS.map((k) => r4(p[k]));
  const one = (c) => c.keys ? { dur: r4(c.dur), loop: !!c.loop, keys: c.keys.map((k) => ({ t: r4(k.t), e: easeName(k.e), p: pose(k.p) })) } : { pose: pose(c) };
  const table = (T) => Object.fromEntries(Object.entries(T).map(([k, c]) => [k, one(c)]));
  const rigs = {}, tests = [];
  for (const kind of Object.keys(KINDS)) {
    const g = new Rig(kind);
    rigs[kind] = { scale: g.scale, hunch: g.hunch, hipH: r4(g.hipH), thighL: r4(g.thighL), shinL: r4(g.shinL), ankleH: g.ankleH, armU: r4(g.armU), armF: r4(g.armF),
      shW: r4(0.21 * KINDS[kind].shoulder), shH: 0.26, hipW: r4(0.095 * KINDS[kind].torso), wLen: r4(g.wLen), wBaseOff: r4(g.wBaseOff), height: r4(g.height) };
    // a few poses with every joint's place, so the C++ port of the rig can be checked against this one
    const clips = kind === 'player' ? PC : EC[kind] || {};
    const names = Object.keys(clips).filter((k) => clips[k].keys).slice(0, 4);
    const P = newPose();
    for (const [name, c] of [['base', null], ...names.map((n) => [n, clips[n]])]) {
      for (const f of c ? [0.2, 0.5, 0.85] : [0]) {
        if (c) sample(c, c.dur * f, P); else Object.assign(P, kind === 'player' ? BASE : EB[kind] || BASE);
        g.root.position.set(0, 0, 0); g.root.rotation.y = 0; g.apply(P);
        const w = new THREE.Vector3(), q = new THREE.Quaternion();
        tests.push({ kind, clip: name, t: c ? r4(c.dur * f) : 0, joints: g.skin.skeleton.bones.map((b) => { b.getWorldPosition(w); b.getWorldQuaternion(q); return [w.x, w.y, w.z, q.x, q.y, q.z, q.w].map((v) => +v.toFixed(5)); }),
          wTip: g.wTip.toArray().map((v) => +v.toFixed(5)), handL: g.handL.toArray().map((v) => +v.toFixed(5)) });
      }
    }
  }
  return { note: 'poses are arrays in the order of keys; clips hold keyframes (time, ease, pose); tests are joint places from the live rig (x, y, z, quaternion), root at the origin facing +z',
    keys: PKEYS, joints: JOINTS, ease: Object.keys(EASE), base: pose(BASE), guard: pose(GUARD), player: table(PC), enemyBase: table(EB), enemy: Object.fromEntries(Object.entries(EC).map(([k, T]) => [k, table(T)])), rigs, tests };
}

// ---- sound: every cue, bed and piece of music, rendered to WAV by the game's own synthesiser (audio.js) ----
const RATE = 44100;
async function renderAudio(seconds, play, opt = {}) {
  let ctx; const Real = window.AudioContext, a = new GameAudio();
  window.AudioContext = function () { ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE); Object.defineProperty(ctx, 'state', { get: () => 'running' }); return ctx; };
  try { a.init(); } finally { window.AudioContext = Real; }
  a._ok = () => true; // no throttling: one call, one sound
  a.bell = opt.bell ? a.bell : () => {}; // kindle rings the bell on a timer; the bell is its own file
  if (!opt.wind) a.wind.g.disconnect();
  for (const bus of opt.mute || []) a[bus].gain.value = 0;
  if (opt.st) { // beds and music: step the synthesiser as the game does, every 50 ms of rendered time
    a.update(0.05, opt.st);
    for (let t = 0.05; t < seconds - 0.01; t += 0.05) ctx.suspend(t).then(() => { a.update(0.05, opt.st); ctx.resume(); });
  } else play(a);
  return ctx.startRendering();
}
function wav(buf, mono, loop) {
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  let n = buf.length;
  if (!loop) { while (n > 1 && Math.abs(L[n - 1]) < 2e-4 && Math.abs(R[n - 1]) < 2e-4) n--; n = Math.min(buf.length, n + 441); } // cut the silence after a cue
  const ch = mono ? 1 : 2, v = new DataView(new ArrayBuffer(44 + n * ch * 2)), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const edge = loop ? Math.floor(RATE * 0.03) : 0, put = (o, s) => v.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(s * 32767))), true);
  for (let i = 0; i < n; i++) {
    const k = edge ? Math.min(1, i / edge, (n - 1 - i) / edge) : 1; // a loop starts and ends at silence, so its seam does not click
    if (mono) put(44 + i * 2, (L[i] + R[i]) * 0.5 * k); else { put(44 + i * 4, L[i] * k); put(46 + i * 4, R[i] * k); }
  }
  return v.buffer;
}
function audioJobs() {
  const J = {}, cue = (name, fn, n = 1, sec = 5, opt = {}) => { for (let i = 0; i < n; i++) J[`snd_${name}${n > 1 ? '_' + i : ''}.wav`] = async () => wav(await renderAudio(sec, fn, opt), true, false); };
  cue('whoosh', (a) => a.whoosh(1), 2, 1); cue('whoosh_heavy', (a) => a.whoosh(1.5), 1, 1); cue('whoosh_enemy', (a) => a.whoosh(1.2, true), 2, 1); cue('whoosh_enemy_heavy', (a) => a.whoosh(1.9, true), 1, 1);
  cue('hit', (a) => a.hit(false, false), 3, 2); cue('hit_heavy', (a) => a.hit(true, false), 2, 4); cue('hit_big', (a) => a.hit(true, true), 1, 4);
  cue('block', (a) => a.block(1), 3, 4); cue('guardbreak', (a) => a.guardBreak(), 1, 5); cue('hurt', (a) => a.hurt(false), 2, 3); cue('hurt_heavy', (a) => a.hurt(true), 1, 3);
  cue('crit', (a) => a.crit(), 1, 5); cue('roll', (a) => a.roll(), 2, 1);
  for (const z of [0, 1, 3]) cue('step' + z, (a) => a.step(z, 1), 4, 1);
  cue('deny', (a) => a.deny(), 1, 1); cue('drink', (a) => a.drink(), 1, 5);
  for (const k of ['preta', 'archer', 'sentinel', 'pishacha', 'brute', 'boss', 'shula', 'trishira']) { cue('growl_' + k, (a) => a.growl(k), 1, 4); cue('growl_' + k + '_atk', (a) => a.growl(k, true), 1, 4); }
  cue('die', (a) => a.enemyDie('preta'), 1, 5); cue('die_brute', (a) => a.enemyDie('brute'), 1, 5); cue('die_boss', (a) => a.enemyDie('boss'), 1, 5);
  cue('bow', (a) => a.bow(), 1, 2); cue('slam', (a) => a.slam(2), 1, 5); cue('roar', (a) => a.roar(), 1, 6); cue('firewave', (a) => a.fireWave(), 1, 4); cue('thunder', (a) => a.thunder(), 1, 6);
  cue('charge', (a) => a.charge(), 1, 4); cue('bell', (a) => a.bell(), 1, 7, { bell: true }); cue('kindle', (a) => a.kindle(), 1, 5); cue('conch', (a) => a.conch(), 1, 8); cue('deathtoll', (a) => a.deathToll(), 1, 8);
  cue('pickup', (a) => a.pickup(), 1, 4); cue('ui', (a) => a.ui(), 1, 1);
  const bed = (name, sec, st, opt, mono) => { J[`snd_${name}.wav`] = async () => wav(await renderAudio(sec, null, Object.assign({ st }, opt)), mono, true); };
  for (const z of [0, 1, 2, 3]) bed('amb_z' + z, 32, { zone: z, fireNear: 0, boss: 0, dead: false }, { wind: true, mute: ['mus'] }, true);
  bed('fire', 14, { zone: 3, fireNear: 1, boss: 0, dead: false }, { mute: ['mus'] }, true);
  bed('music_explore', 96, { zone: 3, fireNear: 0, boss: 0, dead: false }, { mute: ['amb'] }, false);
  bed('music_boss1', 61, { zone: 3, fireNear: 0, boss: 1, dead: false }, { mute: ['amb'] }, false);
  bed('music_boss2', 50, { zone: 3, fireNear: 0, boss: 2, dead: false }, { mute: ['amb'] }, false);
  return J;
}

function base64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function install(world) {
  const X = window.__export = { ready: false, error: null };
  try {
    if (world.state !== 'play') throw new Error('open with ?level=N&skip&export');
    const parts = meshParts(world), sweeps = sweepData();
    const json = { // this level's own files
      'level.json': levelData(world), 'golden.json': goldenData(world),
      'parts.json': parts.map(({ geo, ...p }) => Object.assign(p, { file: p.name + '.glb' })),
      'build.json': buildLog(world),
    };
    const first = world.LV.id === 1; // what every level shares is written from the first level's page
    const shared = first ? { 'combat.json': combatData(world), 'sweeps.json': sweeps, 'text.json': textData(), 'anims.json': animData() } : {};
    const chars = first ? Object.keys(KINDS).map((k) => 'char_' + k + '.glb') : [];
    const sounds = first ? audioJobs() : {};
    X.selfTest = selfTest(world, sweeps); // last: it moves the player and some enemies
    X.level = world.LV.id; X.levels = LEVELS.filter((l) => !l.pack).map((l) => l.id);
    X.names = Object.keys(json).concat(parts.map((p) => p.name + '.glb')); X.shared = Object.keys(shared).concat(chars, Object.keys(sounds));
    X.get = async (name) => {
      const j = json[name] || shared[name];
      if (j) return { text: JSON.stringify(j) };
      if (sounds[name]) return { base64: base64(await sounds[name]()) };
      if (chars.includes(name)) return { base64: base64(await charGlb(name.slice(5, -4))) };
      return { base64: base64(await glb(parts.find((p) => p.name + '.glb' === name))) };
    };
    X.ready = true;
  } catch (e) { X.error = String(e && e.stack || e); console.error(e); }
}
