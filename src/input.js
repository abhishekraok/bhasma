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
    this.sprint = false; this.block = false;
    this.pressed = new Set();
    this.anyPressed = false;
    this.virtual = null;
    this.padConnected = false;
    this.padName = '';

    this._keys = new Set();
    this._kPressed = new Set();
    this._mouseDX = 0; this._mouseDY = 0;
    this._mouseBtn = [false, false, false];
    this._prevBtn = [];
    this._bHeld = 0; this._bWasDown = false; this._sprintLatch = false;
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
    canvas.addEventListener('mousedown', (e) => {
      this.device = 'kbm';
      this._mouseBtn[e.button] = true;
      this._kPressed.add('Mouse' + e.button);
      if (document.pointerLockElement !== canvas && this.wantLock) {
        try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* ignore */ }
      }
    });
    addEventListener('mouseup', (e) => { this._mouseBtn[e.button] = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas || this._mouseBtn[0] || this._mouseBtn[2]) {
        this._mouseDX += e.movementX; this._mouseDY += e.movementY;
      }
    });
    addEventListener('gamepadconnected', (e) => { this.padConnected = true; this.padName = e.gamepad.id; });
    addEventListener('gamepaddisconnected', () => { this.padConnected = false; });
    this.wantLock = false;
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
    this.anyPressed = false;
    let mx = 0, my = 0, ldx = 0, ldy = 0, sprint = false, block = false;

    // ---- virtual (bot) ----
    if (this.virtual) {
      const v = this.virtual;
      this.move.x = v.moveX || 0; this.move.y = v.moveY || 0;
      this.lookDX = v.lookDX || 0; this.lookDY = v.lookDY || 0;
      this.sprint = !!v.sprint; this.block = !!v.block;
      if (v.press) { for (const a of v.press) P.add(a); v.press.length = 0; }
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
    if (KP.has('Space')) P.add('dodge');
    if (KP.has('KeyR')) P.add('heal');
    if (KP.has('KeyQ') || KP.has('Tab') || KP.has('Mouse1')) P.add('lock');
    if (KP.has('KeyE')) P.add('interact');
    if (KP.has('KeyT')) P.add('offer');
    if (KP.has('Escape') || KP.has('KeyP')) P.add('pause');
    if (KP.has('Enter')) P.add('confirm');
    if (KP.has('KeyZ')) P.add('targetLeft');
    if (KP.has('KeyX')) P.add('targetRight');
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
      if (bDown) {
        this._bHeld += dt;
        if (this._bHeld > TAP_TIME) sprint = true;
      } else {
        if (this._bWasDown && this._bHeld <= TAP_TIME) P.add('dodge');
        this._bHeld = 0;
      }
      this._bWasDown = bDown;

      if (down(4)) block = true;
      if (edge(5)) P.add('light');
      if (edge(7)) P.add('heavy');
      if (edge(2)) P.add('heal');
      if (edge(11)) P.add('lock');
      if (edge(0)) { P.add('interact'); P.add('confirm'); }
      if (edge(3)) P.add('offer');
      if (edge(9)) { P.add('pause'); }
      if (edge(14)) P.add('targetLeft');
      if (edge(15)) P.add('targetRight');
      for (let i = 0; i < b.length; i++) {
        const d = down(i);
        if (d && !this._prevBtn[i]) { this.anyPressed = true; this.device = 'pad'; }
        this._prevBtn[i] = d;
      }
    } else {
      this._prevBtn.length = 0;
    }

    this.move.x = mx; this.move.y = my;
    this.lookDX = ldx; this.lookDY = ldy;
    this.sprint = sprint; this.block = block;
  }

  rumble(weak, strong, ms) {
    const p = this._pad;
    if (!p || this.virtual) return;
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
    light: '<i class="pb rb">RB</i>', heavy: '<i class="pb rb">RT</i>', block: '<i class="pb rb">LB</i>',
    dodge: '<i class="pb b">B</i>', sprint: 'hold <i class="pb b">B</i>', heal: '<i class="pb x">X</i>',
    interact: '<i class="pb a">A</i>', lock: '<i class="pb rb">R3</i>', offer: '<i class="pb y">Y</i>',
    move: '<i class="pb rb">LS</i>', look: '<i class="pb rb">RS</i>', pause: '<i class="pb rb">☰</i>', note: '<i class="pb rb">View</i>',
  },
  kbm: {
    light: '<i class="kb">LMB</i>', heavy: '<i class="kb">F</i>', block: '<i class="kb">RMB</i>',
    dodge: '<i class="kb">Space</i>', sprint: 'hold <i class="kb">Shift</i>', heal: '<i class="kb">R</i>',
    interact: '<i class="kb">E</i>', lock: '<i class="kb">Q</i>', offer: '<i class="kb">T</i>',
    move: '<i class="kb">WASD</i>', look: '<i class="kb">Mouse</i>', pause: '<i class="kb">Esc</i>', note: '<i class="kb">Enter</i>',
  },
};
