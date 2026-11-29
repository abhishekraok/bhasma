// The sky over the summit: night that turns toward dawn as you climb (uDawn), and the sunrise when the last king falls
// (uDay). The same colour function lights the sky dome, the sea of cloud below and the far peaks, so they always agree.
// uMist: how far inside the cloud the eye is (everything far is lost in it).
import * as THREE from 'three';
import { rng, fbm } from '../util.js';
import { moonTexture } from '../tex.js';

const V3 = THREE.Vector3;
export const MOON13 = new V3(-0.34, 0.4, 0.85).normalize();  // low in the west, behind you as you climb
export const SUN0 = new V3(0.16, -0.07, -1).normalize();      // below the eastern horizon, ahead of you
export const SUN1 = new V3(0.16, 0.2, -1).normalize();        // risen

export const NOISE = `float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
float fb3(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.07+vec2(5.3,1.1); a*=0.5; } return s; }`;

// d: view direction. Night: indigo, deepest overhead. uDawn: a rose band low in the east under violet, gold at the
// very horizon where the sun will come up. uDay: blue overhead, warm haze low, the sun.
export const SKY = `uniform vec3 uMoon,uSun,uMistCol; uniform float uDawn,uDay,uMist;
vec3 skyCol(vec3 d){
  float h=d.y; vec2 az=normalize(d.xz+vec2(1e-5,0.0)); vec2 sz=normalize(uSun.xz);
  float ga=max(dot(az,sz),0.0), gb=clamp(dot(az,sz)*0.5+0.5,0.0,1.0);
  vec3 col=mix(vec3(0.04,0.048,0.115),vec3(0.005,0.009,0.032),smoothstep(-0.02,0.55,h));
  col+=vec3(0.025,0.028,0.065)*(1.0-smoothstep(0.0,0.22,abs(h)));
  float low=1.0-smoothstep(-0.06,0.3,h), wide=1.0-smoothstep(-0.02,0.7,h);
  col+=uDawn*(vec3(0.6,0.19,0.2)*pow(ga,3.5)*low+vec3(0.12,0.05,0.17)*pow(gb,2.5)*wide*0.85);
  col+=uDawn*uDawn*vec3(1.0,0.5,0.18)*pow(ga,16.0)*(1.0-smoothstep(-0.05,0.09,h))*0.9;
  float lowSun=1.0-smoothstep(-0.04,0.19,uSun.y);
  vec3 day=mix(mix(vec3(0.8,0.66,0.5),vec3(0.95,0.46,0.2),lowSun),mix(vec3(0.15,0.33,0.72),vec3(0.1,0.14,0.36),lowSun*0.8),smoothstep(-0.02,0.3+lowSun*0.1,h));
  float s=max(dot(d,uSun),0.0);
  day+=vec3(1.0,0.45,0.25)*pow(gb,4.0)*(1.0-smoothstep(-0.05,0.5,h))*0.3*lowSun;
  day+=vec3(1.0,0.6,0.3)*pow(ga,3.0)*(1.0-smoothstep(-0.05,0.35,h))*0.4+vec3(1.0,0.72,0.42)*pow(s,28.0)*0.35+vec3(1.0,0.9,0.7)*pow(s,2400.0)*4.0;
  col=mix(col,day,uDay);
  float m=max(dot(d,uMoon),0.0); col+=(1.0-uDay)*(vec3(0.3,0.38,0.6)*pow(m,60.0)*0.5+vec3(0.08,0.11,0.2)*pow(m,5.0)*0.35);
  return col; }`;

// the uniforms everything in the sky shares
export function skyUniforms() {
  return { uMoon: { value: MOON13.clone() }, uSun: { value: SUN0.clone() }, uDawn: { value: 0 }, uDay: { value: 0 }, uT: { value: 0 }, uCam: { value: new V3() }, uFade: { value: 1 }, uMist: { value: 0 }, uMistCol: { value: new THREE.Color(0.1, 0.11, 0.16) } };
}

function sunTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.09, 'rgba(255,236,190,1)'); gr.addColorStop(0.13, 'rgba(255,190,110,0.55)');
  gr.addColorStop(0.35, 'rgba(255,140,60,0.16)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildSky(U) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; ${SKY}
      void main(){ vec3 d=normalize(vD); vec3 col=mix(skyCol(d),uMistCol,uMist); gl_FragColor=vec4(col,1.0); }`,
  });
  const sky = new THREE.Group();
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat));
  // stars: they fade first in the east, then everywhere when the sun is up
  const N = 2400, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rr = rng(1313);
  for (let i = 0; i < N; i++) {
    const u = rr() * 2 - 1, a = rr() * 6.283, y = Math.abs(u) * 0.98 + 0.02, s = Math.sqrt(1 - y * y), b = Math.pow(rr(), 3.0) * 1.6 + 0.14;
    pos.set([Math.cos(a) * s * 470, y * 470, Math.sin(a) * s * 470], i * 3); col.set([b * (0.85 + rr() * 0.2), b * 0.95, b * (0.95 + rr() * 0.3)], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `attribute vec3 color; varying vec3 vC; varying float vE; uniform vec3 uSun; void main(){ vC=color; vec3 d=normalize(position); vE=max(dot(normalize(d.xz+vec2(1e-5,0.0)),normalize(uSun.xz)),0.0)*(1.0-smoothstep(0.0,0.6,d.y)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=2.2; }`,
    fragmentShader: `uniform float uDawn,uDay,uFade,uMist; varying vec3 vC; varying float vE; void main(){ vec2 d=gl_PointCoord-0.5; float a=1.0-smoothstep(0.15,0.5,length(d)); float f=(1.0-uDay)*(1.0-uDawn*(0.25+0.75*vE))*uFade*(1.0-uMist); gl_FragColor=vec4(vC*f,a*f); }`,
  });
  const stars = new THREE.Points(sg, starMat); sky.add(stars);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, color: new THREE.Color(2.2, 2.15, 2.05), transparent: true }));
  moon.scale.setScalar(70); moon.position.copy(MOON13).multiplyScalar(440); sky.add(moon);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture(), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true, color: new THREE.Color(1.5, 0.9, 0.5) }));
  sun.scale.setScalar(80); sun.position.copy(SUN0).multiplyScalar(430); sun.material.opacity = 0; sky.add(sun);
  sky.traverse((o) => { o.frustumCulled = false; o.renderOrder = -10; });
  return { sky, mat, stars, moon, sun };
}

// The sea of cloud: seen only from above (you climb out through it). Two decks: billows on top with holes in them, and
// a darker deck under, so the surface has depth. Lit by the moon and later the sun; far out it becomes the horizon.
export function cloudSea(U, y, size = 3000) {
  const grp = new THREE.Group(); grp.add(cloudDeck(U, y - 7, false, 0, size)); grp.add(cloudDeck(U, y, true, 0.3, size)); return grp;
}
export function cloudDeck(U, yy, top, holes = 0.3, size = 3000) {
  {
    const g = new THREE.PlaneGeometry(size, size, 1, 1); g.rotateX(-Math.PI / 2);
    const u = Object.assign({}, U, { uY: { value: yy }, uK: { value: 1 } });
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, fog: false, uniforms: u,
      vertexShader: 'varying vec3 vW; varying vec2 vL; void main(){ vL=position.xz; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uY,uK,uFade; uniform vec3 uCam; varying vec3 vW; varying vec2 vL; ${NOISE} ${SKY}
        float H(vec2 p){ return fb3(p)*0.62+fb3(p*3.3+vec2(7.1,2.9))*0.38; }
        void main(){
          vec2 p=vL*${top ? '0.024' : '0.018'}+vec2(uT*0.005,uT*0.0016)+${top ? `vec2(${(yy * 0.37).toFixed(2)})` : 'vec2(31.0,17.0)'};
          float f1=fb3(p), c=f1*0.62+fb3(p*3.3+vec2(7.1,2.9))*0.38, e=0.035, cx=fb3(p+vec2(e,0.0)), cz=fb3(p+vec2(0.0,e));
          vec3 N=normalize(vec3((f1-cx)*8.0,1.0,(f1-cz)*8.0));
          vec3 L=normalize(mix(uMoon,uSun+vec3(0.0,0.14,0.0),uDay));
          float lit=clamp(dot(N,L)*0.75+0.25,0.0,1.0), ao=smoothstep(0.28,0.72,c);
          vec3 V=vW-uCam; float dist=length(V.xz); vec3 dir=normalize(vec3(V.x,0.0,V.z)+vec3(1e-4,0.0,0.0));
          float ea=max(dot(dir.xz,normalize(uSun.xz)),0.0);
          vec3 night=mix(vec3(0.018,0.022,0.05),vec3(0.36,0.4,0.56),lit*(0.25+0.75*ao));
          night+=uDawn*(vec3(0.3,0.11,0.15)*pow(ea,2.0)*lit*ao+vec3(0.04,0.015,0.04));
          vec3 day=mix(vec3(0.42,0.47,0.6),vec3(1.05,0.98,0.9),lit*(0.35+0.65*ao))+vec3(0.35,0.18,0.05)*pow(ea,3.0)*lit;
          float ls=1.0-smoothstep(-0.04,0.19,uSun.y); day=mix(day,day*vec3(1.12,0.72,0.6)+vec3(0.12,0.03,0.0)*pow(ea,2.0),ls*0.75);
          vec3 col=mix(night,day,uDay)*${top ? '1.0' : '0.62'};
          vec3 hz=skyCol(normalize(vec3(dir.x,0.012,dir.z)));
          col=mix(col,hz,smoothstep(80.0,800.0,dist));
          float a=smoothstep(0.5,5.0,uCam.y-vW.y)*uK*uFade;
          ${top ? `a*=mix(smoothstep(${holes.toFixed(2)},${(holes + 0.16).toFixed(2)},c),1.0,smoothstep(150.0,420.0,dist));` : ''}
          gl_FragColor=vec4(col,a); }`,
    }));
    m.position.y = yy; m.renderOrder = top ? 2 : 1; m.frustumCulled = false;
    return m;
  }
}

