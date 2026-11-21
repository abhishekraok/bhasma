// Plays the level with the playtest bot (src/bot.js) many times per skill and records the results, as the
// baseline an Unreal port has to match. Enemy AI is unseeded, so the baseline is a spread, not one number.
//   npm run bot-baseline -- --runs 20 --parallel 6 [--level 2] [--out checks/bot-baseline.json]
// Level 1 writes checks/bot-baseline.json, level N checks/bot-baseline-lN.json.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { open, root, arg } from './browser.mjs';

const level = +arg('--level', 1);
const runs = +arg('--runs', 20), parallel = +arg('--parallel', 6), outPath = path.resolve(root, arg('--out', level === 1 ? 'checks/bot-baseline.json' : `checks/bot-baseline-l${level}.json`));
const skills = arg('--skills', 'novice,average,good').split(',');
const b = await open();
const jobs = skills.flatMap((skill) => Array.from({ length: runs }, () => skill));
const results = Object.fromEntries(skills.map((s) => [s, []]));
let failed = 0, left = jobs.length;

async function one(skill) {
  const page = await b.page(`?level=${level}&bot`, true);
  try {
    await page.waitForFunction(() => window.__g && window.__g.bot && window.__g.bot.ready, null, { timeout: 120000 });
    await page.evaluate((s) => window.__g.runBot({ skill: s }), skill);
    await page.waitForFunction(() => window.__g.botRun.done, null, { timeout: 45 * 60000, polling: 1000 });
    const r = await page.evaluate(() => { const rep = window.__g.botReport(); return Object.assign(JSON.parse(window.__g.botBrief()), { kills: rep.kills, gameT: rep.gameT, msPerTick: +rep.msPerTick.toFixed(3) }); });
    if (page.errors.length) throw new Error(page.errors[0]);
    results[skill].push(r);
  } catch (e) { failed++; console.error(skill, 'run failed:', e.message); }
  await page.close();
  console.log(`${skill}: ${--left} runs left`);
}
await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, async () => { while (jobs.length) await one(jobs.pop()); }));
await b.close();

const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const range = (a) => { const s = a.filter((x) => x != null); return s.length ? [Math.min(...s), med(s), Math.max(...s)] : null; };
const sum = (o) => Object.values(o || {}).reduce((x, y) => x + y, 0);
const summary = {};
for (const s of skills) {
  const R = results[s], cleared = R.filter((r) => r.sec.bossDead != null);
  summary[s] = {
    runs: R.length, cleared: cleared.length,
    // [min, median, max]
    deaths: range(R.map((r) => r.deaths)),
    clearTime: range(cleared.map((r) => r.sec.bossDead)),
    reachZone1: range(R.map((r) => r.sec[1])), reachZone2: range(R.map((r) => r.sec[2])), reachZone3: range(R.map((r) => r.sec[3])), // level 1: forecourt, kalyani, sanctum
    bossAttempts: range(R.map((r) => r.boss.length)),
    hitsTaken: range(R.map((r) => sum(r.hitsBy))),
    hitsPerSwing: range(R.map((r) => r.feel.swings ? +(r.feel.landed / r.feel.swings).toFixed(2) : null)), // a swing can hit two foes
    kills: range(R.map((r) => r.kills)),
    stuck: R.reduce((n, r) => n + r.stuck.length, 0), nan: R.reduce((n, r) => n + r.nan, 0), outOfBounds: R.reduce((n, r) => n + r.oob, 0),
  };
}
let commit = null; try { commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch {}
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({ commit, level, runsPerSkill: runs, failedRuns: failed, summary, runs: results }, null, 1) + '\n');
console.log(JSON.stringify(summary, null, 1));
process.exit(failed ? 1 : 0);
