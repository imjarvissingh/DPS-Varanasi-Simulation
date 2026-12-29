// Builds the campus. Units are metres; x points east, z points south.
// The outline (gate, buildings, courtyard, field, courts) follows the satellite
// view. Room contents are illustrative.
import * as THREE from 'three';
import { createBuilder } from './builder.js';
import { addStudents } from './students.js';


export const BOUNDS = { x1: -54, x2: 128, z1: -143, z2: 75 };

const SERIF = '"Times New Roman", "Noto Serif", serif';

export function buildWorld(mobile = false) {
  const scene = new THREE.Scene();
  const colliders = []; // [x1, z1, x2, z2]
  const interiors = [[-5, -10, 5, 0, 4.2]]; // roofed spaces, starting with the passage
  const blocks = []; // building footprints, also drawn on the map
  const trees = []; // where leaves can fall from
  const paved = []; // ground where no grass grows
  const build = createBuilder(scene, mobile);
  const { bar, contact, crease, foliage } = build;

  const solid = (x1, z1, x2, z2) => colliders.push([x1, z1, x2, z2]);

  const C = {
    grass: 0x8a9a55, soil: 0xbba27a, paving: 0xc9c0ae, paving2: 0xaaa08c, road: 0x55565a,
    wall: 0xf2e9d3, wall2: 0xdccfae, trim: 0xb9a882, glass: 0x42525e, roof: 0xbdb6a6,
    drum: 0xefebdf, solar: 0x26374f, wood: 0xa57650, wood2: 0x79543a, green: 0x35603f,
    leaf: 0x5c8a3c, leaf2: 0x47702f, trunk: 0x8a735a, red: 0x9d3b32, yellow: 0xe6a817,
    white: 0xf4f3ee, dark: 0x34343a, metal: 0xa9b0b4, blue: 0x38628f, maroon: 0x74303c,
    water: 0x57b6cc, floor: 0xe6d9bf, court: 0xae5340, pink: 0xd5aec2,
    board: 0x2b4f3b, lining: 0xf1ede2, tile: 0xd9cfbb, curtain: 0x27573f, frame: 0xe6dcc0, beige: 0xc3a06d, brick: 0x9e6a53, brass: 0xc2a257, sage: 0xb4c8ab, ceiling: 0xeeece5, teal: 0x3b7864, carpet: 0x557a58, stage: 0x46536b, orange: 0xc98233, gold: 0xcfa640,
  };
  // which surface each colour is made of; anything else is painted
  const KINDS = new Map();
  for (const [kind, names] of Object.entries({
    plaster: ['wall', 'wall2', 'lining', 'drum', 'trim'], ceiling: ['ceiling'], tile: ['floor', 'tile'], wood: ['wood', 'wood2', 'beige'],
    paving: ['paving', 'paving2'], asphalt: ['road'], soil: ['soil'], grass: ['grass'], court: ['court'], metal: ['metal', 'brass', 'gold'],
    glass: ['glass'], fabric: ['curtain', 'carpet', 'stage'], plain: ['board', 'sage'], concrete: ['roof'],
  })) for (const n of names) KINDS.set(C[n], kind);
  for (const [hex, kind] of [[0x799a52, 'grass'], [0x2f8f5b, 'grass'], [0x3f9963, 'plaster'], [0xd29b5c, 'wood'], [0xd5d1c6, 'concrete'], [0xc8e2ea, 'metal'], [0xbfdde6, 'glass']]) KINDS.set(hex, kind);
  const kindOf = (hex) => KINDS.get(hex) || 'paint';

  const push = (g, color, kind = kindOf(color)) => build.add(g, color, kind);
  const box = (x1, z1, x2, z2, y1, y2, color, kind = kindOf(color)) => build.box(x1, z1, x2, z2, y1, y2, color, kind);
  const rbox = (x1, z1, x2, z2, y1, y2, color, radius = 0.03, kind = kindOf(color), turn = 0) => build.rbox(x1, z1, x2, z2, y1, y2, color, kind, radius, turn);
  function cyl(x, z, r, y1, y2, color, seg = 10, rTop = r, kind = kindOf(color)) {
    const g = new THREE.CylinderGeometry(rTop, r, y2 - y1, Math.max(seg, 8));
    g.translate(x, (y1 + y2) / 2, z);
    push(g, color, kind);
  }
  const flat = (x1, z1, x2, z2, y, color, kind) => {
    if (y < 0.1 && color !== C.grass && color !== 0x799a52) paved.push([x1, z1, x2, z2, y]);
    box(x1, z1, x2, z2, y - 0.04, y, color, kind);
  };

  // ---- text ---------------------------------------------------------------
  function textTexture(lines, { w = 1024, h = 256, bg = null, fg = '#1d1d1f', size = 96, weight = 700, font = 'system-ui, "Noto Sans Devanagari", sans-serif' } = {}) {
    const cv = document.createElement('canvas');
    const scale = mobile && w > 512 ? 512 / w : 1;
    cv.width = w * scale; cv.height = Math.max(1, Math.round(h * scale));
    const c = cv.getContext('2d');
    c.scale(scale, scale);
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((t, i) => {
      let s = size;
      do { c.font = `${weight} ${s}px ${font}`; s -= 4; }
      while (c.measureText(t).width > w - 40 && s > 12);
      // the last argument squeezes a long line instead of cutting it off
      c.fillText(t, w / 2, (h * (i + 0.5)) / lines.length, w - 24);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = mobile ? 1 : 4;
    return tex;
  }
  // Flat lettering on a wall. rot = 0 faces south, PI/2 faces east.
  function lettering(lines, x, y, z, wide, high, rot = 0, opts = {}) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(wide, high),
      new THREE.MeshBasicMaterial({ map: textTexture(lines, { w: 1024, h: Math.round(1024 * high / wide), ...opts }), transparent: !opts.bg, toneMapped: false }),
    );
    m.position.set(x, y, z);
    m.rotation.y = rot;
    scene.add(m);
    return m;
  }
  // A name board: on a wall, or on two posts where there is no wall.
  function sign(hi, en, x, y, z, rot = 0, { wide = 2.2, posts = false } = {}) {
    const high = wide * 0.32;
    const nx = Math.sin(rot), nz = Math.cos(rot), tx = Math.cos(rot), tz = -Math.sin(rot);
    const half = wide / 2 + 0.05;
    box(x - Math.abs(tx) * half - Math.abs(nx) * 0.02, z - Math.abs(tz) * half - Math.abs(nz) * 0.02,
      x + Math.abs(tx) * half + Math.abs(nx) * 0.02, z + Math.abs(tz) * half + Math.abs(nz) * 0.02, y - high / 2 - 0.05, y + high / 2 + 0.05, C.brass);
    const face = (side) => lettering([en, hi], x + nx * 0.03 * side, y, z + nz * 0.03 * side, wide, high, side > 0 ? rot : rot + Math.PI,
      { bg: '#1d4a33', fg: '#f7f1dd', w: 512, h: 164, size: 62 });
    face(1);
    if (!posts) return;
    face(-1);
    for (const k of [-0.4, 0.4]) bar([x + tx * wide * k, 0, z + tz * wide * k], [x + tx * wide * k, y - high / 2, z + tz * wide * k], 0.05, C.metal);
  }

  // A board covered in short coloured scribbles. Not real names or signatures.
  function signatures(x, y, z, wide, high) {
    const cv = document.createElement('canvas');
    cv.width = mobile ? 512 : 1024; cv.height = Math.round(cv.width * high / wide);
    const c = cv.getContext('2d');
    c.fillStyle = '#f7f5ee'; c.fillRect(0, 0, cv.width, cv.height);
    c.scale(cv.width / 1024, cv.width / 1024);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const inks = ['#c0392b', '#1f6fb2', '#2e8b57', '#d9822b', '#7b4fa3', '#333a40', '#c2447a'];
    const tall = 1024 * high / wide;
    c.lineCap = 'round';
    for (let row = 6; row < tall - 6; row += 11) {
      for (let px = 4 + rnd() * 14; px < 1000; px += 6) {
        c.strokeStyle = inks[Math.floor(rnd() * inks.length)]; c.lineWidth = 1.4 + rnd();
        c.beginPath(); c.moveTo(px, row + rnd() * 6);
        for (let k = 2 + Math.floor(rnd() * 4); k > 0; k--) {
          c.quadraticCurveTo(px + 3 + rnd() * 4, row - 5 + rnd() * 12, px + 8, row + rnd() * 6);
          px += 8;
        }
        c.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = mobile ? 1 : 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xe8e8e8 }));
    m.position.set(x, y, z);
    scene.add(m);
  }

  // ---- room fittings (drawn after the school's tour video) ----------------
  // A small printed board. Low-resolution, to stay light on phones.
  function plate(lines, x, y, z, wide, high, rot = 0, { bg = '#ffffff', fg = '#14532d' } = {}) {
    const w = wide > 3 ? 512 : 256, h = Math.max(48, Math.round(w * high / wide));
    lettering(lines, x, y, z, wide, high, rot, { bg, fg, w, h, size: Math.min(w / 5, Math.floor(h * 0.76 / lines.length)) });
  }
  // A slab on a wall. face: the way it looks ('n' | 's' | 'e' | 'w'); a, b: along the wall.
  function onWall(face, at, a, b, y1, y2, color, depth = 0.05) {
    const out = face === 's' || face === 'e' ? 1 : -1;
    const lo = Math.min(at, at + out * depth), hi = Math.max(at, at + out * depth);
    if (face === 's' || face === 'n') box(a, lo, b, hi, y1, y2, color);
    else box(lo, a, hi, b, y1, y2, color);
  }
  // Tall window with a cream frame, grille and green curtains.
  function pane(face, at, c, w = 1.6) {
    onWall(face, at, c - w / 2, c + w / 2, 1.0, 2.9, C.frame, 0.04);
    onWall(face, at, c - w / 2 + 0.08, c + w / 2 - 0.08, 1.08, 2.82, 0xbfdde6, 0.06);
    for (let k = 1; k < 4; k++) onWall(face, at, c - w / 2 + (k * w) / 4, c - w / 2 + (k * w) / 4 + 0.04, 1.08, 2.82, C.frame, 0.08);
    const out = face === 's' || face === 'e' ? 1 : -1;
    for (const e of [c - w / 2 - 0.3, c + w / 2]) for (let k = 0; k < 4; k++) {
      const t = e + 0.04 + k * 0.078, off = at + out * (0.11 + (k % 2) * 0.03);
      if (face === 's' || face === 'n') cyl(t, off, 0.045, 0.7, 3.1, C.curtain, 8); else cyl(off, t, 0.045, 0.7, 3.1, C.curtain, 8);
    }
    const rail = face === 's' || face === 'n' ? [[c - w / 2 - 0.36, 3.12, at + out * 0.13], [c + w / 2 + 0.36, 3.12, at + out * 0.13]] : [[at + out * 0.13, 3.12, c - w / 2 - 0.36], [at + out * 0.13, 3.12, c + w / 2 + 0.36]];
    bar(rail[0], rail[1], 0.018, C.metal);
  }
  // light spilling from a lamp onto the ceiling above it
  function halo(x, z, y, rx, rz, strength = 0.55) {
    build.quad([[x - rx, y, z - rz], [x + rx, y, z - rz], [x + rx, y, z + rz], [x - rx, y, z + rz]], 0xfff1c8, 'halo', strength);
  }
  // Ceiling tube light and fan.
  function tube(x, z) {
    rbox(x - 0.66, z - 0.08, x + 0.66, z + 0.08, 3.7, 3.79, C.white, 0.03);
    rbox(x - 0.6, z - 0.045, x + 0.6, z + 0.045, 3.66, 3.71, 0xfffdf2, 0.02, 'lamp');
    halo(x, z, 3.795, 1.25, 0.5);
  }
  function fan(x, z) {
    bar([x, 3.8, z], [x, 3.48, z], 0.018, C.metal);
    cyl(x, z, 0.14, 3.4, 3.49, 0xd9d6cc, 14, 0.1);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 + 0.5;
      const g = new THREE.BoxGeometry(0.66, 0.012, 0.15);
      g.translate(0.45, 0, 0); g.rotateY(a); g.translate(x, 3.43, z);
      push(g, 0xcfccc2, 'paint');
    }
  }

  // soft shading where the walls meet the floor and the ceiling
  function shade(x1, z1, x2, z2, h, side, at, doorW) {
    const walls = { n: [[x1, z1], [x2, z1], [0, 1]], s: [[x1, z2], [x2, z2], [0, -1]], w: [[x1, z1], [x1, z2], [1, 0]], e: [[x2, z1], [x2, z2], [-1, 0]] };
    for (const [face, [a, b, [ix, iz]]] of Object.entries(walls)) {
      const along = face === 'n' || face === 's';
      const cut = (from, to) => [along ? [from, a[1]] : [a[0], from], along ? [to, a[1]] : [a[0], to]];
      const from = along ? a[0] : a[1], to = along ? b[0] : b[1];
      for (const [p, q] of face === side ? [cut(from, at - doorW / 2), cut(at + doorW / 2, to)] : [cut(from, to)]) {
        crease([p[0], 0.085, p[1]], [q[0], 0.085, q[1]], [ix * 0.55, 0, iz * 0.55], 0.3); // on the floor
        crease([p[0], 0.08, p[1]], [q[0], 0.08, q[1]], [0, 0.6, 0], 0.22); // up the wall
        crease([p[0], h - 0.005, p[1]], [q[0], h - 0.005, q[1]], [0, -0.7, 0], 0.2); // under the ceiling
      }
    }
  }

  // painted band at chair-back height, along the inside walls, skipping the door
  function band(x1, z1, x2, z2, side, at, doorW = 3) {
    for (const [face, wall, a, b] of [['s', z1 + 0.32, x1 + 0.32, x2 - 0.32], ['n', z2 - 0.32, x1 + 0.32, x2 - 0.32], ['e', x1 + 0.32, z1 + 0.32, z2 - 0.32], ['w', x2 - 0.32, z1 + 0.32, z2 - 0.32]]) {
      const door = { n: 's', s: 'n', w: 'e', e: 'w' }[side] === face;
      for (const [p, q] of door ? [[a, at - doorW / 2], [at + doorW / 2, b]] : [[a, b]]) onWall(face, wall, p, q, 1.2, 1.4, 0x7f96a8, 0.015);
    }
  }

  // ---- generic pieces -----------------------------------------------------
  // A non-enterable building with rows of windows.
  function block(x1, z1, x2, z2, h, { solar = false, color = C.wall } = {}) {
    box(x1, z1, x2, z2, 0, h, color);
    roofTop(x1, z1, x2, z2, h);
    ground(x1, z1, x2, z2);
    solid(x1, z1, x2, z2);
    blocks.push([x1, z1, x2, z2]);
    windows(x1, z1, x2, z2, 1.1, h);
    if (solar) {
      for (let x = x1 + 1.5; x < x2 - 3; x += 4) {
        for (let z = z1 + 1.5; z < z2 - 2; z += 3.2) {
          const g = new THREE.BoxGeometry(3.2, 0.06, 2); g.rotateX(0.3); g.translate(x + 1.6, h + 0.55, z + 1); push(g, C.solar, 'glass');
          bar([x + 0.4, h, z + 0.4], [x + 0.4, h + 0.3, z + 0.4], 0.04, C.metal); bar([x + 2.8, h, z + 0.4], [x + 2.8, h + 0.3, z + 0.4], 0.04, C.metal);
        }
      }
    }
  }
  // flat concrete roof with a parapet wall and coping round it
  function roofTop(x1, z1, x2, z2, h) {
    box(x1, z1, x2, z2, h, h + 0.08, C.roof);
    for (const [a, b, c, d] of [[x1, z1, x2, z1 + 0.18], [x1, z2 - 0.18, x2, z2], [x1, z1, x1 + 0.18, z2], [x2 - 0.18, z1, x2, z2]]) {
      box(a, b, c, d, h, h + 0.75, C.wall);
      box(a - 0.06, b - 0.06, c + 0.06, d + 0.06, h + 0.75, h + 0.85, C.trim);
    }
    box(x1 - 0.12, z1 - 0.12, x2 + 0.12, z2 + 0.12, h - 0.12, h, C.trim);
  }
  // dark plinth and a soft shadow where a building meets the ground
  function ground(x1, z1, x2, z2) {
    crease([x1, 0.045, z2], [x2, 0.045, z2], [0, 0, 1.1], 0.32);
    crease([x2, 0.045, z1], [x1, 0.045, z1], [0, 0, -1.1], 0.32);
    crease([x1, 0.045, z1], [x1, 0.045, z2], [-1.1, 0, 0], 0.32);
    crease([x2, 0.045, z2], [x2, 0.045, z1], [1.1, 0, 0], 0.32);
  }
  function win(face, at, a, b, y) {
    onWall(face, at, a, b, y, y + 1.45, C.glass, 0.025);
    for (const e of [a - 0.06, b]) onWall(face, at, e, e + 0.06, y, y + 1.45, C.white, 0.07);
    onWall(face, at, (a + b) / 2 - 0.025, (a + b) / 2 + 0.025, y, y + 1.45, C.white, 0.055);
    onWall(face, at, a, b, y + 1.02, y + 1.07, C.white, 0.05);
    onWall(face, at, a - 0.12, b + 0.12, y - 0.09, y, C.trim, 0.16); // sill
    onWall(face, at, a - 0.2, b + 0.2, y + 1.52, y + 1.6, C.wall, 0.45); // sunshade ledge
  }
  // windows are only noted here; they are made once every building is known
  const openings = [];
  function windows(x1, z1, x2, z2, from, to) {
    for (let y = from; y + 1.6 < to; y += 3.6) {
      for (let x = x1 + 1.5; x + 1.6 < x2; x += 3.4) openings.push(['n', z1, x, y, x + 0.8, z1 - 0.6], ['s', z2, x, y, x + 0.8, z2 + 0.6]);
      for (let z = z1 + 1.5; z + 1.6 < z2; z += 3.4) openings.push(['w', x1, z, y, x1 - 0.6, z + 0.8], ['e', x2, z, y, x2 + 0.6, z + 0.8]);
    }
  }
  // none where a building stands right outside, or its ledge would poke indoors
  function makeWindows() {
    for (const [face, at, a, y, ox, oz] of openings) {
      if (!blocks.some(([x1, z1, x2, z2]) => ox > x1 && ox < x2 && oz > z1 && oz < z2)) win(face, at, a, a + 1.6, y);
    }
  }
  // An enterable room with one doorway. side: 'n' | 's' | 'e' | 'w'.
  function room(x1, z1, x2, z2, side, at, { h = 3.8, upper = 7.6, floor = C.floor, doorW = 3, wall = C.wall, inner = C.lining } = {}) {
    const t = 0.3;
    interiors.push([x1 + t - 0.01, z1 + t - 0.01, x2 - t + 0.01, z2 - t + 0.01, h + 0.1]);
    flat(x1, z1, x2, z2, 0.06, floor);
    shade(x1 + t + 0.045, z1 + t + 0.045, x2 - t - 0.045, z2 - t - 0.045, h, side, at, doorW);
    const run = (axis, fixed, a, b, open) => {
      const piece = (p, q, y1 = 0, y2 = h) => {
        const r = axis === 'x' ? [p, fixed, q, fixed + t] : [fixed, p, fixed + t, q];
        box(...r, y1, y2, wall);
        if (y1 === 0) solid(...r);
      };
      if (!open) return piece(a, b);
      piece(a, at - doorW / 2);
      piece(at + doorW / 2, b);
      piece(at - doorW / 2, at + doorW / 2, 2.8, h);
    };
    // thin off-white lining on the inside faces, leaving the doorway clear
    const line = (ax, fixed, a, b, open) => {
      const panel = (p, q, y1, y2) => box(...(ax === 'x' ? [p, fixed, q, fixed + 0.02] : [fixed, p, fixed + 0.02, q]), y1, y2, inner);
      if (!open) return panel(a, b, 0, h);
      panel(a, at - doorW / 2, 0, h);
      panel(at + doorW / 2, b, 0, h);
      panel(at - doorW / 2, at + doorW / 2, 2.8, h);
    };
    line('x', z1 + t, x1 + t, x2 - t, side === 'n');
    line('x', z2 - t - 0.02, x1 + t, x2 - t, side === 's');
    line('z', x1 + t, z1 + t, z2 - t, side === 'w');
    line('z', x2 - t - 0.02, z1 + t, z2 - t, side === 'e');
    run('x', z1, x1, x2, side === 'n');
    run('x', z2 - t, x1, x2, side === 's');
    run('z', x1, z1, z2, side === 'w');
    run('z', x2 - t, z1, z2, side === 'e');
    box(x1, z1, x2, z2, h, h + 0.2, C.ceiling);
    if (upper > h + 0.2) {
      box(x1, z1, x2, z2, h + 0.2, upper, wall);
      windows(x1, z1, x2, z2, 4.6, upper);
    }
    roofTop(x1, z1, x2, z2, Math.max(upper, h + 0.2));
    ground(x1, z1, x2, z2);
    blocks.push([x1, z1, x2, z2]);
  }
  function tree(x, z, s = 1) {
    trees.push([x, z, s]);
    const green = (Math.round(x + z) & 1) ? C.leaf : C.leaf2;
    bar([x, 0, z], [x, 2.1 * s, z], 0.2 * s, C.trunk, 'bark', 8, 0.12 * s);
    for (const [dx, dy, dz] of [[0.8, 3.1, 0.3], [-0.7, 3.3, -0.4], [0.1, 3.7, -0.7]]) bar([x, 1.8 * s, z], [x + dx * s, dy * s, z + dz * s], 0.1 * s, C.trunk, 'bark', 6, 0.03 * s);
    foliage(x, 3.5 * s, z, 1.8 * s, 1.4 * s, 34, 1.25 * s, green);
    foliage(x + 0.7 * s, 2.9 * s, z + 0.5 * s, 1 * s, 0.8 * s, 10, 1 * s, green);
    contact(x - 0.9 * s, z - 0.9 * s, x + 0.9 * s, z + 0.9 * s, 0.05, 0.35);
  }
  function pot(x, z, y = 0) {
    cyl(x, z, 0.22, y, y + 0.44, 0xa85a3c, 16, 0.32, 'plain');
    cyl(x, z, 0.35, y + 0.41, y + 0.47, 0xb4664a, 16, 0.35, 'plain');
    cyl(x, z, 0.3, y + 0.43, y + 0.475, 0x4a3b2c, 16, 0.3, 'soil');
    foliage(x, y + 0.86, z, 0.44, 0.42, 18, 0.42, C.green);
    contact(x - 0.3, z - 0.3, x + 0.3, z + 0.3, y + 0.05, 0.4);
  }
  // back: the side the backrest is on
  function chair(x, z, color = C.blue, back = 'e') {
    const at = (u, y, v) => back === 'e' ? [x + u, y, z + v] : back === 'w' ? [x - u, y, z - v] : back === 's' ? [x - v, y, z + u] : [x + v, y, z - u];
    const slab = (u1, v1, u2, v2, y1, y2, hex, r) => {
      const a = at(u1, 0, v1), b = at(u2, 0, v2);
      rbox(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), y1, y2, hex, r);
    };
    slab(-0.21, -0.21, 0.21, 0.21, 0.43, 0.47, color, 0.018);
    slab(0.19, -0.2, 0.225, 0.2, 0.68, 0.9, color, 0.016);
    for (const v of [-0.165, 0.165]) {
      bar(at(0.18, 0.44, v), at(0.21, 0.74, v), 0.013, C.metal);
      bar(at(0.16, 0.43, v), at(0.21, 0.06, v * 1.14), 0.015, C.metal);
      bar(at(-0.16, 0.43, v), at(-0.2, 0.06, v * 1.14), 0.015, C.metal);
    }
    contact(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.095, 0.3);
  }
  function table(x1, z1, x2, z2, h = 0.75, top = C.wood) {
    rbox(x1, z1, x2, z2, h - 0.04, h, top, 0.012);
    for (const x of [x1 + 0.07, x2 - 0.07]) for (const z of [z1 + 0.07, z2 - 0.07]) bar([x, 0.05, z], [x, h - 0.04, z], 0.022, C.metal, 'metal', 8);
    for (const z of [z1 + 0.06, z2 - 0.08]) box(x1 + 0.07, z, x2 - 0.07, z + 0.02, h - 0.1, h - 0.055, C.metal);
    for (const x of [x1 + 0.06, x2 - 0.08]) box(x, z1 + 0.07, x + 0.02, z2 - 0.07, h - 0.1, h - 0.055, C.metal);
    contact(x1, z1, x2, z2, 0.095, 0.32);
    solid(x1, z1, x2, z2);
  }

  // ---- ground, road, boundary --------------------------------------------
  const patch = (x, z) => Math.sin(x * 0.091 + Math.sin(z * 0.057) * 2.1) * Math.sin(z * 0.083 + Math.sin(x * 0.049) * 1.7);
  const dry = new THREE.Color(0xa39a68), lush = new THREE.Color(0x748a46);
  const groundTone = (x, z, c) => c.set(C.grass).lerp(patch(x, z) > 0 ? dry : lush, Math.min(1, Math.abs(patch(x, z)) * 0.9 + Math.abs(patch(x * 3.3, z * 3.1)) * 0.25));
  {
    const g = new THREE.PlaneGeometry(470, 430, 72, 66).rotateX(-Math.PI / 2).translate(35, -0.03, -35).toNonIndexed();
    const p = g.attributes.position, col = [], uv = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      groundTone(x, z, c);
      col.push(c.r, c.g, c.b); uv.push(x / 3.2, z / 3.2);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const lawn = new THREE.Mesh(g, build.material('grass'));
    lawn.receiveShadow = true;
    scene.add(lawn);
  }
  flat(-200, 76, 270, 98, 0.0, C.road);
  for (let x = -198; x < 268; x += 9) flat(x, 86.8, x + 4, 87.2, 0.01, C.white);
  flat(-16, 0, 16, 76, 0.02, C.paving); // entrance drive and plaza
  flat(-38, -112, 53, 0, 0.015, C.paving); // walkways between blocks
  flat(-44, 20, -16, 54, 0.02, C.paving2); // bus yard
  flat(-2, -140, 80, -112, 0.02, C.paving); // north end

  const fence = (x1, z1, x2, z2) => {
    box(x1, z1, x2, z2, 0, 2.1, C.wall2); solid(x1, z1, x2, z2);
    box(x1 - 0.06, z1 - 0.06, x2 + 0.06, z2 + 0.06, 2.1, 2.2, C.trim);
    const alongX = x2 - x1 > z2 - z1;
    for (let t = alongX ? x1 : z1; t < (alongX ? x2 : z2); t += 5) {
      const [a, b] = alongX ? [t, z1] : [x1, t];
      box(a - 0.1, b - 0.1, a + (alongX ? 0.45 : x2 - x1 + 0.1), b + (alongX ? z2 - z1 + 0.1 : 0.45), 0, 2.3, C.wall2);
    }
  };
  fence(-56, 59.6, -7, 60.2); fence(7, 59.6, 129, 60.2);
  fence(-56, -145, -55.4, 60); fence(128.4, -145, 129, 60); fence(-56, -145.6, 129, -145);

  // ---- main gate ----------------------------------------------------------
  for (const x of [-7, 5.4]) { box(x, 58.8, x + 1.6, 61, 0, 6.4, C.wall); solid(x, 58.8, x + 1.6, 61); }
  box(-7.3, 59, 7.3, 60.8, 4.9, 6.4, C.wall);
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 5.65, 60.85, 10.8, 1.15, 0, { size: 90, fg: '#1f2a24', font: SERIF });
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 5.65, 58.95, 10.8, 1.15, Math.PI, { size: 90, fg: '#1f2a24', font: SERIF });
  // red gate leaves, swung open towards the campus
  for (const x of [-5.3, 5.2]) {
    for (let z = 54.55; z < 59; z += 0.3) { bar([x + 0.05, 0.12, z], [x + 0.05, 2.55, z], 0.028, C.red, 'paint', 8); cyl(x + 0.05, z, 0.05, 2.55, 2.68, C.gold, 8, 0.005); }
    for (const y of [0.3, 2.2, 2.45]) box(x, 54.5, x + 0.1, 59, y, y + 0.09, C.red);
    solid(x, 54.5, x + 0.1, 59);
  }
  box(9, 55, 13, 58.5, 0, 3, C.wall); box(8.7, 54.7, 13.3, 58.8, 3, 3.3, C.maroon); solid(9, 55, 13, 58.5);
  box(9.6, 54.94, 11.2, 55.02, 1, 2.2, C.glass);

  // ---- front plaza, buses, garden ----------------------------------------
  for (const [a, b, c, d] of [[-4, 14, 4, 14.2], [-4, 21.8, 4, 22], [-4, 14, -3.8, 22], [3.8, 14, 4, 22]]) flat(a, b, c, d, 0.05, C.road);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) pot(-1.5 + i, 17 + j);
  solid(-1.9, 16.6, 1.9, 19.4);
  for (let z = 3; z < 54; z += 6) { pot(-14.8, z); pot(14.8, z); }

  function bus(x, z) {
    rbox(x, z, x + 9, z + 2.5, 0.72, 2.95, C.yellow, 0.3);
    box(x + 1.1, z - 0.015, x + 8.6, z + 2.515, 1.78, 2.55, C.glass);
    for (let k = x + 1.1; k <= x + 8.6; k += 1.07) box(k, z - 0.03, k + 0.08, z + 2.53, 1.78, 2.55, C.yellow);
    box(x - 0.02, z + 0.18, x + 0.2, z + 2.32, 1.55, 2.62, C.glass);
    box(x - 0.015, z + 1.23, x + 0.21, z + 1.27, 1.55, 2.62, C.dark);
    box(x + 0.2, z - 0.02, x + 8.8, z + 2.52, 1.35, 1.48, C.dark);
    rbox(x - 0.14, z + 0.06, x + 0.25, z + 2.44, 0.7, 1.0, C.dark, 0.1);
    rbox(x + 8.75, z + 0.06, x + 9.14, z + 2.44, 0.7, 1.0, C.dark, 0.1);
    for (const dz of [0.35, 1.9]) box(x - 0.03, z + dz, x + 0.02, z + dz + 0.25, 1.12, 1.3, 0xfff6d8, 'lamp');
    for (const dx of [1.7, 7.2]) for (const dz of [0.14, 2.36]) {
      const wheel = (r, w, hex, kind) => { const g = new THREE.CylinderGeometry(r, r, w, 22); g.rotateX(Math.PI / 2); g.translate(x + dx, 0.55, z + dz); push(g, hex, kind); };
      wheel(0.55, 0.3, 0x1d1d20, 'plain'); wheel(0.3, 0.33, C.metal, 'metal'); wheel(0.1, 0.36, C.dark, 'paint');
    }
    contact(x, z, x + 9, z + 2.5, 0.05, 0.55);
    solid(x, z, x + 9, z + 2.5);
  }
  const names = { position: [], uv: [] }; // both sides of every bus, drawn as one mesh
  for (let i = 0; i < 6; i++) for (const x of i < 4 ? [-41, -28] : [-41]) {
    const z = 23 + i * 5.2;
    bus(x, z);
    for (const [ax, bx, at] of [[x + 6.5, x + 2.4, z - 0.035], [x + 2.4, x + 6.5, z + 2.535]]) {
      names.position.push(ax, 0.98, at, bx, 0.98, at, bx, 1.33, at, ax, 0.98, at, bx, 1.33, at, ax, 1.33, at);
      names.uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
  }
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(names.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(names.uv, 2));
    const map = textTexture(['DELHI PUBLIC SCHOOL'], { w: 768, h: 66, bg: '#1d5c3a', fg: '#fff', size: 56 });
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color: 0xdddddd })));
  }
  lettering(['SCHOOL BUS · स्कूल बस'], -23.5, 2.2, 25.56, 6, 0.6, 0, { fg: '#1d1d1f' });

  flat(20, 8, 50, 52, 0.04, C.soil);
  for (let x = 22; x < 49; x += 3.6) for (let z = 10; z < 51; z += 3.8) tree(x + (z % 2), z, 0.8 + ((x * 7 + z) % 5) / 10);
  solid(20, 8, 50, 52);
  for (let z = -100; z < 55; z += 9) { tree(-49, z, 1.3); }
  for (let x = -40; x < 125; x += 11) tree(x, -143, 1.1);

  // ---- entrance facade ----------------------------------------------------
  block(-38, -10, -18, 0, 11);
  room(18, -10, 32, 0, 'n', 20, { upper: 11 });
  block(32, -10, 46, 0, 11);
  room(-18, -10, -5, 0, 'e', -5, { upper: 11 });
  room(5, -10, 18, 0, 'w', -5, { upper: 11 });
  // porch over the open passage
  box(-5, -10, 5, 0, 4.2, 11, C.wall);
  box(-5.2, -10.2, 5.2, 0.2, 11, 11.3, C.trim);
  for (let x = -4.4; x < 4; x += 1.8) box(x, -0.02, x + 1.1, 0.07, 9.7, 10.6, C.glass);
  box(-11.5, 0, 11.5, 1.6, 6.9, 8.9, C.wall);
  for (const x of [-11.5, 10.9]) box(x, 0.9, x + 0.6, 1.6, 0, 6.9, C.wall);
  solid(-11.5, 0.9, -10.9, 1.6); solid(10.9, 0.9, 11.5, 1.6);
  for (let x = -10; x <= 10; x += 2.5) box(x, 0, x + 0.28, 1.45, 5.6, 6.9, C.drum); // slanted fins
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 7.9, 1.64, 21.5, 1.5, 0, { size: 92, fg: '#1f2a24', font: SERIF });
  box(-4.2, 0.0, 4.2, 0.1, 4.4, 5.6, C.glass);
  for (let x = -3.6; x < 4; x += 0.9) box(x, 0.08, x + 0.08, 0.14, 4.4, 5.6, C.wall2);
  for (const x of [-15, -12, -8, 8, 12, 15]) for (const y of [3, 6]) {
    box(x - 0.4, -0.02, x + 0.4, 0.08, y - 0.4, y + 0.4, C.glass);
    box(x - 0.45, 0.04, x + 0.45, 0.12, y - 0.04, y + 0.04, C.trim);
    box(x - 0.04, 0.04, x + 0.04, 0.12, y - 0.45, y + 0.45, C.trim);
  }
  for (const x of [-14, 14]) { cyl(x, -5, 3.0, 11.3, 13.4, C.drum, 20); cyl(x, -5, 3.2, 13.4, 13.7, C.trim, 20); }
  for (const x of [-10, -7.5, 7.5, 10]) pot(x, 2.4);
  sign('रिसेप्शन', 'Reception', -4.95, 3.0, -5, Math.PI / 2);
  sign('चिकित्सा कक्ष', 'Infirmary', 4.95, 3.0, -5, -Math.PI / 2);
  // reception: welcome board, desk, waiting benches, pinboards and certificates
  lettering(['Welcome · स्वागत है', 'DPS Varanasi'], -17.66, 2.3, -5, 5, 1.6, Math.PI / 2, { bg: '#14532d', fg: '#fff', size: 90 });
  rbox(-14.4, -6.8, -13.4, -3.2, 0, 1.05, C.wood2, 0.06); rbox(-14.55, -6.95, -13.25, -3.05, 1.05, 1.11, C.wood, 0.02); contact(-14.4, -6.8, -13.4, -3.2);
  box(-14.1, -5.5, -14.0, -4.7, 1.2, 1.7, C.dark); solid(-14.4, -6.8, -13.4, -3.2);
  for (const z of [-9.4, -1.0]) { // multi-seat metal benches along the walls
    for (let x = -12.6; x < -7.4; x += 1.3) { rbox(x + 0.04, z + 0.06, x + 1.11, z + 0.49, 0.43, 0.48, 0x5a5f66, 0.02); rbox(x + 0.04, z < -5 ? z + 0.03 : z + 0.47, x + 1.11, z < -5 ? z + 0.08 : z + 0.52, 0.55, 0.95, 0x5a5f66, 0.02); for (const dx of [0.12, 1.03]) { bar([x + dx, 0.05, z + 0.28], [x + dx, 0.44, z + 0.28], 0.025, C.metal); bar([x + dx, 0.4, z + (z < -5 ? 0.08 : 0.47)], [x + dx, 0.9, z + (z < -5 ? 0.05 : 0.5)], 0.018, C.metal); } contact(x, z + 0.06, x + 1.15, z + 0.49); }
    solid(-12.6, z, -7.3, z + 0.55);
  }
  for (const [x, face, at] of [[-13, 'n', -0.32], [-9.6, 'n', -0.32], [-13, 's', -9.68], [-9.6, 's', -9.68]]) { // pinboards with picture grids
    onWall(face, at, x, x + 2.6, 1.3, 2.7, C.dark, 0.05);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) onWall(face, at, x + 0.16 + i * 0.48, x + 0.52 + i * 0.48, 1.45 + j * 0.56, 1.85 + j * 0.56, [C.water, C.frame, C.sage, C.pink, C.white][(i + j * 2) % 5], 0.07);
  }
  for (const z of [-8.6, -7.4, -2.6, -1.4]) { onWall('e', -17.68, z, z + 0.7, 1.7, 2.5, C.brass, 0.04); onWall('e', -17.68, z + 0.08, z + 0.62, 1.78, 2.42, C.white, 0.06); }
  for (const z of [-8.4, -1.6]) { cyl(-16.5, z, 0.3, 0, 0.6, C.court, 8, 0.4); cyl(-16.5, z, 0.5, 0.6, 1.6, C.green, 7, 0.1); }
  // entrance foyer: table and chairs on the left, benches and a bin on the right
  table(-4.85, -9.6, -4.05, -7.2, 0.8, C.wood);
  for (const z of [-9, -7.8]) { box(-3.95, z - 0.25, -3.55, z + 0.25, 0.42, 0.5, C.wood2); box(-3.62, z - 0.25, -3.55, z + 0.25, 0.5, 1.0, C.wood2); }
  for (const z of [-8.2, -5.6]) { box(4.2, z, 4.85, z + 2, 0.42, 0.52, C.metal); box(4.75, z, 4.85, z + 2, 0.52, 1.0, C.metal); solid(4.2, z, 4.85, z + 2); }
  cyl(4.5, -2.4, 0.3, 0, 0.8, C.metal, 12); solid(4.2, -2.7, 4.8, -2.1);
  plate(['AFFILIATION · संबद्धता'], -4.97, 2.1, -2.2, 1.8, 1.1, Math.PI / 2);
  plate(['NOTICE · सूचना'], 4.97, 2.1, -8.9, 1.6, 1.1, -Math.PI / 2);
  box(-5, -0.02, 5, 0.02, 3.4, 4.2, C.lining);
  signatures(0, 3.9, 0.035, 9.8, 0.92); // coloured signatures, as in the tour video
  // giant chess and snakes-and-ladders boards beside the porch
  box(-10.2, 0.02, -7.2, 0.12, 0.5, 3.5, C.white);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) & 1) box(-10.2 + i * 0.375, 0.1, -9.825 + i * 0.375, 0.15, 0.5 + j * 0.375, 0.875 + j * 0.375, C.dark);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) box(7.2 + i * 0.5, 0.02, 7.7 + i * 0.5, 0.12, 0.5 + j * 0.5, 1.0 + j * 0.5, [C.yellow, C.sage, C.pink, C.water, C.white][(i * 2 + j) % 5]);
  for (const [x, y, len, col] of [[7.6, 1.4, 1.7, C.green], [8.9, 0.9, 1.4, C.red]]) for (let k = 0; k < 8; k++) box(x + k * 0.14, 0.11, x + k * 0.14 + 0.18, 0.16, y + (k / 8) * len, y + (k / 8) * len + 0.2, col);
  // infirmary: two beds and a cupboard
  for (const z of [-8.6, -3.2]) { box(13.5, z, 16.5, z + 1.4, 0.45, 0.65, C.white); box(16, z + 0.1, 16.4, z + 1.3, 0.65, 0.8, C.water); box(13.6, z + 0.1, 16.4, z + 1.3, 0, 0.45, C.metal); solid(13.5, z, 16.5, z + 1.4); }
  box(17.1, -6.2, 17.7, -5, 0, 2, C.white); box(17.05, -5.75, 17.1, -5.45, 1.2, 1.8, C.red); box(17.05, -5.9, 17.1, -5.3, 1.38, 1.62, C.red);

  // ---- forecourt, as in the school's drone footage -------------------------
  // long curved white canopy on the right of the forecourt
  for (let z = 3; z < 31; z += 2) {
    const r = new THREE.CylinderGeometry(2.6, 2.6, 1.95, 14, 1, true, -Math.PI / 2, Math.PI);
    r.rotateX(-Math.PI / 2); r.scale(1, 0.3, 1); r.translate(10.6, 3.5, z + 1); push(r, C.drum, 'tent');
    box(8, z, 13.2, z + 0.12, 3.4, 3.52, C.metal);
  }
  for (const z of [3, 10, 17, 24, 30.8]) for (const x of [8, 13]) { box(x, z, x + 0.2, z + 0.2, 0, 3.5, C.white); solid(x, z, x + 0.2, z + 0.2); }
  // covered walk from the gate, and stepped planters on both sides
  box(8.2, 33, 11.4, 53.5, 2.9, 3.05, C.roof);
  for (let z = 33.2; z < 54; z += 5) for (const x of [8.3, 11.1]) { box(x, z, x + 0.16, z + 0.16, 0, 2.9, C.metal); solid(x, z, x + 0.16, z + 0.16); }
  for (const [x, dir] of [[-13, -1], [13.6, 1]]) {
    for (let i = 0; i < 3; i++) {
      const a = x + dir * i * 0.9, lo = Math.min(a, a + dir * 0.9);
      box(lo, 10, lo + 0.9, 30, 0, 0.25 + i * 0.25, i % 2 ? C.paving2 : C.wall2);
      for (let z = 11 + i; z < 29; z += 4) pot(lo + 0.45, z);
    }
    solid(Math.min(x, x + dir * 2.7), 10, Math.max(x, x + dir * 2.7), 30);
  }
  // scalloped green roof over the school's name, and a green ledge above the upper windows
  for (let k = 0; k < 5; k++) {
    const r = 2.1, shape = new THREE.Shape();
    shape.absarc(0, 0, r, 0, Math.PI, false);
    shape.absarc(0, 0, r - 0.16, Math.PI, 0, true);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false, curveSegments: 12 });
    g.scale(1, 0.34, 1); g.translate(-10.5 + r + k * 4.2, 8.93, 0); push(g, C.teal, 'paint');
    const lip = new THREE.TorusGeometry(r - 0.08, 0.05, 4, 16, Math.PI);
    lip.scale(1, 0.34, 1); lip.translate(-10.5 + r + k * 4.2, 8.93, 2.01); push(lip, C.drum, 'paint');
  }
  box(-10.6, 0, 10.6, 2.02, 8.86, 8.95, C.teal);
  box(-5, 0, 5, 0.7, 10.66, 10.82, C.teal);
  for (let x = -4.45; x < 4; x += 1.8) for (const dx of [0.35, 0.72]) box(x + dx, 0.05, x + dx + 0.04, 0.09, 9.7, 10.6, C.white);
  // standee boards along the left of the forecourt
  for (const [z, bg] of [[7, '#a8285a'], [11, '#f4efe2'], [15, '#5b3b8c']]) {
    const fg = bg === '#f4efe2' ? '#14532d' : '#fff';
    box(-11.08, z - 0.6, -11.0, z + 0.6, 0.45, 2.35, C.white);
    for (const dz of [-0.5, 0.5]) box(-11.1, z + dz - 0.03, -11.04, z + dz + 0.03, 0, 0.45, C.metal);
    plate(['Welcome', 'स्वागत', 'DPS Varanasi'], -10.98, 1.4, z, 1.08, 1.8, Math.PI / 2, { bg, fg });
    contact(-11.3, z - 0.6, -10.8, z + 0.6); solid(-11.1, z - 0.6, -10.98, z + 0.6);
  }
  // pale kerbs along the drive and the bus yard
  for (const [a, b, c, d] of [[-16.14, 0, -16, 59.4], [16, 0, 16.14, 8], [16, 52, 16.14, 59.4], [-44.14, 20, -44, 54], [-44, 54, -16, 54.14], [-44, 19.86, -16.14, 20]]) box(a, b, c, d, 0, 0.11, 0xd5d1c6);

  // ---- trophy cabinet and goals wall (location is a guess) ------------------
  const goalNames = ['No poverty', 'Zero hunger', 'Good health', 'Education', 'Gender equality', 'Clean water', 'Clean energy', 'Decent work', 'Industry', 'Less inequality', 'Cities', 'Consumption', 'Climate action', 'Life below water', 'Life on land', 'Peace', 'Partnerships'];
  const goals = ['#e5243b', '#dda63a', '#4c9f38', '#c5192d', '#ff3a21', '#26bde2', '#fcc30b', '#a21942', '#fd6925', '#dd1367', '#fd9d24', '#bf8b2e', '#3f7e44', '#0a97d9', '#56c02b', '#00689d', '#19486a'];
  goals.forEach((bg, i) => {
    const col = i % 9, row = Math.floor(i / 9);
    // seen from the courtyard, so the numbers run towards the west
    lettering([String(i + 1), goalNames[i]], -6 - col * 0.9, 2.3 - row * 0.95, -10.04, 0.82, 0.86, Math.PI, { bg, fg: '#fff', size: 52, w: 128, h: 134 }); // small textures, for phones
  });
  lettering(['Sustainable Development Goals · सतत विकास लक्ष्य'], -9.6, 3.1, -10.04, 8, 0.55, Math.PI, { bg: '#ffffff', fg: '#19486a', size: 50 });
  box(-4.6, -10.6, -2.2, -10, 0, 0.8, C.wood2); box(-4.6, -10.12, -2.2, -10, 0.8, 2.8, C.wood2); box(-4.7, -10.65, -2.1, -10, 2.8, 2.95, C.wood); solid(-4.6, -10.6, -2.2, -10);
  for (const x of [-4.6, -3.45, -2.3]) box(x, -10.6, x + 0.1, -10.52, 0.8, 2.8, C.wood);
  for (const y of [1.0, 1.9]) {
    box(-4.5, -10.55, -2.3, -10.12, y - 0.06, y, C.metal);
    for (let x = -4.2; x < -2.4; x += 0.48) {
      cyl(x, -10.35, 0.085, y, y + 0.06, C.wood2, 14); cyl(x, -10.35, 0.045, y + 0.06, y + 0.09, C.gold, 14, 0.02);
      cyl(x, -10.35, 0.016, y + 0.09, y + 0.2, C.gold, 8); cyl(x, -10.35, 0.04, y + 0.2, y + 0.38, C.gold, 16, 0.11);
      for (const dx of [-0.1, 0.1]) { const h = new THREE.TorusGeometry(0.05, 0.008, 6, 12); h.translate(x + dx, y + 0.29, -10.35); push(h, C.gold); }
    }
  }

  // ---- music, dance and art room ------------------------------------------
  sign('संगीत · नृत्य · कला', 'Music · Dance · Art', 20, 3.25, -10.05, Math.PI);
  band(18, -10, 32, 0, 'n', 20);
  flat(23, -9.7, 31.7, -5.1, 0.08, C.carpet); // music side, green floor
  flat(23, -5.1, 31.7, -0.3, 0.08, C.tile);   // dance side
  flat(24.5, -4.3, 30.2, -1.1, 0.1, C.white); // practice mats
  // music: keyboards on X-stands, a drum kit, tabla, curtained windows and a chart
  for (const [x, z] of [[25.4, -8.6], [25.4, -6.6], [27.4, -8.6], [27.4, -6.6]]) {
    box(x, z - 0.6, x + 0.35, z + 0.6, 0.82, 0.92, C.dark); box(x + 0.03, z - 0.55, x + 0.2, z + 0.55, 0.92, 0.94, C.white);
    box(x + 0.14, z - 0.4, x + 0.2, z + 0.4, 0, 0.82, C.dark); solid(x, z - 0.6, x + 0.35, z + 0.6);
  }
  cyl(30.4, -8.3, 0.55, 0.1, 0.75, C.maroon, 14); solid(29.85, -8.85, 30.95, -7.75);
  for (const [dx, dz] of [[-0.7, 0.5], [-0.5, -0.6], [0.3, 0.9]]) { cyl(30.4 + dx, -8.3 + dz, 0.28, 0.7, 0.95, C.maroon, 12); cyl(30.4 + dx, -8.3 + dz, 0.03, 0, 0.7, C.metal, 5); }
  cyl(30.1, -9.2, 0.4, 1.45, 1.48, C.brass, 16); cyl(30.1, -9.2, 0.025, 0, 1.45, C.metal, 5);
  for (const z of [-6.4, -5.7]) cyl(30.6, z, 0.28, 0.08, 0.55, C.wood2, 12, 0.21); // tabla
  for (const x of [24.2, 29.2]) pane('s', -9.68, x, 1.4);
  plate(['Music makes the world colourful', 'संगीत से दुनिया रंगीन'], 26.6, 2.3, -9.64, 2.2, 1.3, 0, { bg: '#1d1d1f', fg: '#ffe8a3' });
  // dance: wooden-framed mirrors, the prayer banner, whiteboard, chalkboard, chair and low table
  for (let x = 23.6; x < 31; x += 1.5) { onWall('n', -0.32, x, x + 1.3, 0.3, 2.7, C.wood2, 0.05); onWall('n', -0.32, x + 0.08, x + 1.22, 0.38, 2.62, 0xc8e2ea, 0.07); }
  plate(['सरस्वती वन्दना'], 27.3, 3.2, -0.38, 6, 0.5, Math.PI, { bg: '#f7d774', fg: '#8a1f1f' });
  onWall('w', 31.68, -4.6, -2.4, 0.9, 2.7, C.white); onWall('w', 31.68, -2.3, -0.7, 0.9, 2.7, C.board);
  box(30.2, -3.9, 30.9, -2.5, 0, 0.55, C.curtain); solid(30.2, -3.9, 30.9, -2.5);
  chair(30.4, -1.8, C.blue, 'e');
  box(31.0, -5.0, 31.5, -4.5, 0, 1.0, C.frame); solid(31.0, -5.0, 31.5, -4.5);
  cyl(31.25, -4.75, 0.17, 1.0, 1.4, C.yellow, 8, 0.07); cyl(31.25, -4.75, 0.07, 1.4, 1.62, C.blue, 8); cyl(31.25, -4.75, 0.1, 1.62, 1.74, C.blue, 8); cyl(31.25, -4.75, 0.06, 1.74, 1.88, C.gold, 6, 0.01);
  // art corner: a work table with paper, paints and a water cup, and framed paintings
  table(18.6, -3.2, 20.4, -1.4, 0.75, C.curtain);
  box(18.9, -2.8, 19.5, -2.2, 0.75, 0.77, C.white); box(19.6, -2.0, 20.1, -1.7, 0.75, 0.8, C.red);
  cyl(20.1, -2.7, 0.07, 0.75, 0.92, C.water, 8);
  for (let i = 0; i < 4; i++) { const z = -5.2 + i * 1.2; onWall('e', 18.32, z, z + 0.85, 1.4, 2.5, C.dark, 0.04); onWall('e', 18.32, z + 0.07, z + 0.78, 1.47, 2.43, [C.water, C.orange, C.sage, C.pink][i], 0.06); }
  solid(31.6, -9.7, 31.7, -0.3);

  // ---- children's play area (position is a guess) ---------------------------
  // Equipment and artificial turf follow the school website's photo.
  const turf = 0x5fa35a;
  flat(-37, 2, -18, 18, 0.05, turf, 'grass');
  for (const [a, b, c, d] of [[-37.4, 1.6, -17.6, 2], [-37.4, 18, -17.6, 18.4], [-37.4, 2, -37, 18], [-18, 2, -17.6, 18]]) flat(a, b, c, d, 0.06, C.yellow);
  // climbing tower with a red stair slide, a blue slide and a green tube slide
  for (const x of [-34, -31]) for (const z of [6, 8]) cyl(x, z, 0.12, 0, 2.5, C.blue, 8);
  box(-34, 6, -31, 8, 1.4, 1.55, C.yellow); box(-34.3, 5.7, -30.7, 8.3, 2.5, 2.65, C.yellow);
  for (let i = 0; i < 8; i++) box(-31 + i * 0.4, 6.4, -30.6 + i * 0.4, 7.6, 1.3 - i * 0.17, 1.42 - i * 0.17, C.red);
  function chute(x, z1, z2, y1, y2, color) { // a sloping slide running south
    const len = Math.hypot(z2 - z1, y1 - y2), tilt = Math.atan2(y1 - y2, z2 - z1);
    for (const [dx, w, up, high] of [[0, 0.8, 0, 0.05], [-0.42, 0.07, 0.09, 0.2], [0.42, 0.07, 0.09, 0.2]]) {
      const g = new THREE.BoxGeometry(w, high, len).toNonIndexed();
      g.translate(dx, up, 0); g.rotateX(tilt); g.translate(x, (y1 + y2) / 2, (z1 + z2) / 2);
      push(g, color, 'paint');
    }
  }
  chute(-33, 8, 10.8, 1.5, 0.18, C.blue);
  const spiral = new THREE.CatmullRomCurve3([[-34, 2.1, 6.4], [-35.2, 1.8, 6], [-36.1, 1.4, 4.9], [-35.4, 1, 3.6], [-34.1, 0.65, 3.6], [-33.2, 0.35, 4.3]].map((p) => new THREE.Vector3(...p)));
  push(new THREE.TubeGeometry(spiral, 36, 0.38, 10).toNonIndexed(), C.green, 'paint');
  solid(-36.6, 3.1, -27.8, 8.3); solid(-33.5, 8.3, -32.5, 10.9);
  // swings with red seats
  for (const x of [-26, -21]) cyl(x, 12, 0.1, 0, 2.6, C.blue, 8);
  box(-26, 11.92, -21, 12.08, 2.5, 2.65, C.blue);
  for (const x of [-24.6, -22.4]) { rbox(x - 0.35, 11.78, x + 0.35, 12.22, 0.55, 0.68, C.red, 0.06); box(x - 0.31, 11.98, x - 0.28, 12.02, 0.65, 2.5, C.metal); box(x + 0.28, 11.98, x + 0.31, 12.02, 0.65, 2.5, C.metal); }
  solid(-26.1, 11.7, -20.9, 12.3);
  // yellow crawl tunnels with blue end boards
  for (const [x, z] of [[-33, 14.6], [-30, 16]]) {
    const tunnel = new THREE.CylinderGeometry(0.7, 0.7, 2.6, 16, 1, true);
    tunnel.rotateZ(Math.PI / 2); tunnel.translate(x, 0.75, z); push(tunnel, C.yellow);
    const bore = new THREE.CylinderGeometry(0.66, 0.66, 2.6, 16, 1, true).toNonIndexed(); // the inside, seen through the ends
    const at = bore.attributes.position, up = bore.attributes.normal;
    for (let i = 0; i < at.count; i += 3) for (const t of [at, up]) {
      const p = [t.getX(i + 1), t.getY(i + 1), t.getZ(i + 1)];
      t.setXYZ(i + 1, t.getX(i + 2), t.getY(i + 2), t.getZ(i + 2)); t.setXYZ(i + 2, ...p);
    }
    for (let i = 0; i < up.count; i++) up.setXYZ(i, -up.getX(i), -up.getY(i), -up.getZ(i));
    bore.rotateZ(Math.PI / 2); bore.translate(x, 0.75, z); push(bore, 0xc9a02c, 'paint');
    for (const ex of [x - 1.33, x + 1.33]) {
      box(ex - 0.05, z - 0.95, ex + 0.05, z - 0.68, 0, 1.45, C.blue); box(ex - 0.05, z + 0.68, ex + 0.05, z + 0.95, 0, 1.45, C.blue);
      box(ex - 0.05, z - 0.68, ex + 0.05, z + 0.68, 1.44, 1.68, C.blue); box(ex - 0.05, z - 0.68, ex + 0.05, z + 0.68, 0, 0.08, C.blue);
      const rim = new THREE.TorusGeometry(0.7, 0.09, 8, 20); rim.rotateY(Math.PI / 2); rim.translate(ex, 0.75, z); push(rim, C.blue);
    }
    solid(x - 1.4, z - 0.95, x + 1.4, z + 0.95);
  }
  // spring riders
  for (const [x, z, col] of [[-23, 4.2, C.yellow], [-21, 6.2, C.red], [-23.6, 7.6, C.blue], [-20.4, 9, C.yellow]]) {
    for (let y = 0.08; y < 0.45; y += 0.08) { const coil = new THREE.TorusGeometry(0.13, 0.025, 6, 12); coil.rotateX(Math.PI / 2); coil.translate(x, y, z); push(coil, C.dark); }
    rbox(x - 0.36, z - 0.14, x + 0.32, z + 0.14, 0.45, 0.72, col, 0.12);
    rbox(x + 0.16, z - 0.13, x + 0.44, z + 0.13, 0.66, 1.0, col, 0.12);
    bar([x + 0.14, 0.86, z - 0.24], [x + 0.14, 0.86, z + 0.24], 0.02, C.dark, 'paint');
    solid(x - 0.4, z - 0.2, x + 0.45, z + 0.2);
  }
  // merry-go-round
  cyl(-26.2, 5.2, 1.15, 0.22, 0.32, C.red, 20); cyl(-26.2, 5.2, 0.12, 0, 0.95, C.metal, 8);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, x = -26.2 + Math.cos(a) * 1.05, z = 5.2 + Math.sin(a) * 1.05; bar([x, 0.32, z], [x, 0.92, z], 0.025, C.blue, 'paint'); bar([x, 0.92, z], [-26.2, 0.95, 5.2], 0.02, C.blue, 'paint'); }
  solid(-27.4, 4, -25, 6.4);
  for (const [x, z] of [[-19, 16.6], [-36, 16.6]]) pot(x, z);
  sign('खेल क्षेत्र', 'Play area', -18.6, 1.9, 4, Math.PI / 2, { wide: 1.8, posts: true });

  // ---- courtyard ----------------------------------------------------------
  flat(-6, -42, 2, -26, 0.03, C.grass); flat(10, -30, 16, -16, 0.03, C.grass);
  for (const [x, z] of [[-4, -40], [-1, -29], [13, -28], [14, -18]]) pot(x, z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xe9cfdc, roughness: 0.7, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }));
  dome.position.set(8, 6, -34); dome.scale.y = 0.6; scene.add(dome);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const at = (t) => [8 + Math.cos(a) * 7 * Math.cos(t), 6 + Math.sin(t) * 4.2, -34 + Math.sin(a) * 7 * Math.cos(t)];
    for (let j = 0; j < 7; j++) bar(at((j * Math.PI) / 14), at(((j + 1) * Math.PI) / 14), 0.045, C.drum, 'paint');
  }
  const ring = new THREE.TorusGeometry(7, 0.09, 8, 48); ring.rotateX(Math.PI / 2); ring.translate(8, 6, -34); push(ring, C.metal);
  for (const [x, z] of [[3, -39], [13, -39], [3, -29], [13, -29]]) { cyl(x, z, 0.2, 0, 6.4, C.metal); solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2); }
  for (const z of [-22, -41]) { box(-2, z, 1, z + 0.6, 0.35, 0.5, C.wood); box(-1.8, z + 0.1, 0.8, z + 0.5, 0, 0.35, C.metal); solid(-2, z, 1, z + 0.6); }
  sign('आँगन', 'Courtyard', -5.2, 1.9, -22, 0, { wide: 1.8, posts: true });
  box(-3.2, -24.2, -2.8, -23.8, 0, 2.3, C.white); box(-3.25, -24.25, -2.75, -23.75, 2.3, 2.45, C.green); solid(-3.2, -24.2, -2.8, -23.8);
  lettering(['MAY', 'PEACE', 'PREVAIL', 'ON', 'EARTH'], -3, 1.35, -23.78, 0.38, 1.7, 0, { fg: '#14532d', size: 40, w: 128, h: 572 });

  // ---- west wing: classroom and library ----------------------------------
  block(-38, -46, -28, -10, 7.6, { solar: true });
  room(-28, -24, -14, -10, 'e', -17);
  room(-28, -46, -14, -24, 'e', -34);
  // https://www.dpsvaranasi.com/facilities/academic_facilities confirms
  // smart classrooms and a library. Frames, finishes and light spill are guesses.
  for (const z of [-17, -34]) {
    for (const edge of [z - 1.57, z + 1.57]) {
      box(-14.29, edge - 0.07, -13.94, edge + 0.07, 0.08, 2.8, C.wood2);
    }
    box(-14.29, z - 1.64, -13.93, z + 1.64, 2.8, 2.9, C.wood2);
    box(-14, z - 1.8, -13.53, z + 1.8, 3.75, 3.84, C.wall);
    box(-13.83, z - 0.66, -13.71, z + 0.66, 3.71, 3.75, 0xfffdf2, 'lamp');
    halo(-13.77, z, 3.745, 0.24, 1.15, 0.4);
    halo(-13.65, z, 0.095, 1.15, 1.55, 0.16);
  }
  sign('स्मार्ट कक्षा', 'Smart classroom', -13.95, 3.25, -17, Math.PI / 2);
  sign('पुस्तकालय', 'Library', -13.95, 3.25, -34, Math.PI / 2);
  // classroom: screen between a chalkboard and a bulletin board, dual desks
  flat(-27.7, -23.7, -14.3, -10.3, 0.08, C.tile);
  onWall('e', -27.68, -19.2, -14.8, 0.9, 2.8, C.dark, 0.08);
  plate(['Protecting our Earth', 'हमारी धरती'], -27.56, 1.85, -17, 4.1, 1.7, Math.PI / 2, { bg: '#10131a', fg: '#d7f0ff' });
  onWall('e', -27.68, -14.5, -10.8, 0.9, 2.8, C.board);
  plate(['Strategy · Vocabulary · Reflection'], -27.6, 2.6, -12.65, 3.5, 0.34, Math.PI / 2, { bg: '#24503a', fg: '#eef6ee' });
  onWall('e', -27.68, -22.6, -19.6, 1.0, 2.7, C.beige);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) onWall('e', -27.68, -22.4 + i * 0.7, -21.9 + i * 0.7, 1.2 + j * 0.7, 1.7 + j * 0.7, [C.white, C.pink, C.water, C.yellow][(i + j) % 4], 0.07);
  for (const x of [-24.5, -20.5, -16.8]) pane('s', -23.68, x, 1.5);
  box(-27.6, -10.9, -26.9, -10.35, 0, 2.1, C.red); box(-27.62, -10.92, -26.88, -10.33, 2.1, 2.18, C.wood); solid(-27.6, -10.9, -26.9, -10.35);
  table(-26.4, -13.4, -25.4, -12.0);
  for (let x = -23.4; x <= -18; x += 1.8) for (const z of [-21.8, -19.5, -14.5, -12.2]) {
    table(x - 0.3, z - 0.75, x + 0.3, z + 0.75, 0.74, C.beige);
    for (const d of [-0.38, 0.38]) chair(x + 0.7, z + d, C.wood, 'e');
  }
  for (const x of [-24, -19]) { fan(x, -17); tube(x, -21); tube(x, -13); }

  // The same school page lists Chromebooks. These three desks, screen
  // contents and device dimensions are guesses, matched to the typing poses.
  for (const [x, z] of [[-21.6, -19.88], [-21.6, -12.58], [-23.4, -19.88]]) {
    box(x + 0.04, z - 0.16, x + 0.29, z + 0.16, 0.741, 0.755, C.frame);
    box(x + 0.06, z - 0.145, x + 0.2, z + 0.145, 0.755, 0.759, C.dark);
    box(x + 0.03, z - 0.16, x + 0.045, z + 0.16, 0.75, 0.96, C.dark);
    box(x + 0.045, z - 0.146, x + 0.048, z + 0.146, 0.77, 0.945, 0xbadcf5, 'plain');
  }

  // library: tall open shelves, portrait panels above, reading tables, magazine rack
  flat(-27.7, -45.7, -14.3, -24.3, 0.08, C.tile);
  const spines = [0x8c4038, 0x3c5a7c, 0x4c6b4a, 0xc29a4a, 0x6e3844, 0xd8d0bc, 0x45464c, 0x9a7256];
  function shelf(x1, z1, x2, z2, [back, post, board] = [C.beige, C.wood, C.wood2]) {
    box(x1, z1, x2, z2, 0, 2.4, back); solid(x1, z1, x2, z2);
    const alongX = x2 - x1 > z2 - z1;
    const len = alongX ? x2 - x1 : z2 - z1;
    for (let lv = 0; lv < 4; lv++) {
      const y = 0.15 + lv * 0.56;
      for (let p = 0.12, i = lv * 3; p < len - 0.2; i++) {
        const w = 0.05 + ((i * 37) % 7) * 0.012, tall = 0.3 + ((i * 53) % 9) * 0.015, col = spines[(i * 5 + lv) % spines.length];
        if (alongX) box(x1 + p, z1 - 0.04, x1 + p + w, z2 + 0.04, y, y + tall, col, 'plain');
        else box(x1 - 0.04, z1 + p, x2 + 0.04, z1 + p + w, y, y + tall, col, 'plain');
        p += w + ((i * 29) % 23 === 0 ? 0.16 : 0.008);
      }
      if (alongX) box(x1, z1 - 0.07, x2, z2 + 0.07, y - 0.05, y, board); else box(x1 - 0.07, z1, x2 + 0.07, z2, y - 0.05, y, board);
    }
    // wooden uprights and a crown, so the shelves read as glass-fronted cabinets
    for (let p = 0; p <= len - 0.08; p += (len - 0.08) / Math.max(1, Math.round(len / 1.5))) {
      if (alongX) box(x1 + p, z1 - 0.07, x1 + p + 0.08, z2 + 0.07, 0, 2.4, post);
      else box(x1 - 0.07, z1 + p, x2 + 0.07, z1 + p + 0.08, 0, 2.4, post);
    }
    box(x1 - 0.08, z1 - 0.08, x2 + 0.08, z2 + 0.08, 2.4, 2.55, post);
  }
  shelf(-27.6, -44, -27.1, -26);
  shelf(-26, -45.6, -16, -45.1);
  shelf(-26, -24.9, -16, -24.4, [0x3f8f34, 0x4fae3d, 0x58b845]);
  for (let z = -43.6; z < -26.6; z += 1.3) { onWall('e', -27.68, z, z + 0.9, 2.6, 3.3, C.wood2); onWall('e', -27.68, z + 0.08, z + 0.82, 2.68, 3.22, C.frame, 0.07); }
  for (const z of [-40, -35.5, -31]) {
    table(-23.5, z - 0.9, -19.5, z + 0.9);
    for (const x of [-22.6, -20.4]) for (const d of [-1, 1]) chair(x, z + d * 1.33, C.frame, d > 0 ? 's' : 'n');
  }
  // magazine rack: thin shelves on two end frames
  for (const z of [-28.95, -26.65]) { bar([-17.55, 0, z], [-17.55, 1.3, z], 0.025, C.wood2, 'wood', 8); bar([-16.75, 0, z], [-16.75, 0.6, z], 0.025, C.wood2, 'wood', 8); bar([-17.55, 1.3, z], [-16.75, 0.6, z], 0.02, C.wood2, 'wood', 8); }
  for (let k = 0; k < 3; k++) {
    const x = -17.55 + k * 0.27, y = 1.05 - k * 0.3;
    box(x, -28.95, x + 0.25, -26.65, y, y + 0.025, C.wood2);
    for (let i = 0; i < 5; i++) box(x + 0.02, -28.88 + i * 0.45, x + 0.23, -28.52 + i * 0.45, y + 0.025, y + 0.04, spines[(i + k) % spines.length], 'plain');
  }
  contact(-17.6, -29, -16.7, -26.6);
  solid(-17.6, -29, -16.7, -26.6);
  for (const z of [-40, -32]) { fan(-21, z); tube(-24, z); tube(-18, z); }

  // ---- east wing: science and computer labs -------------------------------
  block(36, -46, 46, -10, 7.6, { solar: true });
  room(22, -28, 36, -10, 'w', -19);
  room(22, -46, 36, -28, 'w', -37);
  sign('विज्ञान लैब', 'Science lab', 21.95, 3.25, -19, -Math.PI / 2);
  sign('कंप्यूटर लैब', 'Computer lab', 21.95, 3.25, -37, -Math.PI / 2);
  flat(22.3, -27.7, 35.7, -10.3, 0.08, C.tile);
  band(22, -28, 36, -10, 'w', -19);
  for (const x of [26, 29.5, 33]) { onWall('n', -10.32, x, x + 1.3, 1.45, 2.9, C.dark, 0.04); onWall('n', -10.32, x + 0.6, x + 0.68, 1.6, 2.7, 0xc97b68, 0.06); for (const y of [1.9, 2.2, 2.5]) onWall('n', -10.32, x + 0.3, x + 1.0, y, y + 0.05, C.lining, 0.06); }
  { // skeleton on a stand
    const x = 34.4, z = -16.3, bone = 0xf6efd8;
    cyl(x, z + 0.18, 0.03, 0, 2.0, C.dark, 6); cyl(x, z, 0.32, 0.05, 0.1, C.dark, 10);
    for (const dx of [-0.12, 0.12]) cyl(x + dx, z, 0.035, 0.1, 0.95, bone, 6);
    box(x - 0.18, z - 0.08, x + 0.18, z + 0.08, 0.93, 1.05, bone);
    cyl(x, z, 0.04, 1.05, 1.68, bone, 6);
    for (let k = 0; k < 4; k++) box(x - 0.2 + k * 0.01, z - 0.11, x + 0.2 - k * 0.01, z + 0.07, 1.22 + k * 0.11, 1.26 + k * 0.11, bone);
    for (const dx of [-0.27, 0.27]) cyl(x + dx, z, 0.03, 0.95, 1.6, bone, 6);
    box(x - 0.28, z - 0.03, x + 0.28, z + 0.03, 1.6, 1.65, bone);
    const skull = new THREE.IcosahedronGeometry(0.15, 1); skull.translate(x, 1.86, z); push(skull, bone);
    for (const dx of [-0.06, 0.06]) box(x + dx - 0.025, z - 0.16, x + dx + 0.025, z - 0.13, 1.86, 1.9, C.dark);
    solid(x - 0.35, z - 0.35, x + 0.35, z + 0.35);
  }
  for (const z of [-24.5, -19, -13.5]) {
    // white tiled island with a raised reagent shelf, taps and a sink
    box(27, z - 0.8, 33, z + 0.8, 0, 0.9, C.lining); box(26.9, z - 0.85, 33.1, z + 0.85, 0.9, 0.97, C.white); solid(27, z - 0.8, 33, z + 0.8);
    for (const x of [27.6, 30, 32.4]) box(x, z - 0.04, x + 0.06, z + 0.04, 0.97, 1.45, C.metal);
    box(27.5, z - 0.16, 32.5, z + 0.16, 1.4, 1.46, C.wood);
    for (let x = 27.9; x < 32.4; x += 0.55) cyl(x, z, 0.08, 1.46, 1.74, [C.water, C.brass, C.white, C.maroon][Math.round(x * 2) % 4], 8, 0.06);
    for (const x of [28.6, 31.4]) { box(x - 0.25, z + 0.35, x + 0.25, z + 0.7, 0.975, 0.985, C.dark); cyl(x, z + 0.28, 0.03, 0.97, 1.25, C.brass, 6); box(x - 0.03, z + 0.26, x + 0.03, z + 0.46, 1.22, 1.27, C.brass); }
  }
  for (const x of [28.2, 30.4]) { // microscopes and specimen jars, biology side
    box(x, -14.2, x + 0.25, -13.85, 0.97, 1.02, C.dark); box(x + 0.17, -14.08, x + 0.23, -13.98, 1.02, 1.3, C.dark); box(x + 0.02, -14.1, x + 0.2, -13.96, 1.27, 1.34, C.metal);
    cyl(x + 0.8, -14.1, 0.09, 0.97, 1.32, 0xd9e8d0, 10);
  }
  onWall('w', 35.68, -23, -15, 0.9, 2.7, C.board);
  box(28, -27.68, 31, -27.2, 0, 2, C.yellow); for (const y of [0.6, 1.2, 1.8]) box(28.05, -27.3, 30.95, -27.1, y, y + 0.05, C.wood2); solid(28, -27.68, 31, -27.1);
  for (const x of [25, 29, 33]) pane('n', -10.32, x, 1.6);
  for (const z of [-22, -16]) { bar([22.4, 3.55, z], [35.6, 3.55, z], 0.028, C.red, 'paint', 8); for (let x = 23; x < 35; x += 3) bar([x, 3.55, z], [x, 3.8, z], 0.008, C.metal); } // overhead piping
  for (const x of [27, 32]) { fan(x, -21.7); fan(x, -16.3); }
  flat(22.3, -45.7, 35.7, -28.3, 0.08, C.tile);
  for (const z of [-43, -39, -35, -31]) {
    table(28, z - 0.5, 34, z + 0.5, 0.75, 0xd8c9a2);
    for (const x of [29, 31, 33]) {
      box(x + 0.08, z - 0.45, x + 0.11, z + 0.45, 0.25, 0.71, C.blue);
      rbox(x - 0.075, z - 0.29, x - 0.035, z + 0.29, 0.87, 1.23, C.dark, 0.012);
      build.quad([[x - 0.077, 0.89, z - 0.27], [x - 0.077, 0.89, z + 0.27], [x - 0.077, 1.21, z + 0.27], [x - 0.077, 1.21, z - 0.27]], 0xffffff, 'screen');
      bar([x - 0.04, 0.75, z], [x - 0.04, 0.95, z], 0.025, C.dark, 'paint');
      rbox(x - 0.14, z - 0.11, x + 0.06, z + 0.11, 0.75, 0.765, C.dark, 0.006);
      rbox(x - 0.46, z - 0.23, x - 0.3, z + 0.23, 0.75, 0.772, 0x3b3d42, 0.008);
      for (let k = 0; k < 4; k++) box(x - 0.445 + k * 0.035, z - 0.21, x - 0.42 + k * 0.035, z + 0.21, 0.772, 0.777, 0x6b6e75);
      rbox(x - 0.43, z + 0.3, x - 0.34, z + 0.36, 0.75, 0.785, C.dark, 0.015);
      chair(x - 0.9, z, C.dark, 'w');
    }
  }
  for (const z of [-42.5, -37, -31.5]) pane('w', 35.68, z, 1.8);
  for (const x of [25, 28.2, 31.4]) { onWall('n', -28.32, x, x + 2, 1.3, 2.6, C.frame); onWall('n', -28.32, x + 0.15, x + 1.85, 1.45, 2.45, C.white, 0.07); }
  plate(['COMPUTER LAB-3', 'कंप्यूटर लैब-3'], 21.95, 2.0, -34.6, 1.6, 0.8, -Math.PI / 2, { bg: '#14532d', fg: '#fff' });
  for (const x of [27, 32]) { fan(x, -37); tube(x, -42); tube(x, -32); }

  // ---- north block: auditorium and classrooms ------------------------------
  block(-28, -112, -15, -92, 7.6, { solar: true });
  block(-38, -112, -28, -56, 7.6, { solar: true });
  room(-28, -92, -2, -56, 'e', -70, { h: 6.5, upper: 6.5, doorW: 4, floor: C.stage });
  sign('सभागार', 'Auditorium', -1.84, 3.6, -70, Math.PI / 2, { wide: 3 });
  box(-27.7, -84, -22, -60, 0, 0.8, C.wood); solid(-27.7, -84, -22, -60);
  box(-22, -84, -21.9, -60, 0, 0.8, C.wood2);
  box(-27.7, -84, -22, -60, 0.8, 0.815, 0x9a4a2a, 'wood'); // polished boards
  for (const [a, b] of [[-84, -79], [-65, -60]]) for (let z = a; z < b; z += 1.2) box(-27.7, z, -27.3 + (Math.round(z) & 1) * 0.3, z + 0.9, 0.8, 5.0, C.dark);
  const timber = 0xd29b5c;
  for (const z of [-84.6, -60]) box(-22.2, z, -21.95, z + 0.6, 0.8, 5.0, timber);
  box(-27.7, -84.6, -21.9, -59.4, 5.0, 5.5, timber);
  box(-21.92, -84, -21.86, -60, 4.3, 5.05, C.red);
  for (let z = -83.8; z < -60.2; z += 0.55) box(-21.9, z, -21.84, z + 0.4, 4.12 - (Math.round(z / 0.55) % 4 ? 0 : 0.18), 4.3, C.white);
  lettering(['DPS Varanasi'], -27.56, 2.9, -72, 11, 3.2, Math.PI / 2, { bg: '#f7f7f2', fg: '#14532d', size: 90 });
  // outside of the hall: teal band, pediment and crest, as on the real building
  box(-2.02, -92, -1.9, -56, 4.4, 5.9, C.teal);
  const ped = new THREE.CylinderGeometry(1, 1, 0.3, 3);
  ped.rotateZ(Math.PI / 2); ped.rotateX(-Math.PI / 2); ped.scale(1, 1.5, 9); ped.translate(-2.1, 7.3, -70); push(ped, C.wall);
  const crest = new THREE.TorusGeometry(0.55, 0.11, 6, 18); crest.rotateY(Math.PI / 2); crest.translate(-1.9, 7.3, -70); push(crest, C.green);
  for (let x = -19; x <= -6; x += 1.7) for (let z = -88; z <= -59; z += 0.72) {
    if (Math.abs(z + 70) < 1.8) continue; // aisle from the door
    rbox(x - 0.26, z - 0.27, x + 0.18, z + 0.27, 0.4, 0.5, 0x84403a, 0.05, 'fabric');
    rbox(x + 0.16, z - 0.28, x + 0.3, z + 0.28, 0.48, 1.04, 0x84403a, 0.07, 'fabric');
    box(x - 0.22, z + 0.29, x + 0.22, z + 0.34, 0.6, 0.65, C.wood2);
    box(x - 0.02, z + 0.29, x + 0.08, z + 0.34, 0.06, 0.6, C.dark);
  }
  solid(-19.4, -88.4, -5.6, -72); solid(-19.4, -68, -5.6, -58.6);

  for (const x of [-20, -15, -10, -5]) for (const z of [-86, -78, -70, -62]) { cyl(x, z, 0.18, 6.46, 6.49, 0xfffdf2, 16, 0.18, 'lamp'); halo(x, z, 6.495, 0.8, 0.8); }

  // ---- amphitheatre ---------------------------------------------------------
  // curved steps and a green stage, as in the school website's photo
  const hub = [14, -93];
  function arc(r1, r2, from, to, y, high, color, kind) { // angles either side of due south
    const a0 = -Math.PI / 2 + from, a1 = -Math.PI / 2 + to;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, r2, a0, a1, false);
    shape.absarc(0, 0, r1, a1, a0, true);
    const g = new THREE.ExtrudeGeometry(shape, { depth: high, bevelEnabled: false, curveSegments: 14 });
    g.rotateX(-Math.PI / 2); g.translate(hub[0], y, hub[1]);
    push(g, color, kind);
  }
  for (let i = 0; i < 4; i++) {
    const r = 6.4 + i * 1.9, h = 0.17 + i * 0.17;
    for (const [from, to] of [[-0.8, -0.07], [0.07, 0.8]]) { // centre aisle
      arc(r, r + 1.9, from, to, 0, h, 0xd5d1c6, 'concrete');
      arc(r + 0.75, r + 1.9, from, to, h, 0.02, 0x5fa35a, 'grass');
    }
  }
  arc(0.05, 4.2, -Math.PI / 2, Math.PI / 2, 0, 0.4, 0xd5d1c6, 'concrete');
  arc(0.05, 3.8, -Math.PI / 2, Math.PI / 2, 0.4, 0.02, 0x3f9a5c, 'fabric');
  box(9.8, -95, 18.2, -93, 0, 0.4, 0xd5d1c6); box(10.2, -95, 17.8, -93, 0.4, 0.42, 0x3f9a5c, 'fabric'); solid(9.8, -95, 18.2, -89);
  box(5, -95.3, 23, -95, 0, 3.4, C.wall); solid(5, -95.3, 23, -95);
  // black chess-piece silhouettes
  for (const [i, x] of [6.6, 8.6, 10.6, 17.4, 19.4, 21.4].entries()) {
    const z = -94.98;
    box(x - 0.55, z - 0.02, x + 0.55, z + 0.02, 0.6, 0.8, C.dark);
    const body = new THREE.CylinderGeometry(0.18, 0.42, 1.0, 12); body.scale(1, 1, 0.06); body.translate(x, 1.3, z); push(body, C.dark);
    box(x - 0.34, z - 0.02, x + 0.34, z + 0.02, 1.78, 1.9, C.dark);
    const head = new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16); head.rotateX(Math.PI / 2); head.translate(x, 2.2, z); push(head, C.dark);
    if (i % 3 === 1) for (const dx of [-0.34, -0.07, 0.2]) box(x + dx, z - 0.02, x + dx + 0.14, z + 0.02, 2.45, 2.72, C.dark);
    if (i % 3 === 2) box(x - 0.06, z - 0.02, x + 0.06, z + 0.02, 2.45, 2.85, C.dark);
  }
  sign('मुक्ताकाश मंच', 'Amphitheatre', 14, 3.0, -94.95, 0, { wide: 2.4 });

  // ---- cafeteria --------------------------------------------------------------
  room(30, -80, 50, -56, 'w', -68, { h: 4.2, upper: 7.6 });
  block(43, -112, 55, -80, 7.6, { solar: true });
  block(30, -92, 43, -80, 7.6);
  block(50, -80, 55, -56, 7.6);
  sign('कैफ़ेटेरिया', 'Cafeteria', 29.95, 3.35, -68, -Math.PI / 2);
  // long pale-green ledge on the far wall with the food-care posters above it
  flat(30.3, -79.7, 49.7, -56.3, 0.08, C.tile);
  onWall('w', 49.68, -77, -59, 0.95, 1.05, C.sage, 0.6); solid(49.1, -77, 49.7, -59);
  onWall('w', 49.68, -79.7, -57.3, 0.05, 0.95, 0xd5d1c6, 0.03);
  for (let k = 0; k < 90; k++) { const z = -79.5 + ((k * 0.618) % 1) * 21.8, y = 0.1 + ((k * 0.4142 + k * k * 0.013) % 1) * 0.78; onWall('w', 49.65, z, z + 0.07, y, y + 0.05, k % 2 ? C.paving2 : C.wood2, 0.012); }
  onWall('w', 49.68, -78, -58, 1.45, 1.52, C.metal);
  const posters = [['Respect food', 'भोजन का सम्मान'], ["Don't waste food", 'खाना बर्बाद न करें'], ['Finish your plate', 'थाली साफ़ रखें'], ['Stop waste', 'बर्बादी रोकें']];
  posters.forEach((t, i) => plate(t, 49.6, 2.4, -73.5 + i * 3.6, 2.4, 1.4, -Math.PI / 2, { bg: i % 2 ? '#f3e6c8' : '#5a3a24', fg: i % 2 ? '#5a3a24' : '#f3e6c8' }));
  onWall('w', 49.68, -78.8, -77.8, 2.0, 2.5, C.dark, 0.15); // insect catcher
  for (const y of [0.5, 1.2, 1.9]) box(47.6, -57.2, 49.6, -56.5, y, y + 0.05, C.dark); // metal rack
  for (const x of [47.6, 49.55]) box(x, -57.2, x + 0.05, -56.5, 0, 2.2, C.dark); solid(47.6, -57.2, 49.6, -56.5);
  for (const [x, z] of [[36, -75], [40, -75], [44, -75], [36, -63], [40, -63], [44, -63], [41, -68]]) {
    table(x - 0.8, z - 1.6, x + 0.8, z + 1.6, 0.75, 0xeee3a8);
    box(x - 0.8, z - 1.6, x + 0.8, z + 1.6, 0.675, 0.71, 0xd9c479);
    for (const dz of [-1, 0, 1]) { chair(x - 1.3, z + dz, C.orange, 'w'); chair(x + 1.3, z + dz, C.orange, 'e'); }
  }

  for (const x of [34, 40, 46]) for (const z of [-75, -68, -61]) { box(x - 0.6, z - 0.06, x + 0.6, z + 0.06, 4.14, 4.19, 0xfffdf2, 'lamp'); halo(x, z, 4.195, 1.3, 0.6); }

  // ---- tinkering lab (sample room) ---------------------------------------------
  room(-15, -112, -2, -92, 'e', -102);
  sign('टिंकरिंग लैब', 'Tinkering lab', -1.84, 3.25, -102, Math.PI / 2);
  flat(-14.7, -111.7, -2.3, -92.3, 0.08, C.tile);
  onWall('e', -14.68, -108, -96, 0.95, 2.6, 0xc9a878, 0.04); // pegboard with tools
  for (let z = -107.5, i = 0; z < -96.5; z += 0.85, i++) {
    onWall('e', -14.68, z, z + 0.08, 1.3, 2.2, i % 2 ? C.dark : C.metal, 0.08);
    onWall('e', -14.68, z - 0.1, z + 0.18, i % 3 ? 2.2 : 1.15, i % 3 ? 2.34 : 1.3, i % 2 ? C.red : C.blue, 0.09);
  }
  for (const z of [-108, -96.5]) {
    table(-12, z - 0.8, -6, z + 0.8, 0.85, C.wood);
    for (const x of [-11, -9, -7]) { cyl(x, z + (z < -102 ? 1.4 : -1.4), 0.2, 0.55, 0.62, C.teal, 14); cyl(x, z + (z < -102 ? 1.4 : -1.4), 0.04, 0, 0.55, C.metal, 8); }
    for (const x of [-11.2, -7.4]) { // small 3D printers
      for (const dx of [0, 0.5]) for (const dz of [-0.25, 0.25]) box(x + dx, z + dz, x + dx + 0.04, z + dz + 0.04, 0.85, 1.4, C.dark);
      box(x, z - 0.25, x + 0.54, z + 0.29, 1.36, 1.4, C.dark); box(x + 0.05, z - 0.2, x + 0.49, z + 0.24, 0.85, 0.9, C.metal); box(x + 0.2, z - 0.06, x + 0.34, z + 0.08, 1.14, 1.24, C.orange);
    }
    rbox(-9.5, z - 0.2, -8.8, z + 0.2, 0.92, 1.1, C.yellow, 0.05); // a small wheeled robot
    for (const x of [-9.4, -8.9]) for (const dz of [-0.24, 0.24]) { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14); g.rotateX(Math.PI / 2); g.translate(x, 0.94, z + dz); push(g, C.dark); }
  }
  plate(['Think · Make · Test', 'सोचो · बनाओ · परखो'], -8.5, 2.5, -111.66, 4.2, 1.2, 0, { bg: '#14532d', fg: '#fff' });
  for (const x of [-11.5, -6]) pane('n', -92.32, x, 1.6);
  for (const x of [-11, -6]) { fan(x, -102); tube(x, -108); tube(x, -96); }

  // ---- STEM and language labs (sample room) -------------------------------------
  room(30, -112, 43, -92, 'w', -102);
  sign('STEM · भाषा लैब', 'STEM · Language labs', 29.95, 3.25, -102, -Math.PI / 2);
  flat(30.3, -111.7, 42.7, -92.3, 0.08, C.tile);
  for (const z of [-109.6, -106.4]) { // language booths with screens and headphones
    table(33, z - 0.4, 41, z + 0.4, 0.75, C.lining);
    for (let x = 33.7; x < 41; x += 1.75) {
      box(x - 0.85, z - 0.4, x - 0.81, z + 0.4, 0.75, 1.2, C.sage);
      rbox(x - 0.3, z - 0.3, x + 0.3, z - 0.26, 0.9, 1.25, C.dark, 0.012); box(x - 0.03, z - 0.3, x + 0.03, z - 0.27, 0.75, 0.9, C.dark);
      const band = new THREE.TorusGeometry(0.09, 0.015, 6, 14, Math.PI); band.translate(x + 0.45, 0.8, z + 0.1); push(band, C.dark);
      for (const dx of [-0.09, 0.09]) rbox(x + 0.45 + dx - 0.03, z + 0.06, x + 0.45 + dx + 0.03, z + 0.14, 0.76, 0.84, C.dark, 0.02);
      chair(x, z + 0.95, C.blue, 's');
    }
  }
  for (const x of [34.5, 39]) { // science tables with a globe and a molecule model
    table(x - 1.4, -97, x + 1.4, -95.4, 0.8, C.wood);
    const globe = new THREE.SphereGeometry(0.22, 20, 14); globe.translate(x - 0.7, 1.16, -96.2); push(globe, C.blue);
    cyl(x - 0.7, -96.2, 0.14, 0.8, 0.84, C.dark, 14); cyl(x - 0.7, -96.2, 0.02, 0.84, 0.95, C.brass, 8);
    const atoms = [[0.6, 1.15, 0], [0.35, 0.95, 0.2], [0.9, 0.98, -0.15], [0.62, 1.42, 0.05]];
    atoms.forEach(([dx, y, dz], i) => { const a = new THREE.SphereGeometry(i ? 0.07 : 0.1, 14, 10); a.translate(x + dx, y, -96.2 + dz); push(a, [C.dark, C.red, C.white, C.red][i]); if (i) bar([x + 0.6, 1.15, -96.2], [x + dx, y, -96.2 + dz], 0.015, C.metal); });
    bar([x + 0.6, 0.8, -96.2], [x + 0.6, 1.15, -96.2], 0.015, C.metal);
  }
  plate(['Science · Technology · Language', 'विज्ञान · तकनीक · भाषा'], 42.66, 2.4, -102, 4.6, 1.2, -Math.PI / 2, { bg: '#f3e6c8', fg: '#5a3a24' });
  for (const x of [33.5, 39.5]) pane('n', -92.32, x, 1.6);
  for (const x of [34, 39]) { fan(x, -102); tube(x, -108); tube(x, -96); }

  // ---- indoor sports hall ----------------------------------------------------
  room(66, -86, 92, -58, 's', 79, { h: 5.6, upper: 5.6, doorW: 4, floor: C.court, wall: C.drum });
  for (const r of [[66.3, -85.7, 91.7, -85.66], [66.3, -85.7, 66.34, -58.3], [91.66, -85.7, 91.7, -58.3], [66.3, -58.34, 77, -58.3], [81, -58.34, 91.7, -58.3]]) box(...r, 0, 2.4, 0x3f9963);
  const vault = new THREE.CylinderGeometry(13.3, 13.3, 28, 24, 1, true, -Math.PI / 2, Math.PI);
  vault.rotateX(-Math.PI / 2); vault.scale(1, 0.25, 1); vault.translate(79, 5.8, -72); push(vault, C.roof);
  sign('इंडोर खेल', 'Indoor sports', 79, 3.7, -57.95, 0, { wide: 3 });
  // badminton court, table-tennis tables, chess corner
  for (const [a, b, c, d] of [[75, -83, 83, -82.9], [75, -65.1, 83, -65], [75, -83, 75.1, -65], [82.9, -83, 83, -65], [78.95, -83, 79.05, -65]]) flat(a, b, c, d, 0.09, C.white);
  // badminton net: two posts, a white tape on top and an open mesh
  for (const x of [74.95, 82.95]) cyl(x + 0.05, -74, 0.05, 0, 1.62, C.dark, 8);
  box(75, -74.02, 83, -73.98, 1.48, 1.55, C.white);
  for (let y = 0.85; y < 1.48; y += 0.16) box(75, -74.01, 83, -73.99, y, y + 0.015, C.metal);
  for (let x = 75.2; x < 83; x += 0.2) box(x, -74.01, x + 0.015, -73.99, 0.85, 1.48, C.metal);
  solid(75, -74.1, 83, -73.9);
  for (let x = 68.5; x < 91; x += 3.5) onWall('s', -85.66, x, x + 0.1, 2.4, 5.6, C.metal, 0.04);
  for (let z = -83; z < -59; z += 3.5) { onWall('e', 66.34, z, z + 0.1, 2.4, 5.6, C.metal, 0.04); onWall('w', 91.66, z, z + 0.1, 2.4, 5.6, C.metal, 0.04); }
  for (const [x, z] of [[68, -80], [68, -73], [86, -80], [86, -73]]) { table(x, z, x + 4, z + 2.2, 0.76, C.blue); box(x + 1.95, z - 0.1, x + 2.05, z + 2.3, 0.76, 0.93, C.white); }
  for (const x of [69, 72.5, 85.5, 89]) {
    table(x - 0.6, -65, x + 0.6, -63.8, 0.72, C.lining);
    flat(x - 0.4, -64.8, x + 0.4, -64.0, 0.73, C.carpet);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) & 1) flat(x - 0.4 + i * 0.1, -64.8 + j * 0.1, x - 0.3 + i * 0.1, -64.7 + j * 0.1, 0.736, C.white);
    chair(x - 1, -64.4, C.dark, 'w'); chair(x + 1, -64.4, C.dark, 'e');
  }
  for (const x of [74.2, 83.8]) { // umpire chairs beside the net
    for (const dx of [-0.3, 0.25]) for (const dz of [-0.3, 0.25]) box(x + dx, -74 + dz, x + dx + 0.05, -74 + dz + 0.05, 0, 1.7, C.dark);
    box(x - 0.35, -74.35, x + 0.35, -73.65, 1.3, 1.4, C.white); box(x - 0.35, -74.35, x + 0.35, -74.27, 1.4, 2.0, C.white); solid(x - 0.35, -74.35, x + 0.35, -73.65);
  }
  plate(['Do not touch the net', 'नेट न छुएँ'], 74.2, 1.1, -73.6, 0.8, 0.45);
  onWall('s', -85.66, 77.6, 80.4, 0, 2.5, C.white, 0.06); onWall('s', -85.66, 78.97, 79.03, 0, 2.5, C.metal, 0.09); onWall('s', -85.66, 77.6, 80.4, 2.6, 3.2, 0xbfdde6, 0.06);
  for (const x of [68, 74, 84, 90]) for (const z of [-78, -66]) { box(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 5.45, 5.55, 0xfffdf2, 'lamp'); halo(x, z, 5.595, 1.2, 1.2); } // high-bay lights

  // ---- playground --------------------------------------------------------------
  flat(78, -28, 81, -8, 0.05, C.soil);
  for (let z = -46; z <= 8; z += 6) {
    if (Math.abs(z + 2) < 3) continue; // flag
    cyl(55.2, z, 0.28, 0, 0.9, C.red, 14, 0.23); bar([55.2, 0.9, z], [55.2, 6.2, z], 0.2, 0xa79c88, 'bark', 12, 0.13);
    for (let y = 1.2; y < 6; y += 0.35) cyl(55.2, z, 0.215 - y * 0.012, y, y + 0.05, 0x8f8471, 12, 0.21 - y * 0.012, 'bark');
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + z, ux = Math.cos(a), uz = Math.sin(a), lift = 0.5 + (k % 3) * 0.3;
      const spine = [[0, 6.2], [1.2, 6.2 + lift], [2.5, 5.7 + lift * 0.3]];
      for (let j = 0; j < 2; j++) {
        const p = (i, w) => [55.2 + ux * spine[i][0] - uz * w, spine[i][1], z + uz * spine[i][0] + ux * w];
        const g = new THREE.BufferGeometry();
        const a1 = p(j, -0.55), b1 = p(j + 1, -0.55), c1 = p(j + 1, 0.55), d1 = p(j, 0.55);
        g.setAttribute('position', new THREE.Float32BufferAttribute([...a1, ...b1, ...c1, ...a1, ...c1, ...d1], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([j / 2, 0, (j + 1) / 2, 0, (j + 1) / 2, 1, j / 2, 0, (j + 1) / 2, 1, j / 2, 1], 2));
        g.computeVertexNormals();
        build.add(g, 0x6f9a3d, 'frond');
      }
    }
    solid(54.95, z - 0.25, 55.45, z + 0.25);
  }
  for (const z of [-27.5, -8.6]) for (const x of [79.1, 79.45, 79.8]) box(x, z, x + 0.08, z + 0.08, 0, 0.75, C.white);
  for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; cyl(79.5 + Math.cos(a) * 22, -18 + Math.sin(a) * 28, 0.2, 0, 0.12, C.white, 6); }
  function goal(x, z1, z2) {
    for (const z of [z1, z2]) box(x, z, x + 0.14, z + 0.14, 0, 2.4, C.white);
    box(x, z1, x + 0.14, z2 + 0.14, 2.4, 2.54, C.white);
    solid(x, z1, x + 0.14, z1 + 0.14); solid(x, z2, x + 0.14, z2 + 0.14);
  }
  flat(96, 8, 122, 46, 0.06, 0x2f8f5b); // futsal (position is a guess)
  for (const z of [8, 26.9, 45.8]) flat(96, z, 122, z + 0.2, 0.08, C.white);
  for (const x of [96, 121.8]) flat(x, 8, x + 0.2, 46, 0.08, C.white);
  goal(101, 20, 25); goal(118, 20, 25);
  sign('खेल का मैदान', 'Playground', 57, 2, -20, -Math.PI / 2, { posts: true });
  sign('फ़ुटसल', 'Futsal', 93.5, 1.9, 27, -Math.PI / 2, { wide: 1.8, posts: true });
  // flag
  cyl(58, -2, 0.1, 0, 9, C.metal); solid(57.8, -2.2, 58.2, -1.8);
  box(58.1, -2.04, 60.5, -1.96, 8.3, 8.8, 0xff9933); box(58.1, -2.04, 60.5, -1.96, 7.8, 8.3, C.white); box(58.1, -2.04, 60.5, -1.96, 7.3, 7.8, 0x138808);

  // ---- swimming pool (location is a guess) ------------------------------------
  flat(80, -132, 112, -101, 0.04, C.paving);
  flat(84, -128, 108, -106, 0.06, 0x3d8fa8, 'tile');
  solid(84, -128, 108, -106);
  for (const [x1, z1, x2, z2, col] of [[87, -125, 92, -120, 0x6fc3a0], [94, -116, 100, -110, 0x8fc8d8], [101, -124, 105, -118, 0xe3c65a], [89, -113, 93, -109, 0xd99a5a]]) flat(x1, z1, x2, z2, 0.075, col); // shapes on the pool floor
  for (let z = -124.5; z < -108; z += 3.7) {
    for (let x = 84.1, k = 0; x < 107.6; x += 0.5, k++) box(x, z, x + 0.46, z + 0.09, 0.07, 0.12, k < 4 || k > 42 ? C.red : (k >> 1) & 1 ? 0x2f6fae : C.white);
  }
  for (let z = -126.4; z < -108; z += 3.1) box(108.3, z, 109.2, z + 0.8, 0.04, 0.55, C.white); // starting blocks
  for (const z of [-126, -108.2]) for (const dz of [0, 0.5]) { box(84.0, z + dz, 84.08, z + dz + 0.06, 0.04, 0.95, C.metal); box(83.6, z + dz, 84.08, z + dz + 0.06, 0.89, 0.95, C.metal); }
  for (const [a, b, c, d] of [[80, -133, 112, -132.7], [80, -132, 80.3, -100], [80, -100.3, 92, -100], [98, -100.3, 112, -100]]) {
    box(a, b, c, d, 0, 0.8, C.wall2); solid(a, b, c, d);
    const len = Math.max(c - a, d - b), alongX = c - a > d - b; // railing posts
    for (let k = 0; k < len; k += 0.6) box(alongX ? a + k : a, alongX ? b : b + k, (alongX ? a + k : a) + 0.05, (alongX ? b : b + k) + 0.05, 0.8, 1.4, C.dark);
    box(a, b, c, d, 1.4, 1.46, C.dark);
  }
  // painted mural wall on the right: waves and fish
  box(111.7, -132, 112, -100, 0, 3.2, C.water, 'plain'); solid(111.7, -132, 112, -100);
  for (let z = -131.5; z < -101; z += 2.2) {
    onWall('w', 111.7, z, z + 1.8, 0.5 + (Math.round(z) & 1) * 0.3, 0.8 + (Math.round(z) & 1) * 0.3, C.white, 0.04);
    const col = [C.orange, C.yellow, C.pink, C.green][Math.abs(Math.round(z)) % 4], y = 1.5 + (Math.abs(Math.round(z * 3)) % 3) * 0.4;
    onWall('w', 111.7, z + 0.4, z + 1.1, y, y + 0.4, col, 0.05); onWall('w', 111.7, z + 1.1, z + 1.35, y + 0.1, y + 0.3, col, 0.05); onWall('w', 111.7, z + 1.35, z + 1.55, y - 0.02, y + 0.42, col, 0.05);
  }
  // white tensile canopy on steel columns
  const canopy = new THREE.CylinderGeometry(17, 17, 28, 32, 1, true, -Math.PI / 3, (2 * Math.PI) / 3);
  canopy.rotateX(-Math.PI / 2); canopy.scale(1, 0.45, 1); canopy.translate(96, 1.0, -117); push(canopy, 0xf2f0ea, 'tent');
  for (const x of [81.6, 110.4]) for (let z = -130; z <= -103; z += 8.7) { cyl(x, z, 0.14, 0, 5, C.metal); solid(x - 0.15, z - 0.15, x + 0.15, z + 0.15); }
  sign('तरणताल', 'Swimming pool', 89, 2.1, -99.4, 0, { posts: true });

  // ---- basketball courts ------------------------------------------------------
  for (const x0 of [40, 56]) {
    flat(x0, -138, x0 + 14, -115, 0.05, 0x8fb9d4, 'court');
    flat(x0 + 4.5, -138, x0 + 9.5, -132, 0.07, 0xc98b8f, 'court'); flat(x0 + 4.5, -121, x0 + 9.5, -115, 0.07, 0xc98b8f, 'court');
    flat(x0, -126.6, x0 + 14, -126.4, 0.08, C.white);
    for (const [z, d] of [[-137.6, 1], [-115.4, -1]]) {
      cyl(x0 + 7, z, 0.12, 0, 3.4, C.metal); solid(x0 + 6.85, z - 0.15, x0 + 7.15, z + 0.15);
      box(x0 + 6.1, z + d * 0.15, x0 + 7.9, z + d * 0.15 + 0.06, 2.9, 4, C.white);
      const hoop = new THREE.TorusGeometry(0.3, 0.035, 6, 16);
      hoop.rotateX(Math.PI / 2); hoop.translate(x0 + 7, 3.05, z + d * 0.55); push(hoop, C.red);
    }
  }
  // fence behind and beside the courts
  for (const [x1, z1, x2, z2] of [[39, -139.3, 71, -139.2], [39, -139.3, 39.1, -115], [70.9, -139.3, 71, -115]]) {
    const alongX = x2 - x1 > z2 - z1, len = alongX ? x2 - x1 : z2 - z1;
    for (let p = 0; p <= len; p += 3) { const x = alongX ? x1 + p : x1, z = alongX ? z1 : z1 + p; box(x, z, x + 0.1, z + 0.1, 0, 3.6, C.blue); }
    for (const y of [1.1, 2.4, 3.5]) box(x1, z1, x2, z2, y, y + 0.07, C.blue);
    for (let p = 0.25; p < len; p += 0.25) { const x = alongX ? x1 + p : x1 + 0.04, z = alongX ? z1 + 0.04 : z1 + p; box(x, z, x + 0.012, z + 0.012, 0.1, 3.5, C.metal); }
    for (let y = 0.35; y < 3.5; y += 0.25) box(alongX ? x1 : x1 + 0.04, alongX ? z1 + 0.04 : z1, alongX ? x2 : x1 + 0.052, alongX ? z1 + 0.052 : z2, y, y + 0.012, C.metal);
    solid(x1, z1, x2, z2);
  }
  sign('बास्केटबॉल', 'Basketball', 39, 2, -112, 0, { posts: true });

  makeWindows();
  const students = addStudents({ scene, build, solid, mobile, hub, interiors });
  build.finish(interiors);
  const effects = {
    pool: { x1: 84, z1: -128, x2: 108, z2: -106, y: 0.09 },
    lawns: [
      { x1: 16, z1: -100, x2: 96, z2: 74, y: -0.03, tone: groundTone }, // field and playground
      { x1: -44, z1: 54, x2: -16, z2: 74, y: -0.03, tone: groundTone },
      { x1: -6, z1: -42, x2: 2, z2: -26, y: 0.03, colour: C.grass }, // courtyard
      { x1: 10, z1: -30, x2: 16, z2: -16, y: 0.03, colour: C.grass },
    ],
    paved, // [x1, z1, x2, z2, height]: grass grows only above these
    avoid: [...blocks, ...interiors, ...colliders],
    trees,
    interiors,
  };
  return { scene, colliders, blocks, effects, people: students.people, crowd: students.crowd };
}
