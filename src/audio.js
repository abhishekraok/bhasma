// All sound is synthesised with WebAudio: combat foley, ambience, a tanpura-like drone and a 7-beat boss drum cycle.
const SA = 146.83; // tonic (D3)
const BHAIRAV = [1, 16 / 15, 5 / 4, 4 / 3, 3 / 2, 8 / 5, 15 / 8, 2];
const MUS = 0.55, AMB = 0.6; // the music's and the ambience's level, which a spoken line dips (voice)

export class GameAudio {
  constructor() { this.ctx = null; this.thr = {}; this.zone = 0; this.fireNear = 0; this.boss = 0; this.t = 0; this.muted = false; this.vol = 1; }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = 0.85 * v; } // the settings menu's volume, 0 to 1
  // A recorded line (public/voice/, made by tools/voices.py): the only sound that is not synthesised. It goes through
  // the master like the rest, so the menu's volume sets it and the note box's silence takes it too (feedback.js), with
  // the music and the ambience dipped while it lasts. The next line, or stopVoice(), ends it; the pause menu holds it
  // where it is (holdVoice). False when there is no sound to play it on, so the caller shows the words alone.
  voice(url) {
    this.stopVoice();
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.vol) return false;
    const el = this._voice = new Audio(url), end = () => { if (this._voice === el) this.stopVoice(); };
    el.onended = el.onerror = end;
    if (!this.vox) { this.vox = this.ctx.createGain(); this.vox.gain.value = 1.15; this.vox.connect(this.master); }
    this._voiceSrc = this.ctx.createMediaElementSource(el); this._voiceSrc.connect(this.vox);
    this._held = false; this._play(el);
    this._dip(0.4);
    return true;
  }
  // start or go on with a clip. A play() that fails ends that clip alone, and not at all while the pause menu holds it:
  // pausing a clip that is still loading rejects its play(), and resume asks again.
  _play(el) { const playing = el.play(); if (playing) playing.catch(() => { if (this._voice === el && !this._held) this.stopVoice(); }); }
  stopVoice() {
    const el = this._voice; if (!el) return;
    this._voice = null; el.onended = el.onerror = null; el.pause();
    if (this._voiceSrc) { this._voiceSrc.disconnect(); this._voiceSrc = null; }
    this._dip(1);
  }
  holdVoice(on) { const el = this._voice; if (!el) return; this._held = !!on; if (on) el.pause(); else this._play(el); }
  _dip(k) { const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(MUS * k, t, 0.25); this.amb.gain.setTargetAtTime(AMB * k, t, 0.25); }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.85 * this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = MUS; this.mus.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = AMB; this.amb.connect(this.master);
    // reverb
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev = c.createConvolver(); this.rev.buffer = ir;
    const rg = c.createGain(); rg.gain.value = 0.5; this.rev.connect(rg); rg.connect(this.master);
    const nl = c.sampleRate * 2; this.nbuf = c.createBuffer(1, nl, c.sampleRate);
    const nd = this.nbuf.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    // continuous beds: wind + fire
    this.wind = this._bed(320, 0.6, 0.05, this.amb); this.fireBed = this._bed(260, 0.5, 0, this.amb);
    this.nextPluck = c.currentTime + 0.5; this.pluckI = 0; this.nextBeat = 0; this.beatI = 0; this.nextPhrase = c.currentTime + 6; this.nextChirp = 0; this.nextDrip = 0;
  }
  _bed(freq, q, gain, dest) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(dest); s.start();
    return { f, g };
  }
  _ok(key, gap) { if (!this.ctx || this.muted || this.ctx.state !== 'running') return false; if (!key) return true; const n = this.ctx.currentTime; if (this.thr[key] && n - this.thr[key] < gap) return false; this.thr[key] = n; return true; }
  _noise(o) { // {dur, type, f0, f1, q, gain, a, when, dest, rev, offset}
    const c = this.ctx, t = (o.when ?? c.currentTime), s = c.createBufferSource(); s.buffer = this.nbuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f0, t); if (o.fm) f.frequency.exponentialRampToValueAtTime(o.fm, t + o.dur * 0.4); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    const g = c.createGain(), a = o.a ?? 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(f); f.connect(g); g.connect(o.dest || this.sfx); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; g.connect(r); r.connect(this.rev); }
    s.start(t, o.offset ?? Math.random() * 1.5); s.stop(t + o.dur + 0.05);
  }
  _tone(o) { // {f0, f1, dur, type, gain, a, when, dest, rev, vib, vibD, lp}
    const c = this.ctx, t = (o.when ?? c.currentTime), os = c.createOscillator(); os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f0, t); if (o.f1) os.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = o.vibD ?? 4; l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + o.dur + 0.1); }
    const g = c.createGain(), a = o.a ?? 0.004;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain, t + a);
    if (o.hold) g.gain.setValueAtTime(o.gain, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node = os;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = o.lpType || 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + (o.lpT ?? o.dur)); f.Q.value = o.q ?? 1; os.connect(f); node = f; }
    node.connect(g); g.connect(o.dest || this.sfx); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; g.connect(r); r.connect(this.rev); }
    os.start(t); os.stop(t + o.dur + 0.05);
  }

  // ---------------- combat ----------------
  boarScrape(side, big) {
    if (!this._ok()) return;
    const dest = this.ctx.createStereoPanner?.() ?? this.sfx;
    if (dest.pan) { dest.pan.value = 0.8 * Math.max(-1, Math.min(1, side)); dest.connect(this.sfx); }
    this._tone({ f0: big ? 90 : 145, f1: big ? 45 : 72, type: 'triangle', dur: 0.1, gain: big ? 0.24 : 0.14, dest });
    this._noise({ f0: 630, fm: 1650, f1: 430, q: 0.75, a: 0.035, dur: 0.29, gain: big ? 0.38 : 0.28, dest, offset: 0.42 });
  }
  whoosh(k = 1, enemy = false) { if (!this._ok()) return; this._noise({ dur: 0.2 * k, f0: enemy ? 300 : 500, fm: enemy ? 1100 / k : 1900 / k, f1: 350, q: 1.3, gain: enemy ? 0.2 : 0.26 }); }
  hit(heavy, big) {
    if (!this._ok('hit', 0.03)) return;
    this._noise({ dur: heavy ? 0.2 : 0.12, type: 'lowpass', f0: 3200, f1: 250, gain: 0.55 });
    this._tone({ f0: heavy ? 150 : 180, f1: 45, dur: heavy ? 0.24 : 0.15, gain: heavy ? 0.8 : 0.55 });
    this._noise({ dur: 0.07, type: 'highpass', f0: 2500, gain: 0.22 });
    if (heavy) this._noise({ dur: 0.3, f0: 700, f1: 200, q: 0.7, gain: 0.35, rev: 0.3 });
    if (big) this._tone({ f0: 90, f1: 38, dur: 0.3, gain: 0.5 });
  }
  block(k = 1) {
    if (!this._ok('block', 0.04)) return;
    for (const [f, d, g] of [[1046, 0.3, 0.1], [1568, 0.26, 0.08], [2349, 0.2, 0.06], [3520, 0.14, 0.05], [523, 0.2, 0.07]]) this._tone({ f0: f * (0.97 + Math.random() * 0.06), dur: d, gain: g * k, rev: 0.25 });
    this._noise({ dur: 0.05, type: 'highpass', f0: 3000, gain: 0.3 * k }); this._tone({ f0: 140, f1: 60, dur: 0.12, gain: 0.4 * k });
  }
  guardBreak() { if (!this._ok()) return; this._tone({ f0: 220, f1: 50, dur: 0.4, gain: 0.6, type: 'triangle' }); this._noise({ dur: 0.35, f0: 1800, f1: 300, q: 0.8, gain: 0.4, rev: 0.3 }); for (const f of [830, 1244, 1661]) this._tone({ f0: f, f1: f * 0.8, dur: 0.5, gain: 0.07, rev: 0.4 }); }
  hurt(heavy) { if (!this._ok()) return; this._tone({ f0: 120, f1: 42, dur: 0.25, gain: 0.8 }); this._noise({ dur: 0.16, type: 'lowpass', f0: 1800, f1: 200, gain: 0.5 }); this._tone({ f0: 165, f1: 105, dur: 0.22, type: 'sawtooth', gain: 0.16, lp: 900, q: 3 }); if (heavy) this._noise({ dur: 0.4, f0: 300, f1: 80, q: 0.6, gain: 0.5 }); }
  crit() { if (!this._ok()) return; for (const f of [1760, 2640, 3520]) this._tone({ f0: f, dur: 0.5, gain: 0.06, rev: 0.5 }); }
  roll() { if (!this._ok()) return; this._noise({ dur: 0.34, f0: 350, fm: 950, f1: 280, q: 0.7, gain: 0.14 }); }
  step(zone, k = 1) {
    if (!this._ok('step', 0.05)) return;
    if (zone === 3) { this._noise({ dur: 0.14, f0: 1500 + Math.random() * 600, f1: 600, q: 0.8, gain: 0.08 * k }); return; }
    this._noise({ dur: 0.07, type: 'lowpass', f0: zone === 0 ? 480 + Math.random() * 150 : 950 + Math.random() * 300, f1: 180, gain: (zone === 0 ? 0.11 : 0.09) * k });
    if (zone !== 0) this._noise({ dur: 0.02, type: 'highpass', f0: 2600, gain: 0.025 * k });
  }
  deny() { if (!this._ok('deny', 0.25)) return; this._tone({ f0: 130, f1: 90, dur: 0.1, gain: 0.16, type: 'triangle' }); }
  drink() { if (!this._ok()) return; const n = this.ctx.currentTime; for (let i = 0; i < 3; i++) this._tone({ f0: 430 - i * 30, f1: 290, dur: 0.1, gain: 0.14, when: n + i * 0.14 }); for (const f of [880, 1320, 1760]) this._tone({ f0: f, dur: 1.2, gain: 0.03, a: 0.3, when: n + 0.35, rev: 0.6 }); }
  // own: a kind outside these tables gives its voice in its definition, EDEF.x.voice = [pitch in Hz, big?]; pitch 0 is silence
  growl(kind, attack, own) {
    if (own && own[0] === 0) return;
    if (!this._ok('g' + kind, 0.35)) return;
    const big = own ? !!own[1] : kind === 'boss' || kind === 'trishira' || kind === 'bhudara';
    const f = own ? own[0] : { preta: 96, archer: 110, sentinel: 78, pishacha: 170, brute: 60, boss: 46, shula: 104, trishira: 54, handi: 132, bhudara: 40 }[kind] || 90, dur = big ? 0.8 : 0.42;
    this._tone({ f0: f * (attack ? 1.25 : 1), f1: f * 0.75, dur, type: 'sawtooth', gain: big ? 0.3 : 0.13, lp: 600, lp1: 1300, lpT: dur * 0.5, q: 4, vib: kind === 'pishacha' ? 28 : 13, vibD: f * 0.12, rev: 0.3 });
    this._noise({ dur: dur * 0.9, f0: 700, f1: 1500, q: 1.5, gain: 0.05 });
  }
  enemyDie(kind, own) { if (!this._ok()) return; const f = own ? (own[1] ? 60 : Math.max(60, own[0] || 110)) : kind === 'boss' || kind === 'trishira' || kind === 'bhudara' ? 60 : kind === 'brute' ? 70 : 110; this._tone({ f0: f, f1: f * 0.45, dur: 0.9, type: 'sawtooth', gain: 0.16, lp: 900, lp1: 250, q: 3, vib: 9, vibD: 8, rev: 0.5 }); this._noise({ dur: 1.3, type: 'highpass', f0: 4000, f1: 900, gain: 0.07, a: 0.3 }); }
  bow() { if (!this._ok()) return; this._tone({ f0: 240, f1: 170, dur: 0.18, gain: 0.25, type: 'triangle' }); this._noise({ dur: 0.25, f0: 2500, f1: 5000, q: 2, gain: 0.07 }); }
  slam(r = 2, k = 1) { if (k < 0.02 || !this._ok()) return; this._tone({ f0: 80, f1: 26, dur: 0.6, gain: 1.0 * k }); this._noise({ dur: 0.45, type: 'lowpass', f0: 900, f1: 90, gain: 0.7 * k, rev: 0.5 }); this._noise({ dur: 0.9, f0: 180, f1: 60, q: 0.6, gain: 0.3 * r * 0.4 * k, rev: 0.4 }); } // k: turned down for distance
  rumble(k = 1) { if (k < 0.02 || !this._ok('rumble', 0.15)) return; this._noise({ dur: 0.36, type: 'lowpass', f0: 170, f1: 70, gain: 0.55 * k, a: 0.05 }); this._tone({ f0: 47, f1: 38, dur: 0.32, gain: 0.4 * k, a: 0.04 }); } // a boulder rolling: called every tick, loudness k by how near
  clack() { if (!this._ok()) return; this._tone({ f0: 210, f1: 120, dur: 0.09, gain: 0.3, type: 'square', lp: 1100 }); this._noise({ dur: 0.07, f0: 1400, q: 0.8, gain: 0.25 }); } // stone or timber giving way
  roar() { if (!this._ok()) return; this._tone({ f0: 82, f1: 44, dur: 1.7, type: 'sawtooth', gain: 0.5, lp: 420, lp1: 1500, lpT: 0.5, q: 3, vib: 15, vibD: 9, rev: 0.7, a: 0.08 }); this._tone({ f0: 123, f1: 60, dur: 1.5, type: 'square', gain: 0.14, lp: 700, vib: 19, vibD: 12, rev: 0.5, a: 0.1 }); this._noise({ dur: 1.6, f0: 500, fm: 1600, f1: 400, q: 0.9, gain: 0.3, a: 0.1, rev: 0.6 }); }
  fireWave() { if (!this._ok()) return; this._noise({ dur: 1.1, f0: 250, fm: 1400, f1: 300, q: 0.6, gain: 0.4, a: 0.05 }); this._tone({ f0: 60, f1: 35, dur: 0.8, gain: 0.5 }); }
  thunder() { if (!this._ok('th', 0.08)) return; this._noise({ dur: 0.08, type: 'highpass', f0: 2600, gain: 0.6 }); this._noise({ dur: 1.5, type: 'lowpass', f0: 1500, f1: 70, gain: 0.75, a: 0.004, rev: 0.6 }); this._tone({ f0: 72, f1: 28, dur: 1.1, gain: 0.8 }); }
  charge() { if (!this._ok('ch', 0.3)) return; this._tone({ f0: 320, f1: 1500, dur: 0.9, gain: 0.05, type: 'sawtooth', lp: 3200, a: 0.2, rev: 0.4 }); this._noise({ dur: 0.9, f0: 3000, f1: 6000, q: 3, gain: 0.04, a: 0.3 }); }
  bell() { if (!this._ok()) return; const f0 = 392; for (const [m, d, g] of [[1, 3.4, 0.16], [2.0, 2.4, 0.09], [2.76, 1.8, 0.07], [4.07, 1.2, 0.05], [5.42, 0.8, 0.03], [0.5, 3.0, 0.08]]) this._tone({ f0: f0 * m, dur: d, gain: g, rev: 0.7 }); this._noise({ dur: 0.03, type: 'highpass', f0: 3000, gain: 0.15 }); }
  kindle() { if (!this._ok()) return; this._noise({ dur: 0.9, type: 'lowpass', f0: 200, fm: 2200, f1: 500, gain: 0.5, a: 0.05, rev: 0.3 }); this._tone({ f0: 70, f1: 40, dur: 0.7, gain: 0.5 }); const n = this.ctx.currentTime; setTimeout(() => this.bell(), 250); void n; }
  conch() { if (!this._ok()) return; for (const [m, g] of [[1, 0.16], [2, 0.06], [3, 0.03]]) this._tone({ f0: 233 * m, f1: 247 * m, dur: 3.6, type: m === 1 ? 'sawtooth' : 'triangle', gain: g, a: 0.5, hold: 1.8, lp: 500, lp1: 1500, lpT: 1.5, q: 2, vib: 5, vibD: 2.5, rev: 0.8 }); }
  deathToll() { if (!this._ok()) return; for (const [f, g] of [[73.4, 0.5], [110, 0.25], [146.8, 0.15], [155.6, 0.08]]) this._tone({ f0: f, dur: 4, gain: g, rev: 0.8 }); this._noise({ dur: 2.5, type: 'lowpass', f0: 300, f1: 80, gain: 0.25, a: 0.6, rev: 0.6 }); }
  pickup() { if (!this._ok()) return; const n = this.ctx.currentTime; [1, 5 / 4, 3 / 2, 2].forEach((m, i) => this._tone({ f0: SA * 4 * m, dur: 0.9, gain: 0.07, when: n + i * 0.09, rev: 0.6 })); }
  ui() { if (!this._ok('ui', 0.05)) return; this._tone({ f0: 660, dur: 0.08, gain: 0.07 }); }

  // ---------------- beds & music (call every frame with real dt) ----------------
  update(dt, st) { // st: {zone, fireNear (0..1), boss (0,1,2), dead}
    const c = this.ctx; if (!c || c.state !== 'running' || this.muted) return;
    const now = c.currentTime; this.t += dt;
    this.wind.g.gain.setTargetAtTime((st.zone === 2 ? 0.025 : 0.05) * (0.7 + 0.5 * Math.sin(this.t * 0.31) * Math.sin(this.t * 0.13)), now, 0.4);
    this.wind.f.frequency.setTargetAtTime(280 + 160 * Math.sin(this.t * 0.2), now, 0.5);
    this.fireBed.g.gain.setTargetAtTime(st.fireNear * 0.16, now, 0.15);
    if (st.fireNear > 0.05 && Math.random() < dt * 16 * st.fireNear) this._noise({ dur: 0.02 + Math.random() * 0.03, type: 'highpass', f0: 1200 + Math.random() * 2500, gain: 0.05 * st.fireNear * (0.4 + Math.random()), dest: this.amb });
    if (st.zone <= 1 && now > this.nextChirp) { // crickets
      this.nextChirp = now + 0.5 + Math.random() * 1.1; const f = 4300 + Math.random() * 700, g = (st.zone === 0 ? 0.014 : 0.007) * (0.5 + Math.random());
      for (let i = 0; i < 3; i++) this._tone({ f0: f, dur: 0.045, gain: g, when: now + i * 0.07, dest: this.amb });
    }
    if (st.zone === 2 && now > this.nextDrip) { this.nextDrip = now + 1.5 + Math.random() * 4; this._tone({ f0: 1300 + Math.random() * 600, f1: 800, dur: 0.09, gain: 0.05, rev: 0.9, dest: this.amb }); }
    // tanpura: Pa Sa' Sa' Sa
    const bossOn = st.boss > 0 && !st.dead;
    if (now > this.nextPluck - 0.1) {
      const seq = [3 / 2, 2, 2, 1], m = seq[this.pluckI++ % 4], t = this.nextPluck, f = SA * m * 0.5;
      for (const [h, g] of [[1, 0.1], [2, 0.05]]) this._tone({ f0: f * h, dur: 3.2, type: 'sawtooth', gain: g * (bossOn ? 0.7 : 1), a: 0.03, lp: 260, lp1: 1900, lpT: 0.7, q: 5, when: t, dest: this.mus, rev: 0.5 });
      this.nextPluck += bossOn ? 0.82 : 1.15;
    }
    // sparse flute phrases while exploring
    if (!bossOn && !st.dead && now > this.nextPhrase) {
      this.nextPhrase = now + 9 + Math.random() * 9;
      const scale = [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5, 2]; let i = 2 + Math.floor(Math.random() * 3), t = now + 0.1;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const d = 0.9 + Math.random() * 1.3, f = SA * 2 * scale[i];
        this._tone({ f0: f * 0.97, f1: f, dur: d + 0.6, gain: 0.05, a: 0.18, hold: d * 0.5, vib: 5, vibD: 3, when: t, dest: this.mus, rev: 0.9 });
        this._noise({ dur: d, f0: f * 2, q: 6, gain: 0.006, a: 0.1, when: t, dest: this.mus, rev: 0.6 });
        t += d; i = Math.max(0, Math.min(5, i + (Math.random() < 0.6 ? -1 : 1)));
      }
    }
    // boss: 7-beat cycle (3+2+2) on a low drum, quicker in phase 2
    if (bossOn) {
      if (!this.nextBeat || this.nextBeat < now - 0.5) { this.nextBeat = now + 0.1; this.beatI = 0; }
      const spb = 60 / (st.boss > 1 ? 168 : 138) / 2;
      while (this.nextBeat < now + 0.2) {
        const i = this.beatI % 14, t = this.nextBeat;
        const dha = [0, 6, 10].includes(i), na = [3, 4, 8, 12, 13].includes(i), ge = st.boss > 1 && [2, 5, 9, 11].includes(i);
        if (dha) { this._tone({ f0: 104, f1: 52, dur: 0.34, gain: 0.5, when: t, dest: this.mus }); this._noise({ dur: 0.05, type: 'lowpass', f0: 900, gain: 0.2, when: t, dest: this.mus }); }
        if (na) { this._tone({ f0: 330, f1: 300, dur: 0.12, gain: 0.13, when: t, dest: this.mus, lp: 1400, q: 6 }); this._noise({ dur: 0.03, f0: 2200, q: 2, gain: 0.08, when: t, dest: this.mus }); }
        if (ge) this._tone({ f0: 150, f1: 95, dur: 0.16, gain: 0.22, when: t, dest: this.mus });
        if (i === 0 && this.beatI % 28 === 0) { // a slow Bhairav phrase on a bowed voice
          let tt = t; const ph = [[0, 2], [1, 1], [2, 1], [1, 1.5], [0, 2.5]]; const up = Math.random() < 0.5 ? 0 : 3;
          for (const [deg, len] of ph) { const f = SA * BHAIRAV[Math.min(7, deg + up)]; this._tone({ f0: f, dur: len * spb * 2 + 0.3, type: 'sawtooth', gain: 0.07, a: 0.08, hold: len * spb, lp: 1500, q: 2, vib: 5.5, vibD: 2.5, when: tt, dest: this.mus, rev: 0.7 }); tt += len * spb * 2; }
        }
        this.nextBeat += spb; this.beatI++;
      }
    } else this.nextBeat = 0;
  }
}
