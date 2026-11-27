// Level data shared by the game and the Unreal export (src/export.js): spawns, hints and on-screen names.
// Positions are three.js metres. Yaw: forward = (sin(yaw), 0, cos(yaw)).
import { ARENA } from './level.js';

export const N = Math.PI, S = 0, E = -Math.PI / 2, W = Math.PI / 2; // facing: N = toward -Z
export const SPAWNS = [
  // banyan path
  { k: 'preta', x: 2.6, z: -18.6, yaw: N, idle: 'kneel', aggroR: 3.2 },
  { k: 'preta', x: -2.6, z: -29.5, yaw: S, group: 1, aggroR: 8 },
  { k: 'preta', x: -0.4, z: -33.6, yaw: S, group: 1, aggroR: 7 },
  { k: 'preta', x: 2.4, z: -41.5, yaw: W, aggroR: 5 },
  // forecourt
  { k: 'preta', x: 7.2, z: -50.6, yaw: S, aggroR: 7.5 },
  { k: 'sentinel', x: -4.6, z: -53.5, yaw: S, aggroR: 9 },
  { k: 'archer', x: 12.3, z: -62.3, yaw: W, leash: 99 },
  { k: 'sentinel', x: 0, z: -66.4, yaw: S, aggroR: 7.5 },
  { k: 'pishacha', x: -20.2, z: -58.3, yaw: E, aggroR: 5.2 },
  // the well
  { k: 'pishacha', x: -5.2, z: -86.2, yaw: S, group: 2, aggroR: 8 },
  { k: 'pishacha', x: 6.9, z: -87.5, yaw: W, group: 2, aggroR: 4.5 },
  { k: 'preta', x: 1.5, z: -88.6, yaw: S, group: 2, aggroR: 8 },
  { k: 'archer', x: 5.8, z: -102.4, yaw: S, leash: 99, aggroR: 15 },
  { k: 'brute', x: -0.5, z: -100.2, yaw: S, aggroR: 9, leash: 15 },
  { k: 'boss', x: ARENA.x, z: ARENA.z, yaw: S },
];
// {name} stands for the glyph of that action on the active device (GLYPH in input.js)
export const HINTS = [
  { x: 0, z: 0.5, r: 4.4, t: `At a homa fire, press {interact} to kindle or rest.<br>Fire remembers you. Fall, and you rise where it burns.` },
  { x: 1.2, z: -12.5, r: 3.6, t: `{light} Light attack, chained up to three &nbsp;·&nbsp; {heavy} Heavy attack<br>Every swing spends stamina. One who has not seen you can be struck down hard.` },
  { x: 0.5, z: -23.5, r: 3.6, t: `{dodge} Roll through a blow &nbsp;·&nbsp; {block} Raise your shield<br>{sprint} to sprint` },
  { x: -1.5, z: -37, r: 3.4, t: `{lock} Lock on to a foe &nbsp;·&nbsp; {heal} Drink tirtha to mend` },
  { x: 0, z: -48.6, r: 3.2, t: `A raised shield turns light blows. Use {heavy} or circle it.<br>Tap {parry} just before the spear hits, then {light} to riposte.` },
  { x: -8.8, z: -66.6, r: 3.4, t: `What the fallen leave is tejas, the light the Goddess is made of.<br>At a kindled fire, {offer} offers it to her and makes you stronger.` }, // the second fire: what the story says tejas is (STORY.md)
];
export const AREAS = [['ರುದ್ರಭೂಮಿ', 'The Burning Ground'], ['ದೇಗುಲದ ಅಂಗಳ', 'Forecourt of the Fallen Temple'], ['ಕಲ್ಯಾಣಿ', 'The Sunken Kalyani']];
export const START = { x: 0, z: 5.6, yaw: N };
export const BOSS_GATE_Z = -122.4; // walking past it shuts the gate and wakes the boss
export const fillGlyphs = (t, g) => t.replace(/\{(\w+)\}/g, (_, k) => g[k]);
// centre-screen messages: [Kannada, English]
export const BIG = { kindled: ['ಹೋಮಾಗ್ನಿ ಪ್ರಜ್ವಲಿಸಿತು', 'Homa Fire Kindled'], death: ['ಭಸ್ಮೀಭೂತ', 'Returned to Ash'], slain: ['ಧೂಮ್ರಾಕ್ಷ ವಧೆ', 'Rakshasa Slain'] };
export const BOSS_KN = 'ಧೂಮ್ರಾಕ್ಷ';
