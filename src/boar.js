// Boars: a four-legged rig, and the two enemies built on it: the wild boar of the Ghat forest (handi) and
// Bhūdāra, the great one that keeps the grove. The humanoid rig keys poses and blends between them; a boar's pose
// is worked out each frame from what it is doing. Both share one rule the player has to learn: a boar that has
// started to run cannot stop or turn much, and one that runs into something is dazed.
import * as THREE from 'three';
import { sweep, legSkin } from './organic.js';
import { finishHide } from './beast-hide.js';
import { Enemy, Boss, EDEF, BOSSES, KLASS } from './enemies.js';
import { mergeJointMeshes } from './rig.js';
import { DEG, clamp, lerp, sat, smooth, damp, angDiff, turnToward, yawOf, visualRandom } from './util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

export const BOARS = {
  handi: { scale: 1.05, hide: 0x645344, hide2: 0x493b33, bristle: 0x44362c, snout: 0x7d5c50, tusk: 1, eye: 0xff8a2a },
  bhudara: { scale: 2.6, hide: 0x615a53, hide2: 0x483e36, bristle: 0x39322d, snout: 0x795b53, tusk: 1.5, eye: 0xffb060, boss: true },
};

// A boar's pose. Angles in degrees, lengths in metres at scale 1.
//   y, z: body drop and shift; pitch: about the hind feet, + rears the front up, - puts the nose down;
//   tip: about the front feet, + lifts the hind end (a kick); roll: onto its side
//   hp/hy/hr: head down, left, tilt; fl fr bl br: each leg's swing forward; ..b: how far that leg is folded
const REST = { y: 0, z: 0, pitch: 0, tip: 0, roll: 0, hp: 8, hy: 0, hr: 0, jaw: 0, fl: 0, fr: 0, bl: 0, br: 0, flb: 0, frb: 0, blb: 0, brb: 0, tail: 0 };
const KEYS = Object.keys(REST);

