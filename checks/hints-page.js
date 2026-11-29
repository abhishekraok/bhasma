// node tools/play.mjs --level 8 --script checks/hints-page.js --query 'skip&norecord'
g.audio.muted = true; g.input.virtual = null; // a skip run takes its input from a script: give the keyboard back
const tick = (frames = 1) => g.step(1 / 60, frames);
const menu = document.getElementById('pmenu'), text = () => menu.innerText.replace(/\s+/g, ' ');
const row = (label) => { const el = [...menu.querySelectorAll('.mi')].find(e => e.innerText.trim().toLowerCase().startsWith(label)); if (!el) throw Error(`The pause menu has no "${label}": ${text()}`); return el; };

// Walking into a hint's place shows nothing.
g.tp(1.2, -4.4, Math.PI); tick(30);
if (g.hud.hintEl.classList.contains('on')) throw Error(`A hint showed in play: ${g.hud.hintEl.innerText}`);

// The Hints page opens on the one for that place, and steps back to the one before it.
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); tick();
window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape', bubbles: true })); tick();
if (g.state !== 'pause') throw Error('Esc did not open the pause menu');
row('hints').click();
if (!/kneels with its back to you/.test(text()) || !/2 \/ 2/.test(text())) throw Error(`Expected the second of two hints: ${text()}`);
row('hint').querySelector('[data-d="-1"]').click();
if (!/At a homa fire/.test(text()) || !/1 \/ 2/.test(text())) throw Error(`Expected the first hint: ${text()}`);

// A cue past the first level is not shown in play either: it joins the page, after the hints.
g.cue('The first of them falls.', 3); tick(2);
if (g.hud.hintEl.classList.contains('on')) throw Error('A cue showed in play in level 8');
row('hint').querySelector('[data-d="-1"]').click();
if (!/The first of them falls/.test(text()) || !/3 \/ 3/.test(text())) throw Error(`Expected the cue as the third page: ${text()}`);
return 'No hint or cue shows in play; the Hints page lists them as far as the player has come, the latest first.';
