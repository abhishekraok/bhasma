// node tools/play.mjs --level 1 --script checks/charge-attack.js --seed 42 --query 'skip&bot&sim&norecord'
// The charged heavy. Held, a plain heavy waits at the top of its wind-up; let go, it lands harder and from further off.
// A tap is the heavy it always was, a roll gets you out, the finisher out of a light does not wait, a charge costs
// stamina you must have, no lunge steps through a shut gate, and the bot, which only presses, never charges.
const p = g.player, foe = g.enemies[0], B = g.bot.ATTACKS, fails = [];
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null; g.input.wantLock = false; g.audio.muted = true;
for (const e of g.enemies.slice(1)) e.dead = e.gone = true;
const tick = (n = 1) => g.step(1 / 60, n), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
const HEAVY = 7, LIGHT = 5, ROLL = 1, FULL = 27 + 48 + 4; // frames: to the top of the wind-up, to a full charge, and a little over
function stand(D) { // D metres in front of a foe that stays where it is and already knows you are there
  for (const b of pad.buttons) b.value = 0;
  key('keyup', 'KeyF'); g.input.virtual = null;
  g.seed(42); g.timers.length = 0; g.stopT = 0;
  foe.spawn = Object.assign({}, foe.spawn, { hold: true }); foe.reset(); foe.aggro = true; g.lock = null;
  p.revive(foe.pos.x, foe.pos.z + D, Math.PI); g.tp(foe.pos.x, foe.pos.z + D); p.lastAtk = null; tick();
}
function finish() { let name = null; for (let i = 0; i < 300 && (p.state === 'attack' || i < 3); i++) { tick(); if (p.state === 'attack') name = p.atkName; } return name; }
function blow(D, frames, start) { // hold the heavy button for so many frames from D metres, then let go
  stand(D); if (start != null) p.stam = start;
  const hp = foe.hp, stam = p.stam;
  pad.buttons[HEAVY].value = 1; tick(frames); const held = { t: p.t, state: p.state };
  pad.buttons[HEAVY].value = 0; let low = p.stam; const name = (() => { let n = null; for (let i = 0; i < 300 && (p.state === 'attack' || i < 3); i++) { tick(); if (p.state === 'attack') n = p.atkName; low = Math.min(low, p.stam); } return n; })();
  return { name, held, dmg: +(hp - foe.hp).toFixed(1), stam: +(stam - low).toFixed(1) };
}
const say = (r) => `${r.name}, ${r.dmg} damage, ${r.stam} stamina`, M = p.dmgMul;

const tap = blow(3.5, 2), tapFar = blow(5, 2), full = blow(5, FULL), part = blow(3.5, 27 + 24), stuck = blow(3.5, 600);
if (tap.name !== 'heavy' || tap.dmg !== B.heavy.dmg * M || tap.stam !== B.heavy.stam) fails.push(`a tapped heavy changed: ${say(tap)}`);
if (tapFar.dmg !== 0) fails.push(`a tapped heavy reached 5 m: ${say(tapFar)}`);
if (full.held.state !== 'attack' || Math.abs(full.held.t - g.bot.CHARGE.at) > 1e-6) fails.push(`a held heavy did not wait at the top of its wind-up: ${full.held.state} at ${full.held.t.toFixed(2)} s`);
if (full.name !== 'charged' || full.dmg !== B.charged.dmg * M || full.stam !== B.heavy.stam + g.bot.CHARGE.stam) fails.push(`a full charge from 5 m: ${say(full)}`);
if (!(part.dmg > tap.dmg && part.dmg < full.dmg && part.stam > tap.stam && part.stam < full.stam)) fails.push(`half a charge is not between the two: ${say(part)}`);
if (stuck.dmg !== B.charged.dmg * M || p.state === 'attack') fails.push(`a heavy held for good did not let go on its own: ${say(stuck)}, now ${p.state}`);

stand(3.5); let hp = foe.hp; // a roll gets you out
pad.buttons[HEAVY].value = 1; tick(50); pad.buttons[ROLL].value = 1; tick(2); pad.buttons[ROLL].value = 0; tick(2);
if (p.state !== 'roll') fails.push(`a roll did not break the hold: ${p.state}`);
pad.buttons[HEAVY].value = 0; finish();
if (foe.hp !== hp) fails.push('the heavy landed after rolling out of the hold');

