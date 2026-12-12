// node tools/play.mjs --script checks/level-picker.js --query 'norecord&seed=23'
g.audio.muted = true;
g.manual = true;
g.input.virtual = null;
await document.fonts.ready;

const check = (ok, message) => { if (!ok) throw Error(message); };
const tick = () => g.step(1 / 60);
const key = (code) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  tick();
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  tick();
};
const button = (n) => {
  pad.buttons[n].pressed = true;
  tick();
  pad.buttons[n].pressed = false;
  tick();
};
const row = (menu, label) => [...menu.querySelectorAll('.mi')].find((r) => r.textContent === label);
const selected = (menu) => menu.querySelector('.mi.on');
const list = (menu) => menu.querySelector('.mlist');
const fits = (row, box) => {
  const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
  return r.top >= Math.max(0, b.top) - 1 && r.bottom <= Math.min(innerHeight, b.bottom) + 1;
};
const verifyPicker = (menu) => {
  const l = list(menu), back = row(menu, 'Back');
  check(l.querySelectorAll('.num').length === 13 && l.querySelectorAll('.mhd').length === 3 && back,
    'The picker is missing levels, act headings or Back');
  if (innerWidth >= 960 && innerHeight >= 720) {
    check([...l.children].every((r) => fits(r, l)), 'The picker clips a row at desktop size');
  }
  check(l.scrollWidth === l.clientWidth && menu.querySelector('.mdet').getBoundingClientRect().bottom <= innerHeight,
    'A narrow picker clips the list or selected level detail');
  if (l.scrollHeight > l.clientHeight) {
    check(getComputedStyle(l).scrollbarWidth !== 'none', 'The overflowing list hides its scrollbar');
    l.scrollTop = (l.scrollHeight - l.clientHeight) / 2;
    const scrolled = l.scrollTop, top = l.getBoundingClientRect().top;
    const target = [...l.querySelectorAll('.mi:not(.on)')].find((r) => fits(r, l));
    check(target, 'No other level is visible after scrolling');
    target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, screenX: ++pointerX, screenY: 180 }));
    check(list(menu).scrollTop === scrolled && list(menu).getBoundingClientRect().top === top
      && selected(menu).textContent === target.textContent,
      'Hovering a level moved the scrolled list or failed to select the row');
  }
};

let pointerX = 149;
const title = document.getElementById('tmenu');
const pause = document.getElementById('pmenu');
row(title, 'Choose a level').click();
check(selected(title).querySelector('.num')?.textContent === g.LV.num, 'The title picker did not select the current level');
verifyPicker(title);
key('Escape');
check(selected(title).textContent === 'Choose a level', 'Esc did not return to the title menu item');

// Exercise the pad's wraparound from the first level to Back, including scrolling it into view.
const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
try {
  button(0);
  for (let i = 0; i < Number(g.LV.id); i++) button(12);
  check(selected(title).textContent === 'Back' && fits(selected(title), list(title)), 'D-pad could not reach Back');
  await resize(800, 450);
  check(fits(selected(title), list(title)), 'Shrinking the window hid the selected row');
  button(13);
  check(selected(title).querySelector('.num')?.textContent === 'I' && fits(selected(title), list(title)), 'D-pad did not reveal the first level');
  button(1);
} finally {
  delete navigator.getGamepads;
}

title.querySelector('.mi.set').click();
check(g.hard && fits(document.querySelector('#title .ph .kn'), document.body) && fits(row(title, 'Quit to desktop'), document.body),
  'The Hard subtitle clipped the title or last option in a short window');
row(title, g.LV.id > 1 ? 'Continue' : 'Begin').click();
key('Escape');
check(g.state === 'pause', 'Esc did not pause the game');
row(pause, 'Choose a level').click();
check(pause.querySelector('.here') && selected(pause).querySelector('.num')?.textContent === g.LV.num,
  'The pause picker did not mark the current level');
verifyPicker(pause);
const last = row(pause, 'XIIIAmaravati');
last.scrollIntoView({ block: 'nearest' });
const beforeConfirm = list(pause).scrollTop;
last.click();
check(pause.textContent.includes('Leave this level?'), 'Clicking a level from pause did not ask for confirmation');
key('Escape');
check(selected(pause).textContent === 'XIIIAmaravati' && fits(selected(pause), list(pause))
  && list(pause).scrollTop === beforeConfirm, 'Returning from confirmation lost the selection or scroll position');
key('ArrowDown');
check(selected(pause).textContent === 'Back' && fits(selected(pause), list(pause)), 'Keyboard did not reveal Back');
selected(pause).click();
check(selected(pause).textContent === 'Choose a level', 'Clicking Back did not return to the pause menu item');
return 'The title and pause pickers show all levels and preserve mouse, keyboard and D-pad navigation.';
