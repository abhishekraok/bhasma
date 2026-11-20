// Compares bot runs of the C++ simulation (checks/m1-bot.json, written by simcheck) with the web game's
// baseline (checks/bot-baseline.json). Enemy AI is random on both sides, so this is a comparison of spreads:
// for each skill and measure, the C++ median must lie inside the web's 10th..90th percentile band and a
// rank test must not find a shift (p >= 0.001). Writes checks/m1-bot-compare.json; exit 1 on a failure.
//   node tools/bot-compare.mjs [web.json] [cpp.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webPath = path.resolve(root, process.argv[2] || 'checks/bot-baseline.json'), cppPath = path.resolve(root, process.argv[3] || 'checks/m1-bot.json');
const web = JSON.parse(fs.readFileSync(webPath, 'utf8')), cpp = JSON.parse(fs.readFileSync(cppPath, 'utf8'));

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const MEASURES = {
  deaths: (r) => r.deaths, clearTime: (r) => r.sec.bossDead, reachForecourt: (r) => r.sec[1], reachWell: (r) => r.sec[2], reachSanctum: (r) => r.sec[3],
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

const P_MIN = 0.001, STUCK_MAX = 0.03, out = { web: path.relative(root, webPath), cpp: path.relative(root, cppPath), passed: true, failures: [], skills: {} };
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
  if (s.cppStuckRuns / C.length > Math.max(STUCK_MAX, s.webStuckRuns / W.length)) fail(`${skill}: the bot got stuck in ${s.cppStuckRuns} of ${C.length} runs`);
  for (const [name, f] of Object.entries(MEASURES)) {
    const a = W.map(f).filter((x) => x != null), b = C.map(f).filter((x) => x != null);
    const m = s.measures[name] = { web: [quantile(a, 0.1), quantile(a, 0.5), quantile(a, 0.9)], cpp: [quantile(b, 0.1), quantile(b, 0.5), quantile(b, 0.9)], p: +rankTest(a, b).toFixed(4) };
    m.ok = m.cpp[1] >= m.web[0] && m.cpp[1] <= m.web[2] && m.p >= P_MIN;
    if (!m.ok) fail(`${skill} ${name}: C++ median ${m.cpp[1]} against web ${m.web.join(' / ')} (p = ${m.p})`);
  }
}
fs.writeFileSync(path.join(root, 'checks/m1-bot-compare.json'), JSON.stringify(out, null, 1) + '\n');
for (const [skill, s] of Object.entries(out.skills)) {
  console.log(`${skill}: cleared web ${Math.round(s.cleared.web * 100)}% / C++ ${Math.round(s.cleared.cpp * 100)}%, stuck runs ${s.cppStuckRuns} of ${s.cppRuns}`);
  for (const [name, m] of Object.entries(s.measures)) console.log(`  ${name.padEnd(15)} web ${m.web.join(' / ').padEnd(22)} C++ ${m.cpp.join(' / ').padEnd(22)} p ${String(m.p).padEnd(7)} ${m.ok ? 'ok' : 'DIFFERENT'}`);
}
console.log(out.passed ? 'Bot results match the web baseline.' : 'FAILED:\n ' + out.failures.join('\n '));
process.exit(out.passed ? 0 : 1);
