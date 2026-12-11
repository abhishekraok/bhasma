// Enemies: shared AI (perceive → close → circle → telegraphed attack → recover), a boss subclass, and projectiles.
import * as THREE from 'three';
import { Rig, newPose, copyPose, lerpPose } from './rig.js';
import { EC, EB, locoPose, sample } from './anims.js';
import { Trail } from './fx.js';
import { clamp, lerp, damp, sat, angDiff, turnToward, yawOf, segSegDist, smooth } from './util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _hit = new V3(), _p0 = new V3(), _p1 = new V3(), _g = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

// On Hard, a foe looking straight at you, with nothing between, notices you from a quarter as far again as its waking
// distance (note fb-0020). One knelt or lying in wait (def.sight: 1) is not looking, an archer's distance is its sight
// already, and the big ones (def.heavy: a brute is placed to be met on its own) keep to their waking distance.
// Within FIRE_CLEAR of a fire you are noticed only inside the waking distance, which keepFromFires has kept off it.
// A level can keep this to its lone foes or do without it (world.hardSight: levels.js, HARD_SIGHT).
// Hard only (decided 2026-12-10): the levels are laid out to the waking distances, with the nearest foe 12 m from most
// fires, and on Normal the owner bot died 110 times for 69 over 39 runs with it. At 1.5 it died twice as often.
const SIGHT = 1.25, SIGHT_CONE = 1.0, FIRE_CLEAR = 6, _eye = new V3(), _seen = new V3();
const byFire = (lv, pos) => (lv.shrines || []).some((f) => Math.hypot(pos.x - f.pos.x, pos.z - f.pos.z) < FIRE_CLEAR);

function sweptContact(fromA, toA, fromB, toB, u, radius) {
  _a.lerpVectors(fromA, toA, u); _b.lerpVectors(fromB, toB, u);
  return segSegDist(_a, _b, _p0, _p1) < radius;
}

function shieldContact(shield, radius) {
  const strike = shield?.userData.strike;
  if (!strike || !shield.visible || !shield.parent?.visible) return false;
  shield.updateWorldMatrix(true, false);
  const matrix = shield.matrixWorld, reach = radius + strike.thickness * _a.setFromMatrixScale(matrix).x;
  return strike.segments.some(([start, end]) => segSegDist(_a.copy(start).applyMatrix4(matrix), _b.copy(end).applyMatrix4(matrix), _p0, _p1) < reach);
}

function rememberArm(prev, arm, hand) {
  if (!prev) return;
  prev.shoulder.copy(arm.shoulderPos); prev.elbow.copy(arm.elbowPos); prev.hand.copy(hand);
}

