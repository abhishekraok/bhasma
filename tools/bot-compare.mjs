// Compares bot runs of the C++ simulation (written by simcheck) with the web game's baseline. Enemy AI is
// random on both sides, so this is a comparison of spreads: for each skill and measure, the C++ median must
// lie inside the web's 10th..90th percentile band and a rank test must not find a shift (p >= 0.001).
// Exit 1 on a failure.
//   node tools/bot-compare.mjs [--level 2]
// Level 1 reads checks/bot-baseline.json and checks/m1-bot.json and writes checks/m1-bot-compare.json;
// level N reads checks/bot-baseline-lN.json and checks/lN-bot.json and writes checks/lN-bot-compare.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = process.argv.indexOf('--level'), level = at > 0 ? +process.argv[at + 1] : 1, tag = level === 1 ? 'm1' : `l${level}`;
const webPath = path.resolve(root, level === 1 ? 'checks/bot-baseline.json' : `checks/bot-baseline-l${level}.json`), cppPath = path.resolve(root, `checks/${tag}-bot.json`);
if (!fs.existsSync(webPath)) { console.error(`No web baseline for level ${level} (${path.relative(root, webPath)}): run \`npm run bot-baseline -- --level ${level} --runs 200\`.`); process.exit(1); }
if (!fs.existsSync(cppPath)) { console.error(`No C++ bot runs for level ${level} (${path.relative(root, cppPath)}): run simcheck with --level ${level} --bot 200.`); process.exit(1); }
const web = JSON.parse(fs.readFileSync(webPath, 'utf8')), cpp = JSON.parse(fs.readFileSync(cppPath, 'utf8'));

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const ZONES = level === 1 ? ['reachForecourt', 'reachWell', 'reachSanctum'] : level === 2 ? ['reachManor', 'reachStair', 'reachSummit'] : ['reachZone1', 'reachZone2', 'reachZone3'];
const MEASURES = {
  deaths: (r) => r.deaths, clearTime: (r) => r.sec.bossDead, [ZONES[0]]: (r) => r.sec[1], [ZONES[1]]: (r) => r.sec[2], [ZONES[2]]: (r) => r.sec[3],
  bossAttempts: (r) => r.boss.length, hitsTaken: (r) => sum(r.hitsBy), kills: (r) => r.kills,
};
const quantile = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };
const erf = (x) => { const t = 1 / (1 + 0.3275911 * x); return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); };
// Mann-Whitney U, two-sided, normal approximation with tie correction
function rankTest(a, b) {
  const all = a.map((v) => [v, 0]).concat(b.map((v) => [v, 1])).sort((x, y) => x[0] - y[0]), n = all.length;
  let ra = 0, ties = 0;
  for (let i = 0; i < n;) { let j = i; while (j < n && all[j][0] === all[i][0]) j++; const r = (i + j + 1) / 2; for (let k = i; k < j; k++) if (all[k][1] === 0) ra += r; ties += (j - i) ** 3 - (j - i); i = j; }
  const n1 = a.length, n2 = b.length, sd = Math.sqrt(n1 * n2 / 12 * ((n + 1) - ties / (n * (n - 1))));
  const z = sd ? (ra - n1 * (n1 + 1) / 2 - n1 * n2 / 2) / sd : 0;
  return 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)));
}

// One-sided test that a happens more often in n1 tries than b in n2 (pooled normal approximation): the p-value.
function moreOften(a, n1, b, n2) {
  const p = (a + b) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)), z = se ? (a / n1 - b / n2) / se : 0;
  return z <= 0 ? 1 : 0.5 * (1 - erf(z / Math.SQRT2));
}

// The bot may get stuck: the web bot does too (level 1 in 1% of runs, level 2 in 4%, always at the same spots).
// The C++ bot fails this check when it is stuck in more than 3% of runs and more often than the web bot beyond chance.
const P_MIN = 0.001, STUCK_MAX = 0.03, STUCK_P = 0.01, out = { web: path.relative(root, webPath), cpp: path.relative(root, cppPath), passed: true, failures: [], skills: {} };
const fail = (m) => { out.passed = false; out.failures.push(m); };
for (const skill of Object.keys(web.runs)) {
  const W = web.runs[skill], C = (cpp.runs || {})[skill];
  if (!C || !C.length) { fail(`${skill}: no C++ runs`); continue; }
  const cleared = (R) => R.filter((r) => r.sec.bossDead != null).length / R.length;
  const s = out.skills[skill] = { webRuns: W.length, cppRuns: C.length, cleared: { web: cleared(W), cpp: cleared(C) }, measures: {} };
  s.cppStuckRuns = C.filter((r) => r.stuck.length).length; s.webStuckRuns = W.filter((r) => r.stuck.length).length;
  s.cppNaN = C.reduce((n, r) => n + r.nan, 0); s.cppOutOfBounds = C.reduce((n, r) => n + r.oob, 0);
  if (s.cleared.cpp < s.cleared.web - 0.05) fail(`${skill}: clears ${Math.round(s.cleared.cpp * 100)}% of runs, web ${Math.round(s.cleared.web * 100)}%`);
  if (s.cppNaN || s.cppOutOfBounds) fail(`${skill}: NaN or out-of-bounds positions`);
  s.stuckP = +moreOften(s.cppStuckRuns, C.length, s.webStuckRuns, W.length).toFixed(4);
  if (s.cppStuckRuns / C.length > STUCK_MAX && s.stuckP < STUCK_P) fail(`${skill}: the bot got stuck in ${s.cppStuckRuns} of ${C.length} runs, the web bot in ${s.webStuckRuns} of ${W.length} (p = ${s.stuckP})`);
  for (const [name, f] of Object.entries(MEASURES)) {
    const a = W.map(f).filter((x) => x != null), b = C.map(f).filter((x) => x != null);
    const m = s.measures[name] = { web: [quantile(a, 0.1), quantile(a, 0.5), quantile(a, 0.9)], cpp: [quantile(b, 0.1), quantile(b, 0.5), quantile(b, 0.9)], p: +rankTest(a, b).toFixed(4) };
    m.ok = m.cpp[1] >= m.web[0] && m.cpp[1] <= m.web[2] && m.p >= P_MIN;
    if (!m.ok) fail(`${skill} ${name}: C++ median ${m.cpp[1]} against web ${m.web.join(' / ')} (p = ${m.p})`);
  }
}
fs.writeFileSync(path.join(root, `checks/${tag}-bot-compare.json`), JSON.stringify(out, null, 1) + '\n');
for (const [skill, s] of Object.entries(out.skills)) {
  console.log(`${skill}: cleared web ${Math.round(s.cleared.web * 100)}% / C++ ${Math.round(s.cleared.cpp * 100)}%, stuck runs web ${s.webStuckRuns} of ${s.webRuns} / C++ ${s.cppStuckRuns} of ${s.cppRuns} (p ${s.stuckP})`);
  for (const [name, m] of Object.entries(s.measures)) console.log(`  ${name.padEnd(15)} web ${m.web.join(' / ').padEnd(22)} C++ ${m.cpp.join(' / ').padEnd(22)} p ${String(m.p).padEnd(7)} ${m.ok ? 'ok' : 'DIFFERENT'}`);
}
console.log(out.passed ? 'Bot results match the web baseline.' : 'FAILED:\n ' + out.failures.join('\n '));
process.exit(out.passed ? 0 : 1);
