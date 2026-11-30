// The sky over Amaravati: night that turns toward dawn as you climb (uDawn), and the sunrise when the last king falls
// (uDay). The same colour function lights the sky dome, the rafts of cloud below and the far towers of cloud, so they
// always agree. uMist: how far inside the cloud the eye is (everything far is lost in it).
// Under it all is the land you crossed, drawn into the lower half of the dome (LAND): there is no mesh down there.
import * as THREE from 'three';
import { rng } from '../util.js';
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

// The land far below, as a ray from the eye meets a level plane at uLandY. The fort stands on the last ridge of
// the Ghats, so the Ghats are right under the city: a dark wall running north and south. West of them (+z, behind
// you) the coast and the sea, with the moon's road on it; east, the plateau and its rivers running into the dawn.
// The fires lit on the way here burn on it, three to each place (FIRES_BELOW, in the order the places were won).
// It is drawn small, so a few hundred metres of fall read as a few thousand. uSpin and uPiv: the world turns under
// the last duel, and the land turns with it.
export const FIRES_BELOW = [[250, 640], [205, 545], [130, 360], [-110, 150], [-440, 100], [-240, -120], [690, -330], [-900, -540], [-850, -600], [-560, -780], [330, 495], [430, -40]];
export const LAND = `uniform float uLandY,uSpin,uT; uniform vec2 uPiv; uniform vec3 uCam; uniform vec2 uFires[${FIRES_BELOW.length}];
float seaLine(float x){ return 680.0+260.0*(fb3(vec2(x*0.0011,3.1))-0.5)*2.0+60.0*(vn(vec2(x*0.011,8.0))-0.5); }
float elev(vec2 p){ // 0 the sea and the shore, about 1 the crest of the Ghats; the plateau sits between
  float gz=(p.y-130.0)/210.0, g=exp(-gz*gz), up=1.0-smoothstep(-20.0,340.0,p.y);   // (a square, not pow: pow of a negative number is undefined)
  return g*(0.45+0.75*fb3(p*0.006+vec2(2.0,5.0)))+up*(0.3+0.22*fb3(p*0.0034)+0.1*fb3(p*0.021+vec2(9.0,1.0))); }
vec3 landCol(vec3 d){
  float t=(uCam.y-uLandY)/max(-d.y,1e-4); vec2 q=uCam.xz+d.xz*t-uPiv; float cs=cos(uSpin),sn=sin(uSpin);
  vec2 p=uPiv+vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);
  float fine=exp(-t/2600.0);                                   // small things are lost with distance before they can shimmer
  float e=elev(p), ex=elev(p+vec2(14.0,0.0)), ez=elev(p+vec2(0.0,14.0));
  vec3 N=normalize(vec3((e-ex)*26.0,1.0,(e-ez)*26.0));
  vec3 L=normalize(mix(uMoon,uSun+vec3(0.0,0.16,0.0),uDay)); float lit=clamp(dot(N,L)*0.9+0.3,0.0,1.0);
  float sea=smoothstep(-8.0,8.0,p.y-seaLine(p.x));
  float fz=(p.y-180.0)/230.0, forest=exp(-fz*fz)*(0.6+0.4*fb3(p*0.012));
  float region=fb3(p*0.0021+vec2(4.0,7.0));                    // dry country and green, a day's walk across
  vec2 fc=floor(p/19.0+vec2(vn(p*0.02)*1.6,vn(p*0.02+9.0)*1.6)); float plot=h21(fc), kind=h21(fc+17.0), fields=mix(0.5,plot*0.75+vn(p*0.2+3.0)*0.25,fine);
  // rivers: six across the plateau toward the east, two short ones down to the sea
  float riv=0.0;
  for(int i=0;i<6;i++){ float fi=float(i); float cx=-1150.0+fi*420.0+210.0*(fb3(vec2(p.y*0.0013,fi*7.3))-0.5)*2.0+24.0*sin(p.y*0.021+fi*2.0);
    float w=(3.2+7.5*(1.0-smoothstep(-3400.0,-100.0,p.y)))*(0.6+0.4*fract(fi*0.618)); riv=max(riv,(1.0-smoothstep(w,w+3.0,abs(p.x-cx)))*(1.0-smoothstep(-10.0,70.0,p.y))); }
  for(int i=0;i<2;i++){ float fi=float(i); float cx=-300.0+fi*520.0+60.0*sin(p.y*0.012+fi*3.0);
    riv=max(riv,(1.0-smoothstep(2.6,5.0,abs(p.x-cx)))*smoothstep(220.0,300.0,p.y)); }
  float water=max(sea,riv*(1.0-sea));
  // night: the land is nearly dark, and what shows is its water and its fires. As the east lightens (uDawn) it
  // comes up grey, then by day in its colours: green on the Ghats, tawny and green on the plateau.
  float tone=(0.45+0.95*lit)*(0.5+1.0*fields)*(0.65+0.7*region);
  vec3 nightL=mix(vec3(0.024,0.044,0.064),vec3(0.055,0.078,0.094),e)*tone; nightL=mix(nightL,vec3(0.016,0.038,0.036)*(0.3+1.6*lit*lit),forest*0.9);
  vec3 greyL=mix(mix(vec3(0.04,0.06,0.056),vec3(0.092,0.082,0.066),kind*fine),vec3(0.14,0.13,0.12),e*0.6)*tone; greyL=mix(greyL,vec3(0.03,0.062,0.046)*(0.3+1.6*lit*lit),forest*0.9);
  vec3 dayL=mix(vec3(0.2,0.3,0.1),vec3(0.55,0.43,0.2),clamp(region*0.6+kind*0.5*fine,0.0,1.0))*(0.6+0.5*fields)*(0.45+0.8*lit); dayL=mix(dayL,vec3(0.08,0.2,0.07)*(0.5+0.8*lit),forest);
  dayL=mix(dayL,vec3(0.62,0.56,0.4)*(0.5+0.6*lit),(1.0-smoothstep(0.0,30.0,abs(p.y-seaLine(p.x)+18.0)))*0.8);   // the strand
  vec3 col=mix(mix(nightL,greyL,smoothstep(0.15,0.85,uDawn)),dayL,uDay);
  col+=uDawn*(1.0-uDay)*vec3(0.14,0.055,0.06)*clamp(dot(N,normalize(vec3(uSun.x,0.25,uSun.z))),0.0,1.0)*(0.4+e);
  // water: it holds the sky, and the moon (then the sun) lies on it as a road of light
  vec2 wv=vec2(vn(p*0.16+vec2(uT*0.05,0.0)),vn(p*0.16+vec2(7.0,uT*0.04)))-0.5; vec3 Nw=normalize(vec3(wv.x*0.34*fine,1.0,wv.y*0.34*fine));
  vec3 R=reflect(d,Nw); float gm=max(dot(R,uMoon),0.0), gs=max(dot(R,normalize(uSun+vec3(0.0,0.2,0.0))),0.0);
  vec3 wn=vec3(0.02,0.036,0.08)+vec3(0.6,0.68,0.9)*(pow(gm,90.0)*1.5+pow(gm,9.0)*0.3)*(1.0-uDay);
  vec3 wd=vec3(0.07,0.2,0.34)+vec3(1.0,0.8,0.5)*(pow(gs,60.0)*1.2+pow(gs,6.0)*0.25);
  vec3 wc=mix(wn,wd,uDay)+uDawn*(1.0-uDay)*vec3(0.2,0.08,0.1)*pow(gs,4.0);
  vec3 rc=wc*1.6+(vec3(0.24,0.3,0.44)+uDawn*vec3(0.22,0.1,0.06))*(1.0-uDay);                          // a river is brighter than the sea: it is the sky lying in the dark
  col=mix(col,mix(wc,rc,riv*(1.0-sea)),water);
  // the fires you lit: three to a place, each a point with warm ground round it. By day they are smoke-pale.
  vec3 fire=vec3(0.0);
  for(int i=0;i<${FIRES_BELOW.length};i++){ vec2 f=uFires[i]; float fl=0.78+0.22*sin(uT*5.3+float(i)*2.4)*sin(uT*3.1+float(i));
    for(int k=0;k<3;k++){ vec2 o=k==0?vec2(0.0):(k==1?vec2(13.0,7.0):vec2(-6.0,15.0)); vec2 dd=p-f-o; float r2=dot(dd,dd);
      fire+=vec3(1.0,0.5,0.15)*(exp(-r2/9.0)*4.0+exp(-r2/260.0)*0.3)*fl; } }
  col+=fire*(1.0-uDay*0.85);
  // the depth of air between: thin and blue looking down, and toward the horizon the land goes the colour of the sky's edge
  vec3 hz=skyCol(normalize(vec3(d.x,0.012,d.z))), air=mix(vec3(0.03,0.042,0.085)*(1.0+uDawn*1.3),vec3(0.42,0.52,0.7),uDay);
  col=mix(col,air,0.1); float far=1.0-exp(-t/6500.0);
  return mix(col,hz,far*far*(3.0-2.0*far)); }`;

