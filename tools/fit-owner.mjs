// Measure version 1 JSONL recordings. Only the explicitly named runs are read.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { quantile } from './bot-stats.mjs';

const round = (n) => +n.toFixed(2);
const ratio = (n, d) => d ? n / d : null;
const hpPerOffering = 12; // OFFER.hp in src/main.js for version 1 recordings

export function readOwnerLog(path) {
  return readFileSync(path, 'utf8').split('\n').flatMap((line, index) => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line)];
    } catch (error) {
      throw new Error(path + ':' + (index + 1) + ': ' + error.message);
    }
  });
}

function actionCounts() {
  return {
    enemyAttackStarts: 0, swings: 0, heavySwings: 0, rolls: 0, successfulRolls: 0,
    blocked: 0, guardBreaks: 0, heals: 0, liveSamples: 0, guardSamples: 0,
    healHpFractions: [], chainLengths: [], rollToContactSeconds: [], windupToSuccessfulRollSeconds: [],
  };
}

export function summarizeOwnerLog(rows, { allowBot = false } = {}) {
  const [head] = rows;
  if (head?.k !== 'start' || head.v !== 1 || (head.bot && !allowBot)) {
    throw new Error('Expected a human version 1 recording beginning with a start row.');
  }

  const all = actionCounts(), field = actionCounts(), bossActions = actionCounts();
  const deaths = [], boss = [], foes = new Map();
  // The level packs put the boss definition last. Temporary summons are absent from the header.
  const bossIndex = head.enemies.length - 1, bossMaxHp = head.enemies[bossIndex]?.[3];
  let bossHp = bossMaxHp, fight = null, paused = false, dead = false, clear = false;
  let previousT = head.t, last = head.t, active = 0, zone = head.zone;
  let playerLevel = head.player.level, maxHp = head.player.hp, checkpoint = null;
  let sample, chain, swing, roll, death, dodgeAt;

  const now = () => [all, fight ? bossActions : field];
  const closeChain = () => {
    if (chain) for (const counts of chain.counts) counts.chainLengths.push(chain.count);
    chain = null; swing = null;
  };
  const closeFight = (outcome) => {
    if (!fight) return;
    boss.push({
      attempt: boss.length + 1, outcome, won: outcome === 'won',
      startSeconds: round(fight.t - head.t), startActiveSeconds: round(fight.active), endSeconds: round(last - head.t),
      durationSeconds: round(active - fight.active), elapsedSeconds: round(last - fight.t),
      bossHpFraction: outcome === 'won' ? 0 : ratio(bossHp, bossMaxHp),
    });
    fight = null;
  };

  for (const r of rows.slice(1)) {
    if (!Number.isFinite(r.t) || r.t < previousT || r.k === 'start') {
      throw new Error(head.id + ': unexpected clock or duplicate start at t=' + r.t);
    }
    if (!paused && !dead) active += r.t - previousT;
    previousT = r.t;
    if (!paused || (r.e === 'game' && r.state === 'play')) last = r.t;

    const counts = now();
    if (r.k === 's') {
      sample = r;
      if (!(r.f & 4)) for (const stats of counts) {
        stats.liveSamples++;
        if (r.f & 2) stats.guardSamples++;
      }
      for (const e of r.e ?? []) if (e[0] === bossIndex) bossHp = e[6];
      continue;
    }
    if (r.k !== 'e') continue;
    switch (r.e) {
      case 'game':
        paused = r.state !== 'play';
        break;
      case 'zone':
        zone = r.z;
        break;
      case 'offer':
        maxHp += (r.level - playerLevel) * hpPerOffering;
        playerLevel = r.level;
        break;
      case 'death':
        closeChain();
        death = { timeSeconds: round(r.t - head.t), activeSeconds: round(active), x: r.x, z: r.z,
          zone: head.zones?.[zone] ?? zone, checkpoint, by: null, attack: null, enemy: null, boss: !!fight };
        deaths.push(death);
        closeFight('died'); dead = true;
        break;
      case 'respawn':
        dead = false; foes.clear(); roll = null; death = null;
        break;
      case 'bossWake':
        closeChain();
        if (fight) closeFight('reset');
        bossHp = bossMaxHp;
        fight = { t: r.t, active };
        break;
      case 'bossDead':
        closeChain(); closeFight('won'); clear = true;
        break;
      case 'rest':
        closeChain(); closeFight('reset'); foes.clear();
        checkpoint = r.at;
        break;
      case 'kindle':
        checkpoint = r.at;
        break;
      case 'foe':
        foes.set(r.i, r);
        for (const stats of counts) stats.enemyAttackStarts++;
        break;
      case 'swing': {
        // The last 10 Hz sample may miss a brief return to movement.
        if (chain && sample && sample.t >= swing.t && sample.st === 'attack:' + swing.a && r.t - swing.t <= 1.5) {
          chain.count++;
        } else {
          closeChain();
          chain = { counts, count: 1 };
        }
        swing = r;
        for (const stats of counts) {
          stats.swings++;
          if (r.a === 'heavy' || r.a === 'finisher') stats.heavySwings++;
        }
        break;
      }
      case 'hit':
        if (r.i === bossIndex) bossHp = r.hp;
        break;
      case 'roll':
        closeChain(); roll = r;
        for (const stats of counts) stats.rolls++;
        break;
      case 'heal':
        closeChain();
        for (const stats of counts) {
          stats.heals++;
          stats.healHpFractions.push(r.hp / maxHp);
        }
        break;
      case 'dodged':
        // onDodge marks a roll once. struck:dodged can log each overlap frame
        // or invulnerability from being staggered.
        dodgeAt = r.t;
        for (const stats of counts) {
          stats.successfulRolls++;
          if (roll) stats.rollToContactSeconds.push(round(r.t - roll.t));
        }
        break;
      case 'struck': {
        const lethal = r.res === 'dead' && death?.timeSeconds === round(r.t - head.t);
        if (lethal) {
          // death fires before takeHit returns. The death row can carry the prior attacker.
          Object.assign(death, { by: r.by, attack: r.atk ?? null, enemy: r.i ?? null });
        }
        if (r.res === 'hit' || lethal) closeChain();
        if (r.res === 'blocked') for (const stats of counts) stats.blocked++;
        if (r.res === 'broken') for (const stats of counts) stats.guardBreaks++;
        if (r.res === 'dodged' && r.was === 'roll' && dodgeAt === r.t) {
          const foe = foes.get(r.i);
          if (foe && foe.atk === r.atk && roll?.t >= foe.t) {
            for (const stats of counts) stats.windupToSuccessfulRollSeconds.push(round(roll.t - foe.t));
          }
          dodgeAt = undefined;
        }
        break;
      }
    }
    if (clear) break;
  }
  closeChain(); closeFight('censored');
  for (const group of [all, field, bossActions]) group.guardFraction = ratio(group.guardSamples, group.liveSamples);
  const elapsedSeconds = round(last - head.t);
  return {
    id: head.id, level: head.level, name: head.name, clear, activeSeconds: round(active),
    elapsedSeconds, clearTime: clear ? elapsedSeconds : null,
    deaths, boss, bossAttempts: boss.length, actions: all, field, bossActions,
  };
}

