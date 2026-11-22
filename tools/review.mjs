// Reviews one level end to end and prints one summary, for judging a finished level quickly:
//   1. load check (page errors, floating props, frame cost at the start)
//   2. shots/l<N>/sheet.jpg: a contact sheet of nine views along the bot's route, the arena and the boss among them
//   3. bot runs side by side: one whole playthrough at average skill, and the boss alone a few times per skill
//   node tools/review.mjs --level 9 [--boss-runs 2] [--no-bots] [--no-sheet]
import fs from 'node:fs';
import path from 'node:path';
import { open, root, arg } from './browser.mjs';

const has = (n) => process.argv.includes(n);
const level = +arg('--level', 4), bossRuns = +arg('--boss-runs', 2), out = path.resolve(root, `shots/l${level}`);
fs.mkdirSync(out, { recursive: true });
const b = await open();
const ready = (page) => page.waitForFunction(() => window.__g && window.__g.bot && window.__g.bot.ready, null, { timeout: 120000 });
const R = { level };

// ---- 1 + 2: check and contact sheet ----
{
  const page = await b.page(`?level=${level}&skip&bot`, true);
  const logs = []; page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) logs.push(m.text()); });
  try {
    await ready(page);
    R.check = await page.evaluate(() => {
      const g = window.__g; g.audio.muted = true; g.step(1 / 60, 120);
      const gl = g.renderer.getContext(); for (let i = 0; i < 5; i++) { g.step(1 / 60, 1); g.fx.render(); } gl.finish();
      const t0 = performance.now(); for (let i = 0; i < 30; i++) { g.step(1 / 60, 1); g.fx.render(); gl.finish(); }
      const L = g.LV, kinds = {}; for (const e of g.enemies) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
      return { name: L.name, kn: L.kn, boss: g.boss && g.boss.def.name, bossHp: g.boss && g.boss.def.hp, foes: g.enemies.length - 1, kinds, fires: g.level.shrines.map((s) => `${s.id}@${s.pos.x.toFixed(0)},${s.pos.z.toFixed(0)}`),
        pickups: g.level.pickups.map((p) => p.kind), floaters: g.floaters().length, arena: g.level.arena, route: !!L.route, botHook: !!L.bot, hooks: Object.keys(L.hooks || {}), hints: (L.hints || []).length, frameMs: +((performance.now() - t0) / 30).toFixed(1) };
    });
    if (!has('--no-sheet')) {
      const data = await page.evaluate(async () => {
        const g = window.__g, L = g.level, A = L.arena; g.seenArea = [true, true, true];
        // stops along the route's main line (or straight down the level when a level keeps its route elsewhere)
        let pts = (g.LV.route || []).filter((s) => s.go && !s.explore).map((s) => s.go);
        if (pts.length < 4) { pts = []; for (let z = g.LV.start.z; z > A.z + A.r; z -= 6) { let bx = null; for (let x = -40; x <= 40; x += 0.5) if (L.inside(x, z, 0.4) && (bx == null || Math.abs(x) < Math.abs(bx))) bx = x; if (bx != null) pts.push([bx, z]); } }
        const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const stops = [];
        for (let k = 0; k < 7; k++) { const want = (len[len.length - 1] * k) / 6.6; let i = 0; while (i < pts.length - 2 && len[i + 1] < want) i++; const a = pts[i], n = pts[Math.min(pts.length - 1, i + 1)]; stops.push({ x: a[0], z: a[1], yaw: Math.atan2(n[0] - a[0], n[1] - a[1]), pitch: 0.24, label: `route ${a[0].toFixed(0)},${a[1].toFixed(0)}` }); }
        stops.push({ x: A.x, z: A.z + A.r - 1.5, yaw: Math.PI, pitch: 0.3, label: 'arena from its mouth' });
        const bo = g.boss; stops.push({ x: bo.pos.x + (A.x - bo.pos.x) * 0.2 + 0.01, z: bo.pos.z + 7.5, yaw: Math.PI, pitch: 0.12, label: 'the boss, asleep' });
        const TW = 853, TH = 480, c = document.createElement('canvas'); c.width = TW * 3; c.height = TH * 3; const q = c.getContext('2d'); q.font = '20px monospace';
        stops.forEach((s, i) => {
          g.tp(s.x, s.z, s.yaw, s.yaw, s.pitch); g.step(1 / 60, 24); g.fx.render();
          const X = (i % 3) * TW, Y = Math.floor(i / 3) * TH; q.drawImage(g.renderer.domElement, X, Y, TW, TH);
          q.fillStyle = 'rgba(0,0,0,.6)'; q.fillRect(X, Y, 330, 28); q.fillStyle = '#fff'; q.fillText(`${i + 1} ${s.label}`, X + 6, Y + 20);
        });
        return c.toDataURL('image/jpeg', 0.86);
      });
      fs.writeFileSync(path.join(out, 'sheet.jpg'), Buffer.from(data.replace(/^data:[^,]*,/, ''), 'base64'));
      R.sheet = `shots/l${level}/sheet.jpg`;
    }
  } catch (e) { R.checkFailed = e.message; }
  const errs = [...page.errors, ...logs].filter((v, i, a) => a.indexOf(v) === i); if (errs.length) R.pageErrors = errs.slice(0, 8);
  await page.close().catch(() => {});
}

// ---- 3: bots ----
if (!has('--no-bots') && !R.checkFailed) {
  const one = async (opt) => {
    let page = null;
    try {
      page = await b.page(`?level=${level}&skip&bot`, true);
      await ready(page);
      const r = await page.evaluate(async (o) => {
        const g = window.__g; g.audio.muted = true;
        let r = g.runSync(o, 6000); while (typeof r === 'string' && r.startsWith('running')) { await new Promise((y) => setTimeout(y, 0)); r = g.runSync(null, 6000); }
        return JSON.parse(r);
      }, opt);
      if (page.errors.length) r.pageError = page.errors[0];
      return r;
    } catch (e) { return { failed: e.message }; } finally { if (page) await page.close().catch(() => {}); }
  };
  const jobs = [['full average', { skill: 'average' }]];
  for (const s of ['novice', 'average', 'good']) for (let i = 0; i < bossRuns; i++) jobs.push([`boss ${s}`, { skill: s, from: 'boss' }]);
  const res = await Promise.all(jobs.map(async ([name, opt]) => [name, await one(opt)]));
  const line = (r) => r.failed ? 'FAILED ' + r.failed : `${r.done ? 'done' : 'NOT DONE'} t=${r.t}s deaths=${r.deaths}${Object.keys(r.deathsBy || {}).length ? ' ' + JSON.stringify(r.deathsBy) : ''} boss=[${(r.boss || []).join(' | ')}]${(r.stuck || []).length ? ' STUCK ' + JSON.stringify(r.stuck) : ''}${r.nan ? ' NAN' : ''}${r.oob ? ' OOB ' + r.oob : ''}${r.pageError ? ' ERR ' + r.pageError : ''}`;
  R.bots = res.map(([n, r]) => `${n}: ${line(r)}`);
  const full = res[0][1]; if (full && !full.failed) { R.fullSections = full.sec; R.fullHitsBy = full.hitsBy; }
}
await b.close();
console.log(JSON.stringify(R, null, 1));
