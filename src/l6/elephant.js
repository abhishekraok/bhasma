// Cāmara on his war elephant (from the text: he fights from an elephant, and the Goddess's lion kills him; here you
// land the blows and the lion is only heard). The elephant is the body and the def.boss of the level; its rider throws
// javelins and falls with it. Like the boar (src/boar.js, the model for this file) its pose is worked out each frame,
// and like the boar a trample that has started cannot turn: it runs on until it is past you or the ring stops it.
import * as THREE from 'three';
import { Enemy, Boss, EDEF, BOSSES } from '../enemies.js';
import { Rig, KINDS, BASE, mergeJointMeshes } from '../rig.js';
import { finishHide, elephantEar } from '../beast-hide.js';
import { riderHead, riderCostume } from '../asura-regalia.js';
import { sweep, legSkin } from '../organic.js';
import { DEG, clamp, lerp, sat, smooth, damp, angDiff, turnToward, yawOf, segSegDist, visualRandom } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _p0 = new V3(), _p1 = new V3(), _h = new V3();
const rand = (a, b) => a + Math.random() * (b - a);

// Small repeating brocade for Cāmara's saddle blanket: lozenges enclosing a
// four-petal flower, with alternating warp and weft visible at close range.
let brocade;
function caparisonWeave() {
  if (brocade) return brocade;
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = Math.abs((x + 0.5) / size - 0.5), v = Math.abs((y + 0.5) / size - 0.5);
    const border = Math.abs(u + v - 0.47) < 0.027, petal = Math.hypot(u * 1.8, v - 0.135) < 0.105 || Math.hypot(u - 0.135, v * 1.8) < 0.105;
    const rgb = border ? [174, 119, 59] : petal ? [201, 102, 50] : [155, 45, 39];
    const weave = ((x + (y >> 1)) % 3) * 4;
    for (let c = 0; c < 3; c++) pixels[4 * (y * size + x) + c] = rgb[c] - weave;
    pixels[4 * (y * size + x) + 3] = 255;
  }
  brocade = new THREE.DataTexture(pixels, size, size);
  brocade.colorSpace = THREE.SRGBColorSpace; brocade.wrapS = brocade.wrapT = THREE.RepeatWrapping;
  brocade.magFilter = THREE.LinearFilter; brocade.minFilter = THREE.LinearMipmapLinearFilter;
  brocade.generateMipmaps = true; brocade.needsUpdate = true;
  return brocade;
}

// the rider: Cāmara himself, in black and gold, a horned helmet like his fellow general's
KINDS.camara = {
  scale: 1.12, limb: 1.06, torso: 1.1, shoulder: 1.14, arm: 1.02, leg: 1.0, hunch: 2,
  skin: 0x80523f, cloth: 0x161214, cloth2: 0x8c1812, gold: 0xd9a441, steel: 0xb8bcc4, hair: 0x0a0a0c, eye: 0xff9a40,
  weapon: 'spear', shield: null, head: 'helmet', armor: true, boss: true, look: { head: riderHead, costume: riderCostume },
};
const RIDE = Object.assign({}, BASE, { hipY: 0, hipYaw: 0, spYaw: 0, spPitch: 8, hdYaw: 0, hdPitch: 6, rAz: 42, rEl: -18, rR: 0.62, bAz: 0, bEl: 84, lAz: 22, lEl: -34, lR: 0.72, sAz: 60, sEl: 0, fLx: 0.42, fLy: 0.34, fLz: 0.2, fRx: -0.42, fRy: 0.34, fRz: 0.2 });

// The elephant's pose. Angles in degrees, lengths in metres.
//   y, z: body drop and shift; pitch: about the hind feet (+ rears up); tip: about the front feet; roll: onto its side
//   hp/hy/hr: head down, turn, tilt; t0..t3: each length of the trunk curled up and forward; ty: the trunk swung aside
//   ear: ears out (0..1); fl fr bl br: each leg swung forward; ..b: how far that leg is folded; tail
const REST = { y: 0, z: 0, pitch: 0, tip: 0, roll: 0, hp: 6, hy: 0, hr: 0, t0: 8, t1: 6, t2: 8, t3: 14, ty: 0, ear: 0, fl: 0, fr: 0, bl: 0, br: 0, flb: 0, frb: 0, blb: 0, brb: 0, tail: 0 };
const KEYS = Object.keys(REST);

