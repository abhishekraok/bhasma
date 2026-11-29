// The collector, end to end with no network: the Worker (collector/worker.js) over a stand-in for its KV store, and
// `npm run pull` (tools/pull.mjs) fetching from it into a temporary folder. Part of `npm test`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import worker from '../collector/worker.js';
import { pull } from './pull.mjs';

const store = new Map(); let full = false;
const DATA = {
  async put(k, v) { if (full) throw new Error('daily limit'); store.set(k, Buffer.from(v)); },
  async delete(k) { store.delete(k); },
  async get(k) { const v = store.get(k); return v ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : null; },
  async list({ cursor } = {}) { const all = [...store.keys()].sort(), at = +cursor || 0; return { keys: all.slice(at, at + 2).map((name) => ({ name })), list_complete: at + 2 >= all.length, cursor: String(at + 2) }; }, // two at a time: pull must page
};
const TOKEN = 'a-long-enough-test-token-0123456789', GAME = 'https://game.example', U = 'https://collector.example';
const env = { DATA, ORIGINS: GAME, PULL_TOKEN: TOKEN };
const call = (p, init = {}, e = env) => worker.fetch(new Request(U + p, init), e);
const post = (p, body, origin = GAME) => call(p, { method: 'POST', body, headers: origin ? { Origin: origin } : {} });
const ID = 'run-20261129-081500-L7-abcd1234';

// who may post, and what
assert.equal((await post('/note', '{"text":"hi"}', 'https://elsewhere.example')).status, 403, 'another site is refused');
assert.equal((await post('/note', '{"text":"hi"}', null)).status, 403, 'no origin is refused');
assert.equal((await post('/run?id=../../etc&n=0', 'x')).status, 400, 'a run id that is not one is refused');
assert.equal((await post(`/run?id=${ID}&n=600`, 'x')).status, 400, 'a chunk number past the cap is refused');
assert.equal((await post(`/run?id=${ID}&n=0`, 'x'.repeat(300_001))).status, 413, 'an oversized chunk is refused');
assert.equal((await post('/note', '')).status, 413, 'an empty note is refused');
assert.equal((await call('/note', { headers: { Origin: GAME } })).status, 405);
assert.equal(store.size, 0, 'nothing refused was stored');
const pre = await call('/note', { method: 'OPTIONS', headers: { Origin: GAME } });
assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Origin'), GAME);

// a note and a log in three chunks: gzipped, gzipped, and the plain tail a closing page sends
const start = { k: 'start', v: 1, id: ID, level: 7 }, s1 = { k: 's', t: 1, hp: 90 }, rate = { k: 'e', t: 9, e: 'rate', fun: 4 };
const ok = await post('/note', JSON.stringify({ text: 'The horns reach too far.', state: { level: 7 }, shot: 'data:image/jpeg;base64,' + Buffer.from('jpeg').toString('base64') }));
assert.equal(ok.status, 200); assert.equal(ok.headers.get('Access-Control-Allow-Origin'), GAME);
assert.equal((await post(`/run?id=${ID}&n=0`, zlib.gzipSync(JSON.stringify(start) + '\n'))).status, 200);
assert.equal((await post(`/run?id=${ID}&n=1`, zlib.gzipSync(JSON.stringify(s1) + '\n"not a line"\nnor this\n'))).status, 200);
assert.equal((await post(`/run?id=${ID}&n=2&raw=1`, JSON.stringify(rate) + '\n')).status, 200);
await post('/note', 'not json at all');
assert.equal(store.size, 5);

// only the owner reads
assert.equal((await call('/list')).status, 401, 'no token');
assert.equal((await call('/list', { headers: { Authorization: 'Bearer wrong' } })).status, 401, 'wrong token');
assert.equal((await call('/list', { headers: { Authorization: 'Bearer ' } }, { ...env, PULL_TOKEN: '' })).status, 401, 'no token set: nobody reads');
assert.equal((await call('/get?key=' + encodeURIComponent([...store.keys()][0]), { headers: { Origin: GAME } })).status, 401, 'the game itself cannot read');
assert.equal((await call('/delete', { method: 'POST', body: JSON.stringify([...store.keys()]), headers: { Origin: GAME } })).status, 401, 'nor delete');
assert.equal(store.size, 5);

