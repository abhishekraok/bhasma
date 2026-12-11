// Exercise the real recorder hooks and the public summary command without sending a run.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Scene, Vector3 } from 'three';
import { Player } from '../src/player.js';
import { Projectiles } from '../src/enemies.js';

globalThis.location = { search: '?norecord' };
const { Recorder } = await import('../src/record.js');

const player = {
  pos: new Vector3(), state: 'move', height: 1.7, radius: 0.35, hp: 30, stam: 80,
  startAttack() { this.atkName = 'light1'; }, startRoll() {}, startRiposte() {}, startHeal() {},
  loose(c) { if (c >= 0.5) this.atkName = 'charged'; },
  stats: { dodged: 0 }, isInvulnerable() { return true; },
  takeHit(h) {
    if (this.state === 'roll' || this.state === 'stagger') return Player.prototype.takeHit.call(this, h);
    this.hp -= h.dmg;
    if (this.hp > 0) return 'hit';
    world.onPlayerDeath();
    return 'dead';
  },
};
const world = {
  real: 0, player, scene: new Scene(), level: {}, fx: { add: { spawn() {} } }, enemies: [],
  onPlayerDeath() {}, onDodge() {},
  spawn(kind, x, z) {
    const e = {
      kind, spawn: { x, z }, hp: 80, def: { hp: 80 },
      startAttack(a) { this.cur = a; }, takeHit(h) { this.hp -= h.dmg; return 'hit'; },
    };
    this.enemies.push(e);
    return e;
  },
};
player.w = world;
const first = world.spawn('guard', 0, 2);
const recorder = new Recorder(world, { manual: true });
recorder.started = true;
const events = () => recorder.lines.map((line) => JSON.parse(line));
first.startAttack({ id: 'rush' }, 2);
player.takeHit({ dmg: 10, from: first });
const archer = world.spawn('archer', 0, 1);
archer.startAttack({ id: 'shot' }, 1);
player.startAttack();
assert.equal(archer.takeHit({ dmg: 23 }), 'hit');
const projectiles = new Projectiles(world);
projectiles.arrow(new Vector3(0, 1, 1), new Vector3(0, 0, -1), 24, 20, archer);
archer.startAttack({ id: 'bash' }, 1);
world.real = 1;
projectiles.update(1 / 24);
const log = events();
assert.deepEqual(log.filter((r) => r.i === 1).map((r) => r.e), ['spawn', 'foe', 'hit', 'foe', 'death', 'struck']);
for (const event of log.slice(-2)) {
  assert.equal(event.by, 'archer');
  assert.equal(event.atk, 'shot');
}
assert.equal(log.at(-1).res, 'dead');
world.onPlayerDeath();
assert.equal(events().at(-1).by, undefined); // no stale attacker on a death outside takeHit
world.enemies.pop();
recorder.last.set(1, 'old sample');
world.spawn('copy', 1, 2).startAttack({ id: 'jump' }, 2);
assert.equal(recorder.last.has(1), false);
assert.deepEqual(events().slice(-2).map((r) => [r.i, r.e]), [[1, 'spawn'], [1, 'foe']]);

// Preserve a delayed attack even when its owner is busy with a different attack at impact.
world.level.arena = { x: 0, z: 0, r: 10 };
Object.assign(world.fx, { fire() {}, addLight(o) { return o; }, removeLight() {} });
player.hp = 80;
first.startAttack({ id: 'wave' }, 2);
projectiles.wave(new Vector3(0, 0, -0.2), 0, 0, first);
first.startAttack({ id: 'rush' }, 2);
projectiles.update(1 / 60);
assert.equal(events().at(-1).atk, 'wave');
projectiles.clear();
projectiles.arrow(new Vector3(0, 1, 1), new Vector3(0, 0, -1), 24, 20, first, 'javelin');
projectiles.update(1 / 24);
assert.equal(events().at(-1).atk, 'javelin');

// Simulate several overlaps during one roll and the invulnerable frames after a hit.
recorder.lines.length = 0;
world.real = 2;
player.startRoll();
for (const state of ['roll', 'roll', 'stagger']) {
  player.state = state;
  assert.equal(player.takeHit({ from: first }), 'dodged');
}
assert.deepEqual(events().map((r) => r.e), ['roll', 'dodged', 'struck', 'struck', 'struck']);

// Old recordings name the previous hit on death. Only a simultaneous fatal hit can correct that.
const event = (t, e, data) => ({ k: 'e', t, e, ...data });
player.atkName = 'heavy'; player.loose(0); // a tap logs nothing
assert.notEqual(events().at(-1).e, 'charge');
player.loose(0.75);
assert.deepEqual([events().at(-1).e, events().at(-1).c, events().at(-1).a], ['charge', 0.75, 'charged']);
const rows = [
  { k: 'start', t: 0, level: 1 }, event(0, 'bossWake'), ...log,
  ...events(),
  event(2.5, 'hit', { res: 'blocked', dmg: 7 }),
  event(3, 'hit', { by: 'spikes', dmg: 42 }), event(4, 'death', { by: 'fall' }),
  event(5, 'bossWake'), event(64.8, 'game'),
];
Object.assign(rows.find((r) => r.e === 'death'), { by: 'guard', atk: 'rush' });
const dir = mkdtempSync(join(tmpdir(), 'bhasma-record-'));
try {
  const path = join(dir, 'fixture.jsonl');
  writeFileSync(path, rows.map((r) => JSON.stringify(r)).join('\n') + '\n{"cut":');
  const summary = execFileSync(process.execPath, [fileURLToPath(new URL('./run-summary.mjs', import.meta.url)), path], { encoding: 'utf8' });
  assert.match(summary, /by archer\/shot\n.*by fall/);
  assert.match(summary, /attempt 1 0:01 died .*attempt 2 1:00 in progress when recording ended/);
  assert.match(summary, /guard\/rush +hit +1 \(10\) +blocked 0 +dodged 1/);
  assert.match(summary, /swings 1, landed 1 \(100%\), 30 damage dealt/);
  assert.match(summary, /rolls 1 \(1 dodged a blow\)/);
} finally { rmSync(dir, { recursive: true }); }
