// node tools/play.mjs --level 5 --script checks/ash-hand.js --seed 23 --query 'skip&bot&sim&norecord'
// Only the real reach draws the ring in. An inward roll after the signal should turn the touch.
const b = g.boss, p = g.player, { x, z } = g.level.arena;
for (const id of ['touch', 'danceA', 'danceB']) {
  const a = b.def.attacks.find(a => a.id === id);
  g.stopT = 0; g.tp(x, z + 4.5);
  p.setState('move', 0); p.stam = p.maxStam;
  b.reset(); b.pos.set(x, g.level.height(x, z), z); b.yaw = 0; b.wake();
  b.phase = a.dance ? 2 : 1; b.ts = a.dance ? 1.14 : 1;
  b.startAttack(a, 4.5);
  g.input.virtual = { press: [] }; g.lock = b;
  let signal, rolled = false;
  for (let i = 0; i < 360 && b.state === 'attack'; i++) {
    g.step(1 / 60);
    const left = (a.act[0][0] - b.t) / b.ts;
    if (!signal && b.handLight.color !== 0xff6a20) {
      if (left < 0.4 || left > 0.45) throw Error(`${id} signalled with ${left}s left`);
      signal = left;
    }
    if (signal && !rolled && left < signal - 0.2) {
      g.input.virtual = { moveY: 1, press: ['dodge'] }; rolled = true;
    }
  }
  if (!signal || !b.turning || p.hp !== p.maxHp || b.handLight.color !== 0xff6a20) throw Error(`Failed to turn ${id} on its cue`);
  g.step(1 / 60, 60);
  if (!b.turnHit || b.hp >= b.def.hp) throw Error(`No self-burn after ${id}`);
}
return 'The palm changes colour only on the true reach, with time to roll in and turn all three touches.';
