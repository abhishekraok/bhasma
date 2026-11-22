// The monsoon: rain that falls round the camera, an overcast sky that lightning lights from inside, the river in
// spate (brown, fast, foaming over every rock and post), still floodwater on the paths, and the bolt itself.
import * as THREE from 'three';
import { rng } from '../util.js';

const V3 = THREE.Vector3;
export const NOISE = `
  float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  // rings where drops land on still or moving water: returns a sideways push for the normal
  vec2 drops(vec2 p, float t, float k){
    vec2 acc=vec2(0.0);
    for(int i=0;i<2;i++){
      vec2 q=p*(1.7+float(i)*0.9)+float(i)*3.7; vec2 c=floor(q), f=fract(q)-0.5;
      float h=h21(c+float(i)*11.0); vec2 o=vec2(h21(c+1.3),h21(c+2.9))-0.5, d=f-o*0.6;
      float ph=fract(t*(1.1+h*0.6)+h), dl=length(d)+1e-4, rad=ph*0.42;
      acc+=d/dl*exp(-pow((dl-rad)*16.0,2.0))*(1.0-ph)*k;
    }
    return acc;
  }`;

// ---------------- rain: streaks that wrap round the camera ----------------
export class Rain {
  constructor(scene, n = 9000) {
    const r = rng(404), P = new Float32Array(n * 6), E = new Float32Array(n * 2), R = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = r(), y = r(), z = r(), k = r();
      P.set([x, y, z, x, y, z], i * 6); E[i * 2] = 0; E[i * 2 + 1] = 1; R[i * 2] = R[i * 2 + 1] = k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(E, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(R, 1));
    this.U = { uT: { value: 0 }, uCam: { value: new V3() }, uBox: { value: new V3(34, 18, 34) }, uWind: { value: new THREE.Vector2(-1.6, 0.9) }, uLen: { value: 0.75 }, uFlash: { value: 0 }, uA: { value: 0.34 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: this.U,
      vertexShader: `attribute float aEnd, aRnd; uniform float uT, uLen; uniform vec3 uCam, uBox; uniform vec2 uWind; varying float vA;
        void main(){
          float sp=13.0+aRnd*6.0; vec3 vel=vec3(uWind.x,-sp,uWind.y);
          vec3 rel=mod(position*uBox+vel*uT-uCam+uBox*0.5,uBox)-uBox*0.5;
          vec3 w=uCam+rel-normalize(vel)*uLen*aEnd*(0.6+aRnd*0.8);
          float d=length(rel.xz);
          vA=(1.0-aEnd*0.85)*smoothstep(0.8,2.2,d)*(1.0-smoothstep(7.0,17.0,d))*(1.0-smoothstep(uBox.y*0.32,uBox.y*0.5,abs(rel.y)))*(0.55+aRnd*0.45);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
      fragmentShader: `uniform float uFlash, uA; varying float vA; void main(){ gl_FragColor=vec4(vec3(0.62,0.78,0.8)*(1.0+uFlash*2.5),vA*uA*(1.0+uFlash)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; scene.add(this.mesh);
    // further out, the rain is curtains: two shells round the camera with sheets of streaks running down them
    this.SU = { uT: { value: 0 }, uFlash: { value: 0 } };
    const sheetMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, uniforms: this.SU,
      vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vY=position.y; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT, uFlash; varying vec2 vUv; varying float vY;
        ${NOISE}
        void main(){ vec2 p=vec2(vUv.x*520.0,vUv.y*6.0+uT*2.6);
          float s=vn(vec2(p.x,p.y*0.35))*0.6+vn(vec2(p.x*2.3+5.0,p.y*0.9))*0.4, band=vn(vec2(vUv.x*9.0-uT*0.15,uT*0.2));
          float a=smoothstep(0.55,0.95,s)*(0.35+0.65*band)*smoothstep(-0.5,0.3,vY/20.0+0.5)*(1.0-smoothstep(0.55,1.0,vUv.y));
          gl_FragColor=vec4(vec3(0.36,0.46,0.48)*(1.0+uFlash*2.0),a*0.16); }`,
    });
    this.sheets = [26, 44].map((R, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 40, 40, 1, true), sheetMat); m.renderOrder = 4 - i; m.frustumCulled = false; m.rotation.y = i * 1.3; scene.add(m); return m; });
  }
  update(t, cam, flash) {
    this.U.uT.value = t; this.U.uCam.value.copy(cam); this.U.uFlash.value = flash;
    this.SU.uT.value = t; this.SU.uFlash.value = flash;
    for (const s of this.sheets) s.position.set(cam.x, cam.y + 6, cam.z);
  }
}

// ---------------- the sky: low cloud, lit from within by the lightning ----------------
export function overcastSky(level, renderer) {
  const U = { uT: { value: 0 }, uFlash: { value: 0 }, uFlashDir: { value: new V3(1, 0, 0) } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uT, uFlash; uniform vec3 uFlashDir; varying vec3 vD;
      ${NOISE}
      float fb(vec2 p){ return vn(p)*0.5+vn(p*2.1+3.1)*0.27+vn(p*4.3+7.7)*0.15+vn(p*8.9+1.3)*0.08; }
      void main(){ vec3 d=normalize(vD); float h=d.y;
        vec2 cp=d.xz/(max(h,0.0)+0.22)*1.25+vec2(uT*0.035,uT*0.012);
        float c=fb(cp), c2=fb(cp*0.45+9.0);
        vec3 col=mix(vec3(0.045,0.085,0.09),vec3(0.016,0.03,0.036),smoothstep(0.0,0.7,h));
        col*=0.55+0.9*c*c2*1.6;
        float fd=max(dot(normalize(vec3(d.x,0.0,d.z)+1e-5),uFlashDir),0.0);
        col+=vec3(0.42,0.55,0.66)*uFlash*(0.2+0.8*pow(fd,4.0))*(0.25+c*1.2)*smoothstep(-0.1,0.25,h);
        col=mix(col,vec3(0.035,0.07,0.075),1.0-smoothstep(-0.03,0.12,h));
        gl_FragColor=vec4(col,1.0); }`,
  });
  const sky = new THREE.Group(); sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
  sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
  level.scene.add(sky); level.sky = sky; level.skyMat = mat; level.skyU = U;
  try { // ambient light reflected off wet things comes from this sky
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
    const pm = new THREE.PMREMGenerator(renderer);
    level.scene.environment = pm.fromScene(es, 0.04).texture; level.scene.environmentIntensity = 2.2; pm.dispose();
  } catch (e) { console.warn('env map failed', e); }
}

// ---------------- the river in spate ----------------
// map: r = depth under the surface (0 at the shore, 1 at 2.2 m), g = the wake trailing downstream of rock and post.
// box: [x0, z0, width, depth] of the area the map covers. The water flows toward -x (west, to the sea).
export function riverMaterial(map, box) {
  const U = { uT: { value: 0 }, uClear: { value: 0 }, uMap: { value: map }, uBox: { value: new THREE.Vector4(...box) }, uFlow: { value: 3.1 } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.0, envMapIntensity: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = `uniform float uT, uClear, uFlow; uniform sampler2D uMap; uniform vec4 uBox; varying vec3 vWp;
      ${NOISE}
      float W_f; vec3 W_n;
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p=vWp.xz; vec4 M=texture2D(uMap,(p-uBox.xy)/uBox.zw); float depth=M.r, wake=M.g;
          float dist=length(vWp-cameraPosition), far=smoothstep(30.0,90.0,dist);
          vec2 q=vec2(p.x+uT*uFlow,p.y), q2=vec2(p.x+uT*uFlow*1.35,p.y);
          float n1=vn(q*vec2(0.16,0.42)), n2=vn(q*vec2(0.5,1.5)+7.3), n3=vn(q2*vec2(1.4,3.6)+3.1);
          float s=n1*0.5+n2*0.33+n3*0.17;
          float shore=1.0-smoothstep(0.02,0.24,depth), w=max(wake,shore);
          float foam=smoothstep(0.64,0.84,s+w*0.25)*(0.2+0.8*w)+shore*smoothstep(0.4,0.7,n3)*0.7+wake*smoothstep(0.55,0.8,n2)*0.3;
          foam=clamp(foam,0.0,1.0)*(1.0-far*0.6);
          vec3 deep=mix(vec3(0.07,0.024,0.008),vec3(0.006,0.02,0.022),uClear), lite=mix(vec3(0.19,0.075,0.022),vec3(0.014,0.045,0.04),uClear);
          vec3 col=mix(deep,lite,smoothstep(0.25,0.85,n1)*0.75+shore*0.25);
          W_f=foam; diffuseColor.rgb=mix(col,mix(vec3(0.24,0.17,0.1),vec3(0.2,0.24,0.22),uClear),foam);
          float e=0.2, a=vn((q+vec2(e,0.0))*vec2(0.5,1.5)+7.3)-n2, b=vn((q+vec2(0.0,e))*vec2(0.5,1.5)+7.3)-n2;
          float c3=vn((q2+vec2(e*0.3,0.0))*vec2(1.4,3.6)+3.1)-n3, d3=vn((q2+vec2(0.0,e*0.3))*vec2(1.4,3.6)+3.1)-n3;
          W_n=vec3(-a*1.6-c3*0.5,0.0,-b*1.6-d3*0.5)*(1.0+w*1.5)*(1.0-far*0.7);
          vec2 rp=drops(p,uT,0.7*(1.0-far)); W_n.xz+=rp; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(0.24,0.85,W_f);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4(W_n.x,0.0,W_n.z,0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(0.012,0.012,0.01)*W_f;');
  };
  m.userData.U = U;
  return m;
}

// standing floodwater over the paths and in the grove: still, muddy red, pocked with rain
export function floodMaterial() {
  const U = { uT: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: 0x2a1610, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.86, envMapIntensity: 1.6, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = `uniform float uT; varying vec3 vWp;\n${NOISE}\n` + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 rp=drops(vWp.xz,uT,0.55)+drops(vWp.xz*1.7+5.0,uT*1.1+0.3,0.3); normal=normalize(normal+(viewMatrix*vec4(rp.x,0.0,rp.y,0.0)).xyz); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float n=vn(vWp.xz*0.6); diffuseColor.rgb*=0.8+0.4*n; diffuseColor.a*=smoothstep(0.0,0.6,vn(vWp.xz*0.35+2.0)*0.4+0.6); }`);
  };
  m.userData.U = U;
  return m;
}

// ---------------- the bolt: a jagged ribbon far out in the rain ----------------
export class Bolt {
  constructor(scene) {
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.6, 4.4), transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; scene.add(this.mesh);
  }
  strike(dir, centre) { // a new bolt in the direction dir (unit, horizontal) from centre
    const P = [], d = 300 + Math.random() * 90, side = new V3(-dir.z, 0, dir.x);
    const seg = (a, b, w) => { const s = side.clone().multiplyScalar(w); P.push(a.x - s.x, a.y, a.z - s.z, a.x + s.x, a.y, a.z + s.z, b.x + s.x, b.y, b.z + s.z, a.x - s.x, a.y, a.z - s.z, b.x + s.x, b.y, b.z + s.z, b.x - s.x, b.y, b.z - s.z); };
    const walk = (from, len, w, depth) => {
      let p = from.clone();
      for (let i = 0; i < len; i++) {
        const q = p.clone().add(side.clone().multiplyScalar((Math.random() - 0.5) * 22)).add(new V3(0, -14 - Math.random() * 10, 0)).addScaledVector(dir, (Math.random() - 0.5) * 8);
        seg(p, q, w); p = q;
        if (depth < 2 && Math.random() < 0.22) walk(p, 2 + Math.floor(Math.random() * 3), w * 0.5, depth + 1);
        if (p.y < 0) break;
      }
    };
    walk(new V3(centre.x + dir.x * d, 150 + Math.random() * 40, centre.z + dir.z * d), 12, 1.3, 0);
    this.mesh.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.mesh.geometry = g;
  }
  set(k) { this.mat.opacity = k; this.mesh.visible = k > 0.01; }
}
