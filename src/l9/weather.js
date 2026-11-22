// The weather of the drought, and of its end. Before the fight the night is clear and rust-hazed. Each ward Durgama
// loses brings the cloud closer and the thunder nearer; the third brings the first drops. When he dies it pours: the
// ground goes dark and wet, the cracks fill, and green comes up through them (the payoff index.js pairs with a full
// kamandalu). Everything here is the level's own: a rain of streaks drawn around the camera, a sound bed, a flash.
import * as THREE from 'three';

const DRY = { cloud: 0, rain: 0, wet: 0 };
// by wards freed: how much of the sky is cloud, how hard it rains, how wet the ground is
const STAGE = [{ cloud: 0.1, rain: 0, wet: 0 }, { cloud: 0.32, rain: 0, wet: 0 }, { cloud: 0.52, rain: 0, wet: 0.02 }, { cloud: 0.7, rain: 0.14, wet: 0.08 }, { cloud: 0.86, rain: 0.3, wet: 0.16 }];
const RAINFOG = new THREE.Color(0x1c1a1c);

export class Weather {
  constructor(level) {
    this.L = level; this.world = null;
    this.cloud = 0; this.rain = 0; this.wet = 0; this.grow = 0; this.flash = 0;
    this.T = Object.assign({}, DRY); this.growT = 0; this.pour = false; this.q = []; this.t = 0;
    this._rainMesh(); this._shoots();
  }
  stage(n) { if (!this.pour) Object.assign(this.T, STAGE[Math.max(0, Math.min(4, n))]); }
  clear() { if (!this.pour) Object.assign(this.T, DRY); }
  strike(delay = 0, power = 1) { this.q.push({ t: delay, p: power }); } // lightning in the cloud, then its thunder
  open() { // he is dead: the sky lets go of everything it owed
    this.pour = true; Object.assign(this.T, { cloud: 1, rain: 1, wet: 1 }); this.growT = 1; this.growDelay = 3.5;
    for (const [d, p] of [[0.2, 1], [2.6, 0.7], [6.5, 0.9], [11, 0.6], [17, 0.8]]) this.strike(d, p);
  }

