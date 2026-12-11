// node tools/play.mjs --level 6 --script checks/ciksura-parry.js --seed 42 --query 'skip&bot&sim&norecord'
// Cikṣura's sword can be parried and answered with a riposte, though he is a general: his cut and his two cuts.
// His shield bash cannot, and a parry thrown too early takes the blow.
const p = g.player, b = g.enemies.find((e) => e.kind === 'ciksura'), fails = [];
g.audio.muted = true;
if (!b || !b.setMode) throw Error('level 6 has no Cikṣura: ' + [...new Set(g.enemies.map((e) => e.kind))].join(' '));
for (const e of g.enemies) if (e !== b) e.dead = e.gone = true;
const tick = (n = 1) => g.step(1 / 60, n), press = (a) => { g.input.virtual = { press: [a] }; };
function face(id, gap = 2.8) { // sword drawn, three paces off (or `gap`), starting the named attack
  b.reset(); b.setMode('sword'); b.aggro = true; b.invulnerable = false; b.setState('fight', 0); b.yaw = 0;
  p.revive(b.pos.x, b.pos.z + gap, Math.PI); g.tp(b.pos.x, b.pos.z + gap); p.invuln = 0; g.lock = b;
  g.input.virtual = { press: [] }; tick();
  const A = b.def.attacks.find((a) => a.id === id); if (!A) throw Error(`Cikṣura has no ${id}`);
  b.startAttack(A, gap); return A;
}
function meet(id, early = 0, gap) { // flick the shield so the blow lands inside the parry window (or `early` seconds too soon)
  const A = face(id, gap), hp = p.hp;
  for (let i = 0; i < 200 && b.state === 'attack' && b.t < A.act[0][0] - 0.1 - early; i++) tick();
  press('parry');
  for (let i = 0; i < 60 && b.state === 'attack' && p.hp === hp; i++) tick();
  return { state: b.state, hurt: +(hp - p.hp).toFixed(1) };
}
for (const id of ['cut', 'cuts']) {
  const r = meet(id);
  if (r.state !== 'parried' || r.hurt !== 0) { fails.push(`a parry of his ${id}: he is ${r.state}, you lost ${r.hurt}`); continue; }
  const hp = b.hp; press('light');
  for (let i = 0; i < 200 && (p.state !== 'riposte' || i < 2); i++) { tick(); if (p.state === 'riposte') break; }
  if (p.state !== 'riposte') { fails.push(`after parrying his ${id}, a light attack was ${p.state}, not a riposte`); continue; }
  for (let i = 0; i < 200 && p.state === 'riposte'; i++) tick();
  if (!(hp - b.hp >= g.bot.RIPOSTE.dmg * p.dmgMul)) fails.push(`the riposte after his ${id} took ${(hp - b.hp).toFixed(0)} of his health`);
  for (let i = 0; i < 300 && b.state === 'parried'; i++) tick();
  if (b.state === 'parried' || b.dead) fails.push(`after the riposte he is ${b.dead ? 'dead' : 'still open'}`);
}
const early = meet('cuts', 0.4), bash = meet('bash', 0, 1.9);
if (early.state === 'parried' || !(early.hurt > 0)) fails.push(`a parry 0.4 s early: he is ${early.state}, you lost ${early.hurt}`);
if (bash.state === 'parried' || !(bash.hurt > 0)) fails.push(`a parry of his shield bash: he is ${bash.state}, you lost ${bash.hurt}`);
g.input.virtual = null;
if (fails.length) throw Error(fails.join('; '));
return 'Cikṣura: a parry turns his cut and his two cuts and the riposte lands; thrown early it takes the blow, and the shield bash cannot be turned.';
