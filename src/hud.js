// DOM heads-up display.
import { GLYPH } from './input.js';

const $ = (id) => document.getElementById(id);
export class HUD {
  constructor() {
    this.el = $('hud'); this.hp = $('hpbar'); this.st = $('stbar'); this.soma = $('soma'); this.tejas = $('tejas');
    this.bossEl = $('boss'); this.promptEl = $('prompt'); this.hintEl = $('hint'); this.areaEl = $('area'); this.bigEl = $('big'); this.lockEl = $('lock');
    this.title = $('title'); this.pauseEl = $('pause'); this.endEl = $('end'); this.padnote = $('padnote');
    this._prompt = null; this._hintT = 0; this._areaT = 0; this._bigT = 0; this._tejas = -1; this._soma = -1; this._dev = null;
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
  prompt(html) { if (html === this._prompt) return; this._prompt = html; if (html) this.promptEl.innerHTML = html; this.promptEl.classList.toggle('on', !!html); }
  hint(html, dur = 8) { this.hintEl.innerHTML = html; this.hintEl.classList.add('on'); this._hintT = dur; }
  area(dev, en, dur = 4.5) { if (this._bigT > 0) return false; this.areaEl.children[0].textContent = dev; this.areaEl.children[1].textContent = en; this.areaEl.classList.add('on'); this._areaT = dur; return true; }
  big(dev, en, cls = '', dur = 4) { this.areaEl.classList.remove('on'); this._areaT = 0; this.bigEl.className = 'on ' + cls; this.bigEl.children[0].textContent = dev; this.bigEl.children[1].textContent = en; this._bigT = dur; }
  lock(x, y, on) { this.lockEl.classList.toggle('on', on); if (on) { this.lockEl.style.left = x + 'px'; this.lockEl.style.top = y + 'px'; } }
  update(dt) {
    if (this._hintT > 0) { this._hintT -= dt; if (this._hintT <= 0) this.hintEl.classList.remove('on'); }
    if (this._areaT > 0) { this._areaT -= dt; if (this._areaT <= 0) this.areaEl.classList.remove('on'); }
    if (this._bigT > 0) { this._bigT -= dt; if (this._bigT <= 0) this.bigEl.classList.remove('on'); }
  }
  controls(dev) {
    if (dev === this._dev) return; this._dev = dev;
    const G = GLYPH[dev], rows = [['Move', G.move], ['Camera', G.look], ['Light attack', G.light], ['Heavy attack', G.heavy], ['Combos', `${G.light}${G.light}${G.light} &nbsp;·&nbsp; ${G.light}${G.light}${G.heavy} &nbsp;·&nbsp; ${G.heavy}${G.light}${G.light}`, 'wide'], ['Roll / backstep', G.dodge], ['Sprint', G.sprint], ['Raise shield', G.block], ['Drink tirtha', G.heal], ['Lock on', G.lock], ['Interact', G.interact], ['Leave a note (screenshot + voice)', G.note, 'noterow']];
    const html = rows.map((r) => `<div${r[2] ? ` class="${r[2]}"` : ''}><span>${r[0]}</span><span>${r[1]}</span></div>`).join('');
    $('ctl').innerHTML = html; $('ctl2').innerHTML = html;
  }
  pad(name) { this.padnote.textContent = name ? '◆ Controller connected' : ''; this.padnote.classList.toggle('on', !!name); if (name) setTimeout(() => this.padnote.classList.remove('on'), 5000); }
  // start menu: one card per level; `on` is the one chosen, `here` the one this page has loaded
  levels(list, on, here, click) {
    const el = $('levels');
    if (click) { // more than four levels: numeral tiles, the chosen one opened out to its name; a gap where an act begins
      el.classList.toggle('many', list.length > 4);
      el.innerHTML = list.map((l, i) => `<div class="lv${i && (l.act || 1) !== (list[i - 1].act || 1) ? ' act' : ''}" data-id="${l.id}"><b>${l.num}</b><i class="kn">${l.kn}</i><span>${l.name}</span></div>`).join('');
      for (const c of el.children) c.addEventListener('click', () => click(list.find((l) => l.id === +c.dataset.id)));
    }
    for (const c of el.children) c.classList.toggle('on', +c.dataset.id === on.id);
    $('tsub').textContent = on.name; $('tlore').innerHTML = on.lore;
    $('lvkeys').style.visibility = list.length > 1 ? 'visible' : 'hidden';
  }
  end(stats, text, next) {
    if (text) { $('endkn').textContent = text.kn; $('endtitle').textContent = text.title; $('endlore').textContent = text.lore; }
    $('endnext').innerHTML = next ? `Press <i class="pb a">A</i> or <i class="kb">Enter</i> to go on to <b>${next.name}</b>.` : `Thank you for playing. Press <i class="pb a">A</i> or <i class="kb">Enter</i> to keep wandering.`;
    $('stats').innerHTML = stats.map((s) => `<div><b>${s[1]}</b>${s[0]}</div>`).join('');
    this.endEl.classList.remove('hidden');
  }
}
