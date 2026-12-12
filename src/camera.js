// Third-person camera: free orbit, lock-on framing, wall/ground avoidance, shake and FOV kicks.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, yawOf, noise2 } from './util.js';

const V3 = THREE.Vector3;
const _f = new V3(), _want = new V3(), _look = new V3(), _pt = new V3(), _sideEye = new V3(), _raisedEye = new V3();

export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.yaw = Math.PI; this.pitch = 0.24; this.base = 4.5; this.curDist = 4.5;
    this.pivot = new V3(); this.fov = 54; this.punchK = 0; this.mode = 'play'; this.orbitT = 0; this.zoom = 0; this.shoulder = 0; this.lift = 0; this.closeDuel = 0;
  }
  punch(k) { this.punchK = Math.min(1.4, this.punchK + k); }
  snap(player) { this.pivot.set(player.pos.x, player.pos.y + 1.5, player.pos.z); this.yaw = player.yaw; this.pitch = 0.24; this.curDist = this.base; this.shoulder = 0; this.lift = 0; this.closeDuel = 0; }

  update(dt, w) {
    const cam = this.cam, p = w.player, inp = w.input, lk = w.lock;
    if (this.mode === 'fixed') return;
    if (this.mode === 'orbit') { // title screen: slow drift around a focus point
      this.orbitT += dt;
      const a = 1.2 + Math.sin(this.orbitT * 0.06) * 0.3, c = this.orbitFocus; // east of the pyres, facing the afterglow on the water
      cam.position.set(c.x + Math.sin(a) * 10.5, c.y + 2.5 + Math.sin(this.orbitT * 0.11) * 0.35, c.z + Math.cos(a) * 10.5);
      cam.lookAt(c.x - 4, c.y + 1.5, c.z - 1.5); cam.fov = 46; cam.updateProjectionMatrix();
      return;
    }
    if (lk) {
      const ty = yawOf(lk.pos.x - p.pos.x, lk.pos.z - p.pos.z);
      this.yaw = dampAngle(this.yaw, ty, 9, dt);
      const d = Math.hypot(lk.pos.x - p.pos.x, lk.pos.z - p.pos.z);
      const tall = clamp((lk.height - 1.8) * 0.07, 0, 0.16), near = clamp((3.5 - d) * 0.05, 0, 0.14);
      const pt = clamp(0.25 - tall + near + (p.pos.y - lk.pos.y) * 0.05, 0.02, 0.6);
      this.pitch = damp(this.pitch, pt, 5, dt);
    } else {
      // Movement already uses this heading. Following that movement would keep turning a held strafe.
      this.yaw -= inp.lookDX; this.pitch = clamp(this.pitch + inp.lookDY, -0.65, 1.15);
    }
    // pivot
    _pt.set(p.pos.x, p.pos.y + 1.5, p.pos.z);
    let dist = this.base + this.zoom, wantedShoulder = 0, closeDuel = 0;
    if (lk) {
      const d = Math.hypot(lk.pos.x - p.pos.x, lk.pos.z - p.pos.z);
      _pt.x += (lk.pos.x - p.pos.x) * 0.1; _pt.z += (lk.pos.z - p.pos.z) * 0.1; _pt.y += clamp((lk.height - 1.8) * 0.16, 0, 0.5);
      dist += clamp(d * 0.11, 0, 1.5) + (lk.def.boss ? 1.1 : 0);
      if (!lk.def.boss) {
        wantedShoulder = -1.25 * clamp((4.6 - d) / 2.6, 0, 1) * clamp((2.3 - lk.height) / 0.4, 0, 1);
        // Stay close under a low lintel as the foe circles, even when the arm can slip out through the opening.
        if (d < 4 && !w.level.camOK(_pt.x, p.pos.y + 2.7, _pt.z)) closeDuel = smooth(clamp(4 - d, 0, 1));
      }
    }
    const kx = 1 - Math.exp(-16 * dt), ky = 1 - Math.exp(-9 * dt);
    this.pivot.x += (_pt.x - this.pivot.x) * kx; this.pivot.z += (_pt.z - this.pivot.z) * kx; this.pivot.y += (_pt.y - this.pivot.y) * ky;
    // Lock-on can pull the pivot into a post. Keep it on the player's side of the stone.
    const pinned = !w.level.camOK(this.pivot.x, this.pivot.y, this.pivot.z);
    if (pinned) {
      _pt.set(p.pos.x, this.pivot.y, p.pos.z);
      this.pivot.lerp(_pt, 1 - w.level.camRay(_pt, this.pivot));
    }
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    _f.set(sy * cp, -Math.sin(this.pitch), cy * cp);
    _want.copy(this.pivot).addScaledVector(_f, -dist);
    const minDist = 0.7, duelDist = 0.85, clearDist = dist * w.level.camRay(this.pivot, _want);
    let maxD = Math.max(minDist, clearDist - 0.15);
    if (clearDist < minDist) {
      // The minimum arm can reach through a nearby wall. Probe the short arm itself before using it.
      _want.copy(this.pivot).addScaledVector(_f, -minDist);
      maxD = Math.max(0, minDist * w.level.camRay(this.pivot, _want) - 0.02);
    }
    this.closeDuel = damp(this.closeDuel, closeDuel, 12, dt);
    // Don't let the arm rush back out and snap in again while the pivot is pinned.
    const wantedDist = lerp(pinned ? Math.max(this.curDist, duelDist) : dist, duelDist, this.closeDuel);
    this.curDist = damp(Math.min(this.curDist, maxD), Math.min(wantedDist, maxD), 4.5, dt);
    cam.position.copy(this.pivot).addScaledVector(_f, -this.curDist);
    // The short arm can cross a corner between samples of the full-length ray.
    const liftStart = 2.8;
    const checkArm = this.curDist < liftStart || !w.level.camOK(cam.position.x, cam.position.y, cam.position.z);
    const fraction = checkArm ? w.level.camRay(this.pivot, cam.position) : 1;
    if (fraction < 1) {
      this.curDist = Math.max(0, this.curDist * fraction - 0.02);
      cam.position.copy(this.pivot).addScaledVector(_f, -this.curDist);
    }
    if (wantedShoulder || this.shoulder) {
      const clear = (offset, checkSight = false) => {
        _sideEye.set(cam.position.x - cy * offset, cam.position.y, cam.position.z + sy * offset);
        return w.level.camRay(this.pivot, _sideEye) === 1 && (!checkSight || !lk || w.level.sightClear(_sideEye, lk.rig.chestPos));
      };
      // Under a lintel look past the shield on the right, centering again as the jamb closes in.
      const sideRoom = smooth(clamp((this.curDist - minDist) / (duelDist - minDist), 0, 1));
      const wanted = lerp(wantedShoulder * Math.min(1, this.curDist / dist), 0.6 * sideRoom, wantedShoulder ? this.closeDuel : 0);
      const goal = wanted && clear(wanted, true) ? wanted : 0;
      let shift = damp(this.shoulder, goal, 8, dt);
      if (Math.abs(shift - goal) < 0.015) shift = goal;
      else if (!clear(shift)) {
        // If geometry enters the camera path faster than the offset fades, keep the clear part.
        let lo = 0, hi = 1;
        for (let i = 0; i < 4; i++) {
          const mid = (lo + hi) * 0.5;
          if (clear(shift * mid)) lo = mid; else hi = mid;
        }
        shift *= lo;
      }
      this.shoulder = shift;
      cam.position.x -= cy * shift; cam.position.z += sy * shift;
    }
    // When the wall shortens the arm, look over the player instead of into their head.
    const squeeze = smooth(clamp((liftStart - this.curDist) / 1.7, 0, 1));
    const down = smooth(clamp((this.pitch + 0.2) / 0.2, 0, 1));
    // An upward view still needs clearance when the arm retracts into the player.
    const cramped = smooth(clamp((1.05 - this.curDist) / 0.55, 0, 1));
    const wantedLift = squeeze * Math.max(down, cramped) * clamp(p.pos.y + 2.6 - cam.position.y, 0, 0.7);
    let liftLimit = Math.max(wantedLift, this.lift);
    if (liftLimit > 0) {
      const clear = (raise) => {
        _raisedEye.copy(cam.position); _raisedEye.y += raise;
        return w.level.camRay(this.pivot, _raisedEye) === 1;
      };
      if (!clear(liftLimit)) {
        let lo = 0, hi = liftLimit;
        for (let i = 0; i < 4; i++) {
          const mid = (lo + hi) * 0.5;
          if (clear(mid)) lo = mid; else hi = mid;
        }
        liftLimit = lo;
      }
    }
    const liftGoal = Math.min(wantedLift, liftLimit);
    const lift = Math.min(damp(this.lift, liftGoal, 12, dt), liftLimit);
    this.lift = Math.abs(lift - liftGoal) < 0.01 ? liftGoal : lift;
    cam.position.y += this.lift;
    // shake
    const tr = w.fx.trauma, s = tr * tr, tt = w.fx.time * 34;
    cam.position.x += (noise2(tt, 1.3) - 0.5) * s * 0.5; cam.position.y += (noise2(tt, 7.7) - 0.5) * s * 0.42; cam.position.z += (noise2(tt, 13.1) - 0.5) * s * 0.5;
    // Converge near the fighters while keeping movement and target switching on the control yaw.
    const lookAhead = lk ? lerp(6, 1.8, this.closeDuel) : 6;
    const aimShift = this.shoulder * (1 - (this.curDist + lookAhead) / (this.curDist + 1.8));
    _look.copy(this.pivot).addScaledVector(_f, lookAhead); _look.x -= cy * aimShift; _look.z += sy * aimShift;
    if (!lk) _look.y += this.lift * (1 - down); // Preserve the direction of a deliberate upward view.
    _look.x += (noise2(tt, 21.4) - 0.5) * s * 0.7; _look.y += (noise2(tt, 33.9) - 0.5) * s * 0.7;
    cam.lookAt(_look);
    cam.rotateZ((noise2(tt, 45.2) - 0.5) * s * 0.07);
    // fov: sprint widens, hits punch in
    this.punchK = Math.max(0, this.punchK - dt * 6);
    const sp = Math.hypot(p.vel.x, p.vel.z), tf = 54 + clamp((sp - 4.8) * 2.4, 0, 6) - this.punchK * 2.2;
    this.fov = damp(this.fov, tf, 8, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
