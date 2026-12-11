// node tools/play.mjs --level 1 --script checks/running-attack.js --seed 42 --query 'skip&bot&sim&norecord'
const p = g.player, foe = g.enemies[0];
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => pad.connected ? [pad] : [], configurable: true });
g.input.virtual = null;
const tick = (frames = 1) => g.step(1 / 60, frames);
const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
const button = (index, down) => { pad.buttons[index].value = Number(down); };
const mouse = (down) => g.input.canvas.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button: 0 }));
g.input.wantLock = false;
const liveFoes = g.enemies.slice(1);
for (const enemy of liveFoes) enemy.dead = enemy.gone = true;

function reset(usePad) {
  key('keyup', 'KeyW'); key('keyup', 'ShiftLeft');
  pad.connected = usePad; pad.axes.fill(0);
  for (const b of pad.buttons) b.value = 0;
  g.seed(42); g.timers.length = 0; g.tokens.clear(); g.stopT = 0;
  foe.reset(); g.lock = null;
  const x = foe.pos.x, z = foe.pos.z + 6.1;
  p.revive(x, z, Math.PI); g.tp(x, z);
  p.lastAtk = null; p.sprintLock = false;
  tick();
}
function sprint(usePad) {
  if (usePad) { pad.axes[1] = -1; button(1, true); }
  else { key('keydown', 'KeyW'); key('keydown', 'ShiftLeft'); }
  for (let i = 0; i < 90 && p.pos.z - foe.pos.z > 3.85; i++) tick();
  const gap = p.pos.z - foe.pos.z;
  if (!p.sprinting || Math.abs(p.vel.z) < 6.0 || gap < 3.7 || gap > 3.85) throw Error('Did not sprint to the opening: ' + gap.toFixed(2));
  return +gap.toFixed(2);
}
function light(usePad) {
  if (usePad) button(5, true); else mouse(true);
  tick();
  if (usePad) button(5, false); else mouse(false);
}
function until(ready, where) {
  for (let i = 0; i < 60 && !ready(); i++) tick();
  if (!ready()) throw Error('Did not reach ' + where);
}
function keyboardSprint() {
  key('keydown', 'KeyW');
  key('keydown', 'ShiftLeft');
}
function keyboardRoll() {
  keyboardSprint();
  key('keydown', 'Space'); tick(); key('keyup', 'Space');
  if (p.state !== 'roll') throw Error('Expected the keyboard roll to start');
}

function approach(usePad) {
  reset(usePad);
  const gap = sprint(usePad), hp = foe.hp, stamina = p.stam;
  light(usePad);
  const attack = p.atkName, spent = +(stamina - p.stam).toFixed(2), sprinting = p.sprinting;
  tick(31);
  return { gap, attack, spent, sprinting, damage: +(hp - foe.hp).toFixed(2) };
}

const controller = approach(true), keyboard = approach(false);
reset(true);
pad.axes[1] = -1;
button(1, true); light(true);
const quickPad = p.atkName;
button(1, false); tick();
reset(false);
keyboardSprint(); light(false);
const quickKeyboard = p.atkName;
reset(false);
keyboardSprint(); tick(3); light(false);
const accelerating = p.atkName;
reset(true);
pad.axes[1] = -1;
button(1, true); tick(4); button(1, false); tick();
const roll = p.state;
reset(false);
keyboardRoll(); tick(16); light(false);
if (p.state !== 'roll' || p.buf !== 'light') throw Error('Expected light to buffer during the roll');
until(() => p.state === 'attack', 'the buffered roll strike');
const rollBuffered = p.atkName;
reset(false);
keyboardRoll();
until(() => p.state === 'move', 'the end of the roll');
tick(2); light(false);
const rollExit = p.atkName;
reset(true);
sprint(true); button(7, true); tick();
const heavy = p.atkName;
reset(false);
sprint(false); key('keyup', 'ShiftLeft'); light(false);
const released = p.atkName;
reset(true);
sprint(true); button(4, true); light(true);
const shield = p.atkName;
reset(true);
sprint(true); p.sprintLock = true; light(true);
const sprintLocked = p.atkName;
reset(true);
sprint(true); p.stam = 0; light(true);
const exhausted = p.state;
reset(true);
sprint(true); light(true); tick(32); light(true); tick(16);
const chain = p.atkName;
reset(false);
light(false); keyboardSprint();
until(() => p.state === 'move', 'the first light attack’s movement cancel');
if (p.lastAtk !== 'light1' || p.lastAtkT !== 0) throw Error('Expected to cancel recovery before the swing finishes');
tick(2); light(false);
const lateChain = p.atkName;

for (const [mode, result] of Object.entries({ controller, keyboard })) {
  if (result.attack !== 'run' || result.spent !== 18 || result.sprinting || result.damage <= 0) {
    throw Error(mode + ' sprint attack: ' + JSON.stringify(result));
  }
}
const ordinary = { quickPad, quickKeyboard, accelerating, rollBuffered, rollExit, released, shield, sprintLocked };
if (Object.values(ordinary).some(attack => attack !== 'light1') || roll !== 'roll' || heavy !== 'heavy'
  || exhausted !== 'move' || chain !== 'light2' || lateChain !== 'light2') {
  throw Error('Other actions: ' + JSON.stringify({ ...ordinary, roll, heavy, exhausted, chain, lateChain }));
}
return { controller, keyboard, ...ordinary, roll, heavy, exhausted, chain, lateChain };
