// The player: a stamina-bound state machine with buffered inputs, i-frame rolls, light and heavy attacks that chain
// into each other (light·light·light, light·light·heavy, heavy·light·light), a running attack, and a shield parry
// whose opening is answered with a riposte (note fb-0005).
import * as THREE from 'three';
import { Rig, Ribbon, BASE, newPose, copyPose, lerpPose } from './rig.js';
import { PC, GUARD, clip, locoPose, sample } from './anims.js';
import { Trail } from './fx.js';
import { clamp, lerp, damp, sat, angDiff, turnToward, yawOf, segSegDist, smooth } from './util.js';

const V3 = THREE.Vector3;
// The heavy with most of its wind-up cut: only reachable out of a light, whose follow-through is the wind-up.
const quick = (t) => (t <= 0.5 ? t * 0.56 : t - 0.22);
const FINISH = { keys: PC.HV.keys.map((k) => ({ t: quick(k.t), e: k.e, p: k.p })), dur: quick(PC.HV.dur), loop: false };
// next: what a light press chains into; nextH: what a heavy press chains into (a plain heavy when absent)
export const ATTACKS = {
  light1: { clip: PC.L1, dur: 0.76, active: [0.19, 0.345], combo: 0.4, cancel: 0.54, stam: 13, dmg: 24, poise: 30, lunge: [0.08, 0.3, 1.35], next: 'light2', nextH: 'finisher', hitstop: 0.07, kb: 2.4 },
  light2: { clip: PC.L2, dur: 0.76, active: [0.18, 0.335], combo: 0.4, cancel: 0.54, stam: 13, dmg: 24, poise: 30, lunge: [0.08, 0.28, 1.15], next: 'light3', nextH: 'finisher', hitstop: 0.07, kb: 2.4 },
  light3: { clip: PC.L3, dur: 0.94, active: [0.27, 0.43], combo: 0.6, cancel: 0.68, stam: 16, dmg: 33, poise: 46, lunge: [0.14, 0.36, 1.55], next: 'light1', hitstop: 0.1, kb: 3.6 },
  heavy: { clip: PC.HV, dur: 1.22, active: [0.555, 0.73], combo: 0.8, cancel: 0.94, stam: 28, dmg: 54, poise: 95, lunge: [0.46, 0.67, 1.95], next: 'light2', hitstop: 0.14, kb: 5.5, heavy: true },
  finisher: { clip: FINISH, dur: 1.0, active: [0.335, 0.51], combo: 0.68, cancel: 0.74, stam: 24, dmg: 60, poise: 105, lunge: [0.258, 0.45, 2.1], next: 'light1', hitstop: 0.16, kb: 6.5, heavy: true },
  run: { clip: PC.RA, dur: 0.86, active: [0.235, 0.43], combo: 0.58, cancel: 0.64, stam: 18, dmg: 31, poise: 46, lunge: [0.1, 0.36, 3.3], next: 'light2', nextH: 'finisher', hitstop: 0.09, kb: 3.6 },
};
// Charge: keep the heavy button down and a plain heavy waits at the top of its wind-up (`at`, in the clip) for up to
// `max` seconds. Let go and it comes down: after `full` seconds as ATTACKS.charged, sooner as something between that
// and a plain heavy, for up to `stam` more stamina, and no further than the stamina left will pay for. A roll gets
// you out. The finisher, the quick heavy out of a first or second light, does not wait.
export const CHARGE = { at: 0.45, full: 0.8, max: 2.2, stam: 17 };
ATTACKS.charged = { ...ATTACKS.heavy, dmg: 97, poise: 130, lunge: [0.46, 0.67, 3.5], kb: 8, hitstop: 0.2 };
export const ROLL = { dur: 0.64, iframe: [0.02, 0.42], cancel: 0.5, stam: 17, dist: 4.5 };
export const BACK = { dur: 0.46, iframe: [0.02, 0.26], cancel: 0.36, stam: 12, dist: 2.5 };
export const WALK = 2.3, RUN = 4.7, SPRINT = 6.9;
// Parry: a flick of the shield. A blow that lands inside the window (and is one a shield can turn: not a boss's, a
// heavy's or a boar's, unless its attack says `parry: true`) throws the attacker open, and the next attack on it is a riposte. Mistimed, the blow lands in full.
export const PARRY = { dur: 0.7, window: [0.05, 0.25], stam: 16 };
export const RIPOSTE = { dur: 1.22, strike: 0.63, dmg: 130, reach: 3.0 }; // reach: how far the step-in goes (a parried spear lunge lands ~3.4 m out)
const PARRY_CLIP = clip([
  Object.assign({ t: 0.05, e: 'out' }, GUARD, { lAz: -26, lEl: 20, lR: 0.55, sAz: -22 }), // the shield drawn in
  { t: 0.15, e: 'snap', hipYaw: -12, spYaw: 6, hdYaw: 24, lAz: 62, lEl: 30, lR: 0.92, sAz: 74, sEl: 22 }, // and flicked out across the blow
  { t: 0.42, e: 'io', lAz: 52, lEl: 22, lR: 0.86, sAz: 60 },
  Object.assign({ t: 0.7, e: 'io' }, BASE),
]);

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _hit = new V3(), _e0 = new V3(), _e1 = new V3();

