// node tools/play.mjs --level 4 --script checks/hard-mode.js --query 'norecord'
// The start menu's Difficulty row. Hard makes a blow that lands take more and leaves the kamandalu one mouthful short;
// a blocked blow costs what it always did; Normal puts everything back; and the choice is kept for the next visit.
g.audio.muted = true;
const menu = document.getElementById('tmenu'), p = g.player, fails = [];
const row = () => { const el = [...menu.querySelectorAll('.mi')].find((e) => e.innerText.trim().toLowerCase().startsWith('difficulty')); if (!el) throw Error(`The start menu has no Difficulty row: ${menu.innerText.replace(/\s+/g, ' ')}`); return el; };
const kept = () => { try { return JSON.parse(localStorage.getItem('bhasma.settings') || '{}').hard === true; } catch { return false; } };
const blow = () => { // a ten-point blow from the front, on an open guard: what it takes off
  p.revive(p.pos.x, p.pos.z, p.yaw); p.invuln = 0; p.guarding = false;
  const res = p.takeHit({ dmg: 10, dir: p.vel.clone().set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), kb: 0 });
  if (res !== 'hit') fails.push(`the test blow did not land (${res})`);
  return +(p.maxHp - p.hp).toFixed(2);
};
const full = p.somaMax, plain = blow();
if (g.hard || !/normal/i.test(row().innerText)) fails.push(`a first visit is not on Normal: ${row().innerText}`);
if (plain !== 10) fails.push(`on Normal a ten-point blow took ${plain}`);

row().click(); await sleep(120);
const hard = blow();
if (!g.hard || !/hard/i.test(row().innerText)) fails.push(`the row did not switch to Hard: ${row().innerText}`);
if (!(hard > 10 && hard === +(10 * g.hurtMul).toFixed(2))) fails.push(`on Hard a ten-point blow took ${hard} (weight ${g.hurtMul})`);
if (p.somaMax !== full - 1 || p.soma !== full - 1) fails.push(`on Hard the kamandalu holds ${p.soma} of ${p.somaMax}, not ${full - 1}`);
if (!kept()) fails.push('Hard was not kept for the next visit');
p.revive(p.pos.x, p.pos.z, p.yaw); p.invuln = 0; p.guarding = true; const st0 = p.stam; // the shield takes the same blow
const res = p.takeHit({ dmg: 10, dir: p.vel.clone().set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), kb: 0 }); p.guarding = false;
if (res !== 'blocked' || p.hp !== p.maxHp || +(st0 - p.stam).toFixed(2) !== 11) fails.push(`on Hard a blocked ten-point blow: ${res}, health ${p.hp}/${p.maxHp}, stamina spent ${(st0 - p.stam).toFixed(2)}`);

row().click(); await sleep(120);
const back = blow();
if (g.hard || back !== 10 || p.somaMax !== full || kept()) fails.push(`back on Normal: hard ${g.hard}, blow ${back}, kamandalu ${p.somaMax} of ${full}, kept ${kept()}`);
p.revive(p.pos.x, p.pos.z, p.yaw);
if (fails.length) throw Error(fails.join('; '));
return `Difficulty: a ten-point blow takes ${plain} on Normal and ${hard} on Hard, the kamandalu holds ${full} and ${full - 1}, a blocked blow costs the same, and the choice is kept.`;
