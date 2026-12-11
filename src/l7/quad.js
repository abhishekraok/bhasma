// Four-legged bodies for level 7: a copy of src/boar.js made general. One rig class with three looks (buffalo, lion,
// elephant), the pose of each worked out every frame from what it is doing, and what its blows touch.
import * as THREE from 'three';
import { Enemy, Boss } from '../enemies.js';
import { mergeJointMeshes } from '../rig.js';
import { finishHide, elephantEar } from '../beast-hide.js';
import { sweep, legSkin } from '../organic.js';
import { DEG, clamp, lerp, sat, smooth, damp, angDiff, turnToward, yawOf, segSegDist, visualRandom } from '../util.js';

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _d = new V3(), _up = new V3(0, 1, 0), _q = new THREE.Quaternion();
const rand = (a, b) => a + Math.random() * (b - a);

export const QLOOKS = {
  kona: { look: 'buffalo', scale: 1.75, hide: 0x595655, hide2: 0x373638, horn: 0x574e40, hornTip: 0xaaa18e, eye: 0xff8a2a },
  buffalo: { look: 'buffalo', scale: 2.35, hide: 0x494854, hide2: 0x343139, horn: 0x5a5043, hornTip: 0xc2ac83, eye: 0xffb050, boss: true },
  lion: { look: 'lion', scale: 2.45, hide: 0xab8055, hide2: 0x816142, mane: 0x553c2b, eye: 0xffc84a, boss: true },
  elephant: { look: 'elephant', scale: 2.0, hide: 0x776d65, hide2: 0x5c514e, tusk: 0xd8cfbb, eye: 0xffa040, boss: true },
};

// A pose. Angles in degrees, lengths in metres at scale 1.
//   y, z: body drop and shift; pitch: about the hind feet, + rears the front up; tip: about the front feet, + lifts the
//   hind end; roll; hp/hy/hr: head down, left, tilt; fl fr bl br: each leg's swing forward; ..b: its fold;
//   tr: the trunk curled forward and up, tw: swung to the left; ear: ears out
export const QREST = { y: 0, z: 0, pitch: 0, tip: 0, roll: 0, hp: 8, hy: 0, hr: 0, jaw: 0, fl: 0, fr: 0, bl: 0, br: 0, flb: 0, frb: 0, blb: 0, brb: 0, flSide: 0, frSide: 0, tail: 0, tr: 20, tw: 0, ear: 0 };
const KEYS = Object.keys(QREST);

