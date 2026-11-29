// Level 8's trap. A boulder waits on a ramp at the north end of the ledge, held by a timber. A slab in the floor
// between the two shrines lets it go: it runs the length of the ledge, down the stair, and breaks on the gorge floor.
// It fills the ledge, so the verandas are the places to stand, or a roll timed through it. It crushes foes as readily
// as the player, and is set again at every rest and death.
import * as THREE from 'three';
import { fbm, sat, clamp, lerp } from '../util.js';

const V3 = THREE.Vector3;
const R = 1.25, DMG = 105, STEP = 0.2;        // DMG: about 40% of the health a player arrives with (BUILDING-LEVELS.md, Numbers)
const ACC = 17, DRAG = 0.03, VMAX = 13;       // it gains ACC × the fall of the ground each second, and loses little on the flat
const RAMP = { x0: 11.45, x1: 14.0, foot: -84.3, top: -90.3, back: -91.5, lip: 0.5, rise: 2.4 }; // z falls going up it
const PLATE = { x: 11.7, z: -65.4, w: 1.7, d: 1.3 };
// where its centre runs (x, z): down the ramp, past the great veranda's jamb, along the ledge, straight down the stair
const TRACK = [[12.725, -89.4], [12.71, -84.3], [12.45, -82.5], [12.05, -79], [11.85, -75], [11.85, -71], [11.75, -60], [11.4, -51], [11.2, -47], [10.9, -42], [10.6, -36.5], [10.45, -34]];
const SAND = 0xa45a3a, SAND2 = 0x8a4630, SANDL = 0xbb7650;
const BOULDER = { kind: 'boulder' };          // what the gameplay log names as the striker
const _q = new THREE.Quaternion(), _ax = new V3(), _d = new V3(), _p = new V3();

// The ramp and its kerbs go into the level's batch; the boulder, the timber and the slab move, so they are meshes of their own.
export function buildTrap(level, { B, box, wall, mats }) {
  const Y = level.height(PLATE.x, PLATE.z), W = RAMP.x1 - RAMP.x0, cx = (RAMP.x0 + RAMP.x1) / 2, run = RAMP.foot - RAMP.top, tilt = Math.atan2(RAMP.rise, run);
  const rampY = (z) => Y + RAMP.lip + sat((RAMP.foot - z) / run) * RAMP.rise;
  { // a wedge of masonry against the cliff, standing on the east side of the stair down: its side, swept across its width
    const s = new THREE.Shape([[-RAMP.foot, Y + RAMP.lip], [-RAMP.top, rampY(RAMP.top)], [-RAMP.back, rampY(RAMP.top)], [-RAMP.back, Y - 4.7], [-RAMP.foot, Y - 4.7]].map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(RAMP.x0, 0, 0);
    B.add('stone', g, new THREE.Matrix4(), SAND, 0.06);
    for (const x of [RAMP.x0 + 0.14, RAMP.x1 - 0.14]) box('stone', SANDL, x, rampY((RAMP.foot + RAMP.top) / 2) - 0.05, (RAMP.foot + RAMP.top) / 2, 0.28, 0.36, Math.hypot(run, RAMP.rise), 0, tilt); // kerbs
    box('stone', SAND2, cx, rampY(RAMP.top) - 0.1, (RAMP.top + RAMP.back) / 2 - 0.25, W, 1.0, RAMP.top - RAMP.back - 0.5);                                                          // the back of the cradle
    wall(RAMP.x0, RAMP.x1, RAMP.back, RAMP.foot, rampY(RAMP.top) + 0.6);
  }
  // the track, a point every STEP metres: where the boulder's centre is, and how high the ground under it stands
  const curve = new THREE.CatmullRomCurve3(TRACK.map((p) => new V3(p[0], 0, p[1])), false, 'centripetal');
  const n = Math.ceil(curve.getLength() / STEP), pts = curve.getSpacedPoints(n);
  for (const p of pts) p.y = p.z < RAMP.foot ? rampY(p.z) : level.height(p.x, p.z);

  const geo = new THREE.IcosahedronGeometry(R, 2), pos = geo.attributes.position; // lumpy, so that its turning shows
  for (let i = 0; i < pos.count; i++) { _p.fromBufferAttribute(pos, i); _p.multiplyScalar(0.88 + 0.22 * fbm(_p.x * 1.1 + 7 + _p.y, _p.z * 1.1 + 3 - _p.y, 2)); pos.setXYZ(i, _p.x, _p.y, _p.z); }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xa5502f, map: mats.rock.map, normalMap: mats.rock.normalMap, roughness: 0.93, flatShading: true }));
  const chock = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 1 }));
  const cz = TRACK[0][1] + 0.9; chock.position.set(cx, rampY(cz) + 0.12, cz); chock.rotation.x = tilt;
  const slab = new THREE.BoxGeometry(PLATE.w, 0.12, PLATE.d), uv = slab.attributes.uv; // one flagstone, a shade lighter than the floor and standing a finger proud of it
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * PLATE.w * 0.25, uv.getY(i) * PLATE.d * 0.25);
  const plate = new THREE.Mesh(slab, new THREE.MeshStandardMaterial({ color: SAND, map: mats.stone.map, normalMap: mats.stone.normalMap, roughness: 0.94, flatShading: true }));
  for (const m of [mesh, chock, plate]) { m.castShadow = m.receiveShadow = true; level.scene.add(m); }
  level.trap = { mesh, chock, plate, pts, len: n * STEP, floor: Y, struck: new Set(), dir: new V3(0, 0, 1), R };
  setTrap(level.trap);
}

