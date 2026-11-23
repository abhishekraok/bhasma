// Leave a note while playing: one button freezes the game, grabs the frame, and listens.
// What you say is turned into text by the browser (in Chrome and Edge the audio goes to the browser vendor for
// that); the raw recording, the screenshot and a snapshot of the game state are saved with it in ./feedback.
// Replies written back into a note show up here: a toast while playing, a list in the pause menu (Your notes).
//
// This file is a plug-in: it finds the running game on window.__g and needs nothing from main.js.
//   open:  View (gamepad) · Enter or N (keyboard)        send: View / A / Enter        cancel: B / Esc

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (n) => Math.round(n * 10) / 10;
function blobToBase64(blob) {
  return new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result)); fr.onerror = reject; fr.readAsDataURL(blob); });
}

class Feedback {
  constructor(world) {
    this.w = world; this.gl = world.renderer.domElement;
    this.el = $('say'); this.img = $('sayshot'); this.text = $('saytext'); this.mic = $('saymic'); this.chip = $('chip'); this.list = $('notes');
    this.isOpen = false; this.busy = false; this.typed = false; this.heard = '';
    this.stream = null; this.rec = null; this.chunks = []; this.sr = null;
    this.seen = new Map(); this.build = null; this.notes = []; this.trace = []; this.prevBtn = [];
    this.text.addEventListener('input', () => { this.typed = true; this._stopRecognition(); });
    this.text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.send(); } else if (e.key === 'Escape') { e.preventDefault(); this.cancel(); }
      e.stopPropagation();
    });
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.isOpen) { if (document.activeElement !== this.text) { if (e.key === 'Enter') { e.preventDefault(); this.send(); } else if (e.key === 'Escape') this.cancel(); } return; }
      const st = world.state;
      if (e.code === 'KeyN' && (st === 'play' || st === 'pause' || st === 'end')) this.open(false);
      else if (e.code === 'Enter' && st === 'play') this.open(false); // in a menu Enter chooses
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
      view: { w: innerWidth, h: innerHeight, buffer: `${this.gl.width}x${this.gl.height}`, frameMs: w.lastRaw ? r1(w.lastRaw * 1000) : null, url: location.pathname + location.search },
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
    const sw = this.gl.width, sh = this.gl.height, w = Math.min(1600, sw), h = Math.round(w * sh / sw);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(this.gl, 0, 0, w, h);
    const fs = Math.max(11, Math.round(h / 54)); x.font = `${fs}px monospace`; x.textBaseline = 'top';
    lines.forEach((line, i) => { const y = 8 + i * (fs + 6); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(6, y - 3, x.measureText(line).width + 12, fs + 5); x.fillStyle = '#ffe9b0'; x.fillText(line, 12, y); });
    return c.toDataURL('image/jpeg', 0.86);
  }

  // ---- open / send / cancel ----
  async open(byPad) {
    if (this.off) return; // no inbox to send to
    const w = this.w;
    if (this.isOpen || this.busy || w.state === 'title') return;
    this.isOpen = true; this.typed = false; this.heard = '';
    // capture must never wedge the box: a failed snapshot or frame grab just leaves that part out
    try { this.state = this.snapshot(); } catch (e) { this.state = { error: String(e && e.message || e) }; }
    try { this.shotData = this.shot(this.state.player ? this._hudLines(this.state) : []); } catch { this.shotData = null; }
    // freeze the game where it stands and quiet it so the microphone hears only you
    this.wasManual = w.manual; w.manual = true; w.input.capture = true;
    const a = w.audio; if (a && a.master) { this.gain = a.master.gain.value; a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.03); }
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.shotData) this.img.src = this.shotData; this.img.style.display = this.shotData ? '' : 'none'; this.text.value = ''; this.el.classList.remove('hidden');
    this._mic('Starting the microphone…');
    if (!byPad) this.text.focus();
    this._startRecognition();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!this.isOpen) { this._stopStream(); return; }
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
      this.rec = new MediaRecorder(this.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      this.chunks = []; this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start(); this.recT = performance.now();
      this._mic(this.sr ? '● Listening. Say what you want changed.' : '● Recording (this browser gives no live text).', true);
    } catch {
      this._mic('No microphone: type the note instead.');
      this.text.focus();
    }
  }
  _mic(msg, live) { this.mic.textContent = msg; this.mic.classList.toggle('live', !!live); }
  _startRecognition() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return;
    let settled = '';
    const sr = this.sr = new R();
    sr.lang = navigator.language || 'en-US'; sr.continuous = true; sr.interimResults = true;
    sr.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) settled = `${settled} ${t}`.trim(); else live += t; }
      this.heard = `${settled} ${live}`.trim();
      if (!this.typed) this.text.value = this.heard;
    };
    sr.onerror = () => {};
    sr.onend = () => { if (this.sr === sr && this.isOpen && !this.typed) { try { sr.start(); } catch { /* ended for good */ } } }; // it stops after a silence: keep going
    try { sr.start(); } catch { this.sr = null; }
  }
  _stopRecognition() { const sr = this.sr; this.sr = null; if (sr) { try { sr.stop(); } catch { /* already stopped */ } } }
  _stopStream() { if (this.stream) { for (const t of this.stream.getTracks()) t.stop(); this.stream = null; } }
  _stopRecorder() { // → { blob, seconds } | null
    return new Promise((resolve) => {
      const rec = this.rec; this.rec = null;
      if (!rec || rec.state === 'inactive') { this._stopStream(); return resolve(null); }
      const secs = (performance.now() - this.recT) / 1000;
      rec.onstop = () => { this._stopStream(); resolve(this.chunks.length ? { blob: new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }), seconds: secs } : null); };
      try { rec.stop(); } catch { this._stopStream(); resolve(null); }
    });
  }
  _close() {
    const w = this.w, inp = w.input;
    this.isOpen = false; this.el.classList.add('hidden'); this.text.blur();
    // buttons held while the box was open must not fire in the game when it resumes
    const pad = inp._readPad ? inp._readPad() : null;
    if (pad) { inp._prevBtn = pad.buttons.map((b) => b.pressed || b.value > 0.45); } inp._bWasDown = false; inp._bHeld = 0;
    inp._kPressed.clear(); inp._keys.clear(); inp.capture = false;
    const a = w.audio; if (a && a.master && this.gain != null) a.master.gain.setTargetAtTime(this.gain, a.ctx.currentTime, 0.1);
    w.manual = this.wasManual;
  }
  async cancel() { if (!this.isOpen || this.busy) return; this._stopRecognition(); await this._stopRecorder(); this._close(); }
  async send() {
    if (!this.isOpen || this.busy) return;
    this.busy = true; this._mic('Saving…');
    await new Promise((r) => setTimeout(r, 300)); // let the last words settle
    this._stopRecognition();
    const audio = await this._stopRecorder();
    const text = this.text.value.trim();
    if (!text && (!audio || audio.seconds < 0.8)) { this.busy = false; this._close(); return; } // nothing said: same as cancel
    const body = { text, heard: this.heard, typed: this.typed, state: this.state, shot: this.shotData, voiceSeconds: audio ? r1(audio.seconds) : 0 };
    if (audio) { body.audio = await blobToBase64(audio.blob); body.audioType = audio.blob.type; }
    let id = null;
    try { const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); id = (await r.json()).id; } catch { /* reported below */ }
    this.busy = false; this._close();
    if (id) { this.seen.set(id, 'new'); this.w.hud.hint(`Note ${+id.slice(3)} saved${text ? '' : ' (voice only: no words were recognised)'}. Keep playing.`, 5); this.poll(); }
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
    if (this.off) return;
    let r; try { r = await fetch('/api/feedback', { cache: 'no-store' }); } catch { return; }
    // No inbox behind this page (the game hosted as plain files): the note box switches itself off for good.
    if (r.status === 404 || r.status === 405) { this.off = true; document.body.classList.add('nonotes'); return; }
    if (!r.ok) return;
    try { d = await r.json(); } catch { this.off = true; document.body.classList.add('nonotes'); return; }
    this.notes = d.notes || [];
    for (const n of this.notes) {
      const was = this.seen.get(n.id);
      if (was && was !== n.status && (n.status === 'done' || n.status === 'asked' || n.status === 'skipped')) this.w.hud.hint(`${n.status === 'done' ? '✓' : '•'} Note ${+n.id.slice(3)}: ${esc(n.reply || n.status)}`, 10);
      this.seen.set(n.id, n.status);
    }
    if (this.build == null) this.build = d.build;
    else if (d.build !== this.build && d.build !== '0') { this.chip.textContent = 'A new build is ready · reload (F5) when it suits you'; this.chip.classList.add('on'); }
    this.renderList();
  }
  renderList() {
    if (!this.list) return;
    const label = { new: 'waiting', working: 'being worked on', done: 'addressed', asked: 'question for you', skipped: 'not changed' };
    const rows = this.notes.slice(-5).reverse().map((n) => `<div class="n ${esc(n.status)}"><b>${+n.id.slice(3)}</b><span>${esc((n.text || '(voice only)').slice(0, 110))}${n.reply ? `<em>${esc(n.reply)}</em>` : ''}</span><i>${label[n.status] || esc(n.status)}</i></div>`).join('');
    this.list.innerHTML = rows ? `<h4>Your notes</h4>${rows}` : '';
  }
}

(function install() {
  if (window.__g && window.__g.player) { window.__g.feedback = new Feedback(window.__g); return; }
  setTimeout(install, 100);
})();
