// Bhasma's collector. The published game is plain files with no server behind it, so what a player sends (a note) and
// how they played (the gameplay log, unless they switch it off in Settings) comes here and waits in a KV namespace
// until `npm run pull` fetches it. Set-up: DEVELOPMENT.md, Published game.
//
//   POST /note                 a note, JSON as text: { text, state, shot }           → { ok, id }
//   POST /run?id=<run>&n=<k>   chunk k of a gameplay log, gzipped (&raw=1: plain)    → { ok }
//   GET  /list?cursor=         the stored keys            } the owner only:
//   GET  /get?key=             one stored value           } Authorization: Bearer <PULL_TOKEN>
//   POST /delete               keys to drop, a JSON array } (pull drops what it has fetched, so the store stays small)
//
// Nothing about the sender is kept: no address, no headers. Limits: a browser posts only from the game's own pages
// (ORIGINS), every body has a size cap, a run has a chunk cap, and everything expires after KEEP_DAYS. A script can
// claim any origin, so the last line is the free plan itself: 1,000 writes a day and 1 GB in all. The worst a script
// does is spend a day's writes, or over some days fill the store; then notes and logs are refused until the next
// pull empties it. It can read nothing and costs nothing.
const MAX_NOTE = 500_000, MAX_CHUNK = 100_000, MAX_CHUNKS = 600, KEEP_DAYS = 60; // a real note is about 300 KB with its screenshot; a real chunk 6 KB, or 60 KB as a closing page's plain tail
const RUN_ID = /^run-\d{8}-\d{6}-L\d{1,2}-[a-z0-9]{8}$/;

// the body, or null when it is empty or larger than `max` (read in pieces, so an oversized one is dropped early)
async function read(req, max) {
  if (!req.body || +req.headers.get('Content-Length') > max) return null;
  const parts = []; let size = 0;
  for await (const c of req.body) { size += c.byteLength; if (size > max) return null; parts.push(c); }
  if (!size) return null;
  const out = new Uint8Array(size); let at = 0;
  for (const c of parts) { out.set(c, at); at += c.byteLength; }
  return out;
}
const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i); return d === 0; };

async function pull(req, env, url, json) {
  const token = String(env.PULL_TOKEN || ''), got = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (token.length < 24 || !same(got, token)) return json(401, { error: 'token' }); // no token set: nobody pulls
  if (url.pathname === '/delete') {
    let keys = []; try { keys = JSON.parse(new TextDecoder().decode(await read(req, 50_000) || new Uint8Array())); } catch { /* none */ }
    if (!Array.isArray(keys) || keys.length > 200) return json(400, { error: 'keys' });
    for (const k of keys) if (typeof k === 'string' && k.length < 200) await env.DATA.delete(k);
    return json(200, { ok: true });
  }
  if (url.pathname === '/list') {
    const r = await env.DATA.list({ cursor: url.searchParams.get('cursor') || undefined });
    return json(200, { keys: r.keys.map((k) => k.name), cursor: r.list_complete ? null : r.cursor });
  }
  const v = await env.DATA.get(url.searchParams.get('key') || '', 'arrayBuffer');
  return v ? new Response(v, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } }) : json(404, { error: 'no such key' });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('Origin');
    const allowed = String(env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const fromGame = !!origin && (allowed.includes('*') || allowed.includes(origin));
    const cors = fromGame ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });
    try {
      if ((req.method === 'GET' && (url.pathname === '/list' || url.pathname === '/get')) || (req.method === 'POST' && url.pathname === '/delete')) return await pull(req, env, url, json);
      if (req.method === 'OPTIONS') return new Response(null, { status: fromGame ? 204 : 403, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
      if (req.method !== 'POST') return json(405, { error: 'method' });
      if (!fromGame) return json(403, { error: 'origin' });
      const keep = { expirationTtl: KEEP_DAYS * 86400 };
      if (url.pathname === '/note') {
        const body = await read(req, MAX_NOTE); if (!body) return json(413, { error: 'empty or too large' });
        const id = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + '-' + rand(8);
        await env.DATA.put('note/' + id, body, keep);
        return json(200, { ok: true, id });
      }
      if (url.pathname === '/run') {
        const id = url.searchParams.get('id') || '', n = url.searchParams.get('n') || '';
        if (!RUN_ID.test(id) || !/^\d{1,3}$/.test(n) || +n >= MAX_CHUNKS) return json(400, { error: 'id' });
        const body = await read(req, MAX_CHUNK); if (!body) return json(413, { error: 'empty or too large' });
        await env.DATA.put(`run/${id}/${n.padStart(4, '0')}.${url.searchParams.has('raw') ? 'txt' : 'gz'}`, body, keep);
        return json(200, { ok: true });
      }
      return json(404, { error: 'not found' });
    } catch { return json(503, { error: 'storage' }); } // most likely the day's free writes are used up
  },
};