export class QuadRig {
  constructor(name) {
    const K = this.K = QLOOKS[name], S = this.scale = K.scale; this.kind = name; this.look = K.look;
    const soft = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.84, metalness: 0 }, o));
    const M = this.M = {
      hide: soft(K.hide), hide2: soft(K.hide2), dark: soft(0x121012, { roughness: 0.7 }), horn: soft(K.horn ?? 0x2a241e, { roughness: 0.5 }), tip: soft(K.hornTip ?? 0x9a8a70, { roughness: 0.45 }),
      bone: soft(K.tusk ?? 0xd8cfbb, { roughness: 0.4 }), mane: soft(K.mane ?? 0x1a1210, { roughness: 1 }), gold: soft(0xd9a441, { metalness: 0.85, roughness: 0.35 }), ash: soft(0xc4bdb0, { roughness: 1 }),
    };
    this.mats = Object.values(M);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: K.eye }); this.eyeColor = new THREE.Color(K.eye);
    const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = this.root = new THREE.Group(), piv = this.piv = G(root), body = this.body = G(piv);
    const ballG = new THREE.SphereGeometry(1, K.boss ? 24 : 18, K.boss ? 16 : 12), detail = new THREE.SphereGeometry(1, 12, 8);
    const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    const sph = (parent, mat, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => add(parent, Math.max(sx, sy, sz) < 0.105 ? detail : ballG, mat, x, y, z, rx, ry, rz, sx, sy, sz);
    // a tapered rod from a to b (points in the parent's space)
    const rod = (parent, mat, a, b, r0, r1, seg = 12) => {
      const d = _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); d.normalize();
      const m = add(parent, new THREE.CylinderGeometry(r1, r0, len, seg), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.quaternion.copy(_q.setFromUnitVectors(_up, d)); return m;
    };
    // one skin through a row of ovals (see organic.js), and a round tube tapering through a row of points
    const skin = (parent, mat, stations, o) => add(parent, sweep(stations, o), mat, 0, 0, 0);
    const chain = (parent, mat, pts, r0, r1, seg = 12, cap = 0.5) => skin(parent, mat, pts.map((q, i) => [...q, lerp(r0, r1, i / (pts.length - 1))]), { around: seg, along: 4, cap });
    const look = this.look;
    let head, jaw, tail, tipLocal = [0, -0.05, 0.6], baseLocal = [0, -0.05, 0.3];

    // ---------------- the bodies ----------------
    if (look === 'buffalo') {
      this.hipH = 0.55; this.zF = 0.36; this.zR = -0.44; this.halfW = 0.3; this.height = 1.28 * S;
      // rump, haunch, barrel, deep chest and neck in one skin
      skin(body, M.hide, [[0, 0.9, -0.76, 0.1, 0.12], [0, 0.89, -0.6, 0.235, 0.27], [0, 0.87, -0.4, 0.28, 0.315], [0, 0.85, -0.12, 0.295, 0.335], [0, 0.86, 0.14, 0.305, 0.355], [0, 0.93, 0.36, 0.3, 0.385], [0, 0.95, 0.54, 0.235, 0.3], [0, 0.95, 0.7, 0.165, 0.2], [0, 0.94, 0.8, 0.14, 0.165]], { around: 24 });
      sph(body, M.hide, 0.19, 0.15, 0.26, 0, 1.15, 0.28);                   // the hump over the withers
      sph(body, M.hide2, 0.25, 0.18, 0.52, 0, 0.68, 0.0);                   // belly
      skin(body, M.hide2, [[0, 0.66, 0.39, 0.08, 0.07], [0, 0.68, 0.52, 0.065, 0.17],
        [0, 0.72, 0.64, 0.042, 0.14], [0, 0.83, 0.78, 0.033, 0.08]], { around: 14 }); // loose throat skin
      head = G(body, 0, 0.94, 0.7);
      const skull = sph(head, M.hide, 0.16, 0.16, 0.2, 0, 0.02, 0.1);                     // skull
      const face = skin(head, M.hide, [[0, 0.0, 0.1, 0.156, 0.158], [0, -0.05, 0.24, 0.138, 0.131], [0, -0.12, 0.38, 0.107, 0.094], [0, -0.17, 0.48, 0.095, 0.075]], { around: 16 }); // the long face, carried low
      sph(head, M.horn, 0.122, 0.071, 0.07, 0, -0.17, 0.48);                  // muzzle
      for (const sx of [-1, 1]) {
        skin(head, M.hide2, [[sx * 0.10, 0.035, 0.09, 0.042], [sx * 0.20, 0.011, 0.086, 0.055, 0.031],
          [sx * 0.32, -0.049, 0.039, 0.016, 0.011]], { around: 12, along: 4 });
        sph(head, M.dark, 0.022, 0.02, 0.014, sx * 0.062, -0.156, 0.538, 0, sx * 0.4);
        sph(head, M.hide2, 0.05, 0.017, 0.06, sx * 0.12, 0.041, 0.224, 0, sx * 0.2);
        sph(head, M.dark, 0.024, 0.024, 0.033, sx * 0.131, 0.022, 0.228);
        sph(head, this.eyeMat, 0.016, 0.013, 0.021, sx * 0.144, 0.023, 0.234);
        sph(head, M.dark, 0.005, 0.006, 0.013, sx * 0.157, 0.023, 0.237);
        // the horns: out sideways, then back and up in a long crescent
        const hp = [[sx * 0.1, 0.1, 0.08], [sx * 0.3, 0.13, 0.03], [sx * 0.5, 0.16, -0.08], [sx * 0.62, 0.2, -0.26], [sx * 0.6, 0.27, -0.44], [sx * 0.5, 0.34, -0.56]];
        const hornSkin = hp.map((p, i) => [...p, [0.103, 0.083, 0.059, 0.048, 0.035, 0.002][i]]);
        skin(head, M.horn, hornSkin.slice(0, 5), { around: 14, along: 6, cap: [0.35, 0] });
        skin(head, M.tip, hornSkin.slice(4), { around: 14, along: 5, cap: [0, 0.4] });
        // Thick, ridged horn bases fuse across the forehead.
        for (let i = 0; i < 5; i++) {
          const t = i * 0.18 + 0.08, p = hp[0].map((v, j) => lerp(v, hp[1][j], t));
          const radius = lerp(0.103, 0.083, t);
          const band = add(head, new THREE.TorusGeometry(radius, 0.006, 5, 16), K.boss && i === 4 ? M.gold : M.horn, ...p);
          band.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(sx * 0.2, 0.03, -0.05).normalize());
        }
      }
      sph(head, M.horn, 0.148, 0.067, 0.12, 0, 0.135, 0.075);
      if (K.boss) {
        // Three forehead daubs, a pierced septum and the red neck cord with its
        // copper bell mark the king's mount even when seen from behind the horns.
        this.browSeal = soft(0xa43822, { roughness: 0.84 });
        this.mats.push(this.browSeal);
        // Place the paint directly on the curved forehead where the nose skin
        // meets the skull; thin strips placed in a plane disappear inside it.
        head.updateWorldMatrix(true, true);
        const ray = new THREE.Raycaster(), down = new V3(0, -1, 0);
        const browPoint = (x, z, r) => {
          ray.set(head.localToWorld(new V3(x, 0.35, z)), down);
          const hit = ray.intersectObjects([skull, face], false)[0];
          const p = head.worldToLocal(hit.point);
          return [p.x, p.y + 0.003, p.z, r];
        };
        for (let i = 0; i < 3; i++) {
          const z = 0.229 + i * 0.036;
          skin(head, M.ash, [-0.085, -0.045, 0, 0.045, 0.085].map(x =>
            browPoint(x, z + 0.008 * (1 - (x / 0.085) ** 2), Math.abs(x) > 0.08 ? 0.003 : 0.006)), { around: 8, along: 3 });
        }
        skin(head, this.browSeal, [browPoint(0, 0.238, 0.007), browPoint(0, 0.263, 0.013), browPoint(0, 0.302, 0.006)],
          { around: 8, along: 3 });
        add(head, new THREE.TorusGeometry(0.043, 0.008, 7, 20), M.gold, 0, -0.207, 0.527, -0.15);
        for (const sx of [-1, 1]) {
          skin(body, this.browSeal, [[0, 1.237, 0.55, 0.022], [sx * 0.18, 1.165, 0.574, 0.024],
            [sx * 0.223, 0.97, 0.59, 0.023], [sx * 0.194, 0.797, 0.574, 0.023],
            [sx * 0.091, 0.665, 0.541, 0.02], [0, 0.605, 0.524, 0.018]], { around: 10, along: 4 });
        }
        skin(body, M.gold, [[0, 0.602, 0.524, 0.016], [0, 0.583, 0.524, 0.031],
          [0, 0.529, 0.526, 0.047], [0, 0.514, 0.528, 0.048]], { around: 12, cap: [0.2, 0] });
        sph(body, M.horn, 0.013, 0.017, 0.013, 0, 0.508, 0.529);
      }
      jaw = G(head, 0, -0.18, 0.3); sph(jaw, M.hide2, 0.07, 0.04, 0.13, 0, -0.02, 0.08);
      tail = G(body, 0, 1.02, -0.7); rod(tail, M.hide2, [0, 0, 0], [0, -0.48, -0.06], 0.02, 0.012, 8); sph(tail, M.dark, 0.035, 0.08, 0.035, 0, -0.52, -0.065);
      tipLocal = [0, -0.18, 0.55]; baseLocal = [0, 0.1, 0.1];
      this.hornL = G(head, 0.5, 0.34, -0.56); this.hornR = G(head, -0.5, 0.34, -0.56);
    } else if (look === 'lion') {
      this.hipH = 0.62; this.zF = 0.34; this.zR = -0.44; this.halfW = 0.22; this.height = 1.25 * S;
      // haunch, a lean tucked barrel, a deep chest and the neck in one skin
      skin(body, M.hide, [[0, 0.9, -0.68, 0.07, 0.08], [0, 0.89, -0.56, 0.17, 0.2], [0, 0.88, -0.4, 0.2, 0.235], [0, 0.87, -0.14, 0.185, 0.195], [0, 0.87, 0.12, 0.205, 0.245], [0, 0.89, 0.32, 0.22, 0.275], [0, 0.93, 0.5, 0.17, 0.21], [0, 0.98, 0.62, 0.13, 0.15]], { around: 24 });
      sph(body, M.hide2, 0.15, 0.1, 0.36, 0, 0.72, -0.04);                   // the tuck of the belly
      const ruff = soft(0x85603e, { roughness: 1 }), muzzle = soft(0xc8a478);
      this.mats.push(ruff, muzzle);
      skin(body, M.mane, [[0, 0.94, 0.29, 0.215, 0.24], [0, 0.96, 0.42, 0.285, 0.32],
        [0, 1.0, 0.58, 0.22, 0.23]], { around: 20 });
      for (let i = 0; i < 30; i++) {
        const a = Math.PI * 2 * (i + 0.22 * Math.sin(i * 23)) / 30, x = Math.cos(a), y = Math.sin(a);
        const length = 0.12 + 0.09 * (0.5 + 0.5 * Math.sin(i * 13.2));
        skin(body, i % 3 ? M.mane : ruff, [[x * 0.18, 0.98 + y * 0.19, 0.55, 0.054],
          [x * 0.265, 0.97 + y * 0.28, 0.425, 0.046], [x * 0.239, 0.904 + y * 0.27, 0.35 - length, 0.004]],
          { around: 8, along: 3, cap: 0.2 });
      }
      head = G(body, 0, 1.0, 0.6);
      skin(head, M.hide, [[0, 0.015, -0.015, 0.164, 0.157], [0, 0.035, 0.09, 0.16, 0.147],
        [0, 0.014, 0.17, 0.113, 0.11], [0, -0.032, 0.259, 0.075, 0.069]], { around: 20 });
      for (const sx of [-1, 1]) {
        sph(head, M.hide2, 0.053, 0.062, 0.031, sx * 0.14, 0.153, -0.012);
        sph(head, M.mane, 0.036, 0.039, 0.013, sx * 0.143, 0.162, 0.012);
        sph(head, M.dark, 0.033, 0.023, 0.028, sx * 0.089, 0.057, 0.18, 0, sx * 0.32);
        sph(head, this.eyeMat, 0.022, 0.012, 0.014, sx * 0.091, 0.057, 0.202, 0, sx * 0.32);
        sph(head, M.dark, 0.006, 0.01, 0.006, sx * 0.092, 0.057, 0.214);
        sph(head, M.hide, 0.046, 0.019, 0.046, sx * 0.091, 0.077, 0.171, 0, 0, sx * 0.13);
        sph(head, muzzle, 0.054, 0.047, 0.071, sx * 0.046, -0.058, 0.254);
        for (let i = 0; i < 4; i++) sph(head, M.mane, 0.006, 0.005, 0.006,
          sx * (0.04 + 0.013 * i), -0.061 + 0.009 * (i % 2), 0.326 - 0.004 * i);
      }
      sph(head, M.dark, 0.05, 0.029, 0.024, 0, -0.026, 0.31);
      // The forehead and ears break through a mantle of tapered locks, short at the
      // temples and long under the jaw. The light tips catch the arena's rim light.
      for (let i = 0; i < 24; i++) {
        const a = (i + 0.24 * Math.sin(i * 17)) * Math.PI * 2 / 24, x = Math.cos(a), y = Math.sin(a);
        skin(head, i % 5 && y > -0.7 ? ruff : M.mane, [[x * 0.116, 0.008 + y * 0.12, 0.056, 0.047],
          [x * 0.184, y * 0.174, 0.001, 0.044], [x * 0.211, -0.052 + y * (0.197 + (i % 5) * 0.008), -0.067 - (i % 3) * 0.023, 0.003]],
          { around: 8, along: 3, cap: 0.2 });
      }
      jaw = G(head, 0, -0.09, 0.1); sph(jaw, M.hide2, 0.075, 0.035, 0.12, 0, -0.02, 0.08);
      for (const sx of [-1, 1]) { add(head, new THREE.ConeGeometry(0.012, 0.05, 4), M.bone, sx * 0.035, -0.1, 0.27, Math.PI); add(jaw, new THREE.ConeGeometry(0.011, 0.045, 4), M.bone, sx * 0.035, 0.01, 0.17); }
      tail = G(body, 0, 0.98, -0.62); chain(tail, M.hide, [[0, 0, 0], [0, -0.2, -0.16], [0, -0.42, -0.24], [0, -0.58, -0.22]], 0.025, 0.014, 8); sph(tail, M.mane, 0.04, 0.07, 0.04, 0, -0.62, -0.21);
      tipLocal = [0, -0.06, 0.32]; baseLocal = [0, 0.0, 0.05];
    } else { // elephant
      this.hipH = 0.72; this.zF = 0.4; this.zR = -0.48; this.halfW = 0.36; this.height = 1.9 * S;
      // the sloping back, the barrel, the high front and the neck in one skin
      skin(body, M.hide, [[0, 1.2, -0.86, 0.12, 0.14], [0, 1.18, -0.7, 0.3, 0.34], [0, 1.18, -0.46, 0.385, 0.43], [0, 1.2, -0.15, 0.425, 0.47], [0, 1.24, 0.12, 0.435, 0.49], [0, 1.3, 0.36, 0.41, 0.5], [0, 1.36, 0.56, 0.33, 0.4], [0, 1.44, 0.68, 0.26, 0.3]], { around: 26 });
      sph(body, M.hide2, 0.36, 0.3, 0.6, 0, 1.0, 0.0);                       // belly
      head = G(body, 0, 1.46, 0.6);
      sph(head, M.hide, 0.3, 0.33, 0.3, 0, 0.06, 0.08);                      // the dome
      for (const sx of [-1, 1]) sph(head, M.hide, 0.14, 0.15, 0.14, sx * 0.11, 0.24, 0.16); // the two bosses of the brow
      sph(head, M.hide2, 0.2, 0.22, 0.14, 0, -0.14, 0.24);                   // the root of the trunk
      this.ears = [];
      for (const sx of [-1, 1]) {
        const ear = G(head, sx * 0.24, 0.06, 0.0); ear.rotation.y = -sx * 0.35; this.ears.push(ear);
        M.hide2.side = THREE.DoubleSide;
        add(ear, elephantEar(sx, 1), M.hide2, 0, 0, 0);
        sph(head, M.hide2, 0.047, 0.029, 0.067, sx * 0.235, 0.095, 0.209);
        add(head, new THREE.SphereGeometry(K.boss ? 0.026 : 0.02, 8, 6), this.eyeMat, sx * 0.24, 0.06, 0.22);
        // tusks: down and forward, then up, capped in gold
        const tp = [[sx * 0.12, -0.18, 0.28], [sx * 0.16, -0.38, 0.42], [sx * 0.16, -0.48, 0.66], [sx * 0.13, -0.42, 0.88]];
        chain(head, M.bone, tp, 0.05, 0.014, 14, [0.3, 1.4]); add(head, new THREE.CylinderGeometry(0.056, 0.056, 0.05, 16), M.gold, sx * 0.135, -0.24, 0.32, 0.6, 0, 0);
      }
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
        const y = 0.33 - j * 0.034, z = 0.259 + j * 0.015;
        skin(head, M.ash, [[s * 0.012, y - 0.012, z - 0.012, 0.004], [s * 0.087, y + 0.004, z + 0.028, 0.008],
          [s * 0.155, y + 0.015, z + 0.017, 0.004]], { around: 8, along: 3 });
      }
      // the trunk: seven links, each bending a little more
      this.trunk = []; let tp = G(head, 0, -0.2, 0.33); const n = 7;
      for (let i = 0; i < n; i++) {
        const L = 0.15 - i * 0.008, r0 = 0.105 - i * 0.011, r1 = 0.105 - (i + 1) * 0.011;
        skin(tp, M.hide, [[0, 0.02, 0, r0], [0, -L * 0.27, 0.002, r0 * 0.93], [0, -L * 0.41, 0.002, r0 * 0.99],
          [0, -L * 0.66, 0, r1], [0, -L * 0.79, 0, r1 * 1.04], [0, -L, 0, r1]], { around: 16, along: 2, cap: 0.3 }); // overlapping, rounded ends: a bend opens no gap
        this.trunk.push(tp); if (i < n - 1) tp = G(tp, 0, -L, 0);
        else this.trunkTip = G(tp, 0, -L, 0);
      }
      jaw = G(head, 0, -0.26, 0.2); sph(jaw, M.hide2, 0.1, 0.06, 0.1, 0, -0.02, 0.0);
      tail = G(body, 0, 1.4, -0.78); rod(tail, M.hide2, [0, 0, 0], [0, -0.6, -0.08], 0.03, 0.015, 8); sph(tail, M.dark, 0.03, 0.07, 0.03, 0, -0.64, -0.085);
      baseLocal = [0, 0.1, 0.2];
    }
    this.head = head; head.rotation.order = 'YXZ'; this.jaw = jaw; this.tail = tail;

    // ---------------- legs ----------------
    const L = {
      buffalo: { a: 0.29, b: 0.22, r: [0.1, 0.065, 0.05, 0.042], foot: 'hoof' },
      lion: { a: 0.32, b: 0.27, r: [0.085, 0.06, 0.045, 0.04], foot: 'paw' },
      elephant: { a: 0.38, b: 0.3, r: [0.16, 0.13, 0.13, 0.14], foot: 'pad' },
    }[look];
    const leg = (x, z, front) => {
      const up = G(body, x, this.hipH, z), lo = G(up, 0, -L.a, 0), foot = G(lo, 0, -L.b, 0);
      if (look !== 'elephant') {
        const side = Math.sign(x), feline = look === 'lion';
        skin(up, M.hide, [[side * 0.008, 0.325, front ? -0.044 : -0.017, 0.056, 0.102],
          [side * 0.031, 0.20, 0, feline ? 0.082 : 0.116, front ? 0.13 : 0.165],
          [side * 0.019, 0.04, front ? 0.008 : -0.022, feline ? 0.075 : 0.091, 0.115],
          [0, -0.107, -0.003, 0.04, 0.06]], { around: 14, along: 3 });
      }
      const sk = legSkin({ a: L.a, b: L.b, r: L.r, front, kind: look === 'elephant' ? 'column' : 'slim', around: K.boss ? 16 : 12 }); // a swelling thigh or forearm, a pinched cannon
      add(up, sk.up, M.hide, 0, 0, 0); add(lo, sk.lo, look === 'elephant' ? M.hide : M.hide2, 0, 0, 0);
      if (L.foot === 'hoof') for (const side of [-1, 1]) skin(lo, M.dark, [[side * 0.018, -L.b + 0.023, 0.01, 0.034, 0.048],
        [side * 0.026, -L.b - 0.027, 0.025, 0.025, 0.068]], { around: 12, along: 2, cap: [0.3, 0] });
      else if (L.foot === 'paw') { sph(lo, M.hide2, 0.055, 0.035, 0.075, 0, -L.b + 0.005, 0.03); for (let i = -1; i <= 1; i++) sph(lo, M.hide2, 0.022, 0.022, 0.035, i * 0.031, -L.b - 0.003, 0.082 - i * i * 0.008); if (front) for (let i = -1; i <= 1; i++) add(lo, new THREE.ConeGeometry(0.008, 0.035, 4), M.bone, i * 0.022, -L.b - 0.01, 0.1, Math.PI / 2 + 0.4); }
      else { add(lo, new THREE.CylinderGeometry(0.15, 0.16, 0.06, 18), M.hide2, 0, -L.b + 0.01, 0); for (let i = -1; i <= 1; i++) sph(lo, M.ash, 0.03, 0.02, 0.02, i * 0.06, -L.b + 0.02, 0.14); }
      return { up, lo, foot };
    };
    const hw = look === 'elephant' ? 0.24 : look === 'lion' ? 0.13 : 0.17;
    this.legs = { fl: leg(hw, this.zF, true), fr: leg(-hw, this.zF, true), bl: leg(hw - 0.01, this.zR, false), br: leg(-hw + 0.01, this.zR, false) };

    // points the game reads back each frame
    this.rTip = this.trunkTip || G(head, ...tipLocal); this.rBase = G(head, ...baseLocal);
    this.rHead = G(head, 0, 0.1, 0.12); this.rChest = G(body, 0, this.hipH + 0.3, 0.2); this.rHump = G(body, 0, this.hipH + 0.6, 0.25); this.rRump = G(body, 0, this.hipH + 0.4, -0.45);
    this.rPawL = this.legs.fl.foot; this.rPawR = this.legs.fr.foot;
    this.wBase = new V3(); this.wTip = new V3(); this.tuskL = new V3(); this.tuskR = new V3(); this.handL = new V3(); this.lTip = new V3();
    this.headPos = new V3(); this.chestPos = new V3(); this.hump = new V3(); this.rump = new V3(); this.pawL = new V3(); this.pawR = new V3();
    this.P = Object.assign({}, QREST); this.flash = 0; this._flashOn = false;
    root.scale.setScalar(S);
    mergeJointMeshes(root);
    visualRandom(() => finishHide(root, [M.hide, M.hide2, M.mane], look, 0.52));
  }
  setEyeGlow(k) { this.eyeMat.color.copy(this.eyeColor).multiplyScalar(k); }

  apply() {
    const P = this.P, D = DEG, tip = Math.max(0, P.tip), b = tip > 0 ? tip * D : -P.pitch * D;
    const pz = tip > 0 ? this.zF : this.zR, rollR = P.roll * D;
    this.piv.position.set(0, P.y + this.hipH * (1 - Math.cos(b)) + Math.abs(Math.sin(rollR)) * this.halfW, pz + P.z);
    this.piv.rotation.set(b, 0, rollR);
    this.body.position.z = -pz;
    this.head.rotation.set(P.hp * D, P.hy * D, P.hr * D);
    this.jaw.rotation.x = P.jaw * D; this.tail.rotation.x = -P.tail * D;
    if (this.trunk) { const n = this.trunk.length; for (let i = 0; i < n; i++) { const w = (i + 1) / n; this.trunk[i].rotation.set(-(P.tr / n) * D * (0.6 + w * 0.8), 0, (P.tw / n) * D); } }
    if (this.ears) for (let i = 0; i < 2; i++) this.ears[i].rotation.y = (i ? -1 : 1) * (0.35 + P.ear * D);
    const L = this.legs, cF = tip > 0 ? -b : 0, cR = tip > 0 ? 0 : -b;
    L.fl.up.rotation.set(cF - P.fl * D, 0, P.flSide * D); L.fl.lo.rotation.x = P.flb * D;
    L.fr.up.rotation.set(cF - P.fr * D, 0, P.frSide * D); L.fr.lo.rotation.x = P.frb * D;
    L.bl.up.rotation.x = cR - P.bl * D; L.bl.lo.rotation.x = P.blb * D;
    L.br.up.rotation.x = cR - P.br * D; L.br.lo.rotation.x = P.brb * D;
    this.root.updateMatrixWorld(true);
    this.rBase.getWorldPosition(this.wBase); this.rTip.getWorldPosition(this.wTip);
    if (this.hornL) { this.hornL.getWorldPosition(this.tuskL); this.hornR.getWorldPosition(this.tuskR); } else { this.tuskL.copy(this.wBase); this.tuskR.copy(this.wTip); }
    this.rHead.getWorldPosition(this.headPos); this.rChest.getWorldPosition(this.chestPos); this.rHump.getWorldPosition(this.hump); this.rRump.getWorldPosition(this.rump);
    this.rPawL.getWorldPosition(this.pawL); this.rPawR.getWorldPosition(this.pawR);
    this.handL.copy(this.pawL); this.lTip.copy(this.pawL);
  }
  updateFlash(dt) {
    if (this.flash > 0 || this._flashOn) {
      const f = this.flash = Math.max(0, this.flash - dt * 7);
      for (const m of this.mats) if (m.emissive) m.emissive.setRGB(f * 1.6, f * 1.1, f * 0.7);
      this._flashOn = f > 0;
    }
  }
}