export class BoarRig {
  constructor(name) {
    const K = this.K = BOARS[name], S = this.scale = K.scale; this.kind = name;
    const soft = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.86, metalness: 0 }, o));
    const M = this.M = {
      hide: soft(K.hide), hide2: soft(K.hide2), bristle: soft(K.bristle, { roughness: 1 }), snout: soft(K.snout, { roughness: 0.55 }),
      bone: soft(0xd8cfbb, { roughness: 0.5 }), hoof: soft(0x100d0c, { roughness: 0.7 }), ash: soft(0xc4bdb0, { roughness: 1 }), wood: soft(0x2c1e15, { roughness: 1, flatShading: true }),
    };
    this.mats = Object.values(M);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: K.eye }); this.eyeColor = new THREE.Color(K.eye);
    this.hipH = 0.5; this.zF = 0.3; this.zR = -0.4; this.halfW = 0.25; this.height = 1.02 * S;

    const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = this.root = new THREE.Group(), piv = this.piv = G(root), body = this.body = G(piv);
    const ball = new THREE.SphereGeometry(1, K.boss ? 24 : 18, K.boss ? 16 : 12), detail = new THREE.SphereGeometry(1, 12, 8);
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    const sph = (parent, mat, sx, sy, sz, x, y, z) => add(parent, Math.max(sx, sy, sz) < 0.105 ? detail : ball, mat, x, y, z, 0, 0, 0, sx, sy, sz);
    const cyl = (parent, mat, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) => add(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
    const cone = (parent, mat, r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 10) => add(parent, new THREE.ConeGeometry(r, h, seg), mat, x, y, z, rx, ry, rz);
    const dome = (c, ry, cz, rz, z) => { const u = (z - cz) / rz; return u * u < 1 ? c + ry * Math.sqrt(1 - u * u) : 0; };
    const top = (z) => Math.max(dome(0.66, 0.27, -0.02, 0.5, z), dome(0.74, 0.31, 0.27, 0.3, z), dome(0.72, 0.24, 0.46, 0.2, z), dome(0.64, 0.25, -0.4, 0.26, z)); // the line of the back

    // ---- trunk: a deep chest and high shoulders, sloping to small hindquarters ----
    // one skin from rump to neck (see organic.js): its top is the line of the back, each station [z, underside, half-width]
    const skin = (parent, mat, stations, o) => add(parent, sweep(stations, o), mat, 0, 0, 0);
    skin(body, M.hide, [[-0.63, 0.56, 0.1], [-0.5, 0.45, 0.19], [-0.36, 0.4, 0.225], [-0.16, 0.39, 0.245], [0.04, 0.39, 0.25], [0.24, 0.42, 0.255], [0.42, 0.48, 0.215], [0.56, 0.53, 0.18]].map(([z, under, w]) => [0, (top(z) + under) / 2, z, w, (top(z) - under) / 2]), { around: 24 });
    sph(body, M.hide2, 0.2, 0.14, 0.4, 0, 0.5, 0);
    // Flattened locks lie back along the shoulders in overlapping rows. Pale ends
    // and the broken crest distinguish the old boar, even against the dark forest.
    visualRandom(() => {
      const guard = soft(K.boss ? 0x91877a : 0x89715a);
      this.mats.push(guard);
      const rows = K.boss ? 2 : 1;
      for (let row = -rows; row <= rows; row++) for (let i = 0; i < 15; i++) {
        const z = 0.53 - i * 0.063 + 0.016 * Math.sin(i * 13 + row);
        const x = row * (0.026 + 0.011 * Math.sin(i * 0.22));
        const y = top(z) - 0.035 - row * row * 0.011;
        const h = (0.056 + 0.061 * Math.exp(-8 * (z - 0.28) ** 2)) * (1 - Math.abs(row) * 0.17);
        const pale = (i * 7 + row * 3 + 17) % (K.boss ? 4 : 7) === 0;
        skin(body, pale ? guard : M.bristle, [[x, y, z, 0.024, 0.034], [x * 1.1, y + h * 0.64, z - 0.035, 0.018, 0.026],
          [x * 1.22, y + h, z - 0.12 - 0.011 * Math.sin(i * 19.3 + row), 0.002, 0.002]], { around: 5, along: 2, cap: 0 });
      }
    });
    const tail = this.tail = G(body, 0, 0.8, -0.62);
    cyl(tail, M.hide2, 0.012, 0.02, 0.24, 0, -0.11, -0.03, 0.3, 0, 0, 5); cone(tail, M.bristle, 0.03, 0.1, 0, -0.26, -0.075, Math.PI + 0.3, 0, 0, 4);

    // ---- head: a long wedge, small ears, tusks curving up from the lower jaw ----
    const head = this.head = G(body, 0, 0.72, 0.5); head.rotation.order = 'YXZ';
    sph(head, M.hide, 0.179, 0.178, 0.221, 0, 0, 0.13);
    skin(head, M.hide, [[0, -0.024, 0.2, 0.14, 0.14], [0, -0.045, 0.42, 0.104, 0.107], [0, -0.066, 0.63, 0.064, 0.064]], { around: 16, cap: [0.5, 0.3] }); // the long wedge of the snout
    sph(head, M.snout, 0.081, 0.062, 0.038, 0, -0.065, 0.636);
    for (const sx of [-1, 1]) {
      sph(head, M.hoof, 0.014, 0.022, 0.007, sx * 0.037, -0.062, 0.668);
      skin(head, M.hide2, [[sx * 0.10, 0.11, 0.06, 0.052, 0.055], [sx * 0.154, 0.177, 0.044, 0.046, 0.035],
        [sx * 0.208, 0.247, 0.012, 0.006, 0.009]], { around: 12, along: 3 });
      skin(head, M.snout, [[sx * 0.137, 0.141, 0.086, 0.027, 0.012], [sx * 0.165, 0.18, 0.071, 0.024, 0.013],
        [sx * 0.197, 0.222, 0.037, 0.004]], { around: 8, along: 2 });
      sph(head, M.hide, 0.049, 0.019, 0.068, sx * 0.114, 0.06, 0.251);
      sph(head, M.hoof, 0.024, 0.029, 0.04, sx * 0.12, 0.04, 0.26);
      sph(head, this.eyeMat, 0.014, 0.013, 0.021, sx * 0.138, 0.04, 0.266);
      sph(head, M.hoof, 0.006, 0.01, 0.008, sx * 0.149, 0.04, 0.27);
      // Boars grow a shield of matted coarse hair over the cheek and shoulder.
      for (let i = 0; i < 5; i++) {
        const z = 0.20 - i * 0.034, x = 0.127 + 0.023 * Math.sin(i * 0.7);
        skin(head, i % 2 ? M.hide : M.hide2, [[sx * x, 0.002, z, 0.036], [sx * (x + 0.017), -0.059, z - 0.045, 0.026],
          [sx * (x + 0.022), -0.11 - 0.016 * (i % 3), z - 0.105, 0.003]], { around: 7, along: 2 });
      }
    }
    const jaw = this.jaw = G(head, 0, -0.1, 0.16), tk = K.tusk;
    skin(jaw, M.hide2, [[0, -0.022, 0.02, 0.09, 0.07], [0, -0.03, 0.22, 0.065, 0.05], [0, -0.038, 0.42, 0.04, 0.035]], { around: 14, cap: [0.5, 0.4] });
    const tips = [];
    for (const sx of [-1, 1]) {
      // Keep the original animated endpoints: the hit test reads both tips.
      const root = new V3(sx * 0.07, -0.015, 0.33);
      const axis = (rx, rz) => new V3(0, 1, 0).applyEuler(new THREE.Euler(rx, 0, rz));
      let tip = root.clone().addScaledVector(axis(-0.2, -sx * 0.6), 0.16);
      if (K.boss) {
        const a = axis(0.15, -sx * 0.95), b = axis(-0.35, -sx * 0.15);
        tip = root.clone().addScaledVector(a, 0.17 * tk - 0.03).addScaledVector(b, 0.15 * tk);
        skin(head, M.bone, [[sx * 0.083, -0.075, 0.4, 0.03], [sx * 0.142, -0.07, 0.413, 0.02],
          [sx * 0.185, -0.023, 0.407, 0.003]], { around: 12, along: 3 });
      }
      tips.push(tip);
      const bend = root.clone().lerp(tip, 0.46);
      bend.x += sx * (K.boss ? 0.065 : 0.025); bend.y -= K.boss ? 0.052 : 0.032;
      skin(jaw, M.bone, [[...root.toArray(), 0.031 * tk], [...bend.toArray(), 0.021 * tk], [...tip.toArray(), 0.001]],
        { around: 14, along: 6, cap: [0.3, 0] });
    }
    if (K.boss) { // three lines of ash across the brow; old spears left in the shoulders; embers under the bristles
      for (const z of [0.287, 0.25, 0.213]) {
        const ash = [-0.093, -0.062, 0, 0.062, 0.093].map((x, i) => {
          const y = 0.178 * Math.sqrt(Math.max(0, 1 - (x / 0.179) ** 2 - ((z - 0.13) / 0.221) ** 2));
          return [x, y + 0.002, z, i === 0 || i === 4 ? 0.003 : 0.007];
        });
        skin(head, M.ash, ash, { around: 8, along: 3 });
      }
      for (const [x, z, rx, rz, len] of [[0.09, 0.32, 0.45, -0.5, 0.52], [-0.11, 0.14, -0.3, 0.55, 0.44], [0.05, -0.1, -0.7, -0.25, 0.36]]) {
        const y = top(z) - 0.05;
        cyl(body, M.wood, 0.011, 0.011, len, x - Math.sin(rz) * len * 0.4, y + len * 0.36, z + Math.sin(rx) * len * 0.4, rx, 0, rz, 5);
      }
      this.emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a }); this.emberColor = new THREE.Color(0xff5a1a);
      for (let i = 0; i < 12; i++) { const z = lerp(0.5, -0.36, i / 11); sph(body, this.emberMat, 0.016, 0.016, 0.022, (i % 2 ? 1 : -1) * 0.055, top(z) - 0.005, z); }
    }

    // ---- legs: short, thin below the joint ----
    const leg = (x, z, front) => {
      const up = G(body, x, 0.5, z), lo = G(up, 0, -0.27, 0), hoof = G(lo, 0, -0.23, 0);
      const sk = legSkin({ a: 0.27, b: 0.2, r: [0.085, 0.05, 0.045, 0.034], front, around: K.boss ? 16 : 12 }); // a swelling ham or forearm, thin below the joint
      add(up, sk.up, M.hide, 0, 0, 0); add(lo, sk.lo, M.hide2, 0, 0, 0);
      for (const side of [-1, 1]) skin(lo, M.hoof, [[side * 0.014, -0.186, 0.008, 0.026, 0.038],
        [side * 0.022, -0.226, 0.025, 0.021, 0.051]], { around: 10, along: 2, cap: [0.3, 0.08] });
      return { up, lo, hoof };
    };
    this.legs = { fl: leg(0.15, this.zF, true), fr: leg(-0.15, this.zF, true), bl: leg(0.14, this.zR, false), br: leg(-0.14, this.zR, false) };

    // points the game reads back each frame
    this.rSnout = G(head, 0, -0.05, 0.72); this.rTusk = G(head, 0, -0.08, 0.3); this.rTL = G(jaw, tips[1].x, tips[1].y, tips[1].z); this.rTR = G(jaw, tips[0].x, tips[0].y, tips[0].z);
    this.rHead = G(head, 0, 0.1, 0.15); this.rChest = G(body, 0, 0.72, 0.12); this.rHump = G(body, 0, 1.0, 0.3); this.rRump = G(body, 0, 0.86, -0.42);
    this.wBase = new V3(); this.wTip = new V3(); this.tuskL = new V3(); this.tuskR = new V3(); this.handL = new V3(); this.lTip = new V3();
    this.headPos = new V3(); this.chestPos = new V3(); this.hump = new V3(); this.rump = new V3();
    this.P = Object.assign({}, REST); this.flash = 0; this._flashOn = false;
    root.scale.setScalar(S);
    mergeJointMeshes(root);
    visualRandom(() => finishHide(root, [M.hide, M.hide2, M.bristle, M.snout], 'bristle', 0.48));
  }
  setEyeGlow(k) { this.eyeMat.color.copy(this.eyeColor).multiplyScalar(k); }
  setEmber(k) { if (this.emberMat) this.emberMat.color.copy(this.emberColor).multiplyScalar(k); }

  // Put the body into this.P. root.position / root.rotation.y must already be set. (The argument Enemy passes is not used.)
  apply() {
    const P = this.P, D = DEG, tip = Math.max(0, P.tip), b = tip > 0 ? tip * D : -P.pitch * D; // b: the trunk's rotation about X, + is nose down
    const pz = tip > 0 ? this.zF : this.zR, rollR = P.roll * D;
    // the trunk turns about the feet that stay down; lift it by what that pair's hips lose in height
    this.piv.position.set(0, P.y + this.hipH * (1 - Math.cos(b)) + Math.abs(Math.sin(rollR)) * this.halfW, pz + P.z);
    this.piv.rotation.set(b, 0, rollR);
    this.body.position.z = -pz;
    this.head.rotation.set(P.hp * D, P.hy * D, P.hr * D);
    this.jaw.rotation.x = P.jaw * D; this.tail.rotation.x = -P.tail * D;
    const L = this.legs, cF = tip > 0 ? -b : 0, cR = tip > 0 ? 0 : -b; // the planted pair stays upright
    L.fl.up.rotation.x = cF - P.fl * D; L.fl.lo.rotation.x = P.flb * D;
    L.fr.up.rotation.x = cF - P.fr * D; L.fr.lo.rotation.x = P.frb * D;
    L.bl.up.rotation.x = cR - P.bl * D; L.bl.lo.rotation.x = P.blb * D;
    L.br.up.rotation.x = cR - P.br * D; L.br.lo.rotation.x = P.brb * D;
    this.root.updateMatrixWorld(true);
    this.rTusk.getWorldPosition(this.wBase); this.rSnout.getWorldPosition(this.wTip); this.rTL.getWorldPosition(this.tuskL); this.rTR.getWorldPosition(this.tuskR);
    this.rHead.getWorldPosition(this.headPos); this.rChest.getWorldPosition(this.chestPos); this.rHump.getWorldPosition(this.hump); this.rRump.getWorldPosition(this.rump);
    L.fl.hoof.getWorldPosition(this.handL); this.lTip.copy(this.handL);
  }
  updateFlash(dt) {
    if (this.flash > 0 || this._flashOn) {
      const f = this.flash = Math.max(0, this.flash - dt * 7);
      for (const m of this.mats) m.emissive.setRGB(f * 1.6, f * 1.1, f * 0.7);
      this._flashOn = f > 0;
    }
  }
}

