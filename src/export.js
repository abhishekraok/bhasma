// Dev-only (loaded with ?skip&export): everything the Unreal port reads from the web game.
// `npm run export` (tools/export.mjs) opens this page and saves the files to unreal/export/.
// Coordinates stay three.js metres (+Y up, yaw 0 faces +Z); Unreal is (x, z, y) * 100.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA, MOON_DIR } from './level.js';
import { ATTACKS, ROLL, BACK, WALK, RUN, SPRINT } from './player.js';
import { EDEF } from './enemies.js';
import { PC, EC, EB, GUARD, sample } from './anims.js';
import { Rig, BASE, KINDS, newPose } from './rig.js';
import { SPAWNS, HINTS, AREAS, START, BOSS_GATE_Z, BIG, BOSS_KN } from './data.js';
import { rng } from './util.js';

const r4 = (x) => Math.round(x * 1e4) / 1e4, r6 = (x) => Math.round(x * 1e6) / 1e6;
const v3 = (p) => [r4(p.x), r4(p.y), r4(p.z)];

// ---------------- level.json: the data half of level.js, in collision order ----------------
function levelData(world) {
  const lv = world.level, lights = world.fx.sources;
  const zoneZ = []; // where level.zone() changes, found by probing so the numbers are not copied by hand
  for (let z = 20; z > -160; z -= 0.5) if (lv.zone(z) !== lv.zone(z - 0.5)) {
    let a = z, b = z - 0.5; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lv.zone(m) === lv.zone(a)) a = m; else b = m; }
    zoneZ.push(r4(a));
  }
  return {
    arena: ARENA, moonDir: [r6(MOON_DIR.x), r6(MOON_DIR.y), r6(MOON_DIR.z)],
    start: START, bossGateZ: BOSS_GATE_Z, zoneZ,
    // walkable = union of these; a point is resolved against the first shape it is inside
    shapes: lv.shapes.map((s) => s.t === 'c' ? { t: 'c', x: s.x, z: s.z, r: s.r, pad: s.pad } : s.t === 'r' ? { t: 'r', x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1, pad: s.pad } : { t: 'p', pts: s.pts, w: s.w, pad: s.pad }),
    // obstacles, pushed out of in this order: circles, then boxes. dyn = only solid while the boss fight runs
    // (collision numbers are written unrounded: the golden check compares to 1e-5)
    circles: lv.circles.map((c) => ({ x: c.x, z: c.z, r: c.r, top: c.top })),
    boxes: lv.boxes.map((b) => Object.assign({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, top: b.top }, b.dyn ? { dyn: true } : {})),
    spawns: SPAWNS.map((s) => ({ kind: s.k, x: s.x, z: s.z, yaw: s.yaw, idle: s.idle, aggroR: s.aggroR, group: s.group, leash: s.leash })),
    shrines: lv.shrines.map((s) => ({ id: s.id, name: s.name, pos: v3(s.pos), fire: lv.fires.indexOf(s.fire) })),
    pickups: lv.pickups.map((p) => ({ kind: p.kind, pos: v3(p.pos) })),
    fires: lv.fires.map((f) => ({ pos: v3(f.pos), size: f.s, on: f.on, smoke: f.smoke, rate: f.rate, emberOnly: !!f.emberOnly, noParticles: !!f.noParticles, arena: lv.arenaFires.includes(f), light: lights.indexOf(f.light) })),
    lights: lights.map((l) => ({ pos: v3(l.pos), color: '#' + new THREE.Color(l.color).getHexString(), intensity: l.intensity, dist: l.dist, on: !!l.on, cast: !!l.cast, prio: l.prio })),
    diyas: (lv.diyas || []).map((d) => ({ pos: v3(d.pos), lit: !!d.lit })),
    flags: (lv.flags || []).map((f) => ({ pos: v3(f.m.position), ry: r4(f.m.rotation.y), w: f.m.geometry.parameters.width, h: f.m.geometry.parameters.height, color: '#' + f.m.material.color.getHexString() })),
    water: { pos: v3(lv.water.position), r: lv.water.geometry.parameters.radius },
    sea: { pos: v3(lv.sea.position), w: lv.sea.geometry.parameters.width, d: lv.sea.geometry.parameters.height },
    veil: { pos: v3(lv.veil.position), w: lv.veil.geometry.parameters.width, h: lv.veil.geometry.parameters.height },
    zoneLook: lv.zones.map((z) => ({ fog: '#' + z.fog.getHexString(), density: z.d, hemi: z.hemi, moon: z.moon, vol: z.vol })),
  };
}