// ---------------- what a body does ----------------
const setRest = (T) => { for (const k of KEYS) T[k] = QREST[k]; };
function gait(T, ph, amp, gallop) {
  const leg = (k, a) => { T[k] = Math.sin(a) * amp; T[k + 'b'] = Math.max(0, Math.cos(a)) * amp * 1.5 + (gallop ? 8 : 0); };
  if (gallop) { leg('fl', ph); leg('fr', ph - 0.55); leg('bl', ph + 2.6); leg('br', ph + 2.05); T.pitch = Math.sin(ph + 0.9) * 5; T.y += Math.abs(Math.sin(ph)) * 0.035; }
  else { leg('fl', ph); leg('br', ph + 0.25); leg('fr', ph + Math.PI); leg('bl', ph + Math.PI + 0.25); T.y += Math.abs(Math.sin(ph)) * 0.012; }
}
// windows: k rises 0→1 over [a, b]
const up = (t, a, b) => smooth(sat((t - a) / Math.max(1e-3, b - a)));
const POSE = {
  // a run: head down and pawing, then the gallop, then braced and sliding
  charge(e, T, A, t) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t < c0) { const u = up(t, 0, c0 * 0.55); T.hp = lerp(8, 34, u); T.z = -0.11 * u; T.y = -0.05 * u; T.tail = 60; T.jaw = 5; T.fr = (22 * Math.sin(t * 13) + 4) * u; T.frb = 34 * Math.max(0, Math.cos(t * 13)) * u; T.bl = T.br = 6 * u; T.blb = T.brb = 12 * u; }
    else if (t < c1) { gait(T, e.ph, 44, true); T.hp = 26; T.z = 0.06; T.tail = 70; T.jaw = 8; }
    else {
      const k = 1 - up(t, c1, c1 + Math.min(0.7, A.dur - c1)); T.fl = T.fr = 30 * k; T.bl = T.br = 22 * k; T.blb = T.brb = 46 * k; T.pitch = -5 * k; T.y = -0.04 * k; T.hp = lerp(8, 22, k); T.hy = Math.sin(t * 17) * 9 * k;
      if (A.blow) { const b = up(t, c1 + 0.3, c1 + 0.7) * (1 - up(t, A.dur - 0.4, A.dur)); T.hp += 26 * b; T.y -= (0.03 + 0.025 * Math.sin(t * 9)) * b; T.jaw = 14 * b; T.tail = 40 * Math.sin(t * 5) * b; T.flb += 10 * b; T.frb += 10 * b; } // head down, flanks heaving
    }
  },
  // Horns: dip to one side, rip up and across; a second window comes back the other way.
  hook(e, T, A, t) {
    const s = e.side; let i = 0; while (i < A.act.length - 1 && t > A.act[i][1]) i++;
    const a = A.act[i], t0 = i ? A.act[i - 1][1] : 0, si = s * (i % 2 ? -1 : 1);
    if (t < a[0]) { const u = up(t, t0, a[0]); T.hp = lerp(i ? -30 : 8, 36, u); T.hy = -si * lerp(i ? 40 : 0, 40, u); T.hr = -si * 12 * u; T.z = lerp(i ? 0.08 : 0, -0.07, u); T.y = -0.04 * u; T.blb = T.brb = 16 * u; T.jaw = 4; }
    else if (t <= a[1]) { const v = (t - a[0]) / (a[1] - a[0]); T.hp = lerp(36, -40, v); T.hy = si * lerp(-40, 46, v); T.hr = si * 22 * Math.sin(v * Math.PI); T.z = 0.1; T.pitch = 7 * Math.sin(v * Math.PI); T.jaw = 16; }
    else { const u = up(t, a[1], a[1] + 0.45); T.hp = lerp(-40, 8, u); T.hy = si * 46 * (1 - u); T.z = 0.1 * (1 - u); T.jaw = 16 * (1 - u); }
  },
  // Both hind hooves thrown back together: the weight goes onto the forelegs, the hind end comes up, and the legs shoot out.
  kick(e, T, A, t) {
    const a = A.act[0], out = a[0] - 0.12; // the legs are out by the time the blow is live (a[0]), and stay out while it is
    if (t < out) { const u = up(t, 0, out); T.hp = 8 + 24 * u; T.tip = 9 * u; T.bl = T.br = 30 * u; T.blb = T.brb = 64 * u; T.z = 0.06 * u; T.tail = 30 + 40 * u; }
    else if (t <= a[1]) { const v = sat((t - out) / (a[0] - out)); T.hp = 32; T.tip = 9 + 14 * v; T.bl = T.br = lerp(30, -66, v); T.blb = T.brb = lerp(64, 4, v); T.z = 0.06; T.tail = 70; }
    else { const u = up(t, a[1], a[1] + 0.45); T.hp = lerp(32, 8, u); T.tip = 23 * (1 - u); T.bl = T.br = -66 * (1 - u); T.blb = T.brb = 4 * (1 - u); T.z = 0.06 * (1 - u); T.tail = 70 - 40 * u; }
  },
  // A lion opens one shoulder wide of the mane before bringing the extended paw across its face.
  swipe(e, T, A, t) {
    for (let i = 0; i < A.act.length; i++) {
      const [hit, end] = A.act[i], start = i ? A.act[i - 1][1] : 0;
      const lift = up(t, start, hit - 0.14) * (1 - up(t, end, end + 0.24));
      const swing = up(t, hit - 0.08, end);
      const side = i % 2 ? -e.side : e.side, paw = side > 0 ? 'fl' : 'fr';
      T[paw] = lift * (69 + 22 * Math.sin(swing * Math.PI));
      T[paw + 'b'] = lift * lerp(34, 4, swing);
      T[paw + 'Side'] = lift * side * lerp(68, -35, swing);
      T.roll += lift * side * lerp(5, -4, swing);
      T.pitch += lift * 5;
      T.hy += lift * side * lerp(15, -20, swing);
      T.z += lift * lerp(-0.055, 0.1, swing);
      T.jaw += lift * 19;
    }
  },
  // up on the hind legs, then the whole weight comes down
  rear(e, T, A, t, big) {
    const tA = A.aoe.t, u = up(t, 0, tA - 0.36), dn = sat((t - (tA - 0.2)) / 0.2), settle = 1 - up(t, tA, tA + 0.6), k = u * (1 - dn * dn), land = dn * settle;
    const h = big ? 34 : 44;
    T.pitch = h * k - 7 * land; T.fl = 46 * k + 12 * land; T.fr = 38 * k + 12 * land; T.flb = 80 * k; T.frb = 95 * k; T.blb = T.brb = 18 * k;
    T.hp = lerp(8, -10, k) + 26 * land; T.jaw = 22 * k; T.tail = 50; T.z = 0.05 * k; T.y = -0.03 * k; T.tr = lerp(20, 120, k) - 30 * land; T.ear = 25 * k;
  },
  // the lion: low and coiled, then the leap, forelegs reaching; it lands on whatever it aimed at
  pounce(e, T, A, t) {
    const l0 = A.leap[0], l1 = A.leap[1];
    if (t < l0) { const u = up(t, 0, l0 * 0.8); T.y = -0.16 * u; T.pitch = -8 * u; T.hp = lerp(8, 18, u); T.fl = T.fr = 18 * u; T.flb = T.frb = 40 * u; T.bl = T.br = 28 * u; T.blb = T.brb = 70 * u; T.tail = 40 + Math.sin(t * 9) * 25 * u; T.jaw = 10 * u; T.hy = Math.sin(t * 3) * 4; }
    else if (t < l1) { const v = (t - l0) / (l1 - l0); T.y = 0.5 * Math.sin(v * Math.PI); T.pitch = lerp(16, -12, v); T.fl = T.fr = lerp(30, 64, v); T.flb = T.frb = lerp(10, 30, v); T.bl = T.br = lerp(-50, -30, v); T.blb = T.brb = 10; T.hp = lerp(0, -16, v); T.jaw = 30; T.tail = 20; }
    else { // landed hard: crouched, then shaking out its mane before it can move again
      const k = 1 - up(t, l1, l1 + 0.55), sh = up(t, l1 + 0.4, l1 + 0.6) * (1 - up(t, A.dur - 0.45, A.dur - 0.15));
      T.y = -0.14 * k - 0.04 * sh; T.pitch = -10 * k; T.fl = T.fr = 30 * k; T.flb = T.frb = 50 * k; T.bl = T.br = 20 * k; T.blb = T.brb = 60 * k; T.hp = 20 * k + 8 + 18 * sh; T.jaw = 24 * k + 8 * sh;
      T.hy = Math.sin(t * 19) * 16 * sh; T.hr = Math.sin(t * 23) * 12 * sh; T.tail = 30 + 40 * sh * Math.sin(t * 6);
    }
  },
  // the elephant's trunk: lifted high and curled, then brought down like a club
  trunk(e, T, A, t) {
    const tA = A.aoe.t, u = up(t, 0.1, tA - 0.3), v = sat((t - (tA - 0.22)) / 0.22), o = 1 - up(t, tA + 0.1, tA + 0.8);
    T.tr = lerp(20, 210, u) * (1 - v) + (-25) * v * o + 20 * (1 - o); T.hp = lerp(8, -26, u) * (1 - v) + 28 * v * o; T.pitch = 6 * u * (1 - v); T.ear = 30 * u; T.jaw = 20 * u * (1 - v);
    T.z = 0.08 * v * o; T.fl = 8 * v * o; T.flb = 20 * v * o;
  },
  // the trunk swung low across the front, from one side to the other
  sweep(e, T, A, t) {
    const a = A.act[0], s = e.side, u = up(t, 0, a[0]), v = sat((t - a[0]) / (a[1] - a[0])), o = 1 - up(t, a[1], a[1] + 0.5);
    T.tr = lerp(20, 70, u); T.tw = s * (t < a[0] ? lerp(0, 75, u) : lerp(75, -80, smooth(v)) * (t > a[1] ? o : 1)); T.hy = T.tw * 0.25; T.hp = 14 * u; T.ear = 20 * u;
    if (t > a[1]) T.tr = lerp(20, 70, o);
  },
};
const ATTACK_POSE = { charge: 'charge', again: 'charge', horns: 'hook', hook: 'hook', gore: 'hook', kick: 'kick', claws: 'swipe', swipe: 'swipe', stamp: 'rear', rear: 'rear', trample: 'rear', pounce: 'pounce', trunk: 'trunk', sweep: 'sweep' };

