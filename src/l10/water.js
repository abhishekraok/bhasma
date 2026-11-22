// The river and the sky over Hampi: a low, very large moon, a mauve haze on the horizon, and water that is
// silver where it mirrors them. The water is not a planar mirror (no second render): it reflects the sky as the
// sky shader draws it, which is what makes a river read as silver at night anyway.
import * as THREE from 'three';
import { moonTexture } from '../tex.js';
import { rng } from '../util.js';

export const MOON10 = new THREE.Vector3(0.34, 0.205, -0.92).normalize(); // low, ahead and to the right: over the river
export const SKY10 = `vec3 skyCol(vec3 d, vec3 uMoon){
  float h=d.y;
  vec3 col=mix(vec3(0.16,0.11,0.17),vec3(0.06,0.065,0.15),smoothstep(-0.02,0.2,h));   // mauve at the horizon, indigo above
  col=mix(col,vec3(0.012,0.016,0.045),smoothstep(0.18,0.9,h));
  float m=max(dot(d,uMoon),0.0);
  col+=vec3(0.4,0.36,0.33)*pow(m,140.0)*0.5+vec3(0.2,0.18,0.22)*pow(m,14.0)*0.4+vec3(0.12,0.09,0.11)*pow(m,3.0)*0.3*(1.0-smoothstep(0.0,0.5,h)); // the halo round the moon
  return col; }`;

// A sky dome with stars and the moon, following the camera (Level.update moves this.sky).
export function makeSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMoon: { value: MOON10 } },
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uMoon; varying vec3 vD;
      ${SKY10}
      void main(){ vec3 d=normalize(vD); vec3 col=skyCol(d,uMoon); col=mix(col,vec3(0.03,0.025,0.04),1.0-smoothstep(-0.25,0.0,d.y)); gl_FragColor=vec4(col,1.0); }`,
  });
  const sky = new THREE.Group();
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
  const N = 1700, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(1099);
  for (let i = 0; i < N; i++) {
    const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.97 + 0.03, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.2) * 1.5 + 0.12;
    const d = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s), near = Math.max(0, d.dot(MOON10)); // stars fade into the moon's glare
    const k = b * (1 - Math.pow(near, 6) * 0.95);
    pos.set([d.x * 470, d.y * 470, d.z * 470], i * 3); col.set([k, k * 0.96, k * (0.9 + rr() * 0.35)], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sky.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(1.55, 1.45, 1.3) }));
  moon.scale.setScalar(215); moon.position.copy(MOON10).multiplyScalar(440); sky.add(moon);
  sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
  scene.add(sky);
  try { // ambient light from the sky alone
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(es, 0.04).texture; scene.environmentIntensity = 1.2; pm.dispose();
  } catch (e) { console.warn('env map failed', e); }
  return { sky, mat };
}

// The water: a mesh over every cell whose ground lies below the surface; each vertex knows the depth under it.
export function makeRiver(scene, level, x0, x1, z0, z1, surf, step = 1) {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), P = [], D = [], I = [], idx = new Map();
  const vtx = (i, j) => {
    const k = j * (nx + 1) + i; if (idx.has(k)) return idx.get(k);
    const x = x0 + i * step, z = z0 + j * step, d = surf - level.terrain(x, z);
    P.push(x, surf, z); D.push(d); idx.set(k, D.length - 1); return D.length - 1;
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    let any = false;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) if (level.terrain(x + a * step, z + b * step) < surf + 0.02) { any = true; break; }
    if (!any) continue;
    const a = vtx(i, j), b = vtx(i + 1, j), c = vtx(i, j + 1), d = vtx(i + 1, j + 1);
    I.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('depth', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
  g.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uMoon: { value: MOON10 }, uCam: { value: new THREE.Vector3() }, uRed: { value: 0 }, uRedC: { value: new THREE.Vector2() } }]),
    vertexShader: `attribute float depth; varying float vD; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vD=depth; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT,uRed; uniform vec3 uMoon,uCam; uniform vec2 uRedC; varying float vD; varying vec3 vW;
      #include <fog_pars_fragment>
      ${SKY10}
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float w(vec2 p){ return n(p*0.45+vec2(uT*0.32,uT*0.1))+0.5*n(p*1.1-vec2(uT*0.21,-uT*0.27))+0.25*n(p*2.7+vec2(uT*0.6,uT*0.2)); }
      void main(){
        vec3 V=normalize(uCam-vW); float dist=length(uCam-vW); vec2 p=vW.xz; float e=0.2;
        float a=w(p), k=0.9/(1.0+dist*0.03);
        vec3 N=normalize(vec3((a-w(p+vec2(e,0.0)))*k,1.0,(a-w(p+vec2(0.0,e)))*k));
        vec3 R=reflect(-V,N); R.y=abs(R.y)+0.01; R=normalize(R);
        float fr=0.06+0.94*pow(1.0-max(dot(N,V),0.0),5.0);
        float mh=max(dot(R,uMoon),0.0);
        vec3 sky=skyCol(R,uMoon)-vec3(0.12,0.09,0.11)*pow(mh,3.0)*0.3*(1.0-smoothstep(0.0,0.5,R.y))-vec3(0.2,0.18,0.22)*pow(mh,14.0)*0.3; // without most of the halo
        float deep=smoothstep(0.05,1.1,vD);
        vec3 body=mix(vec3(0.035,0.035,0.045),vec3(0.006,0.009,0.018),deep);
        vec3 col=mix(body,sky*0.85,clamp(fr*1.2+0.08,0.0,1.0));
        float m=max(dot(R,uMoon),0.0), sp=smoothstep(0.55,0.95,n(p*3.1+vec2(uT*1.3,-uT*0.4))*0.6+n(p*7.0-uT*0.8)*0.4);
        col+=vec3(1.0,0.97,0.9)*(pow(m,60.0)*1.1*sp+pow(m,16.0)*0.05);                                    // the moon's road: glitter, not a blot
        float shore=1.0-smoothstep(0.0,0.1,vD+0.04*(n(p*2.3+uT*0.7)-0.5));
        col+=vec3(0.16,0.165,0.18)*shore*smoothstep(0.5,0.75,n(p*3.0+vec2(uT*0.9,uT*0.3)));            // a thin silver lip where it laps the stone
        if(uRed>0.0){ // when he falls, his blood goes down the river: a stain drawn out downstream (north, along the arena)
          vec2 q=p-uRedC; q.y*=0.45; float red=uRed*(1.0-smoothstep(3.0,16.0,length(q)))*(0.55+0.45*n(p*0.35+vec2(0.0,uT*0.5)));
          col=mix(col,vec3(0.34,0.015,0.02)+vec3(0.7,0.08,0.05)*pow(m,40.0)*sp,clamp(red*1.3,0.0,0.92)); }
        float alpha=mix(0.38,0.93,deep)*smoothstep(0.0,0.05,vD+0.02);
        gl_FragColor=vec4(col,alpha);
        #include <fog_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; scene.add(m);
  return m;
}
