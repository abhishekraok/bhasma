// node tools/play.mjs --level 4 --script checks/enemy-sight.js
// What an idle foe notices (note fb-0020). On Hard, one looking straight at you sees you past its waking distance; one
// looking aside, knelt, or lying in the grass does not; and inside the waking distance nothing has changed. On Normal
// none sees past its waking distance.
g.audio.muted = true;
const p = g.player, fails = [];
const pick = (kind, test = () => true) => { const e = g.enemies.find((x) => x.kind === kind && test(x)); if (!e) throw Error(`level 4 has no ${kind} to test with`); return e; };
// stand `far` waking distances from the foe, in the open, with the foe turned `turn` radians away from you, and say whether it noticed
function noticed(e, far, turn) {
  for (const x of g.enemies) { x.reset(); x.spawn = Object.assign({}, x.spawn, { hold: x !== e }); }
  const L = g.level, D = (e.spawn.aggroR ?? e.def.aggro) * far, eye = e.pos.clone().setY(e.pos.y + 1.4);
  for (let i = 0; i < 48; i++) { // the first bearing with ground to stand on and nothing between, starting down the path
    const a = i * Math.PI / 24, x = e.pos.x + Math.sin(a) * D, z = e.pos.z + Math.cos(a) * D, y = L.height(x, z);
    if (!L.inside(x, z, 0.8) || Math.abs(y - e.pos.y) > 1.2 || !L.sightClear(eye, eye.clone().set(x, y + 1.3, z))) continue;
    e.reset(); e.yaw = a + turn; g.tp(x, z); p.invuln = 9; p.sprinting = false;
    g.step(1 / 60, 6);
    if (Math.hypot(p.pos.x - x, p.pos.z - z) > 0.5) continue; // pushed off the spot: try the next
    return e.aggro;
  }
  throw Error(`nowhere to stand ${far} waking distances from the ${e.kind}`);
}
const guard = pick('sentinel'), knelt = pick('preta', (e) => e.spawn.idle === 'kneel'), lying = pick('trinapishacha');
const want = (got, should, what) => { if (got !== should) fails.push(`${what}: ${got ? 'noticed' : 'did not notice'}`); };
g.setHard(false);
want(noticed(guard, 1.15, 0), false, 'on Normal, a sentinel looking at you from 1.15 waking distances');
want(noticed(guard, 0.9, 0), true, 'on Normal, a sentinel looking at you from inside its waking distance');
g.setHard(true);
if (!g.hard) throw Error('the check could not switch Hard on');
want(noticed(guard, 1.15, 0), true, 'a sentinel looking at you from 1.15 waking distances');
want(noticed(guard, 1.4, 0), false, 'a sentinel looking at you from 1.4 waking distances');
want(noticed(guard, 1.15, 1.4), false, 'a sentinel looking aside, from 1.15 waking distances');
want(noticed(guard, 0.9, 1.4), true, 'a sentinel looking aside, from inside its waking distance');
want(noticed(guard, 0.9, 2.6), false, 'a sentinel with its back to you, from 0.9 waking distances');
want(noticed(guard, 0.4, 2.6), true, 'a sentinel with its back to you, from 0.4 waking distances');
want(noticed(knelt, 1.15, 0), false, 'a knelt preta, from 1.15 waking distances');
want(noticed(lying, 1.15, 0), false, 'a piśāca lying in the grass, from 1.15 waking distances');
want(noticed(lying, 0.9, 0), true, 'a piśāca lying in the grass, from inside its waking distance');
// and none notices you at a fire, wherever round it you stand: the longer sight must not undo keepFromFires (enemies.js)
for (const x of g.enemies) x.spawn = Object.assign({}, x.spawn, { hold: false });
for (const f of g.level.shrines) for (let i = 0; i < 8; i++) {
  const a = i * Math.PI / 4, x = f.pos.x + Math.sin(a) * 2.5, z = f.pos.z + Math.cos(a) * 2.5;
  if (!g.level.inside(x, z, 0.5)) continue;
  for (const e of g.enemies) e.reset();
  g.tp(x, z); p.invuln = 9; p.sprinting = false; g.step(1 / 60, 6);
  const woke = g.enemies.filter((e) => e.aggro).map((e) => `a ${e.kind} from ${Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z).toFixed(1)} m`);
  if (woke.length) fails.push(`standing 2.5 m from the ${f.id} fire: ${woke.join(', ')} noticed`);
}
if (fails.length) throw Error(fails.join('; '));
return 'On Hard a sentinel looking at you notices from 1.15 waking distances and not from 1.4, and on Normal not from 1.15; looking aside, knelt or lying in the grass, a foe notices only inside its own; and none notices you 2.5 m from a fire.';
