// npm test: every check that passes or fails by itself. Runs them all, prints one line each, and exits 1 if any failed.
//   npm test                    everything, about a minute (the level and scripted checks need Edge)
//   npm test -- --no-browser    the build and Node checks: what runs on a machine without Edge
//   npm test -- --parallel 2    fewer at once (default 4), for a machine that is busy with something else
//
// What it runs:
//   build     vite build, into a folder of its own: dist/ (what `npm start` serves) is left alone
//   melee     tools/melee-check.mjs: every melee attack replayed against a standing player
//   collector  tools/collector-check.mjs: local sharing and inbox checks
//   recording  tools/record-check.mjs: gameplay events and the run summary
//   level N   tools/play.mjs --level N --check, for levels 1 to 3 and every pack src/l<N>/: the level loads without a
//             page error and nothing floats above the ground
//   <name>    every checks/<name>.js, run by the command on its first line (// node tools/play.mjs ...)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const flag = (n) => process.argv.includes(n), opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const parallel = Math.max(1, +opt('--parallel', 4)), buildDir = path.join(root, 'node_modules', '.test-dist');

const jobs = [
  { name: 'build', args: ['node_modules/vite/bin/vite.js', 'build', '--outDir', buildDir, '--emptyOutDir', '--logLevel', 'warn'] },
  { name: 'melee', args: ['tools/melee-check.mjs'] },
  { name: 'collector', args: ['tools/collector-check.mjs'] },
  { name: 'recording', args: ['tools/record-check.mjs'] },
];
if (!flag('--no-browser')) {
  const packs = fs.readdirSync(path.join(root, 'src')).map((d) => /^l(\d+)$/.exec(d)).filter((m) => m && fs.existsSync(path.join(root, 'src', m[0], 'index.js'))).map((m) => +m[1]);
  for (const n of [1, 2, 3, ...packs.sort((a, b) => a - b)]) {
    jobs.push({ name: `level ${n}`, args: ['tools/play.mjs', '--level', String(n), '--check'], judge: (out) => {
      let r; try { r = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch { return 'no result printed'; }
      if (r.level !== n) return `level ${r.level} loaded instead`;
      if (r.floaters && r.floaters.length) return `${r.floaters.length} floating: ${JSON.stringify(r.floaters).slice(0, 300)}`;
    } });
  }
  for (const f of fs.readdirSync(path.join(root, 'checks')).filter((f) => f.endsWith('.js')).sort()) {
    const cmd = /^\/\/ node (tools\/play\.mjs .*)$/.exec(fs.readFileSync(path.join(root, 'checks', f), 'utf8').split(/\r?\n/)[0]);
    jobs.push({ name: f.replace(/\.js$/, ''), args: cmd ? cmd[1].match(/'[^']*'|\S+/g).map((a) => a.replace(/^'|'$/g, '')) : null });
  }
}

const run = (job) => new Promise((resolve) => {
  if (!job.args) return resolve({ ...job, s: 0, why: 'its first line must be the command that runs it: // node tools/play.mjs ...', out: '' });
  const t0 = Date.now(); let out = '';
  const child = spawn(process.execPath, job.args, { cwd: root });
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => resolve({ ...job, s: (Date.now() - t0) / 1000, out, why: code !== 0 ? `exit ${code}` : job.judge ? job.judge(out) : undefined }));
});

const results = [], queue = [...jobs];
await Promise.all(Array.from({ length: parallel }, async () => {
  for (let job; (job = queue.shift());) {
    const r = await run(job); results.push(r);
    console.log(`${r.why ? 'FAIL' : 'ok  '} ${r.s.toFixed(1).padStart(5)}s  ${r.name}${r.why ? '  (' + r.why + ')' : ''}`);
  }
}));
fs.rmSync(buildDir, { recursive: true, force: true });

const failed = results.filter((r) => r.why);
for (const r of failed) console.log(`\n---- ${r.name}: ${r.why}\n${r.out.trim().split('\n').slice(-25).join('\n')}`);
console.log(`\n${results.length} checks, ${failed.length} failed${failed.length ? ': ' + failed.map((r) => r.name).join(', ') : ''}`);
process.exit(failed.length ? 1 : 0);
