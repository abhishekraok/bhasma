// Raktabīja, and what grows from his blood. In the text every drop of his blood that reaches the ground stands up as
// another of him. Here: each wound throws seeds of blood; a seed that lands on rock is a pool, and out of the pool,
// a breath later, rises a lesser copy of him (a raktaja, "blood-born"), up to a cap. A seed that falls in the river
// grows nothing: the lower third of his rock is shallows, and that is where he should be fought.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from '../enemies.js';
import { KINDS, Rig, ball, std, mergeJointMeshes } from '../rig.js';
import { seedKingHead, bloodBornHead, seedKingDress, bloodBornDress } from './sculpt.js';
import { EB, EC, clip, sample, R, P, stag, death } from '../anims.js';
import { sat, smooth, clamp, lerp, angDiff, yawOf, turnToward } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

// ---------------- looks ----------------
KINDS.raktabija = {
  scale: 2.15, limb: 1.3, torso: 1.3, shoulder: 1.36, arm: 1.08, leg: 0.98, hunch: 8,
  skin: 0x5c2a24, cloth: 0x8e1c1c, cloth2: 0x241014, gold: 0xd9a441, steel: 0x5e5652, hair: 0x0a0808, eye: 0xff5a40,
  weapon: 'gada', shield: null, head: 'crown', boss: true, dhoti: 0.9, look: { head: seedKingHead, costume: seedKingDress },
};
KINDS.raktaja = { // the same man, smaller, and made of what ran out of him
  scale: 1.28, limb: 1.15, torso: 1.15, shoulder: 1.2, arm: 1.06, leg: 0.98, hunch: 16,
  skin: 0x7a1612, cloth: 0x4a0c0e, cloth2: 0x2a0a0c, gold: 0x8a5a2a, steel: 0x4a2a26, hair: 0x140404, eye: 0xff8a60,
  weapon: 'gada', shield: null, head: 'tusked', ragged: true, look: { head: bloodBornHead, costume: bloodBornDress },
};
EB.raktabija = P(Object.assign({}, EB.boss, { rAz: 50, rEl: -46, rR: 0.86, bAz: 160, bEl: 40 })); // the mace over his shoulder
EB.raktaja = P(Object.assign({}, EB.boss, { hipY: -0.14, spPitch: 10, rAz: 46, rEl: -50, bAz: 150, bEl: 20 }));
{
  const C0 = EC.boss, b = EB.raktabija, base = { base: b };
  EC.raktabija = {
    stag: stag(b), death: C0.death, sit: C0.sit, rise: C0.rise, roar: C0.roar, stun: C0.stun,
    sweep: C0.sweep, combo: C0.combo, slam: C0.slam, leap: C0.leap, stomp: C0.stomp,
    whirl: clip([ // the mace swung out level, and the whole of him goes round once
      { t: 0.4, e: 'out', hipYaw: -30, spYaw: -42, hdYaw: 62, hipY: -0.3, spPitch: 14, rAz: 124, rEl: -18, rR: 0.88, bAz: 150, bEl: -6, lAz: -20, lEl: -8, lR: 0.7, fLx: 0.3, fRx: -0.3 },
      { t: 0.86, e: 'io', spYaw: -50, rAz: 132 },
      { t: 0.96, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 84, rEl: -26, rR: 1.0, bAz: 90, bEl: -10, lAz: 80, lEl: -4, lR: 0.9 },
      { t: 1.36, e: 'lin' },
      { t: 1.62, e: 'out', hipYaw: 14, spYaw: 40, hdYaw: -40, rAz: 20, rEl: -30, bAz: -30, bEl: -12, lAz: 30, lEl: -40, lR: 0.8 },
      R(2.2, b),
    ], base),
  };
  const c = EB.raktaja;
  EC.raktaja = { stag: stag(c), death: death(c), sweep: C0.sweep, slam: C0.slam,
    rise: clip([ // up out of the pool: crouched, then standing
      Object.assign({ t: 0, e: 'lin' }, C0.sit, { hipY: -0.6, spPitch: 40, hdPitch: 30 }),
      { t: 0.7, e: 'io', hipY: -0.3, spPitch: 20, hdPitch: 0 },
      { t: 1.2, e: 'out', hipY: -0.14, spPitch: -10, hdPitch: -20, rAz: 70, rEl: 10, lAz: 70, lEl: 10, lR: 0.9 },
      R(1.5, c),
    ], { base: c }) };
}

