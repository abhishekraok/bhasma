// node tools/play.mjs --level 13 --script checks/fire-voices.js
// The people at the fires speak (tools/voices.py). Every line of every level has a clip recorded from the words it
// shows; each press plays the next line as it is shown, asked for by the clip's own fingerprint; a line reworded since
// is shown without a voice and the one before it stops; with no sound to play on, the words are shown alone; walking
// off cuts the line short; and a line goes through the master volume and waits while the game is paused.
const { SCENES, lineKey, fnv } = await import('/src/people-lines.js'), CLIPS = (await import('/src/people-voices.js')).default;
const fails = [], keys = new Set();
for (const [lv, sc] of Object.entries(SCENES)) for (const after of [false, true]) for (const [i, [, text]] of (after ? sc.after || [] : sc.lines).entries()) {
  const key = lineKey(lv, after, i), c = CLIPS[key]; keys.add(key);
  if (!c) { fails.push(`${key} is not recorded`); continue; }
  if (c.h !== fnv(text)) { fails.push(`${key} was recorded from other words`); continue; }
  if (!/^[0-9a-f]{8}$/.test(c.c || '')) { fails.push(`${key} has no fingerprint`); continue; }
  const r = await fetch(`voice/${key}.mp3?${c.c}`), n = r.ok ? (await r.arrayBuffer()).byteLength : 0;
  if (!r.ok || n < 4000 || !/audio/.test(r.headers.get('content-type') || '')) fails.push(`voice/${key}.mp3: status ${r.status}, ${n} bytes`);
}
for (const k of Object.keys(CLIPS)) if (!keys.has(k)) fails.push(`${k} is recorded and is no line`);

const P = g.people, A = g.audio, voice0 = A.voice.bind(A), stop0 = A.stopVoice.bind(A), hint0 = g.hud.hint.bind(g.hud), played = [], hints = [];
if (!P || !P.list.length) throw Error('nobody sits at a fire on level 13');
g.hud.hint = (t, d) => { hints.push([t, d]); return hint0(t, d); };
A.muted = true; P.say();
if (voice0('voice/l13-0.mp3') !== false || hints.length !== 1) fails.push('with the sound off a line should be shown and not played');
let stops = 0; A.voice = (url) => { played.push(url); return true; }; A.stopVoice = () => { stops++; };
P.said = 0; for (let i = 0; i < 3; i++) P.say();
const url = (k) => `voice/${k}.mp3?${CLIPS[k].c}`, want = [0, 1, 2].map((i) => url(`l13-${i}`));
if (played.join() !== want.join()) fails.push(`three presses played ${played.join(', ') || 'nothing'}`);
if (!(hints[3][1] >= CLIPS['l13-2'].s + 1.5)) fails.push(`the third line stayed up ${hints[3][1]} s for a clip of ${CLIPS['l13-2'].s} s`);
if (!P.speaker) fails.push('the one speaking was not kept');
const before = stops, start = g.LV.start; g.tp(start.x, start.z); g.step(1 / 60, 3); // and walk off: the fire is far from where you came in
if (stops <= before || P.speaker) fails.push('walking off did not cut the line short');
g.bossDead = true; P.say();
if (played[3] !== url('l13-a0')) fails.push(`after the boss, the first press played ${played[3]}`);
const stopped = stops; P.scene.after[1][1] += ' And more.'; P.say();
if (played.length !== 4 || hints.length !== 6) fails.push('a reworded line should be shown without its old recording');
if (stops <= stopped) fails.push('a line with no voice should still stop the one before it');
A.voice = voice0; A.stopVoice = stop0; g.hud.hint = hint0;
// and for real: a clip plays through the master, waits under the pause menu, and goes on after it
A.muted = false; A.init(); if (A.ctx && A.ctx.state !== 'running') { try { await A.ctx.resume(); } catch (e) { /* reported below */ } }
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// a clip advances in real time, slowly on a busy machine: give it up to 10 s to get where it should, and go on as soon as it has
const until = async (ok) => { for (const t0 = performance.now(); performance.now() - t0 < 10000 && !ok();) await wait(50); return ok(); };
if (!A.voice(url('l13-0'))) fails.push(`the sound would not start (${A.ctx ? A.ctx.state : 'no audio context'})`);
else {
  const el = A._voice; await until(() => !el.paused && el.currentTime > 0.2);
  if (!A._voiceSrc || !A.vox) fails.push('the clip does not go through the master volume');
  if (el.paused || !(el.currentTime > 0.2)) fails.push(`the clip is not playing (at ${el.currentTime.toFixed(2)} s${el.error ? ', error ' + el.error.code : ''})`);
  A.holdVoice(true); await wait(150); const at = el.currentTime; await wait(350);
  if (!el.paused || el.currentTime !== at) fails.push('the clip went on under the pause menu');
  A.holdVoice(false); await until(() => !el.paused && el.currentTime > at);
  if (el.paused || !(el.currentTime > at)) fails.push('the clip did not go on after the pause');
  A.stopVoice(); if (A._voice || !el.paused) fails.push('the clip did not stop');
  A.voice(url('l13-1') + '&fresh'); const el2 = A._voice; A.holdVoice(true); await wait(600); // paused before it has loaded: it waits, and is not thrown away
  if (A._voice !== el2) fails.push('a pause while the clip was loading threw the line away');
  A.holdVoice(false); await until(() => A._voice !== el2 || (!el2.paused && el2.currentTime > 0.1));
  if (A._voice !== el2 || el2.paused || !(el2.currentTime > 0.1)) fails.push('a clip paused while loading did not play after the pause');
  A.stopVoice();
}
A.muted = true;
if (fails.length) throw Error(fails.join('; '));
return `${keys.size} lines, each with a clip of its own words; a press plays the next, a reworded line is shown unvoiced, walking off cuts it short, and a clip waits under the pause menu.`;
