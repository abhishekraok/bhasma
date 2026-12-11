// node tools/play.mjs --level 13 --script checks/fire-voices.js
// The people at the fires speak (tools/voices.py). Every line of every level has a clip recorded from the words it
// shows; each press plays the next line as it is shown; a line reworded since is shown without a voice; with no sound
// to play on, the words are shown alone; and walking off cuts the line short.
const { SCENES, lineKey, fnv } = await import('/src/people-lines.js'), CLIPS = (await import('/src/people-voices.js')).default;
const fails = [], keys = new Set();
for (const [lv, sc] of Object.entries(SCENES)) for (const after of [false, true]) for (const [i, [, text]] of (after ? sc.after || [] : sc.lines).entries()) {
  const key = lineKey(lv, after, i), c = CLIPS[key]; keys.add(key);
  if (!c) { fails.push(`${key} is not recorded`); continue; }
  if (c.h !== fnv(text)) { fails.push(`${key} was recorded from other words`); continue; }
  const r = await fetch(`voice/${key}.mp3`), n = r.ok ? (await r.arrayBuffer()).byteLength : 0;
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
const want = [0, 1, 2].map((i) => `voice/l13-${i}.mp3`);
if (played.join() !== want.join()) fails.push(`three presses played ${played.join(', ') || 'nothing'}`);
if (!(hints[3][1] >= CLIPS['l13-2'].s + 1.5)) fails.push(`the third line stayed up ${hints[3][1]} s for a clip of ${CLIPS['l13-2'].s} s`);
if (!P.speaker) fails.push('the one speaking was not kept');
const start = g.LV.start; g.tp(start.x, start.z); g.step(1 / 60, 3); // and walk off: the fire is far from where you came in
if (!stops || P.speaker) fails.push('walking off did not cut the line short');
g.bossDead = true; P.say();
if (played[3] !== 'voice/l13-a0.mp3') fails.push(`after the boss, the first press played ${played[3]}`);
P.scene.after[1][1] += ' And more.'; P.say();
if (played.length !== 4 || hints.length !== 6) fails.push('a reworded line should be shown without its old recording');
A.voice = voice0; A.stopVoice = stop0; g.hud.hint = hint0;
if (fails.length) throw Error(fails.join('; '));
return `${keys.size} lines, each with a clip of its own words; a press plays the next, a reworded line is shown unvoiced, and walking off cuts it short.`;
