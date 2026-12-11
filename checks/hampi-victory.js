// node tools/play.mjs --level 10 --script checks/hampi-victory.js --query 'skip&sim&norecord' --seed 42
const p = g.player, boss = g.boss, level = g.level;
// The owner's clear left a copy beside him and another alive farther across the rock.
g.tp(-3.78, -154.72);
p.setState('move', 0);
p.hp = 1;
p.invuln = 0;
const x = -4.2, z = -157.4, yaw = Math.atan2(p.pos.x - x, p.pos.z - z);
const near = g.spawn('raktaja', x, z, { yaw });
const far = g.spawn('raktaja', 11.8, -151.5);
far.emerge();
const attack = near.def.attacks.find(a => a.id === 'sweep');
const dt = 1 / 120;
near.startAttack(attack, Math.hypot(p.pos.x - x, p.pos.z - z));
for (let i = 0; i < 90; i++) near.update(dt);
if (near.state !== 'attack' || near.t >= attack.act[0][0] || p.hp !== 1) throw Error('Expected the copy about to land its sweep');

const blood = boss.blood, dir = p.pos.clone().set(1, 0, 0);
blood.throw(p.pos.clone().addScaledVector(dir, 0.8).setY(2), dir);
blood._pool(-5, level.height(-5, -156), -156);
const pool = blood.pools.at(-1);
pool.t = pool.wait - 0.001;

boss.hp = 0;
boss.die(dir);
g.hitstop(0.1);
const retiredAtVictory = [near, far].every(e => e.dead && e.state === 'dead');
if (!g.bossDead || blood.seeds.length || pool.seed) throw Error('The victory should wash away flying seeds and stop existing pools from rising');
g.step(dt, 90);
if (p.dead || p.hp !== 1) throw Error('A copy struck the player after victory');
if (!retiredAtVictory || g.enemies.filter(e => e.kind === 'raktaja').length !== 2) throw Error('Both copies should start their death animations at victory, with no new copies');
return 'Raktabīja’s fall ends a nearby sweep and a distant emergence immediately, and disables every flying seed and waiting pool.';
