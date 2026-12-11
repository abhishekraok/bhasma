// node tools/play.mjs --level 9 --script checks/durgama-whirl.js --query 'skip&norecord' --seed 7
// Overlapping casts can leave six moving whirlwinds on the pan.
const boss = g.boss, p = g.player;
boss.wake();
boss.phase = 2;
boss._whirl();
boss._whirl();
boss._updateWhirls(1 / 60);
if (boss.funnels.filter((f) => f.visible).length !== 6) throw Error('A whirlwind has no visible funnel');

// At the longest game frame, the leading edge can already be touching the player
// when the previous position would still have missed.
const q = boss.whirls[5];
q.t = 1;
q.dir.set(0, 0, 1);
g.tp(q.pos.x, q.pos.z + q.r + p.radius + 0.08);
p.setState('move', 0);
p.invuln = 0;
const hp = p.hp;
boss._updateWhirls(0.05);
if (!q.hit || p.hp >= hp) throw Error('The moving foot missed a player inside its leading edge');

// An untouched funnel surrounds the player as the boss dies. Its last frame is harmless.
const other = boss.whirls[0];
other.t = 1;
g.tp(other.pos.x, other.pos.z);
p.invuln = 0;
boss.die(q.dir);
const finalHp = p.hp;
boss._updateWhirls(0.01);
if (p.hp !== finalHp) throw Error('Dust dealt damage after Durgama fell');
for (let i = 0; i < 24; i++) boss._updateWhirls(1 / 60);
if (boss.whirls.length || boss.funnels.some((f) => f.visible)) throw Error('The dying cast did not disperse');
return 'All six funnels show, the moving foot hits on contact, and the dust disperses harmlessly at victory.';
