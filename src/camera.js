// Third-person camera: free orbit, lock-on framing, wall/ground avoidance, shake and FOV kicks.
import * as THREE from 'three';
import { clamp, damp, dampAngle, yawOf, noise2 } from './util.js';

const V3 = THREE.Vector3;
const _f = new V3(), _want = new V3(), _look = new V3(), _pt = new V3(), _sideEye = new V3();

export class CameraRig {
  constructor(camera) {
    this.cam = camera; this.yaw = Math.PI; this.pitch = 0.24; this.base = 4.5; this.curDist = 4.5;
    this.pivot = new V3(); this.fov = 54; this.punchK = 0; this.idleT = 0; this.mode = 'play'; this.orbitT = 0; this.zoom = 0; this.shoulder = 0;
  }
  punch(k) { this.punchK = Math.min(1.4, this.punchK + k); }
  snap(player) { this.pivot.set(player.pos.x, player.pos.y + 1.5, player.pos.z); this.yaw = player.yaw; this.pitch = 0.24; this.curDist = this.base; this.shoulder = 0; }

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
      this.yaw -= inp.lookDX; this.pitch = clamp(this.pitch + inp.lookDY, -0.65, 1.15);
      // gently trail the player while running with the camera untouched
      if (Math.abs(inp.lookDX) + Math.abs(inp.lookDY) > 0.0005) this.idleT = 0; else this.idleT += dt;
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (this.idleT > 1.2 && sp > 3 && p.state === 'move') {
        const my = yawOf(p.vel.x, p.vel.z);
        let d = my - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 2.4) this.yaw += d * Math.min(1, dt * 0.7);
      }
    }
    // pivot
    _pt.set(p.pos.x, p.pos.y + 1.5, p.pos.z);
    let dist = this.base + this.zoom, wantedShoulder = 0;
    if (lk) {
      const d = Math.hypot(lk.pos.x - p.pos.x, lk.pos.z - p.pos.z);
      _pt.x += (lk.pos.x - p.pos.x) * 0.1; _pt.z += (lk.pos.z - p.pos.z) * 0.1; _pt.y += clamp((lk.height - 1.8) * 0.16, 0, 0.5);
      dist += clamp(d * 0.11, 0, 1.5) + (lk.def.boss ? 1.1 : 0);
      if (!lk.def.boss) wantedShoulder = -1.25 * clamp((4.6 - d) / 2.6, 0, 1) * clamp((2.3 - lk.height) / 0.4, 0, 1);
    }
    const kx = 1 - Math.exp(-16 * dt), ky = 1 - Math.exp(-9 * dt);
    this.pivot.x += (_pt.x - this.pivot.x) * kx; this.pivot.z += (_pt.z - this.pivot.z) * kx; this.pivot.y += (_pt.y - this.pivot.y) * ky;
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    _f.set(sy * cp, -Math.sin(this.pitch), cy * cp);
    _want.copy(this.pivot).addScaledVector(_f, -dist);
    const t = w.level.camRay(this.pivot, _want), maxD = Math.max(0.7, dist * t - 0.15);
    if (maxD < this.curDist) this.curDist = maxD; else this.curDist = damp(this.curDist, Math.min(dist, maxD), 4.5, dt);
    cam.position.copy(this.pivot).addScaledVector(_f, -this.curDist);
    if (wantedShoulder || this.shoulder) {
      const clear = (offset, checkSight = false) => {
        _sideEye.set(cam.position.x - cy * offset, cam.position.y, cam.position.z + sy * offset);
        return w.level.camRay(this.pivot, _sideEye) === 1 && (!checkSight || !lk || w.level.sightClear(_sideEye, lk.rig.chestPos));
      };
      const wanted = wantedShoulder * Math.min(1, this.curDist / dist);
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
    // shake
    const tr = w.fx.trauma, s = tr * tr, tt = w.fx.time * 34;
    cam.position.x += (noise2(tt, 1.3) - 0.5) * s * 0.5; cam.position.y += (noise2(tt, 7.7) - 0.5) * s * 0.42; cam.position.z += (noise2(tt, 13.1) - 0.5) * s * 0.5;
    // Converge near the fighters while keeping movement and target switching on the control yaw.
    const lookAhead = 6, aimShift = this.shoulder * (1 - (this.curDist + lookAhead) / (this.curDist + 1.8));
    _look.copy(this.pivot).addScaledVector(_f, lookAhead); _look.x -= cy * aimShift; _look.z += sy * aimShift;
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
