// node tools/play.mjs --level 7 --script checks/buffalo.js --seed 42 --query 'skip&bot&sim&norecord'
// The kona is a buffalo and not a boar: taller than you, slower than your run, slow to turn. It sweeps its horns at
// one in front, throws its hind hooves at one behind and knocks him down, and the kick does not reach its flank.
const p = g.player, k = g.enemies.find((e) => e.kind === 'kona'), fails = [];
if (!k) throw Error('level 7 has no kona');
g.audio.muted = true; g.input.virtual = { press: [] };
const D = k.def, tick = (n = 1) => g.step(1 / 60, n);
if (!(k.height > p.height * 1.1)) fails.push(`the kona stands ${k.height.toFixed(2)} m to your ${p.height}`);
if (!(D.speed < 4.7 * 0.7 && D.turn < 3)) fails.push(`the kona moves at ${D.speed} m/s and turns at ${D.turn} rad/s`);
function stand(bearing, dist) { // bearing: radians round from its nose (0 in front, PI behind)
  for (const e of g.enemies) { e.spawn = Object.assign({}, e.spawn, { hold: e !== k }); e.reset(); }
  k.aggro = true; k.setState('fight', 0); k.cd = 0; k.yaw = 0;
  const x = k.pos.x + Math.sin(bearing) * dist, z = k.pos.z + Math.cos(bearing) * dist;
  p.revive(x, z, bearing + Math.PI); g.tp(x, z); p.invuln = 0; g.lock = null;
}
function blow(bearing, dist, force) { // what it does to one standing there: its own choice, or the attack given
  stand(bearing, dist); const hp = p.hp; let id = null, down = false, legs = null;
  if (force) k.startAttack(force, dist);
  for (let i = 0; i < 240; i++) {
    tick(); p.invuln = Math.min(p.invuln, 0);
    if (k.state === 'attack') id = k.cur.id; else if (id) break;
    if (p.hp < hp && legs == null) legs = k.rig.P.bl; // how far back the hind legs are when the blow lands
    if (p.state === 'kd') down = true;
  }
  return { id, lost: Math.round(hp - p.hp), down, legs };
}
const behind = blow(Math.PI, 2.2), front = blow(0, 2.9), flankKick = blow(Math.PI / 2, 2.0, D.rear);
const aside = blow(125 * Math.PI / 180, 2.2), run = blow(0, 7, D.attacks.find((a) => a.id === 'charge')); // behind but wide of the hooves; and its run from near the far end of where it is chosen
if (behind.id !== 'kick' || !(behind.lost > 0) || !behind.down) fails.push(`behind it: ${behind.id}, lost ${behind.lost}, knocked down ${behind.down}`);
if (behind.id === 'kick' && !(behind.legs < -40)) fails.push(`the kick landed with the hind legs at ${Math.round(behind.legs)} degrees, not yet thrown back`);
if (front.id !== 'horns' || !(front.lost > 0)) fails.push(`in front of it: ${front.id}, lost ${front.lost}`);
if (flankKick.lost) fails.push(`at its flank the kick took ${flankKick.lost}`);
if (aside.id === 'kick' && !aside.lost) fails.push('it kicked at one its hooves could not reach, 125 degrees round at 2.2 m');
if (run.id !== 'charge' || !(run.lost > 0)) fails.push(`from 7 m in front: ${run.id}, lost ${run.lost}`);
g.input.virtual = null;
if (fails.length) throw Error(fails.join('; '));
return `The kona stands ${k.height.toFixed(2)} m, walks at ${D.speed} m/s; behind it you are kicked down (${behind.lost}), in front its horns take ${front.lost}, and the kick does not reach the flank.`;