export function quadAnimate(e, dt, speed) {
  const rig = e.rig, w = e.w, d = e.def, T = e.T, P = rig.P, S = rig.scale, time = w.time, t = e.t, pl = w.player, look = rig.look;
  e._dt = dt;
  if (e.fade === 0) for (const k of KEYS) e.F[k] = P[k]; // a state has just begun: ease into it from wherever the body is
  setRest(T);
  let lean = 0, look2 = 0, eye = 1;
  if (look === 'elephant') { T.tr = 20 + Math.sin(time * 1.1 + e.ph0) * 10; T.tw = Math.sin(time * 0.7 + e.ph0) * 8; T.ear = 6 + Math.sin(time * 1.6) * 6; }
  switch (e.state) {
    case 'idle': {
      const b = Math.sin(time * 1.2 + e.ph0);
      T.hp = (look === 'lion' ? 10 : 30) + b * 6; T.hy = Math.sin(time * 0.45 + e.ph0) * 12; T.jaw = 3 + b * 3; T.tail = Math.sin(time * 3 + e.ph0) * 20; eye = 0.7; break;
    }
    case 'alert': T.hp = -16; T.jaw = 6; T.tail = 55; T.y = -0.015; T.bl = T.br = -8; eye = 2; look2 = 1; break;
    case 'fight': case 'return': {
      e.speedN = damp(e.speedN, sat(speed / Math.max(d.speed, 0.1)), 9, dt);
      const stride = look === 'elephant' ? 0.9 : look === 'lion' ? 0.75 : 0.6;
      e.ph += (speed / ((stride + 0.75 * e.speedN) * S)) * Math.PI * 2 * dt;
      gait(T, e.ph, (look === 'elephant' ? 22 : 30) * sat(speed / (0.9 * S)), look === 'lion' && e.speedN > 0.7);
      const off = angDiff(e.yaw, yawOf(e.vel.x, e.vel.z));
      if (speed > 0.4 && Math.abs(off) < 2.1) lean = clamp(off, -0.95, 0.95) * sat(speed / 1.2) * (look === 'elephant' ? 0.4 : 1);
      look2 = e.state === 'fight' ? 1 : 0; T.hp = look === 'lion' ? 2 : 6; T.tail = 30 + (look === 'lion' ? Math.sin(time * 4) * 25 : 0); T.y += Math.sin(time * 2.4 + e.ph0) * 0.006;
      if (look === 'lion' && e.state === 'fight') { T.y -= 0.05; T.hp = 12; } // stalking, low
      break;
    }
    case 'attack': {
      const A = e.cur, fn = POSE[ATTACK_POSE[A.id]];
      if (fn) fn(e, T, A, t, A.big);
      const first = A.act.length ? A.act[0][0] : A.aoe ? A.aoe.t : A.leap ? A.leap[0] : A.charge ? A.charge[0] : 0; if (first && t < first) eye = 1 + 2.2 * sat(t / first);
      break;
    }
    case 'stagger': { const u = sat(t / 0.62), k = 1 - u; T.hp = 8 - 36 * k; T.hy = e.side * 26 * Math.sin(u * 5) * k; T.z = -0.1 * k; T.pitch = 6 * Math.sin(u * Math.PI); T.roll = e.side * 7 * Math.sin(u * Math.PI); T.jaw = 16 * k; break; }
    case 'stun': { // down on its knees, head swaying
      const dur = e.stunDur || 2.9, k = smooth(Math.min(sat(t / 0.3), sat((dur - t) / 0.55)));
      T.pitch = -15 * k; T.fl = 24 * k; T.fr = 18 * k; T.flb = 98 * k; T.frb = 92 * k; T.hp = 8 + 24 * k; T.hy = Math.sin(time * 2.3) * 16 * k; T.hr = Math.sin(time * 1.7) * 9 * k; T.jaw = 10 * k; T.tail = -10; T.tr = lerp(20, -10, k);
      eye = 0.45 + 0.3 * Math.sin(time * 9); break;
    }
    case 'roar': case 'change': {
      const t0 = e.state === 'change' ? 0.75 : 0, tt = t - t0, k = smooth(sat(tt / 0.6)) * (1 - smooth(sat((tt - 1.0) / 0.5))), sh = sat((tt - 0.5) / 0.2) * (1 - smooth(sat((tt - 1.1) / 0.3)));
      T.pitch = 16 * k; T.fl = 20 * k; T.fr = 28 * k; T.flb = 50 * k; T.frb = 64 * k; T.hp = 8 - 44 * k; T.jaw = 30 * k; T.hy = Math.sin(t * 27) * 7 * sh; T.hr = Math.sin(t * 19) * 6 * sh; T.tail = 70; T.z = -0.04 * k; T.tr = 20 + 140 * k; T.ear = 35 * k;
      eye = 1 + 2 * k; break;
    }
    case 'last': { // the buffalo goes down for the last time: forelegs first, then the head, and it does not rise
      const k = up(t, 0, 0.9), h = up(t, 0.6, 2.2);
      T.y = -0.18 * h; T.pitch = -15 * k; T.fl = 24 * k; T.fr = 20 * k; T.flb = 100 * k; T.frb = 96 * k; T.bl = T.br = 40 * h; T.blb = T.brb = 110 * h; T.hp = 8 + 34 * h; T.hy = -14 * h; T.jaw = 14 * k; T.tail = -12;
      eye = 1 - 0.8 * h; break;
    }
    case 'dead': {
      const slow = d.boss ? 1.9 : 1, u = sat(t / (0.5 * slow)), v = smooth(sat((t - 0.35 * slow) / (0.75 * slow)));
      T.pitch = -12 * Math.sin(u * Math.PI * 0.5) * (1 - v); T.fl = T.fr = 18 * u * (1 - v) + 12 * v; T.flb = T.frb = 70 * u * (1 - v) + 14 * v; T.bl = T.br = 10 * v; T.blb = T.brb = 16 * v;
      T.roll = e.side * 86 * v; T.hp = 8 + 16 * u; T.hy = -e.side * 10 * v; T.jaw = 14 * u; T.tail = -20; T.tr = -20; break;
    }
  }
  e.lean = damp(e.lean, lean, 7, dt);
  if (look2 && !pl.dead) T.hy += clamp(angDiff(e.yaw + e.lean, yawOf(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z)), -0.9, 0.9) / DEG;
  e.fade = Math.min(1, e.fade + dt / Math.max(0.001, e.fadeDur));
  if (e.fade < 1) { const k = smooth(e.fade); for (const key of KEYS) P[key] = e.F[key] + (T[key] - e.F[key]) * k; } else for (const key of KEYS) P[key] = T[key];
  rig.root.position.x = e.pos.x; rig.root.position.z = e.pos.z; if (!e.dead || e.t < 1.7) rig.root.position.y = e.pos.y + (e.liftY || 0);
  rig.root.rotation.y = e.yaw + e.lean;
  rig.apply(); rig.updateFlash(dt);
  if (e.trail) e.trail.update(dt);
  if (!e.dead) rig.setEyeGlow(eye);

  // dust: scraped up before a run, thrown behind during one
  if (e.state === 'attack' && e.cur.charge && dt > 0) {
    const A = e.cur, run = t >= A.charge[0] && t < A.charge[1], fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    if (Math.random() < dt * (run ? 50 : t < A.charge[0] ? 12 : 22)) {
      const back = run ? -0.5 * S : 0.4 * S, x = e.pos.x + fx * back + (Math.random() - 0.5) * 0.5 * S, z = e.pos.z + fz * back + (Math.random() - 0.5) * 0.5 * S;
      w.fx.alpha.spawn({ x, y: e.pos.y + 0.12, z, vx: -fx * (run ? 1.6 : 0.6) + (Math.random() - 0.5), vy: 0.5 + Math.random() * 0.8, vz: -fz * (run ? 1.6 : 0.6) + (Math.random() - 0.5), life: 0.9 + Math.random() * 0.5, s0: 0.25 * S, s1: 1.1 * S, r: 0.24, g: 0.2, b: 0.16, a: 0.2, drag: 1.2 });
    }
  }
}