// ---------------- what a boar's body does ----------------
const setRest = (T) => { for (const k of KEYS) T[k] = REST[k]; };
// a leg swings forward folded and back straight; a trot moves the diagonals together, a gallop the front pair then the hind
function gait(T, ph, amp, gallop) {
  const leg = (k, a) => { T[k] = Math.sin(a) * amp; T[k + 'b'] = Math.max(0, Math.cos(a)) * amp * 1.5 + (gallop ? 8 : 0); };
  if (gallop) { leg('fl', ph); leg('fr', ph - 0.55); leg('bl', ph + 2.6); leg('br', ph + 2.05); T.pitch = Math.sin(ph + 0.9) * 5; T.y += Math.abs(Math.sin(ph)) * 0.035; }
  else { leg('fl', ph); leg('br', ph + 0.25); leg('fr', ph + Math.PI); leg('bl', ph + Math.PI + 0.25); T.y += Math.abs(Math.sin(ph)) * 0.012; }
}
function attackPose(e, T, A, t) {
  const s = e.side;
  if (A.charge) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t < c0) { // head down, rocking back, one forefoot scraping the ground
      const u = smooth(sat(t / (c0 * 0.55)));
      T.hp = lerp(8, 32, u); T.z = -0.11 * u; T.y = -0.05 * u; T.tail = 60; T.jaw = 5;
      T.fr = (22 * Math.sin(t * 13) + 4) * u; T.frb = 34 * Math.max(0, Math.cos(t * 13)) * u; T.bl = T.br = 6 * u; T.blb = T.brb = 12 * u;
    } else if (t < c1) { gait(T, e.ph, 44, true); T.hp = 22; T.z = 0.06; T.tail = 70; T.jaw = 8; }
    else { // legs braced, sliding to a stop
      const k = 1 - smooth(sat((t - c1) / Math.min(0.7, A.dur - c1)));
      T.fl = T.fr = 30 * k; T.bl = T.br = 22 * k; T.blb = T.brb = 46 * k; T.pitch = -5 * k; T.y = -0.04 * k; T.hp = lerp(8, 20, k); T.hy = Math.sin(t * 17) * 9 * k;
    }
  } else if (A.cone) { // tusks: dip to one side, rip up and across; a second window comes back the other way
    let i = 0; while (i < A.act.length - 1 && t > A.act[i][1]) i++;
    const a = A.act[i], t0 = i ? A.act[i - 1][1] : 0, si = s * (i % 2 ? -1 : 1);
    if (t < a[0]) { const u = smooth(sat((t - t0) / (a[0] - t0))); T.hp = lerp(i ? -40 : 8, 36, u); T.hy = -si * lerp(i ? 46 : 0, 40, u); T.hr = -si * 12 * u; T.z = lerp(i ? 0.1 : 0, -0.07, u); T.y = -0.04 * u; T.blb = T.brb = 16 * u; T.jaw = 4; }
    else if (t <= a[1]) { const v = (t - a[0]) / (a[1] - a[0]); T.hp = lerp(36, -40, v); T.hy = si * lerp(-40, 46, v); T.hr = si * 22 * Math.sin(v * Math.PI); T.z = 0.1; T.pitch = 7 * Math.sin(v * Math.PI); T.jaw = 16; }
    else { const u = smooth(sat((t - a[1]) / 0.45)); T.hp = lerp(-40, 8, u); T.hy = si * 46 * (1 - u); T.z = 0.1 * (1 - u); T.jaw = 16 * (1 - u); }
  } else if (A.id === 'rear') { // up on the hind legs, then the whole weight comes down
    const tA = A.aoe.t, up = smooth(sat(t / (tA - 0.36))), dn = sat((t - (tA - 0.2)) / 0.2), settle = 1 - smooth(sat((t - tA) / 0.6)), k = up * (1 - dn * dn), land = dn * settle;
    T.pitch = 44 * k - 7 * land; T.fl = 46 * k + 12 * land; T.fr = 38 * k + 12 * land; T.flb = 80 * k; T.frb = 95 * k; T.blb = T.brb = 18 * k;
    T.hp = lerp(8, -6, k) + 26 * land; T.jaw = 22 * k; T.tail = 50; T.z = 0.05 * k; T.y = -0.03 * k;
  } else if (A.id === 'kick') { // weight onto the forelegs, both hind feet out behind
    const tA = A.aoe.t, u = smooth(sat(t / (tA - 0.12))), v = sat((t - (tA - 0.12)) / 0.12), o = 1 - smooth(sat((t - tA - 0.08) / 0.4));
    T.tip = (9 * u + 14 * v) * o; T.z = 0.06 * u * o; T.bl = T.br = lerp(18 * u, -62, v) * o; T.blb = T.brb = lerp(50 * u, 4, v) * o; T.hp = 8 + 22 * u * o; T.hy = s * 30 * u * o;
  } else if (A.id === 'wave') { // ploughs a tusk through the ground and throws the furrow at you
    const tW = A.wave, u = smooth(sat(t / (tW - 0.42))), v = smooth(sat((t - (tW - 0.42)) / 0.42));
    if (t < tW) { T.hp = lerp(8, 46, u); T.hy = s * lerp(-52 * u, 10, v); T.pitch = -7 * u; T.fl = T.fr = 10 * u; T.flb = T.frb = 34 * u; T.z = 0.12 * v - 0.05 * u * (1 - v); T.jaw = 10; }
    else { const o = 1 - smooth(sat((t - tW - 0.1) / 0.5)); T.hp = t < tW + 0.1 ? lerp(46, -30, (t - tW) / 0.1) : lerp(8, -30, o); T.hy = s * 10 * o; T.jaw = 18 * o; T.pitch = 6 * o; }
  }
}