// Mountains standing out of the cloud on every side: a far range all round, and nearer peaks, all dark against the
// sky, their eastern faces catching the dawn.
export function farPeaks(U, cloudY) {
  const rr = rng(77), geos = [];
  const peak = (x, z, h, r, rough = 1) => { // a sphere pulled up into a crag: narrow and broken at the top, buttressed below
    const H = h + 50, g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, s0 = rr() * 50, lean = (rr() - 0.5) * 0.5;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i), u = Math.max(0, (vy + 0.35) / 1.35);
      const n = fbm(vx * 3.4 + s0, vz * 3.4 + vy * 3.2, 4) - 0.5, ridge = Math.abs(fbm(vx * 7 + s0, vz * 7 - vy * 4, 3) - 0.5);
      const w = Math.pow(1 - u, 1.15) * (1 + n * 1.7 * rough) * (0.55 + ridge * 2.0);
      p.setXYZ(i, vx * r * w + lean * u * r * 0.5, u * H * (1 + n * 0.6 * rough), vz * r * w);
    }
    g.translate(x, cloudY - 50, z); geos.push(g.toNonIndexed()); g.dispose();
  };
  for (let i = 0; i < 16; i++) {
    const a = rr() * 6.283, d = 230 + rr() * 330, x = Math.sin(a) * d, z = Math.cos(a) * d - 80;
    const h = 14 + rr() * 46, r = h * (1.3 + rr() * 1.1) + 25;
    peak(x, z, h, r, 0.9 + rr() * 0.5);
    for (let k = 0; k < 2; k++) if (rr() < 0.7) peak(x + (rr() - 0.5) * r * 2.2, z + (rr() - 0.5) * r * 2.2, h * (0.3 + rr() * 0.4), r * (0.5 + rr() * 0.3));
  }
  // the range on the horizon, all the way round
  {
    const R = 720, N = 160, pos = [];
    const Hh = (a) => 6 + 70 * Math.pow(fbm(a * 2.4 + 3, 1.7, 4), 1.6) * (0.55 + 0.45 * Math.cos(a * 2 + 1)) + 18 * Math.max(0, fbm(a * 9, 4.4, 3) - 0.45);
    const Pp = (a, y) => [Math.sin(a) * R, y, Math.cos(a) * R - 80];
    for (let i = 0; i < N; i++) { const u = (i / N) * 6.2832, v = ((i + 1) / N) * 6.2832; pos.push(...Pp(u, cloudY - 40), ...Pp(v, cloudY - 40), ...Pp(v, cloudY + Hh(v)), ...Pp(u, cloudY - 40), ...Pp(v, cloudY + Hh(v)), ...Pp(u, cloudY + Hh(u))); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geos.push(g);
  }
  const merged = mergeAll(geos); merged.computeVertexNormals();
  const m = new THREE.Mesh(merged, new THREE.ShaderMaterial({
    fog: false, side: THREE.DoubleSide, uniforms: U,
    vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 uCam; varying vec3 vW; varying vec3 vN; ${SKY}
      void main(){
        vec3 N=normalize(vN); vec3 V=vW-uCam; if(dot(N,V)>0.0) N=-N;
        vec3 L=normalize(mix(uMoon,uSun+vec3(0.0,0.1,0.0),uDay));
        float lit=max(dot(N,L),0.0); vec3 sf=normalize(vec3(uSun.x,0.3,uSun.z)); float rim=max(dot(N,sf),0.0);
        float up=smoothstep(${(cloudY - 5).toFixed(1)},${(cloudY + 70).toFixed(1)},vW.y);
        vec3 night=vec3(0.012,0.015,0.035)+vec3(0.055,0.065,0.12)*lit*(0.4+up*0.6);
        night+=uDawn*vec3(0.36,0.12,0.11)*pow(rim,3.0)*up;
        vec3 day=vec3(0.05,0.045,0.05)+vec3(0.9,0.66,0.44)*lit*0.32+vec3(0.04,0.06,0.11)*max(N.y,0.0);
        vec3 col=mix(night,day,uDay);
        float dist=length(V.xz); vec3 dir=normalize(vec3(V.x,0.0,V.z)+vec3(1e-4,0.0,0.0));
        // Let the distant range fade into the sky at its actual elevation.
        float farHaze=smoothstep(500.0,710.0,dist);
        float haze=mix(smoothstep(200.0,850.0,dist)*mix(0.42,0.16,uDay),0.89,farHaze);
        col=mix(col,skyCol(normalize(mix(vec3(dir.x,0.03,dir.z),normalize(V),farHaze))),haze);
        col=mix(col,uMistCol,uMist);
        gl_FragColor=vec4(col,1.0); }`,
  }));
  m.frustumCulled = false;
  return m;
}

function mergeAll(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return out;
}
