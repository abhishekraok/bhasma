// Writes unreal/export/ from the running web game (src/export.js does the gathering): the shared tables at the
// top, one folder per level (l1/, l2/) beneath.
//   npm run export         rebuild every file, from the files on disk as they are (uncommitted edits included)
//   npm run export:check   exit 1 if any source changed since the last export
//   node tools/export.mjs --check --index   the same, against what git has staged or committed instead of the
//                          files on disk (for building while another session has uncommitted edits in src/)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { open, root } from './browser.mjs';
import { checkGolden } from './collision-ref.mjs';

const out = path.join(root, 'unreal/export'), manifestPath = path.join(out, 'manifest.json');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
// The files whose content can change the export. index.html also feeds it (title and pause text), but its
// markup changes for other reasons, so --check looks for those exported strings in it instead of hashing it.
const SOURCES = ['anims', 'audio', 'body', 'data', 'enemies', 'export', 'level', 'level2', 'levels', 'main', 'palm-fronds', 'player', 'rig', 'util'].map((f) => `src/${f}.js`);
function pageTextMissing() {
  const squash = (s) => s.replace(/\s+/g, ''); // a <br> leaves no space in the page's text
  const page = squash(fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<[^>]+>/g, ''));
  const text = JSON.parse(fs.readFileSync(path.join(out, 'text.json'), 'utf8'));
  return [text.title, text.pause].flatMap((o) => Object.values(o || {})).filter((s) => s && !page.includes(squash(s)));
}
// line endings are normalised so a checkout with different autocrlf settings hashes the same
function sourceHashes(fromIndex = false) {
  const read = (f) => fromIndex ? execFileSync('git', ['show', ':' + f], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }) : fs.readFileSync(path.join(root, f), 'utf8');
  return Object.fromEntries(SOURCES.map((f) => [f, sha(read(f).replace(/\r\n/g, '\n'))]));
}
// pretty-print the first `depth` levels, then one line per value: readable diffs without million-line files
function fmt(v, depth, pad = '') {
  if (depth === 0 || v === null || typeof v !== 'object') return JSON.stringify(v);
  const inner = pad + ' ', arr = Array.isArray(v);
  const items = arr ? v.map((x) => inner + fmt(x, depth - 1, inner)) : Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => inner + JSON.stringify(k) + ': ' + fmt(x, depth - 1, inner));
  return items.length ? (arr ? '[\n' : '{\n') + items.join(',\n') + '\n' + pad + (arr ? ']' : '}') : arr ? '[]' : '{}';
}
const DEPTH = { 'level.json': 2, 'combat.json': 4, 'sweeps.json': 4, 'golden.json': 3, 'text.json': 3, 'parts.json': 1, 'build.json': 2, 'anims.json': 3 };
const TRACK_TOLERANCE = 0.002; // metres between the live rig and the exported sweep track, also between samples

if (process.argv.includes('--check')) {
  if (!fs.existsSync(manifestPath)) { console.error('No export yet: run `npm run export`.'); process.exit(1); }
  const was = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).sources, now = sourceHashes(process.argv.includes('--index'));
  const stale = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((f) => was[f] !== now[f]);
  if (pageTextMissing().length) stale.push('index.html (title, pause or end text)');
  if (stale.length) { console.error('Export is older than: ' + stale.join(', ') + '. Run `npm run export`.'); process.exit(1); }
  console.log('Export matches the sources.');
  process.exit(0);
}

const b = await open();
let code = 0;
try {
  const files = {}, selfTest = {};
  let levels = [1]; // the first page says which levels there are
  for (let i = 0; i < levels.length; i++) {
    const id = levels[i], dir = `l${id}`;
    const page = await b.page(`?level=${id}&skip&export`);
    await page.waitForFunction(() => window.__export && (window.__export.ready || window.__export.error), null, { timeout: 180000 });
    const st = await page.evaluate(() => { const X = window.__export; return { error: X.error, level: X.level, levels: X.levels, names: X.names, shared: X.shared, selfTest: X.selfTest }; });
    if (st.error || page.errors.length) throw new Error(st.error || page.errors.join('\n'));
    if (st.level !== id) throw new Error(`asked for level ${id}, the page loaded level ${st.level}`);
    if (i === 0) { // clear the last export only once the game has produced a new one
      levels = st.levels;
      fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(out)) if (/\.(glb|json|wav)$/.test(f) || /^l\d+$/.test(f)) fs.rmSync(path.join(out, f), { recursive: true });
    }
    fs.mkdirSync(path.join(out, dir), { recursive: true });
    for (const [name, rel] of [...st.shared.map((n) => [n, n]), ...st.names.map((n) => [n, `${dir}/${n}`])]) {
      const d = await page.evaluate((n) => window.__export.get(n), name);
      const buf = d.text ? Buffer.from(fmt(JSON.parse(d.text), DEPTH[name] ?? 2) + '\n') : Buffer.from(d.base64, 'base64');
      fs.writeFileSync(path.join(out, rel), buf);
      files[rel] = { bytes: buf.length, sha256: sha(buf) };
      console.log(String(buf.length).padStart(10), rel);
    }
    selfTest[dir] = st.selfTest;
    await page.close();
    const worst = Math.max(...Object.values(st.selfTest).map((t) => t.maxErr));
    console.log(`level ${id} sweep self-test:`, JSON.stringify(st.selfTest));
    if (!(worst <= TRACK_TOLERANCE) || Object.values(st.selfTest).some((t) => t.frames < 10)) { console.error(`Level ${id}: sweep tracks do not match the live rig.`); code = 1; }
    // collision recomputed from level.json alone must reproduce the game's answers in golden.json
    const read = (f) => JSON.parse(fs.readFileSync(path.join(out, dir, f), 'utf8'));
    const g = checkGolden(read('level.json'), read('golden.json'));
    console.log(`level ${id} collision from level.json vs game: walk-distance off by`, g.walkSd.toExponential(1), 'm, push-out by', g.resolve.toExponential(1), 'm');
    if (!(g.walkSd <= 1e-5 && g.resolve <= 1e-5)) { console.error(`Level ${id}: level.json does not reproduce the game's collision.`); code = 1; }
  }
  // No manifest for an export that failed its own tests: `--check` then keeps saying there is no export.
  if (code === 0) fs.writeFileSync(manifestPath, fmt({ sources: sourceHashes(), levels, selfTest, files }, 2) + '\n');
} catch (e) { console.error(e.message || e); code = 1; }
await b.close();
process.exit(code);
