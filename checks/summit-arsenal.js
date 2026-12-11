// node tools/play.mjs --level 13 --script checks/summit-arsenal.js --query 'skip&bot&sim&norecord' --seed 42
const b = g.boss;
g.tp(0, -156.3, Math.PI, Math.PI, 0.15);
g.player.invuln = 1e9;
b.wake();
b.phase = 2;
b.invulnerable = false;
b.arm('sword');
b.yaw = 0;
const arsenal = b.moves().find(({ id }) => id === 'arsenal');
b.startAttack(arsenal, 4.2);
const parts = Object.keys(b.W);
function next(t) {
  for (let i = 0; b.t < t && i < 480 && b.state === 'attack'; i++) g.step(1 / 120, 1);
  if (b.state !== 'attack' || b.cur !== arsenal || b.t < t) throw Error(`Arsenal did not reach ${t} seconds`);
}
function only(k) {
  for (const name of parts) {
    const expected = name === k ? b.arsenalGlow : b.ghost;
    if (!expected || b.W[name].mats.some(([mesh]) => mesh.material !== expected)) throw Error(`Wrong material on ${name} at ${b.t.toFixed(2)}s`);
  }
  return b.arsenalGlow.uniforms.heat.value;
}
next(0.06);
const warming = only('sword');
next(0.34);
if (!(warming > 0 && warming < only('sword'))) throw Error('The sword should kindle gradually');
next(0.70);
if (only('sword') !== 1) throw Error('The sword faded during contact');
next(0.76);
if (!(only('sword') > 0 && only('sword') < 1)) throw Error('The sword should cool after its strike');
next(0.94);
if (!(only('mace') > 0 && b.held === 'sword')) throw Error('The mace should light before it moves to the front hand');
next(1.39);
if (only('mace') !== 1 || b.held !== 'mace') throw Error('The mace lost the cue during the handoff');
next(1.76);
if (only('mace') !== 1) throw Error('The mace faded during contact');
next(2.08);
if (!(only('bow') > 0 && b.held === 'mace')) throw Error('The bow should light in the rear hand');
next(2.62);
if (only('bow') !== 1 || b.held !== 'bow') throw Error('The bow lost the cue during the handoff');
g.fx.render();
next(3.3);
only(null);
b.startAttack(arsenal, 4.2);
next(0.3);
only('sword');
b.onPoiseBreak();
g.step(1 / 120, 1);
only(null);
b.reset();
for (const name of parts) {
  if (b.W[name].mats.some(([mesh, original]) => mesh.material !== original)) throw Error('Physical weapons did not return after reset');
}
return 'Sword, mace and bow kindle before their strikes, retain the cue through handoffs, and clear on recovery, stun and reset.';
