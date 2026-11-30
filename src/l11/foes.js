// Aruṇa, on his rock in the Nandini. He fasted until Brahma promised him that nothing with two legs or four would ever
// kill him, so every blow you strike sparks off his skin: it jars him (his poise still breaks) but his bar does not move.
// Bees have six legs. Round the rim of the rock hang the combs of the rock-bee; bring him against one (make his run end
// in it, make his leap land under it, or break his stance beside it) and the swarm comes down on him. While the bees are
// on him his bar falls on its own and your blows bite. Each hive rises once; when the last has risen, the bees stay.
// "Against one" is generous: with a comb within COMB.near of the spot where his run passes you or his leap locks on
// you, and not behind him, the run goes on into it and the leap comes down under it, wherever on the rock he started.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES } from '../enemies.js';
import { arunaHead, arunaDress } from './sculpt.js';
import { Rig, KINDS } from '../rig.js';
import { EB, EC, clip, R, P as POSE } from '../anims.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sat, turnToward, yawOf, angDiff, clamp } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3();
const rand = (a, b) => a + Math.random() * (b - a);
const COMB = { near: 5.5, turn: 3.2, touch: 3.6, land: 3.4, stride: 0.21, strides: 6 };

// ---------------- the body: a king of the asuras, dark red, in the gold of the Yakshagana stage ----------------
KINDS.aruna = {
  scale: 2.1, limb: 1.22, torso: 1.22, shoulder: 1.3, arm: 1.07, leg: 0.97, hunch: 6,
  skin: 0x5c2a20, cloth: 0x8e1c12, cloth2: 0xb8801e, gold: 0xe2b04a, steel: 0x7d7468, hair: 0x0a0806, eye: 0xffd27a,
  weapon: 'gada', shield: null, head: 'crown', boss: true, dhoti: 1.08, look: { head: arunaHead, costume: arunaDress },
};
const b = EB.aruna = POSE(Object.assign({}, EB.boss, { rAz: 50, rEl: -50, rR: 0.9, bAz: 120, bEl: -40 }));
{
  const run = [], step = 0.105;
  for (let i = 0, t = 0.98; t < 2.12; i++, t += step) {
    const s = i % 2 ? 1 : -1;
    run.push({ t, e: 'io', hipY: -0.22 + (i % 2) * 0.05, spPitch: 32, hdPitch: -12, hipYaw: 0, spYaw: s * 8, fLz: s > 0 ? 0.62 : -0.5, fRz: s > 0 ? -0.5 : 0.62, fLy: s > 0 ? 0 : 0.28, fRy: s > 0 ? 0.28 : 0, fLx: 0.24, fRx: -0.24, lAz: 30 + s * 30, lEl: -30 + s * 20, lR: 0.8 });
  }
  // The first run has two scraping steps. On the return he plants once, then takes the same strides.
  const rush = (again) => {
    const launch = again ? 0.6 : 0.98, advance = 0.98 - launch;
    return clip([
      { t: again ? 0.22 : 0.45, e: 'out', hipY: -0.38, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 36, hdPitch: -30, hipZ: -0.1, rAz: 104, rEl: -24, rR: 0.86, bAz: 170, bEl: -12, lAz: 8, lEl: -22, lR: 0.78, sAz: 60, fLz: 0.36, fRz: -0.4, fLx: 0.27, fRx: -0.27 },
      { t: again ? 0.36 : 0.62, e: 'io', fRz: -0.18, fRy: 0.18 },
      ...(again ? [] : [{ t: 0.72, e: 'in', fRz: -0.46, fRy: 0 }, { t: 0.82, e: 'io', fRz: -0.2, fRy: 0.16 }]),
      { t: launch - 0.06, e: 'in', hipY: -0.44, spPitch: 40, fRz: -0.44, fRy: 0 },
      ...run.map(k => ({ ...k, t: k.t - advance })),
      { t: 2.36 - advance, e: 'out', hipY: -0.32, spPitch: 6, hdPitch: 6, fLz: 0.5, fRz: -0.36, fLy: 0, fRy: 0, lAz: 40, lEl: -40 },
      { t: 2.7 - advance, e: 'io', spPitch: 2 },
      R(again ? 2.75 : 3.0, b),
    ], { base: b });
  };
  EC.aruna = Object.assign({}, EC.boss, {
    rush: rush(false), rush2: rush(true),
    // three blows that do not stop: across, back, and the mace brought down over the head
    chain: clip([
      { t: 0.35, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 80, hipY: -0.17, rAz: 120, rEl: 10, rR: 0.85, bAz: 170, bEl: 12, lAz: -10, lEl: -10, lR: 0.6 },
      { t: 0.66, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
      { t: 0.76, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 22, hdYaw: -6, hipY: -0.37, rAz: 20, rEl: -34, rR: 1, bAz: 15, bEl: -7, hipZ: 0.2, fLz: 0.45 },
      { t: 0.88, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -30, bAz: -118, bEl: -12 },
      { t: 1.12, e: 'out', hipYaw: 20, spYaw: 64, spPitch: 0, hdYaw: -70, hipY: -0.17, rAz: -84, rEl: 6, rR: 0.8, bAz: -160, bEl: 10 },
      { t: 1.26, e: 'io', spYaw: 68, rAz: -88 },
      { t: 1.34, e: 'in', hipYaw: 0, spYaw: 0, spPitch: 22, hdYaw: 0, hipY: -0.38, rAz: 10, rEl: -34, rR: 1, bAz: 5, bEl: -8, hipZ: 0.24, fRz: 0.3 },
      { t: 1.46, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 70, rAz: 90, rEl: -30, bAz: 125, bEl: -12 },
      { t: 1.9, e: 'out', spPitch: -20, hipY: -0.06, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 105, rR: 0.85, bAz: 8, bEl: 150, lAz: 10, lEl: 95, lR: 0.8, hipZ: 0, fRz: -0.12 },
      { t: 2.12, e: 'io', spPitch: -26, rEl: 116, bEl: 164, lEl: 105 },
      { t: 2.2, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
      { t: 2.28, e: 'lin', spPitch: 42, hipY: -0.38, hipZ: 0.22, rAz: -16, rEl: -56, bAz: 0, bEl: -25, lAz: 5, lEl: -35, lR: 0.9, fLz: 0.45 },
      { t: 2.7, e: 'out' },
      R(3.2, b),
    ], { base: b }),
  });
}

EDEF.aruna = {
  // between the swarms he presses: a close circle, quick cleaver cuts, and a much heavier run and leap
  rig: 'aruna', name: 'Aruṇa, Whom Nothing Kills', hp: 3600, speed: 4.0, walk: 2.1, turn: 4.2, radius: 1.05, aggro: 99, poise: 170, tejas: 8000, circle: [3.6, 5.4], hitR: 0.42, heavy: true, boss: true, trail: 0xffc070, voice: [48, true],
  attacks: [
    { id: 'sweep', dur: 1.8, act: [[0.77, 0.96]], dmg: 60, stam: 55, range: 5.0, track: 0.48, lunge: [[0.72, 0.93, 1.8]], cd: [0.8, 1.25], w: 2, kb: 6.5 },
    { id: 'combo', dur: 2.55, act: [[0.77, 0.96], [1.47, 1.66]], dmg: 51, stam: 48, range: 5.0, track: 0.48, track2: [1.0, 1.23], lunge: [[0.72, 0.93, 1.8], [1.44, 1.63, 2.0]], cd: [0.9, 1.35], w: 1.8, kb: 6 },
    { id: 'rush', dur: 3.0, act: [[0.98, 2.12]], body: [1.25, 0.95], dmg: 112, stam: 90, range: 26, min: 5.2, track: 0.92, charge: [0.98, 2.12, 12.5], steer: 0.5, over: 4.5, cd: [0.5, 1.0], w: 3.0, kb: 9, heavyHit: true, unblockable: true },
    { id: 'leap', dur: 2.3, act: [], range: 17, min: 6.0, track: 0.5, leap: [0.55, 1.15], air: [0.58, 1.1], aoe: { t: 1.15, r: 3.8, dmg: 134, stam: 80, at: 'self', kb: 8, heavyHit: true }, cd: [0.6, 1.1], w: 2.4 },
    { id: 'stomp', dur: 1.2, act: [], range: 2.9, track: 0.1, aoe: { t: 0.55, r: 3.1, dmg: 46, stam: 40, at: 'self', kb: 9 }, cd: [0.4, 0.8], w: 0, close: true },
    { id: 'chain', dur: 3.2, act: [[0.72, 0.9], [1.3, 1.48], [2.17, 2.3]], dmg: 48, stam: 46, range: 5.0, track: 0.5, track2: [0.95, 1.12], track3: [1.5, 1.85], lunge: [[0.68, 0.86, 1.8], [1.28, 1.44, 1.6], [2.14, 2.28, 1.4]], aoe: { t: 2.29, r: 2.4, dmg: 30, stam: 40, at: 'tip', kb: 6 }, cd: [1.3, 1.8], w: 0.95, kb: 6.5 },
  ],
  // in the second half a run that missed turns on its heel and goes again
  again: { id: 'rush', clip: 'rush2', dur: 2.75, act: [[0.6, 1.74]], body: [1.25, 0.95], dmg: 112, stam: 90, range: 26, track: 0.58, charge: [0.6, 1.74, 13.5], steer: 0.45, over: 4.5, cd: [0.7, 1.2], w: 0, kb: 9, heavyHit: true, unblockable: true },
};

// ---------------- the swarm: points, one cloud per hive ----------------
const PER = 190;
class Swarm {
  constructor(w, hives) {
    this.w = w; this.hives = hives; const n = this.n = hives.length * PER;
    this.p = new Float32Array(n * 3); this.home = new Float32Array(n * 3); this.st = new Uint8Array(n); this.ph = new Float32Array(n); this.k = new Float32Array(n);
    const seed = new Float32Array(n);
    for (let h = 0; h < hives.length; h++) {
      const c = hives[h].comb; c.updateMatrixWorld(true);
      for (let i = 0; i < PER; i++) {
        const j = h * PER + i, u = Math.random() * 2 - 1, v = Math.random(), wd = 0.85 * Math.sqrt(Math.max(0, 1 - Math.pow(v * 2 - 1, 2) * 0.6));
        _a.set(u * wd, -0.2 - v * 2.5, 0.18 + Math.random() * 0.12); c.localToWorld(_a);
        this.home.set([_a.x, _a.y, _a.z], j * 3); this.p.set([_a.x, _a.y, _a.z], j * 3);
        this.ph[j] = Math.random() * 6.283; this.k[j] = Math.random(); seed[j] = Math.random();
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.U = { uT: { value: 0 }, uScale: { value: 600 }, uFlash: { value: 0 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.U,
      vertexShader: `attribute float aSeed; uniform float uT, uScale; varying float vG;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
          vG=step(0.7,fract(sin(aSeed*91.7+floor(uT*14.0+aSeed*7.0))*437.5));
          gl_PointSize=max(1.5,(0.09+vG*0.03)*uScale/max(0.1,-mv.z)); }`,
      fragmentShader: `uniform float uFlash; varying float vG;
        void main(){ vec2 d=gl_PointCoord-0.5; if(dot(d,d)>0.25) discard; gl_FragColor=vec4(mix(vec3(0.05,0.032,0.01),vec3(1.1,0.68,0.16),vG)*(1.0+uFlash*1.5),0.95); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; w.scene.add(this.mesh);
    this.size = new THREE.Vector2();
  }
  reset() { this.st.fill(0); this.p.set(this.home); }
  release(h) { for (let i = h * PER; i < (h + 1) * PER; i++) { this.st[i] = 1; this.k[i] = Math.random(); } }
  recall(h) { for (let i = h * PER; i < (h + 1) * PER; i++) if (this.st[i] === 1 || this.st[i] === 2) this.st[i] = 3; }
  recallAll() { for (let i = 0; i < this.n; i++) if (this.st[i] === 1 || this.st[i] === 2) this.st[i] = 3; }
  update(dt, boss) {
    const t = this.w.time, P = this.p, H = this.home, bp = boss.pos, S = boss.rig.scale;
    this.U.uT.value = t; this.U.uFlash.value = this.w.level.flash || 0;
    this.w.renderer.getSize(this.size); this.U.uScale.value = this.size.y * this.w.renderer.getPixelRatio() * 0.9;
    let near = 0, home = 0;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3, st = this.st[i], ph = this.ph[i], k = this.k[i];
      let tx, ty, tz, rate;
      if (st === 0) { // a curtain over the comb, never still
        P[j] = H[j] + Math.sin(t * 7 + ph) * 0.05; P[j + 1] = H[j + 1] + Math.sin(t * 9 + ph * 2) * 0.04; P[j + 2] = H[j + 2] + Math.cos(t * 8 + ph) * 0.05;
        continue;
      }
      if (st === 3) { tx = H[j]; ty = H[j + 1]; tz = H[j + 2]; rate = 2.2; }
      else { // round his body in shells, high and low, faster the nearer
        const a = ph + t * (2.2 + k * 2.4) * (k > 0.5 ? 1 : -1), rr = (0.35 + k * 0.55) * S;
        tx = bp.x + Math.cos(a) * rr; tz = bp.z + Math.sin(a) * rr; ty = bp.y + (0.25 + ((ph * 3.1 + k * 7) % 1) * 1.9) * S + Math.sin(t * 5 + ph) * 0.3;
        rate = st === 1 ? 1.6 + k : 7;
      }
      const dx = tx - P[j], dy = ty - P[j + 1], dz = tz - P[j + 2], d = Math.hypot(dx, dy, dz) || 1e-4;
      if (st === 1) { const step = Math.min(d, (9 + k * 5) * dt); P[j] += dx / d * step + Math.sin(t * 13 + ph) * 0.03; P[j + 1] += dy / d * step + Math.cos(t * 11 + ph) * 0.03; P[j + 2] += dz / d * step; if (d < 1.2) this.st[i] = 2; }
      else if (st === 3) { const step = Math.min(d, (5 + k * 3) * dt); P[j] += dx / d * step + Math.sin(t * 13 + ph) * 0.02; P[j + 1] += dy / d * step; P[j + 2] += dz / d * step; if (d < 0.05) this.st[i] = 0; }
      else { const q = 1 - Math.exp(-rate * dt); P[j] += dx * q + Math.sin(t * 17 + ph) * 0.04; P[j + 1] += dy * q + Math.cos(t * 15 + ph) * 0.04; P[j + 2] += dz * q; }
      near++;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this._buzz(dt, near / PER, boss);
    void home;
  }
  _buzz(dt, k, boss) { // a drone of wings, louder with every swarm in the air and the nearer it is
    const au = this.w.audio, c = au.ctx; if (!c || c.state !== 'running') return;
    if (!this.bz) {
      const g = c.createGain(); g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 760; f.Q.value = 1.6; f.connect(g); g.connect(au.sfx);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 11; lg.gain.value = 9; lfo.connect(lg); lfo.start();
      for (const fr of [176, 183, 231, 352]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; lg.connect(o.frequency); const og = c.createGain(); og.gain.value = fr > 300 ? 0.25 : 0.5; o.connect(og); og.connect(f); o.start(); }
      this.bz = g;
    }
    const pl = this.w.player.pos, d = Math.hypot(boss.pos.x - pl.x, boss.pos.z - pl.z), idle = this.w.bossState > 0 || d < 26 ? 0.02 : 0;
    this.bz.gain.setTargetAtTime(au.muted ? 0 : Math.min(0.5, k * 0.22 * clamp(1.4 - d / 30, 0.2, 1.2) + idle), c.currentTime, 0.25);
  }
}

// ---------------- Aruṇa ----------------
class Aruna extends Boss {
  makeRig() {
    const rig = new Rig('aruna');
    // a mala of rudraksha across the chest: the beads of his long penance
    const geos = [], g0 = new THREE.IcosahedronGeometry(0.024, 1);
    for (let i = 0; i < 22; i++) { const u = i / 21, a = -1.05 + u * 2.1, g = g0.clone(); g.translate(Math.sin(a) * 0.17, 0.27 - Math.cos(a) * 0.15, 0.135 + Math.cos(a) * 0.02); geos.push(g); }
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0x3a1e12, roughness: 0.5 })); m.castShadow = true; rig.chest.add(m);
    rig.mats.push(m.material);
    return rig;
  }
  reset() {
    super.reset();
    this.stungT = 0; this.boonFlash = 0; this.chained = false; this.ts = 1; this.allSpent = false; this.shareFloor = 0; this.stings = 0;
    const L = this.w.level;
    if (L.hives) for (const h of L.hives) { h.used = false; h.shake = 0; h.comb.position.copy(h.comb.userData.home); h.comb.rotation.x = 0; h.comb.material.color.set(0xc09050); h.comb.material.emissive.set(0x281400); }
    if (this.swarm) this.swarm.reset();
  }
  // the nearest hive still hanging, within d of where he stands
  nearHive(d) {
    let best = null, bd = d;
    for (const h of this.w.level.hives) { if (h.used) continue; const dd = Math.hypot(h.x - this.pos.x, h.z - this.pos.z); if (dd < bd) { bd = dd; best = h; } }
    return best;
  }
  // the comb still hanging nearest to a spot, if it is within d of it and not behind him
  combBy(at, d) {
    if (this.stungT > 0) return null;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let best = null, bd = d;
    for (const h of this.w.level.hives) {
      if (h.used) continue;
      const dd = Math.hypot(h.x - at.x, h.z - at.z);
      if (dd < bd && (h.x - this.pos.x) * fx + (h.z - this.pos.z) * fz > 0) { bd = dd; best = h; }
    }
    return best;
  }
  // His leap comes down just short of where you stood. With a comb by you he carries on and lands under it: chosen
  // once as his aim locks, turned to before his feet leave the rock. That comb falls when he lands, however coarse the
  // frames (the blow is resolved a frame's travel short of the landing).
  aimLeap(A, dt) {
    if (this.t < A.track || this.evDone.aimed) return;
    if (this.leapTo === undefined) {
      this.leapTo = null;
      const h = this.leapComb = this.combBy(this.w.player.pos, COMB.near);
      if (h) {
        const ux = this.pos.x + Math.sin(this.yaw) * this.leapDist - h.x, uz = this.pos.z + Math.cos(this.yaw) * this.leapDist - h.z, ul = Math.hypot(ux, uz);
        if (ul > COMB.land) { this.leapTo = [h.x + ux / ul * COMB.land, h.z + uz / ul * COMB.land]; this.leapDist = Math.hypot(this.leapTo[0] - this.pos.x, this.leapTo[1] - this.pos.z); }
      }
    }
    if (!this.leapTo) { this.evDone.aimed = true; return; }
    const to = yawOf(this.leapTo[0] - this.pos.x, this.leapTo[1] - this.pos.z);
    if (this.t < A.leap[0]) this.yaw = turnToward(this.yaw, to, 9 * dt); else { this.yaw = to; this.evDone.aimed = true; }
  }
  strikeHive(h, how) {
    const w = this.w, L = w.level, idx = L.hives.indexOf(h);
    h.used = true; h.shake = 1;
    h.comb.material.color.set(0x4a3a2a); h.comb.material.emissive.set(0x000000);
    this.swarm.release(idx);
    for (let i = 0; i < 26; i++) w.fx.alpha.spawn({ x: h.cx + (Math.random() - 0.5) * 1.2, y: h.cy + Math.random() * 2, z: h.cz + (Math.random() - 0.5) * 1.2, vx: (Math.random() - 0.5) * 1.5, vy: -1 - Math.random() * 2, vz: (Math.random() - 0.5) * 1.5, life: 1.2, s0: 0.12, s1: 0.1, r: 0.35, g: 0.24, b: 0.06, a: 0.9, grav: 7 }); // comb and honey falling
    w.shake(0.5); w.audio.slam(1.5);
    this.release(); this.airborne = false; this.stunned = false;
    this.stungT = 9.5; this.ts = this.phase > 1 ? 0.95 : 0.85;
    if (L.hives.every((q) => q.used)) this.allSpent = true;
    this.shareFloor = this.allSpent ? 0 : Math.max(0, this.hp - this.def.hp * 0.26); // a share per hive: the swarm and your blade together take this much, then it goes home
    this.beeHurt(this.def.hp * 0.13);
    if (!this.dead) this.setState('stung', 0.1);
    this.stings = (this.stings || 0) + 1;
    if (this.stings === 1) w.cue('The bees are on him. Now your blade bites.', 4);
    w.emit('hiveStruck', h, how);
  }
  shareTaken() { // this swarm has had its share: it lifts off him
    if (this.shareFloor > 0 && this.hp <= this.shareFloor + 0.5 && this.stungT > 0) { this.hp = Math.max(this.hp, this.shareFloor); this.stungT = 1e-4; this.w.bossBar(this.hp / this.def.hp); }
  }
  beeHurt(n) { // the bees take what they take, but never the last of him: that blow is yours
    if (this.dead) return;
    const floor = Math.max(this.def.hp * 0.03, this.shareFloor || 0);
    if (this.hp <= floor) { this.shareTaken(); return; }
    this.hp = Math.max(floor, this.hp - n); if (n > this.def.hp * 0.01) this.rig.flash = Math.max(this.rig.flash, 0.6);
    this.w.bossBar(this.hp / this.def.hp); this.shareTaken();
    if (this.phase === 1 && this.hp <= this.def.hp * 0.52 && this.state !== 'roar' && this.state !== 'rise') {
      this.phase = 2; this.release(); this.setState('roar', 0.15); this.stunned = false; this.dmgTaken = 0.35; this.poise = this.def.poise;
      this.evRoar = false; this.w.onBossPhase(2);
    }
  }
  takeHit(h) {
    if (this.dead || this.gone) return 'none';
    const w = this.w;
    if (this.stungT > 0 && this.awake && this.state !== 'rise') { // the bees are on him: real wounds, and he cannot guard against you and them both
      const ph = this.phase, k = this.dmgTaken; if (this.state !== 'roar') this.dmgTaken = 1.3;
      const res = super.takeHit(h); if (this.phase === ph) this.dmgTaken = k;
      if (!this.dead) this.shareTaken();
      return res;
    }
    w.fx.sparks(h.point, _a.copy(h.dir).multiplyScalar(-1), h.heavy ? 28 : 16, h.heavy ? 8 : 6, [2.6, 1.9, 0.7]);
    w.audio.block(h.heavy ? 1 : 0.7);
    this.boonFlash = 1;
    if (!this.awake || this.state === 'rise' || this.state === 'sit') return 'blocked';
    this.aggro = true;
    if (!this.toldBoon) { this.toldBoon = true; w.cue(`Your blade turns on his skin: by Brahma's boon nothing with two legs or four can kill him.<br>It still shakes him. Break his stance beside a hive.`, 6); }
    if (this.state !== 'roar' && this.state !== 'stung' && !this.stunned) { this.poise -= h.poise; this.poiseT = 4; }
    this.knock.addScaledVector(h.dir, h.kb * 0.08);
    if (this.poise <= 0) this.onPoiseBreak(h);
    return 'blocked';
  }
  onPoiseBreak(h) {
    if (this.state === 'roar' || this.state === 'rise' || this.state === 'stung') { this.poise = this.def.poise; return; }
    const hv = this.stungT > 0 ? null : this.nearHive(5.6);
    if (hv) { this.poise = this.def.poise; this.strikeHive(hv, 'stagger'); return; }
    super.onPoiseBreak(h);
  }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.8 || (behind && dist < 3.8)) && this.lastId !== 'stomp' && Math.random() < 0.55) return this.def.attacks[4];
    return Enemy.prototype.pick.call(this, dist);
  }
  // his run: it turns him toward you while he paws the ground, then it can only lean; anything that does not give stops him
  _hits(dist, dy) {
    const A = this.cur;
    if (!A.charge) { if (A.leap) this.aimLeap(A, this._dt || 1 / 60); super._hits(dist, dy); return; }
    const t = this.t, w = this.w, p = w.player, dt = this._dt || 1 / 60;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = p.pos.x - this.pos.x, rz = p.pos.z - this.pos.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t >= c0 && t < c1) {
      const moved = Math.hypot(this.pos.x - this._lx, this.pos.z - this._lz), want = A.charge[2] * this.ts * dt;
      const ahead = along > 1.2 * this.radius && !p.dead;
      // you are out of his way: a comb hanging by where you stood draws the rest of the run into it
      if (this.comb === undefined && !ahead) this.comb = p.dead ? null : this.combBy(this.pos, COMB.near + 1.2 * this.radius); // he is that far short of you
      if (this.comb) this.yaw = turnToward(this.yaw, yawOf(this.comb.x - this.pos.x, this.comb.z - this.pos.z), COMB.turn * dt);
      else if (ahead) this.yaw = turnToward(this.yaw, yawOf(rx, rz), A.steer * dt);
      // the rock stops him when he meets it square; under a comb any meeting will do
      const AR = w.level.arena, ax = this.pos.x - AR.x, az = this.pos.z - AR.z, ad = Math.hypot(ax, az) || 1;
      const brush = ad > AR.r - this.radius - 0.25 && fx * ax + fz * az > ad * 0.15 && this.stungT <= 0 && this.nearHive(COMB.touch);
      const square = moved < want * 0.4 && !(this.comb && !this.comb.used); // drawn to a comb, he scrapes along the rock until he is under it
      if (t > c0 + 0.15 && want > 1e-5 && (square || brush)) { this._lx = this.pos.x; this._lz = this.pos.z; this.crash(); return; }
      if ((along < -(A.over || 3) && !this.comb) || (p.dead && t > c0 + 0.5)) this.t = c1;
      // the run does not tire short of you: it ends past you or against the rock (two more strides at a time)
      else if (t >= c1 - 0.09 && this.strides < COMB.strides) { this.t -= COMB.stride; this.strides++; }
      if (Math.random() < dt * 40) { const x = this.pos.x - fx * 1.2 + (Math.random() - 0.5), z = this.pos.z - fz * 1.2 + (Math.random() - 0.5); if (w.level.wet(x, z)) w.fx.splash(_a.set(x, this.pos.y + 0.1, z), 4); else w.fx.alpha.spawn({ x, y: this.pos.y + 0.1, z, vx: -fx * 1.5 + (Math.random() - 0.5), vy: 0.6 + Math.random(), vz: -fz * 1.5 + (Math.random() - 0.5), life: 0.8, s0: 0.4, s1: 1.6, r: 0.22, g: 0.16, b: 0.12, a: 0.18, drag: 1.2 }); }
      for (let i = 0; i < A.act.length; i++) {
        if (this.hitDone[i] || Math.abs(dy) > 2.4) continue;
        if (!(along > -0.4 * this.radius && along < this.radius * A.body[0] + p.radius && Math.abs(side) < this.radius * A.body[1] + p.radius)) continue;
        const sg = side >= 0 ? 1 : -1; _d.set(fx * 0.6 + fz * sg * 0.8, 0, fz * 0.6 - fx * sg * 0.8).normalize();
        const res = p.takeHit({ dmg: A.dmg, stam: A.stam, dir: _d, kb: A.kb, heavy: true, unblockable: true, from: this });
        if (res !== 'dodged') this.hitDone[i] = true;
        if (res === 'hit' || res === 'dead') w.onPlayerHit(this, A);
      }
    } else if (t < c0) { this.yaw = turnToward(this.yaw, yawOf(rx, rz), 2.6 * dt); }
    this._lx = this.pos.x; this._lz = this.pos.z;
  }
  crash() { // ran into the rock of the rim: if a comb hangs there, it comes down on him
    const w = this.w, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    w.shake(0.85); w.audio.slam(3); w.hitstop(0.07);
    _a.set(this.pos.x + fx * 1.4, this.pos.y + 1.6, this.pos.z + fz * 1.4);
    w.fx.sparks(_a, _b.set(-fx, 0.6, -fz), 30, 8, [1.4, 1.1, 0.7]);
    for (let i = 0; i < 24; i++) w.fx.alpha.spawn({ x: _a.x + (Math.random() - 0.5), y: _a.y + Math.random(), z: _a.z + (Math.random() - 0.5), vx: -fx * 2 + (Math.random() - 0.5) * 2, vy: 0.5 + Math.random(), vz: -fz * 2 + (Math.random() - 0.5) * 2, life: 1.2, s0: 0.3, s1: 1.8, r: 0.22, g: 0.18, b: 0.15, a: 0.25, drag: 1.5 });
    this.release(); this.airborne = false; this.knock.set(-fx * 3, 0, -fz * 3);
    const hv = this.nearHive(COMB.touch);
    if (hv) { this.strikeHive(hv, 'rush'); return; }
    this.stunned = true; this.stunDur = 1.5; this.poise = this.def.poise; this.setState('stun', 0.08); w.audio.guardBreak(); w.onBossStun();
    if (!this.toldRock && !this.stings) { this.toldRock = true; w.cue('Bare rock only dazes him. Make his run end under a comb.', 4); }
  }
  _aoe(o) {
    super._aoe(o);
    if (this.cur && this.cur.leap && this.stungT <= 0) { const hv = this.leapComb && !this.leapComb.used ? this.leapComb : this.nearHive(o.r + 0.9); if (hv) this.strikeHive(hv, 'leap'); }
  }
  startAttack(A, dist) { super.startAttack(A, dist); this._lx = this.pos.x; this._lz = this.pos.z; this.comb = undefined; this.leapTo = undefined; this.leapComb = null; this.strides = 0; }
  updateExtra(dt, dist, toP) {
    if (this.state === 'stung') { // beating at them with his hands, staggering about the rock
      this.yaw += Math.sin(this.w.time * 2.3) * dt * 1.2;
      if (this.t > 3.3) { this.cd = 0.5; this.setState('fight', 0.25); }
      return;
    }
    if (this.state === 'rise' && this.t > 0.9 && this.t < 2.4) this.yaw = turnToward(this.yaw, toP, 2.4 * dt);
    super.updateExtra(dt, dist, toP);
  }
  animExtra(P) {
    if (this.state !== 'stung') { super.animExtra(P); return; }
    const t = this.w.time, k = sat(this.t / 0.25) * (1 - sat((this.t - 3.0) / 0.3));
    Object.assign(P, this.base);
    P.hipY = -0.18 * k + this.base.hipY * (1 - k); P.spPitch = 8 + Math.sin(t * 7) * 14 * k; P.spYaw = Math.sin(t * 5.3) * 26 * k; P.hdPitch = -18 * k + Math.sin(t * 9) * 16 * k; P.hdYaw = Math.sin(t * 6.1) * 44 * k;
    P.rAz = 40 + Math.sin(t * 8) * 50 * k; P.rEl = -50 + (120 + Math.sin(t * 11) * 40) * k; P.rR = 0.8; P.bAz = 30; P.bEl = -40 + (130 + Math.sin(t * 9) * 40) * k;
    P.lAz = 20 + Math.cos(t * 9.5) * 45 * k; P.lEl = -50 + (130 + Math.sin(t * 12) * 30) * k; P.lR = 0.72;
    P.fLz = 0.15 + Math.sin(t * 4) * 0.22 * k; P.fRz = -0.15 - Math.sin(t * 4) * 0.22 * k; P.fLy = Math.max(0, Math.sin(t * 8)) * 0.16 * k; P.fRy = Math.max(0, -Math.sin(t * 8)) * 0.16 * k;
  }
  update(dt) {
    const was = this.state, cur = this.cur;
    this._dt = dt;
    super.update(dt);
    if (this.gone) return;
    this.swarm ||= new Swarm(this.w, this.w.level.hives);
    // in the second half, a run that missed is followed at once by another
    if (was === 'attack' && this.state === 'fight' && cur && cur.charge && this.phase > 1 && !this.chained && !this.w.player.dead && Math.random() < 0.45) { this.chained = true; this.startAttack(this.def.again, 10); }
    else if (this.state !== 'attack') this.chained = false;
    if (this.stungT > 0 && !this.dead) {
      if (!this.allSpent) this.stungT -= dt; else this.stungT = Math.max(this.stungT, 1);
      this.beeHurt(this.def.hp * 0.0125 * dt);
      for (let i = 0, n = Math.floor(dt * 16 + Math.random()); i < n; i++) { const a = Math.random() * 6.283, d = 0.6 + Math.random() * 1.6; this.w.fx.alpha.spawn({ x: this.pos.x + Math.cos(a) * d, y: this.pos.y + 0.6 + Math.random() * 3.6, z: this.pos.z + Math.sin(a) * d, vx: -Math.sin(a) * 2, vy: (Math.random() - 0.5) * 0.6, vz: Math.cos(a) * 2, life: 0.9, s0: 0.5, s1: 1.4, r: 0.05, g: 0.035, b: 0.01, a: 0.28, drag: 1.5 }); } // the haze of the swarm round him
      if (this.stungT <= 0) {
        this.stungT = 0; this.ts = this.phase > 1 ? 1.14 : 1; this.swarm.recallAll();
        if (!this.toldOnce) { this.toldOnce = true; this.w.cue('The swarm goes back to its comb. A hive rises only once: find another.', 4); }
      }
    }
    if (this.dead && !this.recalled) { this.recalled = true; this.swarm.recallAll(); }
    if (!this.dead) this.recalled = false;
    this.swarm.update(dt, this);
    for (const h of this.w.level.hives) if (h.shake > 0) { // a struck comb swings and tears
      h.shake = Math.max(0, h.shake - dt * 0.7);
      h.comb.rotation.x = Math.sin(this.w.time * 19) * 0.2 * h.shake + 0.12 * (1 - h.shake);
      h.comb.position.y = h.comb.userData.home.y - (1 - h.shake) * 0.25;
    }
    // the boon: a sheen of gold runs over him where the blade turned
    if (this.boonFlash > 0) { this.boonFlash = Math.max(0, this.boonFlash - dt * 3); const k = this.boonFlash; this.rig.M.skin.emissive.setRGB(0.9 * k, 0.6 * k, 0.15 * k); }
  }
  aura(dt) {
    const w = this.w, rig = this.rig;
    if (!this.dead && this.awake && Math.random() < dt * 3) w.fx.ember(rig.headPos, 0.6);
    if (this.phase > 1 && !this.dead) {
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xffa040, intensity: 30, dist: 18, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.copy(rig.headPos);
      if (Math.random() < dt * 30) { _a.lerpVectors(rig.wBase, rig.wTip, Math.random()); w.fx.ember(_a, 0.7); }
    } else if (this.bladeLight) this.bladeLight.on = false;
  }
}
BOSSES.aruna = Aruna;
export { Aruna };
