// Arrow-rain. A volley is loosed high; the ground it will come down on is marked first (a ring that tightens), and a
// breath later the arrows fall there. The marks are this pack's own list, ticked from the level's tick hook.
import * as THREE from 'three';

const V3 = THREE.Vector3;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(1, 1, 1), _p = new V3(), _d = new V3(), _up = new V3(0, 1, 0);

export class Rain {
  constructor(world) {
    this.w = world; this.marks = []; this.darts = [];
    // the mark: a ring that tightens toward the moment of impact, over a faint fill
    const g = new THREE.CircleGeometry(1, 40); g.rotateX(-Math.PI / 2);
    this.ringGeo = g; this.pool = [];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4,
        uniforms: { uK: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uK,uA; varying vec2 vUv;
          void main(){ vec2 c=vUv*2.0-1.0; float d=length(c); if(d>1.0) discard;
            float ring=smoothstep(0.84,0.92,d)*(1.0-smoothstep(0.95,1.0,d));
            float closing=1.0-smoothstep(0.0,0.05,abs(d-(1.0-uK*0.92)));
            float ticks=step(0.5,fract(atan(c.y,c.x)*3.0183))*ring;
            gl_FragColor=vec4(vec3(0.9,0.12,0.03)*(ring*0.75+ticks*0.35+closing*0.8*uK+(0.035+0.09*uK)*(1.0-d*0.4))*uA,1.0); }`,
      });
      const m = new THREE.Mesh(g, mat); m.visible = false; m.renderOrder = 3; m.frustumCulled = false; world.scene.add(m); this.pool.push(m);
    }
    // the arrows: one instanced mesh for all of them, falling or stuck in the dust
    const shaft = new THREE.CylinderGeometry(0.014, 0.014, 0.95, 4), head = new THREE.ConeGeometry(0.035, 0.12, 4), fl = new THREE.BoxGeometry(0.09, 0.16, 0.004);
    head.rotateX(Math.PI); head.translate(0, -0.53, 0); fl.translate(0, 0.4, 0); // the head at -y (the way it flies), the fletching at +y
    const parts = [shaft, head, fl].map((x) => x.toNonIndexed());
    const col = (geo, c) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
    col(parts[0], [0.16, 0.11, 0.07]); col(parts[1], [0.45, 0.45, 0.48]); col(parts[2], [0.55, 0.12, 0.08]);
    const dg = BufferMerge(parts);
    this.im = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x2a0c04 }), 160);
    this.im.count = 0; this.im.frustumCulled = false; this.im.castShadow = false; world.scene.add(this.im);
  }

  // loose a volley: n marks of radius r round the target, falling `delay` seconds from now. Returns the marks.
  volley(cx, cz, n, o = {}) {
    const w = this.w, lv = w.level, AR = lv.arena, r = o.r ?? 1.75, delay = o.delay ?? 1.45, out = [];
    const inside = (x, z) => Math.hypot(x - AR.x, z - AR.z) < AR.r - 0.8;
    const pts = [[cx, cz]];
    for (let k = 0; k < 60 && pts.length < n; k++) {
      const a = Math.random() * 6.283, d = 2.6 + Math.random() * 3.4, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!inside(x, z) || pts.some((q) => Math.hypot(q[0] - x, q[1] - z) < r * 1.45)) continue;
      pts.push([x, z]);
    }
    for (const [x0, z0] of pts) {
      let x = x0, z = z0; const dx = x - AR.x, dz = z - AR.z, d = Math.hypot(dx, dz);
      if (d > AR.r - 0.8) { x = AR.x + dx / d * (AR.r - 0.8); z = AR.z + dz / d * (AR.r - 0.8); }
      const mesh = this.pool.find((m) => !m.visible); if (!mesh) break;
      const y = lv.height(x, z);
      mesh.visible = true; mesh.position.set(x, y + 0.06, z); mesh.scale.setScalar(r);
      const mk = { x, z, y, r, life: delay, delay, dmg: o.dmg ?? 44, mesh, fell: 0, from: o.from || null, attackId: o.from?.cur?.id ?? 'volley', done: false };
      this.marks.push(mk); out.push(mk);
    }
    return out;
  }
  // arrows going up out of a bow (only seen, they do nothing)
  loose(from, n = 7) {
    for (let i = 0; i < n; i++) this.darts.push({ p: from.clone(), v: new V3((Math.random() - 0.5) * 3, 30 + Math.random() * 6, (Math.random() - 0.5) * 3), life: 0.9, up: true });
  }
  clear() { for (const m of this.marks) m.mesh.visible = false; this.marks.length = 0; this.darts.length = 0; this.im.count = 0; }

  update(dt) {
    const w = this.w, p = w.player;
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const mk = this.marks[i]; mk.life -= dt;
      const k = 1 - Math.max(0, mk.life) / mk.delay, u = mk.mesh.material.uniforms;
      u.uK.value = k; u.uA.value = mk.life > 0 ? Math.min(1, (mk.delay - mk.life) / 0.2) : Math.max(0, 1 + mk.life / 0.5);
      // the arrows come down over the last third of a second, a few into each mark
      if (mk.life < 0.34 && mk.fell < 7) {
        const want = Math.min(7, Math.ceil((0.34 - mk.life) / 0.34 * 7));
        for (; mk.fell < want; mk.fell++) {
          const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * mk.r * 0.92, tx = mk.x + Math.cos(a) * rr, tz = mk.z + Math.sin(a) * rr, ty = w.level.height(tx, tz);
          const T = Math.max(0.05, mk.life + 0.02), vx = (Math.random() - 0.5) * 2, vz = (Math.random() - 0.5) * 2;
          this.darts.push({ p: new V3(tx - vx * T, ty + 26 * T, tz - vz * T), v: new V3(vx, -26, vz), life: T, gy: ty, up: false });
        }
      }
      if (!mk.done && mk.life <= 0) {
        mk.done = true;
        w.fx.dust({ x: mk.x, y: mk.y, z: mk.z }, 8, 1.2, 0.3); w.fx.sparks(_p.set(mk.x, mk.y + 0.1, mk.z), _d.set(0, 1, 0), 8, 3, [1.4, 0.8, 0.4]);
        this.thuds(mk);
        const dd = Math.hypot(p.pos.x - mk.x, p.pos.z - mk.z);
        if (!p.dead && dd < mk.r + p.radius * 0.4 && Math.abs(p.pos.y - mk.y) < 2) {
          _d.set(p.pos.x - mk.x, 0, p.pos.z - mk.z); if (_d.lengthSq() < 1e-4) _d.set(1, 0, 0); _d.normalize();
          const res = p.takeHit({ dmg: mk.dmg, stam: 34, dir: _d, kb: 2.5, from: mk.from, attackId: mk.attackId });
          if ((res === 'hit' || res === 'dead') && mk.from) w.onPlayerHit(mk.from, { id: 'volley' });
        }
      }
      if (mk.life < -0.5) { mk.mesh.visible = false; this.marks.splice(i, 1); }
    }
    // darts
    let n = 0;
    for (let i = this.darts.length - 1; i >= 0; i--) {
      const d = this.darts[i]; d.life -= dt;
      if (d.up) { d.p.addScaledVector(d.v, dt); if (d.life <= 0) { this.darts.splice(i, 1); continue; } }
      else if (!d.stuck) { d.p.addScaledVector(d.v, dt); if (d.p.y <= d.gy + 0.35 || d.life <= 0) { d.p.y = d.gy + 0.35; d.stuck = true; d.life = 2.4; d.v.multiplyScalar(0.02).y = -1; } }
      else if (d.life <= 0) { this.darts.splice(i, 1); continue; }
      if (n >= 160) continue;
      _d.copy(d.v).normalize().multiplyScalar(-1); _q.setFromUnitVectors(_up, _d.lengthSq() > 0 ? _d : _up);
      this.im.setMatrixAt(n++, _m.compose(d.p, _q, _s));
    }
    this.im.count = n; this.im.instanceMatrix.needsUpdate = true;
  }
  thuds(mk) { // a rattle of arrowheads going into the dust
    const a = this.w.audio; if (!a._ok || !a._ok('rainthud' + Math.round(mk.x), 0.05)) return;
    const n = a.ctx.currentTime;
    for (let i = 0; i < 5; i++) a._noise({ dur: 0.07, type: 'bandpass', f0: 900 + Math.random() * 900, f1: 300, q: 2, gain: 0.18, when: n + i * 0.035 + Math.random() * 0.02 });
  }
  whistle() { // the volley in the air
    const a = this.w.audio; if (!a._ok || !a._ok('rainwh', 0.3)) return;
    a._noise({ dur: 1.3, f0: 2400, fm: 3800, f1: 1200, q: 4, gain: 0.08, a: 0.4, rev: 0.4 });
  }
}

function BufferMerge(parts) {
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
