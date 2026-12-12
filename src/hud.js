// DOM heads-up display.
import { GLYPH } from './input.js';
import { COLLECTOR } from './collector.js';

const $ = (id) => document.getElementById(id);
const AREA_FADE = 1.6; // #area's opacity transition in style.css
export class HUD {
  constructor() {
    this.el = $('hud'); this.hp = $('hpbar'); this.st = $('stbar'); this.soma = $('soma'); this.tejas = $('tejas');
    this.bossEl = $('boss'); this.promptEl = $('prompt'); this.hintEl = $('hint'); this.areaEl = $('area'); this.bigEl = $('big'); this.lockEl = $('lock');
    this.title = $('title'); this.pauseEl = $('pause'); this.endEl = $('end'); this.padnote = $('padnote');
    this._prompt = null; this._hintT = 0; this._formatHint = null; this._areaT = 0; this._bigT = 0; this._tejas = -1; this._soma = -1; this._dev = null;
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  bars(p) {
    this.hp.style.width = p.maxHp * 2.7 + 'px'; this.st.style.width = p.maxStam * 2.1 + 'px';
    const h = Math.max(0, p.hp / p.maxHp) * 100 + '%';
    this.hp.children[1].style.width = h; this.hp.children[0].style.width = h;
    this.st.children[0].style.width = Math.max(0, p.stam / p.maxStam) * 100 + '%';
    if (p.soma !== this._soma) { this._soma = p.soma; this.soma.lastElementChild.textContent = p.soma; this.soma.classList.toggle('empty', p.soma <= 0); }
    if (p.tejas !== this._tejas) { if (p.tejas > this._tejas && this._tejas >= 0) { this.tejas.classList.remove('gain'); void this.tejas.offsetWidth; this.tejas.classList.add('gain'); } this._tejas = p.tejas; this.tejas.lastElementChild.textContent = p.tejas; }
  }
  flashStam() { this.st.classList.remove('empty'); void this.st.offsetWidth; this.st.classList.add('empty'); }
  flashSoma() { this.soma.classList.remove('flash'); void this.soma.offsetWidth; this.soma.classList.add('flash'); }
  boss(on, name) { this.bossEl.classList.toggle('on', on); if (name) this.bossEl.firstElementChild.textContent = name; }
  bossHp(f) { const w = Math.max(0, f) * 100 + '%', b = this.bossEl.lastElementChild; b.children[1].style.width = w; b.children[0].style.width = w; }
  prompt(html) {
    if (html === this._prompt) return;
    this._prompt = html;
    if (html) this.promptEl.innerHTML = html;
    else this.promptEl.querySelector('.riposte')?.remove(); // a combat opening ends immediately, even while the backdrop fades
    this.promptEl.classList.toggle('on', !!html);
  }
  hint(content, dur = 8) {
    this._formatHint = typeof content === 'function' ? content : null;
    this.hintEl.innerHTML = this._formatHint ? this._formatHint(GLYPH[this._dev]) : content;
    this.hintEl.classList.add('on'); this._hintT = dur;
  }
  get hintRemaining() { return Math.max(0, this._hintT); }
  get glyphs() { return GLYPH[this._dev] || GLYPH.kbm; } // the button names of the device in use
  area(en, dur = 4.5) {
    if (this._bigT > 0) return false;
    this.areaEl.textContent = en;
    this.areaEl.classList.remove('compact'); this.areaEl.classList.add('on');
    this._areaT = dur + AREA_FADE; return true;
  }
  get areaCentered() { return this._areaT > 0 && !this.areaEl.classList.contains('compact'); }
  compactArea() { this.areaEl.classList.add('compact'); }
  big(en, cls = '', dur = 4) { this.areaEl.classList.remove('on'); this._areaT = 0; this.bigEl.className = 'on ' + cls; this.bigEl.textContent = en; this._bigT = dur; }
  lock(x, y, on) { this.lockEl.classList.toggle('on', on); if (on) { this.lockEl.style.left = x + 'px'; this.lockEl.style.top = y + 'px'; } }
  update(dt) {
    if (this._hintT > 0) { this._hintT -= dt; if (this._hintT <= 0) this.hintEl.classList.remove('on'); }
    if (this._areaT > 0) {
      const held = this._areaT > AREA_FADE;
      this._areaT -= dt;
      if (held && this._areaT <= AREA_FADE) this.areaEl.classList.remove('on');
    }
    if (this._bigT > 0) { this._bigT -= dt; if (this._bigT <= 0) this.bigEl.classList.remove('on'); }
  }
  controls(dev) { // the controls page of the menus, for the device in use; true when it changed
    if (dev === this._dev) return false; this._dev = dev;
    const G = GLYPH[dev];
    if (this._formatHint) {
      if (this._hintT > 0 || Number(getComputedStyle(this.hintEl).opacity) > 0) this.hintEl.innerHTML = this._formatHint(G);
      else this._formatHint = null;
    }
    const rows = [['Move', G.move], ['Camera', G.look], ['Light attack', G.light], ['Heavy attack · hold to charge', G.heavy], ['Combos · tap late in each swing', `${G.light}${G.light}${G.light} &nbsp;·&nbsp; ${G.light}${G.light}${G.heavy} &nbsp;·&nbsp; ${G.heavy}${G.light}${G.light}`, 'wide'], ['Roll / backstep', G.dodge], ['Sprint', G.sprint], ['Raise shield', G.block], ['Parry, then strike to riposte', `${G.parry} then ${G.light}`], ['Drink tirtha', G.heal], ['Lock on', G.lock], ['Interact', G.interact], ['Offer tejas at a fire', G.offer], ['Menu', G.pause], [COLLECTOR ? 'Leave a note' : 'Leave a note (screenshot + voice)', G.note, 'noterow']];
    const html = rows.map((r) => `<div${r[2] ? ` class="${r[2]}"` : ''}><span>${r[0]}</span><span>${r[1]}</span></div>`).join('');
    this.ctlHtml = `<div class="ctl">${html}</div>`; return true;
  }
  pad(name) { this.padnote.textContent = name ? '◆ Controller connected' : ''; this.padnote.classList.toggle('on', !!name); if (name) setTimeout(() => this.padnote.classList.remove('on'), 5000); }
  end(stats, text) {
    if (text) { $('endkn').textContent = text.kn; $('endtitle').textContent = text.title; $('endlore').textContent = text.lore; }
    $('stats').innerHTML = stats.map((s) => `<div><b>${s[1]}</b>${s[0]}</div>`).join('');
    this.endEl.classList.remove('hidden');
  }
}