function boarAnimate(e, dt, speed) {
  const rig = e.rig, w = e.w, d = e.def, T = e.T, P = rig.P, S = rig.scale, time = w.time, t = e.t, pl = w.player;
  e._dt = dt;
  if (e.fade === 0) for (const k of KEYS) e.F[k] = P[k]; // a state has just begun: ease into it from wherever the body is
  setRest(T);
  let lean = 0, look = 0, eye = 1;
  switch (e.state) {
    case 'idle': { // rooting in the leaf litter
      const b = Math.sin(time * 1.2 + e.ph0);
      T.hp = 30 + b * 7; T.hy = Math.sin(time * 0.45 + e.ph0) * 12; T.jaw = 3 + b * 3; T.tail = Math.sin(time * 6 + e.ph0) * 25 * sat(Math.sin(time * 0.6 + e.ph0) * 3 - 2); eye = 0.7; break;
    }
    case 'alert': T.hp = -16; T.jaw = 6; T.tail = 55; T.y = -0.015; T.bl = T.br = -8; eye = 2; look = 1; break;
    case 'fight': case 'return': {
      e.speedN = damp(e.speedN, sat(speed / Math.max(d.speed, 0.1)), 9, dt);
      e.ph += (speed / ((0.5 + 0.75 * e.speedN) * S)) * Math.PI * 2 * dt;
      gait(T, e.ph, 30 * sat(speed / (0.9 * S)), false);
      // the body turns into the way it is going; the head stays on you
      const off = angDiff(e.yaw, yawOf(e.vel.x, e.vel.z));
      if (speed > 0.4 && Math.abs(off) < 2.1) lean = clamp(off, -0.95, 0.95) * sat(speed / 1.2);
      look = e.state === 'fight' ? 1 : 0; T.hp = 6; T.tail = 30; T.y += Math.sin(time * 2.4 + e.ph0) * 0.006;
      break;
    }
    case 'attack': {
      const A = e.cur; attackPose(e, T, A, t);
      const first = A.act.length ? A.act[0][0] : A.aoe ? A.aoe.t : 0; if (first && t < first) eye = 1 + 2.2 * sat(t / first);
      break;
    }
    case 'stagger': { const u = sat(t / 0.62), k = 1 - u; T.hp = 8 - 36 * k; T.hy = e.side * 26 * Math.sin(u * 5) * k; T.z = -0.1 * k; T.pitch = 6 * Math.sin(u * Math.PI); T.roll = e.side * 7 * Math.sin(u * Math.PI); T.jaw = 16 * k; break; }
    case 'stun': { // down on its knees, head swaying
      const dur = e.stunDur || 2.9, k = smooth(Math.min(sat(t / 0.3), sat((dur - t) / 0.55)));
      T.pitch = -15 * k; T.fl = 24 * k; T.fr = 18 * k; T.flb = 98 * k; T.frb = 92 * k; T.hp = 8 + 24 * k; T.hy = Math.sin(time * 2.3) * 16 * k; T.hr = Math.sin(time * 1.7) * 9 * k; T.jaw = 10 * k; T.tail = -10;
      eye = 0.45 + 0.3 * Math.sin(time * 9); break;
    }
    case 'roar': {
      const k = smooth(sat(t / 0.6)) * (1 - smooth(sat((t - 1.9) / 0.6))), sh = sat((t - 0.6) / 0.2) * (1 - smooth(sat((t - 1.9) / 0.4)));
      T.pitch = 16 * k; T.fl = 20 * k; T.fr = 28 * k; T.flb = 50 * k; T.frb = 64 * k; T.hp = 8 - 44 * k; T.jaw = 30 * k; T.hy = Math.sin(t * 27) * 7 * sh; T.hr = Math.sin(t * 19) * 6 * sh; T.tail = 70; T.z = -0.04 * k;
      eye = 1 + 2 * k; break;
    }
    case 'sit': { // asleep in its wallow
      const b = Math.sin(time * 0.9);
      T.y = -0.31 + b * 0.012; T.fl = T.fr = 74; T.flb = T.frb = 136; T.bl = T.br = 62; T.blb = T.brb = 128; T.hp = 24 - b * 1.5; T.hy = -14; T.tail = -5; eye = 0.12; break;
    }
    case 'rise': { // the head first, then the forelegs; it shakes the mud off and bellows
      const up = smooth(sat((t - 0.9) / 1.2)), lie = 1 - up, hd = smooth(sat(t / 0.9));
      const shake = sat((t - 2.05) / 0.1) * sat((2.5 - t) / 0.12), bel = smooth(sat((t - 2.4) / 0.25)) * (1 - smooth(sat((t - 3.3) / 0.5)));
      T.y = -0.31 * lie; T.fl = T.fr = 74 * lie + 14 * bel; T.flb = T.frb = 136 * lie + 30 * bel; T.bl = T.br = 62 * lie; T.blb = T.brb = 128 * lie;
      T.pitch = 9 * Math.sin(up * Math.PI) + 10 * bel; T.hp = lerp(24, 4, hd) - 36 * bel; T.hy = -14 * (1 - hd) + Math.sin(t * 21) * 9 * shake; T.roll = Math.sin(t * 24) * 4 * shake; T.jaw = 28 * bel; T.tail = 60 * up;
      eye = 0.12 + 1.6 * hd + 1.5 * bel; break;
    }
    case 'dead': { // the forelegs go first, then it rolls onto its side
      const slow = d.boss ? 1.9 : 1, u = sat(t / (0.5 * slow)), v = smooth(sat((t - 0.35 * slow) / (0.75 * slow)));
      T.pitch = -12 * Math.sin(u * Math.PI * 0.5) * (1 - v); T.fl = T.fr = 18 * u * (1 - v) + 12 * v; T.flb = T.frb = 70 * u * (1 - v) + 14 * v; T.bl = T.br = 10 * v; T.blb = T.brb = 16 * v;
      T.roll = e.side * 86 * v; T.hp = 8 + 16 * u; T.hy = -e.side * 10 * v; T.jaw = 14 * u; T.tail = -20; break;
    }
  }
  e.lean = damp(e.lean, lean, 7, dt);
  if (look && !pl.dead) T.hy += clamp(angDiff(e.yaw + e.lean, yawOf(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z)), -0.9, 0.9) / DEG;
  e.fade = Math.min(1, e.fade + dt / Math.max(0.001, e.fadeDur));
  if (e.fade < 1) { const k = smooth(e.fade); for (const key of KEYS) P[key] = e.F[key] + (T[key] - e.F[key]) * k; } else for (const key of KEYS) P[key] = T[key];

  rig.root.position.x = e.pos.x; rig.root.position.z = e.pos.z; if (!e.dead || e.t < 1.7) rig.root.position.y = e.pos.y;
  rig.root.rotation.y = e.yaw + e.lean;
  rig.apply(); rig.updateFlash(dt);
  if (e.trail) e.trail.update(dt);
  if (!e.dead) rig.setEyeGlow(eye);

  // dust: scraped up before a run, thrown behind during one
  if (e.state === 'attack' && e.cur.charge && dt > 0) {
    const A = e.cur, run = t >= A.charge[0] && t < A.charge[1], fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    if (Math.random() < dt * (run ? 50 : t < A.charge[0] ? 12 : 22)) {
      const back = run ? -0.5 * S : 0.4 * S, x = e.pos.x + fx * back + (Math.random() - 0.5) * 0.5 * S, z = e.pos.z + fz * back + (Math.random() - 0.5) * 0.5 * S;
      if (w.level.wet(x, z)) w.fx.splash(_a.set(x, e.pos.y + 0.25, z), 4);
      else w.fx.alpha.spawn({ x, y: e.pos.y + 0.12, z, vx: -fx * (run ? 1.6 : 0.6) + (Math.random() - 0.5), vy: 0.5 + Math.random() * 0.8, vz: -fz * (run ? 1.6 : 0.6) + (Math.random() - 0.5), life: 0.9 + Math.random() * 0.5, s0: 0.25 * S, s1: 1.1 * S, r: 0.2, g: 0.17, b: 0.13, a: 0.2, drag: 1.2 });
    }
  }
}

