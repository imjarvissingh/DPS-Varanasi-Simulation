// Surface textures drawn in code, so nothing is downloaded or licensed from
// anyone. They are near-white detail maps: each surface keeps its own colour
// and the texture only adds grain, joints and wear.
import * as THREE from 'three';

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const between = (a, b) => a + rand() * (b - a);
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

function canvas(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  return cv;
}
function texture(cv, repeat = true) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// draws something and its copies over the edges, so the texture tiles
function wrapped(c, s, x, y, paint) {
  for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) paint(c, x + dx, y + dy);
}
function speckle(c, s, count, lo, hi, a, r = 1.5) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = grey(between(lo, hi), a);
    c.fillRect(rand() * s, rand() * s, between(0.6, r), between(0.6, r));
  }
}
function blotches(c, s, count, v, a, r) {
  for (let i = 0; i < count; i++) {
    const x = rand() * s, y = rand() * s, rr = between(r * 0.4, r);
    wrapped(c, s, x, y, (cc, px, py) => {
      const g = cc.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, grey(v, a));
      g.addColorStop(1, grey(v, 0));
      cc.fillStyle = g;
      cc.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    });
  }
}
const base = (c, s, v) => { c.fillStyle = grey(v); c.fillRect(0, 0, s, s); };

// name: [metres covered by one copy, how to draw it]
const SURFACES = {
  plaster: [2.4, (c, s) => { base(c, s, 250); blotches(c, s, 40, 225, 0.18, s / 5); speckle(c, s, s * 14, 215, 255, 0.5); }],
  tile: [1.2, (c, s) => {
    base(c, s, 247);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { c.fillStyle = grey(between(238, 252)); c.fillRect((i * s) / 2, (j * s) / 2, s / 2, s / 2); }
    blotches(c, s, 60, 205, 0.16, s / 9);
    speckle(c, s, s * 8, 190, 255, 0.45);
    c.fillStyle = grey(170);
    for (let i = 0; i < 2; i++) { c.fillRect((i * s) / 2, 0, Math.max(1, s / 300), s); c.fillRect(0, (i * s) / 2, s, Math.max(1, s / 300)); }
  }],
  wood: [1.1, (c, s) => {
    base(c, s, 238);
    for (let i = 0; i < 130; i++) {
      const y = rand() * s, h = between(0.6, 2.6), v = between(170, 252);
      c.strokeStyle = grey(v, 0.55); c.lineWidth = h; c.beginPath();
      const amp = between(1, 5), ph = rand() * 6.28;
      for (let x = 0; x <= s; x += s / 32) c.lineTo(x, y + Math.sin((x / s) * 6.28 * 2 + ph) * amp);
      c.stroke();
    }
    speckle(c, s, s * 4, 150, 230, 0.35);
  }],
  paving: [2, (c, s) => {
    base(c, s, 175);
    const h = s / 8, w = s / 4;
    for (let row = 0; row < 8; row++) for (let i = -1; i < 4; i++) {
      c.fillStyle = grey(between(214, 252));
      c.fillRect(i * w + (row % 2) * (w / 2) + 1.5, row * h + 1.5, w - 3, h - 3);
    }
    speckle(c, s, s * 18, 150, 255, 0.4);
    blotches(c, s, 12, 150, 0.18, s / 5);
  }],
  concrete: [3, (c, s) => { base(c, s, 240); blotches(c, s, 50, 180, 0.2, s / 5); speckle(c, s, s * 24, 150, 255, 0.55, 2); }],
  asphalt: [4, (c, s) => { base(c, s, 226); speckle(c, s, s * 40, 120, 255, 0.75, 2.2); blotches(c, s, 14, 170, 0.25, s / 4); }],
  soil: [3, (c, s) => { base(c, s, 232); blotches(c, s, 90, 160, 0.3, s / 8); speckle(c, s, s * 24, 130, 255, 0.6, 3); }],
  grass: [3.2, (c, s) => {
    base(c, s, 214);
    blotches(c, s, 30, 160, 0.3, s / 5);
    blotches(c, s, 24, 255, 0.25, s / 6);
    c.lineWidth = Math.max(1, s / 420);
    for (let i = 0; i < s * 12; i++) {
      const x = rand() * s, y = rand() * s, l = between(3, 9) * (s / 512);
      c.strokeStyle = grey(between(150, 255), 0.75);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + between(-2, 2), y - l); c.stroke();
    }
  }],
  court: [2, (c, s) => { base(c, s, 242); speckle(c, s, s * 30, 190, 255, 0.6); blotches(c, s, 12, 190, 0.18, s / 4); }],
  fabric: [0.7, (c, s) => {
    base(c, s, 235);
    for (let i = 0; i < s; i += 3) { c.fillStyle = grey(between(195, 250), 0.5); c.fillRect(i, 0, 1.4, s); c.fillRect(0, i, s, 1); }
    speckle(c, s, s * 6, 170, 255, 0.5);
  }],
  bark: [0.8, (c, s) => {
    base(c, s, 215);
    for (let i = 0; i < 160; i++) { c.fillStyle = grey(between(120, 250), 0.6); c.fillRect(rand() * s, rand() * s, between(2, 6), between(12, 60)); }
  }],
};

