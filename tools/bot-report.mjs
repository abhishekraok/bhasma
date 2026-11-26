// Compare repeated headless playtests with the web game's committed difficulty baseline.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { open, root } from './browser.mjs';
import { botReady, runBot } from './bot-run.mjs';
import { clearRateTest, quantile, rankTest } from './bot-stats.mjs';

const skills = ['novice', 'average', 'good', 'owner'];
const measures = {
  deaths: 'Deaths',
  clearTime: 'Clear time (s)',
  bossAttempts: 'Boss attempts',
  hitsTaken: 'Hits taken',
};

function positiveInteger(value, option) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new Error(`--${option} must be a positive integer`);
  return number;
}

function band(values) {
  if (!values.length) return '—';
  const sorted = values.slice().sort((a, b) => a - b);
  const center = (sorted.length - 1) / 2;
  const middle = (sorted[Math.floor(center)] + sorted[Math.ceil(center)]) / 2;
  return `${+middle.toFixed(1)} [${quantile(values, 0.1)}–${quantile(values, 0.9)}]`;
}

function show(levels, results, baseline) {
  // Control the false alarm rate across all levels and metrics in one report.
  const cutoff = 0.05 / (levels.length * (1 + Object.keys(measures).length));
  const table = levels.map(({ id, name }) => {
    const current = results[id], base = baseline?.[id];
    const shifts = [];
    const cell = (current, base) => base === undefined ? current : `${base} → ${current}`;
    const clearRate = (wins, n) => `${Math.round(100 * wins / n)}% (${wins}/${n})`;
    const wins = current.filter((run) => run.clearTime !== null).length;
    const baseWins = base?.filter((run) => run.clearTime !== null).length;
    if (base && clearRateTest(wins, current.length, baseWins, base.length) < cutoff) shifts.push('Clear rate');
    const row = {
      Level: `${id}. ${name}`,
      'Clear rate': cell(clearRate(wins, current.length), base && clearRate(baseWins, base.length)),
    };
    for (const [key, label] of Object.entries(measures)) {
      const a = current.map((run) => run[key]).filter((n) => n !== null);
      const b = base?.map((run) => run[key]).filter((n) => n !== null);
      if (a.length >= 5 && b?.length >= 5 && rankTest(a, b) < cutoff) shifts.push(label);
      row[label] = cell(band(a), b && band(b));
    }
    row.Shift = base ? shifts.join(', ') || '—' : baseline ? 'No baseline' : '—';
    return row;
  });
  console.table(table);
}

async function collect(browser, levels, trials, parallel, skill, mode) {
  const jobs = Array.from({ length: trials }, () => levels).flat();
  const results = Object.fromEntries(levels.map(({ id }) => [id, []]));
  const errors = [];
  let next = 0, finished = 0;
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, async () => {
    while (!errors.length && next < jobs.length) {
      const { id } = jobs[next++];
      let page;
      const timer = new AbortController();
      try {
        page = await browser.page(`?level=${id}&skip&bot&sim`);
        await botReady(page);
        const loaded = await page.evaluate(() => window.__g.LV.id);
        if (loaded !== id) throw new Error(`loaded level ${loaded}`);
        const opt = mode === 'boss' ? { skill, from: 'boss' } : { skill };
        const brief = await Promise.race([
          page.evaluate(runBot, opt),
          delay(15 * 60_000, null, { signal: timer.signal }).then(() => { throw new Error('browser run timed out'); }),
        ]);
        if (page.errors.length) throw new Error(page.errors[0]);
        if (!brief.done || brief.nan) throw new Error('invalid bot result');
        const counts = await page.evaluate(() => ({
          hitsTaken: window.__g.player.stats.hitsTaken,
          inProgress: Number(Boolean(window.__g.botRun.att)),
        }));
        results[id].push({
          deaths: brief.deaths,
          clearTime: brief.sec.bossDead ?? null,
          bossAttempts: brief.boss.length + counts.inProgress,
          hitsTaken: counts.hitsTaken,
        });
        if (++finished % levels.length === 0) console.error(`${finished}/${jobs.length} trials complete`);
      } catch (error) {
        errors.push(`Level ${id}: ${error.message}`);
      } finally {
        timer.abort();
        if (page) await page.close().catch(() => {});
      }
    }
  }));
  if (errors.length) throw new Error(errors.join('\n'));
  return results;
}

async function main() {
  const { values } = parseArgs({ options: {
    skill: { type: 'string', default: 'average' },
    runs: { type: 'string', default: '20' },
    parallel: { type: 'string', default: String(Math.min(10, os.availableParallelism?.() ?? os.cpus().length)) },
    baseline: { type: 'string' },
    boss: { type: 'boolean' },
    record: { type: 'boolean' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log(`npm run bot-report -- [--skill ${skills.join('|')}] [--boss] [--runs N] [--parallel N] [--record] [--baseline PATH]`);
    return;
  }
  const { skill, record } = values;
  if (!skills.includes(skill)) throw new Error(`Unknown skill "${skill}". Use ${skills.join(', ')}.`);
  const trials = positiveInteger(values.runs, 'runs');
  const parallel = positiveInteger(values.parallel, 'parallel');
  const mode = values.boss ? 'boss' : 'full';
  const file = path.resolve(root, values.baseline ?? `checks/bot-report-${mode}-${skill}.json`);
  const baseline = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (baseline && (baseline.mode !== mode || baseline.skill !== skill)) {
    throw new Error(`Baseline is for ${baseline.mode} ${baseline.skill}, expected ${mode} ${skill}.`);
  }
  if (!record && !baseline) {
    if (skill !== 'owner' || values.baseline) throw new Error(`No ${mode} ${skill} baseline in ${file}. Use --record to create it.`);
    console.error(`No saved ${mode} ${skill} baseline. Showing current trials only.`);
  }

  const commit = record ? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim() : null;
  const started = performance.now();
  const browser = await open({ viewport: { width: 320, height: 180 } });
  let levels, results;
  try {
    levels = await browser.levels();
    console.error(`${mode} ${skill} · ${levels.length} levels × ${trials} trials · ${parallel} workers`);
    results = await collect(browser, levels, trials, parallel, skill, mode);
  } finally {
    await browser.close();
  }
  if (record) {
    // Keep the raw trials for comparisons, one short JSON object per trial.
    const json = JSON.stringify({ mode, skill, commit, runs: results }, null, 2)
      .replace(/\{\n\s+"deaths":[^{}]+\n\s+\}/g, (trial) => JSON.stringify(JSON.parse(trial)));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(temp, json + '\n');
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
    console.error(`Recorded ${path.relative(root, file)}`);
  }
  console.error(`${baseline ? `Baseline ${baseline.commit.slice(0, 10)} → current · ` : ''}Medians [10th–90th percentile]`);
  show(levels, results, baseline?.runs);
  console.error(`Wall time ${((performance.now() - started) / 1000).toFixed(1)}s`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
