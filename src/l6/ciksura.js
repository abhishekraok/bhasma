// Cikṣura, who leads Mahiṣa's army (from the text). He fights on foot here. First with the bow from range: single
// shafts, and a volley loosed high whose ground is marked before it falls. At half his strength he throws the bow down
// and closes with sword and shield: a guard to break with heavy blows or to go round, cuts, a shield bash, a pike
// thrown at whoever keeps away, and a volley called down from the bowmen on the pavilion. He is not the def.boss body:
// Cāmara is, and the bar (Cāmara's) carries both of them.
import * as THREE from 'three';
import { Enemy, EDEF, KLASS } from '../enemies.js';
import { Rig, KINDS, makeWeapon } from '../rig.js';
import { EB, EC, clip, R, P, stag, death } from '../anims.js';
import { sat, yawOf, angDiff, turnToward } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

KINDS.ciksura = {
  scale: 1.5, limb: 1.14, torso: 1.12, shoulder: 1.22, arm: 1.04, leg: 1.0, hunch: 4,
  skin: 0x3d2d2c, cloth: 0x8c1812, cloth2: 0x141012, gold: 0xd4a040, steel: 0xc0c4cc, hair: 0x0a0a0c, eye: 0xffb050,
  weapon: 'khanda', shield: 'dhal', head: 'helmet', armor: true, boss: true,
};