// What a boar's attack touches. Tusks reach a round patch in front of the head; a run hits whatever is in its lane.
function boarHits(e, dist, dy) {
  const A = e.cur, t = e.t, w = e.w, p = w.player, d = e.def, dt = e._dt || 1 / 60;
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = p.pos.x - e.pos.x, rz = p.pos.z - e.pos.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
  if (A.charge) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (!e.evDone.scrape && t >= c0 * 0.25 && t < c0) {
      e.evDone.scrape = true;
      const yaw = w.cam.yaw;
      const pan = ((e.pos.z - p.pos.z) * Math.sin(yaw) - (e.pos.x - p.pos.x) * Math.cos(yaw)) / (dist || 1);
      w.audio.boarScrape(pan, !!d.boss);
    }
    if (t < c0 && A.turn) e.yaw = turnToward(e.yaw, yawOf(rx, rz), A.turn * dt);
    if (t >= c0 && t < c1) {
      const moved = Math.hypot(e.pos.x - e._lx, e.pos.z - e._lz), want = A.charge[2] * e.ts * dt;
      e.ph += (moved / (1.45 * e.rig.scale)) * Math.PI * 2;
      if (along > 1.2 * e.radius && !p.dead) e.yaw = turnToward(e.yaw, yawOf(rx, rz), (A.steer || 0) * dt); // it can only lean into its line
      if (t > c0 + 0.15 && want > 1e-5 && moved < want * 0.4) { e._lx = e.pos.x; e._lz = e.pos.z; e.crash(); return; }
      if (along < -(A.over || 3) || (p.dead && t > c0 + 0.5)) e.t = c1; // gone past: pull up
    }
  }
  e._lx = e.pos.x; e._lz = e.pos.z;
  for (let i = 0; i < A.act.length; i++) {
    const a = A.act[i]; if (t < a[0] || t > a[1] || e.hitDone[i] || Math.abs(dy) > 2.4) continue;
    let hit = false;
    if (A.body) hit = along > -0.4 * e.radius && along < e.radius * A.body[0] + p.radius && Math.abs(side) < e.radius * A.body[1] + p.radius;
    else if (A.cone) hit = along > 0 && Math.hypot(rx - fx * A.cone.off, rz - fz * A.cone.off) < A.cone.r + p.radius;
    if (!hit) continue;
    if (A.body) { const sg = side >= 0 ? 1 : -1; _d.set(fx * 0.6 + fz * sg * 0.8, 0, fz * 0.6 - fx * sg * 0.8); } else _d.set(rx, 0, rz); // a run throws you aside
    if (_d.lengthSq() < 1e-6) _d.set(fx, 0, fz); _d.normalize();
    const res = p.takeHit({ dmg: A.dmg * e.dmgK, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, unblockable: !!A.unblockable, from: e });
    if (res !== 'dodged') e.hitDone[i] = true;
    if (res === 'blocked' && d.bounce) { e.release(); e.setState('stagger', 0.05); e.cd = rand(0.6, 1.1); e.knock.addScaledVector(_d, -3); return; } // a shield turns a small one's tusks (never its run, which is unblockable)
    if (res === 'hit' || res === 'dead') w.onPlayerHit(e, A);
  }
  if (e.trail && A.cone && t >= A.act[0][0] - 0.06 && t <= A.act[A.act.length - 1][1] + 0.08) e.trail.push(e.rig.tuskL, e.rig.tuskR);
}