export const EDEF = {
  preta: {
    rig: 'preta', name: 'Preta', hp: 62, speed: 2.7, walk: 1.2, turn: 5.5, radius: 0.4, aggro: 9, poise: 20, tejas: 30, circle: [2.3, 3.4], hitR: 0.15, bounce: true,
    attacks: [
      { id: 'chop', dur: 1.4, act: [[0.6, 0.74]], dmg: 17, stam: 22, range: 2.2, track: 0.55, lunge: [[0.52, 0.72, 1.1]], cd: [0.5, 1.4], w: 2, kb: 3.5 },
      { id: 'swipe', dur: 1.8, act: [[0.57, 0.72], [1.03, 1.18]], dmg: 12, stam: 15, range: 2.3, track: 0.52, track2: [0.75, 1.0], lunge: [[0.5, 0.7, 0.9], [0.98, 1.16, 1.0]], cd: [0.8, 1.6], w: 1.3, kb: 2.5 },
    ],
  },
  archer: {
    rig: 'archer', name: 'Preta Archer', hp: 38, speed: 0, walk: 0, turn: 4, radius: 0.4, aggro: 24, poise: 15, tejas: 35, circle: [0, 0], hitR: 0.15, stationary: true,
    attacks: [{ id: 'shoot', dur: 1.8, act: [], range: 30, track: 1.24, shootAt: 1.3, cd: [1.5, 2.5], w: 1 }],
  },
  sentinel: {
    rig: 'sentinel', name: 'Dvārapāla', hp: 92, speed: 2.5, walk: 1.2, turn: 4.2, radius: 0.46, aggro: 10, poise: 70, tejas: 70, circle: [2.9, 4.0], hitR: 0.14, guard: 55,
    attacks: [
      { id: 'thrust', dur: 1.45, act: [[0.64, 0.78]], dmg: 21, stam: 26, range: 3.2, track: 0.6, lunge: [[0.6, 0.74, 1.0]], cd: [0.9, 1.7], w: 2, kb: 4.5 },
      { id: 'sweep', dur: 1.75, act: [[0.79, 0.97]], dmg: 18, stam: 32, range: 2.9, track: 0.74, lunge: [[0.76, 0.94, 0.7]], cd: [1.0, 1.8], w: 1.2, kb: 5 },
    ],
  },
  pishacha: {
    rig: 'pishacha', name: 'Piśāca', hp: 46, speed: 4.7, walk: 2.0, turn: 8, radius: 0.4, aggro: 10, poise: 20, tejas: 45, circle: [3.2, 4.8], hitR: 0.2,
    attacks: [
      { id: 'claws', dur: 1.2, act: [[0.37, 0.47], [0.61, 0.71]], hands: ['R', 'L'], dmg: 11, stam: 12, range: 2.0, track: 0.34, track2: [0.48, 0.6], lunge: [[0.34, 0.46, 0.9], [0.58, 0.7, 0.9]], cd: [0.5, 1.1], w: 2, kb: 2 },
      { id: 'leap', dur: 1.5, act: [[0.72, 0.95]], hands: ['B'], dmg: 20, stam: 30, range: 7.5, min: 3.6, track: 0.5, leap: [0.5, 0.9], air: [0.52, 0.86], cd: [0.8, 1.5], w: 2.2, kb: 4.5 },
    ],
  },
  brute: {
    rig: 'brute', name: 'Gadādhara', hp: 250, speed: 2.2, walk: 1.0, turn: 3.4, radius: 0.66, aggro: 11, poise: 100, tejas: 180, circle: [3.2, 4.2], hitR: 0.3, heavy: true, trail: 0xff8844,
    attacks: [
      { id: 'slam', dur: 2.15, act: [[0.97, 1.11]], dmg: 36, stam: 58, range: 3.2, track: 0.86, lunge: [[0.95, 1.09, 0.9]], aoe: { t: 1.09, r: 2.1, dmg: 20, stam: 40, at: 'tip', kb: 5 }, cd: [0.8, 1.5], w: 2, kb: 5, heavyHit: true },
      { id: 'sweep', dur: 1.95, act: [[0.83, 1.01]], dmg: 28, stam: 44, range: 3.3, track: 0.76, lunge: [[0.8, 0.98, 1.0]], cd: [0.9, 1.6], w: 1.5, kb: 7 },
    ],
  },
  // level 2: a spearman with no shield, all reach and lunge
  shula: {
    rig: 'shula', name: 'Śūlin', hp: 70, speed: 3.0, walk: 1.3, turn: 5.2, radius: 0.42, aggro: 10, poise: 32, tejas: 60, circle: [3.5, 4.8], hitR: 0.13,
    attacks: [
      { id: 'lunge', dur: 1.5, act: [[0.62, 0.8]], dmg: 21, stam: 26, range: 4.6, track: 0.56, lunge: [[0.56, 0.76, 2.5]], cd: [0.9, 1.7], w: 2.2, kb: 4.5 },
      { id: 'sweep', dur: 1.7, act: [[0.78, 0.96]], dmg: 16, stam: 30, range: 3.2, track: 0.72, lunge: [[0.74, 0.92, 0.8]], cd: [0.9, 1.6], w: 1.2, kb: 5 },
    ],
  },
  boss: {
    rig: 'boss', name: 'Dhūmrākṣa, the Smoke-Eyed', hp: 840, speed: 3.1, walk: 1.5, turn: 3.6, radius: 1.15, aggro: 99, poise: 170, tejas: 1200, circle: [4.6, 6.2], hitR: 0.4, heavy: true, boss: true, trail: 0xff7a3a,
    attacks: [
      { id: 'sweep', dur: 1.8, act: [[0.77, 0.96]], dmg: 27, stam: 46, range: 4.9, track: 0.4, lunge: [[0.72, 0.93, 0.95]], cd: [1.5, 2.15], w: 2, kb: 6.5 },
      { id: 'combo', dur: 2.55, act: [[0.77, 0.96], [1.47, 1.66]], dmg: 23, stam: 42, range: 4.9, track: 0.4, track2: [1.0, 1.16], lunge: [[0.72, 0.93, 0.95], [1.44, 1.63, 1.1]], cd: [1.7, 2.3], w: 1.5, kb: 6 },
      { id: 'slam', dur: 2.35, act: [[1.07, 1.21]], dmg: 34, stam: 70, range: 5.0, track: 0.68, lunge: [[1.04, 1.19, 0.85]], aoe: { t: 1.19, r: 2.6, dmg: 20, stam: 50, at: 'tip', kb: 6 }, cd: [1.4, 2.0], w: 1.7, kb: 6, heavyHit: true },
      { id: 'leap', dur: 2.3, act: [], range: 17, min: 7.5, track: 0.5, leap: [0.55, 1.15], air: [0.58, 1.1], aoe: { t: 1.15, r: 4.0, dmg: 30, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 3.2 },
      { id: 'stomp', dur: 1.2, act: [], range: 2.9, track: 0.1, aoe: { t: 0.55, r: 3.1, dmg: 13, stam: 34, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true },
      { id: 'wave', dur: 1.9, act: [[0.87, 1.0]], dmg: 24, stam: 44, range: 15, min: 4.5, track: 0.8, wave: 0.96, cd: [1.0, 1.6], w: 0, kb: 6, phase: 2 },
    ],
  },
  // level 2 boss: a trident's reach, three thrusts for three heads, and in the second half bolts out of a clear sky
  trishira: {
    rig: 'trishira', name: 'Triśiras, the Three-Headed', hp: 900, speed: 3.3, walk: 1.6, turn: 3.9, radius: 1.0, aggro: 99, poise: 180, tejas: 2000, circle: [5.0, 6.8], hitR: 0.34, heavy: true, boss: true, trail: 0x9fd0ff,
    attacks: [
      { id: 'thrust', dur: 1.7, act: [[0.74, 0.92]], dmg: 31, stam: 44, range: 6.6, track: 0.66, lunge: [[0.68, 0.88, 2.6]], cd: [0.9, 1.6], w: 2, kb: 7 },
      { id: 'triple', dur: 3.0, act: [[0.7, 0.86], [1.3, 1.46], [2.05, 2.24]], dmg: 22, stam: 34, range: 6.2, track: 0.62, track2: [0.92, 1.24], track3: [1.5, 1.98], lunge: [[0.64, 0.82, 2.0], [1.24, 1.42, 1.7], [1.98, 2.2, 2.6]], cd: [1.2, 1.9], w: 1.8, kb: 5 },
      { id: 'spin', dur: 2.2, act: [[0.94, 1.36]], dmg: 29, stam: 52, range: 4.4, track: 0.84, lunge: [[0.7, 0.9, 1.4]], spin: [0.94, 1.36, Math.PI * 2], cd: [1.0, 1.7], w: 1.7, kb: 8 },
      { id: 'plunge', dur: 2.4, act: [], range: 16, min: 7.2, track: 0.55, leap: [0.6, 1.2], air: [0.62, 1.15], aoe: { t: 1.2, r: 3.7, dmg: 36, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 3 },
      { id: 'butt', dur: 1.15, act: [], range: 2.8, track: 0.12, aoe: { t: 0.52, r: 3.0, dmg: 13, stam: 34, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true },
      { id: 'bolts', dur: 2.7, act: [], range: 24, min: 4.5, track: 2.2, bolts: [0.85, 1.25, 1.65], cd: [1.3, 1.9], w: 0, phase: 2 },
    ],
  },
};

// No foe waits within reach of a fire (note fb-0006). A level's placed foe nearer a fire than 12 m, or than its waking
// radius plus 6 m, starts instead at the nearest walkable spot that far out, about level with where it was put and
// at most 7 m from it. An archer keeps its perch, as does a foe with nowhere to go: those wake later instead, only
// once you are 6 m past the fire. Bosses, foes summoned in a fight and those woken only by script (aggro 0) stay.
export function keepFromFires(level, spawn, def) {
  const ag = spawn.aggroR ?? def.aggro, fires = level.shrines || [];
  if (!spawn.k || spawn.k === 'boss' || def.boss || !ag || ag > 30) return spawn;
  const gap = Math.max(12, ag + 6), short = (f) => gap - Math.hypot(spawn.x - f.pos.x, spawn.z - f.pos.z);
  const f = fires.reduce((a, b) => (short(b) > (a ? short(a) : 0) ? b : a), null);
  if (!f) return spawn;
  const y0 = level.height(spawn.x, spawn.z), r = def.radius + 0.2, base = Math.atan2(spawn.x - f.pos.x, spawn.z - f.pos.z);
  if (!def.stationary) for (let extra = 0; extra <= 6; extra += 1.5) for (const turn of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) {
    const a = base + turn, x = f.pos.x + Math.sin(a) * (gap + extra), z = f.pos.z + Math.cos(a) * (gap + extra);
    const moved = Math.hypot(x - spawn.x, z - spawn.z);
    if (moved > 7 || !level.inside(x, z, r) || Math.abs(level.height(x, z) - y0) > 1.2) continue;
    if (fires.some((g) => Math.hypot(x - g.pos.x, z - g.pos.z) < gap - 0.01)) continue;
    return Object.assign({}, spawn, { x, z, moved: Math.round(moved * 10) / 10 });
  }
  const d = Math.hypot(spawn.x - f.pos.x, spawn.z - f.pos.z), wake = Math.max(2.5, d - 6);
  return Object.assign({}, spawn, { aggroR: wake, moved: `wakes at ${wake.toFixed(1)} m, not ${ag}` });
}

export class Enemy {
  constructor(world, kind, spawn) {
    this.w = world; this.kind = kind; this.spawn = keepFromFires(world.level, spawn, EDEF[kind]);
    const tier = world.tier || { hp: 1, dmg: 1 }, base = EDEF[kind];
    this.def = base.boss || tier.hp === 1 ? base : Object.assign({}, base, { hp: Math.round(base.hp * tier.hp) });
    this.dmgK = base.boss ? 1 : tier.dmg;
    this.rig = this.makeRig(); world.scene.add(this.rig.root);
    this.clips = EC[this.def.rig] || {}; this.base = EB[this.def.rig];
    this.radius = this.def.radius; this.height = this.rig.height * 0.95;
    this.pos = new V3(); this.vel = new V3(); this.knock = new V3();
    this.pose = newPose(this.base); this.from = newPose(this.base); this.tgt = newPose(this.base);
    this.prevBase = new V3(); this.prevTip = new V3(); this.prevL0 = new V3(); this.prevL1 = new V3();
    this.prevShaftBase = this.rig.wShaftBase ? new V3() : null;
    this.prevArmR = this.rig.armR ? { shoulder: new V3(), elbow: new V3(), hand: new V3() } : null;
    this.prevArmL = this.rig.armL ? { shoulder: new V3(), elbow: new V3(), hand: new V3() } : null;
    this.trail = this.def.trail ? new Trail(world.scene, this.def.trail) : null;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.reset();
  }
  makeRig() { return new Rig(this.def.rig); }
  reset() {
    const s = this.spawn, d = this.def;
    this.pos.set(s.x, this.w.level.height(s.x, s.z), s.z); this.yaw = s.yaw ?? 0;
    this.vel.set(0, 0, 0); this.knock.set(0, 0, 0);
    this.hp = d.hp; this.poise = d.poise; this.guardHp = d.guard || 0; this.poiseT = 0;
    this.state = 'idle'; this.t = 0; this.ts = 1; this.dead = false; this.gone = false; this.aggro = false; this.active = false;
    this.alertSoon = null;
    this.cd = rand(0.2, 0.7); this.cur = null; this.next = null; this.pickT = 0; this.hasToken = false; this.airborne = false;
    this.ph = Math.random() * 6; this.speedN = 0; this.fade = 1; this.fadeDur = 0.1; this.stuckT = 0; this.sideT = 0; this.strafeT = rand(1, 3);
    this.phase = 1; this.stunned = false;
    this.rig.root.visible = true; this.rig.root.scale.setScalar(this.rig.scale); this.rig.setEyeGlow(1);
    copyPose(this.pose, this._idlePose());
    this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw; this.rig.apply(this.pose);
    if (this.w.tokens) this.w.tokens.delete(this);
  }
  _idlePose() { return this.spawn.idle === 'kneel' && this.clips.kneel && !this.aggro ? this.clips.kneel : this.base; }

  setState(s, fade = 0.12) {
    this.alertSoon = null; // a delayed shout belongs to the current idle state
    this.state = s; this.t = 0;
    copyPose(this.from, this.pose); this.from.bodyPitch = ((this.from.bodyPitch + 180) % 360 + 360) % 360 - 180;
    this.fade = 0; this.fadeDur = fade;
  }
  release() { if (this.hasToken) { this.w.tokens.delete(this); this.hasToken = false; } }

  alert(silent) {
    if (this.aggro || this.dead) return;
    this.aggro = true; this.setState('alert', 0.2);
    if (!silent) this.w.audio.growl(this.kind, false, this.def.voice);
    for (const e of this.w.enemies) if (!e.dead && !e.aggro && e.state === 'idle' && e.spawn.group != null && e.spawn.group === this.spawn.group) e.alertSoon = 0.25 + Math.random() * 0.5;
  }

  pick(dist) {
    const opts = [];
    for (const A of this.def.attacks) {
      if (A.phase && this.phase < A.phase) continue;
      if (A.min != null && (dist < A.min || dist > A.range)) continue;
      let w = A.w;
      if (A.close) w = dist < A.range ? 3.5 : 0;
      if (A.id === 'wave' || A.id === 'bolts') w = 2.6;
      if (A.id === this.lastId) w *= 0.45;
      if (w > 0) opts.push([A, w]);
    }
    if (!opts.length) return this.def.attacks[0];
    let tot = 0; for (const o of opts) tot += o[1];
    let r = Math.random() * tot;
    for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }

  startAttack(A, dist) {
    this.cur = A; this.lastId = A.id; this.next = null; this.atkSeq = (this.atkSeq || 0) + 1;
    this.hitDone = A.act.map(() => false); this.evDone = {};
    this.hadPrev = false;
    if (A.leap) this.leapDist = clamp(dist - (this.def.boss ? 2.2 : 1.3), 0.5, this.def.boss ? 15 : 6.5);
    if (!this.def.boss && !this.hasToken) { this.w.tokens.add(this); this.hasToken = true; }
    this.setState('attack', 0.14);
    this.w.audio.growl(this.kind, true, this.def.voice);
  }

  takeHit(h) {
    if (this.dead || this.gone) return 'none';
    const w = this.w, d = this.def;
    if (this.invulnerable) { w.fx.sparks(h.point, _a.copy(h.dir).multiplyScalar(-1), 6, 3, [0.8, 0.8, 1]); w.audio.block(0.6); return 'blocked'; }
    if (!this.aggro) { this.aggro = true; this.alertSoon = null; h = Object.assign({}, h, { dmg: h.dmg * 1.6, poise: 999 }); w.audio.crit(); }
    // shield guard (sentinel): frontal hits are absorbed until the guard breaks. def.wall keeps the shield up through
    // his own blows too; def.chip is the share of a turned blow that still gets through (0.15)
    if (d.guard && this.guardHp > 0 && (this.state === 'fight' || this.state === 'alert' || this.state === 'idle' || (d.wall && this.state === 'attack'))) {
      const frontal = -(h.dir.x * Math.sin(this.yaw) + h.dir.z * Math.cos(this.yaw)) > 0.25;
      if (frontal) {
        this.guardHp -= h.poise;
        w.fx.sparks(h.point, _a.copy(h.dir).multiplyScalar(-1), 16, 6, [1.8, 1.4, 0.8]); w.audio.block();
        this.knock.addScaledVector(h.dir, h.kb * 0.5);
        if (this.guardHp <= 0) { this.release(); this.setState('broken', 0.06); w.audio.guardBreak(); this.poise = d.poise; }
        else { this.hp -= h.dmg * (d.chip ?? 0.15); this.blockJolt = 1; }
        if (this.hp > 0) return 'blocked';
      }
    }
    const open = this.state === 'broken' || this.state === 'parried';
    let dmg = h.dmg * (open || this.stunned ? 1.3 : 1) * (this.dmgTaken ?? 1);
    this.hp -= dmg; if (!this.stunned && !open) this.poise -= h.poise; this.poiseT = 4;
    this.rig.flash = 1;
    w.fx.sparks(h.point, h.dir, h.heavy ? 22 : 13, h.heavy ? 8 : 6, [2.2, 1.0, 0.35]);
    w.fx.ash(h.point, h.dir, h.heavy ? 14 : 8, 4);
    w.audio.hit(h.heavy, d.heavy);
    this.knock.addScaledVector(h.dir, h.kb * (d.boss ? 0.12 : d.heavy ? 0.35 : 1));
    w.onEnemyHit(this, dmg);
    if (this.hp <= 0) { this.die(h.dir); return 'killed'; }
    if (this.poise <= 0) this.onPoiseBreak(h);
    return 'hit';
  }
  onPoiseBreak(h) {
    this.poise = this.def.poise; this.release(); this.airborne = false;
    if (this.state !== 'broken' && this.state !== 'parried') this.setState('stagger', 0.05);
    this.cd = Math.max(this.cd, rand(0.2, 0.6));
  }
  parried() { // the player's shield turned this blow: thrown open, a riposte away from a hard hit (player.js)
    this.release(); this.airborne = false;
    this.setState('parried', 0.05); this.parryT = 1.6;
  }
  die(dir) {
    this.dead = true; this.release(); this.airborne = false;
    this.setState('dead', 0.08); this.knock.addScaledVector(dir, 2.5);
    this.w.audio.enemyDie(this.kind, this.def.voice);
    this.w.onEnemyDeath(this);
    this.rig.setEyeGlow(0.25);
  }

  update(dt) {
    if (this.gone) return;
    const w = this.w, d = this.def, p = w.player, lv = w.level;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dist = Math.hypot(dx, dz), dy = p.pos.y - this.pos.y;
    this.active = dist < 52;
    this.rig.root.visible = this.active; // far rigs cost draw calls for nothing
    if (!this.active) return;
    this.t += dt * this.ts; this.cd -= dt;
    if (this.poiseT > 0) { this.poiseT -= dt; if (this.poiseT <= 0) this.poise = d.poise; }
    const toP = yawOf(dx, dz);
    let mvx = 0, mvz = 0;
    this.strafing = false;

    if (this.dead) {
      if (this.t > (d.boss ? 4.6 : 1.7)) {
        const k = (this.t - (d.boss ? 4.6 : 1.7)) / (d.boss ? 1.6 : 0.9);
        if (!this.crumbled) { this.crumbled = true; w.fx.crumble(this.rig, d.boss ? 260 : 60); }
        if (d.boss && Math.random() < 0.6) w.fx.crumble(this.rig, 6);
        this.rig.root.scale.setScalar(this.rig.scale * Math.max(0.02, 1 - k)); this.rig.root.position.y = this.pos.y - k * 0.3;
        if (k >= 1) { this.gone = true; this.rig.root.visible = false; this.crumbled = false; if (this.trail) this.trail.clear(); return; }
      }
    } else switch (this.state) {
      case 'idle': {
        if (this.spawn.hold) { this.alertSoon = null; break; } // a pack keeps this one out of the fight for now (level 12's captain is fought alone)
        if (this.alertSoon != null) { this.alertSoon -= dt; if (this.alertSoon <= 0) { this.alertSoon = null; this.alert(true); } }
        const R = this.spawn.aggroR ?? d.aggro, off = Math.abs(angDiff(this.yaw, toP));
        const far = !w.hard || d.stationary || d.heavy || this.spawn.idle === 'kneel' || w.hardSight === 'none' || w.hardSight === 'lone' && this.spawn.group != null ? R : R * (d.sight ?? SIGHT);
        const sees = dist >= R && dist < far && off < SIGHT_CONE && !byFire(lv, p.pos) && lv.sightClear(_eye.copy(this.pos).setY(this.pos.y + 1.4), _seen.copy(p.pos).setY(p.pos.y + 1.3));
        if (!p.dead && Math.abs(dy) < 2.7 && (sees || dist < R && (off < 1.9 || dist < R * 0.45 || p.sprinting))) this.alert();
        break;
      }
      case 'alert':
        this.yaw = turnToward(this.yaw, toP, d.turn * 1.5 * dt);
        if (this.t > (this.spawn.idle === 'kneel' ? 0.9 : 0.5)) this.setState('fight', 0.2);
        break;
      case 'fight': {
        if (p.dead || this.spawn.hold) { this.setState('return', 0.2); this.aggro = false; break; } // held: one already fighting walks home
        const home = Math.hypot(this.pos.x - this.spawn.x, this.pos.z - this.spawn.z);
        if (!d.boss && !d.stationary && home > (this.spawn.leash ?? 24) && dist > 6) { this.setState('return', 0.2); this.aggro = false; break; }
        if (d.stationary) {
          this.yaw = turnToward(this.yaw, toP, d.turn * dt);
          if (this.cd <= 0 && dist < d.attacks[0].range && Math.abs(dy) < 7) this.startAttack(d.attacks[0], dist);
          break;
        }
        this.pickT -= dt;
        if (!this.next || this.pickT <= 0) { this.next = this.pick(dist); this.pickT = 1.1; }
        const A = this.next, ready = this.cd <= 0 && (d.boss || this.hasToken || w.tokens.size < 2);
        const ferr = Math.abs(angDiff(this.yaw, toP));
        this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe *= -1; this.strafeT = rand(1.4, 3.4); }
        if (ready) {
          if (d.rear && ferr > 1.6 && Math.abs(dy) < 1.8) { // def.rear: the blow kept for one standing behind it, thrown only where its patch (cone) will reach
            const c = d.rear.cone, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
            if (Math.hypot(p.pos.x - this.pos.x - fx * c.off, p.pos.z - this.pos.z - fz * c.off) < c.r + p.radius - 0.2) { this.startAttack(d.rear, dist); break; }
          }
          if (dist <= A.range && ferr < 0.55 && Math.abs(dy) < 1.8) { this.startAttack(A, dist); break; }
          this.yaw = turnToward(this.yaw, toP, d.turn * dt);
          if (dist > A.range * 0.9) { const sp = d.speed * (this.ts > 1 ? 1.12 : 1); mvx = Math.sin(this.yaw) * sp; mvz = Math.cos(this.yaw) * sp; }
        } else {
          this.yaw = turnToward(this.yaw, toP, d.turn * dt);
          const c0 = d.circle[0], c1 = d.circle[1];
          const rad = dist > c1 + 2 ? 1 : dist > c1 ? 0.5 : dist < c0 ? -0.8 : 0;
          const sp = dist > c1 + 2 ? d.speed : d.walk;
          const fx = Math.sin(toP), fz = Math.cos(toP);
          const tang = dist < c1 + 2 ? this.strafe * 0.75 : 0;
          mvx = (fx * rad + fz * tang) * sp; mvz = (fz * rad - fx * tang) * sp;
          this.strafing = true;
        }
        // unstick: sidestep when blocked
        if (this.sideT > 0) { this.sideT -= dt; const s = this.sideDir, c = Math.cos(1.2 * s), sn = Math.sin(1.2 * s); const x = mvx * c - mvz * sn, z = mvx * sn + mvz * c; mvx = x; mvz = z; }
        break;
      }
      case 'attack': {
        const A = this.cur, t = this.t;
        if (t < A.track || (A.track2 && t >= A.track2[0] && t <= A.track2[1]) || (A.track3 && t >= A.track3[0] && t <= A.track3[1])) this.yaw = turnToward(this.yaw, toP, d.turn * (this.phase > 1 ? 1.25 : 1) * dt);
        let sp = 0;
        if (A.lunge) for (const L of A.lunge) if (t >= L[0] && t <= L[1]) {
          const reach = dist - this.radius - p.radius; // don't run through the player
          sp = (L[2] / (L[1] - L[0])) * this.ts * sat((reach - 0.2) / 0.6);
        }
        if (A.leap && t >= A.leap[0] && t <= A.leap[1]) sp = (this.leapDist / (A.leap[1] - A.leap[0])) * this.ts;
        if (A.charge && t >= A.charge[0] && t < A.charge[1]) sp = A.charge[2] * this.ts; // a run that does not stop for you (boar.js)
        this.airborne = !!(A.air && t >= A.air[0] && t <= A.air[1]);
        if (A.spin && t >= A.spin[0] && t <= A.spin[1]) this.yaw += (A.spin[2] / (A.spin[1] - A.spin[0])) * dt * this.ts; // a full turn with the weapon held out
        if (A.bolts) for (let i = 0; i < A.bolts.length; i++) if (!this.evDone['b' + i] && t >= A.bolts[i]) { this.evDone['b' + i] = true; this._bolt(i); }
        mvx = Math.sin(this.yaw) * sp; mvz = Math.cos(this.yaw) * sp;
        if (A.shootAt && !this.evDone.shoot && t >= A.shootAt) { this.evDone.shoot = true; this._shoot(); }
        if (A.wave && !this.evDone.wave && t >= A.wave) { this.evDone.wave = true; w.proj.wave(this.rig.wTip, this.yaw, this.pos.y, this); w.audio.fireWave(); }
        if (A.aoe && !this.evDone.aoe && t >= A.aoe.t) { this.evDone.aoe = true; this._aoe(A.aoe); }
        if (A.act.length && !this.evDone.wh && t >= A.act[0][0] - 0.04) { this.evDone.wh = true; w.audio.whoosh(d.heavy ? 1.9 : 1.2, true); }
        if (A.act.length > 1 && !this.evDone.wh2 && t >= A.act[1][0] - 0.04) { this.evDone.wh2 = true; w.audio.whoosh(d.heavy ? 1.9 : 1.2, true); }
        if (t >= A.dur) {
          this.release(); this.airborne = false;
          this.cd = rand(A.cd[0], A.cd[1]) * (this.phase > 1 ? 0.72 : 1);
          this.setState('fight', 0.18);
        }
        break;
      }
      case 'stagger': if (this.t >= 0.62) this.setState('fight', 0.12); break;
      case 'broken': if (this.t >= 1.6) { this.guardHp = d.guard; this.setState('fight', 0.15); } break;
      case 'parried': if (this.t >= this.parryT) { this.poise = d.poise; this.cd = Math.max(this.cd, rand(0.3, 0.7)); this.setState('fight', 0.15); } break;
      case 'return': {
        const hx = this.spawn.x - this.pos.x, hz = this.spawn.z - this.pos.z, hd = Math.hypot(hx, hz);
        this.hp = Math.min(d.hp, this.hp + d.hp * 0.3 * dt);
        if (!p.dead && !this.spawn.hold && dist < d.aggro * 0.6 && Math.abs(dy) < 2.5) { this.aggro = true; this.setState('fight', 0.2); break; }
        if (hd < 0.4) { this.yaw = turnToward(this.yaw, this.spawn.yaw ?? 0, 4 * dt); if (Math.abs(angDiff(this.yaw, this.spawn.yaw ?? 0)) < 0.1) this.setState('idle', 0.3); }
        else { this.yaw = turnToward(this.yaw, yawOf(hx, hz), d.turn * dt); mvx = Math.sin(this.yaw) * d.walk * 1.4; mvz = Math.cos(this.yaw) * d.walk * 1.4; }
        break;
      }
      default: this.updateExtra(dt, dist, toP); break;
    }

    // ---- motion ----
    const k = 1 - Math.exp(-12 * dt);
    this.vel.x += (mvx - this.vel.x) * k; this.vel.z += (mvz - this.vel.z) * k;
    if (this.state === 'attack') { this.vel.x = mvx; this.vel.z = mvz; }
    const kf = Math.exp(-7 * dt); this.knock.x *= kf; this.knock.z *= kf;
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += (this.vel.x + this.knock.x) * dt; this.pos.z += (this.vel.z + this.knock.z) * dt;
    if (!this.dead && !this.airborne) {
      for (const e of w.enemies) {
        if (e === this || e.dead || !e.active || e.gone) continue;
        const ex = this.pos.x - e.pos.x, ez = this.pos.z - e.pos.z, m = this.radius + e.radius + 0.15, d2 = ex * ex + ez * ez;
        if (d2 < m * m && d2 > 1e-6) { const dd = Math.sqrt(d2), push = (m - dd) * (d.heavy ? 0.1 : 0.5); this.pos.x += ex / dd * push; this.pos.z += ez / dd * push; }
      }
      if (!d.heavy) {
        const m = this.radius + p.radius, ex = this.pos.x - p.pos.x, ez = this.pos.z - p.pos.z, d2 = ex * ex + ez * ez;
        if (d2 < m * m && d2 > 1e-6 && Math.abs(dy) < 1.5) { const dd = Math.sqrt(d2), push = (m - dd) * 0.4; this.pos.x += ex / dd * push; this.pos.z += ez / dd * push; }
      }
    }
    if (d.boss) { // a boss never leaves its arena
      const AR = lv.arena, ax = this.pos.x - AR.x, az = this.pos.z - AR.z, ad = Math.hypot(ax, az), mr = AR.r - this.radius - 0.2;
      if (ad > mr) { this.pos.x = AR.x + ax / ad * mr; this.pos.z = AR.z + az / ad * mr; }
    } else lv.resolve(this.pos, this.radius);
    this.pos.y = damp(this.pos.y, lv.height(this.pos.x, this.pos.z), 18, dt);
    const want = Math.hypot(mvx, mvz) * dt, got = Math.hypot(this.pos.x - ox, this.pos.z - oz);
    if (this.state === 'fight' && want > 0.004 && got < want * 0.35) { this.stuckT += dt; if (this.stuckT > 0.45) { this.stuckT = 0; this.sideT = 0.9; this.sideDir = Math.random() < 0.5 ? 1 : -1; } } else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);

    this._animate(dt, got / Math.max(dt, 1e-4));
    if (this.state === 'attack' && !this.dead) this._hits(dist, dy);
    else this.hadPrev = false;
  }
  updateExtra() {}

  _arrowAim(from, dir) {
    const p = this.w.player;
    from.copy(this.rig.handL); from.y += 0.05;
    const tof = from.distanceTo(p.pos) / 24;
    dir.copy(p.pos); dir.y += 1.05; dir.x += p.vel.x * tof * 0.75; dir.z += p.vel.z * tof * 0.75;
    return dir.sub(from).normalize();
  }
  _shoot(damage = 14) {
    this._arrowAim(_a, _b);
    this.w.proj.arrow(_a, _b, 24, damage * this.dmgK, this);
    this.w.audio.bow();
  }
  _aoe(o) {
    const w = this.w, p = w.player;
    const c = o.at === 'tip' ? _g.copy(this.rig.wTip) : _g.copy(this.pos);
    c.y = w.level.height(c.x, c.z);
    w.fx.ring(c, o.r, 50); w.fx.sparks(_a.set(c.x, c.y + 0.2, c.z), _b.set(0, 1, 0), 26, 7, [2, 1.1, 0.4]);
    if (w.level.wet(c.x, c.z)) for (let i = 0; i < 5; i++) w.fx.splash(_a.set(c.x + (Math.random() - 0.5) * o.r, c.y, c.z + (Math.random() - 0.5) * o.r), 7);
    w.audio.slam(o.r); w.shake(clamp(0.9 - c.distanceTo(p.pos) * 0.04, 0.2, 0.9));
    const dd = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
    if (dd < o.r + p.radius * 0.5 && Math.abs(p.pos.y - c.y) < 1.6) {
      _d.set(p.pos.x - c.x, 0, p.pos.z - c.z); if (_d.lengthSq() < 1e-4) _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _d.normalize();
      p.takeHit({ dmg: o.dmg * this.dmgK, stam: o.stam, dir: _d, kb: o.kb, heavy: !!o.heavyHit, from: this });
    }
  }
  _hits(dist, dy) {
    this.trail?.sample(this.rig.wBase, this.rig.wTip, this._trailLive('R'));
    this._meleeHits(dist, dy);
  }
  _trailLive(hand) {
    const { act, hands } = this.cur;
    return act.some(([start, end], i) => {
      const strike = hands?.[i] ?? 'R';
      return (strike === hand || strike === 'B') && this.t >= start - 0.06 && this.t <= end + 0.08;
    });
  }
  _meleeHits(dist, dy) {
    const A = this.cur, t = this.t, rig = this.rig, w = this.w, p = w.player, d = this.def;
    const shaft = rig.wShaftBaseOff != null;
    let liveIdx = -1;
    for (let i = 0; i < A.act.length; i++) if (t >= A.act[i][0] && t <= A.act[i][1]) liveIdx = i;
    if (liveIdx >= 0 && !this.hitDone[liveIdx] && this.hadPrev && dist < 9 && Math.abs(dy) < 2.5) {
      const hand = A.hands ? A.hands[liveIdx] : 'R';
      _p0.copy(p.pos); _p0.y += 0.15; _p1.copy(p.pos); _p1.y += p.state === 'roll' ? 0.9 : p.height;
      let hit = false; const R = p.radius + d.hitR;
      for (let k = 1; k <= 4 && !hit; k++) {
        const u = k / 4;
        if (hand !== 'L') {
          hit = sweptContact(this.prevBase, rig.wBase, this.prevTip, rig.wTip, u, R)
            || (shaft && sweptContact(this.prevShaftBase, rig.wShaftBase, this.prevBase, rig.wBase, u, p.radius + 0.04 * rig.scale))
            || this._armContact(this.prevArmR, rig.armR, rig.handR, u);
        }
        if (!hit && hand !== 'R') {
          hit = sweptContact(this.prevL0, rig.handL, this.prevL1, rig.lTip, u, R)
            || this._armContact(this.prevArmL, rig.armL, rig.handL, u);
        }
      }
      if (!hit && hand !== 'R') hit = shieldContact(rig.shield, p.radius);
      if (hit) {
        _d.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize();
        const parryable = A.parry ?? (!d.boss && !d.heavy && !d.quad && !A.heavyHit && !A.unblockable); // A.parry: a blow of a big foe's that a shield can turn all the same (Cikṣura's sword)
        const res = p.takeHit({ dmg: A.dmg * this.dmgK, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, parryable, from: this });
        if (res !== 'dodged') this.hitDone[liveIdx] = true;
        if (res === 'blocked' && d.bounce) { this.release(); this.setState('stagger', 0.05); this.cd = rand(0.5, 1.0); this.knock.addScaledVector(_d, -2.5); }
        if (res === 'hit' || res === 'dead') w.onPlayerHit(this, A);
      }
    }
    this.prevBase.copy(rig.wBase); this.prevTip.copy(rig.wTip); this.prevL0.copy(rig.handL); this.prevL1.copy(rig.lTip);
    if (shaft) this.prevShaftBase.copy(rig.wShaftBase);
    rememberArm(this.prevArmR, rig.armR, rig.handR);
    rememberArm(this.prevArmL, rig.armL, rig.handL);
    this.hadPrev = true;
  }
  _armContact(prev, arm, hand, u) {
    if (!prev) return false;
    // Match the thickness of the skinned upper arm and forearm.
    const size = this.rig.K.limb * this.rig.scale, radius = this.w.player.radius;
    return sweptContact(prev.shoulder, arm.shoulderPos, prev.elbow, arm.elbowPos, u, radius + 0.07 * size)
      || sweptContact(prev.elbow, arm.elbowPos, prev.hand, hand, u, radius + 0.05 * size);
  }

  _animate(dt, speed) {
    const P = this.tgt, rig = this.rig, d = this.def, C = this.clips;
    switch (this.state) {
      case 'idle': copyPose(P, this._idlePose()); { const b = Math.sin(this.w.time * 1.3 + this.ph); P.spPitch += b * 1.5; P.hipY += b * 0.006; P.hdYaw += Math.sin(this.w.time * 0.4 + this.ph) * 8; } break;
      case 'alert': copyPose(P, this.base); P.spPitch -= 8; P.hdPitch -= 10; break;
      case 'fight': case 'return': {
        const runS = Math.max(d.speed, 0.1), sn = sat(speed / runS);
        this.speedN = damp(this.speedN, sn, 10, dt);
        this.ph += (speed / lerp(1.1, 2.3, this.speedN)) * Math.PI * 2 * dt;
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = Math.hypot(this.vel.x, this.vel.z) || 1;
        locoPose(P, this.base, this.ph, this.speedN, (this.vel.x * c - this.vel.z * s) / sp, (this.vel.x * s + this.vel.z * c) / sp, 0, d.guard ? 0.3 : 1);
        const b = Math.sin(this.w.time * 2.1 + this.ph * 0.1); P.spPitch += b * 1.5;
        if (this.blockJolt > 0) { this.blockJolt = Math.max(0, this.blockJolt - dt * 5); P.hipZ -= this.blockJolt * 0.12; P.lR -= this.blockJolt * 0.1; }
        break;
      }
      case 'attack': sample(C[this.cur.clip ?? this.cur.id], this.t, P); break;
      case 'stagger': sample(C.stag, this.t, P); break;
      case 'broken': sample(C.broken, this.t, P); break;
      case 'parried': if (C.broken) sample(C.broken, this.t, P); else sample(C.stag, Math.min(this.t * 0.3, 0.3), P); break; // a stagger held open
      case 'dead': sample(C.death, this.t, P); break;
      default: this.animExtra(P); break;
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / Math.max(0.001, this.fadeDur)); lerpPose(this.pose, this.from, P, smooth(this.fade)); }
    else copyPose(this.pose, P);
    rig.root.position.x = this.pos.x; rig.root.position.z = this.pos.z; if (!this.dead || this.t < 1.7) rig.root.position.y = this.pos.y;
    rig.root.rotation.y = this.yaw;
    const aiming = rig.archerBow && this.state === 'attack' && this.cur.shootAt;
    const draw = aiming ? smooth(sat(this.t / 0.2)) * (1 - smooth(sat((this.t - this.cur.shootAt) / 0.14))) : 0;
    rig.apply(this.pose, aiming ? this._arrowAim(_a, _b) : null, draw, aiming && !this.evDone.shoot);
    rig.updateFlash(dt);
    if (this.trail) this.trail.update(dt);
    if (!this.dead) {
      let glow = 1;
      if (this.state === 'attack' && this.cur.act.length && this.t < this.cur.act[0][0]) glow = 1 + 2.2 * sat(this.t / this.cur.act[0][0]);
      else if (this.state === 'alert') glow = 2;
      else if (this.state === 'idle') glow = 0.7;
      rig.setEyeGlow(glow);
    }
  }
  animExtra(P) { copyPose(P, this.base); }
}

export class Boss extends Enemy {
  reset() {
    super.reset();
    this.state = 'sit'; this.awake = false; this.invulnerable = true; this.fireT = 0;
    if (this.clips.sit) { copyPose(this.pose, this.clips.sit); this.rig.apply(this.pose); }
  }
  wake() { if (this.awake) return; this.awake = true; this.aggro = true; this.setState('rise', 0.3); }
  pick(dist) {
    const p = this.w.player;
    const behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.7 || (behind && dist < 3.6)) && this.lastId !== 'stomp' && Math.random() < 0.75) return this.def.attacks[4];
    return super.pick(dist);
  }
  takeHit(h) {
    const r = super.takeHit(h);
    if (!this.dead && this.phase === 1 && this.hp <= this.def.hp * 0.52 && this.state !== 'roar') {
      this.phase = 2; this.release(); this.setState('roar', 0.15); this.stunned = false; this.dmgTaken = 0.35; this.poise = this.def.poise;
      this.evRoar = false; this.w.onBossPhase(2);
    }
    return r;
  }
  onPoiseBreak() {
    if (this.state === 'roar' || this.state === 'rise') { this.poise = this.def.poise; return; }
    this.poise = this.def.poise * (this.phase > 1 ? 1.15 : 1); this.stunned = true; this.airborne = false; this.stunDur = 0;
    this.setState('stun', 0.08); this.w.audio.guardBreak(); this.w.shake(0.5); this.w.onBossStun();
  }
  updateExtra(dt, dist, toP) {
    const w = this.w;
    if (this.state === 'rise') {
      if (!this.evRise && this.t > 2.45) { this.evRise = true; w.audio.roar(); w.shake(0.7); w.fx.ring(this.pos, 5, 60); }
      if (this.t >= 3.9) { this.invulnerable = false; this.evRise = false; this.cd = 0.3; this.setState('fight', 0.2); }
    } else if (this.state === 'roar') {
      if (!this.evRoar && this.t > 0.7) {
        this.evRoar = true; w.audio.roar(); w.shake(1); w.fx.ring(this.pos, 7, 80); this.ts = 1.14;
        const p = w.player, dd = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        if (dd < 6.5) { _d.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize(); p.takeHit({ dmg: 6, stam: 30, dir: _d, kb: 11, from: this, attackId: 'roar' }); }
      }
      if (this.t >= 2.5) { this.dmgTaken = 1; this.cd = 0.2; this.setState('fight', 0.2); }
    } else if (this.state === 'stun') {
      if (this.t >= (this.stunDur || 2.9)) { this.stunned = false; this.cd = 0.25; this.poise = this.def.poise * (this.phase > 1 ? 1.15 : 1); this.setState('fight', 0.15); }
    } else if (this.state === 'sit') {
      this.fireT += dt;
    }
  }
  animExtra(P) {
    const C = this.clips;
    if (this.state === 'sit') { copyPose(P, C.sit); P.spPitch += Math.sin(this.w.time * 0.8) * 1.5; }
    else if (this.state === 'rise') sample(C.rise, this.t, P);
    else if (this.state === 'roar') sample(C.roar, this.t, P);
    else if (this.state === 'stun') sample(C.stun, this.t, P);
    else copyPose(P, this.base);
  }
  update(dt) { super.update(dt); if (!this.gone && this.active) this.aura(dt); }
  aura(dt) { // smoke pours from the eyes; in phase 2 the blade burns
    const w = this.w, rig = this.rig;
    if (!this.dead && Math.random() < dt * (this.awake ? 16 : 5)) { _a.copy(rig.headPos); w.fx.smoke(_a, 0.5, 0.42, 0.22); }
    if (this.phase > 1 && !this.dead) {
      for (let i = 0; i < 2; i++) { _a.lerpVectors(rig.wBase, rig.wTip, Math.random()); w.fx.fire(_a, 0.55, dt, 55); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff5a1a, intensity: 40, dist: 20, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.lerpVectors(rig.wBase, rig.wTip, 0.6);
    } else if (this.bladeLight) this.bladeLight.on = false;
  }
}

