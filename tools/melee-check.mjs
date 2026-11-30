// node tools/melee-check.mjs [--level 1..13] [--kind NAME] [--hz N] [--json]
// Runs real foe updates and rigs on flat, dry ground at 60 Hz by default. Scripted placements
// isolate the reach of each active window against an idle player.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Scene } from 'three';
import { Enemy, BOSSES, EDEF, KLASS } from '../src/enemies.js';
import { Player } from '../src/player.js';
import { clamp, rng } from '../src/util.js';

const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
const has = (name) => process.argv.includes(name);
const hz = has('--hz') ? Number(arg('--hz')) : 60;
if (!Number.isFinite(hz) || hz < 20) throw new Error('Expected --hz of at least 20 (the game caps a frame at 50 ms)');
const dt = 1 / hz;
// Test each archetype where it first appears, plus any later level-specific variants.
const earlyKinds = {
  1: ['preta', 'archer', 'sentinel', 'pishacha', 'brute', 'boss'],
  2: ['shula', 'trishira'],
  3: ['handi', 'bhudara'],
};
const no = () => {};
const quiet = (values = {}) => new Proxy(values, { get: (o, key) => key in o ? o[key] : no });
const input = { move: { x: 0, y: 0 }, pressed: new Set(), block: false, sprint: false };

function makeWorld(arena) {
  const level = { arena, height: () => arena.y, resolve: no, wet: () => false, surface: () => 0,
    setArenaFires: no, whirl: no, hives: [] };
  const world = {
    scene: new Scene(), level, time: 0, enemies: [], tokens: new Set(), cam: { yaw: Math.PI },
    input: { rumble: no, device: 'kb' }, audio: quiet({ ctx: null, _ok: () => false }), hud: quiet(),
    fx: quiet({ addLight: (light) => light, alpha: { spawn: no }, add: { spawn: no }, desat: 0 }),
    proj: { wave: no, arrow: no, bolt: no, list: [] }, l6: { trumpet: no }, LV: {},
    renderer: { getSize: (out) => out.set(640, 480), getPixelRatio: () => 1 },
    after: no, shake: no, hitstop: no, emit: no, bossBar: no,
    onDodge: no, onPlayerHit: no, onPlayerDeath: no, onBossPhase: no, onBossStun: no,
  };
  world.player = new Player(world);
  return world;
}

function states(foe, forms) {
  if (foe.kind === 'mahisha') return forms.map((name) => [name, () => foe.setForm(name)]);
  if (foe.kind === 'ciksura') return ['bow', 'sword'].map((name) => [name, () => foe.setMode(name)]);
  if (foe.kind === 'shumbha') {
    const armed = (name, stage) => () => {
      foe.stage = stage;
      foe.arm(name);
      foe.base = foe.constructor.BASES[stage];
    };
    return [
      ...['bow', 'sword', 'mace', 'hands'].map((name, stage) => [`phase 1 ${name}`, armed(name, stage)]),
      ['phase 2', () => { foe.phase = 2; foe.ts = 1.14; armed('sword', 1)(); }],
    ];
  }
  if (foe.kind === 'nishumbha') return [['life 1', no], ['life 2', () => { foe._rise2(); foe.ts = 1.1; }]];
  if (!foe.def.boss && foe.kind !== 'canda') return [['', no]];
  return [['phase 1', no], ['phase 2', () => {
    foe.phase = 2;
    foe.ts = { camara: 1.06, canda: 1.08, munda: 1.15 }[foe.kind] ?? 1.14;
    if (foe.kind === 'canda' || foe.kind === 'munda') foe.raged = true;
  }]];
}

function attackParts(attack) {
  // On these disc throws, act describes projectile timing. The stock sweep is bypassed.
  if (attack.thrown || attack.disc) return [];
  const contact = attack.touch ? 'touch' : attack.body ? 'body' : attack.cone ? 'cone' : 'strike';
  const parts = attack.act.map(([a, b], i) => ({ channel: 'contact', name: `${contact} ${i + 1}`, a, b }));
  if (!parts.length && attack.body && attack.charge) {
    const [a, b] = attack.charge;
    parts.push({ channel: 'contact', name: 'body 1', a, b });
  }
  if (attack.aoe) parts.push({ channel: 'area', name: 'area', a: attack.aoe.t });
  return parts;
}