// ---------------- numbers ----------------
// He arrives at a level-19 player: 316 health, damage x1.9. The quick mace blows leave room for a blood-born copy to join in.
EDEF.raktabija = {
  rig: 'raktabija', name: 'Raktabīja, the Blood-Seed', hp: 2100, speed: 3.0, walk: 1.5, turn: 3.5, radius: 1.15, aggro: 99, poise: 200, tejas: 4200,
  circle: [4.8, 6.4], hitR: 0.42, heavy: true, boss: true, trail: 0xff4a3a, voice: [42, true],
  attacks: [
    { id: 'sweep', dur: 1.8, act: [[0.77, 0.96]], dmg: 35, stam: 50, range: 5.7, track: 0.68, lunge: [[0.72, 0.93, 1.6]], cd: [1.55, 2.25], w: 2, kb: 7 },
    { id: 'combo', dur: 2.55, act: [[0.77, 0.96], [1.47, 1.66]], dmg: 28, stam: 44, range: 5.7, track: 0.68, track2: [1.0, 1.42], lunge: [[0.72, 0.93, 1.6], [1.44, 1.63, 1.8]], cd: [1.65, 2.35], w: 1.8, kb: 6.5 },
    { id: 'slam', dur: 2.35, act: [[1.07, 1.21]], dmg: 67, stam: 75, range: 5.4, track: 0.96, lunge: [[1.04, 1.19, 1.3]], aoe: { t: 1.19, r: 2.8, dmg: 40, stam: 50, at: 'tip', kb: 6 }, cd: [1.35, 2.05], w: 1.6, kb: 6, heavyHit: true },
    { id: 'leap', dur: 2.3, act: [], range: 17, min: 7.5, track: 0.5, leap: [0.55, 1.15], air: [0.58, 1.1], aoe: { t: 1.15, r: 4.0, dmg: 80, stam: 70, at: 'self', kb: 7, heavyHit: true }, cd: [1.0, 1.6], w: 3 },
    { id: 'stomp', dur: 1.2, act: [], range: 2.9, track: 0.1, aoe: { t: 0.55, r: 3.2, dmg: 28, stam: 34, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true },
    { id: 'whirl', dur: 2.2, act: [[0.94, 1.36]], dmg: 62, stam: 52, range: 5.0, track: 0.84, lunge: [[0.7, 0.9, 1.4]], spin: [0.94, 1.36, Math.PI * 2], cd: [1.0, 1.7], w: 1.6, kb: 8, phase: 2, fling: 1.36 },
  ],
};
EDEF.raktaja = {
  rig: 'raktaja', name: 'Raktaja', hp: 30, speed: 2.6, walk: 1.3, turn: 4.6, radius: 0.5, aggro: 60, poise: 18, tejas: 0, circle: [2.8, 4.0], hitR: 0.2, voice: [74, false],
  attacks: [
    { id: 'sweep', dur: 1.8, act: [[0.77, 0.96]], dmg: 8, stam: 22, range: 3.2, track: 0.68, lunge: [[0.72, 0.93, 1.0]], cd: [1.5, 2.5], w: 2, kb: 4 },
    { id: 'slam', dur: 2.35, act: [[1.07, 1.21]], dmg: 10, stam: 28, range: 3.0, track: 0.96, lunge: [[1.04, 1.19, 0.8]], cd: [1.6, 2.6], w: 1.2, kb: 4 },
  ],
};
// the archer who keeps the hall on the far bank: a short bow, so the near bank and the first half of the ford are out of its reach
EDEF.tungaarcher = Object.assign({}, EDEF.archer, { voice: [110, false], attacks: [Object.assign({}, EDEF.archer.attacks[0], { range: 14 })] });
export const CAP = [1, 2]; // copies standing at once, by phase
// how many seeds a wound throws: a light blow usually one, a heavy one two; in his second half one more, often
const seedsFor = (heavy, phase) => (heavy ? 1 + (Math.random() < 0.6 ? 1 : 0) : Math.random() < 0.55 ? 1 : 0) + (phase > 1 && Math.random() < 0.6 ? 1 : 0);

// ---------------- the blood ----------------
// One per world. Seeds fly; a seed that lands dry leaves a pool that rises as a copy if there is room for one.
const POOL_GEO = new THREE.CircleGeometry(1, 18);
export class Blood {
  constructor(w) {
    this.w = w; this.seeds = []; this.pools = []; this.stats = { thrown: 0, wet: 0, dry: 0, risen: 0 };
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.015, 0.02), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  }
  alive() { let n = 0; for (const e of this.w.enemies) if (e.kind === 'raktaja' && !e.dead && !e.gone) n++; return n; }
  throw(from, dir, k = 1) { // a seed of blood off a wound, roughly the way the blow was going
    const a = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 2.4, sp = rand(2.2, 4.6) * k;
    this.seeds.push({ p: from.clone(), v: new V3(Math.sin(a) * sp, rand(2.4, 4.4), Math.cos(a) * sp), t: 0 });
    this.stats.thrown++;
  }
  clear() {
    for (const p of this.pools) this.w.scene.remove(p.m);
    this.pools.length = 0; this.seeds.length = 0;
  }
  update(dt) {
    const w = this.w, lv = w.level, fx = w.fx, AR = lv.arena;
    for (let i = this.seeds.length - 1; i >= 0; i--) {
      const s = this.seeds[i]; s.t += dt;
      s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
      const ax = s.p.x - AR.x, az = s.p.z - AR.z, ad = Math.hypot(ax, az), lim = AR.r - 0.8; // what hits the stones round the rock runs back down onto it
      if (ad > lim) { s.p.x = AR.x + ax / ad * lim; s.p.z = AR.z + az / ad * lim; s.v.x *= -0.3; s.v.z *= -0.3; }
      fx.add.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, life: 0.06, s0: 0.34, s1: 0.26, r: 1.8, g: 0.08, b: 0.05, a: 1 });
      fx.add.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, life: 0.28, s0: 0.16, s1: 0.03, r: 1.2, g: 0.04, b: 0.03, a: 0.8 });        // a glowing trail
      if (Math.random() < 0.6) fx.alpha.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, vx: s.v.x * 0.05, vy: 0, vz: s.v.z * 0.05, life: 0.35, s0: 0.12, s1: 0.04, r: 0.4, g: 0.02, b: 0.02, a: 0.8 });
      const gy = lv.height(s.p.x, s.p.z), wet = gy < 0 - 0.03;
      if (s.p.y > Math.max(gy, wet ? 0 : -9) + 0.02 && s.t < 3) continue;
      this.seeds.splice(i, 1);
      if (wet) this._drown(s.p.x, s.p.z); else this._pool(s.p.x, gy, s.p.z);
    }
    const cap = CAP[w.boss && w.boss.phase > 1 ? 1 : 0];
    let alive = -1;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i]; p.t += dt;
      if (p.seed && p.t > p.wait) { // its turn to rise, if there is room
        if (alive < 0) alive = this.alive();
        if (alive < cap && !w.bossDead) { alive++; p.seed = false; p.rose = p.t; this._rise(p); }
        else if (p.t > 4) p.seed = false; // it waited too long: it is only a stain now
      }
      const grow = smooth(sat(p.t / 0.6)), fade = p.rose != null ? 1 - sat((p.t - p.rose - 0.8) / 1.6) : 1 - sat((p.t - 11) / 3);
      p.m.scale.setScalar(p.r * grow * (p.seed ? 1 + 0.06 * Math.sin(p.t * 9) : 1));
      p.m.material.opacity = 0.9 * fade;
      if (p.seed && Math.random() < dt * 8) fx.add.spawn({ x: p.x + (Math.random() - 0.5) * p.r, y: p.y + 0.05, z: p.z + (Math.random() - 0.5) * p.r, vy: 0.4 + Math.random() * 0.4, life: 0.5, s0: 0.09, s1: 0.02, r: 1.3, g: 0.1, b: 0.06, a: 0.8 });
      if (fade <= 0) { w.scene.remove(p.m); this.pools.splice(i, 1); }
    }
  }
  _drown(x, z) { // the river takes it
    const fx = this.w.fx; this.stats.wet++;
    fx.splash(_a.set(x, 0, z), 6);
    for (let k = 0; k < 5; k++) fx.alpha.spawn({ x: x + (Math.random() - 0.5) * 0.4, y: 0.03, z: z + (Math.random() - 0.5) * 0.4, vx: 0.25 + (Math.random() - 0.5) * 0.3, vz: -0.12 + (Math.random() - 0.5) * 0.3, life: 2.6 + Math.random() * 1.5, s0: 0.3, s1: 2.2, r: 0.3, g: 0.015, b: 0.02, a: 0.32, drag: 0.6 });
    const au = this.w.audio; if (au._ok && au._ok('seedw', 0.08)) au._noise({ dur: 0.12, f0: 900 + Math.random() * 500, f1: 300, q: 1.2, gain: 0.07 });
  }
  _pool(x, y, z) { // it lands on stone and gathers itself
    this.stats.dry++;
    const m = new THREE.Mesh(POOL_GEO, this.mat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.04, z); m.renderOrder = 2; this.w.scene.add(m);
    this.pools.push({ m, x, y, z, r: rand(0.45, 0.65), t: 0, wait: rand(1.0, 1.5), seed: true, rose: null });
    this.w.fx.sparks(_a.set(x, y + 0.05, z), _b.set(0, 1, 0), 5, 2, [1.0, 0.06, 0.04]);
    const au = this.w.audio; if (au._ok && au._ok('seedd', 0.08)) au._tone({ f0: 140, f1: 70, dur: 0.18, gain: 0.12, type: 'triangle' });
  }
  _rise(p) { // a copy of him stands up out of it
    const w = this.w, b = w.boss, yaw = b ? yawOf(w.player.pos.x - p.x, w.player.pos.z - p.z) : 0;
    const e = w.spawn('raktaja', p.x, p.z, { yaw, aggroR: 60, leash: 999 });
    e.emerge(); this.stats.risen++;
    const au = w.audio; if (au._ok && au._ok('rise', 0.2)) { au._tone({ f0: 60, f1: 110, dur: 0.9, type: 'sawtooth', gain: 0.12, lp: 500, q: 3, vib: 7, vibD: 6, rev: 0.4 }); au._noise({ dur: 0.7, type: 'lowpass', f0: 300, f1: 900, gain: 0.12 }); }
  }
}

