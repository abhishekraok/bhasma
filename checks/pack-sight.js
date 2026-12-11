// node tools/play.mjs --level 12 --script checks/pack-sight.js
// Where a level keeps Hard's longer sight to lone foes (levels.js, HARD_SIGHT 'lone', as the fort does): one of a pack,
// looking straight at you, notices you only inside its waking distance, because the whole pack comes for what one of
// them sees. A foe posted alone still sees further. Set to 'none', as the war camp is, no foe does; set to 'all', both do.
g.audio.muted = true;
const p = g.player, fails = [];
if (g.hardSight !== 'lone') throw Error(`level 12 is set to '${g.hardSight}', and this check is for 'lone'`);
// stand `far` waking distances from the foe, in the open, with the foe facing you, and say whether it noticed
function noticed(e, far) {
  for (const x of g.enemies) { x.reset(); x.spawn = Object.assign({}, x.spawn, { hold: x !== e }); }
  const L = g.level, D = (e.spawn.aggroR ?? e.def.aggro) * far, eye = e.pos.clone().setY(e.pos.y + 1.4);
  for (let i = 0; i < 48; i++) { // the first bearing with ground to stand on and nothing between, starting down the path
    const a = i * Math.PI / 24, x = e.pos.x + Math.sin(a) * D, z = e.pos.z + Math.cos(a) * D, y = L.height(x, z);
    if (!L.inside(x, z, 0.8) || Math.abs(y - e.pos.y) > 1.2 || !L.sightClear(eye, eye.clone().set(x, y + 1.3, z))) continue;
    if ((L.shrines || []).some((f) => Math.hypot(x - f.pos.x, z - f.pos.z) < 7)) continue; // by a fire nothing sees far
    e.reset(); e.yaw = a; g.tp(x, z); p.invuln = 9; p.sprinting = false;
    g.step(1 / 60, 6);
    if (Math.hypot(p.pos.x - x, p.pos.z - z) > 0.5) continue; // pushed off the spot: try the next
    return e.aggro;
  }
  throw Error(`nowhere to stand ${far} waking distances from the ${e.kind}`);
}
const plain = (e) => !e.dead && !e.spawn.wait && !e.spawn.ambush && !e.spawn.perch && (e.spawn.aggroR ?? e.def.aggro) > 3;
const packed = g.enemies.find((e) => e.kind === 'bhata' && e.spawn.group != null && plain(e)), lone = g.enemies.find((e) => e.kind === 'sentinel' && e.spawn.group == null && plain(e));
if (!packed || !lone) throw Error('level 12 needs a bhata in a pack and a sentinel posted alone to test with');
const want = (got, should, what) => { if (got !== should) fails.push(`${what}: ${got ? 'noticed' : 'did not notice'}`); };
g.setHard(true);
if (!g.hard) throw Error('the check could not switch Hard on');
want(noticed(packed, 1.15), false, 'a bhata of a pack looking at you from 1.15 waking distances');
want(noticed(packed, 0.9), true, 'a bhata of a pack looking at you from inside its waking distance');
want(noticed(lone, 1.15), true, 'a sentinel posted alone looking at you from 1.15 waking distances');
want(noticed(lone, 1.4), false, 'a sentinel posted alone looking at you from 1.4 waking distances');
g.hardSight = 'none';
want(noticed(lone, 1.15), false, "set to 'none', a sentinel posted alone looking at you from 1.15 waking distances");
want(noticed(lone, 0.9), true, "set to 'none', a sentinel posted alone looking at you from inside its waking distance");
g.hardSight = 'all';
want(noticed(packed, 1.15), true, "set to 'all', a bhata of a pack looking at you from 1.15 waking distances");
g.hardSight = 'lone'; g.setHard(false);
want(noticed(lone, 1.15), false, 'on Normal, a sentinel posted alone looking at you from 1.15 waking distances');
if (fails.length) throw Error(fails.join('; '));
return "On Hard in the fort a bhata of a pack notices you only inside its waking distance, and a sentinel posted alone from 1.15 of its own and not from 1.4; set to 'none' the sentinel does not either, set to 'all' the bhata does too, and on Normal neither.";
