// node tools/play.mjs --level 1 --script checks/first-level-cues.js --query 'skip&norecord'
// The first level is the one that still explains itself in play: a cue shows there, and joins the Hints page as well.
g.step(1 / 60, 2); g.onBossPhase(); g.step(1 / 60, 2);
const cue = 'The blade takes fire.';
if (!g.hud.hintEl.classList.contains('on') || g.hud.hintEl.textContent !== cue) throw Error(`The first level should show its cue: ${g.hud.hintEl.textContent}`);
if (g.cues.join() !== cue) throw Error(`Expected the cue on the Hints page: ${g.cues}`);
return 'The first level shows a cue in play and keeps it for the Hints page.';
