// node tools/play.mjs --level 8 --script checks/start-menu.js --query 'norecord'
// Every page of the start menu opens and comes back: a page that throws while it draws leaves the list in place.
g.audio.muted = true;
const menu = document.getElementById('tmenu'), text = () => menu.innerText.replace(/\s+/g, ' ');
const row = (label) => { const el = [...menu.querySelectorAll('.mi')].find(e => e.innerText.trim().toLowerCase().startsWith(label)); if (!el) throw Error(`The start menu has no "${label}": ${text()}`); return el; };
for (const [label, shows] of [['choose a level', /Badami/i], ['settings', /Volume/i], ['controls', /Light attack/i], ['hints', /homa fire/i], ['about', /open source.*github\.com/i]]) {
  row(label).click(); await sleep(120);
  if (!shows.test(text())) throw Error(`"${label}" did not open: ${text().slice(0, 120)}`);
  if (label === 'controls') {
    for (const [device, button] of [['kbm', 'F'], ['pad', 'RT']]) {
      g.input.device = device; g.step(1 / 60);
      const heavy = [...menu.querySelectorAll('.ctl div')].find(el => el.textContent.startsWith('Heavy attack'));
      if (!heavy?.textContent.includes('hold to charge') || heavy.querySelector('i')?.textContent !== button) throw Error(`Missing charge instruction for ${button}`);
    }
    const back = row('back');
    back.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    g.step(1 / 60);
    if (!back.isConnected) throw Error('Switching from pad to mouse replaced Back during the click');
  }
  row('back').click(); await sleep(120);
}

// A synthetic menu click has no browser gesture. Check the request and the unlocked fallback.
g.manual = true;
const canvas = g.input.canvas;
let requests = 0;
canvas.requestPointerLock = () => { requests++; return Promise.reject(new Error('denied')); };
g.input.device = 'pad';
row('continue').click();
if (requests !== 1 || g.state !== 'play') throw Error('Continue did not ask for mouse look');
g.step(1 / 60, 240);
const yaw = g.cam.yaw;
canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 50 }));
g.step(1 / 60);
if (!(g.cam.yaw < yaw)) throw Error('Moving the mouse right should turn the camera right without a click');
const click = () => {
  for (const type of ['mousedown', 'mouseup']) canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));
  g.step(1 / 60);
};
click();
if (requests !== 2 || g.input.pressed.has('light')) throw Error('The capture click should only ask for the mouse');
click();
if (!g.input.pressed.has('light')) throw Error('Denied pointer lock prevented an attack');
return 'Start menu, charge controls, mouse look and click fallback passed.';
