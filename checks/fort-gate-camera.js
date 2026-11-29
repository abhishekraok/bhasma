// node tools/play.mjs --level 12 --seed 42 --script checks/fort-gate-camera.js --query 'skip&bot&sim&norecord' --out /tmp/fort-gate-camera
const { level, player, camera } = g;
const { B: grille } = level.ports;
const { B: gate } = level.portBoxes;
const guard = g.enemies.find(e => e.spawn.ambush && e.kind === 'shula');
const pad = { connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ value: 0 })), axes: [0, 0, 0, 0] };
Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
g.input.virtual = null;
const tick = (frames = 1) => g.step(1 / 60, frames);

// Isolate the last guard in the trap. Use R3 and the left stick to face it and retreat toward the gate.
for (const e of g.enemies) if (e !== guard) e.dead = e.gone = true;
guard.pos.set(-6, 2.6, -44.8);
guard.yaw = Math.PI;
guard.setState('stagger', 0);
guard.t = -8;
g.tp(-6, -46.2, 0);
tick(8);
pad.buttons[11].value = 1;
tick();
pad.buttons[11].value = 0;
tick(16);
if (g.lock !== guard) throw Error('R3 failed to lock the courtyard spear guard');
pad.axes[1] = 0.55;
tick(35);
pad.axes[1] = 0;
tick(10);
const closedEye = camera.position.z;
if (!gate.on || grille.cur !== grille.y0 || player.pos.z > -47) throw Error('Expected the retreat to reach the lowered gate');
if (closedEye <= gate.z1) throw Error('The lowered grille came between the camera and the courtyard fight');

// Let the actual gate-court hook raise the grille and release movement collision.
guard.dead = guard.gone = true;
tick(240);
const openEye = camera.position.z;
if (gate.on || grille.cur !== grille.y1 || openEye >= gate.z0 || camera.position.y >= grille.cur) {
  throw Error('The camera did not extend below the raised grille');
}
pad.axes[1] = 1;
tick(50);
if (player.pos.z >= gate.z0) throw Error('The raised gate blocked movement into the outer ward');
return { closedEye: +closedEye.toFixed(2), openEye: +openEye.toFixed(2), exitZ: +player.pos.z.toFixed(2) };
