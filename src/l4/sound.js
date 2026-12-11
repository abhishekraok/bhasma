// The level's sound: GameAudio.update, copied and changed. The wind blows harder on the open ridge and the crown,
// and the fight has no drum in it: in the first half only the drone and a slow double beat, like a heart; when the
// cloud comes over the crown even that stops, and there is nothing but the wind and what you strike.
const SA = 146.83;

export function windAndSilence(world) {
  const A = world.audio;
  A.update = function (dt, st) { // st: {zone, fireNear (0..1), boss (0,1,2), dead}
    const c = this.ctx; if (!c || c.state !== 'running' || this.muted) return;
    const now = c.currentTime; this.t += dt;
    const lv = world.level, zn = lv.zone(world.player.pos.z), open = zn === 0 ? 0.3 : 1, veil = lv.veilK || 0;
    this.whistle ||= this._bed(820, 9, 0, this.amb);
    const gust = 0.55 + 0.45 * Math.sin(this.t * 0.37) * Math.sin(this.t * 0.11 + 1.3);
    this.wind.g.gain.setTargetAtTime(0.035 + 0.075 * open * gust + 0.1 * veil, now, 0.5);
    this.wind.f.frequency.setTargetAtTime(260 + 300 * gust * open + 220 * veil, now, 0.6);
    this.whistle.g.gain.setTargetAtTime((0.004 + 0.012 * Math.max(0, gust - 0.5)) * open + 0.012 * veil, now, 0.8);
    this.whistle.f.frequency.setTargetAtTime(700 + 420 * gust, now, 0.8);
    this.fireBed.g.gain.setTargetAtTime(st.fireNear * 0.16, now, 0.15);
    if (st.fireNear > 0.05 && Math.random() < dt * 16 * st.fireNear) this._noise({ dur: 0.02 + Math.random() * 0.03, type: 'highpass', f0: 1200 + Math.random() * 2500, gain: 0.05 * st.fireNear * (0.4 + Math.random()), dest: this.amb });
    if (zn === 0 && now > this.nextChirp) { // a few crickets still, in the last of the trees
      this.nextChirp = now + 0.9 + Math.random() * 1.6; const f = 4300 + Math.random() * 700, g = 0.008 * (0.5 + Math.random());
      for (let i = 0; i < 3; i++) this._tone({ f0: f, dur: 0.045, gain: g, when: now + i * 0.07, dest: this.amb });
    }
    const bossOn = st.boss > 0 && !st.dead, cloud = st.boss > 1;
    // tanpura: Pa Sa' Sa' Sa (gone when the cloud comes)
    if (now > this.nextPluck - 0.1) {
      const seq = [3 / 2, 2, 2, 1], m = seq[this.pluckI++ % 4], t = this.nextPluck, f = SA * m * 0.5;
      if (!(bossOn && cloud)) for (const [h, g] of [[1, 0.1], [2, 0.05]]) this._tone({ f0: f * h, dur: 3.2, type: 'sawtooth', gain: g * (bossOn ? 0.55 : 1), a: 0.03, lp: 260, lp1: 1900, lpT: 0.7, q: 5, when: t, dest: this.mus, rev: 0.5 });
      this.nextPluck += bossOn ? 1.4 : 1.15;
    }
    if (!bossOn && !st.dead && now > this.nextPhrase) { // sparse flute while climbing
      this.nextPhrase = now + 10 + Math.random() * 10;
      const scale = [1, 6 / 5, 4 / 3, 3 / 2, 9 / 5, 2]; let i = 2 + Math.floor(Math.random() * 3), t = now + 0.1;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const d = 0.9 + Math.random() * 1.3, f = SA * 2 * scale[i];
        this._tone({ f0: f * 0.97, f1: f, dur: d + 0.6, gain: 0.045, a: 0.18, hold: d * 0.5, vib: 5, vibD: 3, when: t, dest: this.mus, rev: 0.9 });
        this._noise({ dur: d, f0: f * 2, q: 6, gain: 0.006, a: 0.1, when: t, dest: this.mus, rev: 0.6 });
        t += d; i = Math.max(0, Math.min(5, i + (Math.random() < 0.6 ? -1 : 1)));
      }
    }
    if (bossOn && !cloud) { // a heart, slow: lub-dub
      if (!this.nextBeat || this.nextBeat < now - 0.5) this.nextBeat = now + 0.2;
      while (this.nextBeat < now + 0.2) {
        const t = this.nextBeat;
        // each beat has a knock an octave up: the low note alone is lost on small speakers, and the fight then sounds like the climb (note fb-0021)
        for (const [dt2, f, g] of [[0, 70, 0.46], [0.26, 62, 0.32]]) {
          this._tone({ f0: f, f1: f * 0.57, dur: 0.32, gain: g, when: t + dt2, dest: this.mus });
          this._tone({ f0: f * 2, f1: f, dur: 0.16, gain: g * 0.6, when: t + dt2, dest: this.mus });
          this._noise({ dur: 0.05, type: 'lowpass', f0: 420, gain: g * 0.3, when: t + dt2, dest: this.mus });
        }
        this.nextBeat += 1.5;
      }
    } else this.nextBeat = 0;
  };
}