export class ElephantRig {
  constructor() {
    this.kind = 'gaja'; this.scale = 1;
    const soft = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, metalness: 0 }, o));
    const M = this.M = {
      hide: soft(0x736866), hide2: soft(0x5d514f, { side: THREE.DoubleSide }), skin: soft(0x826b65, { roughness: 0.8 }), tusk: soft(0xe6dcc4, { roughness: 0.4 }),
      red: soft(0xc0a69a, { map: caparisonWeave(), roughness: 1, side: THREE.DoubleSide }), black: soft(0x161214, { roughness: 1, side: THREE.DoubleSide, flatShading: true }),
      gold: soft(0xc89a3c, { metalness: 0.8, roughness: 0.4, flatShading: true }), iron: soft(0x3a3a3e, { metalness: 0.8, roughness: 0.45, flatShading: true }),
      wood: soft(0x4a321f, { roughness: 1, flatShading: true }), nail: soft(0xb8ae98, { roughness: 0.6 }), paint: soft(0xa83a1c, { roughness: 0.9 }),
    };
    this.mats = Object.values(M);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffa040 }); this.eyeColor = new THREE.Color(0xffa040);
    this.hipH = 1.55; this.zF = 1.05; this.zR = -1.05; this.halfW = 0.95; this.height = 3.4;

    const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = this.root = new THREE.Group(), piv = this.piv = G(root), body = this.body = G(piv);
    const ball = new THREE.SphereGeometry(1, 24, 14), detail = new THREE.SphereGeometry(1, 10, 6);
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    const sph = (parent, mat, sx, sy, sz, x, y, z) => add(parent, Math.max(sx, sy, sz) < 0.14 ? detail : ball, mat, x, y, z, 0, 0, 0, sx, sy, sz);
    const cyl = (parent, mat, rt, rb, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 18) => add(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
    const bx = (parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);

    // ---- the barrel of the body: high at the shoulder, a domed back, heavy hindquarters ----
    // one skin from rump to neck (see organic.js), kept just inside the cloth over the back
    const skin = (parent, mat, stations, o) => add(parent, sweep(stations, o), mat, 0, 0, 0);
    skin(body, M.hide, [[0, 2.1, -1.84, 0.3, 0.34], [0, 2.06, -1.6, 0.7, 0.76], [0, 2.05, -1.1, 0.92, 0.98], [0, 2.06, -0.5, 0.975, 1.04], [0, 2.08, 0.1, 0.985, 1.06], [0, 2.14, 0.7, 0.95, 1.02], [0, 2.26, 1.2, 0.84, 0.92], [0, 2.42, 1.55, 0.66, 0.74], [0, 2.5, 1.78, 0.5, 0.56]], { around: 30 });
    sph(body, M.hide2, 0.88, 0.72, 1.35, 0, 1.68, 0.06);
    // the caparison: red over the back, black and gold borders down the flanks; a quilted saddle and the rider's seat
    // One continuous blanket over the barrel. The hem sags between the saddle
    // ties, with narrow gold piping and a woven red field that follows its folds.
    const clothPoint = (side, u, v) => {
      const a = Math.min(1, v / 0.67) * Math.PI / 2;
      const drop = Math.max(0, (v - 0.67) / 0.33);
      const fold = Math.cos(u * Math.PI * 12 + v * 0.65) * 0.035 * v;
      const swag = 0.14 * Math.sin(u * Math.PI * 4) ** 2;
      const x = side * (Math.sin(a) * (1.04 - 0.055 * (2 * u - 1) ** 2) + fold - drop * 0.017);
      const y = 2.07 + 1.19 * Math.cos(a) - drop * (0.61 + swag) + 0.025 * Math.sin(u * Math.PI);
      return [x, y, -1.1 + 2.41 * u + 0.035 * v * Math.sin(u * 4.3)];
    };
    for (const side of [-1, 1]) {
      const strip = (mat, from, to, rows) => {
        const pos = [], uv = [], idx = [], cols = 28;
        for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
          const u = c / cols, v = lerp(from, to, r / rows);
          pos.push(...clothPoint(side, u, v)); uv.push(u * 5, v * 4.5);
          if (r && c) {
            const i = r * (cols + 1) + c, j = i - cols - 1;
            if (side < 0) idx.push(i - 1, j, j - 1, i - 1, i, j);
            else idx.push(i - 1, j - 1, j, i - 1, j, i);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx); geo.computeVertexNormals(); add(body, geo, mat, 0, 0, 0);
      };
      for (const [mat, from, to, rows] of [[M.red, 0, 0.79, 11], [M.gold, 0.79, 0.807, 1], [M.black, 0.807, 0.902, 3],
        [M.gold, 0.902, 0.925, 1], [M.red, 0.925, 0.982, 2], [M.gold, 0.982, 1, 1]]) strip(mat, from, to, rows);
      for (let i = 0; i <= 12; i++) {
        const [x, y, z] = clothPoint(side, i / 12, 1);
        cyl(body, M.black, 0.016, 0.032, 0.092, x, y - 0.045, z, 0, 0, 0, 7);
        add(body, new THREE.SphereGeometry(0.029, 7, 5), M.gold, x, y - 0.018, z);
      }
    }
    bx(body, M.wood, 0.96, 0.24, 1.0, 0, 3.1, 0.35);             // the seat
    for (const sx of [-1, 1]) bx(body, M.wood, 0.06, 0.26, 1.0, sx * 0.5, 3.24, 0.35); // its rails
    bx(body, M.wood, 1.0, 0.3, 0.06, 0, 3.26, -0.14);
    for (const sx of [-1, 1]) for (const z of [-0.14, 0.84]) add(body, new THREE.SphereGeometry(0.05, 6, 4), M.gold, sx * 0.5, 3.4, z);
    bx(body, M.black, 0.12, 0.08, 1.7, 0, 1.12, 0.1, 0, 0, Math.PI / 2); // the girth under the belly
    const tail = this.tail = G(body, 0, 2.55, -1.78);
    cyl(tail, M.hide2, 0.03, 0.05, 1.1, 0, -0.55, -0.05, 0.08, 0, 0, 6); sph(tail, M.black, 0.07, 0.16, 0.07, 0, -1.12, -0.08);

    // ---- head: a broad domed skull, small ears for an Indian elephant, tusks, a trunk in four lengths ----
    const head = this.head = G(body, 0, 2.5, 1.62); head.rotation.order = 'YXZ';
    sph(head, M.hide, 0.62, 0.72, 0.7, 0, 0.0, 0.2);
    for (const sx of [-1, 1]) sph(head, M.hide, 0.33, 0.36, 0.34, sx * 0.21, 0.46, 0.3); // the twin domes of the brow
    sph(head, M.hide2, 0.42, 0.42, 0.36, 0, -0.42, 0.48);
    // a plate of iron on the brow, a gold rim, and paint down the trunk's root
    skin(head, M.iron, [[0, 0.53, 0.5, 0.28, 0.035], [0, 0.37, 0.72, 0.36, 0.047],
      [0, 0.14, 0.856, 0.26, 0.042], [0, -0.12, 0.875, 0.09, 0.025]], { around: 20 });
    for (const sx of [-1, 1]) {
      skin(head, M.gold, [[sx * 0.24, 0.58, 0.53, 0.022], [sx * 0.33, 0.37, 0.729, 0.022],
        [sx * 0.26, 0.14, 0.863, 0.019], [sx * 0.06, -0.105, 0.895, 0.016]], { around: 8 });
      for (let i = 0; i < 3; i++) {
        const t = i / 2;
        sph(head, M.gold, 0.042, 0.044, 0.026, sx * (0.126 - 0.079 * t), 0.36 - 0.32 * t, 0.772 + 0.119 * t);
      }
      sph(head, M.hide2, 0.081, 0.068, 0.116, sx * 0.465, 0.093, 0.59);
      sph(head, this.eyeMat, 0.039, 0.032, 0.044, sx * 0.501, 0.042, 0.621);
      sph(head, M.black, 0.016, 0.023, 0.028, sx * 0.529, 0.043, 0.628);
      const ear = this['ear' + (sx > 0 ? 'L' : 'R')] = G(head, sx * 0.52, 0.12, 0.12);
      add(ear, elephantEar(sx, 1.65), M.hide2, 0, 0, 0);
      // The rolled upper lip of the ear and mottled temples are characteristic at this scale.
      skin(ear, M.skin, [[sx * 0.082, 0.312, 0.04, 0.025], [sx * 0.239, 0.44, -0.26, 0.026],
        [sx * 0.397, 0.37, -0.56, 0.016], [sx * 0.47, 0.18, -0.73, 0.009]], { around: 8, along: 3 });
    }
    // tusks: out from under the lip, forward and up, capped in iron points
    this.tusks = [];
    for (const sx of [-1, 1]) {
      const g = G(head, sx * 0.24, -0.46, 0.6); g.rotation.set(2.0, 0, -sx * 0.22); // out of the jaw, forward and down, then (g2) curving up
      skin(g, M.tusk, [[0, 0, 0, 0.1], [0, 0.45, 0, 0.082], [0, 0.9, 0, 0.062], [0, 1.14, -0.14, 0.047], [0, 1.313, -0.282, 0.031]], { around: 14, cap: [0.3, 0.5] }); // one curve through the bend
      const g2 = G(g, 0, 0.9, 0); g2.rotation.set(-0.6, 0, 0);
      add(g2, new THREE.ConeGeometry(0.04, 0.24, 12), M.iron, 0, 0.6, 0);
      this.tusks.push({ base: g, bend: g2, tip: G(g2, 0, 0.7, 0) });
    }
    // the trunk: four lengths, each a group, hanging from below the brow
    const seg = [], lens = [0.5, 0.45, 0.42, 0.4], rads = [[0.22, 0.18], [0.18, 0.14], [0.14, 0.1], [0.1, 0.065]];
    let par = G(head, 0, -0.42, 0.68);
    for (let i = 0; i < 4; i++) {
      par.rotation.order = 'YXZ'; seg.push(par);
      const folds = [[0, 0.03, 0, rads[i][0]]];
      for (let j = 1; j <= 8; j++) {
        const t = j / 9, radius = lerp(rads[i][0], rads[i][1], t) * (j % 2 ? 0.96 : 1.029);
        folds.push([0, -lens[i] * t, 0, radius]);
      }
      folds.push([0, -lens[i] - 0.01, 0, rads[i][1]]);
      skin(par, M.skin, folds, { around: 16, along: 2, cap: 0.3 }); // overlapping, rounded ends: a bend opens no gap
      if (i === 0) add(par, new THREE.CylinderGeometry(0.235, 0.21, 0.16, 18), M.paint, 0, -0.12, 0);
      par = G(par, 0, -lens[i], 0);
    }
    this.trunk = seg; this.rTip = par;

    // ---- legs: pillars, a fold at the knee, round feet with pale nails ----
    const leg = (x, z) => {
      const up = G(body, x, this.hipH, z), lo = G(up, 0, -0.8, 0), foot = G(lo, 0, -0.7, 0);
      const sk = legSkin({ a: 0.8, b: 0.7, r: [0.36, 0.3, 0.29, 0.3], front: z > 0, kind: 'column', around: 16 });
      add(up, sk.up, M.hide, 0, 0, 0); add(lo, sk.lo, M.hide2, 0, 0, 0);
      add(lo, new THREE.CylinderGeometry(0.32, 0.34, 0.1, 20), M.hide2, 0, -0.72, 0);
      for (let i = -1; i <= 1; i++) add(lo, new THREE.SphereGeometry(0.06, 8, 5), M.nail, Math.sin(i * 0.5) * 0.3, -0.72, Math.cos(i * 0.5) * 0.3);
      add(lo, new THREE.TorusGeometry(0.3, 0.035, 6, 22), M.gold, 0, -0.5, 0, Math.PI / 2, 0, 0); // an anklet
      return { up, lo, foot };
    };
    this.legs = { fl: leg(0.55, this.zF), fr: leg(-0.55, this.zF), bl: leg(0.55, this.zR), br: leg(-0.55, this.zR) };

    // points the game reads back each frame
    this.rTusk = G(head, 0, -0.5, 0.9);
    this.rHead = G(head, 0, 0.3, 0.3); this.rChest = G(body, 0, 2.7, 0.6); this.rHump = G(body, 0, 3.0, 0.4); this.rRump = G(body, 0, 2.7, -1.2);
    this.wBase = new V3(); this.wTip = new V3(); this.tuskL = new V3(); this.tuskR = new V3(); this.handL = new V3(); this.lTip = new V3();
    this.headPos = new V3(); this.chestPos = new V3(); this.hump = new V3(); this.rump = new V3(); this.trunkMid = new V3();
    this.P = Object.assign({}, REST); this.flash = 0; this._flashOn = false;
    mergeJointMeshes(root);
    visualRandom(() => finishHide(root, [M.hide, M.hide2, M.skin], 'elephant', 1.1));

    // the rider, seated on the elephant's back (added after the merge: his skin must stay its own mesh)
    const rider = this.rider = new Rig('camara');
    rider.root.position.set(0, 3.24 - rider.hipH * rider.scale, 0.32); body.add(rider.root);
    this.jav = rider.weapon; this.RP = Object.assign({}, RIDE);
  }
  setEyeGlow(k) { this.eyeMat.color.copy(this.eyeColor).multiplyScalar(k); this.rider.setEyeGlow(k); }

  apply() {
    const P = this.P, D = DEG, tip = Math.max(0, P.tip), b = tip > 0 ? tip * D : -P.pitch * D;
    const pz = tip > 0 ? this.zF : this.zR, rollR = P.roll * D;
    this.piv.position.set(0, P.y + this.hipH * (1 - Math.cos(b)) + Math.abs(Math.sin(rollR)) * this.halfW, pz + P.z);
    this.piv.rotation.set(b, 0, rollR);
    this.body.position.z = -pz;
    this.head.rotation.set(P.hp * D, P.hy * D, P.hr * D);
    const tv = [P.t0, P.t1, P.t2, P.t3];
    for (let i = 0; i < 4; i++) this.trunk[i].rotation.set(-tv[i] * D, i === 0 ? P.ty * D : 0, 0);
    this.earL.rotation.y = -(0.1 + P.ear * 0.9); this.earR.rotation.y = 0.1 + P.ear * 0.9;
    this.tail.rotation.x = -P.tail * D;
    const L = this.legs, cF = tip > 0 ? -b : 0, cR = tip > 0 ? 0 : -b;
    L.fl.up.rotation.x = cF - P.fl * D; L.fl.lo.rotation.x = P.flb * D;
    L.fr.up.rotation.x = cF - P.fr * D; L.fr.lo.rotation.x = P.frb * D;
    L.bl.up.rotation.x = cR - P.bl * D; L.bl.lo.rotation.x = P.blb * D;
    L.br.up.rotation.x = cR - P.br * D; L.br.lo.rotation.x = P.brb * D;
    this.root.updateMatrixWorld(true);
    this.rTusk.getWorldPosition(this.wBase); this.rTip.getWorldPosition(this.wTip);
    this.tusks[1].tip.getWorldPosition(this.tuskL); this.tusks[0].tip.getWorldPosition(this.tuskR);
    this.trunk[2].getWorldPosition(this.trunkMid);
    this.rHead.getWorldPosition(this.headPos); this.rChest.getWorldPosition(this.chestPos); this.rHump.getWorldPosition(this.hump); this.rRump.getWorldPosition(this.rump);
    L.fl.foot.getWorldPosition(this.handL); this.lTip.copy(this.handL);
    this.rider.apply(this.RP);
  }
  tusksTouch(p) {
    _p0.copy(p.pos); _p0.y += 0.15;
    _p1.copy(p.pos); _p1.y += p.state === 'roll' ? 0.9 : p.height;
    for (const { base, bend, tip } of this.tusks) {
      bend.getWorldPosition(_b);
      if (segSegDist(base.getWorldPosition(_a), _b, _p0, _p1) < p.radius + 0.1
        || segSegDist(_b, tip.getWorldPosition(_a), _p0, _p1) < p.radius + 0.06) return true;
    }
    return false;
  }
  updateFlash(dt) {
    if (this.flash > 0 || this._flashOn) {
      const f = this.flash = Math.max(0, this.flash - dt * 7);
      for (const m of this.mats) m.emissive.setRGB(f * 1.6, f * 1.1, f * 0.7);
      this._flashOn = f > 0;
    }
    this.rider.flash = Math.max(this.rider.flash, this.flash); this.rider.updateFlash(dt);
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
}