// What a four-legged blow touches. Horns, claws and trunks reach a round patch in front, hind hooves one behind; a run hits whatever is in its lane.
export function quadHits(e, dist, dy) {
  const A = e.cur, t = e.t, w = e.w, p = w.player, d = e.def, dt = e._dt || 1 / 60;
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rx = p.pos.x - e.pos.x, rz = p.pos.z - e.pos.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
  if (A.charge) {
    const c0 = A.charge[0], c1 = A.charge[1];
    if (t < c0 && A.turn) e.yaw = turnToward(e.yaw, yawOf(rx, rz), A.turn * dt);
    if (t >= c0 && t < c1) {
      const moved = Math.hypot(e.pos.x - e._lx, e.pos.z - e._lz), want = A.charge[2] * e.ts * dt;
      e.ph += (moved / (1.45 * e.rig.scale)) * Math.PI * 2;
      if (along > 1.2 * e.radius && !p.dead) e.yaw = turnToward(e.yaw, yawOf(rx, rz), (A.steer || 0) * dt);
      if (t > c0 + 0.15 && want > 1e-5 && moved < want * 0.4) { e._lx = e.pos.x; e._lz = e.pos.z; e.crash(); return; }
      if (along < -(A.over || 3) || (p.dead && t > c0 + 0.5)) e.t = c1;
    }
  }
  e._lx = e.pos.x; e._lz = e.pos.z;
  for (let i = 0; i < A.act.length; i++) {
    const a = A.act[i]; if (t < a[0] || t > a[1] || e.hitDone[i] || Math.abs(dy) > 2.6) continue;
    let hit = false;
    if (A.body) {
      hit = along > -0.4 * e.radius && along < e.radius * A.body[0] + p.radius && Math.abs(side) < e.radius * A.body[1] + p.radius;
      if (!hit && e.rig.hornL) { // the lowered muzzle reaches ahead of the body during a charge
        _a.copy(p.pos); _a.y += 0.15;
        _b.copy(p.pos); _b.y += p.state === 'roll' ? 0.9 : p.height;
        hit = segSegDist(e.rig.wBase, e.rig.wTip, _a, _b) < p.radius + 0.11 * e.rig.scale;
      }
    }
    else if (A.cone) hit = (A.cone.off < 0 ? along < 0.3 : along > -0.3) && Math.hypot(rx - fx * A.cone.off, rz - fz * A.cone.off) < A.cone.r + p.radius; // off < 0: a patch behind it (a kick)
    if (!hit) continue;
    if (A.body) { const sg = side >= 0 ? 1 : -1; _d.set(fx * 0.6 + fz * sg * 0.8, 0, fz * 0.6 - fx * sg * 0.8); } else _d.set(rx, 0, rz);
    if (_d.lengthSq() < 1e-6) _d.set(fx, 0, fz); _d.normalize();
    const res = p.takeHit({ dmg: A.dmg * e.dmgK, stam: A.stam, dir: _d, kb: A.kb, heavy: !!A.heavyHit, unblockable: !!A.unblockable, from: e });
    if (res !== 'dodged') e.hitDone[i] = true;
    if (res === 'blocked' && d.bounce) { e.release(); e.setState('stagger', 0.05); e.cd = rand(0.6, 1.1); e.knock.addScaledVector(_d, -3); return; }
    if (res === 'hit' || res === 'dead') w.onPlayerHit(e, A);
  }
  if (!e.trail || !A.act.length || A.charge) return;
  if (A.paw) {
    const stroke = A.act.findIndex(([start, end]) => t >= start - 0.06 && t <= end + 0.025);
    if (stroke >= 0) {
      const side = stroke % 2 ? -e.side : e.side, paw = side > 0 ? e.rig.rPawL : e.rig.rPawR;
      paw.localToWorld(_a.set(0, 0.07, 0)); paw.localToWorld(_b.set(0, -0.01, 0.105));
    }
    e.trail.sample(_a, _b, stroke >= 0);
  } else if (t >= A.act[0][0] - 0.06 && t <= A.act[A.act.length - 1][1] + 0.08) {
    e.trail.push(e.rig.tuskL, e.rig.tuskR);
  }
}

