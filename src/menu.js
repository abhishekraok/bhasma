// A menu as games have them: a stack of screens, each a list of items, worked by the D-pad or left stick, the
// keyboard (arrows / WASD, Enter, Esc) or the mouse. main.js builds the start, pause and end menus from it.
// A screen: { kn, title, items() → [item], start (index chosen first), body() → html above the list,
//             detail(item) → html beside the list, cls, onBack() }
// An item:  { label, sub, act(), value() → html with step(dir) for ◀ ▶ settings, head (a heading row), hidden }
export class Menu {
  constructor(host, frame, sound) {
    this.host = host; this.frame = frame; this.sound = sound || (() => {});
    this.stack = []; this.items = []; this.i = 0; this._mx = -1; this._my = -1;
    host.addEventListener('mousemove', (e) => { // only a real move takes the cursor: a list redrawn under a still mouse must not
      if (e.screenX === this._mx && e.screenY === this._my) return; this._mx = e.screenX; this._my = e.screenY;
      const el = e.target.closest('.mi'); if (el && +el.dataset.i !== this.i) { this.i = +el.dataset.i; this.sound(); this.render(); }
    });
    host.addEventListener('click', (e) => {
      const el = e.target.closest('.mi'); if (!el) return;
      this.i = +el.dataset.i; const it = this.items[this.i], d = e.target.closest('[data-d]');
      if (d && it.step) this.step(it, +d.dataset.d); else this.choose(it);
    });
  }
  get top() { return this.stack[this.stack.length - 1]; }
  root(s) { this.stack = []; this.open(s); }
  open(s) { if (this.top) this.top.i = this.i; this.stack.push(s); this.i = s.start ?? 0; this.render(); }
  back() { if (this.stack.length < 2) return; this.stack.pop(); this.i = this.top.i ?? 0; this.sound(); this.render(); }
  step(it, d) { it.step(d); this.sound(); this.render(); }
  choose(it) { if (!it) return; this.sound(); if (it.act) it.act(); else if (it.step) this.step(it, 1); }
  // nav: the Set Input.poll fills: up, down, left, right, ok, back
  update(nav) {
    if (!this.top || !nav.size) return;
    const it = this.items[this.i];
    if (nav.has('up') || nav.has('down')) this.move(nav.has('up') ? -1 : 1);
    else if ((nav.has('left') || nav.has('right')) && it && it.step) this.step(it, nav.has('left') ? -1 : 1);
    else if (nav.has('ok')) this.choose(it);
    else if (nav.has('back')) { if (this.top.onBack) this.top.onBack(); else this.back(); }
  }
  move(d) {
    const n = this.items.length; let k = this.i;
    for (let j = 0; j < n; j++) { k = (k + d + n) % n; if (!this.items[k].head) break; }
    if (k !== this.i) { this.i = k; this.sound(); this.render(); }
  }
  render() {
    const s = this.top; if (!s) return;
    const items = this.items = s.items().filter((it) => !it.hidden);
    if (!items[this.i] || items[this.i].head) this.i = Math.max(0, items.findIndex((it) => !it.head));
    if (this.frame) this.frame.classList.toggle('deep', this.stack.length > 1);
    const row = (it, k) => it.head ? `<div class="mhd">${it.label}</div>`
      : `<div class="mi${k === this.i ? ' on' : ''}${it.value ? ' set' : ''}" data-i="${k}"><span>${it.label}${it.sub ? `<em>${it.sub}</em>` : ''}</span>`
        + `${it.value ? `<b><i data-d="-1">◀</i><span>${it.value()}</span><i data-d="1">▶</i></b>` : ''}</div>`;
    const list = `<div class="mlist">${items.map(row).join('')}</div>`;
    this.host.className = 'menu' + (s.cls ? ' ' + s.cls : '');
    this.host.innerHTML = (s.title ? `<div class="mtop">${s.kn ? `<div class="kn">${s.kn}</div>` : ''}<h2>${s.title}</h2></div>` : '')
      + (s.body ? `<div class="mbody">${s.body()}</div>` : '')
      + (s.detail ? `<div class="mcols">${list}<div class="mdet">${s.detail(items[this.i]) || ''}</div></div>` : list);
    const on = this.host.querySelector('.mi.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
}