function defenseRates(runs) {
  function rate(group, measure) {
    const sum = (key) => runs.reduce((n, run) => n + run[group][key], 0);
    const count = measure === 'blocked' ? sum('blocked') + sum('guardBreaks') : sum(measure);
    return ratio(count, sum('enemyAttackStarts'));
  }
  return [rate('field', 'rolls'), rate('field', 'blocked'), rate('bossActions', 'rolls')];
}

export function candidates(runs) {
  const sum = (key) => runs.reduce((n, run) => n + run.actions[key], 0);
  const pooled = (group, key) => runs.flatMap((run) => run[group][key]);
  const lead = pooled('actions', 'rollToContactSeconds');
  const heals = pooled('bossActions', 'healHpFractions');
  const chains = pooled('actions', 'chainLengths');
  if (!chains.length) throw new Error('No player swings in the calibration logs.');
  // Scale the observed interquartile range to the planner's 1.6 × triangular timing noise.
  // Only successful dodges give a contact time, so use the nearest existing preset.
  const spread = (quantile(lead, 0.75) - quantile(lead, 0.25)) / (3.2 * (1 - Math.SQRT1_2));
  const jitter = lead.length < 2 ? 0.07 : [0.035, 0.07, 0.13].sort((a, b) => Math.abs(a - spread) - Math.abs(b - spread))[0];
  const shared = {
    jitter, think: 0.2, greed: quantile(chains, 0.5), healAt: round(quantile(heals, 0.75) ?? 0.45),
    patience: 0.35, heavyChance: round(sum('heavySwings') / sum('swings')),
  };
  const profiles = {};
  for (const fieldDodge of [0.15, 0.35]) for (const block of [0.35, 0.65]) for (const dodge of [0.65, 0.90]) {
    const name = `f${fieldDodge * 100}-b${block * 100}-d${dodge * 100}`;
    profiles[name] = { skill: 'average', params: { ...shared, fieldDodge, block, dodge } };
  }
  return profiles;
}

export function rankCandidates(human, simulation) {
  const target = defenseRates(human);
  const observations = ['field', 'field', 'bossActions'].map((group) =>
    human.reduce((sum, run) => sum + run[group].enemyAttackStarts, 0));
  const measured = observations.filter((count) => count > 0).length;
  if (!measured) throw new Error('No enemy attack starts in the calibration logs.');
  return Object.entries(simulation.profiles).map(([name, { params }]) => {
    const rates = defenseRates(simulation.runs.filter((run) => run.profile === name));
    const errors = rates.flatMap((rate, i) => observations[i] === 0 ? [] :
      [rate == null ? Infinity : Math.abs(rate - target[i]) / Math.max(target[i], 1 / observations[i])]);
    const error = errors.reduce((sum, value) => sum + value, 0) / measured;
    return { name, params, rates, error };
  }).sort((a, b) => a.error - b.error);
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    measure: { type: 'boolean' }, parallel: { type: 'string', default: '5' }, help: { type: 'boolean' },
  } });
  if (values.help || !positionals.length) {
    console.log('node tools/fit-owner.mjs [--parallel 5 | --measure] <calibration-run.jsonl> ...');
    if (!values.help) process.exitCode = 1;
    return;
  }
  const runs = positionals.map((file) => summarizeOwnerLog(readOwnerLog(file)));
  if (values.measure) {
    console.log(JSON.stringify(runs, null, 2));
    return;
  }
  const parallel = Number(values.parallel);
  if (!Number.isSafeInteger(parallel) || parallel < 1) throw new Error('--parallel must be a positive integer');
  const { collect } = await import('./owner-sim.mjs');
  const levels = [...new Set(runs.map((run) => run.level))];
  const profiles = candidates(runs);
  const simulation = await collect({ levels, profiles, seeds: [1, 2, 3, 4], parallel });
  const ranking = rankCandidates(runs, simulation);
  const winnerWithoutSeed = {};
  for (const seed of simulation.seeds) {
    const otherSeeds = simulation.runs.filter((trial) => trial.seed !== seed);
    winnerWithoutSeed[seed] = rankCandidates(runs, { profiles, runs: otherSeeds })[0].name;
  }
  console.log(JSON.stringify({ owner: ranking[0].params, targetRates: defenseRates(runs), ranking, winnerWithoutSeed }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
