// node tools/play.mjs --level 2 --script checks/lock-on.js
// The playtest bot assigns targets directly. Drive the controller input path in the manor yard instead.
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
for (const enemy of g.enemies) enemy.dead = enemy.gone = true;
const near = g.enemies.find(e => e.kind === 'pishacha'), far = g.enemies.find(e => e.kind === 'archer');
function place(enemy, x, z) {
  enemy.reset();
  enemy.pos.set(x, g.level.height(x, z), z);
  enemy.spawn.aggroR = 0;
}
function acquire(x, z) {
  g.lock = null;
  g.tp(x, z, Math.PI);
  pad.axes[2] = 0;
  pad.buttons[11].value = 0;
  g.step(1 / 60);
  pad.buttons[11].value = 1;
  g.step(1 / 60);
}
function expectLock(enemy, where) {
  if (g.lock !== enemy) throw new Error('Wrong lock ' + where);
  // Compare the HUD's centre with the projected chest in the *rendered* camera pose.
  g.camera.updateMatrixWorld();
  const p = enemy.rig.chestPos.clone().project(g.camera);
  const rect = document.getElementById('lock').getBoundingClientRect();
  const offset = Math.hypot(rect.x + rect.width / 2 - (1 + p.x) * innerWidth / 2,
    rect.y + rect.height / 2 - (1 - p.y) * innerHeight / 2);
  if (offset > 1) throw new Error('Reticle missed by ' + offset.toFixed(1) + ' px ' + where);
}

place(near, -7.4, -61.2); // behind the manor wall
place(far, -4.7, -57.4); // visible at the side
acquire(-7.4, -56);
expectLock(far, 'outside the manor wall');
place(near, 0, -61.2);
acquire(0, -56);
expectLock(near, 'through the open doorway');

for (const side of [-1, 1]) {
  // Both foes are on the same side of the camera. The flick is relative to the first foe.
  for (const [enemy, distance, degrees] of [[near, 2.35, -35], [far, 5.8, -18]]) {
    const angle = Math.PI + degrees * side * Math.PI / 180;
    place(enemy, Math.sin(angle) * distance, -51.5 + Math.cos(angle) * distance);
  }
  acquire(0, -51.5);
  expectLock(near, 'at the start of the pan');
  pad.axes[2] = -side;
  g.step(1 / 60);
  expectLock(far, 'after the first-frame stick flick');
}
return 'Manor wall, doorway, left and right stick flicks, and reticle alignment passed.';