// two stances: the bow held low, and sword up behind the shield
const BOWB = P({ hipYaw: -40, spYaw: -16, hdYaw: 52, hipY: -0.06, rAz: 34, rEl: -62, rR: 0.82, bAz: 0, bEl: -50, lAz: 18, lEl: -46, lR: 0.86, sAz: 40, sEl: 50, fLz: 0.2, fRz: -0.18, fLx: 0.2, fRx: -0.2 });
const SWB = P({ hipYaw: -24, spYaw: -12, hdYaw: 34, hipY: -0.1, rAz: 56, rEl: -36, rR: 0.72, bAz: 24, bEl: 40, lAz: -14, lEl: -6, lR: 0.55, sAz: -6, sEl: 6, fLz: 0.24, fRz: -0.2, fLx: 0.22, fRx: -0.22 });
EB.ciksura = SWB;
const bb = { base: BOWB }, sb = { base: SWB };
const BOWC = {
  stag: stag(BOWB), death: death(BOWB),
  shoot: clip([
    { t: 0.3, e: 'out', hipYaw: -64, spYaw: -18, hdYaw: 80, lAz: 0, lEl: 4, lR: 0.98, sAz: 0, sEl: 90, rAz: -4, rEl: 8, rR: 0.98, bAz: 0, bEl: 0 },
    { t: 0.45, e: 'io' },
    { t: 0.98, e: 'out', rAz: -6, rEl: 18, rR: 0.5, spYaw: -24 },
    { t: 1.05, e: 'lin' },
    { t: 1.12, e: 'out', rAz: 24, rEl: 26, rR: 0.48 },
    R(1.6, BOWB),
  ], bb),
  volley: clip([ // the bow to the sky
    { t: 0.35, e: 'out', hipYaw: -50, spYaw: -10, hdYaw: 60, spPitch: -8, hdPitch: -20, lAz: 0, lEl: 40, lR: 0.98, sAz: 0, sEl: 130, rAz: -4, rEl: 44, rR: 0.95, bAz: 0, bEl: 40 },
    { t: 0.55, e: 'io', lEl: 58, rEl: 60, spPitch: -16, hdPitch: -34 },
    { t: 1.08, e: 'out', rAz: -6, rEl: 66, rR: 0.5, spPitch: -20 },
    { t: 1.15, e: 'lin' },
    { t: 1.22, e: 'out', rAz: 26, rEl: 70, rR: 0.46 },
    { t: 1.6, e: 'io', spPitch: -6, hdPitch: -6 },
    R(2.3, BOWB),
  ], bb),
  kick: clip([
    { t: 0.3, e: 'out', hipY: -0.02, spPitch: -10, hipYaw: -10, fRy: 0.42, fRz: 0.1, rAz: 50, rEl: -30, lAz: 40, lEl: -20 },
    { t: 0.42, e: 'io', fRy: 0.5, fRz: 0.0 },
    { t: 0.52, e: 'snap', fRy: 0.55, fRz: 0.75, hipZ: -0.08, spPitch: -18 },
    { t: 0.72, e: 'io', fRy: 0.1, fRz: 0.3 },
    R(1.15, BOWB),
  ], bb),
  taunt: clip([
    { t: 0.4, e: 'out', lAz: 10, lEl: 95, lR: 0.95, sAz: 0, sEl: 0, spPitch: -14, hdPitch: -26, rAz: 60, rEl: -10, rR: 0.7 },
    { t: 1.1, e: 'lin' },
    R(1.5, BOWB),
  ], bb),
};
const DRAW = clip([ // throws the bow aside, draws, raises the shield
  { t: 0.3, e: 'out', lAz: 75, lEl: 6, lR: 0.95, spYaw: 30, hdYaw: 0 },
  { t: 0.55, e: 'io', lAz: 40, lEl: -40, lR: 0.7 },
  { t: 0.9, e: 'out', rAz: -40, rEl: -50, rR: 0.6, bAz: -30, bEl: -80, spYaw: -20 },
  { t: 1.25, e: 'snap', rAz: 40, rEl: 60, rR: 0.9, bAz: 20, bEl: 120, lAz: -10, lEl: 10, lR: 0.6, sAz: -4, sEl: 8, spPitch: -12, hdPitch: -22, hipYaw: -24, spYaw: -12 },
  { t: 1.8, e: 'lin' },
  R(2.2, SWB),
], bb);
const SWC = {
  stag: stag(SWB), death: death(SWB),
  broken: clip([
    { t: 0.12, e: 'out', spPitch: -26, spYaw: 30, hipY: -0.2, hipZ: -0.18, hdPitch: -20, lAz: 100, lEl: 0, lR: 0.9, sAz: 130, rAz: 85, rEl: -40, rR: 0.85, bAz: 60, bEl: -30, fRz: -0.36 },
    { t: 1.2, e: 'io', spPitch: 16, hipY: -0.3 },
    R(1.6, SWB),
  ], sb),
  cut: clip([
    { t: 0.4, e: 'out', hipYaw: -34, spYaw: -44, hdYaw: 64, hipY: -0.14, rAz: 112, rEl: 46, rR: 0.82, bAz: 160, bEl: 60, lAz: 0, lEl: -10, lR: 0.6 },
    { t: 0.62, e: 'io', spYaw: -50, rAz: 118, bAz: 168 },
    { t: 0.7, e: 'in', hipYaw: -4, spYaw: 6, hdYaw: -6, rAz: 30, rEl: 6, rR: 1.0, bAz: 30, bEl: -8, hipZ: 0.16, fLz: 0.46 },
    { t: 0.82, e: 'lin', hipYaw: 16, spYaw: 50, hdYaw: -50, rAz: -60, rEl: -26, rR: 0.95, bAz: -110, bEl: -36 },
    { t: 1.1, e: 'out', rAz: -66, bAz: -130 },
    R(1.5, SWB),
  ], sb),
  cuts: clip([
    { t: 0.4, e: 'out', hipYaw: -34, spYaw: -44, hdYaw: 64, hipY: -0.14, rAz: 112, rEl: 46, rR: 0.82, bAz: 160, bEl: 60, lAz: 0, lEl: -10, lR: 0.6 },
    { t: 0.62, e: 'io', spYaw: -50, rAz: 118, bAz: 168 },
    { t: 0.7, e: 'in', hipYaw: -4, spYaw: 6, hdYaw: -6, rAz: 30, rEl: 6, rR: 1.0, bAz: 30, bEl: -8, hipZ: 0.16, fLz: 0.46 },
    { t: 0.82, e: 'lin', hipYaw: 16, spYaw: 50, hdYaw: -50, rAz: -60, rEl: -26, rR: 0.95, bAz: -110, bEl: -36 },
    { t: 1.12, e: 'out', hipYaw: 18, spYaw: 56, hdYaw: -60, rAz: -84, rEl: 18, rR: 0.8, bAz: -160, bEl: 30 },
    { t: 1.34, e: 'io', spYaw: 62, rAz: -88 },
    { t: 1.42, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 10, rEl: 0, rR: 1, bAz: 5, bEl: -6, hipZ: 0.24, fRz: 0.3 },
    { t: 1.56, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 66, rAz: 92, rEl: -14, bAz: 128, bEl: -20 },
    { t: 1.9, e: 'out', rAz: 100, bAz: 145 },
    R(2.4, SWB),
  ], sb),
  bash: clip([
    { t: 0.32, e: 'out', hipYaw: 10, spYaw: 26, hdYaw: -10, lAz: 30, lEl: -10, lR: 0.4, sAz: 30, sEl: 0, rAz: 70, rEl: -30, rR: 0.6, hipZ: -0.08 },
    { t: 0.46, e: 'io', lR: 0.36 },
    { t: 0.54, e: 'snap', hipYaw: -20, spYaw: -24, hdYaw: 30, lAz: -4, lEl: 4, lR: 1.0, sAz: -4, sEl: 4, hipZ: 0.28, fLz: 0.55 },
    { t: 0.75, e: 'lin' },
    R(1.2, SWB),
  ], sb),
  pike: clip([
    { t: 0.5, e: 'out', hipYaw: -50, spYaw: -40, hdYaw: 70, hipY: -0.12, hipZ: -0.12, rAz: 120, rEl: 34, rR: 0.82, bAz: 0, bEl: 12, lAz: 6, lEl: 14, lR: 0.95, sAz: 0, sEl: 40, fLz: 0.3, fRz: -0.3 },
    { t: 0.98, e: 'io', rAz: 128, rR: 0.86, hipZ: -0.16 },
    { t: 1.08, e: 'snap', hipYaw: 10, spYaw: 30, hdYaw: -20, rAz: -6, rEl: 10, rR: 1.0, bAz: 0, bEl: 6, hipZ: 0.26, fLz: 0.6, lAz: 40, lEl: -30, lR: 0.6 },
    { t: 1.35, e: 'lin' },
    R(1.9, SWB),
  ], sb),
  signal: clip([ // the sword to the sky, then down: the bowmen on the pavilion loose
    { t: 0.45, e: 'out', hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: -12, hdPitch: -24, rAz: 20, rEl: 96, rR: 0.98, bAz: 0, bEl: 120, lAz: -10, lEl: 6, lR: 0.55 },
    { t: 0.9, e: 'io', rEl: 88, rR: 0.86 },
    { t: 1.02, e: 'snap', rAz: 30, rEl: 40, rR: 1.0, bAz: 20, bEl: 20 },
    { t: 1.5, e: 'lin' },
    R(2.2, SWB),
  ], sb),
};
EC.ciksura = SWC;