export class Player {
  constructor(world) {
    this.w = world;
    this.rig = new Rig('player'); world.scene.add(this.rig.root);
    this.pos = new V3(0, 0, 5.5); this.vel = new V3(); this.yaw = Math.PI;
    this.radius = 0.38; this.height = 1.78;
    this.maxHp = 100; this.hp = 100; this.maxStam = 100; this.stam = 100; this.somaMax = 3; this.soma = 3;
    this.dmgMul = 1; this.level = 1; this.tejas = 0;
    this.state = 'move'; this.t = 0; this.atk = null; this.atkName = null; this.lastAtk = null; this.lastAtkT = 9; this.charge = -1;
    this.buf = null; this.bufT = 0; this.stamDelay = 0; this.sprintLock = false; this.sprinting = false; this.guarding = false;
    this.guardK = 0; this.hurtT = 0; this.invuln = 0; this.hitSet = new Set(); this.ph = 0; this.speedN = 0;
    this.rollDir = new V3(0, 0, -1); this.prevBase = new V3(); this.prevTip = new V3(); this.hadPrev = false;
    this.healed = false; this.dead = false; this.onDone = null; this.stepSide = 0; this.blockJolt = 0;
    this.pose = newPose(); this.from = newPose(); this.tgt = newPose(); this.tmp = newPose(); this.fade = 1; this.fadeDur = 0.1;
    this.trail = new Trail(world.scene, 0xffd9a0);
    this.ribbons = [new Ribbon(world.scene, 0x8a1626, 8, 0.1, 0.11), new Ribbon(world.scene, 0x7a1220, 7, 0.1, 0.09)];
    this.stats = { hitsTaken: 0, hitsDealt: 0, rolls: 0, dodged: 0, blocked: 0 };
    this.groundY = 0;
    this.pos.y = world.level.height(this.pos.x, this.pos.z);
  }

