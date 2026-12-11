// node tools/play.mjs --level 7 --script checks/buffalo.js --seed 42 --query 'skip&bot&sim&norecord'
// The kona is a buffalo and not a boar: taller than you, slower than your run, slow to turn. It sweeps its horns at
// one in front, throws its hind hooves at one behind and knocks him down, and the kick does not reach its flank. When
// it does run, it starts no further off than it can cover.
const p = g.player, L = g.level, fails = [];
g.audio.muted = true; g.input.virtual = { press: [] };
const tick = (n = 1) => g.step(1 / 60, n);
// a kona and a way for it to face with a clear run of 10 m ahead, and room for you to stand behind it and at its flank
const _v = p.pos.clone(), free = (x, z, y, r) => { _v.set(x, y, z); L.resolve(_v, r); return L.inside(x, z, r) && Math.hypot(_v.x - x, _v.z - z) < 0.02 && Math.abs(L.height(x, z) - y) < 0.6; }; // level ground with nothing to push a body aside
const at = (e, a, r) => [e.pos.x + Math.sin(a) * r, e.pos.z + Math.cos(a) * r];
const lane = (e, a) => { for (let r = 0.5; r <= 10; r += 0.5) { const [x, z] = at(e, a, r); if (!free(x, z, e.pos.y, 1.0) || g.enemies.some((o) => o !== e && Math.hypot(o.pos.x - x, o.pos.z - z) < o.radius + 2.5)) return false; } return true; }; // and no other foe to shoulder it aside
const room = (e, a, r) => free(...at(e, a, r), e.pos.y, 0.6);
let k = null, base = 0;
for (const e of g.enemies.filter((x) => x.kind === 'kona')) for (let i = 0; i < 48 && !k; i++) { const a = i * Math.PI / 24; if (lane(e, a) && room(e, a + Math.PI, 2.2) && room(e, a + Math.PI / 2, 2.0) && room(e, a + 125 * Math.PI / 180, 2.2)) { k = e; base = a; } }
if (!k) throw Error('level 7 has no kona with open ground round it');
const D = k.def, charge = D.attacks.find((a) => a.id === 'charge');
if (!(k.height > p.height * 1.1)) fails.push(`the kona stands ${k.height.toFixed(2)} m to your ${p.height}`);
if (!(D.speed < 4.7 * 0.7 && D.turn < 3)) fails.push(`the kona moves at ${D.speed} m/s and turns at ${D.turn} rad/s`);
const gap = () => Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z);
function stand(bearing, dist) { // bearing: radians round from its nose (0 in front, PI behind)
  for (const e of g.enemies) { e.spawn = Object.assign({}, e.spawn, { hold: e !== k }); e.reset(); }
  k.aggro = true; k.setState('fight', 0); k.cd = 0; k.yaw = base;
  const x = k.pos.x + Math.sin(base + bearing) * dist, z = k.pos.z + Math.cos(base + bearing) * dist;
  p.revive(x, z, base + bearing + Math.PI); g.tp(x, z); p.invuln = 0; g.lock = null;
}
function blow(bearing, dist, force, want) { // what it does to one standing there: its own choice, the attack forced on it, or the one it is made to want
  stand(bearing, dist); const hp = p.hp; let id = null, down = false, legs = null, from = null;
  if (force) k.startAttack(force, dist);
  if (want) { k.next = want; k.pickT = 99; }
  for (let i = 0; i < 420; i++) {
    tick(); p.invuln = Math.min(p.invuln, 0);
    if (i === 0 && Math.abs(gap() - dist) > 0.3 && k.state !== 'attack') throw Error(`stood ${dist} m from the kona and was moved to ${gap().toFixed(1)} m`);
    if (k.state === 'attack') { if (!id) from = gap(); id = k.cur.id; } else if (id) break;
    if (p.hp < hp && legs == null) legs = k.rig.P.bl; // how far back the hind legs are when the blow lands
    if (p.state === 'kd') down = true;
  }
  return { id, lost: Math.round(hp - p.hp), down, legs, from };
}
const behind = blow(Math.PI, 2.2), front = blow(0, 2.9), flankKick = blow(Math.PI / 2, 2.0, D.rear);
const aside = blow(125 * Math.PI / 180, 2.2); // behind, but wide of the hooves
const run7 = blow(0, 7, charge), runFar = blow(0, 9.5, null, charge); // its run from 7 m; and from 9.5 m, wanting to run, it must come nearer first
if (behind.id !== 'kick' || !(behind.lost > 0) || !behind.down) fails.push(`behind it: ${behind.id}, lost ${behind.lost}, knocked down ${behind.down}`);
if (behind.id === 'kick' && !(behind.legs < -40)) fails.push(`the kick landed with the hind legs at ${Math.round(behind.legs)} degrees, not yet thrown back`);
if (front.id !== 'horns' || !(front.lost > 0)) fails.push(`in front of it: ${front.id}, lost ${front.lost}`);
if (flankKick.lost) fails.push(`at its flank the kick took ${flankKick.lost}`);
if (aside.id === 'kick' && !aside.lost) fails.push('it kicked at one its hooves could not reach, 125 degrees round at 2.2 m');
if (!(run7.lost > 0)) fails.push(`its run from ${run7.from.toFixed(1)} m took nothing`);
if (runFar.id !== 'charge' || !(runFar.from <= charge.range + 0.1) || !(runFar.lost > 0)) fails.push(`wanting to run at one 9.5 m off: ${runFar.id} begun from ${runFar.from == null ? '?' : runFar.from.toFixed(1)} m, lost ${runFar.lost}`);
g.input.virtual = null;
if (fails.length) throw Error(fails.join('; '));
return `The kona stands ${k.height.toFixed(2)} m, walks at ${D.speed} m/s; behind it you are kicked down (${behind.lost}), in front its horns take ${front.lost}, the kick does not reach the flank, and it runs from ${run7.from.toFixed(1)} m and, 9.5 m off, comes to ${runFar.from.toFixed(1)} m before it runs.`;