// ---------------- the copies ----------------
// One of his own blood: weak, quick to fall, worth nothing. It rises out of the pool it grew from.
class Raktaja extends Enemy {
  makeRig() {
    const rig = new Rig(this.def.rig);
    rig.M.skin.emissive.set(0x2a0202); rig.M.skin.roughness = 0.35; // wet
    const uf = rig.updateFlash.bind(rig);
    rig.updateFlash = (dt) => { uf(dt); if (!rig._flashOn) rig.M.skin.emissive.setRGB(0.18, 0.012, 0.01); };
    return rig;
  }
  emerge() { this.aggro = true; this.state = 'emerge'; this.t = 0; this.fade = 1; this.cd = rand(0.4, 0.9); }
  updateExtra(dt, dist, toP) {
    if (this.state !== 'emerge') return;
    this.yaw = turnToward(this.yaw, toP, 3 * dt);
    if (this.t >= 1.5) this.setState('fight', 0.15);
  }
  animExtra(Pz) { if (this.state === 'emerge') sample(this.clips.rise, this.t, Pz); else super.animExtra(Pz); }
  _animate(dt, speed) { super._animate(dt, speed); if (this.state === 'emerge') { const k = sat(this.t / 1.5); this.rig.root.position.y = this.pos.y - (1 - smooth(k)) * 1.2 * this.rig.scale; } }
  update(dt) {
    super.update(dt);
    if (!this.dead && !this.gone && this.active && Math.random() < dt * 3) { // it drips
      const w = this.w; w.fx.alpha.spawn({ x: this.pos.x + (Math.random() - 0.5) * 0.5, y: this.pos.y + 0.6 + Math.random() * 1.2, z: this.pos.z + (Math.random() - 0.5) * 0.5, vy: -1.5, life: 0.5, s0: 0.07, s1: 0.05, r: 0.35, g: 0.02, b: 0.02, a: 0.9, grav: 6 });
    }
  }
}
// ---------------- Raktabīja ----------------
class Raktabija extends Boss {
  makeRig() {
    const rig = new Rig(this.def.rig);
    rig.weapon.scale.setScalar(1.25); rig.wLen *= 1.25; rig.wBaseOff *= 1.25; rig.wShaftBaseOff *= 1.25; // a mace as long as a man
    // wounds that never close: glowing seeds on his chest, arms and thighs
    const wm = this.woundMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.08, 0.05) });
    const put = (bone, x, y, z, s) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), wm); m.position.set(x, y, z); bone.add(m); return m; };
    this.wounds = [put(rig.chest, 0.08, 0.22, 0.16, 0.022), put(rig.chest, -0.1, 0.12, 0.165, 0.018), put(rig.chest, 0.02, 0.32, 0.12, 0.016),
      put(rig.armL.up, 0.04, -0.12, 0.05, 0.016), put(rig.armR.fo, -0.03, -0.1, 0.04, 0.016), put(rig.legL.th, 0.06, -0.2, 0.07, 0.018), put(rig.spine, -0.12, 0.05, 0.1, 0.016)];
    // a garland of blood-red seeds
    const gm = std(0x7a0a0a, { roughness: 0.4, metalness: 0.2 });
    const garland = new THREE.Group(); rig.chest.add(garland); rig.mats.push(gm);
    for (let i = 0; i < 11; i++) { const a = -1.1 + i * 0.22; const m = ball(0.026, gm, 1); m.position.set(Math.sin(a) * 0.2, 0.2 - Math.cos(a) * 0.12, 0.16 + Math.cos(a) * 0.04); garland.add(m); }
    mergeJointMeshes(garland);
    return rig;
  }
  reset() {
    super.reset();
    this.dripT = 3; this.flung = false;
    if (this.w.blood) this.w.blood.clear();
  }
  get blood() { return this.w.blood ||= new Blood(this.w); }
  takeHit(h) {
    const hp0 = this.hp, res = super.takeHit(h);
    if ((res === 'hit' || res === 'killed') && this.hp < hp0 && !this.dead) {
      const n = seedsFor(h.heavy, this.phase);
      _a.copy(h.point || this.rig.chestPos);
      for (let i = 0; i < n; i++) this.blood.throw(_a, h.dir);
      this.w.fx.sparks(_a, h.dir, 10, 4, [1.2, 0.05, 0.03]);
    }
    return res;
  }
  update(dt) {
    const was = this.state;
    super.update(dt);
    const B = this.blood;
    B.update(dt);
    if (this.dead || this.gone || !this.awake) return;
    // in his second half he bleeds as he goes
    if (this.phase > 1 && this.state === 'fight') {
      this.dripT -= dt;
      if (this.dripT <= 0) { this.dripT = rand(3.2, 4.8); _a.copy(this.rig.chestPos); _d.set(Math.sin(this.yaw + Math.PI), 0, Math.cos(this.yaw + Math.PI)); B.throw(_a, _d, 0.5); }
    }
    // the whirl throws blood off him in a ring
    if (this.state === 'attack' && this.cur.fling && !this.flung && this.t >= this.cur.fling) {
      this.flung = true; _a.copy(this.rig.chestPos);
      for (let i = 0; i < 3; i++) { const a = this.yaw + i * 2.09 + Math.random() * 0.6; B.throw(_a, _d.set(Math.sin(a), 0, Math.cos(a)), 1.2); }
    }
    if (this.state !== 'attack') this.flung = false;
    void was;
  }
  aura(dt) {
    const w = this.w, rig = this.rig;
    const k = this.dead ? 0.1 : this.phase > 1 ? 1.6 + Math.sin(w.time * 9) * 0.4 : this.awake ? 1 : 0.5;
    this.woundMat.color.setRGB(1.0 * k, 0.08 * k, 0.05 * k);
    if (this.dead) return;
    if (Math.random() < dt * (this.phase > 1 ? 14 : this.awake ? 5 : 1.5)) { // drops running off the wounds
      const wd = this.wounds[Math.floor(Math.random() * this.wounds.length)]; wd.getWorldPosition(_a);
      w.fx.alpha.spawn({ x: _a.x, y: _a.y, z: _a.z, vx: (Math.random() - 0.5) * 0.3, vy: -0.4, vz: (Math.random() - 0.5) * 0.3, life: 0.7, s0: 0.08, s1: 0.06, r: 0.42, g: 0.02, b: 0.02, a: 0.95, grav: 7 });
    }
    if (this.phase > 1) {
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff2a1a, intensity: 26, dist: 16, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.copy(rig.chestPos);
    } else if (this.bladeLight) this.bladeLight.on = false;
  }
  die(dir) {
    super.die(dir);
    const w = this.w, blood = w.blood;
    if (blood) {
      for (const seed of blood.seeds) w.fx.splash(seed.p, 3);
      blood.seeds.length = 0;
      for (const pool of blood.pools) pool.seed = false;
    }
    // A copy can be mid-swing when he falls. Start its death animation before that swing can land.
    for (const e of w.enemies) {
      if (e.kind !== 'raktaja' || e.dead || e.gone) continue;
      e.hp = 0;
      e.die(_d.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize());
    }
  }
}

BOSSES.raktabija = Raktabija;
KLASS.raktaja = Raktaja;
