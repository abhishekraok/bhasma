// The people at the fires (STORY.md): a king who lost his kingdom, a merchant cast out by his family, and the sage who
// tells them the tale. One meeting a level. They sit by a fire once you have lit it, and each press of the interact
// button beside them (nearer them than the flames) brings the next line of their talk (note fb-0007). No cutscene: the
// line is shown the way a hint is, and spoken in their voice where it has been recorded (people-lines.js, tools/voices.py).
// A plug-in: index.html loads it beside main.js; it hangs itself on world.onTick and offers main.js's interact prompt
// a `world.talk` to ask. Nothing else depends on it.
import * as THREE from 'three';
import { roadLook } from './road-cast.js';
import { Rig, KINDS, newPose } from './rig.js';
import { visualRandom } from './util.js';
import { SCENES, lineKey, fnv } from './people-lines.js';
import CLIPS from './people-voices.js';

const WHO = {
  king: { name: 'Suratha, the king', look: 'suratha' },
  merchant: { name: 'Samadhi, the merchant', look: 'samadhi' },
  sage: { name: 'Medhas, the sage', look: 'medhas' },
};
KINDS.suratha = { look: roadLook('king'), dhoti: 0.79, scale: 1.03, limb: 1.0, torso: 1.06, shoulder: 1.05, arm: 1, leg: 0.98, hunch: 6, skin: 0x8c5b3b, cloth: 0x6a1622, cloth2: 0x2c1c16, gold: 0xcaa142, steel: 0x8a8d90, hair: 0x241d19, eye: null, weapon: 'khanda', shield: null, head: 'topknot' };
KINDS.samadhi = { look: roadLook('merchant'), dhoti: 0.78, scale: 0.98, limb: 0.94, torso: 1.14, shoulder: 0.98, arm: 1, leg: 0.95, hunch: 14, skin: 0x9a6b49, cloth: 0xb49a68, cloth2: 0x5c4a30, gold: 0x8a7a4a, steel: 0x6d5a4d, hair: 0x33291f, eye: null, weapon: 'rusty', shield: null, head: 'bald', belly: true };
KINDS.medhas = { look: roadLook('sage'), dhoti: 0.81, scale: 1.0, limb: 0.8, torso: 0.86, shoulder: 0.94, arm: 1.02, leg: 1, hunch: 10, skin: 0x7b5339, cloth: 0xd6cdbb, cloth2: 0x8c8474, gold: 0x6b5a3a, steel: 0x77706a, hair: 0x8f897f, eye: null, weapon: 'rusty', shield: null, head: 'band' };

// Seated poses (the rig's pose keys: hip height, spine and head pitch, feet, hands).
const SEAT = { hipY: -0.55, hipYaw: 0, spYaw: 0, hdYaw: 0, fLz: 0.3, fRz: 0.3, fLx: 0.33, fRx: -0.33, bAz: 0, bEl: -85 };
const POSE = {
  king: { spPitch: 6, hdPitch: 14, rAz: 42, rEl: -42, rR: 0.74, lAz: 34, lEl: -48, lR: 0.7 },       // upright out of habit
  merchant: { spPitch: 17, hdPitch: 26, rAz: 26, rEl: -52, rR: 0.66, lAz: 22, lEl: -54, lR: 0.64 },  // folded over his knees
  sage: { spPitch: 1, hdPitch: 6, rAz: 36, rEl: -38, rR: 0.78, lAz: 36, lEl: -38, lR: 0.78 },        // hands on his knees
};

