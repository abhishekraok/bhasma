// Level 12's step trap (note fb-0015). Inside the first gate, past its doors, a flagstone gives underfoot; a breath later iron
// spikes come up through the paving of the passage beyond it, stand, and sink again. It is aimed at whoever walks on
// into the fort: stop on the slab and they rise in front of you; come back out and they rise behind you. The slab
// leaves room to edge past it along either wall. Only the player's weight sets it off, but the spikes take whoever is
// over them, the guard included. It sets itself again once the slab is clear, and at every rest and death.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sat } from '../util.js';

const V3 = THREE.Vector3;
const DMG = 90, FOE = 260;                                   // DMG: a quarter of the health a player arrives with (BUILDING-LEVELS.md, Numbers)
const PLATE = { x: -9, z: -30.5, w: 1.8, d: 1.0 };           // past the open door leaves, where a body's centre has 2.4 m to walk in: 0.3 clear at each wall
const FIELD = { x0: -10.6, x1: -7.4, z0: -35.1, z1: -31.5 }; // where the spikes stand (z0 is the far, north end)
const TALL = 1.1, CLICK = 0.4, UP = 1.1, DOWN = 0.5, CLEAR = 1.0, BITE = 0.45; // BITE: they hurt while this much of them stands out of the floor
const SPIKES = { kind: 'spikes' };                           // what the gameplay log names as the striker
const _d = new V3(), _p = new V3();
const ok = (a) => a.ctx && !a.muted && a.ctx.state === 'running';

// The holes go into the level's batch; the slab and the spikes move, so they are meshes of their own.
export function buildSpikes(level, { B, mats }) {
  const H = (x, z) => level.height(x, z), tilt = Math.atan2(H(PLATE.x, PLATE.z - 1) - H(PLATE.x, PLATE.z), 1); // the passage climbs as it goes in
  const cones = [], hole = new THREE.CylinderGeometry(0.055, 0.055, 0.014, 8);
  for (let j = 0, z = FIELD.z1 - 0.35; z > FIELD.z0 + 0.2; j++, z -= 0.6) for (let x = FIELD.x0 + (j % 2 ? 0.7 : 0.4); x < FIELD.x1 - 0.2; x += 0.6) {
    const y = H(x, z), g = new THREE.ConeGeometry(0.065, TALL, 6); g.translate(x, y + TALL / 2 - 0.02, z); cones.push(g);
    B.add('metal', hole, new THREE.Matrix4().makeTranslation(x, y + 0.012, z), 0x0c0b0b, 0); // a thumb's width of dark in the floor: the tell
  }
  const spikes = new THREE.Mesh(mergeGeometries(cones), new THREE.MeshStandardMaterial({ color: 0x6c6f78, metalness: 0.75, roughness: 0.38, flatShading: true }));
  const slab = new THREE.BoxGeometry(PLATE.w, 0.1, PLATE.d), uv = slab.attributes.uv; // one flag set in the passage floor, a finger proud of it
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * PLATE.w * 0.25, uv.getY(i) * PLATE.d * 0.25);
  const plate = new THREE.Mesh(slab, mats.stone.clone()); plate.material.color.set(0x2c2a29); plate.rotation.x = tilt;
  for (const m of [spikes, plate]) { m.castShadow = m.receiveShadow = true; level.scene.add(m); }
  level.spikes = { spikes, plate, floor: H(PLATE.x, PLATE.z), struck: new Set() };
  setSpikes(level.spikes);
}

function setSpikes(T) {
  T.state = 'set'; T.t = 0; T.clear = 0; T.plan = null; T.struck.clear();
  T.spikes.position.y = -TALL - 0.1; T.spikes.visible = false; T.plate.position.set(PLATE.x, T.floor - 0.03, PLATE.z);
}
const onPlate = (p, T) => !p.dead && Math.abs(p.pos.x - PLATE.x) < PLATE.w / 2 && Math.abs(p.pos.z - PLATE.z) < PLATE.d / 2 && Math.abs(p.pos.y - T.floor) < 0.6;
const over = (o, T) => o.pos.x > FIELD.x0 && o.pos.x < FIELD.x1 && o.pos.z > FIELD.z0 - 0.15 && o.pos.z < FIELD.z1 + 0.15 && Math.abs(o.pos.y - T.floor - 0.2) < 1.2;