// The overrides both boars share, on top of whichever class carries the AI.
const Quad = (Base) => class extends Base {
  makeRig() { return visualRandom(() => new BoarRig(this.def.rig)); }
  reset() {
    this.T ||= Object.assign({}, REST); this.F ||= Object.assign({}, REST);
    this.side = Math.random() < 0.5 ? 1 : -1; this.lean = 0; this.ph0 = Math.random() * 6; this.stunDur = 0;
    super.reset();
    this.fade = 1; this._lx = this.pos.x; this._lz = this.pos.z;
    boarAnimate(this, 0, 0);
  }
  _idlePose() { return REST; }
  startAttack(A, dist) { this.side = -this.side; super.startAttack(A, dist); }
  _animate(dt, speed) { boarAnimate(this, dt, speed); }
  _hits(dist, dy) { boarHits(this, dist, dy); }
  // ran into something that did not move
  crash() {
    const w = this.w, big = !!this.def.boss, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tip = this.rig.wTip;
    w.shake(big ? 0.85 : 0.25); w.audio.slam(big ? 3 : 1.2); if (big) w.hitstop(0.07);
    w.fx.sparks(tip, _b.set(-fx, 0.6, -fz), big ? 30 : 10, big ? 8 : 4, [1.4, 1.1, 0.7]);
    for (let i = 0; i < (big ? 40 : 8); i++) { // bark and dust; from the great one, leaves shaken out of the tree
      const a = Math.random() * 6.283, r = Math.random() * (big ? 3.5 : 1);
      if (i % 2) w.fx.alpha.spawn({ x: tip.x + Math.cos(a) * r * 0.4, y: tip.y + Math.random(), z: tip.z + Math.sin(a) * r * 0.4, vx: -fx * 2 + Math.cos(a), vy: 0.8 + Math.random(), vz: -fz * 2 + Math.sin(a), life: 1.2, s0: 0.3, s1: big ? 2.2 : 0.9, r: 0.2, g: 0.17, b: 0.13, a: 0.25, drag: 1.5 });
      else if (big) w.fx.alpha.spawn({ x: tip.x + Math.cos(a) * r, y: tip.y + 4 + Math.random() * 5, z: tip.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.8, vy: -1.2 - Math.random(), vz: (Math.random() - 0.5) * 0.8, life: 4, s0: 0.07, s1: 0.07, r: 0.2, g: 0.32, b: 0.14, a: 0.8, drag: 0.4 });
    }
    this.release(); this.airborne = false; this.knock.set(-fx * (big ? 3 : 4), 0, -fz * (big ? 3 : 4));
    if (big) { this.stunned = true; this.stunDur = 2.2; this.poise = this.def.poise; this.setState('stun', 0.08); w.audio.guardBreak(); w.onBossStun(); }
    else { this.setState('stagger', 0.05); this.cd = rand(0.7, 1.2); }
  }
};