const COMMON = { rig: 'ciksura', name: 'Cikṣura, Who Leads the Host', hp: 800, walk: 1.7, turn: 4.2, radius: 0.72, aggro: 99, poise: 135, tejas: 450, hitR: 0.3, heavy: true, voice: [64, true], trail: 0xffc890 };
const BOW = Object.assign({}, COMMON, {
  speed: 2.9, circle: [5.5, 9],
  attacks: [
    { id: 'shoot', dur: 1.6, act: [], range: 24, min: 3.5, track: 1.0, shootAt: 1.05, cd: [0.38, 0.85], w: 2 },
    { id: 'volley', dur: 2.3, act: [], range: 26, min: 4.0, track: 0.9, volley: 1.15, cd: [0.52, 0.95], w: 1.7 },
    { id: 'kick', dur: 1.15, act: [], range: 2.9, track: 0.35, aoe: { t: 0.52, r: 1.6, dmg: 20, stam: 40, at: 'front', off: 1.25, kb: 8 }, cd: [0.4, 0.8], w: 0, close: true },
  ],
});
const SWORD = Object.assign({}, COMMON, {
  speed: 3.3, circle: [3.2, 4.8], guard: 150,
  attacks: [
    { id: 'cut', dur: 1.5, act: [[0.66, 0.82]], dmg: 46, stam: 50, range: 3.9, track: 0.62, lunge: [[0.6, 0.8, 1.8]], cd: [0.6, 1.15], w: 2, kb: 6 },
    { id: 'cuts', dur: 2.4, act: [[0.66, 0.82], [1.38, 1.56]], dmg: 36, stam: 42, range: 3.9, track: 0.62, track2: [0.95, 1.28], lunge: [[0.6, 0.8, 1.6], [1.32, 1.52, 1.6]], cd: [0.75, 1.3], w: 1.8, kb: 5 },
    { id: 'bash', dur: 1.2, act: [[0.5, 0.64]], hands: ['L'], dmg: 26, stam: 60, range: 2.9, track: 0.4, lunge: [[0.46, 0.62, 1.2]], cd: [0.42, 0.8], w: 0, close: true, kb: 9 },
    { id: 'pike', dur: 1.9, act: [], range: 17, min: 6.0, track: 1.0, pikeAt: 1.08, cd: [0.7, 1.2], w: 2.2 },
    { id: 'signal', dur: 2.2, act: [], range: 26, min: 7.0, track: 0.6, volley: 1.05, cd: [0.7, 1.2], w: 1.3 },
  ],
});
EDEF.ciksura = SWORD;