// the uniforms everything in the sky shares
export function skyUniforms() {
  return { uMoon: { value: MOON13.clone() }, uSun: { value: SUN0.clone() }, uDawn: { value: 0 }, uDay: { value: 0 }, uT: { value: 0 }, uCam: { value: new V3() }, uFade: { value: 1 }, uMist: { value: 0 }, uMistCol: { value: new THREE.Color(0.1, 0.11, 0.16) },
    uLandY: { value: -600 }, uSpin: { value: 0 }, uPiv: { value: new THREE.Vector2() }, uFires: { value: FIRES_BELOW.map(([x, z]) => new THREE.Vector2(x, z)) } };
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
    vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.0)).xyww; }', // at the far plane
    fragmentShader: `varying vec3 vD; ${NOISE} ${SKY} ${LAND}
      void main(){ vec3 d=normalize(vD); vec3 col=skyCol(d);
        if(d.y<0.0) col=mix(col,landCol(d),smoothstep(0.0,0.012,-d.y));
        gl_FragColor=vec4(mix(col,uMistCol,uMist),1.0); }`,
  });
  const sky = new THREE.Group(), dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  sky.add(dome);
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
  // The land in the dome costs something, so the dome is drawn after everything solid, only where nothing covers it.
  // (A group's order outranks its children's: the group stays at 0, and the stars, moon and sun keep theirs.)
  sky.renderOrder = 0; dome.renderOrder = 10;
  return { sky, mat, stars, moon, sun };
}

