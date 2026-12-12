// Unified input: keyboard + mouse, Xbox-style gamepad (standard mapping), and a virtual source for the playtest bot.
// Each frame poll() produces: move (x right, y forward), look deltas (radians), held flags, and a set of pressed actions.

const DEAD = 0.2;
const TAP_TIME = 0.24; // B held shorter than this = roll, longer = sprint

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.device = 'kbm';
    this.move = { x: 0, y: 0 };
    this.lookDX = 0; this.lookDY = 0;
    this.sprint = false; this.block = false; this.heavyHeld = false; // held flags; heavyHeld charges a heavy (player.js, CHARGE)
    this.pressed = new Set();
    this.nav = new Set(); // menu steps this frame: up, down, left, right, ok, back
    this.menu = false; // set while a menu is open: B there means back, not a roll on release
    this.invertY = false; this.noRumble = false; // settings
    this.lockLost = false; // the mouse lock went away during play (Esc in the browser, alt-tab): main.js pauses
    this._navDir = ''; this._navT = 0;
    this.anyPressed = false;
    this.virtual = null;
    this.padConnected = false;
    this.padName = '';

    this._keys = new Set();
    this._kPressed = new Set();
    this._mouseDX = 0; this._mouseDY = 0;
    this._mouseBtn = [false, false, false];
    this._prevBtn = [];
    this._bHeld = 0; this._bArmed = false;
    this._stickFlick = 0;
    this._pad = null;
    this.sens = { mouse: 0.0024, padYaw: 2.9, padPitch: 1.7 };

    this.capture = false; // set while the note box is open: the game ignores the keyboard
    addEventListener('keydown', (e) => {
      if (e.repeat || this.capture) return;
      this._keys.add(e.code); this._kPressed.add(e.code);
      this.device = 'kbm';
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this._keys.delete(e.code));
    addEventListener('blur', () => { this._keys.clear(); this._mouseBtn = [false, false, false]; });
    // Switch before the menu acts, but only on click. Changing glyphs on mousedown can redraw the button under the pointer.
    addEventListener('click', () => { if (this.menu && !this.capture) this.device = 'kbm'; }, true);
    canvas.addEventListener('mousedown', (e) => {
      if (this.menu || this.capture) return;
      this.device = 'kbm';
      // A level change reloads the page without a gesture. Spend just the first click on capture,
      // so a browser that refuses pointer lock still lets the player attack.
      if (this.lockMouse() && e.button === 0 && !this._usedLockClick) {
        this._usedLockClick = true;
        return;
      }
      this._mouseBtn[e.button] = true;
      this._kPressed.add('Mouse' + e.button);
    });
    addEventListener('mouseup', (e) => { this._mouseBtn[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (this.menu || this.capture) return;
      if (document.pointerLockElement === canvas || (e.target === canvas && this.device === 'kbm')) {
        this._mouseDX += e.movementX; this._mouseDY += e.movementY;
      }
    });
    addEventListener('gamepadconnected', (e) => { this.padConnected = true; this.padName = e.gamepad.id; });
    addEventListener('gamepaddisconnected', () => { this.padConnected = false; });
    this.wantLock = false;
    this._usedLockClick = false;
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (locked) this._usedLockClick = false;
      if (!locked && this._locked && !this.menu && !this.capture) this.lockLost = true;
      this._locked = locked;
    });
  }

  lockMouse() {
    if (!this.wantLock || this.device !== 'kbm' || this.virtual || document.pointerLockElement === this.canvas) return false;
    try {
      this.canvas.requestPointerLock()?.catch(() => {}); // unlocked motion over the canvas still works
      return true;
    } catch { return false; }
  }

  _readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let best = null;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') { best = p; break; }
      if (!best) best = p;
    }
    return best;
  }

  poll(dt) {
    const P = this.pressed; P.clear();
    const NV = this.nav; NV.clear();
    this.anyPressed = false;
    let nx = 0, ny = 0; // the direction held for menus
    let mx = 0, my = 0, ldx = 0, ldy = 0, sprint = false, block = false, heavy = false;

    // ---- virtual (bot) ----
    if (this.virtual) {
      const v = this.virtual;
      this.move.x = v.moveX || 0; this.move.y = v.moveY || 0;
      this.lookDX = v.lookDX || 0; this.lookDY = v.lookDY || 0;
      this.sprint = !!v.sprint; this.block = !!v.block; this.heavyHeld = !!v.heavyHeld;
      if (v.press) { for (const a of v.press) P.add(a); v.press.length = 0; }
      if (P.has('confirm')) NV.add('ok');
      this._kPressed.clear(); this._mouseDX = this._mouseDY = 0;
      return;
    }

    // ---- keyboard / mouse ----
    const K = this._keys, KP = this._kPressed;
    if (K.has('KeyW') || K.has('ArrowUp')) my += 1;
    if (K.has('KeyS') || K.has('ArrowDown')) my -= 1;
    if (K.has('KeyD') || K.has('ArrowRight')) mx += 1;
    if (K.has('KeyA') || K.has('ArrowLeft')) mx -= 1;
    const kl = Math.hypot(mx, my);
    if (kl > 1) { mx /= kl; my /= kl; }
    if (K.has('ControlLeft') || K.has('AltLeft')) { mx *= 0.45; my *= 0.45; } // walk
    sprint = K.has('ShiftLeft') || K.has('ShiftRight');
    block = this._mouseBtn[2] || K.has('KeyC');
    ldx += this._mouseDX * this.sens.mouse; ldy += this._mouseDY * this.sens.mouse;
    this._mouseDX = this._mouseDY = 0;
    if (KP.has('Mouse0') || KP.has('KeyJ')) P.add('light');
    if (KP.has('KeyF') || KP.has('KeyK')) P.add('heavy');
    heavy = K.has('KeyF') || K.has('KeyK');
    if (KP.has('Space')) P.add('dodge');
    if (KP.has('KeyR')) P.add('heal');
    if (KP.has('KeyV')) P.add('parry');
    if (KP.has('KeyQ') || KP.has('Tab') || KP.has('Mouse1')) P.add('lock');
    if (KP.has('KeyE')) P.add('interact');
    if (KP.has('KeyT')) P.add('offer');
    if (KP.has('Escape') || KP.has('KeyP')) P.add('pause');
    if (KP.has('Enter')) P.add('confirm');
    if (KP.has('KeyZ')) P.add('targetLeft');
    if (KP.has('KeyX')) P.add('targetRight');
    if (KP.has('Enter') || KP.has('NumpadEnter') || KP.has('Space') || KP.has('KeyE')) NV.add('ok');
    if (KP.has('Escape') || KP.has('Backspace')) NV.add('back');
    if (K.has('KeyW') || K.has('ArrowUp')) ny = 1; else if (K.has('KeyS') || K.has('ArrowDown')) ny = -1;
    if (K.has('KeyA') || K.has('ArrowLeft')) nx = -1; else if (K.has('KeyD') || K.has('ArrowRight')) nx = 1;
    const tap = KP.has('KeyW') || KP.has('ArrowUp') ? 'up' : KP.has('KeyS') || KP.has('ArrowDown') ? 'down' : KP.has('KeyA') || KP.has('ArrowLeft') ? 'left' : KP.has('KeyD') || KP.has('ArrowRight') ? 'right' : ''; // a key let go within the frame
    if (KP.size) this.anyPressed = true;
    KP.clear();

    // ---- gamepad ----
    const pad = this._readPad();
    this._pad = pad;
    if (pad) {
      this.padConnected = true;
      const ax = pad.axes, b = pad.buttons;
      const down = (i) => !!b[i] && (b[i].pressed || b[i].value > 0.45);
      const edge = (i) => down(i) && !this._prevBtn[i];
      let lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
      const lm = Math.hypot(lx, ly);
      if (lm > DEAD) {
        const s = Math.min(1, (lm - DEAD) / (0.92 - DEAD)) / lm;
        mx = lx * s; my = -ly * s; this.device = 'pad';
      }
      const rm = Math.hypot(rx, ry);
      if (rm > DEAD) {
        const k = Math.min(1, (rm - DEAD) / (1 - DEAD));
        const curve = k * k * 0.75 + k * 0.25;
        ldx += (rx / rm) * curve * this.sens.padYaw * dt;
        ldy += (ry / rm) * curve * this.sens.padPitch * dt;
        this.device = 'pad';
      }
      // right-stick flick for target switching (only consumed while locked on)
      if (Math.abs(rx) > 0.75) {
        if (this._stickFlick === 0) { P.add(rx > 0 ? 'targetRight' : 'targetLeft'); this._stickFlick = 1; }
      } else if (Math.abs(rx) < 0.4) this._stickFlick = 0;

      // B: tap = roll (fires on release), hold = sprint
      const bDown = down(1);
      if (edge(1)) {
        NV.add('back');
        this._bArmed = !this.menu; // only a new press in play can roll or sprint
      }
      if (bDown && this._bArmed) {
        this._bHeld += dt;
        if (this._bHeld > TAP_TIME) sprint = true;
      } else if (!bDown) {
        if (this._bArmed && this._bHeld <= TAP_TIME) P.add('dodge');
        this._bHeld = 0; this._bArmed = false;
      }

      if (down(4)) block = true;
      if (edge(5)) P.add('light');
      if (edge(7)) P.add('heavy');
      if (down(7)) heavy = true;
      if (edge(6)) P.add('parry');
      if (edge(2)) P.add('heal');
      if (edge(11)) P.add('lock');
      if (edge(0)) { P.add('interact'); P.add('confirm'); }
      if (edge(3)) P.add('offer');
      if (edge(9)) { P.add('pause'); }
      if (edge(14)) P.add('targetLeft');
      if (edge(15)) P.add('targetRight');
      if (edge(0)) NV.add('ok');
      if (down(12)) ny = 1; else if (down(13)) ny = -1;
      if (down(14)) nx = -1; else if (down(15)) nx = 1;
      if (Math.abs(ly) > 0.55 && Math.abs(ly) >= Math.abs(lx)) ny = ly < 0 ? 1 : -1; else if (Math.abs(lx) > 0.55) nx = lx > 0 ? 1 : -1;
      for (let i = 0; i < b.length; i++) {
        const d = down(i);
        if (d && !this._prevBtn[i]) { this.anyPressed = true; this.device = 'pad'; }
        this._prevBtn[i] = d;
      }
    } else {
      this._prevBtn.length = 0;
      this._bHeld = 0; this._bArmed = false;
    }

    // menus: one step when a direction is pressed, then repeating while it is held
    const dir = ny ? (ny > 0 ? 'up' : 'down') : nx ? (nx > 0 ? 'right' : 'left') : '';
    if (dir !== this._navDir) { this._navDir = dir; this._navT = 0.4; if (dir) NV.add(dir); }
    else if (dir && (this._navT -= dt) <= 0) { this._navT = 0.11; NV.add(dir); }
    if (tap) NV.add(tap);

    this.move.x = mx; this.move.y = my;
    this.lookDX = ldx; this.lookDY = this.invertY ? -ldy : ldy;
    this.sprint = sprint; this.block = block; this.heavyHeld = heavy;
  }

  rumble(weak, strong, ms) {
    const p = this._pad;
    if (!p || this.virtual || this.noRumble) return;
    try {
      const act = p.vibrationActuator;
      if (act && act.playEffect) {
        act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong });
      }
    } catch (_) { /* unsupported */ }
  }
}