function excluded(attack) {
  if (attack.summon) return 'summon';
  if (attack.whirl) return 'whirlwind hazard';
  if (attack.thrown || attack.disc || attack.shootAt || attack.bolts || attack.wave || attack.shots || attack.jav || attack.volley || attack.pikeAt) return 'projectile';
  throw new Error(`Unclassified move ${attack.id}`);
}

function scenarios(foe, atk) {
  const size = foe.radius + foe.w.player.radius;
  const max = Math.max(0, atk.range - size);
  const eligible = (distance) => distance >= (atk.min ?? 0) && distance <= atk.range;
  const rows = [];
  for (const gap of [0.02, 0.22, 0.45, 1]) {
    if (gap > max) continue;
    const hugging = gap <= 0.22;
    const angleOffset = hugging ? 15 : 25;
    const profile = eligible(size + gap) ? (hugging ? 'hug' : 'nearby') : 'closed in';
    for (const angle of [-angleOffset, 0, angleOffset]) {
      rows.push({ profile, distance: size + gap, angle, follow: true });
    }
  }
  // A motionless target beyond hugging distance tests that the old reach still works.
  if (atk.range > Math.max(size + 1, atk.min ?? 0) && !atk.close) {
    const min = Math.max(size + 1, atk.min ?? 0);
    for (const ratio of [0.25, 0.6, 0.9]) {
      rows.push({ profile: 'reach', distance: min + (atk.range - min) * ratio, angle: 0, follow: false });
    }
  }
  // Start the move in range, then keep the target well outside it during the attack.
  rows.push({ profile: 'far', distance: Math.min(40, atk.range + 8), angle: 0, follow: true });
  return rows;
}

function replay(world, foe, setup, atk, parts, scenario) {
  const p = world.player;
  Math.random = rng(27);
  world.time = 0;
  foe.reset();
  setup();
  foe.awake = true;
  foe.aggro = true;
  foe.active = true;
  foe.invulnerable = false;
  foe.setState('fight', 0);
  foe._animate(dt, 0);
  p.hp = p.maxHp;
  p.setState('move', 0);
  p.invuln = 0;
  p.dead = false;
  p.vel.set(0, 0, 0);
  p.yaw = Math.PI;
  const angle = scenario.angle * Math.PI / 180;
  const place = (distance, bearing) => p.pos.set(foe.pos.x + Math.sin(bearing) * distance, foe.pos.y, foe.pos.z + Math.cos(bearing) * distance);
  const entryDistance = clamp(scenario.profile === 'far' ? foe.radius + p.radius + 1 : scenario.distance, atk.min ?? 0, atk.range);
  place(entryDistance, angle);
  const hits = {};
  let channel;
  let resetPlayer = false;
  const normalHit = p.takeHit;
  const normalContact = foe._hits;
  const normalArea = foe._aoe;
  p.takeHit = function (hit) {
    const result = normalHit.call(this, hit);
    if (hit.from === foe && channel) {
      // Count contact even if the game dodges it because an area hit landed on this same frame.
      // Most foes use the last active window when two windows meet at one frame.
      const part = parts.findLast((part) => part.channel === channel && (channel === 'area' || (foe.t >= part.a && foe.t <= part.b)));
      if (!part) throw new Error(`No ${channel} window for ${foe.kind}/${atk.id} at ${foe.t}`);
      hits[part.name] ??= { result, time: +foe.t.toFixed(3), distance: +p.pos.distanceTo(foe.pos).toFixed(3) };
      resetPlayer = true;
    }
    return result;
  };
  foe._hits = function (...args) {
    channel = 'contact';
    normalContact.apply(this, args);
    channel = undefined;
  };
  foe._aoe = function (...args) {
    channel = 'area';
    normalArea.apply(this, args);
    channel = undefined;
  };
  try {
    foe.startAttack(atk, entryDistance);
    const sequence = foe.atkSeq;
    // 1.5 s of slack: a run may go on past its length while its target stays ahead (Aruṇa: up to 1.26 s)
    for (let i = 1; i <= Math.ceil((atk.dur + 1.5) / dt); i++) {
      world.time = i * dt;
      // A hit in an earlier window cannot mask the next hit via invulnerability or recoil.
      if (resetPlayer) {
        p.hp = p.maxHp; p.dead = false; p.invuln = 0; p.vel.set(0, 0, 0); p.setState('move', 0);
        resetPlayer = false;
      }
      // Set the gap before either update. Lunges and body push-out can change it that frame.
      if (scenario.follow) place(scenario.distance, angle);
      p.update(dt, input);
      foe.update(dt);
      if (foe.state !== 'attack' || foe.atkSeq !== sequence) return hits;
    }
    throw new Error(`${foe.kind}/${atk.id} did not finish`);
  } finally {
    p.takeHit = normalHit;
    foe._hits = normalContact;
    foe._aoe = normalArea;
  }
}