// ---------------- what the elephant does ----------------
const setRest = (T) => { for (const k of KEYS) T[k] = REST[k]; };
// an elephant never gallops: even its run is a fast amble, the legs on one side moving nearly together
function gait(T, ph, amp) {
  const leg = (k, a) => { T[k] = Math.sin(a) * amp; T[k + 'b'] = Math.max(0, Math.cos(a)) * amp * 1.1; };
  leg('bl', ph); leg('fl', ph + 1.2); leg('br', ph + Math.PI); leg('fr', ph + Math.PI + 1.2);
  T.y += Math.abs(Math.sin(ph)) * 0.04 * amp / 20; T.roll += Math.sin(ph) * 1.6 * amp / 20;
}
function trumpetPose(T, k) { T.t0 = lerp(T.t0, 55, k); T.t1 = lerp(T.t1, 70, k); T.t2 = lerp(T.t2, 60, k); T.t3 = lerp(T.t3, 45, k); T.hp = lerp(T.hp, -22, k); T.ear = Math.max(T.ear, k); }
function attackPose(e, T, A, t) {
  const s = e.side;
  if (A.charge) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t < c0) { // trunk up, ears out, a forefoot stamping the dust
      const u = smooth(sat(t / (c0 * 0.6)));
      trumpetPose(T, u); T.z = -0.18 * u; T.pitch = 5 * u; T.tail = 45 * u;
      T.fr = (16 * Math.sin(t * 10) + 6) * u; T.frb = 26 * Math.max(0, Math.cos(t * 10)) * u;
    } else if (t < c1) { gait(T, e.ph, 34); T.hp = 16; T.t0 = -4; T.t1 = 12; T.t2 = 22; T.t3 = 24; T.ear = 0.9; T.z = 0.12; T.tail = 55; }
    else { const k = 1 - smooth(sat((t - c1) / Math.min(0.8, A.dur - c1))); T.fl = T.fr = 22 * k; T.bl = T.br = 14 * k; T.blb = T.brb = 28 * k; T.pitch = -3 * k; T.hp = 6 + 10 * k; T.ear = 0.6 * k; T.hy = Math.sin(t * 13) * 6 * k; }
  } else if (A.id === 'gore') { // head down, then the tusks driven up and forward
    const a = A.act[0];
    if (t < a[0]) { const u = smooth(t / a[0]); T.hp = 26 * u; T.z = -0.18 * u; T.y = -0.06 * u; T.t0 = lerp(8, -28, u); T.t1 = lerp(6, 24, u); T.ear = 0.7 * u; T.blb = T.brb = 14 * u; T.fl = -6 * u; }
    else if (t <= a[1]) { const v = (t - a[0]) / (a[1] - a[0]); T.hp = lerp(26, -26, smooth(v)); T.z = 0.24; T.pitch = 8 * Math.sin(v * Math.PI); T.t0 = -28; T.t1 = 24; T.ear = 0.9; T.fl = 14 * v; }
    else { const u = smooth(sat((t - a[1]) / 0.55)); T.hp = lerp(-26, 6, u); T.z = 0.24 * (1 - u); T.ear = 0.9 * (1 - u); T.t0 = lerp(-28, 8, u); T.t1 = lerp(24, 6, u); }
  } else if (A.id === 'sweep') { // the trunk curled up to one side, then swung across
    const a = A.act[0];
    if (t < a[0]) { const u = smooth(t / a[0]); T.ty = s * 58 * u; T.hy = s * 24 * u; T.t0 = lerp(8, 48, u); T.t1 = lerp(6, 40, u); T.t2 = lerp(8, 26, u); T.hp = -8 * u; T.z = -0.08 * u; T.roll = -s * 3 * u; T.ear = 0.6 * u; }
    else if (t <= a[1]) { const v = smooth((t - a[0]) / (a[1] - a[0])); T.ty = s * lerp(58, -72, v); T.hy = s * lerp(24, -30, v); T.t0 = 64; T.t1 = 18; T.t2 = 10; T.t3 = 12; T.hp = 6; T.z = 0.12; T.roll = s * lerp(-3, 4, v); T.ear = 0.9; }
    else { const u = smooth(sat((t - a[1]) / 0.6)); T.ty = -s * 72 * (1 - u); T.hy = -s * 30 * (1 - u); T.t0 = lerp(64, 8, u); T.t1 = lerp(18, 6, u); T.hp = 6; T.z = 0.12 * (1 - u); T.ear = 0.9 * (1 - u); }
  } else if (A.id === 'stomp') { // up on the hind legs, then the whole weight comes down
    const tA = A.aoe.t, up = smooth(sat(t / (tA - 0.3))), dn = sat((t - (tA - 0.18)) / 0.18), settle = 1 - smooth(sat((t - tA) / 0.7)), k = up * (1 - dn * dn), land = dn * settle;
    T.pitch = 26 * k - 4 * land; T.fl = 38 * k + 8 * land; T.fr = 32 * k + 8 * land; T.flb = 72 * k; T.frb = 84 * k; T.blb = T.brb = 14 * k;
    trumpetPose(T, k); T.hp += 16 * land; T.tail = 50 * k; T.z = 0.1 * k;
  } else if (A.jav) { // stands and lets its rider throw; it shifts its weight and sways its trunk
    T.ty = Math.sin(t * 2.4) * 12; T.hy = Math.sin(t * 1.3) * 6; T.ear = 0.35 + 0.25 * Math.sin(t * 5); T.t0 = 10; T.z = -0.05;
  }
}