// The cloud below: seen only from above (you climb out through it). One layer of billows, broken, so the land shows
// through the gaps. o.sdf (a texture of distance from the way, o.box its extent in x and z): the banks the city
// stands on always have cloud at their foot, and over the fort, where you came up, the layer is whole, dark, and
// lit from inside now and then by the storm you left. A second, thinner raft drifts far under it.
export function cloudSea(U, y, o = {}) {
  const grp = new THREE.Group(); grp.add(cloudDeck(U, y - 150, true, 0.56, 3000, { far: [500, 860], dim: 0.7 })); grp.add(cloudDeck(U, y, true, 0.5, 3000, Object.assign({ far: [330, 760] }, o))); return grp;
}
export function cloudDeck(U, yy, top, holes = 0.3, size = 3000, o = {}) {
  {
    const g = new THREE.PlaneGeometry(size, size, 1, 1); g.rotateX(-Math.PI / 2);
    const far = o.far || [150, 420], bx = o.box || [0, 0, 1, 1];
    const u = Object.assign({}, U, { uY: { value: yy }, uK: { value: 1 }, uSdf: { value: o.sdf || null }, uBox: { value: new THREE.Vector4(bx[0], bx[1], bx[2], bx[3]) } });
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, fog: false, uniforms: u,
      vertexShader: 'varying vec3 vW; varying vec2 vL; void main(){ vL=position.xz; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uT,uY,uK,uFade; uniform vec3 uCam; uniform sampler2D uSdf; uniform vec4 uBox; varying vec3 vW; varying vec2 vL; ${NOISE} ${SKY}
        float H(vec2 p){ return fb3(p)*0.62+fb3(p*3.3+vec2(7.1,2.9))*0.38; }
        void main(){
          vec2 p=vL*${top ? (o.sdf ? '0.015' : '0.024') : '0.018'}+vec2(uT*0.005,uT*0.0016)+${top ? `vec2(${(yy * 0.37).toFixed(2)})` : 'vec2(31.0,17.0)'};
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
          vec3 col=mix(night,day,uDay)*${top ? (o.dim || 1).toFixed(2) : '0.62'};
          float cover=smoothstep(${far[0].toFixed(1)},${far[1].toFixed(1)},dist);
          ${o.sdf ? `vec4 tx=texture2D(uSdf,(vL-uBox.xy)/(uBox.zw-uBox.xy)); float sd=tx.r*50.0, storm=1.0-smoothstep(50.0,84.0,length(vL-vec2(0.0,28.0)));
          cover=max(cover,max(max(1.0-smoothstep(7.0,12.0,sd),smoothstep(0.04,0.4,tx.g)),storm));
          float sk=1.0-smoothstep(36.0,92.0,length(vL-vec2(0.0,28.0))); col*=mix(1.0,0.5,sk*(1.0-uDay));
          float cell=floor(uT*7.0), on=step(0.955,h21(vec2(cell,1.0)))*(0.5+0.5*h21(vec2(floor(uT*31.0),5.0)));
          vec2 fp=vec2(0.0,28.0)+(vec2(h21(vec2(cell,2.0)),h21(vec2(cell,3.0)))-0.5)*110.0; vec2 fd=vL-fp;
          col+=vec3(0.5,0.6,0.95)*on*exp(-dot(fd,fd)/900.0)*(0.25+c)*sk*(1.0-uDay);` : ''}
          vec3 hz=skyCol(normalize(vec3(dir.x,0.012,dir.z)));
          col=mix(col,hz,smoothstep(80.0,800.0,dist));
          float a=smoothstep(0.5,5.0,uCam.y-vW.y)*uK*uFade;
          ${top ? `a*=mix(smoothstep(${holes.toFixed(2)},${(holes + 0.16).toFixed(2)},c),1.0,cover);` : ''}
          gl_FragColor=vec4(col,a); }`,
    }));
    m.position.y = yy; m.renderOrder = top ? 2 : 1; m.frustumCulled = false;
    return m;
  }
}

// Towers of cloud standing far off on every side, some from far below, and on a few of them the rest of the city:
// domes and spires too far away to reach. Lit like the sky: their eastern faces catch the dawn.
export function farTowers(U, y0) {
  const rr = rng(77), pos = [], nor = [], tint = [];
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const put = (g, x, y, z, sx, sy, sz, t) => { // a unit shape scaled and set down; t: 0 cloud, 1 marble, 2 gold
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(x + p.getX(i) * sx, y + p.getY(i) * sy, z + p.getZ(i) * sz);
      const ax = n.getX(i) / sx, ay = n.getY(i) / sy, az = n.getZ(i) / sz, l = Math.hypot(ax, ay, az) || 1; nor.push(ax / l, ay / l, az / l); tint.push(t);
    }
  };
  const cylG = new THREE.CylinderGeometry(1, 1, 1, 10).toNonIndexed(), coneG = new THREE.ConeGeometry(1, 1, 8).toNonIndexed(), domeG = new THREE.SphereGeometry(1, 10, 6, 0, 6.2832, 0, Math.PI / 2).toNonIndexed();
  const tower = (x, z, w, h, base) => { // a heap of cumulus: broad below, piled up and narrowing
    const n = 10 + Math.floor(rr() * 6);
    for (let i = 0; i < n; i++) {
      const u = i / n, a = rr() * 6.283, d = w * (1 - u * 0.8) * (0.15 + rr() * 0.75), s = w * (0.6 - 0.34 * u) * (0.7 + rr() * 0.6);
      put(ico, x + Math.sin(a) * d, base + h * u * (0.85 + rr() * 0.3), z + Math.cos(a) * d, s, s * (0.6 + rr() * 0.2), s, 0);
    }
  };
  const pavilion = (x, y, z, s) => { // a hall on a drum, a dome, a spire of gold
    put(cylG, x, y + s * 0.3, z, s * 1.5, s * 0.6, s * 1.5, 1);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; put(cylG, x + Math.sin(a) * s * 1.2, y + s * 1.1, z + Math.cos(a) * s * 1.2, s * 0.09, s, s * 0.09, 1); }
    put(cylG, x, y + s * 1.7, z, s * 1.45, s * 0.2, s * 1.45, 1); put(domeG, x, y + s * 1.8, z, s * 1.05, s * 1.0, s * 1.05, 1);
    put(coneG, x, y + s * 3.25, z, s * 0.16, s * 1.0, s * 0.16, 2);
  };
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + rr() * 0.3, d = 250 + rr() * 360, x = Math.sin(a) * d, z = Math.cos(a) * d - 80;
    const w = 46 + rr() * 60, h = 40 + rr() * 110, base = y0 - 30 - rr() * 150;
    tower(x, z, w, h, base);
    if (rr() < 0.5 && base + h > y0 + 14) { // the city goes on across the cloud
      const top = base + h * 1.02, s = 5 + rr() * 5;
      pavilion(x, top, z, s); if (rr() < 0.7) pavilion(x + s * 3.4, top - s * 0.5, z + (rr() - 0.5) * s * 3, s * 0.6); if (rr() < 0.6) pavilion(x - s * 3.2, top - s * 0.7, z + (rr() - 0.5) * s * 3, s * 0.55);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    fog: false, uniforms: U,
    vertexShader: 'attribute float tint; varying vec3 vW; varying vec3 vN; varying float vT; void main(){ vT=tint; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform vec3 uCam; varying vec3 vW; varying vec3 vN; varying float vT; ${SKY}
      void main(){
        vec3 N=normalize(vN); vec3 V=vW-uCam;
        vec3 L=normalize(mix(uMoon,uSun+vec3(0.0,0.1,0.0),uDay));
        float soft=clamp(dot(N,L)*0.6+0.4,0.0,1.0), hard=max(dot(N,L),0.0), under=0.6+0.4*smoothstep(-0.7,0.3,N.y);
        float rim=max(dot(N,normalize(vec3(uSun.x,0.3,uSun.z))),0.0), ls=1.0-smoothstep(-0.04,0.19,uSun.y);
        vec3 cn=mix(vec3(0.03,0.04,0.085),vec3(0.36,0.41,0.6),soft*under)+uDawn*vec3(0.42,0.15,0.16)*pow(rim,2.5);
        vec3 cd=mix(vec3(0.46,0.5,0.62),vec3(1.06,1.0,0.93),soft*under); cd=mix(cd,cd*vec3(1.1,0.74,0.62)+vec3(0.14,0.04,0.0)*rim,ls*0.7);
        vec3 mn=vec3(0.035,0.04,0.075)+vec3(0.4,0.44,0.6)*hard+uDawn*vec3(0.4,0.16,0.15)*pow(rim,2.0);
        vec3 md=vec3(0.3,0.3,0.36)+vec3(0.95,0.86,0.72)*hard;
        vec3 gn=vec3(0.07,0.045,0.015)+vec3(0.6,0.42,0.14)*hard+uDawn*vec3(0.7,0.36,0.1)*pow(rim,2.0);
        vec3 gd=vec3(0.3,0.2,0.06)+vec3(1.3,0.9,0.3)*hard;
        vec3 col=vT<0.5?mix(cn,cd,uDay):(vT<1.5?mix(mn,md,uDay):mix(gn,gd,uDay));
        float dist=length(V.xz); vec3 dir=normalize(vec3(V.x,0.0,V.z)+vec3(1e-4,0.0,0.0));
        col=mix(col,skyCol(normalize(vec3(dir.x,max(V.y/dist,0.0)*0.6+0.03,dir.z))),smoothstep(160.0,900.0,dist)*mix(0.62,0.4,uDay));
        col=mix(col,uMistCol,uMist);
        gl_FragColor=vec4(col,1.0); }`,
  }));
  m.frustumCulled = false;
  return m;
}
