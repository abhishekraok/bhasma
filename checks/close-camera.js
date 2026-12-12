// node tools/play.mjs --level 2 --script checks/close-camera.js --seed 23 --query 'skip&bot&sim&norecord'
const { player, level, cam, camera } = g;
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
for (const e of g.enemies) e.dead = e.gone = true;
const tick = (frames = 1) => g.step(1 / 60, frames);

function run(x, z, right, forward) {
  g.tp(x, z, Math.PI); tick(120);
  pad.axes[0] = right; pad.axes[1] = -forward;
  tick(84);
  pad.axes[0] = pad.axes[1] = 0;
  if (Math.abs(cam.yaw - Math.PI) > 0.001) throw Error('Camera turned with the movement stick');
  const dx = player.pos.x - x, dz = player.pos.z - z;
  if (dx < 4 || Math.abs(dz + dx * forward / right) > 0.2) throw Error(`Held direction bent: moved ${dx.toFixed(2)}, ${dz.toFixed(2)}`);
}
run(-4, 5, 1, 0);
run(0, 7, Math.SQRT1_2, Math.SQRT1_2);

function expectClearEye(where) {
  const eye = camera.position;
  if (level.camRay(cam.pivot, eye) !== 1 || eye.y >= level.ceil(eye.x, eye.z)) {
    throw Error(`Camera clipped the level ${where}`);
  }
}

// Back into the front wall from the yard, then into the jamb from inside the doorway.
// The right stick must still aim up even when the eye needs to rise over the player.
const aim = camera.position.clone();
for (const [x, z, yaw] of [[9, -55.5, 0], [0.4, -58.7, -Math.PI / 2]]) {
  g.tp(x, z, yaw);
  tick(20);
  pad.axes[1] = 1; tick(55); pad.axes[1] = 0;
  pad.axes[3] = -1; tick(35); pad.axes[3] = 0; tick(20);
  if (cam.curDist > 0.3 || cam.pitch > -0.45) throw Error('Expected to look up with the camera against the wall');
  expectClearEye('while looking up');
  if (camera.position.y < player.rig.headPos.y + 0.22) throw Error('The player filled the view while looking up');
  camera.getWorldDirection(aim);
  if (Math.abs(Math.asin(aim.y) + cam.pitch) > 0.01 || Math.abs(cam.yaw - yaw) > 0.01) {
    throw Error('The lift changed the manual aim');
  }
}

// Hold a duel in the front doorway of Guthu Manor. The door jamb shortens the camera arm and the lintel limits its rise.
const foe = g.enemies.find((e) => e.kind === 'pishacha');
const z = -58.7, yaw = -Math.PI / 2;
function acquire(x) {
  g.lock = null;
  foe.reset(); foe.pos.set(-0.95, level.height(-0.95, z), z); foe.yaw = -yaw; foe.setState('stagger', 0); foe.t = -20;
  g.tp(x, z, yaw); tick(4);
  pad.buttons[11].value = 1; tick(); pad.buttons[11].value = 0; tick(60);
  if (g.lock !== foe || cam.curDist > 1.1) throw Error('Expected a lock with the camera against the door jamb');
}
for (const x of [1.16, 0.65]) {
  acquire(x);
  const eye = camera.position, chest = foe.rig.chestPos, head = player.rig.headPos;
  const dx = chest.x - eye.x, dz = chest.z - eye.z;
  const t = ((head.x - eye.x) * dx + (head.z - eye.z) * dz) / (dx * dx + dz * dz);
  const clearance = eye.y + (chest.y - eye.y) * t - head.y;
  if (clearance < 0.15) throw Error(`The player’s head still obscured the locked foe from ${x}`);
  expectClearEye(`at the door jamb from ${x}`);
  if (!level.sightClear(eye, chest)) throw Error(`The raised camera lost sight of the foe from ${x}`);
  if (Math.abs(cam.yaw - yaw) > 0.01) throw Error('The lift changed the control heading');
}

// Circle both ways. The jamb can cross the easing camera between two samples of the longer ray.
for (const x of [0.65, 0.9, 1.16]) for (const direction of [-1, 1]) {
  g.seed(23); player.revive(x, z, yaw); acquire(x);
  foe.strafe = direction; foe.strafeT = 3;
  foe.aggro = true; foe.setState('fight', 0); foe.cd = 0.95;
  const start = foe.pos.clone(), lastEye = camera.position.clone();
  const screen = camera.position.clone(), sight = camera.position.clone(), headOffset = camera.position.clone();
  let attacked = false;
  for (let frame = 0; frame < 220; frame++) {
    pad.buttons[4].value = +(frame >= 29 && frame <= 187);
    tick();
    const where = `at frame ${frame} (x=${x}, strafe=${direction})`;
    if (g.lock !== foe) throw Error(`Lost the moving foe ${where}`);
    attacked ||= foe.state === 'attack';
    const eye = camera.position, target = foe.rig.headPos;
    expectClearEye(`with a circling foe ${where}`);
    camera.updateMatrixWorld();
    screen.copy(target).project(camera);
    if (!level.sightClear(eye, target) || Math.abs(screen.x) > 0.8 || Math.abs(screen.y) > 0.9) {
      throw Error(`The camera lost the circling foe ${where}`);
    }
    // The windup must clear the player’s head.
    sight.copy(target).sub(eye).normalize();
    headOffset.copy(player.rig.headPos).sub(eye);
    if (frame < 105 && headOffset.addScaledVector(sight, -headOffset.dot(sight)).length() < 0.19) {
      throw Error(`The player's head obscured the windup ${where}`);
    }
    if (eye.distanceTo(lastEye) > 0.15) throw Error(`The camera jolted ${where}`);
    lastEye.copy(eye);
  }
  if (!attacked || start.distanceTo(foe.pos) < 0.8) throw Error('The foe did not circle and attack');
}
return 'Straight strafing, clear upward aim at the wall and lintel, and steady framing as the locked foe circles.';