function elephantAnimate(e, dt, speed) {
  const rig = e.rig, w = e.w, d = e.def, T = e.T, P = rig.P, time = w.time, t = e.t, pl = w.player;
  e._dt = dt;
  if (e.fade === 0) for (const k of KEYS) e.F[k] = P[k];
  setRest(T);
  let look = 0, eye = 1;
  // the ears never quite stop; the tail swishes
  T.ear = 0.18 + 0.14 * Math.sin(time * 2.1 + e.ph0) * Math.max(0, Math.sin(time * 0.5 + e.ph0)); T.tail = Math.sin(time * 1.7 + e.ph0) * 18;
  T.ty = Math.sin(time * 0.9 + e.ph0) * 8; T.t3 = 14 + Math.sin(time * 1.3) * 10;
  switch (e.state) {
    case 'fight': case 'return': case 'enter': {
      e.speedN = damp(e.speedN, sat(speed / Math.max(d.speed, 0.1)), 6, dt);
      e.ph += (speed / 2.9) * Math.PI * 2 * dt;
      gait(T, e.ph, 26 * sat(speed / 1.6));
      look = e.state === 'fight' ? 1 : 0; T.hp = 6 + 4 * e.speedN;
      if (e.state === 'enter' && e.arrived) { const k = smooth(sat((t - e.arriveT) / 0.4)) * (1 - smooth(sat((t - e.arriveT - 1.3) / 0.5))); T.pitch = 14 * k; T.fl = 30 * k; T.flb = 60 * k; T.fr = 22 * k; T.frb = 50 * k; trumpetPose(T, k); eye = 1 + 1.5 * k; }
      else if (e.state === 'enter' && t < 1.6) trumpetPose(T, smooth(sat((t - 0.2) / 0.4)) * (1 - smooth(sat((t - 1.2) / 0.4))));
      break;
    }
    case 'attack': {
      const A = e.cur; attackPose(e, T, A, t);
      const first = A.act.length ? A.act[0][0] : A.aoe ? A.aoe.t : A.charge ? A.charge[0] : 0; if (first && t < first) eye = 1 + 2.2 * sat(t / first);
      if (A.jav) look = 1;
      break;
    }
    case 'stun': { // down on its front knees, trunk in the dust
      const dur = e.stunDur || 2.9, k = smooth(Math.min(sat(t / 0.35), sat((dur - t) / 0.6)));
      T.pitch = -11 * k; T.fl = 22 * k; T.fr = 18 * k; T.flb = 96 * k; T.frb = 90 * k; T.hp = 6 + 20 * k; T.hy = Math.sin(time * 1.9) * 10 * k; T.t0 = lerp(T.t0, -12, k); T.t1 = lerp(T.t1, -4, k); T.ear = 0.1; T.tail = -8;
      eye = 0.45 + 0.3 * Math.sin(time * 9); break;
    }
    case 'roar': { // rears and trumpets: the second half begins
      const k = smooth(sat(t / 0.6)) * (1 - smooth(sat((t - 1.9) / 0.6))), sh = sat((t - 0.6) / 0.2) * (1 - smooth(sat((t - 1.9) / 0.4)));
      T.pitch = 22 * k; T.fl = 36 * k; T.fr = 30 * k; T.flb = 70 * k; T.frb = 80 * k; trumpetPose(T, k); T.hy = Math.sin(t * 21) * 6 * sh; T.tail = 60; T.z = -0.05 * k;
      eye = 1 + 2 * k; break;
    }
    case 'dead': { // the forelegs go, then it rolls onto its side, and its rider with it
      const u = sat(t / 1.1), v = smooth(sat((t - 0.8) / 1.6));
      T.pitch = -12 * Math.sin(u * Math.PI * 0.5) * (1 - v); T.fl = T.fr = 20 * u * (1 - v) + 10 * v; T.flb = T.frb = 80 * u * (1 - v) + 12 * v; T.bl = T.br = 12 * v; T.blb = T.brb = 16 * v;
      T.roll = e.side * 84 * v; T.hp = 10 + 18 * u; T.hy = -e.side * 12 * v; T.t0 = -10; T.t1 = 0; T.ear = 0.2; T.tail = -20; break;
    }
  }
  if (look && !pl.dead) T.hy += clamp(angDiff(e.yaw, yawOf(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z)), -0.6, 0.6) / DEG;
  e.fade = Math.min(1, e.fade + dt / Math.max(0.001, e.fadeDur));
  if (e.fade < 1) { const k = smooth(e.fade); for (const key of KEYS) P[key] = e.F[key] + (T[key] - e.F[key]) * k; } else for (const key of KEYS) P[key] = T[key];
  riderPose(e, dt);
  rig.root.position.x = e.pos.x; rig.root.position.z = e.pos.z; if (!e.dead || e.t < 2) rig.root.position.y = e.pos.y;
  rig.root.rotation.y = e.yaw;
  rig.apply(); rig.updateFlash(dt);
  if (e.trail) e.trail.update(dt);
  if (!e.dead) rig.setEyeGlow(eye); else rig.setEyeGlow(0.2);
  // dust: stamped up before a run, thrown behind during one
  if (dt > 0 && ((e.state === 'attack' && e.cur.charge) || (e.state === 'enter' && speed > 0.5))) {
    const A = e.cur, run = e.state === 'enter' || (t >= A.charge[0] && t < A.charge[1]), fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    if (Math.random() < dt * (run ? 40 : 14)) {
      const back = run ? -1.2 : 1.0, x = e.pos.x + fx * back + (Math.random() - 0.5) * 1.4, z = e.pos.z + fz * back + (Math.random() - 0.5) * 1.4;
      w.fx.alpha.spawn({ x, y: e.pos.y + 0.15, z, vx: -fx * (run ? 1.8 : 0.6) + (Math.random() - 0.5), vy: 0.5 + Math.random() * 0.8, vz: -fz * (run ? 1.8 : 0.6) + (Math.random() - 0.5), life: 1.1 + Math.random() * 0.6, s0: 0.6, s1: 2.4, r: 0.15, g: 0.12, b: 0.1, a: 0.22, drag: 1.2 });
    }
  }
}
// the rider: sits with his javelin upright, turns at the waist to face you, throws when the elephant stands to let him
function riderPose(e, dt) {
  const RP = e.rig.RP, pl = e.w.player;
  Object.assign(RP, RIDE);
  const aim = e.dead ? 0 : clamp(angDiff(e.yaw, yawOf(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z)), -1.3, 1.3) / DEG;
  e.aimS = damp(e.aimS || 0, aim, 4, dt);
  RP.hipYaw = e.aimS * 0.45; RP.spYaw = e.aimS * 0.35; RP.hdYaw = e.aimS * 0.2;
  const sway = Math.sin(e.ph) * 3; RP.spRoll = sway; RP.hipRoll = -sway;
  { // a throw: one the elephant stands still for, or one the rider makes on his own while it moves
    let k = 0, rel = 0;
    if (e.state === 'attack' && e.cur.jav) for (const tj of e.cur.jav) { const dtj = e.t - tj; if (dtj > -0.6 && dtj < 0.45) { rel = dtj; k = 1; break; } }
    if (!k && e.rThrow != null) { rel = e.rThrow - 0.6; k = 1; }
    if (k) {
      if (rel < 0) { const u = smooth(sat((rel + 0.6) / 0.45)); RP.rAz = lerp(42, 122, u); RP.rEl = lerp(-18, 36, u); RP.rR = lerp(0.62, 0.84, u); RP.bAz = 0; RP.bEl = lerp(84, 14, u); RP.spYaw -= 24 * u; RP.lAz = lerp(22, -4, u); RP.lEl = lerp(-34, 14, u); RP.lR = lerp(0.72, 0.95, u); }
      else { const u = smooth(sat(rel / 0.12)), o = smooth(sat((rel - 0.15) / 0.3)); RP.rAz = lerp(lerp(122, -8, u), 42, o); RP.rEl = lerp(lerp(36, 6, u), -18, o); RP.rR = lerp(lerp(0.84, 1.0, u), 0.62, o); RP.bEl = lerp(14, 84, o); RP.spYaw += 18 * u * (1 - o); RP.spPitch += 10 * u * (1 - o); }
    }
  }
  if (e.state === 'dead') { const u = smooth(sat(e.t / 1.6)); RP.spPitch = lerp(8, -30, u); RP.hdPitch = -20 * u; RP.rAz = 80 * u + 42 * (1 - u); RP.rEl = lerp(-18, 30, u); RP.lAz = 80 * u; RP.lEl = lerp(-34, 30, u); }
  if (e.state === 'stun') { RP.spPitch = 26; RP.hdPitch = 10; }
  e.rig.jav.visible = !((e.state === 'attack' && e.cur.jav && e.cur.jav.some((tj) => e.t > tj && e.t < tj + 0.38)) || (e.rThrow != null && e.rThrow > 0.6 && e.rThrow < 0.98));
}

