// node tools/play.mjs --level 12 --script checks/fort-captain.js --query 'skip&sim&norecord' --seed 42
// The captain of the gate (notes fb-0014 and the owner's rule that he is fought alone): his shield turns a blow from
// the front whatever he is doing, six heavy blows beat it down, two ripostes after a parry end him. While he fights,
// the bastion's archer and the pair at the gate's mouth stand down; while the pair fight, he does.
const p = g.player, L = g.level;
const tick = (n = 1) => g.step(1 / 60, n);
const cap = g.enemies.find((e) => e.kind === 'nayaka'), waits = g.enemies.filter((e) => e.spawn.wait);
const archer = waits.find((e) => e.kind === 'dhanvi'), pair = waits.filter((e) => e !== archer);
if (!cap || !archer || pair.length !== 2) throw Error('Expected the captain, the bastion archer and the pair at the gate');
const face = (d = 2.3) => { g.tp(cap.pos.x, cap.pos.z + d, Math.PI); cap.yaw = 0; p.hp = p.maxHp; p.stam = p.maxStam; if (p.state !== 'move') p.setState('move', 0); g.lock = cap; };
const blow = (e, heavy = true) => e.takeHit({ dmg: (heavy ? 54 : 24) * p.dmgMul, poise: heavy ? 95 : 30, dir: p.pos.clone().set(0, 0, -1), kb: 2, heavy, point: e.pos.clone().setY(e.pos.y + 1.2) });

// a player who runs past him to the gate and doubles back: the pair wake, and from then on he and they never fight at
// once (he leashes and comes back by the game's own rules; nothing here holds him)
const both = () => cap.aggro && pair.some((e) => e.aggro && !e.dead);
let together = 0, pairFought = false, capFought = false;
face(5); tick(70);
if (!cap.aggro || cap.state !== 'fight') throw Error('The captain should come at a player on the causeway: ' + cap.state);
for (const [x, z, frames] of [[-9, -27.8, 480], [0.3, -12, 480], [0.3, -4, 300]]) for (let i = 0; i < frames; i++) {
  if (i < 30 || i % 120 === 0) g.tp(x, z, Math.PI); // go there, and stay about there whatever knocks the player back
  p.hp = p.maxHp; tick();
  if (both()) together++; pairFought ||= pair.some((e) => e.aggro); capFought ||= cap.aggro;
}
if (!pairFought || !capFought) throw Error(`The run past him should have woken the pair and him in turn: pair ${pairFought}, captain ${capFought}`);
if (together > 2) throw Error(`The captain and the pair at the gate fought at once for ${together} frames`);
for (const e of pair) { e.pos.set(e.spawn.x, e.pos.y, e.spawn.z); e.aggro = false; e.hp = e.def.hp; e.setState('idle', 0); }
cap.pos.set(cap.spawn.x, cap.pos.y, cap.spawn.z); cap.aggro = false; cap.setState('idle', 0);

// he wakes, and while he fights nobody else does: not in the bastion's sight, not beside the pair
face(5); tick(70);
if (!cap.aggro || cap.state !== 'fight') throw Error('The captain should come at a player on the causeway again: ' + cap.state);
for (const [x, z, what] of [[0, -19, 'in the bastion\'s sight'], [-4.2, -24.6, 'beside the pair at the gate']]) {
  for (let i = 0; i < 150; i++) { g.tp(x, z, Math.PI); p.hp = p.maxHp; cap.aggro = true; if (cap.state === 'return') cap.setState('fight', 0); tick(); }
  const up = waits.filter((e) => e.state !== 'idle').map((e) => e.kind);
  if (up.length || g.proj.list.some((q) => q.kind === 'arrow')) throw Error(`While the captain fights, a player ${what} woke ${up.join(', ') || 'an arrow'}`);
}

// the shield: up in his stance and through his own blow; an ordinary guard's is down while he swings
const guard = pair.find((e) => e.kind === 'bhata');
face(); cap.setState('fight', 0); cap.cd = 9; tick();
if (blow(cap) !== 'blocked') throw Error('A heavy blow from the front should ring on his shield');
cap.startAttack(cap.def.attacks[0], 2.3); tick(6);
if (blow(cap) !== 'blocked') throw Error('His shield should stay up through his own blow');
guard.pos.set(p.pos.x, p.pos.y, p.pos.z - 2.2); guard.yaw = 0; guard.aggro = true; guard.setState('fight', 0); guard.startAttack(guard.def.attacks[0], 2.2);
if (blow(guard) !== 'hit') throw Error('An ordinary guard is open while he swings');
guard.pos.set(guard.spawn.x, guard.pos.y, guard.spawn.z); guard.aggro = false; guard.hp = guard.def.hp; guard.setState('idle', 0);
cap.setState('fight', 0); cap.cd = 9; cap.guardHp = cap.def.guard; cap.hp = cap.def.hp; tick();
let n = 0; while (cap.state !== 'broken' && n < 12) { face(); blow(cap); n++; }
if (n !== 6) throw Error(`Six heavy blows should beat his shield down, not ${n}`);

// parry and riposte, twice: the real thing, a blow of his met with the shield and answered
cap.hp = cap.def.hp; cap.guardHp = cap.def.guard;
for (let round = 1; round <= 2; round++) {
  face(); cap.setState('fight', 0); tick(); face();
  const A = cap.def.attacks[0]; cap.startAttack(A, 2.3);
  for (let i = 0; i < 200 && cap.state === 'attack' && cap.t < A.act[0][0] - 0.12; i++) tick();
  p.startParry(0, 0);
  for (let i = 0; i < 60 && cap.state !== 'parried'; i++) tick();
  if (cap.state !== 'parried') throw Error(`Round ${round}: his cut was not parried (${cap.state}, player ${p.state})`);
  p.buf = 'light'; p.bufT = 0.4;
  for (let i = 0; i < 40 && p.state !== 'riposte'; i++) tick();
  if (p.state !== 'riposte') throw Error(`Round ${round}: no riposte followed the parry (${p.state})`);
  for (let i = 0; i < 120 && p.state === 'riposte'; i++) tick();
  if (round === 1 && (cap.dead || cap.hp > cap.def.hp * 0.52)) throw Error(`One riposte should take about half of him: ${cap.hp}/${cap.def.hp}`);
}
if (!cap.dead) throw Error(`Two ripostes should end him: ${cap.hp}/${cap.def.hp} left`);

// with him dead the others are themselves again
tick(2);
if (waits.some((e) => e.spawn.hold)) throw Error('The guard behind him should wake as usual once he is dead');
for (let i = 0; i < 90 && archer.state === 'idle'; i++) { g.tp(0, -19, Math.PI); p.hp = p.maxHp; tick(); }
if (archer.state === 'idle') throw Error('With the captain dead the bastion should see a player on the causeway');
return 'The captain is fought alone, even by a player who runs past him and doubles back; his shield holds from the front, six heavy blows break it, and two ripostes end him.';