stand(1.6); // a heavy chained out of a light is the finisher, and that does not wait
pad.buttons[LIGHT].value = 1; tick(2); pad.buttons[LIGHT].value = 0; tick(20);
pad.buttons[HEAVY].value = 1; tick(12);
if (p.atkName !== 'finisher' || p.charge !== -1) fails.push(`out of a light, a held heavy is ${p.atkName} with charge ${p.charge}`);
tick(90); if (p.state === 'attack') fails.push('the finisher waited while the button was held');

stand(5); key('keydown', 'KeyF'); tick(40); // the keyboard charges as the trigger does
if (!(p.charge > 0)) fails.push(`holding F did not charge: ${p.state} ${p.atkName} charge ${p.charge}`);
key('keyup', 'KeyF'); finish();

stand(5); g.input.virtual = { press: ['heavy'] }; tick(40); // the bot presses and never holds
if (p.charge !== -1 || p.atkName !== 'heavy') fails.push(`the bot's heavy charged: ${p.atkName} charge ${p.charge}`);
finish(); g.input.virtual = null;

// a charge you cannot pay for is no charge: the bonus stops where the stamina does
const broke = blow(5, FULL, B.heavy.stam - 4), half = blow(3.5, FULL, B.heavy.stam + g.bot.CHARGE.stam / 2);
if (broke.dmg !== 0 || broke.name !== 'heavy') fails.push(`with no stamina left to charge, a held heavy still reached 5 m: ${say(broke)}`);
if (!(half.dmg > tap.dmg && half.dmg < full.dmg)) fails.push(`with stamina for half a charge, a full hold did ${half.dmg}`);

stand(5); // tap, then press again and hold to queue the next: the first swing is not the one that charges
pad.buttons[HEAVY].value = 1; tick(2); pad.buttons[HEAVY].value = 0; tick(20); pad.buttons[HEAVY].value = 1; tick(12);
if (p.atkName === 'heavy' && p.t < 0.5) fails.push(`a second press charged the tapped heavy: waiting at ${p.t.toFixed(2)} s`);
pad.buttons[HEAVY].value = 0; finish(); finish();

stand(1.6); // the plain heavy after a third light is the same heavy, and charges
for (let i = 0; i < 200 && p.atkName !== 'light3'; i++) { pad.buttons[LIGHT].value = i % 8 < 2 ? 1 : 0; tick(); }
pad.buttons[LIGHT].value = 0;
for (let i = 0; i < 60 && p.t < 0.45; i++) tick(); // late enough in the third light for the press to carry into its combo window
pad.buttons[HEAVY].value = 1;
for (let i = 0; i < 120 && p.atkName !== 'heavy'; i++) tick();
tick(40);
if (p.atkName !== 'heavy' || !(p.charge > 0)) fails.push(`after three lights a held heavy is ${p.atkName} with charge ${p.charge}`);
pad.buttons[HEAVY].value = 0; finish();

stand(5); // at 30 frames a second, a full charge against the shut boss gate stays inside it
const gate = g.level.gate; gate.on = true;
p.revive(0, gate.z0 - 0.6, 0); g.tp(0, gate.z0 - 0.6, 0); p.lastAtk = null; g.step(1 / 30, 1);
pad.buttons[HEAVY].value = 1; g.step(1 / 30, 45); pad.buttons[HEAVY].value = 0;
for (let i = 0; i < 90 && (p.state === 'attack' || i < 3); i++) g.step(1 / 30, 1);
if (p.pos.z > gate.z0) fails.push(`a charged heavy went through the shut gate: at z ${p.pos.z.toFixed(2)}, the gate is at ${gate.z0}`);
gate.on = false;

if (fails.length) throw Error(fails.join('; '));
return `Heavy: tapped ${tap.dmg} for ${tap.stam} stamina and short of 5 m; fully charged ${full.dmg} for ${full.stam} from 5 m; half charged ${part.dmg}. A roll breaks the hold, the finisher does not wait, and the bot never charges.`;