// A running elephant's tusks extend ahead of its body lane.
function elephantHits(e, dist, dy) {
  const A = e.cur, t = e.t, w = e.w, p = w.player, dt = e._dt || 1 / 60;
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = p.pos.x - e.pos.x, rz = p.pos.z - e.pos.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
  if (A.charge) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t < c0 && A.turn) e.yaw = turnToward(e.yaw, yawOf(rx, rz), A.turn * dt);
    if (t >= c0 && t < c1) {
      const moved = Math.hypot(e.pos.x - e._lx, e.pos.z - e._lz), want = A.charge[2] * e.ts * dt;
      e.ph += (moved / 3.4) * Math.PI * 2;
      if (along > 1.5 * e.radius && !p.dead) e.yaw = turnToward(e.yaw, yawOf(rx, rz), (A.steer || 0) * dt); // it can only lean into its line
      if (t > c0 + 0.2 && want > 1e-5 && moved < want * 0.4) { e._lx = e.pos.x; e._lz = e.pos.z; e.crash(); return; }
      if (along < -(A.over || 4) || (p.dead && t > c0 + 0.5)) e.t = c1; // gone past: pull up
      if (Math.random() < dt * 3) w.shake(0.12);
    }
  }
  e._lx = e.pos.x; e._lz = e.pos.z;
  for (let i = 0; i < A.act.length; i++) {
    const a = A.act[i]; if (t < a[0] || t > a[1] || e.hitDone[i] || Math.abs(dy) > 2.6) continue;
    let hit = false;
    if (A.body) hit = (along > -0.4 * e.radius && along < e.radius * A.body[0] + p.radius && Math.abs(side) < e.radius * A.body[1] + p.radius)
      || e.rig.tusksTouch(p);
    else if (A.cone) hit = along > 0 && Math.hypot(rx - fx * A.cone.off, rz - fz * A.cone.off) < A.cone.r + p.radius;
    if (!hit) continue;
    if (A.body) { const sg = side >= 0 ? 1 : -1; _d.set(fx * 0.6 + fz * sg * 0.8, 0, fz * 0.6 - fx * sg * 0.8); }
    else if (A.id === 'sweep') { const sg = -e.side; _d.set(fz * sg, 0, -fx * sg).addScaledVector(_a.set(rx, 0, rz).normalize(), 0.6); } // the trunk throws you the way it swings
    else _d.set(rx, 0, rz);
    if (_d.lengthSq() < 1e-6) _d.set(fx, 0, fz); _d.normalize();
    const res = p.takeHit({ dmg: A.dmg * e.dmgK, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, unblockable: !!A.unblockable, from: e });
    if (res !== 'dodged') e.hitDone[i] = true;
    if (res === 'hit' || res === 'dead') w.onPlayerHit(e, A);
  }
  if (e.trail && A.cone && A.act.length && t >= A.act[0][0] - 0.06 && t <= A.act[A.act.length - 1][1] + 0.08) {
    if (A.id === 'sweep') e.trail.push(e.rig.trunkMid, e.rig.wTip); else e.trail.push(e.rig.tuskL, e.rig.tuskR);
  }
}