// The overrides every four-legged body shares, on top of whichever class carries the AI.
export const Quad = (Base) => class extends Base {
  makeRig() { return visualRandom(() => new QuadRig(this.def.rig)); }
  reset() {
    this.T ||= Object.assign({}, QREST); this.F ||= Object.assign({}, QREST);
    this.side = Math.random() < 0.5 ? 1 : -1; this.lean = 0; this.ph0 = Math.random() * 6; this.stunDur = 0;
    super.reset();
    this.fade = 1; this._lx = this.pos.x; this._lz = this.pos.z;
    quadAnimate(this, 0, 0);
  }
  _idlePose() { return QREST; }
  startAttack(A, dist) { this.side = -this.side; super.startAttack(A, dist); }
  _animate(dt, speed) { quadAnimate(this, dt, speed); }
  _hits(dist, dy) { quadHits(this, dist, dy); }
  crash() { // ran into something that did not move
    const w = this.w, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tip = this.rig.wTip;
    w.shake(0.25); w.audio.slam(1.2);
    w.fx.sparks(tip, _b.set(-fx, 0.6, -fz), 10, 4, [1.4, 1.1, 0.7]);
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, r = Math.random(); w.fx.alpha.spawn({ x: tip.x + Math.cos(a) * r * 0.4, y: tip.y + Math.random(), z: tip.z + Math.sin(a) * r * 0.4, vx: -fx * 2 + Math.cos(a), vy: 0.8 + Math.random(), vz: -fz * 2 + Math.sin(a), life: 1.2, s0: 0.3, s1: 0.9, r: 0.24, g: 0.2, b: 0.16, a: 0.25, drag: 1.5 }); }
    this.release(); this.airborne = false; this.knock.set(-fx * 4, 0, -fz * 4);
    this.setState('stagger', 0.05); this.cd = rand(0.7, 1.2);
  }
};
export { KEYS as QKEYS };