export class Ciksura extends Enemy {
  constructor(world, kind, spawn) {
    super(world, kind, spawn);
    this.dmgK = 1; this.mode = 'bow'; this.def = BOW; this.reset(); // a general carries his own numbers, not the camp's tier
  }
  makeRig() {
    const rig = new Rig('ciksura'), M = rig.M;
    // a helmet with a buffalo's horns, Mahiṣa's mark, and a red crest
    const horn = new THREE.TorusGeometry(0.15, 0.024, 5, 10, Math.PI * 0.72);
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(horn, M.bone); h.position.set(sx * 0.1, 0.24, 0.01); h.rotation.set(0, sx > 0 ? 0 : Math.PI, -0.55); h.castShadow = true; rig.head.add(h); }
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.32, 5), M.cloth); crest.position.set(0, 0.47, -0.04); crest.rotation.x = -0.35; rig.head.add(crest);
    // the bow, held in the left hand; the pike, carried in the right while he throws it
    const bow = new THREE.Group(), arcR = 0.62, arc = new THREE.Mesh(new THREE.TorusGeometry(arcR, 0.022, 5, 18, Math.PI * 0.8), M.dark);
    arc.rotation.z = -Math.PI / 2 - Math.PI * 0.4; arc.position.y = arcR; bow.add(arc);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, arcR * 1.9, 3), M.gold); str.rotation.z = Math.PI / 2; str.position.y = arcR * 0.69; bow.add(str);
    bow.rotation.y = Math.PI / 2; rig.armL.hand.add(bow); rig.bow = bow;
    const pike = makeWeapon('spear', M); rig.armR.hand.add(pike); pike.visible = false; rig.pike = pike;
    return rig;
  }
  setMode(m) {
    this.mode = m; this.def = m === 'bow' ? BOW : SWORD; this.base = m === 'bow' ? BOWB : SWB; this.clips = m === 'bow' ? BOWC : SWC;
    const bow = m === 'bow'; this.rig.bow.visible = bow; this.rig.weapon.visible = !bow; if (this.rig.shield) this.rig.shield.visible = !bow;
    this.guardHp = this.def.guard || 0; this.next = null; this.lastId = null; // nothing chosen with the bow carries over to the sword
  }
  reset() {
    if (!this.mode) { super.reset(); return; } // the first call, from Enemy's constructor
    this.setMode('bow'); super.reset();
    this.state = 'dormant'; this.invulnerable = true; this.aggro = false;
    if (this.dropped) this.dropped.visible = false;
    this.rig.pike.visible = false;
  }
  _idlePose() { return this.base || SWB; }
  wake() { // when you pass the gate: he lifts his bow to his host and comes on
    if (this.state !== 'dormant') return;
    this.aggro = true; this.invulnerable = true; this.setState('taunt', 0.25);
    this.w.audio.growl(this.kind, true, this.def.voice);
  }
  pick(dist) {
    const close = this.def.attacks.find((a) => a.close);
    if (dist < 3.1 && this.lastId !== close.id && Math.random() < 0.4) return close;
    return super.pick(dist);
  }
  takeHit(h) {
    if (this.state === 'dormant' || this.state === 'taunt' || this.state === 'draw') { this.w.fx.sparks(h.point, _a.copy(h.dir).multiplyScalar(-1), 6, 3, [0.9, 0.8, 0.6]); this.w.audio.block(0.6); return 'blocked'; }
    const r = super.takeHit(h);
    if (!this.dead && this.mode === 'bow' && this.hp <= this.def.hp * 0.5) { // he throws the bow down and draws
      this.release(); this.airborne = false; this.setState('draw', 0.15); this.invulnerable = true; this.drawn = false; this.thrown = false;
      this.w.hud.hint('Cikṣura throws down his bow and draws. Break his guard, or go round it.', 5);
    }
    return r;
  }
  updateExtra(dt, dist, toP) {
    const w = this.w;
    if (this.state === 'dormant') return;
    if (this.state === 'taunt') {
      this.yaw = turnToward(this.yaw, toP, 2.5 * dt);
      if (this.t > 1.5) { this.invulnerable = false; this.cd = 0.4; this.setState('fight', 0.2); }
    } else if (this.state === 'draw') {
      this.yaw = turnToward(this.yaw, toP, 2 * dt);
      if (!this.thrown && this.t > 0.32) { this.thrown = true; this.rig.bow.visible = false; this._dropBow(); }
      if (!this.drawn && this.t > 1.0) { this.drawn = true; const t = this.t; this.setMode('sword'); this.state = 'draw'; this.t = t; w.audio.block(1.2); }
      if (this.t > 1.25 && !this.roared) { this.roared = true; w.audio.growl(this.kind, true, this.def.voice); w.shake(0.3); }
      if (this.t >= 2.2) { this.invulnerable = false; this.roared = false; this.cd = 0.3; this.setState('fight', 0.15); }
    }
  }
  animExtra(P) {
    if (this.state === 'dormant') { Object.assign(P, BOWB); P.spPitch += Math.sin(this.w.time * 1.1) * 1.5; P.hdYaw = 20 + Math.sin(this.w.time * 0.3) * 18; }
    else if (this.state === 'taunt') sampleInto(BOWC.taunt, this.t, P);
    else if (this.state === 'draw') sampleInto(DRAW, this.t, P);
    else Object.assign(P, this.base);
  }
  update(dt) {
    super.update(dt);
    if (this.dead || this.gone || this.state !== 'attack') { if (this.rig.pike.visible && this.state !== 'attack') { this.rig.pike.visible = false; if (this.mode === 'sword') this.rig.weapon.visible = true; } return; }
    const A = this.cur, t = this.t, w = this.w;
    if (A.volley && !this.evDone.volley && t >= A.volley) {
      this.evDone.volley = true;
      const p = w.player, rain = w.l6rain;
      if (this.mode === 'bow') { rain.loose(this.rig.handL, 9); w.audio.bow(); }
      else { // the bowmen on the pavilion's verandah loose at his signal
        for (const sx of [-1, 1]) rain.loose(new V3(sx * (3 + Math.random() * 4), w.level.height(0, -172) + 5.6, -172.6), 5);
        w.after(0.05, () => { for (let i = 0; i < 3; i++) w.after(i * 0.07, () => w.audio.bow()); });
      }
      rain.whistle();
      rain.volley(p.pos.x + p.vel.x * 0.45, p.pos.z + p.vel.z * 0.45, this.mode === 'bow' ? 4 : 5, { dmg: 40, delay: this.mode === 'bow' ? 1.5 : 1.35, from: this });
    }
    if (A.pikeAt) {
      if (t > 0.15 && t < A.pikeAt && !this.rig.pike.visible && !this.evDone.pike) { this.rig.pike.visible = true; this.rig.weapon.visible = false; }
      if (!this.evDone.pike && t >= A.pikeAt) { this.evDone.pike = true; this.rig.pike.visible = false; this._throw(); }
      if (this.evDone.pike && t > A.pikeAt + 0.35) this.rig.weapon.visible = true;
    }
  }
  _shoot() { // a single shaft, aimed a little ahead of you
    const p = this.w.player, from = _a.copy(this.rig.handL); from.y += 0.05;
    const tof = from.distanceTo(p.pos) / 30;
    _b.copy(p.pos); _b.y += 1.0; _b.x += p.vel.x * tof * 0.7; _b.z += p.vel.z * tof * 0.7; _b.sub(from).normalize();
    this.w.proj.arrow(from, _b, 30, 26, this); this.w.audio.bow();
  }
  _throw() { // the pike: heavier and faster than an arrow
    const w = this.w, p = w.player, from = _a.copy(this.rig.handR); from.y += 0.1;
    const tof = from.distanceTo(p.pos) / 32;
    _b.copy(p.pos); _b.y += 1.0; _b.x += p.vel.x * tof * 0.6; _b.z += p.vel.z * tof * 0.6; _b.sub(from).normalize();
    w.proj.arrow(from, _b, 32, 54, this);
    const pr = w.proj.list[w.proj.list.length - 1]; pr.mesh.geometry = pikeGeo(); pr.mesh.material = this.rig.M.dark; pr.life = 2.6;
    w.audio.whoosh(1.8, true);
  }
  _aoe(o) { // 'front': a patch o.off metres in front of him
    if (o.at !== 'front') return super._aoe(o);
    const c = { x: this.pos.x + Math.sin(this.yaw) * o.off, z: this.pos.z + Math.cos(this.yaw) * o.off };
    const w = this.w, p = w.player, y = w.level.height(c.x, c.z);
    w.fx.dust({ x: c.x, y, z: c.z }, 6, 0.8, 0.3); w.audio.hit(true, false);
    const dd = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
    if (dd < o.r + p.radius * 0.5 && Math.abs(p.pos.y - y) < 1.6) {
      _b.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const res = p.takeHit({ dmg: o.dmg, stam: o.stam, dir: _b, kb: o.kb, heavy: !!o.heavyHit, from: this });
      if (res === 'hit' || res === 'dead') w.onPlayerHit(this, this.cur);
    }
  }
  _dropBow() { // the bow lies where he threw it until the fight is reset
    if (!this.dropped) {
      const g = new THREE.Group(), arc = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.033, 5, 18, Math.PI * 0.8), this.rig.M.dark); arc.rotation.x = -Math.PI / 2; g.add(arc);
      this.w.scene.add(g); this.dropped = g;
    }
    const a = this.yaw + Math.PI / 2, x = this.pos.x + Math.sin(a) * 2.2, z = this.pos.z + Math.cos(a) * 2.2;
    this.dropped.position.set(x, this.w.level.height(x, z) + 0.04, z); this.dropped.rotation.y = Math.random() * 6; this.dropped.visible = true;
    this.w.audio.block(0.5);
  }
}
let _pg = null;
function pikeGeo() { // a long shaft and a leaf blade, pointing along +z as the arrow mesh does
  if (_pg) return _pg;
  const s = new THREE.CylinderGeometry(0.022, 0.026, 2.2, 5); s.rotateX(Math.PI / 2);
  const h = new THREE.ConeGeometry(0.055, 0.34, 4); h.rotateX(Math.PI / 2); h.translate(0, 0, 1.25);
  const parts = [s.toNonIndexed(), h.toNonIndexed()], n = parts[0].attributes.position.count + parts[1].attributes.position.count;
  const pos = new Float32Array(n * 3); pos.set(parts[0].attributes.position.array, 0); pos.set(parts[1].attributes.position.array, parts[0].attributes.position.count * 3);
  _pg = new THREE.BufferGeometry(); _pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); _pg.computeVertexNormals();
  return _pg;
}
// sample a clip into a pose object (anims.sample works on full poses; P here is the enemy's target pose)
function sampleInto(c, t, out) {
  const K = c.keys;
  if (t <= K[0].t) return Object.assign(out, K[0].p);
  for (let i = 1; i < K.length; i++) if (t <= K[i].t) { const a = K[i - 1], b = K[i], u = b.e((t - a.t) / (b.t - a.t)); for (const k in a.p) out[k] = a.p[k] + (b.p[k] - a.p[k]) * u; return out; }
  return Object.assign(out, K[K.length - 1].p);
}
KLASS.ciksura = Ciksura;
