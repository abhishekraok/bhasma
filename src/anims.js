// Keyframed pose clips + procedural locomotion. Keys carry forward unspecified params from the previous key.
import { BASE, newPose, copyPose, lerpPose } from './rig.js';
import { EASE, lerp } from './util.js';

export function clip(keys, o = {}) {
  let prev = newPose(o.base || BASE);
  const out = [];
  for (const k of keys) {
    const p = newPose(prev);
    for (const key in k) if (key in BASE) p[key] = k[key];
    out.push({ t: k.t, e: EASE[k.e || 'io'], p });
    prev = p;
  }
  return { keys: out, dur: o.dur ?? out[out.length - 1].t, loop: !!o.loop };
}
export function sample(c, t, out) {
  const K = c.keys;
  if (c.loop) t %= c.dur;
  if (t <= K[0].t) return copyPose(out, K[0].p);
  for (let i = 1; i < K.length; i++) {
    if (t <= K[i].t) { const a = K[i - 1], b = K[i]; return lerpPose(out, a.p, b.p, b.e((t - a.t) / (b.t - a.t))); }
  }
  return copyPose(out, K[K.length - 1].p);
}

// Procedural walk/run. (mx, mz) is the move direction in body space (+z forward, +x left), speedN 0..1.
export function locoPose(out, base, ph, speedN, mx, mz, sprintK = 0, armSwing = 1) {
  copyPose(out, base);
  if (speedN < 0.01) return out;
  const A = lerp(0.12, 0.4, speedN) + sprintK * 0.1;
  const c = Math.cos(ph), s = Math.sin(ph);
  const lift = lerp(0.07, 0.19, speedN) + sprintK * 0.08;
  const k = Math.min(1, speedN * 3);
  out.fLx = lerp(base.fLx, 0.13, k) + mx * A * c; out.fLz = lerp(base.fLz, 0.02, k) + mz * A * c;
  out.fRx = lerp(base.fRx, -0.13, k) - mx * A * c; out.fRz = lerp(base.fRz, -0.02, k) - mz * A * c;
  out.fLy = Math.max(0, -s) * lift; out.fRy = Math.max(0, s) * lift;
  out.hipY = base.hipY - 0.035 * speedN + Math.cos(ph * 2) * 0.028 * speedN - sprintK * 0.03;
  out.hipRoll = base.hipRoll + s * 3 * speedN - mx * 5 * speedN;
  const sq = speedN * 0.75 * Math.max(0, mz);
  out.hipYaw = lerp(base.hipYaw, 0, sq) + c * 8 * mz * speedN;
  out.spYaw = lerp(base.spYaw, 0, sq) - c * 10 * mz * speedN;
  out.hdYaw = lerp(base.hdYaw, 0, sq);
  out.hipPitch = base.hipPitch + mz * (3 + 8 * speedN + 9 * sprintK);
  out.spPitch = base.spPitch + mz * (2 * speedN + 9 * sprintK);
  out.rEl = base.rEl + c * 13 * speedN * mz * armSwing; out.rAz = base.rAz + 5 * speedN;
  out.lEl = base.lEl - c * 17 * speedN * mz * armSwing;
  return out;
}

const R = (t, base = BASE, extra) => Object.assign({ t, e: 'io' }, base, extra);

// ============================ PLAYER ============================
export const GUARD = Object.assign(newPose(), {
  hipY: -0.1, hipYaw: -26, spYaw: -14, spPitch: 9, hdYaw: 38, lAz: -10, lEl: 16, lR: 0.6, sAz: -4, sEl: 8,
  rAz: 58, rEl: -38, rR: 0.72, bAz: 28, bEl: 26, fLz: 0.24, fRz: -0.2,
});

