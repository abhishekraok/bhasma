// Runs the game in headless Edge and does one thing with it, for checking a level without a visible browser.
// Each call serves the source as it is on disk right now (its own Vite server), so there is nothing to reload.
//
//   node tools/play.mjs --level 4 --check                      loads, steps two seconds, reports errors and floating props
//   node tools/play.mjs --level 4 --map                        saves shots/l4/map.jpg: the walkable ground from above
//   node tools/play.mjs --level 4 --tour "0,5 0,-20,180 9,-53,90,0.4"   a screenshot at each x,z[,yawDeg[,pitch]]
//   node tools/play.mjs --level 4 --bot average                a whole playthrough by the playtest bot
//   node tools/play.mjs --level 4 --bot novice --from boss     the boss alone, starting at the last fire
//   node tools/play.mjs --level 4 --bot average --from 12      from route step 12 (or a fire's id, or x,z: -3,-40)
//   node tools/play.mjs --level 4 --bot average --seed 7       the same seed plays the same run every time
//   node tools/play.mjs --level 4 --script my.js               runs my.js inside the page and prints what it returns
//
// In a script: `g` is the game (window.__g, see the test hooks at the end of src/main.js and src/bot.js);
// `await snap('name')` saves shots/l<N>/name.jpg of what is on screen; `await bot({ skill, from })` plays the bot
// to the end and returns its summary; `await map()`; `await frameMs()` (cost of a frame where you stand);
// `await resize(width, height)`; `await sleep(ms)`; `return x` prints x. --out changes the folder,
// --query the URL flags (default "skip&bot"), --timeout the limit in seconds (default 900).
import fs from 'node:fs';
import path from 'node:path';
import { open, root, arg } from './browser.mjs';
import { READY_MS, botReady, runBot } from './bot-run.mjs';

const has = (n) => process.argv.includes(n);
const level = +arg('--level', 1), out = path.resolve(root, arg('--out', `shots/l${level}`));
const timeout = +arg('--timeout', 900) * 1000;
let body = null, query = arg('--query', 'skip&bot');
const seed = arg('--seed', null); if (seed != null) query += '&seed=' + seed; // scripts start from it too

if (has('--script')) body = fs.readFileSync(path.resolve(arg('--script')), 'utf8');
else if (has('--bot')) {
  const f = arg('--from', ''), from = /^\d+$/.test(f) ? +f : /^-?[\d.]+,-?[\d.]+$/.test(f) ? f.split(',').map(Number) : f;
  const opt = { skill: arg('--bot', 'average'), ...(f ? { from } : {}), ...(seed != null ? { seed: +seed } : {}) };
  body = `return await bot(${JSON.stringify(opt)});`;
} else if (has('--tour')) {
  const stops = arg('--tour', '').split(/[\s;]+/).filter(Boolean).map((s) => s.split(',').map(Number));
  body = `const out = []; let i = 0; g.seenArea = [true, true, true]; // no area banner across the view
    for (const [x, z, yaw = 180, pitch = 0.24] of ${JSON.stringify(stops)}) { const a = yaw * Math.PI / 180; g.tp(x, z, a, a, pitch); g.shot(30); out.push(await snap('tour-' + (++i))); }
    return out;`;
} else if (has('--map')) body = 'return await map();';
else body = `g.step(1 / 60, 120);
    const fl = g.floaters ? g.floaters() : null;
    return { level: g.LV.id, name: g.LV.name, enemies: g.enemies.length, kinds: [...new Set(g.enemies.map((e) => e.kind))], shrines: g.level.shrines.map((s) => s.id), pickups: g.level.pickups.length,
      floaters: fl, player: [g.player.pos.x, g.player.pos.y, g.player.pos.z].map((v) => +v.toFixed(2)), frameMs: await frameMs() };`;