function tick(world, dt) {
  const T = world.level.spikes, p = world.player, a = world.audio;
  T.t += dt;
  if (T.state === 'set') {
    if (!onPlate(p, T)) return;
    T.state = 'click'; T.t = 0; T.struck.clear(); T.plate.position.y = T.floor - 0.075; a.clack();
    return;
  }
  if (T.state === 'click') {
    if (T.t < CLICK) return;
    T.state = 'up'; T.t = 0; T.spikes.visible = true;
    const near = sat(1 - Math.hypot(p.pos.x - PLATE.x, p.pos.z - (FIELD.z0 + FIELD.z1) / 2) / 30);
    a.slam(1.3, near); world.shake(0.3 * near);
    if (ok(a)) { a._noise({ dur: 0.22, type: 'highpass', f0: 3400, f1: 1500, gain: 0.3 * near, rev: 0.4 }); for (const f of [640, 930]) a._tone({ f0: f, f1: f * 0.94, dur: 0.6, gain: 0.04 * near, rev: 0.5 }); }
  }
  if (T.state === 'up' || T.state === 'down') {
    T.spikes.position.y = -(TALL + 0.1) * (T.state === 'up' ? (1 - sat(T.t / 0.06)) ** 2 : sat(T.t / DOWN));
    if (T.state === 'up' && T.t >= UP) { T.state = 'down'; T.t = 0; if (ok(a)) a._noise({ dur: DOWN, f0: 500, fm: 300, f1: 220, q: 2, gain: 0.07, a: 0.05 }); }
    else if (T.state === 'down' && T.t >= DOWN) { T.state = 'rest'; T.clear = 0; T.spikes.visible = false; return; }
    if (TALL + T.spikes.position.y < BITE) return; // not far enough out of the floor to reach anyone
    if (!T.struck.has(p) && over(p, T)) { // out toward the nearer end of them
      const res = p.takeHit({ dmg: DMG, unblockable: true, dir: _d.set(0, 0, p.pos.z > (FIELD.z0 + FIELD.z1) / 2 ? 1 : -1), kb: 5, from: SPIKES });
      if (res !== 'dodged' && res !== 'none') { T.struck.add(p); if (world.botRun) world.botRun.lastThreat = 'spikes'; } // a roll's grace does not outlast them
    }
    for (const e of world.enemies) {
      if (e.dead || e.gone || !e.active || e.def.boss || e.spawn.perch || T.struck.has(e) || !over(e, T)) continue;
      T.struck.add(e);
      e.takeHit({ dmg: FOE, poise: 999, dir: _d.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), kb: 1, heavy: true, point: _p.copy(e.pos).setY(e.pos.y + 0.8), by: 'spikes' }); // from below: no shield turns it. by: not a swing of the player's (record.js)
    }
    return;
  }
  // at rest: it sets itself again when the slab has stood clear a while
  T.clear = onPlate(p, T) ? 0 : T.clear + dt;
  if (T.clear >= CLEAR) { T.state = 'set'; T.plan = null; T.plate.position.y = T.floor - 0.03; }
}

export const spikeHooks = { tick, reset: (world) => setSpikes(world.level.spikes) };

// The playtest bot going in through the gate. Like a player it mostly does not see the slab; now and then (by its
// skill) it does and edges past along the wall. On it, hearing it give, it either stops until the spikes have sunk
// or walks on into them.
export function spikeBot(bot) {
  const w = bot.w, T = w.level.spikes, p = w.player, S = bot.S, st = bot.R[bot.i];
  const south = PLATE.z + PLATE.d / 2;
  if (p.dead || p.state !== 'move' || Math.abs(p.pos.x - PLATE.x) > 1.7 || p.pos.z > south + 1.3 || p.pos.z < FIELD.z1 || !st || !st.go || st.go[1] > PLATE.z) return false; // not on its way in past the slab
  if (w.enemies.some((e) => e.aggro && !e.dead && e.active && !e.spawn.perch && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 8)) return false; // a fight comes first
  if (T.plan == null) T.plan = Math.random() < (S.fieldDodge ?? S.dodge) * 0.5 ? 'round' : Math.random() < S.dodge ? 'wait' : 'walk';
  if (T.state === 'set' && T.plan === 'round') { // over to the west wall as the door leaf lets it, along the wall past the slab, then on
    const tx = PLATE.x - PLATE.w / 2 - 0.28;
    bot.move((tx - p.pos.x) * 2, p.pos.z > south + 0.6 ? south - p.pos.z : -1, 0.7); bot.v.sprint = false;
    return true;
  }
  if (T.plan === 'wait' && (T.state === 'click' || T.state === 'up' || T.state === 'down')) { bot.stop(); return true; }
  return false;
}