async function levelRows(level, kind) {
  Math.random = rng(27);
  const initial = { ...EDEF };
  let forms;
  if (level === 3) await import('../src/boar.js');
  if (level >= 4) {
    const foes = await import(`../src/l${level}/foes.js`);
    forms = foes.ORDER;
  }
  // Caṇḍa clamps himself to the real platform independently of the level collision stub.
  const arena = level === 8 ? (await import('../src/l8/world.js')).ARENA8 : { x: 0, z: 0, y: 0, r: 50 };
  const rows = [];
  for (const name of Object.keys(EDEF)) {
    if (kind && kind !== name) continue;
    if (level < 4 ? !earlyKinds[level].includes(name) : initial[name] === EDEF[name]) continue;
    const world = makeWorld(arena);
    const Foe = BOSSES[name] || KLASS[name] || Enemy;
    const foe = new Foe(world, name, { k: name, x: arena.x, z: arena.z, yaw: 0 });
    world.enemies.push(foe);
    world.boss = foe;
    for (const [phase, setup] of states(foe, forms)) {
      foe.reset();
      setup();
      const attacks = [...(foe.moves?.() ?? foe.def.attacks)];
      if (foe.phase > 1 && foe.def.again) attacks.push(foe.def.again);
      for (const attack of attacks) {
        if ((attack.phase ?? 1) > foe.phase || (attack.life != null && attack.life !== foe.life)) continue;
        const row = { level, kind: name, phase, attack: attack.id + (attack === foe.def.again ? ' (follow-up)' : '') };
        const parts = attackParts(attack);
        if (!parts.length) { rows.push({ ...row, skip: excluded(attack) }); continue; }
        const trials = scenarios(foe, attack).map((scenario) => ({
          ...scenario, hits: replay(world, foe, setup, attack, parts, scenario),
        }));
        rows.push({ ...row, parts: parts.map((p) => p.name), trials });
      }
    }
  }
  return rows;
}

const level = has('--level') ? Number(arg('--level')) : null;
const kind = has('--kind') ? arg('--kind') : null;
if (level !== null && (!Number.isInteger(level) || level < 1)) throw new Error('Expected a positive level number after --level');
let rows;
if (level !== null) {
  rows = await levelRows(level, kind);
} else {
  // Packs can redefine a kind (e.g., the camp and fort have different bhata).
  // A fresh process preserves the game's level-local registry and attack clips.
  const source = new URL('../src/', import.meta.url);
  const packs = readdirSync(source).filter((dir) => /^l\d+$/.test(dir) && existsSync(new URL(`${dir}/foes.js`, source)));
  const levels = [1, 2, 3, ...packs.map((dir) => +dir.slice(1))].sort((a, b) => a - b);
  rows = levels.flatMap((id) => {
    const args = [fileURLToPath(import.meta.url), '--level', String(id), '--hz', String(hz), '--json'];
    if (kind) args.push('--kind', kind);
    const child = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    if (child.status !== 0) throw new Error(child.stderr || child.error?.message || `Level ${id} failed (${child.signal})`);
    return JSON.parse(child.stdout);
  });
}
if (has('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  console.log('Contacts / trials on dry, flat ground');
  console.log('Hug trials use gaps of 0.02/0.22 m beyond body radii at −15°/0°/+15°. Nearby trials use 0.45/1 m at −25°/0°/+25°.');
  console.log('These placements are before each update. Lunges and body push-out still run.');
  console.log('Closed-in trials start at the move’s minimum, then move closer. The reach target stays planted. The far target stays well outside range.');
  const rate = (trials, part, profile) => {
    const selected = trials.filter((t) => t.profile === profile);
    return selected.length ? `${selected.filter((t) => t.hits[part]).length}/${selected.length}` : '—';
  };
  console.table(rows.flatMap(({ trials, parts, skip, ...row }) => skip ? [{ ...row, part: skip }] : parts.map((part) => ({
    ...row, part, hug: rate(trials, part, 'hug'), nearby: rate(trials, part, 'nearby'), 'closed in': rate(trials, part, 'closed in'),
    reach: rate(trials, part, 'reach'), far: rate(trials, part, 'far'),
  }))));
}