// cone: {off, r} a round patch r wide, off metres in front; body: [length, half-width] of the run's lane, in radii;
// charge: [start, end, speed]; steer: how fast it can turn while running; over: how far past you it runs; jav: when the rider throws
EDEF.camara = {
  rig: 'gaja', quad: true, name: 'Cāmara, on the War Elephant', hp: 1800, speed: 3.3, walk: 1.6, turn: 1.85, radius: 1.6, aggro: 99, poise: 210, tejas: 3600, circle: [3.6, 5.6], hitR: 0.5, heavy: true, boss: true, trail: 0xffc890, voice: [0, true],
  attacks: [
    { id: 'gore', dur: 1.95, act: [[1.06, 1.26]], cone: { off: 2.8, r: 1.35 }, dmg: 54, stam: 50, range: 4.6, track: 0.92, lunge: [[1.0, 1.22, 1.7]], cd: [0.8, 1.35], w: 2, kb: 7 }, // head lowered a long moment before the tusks come up
    { id: 'sweep', dur: 2.2, act: [[1.16, 1.46]], cone: { off: 2.3, r: 2.4 }, dmg: 46, stam: 46, range: 4.8, track: 1.0, lunge: [[1.1, 1.38, 0.9]], cd: [0.9, 1.45], w: 1.8, kb: 9 }, // the trunk held up and aside a long moment: the clearest tell
    { id: 'trample', dur: 3.7, act: [[1.4, 3.05]], body: [1.15, 0.85], dmg: 86, stam: 90, range: 26, min: 5.5, track: 1.25, charge: [1.4, 3.05, 11.5], steer: 0.35, over: 6, cd: [0.9, 1.5], w: 3, kb: 9, heavyHit: true, unblockable: true },
    { id: 'javelin', dur: 1.7, act: [], jav: [1.0], range: 24, min: 5, track: 1.0, cd: [0.7, 1.25], w: 1.8 },
    { id: 'stomp', dur: 2.0, act: [], range: 3.4, track: 0.5, aoe: { t: 1.2, r: 3.2, dmg: 54, stam: 80, at: 'front', off: 1.7, kb: 9, heavyHit: true }, cd: [0.7, 1.15], w: 0, close: true },
    { id: 'javelins', dur: 2.4, act: [], jav: [0.85, 1.35, 1.85], range: 24, min: 5, track: 2.0, cd: [0.9, 1.5], w: 1.6, phase: 2 },
  ],
  // the second run of a pair: it wheels round on the spot and goes again
  again: { id: 'trample', dur: 3.1, act: [[0.75, 2.45]], body: [1.15, 0.85], dmg: 88, stam: 90, range: 26, track: 0.6, turn: 4.0, charge: [0.75, 2.45, 12.5], steer: 0.35, over: 6, cd: [1.1, 1.7], w: 0, kb: 9, heavyHit: true, unblockable: true },
};