// ---------------- combat.json: the timing tables, with clips named instead of referenced ----------------
function combatData(world) {
  const p = world.player, clipName = (c) => Object.keys(PC).find((k) => PC[k] === c);
  const clipInfo = (set) => Object.fromEntries(Object.entries(set).map(([k, c]) => [k, c.keys ? { dur: c.dur, loop: c.loop, keyT: c.keys.map((q) => q.t) } : { pose: true }]));
  // colours and gear of each character kind, for a stand-in figure
  const hex = (c) => '#' + new THREE.Color(c).getHexString();
  const look = (k) => ({ skin: hex(KINDS[k].skin), cloth: hex(KINDS[k].cloth), steel: hex(KINDS[k].steel), gold: hex(KINDS[k].gold), eye: KINDS[k].eye == null ? null : hex(KINDS[k].eye), weapon: KINDS[k].weapon, shield: KINDS[k].shield });
  const enemies = {};
  for (const [kind, d] of Object.entries(EDEF)) {
    const e = world.enemies.find((q) => q.kind === kind);
    enemies[kind] = Object.assign({}, d, { height: r4(e.height), scale: e.rig.scale, look: look(d.rig) });
  }
  return {
    player: {
      radius: p.radius, height: p.height, maxHp: p.maxHp, maxStam: p.maxStam, somaMax: p.somaMax, look: look('player'),
      speeds: { walk: WALK, run: RUN, sprint: SPRINT }, roll: ROLL, backstep: BACK,
      attacks: Object.fromEntries(Object.entries(ATTACKS).map(([k, A]) => [k, Object.assign({}, A, { clip: clipName(A.clip) })])),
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
    const set = Object.assign({ base }, kind === 'player' ? Object.assign({ GUARD }, PC) : EC[kind]);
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
    world.tp(START.x, START.z); p.stam = p.maxStam; p.lastAtk = null; p.buf = null; p.setState('move', 0); world.step(1 / 60, 2);
    p.startAttack(btn, 0, 0);
    const tr = sweeps.kinds.player.clips[ATTACKS[name].clip ? Object.keys(PC).find((k) => PC[k] === ATTACKS[name].clip) : name];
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
  const first = world.enemies[0];
  enemyTest(first, first.def.attacks[0], 1, first.kind + '_' + first.def.attacks[0].id);
  enemyTest(world.boss, world.boss.def.attacks[0], 1.14, 'boss_sweep_at_1.14x');
  p.invuln = 0;
  return res;
}

// ---------------- golden.json: the web's answers, for an exact check of the C++ port ----------------
// Inputs are rounded before evaluation, so the JSON holds exactly the numbers the functions were given.
function goldenData(world) {
  const lv = world.level, R = rng(20261119), q = (x) => Math.round(x * 1000) / 1000;
  const height = [], resolve = [], camOK = [], camRay = [];
  const near = () => { for (;;) { const x = q(-30 + R() * 60), z = q(-150 + R() * 165), sd = lv.walkSd(x, z); if (sd > -3.5 && sd < 1.5) return [x, z]; } };
  for (let i = 0; i < 6000; i++) {
    const [x, z] = i < 2500 ? [q(-34 + R() * 68), q(-152 + R() * 170)] : near();
    height.push([x, z, r6(lv.height(x, z)), r6(lv.terrain(x, z)), r6(lv.walkSd(x, z)), lv.zone(z)]);
  }
  const radii = [0.38, 0.4, 0.46, 0.66];
  const gateWas = lv.gate.on;
  for (let i = 0; i < 4000; i++) {
    const [x, z] = i % 8 === 7 ? [q(-3 + R() * 6), q(-123 + R() * 6)] : near(), rad = radii[i % 4], gate = i % 8 >= 6;
    lv.gate.on = gate; const p = { x, z }; lv.resolve(p, rad);
    resolve.push([x, z, rad, gate ? 1 : 0, r6(p.x), r6(p.z)]);
  }
  lv.gate.on = gateWas;
  for (let i = 0; i < 2000; i++) { const [x, z] = near(), y = q(lv.height(x, z) - 0.5 + R() * 6); camOK.push([x, y, z, lv.camOK(x, y, z) ? 1 : 0]); }
  for (let i = 0; i < 600; i++) {
    let x, z; do { [x, z] = near(); } while (!lv.inside(x, z));
    const a = { x, y: q(lv.height(x, z) + 1.5), z }, yaw = R() * 6.2832, d = 2 + R() * 4.5;
    const b = { x: q(x + Math.sin(yaw) * d), y: q(a.y + R() * 2.5), z: q(z + Math.cos(yaw) * d) };
    camRay.push([a.x, a.y, a.z, b.x, b.y, b.z, r6(lv.camRay(a, b))]);
  }
  return {
    height: { cols: ['x', 'z', 'height', 'terrain', 'walkSd', 'zone'], rows: height },
    resolve: { cols: ['x', 'z', 'radius', 'gateOn', 'outX', 'outZ'], rows: resolve },
    camOK: { cols: ['x', 'y', 'z', 'ok'], rows: camOK },
    camRay: { cols: ['ax', 'ay', 'az', 'bx', 'by', 'bz', 'clearFraction'], rows: camRay },
  };
}

// ---------------- text.json ----------------
function textData() {
  const t = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
  return {
    fonts: { kannada: 'Noto Serif Kannada 800', display: 'Rozha One', body: 'Eczar 400/600' },
    areas: AREAS, big: BIG, bossKn: BOSS_KN,
    hints: HINTS.map((h) => ({ x: h.x, z: h.z, r: h.r, t: h.t })), // {name} = input glyph; text is HTML
    title: { kn: t('#title .kn'), h1: t('#title h1'), sub: t('#title .sub'), lore: t('#title .lore') },
    pause: { kn: t('#pause .kn'), h2: t('#pause h2') },
    end: { kn: t('#end .kn'), h2: t('#end h2'), lore: t('#end .lore') },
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
    const g = mesh.geometry, P = g.attributes.position.array, C = g.attributes.color.array, U = g.attributes.uv.array;
    if (g.index) throw new Error(kind + ': expected non-indexed geometry');
    const z = [0, 1, 2, 3].map(() => ({ pos: [], col: [], uv: [] }));
    for (let i = 0; i < P.length; i += 9) {
      const b = z[lv.zone((P[i + 2] + P[i + 5] + P[i + 8]) / 3)], v = i / 3;
      for (let k = 0; k < 9; k++) { b.pos.push(P[i + k]); b.col.push(C[i + k]); }
      for (let k = 0; k < 6; k++) b.uv.push(U[v * 2 + k]);
    }
    z.forEach((b, n) => add(`z${n}_${kind}`, kind, n, b.pos, b.col, b.uv));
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
function base64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

export function install(world) {
  const X = window.__export = { ready: false, error: null };
  try {
    if (world.state !== 'play') throw new Error('open with ?skip&export');
    const parts = meshParts(world), sweeps = sweepData();
    const json = {
      'level.json': levelData(world), 'combat.json': combatData(world), 'sweeps.json': sweeps,
      'golden.json': goldenData(world), 'text.json': textData(),
      'parts.json': parts.map(({ geo, ...p }) => Object.assign(p, { file: p.name + '.glb' })),
    };
    X.selfTest = selfTest(world, sweeps); // last: it moves the player and one enemy
    X.names = Object.keys(json).concat(parts.map((p) => p.name + '.glb'));
    X.get = async (name) => json[name] ? { text: JSON.stringify(json[name]) } : { base64: base64(await glb(parts.find((p) => p.name + '.glb' === name))) };
    X.ready = true;
  } catch (e) { X.error = String(e && e.stack || e); console.error(e); }
}
