// Summarise a recorded play session: feedback/runs/*.jsonl, written by src/record.js while you play.
//   node tools/run-summary.mjs             the latest run
//   node tools/run-summary.mjs <id|file>   that run
//   node tools/run-summary.mjs --all       one line per run
//   node tools/run-summary.mjs --all <dir> the same for another folder of runs (feedback/remote/runs, from `npm run pull`)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'feedback', 'runs');
const plain = (s) => String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '?'); // a pulled log is a stranger's text: no control characters reach the terminal
const mmss = (s) => { const n = Math.round(s); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const attack = (r) => (r.by || 'other') + (r.atk ? '/' + r.atk : '');
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

function load(file) {
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { rows.push(JSON.parse(line)); } catch { /* a chunk cut short by a closed tab */ } }
  return rows;
}
function summarise(rows) {
  const head = rows.find((r) => r.k === 'start') || {}, hz = head.hz || 10, zones = head.zones || [];
  const S = { devices: [], head, samples: 0, byZone: Object.create(null), deaths: [], struck: Object.create(null), dmgTaken: 0, swings: Object.create(null), landed: 0, swung: 0, rolls: 0, dodged: 0, heals: 0, kills: 0, offers: 0, lowStam: 0, guard: 0, boss: [], hitsDealt: 0, dmgDealt: 0 };
  let zone = head.zone ?? 0, swing = null, fight = null, maxHp = head.player?.hp || 1, fightMin = 1, dipped = false;
  S.low = 0; S.close = 0; S.winMin = null; S.fun = 0;
  let lastTime = head.t ?? 0, dodgeAt;
  for (const r of rows) {
    if (Number.isFinite(r.t)) lastTime = Math.max(lastTime, r.t);
    if (r.k === 's') {
      S.samples++; inc(S.byZone, zone); if (r.sm < 15) S.lowStam++; if (r.f & 2) S.guard++; S.end = r.t;
      // how near death it got: time at low health, dips under a quarter that were climbed back out of, the low point of each boss fight
      maxHp = Math.max(maxHp, r.hp); const f = r.hp / maxHp;
      if (r.f & 4) dipped = false; else { if (f < 0.35) S.low++; if (f < 0.25) dipped = true; else if (dipped && f > 0.5) { S.close++; dipped = false; } fightMin = Math.min(fightMin, f); }
      continue;
    }
    if (r.k !== 'e') continue;
    switch (r.e) {
      case 'zone': zone = r.z; break;
      case 'swing': if (swing && swing.hit) S.landed++; swing = { hit: false }; S.swung++; inc(S.swings, r.a); break;
      case 'charge': if (r.a === 'charged' && S.swings.heavy) { S.swings.heavy--; if (!S.swings.heavy) delete S.swings.heavy; inc(S.swings, 'charged'); } break; // the heavy just counted was held at least half way
      case 'hit':
        if (r.by) break; // A hazard struck the foe, e.g. Badami's boulder.
        if (swing) swing.hit = true;
        if (r.res !== 'blocked') S.hitsDealt++;
        S.dmgDealt += r.dmg; // a shield can turn the blow and still let a little damage through
        break;
      case 'roll': S.rolls++; break;
      case 'dodged': S.dodged++; dodgeAt = r.t; break;
      case 'device': S.devices.push(r.d); break;
      case 'heal': S.heals++; break;
      case 'kill': S.kills++; break;
      case 'offer': S.offers++; break;
      case 'struck': {
        // One roll can overlap the same attack for several frames. Only onDodge marks a successful roll.
        if (r.res === 'dodged') {
          if (r.was !== 'roll' || dodgeAt !== r.t) break;
          dodgeAt = undefined;
        }
        const k = attack(r), o = (S.struck[k] ||= { hit: 0, blocked: 0, dodged: 0, dmg: 0 });
        if (r.res === 'dodged') o.dodged++;
        else if (r.res === 'parried') o.parried = (o.parried || 0) + 1;
        else if (r.res === 'blocked' || r.res === 'broken') o.blocked++;
        else { o.hit++; o.dmg += r.dmg; S.dmgTaken += r.dmg; }
        // Older recordings wrote the previous attacker on death, followed by the fatal hit at the same instant.
        const death = S.deaths.at(-1);
        if (r.res === 'dead' && death && death.t === r.t && r.by) death.by = k;
        break;
      }
      case 'death':
        S.deaths.push({ t: r.t, x: r.x, z: r.z, by: attack(r), zone });
        if (fight !== null) { S.boss.push({ dur: r.t - fight, outcome: 'died' }); fight = null; }
        break;
      case 'bossWake': fight = r.t; fightMin = 1; break;
      case 'bossDead': if (fight !== null) { S.boss.push({ dur: r.t - fight, outcome: 'won' }); fight = null; } S.won = true; S.winMin = fightMin; break;
      case 'rate': S.fun = r.fun; break; // the player's own verdict on the end screen, 1 to 5; the last one counts
    }
  }
  if (swing && swing.hit) S.landed++;
  if (fight !== null) S.boss.push({ dur: lastTime - fight, outcome: 'in progress when recording ended' });
  S.play = S.samples / hz; S.zoneNames = zones;
  return S;
}
const pct = (f) => `${Math.round(100 * f)}%`;
function oneLine(id, S) { return `${id}  level ${S.head.level ?? '?'}${S.head.hard ? ' hard' : ''}  played ${mmss(S.play)}  deaths ${S.deaths.length}  boss tries ${S.boss.length}  low point of the win ${S.winMin == null ? '-' : pct(S.winMin)}  close calls ${S.close}  fun ${S.fun || '-'}  ${S.won ? 'boss beaten' : 'not finished'}`; }
function report(id, S) {
  const h = S.head, out = [];
  out.push(`${id}  ${h.name || ''} (level ${h.level ?? '?'})  started ${h.at ? new Date(h.at).toLocaleString() : '?'}  ${[h.device, ...S.devices].filter((d, i, a) => d && d !== a[i - 1]).join(' → ')}${h.bot ? '  [bot]' : ''}${h.hard ? `  [hard ×${h.hard}]` : ''}${h.commit ? '  commit ' + h.commit : ''}`);
  out.push(`played ${mmss(S.play)}  ·  deaths ${S.deaths.length}  ·  kills ${S.kills}  ·  offerings ${S.offers}  ·  ${S.won ? 'boss beaten' : 'not finished'}`);
  out.push('time by area: ' + Object.entries(S.byZone).map(([z, n]) => `${S.zoneNames[z] || 'zone ' + z} ${mmss(n / (h.hz || 10))}`).join('  ·  '));
  if (S.deaths.length) out.push('deaths:\n' + S.deaths.map((d) => `  ${mmss(d.t - (h.t || 0))}  ${S.zoneNames[d.zone] || 'zone ' + d.zone} at (${d.x}, ${d.z})  by ${d.by}`).join('\n'));
  if (S.boss.length) out.push('boss: ' + S.boss.map((b, i) => `attempt ${i + 1} ${mmss(b.dur)} ${b.outcome}`).join('  ·  '));
  out.push(`tension: under 35% health for ${mmss(S.low / (h.hz || 10))}  ·  close calls ${S.close}${S.winMin == null ? '' : `  ·  lowest health in the winning fight ${pct(S.winMin)}`}  ·  fun ${S.fun ? `${S.fun}/5` : 'not rated'}`);
  const st = Object.entries(S.struck).sort((a, b) => b[1].dmg - a[1].dmg);
  if (st.length) out.push(`took ${S.dmgTaken} damage:\n` + st.map(([k, o]) => `  ${k.padEnd(18)} hit ${String(o.hit).padStart(2)} (${o.dmg})  blocked ${o.blocked}  dodged ${o.dodged}${o.parried ? `  parried ${o.parried}` : ''}`).join('\n'));
  out.push(`swings ${S.swung}, landed ${S.landed} (${S.swung ? Math.round(100 * S.landed / S.swung) : 0}%), ${S.dmgDealt} damage dealt:  ` + Object.entries(S.swings).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('  '));
  out.push(`rolls ${S.rolls} (${S.dodged} dodged a blow)  ·  heals ${S.heals}  ·  shield up ${Math.round(100 * S.guard / Math.max(1, S.samples))}% of the time  ·  stamina under 15 for ${Math.round(100 * S.lowStam / Math.max(1, S.samples))}%`);
  return out.join('\n');
}

const files = fs.existsSync(RUNS) ? fs.readdirSync(RUNS).filter((n) => n.endsWith('.jsonl')).sort() : []; // none of your own yet: a file sent to you still reads
const arg = process.argv[2];
if (arg === '--all') {
  const dir = process.argv[3] || RUNS, list = !process.argv[3] ? files : fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl')).sort() : [];
  for (const f of list) { try { console.log(plain(oneLine(f.replace('.jsonl', ''), summarise(load(path.join(dir, f)))))); } catch { console.log(`${plain(f.replace('.jsonl', ''))}  (not a readable run)`); } } // a stranger's log may be anything
  process.exit(0);
}
const pick = arg ? (fs.existsSync(arg) ? arg : path.join(RUNS, arg.replace(/\.jsonl$/, '') + '.jsonl')) : files.length ? path.join(RUNS, files[files.length - 1]) : null;
if (!pick || !fs.existsSync(pick)) { console.log(arg ? `No such run: ${arg}` : 'No runs recorded yet: play a level first (feedback/runs is empty).'); process.exit(arg ? 1 : 0); }
console.log(plain(report(path.basename(pick, '.jsonl'), summarise(load(pick)))));