export function surfaceMap(name, mobile) {
  const [metres, draw] = SURFACES[name];
  seed = 7 + name.length * 131;
  const t = texture(canvas(mobile ? 256 : 512, draw));
  t.userData.metres = metres;
  return t;
}

// a normal map worked out from a drawing, taking darker as lower, so that
// joints and grain catch the light
export function reliefMap(map, depth) {
  const src = map.image, s = src.width;
  const data = src.getContext('2d').getImageData(0, 0, s, s).data;
  const height = (x, y) => data[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  const cv = canvas(s, (c) => {
    const out = c.createImageData(s, s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = (height(x + 1, y) - height(x - 1, y)) * depth, dy = (height(x, y - 1) - height(x, y + 1)) * depth;
      const len = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
      out.data[i] = 128 - (dx / len) * 127; out.data[i + 1] = 128 - (dy / len) * 127; out.data[i + 2] = 128 + 127 / len; out.data[i + 3] = 255;
    }
    c.putImageData(out, 0, 0);
  });
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// a spray of leaves with see-through gaps, for trees and plants
export function leafMap(mobile) {
  seed = 99;
  return texture(canvas(mobile ? 256 : 512, (c, s) => {
    const k = s / 256;
    for (let i = 0; i < 420; i++) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * s * 0.42;
      const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
      c.save(); c.translate(x, y); c.rotate(rand() * 6.28);
      const v = between(150, 255);
      c.fillStyle = grey(v);
      c.beginPath(); c.ellipse(0, 0, between(7, 12) * k, between(3, 5.5) * k, 0, 0, 6.28); c.fill();
      c.strokeStyle = grey(v - 45); c.lineWidth = k; c.beginPath(); c.moveTo(-8 * k, 0); c.lineTo(8 * k, 0); c.stroke();
      c.restore();
    }
  }), false);
}
// one palm frond, lying along the u axis
export function frondMap() {
  return texture(canvas(256, (c, s) => {
    c.strokeStyle = grey(200); c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, s / 2); c.lineTo(s, s / 2); c.stroke();
    for (let x = 8; x < s - 8; x += 9) for (const side of [-1, 1]) {
      const len = (s / 2 - 8) * Math.sin((x / s) * 2.6 + 0.35);
      c.strokeStyle = grey(170 + ((x * 7) % 80)); c.lineWidth = 6;
      c.beginPath(); c.moveTo(x, s / 2); c.quadraticCurveTo(x + 14, s / 2 + side * len * 0.55, x + 30, s / 2 + side * len); c.stroke();
    }
  }), false);
}

// soft dark patch under furniture, and the shading where two surfaces meet
export function contactMap() {
  return texture(canvas(128, (c, s) => {
    c.shadowColor = 'rgba(255,255,255,1)';
    c.shadowBlur = s * 0.16;
    c.shadowOffsetX = s * 2;
    c.fillStyle = '#fff';
    c.fillRect(-s * 2 + s * 0.2, s * 0.2, s * 0.6, s * 0.6);
  }), false);
}
export function edgeMap() {
  return texture(canvas(64, (c, s) => {
    const g = c.createLinearGradient(0, s, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  }), false);
}

// a desktop as seen on a lab monitor
export function screenMap() {
  return texture(canvas(256, (c, s) => {
    const g = c.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#1d4f86'); g.addColorStop(1, '#4f9bc9');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.fillStyle = '#e9eef2'; c.fillRect(40, 50, 150, 120);
    c.fillStyle = '#2b6cb0'; c.fillRect(40, 50, 150, 18);
    c.fillStyle = '#9aa8b5';
    for (let y = 82; y < 160; y += 14) c.fillRect(52, y, between(60, 126), 6);
    c.fillStyle = '#10233a'; c.fillRect(0, s - 24, s, 24);
    for (let i = 0; i < 6; i++) { c.fillStyle = `hsl(${i * 57},60%,62%)`; c.fillRect(60 + i * 24, s - 20, 16, 16); }
  }), false);
}

// hazy north Indian winter sky, with soft cloud, wrapped all the way round
export function skyMap(mobile) {
  seed = 4242;
  const cv = document.createElement('canvas');
  const w = (cv.width = mobile ? 1024 : 2048), h = (cv.height = w / 2);
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#5f8fc9');
  g.addColorStop(0.28, '#8db5da');
  g.addColorStop(0.44, '#cadbe6');
  g.addColorStop(0.5, '#dfe4e2');
  g.addColorStop(0.53, '#a9a294');
  g.addColorStop(1, '#6f675a');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let n = 0; n < 34; n++) {
    const cx = rand() * w, cy = between(h * 0.1, h * 0.4), spread = between(40, 160) * (w / 2048);
    for (let i = 0; i < 26; i++) {
      const x = cx + between(-spread, spread) * 1.6, y = cy + between(-spread, spread) * 0.18, r = between(14, 60) * (w / 2048);
      for (const dx of [-w, 0, w]) {
        const rg = c.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        rg.addColorStop(0, 'rgba(255,255,255,0.20)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = rg; c.fillRect(x + dx - r, y - r, r * 2, r * 2);
      }
    }
  }
  const t = texture(cv, false);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