// pull: files appear, a second pull fetches nothing, junk names no file
store.set('run/../../outside/0000.gz', Buffer.from('x')); store.set('weird', Buffer.from('x'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bhasma-pull-'));
try {
  const viaWorker = (u, init) => worker.fetch(new Request(u, init), env);
  const a = await pull({ url: U, token: TOKEN, dir, fetch: viaWorker });
  assert.deepEqual([...a.runs], [ID]); assert.equal(a.notes.length, 2);
  const log = fs.readFileSync(path.join(dir, 'runs', ID + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(log, [start, s1, rate], 'the log comes back whole, in order, without the junk lines');
  const good = a.notes.find((n) => n.text.startsWith('The horns'));
  assert.ok(good && good.state.level === 7 && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(good.at));
  assert.equal(fs.readFileSync(path.join(dir, 'notes', good.id, 'shot.jpg'), 'utf8'), 'jpeg');
  assert.ok(a.notes.some((n) => n.text === '(unreadable)'));
  assert.ok(!fs.existsSync(path.join(dir, '..', 'outside')) && !fs.existsSync(path.join(dir, 'outside')), 'a made-up key wrote nothing outside');
  assert.equal(store.size, 0, 'what was pulled is gone from the collector, and so is the junk');
  const b = await pull({ url: U, token: TOKEN, dir, fetch: viaWorker });
  assert.equal(b.runs.size + b.notes.length, 0, 'a second pull has nothing new');
  await assert.rejects(pull({ url: U, token: 'wrong', dir, fetch: viaWorker }), /401/);

  // a pull cut short by a failing fetch loses nothing: the next one finishes it
  const ID2 = 'run-20261129-090000-L3-zzzz9999', late = { k: 'e', t: 3, e: 'kill' };
  await post(`/run?id=${ID2}&n=0`, zlib.gzipSync(JSON.stringify({ k: 'start', id: ID2, level: 3 }) + '\n'));
  await post(`/run?id=${ID2}&n=1`, zlib.gzipSync(JSON.stringify(late) + '\n'));
  await post(`/run?id=${ID2}&n=1&raw=1`, JSON.stringify(late) + '\n'); // the same chunk again, as a closing page's beacon
  await post('/note', JSON.stringify({ text: 'after the break' }));
  let fail = 2; const flaky = (u, init) => (String(u).includes('/get?') && --fail === 0 ? Promise.resolve(new Response('busy', { status: 503 })) : viaWorker(u, init));
  await assert.rejects(pull({ url: U, token: TOKEN, dir, fetch: flaky }), /503/);
  const c = await pull({ url: U, token: TOKEN, dir, fetch: viaWorker });
  const log2 = fs.readFileSync(path.join(dir, 'runs', ID2 + '.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(log2.map((l) => l.k), ['start', 'e'], 'the interrupted log is whole, and the chunk sent twice counts once');
  const all = fs.readdirSync(path.join(dir, 'notes')).map((d) => JSON.parse(fs.readFileSync(path.join(dir, 'notes', d, 'note.json'), 'utf8')).text);
  assert.ok(all.includes('after the break') && all.filter((t) => t === '(unreadable)').length === 1, 'a fetch that failed did not turn a note into an unreadable one');
  assert.ok(c.runs.has(ID2) || fs.existsSync(path.join(dir, 'runs', ID2 + '.jsonl')));

  // a note built to break the reader does not stop the pull, nor the notes after it
  await post('/note', '{"text":{"toString":1},"state":' + '['.repeat(20000) + ']'.repeat(20000) + '}');
  await post('/note', JSON.stringify({ text: 'still here', state: { level: '\u001b[2J' } }));
  const d = await pull({ url: U, token: TOKEN, dir, fetch: viaWorker });
  assert.equal(d.notes.length, 2); assert.ok(d.notes.some((n) => n.text === 'still here'));
  assert.equal(store.size, 0);
  for (const n of fs.readdirSync(path.join(dir, 'notes'))) assert.ok(fs.statSync(path.join(dir, 'notes', n, 'note.json')).size < 300_000, 'no note grew on the way to disk');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// the store refusing (the free plan's daily writes are spent) is an answer, not a crash
full = true; assert.equal((await post('/note', '{"text":"late"}')).status, 503);
console.log('collector: origins, limits, the token, and notes and logs through pull (interrupted, hostile and repeated) all passed.');