export class Camara extends Boss {
  makeRig() { return visualRandom(() => new ElephantRig()); }
  reset() {
    this.T ||= Object.assign({}, REST); this.F ||= Object.assign({}, REST);
    this.side = 1; this.ph0 = Math.random() * 6; this.stunDur = 0; this.aimS = 0;
    super.reset();
    this.fade = 1; this._lx = this.pos.x; this._lz = this.pos.z; this.arrived = false; this.cries = 0; this.chained = false; this.rThrow = null; this.javT = 4;
    this.lockOnEntry = null;
    this.state = 'sit'; this.invulnerable = true;
    elephantAnimate(this, 0, 0);
    this.rig.root.visible = false; this.active = false;
  }
  get rest() { const c = this.cik(); return this.def.hp - (c ? c.def.hp : 0); } // what is left of the bar once Cikṣura falls
  cik() { return this._cik ??= this.w.enemies.find((e) => e.kind === 'ciksura'); }
  _idlePose() { return BASE; }
  startAttack(A, dist) { this.side = -this.side; super.startAttack(A, dist); if (A.charge || A.id === 'stomp') this.w.l6.trumpet(this.w, A.charge ? 1 : 0.7); }
  _animate(dt, speed) { elephantAnimate(this, dt, speed); }
  _hits(dist, dy) { elephantHits(this, dist, dy); }
  wake() { if (this.awake) return; this.awake = true; this.aggro = true; this.state = 'wait'; this.t = 0; } // he waits in the pavilion while Cikṣura fights
  summon(lockOnEntry) { // Cikṣura has fallen: the gate opens and the elephant comes through it
    if (this.state !== 'wait' || this.dead) return;
    this.state = 'enter'; this.t = 0; this.fade = 1; this.arrived = false; this.cries = 0; this.hp = Math.min(this.hp, this.rest);
    this.lockOnEntry = lockOnEntry;
  }
  pick(dist) {
    const p = this.w.player, behind = Math.abs(angDiff(this.yaw, yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z))) > 1.9;
    if ((dist < 3.0 || (behind && dist < 4.4)) && this.lastId !== 'stomp' && Math.random() < 0.6) return this.def.attacks[4];
    return Enemy.prototype.pick.call(this, dist);
  }
  takeHit(h) {
    const r = Enemy.prototype.takeHit.call(this, h);
    if (!this.dead && this.phase === 1 && this.hp <= this.def.hp * 0.25 && this.state !== 'roar') {
      this.phase = 2; this.release(); this.setState('roar', 0.15); this.stunned = false; this.dmgTaken = 0.35; this.poise = this.def.poise;
      this.evRoar = false; this.w.onBossPhase(2); this.w.l6.trumpet(this.w, 1.3);
    }
    return r;
  }
  update(dt) {
    if (this.state === 'sit' || this.state === 'wait' || this.state === 'enter') { this.scripted(dt); return; }
    const was = this.state;
    super.update(dt);
    if (!this.gone && !this.dead) this.pushPlayer();
    if (this.state === 'attack' && this.cur.jav && !this.dead) for (let i = 0; i < this.cur.jav.length; i++) if (!this.evDone['j' + i] && this.t >= this.cur.jav[i]) { this.evDone['j' + i] = true; this._javelin(); }
    // the rider does not wait for the elephant: whenever you keep away, now and then he throws on his own
    if (!this.dead && this.state !== 'stun' && this.state !== 'roar') {
      const p = this.w.player, d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      this.javT -= dt;
      if (this.rThrow == null && this.javT <= 0 && d > 4.5 && !p.dead && !(this.state === 'attack' && this.cur.jav)) { this.rThrow = 0; this.javT = this.phase > 1 ? rand(6, 8.5) : rand(9, 13); }
    }
    if (this.rThrow != null) { const was = this.rThrow; this.rThrow += dt; if (was < 0.6 && this.rThrow >= 0.6 && !this.dead) this._javelin('javelin'); if (this.rThrow > 1.05 || this.dead) this.rThrow = null; }
    // in the second half, a run that missed is often followed at once by another
    if (was === 'attack' && this.state === 'fight' && this.cur.charge && this.phase > 1 && !this.chained && !this.w.player.dead && Math.random() < 0.55) { this.chained = true; this.startAttack(this.def.again, 10); }
    else if (this.state !== 'attack') this.chained = false;
  }
  updateExtra(dt, dist, toP) { super.updateExtra(dt, dist, toP); if (this.ts > 1.06) this.ts = 1.06; } // the second half is wilder, but only a little faster
  // before and during its entrance the elephant is moved by hand, not by the AI
  scripted(dt) {
    const w = this.w, lv = w.level, c = this.cik();
    this.t += dt;
    if (this.state !== 'enter') {
      this.active = false; this.rig.root.visible = false; this.invulnerable = true;
      if (c && !c.dead) this.hp = this.rest + Math.max(0, c.hp);
      this.pos.set(0, lv.height(0, -176), -176); this.yaw = 0;
      return;
    }
    const t = this.t, z0 = -177.5, z1 = -160.5, sp = 3.6, go = 1.0;
    this.active = true; this.rig.root.visible = true; this.invulnerable = true;
    lv.setGate(t < 4.4 ? sat(t / 1.2) : 1 - sat((t - 4.4) / 1.1));
    const z = Math.min(z1, z0 + Math.max(0, t - go) * sp), moving = z < z1 && t > go;
    this.pos.set(0, lv.height(0, z), z); this.yaw = 0;
    if (this.cries === 0 && t > 0.3) { this.cries = 1; w.l6.trumpet(w, 1.2); w.shake(0.3); }
    if (this.cries === 1 && t > 0.9) { this.cries = 2; w.bossBar(this.hp / this.def.hp, this.def.name); w.cue('Cāmara rides in on his war elephant. Nothing turns it once it runs.', 5); }
    if (!moving && t > go && !this.arrived) { this.arrived = true; this.arriveT = t; }
    if (this.arrived && this.cries === 2 && t - this.arriveT > 0.45) { this.cries = 3; w.l6.trumpet(w, 1.4); w.shake(0.6); w.fx.ring(this.pos, 6, 60, 0.15); }
    this._animate(dt, moving ? sp : 0);
    this.pushPlayer();
    if (this.arrived && t - this.arriveT > 1.9) {
      this.invulnerable = false; this.cd = 0.5; this.setState('fight', 0.3);
      this.lockOnEntry?.(); this.lockOnEntry = null;
    }
  }
  // the player cannot stand inside the elephant: push out of a capsule along its length
  pushPlayer() {
    const p = this.w.player; if (p.dead) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = p.pos.x - this.pos.x, rz = p.pos.z - this.pos.z;
    const u = clamp(rx * fx + rz * fz, -1.45, 1.7), cx = this.pos.x + fx * u, cz = this.pos.z + fz * u, dx = p.pos.x - cx, dz = p.pos.z - cz, d = Math.hypot(dx, dz), m = 1.2 + p.radius;
    if (d < m && Math.abs(p.pos.y - this.pos.y) < 2) { const k = d > 1e-4 ? (m - d) / d : 0; p.pos.x += dx * k; p.pos.z += dz * k; this.w.level.resolve(p.pos, p.radius); }
  }
  crash() { // ran into the ring and stopped dead: it is dazed
    const w = this.w, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tip = this.rig.headPos;
    w.shake(0.9); w.audio.slam(3); w.hitstop(0.07);
    w.fx.sparks(tip, _b.set(-fx, 0.6, -fz), 24, 7, [1.4, 1.1, 0.7]);
    for (let i = 0; i < 30; i++) { const a = Math.random() * 6.283, r = Math.random() * 3; w.fx.alpha.spawn({ x: tip.x + Math.cos(a) * r * 0.4, y: this.pos.y + Math.random() * 2, z: tip.z + Math.sin(a) * r * 0.4, vx: -fx * 2 + Math.cos(a), vy: 0.8 + Math.random(), vz: -fz * 2 + Math.sin(a), life: 1.4, s0: 0.5, s1: 2.6, r: 0.16, g: 0.13, b: 0.1, a: 0.25, drag: 1.5 }); }
    this.release(); this.airborne = false; this.knock.set(-fx * 3, 0, -fz * 3);
    this.stunned = true; this.stunDur = 2.4; this.poise = this.def.poise; this.setState('stun', 0.08); w.audio.guardBreak(); w.onBossStun();
  }
  _javelin(attackId) {
    const w = this.w, p = w.player, from = _a.copy(this.rig.rider.handR); from.y += 0.1;
    const tof = from.distanceTo(p.pos) / 28;
    _b.copy(p.pos); _b.y += 1.0; _b.x += p.vel.x * tof * 0.6; _b.z += p.vel.z * tof * 0.6; _b.sub(from).normalize();
    w.proj.arrow(from, _b, 28, 36, this, attackId);
    const pr = w.proj.list[w.proj.list.length - 1]; pr.mesh.geometry = javGeo(); pr.mesh.material = this.rig.rider.M.dark; pr.life = 2.6;
    w.audio.whoosh(1.6, true);
  }
  _aoe(o) {
    if (o.at !== 'front') return super._aoe(o);
    const w = this.w, p = w.player, x = this.pos.x + Math.sin(this.yaw) * o.off, z = this.pos.z + Math.cos(this.yaw) * o.off, y = w.level.height(x, z);
    _h.set(x, y, z); w.fx.ring(_h, o.r, 60, 0.17); w.fx.sparks(_a.set(x, y + 0.2, z), _b.set(0, 1, 0), 20, 6, [1.6, 1.0, 0.5]);
    w.audio.slam(o.r); w.shake(clamp(1.0 - Math.hypot(p.pos.x - x, p.pos.z - z) * 0.04, 0.3, 1.0));
    const dd = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (dd < o.r + p.radius * 0.5 && Math.abs(p.pos.y - y) < 1.8) {
      _d.set(p.pos.x - x, 0, p.pos.z - z); if (_d.lengthSq() < 1e-4) _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _d.normalize();
      const res = p.takeHit({ dmg: o.dmg, stam: o.stam, dir: _d, kb: o.kb, heavy: !!o.heavyHit, from: this });
      if (res === 'hit' || res === 'dead') w.onPlayerHit(this, this.cur);
    }
  }
  aura(dt) { // in the second half the caparison has caught from a brazier: fire along its back
    const w = this.w, rig = this.rig, hot = this.phase > 1 && !this.dead;
    if (hot) {
      for (let i = 0; i < 2; i++) { _a.lerpVectors(rig.rump, rig.hump, Math.random() * 1.2); _a.x += (Math.random() - 0.5) * 1.4; w.fx.fire(_a, 0.6, dt, 40); }
      this.bladeLight ??= w.fx.addLight({ pos: new V3(), color: 0xff5a1a, intensity: 36, dist: 22, on: true, prio: 3 });
      this.bladeLight.on = true; this.bladeLight.pos.copy(rig.hump).y += 0.8;
    } else if (this.bladeLight) this.bladeLight.on = false;
    if (this.awake && !this.dead && this.active && Math.random() < dt * 2) w.fx.dust({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, 2, 1.4, 0.15);
  }
  barFrac() { return this.hp / this.def.hp; }
}
let _jg = null;
function javGeo() {
  if (_jg) return _jg;
  const s = new THREE.CylinderGeometry(0.018, 0.02, 1.9, 5); s.rotateX(Math.PI / 2);
  const h = new THREE.ConeGeometry(0.045, 0.3, 4); h.rotateX(Math.PI / 2); h.translate(0, 0, 1.1);
  const a = s.toNonIndexed(), b = h.toNonIndexed(), n = a.attributes.position.count + b.attributes.position.count, pos = new Float32Array(n * 3);
  pos.set(a.attributes.position.array, 0); pos.set(b.attributes.position.array, a.attributes.position.count * 3);
  _jg = new THREE.BufferGeometry(); _jg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); _jg.computeVertexNormals();
  return _jg;
}
BOSSES.camara = Camara;
