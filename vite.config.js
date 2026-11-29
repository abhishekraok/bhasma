// Vite config + the feedback inbox API. The same middleware serves the dev server and the built game
// (`vite preview`), so notes left while playing the stable build land in ./feedback as files an agent can read.
// It also takes the gameplay log (src/record.js): POST /api/run?id=run-... appends lines to feedback/runs/<id>.jsonl.
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const INBOX = path.join(ROOT, 'feedback');
const MAX_BODY = 60 * 1024 * 1024;
const RUNS = path.join(INBOX, 'runs'), MAX_CHUNK = 4 * 1024 * 1024;

// The commit the game is served from, for the gameplay log's first line: a log sent with a change says which code
// was played. "+changes" when the tree was not clean; empty outside a git checkout.
function commit() {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try { return git('rev-parse', '--short=12', 'HEAD') + (git('status', '--porcelain') ? '+changes' : ''); } catch { return ''; }
}
function buildId() { // changes whenever a new build is published
  try { return String(Math.round(fs.statSync(path.join(ROOT, 'dist', 'index.html')).mtimeMs)); } catch { return '0'; }
}
// An agent waiting on the inbox touches feedback/listening every few seconds (DEVELOPMENT.md, Feedback loop). One that
// is busy with a note has stopped waiting, so a note marked working counts as well.
function listening(notes) {
  try { if (Date.now() - fs.statSync(path.join(INBOX, 'listening')).mtimeMs < 45000) return true; } catch { /* nobody has listened yet */ }
  return notes.some((n) => n.status === 'working');
}
function listNotes() {
  if (!fs.existsSync(INBOX)) return [];
  const out = [];
  for (const d of fs.readdirSync(INBOX).filter((n) => /^fb-\d+$/.test(n)).sort()) {
    try { const n = JSON.parse(fs.readFileSync(path.join(INBOX, d, 'note.json'), 'utf8')); out.push({ id: n.id, at: n.at, text: n.text, status: n.status, reply: n.reply || null }); } catch { /* half-written or foreign folder */ }
  }
  return out;
}
// The note box records, then posts the recording here and OpenAI writes it down; the browser's own speech recognition
// missed about half of what the owner said (an Indian accent). Key: OPENAI_API_KEY or ~/.config/openai/credit-key.
const STT_PROMPT = 'Feedback on a souls-like game: boss, parry, riposte, roll, boar, railings, NPC, fire, controller, LT, heavy and light attack, combo.';
async function transcribe(buf, type, name) {
  let key = process.env.OPENAI_API_KEY;
  if (!key) { try { key = fs.readFileSync(path.join(os.homedir(), '.config/openai/credit-key'), 'utf8').trim(); } catch { throw new Error('no OpenAI key on the server'); } }
  const form = new FormData();
  form.append('model', 'gpt-transcribe'); form.append('prompt', STT_PROMPT); form.append('file', new Blob([buf], { type }), name);
  const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const text = String((await r.json()).text || '').trim();
  return text.length >= 40 && STT_PROMPT.includes(text.slice(0, 40)) ? '' : text; // given a silent clip it reads the prompt back
}
function saveNote(body) {
  fs.mkdirSync(INBOX, { recursive: true });
  const nums = fs.readdirSync(INBOX).map((n) => /^fb-(\d+)$/.exec(n)).filter(Boolean).map((m) => +m[1]);
  const id = 'fb-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0');
  const dir = path.join(INBOX, id);
  fs.mkdirSync(dir);
  const files = {};
  const b64 = (s) => Buffer.from(String(s).replace(/^data:[^,]*,/, ''), 'base64');
  if (body.shot) { fs.writeFileSync(path.join(dir, 'shot.jpg'), b64(body.shot)); files.shot = 'shot.jpg'; }
  if (body.audio) { const ext = audioExt(body.audioType); fs.writeFileSync(path.join(dir, 'voice.' + ext), b64(body.audio)); files.voice = 'voice.' + ext; }
  const note = {
    id, at: new Date().toISOString(), status: 'new', reply: null,
    text: String(body.text || '').slice(0, 8000), // as sent, after the player checked and corrected the transcript
    voiceText: String(body.voiceText || '').slice(0, 8000), edited: !!body.edited,
    voiceSeconds: +body.voiceSeconds || 0, files, build: buildId(), state: body.state || null,
  };
  fs.writeFileSync(path.join(dir, 'note.json'), JSON.stringify(note, null, 1)); // written last: the watcher keys on it
  return id;
}
const audioExt = (type) => /ogg/.test(type || '') ? 'ogg' : /mp4/.test(type || '') ? 'm4a' : 'webm';
function feedbackApi() {
  const handle = (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    const json = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
    if (url === '/api/run') { // gameplay log: append-only, one file per page load
      const id = new URLSearchParams((req.url || '').split('?')[1] || '').get('id') || '';
      if (req.method !== 'POST') return json(405, { error: 'method' });
      if (!/^run-[0-9A-Za-z-]{8,48}$/.test(id)) return json(400, { error: 'id' });
      const parts = []; let n = 0, over = false;
      req.on('data', (c) => { n += c.length; if (n > MAX_CHUNK) { over = true; json(413, { error: 'too large' }); req.destroy(); } else parts.push(c); });
      req.on('end', () => { if (over) return; try { fs.mkdirSync(RUNS, { recursive: true }); fs.appendFileSync(path.join(RUNS, id + '.jsonl'), Buffer.concat(parts)); json(200, { ok: true }); } catch (e) { json(500, { error: String(e && e.message || e) }); } });
      return;
    }
    if (url === '/api/transcribe') { // the raw recording in, { text } out
      if (req.method !== 'POST') return json(405, { error: 'method' });
      // it spends the owner's OpenAI credit: only this game's own page may call it, not some other site in his browser
      if (req.headers.origin && req.headers.origin.replace(/^https?:\/\//, '') !== req.headers.host) return json(403, { error: 'origin' });
      const parts = []; let n = 0, over = false;
      req.on('data', (c) => { n += c.length; if (n > 24 * 1024 * 1024) { over = true; json(413, { error: 'too long' }); req.destroy(); } else parts.push(c); });
      req.on('end', () => {
        if (over) return;
        const type = req.headers['content-type'] || 'audio/webm';
        transcribe(Buffer.concat(parts), type, 'voice.' + audioExt(type)).then((text) => json(200, { text }), (e) => json(502, { error: String(e && e.message || e) }));
      });
      return;
    }
    if (url !== '/api/feedback') return next();
    if (req.method === 'GET') { const notes = listNotes(); return json(200, { notes: notes.slice(-12), build: buildId(), listening: listening(notes) }); }
    if (req.method !== 'POST') return json(405, { error: 'method' });
    const chunks = []; let size = 0, dead = false;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { dead = true; json(413, { error: 'too large' }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (dead) return;
      try { json(200, { ok: true, id: saveNote(JSON.parse(Buffer.concat(chunks).toString('utf8'))), listening: listening(listNotes()) }); } catch (e) { json(400, { error: String(e && e.message || e) }); }
    });
  };
  return { name: 'bhasma-feedback', configureServer(s) { s.middlewares.use(handle); }, configurePreviewServer(s) { s.middlewares.use(handle); } };
}

export default defineConfig({
  base: './', // relative asset paths: GitHub Pages serves the build from /bhasma/, not the site root
  plugins: [feedbackApi()],
  define: { __COMMIT__: JSON.stringify(commit()) },
  server: { watch: { ignored: ['**/feedback/**', '**/dist/**'] } },
  preview: { allowedHosts: ['ultradesk-wsl'] },
  build: { chunkSizeWarningLimit: 1500, target: 'es2022' }, // es2022: main.js awaits the level it loads
});
