// node tools/play.mjs --level 6 --script checks/lock-handoff.js --query 'skip&bot&sim&norecord'
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
const p = g.player, elephant = g.boss, general = g.enemies.find(e => e.kind === 'ciksura');
const tick = (frames = 1) => g.step(1 / 60, frames);
function tap(index) {
  pad.buttons[index].value = 1; tick(); pad.buttons[index].value = 0; tick();
}
function until(ready, where) {
  for (let i = 0; i < 600 && !ready(); i++) tick();
  if (!ready()) throw Error('Did not reach ' + where);
}
function expectLock(target, where) {
  if (g.lock !== target) throw Error('Wrong target ' + where);
}

for (const mode of ['passive', 'manual', 'acquire at threshold', 'unlock on fatal swing']) {
  g.seed(42); g.timers.length = 0; g.tokens.clear(); g.proj.clear(); g.l6rain.clear();
  g.lock = null; g.bossState = 0; g.stopT = 0; g.level.gate.on = false; g.level.setGate(0);
  general.reset(); elephant.reset();
  p.revive(0, -140.499, Math.PI); g.tp(0, -140.499); tick(2);

  pad.axes[1] = -1;
  pad.buttons[11].value = Number(mode === 'acquire at threshold');
  tick(); pad.buttons[11].value = 0;
  if (!elephant.awake) throw Error('Expected to cross the arena threshold on this frame');
  expectLock(null, 'on crossing the threshold');
  until(() => p.pos.z < -143.2, 'manual targeting range');
  pad.axes[1] = 0; tick(2);
  if (mode === 'manual') {
    tap(11); expectLock(general, 'after manual acquire');
    tap(11); expectLock(null, 'after manual unlock');
  }
  tick(95);
  expectLock(mode === 'manual' ? null : general, 'after the first entrance');

  // Start at the last blow of the fight, then let a normal light attack trigger the entrance.
  g.tp(0, general.pos.z + 1.9); tick();
  general.hp = 1;
  tap(5);
  if (mode === 'unlock on fatal swing') {
    until(() => p.t > 0.23, 'the frame before the fatal hit');
    if (general.dead) throw Error('Expected the lethal hit on the next frame');
    pad.buttons[11].value = 1; tick(); pad.buttons[11].value = 0;
    if (!general.dead) throw Error('Expected R3 and the fatal hit on the same frame');
  } else until(() => general.dead, 'the fatal hit');

  until(() => elephant.state === 'enter' && elephant.t >= 3, 'the open pavilion gate');
  if (mode === 'manual') {
    tap(11); expectLock(elephant, 'after choosing the arriving target');
    tap(11); expectLock(null, 'after unlocking during the entrance');
  }
  until(() => elephant.state === 'fight', 'the end of the entrance');
  expectLock(mode === 'manual' || mode === 'unlock on fatal swing' ? null : elephant, 'after the second entrance');
}
return 'Both Level 6 entrances respect manual R3, including the fatal-hit frame, and still acquire automatically when appropriate.';