export class Handi extends Quad(Enemy) {}

// Bhūdāra sleeps in the wallow until you step into it.
export class Bhudara extends Quad(Boss) {
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 2.9 || (behind && dist < 4.4)) && this.lastId !== 'kick' && Math.random() < 0.75) return this.def.attacks[4];
    return Enemy.prototype.pick.call(this, dist);
  }
  updateExtra(dt, dist, toP) {
    if (this.state === 'rise' && this.t > 1.0 && this.t < 2.9) this.yaw = turnToward(this.yaw, toP, 2.6 * dt); // gets up facing you
    super.updateExtra(dt, dist, toP);
  }
  update(dt) {
    const was = this.state;
    super.update(dt);
    // in the second half, a run that missed is often followed at once by another
    if (was === 'attack' && this.state === 'fight' && this.cur.charge && this.phase > 1 && !this.chained && !this.w.player.dead && Math.random() < 0.6) { this.chained = true; this.startAttack(this.def.again, 10); }
    else if (this.state !== 'attack') this.chained = false;
  }
  aura(dt) { // the ash in its hide: a glow under the bristles, and in the second half open fire along the back
    const w = this.w, rig = this.rig, hot = this.phase > 1 && !this.dead;
    rig.setEmber(this.dead ? 0.04 : hot ? 1.6 + Math.sin(w.time * 11) * 0.5 : this.awake ? 0.55 : 0.12);
    if (hot) {
      for (let i = 0; i < 2; i++) { _a.lerpVectors(rig.rump, rig.hump, Math.random() * 1.25); w.fx.fire(_a, 0.5, dt, 42); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff5a1a, intensity: 36, dist: 22, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.copy(rig.hump).y += 0.8;
    } else if (this.bladeLight) this.bladeLight.on = false;
    if (this.awake && !this.dead && Math.random() < dt * 5) w.fx.smoke(rig.wTip, 0.35, 0.3, 0.14); // its breath
  }
}

