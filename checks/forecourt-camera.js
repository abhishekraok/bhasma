// node tools/play.mjs --level 1 --seed 23 --script checks/forecourt-camera.js --query 'skip&bot&sim&norecord'
// Replay the two paths from a lock-on fight between the bull and the southwest post.
// As the sentinel circles behind the bull, the usual point between the fighters is inside the stone.
const { player, level, cam, camera } = g;
const foe = g.enemies.find(e => e.kind === 'sentinel');
g.tp(-1.32, -55.7, 2.14);
g.lock = foe;
const eye = camera.position, prev = eye.clone();
for (let i = 0; i < 100; i++) {
  const angle = i < 30 ? 0.8 + 0.009 * i : 1.07 - 0.009 * (i - 30);
  player.pos.set(-1.83 * Math.sin(angle), 0, -57 + 1.83 * Math.cos(angle));
  foe.pos.set(3 - 0.003 * i, 0, -58.15 + 0.016 * i);
  prev.copy(eye);
  cam.update(1 / 60, g);
  if (!level.camOK(cam.pivot.x, cam.pivot.y, cam.pivot.z) || level.camRay(cam.pivot, eye) !== 1) {
    throw Error('Lock-on pulled the view through the bull or a post at frame ' + i);
  }
  if (i > 10 && eye.distanceTo(prev) > 0.2) throw Error('The view jumped beside the bull at frame ' + i);
}
return 'The lock-on view stays clear and moves smoothly as the fighters circle the bull.';