  _rainMesh() {
    const N = 9000, drop = new Float32Array(N * 8), end = new Float32Array(N * 2), pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const a = Math.random(), b = Math.random(), c = Math.random(), d = Math.random();
      for (let e = 0; e < 2; e++) { drop.set([a, b, c, d], (i * 2 + e) * 4); end[i * 2 + e] = e; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDrop', new THREE.BufferAttribute(drop, 4)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.rainU = { uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uInt: { value: 0 } };
    const m = this.rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.rainU,
      vertexShader: `attribute vec4 aDrop; attribute float aEnd; uniform vec3 uCam; uniform float uT, uInt; varying float vA;
        void main(){
          vec3 B = vec3(34.0, 22.0, 34.0); float fall = 15.0;
          vec3 p = vec3(aDrop.x * B.x, fract(aDrop.z - uT * fall / B.y) * B.y, aDrop.y * B.z);
          vec3 o = uCam - B * 0.5; p.xz = o.xz + mod(p.xz - o.xz, B.xz); p.y += o.y;
          p += normalize(vec3(1.4, -fall, 0.6)) * aEnd * (0.55 + 0.5 * aDrop.w);
          vA = step(aDrop.w, uInt) * (1.0 - smoothstep(9.0, 16.5, length(p.xz - uCam.xz))) * (0.45 + 0.55 * aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(0.66, 0.68, 0.74, 0.34 * vA); }',
    }));
    m.frustumCulled = false; m.renderOrder = 9; m.visible = false; this.L.scene.add(m);
  }
  _shoots() { // what the rain brings: green through the cracks of the pan, the first green in the level
    const A = this.L.arena, P = [], C = [], I = [];
    for (let b = 0; b < 3; b++) { // one shoot = three thin leaves
      const a = b * 2.09 + 0.3, sx = Math.cos(a), sz = Math.sin(a), base = P.length / 3, h = 0.32 + b * 0.08, lean = 0.12;
      P.push(-sz * 0.02, 0, sx * 0.02, sz * 0.02, 0, -sx * 0.02, sx * lean, h, sz * lean);
      C.push(0.06, 0.16, 0.04, 0.06, 0.16, 0.04, 0.22, 0.62, 0.14);
      I.push(base, base + 1, base + 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeVertexNormals();
    const U = this.growU = { uGrow: { value: 0 } };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uGrow = U.uGrow; sh.vertexShader = 'uniform float uGrow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y *= uGrow; transformed.xz *= 0.3 + 0.7 * uGrow;'); };
    const pts = [], L = this.L;
    const tryAt = (x, z, s) => { if (L.walkSd(x, z) > 2.5) return; pts.push([x, L.height(x, z), z, s]); };
    for (let i = 0; i < 360; i++) { // in clumps, as seed comes up where the cracks hold water
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * (A.r + 3), cx = A.x + Math.sin(a) * d, cz = A.z + Math.cos(a) * d, n = 4 + Math.floor(Math.random() * 6);
      for (let k = 0; k < n; k++) tryAt(cx + (Math.random() - 0.5) * 1.4, cz + (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.9);
    }
    for (let i = 0; i < 500; i++) { const z = -126 - Math.random() * 18, x = (Math.random() - 0.5) * 12; tryAt(x, z, 0.5 + Math.random() * 0.7); } // the way down to the lake, and round the last fire
    const im = this.shoots = new THREE.InstancedMesh(geo, mat, pts.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    pts.forEach((p, i) => { e.set((Math.random() - 0.5) * 0.3, Math.random() * 6.283, (Math.random() - 0.5) * 0.3); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(new THREE.Vector3(p[0], p[1] - 0.02, p[2]), q, new THREE.Vector3(p[3], p[3] * (0.8 + Math.random() * 0.6), p[3]))); });
    im.instanceMatrix.needsUpdate = true; im.visible = false; im.receiveShadow = true; im.frustumCulled = false; this.L.scene.add(im);
  }

  update(dt, focus, camera) {
    const L = this.L, fx = L.fx, A = this.world && this.world.audio;
    this.t += dt;
    const k = 1 - Math.exp(-dt * (this.pour ? 0.35 : 0.6));
    this.cloud += (this.T.cloud - this.cloud) * k; this.rain += (this.T.rain - this.rain) * k * (this.pour ? 0.8 : 1); this.wet += (this.T.wet - this.wet) * (1 - Math.exp(-dt * (this.pour ? 0.12 : 0.3)));
    if (this.growDelay > 0) this.growDelay -= dt; else this.grow += (this.growT - this.grow) * (1 - Math.exp(-dt * 0.22));
    // lightning, then its thunder a breath later
    for (let i = this.q.length - 1; i >= 0; i--) { const s = this.q[i]; s.t -= dt; if (s.t <= 0) { this.q.splice(i, 1); this.flash = Math.max(this.flash, s.p); this.flashT = 0; if (A) setTimeout(() => A.thunder(), 250 + Math.random() * 500); } }
    this.flashT = (this.flashT || 0) + dt;
    const fl = this.flash * (this.flashT < 0.08 ? 1 : this.flashT < 0.16 ? 0.35 : this.flashT < 0.24 ? 0.85 : Math.exp(-(this.flashT - 0.24) * 9));
    if (this.flashT > 1.2) this.flash = 0;
    // the sky, the light and the air
    const S = L.skyU; S.uCloud.value = this.cloud; S.uFlash.value = fl; S.uRain.value = this.rain;
    if (L.starMat) L.starMat.opacity = Math.max(0, 1 - this.cloud * 1.3);
    for (let z = 0; z < L.zones.length; z++) {
      const Z = L.zones[z], Z0 = L.zones0[z];
      Z.fog.copy(Z0.fog).lerp(RAINFOG, this.rain * 0.75 + this.cloud * 0.15); Z.d = Z0.d * (1 + this.rain * 0.55); Z.moon = Z0.moon * (1 - this.cloud * 0.6); Z.hemi = Z0.hemi * (1 - this.cloud * 0.18); Z.vol = Z0.vol * (1 - this.rain * 0.5);
    }
    L.hemi.intensity += fl * 5; L.moon.color.setHex(0xff9864).lerp(_cool, this.cloud * 0.6);
    // the ground and everything on it darkens as it soaks
    L.groundU.uWet.value = this.wet;
    if (L.mats) for (const key of ['stone', 'bark', 'leaf']) { const m = L.mats[key]; if (!m) continue; m.color.setScalar(1 - this.wet * 0.32); m.roughness = (key === 'stone' ? 0.94 : 1) - this.wet * 0.45; }
    // rain: the streaks, and where they land
    const on = this.rain > 0.01; this.rainMesh.visible = on;
    if (on) {
      this.rainU.uCam.value.copy(camera.position); this.rainU.uT.value = this.t; this.rainU.uInt.value = this.rain;
      let n = this.rain * 70 * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      while (n-- > 0) {
        const a = Math.random() * 6.283, d = 1 + Math.random() * 11, x = focus.x + Math.cos(a) * d, z = focus.z + Math.sin(a) * d, y = L.height(x, z) + 0.03;
        for (let j = 0; j < 3; j++) fx.add.spawn({ x, y, z, vx: (Math.random() - 0.5) * 1.2, vy: 0.8 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 1.2, life: 0.22, s0: 0.05, s1: 0.02, r: 0.38, g: 0.42, b: 0.5, a: 0.5, grav: 9 });
      }
    }
    this.shoots.visible = this.grow > 0.004; this.growU.uGrow.value = this.grow;
    // sound: the rain on dry ground, and under it the roar of a lot of it
    if (A && A.ctx && !A.muted && A.ctx.state === 'running') {
      if (!this.bed) { this.bed = A._bed(2400, 0.4, 0, A.amb); this.bedLo = A._bed(520, 0.6, 0, A.amb); }
      const now = A.ctx.currentTime;
      this.bed.g.gain.setTargetAtTime(this.rain * 0.34, now, 0.6); this.bedLo.g.gain.setTargetAtTime(this.rain * this.rain * 0.4, now, 0.8);
      if (this.rain > 0.02 && this.rain < 0.6 && Math.random() < dt * 30 * this.rain) A._noise({ dur: 0.03, type: 'highpass', f0: 2500 + Math.random() * 3000, gain: 0.03 + Math.random() * 0.03, dest: A.amb }); // single drops
    }
  }
}
const _cool = new THREE.Color(0x8a96b8);