// ---------------- the two kinds ----------------
// cone: {off, r} = a round patch r wide centred off metres in front; body: [length, half-width] of the lane, in radii;
// charge: [start, end, speed]; steer: how fast it can turn while running; over: how far past you it runs before it pulls up
EDEF.handi = {
  rig: 'handi', quad: true, name: 'Kāḍu Handi', hp: 76, speed: 4.4, walk: 1.9, turn: 5.5, radius: 0.55, aggro: 11, poise: 40, tejas: 65, circle: [4.2, 6.2], hitR: 0.2, bounce: true,
  attacks: [
    { id: 'charge', dur: 2.35, act: [[0.85, 1.55]], body: [1.9, 1.0], dmg: 21, stam: 34, range: 9.5, min: 3.2, track: 0.8, charge: [0.85, 1.55, 9.5], steer: 0.9, over: 2.2, cd: [1.4, 2.4], w: 3, kb: 6, unblockable: true }, // no shield stops a run: get out of the lane (note fb-0003)
    { id: 'gore', dur: 1.2, act: [[0.5, 0.68]], cone: { off: 0.75, r: 0.95 }, dmg: 14, stam: 18, range: 2.3, track: 0.46, lunge: [[0.44, 0.62, 0.9]], cd: [0.6, 1.3], w: 2, kb: 3.5 },
  ],
};
const TUSKS = { off: 1.9, r: 2.3 };
EDEF.bhudara = {
  rig: 'bhudara', quad: true, name: 'Bhūdāra, the Earth-Render', hp: 1500, speed: 3.6, walk: 1.7, turn: 3.2, radius: 1.3, aggro: 99, poise: 190, tejas: 3000, circle: [5.2, 7.2], hitR: 0.4, heavy: true, boss: true, trail: 0xffc890,
  attacks: [
    { id: 'gore', dur: 1.75, act: [[0.78, 0.98]], cone: TUSKS, dmg: 34, stam: 46, range: 5.0, track: 0.7, lunge: [[0.72, 0.94, 1.6]], cd: [0.9, 1.55], w: 2, kb: 7 },
    { id: 'gore2', dur: 2.6, act: [[0.78, 0.98], [1.5, 1.72]], cone: TUSKS, dmg: 27, stam: 40, range: 5.0, track: 0.7, track2: [1.0, 1.44], lunge: [[0.72, 0.94, 1.6], [1.44, 1.68, 1.9]], cd: [1.0, 1.65], w: 1.8, kb: 6 },
    { id: 'rear', dur: 2.5, act: [], range: 5.4, track: 1.0, lunge: [[1.02, 1.2, 1.2]], aoe: { t: 1.22, r: 3.5, dmg: 42, stam: 70, at: 'tip', kb: 7, heavyHit: true }, cd: [1.0, 1.65], w: 1.6 },
    { id: 'charge', dur: 3.3, act: [[1.05, 2.3]], body: [1.75, 0.8], dmg: 42, stam: 90, range: 22, min: 3.6, track: 1.0, charge: [1.05, 2.3, 13], steer: 0.55, over: 5, cd: [0.9, 1.5], w: 3.4, kb: 9, heavyHit: true, unblockable: true },
    { id: 'kick', dur: 1.2, act: [], range: 3.0, track: 0.1, aoe: { t: 0.5, r: 3.1, dmg: 14, stam: 34, at: 'self', kb: 9 }, cd: [0.8, 1.3], w: 0, close: true },
    { id: 'wave', dur: 2.0, act: [], range: 15, min: 4.5, track: 0.84, wave: 0.98, cd: [1.0, 1.6], w: 0, phase: 2 },
  ],
  // the second run of a pair: it wheels round on the spot and goes again
  again: { id: 'charge', dur: 2.75, act: [[0.6, 1.75]], body: [1.75, 0.8], dmg: 42, stam: 90, range: 22, track: 0.6, turn: 4.5, charge: [0.6, 1.75, 14], steer: 0.55, over: 5, cd: [1.1, 1.7], w: 0, kb: 9, heavyHit: true, unblockable: true },
};
KLASS.handi = Handi;
BOSSES.bhudara = Bhudara;
