// Particles, weapon trails, pooled fire lights, camera shake and the post-processing chain.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { clamp, lerp, damp } from './util.js';

const PVS = `
attribute vec4 aColor; attribute float aSize;
varying vec4 vColor; uniform float uScale;
void main(){ vColor=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*uScale/max(0.1,-mv.z); }`;
const PFS = `
varying vec4 vColor; uniform float uSoft;
void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d)*2.0; float a=1.0-smoothstep(uSoft,1.0,r); if(a<0.003) discard; gl_FragColor=vec4(vColor.rgb,vColor.a*a); }`;

class Pool {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.rgb = new Float32Array(max * 3);
    this.rgb1 = new Float32Array(max * 3); this.kind = new Uint8Array(max);
    this.tgt = null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 }, uSoft: { value: additive ? 0.0 : 0.15 } },
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 11 : 10;
    scene.add(this.points);
  }
  // o: x,y,z,vx,vy,vz,life,s0,s1,r,g,b,r1,g1,b1,a,grav,drag,kind(1=homing)
  spawn(o) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = o.x; this.pos[i * 3 + 1] = o.y; this.pos[i * 3 + 2] = o.z;
    this.vel[i * 3] = o.vx || 0; this.vel[i * 3 + 1] = o.vy || 0; this.vel[i * 3 + 2] = o.vz || 0;
    this.life[i] = this.maxLife[i] = o.life;
    this.s0[i] = o.s0; this.s1[i] = o.s1 ?? o.s0; this.a0[i] = o.a ?? 1;
    this.grav[i] = o.grav || 0; this.drag[i] = o.drag || 0;
    this.rgb[i * 3] = o.r; this.rgb[i * 3 + 1] = o.g; this.rgb[i * 3 + 2] = o.b;
    this.rgb1[i * 3] = o.r1 ?? o.r; this.rgb1[i * 3 + 1] = o.g1 ?? o.g; this.rgb1[i * 3 + 2] = o.b1 ?? o.b;
    this.kind[i] = o.kind || 0;
  }
  update(dt) {
    const { pos, vel, life, maxLife, col, size } = this;
    let i = 0;
    while (i < this.n) {
      life[i] -= dt;
      if (life[i] <= 0) { this._swap(i, --this.n); continue; }
      const i3 = i * 3, k = 1 - life[i] / maxLife[i];
      if (this.kind[i] === 1 && this.tgt) { // homing mote
        const dx = this.tgt.x - pos[i3], dy = this.tgt.y + 1.1 - pos[i3 + 1], dz = this.tgt.z - pos[i3 + 2];
        const d = Math.hypot(dx, dy, dz) || 1, pull = 30 * k * k + 2;
        vel[i3] += dx / d * pull * dt; vel[i3 + 1] += dy / d * pull * dt; vel[i3 + 2] += dz / d * pull * dt;
        if (d < 0.35 && k > 0.2) life[i] = 0.001;
      }
      const dr = Math.exp(-this.drag[i] * dt);
      vel[i3] *= dr; vel[i3 + 1] = vel[i3 + 1] * dr - this.grav[i] * dt; vel[i3 + 2] *= dr;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      size[i] = lerp(this.s0[i], this.s1[i], k);
      const fade = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      const i4 = i * 4;
      col[i4] = lerp(this.rgb[i3], this.rgb1[i3], k); col[i4 + 1] = lerp(this.rgb[i3 + 1], this.rgb1[i3 + 1], k); col[i4 + 2] = lerp(this.rgb[i3 + 2], this.rgb1[i3 + 2], k);
      col[i4 + 3] = this.a0[i] * fade;
      i++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    g.attributes.position.needsUpdate = true; g.attributes.aColor.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
  _swap(a, b) {
    if (a === b) return;
    const c3 = (arr) => { arr[a * 3] = arr[b * 3]; arr[a * 3 + 1] = arr[b * 3 + 1]; arr[a * 3 + 2] = arr[b * 3 + 2]; };
    c3(this.pos); c3(this.vel); c3(this.rgb); c3(this.rgb1);
    for (const arr of [this.life, this.maxLife, this.s0, this.s1, this.a0, this.grav, this.drag, this.kind]) arr[a] = arr[b];
  }
}

const TRAIL_N = 22;
export class Trail {
  constructor(scene, color = 0xffd9a0) {
    this.base = []; this.tip = []; this.age = [];
    this.gap = false;
    this.posArr = new Float32Array(TRAIL_N * 2 * 3); this.aArr = new Float32Array(TRAIL_N * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.aArr, 1));
    const idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float aAlpha; varying float vA; void main(){ vA=aAlpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor=vec4(uColor*vA*1.3, vA); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
    scene.add(this.mesh);
    this.life = 0.16;
  }
  push(base, tip) {
    this.base.unshift(base.clone()); this.tip.unshift(tip.clone()); this.age.unshift(0);
    if (this.base.length > TRAIL_N) { this.base.pop(); this.tip.pop(); this.age.pop(); }
  }
  sample(base, tip, active) {
    if (active) {
      // Let the old stroke fade during the gap. Never stretch it to the next stroke.
      if (this.gap) this.clear();
      this.push(base, tip);
    }
    this.gap = !active;
  }
  update(dt) {
    const n = this.base.length;
    for (let i = 0; i < n; i++) this.age[i] += dt;
    while (this.age.length && this.age[this.age.length - 1] > this.life) { this.age.pop(); this.base.pop(); this.tip.pop(); }
    const m = this.base.length;
    this.mesh.visible = m > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < TRAIL_N; i++) {
      const j = Math.min(i, m - 1), b = this.base[j], t = this.tip[j];
      const a = i < m ? Math.pow(1 - this.age[j] / this.life, 1.5) : 0;
      this.posArr.set([b.x, b.y, b.z, t.x, t.y, t.z], i * 6);
      this.aArr[i * 2] = a * 0.05; this.aArr[i * 2 + 1] = a * 0.6;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.aAlpha.needsUpdate = true;
  }
  clear() { this.base.length = this.tip.length = this.age.length = 0; this.gap = false; }
}


// ---- scene pass: renders the world once into a target that keeps its depth, for AO and volumetric light ----
class ScenePass extends Pass {
  constructor(scene, camera, rt) {
    super(); this.scene = scene; this.camera = camera; this.rt = rt; this.needsSwap = true;
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: rt.texture }, opacity: { value: 1 } }, vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.copy.render(renderer);
  }
}