export const PC = {
  L1: clip([
    { t: 0.1, e: 'out', hipYaw: -34, spYaw: -38, hdYaw: 55, hipY: -0.1, rAz: 118, rEl: 24, rR: 0.72, bAz: 168, bEl: 30, lAz: 12, lEl: -22, lR: 0.6, fLz: 0.22, fRz: -0.22 },
    { t: 0.2, e: 'in', hipYaw: -20, spYaw: -18, hdYaw: 35, rAz: 78, rEl: 8, rR: 0.94, bAz: 96, bEl: 8, hipZ: 0.06 },
    { t: 0.26, e: 'lin', hipYaw: 2, spYaw: 16, hdYaw: -10, spPitch: 12, rAz: 8, rEl: -10, rR: 1.0, bAz: -5, bEl: -8, hipZ: 0.16, hipY: -0.18, fLz: 0.46 },
    { t: 0.33, e: 'lin', hipYaw: 14, spYaw: 42, hdYaw: -40, rAz: -58, rEl: -24, rR: 0.92, bAz: -100, bEl: -22 },
    { t: 0.46, e: 'out', hipYaw: 16, spYaw: 50, hdYaw: -48, spPitch: 14, rAz: -74, rEl: -34, rR: 0.8, bAz: -138, bEl: -34 },
    R(0.76),
  ]),
  L2: clip([
    { t: 0.1, e: 'out', hipYaw: 18, spYaw: 54, hdYaw: -52, hipY: -0.12, spPitch: 10, rAz: -82, rEl: -22, rR: 0.72, bAz: -150, bEl: -12, lAz: 40, lEl: -40, lR: 0.7, fLz: 0.3, fRz: -0.2 },
    { t: 0.19, e: 'in', hipYaw: 10, spYaw: 30, hdYaw: -30, rAz: -55, rEl: -16, rR: 0.92, bAz: -95, bEl: -8 },
    { t: 0.25, e: 'lin', hipYaw: -8, spYaw: -6, hdYaw: 10, rAz: 10, rEl: -9, rR: 1.0, bAz: 8, bEl: -2, hipZ: 0.16, hipY: -0.18, fRz: 0.12, fLz: 0.4 },
    { t: 0.32, e: 'lin', hipYaw: -26, spYaw: -40, hdYaw: 55, rAz: 80, rEl: -2, rR: 0.95, bAz: 112, bEl: 5 },
    { t: 0.45, e: 'out', hipYaw: -30, spYaw: -48, hdYaw: 62, spPitch: 6, rAz: 104, rEl: 6, rR: 0.82, bAz: 150, bEl: 12 },
    R(0.76),
  ]),
  L3: clip([
    { t: 0.13, e: 'out', hipYaw: -10, spYaw: -12, spPitch: -14, hdYaw: 20, hipY: -0.04, rAz: 18, rEl: 112, rR: 0.8, bAz: 6, bEl: 150, lAz: 20, lEl: -10, lR: 0.6, fLz: 0.18, fRz: -0.22 },
    { t: 0.26, e: 'in', spPitch: -6, rAz: 14, rEl: 92, rR: 0.92, bAz: 4, bEl: 112 },
    { t: 0.33, e: 'lin', hipYaw: -4, spYaw: 6, spPitch: 22, hdYaw: 0, hipY: -0.17, hipZ: 0.16, rAz: 6, rEl: 18, rR: 1.0, bAz: 0, bEl: 10, fLz: 0.46 },
    { t: 0.4, e: 'lin', spPitch: 34, hipY: -0.23, rAz: 4, rEl: -38, rR: 0.95, bAz: 0, bEl: -52 },
    { t: 0.56, e: 'out', spPitch: 36, rAz: 4, rEl: -48, rR: 0.9, bAz: 0, bEl: -62 },
    R(0.94),
  ]),
  HV: clip([
    { t: 0.22, e: 'out', hipYaw: -40, spYaw: -46, spPitch: -10, hdYaw: 70, hipY: -0.17, hipZ: -0.1, rAz: 95, rEl: 60, rR: 0.7, bAz: 150, bEl: 95, lAz: -10, lEl: 0, lR: 0.55, fLz: 0.22, fRz: -0.3 },
    { t: 0.5, e: 'io', hipYaw: -44, spYaw: -52, hdYaw: 78, hipY: -0.21, rAz: 105, rEl: 66, rR: 0.72, bAz: 160, bEl: 108 },
    { t: 0.57, e: 'in', hipYaw: -16, spYaw: -10, hdYaw: 20, rAz: 60, rEl: 60, rR: 0.95, bAz: 70, bEl: 70, hipZ: 0.1 },
    { t: 0.63, e: 'lin', hipYaw: 10, spYaw: 30, spPitch: 22, hdYaw: -30, hipY: -0.25, hipZ: 0.24, rAz: -4, rEl: 6, rR: 1.0, bAz: -20, bEl: 0, fLz: 0.55 },
    { t: 0.71, e: 'lin', hipYaw: 20, spYaw: 50, spPitch: 32, hdYaw: -55, rAz: -55, rEl: -42, rR: 0.9, bAz: -80, bEl: -50 },
    { t: 0.9, e: 'out', rAz: -62, rEl: -50, rR: 0.85, bAz: -95, bEl: -58 },
    R(1.22),
  ]),
  RA: clip([
    { t: 0.12, e: 'out', hipYaw: -36, spYaw: -30, hdYaw: 60, hipY: -0.15, spPitch: 14, rAz: 70, rEl: -8, rR: 0.46, bAz: 2, bEl: 4, lAz: 0, lEl: 0, lR: 0.6, fLz: 0.3, fRz: -0.3 },
    { t: 0.22, e: 'in', rAz: 62, rEl: -6, rR: 0.42 },
    { t: 0.3, e: 'snap', hipYaw: 6, spYaw: 26, hdYaw: -28, hipY: -0.23, hipZ: 0.26, spPitch: 26, rAz: 4, rEl: 2, rR: 1.0, bAz: 0, bEl: 2, fLz: 0.62, fRz: -0.4 },
    { t: 0.48, e: 'lin' },
    R(0.86),
  ]),
  ROLL: clip([
    { t: 0.07, e: 'out', pivotY: 0.42, bodyPitch: 35, hipY: -0.38, spPitch: 50, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: -20, rR: 0.5, bAz: 60, bEl: -10, lAz: 20, lEl: -10, lR: 0.45, fLz: 0.12, fRz: -0.05, fLy: 0.05, fRy: 0.05, fLx: 0.12, fRx: -0.12 },
    { t: 0.2, e: 'lin', bodyPitch: 140, hipY: -0.52, spPitch: 80, hdPitch: 40, fLy: 0.28, fRy: 0.28, fLz: 0.3, fRz: 0.26, rR: 0.42, lR: 0.4 },
    { t: 0.36, e: 'lin', bodyPitch: 285 },
    { t: 0.46, e: 'out', bodyPitch: 360, hipY: -0.36, spPitch: 44, hdPitch: 10, fLy: 0, fRy: 0, fLz: 0.2, fRz: -0.12 },
    R(0.64, BASE, { bodyPitch: 360, pivotY: 0.42 }),
  ]),
  BACK: clip([
    { t: 0.06, e: 'out', hipY: -0.17, spPitch: 14, fLz: 0.1, fRz: -0.1 },
    { t: 0.2, e: 'out', bodyY: 0.13, hipY: -0.05, spPitch: -6, fLy: 0.06, fRy: 0.1, fLz: 0.26, fRz: -0.2 },
    { t: 0.32, e: 'in', bodyY: 0, hipY: -0.21, spPitch: 16, fLy: 0, fRy: 0 },
    R(0.46),
  ]),
  HEAL: clip([
    { t: 0.25, e: 'out', hipY: -0.05, spPitch: -4, hdPitch: -8, lAz: -30, lEl: 20, lR: 0.5, sAz: 80, sEl: 0, rAz: 45, rEl: -62, rR: 0.85 },
    { t: 0.5, e: 'io', spPitch: -10, hdPitch: -24, lAz: -60, lEl: 42, lR: 0.52 },
    { t: 1.05, e: 'lin', hdPitch: -28 },
    R(1.45),
  ]),
  STAG: clip([
    { t: 0.06, e: 'out', spPitch: -20, hipY: -0.1, hipZ: -0.1, hdPitch: -18, rAz: 70, rEl: -30, rR: 0.8, bAz: 80, bEl: -10, lAz: 60, lEl: -30, lR: 0.8, fRz: -0.3 },
    { t: 0.3, e: 'io', spPitch: 8, hipY: -0.13 },
    R(0.5),
  ]),
  GBREAK: clip([
    { t: 0.1, e: 'out', spPitch: -26, spYaw: 30, hipY: -0.15, hipZ: -0.16, hdPitch: -20, lAz: 95, lEl: 10, lR: 0.9, sAz: 120, rAz: 80, rEl: -40, rR: 0.85, bAz: 90, bEl: -30, fRz: -0.36 },
    { t: 0.7, e: 'io', spPitch: 14, hipY: -0.21 },
    R(1.0),
  ]),
  KD: clip([
    { t: 0.12, e: 'out', pivotY: 0.12, bodyPitch: -35, spPitch: -20, hipY: -0.1, rAz: 80, rEl: 10, rR: 0.9, lAz: 80, lEl: 10, lR: 0.9, fLz: 0.3, fRz: 0.2, fLy: 0.2 },
    { t: 0.4, e: 'in', bodyPitch: -86, bodyY: 0.02, spPitch: -4, hipY: 0, rAz: 85, rEl: -10, bAz: 90, bEl: 0, lAz: 85, lEl: -10, fLy: -0.38, fRy: -0.4, fLz: 0.12, fRz: 0.08 },
    { t: 0.85, e: 'lin' },
    { t: 1.15, e: 'io', bodyPitch: -20, bodyY: 0, hipY: -0.4, spPitch: 40, fLy: 0, fRy: 0, fLz: 0.1, fRz: -0.25 },
    R(1.4, BASE, { pivotY: 0.12 }),
  ]),
  DEATH: clip([
    { t: 0.15, e: 'out', pivotY: 0.1, spPitch: -16, hdPitch: -20, hipY: -0.12, rAz: 60, rEl: -50, rR: 0.9, lAz: 60, lEl: -50, lR: 0.9 },
    { t: 0.6, e: 'io', hipY: -0.5, spPitch: 30, hdPitch: 30, fRz: -0.35, fLz: 0.2 },
    { t: 0.95, e: 'lin' },
    { t: 1.4, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
    { t: 4, e: 'lin' },
  ]),
  REST: clip([
    { t: 0.5, e: 'io', hipY: -0.48, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 12, hdPitch: 22, fLz: 0.28, fRz: -0.3, fRy: 0.02, rAz: 25, rEl: -25, rR: 0.62, bAz: 0, bEl: -80, lAz: 10, lEl: -40, lR: 0.6 },
    { t: 2.0, e: 'lin' },
    R(2.5),
  ]),
  KINDLE: clip([
    { t: 0.35, e: 'io', hipY: -0.3, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 26, hdPitch: 16, lAz: -5, lEl: -30, lR: 0.92, rAz: 50, rEl: -50, fLz: 0.3, fRz: -0.25 },
    { t: 0.95, e: 'lin' },
    R(1.35),
  ]),
  WAKE: clip([
    { t: 0, e: 'lin', pivotY: 0.1, bodyPitch: 84, hipY: -0.42, spPitch: 6, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04, hipYaw: 0, spYaw: 0, hdYaw: 0 },
    { t: 1.2, e: 'lin' },
    { t: 2.2, e: 'io', bodyPitch: 20, hipY: -0.5, spPitch: 34, hdPitch: 20, rAz: 30, rEl: -40, rR: 0.8, bAz: 0, bEl: -75, lAz: 20, lEl: -60, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.25, fRz: -0.3 },
    { t: 2.8, e: 'io', bodyPitch: 0, hipY: -0.45 },
    R(3.6, BASE, { pivotY: 0.1 }),
  ]),
};

// ============================ ENEMIES ============================
const P = (o) => Object.assign(newPose(), o);
export const EB = {
  preta: P({ hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.09, rAz: 25, rEl: -70, rR: 0.9, bAz: 20, bEl: -50, lAz: 25, lEl: -70, lR: 0.86, fLz: 0.08, fRz: -0.06, hdPitch: 8, spPitch: 6 }),
  archer: P({ hipYaw: -50, spYaw: -20, hdYaw: 68, rAz: 30, rEl: -60, rR: 0.8, bAz: 0, bEl: -40, lAz: 20, lEl: -50, lR: 0.8, sAz: 60, sEl: 30 }),
  sentinel: P({ hipYaw: -25, spYaw: -12, hdYaw: 35, hipY: -0.09, rAz: 50, rEl: -40, rR: 0.6, bAz: 6, bEl: 8, lAz: -32, lEl: -14, lR: 0.5, sAz: 0, sEl: 0, fLz: 0.22, fRz: -0.2 }),
  pishacha: P({ hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.24, spPitch: 10, hdPitch: -25, rAz: 30, rEl: -35, rR: 0.7, bAz: 10, bEl: -20, lAz: 30, lEl: -35, lR: 0.7, fLx: 0.22, fRx: -0.22, fLz: 0.12, fRz: -0.1 }),
  brute: P({ hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.1, fLx: 0.24, fRx: -0.24, fLz: 0.1, fRz: -0.1, rAz: 45, rEl: -20, rR: 0.55, bAz: 150, bEl: 55, lAz: 35, lEl: -60, lR: 0.9 }),
  boss: P({ hipYaw: -10, spYaw: -6, hdYaw: 14, hipY: -0.1, fLx: 0.24, fRx: -0.24, fLz: 0.14, fRz: -0.12, rAz: 55, rEl: -52, rR: 0.9, bAz: 140, bEl: -30, lAz: 35, lEl: -50, lR: 0.85, sAz: 60 }),
  // spear low and level, left side forward
  shula: P({ hipYaw: -30, spYaw: -14, hdYaw: 42, hipY: -0.11, rAz: 46, rEl: -44, rR: 0.66, bAz: 4, bEl: 6, lAz: 6, lEl: -34, lR: 0.84, fLz: 0.24, fRz: -0.2 }),
  // trident carried upright across the body
  trishira: P({ hipYaw: -18, spYaw: -10, hdYaw: 26, hipY: -0.1, fLx: 0.24, fRx: -0.24, fLz: 0.18, fRz: -0.14, rAz: 50, rEl: -40, rR: 0.8, bAz: 8, bEl: 56, lAz: 30, lEl: -52, lR: 0.84, sAz: 60 }),
};

const stag = (b) => clip([
  { t: 0.07, e: 'out', spPitch: -24, hipY: b.hipY - 0.08, hipZ: -0.14, hdPitch: -20, rAz: 80, rEl: -20, rR: 0.85, lAz: 70, lEl: -20, lR: 0.85, fRz: -0.3 },
  { t: 0.35, e: 'io', spPitch: 10 },
  R(0.62, b),
], { base: b });
const death = (b) => clip([
  { t: 0.15, e: 'out', pivotY: 0.1, spPitch: -22, hdPitch: -25, hipY: b.hipY - 0.1, rAz: 70, rEl: -30, rR: 0.9, lAz: 70, lEl: -30, lR: 0.9 },
  { t: 0.55, e: 'io', hipY: -0.52, spPitch: 28, hdPitch: 30, fRz: -0.35, fLz: 0.2 },
  { t: 0.8, e: 'lin' },
  { t: 1.2, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
  { t: 3, e: 'lin' },
], { base: b });

const B = EB;
export const EC = {
  preta: {
    stag: stag(B.preta), death: death(B.preta),
    kneel: P(Object.assign({}, B.preta, { hipY: -0.5, spPitch: 34, hdPitch: 30, fLz: 0.25, fRz: -0.3, rAz: 20, rEl: -50, rR: 0.8, bAz: 0, bEl: -70, lAz: 10, lEl: -50, lR: 0.8 })),
    chop: clip([
      { t: 0.3, e: 'out', spPitch: -16, hipY: -0.06, rAz: 25, rEl: 110, rR: 0.85, bAz: 10, bEl: 140, lAz: 30, lEl: -30, lR: 0.7, fLz: 0.15, fRz: -0.2 },
      { t: 0.56, e: 'io', spPitch: -22, rEl: 120, bEl: 155 },
      { t: 0.63, e: 'in', spPitch: 10, rEl: 60, rR: 1.0, bEl: 60, hipZ: 0.1 },
      { t: 0.71, e: 'lin', spPitch: 38, hipY: -0.2, hipZ: 0.2, rAz: 8, rEl: -30, bAz: 0, bEl: -45, fLz: 0.4 },
      { t: 0.98, e: 'out', spPitch: 42, rEl: -45, bEl: -60 },
      R(1.4, B.preta),
    ], { base: B.preta }),
    swipe: clip([
      { t: 0.35, e: 'out', hipYaw: -30, spYaw: -40, hdYaw: 60, rAz: 120, rEl: 10, rR: 0.8, bAz: 165, bEl: 10 },
      { t: 0.52, e: 'io', spYaw: -46, rAz: 128 },
      { t: 0.61, e: 'in', hipYaw: 10, spYaw: 30, hdYaw: -30, rAz: 0, rEl: 0, rR: 1, bAz: -10, bEl: 0, hipZ: 0.12, fLz: 0.35 },
      { t: 0.69, e: 'lin', spYaw: 50, hdYaw: -45, rAz: -60, rEl: -8, bAz: -110, bEl: -8 },
      { t: 0.98, e: 'io', spYaw: 56, rAz: -80, rEl: 0, bAz: -150, bEl: 10 },
      { t: 1.07, e: 'in', hipYaw: -5, spYaw: 0, hdYaw: 0, rAz: 0, rEl: 0, rR: 1, bAz: 5, bEl: 0, hipZ: 0.22, fRz: 0.2 },
      { t: 1.15, e: 'lin', spYaw: -40, hdYaw: 40, rAz: 80, rEl: -5, bAz: 120, bEl: -5 },
      { t: 1.38, e: 'out', rAz: 95, bAz: 140 },
      R(1.8, B.preta),
    ], { base: B.preta }),
  },
  archer: {
    stag: stag(B.archer), death: death(B.archer),
    shoot: clip([
      { t: 0.15, e: 'out', hipYaw: -64, spYaw: -18, hdYaw: 80, lAz: 30, lEl: -32, lR: 0.72, sAz: 65, sEl: 90, rAz: -16, rEl: -24, rR: 0.95, bAz: 0, bEl: 0 },
      { t: 0.52, e: 'io', lAz: 13, lEl: -13, lR: 0.88, sAz: 46, rAz: -4, rEl: 6, rR: 0.98 },
      { t: 1.05, e: 'out', lAz: 0, lEl: 2, lR: 0.97, sAz: 16, rAz: -5, rEl: 18, rR: 0.52, spYaw: -22 },
      { t: 1.3, e: 'lin' },
      { t: 1.36, e: 'out', rAz: 20, rEl: 25, rR: 0.5 },
      R(1.8, B.archer),
    ], { base: B.archer }),
  },
  sentinel: {
    stag: stag(B.sentinel), death: death(B.sentinel),
    broken: clip([
      { t: 0.12, e: 'out', spPitch: -26, spYaw: 30, hipY: -0.2, hipZ: -0.18, hdPitch: -20, lAz: 100, lEl: 0, lR: 0.9, sAz: 130, rAz: 85, rEl: -40, rR: 0.85, bAz: 60, bEl: -30, fRz: -0.36 },
      { t: 1.2, e: 'io', spPitch: 16, hipY: -0.3 },
      R(1.6, B.sentinel),
    ], { base: B.sentinel }),
    thrust: clip([
      { t: 0.3, e: 'out', hipYaw: -40, spYaw: -30, hdYaw: 68, hipY: -0.15, hipZ: -0.1, rAz: 95, rEl: -10, rR: 0.55, bAz: 4, bEl: 2, lAz: -24, lEl: -10 },
      { t: 0.62, e: 'io', hipZ: -0.14, rAz: 105, rR: 0.6 },
      { t: 0.7, e: 'snap', hipYaw: 0, spYaw: 20, hdYaw: -20, hipY: -0.21, hipZ: 0.25, rAz: 6, rEl: 0, rR: 1.0, bAz: 0, bEl: 0, fLz: 0.55 },
      { t: 0.95, e: 'lin' },
      R(1.45, B.sentinel),
    ], { base: B.sentinel }),
    sweep: clip([
      { t: 0.4, e: 'out', hipYaw: -36, spYaw: -44, hdYaw: 70, rAz: 110, rEl: 5, rR: 0.8, bAz: 150, bEl: 5, lAz: 30, lEl: -20 },
      { t: 0.74, e: 'io', spYaw: -50, rAz: 118, bAz: 160 },
      { t: 0.84, e: 'in', hipYaw: 0, spYaw: 10, hdYaw: -10, rAz: 20, rEl: 0, rR: 0.95, bAz: 20, bEl: 0, hipZ: 0.1 },
      { t: 0.94, e: 'lin', spYaw: 46, hdYaw: -40, rAz: -50, rEl: -5, bAz: -100, bEl: -5 },
      { t: 1.22, e: 'out', rAz: -60, bAz: -125 },
      R(1.75, B.sentinel),
    ], { base: B.sentinel }),
  },
  pishacha: {
    stag: stag(B.pishacha), death: death(B.pishacha),
    claws: clip([
      { t: 0.22, e: 'out', spYaw: -30, rAz: 90, rEl: 30, rR: 0.7, bAz: 60, bEl: 40 },
      { t: 0.36, e: 'in', spYaw: -34, rAz: 95 },
      { t: 0.44, e: 'lin', spYaw: 30, rAz: -30, rEl: -10, rR: 1.0, bAz: -60, bEl: -20, hipZ: 0.15, fLz: 0.3, lAz: 80, lEl: 30, lR: 0.7 },
      { t: 0.6, e: 'io', spYaw: 36, lAz: 92, lEl: 36 },
      { t: 0.68, e: 'lin', spYaw: -30, lAz: -30, lEl: -10, lR: 1.0, hipZ: 0.25, fRz: 0.25, rAz: 40, rEl: -30, rR: 0.7 },
      { t: 0.85, e: 'out' },
      R(1.2, B.pishacha),
    ], { base: B.pishacha }),
    leap: clip([
      { t: 0.28, e: 'out', hipY: -0.42, spPitch: 30, hdPitch: -40, rAz: 60, rEl: -60, rR: 0.8, lAz: 60, lEl: -60, lR: 0.8 },
      { t: 0.5, e: 'io', hipY: -0.46 },
      { t: 0.68, e: 'out', bodyY: 0.9, hipY: -0.1, spPitch: -10, rAz: 30, rEl: 100, rR: 0.9, bAz: 0, bEl: 120, lAz: 30, lEl: 100, lR: 0.9, fLy: 0.2, fRy: 0.25, fLz: -0.1, fRz: -0.3 },
      { t: 0.9, e: 'in', bodyY: 0, hipY: -0.4, spPitch: 40, rAz: 10, rEl: -30, rR: 1, bAz: 0, bEl: -50, lAz: 10, lEl: -30, lR: 1, fLy: 0, fRy: 0, fLz: 0.3, fRz: -0.1 },
      { t: 1.12, e: 'lin' },
      R(1.5, B.pishacha),
    ], { base: B.pishacha }),
  },
  brute: {
    stag: stag(B.brute), death: death(B.brute),
    slam: clip([
      { t: 0.45, e: 'out', spPitch: -18, hipY: -0.05, rAz: 20, rEl: 105, rR: 0.85, bAz: 10, bEl: 150, lAz: 10, lEl: 95, lR: 0.8 },
      { t: 0.92, e: 'io', spPitch: -24, rEl: 115, bEl: 162, lEl: 105 },
      { t: 1.0, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
      { t: 1.08, e: 'lin', spPitch: 42, hipY: -0.3, hipZ: 0.25, rAz: 5, rEl: -35, bAz: 0, bEl: -55, lAz: 5, lEl: -35, lR: 0.9, fLz: 0.45 },
      { t: 1.55, e: 'out' },
      R(2.15, B.brute),
    ], { base: B.brute }),
    sweep: clip([
      { t: 0.4, e: 'out', hipYaw: -30, spYaw: -46, hdYaw: 70, rAz: 115, rEl: 10, rR: 0.85, bAz: 165, bEl: 15, lAz: -20, lEl: 0, lR: 0.6 },
      { t: 0.77, e: 'io', spYaw: -54, rAz: 124 },
      { t: 0.88, e: 'in', hipYaw: 0, spYaw: 10, hdYaw: -10, rAz: 10, rEl: 0, rR: 1, bAz: 5, bEl: 0, hipZ: 0.12, fLz: 0.4 },
      { t: 0.98, e: 'lin', hipYaw: 16, spYaw: 56, hdYaw: -60, rAz: -65, rEl: -6, bAz: -115, bEl: -6 },
      { t: 1.38, e: 'out', rAz: -80, bAz: -150 },
      R(1.95, B.brute),
    ], { base: B.brute }),
  },
  shula: {
    stag: stag(B.shula), death: death(B.shula),
    lunge: clip([
      { t: 0.3, e: 'out', hipYaw: -44, spYaw: -34, hdYaw: 72, hipY: -0.18, hipZ: -0.12, rAz: 100, rEl: -6, rR: 0.5, bAz: 6, bEl: 2, lAz: -10, lEl: -12, lR: 0.9 },
      { t: 0.58, e: 'io', hipZ: -0.16, rAz: 110, rR: 0.55 },
      { t: 0.68, e: 'snap', hipYaw: 4, spYaw: 24, hdYaw: -22, hipY: -0.24, hipZ: 0.3, spPitch: 14, rAz: 6, rEl: 0, rR: 1.0, bAz: 0, bEl: 0, fLz: 0.62, lAz: 30, lEl: -40, lR: 0.6 },
      { t: 0.98, e: 'lin' },
      R(1.5, B.shula),
    ], { base: B.shula }),
    sweep: clip([
      { t: 0.4, e: 'out', hipYaw: -36, spYaw: -44, hdYaw: 70, hipY: -0.2, rAz: 112, rEl: -14, rR: 0.82, bAz: 150, bEl: -10, lAz: 30, lEl: -20, lR: 0.7 },
      { t: 0.74, e: 'io', spYaw: -50, rAz: 120, bAz: 160 },
      { t: 0.84, e: 'in', hipYaw: 0, spYaw: 10, hdYaw: -10, rAz: 20, rEl: -16, rR: 0.96, bAz: 20, bEl: -12, hipZ: 0.1 },
      { t: 0.95, e: 'lin', spYaw: 46, hdYaw: -40, rAz: -52, rEl: -18, bAz: -100, bEl: -12 },
      { t: 1.22, e: 'out', rAz: -62, bAz: -125 },
      R(1.7, B.shula),
    ], { base: B.shula }),
  },
  boss: (() => {
    const b = B.boss;
    // He drops into the cut so the forearm passes at the player's height.
    const sweepKeys = [
      { t: 0.35, e: 'out', hipYaw: -36, spYaw: -50, hdYaw: 80, hipY: -0.17, rAz: 120, rEl: 10, rR: 0.85, bAz: 170, bEl: 12, lAz: -10, lEl: -10, lR: 0.6 },
      { t: 0.72, e: 'io', spYaw: -58, rAz: 128, bAz: 178 },
      { t: 0.82, e: 'in', hipYaw: 0, spYaw: 6, spPitch: 20, hdYaw: -6, hipY: -0.37, rAz: 20, rEl: -32, rR: 1, bAz: 15, bEl: -5, hipZ: 0.21, fLz: 0.45 },
      { t: 0.94, e: 'lin', hipYaw: 18, spYaw: 58, hdYaw: -64, rAz: -66, rEl: -30, bAz: -118, bEl: -12 },
    ];
    return {
      stag: stag(b), death: clip([
        { t: 0.3, e: 'out', spPitch: -26, hdPitch: -30, hipY: -0.2, rAz: 62, rEl: -42, rR: 0.9, bAz: 100, bEl: -40, lAz: 55, lEl: -45, lR: 0.9 },
        { t: 1.1, e: 'io', pivotY: 0.1, hipY: -0.55, spPitch: 24, hdPitch: 30, fRz: -0.35, fLz: 0.2, bAz: 60, bEl: -70 },
        { t: 2.2, e: 'io', spPitch: 44, hdPitch: 40 },
        { t: 3.0, e: 'in', bodyPitch: 84, hipY: -0.42, spPitch: 6, hdPitch: 0, rAz: 20, rEl: 60, rR: 0.9, bAz: 0, bEl: 80, lAz: 20, lEl: 50, lR: 0.8, fLy: -0.4, fRy: -0.42, fLz: -0.04, fRz: -0.04 },
        { t: 6, e: 'lin' },
      ], { base: b }),
      sit: P(Object.assign({}, b, { hipY: -0.56, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 4, hdPitch: 22, fLz: 0.3, fRz: 0.3, fLx: 0.34, fRx: -0.34, rAz: 40, rEl: -40, rR: 0.75, bAz: 0, bEl: -85, lAz: 30, lEl: -50, lR: 0.7 })),
      rise: clip([
        { t: 0, e: 'lin', hipY: -0.56, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 4, hdPitch: 22, fLz: 0.3, fRz: 0.3, fLx: 0.34, fRx: -0.34, rAz: 40, rEl: -40, rR: 0.75, bAz: 0, bEl: -85, lAz: 30, lEl: -50, lR: 0.7 },
        { t: 0.9, e: 'io', hdPitch: -6 },
        { t: 2.0, e: 'io', hipY: -0.14, spPitch: -6, fLz: 0.14, fRz: -0.12, fLx: 0.24, fRx: -0.24, rAz: 60, rEl: -30, bAz: 60, bEl: 20 },
        { t: 2.5, e: 'out', spPitch: -20, hdPitch: -30, rAz: 100, rEl: 20, rR: 0.9, bAz: 120, bEl: 50, lAz: 100, lEl: 20, lR: 0.9 },
        { t: 3.3, e: 'lin' },
        R(3.9, b),
      ], { base: b }),
      sweep: clip([...sweepKeys, { t: 1.28, e: 'out', rAz: -80, bAz: -150, bEl: -20 }, R(1.8, b)], { base: b }),
      combo: clip([
        ...sweepKeys,
        { t: 1.26, e: 'out', hipYaw: 20, spYaw: 64, spPitch: 0, hdYaw: -70, hipY: -0.17, rAz: -84, rEl: 6, rR: 0.8, bAz: -160, bEl: 10 },
        { t: 1.44, e: 'io', spYaw: 68, rAz: -88 },
        { t: 1.52, e: 'in', hipYaw: 0, spYaw: 0, spPitch: 20, hdYaw: 0, hipY: -0.37, rAz: 10, rEl: -32, rR: 1, bAz: 5, bEl: -5, hipZ: 0.24, fRz: 0.3 },
        { t: 1.64, e: 'lin', hipYaw: -20, spYaw: -54, hdYaw: 70, rAz: 90, rEl: -30, bAz: 125, bEl: -12 },
        { t: 1.98, e: 'out', rAz: 104, bAz: 150 },
        R(2.55, b),
      ], { base: b }),
      slam: clip([
        { t: 0.5, e: 'out', spPitch: -20, hipY: -0.06, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 18, rEl: 105, rR: 0.85, bAz: 8, bEl: 150, lAz: 10, lEl: 95, lR: 0.8 },
        { t: 1.02, e: 'io', spPitch: -26, rEl: 116, bEl: 164, lEl: 105 },
        { t: 1.1, e: 'in', spPitch: 6, rEl: 60, rR: 1, bEl: 60, lEl: 50, hipZ: 0.12 },
        { t: 1.18, e: 'lin', spPitch: 42, hipY: -0.38, hipZ: 0.25, rAz: -16, rEl: -40, bAz: 0, bEl: -22, lAz: 5, lEl: -35, lR: 0.9, fLz: 0.45 },
        { t: 1.7, e: 'out' },
        R(2.35, b),
      ], { base: b }),
      leap: clip([
        { t: 0.35, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 60, rEl: -40, rR: 0.8, bAz: 120, bEl: -10, lAz: 50, lEl: -50, lR: 0.8 },
        { t: 0.55, e: 'io', hipY: -0.48 },
        { t: 0.85, e: 'out', bodyY: 1.5, hipY: -0.12, spPitch: -14, rAz: 20, rEl: 108, rR: 0.9, bAz: 6, bEl: 150, lAz: 20, lEl: 100, lR: 0.85, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 },
        { t: 1.15, e: 'in', bodyY: 0, hipY: -0.4, spPitch: 44, rAz: 5, rEl: -32, rR: 1, bAz: 0, bEl: -50, lAz: 5, lEl: -35, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.4, fRz: -0.2 },
        { t: 1.7, e: 'lin' },
        R(2.3, b),
      ], { base: b }),
      stomp: clip([
        { t: 0.3, e: 'out', hipY: -0.05, spPitch: -8, fRy: 0.5, fRz: 0.15, hipRoll: -6, rAz: 70, rEl: -20, lAz: 70, lEl: -20, lR: 0.8 },
        { t: 0.46, e: 'io', fRy: 0.56 },
        { t: 0.54, e: 'in', hipY: -0.22, spPitch: 16, fRy: 0, fRz: 0.25, hipRoll: 4 },
        { t: 0.8, e: 'lin' },
        R(1.2, b),
      ], { base: b }),
      roar: clip([
        { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, bAz: 40, bEl: -60, lAz: 40, lEl: -50, lR: 0.7 },
        { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -26, hdPitch: -36, rAz: 105, rEl: 10, rR: 0.95, bAz: 120, bEl: 30, lAz: 105, lEl: 10, lR: 0.95, fLx: 0.32, fRx: -0.32 },
        { t: 1.9, e: 'lin' },
        R(2.5, b),
      ], { base: b }),
      wave: clip([
        { t: 0.4, e: 'out', hipYaw: -30, spYaw: -40, hdYaw: 64, hipY: -0.3, spPitch: 20, rAz: 100, rEl: -50, rR: 0.9, bAz: 165, bEl: -40, lAz: 0, lEl: -10, lR: 0.6 },
        { t: 0.78, e: 'io', spYaw: -46, rAz: 108, bAz: 172 },
        { t: 0.855, e: 'in', hipYaw: 0, spYaw: 10, spPitch: 24, hdYaw: -10, hipX: 0.025, hipY: -0.36, rAz: -23, rEl: -50, rR: 1, bAz: 5, bEl: -50, hipZ: 0.16, fLz: 0.45 },
        { t: 0.905, e: 'lin', spYaw: 15, spPitch: 12.5, hdYaw: -15, hipX: 0, hipY: -0.22, rAz: 12.5, rEl: -22.5, bAz: -1.25, bEl: -12.5 },
        { t: 0.98, e: 'lin', spYaw: 30, spPitch: -10, hipY: -0.1, hdYaw: -30, rAz: -10, rEl: 60, bAz: -20, bEl: 100 },
        { t: 1.35, e: 'out', rAz: -20, rEl: 80, bAz: -30, bEl: 130 },
        R(1.9, b),
      ], { base: b }),
      stun: clip([
        { t: 0.3, e: 'out', hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 20, bEl: -70, lAz: 20, lEl: -60, lR: 0.9 },
        { t: 2.3, e: 'lin', spPitch: 30 },
        R(2.9, b),
      ], { base: b }),
    };
  })(),
};
{
  const b = B.trishira, base = { base: b };
  const draw = (t, e = 'out') => ({ t, e, hipYaw: -46, spYaw: -36, hdYaw: 76, hipY: -0.22, hipZ: -0.14, spPitch: 8, rAz: 106, rEl: -16, rR: 0.52, bAz: 6, bEl: -12, lAz: -6, lEl: -10, lR: 0.92, fLz: 0.2, fRz: -0.2 });
  const stab = (t, reach = 0.3) => ({ t, e: 'snap', hipYaw: 6, spYaw: 26, hdYaw: -24, hipY: -0.39, hipZ: reach, spPitch: 28, rAz: 6, rEl: -38, rR: 1.0, bAz: 0, bEl: -12, fLz: 0.62, lAz: 34, lEl: -44, lR: 0.6 });
  const stand = { hipY: -0.04, hipYaw: 0, spYaw: 0, hdYaw: 0, spPitch: 2, hdPitch: 16, fLz: 0.04, fRz: -0.04, fLx: 0.2, fRx: -0.2, rAz: 62, rEl: -34, rR: 0.74, bAz: 0, bEl: 88, lAz: 22, lEl: -66, lR: 0.86 };
  const C0 = EC.boss;
  EC.trishira = {
    stag: stag(b), death: clip(C0.death.keys.map((k) => Object.assign({ t: k.t }, k.p)), base), stun: clip([
      { t: 0.3, e: 'out', hipY: -0.5, spPitch: 36, hdPitch: 34, hipYaw: 0, spYaw: 0, hdYaw: 0, fRz: -0.35, fLz: 0.25, rAz: 40, rEl: -45, rR: 0.85, bAz: 10, bEl: 70, lAz: 20, lEl: -60, lR: 0.9 },
      { t: 2.3, e: 'lin', spPitch: 30 },
      R(2.9, b),
    ], base),
    roar: clip([
      { t: 0.4, e: 'out', hipY: -0.3, spPitch: 30, hdPitch: 30, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 40, rEl: -50, rR: 0.7, bAz: 20, bEl: 40, lAz: 40, lEl: -50, lR: 0.7 },
      { t: 0.75, e: 'snap', hipY: -0.12, spPitch: -26, hdPitch: -36, rAz: 30, rEl: 96, rR: 0.98, bAz: 0, bEl: 86, lAz: 105, lEl: 10, lR: 0.95, fLx: 0.32, fRx: -0.32 },
      { t: 1.9, e: 'lin' },
      R(2.5, b),
    ], base),
    sit: P(Object.assign({}, b, stand)), // not sitting: standing over the valley with his back to the stair
    rise: clip([
      Object.assign({ t: 0, e: 'lin' }, stand),
      { t: 0.9, e: 'io', hdPitch: -4, hdYaw: 30 },
      { t: 2.0, e: 'io', hipY: -0.14, hdYaw: 0, spPitch: -4, fLz: 0.18, fRz: -0.14, fLx: 0.24, fRx: -0.24, rAz: 56, rEl: -30, bAz: 6, bEl: 70 },
      { t: 2.5, e: 'out', spPitch: -22, hdPitch: -32, rAz: 30, rEl: 96, rR: 0.98, bAz: 0, bEl: 86, lAz: 100, lEl: 16, lR: 0.9 },
      { t: 3.3, e: 'lin' },
      R(3.9, b),
    ], base),
    thrust: clip([draw(0.34), { t: 0.68, e: 'io', hipZ: -0.18, rAz: 114, rR: 0.56 }, stab(0.79), { t: 1.12, e: 'lin' }, R(1.7, b)], base),
    triple: clip([
      draw(0.32), { t: 0.64, e: 'io', hipZ: -0.18, rAz: 112 }, stab(0.74, 0.26),
      { t: 0.9, e: 'lin' }, draw(1.1, 'io'), { t: 1.24, e: 'io', rAz: 112 }, stab(1.34, 0.28),
      { t: 1.5, e: 'lin' }, draw(1.78, 'io'), { t: 1.98, e: 'io', hipZ: -0.22, hipY: -0.26, rAz: 118, rR: 0.6 }, stab(2.1, 0.36),
      { t: 2.46, e: 'lin' }, R(3.0, b),
    ], base),
    spin: clip([ // trident swung out level, then the whole body goes round once
      { t: 0.4, e: 'out', hipYaw: -30, spYaw: -40, hdYaw: 60, hipY: -0.3, spPitch: 14, rAz: 124, rEl: -22, rR: 0.86, bAz: 150, bEl: -10, lAz: -20, lEl: -8, lR: 0.7, fLx: 0.3, fRx: -0.3 },
      { t: 0.86, e: 'io', spYaw: -48, rAz: 132 },
      { t: 0.96, e: 'in', hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.4, rAz: 84, rEl: -42, rR: 1.0, bAz: 88, bEl: -8, lAz: 80, lEl: -4, lR: 0.9 },
      { t: 1.36, e: 'lin' },
      { t: 1.62, e: 'out', hipYaw: 14, spYaw: 40, hdYaw: -40, rAz: 20, rEl: -30, bAz: -30, bEl: -12, lAz: 30, lEl: -40, lR: 0.8 },
      R(2.2, b),
    ], base),
    plunge: clip([
      { t: 0.35, e: 'out', hipY: -0.42, spPitch: 26, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 50, rEl: -30, rR: 0.8, bAz: 6, bEl: 60, lAz: 50, lEl: -50, lR: 0.8 },
      { t: 0.58, e: 'io', hipY: -0.48 },
      { t: 0.88, e: 'out', bodyY: 1.6, hipY: -0.12, spPitch: -14, rAz: 14, rEl: 104, rR: 0.95, bAz: 0, bEl: -62, lAz: 24, lEl: 96, lR: 0.9, fLy: 0.3, fRy: 0.2, fLz: 0.1, fRz: -0.3 },
      { t: 1.2, e: 'in', bodyY: 0, hipY: -0.42, spPitch: 40, rAz: 6, rEl: -6, rR: 0.9, bAz: 0, bEl: -80, lAz: 10, lEl: -20, lR: 0.9, fLy: 0, fRy: 0, fLz: 0.42, fRz: -0.2 },
      { t: 1.78, e: 'lin' },
      R(2.4, b),
    ], base),
    butt: clip([ // the shaft's heel driven into the ground
      { t: 0.3, e: 'out', hipY: -0.04, spPitch: -8, hipYaw: 0, spYaw: 0, hdYaw: 0, rAz: 30, rEl: 14, rR: 0.7, bAz: 0, bEl: 88, lAz: 30, lEl: 4, lR: 0.7 },
      { t: 0.46, e: 'io', rEl: 22 },
      { t: 0.54, e: 'in', hipY: -0.24, spPitch: 16, rEl: -36, rR: 0.74, lEl: -40 },
      { t: 0.8, e: 'lin' },
      R(1.15, b),
    ], base),
    bolts: clip([ // trident to the sky; each pump of the arm calls one down
      { t: 0.5, e: 'out', hipYaw: 0, spYaw: 0, hdYaw: 0, hipY: -0.08, spPitch: -16, hdPitch: -28, rAz: 22, rEl: 100, rR: 0.96, bAz: 0, bEl: 86, lAz: 96, lEl: 24, lR: 0.9, fLx: 0.3, fRx: -0.3 },
      { t: 0.78, e: 'io', rEl: 92, rR: 0.86 }, { t: 0.88, e: 'snap', rEl: 108, rR: 1.0 },
      { t: 1.18, e: 'io', rEl: 92, rR: 0.86 }, { t: 1.28, e: 'snap', rEl: 108, rR: 1.0 },
      { t: 1.58, e: 'io', rEl: 92, rR: 0.86 }, { t: 1.68, e: 'snap', rEl: 108, rR: 1.0 },
      { t: 2.1, e: 'lin' },
      R(2.7, b),
    ], base),
  };
}

// For level packs (BUILDING-LEVELS.md): R(t, base, extra) is a key that returns to a base pose, P(o) a full pose,
// stag(base) and death(base) the shared stagger and death clips. A pack adds its own kinds to EB and EC.
export { R, P, stag, death };
