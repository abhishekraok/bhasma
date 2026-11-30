// node tools/play.mjs --level 12 --script checks/fort-step-trap.js --query 'skip&sim&norecord' --seed 42
// The step trap in the first gate's passage (note fb-0015): the slab sets it off, the spikes come up beyond it and
// take whoever walked on, the guard included; stopping on the slab, edging past it along the wall, or coming back
// out is safe; it sets itself again.
const p = g.player, L = g.level, T = L.spikes, PZ = T.plate.position.z; // the slab's middle
const tick = (n = 1) => g.step(1 / 60, n);
const guard = g.enemies.find((e) => e.kind === 'bhata' && e.spawn.wait), spear = g.enemies.find((e) => e.kind === 'shula' && e.spawn.wait);
for (const e of [guard, spear]) e.pos.x = 60; // out of the way: this is about the floor
const put = (x, z) => { p.pos.set(x, L.height(x, z), z); p.vel.set(0, 0, 0); };
const fresh = () => { L.spikes.struck.clear(); p.hp = p.maxHp; if (p.state !== 'move') p.setState('move', 0); put(-9, -27.6); for (let i = 0; i < 400 && T.state !== 'set'; i++) tick(); if (T.state !== 'set') throw Error('The trap did not set itself again: ' + T.state); };
// carry the player along at a speed (m/s), as walking would; returns the states the trap went through
const go = (x, z0, z1, speed) => { const seen = [T.state]; for (let z = z0; speed > 0 ? z > z1 : z < z1; z -= speed / 60) { put(x, z); tick(); if (seen[seen.length - 1] !== T.state) seen.push(T.state); } return seen.join(' '); };

put(-9, -27.6); tick(5);
if (T.state !== 'set' || T.spikes.visible) throw Error('The trap should wait, its spikes under the floor');

fresh(); let seen = go(-9, -28.6, -35.6, 6.9); // sprinting in
if (!/^set click up/.test(seen) || p.hp !== p.maxHp - 90) throw Error(`A player sprinting in should be struck once for 90: ${seen}, ${p.maxHp - p.hp}`);

fresh(); seen = go(-9, -28.6, PZ, 2.3); for (let i = 0; i < 150; i++) { put(-9, PZ); tick(); } // walks on to the slab and stops
if (p.hp !== p.maxHp || T.state !== 'rest') throw Error(`A player who stops on the slab should be safe, and the trap spent: ${T.state}, ${p.maxHp - p.hp}`);
go(-9, PZ, -35.6, 2.3);
if (p.hp !== p.maxHp) throw Error('Walking on over sunk spikes should be safe');

fresh(); seen = go(-10.18, -28.6, -35.6, 2.3); // along the west wall
if (seen !== 'set' || p.hp !== p.maxHp) throw Error(`Edging past along the wall should not set it off: ${seen}`);

fresh(); seen = go(-9, -35.6, -28.4, -4.7); for (let i = 0; i < 60; i++) tick(); // coming back out
if (!/click/.test(seen) || p.hp !== p.maxHp) throw Error(`Coming out sets it off behind the player, harmlessly: ${seen}, ${p.maxHp - p.hp}`);

fresh(); guard.pos.set(-9, L.height(-9, PZ - 2.4), PZ - 2.4); guard.hp = guard.def.hp; guard.cd = 99; tick(); // a guard over the spikes
put(-9, PZ); for (let i = 0; i < 40; i++) { put(-9, PZ); tick(); }
if (guard.hp > guard.def.hp - 250 || guard.dead) throw Error(`The spikes should take a guard standing over them, shield or no: ${guard.hp}/${guard.def.hp}`);
return 'The slab sets the spikes off; they strike a player who walks on, and a guard; stopping, edging past and coming out are safe; it sets itself again.';
