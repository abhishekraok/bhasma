// node tools/play.mjs --level 1 --seed 42 --script checks/forecourt-arrow-cover.js --query 'skip&bot&sim&norecord' --out /tmp/forecourt-arrow-cover
const { player, level } = g;
const archer = g.enemies.find(e => e.kind === 'archer' && e.spawn.z > -70);
for (const e of g.enemies) if (e !== archer) e.dead = e.gone = true;
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;

function walk(x, z, dt) {
  for (let i = 0; i < 300; i++) {
    const dx = x - player.pos.x, dz = z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.15) break;
    const c = Math.cos(g.cam.yaw), s = Math.sin(g.cam.yaw), speed = Math.min(1, 0.26 + d);
    pad.axes[0] = (-dx * c + dz * s) * speed / d;
    pad.axes[1] = -(dx * s + dz * c) * speed / d;
    g.step(dt);
  }
  pad.axes[0] = pad.axes[1] = 0;
  g.step(dt, Math.ceil(0.3 / dt));
  if (Math.hypot(x - player.pos.x, z - player.pos.z) > 0.35) throw Error('Controller did not reach the cover position');
}

function shot(x, z, dt, stepAcrossPost = false) {
  walk(x, z, dt);
  g.proj.clear();
  const hp = player.hp;
  let arrow;
  for (let i = 0; i < Math.ceil(8 / dt); i++) {
    // Align the preceding frame so a full 50 ms update would cross the post and reach the player.
    const startX = -1.78;
    const step = stepAcrossPost && arrow?.pos.x > startX + 0.0001 ? Math.min(dt, (startX - arrow.pos.x) / arrow.vel.x) : dt;
    g.step(step);
    if (!arrow) arrow = g.proj.list.find(a => a.owner === archer);
    else if (!g.proj.list.includes(arrow)) {
      const past = arrow.pos.clone().addScaledVector(arrow.vel, 0.00001);
      return { damage: hp - player.hp, stone: level.arrowCoverFraction(arrow.prev, past) != null, start: arrow.prev.x, end: arrow.pos.x };
    }
  }
  throw Error('No native archer shot reached the test');
}

function approach(dt) {
  archer.reset();
  player.hp = player.maxHp;
  g.tp(0, -48);
  for (const [x, z] of [[6, -52], [7, -59], [6, -52]]) walk(x, z, dt);
  if (!archer.aggro) throw Error('The ordinary approach should alert the archer');
}

for (const [x, z] of [[-11.5, -57.2], [6.5, -64.8]]) {
  for (const [y, offset, stone] of [[1, 0, true], [1, 0.35, false], [0.15, 0.35, true], [3.95, 0.35, true]]) {
    const from = player.pos.clone().set(x - 0.75, y, z + offset);
    const to = from.clone(); to.x += 1.5;
    if ((level.arrowCoverFraction(from, to) != null) !== stone) throw Error(`Column profile mismatch at ${x}, ${z}, height ${y}, offset ${offset}`);
  }
}

for (const hz of [60, 20]) {
  const dt = 1 / hz;
  for (const [z, stone] of [[-65.4, true], [-65.9, false]]) {
    approach(dt);
    g.tp(5.2, z);
    const side = shot(5.2, z, dt);
    if (side.stone !== stone || side.damage !== (stone ? 0 : 14)) throw Error(`Unexpected shot beside the freestanding column at z=${z}, ${hz} Hz`);
  }
  approach(dt);
  const bull = shot(-5.25, -53.74, dt);
  if (bull.damage !== 0 || !bull.stone) throw Error('An arrow passed through the bull at ' + hz + ' Hz');
  const post = shot(-9.16, -51.04, dt);
  if (post.damage !== 0 || !post.stone) throw Error('An arrow passed through a pavilion post at ' + hz + ' Hz');
  const clear = shot(-5.22, -50.98, dt);
  if (clear.damage !== 14 || clear.stone) throw Error('The clear shot should still hit at ' + hz + ' Hz');
}

approach(0.05);
walk(-4.8, -51, 0.05);
const across = shot(-3.13, -54.15, 0.05, true);
if (across.damage !== 0 || !across.stone || Math.abs(across.start + 1.78) > 0.001 || across.end < -2.3) {
  throw Error('The 50 ms arrow should stop on the near side of the post before hitting the player');
}
return 'The archer hits through openings and stops at the bull and posts at 20 and 60 Hz, including when one frame would cross a post and reach the player.';
