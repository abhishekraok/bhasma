// node tools/play.mjs --level 11 --script checks/kateel-retry-cue.js --query 'skip&bot&sim&norecord'
const p = g.player, boss = g.boss, level = g.level;
const fire = level.shrines.find(s => s.id === 'terrace'), hive = level.hives[0];
const intact = hive.comb.geometry, anchor = hive.comb.position.clone();
const cue = 'The bees are on him. Now your blade bites.';
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
const tick = (frames = 1) => g.step(1 / 60, frames);
function until(ready, where) {
  for (let i = 0; i < 320 && !ready(); i++) tick();
  if (!ready()) throw Error('Did not reach ' + where);
}

g.tp(fire.pos.x + 0.2, fire.pos.z + 2.3); tick();
pad.buttons[0].value = 1; tick(); pad.buttons[0].value = 0;
until(() => fire.lit && p.state === 'move', 'the kindled terrace fire');

function firstOpening() {
  g.tp(0, -140.5); tick();
  until(() => boss.awake && boss.state === 'fight', 'the fight after the boss rises');
  // Stage the stance break beside the comb without replaying the whole fight.
  const x = hive.x * 0.9, z = level.arena.z + (hive.z - level.arena.z) * 0.9;
  boss.pos.set(x, level.height(x, z), z);
  boss.onPoiseBreak();
  if (!hive.used || boss.state !== 'stung' || g.cues.filter(c => c === cue).length !== 1) throw Error('The first hive should give the opening cue, once');
  if (g.hud.hintEl.classList.contains('on')) throw Error('Past the first level a cue is not shown in play');
  if (hive.comb.geometry === intact || !hive.comb.position.equals(anchor)) throw Error('The comb should tear away below its fixed anchor');
}

firstOpening();
const swarm = boss.swarm, beesPerHive = swarm.positions.count / level.hives.length;
until(() => swarm.st[0] === 2, 'the first bee orbiting Aruṇa');
boss.stungT = 0.005;
until(() => !swarm.flying.size, 'the bees returning to the remnant');
for (let i = 0; i < beesPerHive; i++) {
  const point = hive.comb.worldToLocal(anchor.clone().fromArray(swarm.p, 3 * i));
  if (point.y < -0.7 || point.y > 0 || Math.abs(point.x) > 0.8) throw Error('A bee returned outside the hanging remnant');
}
const idleVersion = swarm.positions.version;
tick(6);
if (swarm.positions.version !== idleVersion) throw Error('A settled swarm uploaded positions during idle frames');
const dir = p.pos.clone().set(0, 0, 1);
if (p.takeHit({ dmg: p.maxHp * 2, dir, unblockable: true }) !== 'dead') throw Error('Expected a fatal hit');
until(() => !p.dead, 'the checkpoint respawn');
if (g.checkpoint !== fire || level.hives.some(h => h.used || h.comb.geometry !== intact)) throw Error('Expected the terrace and intact combs on retry');
if (swarm.flying.size || swarm.p.some((value, i) => value !== swarm.intact[i])) throw Error('Retry did not return the bees to the intact combs');
firstOpening();
return 'Kateel reveals the opening cue once, the bees settle on the fixed remnant without idle uploads, and retry restores intact combs and bees.';
