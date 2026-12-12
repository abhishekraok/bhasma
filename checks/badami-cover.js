// node tools/play.mjs --level 8 --script checks/badami-cover.js --seed 23 --query 'skip&bot&sim&norecord'
const { player, level, proj } = g;
const archer = g.enemies.find(e => e.kind === 'archer' && e.spawn.z < -100);
for (const e of g.enemies) if (e !== archer) e.gone = e.dead = true;

function shot(x, z, hz) {
  g.seed(23);
  archer.reset();
  proj.clear();
  player.revive(x, z, 0); player.invuln = 0;
  g.tp(x, z, Math.atan2(archer.pos.x - x, archer.pos.z - z));
  const hp = player.hp;
  let arrow;
  for (let i = 0; i < 6 * hz; i++) {
    g.step(1 / hz);
    if (!arrow) arrow = proj.list.find(a => a.owner === archer);
    else if (!proj.list.includes(arrow)) {
      const past = arrow.pos.clone().addScaledVector(arrow.vel, 0.00001);
      return { damage: hp - player.hp, stone: level.arrowCoverFraction(arrow.prev, past) != null };
    }
  }
  throw Error('The island archer did not shoot');
}

for (const hz of [60, 20]) {
  // The same diagonal clips the square lower shaft and clears the octagonal section above it.
  for (const x of [-0.6, 3.6]) for (const [y, stone] of [[4.1, true], [4.9, false]]) {
    proj.clear();
    const from = player.pos.clone().set(x + 0.13, y, -117.02);
    const dir = from.clone().set(1, 0, -1).normalize();
    proj.arrow(from, dir, 24, 14, archer);
    proj.update(1 / hz);
    if ((proj.list.length === 0) !== stone) throw Error(`Post corner mismatch at x=${x}, height ${y}, ${hz} Hz`);
  }
  for (const x of [-3.22, 6.22]) {
    const side = shot(x, -115.31, hz);
    if (side.damage || !side.stone) throw Error(`Arrow went through the post at x=${x}, ${hz} Hz: ${JSON.stringify(side)}`);
  }
  const middle = shot(1.5, -112.8, hz);
  if (!middle.damage || middle.stone) throw Error('The shot down the middle should still hit');
}
return 'Arrows hit in the open, stop at both stone posts and clear their octagonal corners at 20 and 60 Hz.';
