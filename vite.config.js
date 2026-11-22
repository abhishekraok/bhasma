// Vite config + the feedback inbox API. The same middleware serves the dev server and the built game
// (`vite preview`), so notes left while playing the stable build land in ./feedback as files an agent can read.
// It also takes the gameplay log (src/record.js): POST /api/run?id=run-... appends lines to feedback/runs/<id>.jsonl.
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const INBOX = path.join(ROOT, 'feedback');
const MAX_BODY = 60 * 1024 * 1024;
const RUNS = path.join(INBOX, 'runs'), MAX_CHUNK = 4 * 1024 * 1024;

function buildId() { // changes whenever a new build is published
  try { return String(Math.round(fs.statSync(path.join(ROOT, 'dist', 'index.html')).mtimeMs)); } catch { return '0'; }
}
function listNotes() {
  if (!fs.existsSync(INBOX)) return [];
  const out = [];
  for (const d of fs.readdirSync(INBOX).filter((n) => /^fb-\d+$/.test(n)).sort()) {
    try { const n = JSON.parse(fs.readFileSync(path.join(INBOX, d, 'note.json'), 'utf8')); out.push({ id: n.id, at: n.at, text: n.text, status: n.status, reply: n.reply || null }); } catch { /* half-written or foreign folder */ }
  }
  return out;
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
  if (body.audio) { const ext = /ogg/.test(body.audioType || '') ? 'ogg' : /mp4/.test(body.audioType || '') ? 'm4a' : 'webm'; fs.writeFileSync(path.join(dir, 'voice.' + ext), b64(body.audio)); files.voice = 'voice.' + ext; }
  const note = {
    id, at: new Date().toISOString(), status: 'new', reply: null,
    text: String(body.text || '').slice(0, 8000), heard: String(body.heard || '').slice(0, 8000), typed: !!body.typed,
    voiceSeconds: +body.voiceSeconds || 0, files, build: buildId(), state: body.state || null,
  };
  fs.writeFileSync(path.join(dir, 'note.json'), JSON.stringify(note, null, 1)); // written last: the watcher keys on it
  return id;
}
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
    if (url !== '/api/feedback') return next();
    if (req.method === 'GET') return json(200, { notes: listNotes().slice(-12), build: buildId() });
    if (req.method !== 'POST') return json(405, { error: 'method' });
    const chunks = []; let size = 0, dead = false;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { dead = true; json(413, { error: 'too large' }); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (dead) return;
      try { json(200, { ok: true, id: saveNote(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }); } catch (e) { json(400, { error: String(e && e.message || e) }); }
    });
  };
  return { name: 'bhasma-feedback', configureServer(s) { s.middlewares.use(handle); }, configurePreviewServer(s) { s.middlewares.use(handle); } };
}

export default defineConfig({
  plugins: [feedbackApi()],
  server: { watch: { ignored: ['**/feedback/**', '**/dist/**'] } },
  build: { chunkSizeWarningLimit: 1500, target: 'es2022' }, // es2022: main.js awaits the level it loads
});