fs.mkdirSync(out, { recursive: true });
const b = await open();
const page = await b.page(`?level=${level}&${query}`, true);
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) logs.push(m.text()); }); // (this server has no /api: the game's note inbox answers 404 here)
let code = 0;
try {
  if (/\bbot\b/.test(query)) await botReady(page);
  else await page.waitForFunction(() => window.__g, null, { timeout: READY_MS });
  await page.exposeFunction('__resize', (width, height) => page.setViewportSize({ width, height }));
  await page.exposeFunction('__snap', async (name) => { const f = path.join(out, String(name).replace(/[^\w.-]/g, '_') + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); return path.relative(root, f).replace(/\\/g, '/'); });
  const run = page.evaluate(async ({ src, botSource }) => {
    const g = window.__g; g.audio.muted = true;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const snap = async (name) => { g.fx.render(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return window.__snap(name); };
    const bot = new Function(`return (${botSource})`)();
    // the walkable ground from above: height as shade, fires, keepsakes, foes by first letter, the boss ring
    const map = async () => {
      const L = g.level; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let z = 60; z >= -420; z -= 1) for (let x = -120; x <= 120; x += 1) if (L.inside(x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      x0 -= 6; x1 += 6; z0 -= 6; z1 += 6;
      const k = Math.min(8, 1180 / (z1 - z0), 660 / (x1 - x0)), W = Math.ceil((z1 - z0) * k), H = Math.ceil((x1 - x0) * k); // the level runs toward -z: draw that left to right
      const c = document.createElement('canvas'); c.width = W; c.height = H; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#111';
      const q = c.getContext('2d'), px = (z) => (z1 - z) * k, py = (x) => (x - x0) * k;
      let h0 = 1e9, h1 = -1e9; const cells = [];
      for (let z = z1; z >= z0; z -= 1 / k * 2) for (let x = x0; x <= x1; x += 1 / k * 2) { if (!L.inside(x, z)) continue; const h = L.height(x, z); h0 = Math.min(h0, h); h1 = Math.max(h1, h); cells.push([x, z, h]); }
      for (const [x, z, h] of cells) { const t = (h - h0) / Math.max(0.01, h1 - h0), v = Math.round(60 + t * 150); q.fillStyle = `rgb(${v},${v},${Math.round(v * 0.85)})`; q.fillRect(px(z), py(x), 2.2, 2.2); }
      q.font = '12px monospace'; q.textBaseline = 'middle';
      for (let z = Math.ceil(z0 / 20) * 20; z <= z1; z += 20) { q.fillStyle = '#555'; q.fillRect(px(z), 0, 1, H); q.fillStyle = '#9a9'; q.fillText('z ' + z, px(z) + 3, 8); }
      for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) { q.fillStyle = '#444'; q.fillRect(0, py(x), W, 1); q.fillStyle = '#9a9'; q.fillText('x ' + x, 3, py(x) - 7); }
      const dot = (x, z, col, label, r = 4) => { q.fillStyle = col; q.beginPath(); q.arc(px(z), py(x), r, 0, 7); q.fill(); if (label) { q.fillStyle = '#fff'; q.fillText(label, px(z) + r + 2, py(x)); } };
      for (const s of L.shrines) dot(s.pos.x, s.pos.z, '#ff9a3a', 'fire:' + s.id, 6);
      for (const p of L.pickups) dot(p.pos.x, p.pos.z, '#5fd0ff', p.kind);
      for (const e of g.enemies) dot(e.spawn.x, e.spawn.z, e.def.boss ? '#ff3030' : '#e05050', e.def.boss ? 'BOSS' : e.kind.slice(0, 3), e.def.boss ? 8 : 3);
      if (L.arena) { q.strokeStyle = '#ff5050'; q.beginPath(); q.arc(px(L.arena.z), py(L.arena.x), L.arena.r * k, 0, 7); q.stroke(); }
      dot(g.LV.start.x, g.LV.start.z, '#60ff60', 'start', 5);
      const bg = document.createElement('div'); bg.style.cssText = 'position:fixed;inset:0;z-index:98;background:#111'; document.body.appendChild(bg);
      document.body.appendChild(c); const f = await window.__snap('map'); c.remove(); bg.remove();
      return { file: f, x: [x0, x1], z: [z1, z0], height: [+h0.toFixed(1), +h1.toFixed(1)], note: 'left = start (high z), right = boss (low z); up = -x, down = +x' };
    };
    // what one frame costs where the player stands: tick + render + wait for the GPU, in ms (1280x720 here)
    const frameMs = async (n = 30) => { const gl = g.renderer.getContext(); for (let i = 0; i < 5; i++) { g.step(1 / 60, 1); g.fx.render(); } gl.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) { g.step(1 / 60, 1); g.fx.render(); gl.finish(); } return +((performance.now() - t0) / n).toFixed(1); };
    const resize = async (width, height) => { await window.__resize(width, height); await new Promise(requestAnimationFrame); };
    const fn = new (Object.getPrototypeOf(async function () {}).constructor)('g', 'snap', 'bot', 'sleep', 'map', 'frameMs', 'resize', src);
    return await fn(g, snap, bot, sleep, map, frameMs, resize);
  }, { src: body, botSource: runBot.toString() });
  const res = await Promise.race([run, new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${timeout / 1000}s`)), timeout))]);
  console.log(typeof res === 'string' ? res : JSON.stringify(res, null, 1));
} catch (e) { code = 1; console.error('FAILED:', e.message); }
const errs = [...page.errors, ...logs].filter((v, i, a) => a.indexOf(v) === i);
if (errs.length) { code = 1; console.error('PAGE ERRORS:\n' + errs.slice(0, 12).join('\n')); }
await page.close().catch(() => {});
await b.close();
process.exit(code);
