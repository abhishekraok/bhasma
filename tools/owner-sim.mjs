// Run each profile on the same seeds in the real game, with a fresh page for each trial.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { open } from './browser.mjs';
import { botReady, runBot } from './bot-run.mjs';
import { summarizeOwnerLog } from './fit-owner.mjs';

// The recorder uses the same events and 10 Hz samples as a human run.
async function observe({ level, maxTime }) {
  const w = window.__g;
  if (w.LV.id !== level) throw new Error(`loaded level ${w.LV.id}`);
  const { Recorder } = await import('/src/record.js');
  const recorder = new Recorder(w, { manual: true });
  const step = w.step.bind(w);
  let timedOut = false;
  w.step = (dt, n) => {
    if (!recorder.started) recorder.tick();
    step(dt, n);
    recorder.tick();
    if (!w.bossDead && w.botRun.t >= maxTime - 1e-8) {
      timedOut = true;
      w.botRun.done = true;
    }
  };
  return () => {
    recorder.ev('simulationEnd', {});
    return { lines: recorder.lines, timedOut };
  };
}

export async function trial(browser, { level, skill, params, seed, maxTime = 1500 }) {
  const page = await browser.page(`?level=${level}&skip&bot&sim&seed=${seed}`);
  const timer = new AbortController();
  try {
    await botReady(page);
    const capture = await page.evaluateHandle(observe, { level, maxTime });
    const brief = await Promise.race([
      page.evaluate(runBot, { skill, skillParams: params ?? {}, seed, maxT: Infinity }),
      delay(15 * 60_000, null, { signal: timer.signal }).then(() => { throw new Error('browser run timed out'); }),
    ]);
    if (page.errors.length) throw new Error(page.errors[0]);
    if (!brief.done || brief.nan) throw new Error('invalid bot result');
    const { lines, timedOut } = await capture.evaluate((read) => read());
    const { clear, clearTime, elapsedSeconds, activeSeconds, deaths, boss, bossAttempts, actions, field, bossActions } =
      summarizeOwnerLog(lines.map((line) => JSON.parse(line)), { allowBot: true });
    return {
      clearTime, elapsedSeconds, activeSeconds,
      censored: !clear, termination: clear ? 'clear' : timedOut ? 'timeout' : 'route-ended',
      deaths: deaths.length, deathLocations: deaths, boss, bossAttempts, actions, field, bossActions,
      stuck: brief.stuck, outOfBoundsTicks: brief.oob,
    };
  } finally {
    timer.abort();
    await page.close().catch(() => {});
  }
}

export async function collect({ levels, profiles, seeds, maxTime = 1500, parallel = 1 }) {
  const jobs = levels.flatMap((level) => Object.entries(profiles).flatMap(([profile, options]) =>
    seeds.map((seed) => ({ level, profile, seed, maxTime, ...options }))));
  const runs = new Array(jobs.length);
  const browser = await open({ viewport: { width: 320, height: 180 } });
  let next = 0, finished = 0, failure;
  try {
    await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, async () => {
      while (!failure && next < jobs.length) {
        const i = next++, job = jobs[i];
        const { level, profile, seed } = job;
        try {
          runs[i] = { level, profile, seed, ...await trial(browser, job) };
          finished++;
          if (finished % Math.min(seeds.length, 10) === 0 || finished === jobs.length) {
            console.error(`${finished}/${jobs.length} trials complete`);
          }
        } catch (error) {
          failure ??= new Error(`Level ${level}, ${profile}, seed ${seed}: ${error.message}`);
        }
      }
    }));
  } finally {
    await browser.close();
  }
  if (failure) throw failure;
  return { levels, profiles, seeds, maxTime, runs };
}

function list(value, name) {
  const values = value?.split(',').map((item) => item.trim());
  if (!values?.length || values.some((item) => !item) || new Set(values).size !== values.length) {
    throw new Error(`--${name} requires a comma-separated list without duplicates`);
  }
  return values;
}

function integer(value, name, min, max = Number.MAX_SAFE_INTEGER) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(`invalid --${name} value "${value}"`);
  return number;
}

async function main() {
  const { values } = parseArgs({ options: {
    levels: { type: 'string' },
    profiles: { type: 'string', default: 'average' },
    seeds: { type: 'string' },
    'max-time': { type: 'string', default: '1500' },
    parallel: { type: 'string', default: '1' },
    output: { type: 'string' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('node tools/owner-sim.mjs --levels 3,4 --seeds 11,12 --profiles average,good [--max-time 1500] [--parallel 1] [--output PATH]');
    return;
  }
  const levels = list(values.levels, 'levels').map((value) => integer(value, 'levels', 1));
  const seeds = list(values.seeds, 'seeds').map((value) => integer(value, 'seeds', 0, 0xffffffff));
  const profiles = Object.fromEntries(list(values.profiles, 'profiles').map((skill) => [skill, { skill }]));
  const parallel = integer(values.parallel, 'parallel', 1);
  const maxTime = Number(values['max-time']);
  if (!Number.isFinite(maxTime) || maxTime < 1) throw new Error('--max-time must be at least one second');
  const result = await collect({ levels, profiles, seeds, maxTime, parallel });
  const json = JSON.stringify(result, null, 2) + '\n';
  if (values.output) await writeFile(values.output, json);
  else process.stdout.write(json);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