function setTrap(T) {
  T.state = 'set'; T.t = 0; T.s = 0; T.v = 0; T.vy = 0; T.dust = 0; T.jolt = 0; T.plan = null; T.struck.clear();
  T.y = T.pts[0].y + R; T.mesh.position.set(T.pts[0].x, T.y, T.pts[0].z); T.mesh.quaternion.identity(); T.mesh.visible = T.chock.visible = true;
  T.plate.position.set(PLATE.x, T.floor - 0.015, PLATE.z);
}

function tick(world, dt) {
  const T = world.level.trap, p = world.player, m = T.mesh.position;
  if (T.state === 'set') {
    if (p.dead || Math.abs(p.pos.x - PLATE.x) > PLATE.w / 2 || Math.abs(p.pos.z - PLATE.z) > PLATE.d / 2 || Math.abs(p.pos.y - T.floor) > 0.5) return;
    T.state = 'tip'; T.t = 0; T.plate.position.y = T.floor - 0.055; world.audio.clack();
    return;
  }
  if (T.state === 'tip') { // the slab is down; a breath later the timber goes
    if ((T.t += dt) < 0.35) return;
    T.state = 'roll'; T.v = 0.6; T.chock.visible = false;
    world.fx.dust(T.chock.position, 10, 1.4); world.audio.clack();
    return;
  }
  if (T.state !== 'roll') return;

  const i = Math.min(T.pts.length - 2, Math.floor(T.s / STEP)), a = T.pts[i], b = T.pts[i + 1], u = sat(T.s / STEP - i);
  const fall = clamp((a.y - b.y) / STEP, -0.7, 0.7);
  T.v = Math.min(VMAX, T.v + (ACC * fall - DRAG * T.v) * dt); T.s += T.v * dt;
  T.dir.set(b.x - a.x, 0, b.z - a.z).normalize();
  const gy = lerp(a.y, b.y, u) + R, near = sat(1 - Math.hypot(p.pos.x - m.x, p.pos.z - m.z) / 40);
  T.vy -= 24 * dt; T.y += T.vy * dt;
  if (T.y <= gy) { // on the ground: it follows the slope, and lands hard where the ground dropped away under it
    const hard = -fall * T.v - T.vy;
    if (hard > 2.5) { world.fx.dust(_p.set(m.x, gy - R, m.z), 14, 2.2); world.audio.slam(2, near * near); world.shake(0.5 * near * near); }
    T.y = gy; T.vy = Math.min(0, -fall * T.v);
  }
  m.set(lerp(a.x, b.x, u), T.y, lerp(a.z, b.z, u));
  T.mesh.quaternion.premultiply(_q.setFromAxisAngle(_ax.set(T.dir.z, 0, -T.dir.x), T.v * dt / R));
  if ((T.dust -= dt) < 0) { T.dust = 0.07; world.fx.dust(_p.set(m.x, T.y - R, m.z), 2, 1.5); }
  world.audio.rumble(near * near * sat(T.v / 6));
  if (near > 0.72 && (T.jolt -= dt) < 0) { T.jolt = 0.12; world.shake(0.1 * (near - 0.72) / 0.28); world.input.rumble(0.5 * near, 0.25 * near, 120); }

  if (T.s >= T.len) { // the gorge floor: it breaks
    T.state = 'gone'; T.mesh.visible = false;
    world.fx.dust(_p.set(m.x, T.y - R * 0.5, m.z), 30, 3.2); world.audio.slam(3, near * near); world.shake(0.5 * near * near);
    return;
  }
  // whatever stands in its way
  const under = (o, rad) => (o.pos.x - m.x) ** 2 + (o.pos.z - m.z) ** 2 < (R + rad) ** 2 && Math.abs(o.pos.y - (T.y - R)) < 1.6;
  _d.copy(T.dir);
  if (!T.struck.has(p) && under(p, 0.3)) {
    const res = p.takeHit({ dmg: DMG, heavy: true, unblockable: true, dir: _d, kb: 9, from: BOULDER });
    if (res !== 'dodged' && res !== 'none') { T.struck.add(p); if (world.botRun) world.botRun.lastThreat = 'boulder'; } // a roll's grace carries a player through it only if it lasts
  }
  for (const e of world.enemies) {
    if (e.dead || e.gone || !e.active || e.def.boss || T.struck.has(e) || !under(e, e.radius * 0.5)) continue;
    T.struck.add(e);
    const h = { dmg: 900, poise: 999, dir: _d, kb: 8, heavy: true, point: _p.copy(e.pos).setY(e.pos.y + 1), by: 'boulder' }; // by: not a swing of the player's (record.js)
    if (e.takeHit(h) === 'blocked') e.takeHit(h); // a raised shield breaks on it, and then its bearer
  }
}

export const trapHooks = { tick, reset: (world) => setTrap(world.level.trap) };

// The playtest bot, as for any blow: it decides once whether it will roll, then rolls into the boulder as it arrives.
export function trapBot(bot) {
  const T = bot.w.level.trap, p = bot.w.player, m = T.mesh.position;
  if (T.state !== 'roll' || T.struck.has(p) || p.state !== 'move') return false;
  const dx = p.pos.x - m.x, dz = p.pos.z - m.z, d = Math.hypot(dx, dz);
  if (d > 12 || dx * T.dir.x + dz * T.dir.z < 0 || Math.abs(dx * T.dir.z - dz * T.dir.x) > R + 0.5 || Math.abs(p.pos.y - (T.y - R)) > 1.6) return false; // it has passed, or we stand out of its way
  if (T.plan == null) { T.plan = Math.random() < (bot.S.fieldDodge ?? bot.S.dodge); T.lead = 0.14 + (Math.random() + Math.random() - 1) * bot.S.jitter * 1.6; }
  if (!T.plan || (d - R - p.radius) / T.v > T.lead || p.stam <= 5) return false;
  bot.move(-T.dir.x, -T.dir.z); bot.v.press.push('dodge'); T.plan = false; bot.m.rolls++;
  return true;
}