  get busy() { return this.state !== 'move'; }
  get fwd() { return _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  isInvulnerable() {
    if (this.invuln > 0 || this.dead || this.state === 'rest' || this.state === 'wake') return true;
    if (this.state === 'roll') { const R = this.rollDef; return this.t >= R.iframe[0] && this.t <= R.iframe[1]; }
    if (this.state === 'riposte') return true;
    return false;
  }

  setState(s, fade = 0.1) {
    this.state = s; this.t = 0;
    copyPose(this.from, this.pose);
    this.from.bodyPitch = ((this.from.bodyPitch + 180) % 360 + 360) % 360 - 180;
    this.fade = 0; this.fadeDur = fade;
    if (this.rig.flask) this.rig.flask.visible = s === 'heal';
  }
  spend(n) { this.stam = Math.max(0, this.stam - n); this.stamDelay = 0.55; }

  // ---------- actions ----------
  startRoll(mx, mz) {
    const mag = Math.hypot(mx, mz);
    if (mag > 0.25) {
      this.rollDef = ROLL; this.rollDir.set(mx / mag, 0, mz / mag); this.yaw = yawOf(mx, mz);
      this.setState('roll', 0.05);
    } else {
      this.rollDef = BACK; this.rollDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.setState('roll', 0.05); this.backstep = true;
    }
    this.backstep = this.rollDef === BACK;
    this.spend(this.rollDef.stam); this.stats.rolls++;
    this.w.audio.roll(); this.w.fx.dust(this.pos, 5, 0.9);
    this.buf = null;
  }
  startAttack(kind, mx, mz) {
    let name;
    const chain = this.lastAtk && this.lastAtkT < 0.5 ? ATTACKS[this.lastAtk] : null; // the swing this one follows, if it is still warm
    if (kind === 'heavy') name = (chain && chain.nextH) || 'heavy';
    else if (this.sprinting && this.state === 'move' && Math.hypot(this.vel.x, this.vel.z) > (RUN + SPRINT) / 2) name = 'run';
    else if (chain && chain.next) name = chain.next;
    else name = 'light1';
    const A = ATTACKS[name];
    this.atk = A; this.atkName = name;
    this._aim(mx, mz);
    this.spend(A.stam);
    this.hitSet.clear(); this.hadPrev = false; this.whooshed = false;
    this.charge = name === 'heavy' ? 0 : -1; this.chargeCue = false; // -1: not one that charges, or its button has come up
    this.setState('attack', name === 'light1' || name === 'run' ? 0.09 : 0.07);
    this.buf = null;
  }
  _charged() { return Math.max(0, Math.min(1, this.charge / CHARGE.full, this.stam / CHARGE.stam)); } // how far charged, 0..1
  loose(c) { // let a held heavy go, c of the way (0..1) to a full charge
    this.charge = -1;
    if (!(c > 0)) return;
    const H = ATTACKS.heavy, F = ATTACKS.charged, mix = (k) => H[k] + (F[k] - H[k]) * c;
    this.atk = { ...H, dmg: mix('dmg'), poise: mix('poise'), kb: mix('kb'), hitstop: mix('hitstop'), lunge: [H.lunge[0], H.lunge[1], H.lunge[2] + (F.lunge[2] - H.lunge[2]) * c] };
    if (c >= 0.5) this.atkName = 'charged';
    this.spend(CHARGE.stam * c);
  }
  _aim(mx, mz) { // lock target > stick direction > nearest enemy in front (soft magnetism)
    const lk = this.w.lock;
    if (lk) this.yaw = yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z);
    else {
      if (Math.hypot(mx, mz) > 0.3) this.yaw = yawOf(mx, mz);
      let best = null, bs = 0.5;
      for (const e of this.w.enemies) {
        if (e.dead || !e.active) continue;
        const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 3.6 + e.radius || Math.abs(e.pos.y - this.pos.y) > 1.6) continue;
        const dot = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (d || 1);
        const sc = dot - d * 0.06;
        if (dot > 0.35 && sc > bs) { bs = sc; best = e; }
      }
      if (best) this.yaw = yawOf(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    }
    this.aimYaw = this.yaw;
  }
  startParry(mx, mz) {
    this._aim(mx, mz); this.spend(PARRY.stam); this.parryHit = null; this.buf = null;
    this.w.audio.whoosh(0.6);
    this.setState('parry', 0.04);
  }
  _ripTarget() { // an enemy thrown open by a parry, close and in front (or locked on)
    for (const e of this.w.enemies) {
      if (e.dead || e.state !== 'parried') continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > e.radius + this.radius + RIPOSTE.reach || Math.abs(e.pos.y - this.pos.y) > 1.2) continue;
      if (this.w.lock === e || (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (d || 1) > 0.2) return e;
    }
    return null;
  }
  get canRiposte() {
    if (this.dead || this.stam <= 0) return false;
    // A successful parry can buffer the response during hitstop, before the shield can chain.
    const ready = this.state === 'move' || (this.state === 'parry' && this.parryHit)
      || (this.state === 'roll' && this.t >= this.rollDef.cancel)
      || (this.state === 'attack' && this.t >= this.atk.combo);
    return !!ready && this._ripTarget() !== null;
  }
  startRiposte(e) {
    this.buf = null; this.ripE = e; this.ripDone = false; this.atkName = 'riposte'; this.lastAtk = null;
    this.yaw = yawOf(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
    e.yaw = yawOf(this.pos.x - e.pos.x, this.pos.z - e.pos.z); // face to face
    e.parryT = e.t + RIPOSTE.dur + 0.3; // it stays open until the blade is out of it
    this.whooshed = false;
    this.setState('riposte', 0.06);
  }
  startHeal() {
    this.buf = null;
    if (this.soma <= 0) { this.w.audio.deny(); this.w.hud.flashSoma(); return; }
    this.healed = false; this.setState('heal', 0.15);
  }
  startScripted(state, onDone, fade = 0.25) { this.onDone = onDone; this.vel.set(0, 0, 0); this.setState(state, fade); }

  // ---------- damage ----------
  takeHit(h) { // {dmg, stam, dir, heavy, kb, unblockable, parryable, from}
    if (this.dead) return 'none';
    if (this.state === 'parry' && h.parryable && h.from && !this.parryHit && this.t >= PARRY.window[0] && this.t <= PARRY.window[1]
      && -(h.dir.x * Math.sin(this.yaw) + h.dir.z * Math.cos(this.yaw)) > 0.2) {
      const w = this.w; this.parryHit = h.from; this.stats.parried = (this.stats.parried || 0) + 1;
      h.from.parried();
      _hit.copy(this.rig.handL); _hit.y += 0.1;
      w.fx.sparks(_hit, _b.copy(h.dir).multiplyScalar(-1), 30, 7, [2.2, 1.7, 0.9]);
      w.audio.block(); w.audio.guardBreak(); w.shake(0.3); w.hitstop(0.16); w.input.rumble(0.7, 0.5, 140);
      return 'parried';
    }
    if (this.isInvulnerable()) {
      if (this.state === 'roll' && !this._dodgeFlag) { this._dodgeFlag = true; this.stats.dodged++; this.w.onDodge(h); }
      return 'dodged';
    }
    const w = this.w, f = this.fwd;
    const frontal = -(h.dir.x * f.x + h.dir.z * f.z) > 0.2;
    if (this.guarding && frontal && !h.unblockable && (this.state === 'move' || this.state === 'blockhit')) {
      this.stats.blocked++;
      this.stam -= h.stam ?? h.dmg * 1.1; this.stamDelay = 0.7;
      _hit.copy(this.rig.handL); _hit.y += 0.1;
      w.fx.sparks(_hit, _b.copy(h.dir).multiplyScalar(-1), 14, 5, [1.8, 1.3, 0.7]);
      w.audio.block(); w.shake(0.22); w.hitstop(0.05); w.input.rumble(0.5, 0.3, 90);
      this.vel.addScaledVector(h.dir, (h.kb || 3) * 0.75); this.blockJolt = 1;
      if (this.stam <= 0) {
        this.stam = 0; this.guarding = false; this.sprintLock = true;
        w.audio.guardBreak(); w.shake(0.4); this.setState('gbreak', 0.06); this.invuln = 0;
        return 'broken';
      }
      this.state = 'blockhit'; this.t = 0;
      return 'blocked';
    }
    const dmg = h.dmg * (w.hurtMul || 1); // Hard: the same blow takes more (main.js, setHard)
    this.hp -= dmg; this.stats.hitsTaken++;
    w.fx.hurt = Math.min(1, 0.55 + dmg / 80); w.shake(h.heavy ? 0.6 : 0.4); w.hitstop(h.heavy ? 0.13 : 0.09);
    w.fx.aberr = 1; w.audio.hurt(h.heavy); w.input.rumble(0.9, 0.9, h.heavy ? 260 : 170);
    this.rig.flash = 0.7;
    _hit.copy(this.rig.chestPos); w.fx.sparks(_hit, h.dir, 8, 4, [1.6, 0.25, 0.15]);
    this.vel.copy(h.dir).multiplyScalar(h.kb ?? 4); this.vel.y = 0;
    this.atk = null; this.buf = null; this.lastAtk = null;
    if (this.hp <= 0) { this.hp = 0; this.die(); return 'dead'; }
    if (h.heavy) { this.yaw = yawOf(-h.dir.x, -h.dir.z); this.setState('kd', 0.06); this.invuln = 1.25; }
    else { this.setState('stagger', 0.05); this.invuln = 0.3; }
    return 'hit';
  }
  die() {
    this.dead = true; this.setState('dead', 0.1); this.vel.set(0, 0, 0);
    this.w.onPlayerDeath();
  }
  revive(x, z, yaw) {
    this.dead = false; this.hp = this.maxHp; this.stam = this.maxStam; this.soma = this.somaMax;
    this.pos.set(x, this.w.level.height(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw;
    this.sprinting = false;
    this.setState('move', 0); this.fade = 1; copyPose(this.pose, BASE); this.invuln = 0.5; this.trail.clear(); this.buf = null;
    for (const r of this.ribbons) r.ready = false;
  }

  // ---------- update ----------
  update(dt, inp) {
    const w = this.w, lv = w.level;
    this.t += dt; this.lastAtkT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dead) { this.vel.multiplyScalar(Math.exp(-8 * dt)); this._animate(dt); return; }

    for (const a of ['dodge', 'light', 'heavy', 'heal', 'parry']) if (inp.pressed.has(a)) { this.buf = a; this.bufT = 0.42; }
    this.bufT -= dt; if (this.bufT <= 0) this.buf = null;

    const cy = w.cam.yaw, fx = Math.sin(cy), fz = Math.cos(cy);
    let mx = fx * inp.move.y - fz * inp.move.x, mz = fz * inp.move.y + fx * inp.move.x;
    const mag = Math.min(1, Math.hypot(mx, mz));
    const lk = w.lock;
    const wasSprinting = this.state === 'move' && this.sprinting;
    this.sprinting = false;
    let regen = false;

    const act = () => { // consume a buffered action if possible; returns true if state changed
      if (!this.buf) return false;
      const b = this.buf;
      if (b === 'heal') { this.startHeal(); return this.state === 'heal'; }
      if (this.stam <= 0) { if (!this._denied) { w.audio.deny(); w.hud.flashStam(); this._denied = true; } return false; }
      if (b === 'dodge') { this.startRoll(mx, mz); return true; }
      if (b === 'parry') { this.startParry(mx, mz); return true; }
      if (b === 'light' || b === 'heavy') { const e = this._ripTarget(); if (e) this.startRiposte(e); else this.startAttack(b, mx, mz); return true; }
      return false;
    };
    if (!this.buf) this._denied = false;

    switch (this.state) {
      case 'move':
      case 'blockhit': {
        if (this.state === 'blockhit' && this.t > 0.22) this.state = 'move';
        const canSprint = inp.sprint && mag > 0.5 && !inp.block && !this.sprintLock && this.stam > 0;
        // A running attack needs an existing sprint and the controls still held.
        this.sprinting = wasSprinting && canSprint;
        if (this.state === 'move' && act()) {
          this.sprinting = false;
          break;
        }
        this.sprinting = canSprint;
        this.guarding = inp.block && this.stam > 0;
        if (!inp.sprint) this.sprintLock = false;
        let sp = mag > 0.55 ? RUN : WALK * Math.max(mag / 0.55, 0);
        if (this.sprinting) { sp = SPRINT; this.stam -= 11 * dt; this.stamDelay = 0.35; if (this.stam <= 0) { this.stam = 0; this.sprintLock = true; } }
        if (this.guarding) sp = Math.min(sp, 2.5);
        if (lk && !this.sprinting) sp = Math.min(sp, 3.9);
        const tx = mag > 0.05 ? (mx / mag) * sp : 0, tz = mag > 0.05 ? (mz / mag) * sp : 0;
        const k = 1 - Math.exp(-(mag > 0.05 ? 15 : 11) * dt);
        this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
        if (lk && !this.sprinting) this.yaw = turnToward(this.yaw, yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z), 13 * dt);
        else if (mag > 0.1) this.yaw = turnToward(this.yaw, yawOf(mx, mz), (this.sprinting ? 9 : 13) * dt);
        regen = !this.sprinting;
        break;
      }
      case 'roll': {
        const R = this.rollDef, u = this.t / R.dur;
        const sp = (R.dist / R.dur) * (u < 0.7 ? 1.32 : 1.32 * Math.max(0, 1 - (u - 0.7) / 0.3) * 0.8 + 0.25);
        this.vel.x = this.rollDir.x * sp; this.vel.z = this.rollDir.z * sp;
        if (this.t >= R.cancel && act()) break;
        if (this.t >= R.dur) { this._dodgeFlag = false; this.setState('move', 0.1); }
        break;
      }
      case 'attack': {
        if (this.charge >= 0) { // a plain heavy whose button has not come up since the press that began it
          if (!inp.heavyHeld || this.charge >= CHARGE.max) this.loose(this._charged()); // before the top of the wind-up that is a tap
          else if (this.t >= CHARGE.at) {
            if (this.buf === 'dodge' && act()) break;
            this.charge += dt; this.t = CHARGE.at;
            const c = this._charged();
            if (c > 0 && Math.random() < dt * 30) w.fx.glow(this.rig.wTip, 0.08 + 0.14 * c, 2.2, 1.3 + 0.5 * c, 0.5, 0.12, 0.3 + 0.3 * c);
            if (c >= 1 && !this.chargeCue) { this.chargeCue = true; w.audio.crit(); w.fx.sparks(this.rig.wTip, _d.set(0, 1, 0), 10, 3, [2.2, 1.7, 0.6]); w.input.rumble(0.4, 0.9, 140); }
          }
        }
        const A = this.atk, t = this.t;
        // slight steering during the wind-up, none once the blade is live
        if (t < A.active[0]) {
          let ty = this.aimYaw;
          if (lk) ty = yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z); else if (mag > 0.3) ty = yawOf(mx, mz);
          this.yaw = turnToward(this.yaw, ty, (lk ? 9 : 5) * dt);
        }
        const L = A.lunge; let sp = 0;
        if (t >= L[0] && t <= L[1]) { const u = (t - L[0]) / (L[1] - L[0]); sp = (L[2] / (L[1] - L[0])) * Math.sin(u * Math.PI) * 1.571; }
        // don't lunge through the thing you're hitting
        if (sp > 0) for (const e of w.enemies) {
          if (e.dead || !e.active) continue;
          const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
          if (d < e.radius + this.radius + 0.75 && (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) > 0) { sp *= sat((d - e.radius - this.radius - 0.25) / 0.5); }
        }
        this.vel.x = Math.sin(this.yaw) * sp; this.vel.z = Math.cos(this.yaw) * sp;
        if (!this.whooshed && t >= A.active[0] - 0.03) { this.whooshed = true; w.audio.whoosh(A.heavy ? 1.5 : 1); }
        if (t >= A.combo && this.buf && (this.buf === 'light' || this.buf === 'heavy' || this.buf === 'dodge')) {
          this.lastAtk = this.atkName; this.lastAtkT = 0;
          if (act()) break;
        }
        if (t >= A.cancel && mag > 0.3) { this.lastAtk = this.atkName; this.lastAtkT = 0; this.setState('move', 0.16); break; }
        if (t >= A.dur) { this.lastAtk = this.atkName; this.lastAtkT = 0.2; this.setState('move', 0.14); }
        break;
      }
      case 'parry': {
        this._brake(dt, 10);
        if (lk) this.yaw = turnToward(this.yaw, yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z), 10 * dt);
        if (this.parryHit && this.t >= 0.12 && act()) break; // straight from a parry that worked into the riposte
        if (this.t >= PARRY.dur) this.setState('move', 0.12);
        break;
      }
      case 'riposte': {
        const e = this.ripE;
        if (this.t < 0.3 && e) { // step in to striking distance
          const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, gap = d - (e.radius + this.radius + 0.55);
          this.vel.x = (dx / d) * gap * 7; this.vel.z = (dz / d) * gap * 7;
          this.yaw = yawOf(dx, dz);
        } else this._brake(dt, 12);
        if (!this.whooshed && this.t >= RIPOSTE.strike - 0.06) { this.whooshed = true; w.audio.whoosh(1.6); }
        if (!this.ripDone && this.t >= RIPOSTE.strike) {
          this.ripDone = true;
          if (e && !e.dead) {
            _d.subVectors(e.pos, this.pos); _d.y = 0; _d.normalize();
            _hit.copy(e.pos); _hit.y += e.height * 0.65;
            e.takeHit({ dmg: RIPOSTE.dmg * this.dmgMul, poise: 0, dir: _d, kb: 2, heavy: true, point: _hit });
            w.audio.crit(); w.hitstop(0.2); w.shake(0.6); w.input.rumble(1, 1, 220); w.cam.punch(1.2);
          }
        }
        if (this.t >= RIPOSTE.dur) { this.ripE = null; this.setState('move', 0.14); }
        break;
      }
      case 'heal': {
        const sp = mag > 0.05 ? 1.25 : 0, k = 1 - Math.exp(-10 * dt);
        this.vel.x += ((mag > 0.05 ? mx / mag : 0) * sp - this.vel.x) * k; this.vel.z += ((mag > 0.05 ? mz / mag : 0) * sp - this.vel.z) * k;
        if (lk) this.yaw = turnToward(this.yaw, yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z), 8 * dt);
        if (!this.healed && this.t > 0.52) { this.healed = true; this.soma--; this.healLeft = 48 + this.level * 2; w.audio.drink(); w.fx.heal = 0.8; }
        if (this.healed && this.healLeft > 0) { const h = Math.min(this.healLeft, 110 * dt); this.healLeft -= h; this.hp = Math.min(this.maxHp, this.hp + h); if (Math.random() < dt * 40) w.fx.healFx(this.pos); }
        if (this.t > 1.2 && this.buf === 'dodge' && this.stam > 0) { this.startRoll(mx, mz); break; }
        if (this.t >= 1.45) this.setState('move', 0.15);
        break;
      }
      case 'stagger': this._brake(dt, 7); if (this.t >= 0.5) this.setState('move', 0.12); break;
      case 'gbreak': this._brake(dt, 6); if (this.t >= 1.0) this.setState('move', 0.14); break;
      case 'kd': this._brake(dt, 4.5); if (this.t >= 1.1 && this.buf === 'dodge' && this.stam > 0) { this.startRoll(mx, mz); break; } if (this.t >= 1.4) this.setState('move', 0.12); break;
      case 'rest': case 'kindle': case 'wake': {
        this._brake(dt, 12); regen = true;
        const dur = this.state === 'rest' ? 2.5 : this.state === 'kindle' ? 1.35 : 3.6;
        if (this.t >= dur) { const cb = this.onDone; this.onDone = null; this.setState('move', 0.2); if (cb) cb(); }
        break;
      }
    }

    // stamina
    this.stamDelay -= dt;
    if (regen && this.stamDelay <= 0) this.stam = Math.min(this.maxStam, this.stam + (this.guarding ? 14 : 46) * dt);
    if (this.state !== 'move' && this.state !== 'blockhit') this.guarding = false;

    // integrate + collide
    const px = this.pos.x, pz = this.pos.z;
    // a long step (a lunge at a low frame rate) is taken in parts shorter than the player is wide, so it cannot step over a wall
    for (let n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.3)), i = 0; i < n; i++) {
      this.pos.x += this.vel.x * dt / n; this.pos.z += this.vel.z * dt / n;
      if (i < n - 1) lv.resolve(this.pos, this.radius);
    }
    for (const e of w.enemies) {
      if (e.dead || !e.active || e.airborne) continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, m = this.radius + e.radius, d2 = dx * dx + dz * dz;
      if (d2 < m * m && Math.abs(e.pos.y - this.pos.y) < 1.5) { const d = Math.sqrt(d2) || 1e-3, push = (m - d) * (e.def.heavy ? 1 : 0.6); this.pos.x += dx / d * push; this.pos.z += dz / d * push; }
    }
    lv.resolve(this.pos, this.radius);
    const gy = lv.height(this.pos.x, this.pos.z);
    this.groundY = gy; this.pos.y = damp(this.pos.y, gy, 22, dt);
    this.moved = Math.hypot(this.pos.x - px, this.pos.z - pz);

    this._animate(dt);
    if (this.state === 'attack') this._hits();
    else this.hadPrev = false;
    if (this.state === 'riposte' && this.t > 0.5 && this.t < 0.8) this.trail.push(this.rig.wBase, this.rig.wTip);
  }
  _brake(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  _hits() {
    const A = this.atk, t = this.t, rig = this.rig, w = this.w;
    const live = t >= A.active[0] && t <= A.active[1];
    if (t >= A.active[0] - 0.05 && t <= A.active[1] + 0.07) this.trail.push(rig.wBase, rig.wTip);
    if (live && this.hadPrev) {
      for (const e of w.enemies) {
        if (e.dead || !e.active || this.hitSet.has(e)) continue;
        if (e.pos.distanceToSquared(this.pos) > (4 + e.radius) ** 2) continue;
        _e0.copy(e.pos); _e0.y += 0.2; _e1.copy(e.pos); _e1.y += e.height;
        let hit = false;
        for (let k = 1; k <= 4 && !hit; k++) {
          const u = k / 4;
          _a.lerpVectors(this.prevBase, rig.wBase, u); _b.lerpVectors(this.prevTip, rig.wTip, u);
          if (segSegDist(_a, _b, _e0, _e1, _hit) < e.radius + 0.2) hit = true;
        }
        if (!hit) continue;
        this.hitSet.add(e); this.stats.hitsDealt++;
        _d.subVectors(e.pos, this.pos); _d.y = 0; _d.normalize();
        const res = e.takeHit({ dmg: A.dmg * this.dmgMul, poise: A.poise, dir: _d, kb: A.kb, heavy: !!A.heavy, point: _hit });
        const blocked = res === 'blocked';
        w.hitstop(blocked ? 0.05 : A.hitstop); w.shake(A.heavy ? 0.42 : 0.2);
        w.input.rumble(A.heavy ? 0.9 : 0.5, A.heavy ? 0.8 : 0.3, A.heavy ? 150 : 80);
        w.cam.punch(A.heavy ? 1 : 0.5);
      }
    }
    this.prevBase.copy(rig.wBase); this.prevTip.copy(rig.wTip); this.hadPrev = true;
  }

  _animate(dt) {
    const P = this.tgt, rig = this.rig, w = this.w;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    // local move dir
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let lz = (this.vel.x * s + this.vel.z * c) / (sp || 1), lx = (this.vel.x * c - this.vel.z * s) / (sp || 1);
    switch (this.state) {
      case 'move': case 'blockhit': {
        const sn = sat(sp / RUN), sprintK = sat((sp - RUN) / (SPRINT - RUN));
        this.speedN = damp(this.speedN, sn, 12, dt);
        const stride = lerp(1.25, 2.7, this.speedN) + sprintK * 0.9;
        const prev = this.ph;
        this.ph += (sp / stride) * Math.PI * 2 * dt;
        if (sp > 0.6 && Math.floor(prev / Math.PI) !== Math.floor(this.ph / Math.PI)) {
          const wet = w.level.wet(this.pos.x, this.pos.z);
          w.audio.step(wet ? 3 : w.level.surface(this.pos.x, this.pos.z), sprintK > 0.5 ? 1.2 : 0.8);
          if (wet) w.fx.splash(this.pos, 4); else if (sp > 4) w.fx.dust(this.pos, 1, 0.6);
        }
        this.guardK = damp(this.guardK, this.guarding ? 1 : 0, 16, dt);
        locoPose(P, BASE, this.ph, this.speedN, lx, lz, sprintK, 1 - this.guardK);
        if (this.guardK > 0.01) {
          const g = smooth(this.guardK), G = GUARD;
          for (const k of ['hipYaw', 'spYaw', 'hdYaw', 'lAz', 'lEl', 'lR', 'sAz', 'sEl', 'rAz', 'rEl', 'rR', 'bAz', 'bEl']) P[k] = lerp(P[k], G[k], g);
          P.hipY -= 0.06 * g; P.spPitch += 5 * g;
          this.blockJolt = Math.max(0, this.blockJolt - dt * 5);
          P.hipZ -= this.blockJolt * 0.1; P.lR -= this.blockJolt * 0.12; P.spPitch -= this.blockJolt * 8;
        }
        // idle breathing
        const br = Math.sin(w.time * 1.7) * (1 - this.speedN);
        P.spPitch += br * 1.2; P.hipY += br * 0.006; P.rEl += br * 1.5;
        break;
      }
      case 'roll': sample(this.backstep ? PC.BACK : PC.ROLL, this.t, P); break;
      case 'attack': sample(this.atk.clip, this.t, P); break;
      case 'heal': sample(PC.HEAL, this.t, P); break;
      case 'parry': sample(PARRY_CLIP, this.t, P); break;
      case 'riposte': sample(PC.HV, this.t, P); break;
      case 'stagger': sample(PC.STAG, this.t, P); break;
      case 'gbreak': sample(PC.GBREAK, this.t, P); break;
      case 'kd': sample(PC.KD, this.t, P); break;
      case 'dead': sample(PC.DEATH, this.t, P); break;
      case 'rest': sample(PC.REST, this.t, P); break;
      case 'kindle': sample(PC.KINDLE, this.t, P); break;
      case 'wake': sample(PC.WAKE, this.t, P); break;
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / Math.max(0.001, this.fadeDur));
      lerpPose(this.pose, this.from, P, smooth(this.fade));
    } else copyPose(this.pose, P);
    // look at lock target with the head
    const lk = w.lock;
    if (lk && (this.state === 'move' || this.state === 'heal')) {
      const d = angDiff(this.yaw + (this.pose.hipYaw + this.pose.spYaw) * Math.PI / 180, yawOf(lk.pos.x - this.pos.x, lk.pos.z - this.pos.z));
      this.pose.hdYaw = clamp(d * 180 / Math.PI, -70, 70);
    }
    rig.root.position.copy(this.pos); rig.root.rotation.y = this.yaw;
    rig.apply(this.pose); rig.updateFlash(dt);
    this.trail.update(dt);
    // sash tails
    _a.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); _b.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    for (let i = 0; i < 2; i++) {
      _c.copy(rig.chestPos).addScaledVector(_a, 0.13).addScaledVector(_b, i ? 0.07 : -0.05); _c.y += i ? 0.02 : 0.08;
      this.ribbons[i].update(Math.min(dt, 0.033), _c, _a, _b, w.time + i * 2, this.groundY);
    }
  }
}