const V3 = THREE.Vector3;
// At rest their hands, knees and seat stay fixed while the chest breathes and the head turns.
// Lay the loose end across the actual seated thighs. The free hem hangs in the gap between the knees.
function seatedCloth(rig) {
  const { hips, M, K } = rig;
  const joint = bone => hips.worldToLocal(bone.getWorldPosition(new V3()));
  const thighs = [rig.legR, rig.legL].map(leg => [joint(leg.th), joint(leg.sh)]);
  const [left, right] = thighs.map(([, knee]) => knee);
  // Support the drape on the moving rig's thigh profiles. Only the unsupported middle sags.
  function thighTop(x, z, [hip, knee]) {
    const dx = knee.x - hip.x, dz = knee.z - hip.z;
    const t = THREE.MathUtils.clamp(((x - hip.x) * dx + (z - hip.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const radius = (0.148 - t * 0.040) * K.limb;
    const lateralSq = (x - hip.x - t * dx) ** 2 + (z - hip.z - t * dz) ** 2;
    if (lateralSq >= radius * radius) return -Infinity;
    return hip.y + t * (knee.y - hip.y) + Math.sqrt(radius * radius - lateralSq);
  }
  const width = 24, rows = 12, pos = [], idx = [[], []];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= width; i++) {
      const u = 2 * i / width - 1, across = (u + 1) / 2, side = Math.abs(u);
      const end = left.clone().lerp(right, across);
      const fold = Math.cos(u * Math.PI * 4.5 - t) * (0.005 + 0.008 * t);
      const x = (1 - t) * u * 0.17 * K.torso + t * (end.x + u * 0.084);
      const z = (1 - t) * (0.116 - 0.12 * side ** 2) * K.torso + t * (end.z + 0.06 + 0.055 * (1 - side));
      const unsupported = (1 - t) * (0.073 - 0.026 * side) + t * (end.y - 0.085 * (1 - side) ** 2 - 0.025 * side);
      const y = Math.max(unsupported, thighTop(x, z, thighs[0]), thighTop(x, z, thighs[1])) + 0.010 + fold * 0.65;
      pos.push(x, y, z);
      if (i < width && j < rows) {
        const a = j * (width + 1) + i, b = a + width + 1;
        idx[j === rows - 2 ? 1 : 0].push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx[0].concat(idx[1]));
  geo.addGroup(0, idx[0].length, 0); geo.addGroup(idx[0].length, idx[1].length, 1);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, [M.cloth, M.cloth2]);
  mesh.castShadow = mesh.receiveShadow = true;
  hips.add(mesh);
}

class People {
  constructor(world) {
    this.w = world; this.scene = SCENES[world.LV.id]; this.list = []; this.said = 0; this.t = 0;
    const sh = this.scene && world.level.shrines[this.scene.fire];
    if (!sh) return;
    this.shrine = sh;
    const spots = this.spots(sh, this.scene.who.length);
    this.scene.who.forEach((who, i) => {
      const sp = spots[i]; if (!sp) return;
      const rig = new Rig(WHO[who].look); rig.weapon.visible = false;
      const pose = Object.assign(newPose(), SEAT, POSE[who]);
      rig.root.position.set(sp.x, world.level.height(sp.x, sp.z), sp.z); rig.root.rotation.y = Math.atan2(sh.pos.x - sp.x, sh.pos.z - sp.z);
      rig.root.scale.setScalar(rig.scale); rig.apply(pose); visualRandom(() => seatedCloth(rig)); rig.root.visible = false; world.scene.add(rig.root);
      this.list.push({ who, rig, pose, base: Object.assign({}, pose), x: sp.x, z: sp.z, ph: i * 2.1 });
      this.props(who, sp, rig.root.rotation.y);
    });
    world.onTick.push((dt) => this.tick(dt));
    world.talk = (G) => this.talk(G);
  }
  // main.js asks each frame you could interact: beside one of them, and nearer them than the fire, the button talks
  talk(G) {
    const w = this.w, p = w.player, sh = this.shrine;
    if (!sh.lit || !this.list.length) return null;
    let near = 1.9;
    for (const o of this.list) near = Math.min(near, Math.hypot(p.pos.x - o.x, p.pos.z - o.z));
    if (near >= 1.9 || Math.hypot(p.pos.x - sh.pos.x, p.pos.z - sh.pos.z) < near) return null;
    for (const e of w.enemies) if (!e.dead && e.aggro && !e.gone && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 16) return null; // not in a fight
    const names = this.list.map((o) => WHO[o.who].name.split(',')[0]).join(' and ');
    return { prompt: `${G.interact} Talk to ${names}`, act: () => this.say() };
  }
  say() {
    const w = this.w, after = !!(w.bossDead && this.scene.after), lines = after ? this.scene.after : this.scene.lines;
    if (this._set !== lines) { this._set = lines; this.said = 0; }
    const i = this.said % lines.length, [who, text] = lines[i]; this.said++;
    const key = lineKey(w.LV.id, after, i), clip = CLIPS[key]; // its recording, while the line still reads as it did then
    w.audio.stopVoice(); // the line before stops here, whether or not this one has a voice
    const heard = !!clip && clip.h === fnv(text) && w.audio.voice(`voice/${key}.mp3?${clip.c}`); // ?c: the clip's own fingerprint, so a cached older take is never played for it
    this.speaker = heard ? this.list.find((o) => o.who === who) : null;
    w.hud.hint(`<span class="who">${WHO[who].name}</span>${text}`, Math.max(7, 3.5 + text.length * 0.055, heard ? clip.s + 1.5 : 0));
  }
  // Seats round the fire: on walkable, level, unobstructed ground, off the spot where you rise again, nearest the edge.
  spots(sh, n) {
    const L = this.w.level, c = [], p = new V3();
    for (const R of [2.5, 2.9, 2.1]) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, x = sh.pos.x + Math.sin(a) * R, z = sh.pos.z + Math.cos(a) * R;
      if (!L.inside(x, z, 0.55) || Math.abs(L.height(x, z) - sh.pos.y) > 0.3) continue;
      p.set(x, 0, z); L.resolve(p, 0.5); if (Math.hypot(p.x - x, p.z - z) > 0.04) continue;       // something stands there
      if (Math.hypot(x - (sh.pos.x + 0.2), z - (sh.pos.z + 2.3)) < 1.7) continue;                  // where the fire gives you back
      if (Math.cos(a) < -0.55) continue;                                                           // not across the way forward
      c.push({ x, z, a, edge: L.walkSd(x, z) + (R === 2.5 ? 0.2 : 0) });
    }
    c.sort((u, v) => v.edge - u.edge);
    const out = [];
    for (const s of c) { if (out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 1.25)) out.push(s); if (out.length === n) break; }
    return out;
  }
  props(who, sp, yaw) { // one thing each has carried this far
    const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85 }, o)), g = new THREE.Group();
    { // what he sits on: a stone by the fire
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), M(0x3c3836, { roughness: 0.95, flatShading: true }));
      st.scale.set(1.12, 0.6, 1.0); st.rotation.y = sp.a * 3.1; st.position.set(sp.x - Math.sin(yaw) * 0.06, this.w.level.height(sp.x, sp.z) + 0.17, sp.z - Math.cos(yaw) * 0.06);
      st.castShadow = true; st.receiveShadow = true; st.visible = false; this.w.scene.add(st); this.list[this.list.length - 1].seat = st;
    }
    const y = this.w.level.height(sp.x, sp.z), sx = Math.cos(yaw), sz = -Math.sin(yaw); // to his right
    g.position.set(sp.x + sx * 0.62, y, sp.z + sz * 0.62); g.rotation.y = yaw;
    if (who === 'king') { // his sword, point down in the earth
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.012), M(0x6f747a, { metalness: 0.35, roughness: 0.62 })); b.position.y = 0.4; b.rotation.z = 0.08; g.add(b);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), M(0x8a6a2a, { metalness: 0.4, roughness: 0.6 })); h.position.set(0.03, 0.83, 0); h.rotation.z = 0.08; g.add(h);
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), M(0x3a2618)); k.position.set(0.04, 0.92, 0); k.rotation.z = 0.08; g.add(k);
    } else if (who === 'merchant') { // a bundle and his scales
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), M(0x7a6a48)); s.scale.set(1, 0.75, 0.9); s.position.y = 0.17; g.add(s);
      const n = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 6), M(0x5c4a30)); n.position.y = 0.41; g.add(n);
    } else { // staff and water pot
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.5, 6), M(0x4a3524)); st.position.set(0, 0.74, 0); st.rotation.z = 0.1; g.add(st);
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), M(0x8a5a2c, { metalness: 0.5, roughness: 0.5 })); pot.scale.y = 0.85; pot.position.set(0.3, 0.1, 0.1); g.add(pot);
      const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.07, 8), M(0x8a5a2c, { metalness: 0.5, roughness: 0.5 })); nk.position.set(0.3, 0.21, 0.1); g.add(nk);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.visible = false; this.w.scene.add(g); this.list[this.list.length - 1].prop = g;
  }
  tick(dt) {
    const w = this.w, p = w.player, sh = this.shrine; this.t += dt;
    const dF = Math.hypot(p.pos.x - sh.pos.x, p.pos.z - sh.pos.z);
    if (this.speaker && (p.dead || Math.hypot(p.pos.x - this.speaker.x, p.pos.z - this.speaker.z) > 9)) { w.audio.stopVoice(); this.speaker = null; } // walk off and the line is cut short
    for (const o of this.list) {
      o.rig.root.visible = sh.lit && dF < 60; if (o.prop) o.prop.visible = sh.lit; if (o.seat) o.seat.visible = sh.lit;
      if (!o.rig.root.visible) continue;
      const dx = p.pos.x - o.x, dz = p.pos.z - o.z, d = Math.hypot(dx, dz);
      // breathing, and the head turns to whoever comes close
      let look = 0; if (d < 6) { const a = Math.atan2(dx, dz) - o.rig.root.rotation.y; look = Math.max(-55, Math.min(55, Math.atan2(Math.sin(a), Math.cos(a)) * 57.3)); }
      o.pose.hdYaw += (look - o.pose.hdYaw) * Math.min(1, dt * 3);
      o.pose.spPitch = o.base.spPitch + Math.sin(this.t * 0.9 + o.ph) * 0.9;
      o.rig.apply(o.pose);
    }
  }
}

(function install() {
  const g = window.__g;
  if (g && g.player && g.level && g.onTick) { g.people = new People(g); return; }
  setTimeout(install, 100);
})();