// Triśiras: stands with his back to the stair until you step onto the penance ground.
export class Trishira extends Boss {
  updateExtra(dt, dist, toP) {
    if (this.state === 'rise' && this.t > 0.8 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.9 * dt); // turns to face you
    super.updateExtra(dt, dist, toP);
  }
  aura(dt) { // in phase 2 the trident crackles
    const w = this.w, rig = this.rig;
    if (this.phase > 1 && !this.dead) {
      if (Math.random() < dt * 40) { _a.lerpVectors(rig.wBase, rig.wTip, 0.3 + Math.random() * 0.7); w.fx.sparks(_a, _b.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5), 2, 3, [0.9, 1.4, 3.0]); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0x7ab8ff, intensity: 34, dist: 20, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.lerpVectors(rig.wBase, rig.wTip, 0.85);
    } else if (this.bladeLight) this.bladeLight.on = false;
  }
  _bolt(i) { // marks the ground where you stand; the sky strikes it a breath later
    const w = this.w, p = w.player, AR = w.level.arena;
    let x = p.pos.x + p.vel.x * 0.22, z = p.pos.z + p.vel.z * 0.22;
    const dx = x - AR.x, dz = z - AR.z, d = Math.hypot(dx, dz);
    if (d > AR.r - 0.5) { x = AR.x + dx / d * (AR.r - 0.5); z = AR.z + dz / d * (AR.r - 0.5); }
    w.proj.bolt(x, w.level.height(x, z), z, 0.95, 2.3, 29, this);
    if (i === 0) w.audio.charge();
  }
}
export const BOSSES = { boss: Boss, trishira: Trishira }; // boar.js adds the third
export const KLASS = {};                                  // kinds that need their own class (the rest are plain Enemy)