// ---- volumetric light: ray-marched moonlight through the shadow map (shafts) plus analytic glow around fires ----
const NL = 7;
const VOL_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
const VOL_MARCH = `
#include <packing>
uniform sampler2D tDepth, tShadow; uniform mat4 uProjInv, uCamWorld, uShadowMat; uniform vec3 uCamPos, uMoonDir, uMoonCol;
uniform float uTime, uDens, uFogY, uHasShadow; uniform vec3 uLPos[${NL}]; uniform vec3 uLCol[${NL}]; uniform float uLRad[${NL}];
varying vec2 vUv;
float hash13(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
void main(){
  float d=texture2D(tDepth,vUv).x;
  vec4 vp=uProjInv*vec4(vUv*2.0-1.0,d*2.0-1.0,1.0); vp/=vp.w; vec3 wp=(uCamWorld*vp).xyz;
  vec3 rd=wp-uCamPos; float dist=length(rd); rd/=dist; float tMax=min(dist,56.0);
  const int N=VOL_STEPS; float dt=tMax/float(N), t=dt*ign(gl_FragCoord.xy);
  float cosT=dot(rd,uMoonDir), g=0.6, ph=(1.0-g*g)/pow(1.0+g*g-2.0*g*cosT,1.5)*0.6+0.4;
  vec3 acc=vec3(0.0);
  for(int i=0;i<N;i++){
    vec3 p=uCamPos+rd*t;
    float h=clamp(1.0-(p.y-uFogY)*0.2,0.0,1.3);
    float dens=uDens*(0.3+h*h*1.2)*(0.4+1.2*vnoise(p*0.2+vec3(uTime*0.11,0.0,uTime*0.06)));
    float vis=1.0;
    if(uHasShadow>0.5){ vec4 sc=uShadowMat*vec4(p,1.0); sc.xyz/=sc.w;
      if(sc.x>0.0&&sc.x<1.0&&sc.y>0.0&&sc.y<1.0&&sc.z<1.0) vis=step(sc.z-0.002,unpackRGBAToDepth(texture2D(tShadow,sc.xy))); }
    acc+=uMoonCol*(dens*vis*ph*exp(-t*0.018)*dt);
    t+=dt;
  }
  for(int i=0;i<${NL};i++){ // closed-form integral of 1/d^2 along the view ray
    vec3 q=uCamPos-uLPos[i]; float b=dot(rd,q), c=dot(q,q)-b*b+0.3, s=inversesqrt(c);
    float I=s*(atan((tMax+b)*s)-atan(b*s));
    float w=1.0-smoothstep(uLRad[i]*0.25,uLRad[i],sqrt(max(c-0.3,0.0)));
    acc+=uLCol[i]*(I*w*uDens*0.5);
  }
  gl_FragColor=vec4(acc,1.0);
}`;
const VOL_COMP = `
uniform sampler2D tDiffuse, tVol, tDepth; uniform vec2 uTexel; uniform float uNear, uFar; varying vec2 vUv;
float lin(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }
void main(){
  vec3 c=texture2D(tDiffuse,vUv).rgb; float d0=lin(texture2D(tDepth,vUv).x); vec3 v=vec3(0.0); float ws=0.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y))*uTexel*1.5;
    float w=1.0/(1.0+abs(lin(texture2D(tDepth,vUv+o).x)-d0)*1.5); v+=texture2D(tVol,vUv+o).rgb*w; ws+=w; }
  gl_FragColor=vec4(c+v/ws,1.0);
}`;
class VolumetricPass extends Pass {
  constructor(camera, depthTex, scale = 0.5, steps = 26) {
    super(); this.needsSwap = true; this.camera = camera; this.scale = scale;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const V3 = () => new THREE.Vector3();
    this.u = {
      tDepth: { value: depthTex }, tShadow: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() },
      uCamPos: { value: V3() }, uMoonDir: { value: V3() }, uMoonCol: { value: V3() }, uTime: { value: 0 }, uDens: { value: 0.012 }, uFogY: { value: 0 }, uHasShadow: { value: 0 },
      uLPos: { value: Array.from({ length: NL }, V3) }, uLCol: { value: Array.from({ length: NL }, V3) }, uLRad: { value: new Array(NL).fill(1) },
    };
    this.march = new FullScreenQuad(new THREE.ShaderMaterial({ defines: { VOL_STEPS: steps }, uniforms: this.u, vertexShader: VOL_VS, fragmentShader: VOL_MARCH, depthTest: false, depthWrite: false }));
    this.cu = { tDiffuse: { value: null }, tVol: { value: this.rt.texture }, tDepth: { value: depthTex }, uTexel: { value: new THREE.Vector2() }, uNear: { value: camera.near }, uFar: { value: camera.far } };
    this.comp = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.cu, vertexShader: VOL_VS, fragmentShader: VOL_COMP, depthTest: false, depthWrite: false }));
  }
  setSize(w, h) { const W = Math.max(2, Math.ceil(w * this.scale)), H = Math.max(2, Math.ceil(h * this.scale)); this.rt.setSize(W, H); this.cu.uTexel.value.set(1 / W, 1 / H); }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.u, cam = this.camera;
    u.uProjInv.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld); u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    renderer.setRenderTarget(this.rt); this.march.render(renderer);
    this.cu.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.comp.render(renderer);
  }
}

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uDesat: { value: 0 }, uFade: { value: 0 }, uAberr: { value: 0 }, uHeal: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime,uHurt,uLow,uDesat,uFade,uAberr,uHeal; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c=vUv-0.5; float r2=dot(c,c);
      float ab=(0.0012+uAberr*0.012)*r2*4.0;
      vec3 col=vec3(texture2D(tDiffuse,vUv+c*ab).r, texture2D(tDiffuse,vUv).g, texture2D(tDiffuse,vUv-c*ab).b);
      // gentle split-tone: teal shadows, warm highlights
      float l=dot(col,vec3(0.299,0.587,0.114));
      col=mix(col, col*vec3(0.90,1.0,1.10), (1.0-smoothstep(0.0,0.45,l))*0.55);
      col=mix(col, col*vec3(1.08,1.0,0.90), smoothstep(0.45,1.0,l)*0.5);
      col=mix(col, vec3(l)*vec3(0.95,0.9,0.86), uDesat);
      float vig=1.0-smoothstep(0.18,0.95,sqrt(r2)*1.25);
      col*=mix(0.42,1.0,vig);
      float pulse=0.6+0.4*sin(uTime*5.0);
      col=mix(col, col*vec3(1.35,0.35,0.3)+vec3(0.10,0.0,0.0), clamp((uHurt+uLow*pulse*0.5)*(1.0-vig*0.85),0.0,1.0));
      col+=vec3(0.25,0.32,0.12)*uHeal*(1.0-vig*0.7);
      col+=(hash(vUv*vec2(1920.0,1080.0)+uTime)-0.5)*0.028;
      col*=1.0-uFade;
      gl_FragColor=vec4(col,1.0);
    }`,
};

export class FX {
  constructor(scene, renderer, camera, quality = {}) {
    this.scene = scene; this.renderer = renderer; this.camera = camera;
    this.add = new Pool(scene, 3500, true);
    this.alpha = new Pool(scene, 1600, false);
    this.trauma = 0; this.kick = new THREE.Vector3();
    this.hurt = 0; this.heal = 0; this.aberr = 0; this.fade = 0; this.desat = 0; this.low = 0;
    this.time = 0;

    // fire light pool
    this.sources = []; this.pool = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xff8a3c, 0, 16, 1.6); l.userData.src = null; l.userData.k = 0; scene.add(l); this.pool.push(l);
    }

    // the nearest real fire also throws shadows (one cube shadow map, re-bound as you move)
    const q = this.q = Object.assign({ ao: true, vol: true, fireShadow: true, aoScale: 1, volScale: 0.75, volSteps: 32, msaa: 4, fireRes: 2048 }, quality);
    const fs = this.fireShadow = new THREE.PointLight(0xff8a3c, 0, 22, 1.6);
    fs.castShadow = true; fs.shadow.mapSize.set(q.fireRes, q.fireRes); fs.shadow.camera.near = 0.15; fs.shadow.camera.far = 24; fs.shadow.bias = -0.012; fs.shadow.normalBias = 0.1;
    fs.shadow.autoUpdate = false; scene.add(fs); this.shSrc = null;

    const size = renderer.getSize(new THREE.Vector2());
    const depth = new THREE.DepthTexture(size.x, size.y); depth.type = THREE.UnsignedIntType; depth.format = THREE.DepthFormat;
    this.sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: depth });
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }));
    this.composer.addPass(new ScenePass(scene, camera, this.sceneRT));
    if (q.ao) { // ground-truth AO at half resolution, normals rebuilt from the scene depth (no second scene render)
      const ao = this.ao = new GTAOPass(scene, camera, 256, 256);
      ao.setGBuffer(depth, undefined); ao.gtaoMaterial.needsUpdate = true; ao.pdMaterial.needsUpdate = true;
      const as = q.aoScale;
      ao.setSize = function (w, h) { GTAOPass.prototype.setSize.call(this, Math.ceil(w * as), Math.ceil(h * as)); this.normalRenderTarget.setSize(2, 2); };
      ao.updateGtaoMaterial({ radius: 0.85, distanceExponent: 1.3, thickness: 1.2, scale: 1.25, samples: 12, distanceFallOff: 1 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      ao.blendIntensity = 0.9;
      this.composer.addPass(ao);
    }
    if (q.vol) { this.vol = new VolumetricPass(camera, depth, q.volScale, q.volSteps); this.composer.addPass(this.vol); }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.62, 0.75, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);
  }
  resize(w, h, pr) {
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    const s = h * pr * 0.9; this.add.mat.uniforms.uScale.value = s; this.alpha.mat.uniforms.uScale.value = s;
  }

  addLight(src) { this.sources.push(src); return src; } // {pos, color, intensity, dist, on, flicker}
  removeLight(src) { const i = this.sources.indexOf(src); if (i >= 0) this.sources.splice(i, 1); }

  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  update(dt, rawDt, focus) {
    this.time += rawDt;
    this.add.update(dt); this.alpha.update(dt);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.9);
    this.hurt = Math.max(0, this.hurt - rawDt * 1.6); this.heal = Math.max(0, this.heal - rawDt * 1.2);
    this.aberr = Math.max(0, this.aberr - rawDt * 3);
    const u = this.final.uniforms;
    u.uTime.value = this.time; u.uHurt.value = this.hurt; u.uHeal.value = this.heal; u.uAberr.value = this.aberr + this.trauma * 0.6;
    u.uFade.value = this.fade; u.uDesat.value = this.desat; u.uLow.value = this.low;

    // bind the nearest lit sources to the light pool, fading on rebind
    const act = [];
    for (const s of this.sources) { if (!s.on) continue; s._d = s.pos.distanceToSquared(focus) / ((s.prio || 1) * (s.prio || 1)); act.push(s); }
    act.sort((a, b) => a._d - b._d);
    const want = act.slice(0, this.pool.length);
    for (const l of this.pool) {
      const s = l.userData.src;
      if (s && !want.includes(s)) { l.userData.k = Math.max(0, l.userData.k - rawDt * 3); if (l.userData.k === 0) l.userData.src = null; }
    }
    for (const s of want) {
      if (this.pool.some((l) => l.userData.src === s)) continue;
      const free = this.pool.find((l) => !l.userData.src);
      if (free) { free.userData.src = s; free.userData.k = 0; }
    }
    for (const l of this.pool) {
      const s = l.userData.src;
      if (!s) { l.intensity = 0; continue; }
      if (want.includes(s)) l.userData.k = Math.min(1, l.userData.k + rawDt * 2.5);
      const fl = 1 + (Math.sin(this.time * 11 + s.pos.x * 3) * 0.08 + Math.sin(this.time * 23.7 + s.pos.z) * 0.06 + Math.sin(this.time * 5.3) * 0.05) * (s.flicker ?? 1);
      s._fl = fl;
      l.position.copy(s.pos); l.color.set(s.color); l.distance = s.dist; l.intensity = s.intensity * l.userData.k * fl * (1 - (s._sh || 0));
    }
    // fire shadow: bind to the nearest shadow-casting fire, cross-fading with that fire's pooled light
    const fsl = this.fireShadow;
    let want1 = null;
    if (this.q.fireShadow) { let bd = 17 * 17; for (const s of act) { if (!s.cast) continue; const d = s.pos.distanceToSquared(focus); if (d < bd) { bd = d; want1 = s; } } }
    if (this.shSrc && this.shSrc !== want1) { this.shSrc._sh = Math.max(0, (this.shSrc._sh || 0) - rawDt * 3.5); if (this.shSrc._sh === 0 || !this.shSrc.on) { this.shSrc._sh = 0; this.shSrc = null; } }
    if (!this.shSrc && want1) this.shSrc = want1;
    if (this.shSrc) {
      const s = this.shSrc;
      if (s === want1) s._sh = Math.min(1, (s._sh || 0) + rawDt * 3);
      const t = this.time;
      fsl.position.set(s.pos.x + Math.sin(t * 13.1) * 0.03 + Math.sin(t * 7.3) * 0.02, s.pos.y + Math.sin(t * 17.7) * 0.025, s.pos.z + Math.sin(t * 11.3 + 2) * 0.03 + Math.sin(t * 5.9) * 0.02);
      fsl.color.set(s.color); fsl.distance = s.dist; fsl.intensity = s.intensity * s._sh * (s._fl || 1); fsl.shadow.autoUpdate = true;
    } else { fsl.intensity = 0; fsl.shadow.autoUpdate = false; }
    // volumetric light inputs
    if (this.vol) {
      const u = this.vol.u; u.uTime.value = this.time; let i = 0;
      const put = (l) => { if (i >= NL) return; u.uLPos.value[i].copy(l.position); u.uLCol.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * 0.0796); u.uLRad.value[i] = l.distance * 0.75; i++; };
      for (const l of this.pool) if (l.intensity > 0.01) put(l);
      if (fsl.intensity > 0.01) put(fsl);
      for (; i < NL; i++) { u.uLCol.value[i].set(0, 0, 0); u.uLRad.value[i] = 1; }
    }
  }
  // moonlight for the volumetric pass (the level owns the light)
  setMoon(light, dir, dens, fogY) {
    if (!this.vol) return;
    const u = this.vol.u; u.uMoonDir.value.copy(dir); u.uMoonCol.value.set(light.color.r, light.color.g, light.color.b).multiplyScalar(light.intensity * 0.0796);
    u.uDens.value = dens; u.uFogY.value = fogY;
    const sm = light.shadow.map; u.uHasShadow.value = sm ? 1 : 0; if (sm) { u.tShadow.value = sm.texture; u.uShadowMat.value.copy(light.shadow.matrix); }
  }
  render() { this.composer.render(); }

  // ---------------- emitters ----------------
  fire(p, s = 1, dt = 0.016, rate = 60) {
    let n = rate * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = Math.random() * 0.22 * s;
      this.add.spawn({ x: p.x + Math.cos(a) * r, y: p.y + Math.random() * 0.1 * s, z: p.z + Math.sin(a) * r, vx: (Math.random() - 0.5) * 0.3 * s, vy: (0.9 + Math.random() * 1.1) * s, vz: (Math.random() - 0.5) * 0.3 * s,
        life: 0.45 + Math.random() * 0.45, s0: (0.5 + Math.random() * 0.3) * s, s1: 0.06 * s, r: 1.0, g: 0.62, b: 0.2, r1: 0.9, g1: 0.12, b1: 0.02, a: 0.5, drag: 0.6 });
    }
    if (Math.random() < dt * 9 * s) this.ember(p, s);
  }
  ember(p, s = 1) {
    this.add.spawn({ x: p.x + (Math.random() - 0.5) * 0.3 * s, y: p.y + 0.3 * s, z: p.z + (Math.random() - 0.5) * 0.3 * s, vx: (Math.random() - 0.5) * 0.9, vy: 1.4 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 0.9,
      life: 1.2 + Math.random() * 1.6, s0: 0.075, s1: 0.02, r: 1.6, g: 0.7, b: 0.2, r1: 1.0, g1: 0.15, b1: 0.02, a: 1, grav: -0.3, drag: 0.5 });
  }
  smoke(p, s = 1, dark = 0.1, a = 0.3) {
    this.alpha.spawn({ x: p.x + (Math.random() - 0.5) * 0.3 * s, y: p.y, z: p.z + (Math.random() - 0.5) * 0.3 * s, vx: (Math.random() - 0.5) * 0.3, vy: 0.5 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.3,
      life: 1.6 + Math.random() * 1.4, s0: 0.5 * s, s1: 1.9 * s, r: dark, g: dark, b: dark * 1.1, a, drag: 0.4 });
  }
  sparks(p, dir, n = 12, speed = 6, col = [2.0, 1.2, 0.5]) {
    for (let i = 0; i < n; i++) {
      const sx = (Math.random() - 0.5) * 1.6, sy = (Math.random() - 0.2) * 1.4, sz = (Math.random() - 0.5) * 1.6, v = speed * (0.4 + Math.random() * 0.9);
      this.add.spawn({ x: p.x, y: p.y, z: p.z, vx: (dir.x + sx) * v, vy: (dir.y + sy) * v, vz: (dir.z + sz) * v, life: 0.18 + Math.random() * 0.3, s0: 0.11, s1: 0.02, r: col[0], g: col[1], b: col[2], r1: col[0] * 0.6, g1: col[1] * 0.2, b1: 0.02, grav: 12, drag: 2.2 });
    }
    this.add.spawn({ x: p.x, y: p.y, z: p.z, life: 0.09, s0: 1.3, s1: 0.3, r: col[0], g: col[1], b: col[2], a: 0.75 });
  }
  ash(p, dir, n = 10, speed = 3) {
    for (let i = 0; i < n; i++) {
      const v = speed * (0.3 + Math.random());
      this.alpha.spawn({ x: p.x, y: p.y, z: p.z, vx: (dir.x + (Math.random() - 0.5) * 1.3) * v, vy: (dir.y + Math.random() * 0.8) * v, vz: (dir.z + (Math.random() - 0.5) * 1.3) * v, life: 0.5 + Math.random() * 0.5, s0: 0.14, s1: 0.5, r: 0.16, g: 0.14, b: 0.13, a: 0.55, grav: 1.5, drag: 2.5 });
    }
  }
  dust(p, n = 6, s = 1, col = 0.32) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = (0.5 + Math.random()) * s;
      this.alpha.spawn({ x: p.x + Math.cos(a) * 0.15, y: p.y + 0.06, z: p.z + Math.sin(a) * 0.15, vx: Math.cos(a) * v, vy: 0.25 + Math.random() * 0.5, vz: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, s0: 0.2 * s, s1: 0.85 * s, r: col, g: col * 0.92, b: col * 0.82, a: 0.22, drag: 2.5 });
    }
  }
  ring(p, radius, n = 46, col = 0.34) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random() * 0.1, v = radius * (1.6 + Math.random() * 0.5);
      this.alpha.spawn({ x: p.x + Math.cos(a) * 0.4, y: p.y + 0.1, z: p.z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: 0.3 + Math.random() * 0.7, vz: Math.sin(a) * v, life: 0.7 + Math.random() * 0.4, s0: 0.5, s1: 1.9, r: col, g: col * 0.92, b: col * 0.82, a: 0.3, drag: 2.6 });
    }
  }
  motes(p, n, tgt) { // tejas flying to the player
    this.add.tgt = tgt;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = 1.5 + Math.random() * 2.5;
      this.add.spawn({ x: p.x, y: p.y + 0.6 + Math.random() * 0.8, z: p.z, vx: Math.cos(a) * v, vy: 1.5 + Math.random() * 2.5, vz: Math.sin(a) * v, life: 1.3 + Math.random() * 0.5, s0: 0.13, s1: 0.06, r: 1.5, g: 1.15, b: 0.6, r1: 1.4, g1: 0.9, b1: 0.3, drag: 2.2, kind: 1 });
    }
  }
  crumble(rig, n = 60) { // body turns to ash and embers
    const b = rig.root.position, h = rig.height;
    for (let i = 0; i < n; i++) {
      const x = b.x + (Math.random() - 0.5) * 0.9, y = b.y + Math.random() * 0.5, z = b.z + (Math.random() - 0.5) * 1.6;
      if (i % 3 === 0) this.add.spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.8, vy: 0.6 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 0.8, life: 1 + Math.random() * 1.4, s0: 0.08, s1: 0.02, r: 1.6, g: 0.6, b: 0.15, r1: 0.8, g1: 0.1, b1: 0.0, grav: -0.4, drag: 0.6 });
      else this.alpha.spawn({ x, y, z, vx: (Math.random() - 0.5) * 0.5, vy: 0.3 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.5, life: 1.2 + Math.random() * 1.2, s0: 0.25, s1: 0.8 * (h / 1.8), r: 0.13, g: 0.12, b: 0.12, a: 0.5, drag: 0.8 });
    }
  }
  glow(p, s, r, g, b, life = 0.25, a = 0.8) { this.add.spawn({ x: p.x, y: p.y, z: p.z, life, s0: s, s1: s * 0.3, r, g, b, a }); }
  healFx(p) {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.3;
      this.add.spawn({ x: p.x + Math.cos(a) * r, y: p.y + Math.random() * 0.4, z: p.z + Math.sin(a) * r, vy: 1 + Math.random() * 1.2, life: 0.8 + Math.random() * 0.5, s0: 0.1, s1: 0.03, r: 0.9, g: 1.4, b: 0.45, drag: 0.5 });
    }
  }
  splash(p, n = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = 0.8 + Math.random() * 1.4;
      this.add.spawn({ x: p.x, y: p.y + 0.05, z: p.z, vx: Math.cos(a) * v, vy: 1.2 + Math.random() * 1.6, vz: Math.sin(a) * v, life: 0.35 + Math.random() * 0.25, s0: 0.07, s1: 0.03, r: 0.35, g: 0.5, b: 0.7, a: 0.7, grav: 9, drag: 0.6 });
    }
  }
}

export { clamp, damp };
