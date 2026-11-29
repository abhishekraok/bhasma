// node tools/play.mjs --level 11 --script checks/kateel-retry-cue.js --query 'skip&bot&sim&norecord'
const p = g.player, boss = g.boss, level = g.level;
const fire = level.shrines.find(s => s.id === 'terrace'), hive = level.hives[0];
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
}

firstOpening();
const dir = p.pos.clone().set(0, 0, 1);
if (p.takeHit({ dmg: p.maxHp * 2, dir, unblockable: true }) !== 'dead') throw Error('Expected a fatal hit');
until(() => !p.dead, 'the checkpoint respawn');
if (g.checkpoint !== fire || level.hives.some(h => h.used)) throw Error('Expected the terrace and restored hives on retry');
firstOpening();
return 'Kateel gives the first-hive opening cue to the Hints page, once, and a checkpoint respawn restores the hives.';