// ---------------- projectiles ----------------
export class Projectiles {
  constructor(world) {
    this.w = world; this.list = [];
    this.geo = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4); this.geo.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 1, emissive: 0x331105 });
  }
  // A projectile can hit after its owner has started another move. Keep the launch attack for the recorder.
  arrow(from, dir, speed, dmg, owner, attackId = owner?.cur?.id) {
    const m = new THREE.Mesh(this.geo, this.mat); m.position.copy(from); m.lookAt(_g.copy(from).add(dir)); this.w.scene.add(m);
    this.list.push({ kind: 'arrow', pos: from.clone(), prev: from.clone(), vel: dir.clone().multiplyScalar(speed), life: 2.2, dmg, mesh: m, owner, attackId });
  }
  wave(from, yaw, y, owner) {
    this.list.push({ kind: 'wave', owner, attackId: 'wave', pos: new V3(from.x, y, from.z), dir: new V3(Math.sin(yaw), 0, Math.cos(yaw)), life: 1.25, hit: false });
  }
  bolt(x, y, z, delay, r, dmg, owner) { this.list.push({ kind: 'bolt', owner, attackId: 'bolts', pos: new V3(x, y, z), life: delay, r, dmg }); }
  clear() { for (const p of this.list) { if (p.mesh) this.w.scene.remove(p.mesh); if (p.light) this.w.fx.removeLight(p.light); } this.list.length = 0; }
  update(dt) {
    const w = this.w, pl = w.player, L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.life -= dt; let dead = p.life <= 0;
      if (p.kind === 'arrow') {
        p.prev.copy(p.pos); p.vel.y -= 2.2 * dt; p.pos.addScaledVector(p.vel, dt);
        const cover = dead ? null : w.level.arrowCoverFraction?.(p.prev, p.pos);
        if (cover != null) p.pos.lerp(p.prev, 1 - cover);
        p.mesh.position.copy(p.pos); p.mesh.lookAt(_g.copy(p.pos).add(p.vel));
        if (Math.random() < dt * 60) w.fx.add.spawn({ x: p.pos.x, y: p.pos.y, z: p.pos.z, life: 0.3, s0: 0.14, s1: 0.02, r: 1.6, g: 0.6, b: 0.15, a: 0.9 });
        _p0.copy(pl.pos); _p0.y += 0.15; _p1.copy(pl.pos); _p1.y += pl.state === 'roll' ? 0.9 : pl.height;
        if (!dead && segSegDist(p.prev, p.pos, _p0, _p1, _hit) < pl.radius + 0.08) {
          _d.copy(p.vel); _d.y = 0; _d.normalize();
          const res = pl.takeHit({ dmg: p.dmg, stam: 16, dir: _d, kb: 2.2, from: p.owner, attackId: p.attackId });
          if (res !== 'dodged') dead = true;
        }
        if (!dead && (cover != null || p.pos.y < w.level.height(p.pos.x, p.pos.z) + 0.03 || w.level.walkSd(p.pos.x, p.pos.z) > 0.9 || w.level.arrowStop(p.pos.x, p.pos.y, p.pos.z))) { dead = true; w.fx.sparks(p.pos, _d.set(0, 1, 0), 4, 2, [1.4, 0.8, 0.4]); }
      } else if (p.kind === 'flash') {
        p.light.intensity = 150 * Math.max(0, p.life / 0.22);
      } else if (p.kind === 'bolt') {
        // the mark: a ring of pale sparks that tightens as the strike nears
        for (let k = 0; k < 5; k++) { const a = Math.random() * 6.283, rr = p.r * (0.55 + 0.45 * Math.min(1, p.life / 0.6)); w.fx.add.spawn({ x: p.pos.x + Math.cos(a) * rr, y: p.pos.y + 0.08, z: p.pos.z + Math.sin(a) * rr, vy: 0.6 + Math.random(), life: 0.22, s0: 0.16, s1: 0.03, r: 0.8, g: 1.3, b: 3.0, a: 0.9 }); }
        if (Math.random() < dt * 30) w.fx.glow({ x: p.pos.x, y: p.pos.y + 0.15, z: p.pos.z }, p.r * 1.3, 0.25, 0.45, 1.1, 0.16, 0.35);
        if (dead && !w.bossDead) {
          let bx = p.pos.x, bz = p.pos.z; // the strike: a jagged column, a flash, a ring of dust
          for (let k = 0; k < 22; k++) { const y = p.pos.y + k * 0.8; bx += (Math.random() - 0.5) * 0.55; bz += (Math.random() - 0.5) * 0.55; w.fx.add.spawn({ x: k ? bx : p.pos.x, y, z: k ? bz : p.pos.z, life: 0.16 + Math.random() * 0.1, s0: 0.6, s1: 0.12, r: 1.3, g: 1.8, b: 3.4, a: 1 }); }
          w.fx.glow({ x: p.pos.x, y: p.pos.y + 0.5, z: p.pos.z }, 2.6, 0.7, 1.0, 2.2, 0.16, 0.6);
          w.fx.ring(p.pos, p.r, 40); w.fx.sparks(_a.set(p.pos.x, p.pos.y + 0.2, p.pos.z), _b.set(0, 1, 0), 30, 9, [1.0, 1.5, 3.2]);
          L.push({ kind: 'flash', pos: p.pos.clone(), life: 0.22, light: w.fx.addLight({ pos: new V3(p.pos.x, p.pos.y + 2.5, p.pos.z), color: 0xa8d0ff, intensity: 150, dist: 40, on: true, prio: 6 }) });
          w.audio.thunder(); w.shake(clamp(0.75 - p.pos.distanceTo(pl.pos) * 0.04, 0.15, 0.75));
          const dd = Math.hypot(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z);
          if (dd < p.r + pl.radius * 0.5 && Math.abs(pl.pos.y - p.pos.y) < 1.6) {
            _d.set(pl.pos.x - p.pos.x, 0, pl.pos.z - p.pos.z); if (_d.lengthSq() < 1e-4) _d.set(1, 0, 0); _d.normalize();
            pl.takeHit({ dmg: p.dmg, stam: 40, dir: _d, kb: 5, from: p.owner, attackId: p.attackId });
          }
        }
      } else {
        p.pos.addScaledVector(p.dir, 13.5 * dt);
        const sx = -p.dir.z, sz = p.dir.x;
        for (let k = 0; k < 5; k++) { const o = (Math.random() - 0.5) * 2.6; w.fx.fire(_a.set(p.pos.x + sx * o, p.pos.y + 0.1, p.pos.z + sz * o), 1.5, dt, 40); }
        if (!p.light) p.light = w.fx.addLight({ pos: new V3(), color: 0xff6a22, intensity: 50, dist: 16, on: true, prio: 2.5 });
        p.light.pos.set(p.pos.x, p.pos.y + 1, p.pos.z);
        const rx = pl.pos.x - p.pos.x, rz = pl.pos.z - p.pos.z, along = rx * p.dir.x + rz * p.dir.z, side = Math.abs(rx * sx + rz * sz);
        if (!p.hit && Math.abs(along) < 0.9 && side < 1.7 && Math.abs(pl.pos.y - p.pos.y) < 1.6) {
          const res = pl.takeHit({ dmg: 22, stam: 46, dir: p.dir, kb: 6, from: p.owner, attackId: p.attackId });
          if (res !== 'dodged') p.hit = true;
        }
        if (Math.hypot(p.pos.x - w.level.arena.x, p.pos.z - w.level.arena.z) > w.level.arena.r + 1.5) dead = true;
      }
      if (dead) { if (p.mesh) w.scene.remove(p.mesh); if (p.light) w.fx.removeLight(p.light); L.splice(i, 1); }
    }
  }
}
