// node tools/play.mjs --level 9 --script checks/hard-mode.js --query 'norecord'
// The start menu's Difficulty row. Hard makes a blow that lands take more and leaves the kamandalu one mouthful short;
// a blocked blow costs what it always did; Normal puts everything back; and the choice is kept for the next visit.
// Played at Banashankari, which starts you with less than a full kamandalu: the switch must leave that start alone.
g.audio.muted = true;
const menu = document.getElementById('tmenu'), p = g.player, fails = [];
const row = () => { const el = [...menu.querySelectorAll('.mi')].find((e) => e.innerText.trim().toLowerCase().startsWith('difficulty')); if (!el) throw Error(`The start menu has no Difficulty row: ${menu.innerText.replace(/\s+/g, ' ')}`); return el; };
const kept = () => { try { return JSON.parse(localStorage.getItem('bhasma.settings') || '{}').hard === true; } catch { return false; } };
const strike = (guard) => { // a ten-point blow from the front
  p.revive(p.pos.x, p.pos.z, p.yaw); p.invuln = 0; p.guarding = guard;
  const stam = p.stam, res = p.takeHit({ dmg: 10, dir: p.vel.clone().set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), kb: 0 }); p.guarding = false;
  return { res, lost: +(p.maxHp - p.hp).toFixed(2), spent: +(stam - p.stam).toFixed(2) };
};
const full = p.somaMax, start = p.soma; // read before any test blow: revive() fills the kamandalu
if (!(start < full)) fails.push(`Banashankari should start short of a full kamandalu, not ${start} of ${full}`);
if (g.hard || !/normal/i.test(row().innerText)) fails.push(`a first visit is not on Normal: ${row().innerText}`);

row().click(); await sleep(120);
if (!g.hard || !/hard/i.test(row().innerText)) fails.push(`the row did not switch to Hard: ${row().innerText}`);
if (p.somaMax !== full - 1 || p.soma !== Math.min(start, full - 1)) fails.push(`on Hard the kamandalu holds ${p.soma} of ${p.somaMax}, not ${Math.min(start, full - 1)} of ${full - 1}`);
if (!kept()) fails.push('Hard was not kept for the next visit');
const hard = strike(false), blocked = strike(true);
if (hard.res !== 'hit' || !(hard.lost > 10) || hard.lost !== +(10 * g.hurtMul).toFixed(2)) fails.push(`on Hard a ten-point blow: ${hard.res}, took ${hard.lost} (weight ${g.hurtMul})`);
if (blocked.res !== 'blocked' || blocked.lost !== 0 || blocked.spent !== 11) fails.push(`on Hard a blocked ten-point blow: ${blocked.res}, took ${blocked.lost}, stamina spent ${blocked.spent}`);

row().click(); await sleep(120);
if (g.hard || p.somaMax !== full || p.soma !== start || kept()) fails.push(`back on Normal: hard ${g.hard}, kamandalu ${p.soma} of ${p.somaMax} (was ${start} of ${full}), kept ${kept()}`);
const plain = strike(false);
if (plain.res !== 'hit' || plain.lost !== 10) fails.push(`on Normal a ten-point blow: ${plain.res}, took ${plain.lost}`);

g.state = 'play'; row().click(); await sleep(120); g.state = 'title'; // once play has begun the row is dead, though the fading menu still takes a click
if (g.hard || kept()) fails.push('the Difficulty row still worked after play began');
p.revive(p.pos.x, p.pos.z, p.yaw); p.soma = start;
if (fails.length) throw Error(fails.join('; '));
return `Difficulty: a ten-point blow takes ${plain.lost} on Normal and ${hard.lost} on Hard, the kamandalu starts at ${start} of ${full} and ${Math.min(start, full - 1)} of ${full - 1}, a blocked blow costs the same, and the choice is kept.`;
