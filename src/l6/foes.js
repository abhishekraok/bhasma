// The host's soldiers, in Mahiṣa's red and black: shield-men, spearmen, bowmen with short camp bows, and champions.
// They reuse the stock bodies and moves (sentinel, shula, archer, brute) under their own names and livery.
// Also the pack's own sounds: an elephant's trumpet, a war drum far off, and at the end a lion.
import { EDEF } from '../enemies.js';
import { KINDS } from '../rig.js';
import { EB, EC } from '../anims.js';
import './ciksura.js';
import './elephant.js';

const RED = 0x8a1812, BLACK = 0x171214;
const kind = (id, from, look, def) => { KINDS[id] = Object.assign({}, KINDS[from], look); EB[id] = EB[from]; EC[id] = EC[from]; EDEF[id] = Object.assign({}, EDEF[from], { rig: id }, def); };
kind('bhata', 'sentinel', { cloth: RED, cloth2: BLACK, skin: 0x4b4347, gold: 0x8c6c34, eye: 0xffa040 }, { name: 'Bhaṭa, Shield-Man of the Host', voice: [80, false] });
kind('kunta', 'shula', { cloth: BLACK, cloth2: RED, skin: 0x5a5852, steel: 0x9a9da2, eye: 0xffb84a }, { name: 'Kuntin, Spearman of the Host', voice: [104, false] });
kind('dhanvin', 'archer', { cloth: 0x5a1410, cloth2: BLACK, skin: 0x5c565a, eye: 0xffc050 }, { name: 'Dhanvin, Bowman of the Host', aggro: 20, voice: [112, false], attacks: [Object.assign({}, EDEF.archer.attacks[0], { range: 20 })] }); // a short camp bow: no reach to the fires
kind('malla', 'brute', { cloth: BLACK, cloth2: RED, skin: 0x4c2a24, gold: 0x9a7a34, eye: 0xff8a2a }, { name: 'Malla, Champion of the Host', voice: [60, false], poise: 80 }); // staggers a little sooner than the stock brute

// ---- sounds ----
export const SOUNDS = {
  trumpet(w, k = 1) { // an elephant: a brassy cry that climbs and breaks, over a rumble
    const a = w.audio; if (!a._ok('trumpet', 0.6)) return;
    const n = a.ctx.currentTime, g = 0.22 * k;
    a._tone({ f0: 430, f1: 820, dur: 1.15, type: 'sawtooth', gain: g, a: 0.06, lp: 1800, lp1: 3400, lpT: 0.5, q: 3, vib: 11, vibD: 40, rev: 0.6 });
    a._tone({ f0: 640, f1: 1180, dur: 1.0, type: 'square', gain: g * 0.35, a: 0.08, lp: 2600, vib: 13, vibD: 50, rev: 0.5 });
    a._noise({ dur: 1.1, f0: 1400, fm: 2600, f1: 1800, q: 2.5, gain: g * 0.5, a: 0.06, rev: 0.4 });
    a._tone({ f0: 46, f1: 34, dur: 1.4, gain: 0.5 * k, a: 0.1, when: n });
  },
  drum(w, k = 1) { // the nagara, far off across the camp
    const a = w.audio; if (!a._ok('nagara', 0.15)) return;
    a._tone({ f0: 70, f1: 46, dur: 0.5, gain: 0.22 * k, rev: 0.8 }); a._noise({ dur: 0.12, type: 'lowpass', f0: 400, f1: 120, gain: 0.12 * k, rev: 0.6 });
  },
  lion(w) { // the only sign of her: a lion, somewhere past the pavilion
    const a = w.audio; if (!a._ok('lion', 3)) return;
    const n = a.ctx.currentTime;
    a._tone({ f0: 150, f1: 64, dur: 2.6, type: 'sawtooth', gain: 0.42, a: 0.18, lp: 520, lp1: 260, lpT: 1.6, q: 2, vib: 7, vibD: 14, rev: 0.9 });
    a._tone({ f0: 98, f1: 52, dur: 2.4, type: 'square', gain: 0.12, a: 0.2, lp: 400, vib: 5, vibD: 10, rev: 0.8 });
    a._noise({ dur: 2.4, type: 'lowpass', f0: 700, f1: 200, gain: 0.3, a: 0.2, rev: 0.9 });
    for (let i = 0; i < 4; i++) a._tone({ f0: 90, f1: 60, dur: 0.6, type: 'sawtooth', gain: 0.18, lp: 300, when: n + 2.8 + i * 0.75, rev: 0.7 }); // and its grunts as it goes
  },
};
