// node tools/play.mjs --level 5 --script checks/tejas-drop.js --query 'skip&bot&sim&norecord' --seed 42
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
const p = g.player, fire = g.level.shrines.find(s => s.id === 'stream');
const archer = g.enemies.find(e => e.kind === 'archer' && e.spawn.z === -49.5);
const tick = (frames = 1) => g.step(1 / 60, frames);
function tap(index) {
  pad.buttons[index].value = 1; tick(); pad.buttons[index].value = 0; tick();
}

g.tp(fire.pos.x + 0.15, fire.pos.z + 2.3); tick(); tap(0); tick(184);
if (g.checkpoint !== fire) throw Error('Expected the stream checkpoint to be kindled');

// Stage the health of the last exchange. Both lethal blows use native combat.
g.seed(42); g.timers.length = 0; g.tokens.clear(); g.proj.clear();
for (const e of g.enemies) e.reset();
p.revive(0, -52.25, 0); p.hp = 8; p.invuln = 0; archer.hp = 24;
g.tp(0, -52.25, 0); tick(2); tap(11); tick(92); tap(5); tick(13);
if (p.dead || archer.dead || !g.proj.list.some(arrow => arrow.owner === archer)) throw Error('Expected a live arrow and two living fighters');
tick();
if (!p.dead || !archer.dead) throw Error('Expected the sword and arrow to kill on the same frame');
const drop = p.pos.clone(), reward = Math.round(archer.def.tejas * g.tier.tejas);

tick(61);
if (!p.dead || p.tejas || g.stain?.amount !== reward) throw Error('The reward must arrive in the death stain');
tick(200);
if (p.dead || p.tejas || g.stain?.amount !== reward) throw Error('The reward must still be at the sword after respawn');

g.tp(drop.x, drop.z + 1.85); tick(4);
if (p.tejas) throw Error('Expected to be outside recovery range');
for (let i = 0; i < 70 && g.stain; i++) {
  const dx = drop.x - p.pos.x, dz = drop.z - p.pos.z;
  const angle = Math.atan2(dx, dz) - g.cam.yaw, speed = Math.min(1, 0.25 + Math.hypot(dx, dz) * 0.55);
  pad.axes[0] = -Math.sin(angle) * speed; pad.axes[1] = -Math.cos(angle) * speed; tick();
}
pad.axes.fill(0); tick(60);
if (g.stain || p.tejas !== reward) throw Error('Expected to reclaim the reward exactly once');
return 'A same-frame sword and arrow trade dropped the full reward, which was reclaimed once after respawn.';
