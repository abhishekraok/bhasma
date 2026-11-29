// node tools/play.mjs --level 8 --script checks/boulder-trap.js --query 'skip&sim&norecord' --seed 42
const T = g.level.trap, p = g.player, tick = (n = 1) => g.step(1 / 60, n);
const sentinel = g.enemies.find(e => e.kind === 'sentinel' && e.pos.z > -80); // the one on the ledge
const run = (each) => { for (let f = 0; T.state !== 'gone'; f++) { if (f > 900) throw Error('The boulder never reached the gorge floor'); tick(); if (each) each(); } };
const press = () => { g.tp(11.7, -65.4, Math.PI); tick(2); if (T.state !== 'tip') throw Error('Stepping on the slab did not release the boulder'); };
const again = () => { g.emit('reset'); p.hp = p.maxHp; p.invuln = 0; if (T.state !== 'set' || !T.mesh.visible || T.mesh.position.z > -89) throw Error('A rest did not set the trap again'); };
for (const e of g.enemies) if (!e.def.boss) { e.dead = e.gone = true; e.rig.root.visible = false; }

// Beside the slab nothing happens. On it, the boulder comes, and strikes a player who stands in its way once.
g.tp(10.5, -65.4, Math.PI); tick(30);
if (T.state !== 'set') throw Error('The trap went off beside the slab');
press(); run();
if (p.dead || p.hp !== p.maxHp - 105) throw Error(`Expected one blow of 105, took ${p.maxHp - p.hp}`);

// A veranda is out of its way.
again(); press(); g.tp(15.5, -58.2, Math.PI); run();
if (p.hp !== p.maxHp) throw Error('The boulder reached into the small veranda');

// A roll into it, begun as it arrives, passes through.
again(); press();
let rolled = false; run(() => { if (!rolled && p.pos.z - T.mesh.position.z < 2.6) { rolled = true; p.startRoll(0, -1); } });
if (p.hp !== p.maxHp) throw Error('A timed roll did not carry the player through');

// It kills a foe in its way: a raised shield breaks on it first.
again(); sentinel.reset(); sentinel.pos.set(11.8, p.pos.y, -68); press(); g.tp(15.5, -58.2, Math.PI);
const got = [], take = sentinel.takeHit.bind(sentinel); sentinel.takeHit = (h) => { const r = take(h); got.push(r); return r; };
run(() => { if (!sentinel.dead) sentinel.yaw = Math.PI; }); // it faces the boulder
if (got.join() !== 'blocked,killed') throw Error(`The boulder should break the sentinel's raised shield, then kill it: ${got}`);
return 'The slab releases the boulder: one blow to a player in its way, none in a veranda or through a timed roll, and it kills the sentinel.';
