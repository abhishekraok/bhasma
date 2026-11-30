// node tools/play.mjs --level 11 --script checks/aruna-combs.js --query 'skip&sim&norecord' --seed 42
// Aruṇa's run and his leap bring down a comb that hangs within about five metres of where the player stood, from
// across the rock or along its rim, and leave the combs alone when the player stood out in the middle.
const p = g.player, boss = g.boss, L = g.level, A = L.arena, hive = L.hives[0];
let hz = 60;
const tick = (n = 1) => g.step(1 / hz, n);
g.tp(0, -140.5); tick();
for (let i = 0; i < 600 && !(boss.awake && boss.state === 'fight'); i++) tick();
if (boss.state !== 'fight') throw Error('Aruṇa did not rise: ' + boss.state);
const ATK = Object.fromEntries(boss.def.attacks.map((a) => [a.id, a]));
const ring = (a, r) => [A.x + Math.sin(a) * r, A.z + Math.cos(a) * r];

// kind: 'rush' or 'leap'; standoff: how far in from the comb's foot the player waits; from: [angle round the rock from
// the comb, distance from the middle] where he starts; rate: frames a second (the game's longest frame is 50 ms).
// The player rolls out of the way at the last moment.
function comes(kind, standoff, from, rate = 60) {
  hz = 60;
  for (const h of L.hives) { h.used = false; h.shake = 0; }
  Object.assign(boss, { stungT: 0, allSpent: false, shareFloor: 0, ts: 1, phase: 1, hp: boss.def.hp, poise: boss.def.poise, stunned: false, airborne: false });
  boss.knock.set(0, 0, 0); boss.vel.set(0, 0, 0); boss.swarm.reset(); g.stopT = 0; // no hit-stop left over from the last case
  const [px, pz] = ring(hive.a, 13.4 - standoff), [bx, bz] = ring(hive.a + from[0], from[1]);
  boss.pos.set(bx, L.height(bx, bz), bz); boss.yaw = Math.atan2(px - bx, pz - bz); boss.setState('fight', 0); boss.cd = 99;
  p.pos.set(px, L.height(px, pz), pz); p.vel.set(0, 0, 0); p.stam = p.maxStam; if (p.state !== 'move') p.setState('move', 0);
  tick(); hz = rate;
  boss.startAttack(ATK[kind], Math.hypot(px - bx, pz - bz));
  for (let f = 0, rolled = false; f < 420 && boss.state === 'attack'; f++) {
    const C = boss.cur, fx = Math.sin(boss.yaw), fz = Math.cos(boss.yaw), rx = p.pos.x - boss.pos.x, rz = p.pos.z - boss.pos.z, ahead = rx * fx + rz * fz, off = rx * fz - rz * fx;
    const eta = C.charge ? Math.max(0, C.charge[0] - boss.t) + Math.max(0, ahead - boss.radius * C.body[0] - 0.5) / C.charge[2] : C.aoe.t - boss.t;
    if (!rolled && eta < 0.13 && p.state === 'move') { const s = off >= 0 ? 1 : -1; p.startRoll(fz * s, -fx * s); rolled = true; }
    tick(); p.hp = p.maxHp;
  }
  return L.hives.filter((h) => h.used).map((h) => L.hives.indexOf(h)).join(',') + ':' + boss.state;
}

const want = [
  ['a run from across the rock', 'rush', 4, [Math.PI, 9], '0:stung'],
  ['a run along the rim from the next comb', 'rush', 4, [Math.PI / 3, 12], '0:stung'],
  ['a run from the middle, the player close under the comb', 'rush', 1.2, [Math.PI, 2], '0:stung'],
  ['a leap from across the rock', 'leap', 5, [Math.PI, 2], '0:stung'],
  ['a leap along the rim from the next comb', 'leap', 4, [Math.PI / 3, 12], '0:stung'],
  ['a run at 20 frames a second', 'rush', 5, [Math.PI, 9], '0:stung', 20],
  ['a leap at 20 frames a second', 'leap', 5, [Math.PI, 8], '0:stung', 20],
  ['a run at a player out in the middle', 'rush', 7.5, [Math.PI, 9], ':fight'],
  ['a leap at a player out in the middle', 'leap', 7.5, [Math.PI, 2], ':fight'],
];
for (const [what, kind, standoff, from, exp, rate] of want) {
  const got = comes(kind, standoff, from, rate);
  if (got !== exp) throw Error(`${what}: expected ${exp || 'no comb'}, got ${got}`);
}
return 'Aruṇa brings down the comb the player stood before, by run or leap, from across the rock or along its rim, and none when the player stood in the middle.';
