// node tools/play.mjs --level 5 --script checks/checkpoint-alerts.js
const fire = g.level.shrines.find(s => s.id === 'court');
const [caller, ally] = g.enemies.filter(e => e.spawn.group === 3);
g.level.kindle(fire);
g.tp(fire.pos.x + 0.2, fire.pos.z + 2.3);
g.input.virtual = { press: ['interact'] };
const tick = frames => g.step(1 / 60, frames);
tick(1);
if (g.player.state !== 'rest') throw Error('Expected to sit at the Stone Court fire');

// The world resets 1.35 s into the rest. Issue a group alert just before then.
tick(76);
caller.alert(true);
if (!caller.aggro || ally.aggro) throw Error('Expected one guard to hear the player first');
tick(180);
if (caller.aggro || ally.aggro) throw Error('A shout from before resting woke guards at the fire');

caller.alert(true);
if (ally.aggro) throw Error('The ally should react after a delay');
tick(60);
if (!ally.aggro) throw Error('A shout after resting should wake the group');

caller.reset();
ally.reset();
caller.alert(true);
ally.alert(true); // The ally sees the player itself before the shout arrives.
if (ally.alertSoon != null) throw Error('A guard that already woke kept a shout for its return home');

caller.reset();
ally.reset();
caller.alert(true);
const dir = ally.pos.clone().sub(g.player.pos).normalize();
ally.takeHit({ point: ally.rig.chestPos, dir, dmg: 1, poise: 1, kb: 0 });
if (!ally.aggro || ally.alertSoon != null) throw Error('A guard that was struck kept a pending shout');

caller.reset();
ally.aggro = false;
ally.setState('return');
caller.alert(true);
tick(90);
if (ally.aggro || ally.state !== 'idle') throw Error('A returning guard banked a shout and woke up at home');
return 'Rest discarded the old alert, the group reacted to a new shout, and active guards returned home quietly.';
