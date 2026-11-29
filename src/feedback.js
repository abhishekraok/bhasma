// Leave a note while playing: one button freezes the game, grabs the frame, and listens.
// It records while a microphone pulses; "done talking" sends the recording to the server, OpenAI writes it down
// (vite.config.js), and the text comes back into the box to be checked and corrected by keyboard before it is sent.
// The recording, the screenshot and a snapshot of the game state are saved with the note in ./feedback.
// Replies written back into a note show up here: a toast while playing, a list in the pause menu (Your notes).
// The published game has no server: built with a collector's address (collector.js) the box takes a typed note
// and sends it there with the screenshot. No microphone, no replies.
//
// This file is a plug-in: it finds the running game on window.__g and needs nothing from main.js.
//   open:  View (gamepad) · Enter or N (keyboard)   done talking, then send: View / A / Enter   cancel: B / Esc

import { COLLECTOR, query } from './collector.js';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
const MIC = '<svg viewBox="0 0 24 24"><rect x="8.5" y="2" width="7" height="12" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function blobToBase64(blob) {
  return new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result)); fr.onerror = reject; fr.readAsDataURL(blob); });
}

class Feedback {
  constructor(world) {
    this.w = world; this.gl = world.renderer.domElement;
    this.el = $('say'); this.img = $('sayshot'); this.text = $('saytext'); this.mic = $('saymic'); this.go = $('saygo'); this.chip = $('chip'); this.list = $('notes');
    this.isOpen = false; this.busy = false; this.mode = null; this.ticket = 0; // mode: rec → wait (transcribing) → edit
    this.stream = null; this.rec = null; this.chunks = []; this.audio = null; this.voiceText = '';
    this.seen = new Map(); this.build = null; this.notes = []; this.trace = []; this.prevBtn = [];
    this.far = !!COLLECTOR; // far: notes go to the collector, typed, and nothing is polled
    this.text.addEventListener('input', () => { // typing while it records: the player chose to type, so stop listening
      if (this.mode !== 'rec') return;
      this.mode = 'edit'; this._mode('Send', 'Typing instead: the recording stopped.');
      this._stopRecorder().then((a) => { this.audio = a; });
    });
    this.text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!e.repeat) this.send(); } else if (e.key === 'Escape') { e.preventDefault(); this.cancel(); } // a held Enter must not end the recording and send too
      e.stopPropagation();
    });
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.isOpen) { if (document.activeElement !== this.text) { if (e.key === 'Enter') { e.preventDefault(); this.send(); } else if (e.key === 'Escape') this.cancel(); } return; }
      const st = world.state;
      // preventDefault: the box focuses its text field at once, and the key's own character would land in it
      if (e.code === 'KeyN' && (st === 'play' || st === 'pause' || st === 'end')) { e.preventDefault(); this.open(false); }
      else if (e.code === 'Enter' && st === 'play') { e.preventDefault(); this.open(false); } // in a menu Enter chooses
    }, true);
    this._hookTrace();
    const loop = () => { requestAnimationFrame(loop); this._pad(); };
    requestAnimationFrame(loop);
    this.poll(); setInterval(() => { if (document.visibilityState === 'visible' && !this.isOpen) this.poll(); }, 20000);
  }

  // ---- what just happened: a short ring of recent events, saved with each note ----
  _hookTrace() {
    const w = this.w, p = w.player, T = this.trace;
    const add = (k, v) => { T.push([r1(w.stats.t), k, v]); if (T.length > 40) T.shift(); };
    const ss = p.setState.bind(p); p.setState = (s, f) => { if (s !== 'move') add('player', s === 'attack' ? 'attack:' + p.atkName : s); return ss(s, f); };
    const th = p.takeHit.bind(p); p.takeHit = (h) => { const r = th(h); add('struck', `${r} by ${h.from ? h.from.kind + '/' + (h.from.cur ? h.from.cur.id : '?') : 'other'} for ${Math.round(h.dmg || 0)}`); return r; };
    if (w.onEnemyDeath) { const d = w.onEnemyDeath.bind(w); w.onEnemyDeath = (e) => { add('killed', e.kind); return d(e); }; }
    if (w.onPlayerDeath) { const d = w.onPlayerDeath.bind(w); w.onPlayerDeath = () => { add('died', ''); return d(); }; }
  }
  snapshot() {
    const w = this.w, p = w.player, L = w.level;
    const near = w.enemies.filter((e) => !e.gone && !e.dead && e.active).map((e) => ({ kind: e.kind, state: e.state, attack: e.state === 'attack' && e.cur ? e.cur.id : null, hp: Math.round(e.hp), maxHp: e.def.hp, dist: r1(Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z)) })).filter((e) => e.dist < 30).sort((a, b) => a.dist - b.dist).slice(0, 8);
    return {
      playedSeconds: Math.round(w.stats.t), deaths: w.stats.deaths, kills: w.stats.kills, gameState: w.state,
      level: w.LV ? w.LV.id : 1, area: (w.LV ? w.LV.zones : ['burning ground / banyan path', 'forecourt', 'kalyani', 'sanctum'])[L.zone(p.pos.z)],
      player: { x: r1(p.pos.x), y: r1(p.pos.y), z: r1(p.pos.z), state: p.state === 'attack' ? 'attack:' + p.atkName : p.state, t: r1(p.t), hp: Math.round(p.hp), maxHp: p.maxHp, stamina: Math.round(p.stam), maxStamina: p.maxStam, tirtha: p.soma, tejas: p.tejas, level: p.level, guarding: p.guarding, sprinting: p.sprinting },
      lockedOn: w.lock ? w.lock.kind : null, checkpoint: w.checkpoint ? w.checkpoint.id : null,
      boss: w.boss && w.boss.awake && !w.boss.gone ? { hp: Math.round(w.boss.hp), phase: w.boss.phase, state: w.boss.state } : null,
      camera: { yaw: r1(w.cam.yaw), pitch: r1(w.cam.pitch), dist: r1(w.cam.curDist) },
      enemiesNear: near, recent: this.trace.slice(-16),
      device: w.input.device, pad: w.input.padName || null,
      view: { w: innerWidth, h: innerHeight, buffer: `${this.gl.width}x${this.gl.height}`, frameMs: w.lastRaw ? r1(w.lastRaw * 1000) : null, url: location.pathname + (this.far ? query() : location.search) },
    };
  }
  _hudLines(s) {
    const p = s.player, hud = this.w.hud, lines = [`HP ${p.hp}/${p.maxHp}   stamina ${p.stamina}/${p.maxStamina}   tirtha ${p.tirtha}   tejas ${p.tejas}   level ${p.level}`, `${s.area} · player ${p.state}${s.lockedOn ? ' · locked on ' + s.lockedOn : ''}${s.boss ? ` · boss ${s.boss.hp} hp, phase ${s.boss.phase}` : ''}`];
    const on = (el) => el && el.classList.contains('on') ? el.textContent.trim().replace(/\s+/g, ' ') : '';
    for (const [k, el] of [['hint', hud.hintEl], ['prompt', hud.promptEl], ['banner', hud.bigEl], ['area title', hud.areaEl]]) { const t = on(el); if (t) lines.push(`${k}: ${t.slice(0, 110)}`); }
    return lines;
  }
  shot(lines) { // the frame as seen, at most 1600 px wide, with the HUD's numbers written in the corner
    this.w.fx.render();
    const sw = this.gl.width, sh = this.gl.height, w = Math.min(this.far ? 1280 : 1600, sw), h = Math.round(w * sh / sw); // smaller when it is uploaded
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(this.gl, 0, 0, w, h);
    const fs = Math.max(11, Math.round(h / 54)); x.font = `${fs}px monospace`; x.textBaseline = 'top';
    lines.forEach((line, i) => { const y = 8 + i * (fs + 6); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(6, y - 3, x.measureText(line).width + 12, fs + 5); x.fillStyle = '#ffe9b0'; x.fillText(line, 12, y); });
    return c.toDataURL('image/jpeg', this.far ? 0.8 : 0.86);
  }

  // ---- open / send / cancel ----
  async open(byPad) {
    if (this.off) return; // no inbox to send to
    const w = this.w;
    if (this.isOpen || this.busy || w.state === 'title') return;
    this.isOpen = true; this.mode = 'rec'; this.audio = null; this.voiceText = ''; this.ticket++;
    // capture must never wedge the box: a failed snapshot or frame grab just leaves that part out
    try { this.state = this.snapshot(); } catch (e) { this.state = { error: String(e && e.message || e) }; }
    try { this.shotData = this.shot(this.state.player ? this._hudLines(this.state) : []); } catch { this.shotData = null; }
    // freeze the game where it stands and quiet it so the microphone hears only you
    this.wasManual = w.manual; w.manual = true; w.input.capture = true;
    const a = w.audio; if (a && a.master) { this.gain = a.master.gain.value; a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.03); }
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.shotData) this.img.src = this.shotData; this.img.style.display = this.shotData ? '' : 'none'; this.text.value = ''; this.el.classList.remove('hidden');
    this._mode('Done talking', 'Starting the microphone…');
    if (!byPad) this.text.focus();
    if (this.far) { this.mode = 'edit'; this._mode('Send', 'Type what you would change.'); this.text.focus(); return; }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!this.isOpen || this.mode !== 'rec') { this._stopStream(); return; }
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
      this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      this.chunks = []; this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start(); this.recT = performance.now();
      this._mic('Listening. Say what you would change.', 'live');
    } catch {
      if (this.mode !== 'rec') return;
      this.mode = 'edit'; this._mode('Send', 'No microphone: type the note instead.'); this.text.focus();
    }
  }
  _mic(msg, cls) { this.mic.innerHTML = (cls === 'live' ? MIC : '') + `<span>${esc(msg)}</span>`; this.mic.className = cls || ''; }
  _mode(go, msg, cls) { this.go.textContent = go; this._mic(msg, cls); }
  async finish() { // done talking: stop recording and have the words written into the box
    const ticket = this.ticket;
    this.mode = 'wait'; this._mode('Send', 'Writing down what you said…', 'wait');
    const audio = await this._stopRecorder();
    if (ticket !== this.ticket || !this.isOpen) return; // cancelled meanwhile
    this.audio = audio;
    let r = { text: '' };
    if (audio && audio.seconds >= 0.8) {
      try { r = await (await fetch('/api/transcribe', { method: 'POST', headers: { 'Content-Type': audio.blob.type }, body: audio.blob })).json(); } catch (e) { r = { error: String(e && e.message || e) }; }
    }
    if (ticket !== this.ticket || !this.isOpen) return; // cancelled meanwhile
    const said = this.voiceText = r.text || '', typed = this.text.value.trim();
    this.text.value = `${typed} ${said}`.trim();
    this.mode = 'edit';
    this._mic(r.error ? `Could not write it down (${r.error.slice(0, 90)}). Type the note, or cancel.` : said ? 'Correct anything that is wrong, then send.' : 'No words were heard. Type the note, or cancel.');
    this.text.focus(); this.text.setSelectionRange(this.text.value.length, this.text.value.length);
  }
  _stopStream() { if (this.stream) { for (const t of this.stream.getTracks()) t.stop(); this.stream = null; } }
  _stopRecorder() { // → { blob, seconds } | null. Holds on to this recording's own stream and chunks: by the time
    return new Promise((resolve) => { // the recorder reports it has stopped, the box may be recording the next note
      const rec = this.rec, stream = this.stream, chunks = this.chunks; this.rec = null; this.stream = null;
      const end = (v) => { if (stream) for (const t of stream.getTracks()) t.stop(); resolve(v); };
      if (!rec || rec.state === 'inactive') return end(null);
      const secs = (performance.now() - this.recT) / 1000;
      rec.onstop = () => end(chunks.length ? { blob: new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), seconds: secs } : null);
      try { rec.stop(); } catch { end(null); }
    });
  }
  _close() {
    const w = this.w, inp = w.input;
    this.isOpen = false; this.mode = null; this.el.classList.add('hidden'); this.text.blur();
    // buttons held while the box was open must not fire in the game when it resumes
    const pad = inp._readPad ? inp._readPad() : null;
    if (pad) inp._prevBtn = pad.buttons.map((b) => b.pressed || b.value > 0.45);
    inp._bArmed = false; inp._bHeld = 0;
    inp._kPressed.clear(); inp._keys.clear(); inp.capture = false;
    const a = w.audio; if (a && a.master && this.gain != null) a.master.gain.setTargetAtTime(this.gain, a.ctx.currentTime, 0.1);
    w.manual = this.wasManual;
  }
  async cancel() { if (!this.isOpen || this.busy) return; this.ticket++; await this._stopRecorder(); this._close(); }
  async send() {
    if (!this.isOpen || this.busy) return;
    if (this.mode === 'rec') return this.finish();
    if (this.mode !== 'edit') return; // still being written down
    const text = this.text.value.trim(), audio = this.audio;
    if (!text && (!audio || audio.seconds < 0.8)) { this._close(); return; } // nothing said: same as cancel
    this.busy = true;
    if (this.far) {
      let sent = false; this._mic('Sending…', 'wait');
      if (text) try { sent = (await fetch(COLLECTOR + '/note', { method: 'POST', signal: AbortSignal.timeout(12000), body: JSON.stringify({ text: text.slice(0, 4000), state: this.state, shot: this.shotData }) })).ok; } catch { /* said below */ }
      this.busy = false;
      if (!sent) { this._mic('The note could not be sent. Send again, or cancel.'); return; } // the words stay in the box, and the game stays theirs to resume
      this._close(); this.w.hud.hint('Note sent.', 5);
      return;
    }
    const body = { text, voiceText: this.voiceText, edited: text !== this.voiceText, state: this.state, shot: this.shotData, voiceSeconds: audio ? r1(audio.seconds) : 0 };
    if (audio) { body.audio = await blobToBase64(audio.blob); body.audioType = audio.blob.type; }
    this.busy = false; this._close();
    let id = null;
    try { const r = await (await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(); id = r.id; this.listening = !!r.listening; } catch { /* reported below */ }
    if (id) { this.seen.set(id, 'new'); this.w.hud.hint(`Note ${+id.slice(3)} saved${text ? '' : ' (voice only: no words were heard)'}. ${this.listening ? 'Keep playing.' : 'No agent is listening, so it will wait.'}`, this.listening ? 5 : 7); this.poll(); }
    else this.w.hud.hint('The note could not be saved. Is the game running from its own server (npm start)?', 8);
    this.lastId = id;
  }
  _pad() { // own gamepad polling: the game's input is frozen while the box is open
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let pad = null;
    for (const g of pads) if (g && g.connected) { pad = g; if (g.mapping === 'standard') break; }
    if (!pad) return;
    const down = (i) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.45), edge = (i) => down(i) && !this.prevBtn[i];
    if (!this.isOpen) { if (edge(8)) this.open(true); }
    else if (edge(8) || edge(0)) this.send();
    else if (edge(1)) this.cancel();
    for (let i = 0; i < pad.buttons.length; i++) this.prevBtn[i] = down(i);
  }

  // ---- replies and new builds ----
  async poll() {
    let d;
    if (this.off || this.far) return;
    let r; try { r = await fetch('/api/feedback', { cache: 'no-store' }); } catch { return; }
    // No inbox behind this page (the game hosted as plain files): the note box switches itself off for good.
    if (r.status === 404 || r.status === 405) { this.off = true; document.body.classList.add('nonotes'); return; }
    if (!r.ok) return;
    try { d = await r.json(); } catch { this.off = true; document.body.classList.add('nonotes'); return; }
    this.notes = d.notes || []; this.listening = !!d.listening;
    for (const n of this.notes) {
      const was = this.seen.get(n.id);
      if (was && was !== n.status && (n.status === 'done' || n.status === 'asked' || n.status === 'skipped')) this.w.hud.hint(`${n.status === 'done' ? '✓' : '•'} Note ${+n.id.slice(3)}: ${esc(n.reply || n.status)}`, 10);
      this.seen.set(n.id, n.status);
    }
    if (this.build == null) this.build = d.build;
    else if (d.build !== this.build && d.build !== '0' && d.build !== this.told) { // say it once, briefly; the pause menu keeps the reminder
      this.told = d.build; this.chip.textContent = 'A new build is ready · reload (F5) when it suits you'; this.chip.classList.add('on');
      clearTimeout(this.chipT); this.chipT = setTimeout(() => this.chip.classList.remove('on'), 9000);
    }
    this.renderList();
  }
  renderList() {
    if (!this.list) return;
    const label = { new: 'waiting', working: 'being worked on', done: 'addressed', asked: 'question for you', skipped: 'not changed' };
    const rows = this.notes.slice(-5).reverse().map((n) => `<div class="n ${esc(n.status)}"><b>${+n.id.slice(3)}</b><span>${esc((n.text || '(voice only)').slice(0, 110))}${n.reply ? `<em>${esc(n.reply)}</em>` : ''}</span><i>${label[n.status] || esc(n.status)}</i></div>`).join('');
    const who = this.listening ? '<p class="on">An agent is listening: a new note is picked up within seconds.</p>' : '<p>No agent is listening. Notes are saved and wait for one.</p>';
    this.list.innerHTML = (this.told ? '<p class="on">A new build is ready · reload (F5)</p>' : '') + who + (rows ? `<h4>Your notes</h4>${rows}` : '');
  }
}

(function install() {
  if (window.__g && window.__g.player) { window.__g.feedback = new Feedback(window.__g); return; }
  setTimeout(install, 100);
})();