// Button glyphs for prompts, per device.
export const GLYPH = {
  pad: {
    light: '<i class="pb rb">RB</i>', heavy: '<i class="pb rb">RT</i>', block: '<i class="pb rb">LB</i>', parry: '<i class="pb rb">LT</i>',
    dodge: '<i class="pb b">B</i>', sprint: 'hold <i class="pb b">B</i>', heal: '<i class="pb x">X</i>',
    interact: '<i class="pb a">A</i>', lock: '<i class="pb rb">R3</i>', offer: '<i class="pb y">Y</i>',
    move: '<i class="pb rb">LS</i>', look: '<i class="pb rb">RS</i>', pause: '<i class="pb rb">☰</i>', note: '<i class="pb rb">View</i>',
  },
  kbm: {
    light: '<i class="kb">LMB</i>', heavy: '<i class="kb">F</i>', block: '<i class="kb">RMB</i>', parry: '<i class="kb">V</i>',
    dodge: '<i class="kb">Space</i>', sprint: 'hold <i class="kb">Shift</i>', heal: '<i class="kb">R</i>',
    interact: '<i class="kb">E</i>', lock: '<i class="kb">Q</i>', offer: '<i class="kb">T</i>',
    move: '<i class="kb">WASD</i>', look: '<i class="kb">Mouse</i>', pause: '<i class="kb">Esc</i>', note: '<i class="kb">Enter</i>',
  },
};
