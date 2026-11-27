// Procedural canvas textures: stone blocks (+normal map), ground grain, mandala, moon, glyphs.
import * as THREE from 'three';
import { rng, fbm } from './util.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function normalFromHeight(hc, strength = 2.2) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h), ctx = out.getContext('2d'), img = ctx.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function stoneTextures() {
  const S = 512, c = canvas(S, S), x = c.getContext('2d'), hc = canvas(S, S), hx = hc.getContext('2d');
  const r = rng(7);
  x.fillStyle = '#b9b2a8'; x.fillRect(0, 0, S, S);
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
  const rows = 8, rh = S / rows;
  for (let j = 0; j < rows; j++) {
    const cols = j % 2 ? 3 : 4; let off = (j % 2) * (S / 6) + r() * 30;
    for (let i = -1; i <= cols; i++) {
      const bw = S / cols, bx = off + i * bw, v = 150 + r() * 70;
      x.fillStyle = `rgb(${v + 8},${v + 2},${v - 8})`;
      x.fillRect(bx + 2, j * rh + 2, bw - 4, rh - 4);
      const hv = 140 + r() * 50;
      hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(bx + 3, j * rh + 3, bw - 6, rh - 6);
    }
    x.fillStyle = 'rgba(40,34,30,0.75)'; x.fillRect(0, j * rh - 1.5, S, 3);
    hx.fillStyle = '#303030'; hx.fillRect(0, j * rh - 2, S, 4);
  }
  // weathering speckle
  const img = x.getImageData(0, 0, S, S), himg = hx.getImageData(0, 0, S, S);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = (py * S + px) * 4;
    const n = fbm(px * 0.03, py * 0.03, 4) * 0.5 + fbm(px * 0.2, py * 0.2, 2) * 0.25 + r() * 0.12;
    const k = 0.62 + n * 0.6;
    img.data[i] *= k; img.data[i + 1] *= k; img.data[i + 2] *= k;
    himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = Math.max(0, Math.min(255, himg.data[i] + (n - 0.45) * 120));
  }
  x.putImageData(img, 0, 0); hx.putImageData(himg, 0, 0);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const nrm = new THREE.CanvasTexture(normalFromHeight(hc, 2.4)); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.anisotropy = 4;
  return { map, nrm };
}

export function grainTexture() {
  const S = 256, c = canvas(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), r = rng(11);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const i = (py * S + px) * 4, n = fbm(px * 0.06, py * 0.06, 4) * 0.7 + r() * 0.3, v = 150 + n * 105;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function strawTexture() {
  const w = 512, h = 256, c = canvas(w, h), ctx = c.getContext('2d'), r = rng(138);
  ctx.fillStyle = '#bdaa83';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 950; i++) {
    const x = r() * w, y = r() * (h + 70) - 65;
    const len = 12 + r() * 37, drift = (Math.sin(x * 0.043 + y * 0.037) * 0.16 + (r() - 0.5) * 0.2) * len;
    const bundle = 127 + r() * 112;
    for (let j = 0; j < 4; j++) {
      const px = x + (r() - 0.5) * 5, py = y + (r() - 0.5) * 19;
      const end = len * (0.35 + r()), width = 0.55 + r() * 1.75;
      const light = Math.round(bundle + (r() - 0.5) * 22);
      ctx.fillStyle = `rgba(${light},${Math.round(light * 0.94)},${Math.round(light * 0.79)},${0.32 + r() * 0.5})`;
      for (const offset of (px < 14 || px > w - 14 ? [-w, 0, w] : [0])) {
        const start = px + offset;
        ctx.beginPath();
        ctx.moveTo(start, py);
        ctx.quadraticCurveTo(start + drift * 0.4, py + end * 0.45, start + drift, py + end);
        ctx.quadraticCurveTo(start + drift * 0.4 + width, py + end * 0.4, start + width * 0.36, py);
        ctx.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = 2;
  map.anisotropy = 8;
  return map;
}

export function mandalaTexture(S = 1024) {
  const c = canvas(S, S), x = c.getContext('2d');
  x.translate(S / 2, S / 2);
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round';
  const R = S / 2 - 8;
  const ring = (r, w) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); };
  const petals = (n, r0, r1, w, rot = 0, fat = 0.55) => {
    x.lineWidth = w;
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2, da = (Math.PI / n) * fat * 2;
      x.beginPath();
      x.moveTo(Math.cos(a - da) * r0, Math.sin(a - da) * r0);
      x.quadraticCurveTo(Math.cos(a - da * 0.6) * (r0 + r1) * 0.56, Math.sin(a - da * 0.6) * (r0 + r1) * 0.56, Math.cos(a) * r1, Math.sin(a) * r1);
      x.quadraticCurveTo(Math.cos(a + da * 0.6) * (r0 + r1) * 0.56, Math.sin(a + da * 0.6) * (r0 + r1) * 0.56, Math.cos(a + da) * r0, Math.sin(a + da) * r0);
      x.stroke();
    }
  };
  ring(R, 6); ring(R * 0.955, 2);
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * R * 0.977, Math.sin(a) * R * 0.977, 3, 0, 7); x.fill(); }
  petals(24, R * 0.78, R * 0.94, 3);
  ring(R * 0.78, 4); ring(R * 0.74, 1.5);
  petals(16, R * 0.5, R * 0.73, 3, Math.PI / 16);
  petals(16, R * 0.5, R * 0.66, 1.5, 0, 0.4);
  ring(R * 0.5, 4);
  // interlocked squares (yantra)
  x.lineWidth = 3;
  for (const rot of [0, Math.PI / 4]) { x.save(); x.rotate(rot); const s = R * 0.345; x.strokeRect(-s, -s, s * 2, s * 2); x.restore(); }
  petals(8, R * 0.12, R * 0.33, 3, Math.PI / 8, 0.7);
  ring(R * 0.12, 4);
  x.beginPath(); x.arc(0, 0, R * 0.035, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function moonTexture() {
  const S = 256, c = canvas(S, S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.2, 'rgba(255,246,225,1)'); g.addColorStop(0.235, 'rgba(210,220,255,0.38)');
  g.addColorStop(0.5, 'rgba(140,165,255,0.1)'); g.addColorStop(1, 'rgba(120,150,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const r = rng(3);
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 14; i++) { // maria
    const a = r() * 6.28, d = r() * S * 0.14, rr = S * (0.02 + r() * 0.045);
    x.fillStyle = `rgba(190,190,205,${0.25 + r() * 0.3})`; x.beginPath(); x.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, rr, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function softDot() {
  const S = 64, c = canvas(S, S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}
