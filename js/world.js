// Builds the campus. Units are metres; x points east, z points south.
// The outline (gate, buildings, courtyard, field, courts) follows the satellite
// view. Room contents are illustrative.
import * as THREE from 'three';


export const BOUNDS = { x1: -54, x2: 128, z1: -143, z2: 75 };

export function buildWorld(mobile = false) {
  const scene = new THREE.Scene();
  const colliders = []; // [x1, z1, x2, z2]
  const buckets = new Map(); // spatial batches for frustum culling
  const blocks = []; // building footprints, also drawn on the map

  const solid = (x1, z1, x2, z2) => colliders.push([x1, z1, x2, z2]);

  // Reuse one box topology for the thousands of walls, panes and fittings.
  const cube = new THREE.BoxGeometry().toNonIndexed();
  const palette = new Map();
  function box(x1, z1, x2, z2, y1, y2, color) {
    push(cube, color, (x1+x2)/2, (y1+y2)/2, (z1+z2)/2, x2-x1, y2-y1, z2-z1);
  }
  function push(g, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    if (g.index) g = g.toNonIndexed();
    if (g !== cube) {
      // Other shapes already have world-space coordinates.
      g.computeBoundingBox();
    }
    const center = g.boundingBox?.getCenter(new THREE.Vector3());
    const key = color === C.ceiling ? 'ceiling' :
      Math.floor((center?.x ?? x) / 32) + ',' + Math.floor((center?.z ?? z) / 32);
    if (!palette.has(color)) palette.set(color, new THREE.Color(color));
    if (!buckets.has(key)) buckets.set(key, { count: 0, parts: [] });
    const batch = buckets.get(key);
    batch.count += g.attributes.position.count;
    batch.parts.push({ g, color: palette.get(color), x, y, z, sx, sy, sz });
  }
  function cyl(x, z, r, y1, y2, color, seg = 10, rTop = r) {
    const g = new THREE.CylinderGeometry(rTop, r, y2 - y1, seg);
    g.translate(x, (y1 + y2) / 2, z);
    push(g, color);
  }
  const flat = (x1, z1, x2, z2, y, color) => box(x1, z1, x2, z2, y - 0.04, y, color);

  const C = {
    grass: 0x8fb76a, soil: 0xc9b48a, paving: 0xd8d0bd, paving2: 0xb9b09c, road: 0x4a4e52,
    wall: 0xfbf8ee, wall2: 0xe3d6b2, trim: 0xbfae85, glass: 0x26333d, roof: 0xcfc8b8,
    drum: 0xf6f3ea, solar: 0x2b3f5c, wood: 0xa9744f, wood2: 0x7c5436, green: 0x2f6b3c,
    leaf: 0x4f8a3e, leaf2: 0x3d7434, trunk: 0x6b4f34, red: 0xa8382f, yellow: 0xf2b705,
    white: 0xfbfbf8, dark: 0x2e2e33, metal: 0x9aa3a8, blue: 0x2f6fb5, maroon: 0x7a2633,
    water: 0x48b5d6, floor: 0xe8ddc8, court: 0xb4503c, pink: 0xd9a7c4,
    board: 0x24503a, lining: 0xf6f3ea, tile: 0xd9d8d2, curtain: 0x1f5a3c, frame: 0xe8dcb8, beige: 0xc9a56b, brick: 0xa5694f, brass: 0xc8a14a, sage: 0xb9d3b0, ceiling: 0xe9e6dd, teal: 0x2f7a66, carpet: 0x3f7a55, stage: 0x2c4a7c, orange: 0xd9822b, gold: 0xd4a72c,
  };

  // ---- text ---------------------------------------------------------------
  function textTexture(lines, { w = 1024, h = 256, bg = null, fg = '#1d1d1f', size = 96, weight = 700 } = {}) {
    const cv = document.createElement('canvas');
    const scale = mobile && w > 512 ? 512 / w : 1;
    cv.width = w * scale; cv.height = Math.max(1, Math.round(h * scale));
    const c = cv.getContext('2d');
    c.scale(scale, scale);
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((t, i) => {
      let s = size;
      do { c.font = `${weight} ${s}px system-ui, "Noto Sans Devanagari", sans-serif`; s -= 4; }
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
      new THREE.MeshBasicMaterial({ map: textTexture(lines, { w: 1024, h: Math.round(1024 * high / wide), ...opts }), transparent: !opts.bg }),
    );
    m.position.set(x, y, z);
    m.rotation.y = rot;
    scene.add(m);
    return m;
  }
  // Floating place label that always faces the visitor.
  function sign(hi, en, x, y, z, scale = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textTexture([hi, en], { w: 512, h: 200, bg: 'rgba(20,83,45,0.92)', fg: '#fff', size: 70 }),
    }));
    s.position.set(x, y, z);
    s.scale.set(4.2 * scale, 1.64 * scale, 1);
    scene.add(s);
  }

  // ---- room fittings (drawn after the school's tour video) ----------------
  // A small printed board. Low-resolution, to stay light on phones.
  function plate(lines, x, y, z, wide, high, rot = 0, { bg = '#ffffff', fg = '#14532d' } = {}) {
    lettering(lines, x, y, z, wide, high, rot, { bg, fg, w: 256, h: Math.max(32, Math.round(256 * high / wide)), size: 48 });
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
    for (const e of [c - w / 2 - 0.3, c + w / 2]) onWall(face, at, e, e + 0.3, 0.7, 3.1, C.curtain, 0.12);
  }
  // Ceiling tube light and fan.
  function tube(x, z) { box(x - 0.7, z - 0.05, x + 0.7, z + 0.05, 3.68, 3.74, C.white); }
  function fan(x, z) {
    cyl(x, z, 0.04, 3.45, 3.8, C.dark, 6);
    box(x - 0.8, z - 0.09, x + 0.8, z + 0.09, 3.42, 3.45, C.metal);
    box(x - 0.09, z - 0.8, x + 0.09, z + 0.8, 3.42, 3.45, C.metal);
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
    box(x1 - 0.2, z1 - 0.2, x2 + 0.2, z2 + 0.2, h, h + 0.35, C.trim);
    solid(x1, z1, x2, z2);
    blocks.push([x1, z1, x2, z2]);
    windows(x1, z1, x2, z2, 1.1, h);
    if (solar) {
      for (let x = x1 + 1.5; x < x2 - 3; x += 4) {
        for (let z = z1 + 1.5; z < z2 - 2; z += 3.2) box(x, z, x + 3.2, z + 2, h + 0.35, h + 0.55, C.solar);
      }
    }
  }
  function windows(x1, z1, x2, z2, from, to) {
    for (let y = from; y + 1.4 < to; y += 3.6) {
      for (let x = x1 + 1.5; x + 1.6 < x2; x += 3.4) {
        box(x, z1 - 0.06, x + 1.6, z1 + 0.02, y, y + 1.4, C.glass);
        box(x, z2 - 0.02, x + 1.6, z2 + 0.06, y, y + 1.4, C.glass);
      }
      for (let z = z1 + 1.5; z + 1.6 < z2; z += 3.4) {
        box(x1 - 0.06, z, x1 + 0.02, z + 1.6, y, y + 1.4, C.glass);
        box(x2 - 0.02, z, x2 + 0.06, z + 1.6, y, y + 1.4, C.glass);
      }
    }
  }
  // An enterable room with one doorway. side: 'n' | 's' | 'e' | 'w'.
  function room(x1, z1, x2, z2, side, at, { h = 3.8, upper = 7.6, floor = C.floor, doorW = 3, wall = C.wall, inner = C.lining } = {}) {
    const t = 0.3;
    flat(x1, z1, x2, z2, 0.06, floor);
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
    box(x1 - 0.2, z1 - 0.2, x2 + 0.2, z2 + 0.2, Math.max(upper, h + 0.2), Math.max(upper, h + 0.2) + 0.3, C.trim);
    blocks.push([x1, z1, x2, z2]);
  }
  function tree(x, z, s = 1) {
    cyl(x, z, 0.18 * s, 0, 2 * s, C.trunk, 6);
    const g = new THREE.IcosahedronGeometry(1.4 * s, 0);
    g.translate(x, 2.7 * s, z);
    push(g, (Math.round(x + z) & 1) ? C.leaf : C.leaf2);
  }
  function pot(x, z) {
    cyl(x, z, 0.25, 0, 0.45, C.court, 8, 0.34);
    const g = new THREE.IcosahedronGeometry(0.45, 0);
    g.translate(x, 0.85, z);
    push(g, C.green);
  }
  function chair(x, z, color = C.blue, back = 'e') {
    box(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0.42, 0.5, color);
    const d = back === 'e' ? [x + 0.2, z - 0.25, x + 0.27, z + 0.25] : [x - 0.27, z - 0.25, x - 0.2, z + 0.25];
    box(...d, 0.5, 1.0, color);
    box(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0, 0.42, C.dark);
  }
  function table(x1, z1, x2, z2, h = 0.75, top = C.wood) {
    box(x1, z1, x2, z2, h - 0.08, h, top);
    for (const x of [x1 + 0.08, x2 - 0.15]) for (const z of [z1 + 0.08, z2 - 0.15]) box(x, z, x + 0.07, z + 0.07, 0, h - 0.08, C.metal);
    solid(x1, z1, x2, z2);
  }

  // ---- ground, road, boundary --------------------------------------------
  flat(-200, -250, 270, 180, -0.03, C.grass);
  flat(-200, 76, 270, 98, 0.0, C.road);
  for (let x = -198; x < 268; x += 9) flat(x, 86.8, x + 4, 87.2, 0.01, C.white);
  flat(-16, 0, 16, 76, 0.02, C.paving); // entrance drive and plaza
  flat(-38, -112, 53, 0, 0.015, C.paving); // walkways between blocks
  flat(-44, 20, -16, 54, 0.02, C.paving2); // bus yard
  flat(-2, -140, 80, -112, 0.02, C.paving); // north end

  const fence = (x1, z1, x2, z2) => { box(x1, z1, x2, z2, 0, 2.2, C.wall2); solid(x1, z1, x2, z2); };
  fence(-56, 59.6, -7, 60.2); fence(7, 59.6, 129, 60.2);
  fence(-56, -145, -55.4, 60); fence(128.4, -145, 129, 60); fence(-56, -145.6, 129, -145);

  // ---- main gate ----------------------------------------------------------
  for (const x of [-7, 5.4]) { box(x, 58.8, x + 1.6, 61, 0, 6.4, C.wall); solid(x, 58.8, x + 1.6, 61); }
  box(-7.3, 59, 7.3, 60.8, 4.9, 6.4, C.wall);
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 5.65, 60.85, 10.8, 1.15, 0, { size: 90 });
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 5.65, 58.95, 10.8, 1.15, Math.PI, { size: 90 });
  // red gate leaves, swung open towards the campus
  for (const x of [-5.3, 5.2]) {
    for (let z = 54.5; z < 59; z += 0.45) box(x, z, x + 0.1, z + 0.12, 0.1, 2.6, C.red);
    box(x, 54.5, x + 0.1, 59, 2.4, 2.55, C.red); box(x, 54.5, x + 0.1, 59, 0.25, 0.4, C.red);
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
    box(x, z, x + 9, z + 2.5, 0.7, 2.9, C.yellow);
    box(x + 0.4, z - 0.04, x + 8, z + 2.54, 1.8, 2.5, C.glass);
    box(x - 0.04, z + 0.2, x + 0.1, z + 2.3, 1.5, 2.6, C.glass);
    for (const dx of [1.6, 7.2]) for (const dz of [0.05, 2.45]) {
      const g = new THREE.CylinderGeometry(0.55, 0.55, 0.3, 12);
      g.rotateX(Math.PI / 2); g.translate(x + dx, 0.55, z + dz); push(g, C.dark);
    }
    solid(x, z, x + 9, z + 2.5);
  }
  for (let i = 0; i < 6; i++) { bus(-41, 23 + i * 5.2); if (i < 4) bus(-28, 23 + i * 5.2); }
  lettering(['स्कूल बस · SCHOOL BUS'], -23.5, 2.2, 25.56, 6, 0.6, 0, { fg: '#1d1d1f' });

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
  lettering(['DELHI PUBLIC SCHOOL VARANASI'], 0, 7.9, 1.64, 21.5, 1.5, 0, { size: 90 });
  box(-4.2, 0.0, 4.2, 0.1, 4.4, 5.6, C.glass);
  for (let x = -3.6; x < 4; x += 0.9) box(x, 0.08, x + 0.08, 0.14, 4.4, 5.6, C.wall2);
  for (const x of [-15, -12, -8, 8, 12, 15]) for (const y of [3, 6]) {
    box(x - 0.4, -0.02, x + 0.4, 0.08, y - 0.4, y + 0.4, C.glass);
    box(x - 0.45, 0.04, x + 0.45, 0.12, y - 0.04, y + 0.04, C.trim);
    box(x - 0.04, 0.04, x + 0.04, 0.12, y - 0.45, y + 0.45, C.trim);
  }
  for (const x of [-14, 14]) { cyl(x, -5, 3.0, 11.3, 13.4, C.drum, 20); cyl(x, -5, 3.2, 13.4, 13.7, C.trim, 20); }
  for (const x of [-10, -7.5, 7.5, 10]) pot(x, 2.4);
  sign('रिसेप्शन', 'Reception', -5.6, 3.3, -5, 0.45);
  sign('चिकित्सा कक्ष', 'Infirmary', 5.6, 3.3, -5, 0.45);
  // reception: welcome board, desk, waiting benches, pinboards and certificates
  lettering(['स्वागत है · Welcome', 'DPS Varanasi'], -17.66, 2.3, -5, 5, 1.6, Math.PI / 2, { bg: '#14532d', fg: '#fff', size: 90 });
  box(-14.4, -6.8, -13.4, -3.2, 0, 1.05, C.wood2); box(-14.5, -6.9, -13.3, -3.1, 1.05, 1.12, C.wood);
  box(-14.1, -5.5, -14.0, -4.7, 1.2, 1.7, C.dark); solid(-14.4, -6.8, -13.4, -3.2);
  for (const z of [-9.4, -1.0]) { // multi-seat metal benches along the walls
    for (let x = -12.6; x < -7.4; x += 1.3) { box(x, z, x + 1.15, z + 0.55, 0.42, 0.55, C.dark); box(x, z < -5 ? z : z + 0.45, x + 1.15, z < -5 ? z + 0.1 : z + 0.55, 0.55, 1.05, C.dark); box(x + 0.1, z + 0.22, x + 0.2, z + 0.32, 0, 0.42, C.metal); box(x + 0.95, z + 0.22, x + 1.05, z + 0.32, 0, 0.42, C.metal); }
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
  plate(['संबद्धता · AFFILIATION'], -4.97, 2.1, -2.2, 1.8, 1.1, Math.PI / 2);
  plate(['सूचना · NOTICE'], 4.97, 2.1, -8.9, 1.6, 1.1, -Math.PI / 2);
  for (let i = 0; i < 26; i++) box(-4.8 + i * 0.37, 0.02, -4.52 + i * 0.37, 0.06, 3.5 + (i % 3) * 0.18, 3.62 + (i % 3) * 0.18, [C.red, C.blue, C.green, C.orange, C.maroon][i % 5]); // painted signatures on the beam
  box(-5, -0.02, 5, 0.02, 3.4, 4.2, C.lining);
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
    r.rotateX(-Math.PI / 2); r.scale(1, 0.3, 1); r.translate(10.6, 3.5, z + 1); push(r, C.drum);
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
  // curved green ribbed awning over the school's name
  const awning = new THREE.CylinderGeometry(1.5, 1.5, 21, 14, 1, true, 0, Math.PI);
  awning.rotateZ(Math.PI / 2); awning.scale(1, 0.55, 1); awning.translate(0, 8.95, 0.9); push(awning, C.teal);
  for (let x = -10.5; x <= 10.5; x += 1.5) {
    const rib = new THREE.TorusGeometry(1.52, 0.05, 4, 14, Math.PI);
    rib.rotateY(Math.PI / 2); rib.scale(1, 0.55, 1); rib.translate(x, 8.95, 0.9); push(rib, C.drum);
  }

  // ---- trophy cabinet and goals wall (location is a guess) ------------------
  const goalNames = ['No poverty', 'Zero hunger', 'Good health', 'Education', 'Gender equality', 'Clean water', 'Clean energy', 'Decent work', 'Industry', 'Less inequality', 'Cities', 'Consumption', 'Climate action', 'Life below water', 'Life on land', 'Peace', 'Partnerships'];
  const goals = ['#e5243b', '#dda63a', '#4c9f38', '#c5192d', '#ff3a21', '#26bde2', '#fcc30b', '#a21942', '#fd6925', '#dd1367', '#fd9d24', '#bf8b2e', '#3f7e44', '#0a97d9', '#56c02b', '#00689d', '#19486a'];
  goals.forEach((bg, i) => {
    const col = i % 9, row = Math.floor(i / 9);
    // seen from the courtyard, so the numbers run towards the west
    lettering([String(i + 1), goalNames[i]], -6 - col * 0.9, 2.3 - row * 0.95, -10.04, 0.82, 0.86, Math.PI, { bg, fg: '#fff', size: 52, w: 128, h: 134 }); // small textures, for phones
  });
  lettering(['सतत विकास लक्ष्य · Sustainable Development Goals'], -9.6, 3.1, -10.04, 8, 0.55, Math.PI, { bg: '#ffffff', fg: '#19486a', size: 50 });
  box(-4.6, -10.6, -2.2, -10, 0, 0.8, C.wood2); box(-4.6, -10.12, -2.2, -10, 0.8, 2.8, C.wood2); box(-4.7, -10.65, -2.1, -10, 2.8, 2.95, C.wood); solid(-4.6, -10.6, -2.2, -10);
  for (const x of [-4.6, -3.45, -2.3]) box(x, -10.6, x + 0.1, -10.52, 0.8, 2.8, C.wood);
  for (const y of [1.0, 1.9]) {
    box(-4.5, -10.55, -2.3, -10.12, y - 0.06, y, C.metal);
    for (let x = -4.2; x < -2.4; x += 0.48) { cyl(x, -10.35, 0.06, y, y + 0.14, C.gold, 8); cyl(x, -10.35, 0.04, y + 0.14, y + 0.42, C.gold, 8, 0.15); }
  }

  // ---- music, dance and art room ------------------------------------------
  sign('संगीत · नृत्य · कला', 'Music · Dance · Art', 20, 3.4, -11.2, 0.45);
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
  plate(['संगीत से दुनिया रंगीन', 'Music makes the world colourful'], 26.6, 2.3, -9.64, 2.2, 1.3, 0, { bg: '#1d1d1f', fg: '#ffe8a3' });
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
  flat(-37, 2, -18, 18, 0.05, 0x5fae5a);
  for (const x of [-34, -31]) for (const z of [6, 8]) cyl(x, z, 0.12, 0, 2, C.blue, 8);
  box(-34, 6, -31, 8, 1.4, 1.55, C.yellow); box(-34.3, 5.7, -30.7, 8.3, 2.5, 2.65, C.yellow);
  for (let i = 0; i < 8; i++) box(-31 + i * 0.4, 6.4, -30.6 + i * 0.4, 7.6, 1.3 - i * 0.17, 1.42 - i * 0.17, C.red); // slide
  solid(-34.3, 5.7, -27.8, 8.3);
  for (const x of [-26, -21]) cyl(x, 12, 0.1, 0, 2.6, C.blue, 8);
  box(-26, 11.92, -21, 12.08, 2.5, 2.65, C.blue);
  const tunnel = new THREE.CylinderGeometry(0.7, 0.7, 2.6, 14, 1, true);
  tunnel.rotateZ(Math.PI / 2); tunnel.translate(-33, 0.7, 14.6); push(tunnel, C.yellow);
  for (const x of [-34.3, -31.7]) { const rim = new THREE.TorusGeometry(0.7, 0.08, 6, 16); rim.rotateY(Math.PI / 2); rim.translate(x, 0.7, 14.6); push(rim, C.blue); }
  solid(-34.4, 13.9, -31.6, 15.3);
  for (const x of [-24.6, -22.4]) { box(x - 0.35, 11.8, x + 0.35, 12.2, 0.55, 0.65, C.dark); box(x - 0.31, 11.98, x - 0.28, 12.02, 0.65, 2.5, C.metal); box(x + 0.28, 11.98, x + 0.31, 12.02, 0.65, 2.5, C.metal); }
  solid(-26.1, 11.7, -20.9, 12.3);
  sign('खेल क्षेत्र', 'Play area', -30, 4.4, 7, 0.7);

  // ---- courtyard ----------------------------------------------------------
  flat(-6, -42, 2, -26, 0.03, C.grass); flat(10, -30, 16, -16, 0.03, C.grass);
  for (const [x, z] of [[-4, -40], [-1, -29], [13, -28], [14, -18]]) pot(x, z);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: C.pink, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  dome.position.set(8, 6, -34); dome.scale.y = 0.6; scene.add(dome);
  const ribs = new THREE.LineSegments(new THREE.WireframeGeometry(dome.geometry), new THREE.LineBasicMaterial({ color: 0x8a5a78 }));
  ribs.position.copy(dome.position); ribs.scale.copy(dome.scale); scene.add(ribs);
  for (const [x, z] of [[3, -39], [13, -39], [3, -29], [13, -29]]) { cyl(x, z, 0.2, 0, 6.4, C.metal); solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2); }
  for (const z of [-22, -41]) { box(-2, z, 1, z + 0.6, 0.35, 0.5, C.wood); box(-1.8, z + 0.1, 0.8, z + 0.5, 0, 0.35, C.metal); solid(-2, z, 1, z + 0.6); }
  sign('आँगन', 'Courtyard', 8, 4.4, -34);
  box(-3.2, -24.2, -2.8, -23.8, 0, 2.3, C.white); box(-3.25, -24.25, -2.75, -23.75, 2.3, 2.45, C.green); solid(-3.2, -24.2, -2.8, -23.8);
  lettering(['MAY', 'PEACE', 'PREVAIL', 'ON', 'EARTH'], -3, 1.35, -23.78, 0.38, 1.7, 0, { fg: '#14532d', size: 40, w: 128, h: 572 });

  // ---- west wing: classroom and library ----------------------------------
  block(-38, -46, -28, -10, 7.6, { solar: true });
  room(-28, -24, -14, -10, 'e', -17);
  room(-28, -46, -14, -24, 'e', -34);
  sign('कक्षा', 'Classroom', -13.2, 3.4, -17, 0.5);
  sign('पुस्तकालय', 'Library', -13.2, 3.4, -34, 0.5);
  // classroom: screen between a chalkboard and a bulletin board, dual desks
  flat(-27.7, -23.7, -14.3, -10.3, 0.08, C.tile);
  onWall('e', -27.68, -19.2, -14.8, 0.9, 2.8, C.dark, 0.08);
  plate(['हमारी धरती', 'Protecting our Earth'], -27.56, 1.85, -17, 4.1, 1.7, Math.PI / 2, { bg: '#10131a', fg: '#d7f0ff' });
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

  // library: tall open shelves, portrait panels above, reading tables, magazine rack
  flat(-27.7, -45.7, -14.3, -24.3, 0.08, C.tile);
  const spines = [C.red, C.blue, C.green, C.yellow, C.maroon, C.white];
  function shelf(x1, z1, x2, z2) {
    box(x1, z1, x2, z2, 0, 2.4, C.beige); solid(x1, z1, x2, z2);
    const alongX = x2 - x1 > z2 - z1;
    const len = alongX ? x2 - x1 : z2 - z1;
    for (let lv = 0; lv < 4; lv++) for (let i = 0; i < Math.floor(len / 0.3) - 1; i++) {
      const p = 0.15 + i * 0.3, y = 0.15 + lv * 0.56, col = spines[(i * 5 + lv * 3) % spines.length];
      if (alongX) box(x1 + p, z1 - 0.04, x1 + p + 0.22, z2 + 0.04, y, y + 0.42, col);
      else box(x1 - 0.04, z1 + p, x2 + 0.04, z1 + p + 0.22, y, y + 0.42, col);
    }
    // wooden uprights and a crown, so the shelves read as glass-fronted cabinets
    for (let p = 0; p <= len - 0.08; p += (len - 0.08) / Math.max(1, Math.round(len / 1.5))) {
      if (alongX) box(x1 + p, z1 - 0.07, x1 + p + 0.08, z2 + 0.07, 0, 2.4, C.wood);
      else box(x1 - 0.07, z1 + p, x2 + 0.07, z1 + p + 0.08, 0, 2.4, C.wood);
    }
    box(x1 - 0.08, z1 - 0.08, x2 + 0.08, z2 + 0.08, 2.4, 2.55, C.wood);
  }
  shelf(-27.6, -44, -27.1, -26);
  shelf(-26, -45.6, -16, -45.1);
  shelf(-26, -24.9, -16, -24.4);
  for (let z = -43.6; z < -26.6; z += 1.3) { onWall('e', -27.68, z, z + 0.9, 2.6, 3.3, C.wood2); onWall('e', -27.68, z + 0.08, z + 0.82, 2.68, 3.22, C.frame, 0.07); }
  for (const z of [-40, -35.5, -31]) {
    table(-23.5, z - 0.9, -19.5, z + 0.9);
    for (const x of [-22.6, -20.4]) for (const d of [-1, 1]) {
      box(x - 0.25, z + d * 1.33 - 0.22, x + 0.25, z + d * 1.33 + 0.22, 0.42, 0.5, C.frame);
      box(x - 0.25, z + d * 1.53 - 0.03, x + 0.25, z + d * 1.53 + 0.03, 0.62, 1.0, C.frame);
      for (const lx of [-0.2, 0.17]) box(x + lx, z + d * 1.53 - 0.02, x + lx + 0.03, z + d * 1.53 + 0.02, 0.5, 0.62, C.metal);
      for (const lx of [-0.2, 0.17]) box(x + lx, z + d * 1.33, x + lx + 0.04, z + d * 1.33 + 0.04, 0, 0.42, C.metal);
    }
  }
  for (let k = 0; k < 3; k++) box(-17.6 + k * 0.3, -29, -17.3 + k * 0.3, -26.6, 0, 1.3 - k * 0.35, C.wood2); // magazine rack
  for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) box(-17.6 + k * 0.3, -28.9 + i * 0.46, -17.34 + k * 0.3, -28.55 + i * 0.46, 1.3 - k * 0.35, 1.34 - k * 0.35, spines[(i + k) % 5]);
  solid(-17.6, -29, -16.7, -26.6);
  for (const z of [-40, -32]) { fan(-21, z); tube(-24, z); tube(-18, z); }

  // ---- east wing: science and computer labs -------------------------------
  block(36, -46, 46, -10, 7.6, { solar: true });
  room(22, -28, 36, -10, 'w', -19);
  room(22, -46, 36, -28, 'w', -37);
  sign('विज्ञान लैब', 'Science lab', 21.2, 3.4, -19, 0.5);
  sign('कंप्यूटर लैब', 'Computer lab', 21.2, 3.4, -37, 0.5);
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
  for (const z of [-22, -16]) box(22.4, z, 35.6, z + 0.08, 3.4, 3.48, C.red); // overhead piping
  for (const x of [27, 32]) { fan(x, -21.7); fan(x, -16.3); }
  flat(22.3, -45.7, 35.7, -28.3, 0.08, C.tile);
  for (const z of [-43, -39, -35, -31]) {
    table(28, z - 0.5, 34, z + 0.5, 0.75, 0xbdbdb4);
    for (const x of [29, 31, 33]) {
      box(x - 0.1, z - 0.35, x, z + 0.35, 0.86, 1.3, C.dark);
      box(x - 0.11, z - 0.3, x - 0.1, z + 0.3, 0.9, 1.26, C.water);
      box(x - 0.08, z - 0.04, x - 0.02, z + 0.04, 0.75, 0.86, C.dark);
      box(x - 0.55, z - 0.3, x - 0.3, z + 0.3, 0.75, 0.78, C.metal);
      box(x - 0.45, z + 0.34, x - 0.35, z + 0.42, 0.75, 0.79, C.dark);
      chair(x - 1.0, z, C.dark, 'w');
    }
  }
  for (const z of [-42.5, -37, -31.5]) pane('w', 35.68, z, 1.8);
  for (const x of [25, 28.2, 31.4]) { onWall('n', -28.32, x, x + 2, 1.3, 2.6, C.frame); onWall('n', -28.32, x + 0.15, x + 1.85, 1.45, 2.45, C.white, 0.07); }
  plate(['कंप्यूटर लैब-3', 'COMPUTER LAB-3'], 21.95, 2.0, -34.6, 1.6, 0.8, -Math.PI / 2, { bg: '#14532d', fg: '#fff' });
  for (const x of [27, 32]) { fan(x, -37); tube(x, -42); tube(x, -32); }

  // ---- north block: auditorium and classrooms ------------------------------
  block(-28, -112, -2, -92, 7.6, { solar: true });
  block(-38, -112, -28, -56, 7.6, { solar: true });
  room(-28, -92, -2, -56, 'e', -70, { h: 6.5, upper: 6.5, doorW: 4, floor: C.stage });
  sign('सभागार', 'Auditorium', -1, 4, -70, 0.7);
  box(-27.7, -84, -22, -60, 0, 0.8, C.wood); solid(-27.7, -84, -22, -60);
  box(-22, -84, -21.9, -60, 0, 0.8, C.wood2);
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
  for (let x = -19; x <= -6; x += 1.7) for (let z = -88; z <= -59; z += 1.1) {
    if (Math.abs(z + 70) < 2) continue; // aisle from the door
    chair(x, z, C.red, 'e');
  }
  solid(-19.4, -88.4, -5.6, -72); solid(-19.4, -68, -5.6, -58.6);

  // ---- amphitheatre ---------------------------------------------------------
  for (let i = 0; i < 4; i++) {
    const z = -86.5 + i * 2, h = 0.22 + i * 0.22;
    for (const [a, b] of [[6, 12.8], [15.2, 22]]) { // centre aisle
      box(a, z, b, z + 2, 0, h - 0.05, C.court);
      box(a, z, b, z + 2, h - 0.05, h, C.paving2);
    }
  }
  box(9, -95, 19, -90, 0, 0.4, C.wood); solid(9, -95, 19, -90);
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
  sign('मुक्ताकाश मंच', 'Amphitheatre', 14, 4.6, -93);

  // ---- cafeteria --------------------------------------------------------------
  room(30, -80, 50, -56, 'w', -68, { h: 4.2, upper: 7.6 });
  block(30, -112, 55, -80, 7.6, { solar: true });
  block(50, -80, 55, -56, 7.6);
  sign('कैफ़ेटेरिया', 'Cafeteria', 29.2, 3.6, -68, 0.6);
  // long pale-green ledge on the far wall with the food-care posters above it
  flat(30.3, -79.7, 49.7, -56.3, 0.08, C.tile);
  onWall('w', 49.68, -77, -59, 0.95, 1.05, C.sage, 0.6); solid(49.1, -77, 49.7, -59);
  onWall('w', 49.68, -79.7, -57.3, 0.05, 0.95, 0xd5d1c6, 0.03);
  for (let k = 0; k < 90; k++) { const z = -79.5 + ((k * 0.618) % 1) * 21.8, y = 0.1 + ((k * 0.4142 + k * k * 0.013) % 1) * 0.78; onWall('w', 49.65, z, z + 0.07, y, y + 0.05, k % 2 ? C.paving2 : C.wood2, 0.012); }
  onWall('w', 49.68, -78, -58, 1.45, 1.52, C.metal);
  const posters = [['भोजन का सम्मान', 'Respect food'], ['खाना बर्बाद न करें', "Don't waste food"], ['थाली साफ़ रखें', 'Finish your plate'], ['बर्बादी रोकें', 'Stop waste']];
  posters.forEach((t, i) => plate(t, 49.6, 2.4, -73.5 + i * 3.6, 2.4, 1.4, -Math.PI / 2, { bg: i % 2 ? '#f3e6c8' : '#5a3a24', fg: i % 2 ? '#5a3a24' : '#f3e6c8' }));
  onWall('w', 49.68, -78.8, -77.8, 2.0, 2.5, C.dark, 0.15); // insect catcher
  for (const y of [0.5, 1.2, 1.9]) box(47.6, -57.2, 49.6, -56.5, y, y + 0.05, C.dark); // metal rack
  for (const x of [47.6, 49.55]) box(x, -57.2, x + 0.05, -56.5, 0, 2.2, C.dark); solid(47.6, -57.2, 49.6, -56.5);
  for (const [x, z] of [[36, -75], [40, -75], [44, -75], [36, -63], [40, -63], [44, -63], [41, -68]]) {
    table(x - 0.8, z - 1.6, x + 0.8, z + 1.6, 0.75, 0xe9e6dc);
    for (const dz of [-1, 0, 1]) { chair(x - 1.3, z + dz, C.orange, 'w'); chair(x + 1.3, z + dz, C.orange, 'e'); }
  }

  // ---- indoor sports hall ----------------------------------------------------
  room(66, -86, 92, -58, 's', 79, { h: 5.6, upper: 5.6, doorW: 4, floor: C.court, wall: C.white });
  for (const r of [[66.3, -85.7, 91.7, -85.66], [66.3, -85.7, 66.34, -58.3], [91.66, -85.7, 91.7, -58.3], [66.3, -58.34, 77, -58.3], [81, -58.34, 91.7, -58.3]]) box(...r, 0, 2.4, 0x3f9963);
  const vault = new THREE.CylinderGeometry(13.3, 13.3, 28, 24, 1, true, -Math.PI / 2, Math.PI);
  vault.rotateX(-Math.PI / 2); vault.scale(1, 0.25, 1); vault.translate(79, 5.8, -72); push(vault, C.roof);
  sign('इंडोर खेल', 'Indoor sports', 79, 4.6, -57, 0.7);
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
  plate(['नेट न छुएँ', 'Do not touch the net'], 74.2, 1.1, -73.6, 0.8, 0.45);
  onWall('s', -85.66, 77.6, 80.4, 0, 2.5, C.white, 0.06); onWall('s', -85.66, 78.97, 79.03, 0, 2.5, C.metal, 0.09); onWall('s', -85.66, 77.6, 80.4, 2.6, 3.2, 0xbfdde6, 0.06);
  for (const x of [68, 74, 84, 90]) for (const z of [-78, -66]) box(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 5.45, 5.55, C.white); // high-bay lights

  // ---- playground --------------------------------------------------------------
  flat(54, -50, 126, 56, 0.03, 0x7fae54);
  flat(78, -28, 81, -8, 0.05, C.soil);
  for (let z = -46; z <= 8; z += 6) {
    if (Math.abs(z + 2) < 3) continue; // flag
    cyl(55.2, z, 0.3, 0, 0.9, C.red, 8, 0.24); cyl(55.2, z, 0.22, 0.9, 6.2, C.paving2, 8, 0.14);
    for (let k = 0; k < 6; k++) { const leaf = new THREE.ConeGeometry(0.28, 2.4, 4); leaf.rotateZ(Math.PI / 2 + 0.45); leaf.translate(1.05, -0.1, 0); leaf.rotateY((k * Math.PI) / 3); leaf.translate(55.2, 6.3, z); push(leaf, C.leaf); }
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
  sign('खेल का मैदान', 'Playground', 82, 5, -6);
  sign('फ़ुटसल', 'Futsal', 109, 3.6, 27, 0.7);
  // flag
  cyl(58, -2, 0.1, 0, 9, C.metal); solid(57.8, -2.2, 58.2, -1.8);
  box(58.1, -2.04, 60.5, -1.96, 8.3, 8.8, 0xff9933); box(58.1, -2.04, 60.5, -1.96, 7.8, 8.3, C.white); box(58.1, -2.04, 60.5, -1.96, 7.3, 7.8, 0x138808);

  // ---- swimming pool (location is a guess) ------------------------------------
  flat(80, -132, 112, -101, 0.04, C.paving);
  flat(84, -128, 108, -106, 0.07, C.water);
  solid(84, -128, 108, -106);
  for (const [x1, z1, x2, z2, col] of [[87, -125, 92, -120, 0x6fc3a0], [94, -116, 100, -110, 0x8fc8d8], [101, -124, 105, -118, 0xe3c65a], [89, -113, 93, -109, 0xd99a5a]]) flat(x1, z1, x2, z2, 0.075, col); // shapes on the pool floor
  for (let z = -124.5; z < -108; z += 3.7) for (let x = 85; x < 107; x += 1.4) box(x, z, x + 0.7, z + 0.12, 0.07, 0.14, (Math.round(x) & 1) ? C.orange : C.white);
  for (let z = -126.4; z < -108; z += 3.1) box(108.3, z, 109.2, z + 0.8, 0.04, 0.55, C.white); // starting blocks
  for (const z of [-126, -108.2]) for (const dz of [0, 0.5]) { box(84.0, z + dz, 84.08, z + dz + 0.06, 0.04, 0.95, C.metal); box(83.6, z + dz, 84.08, z + dz + 0.06, 0.89, 0.95, C.metal); }
  for (const [a, b, c, d] of [[80, -133, 112, -132.7], [80, -132, 80.3, -100], [80, -100.3, 92, -100], [98, -100.3, 112, -100]]) {
    box(a, b, c, d, 0, 0.8, C.wall2); solid(a, b, c, d);
    const len = Math.max(c - a, d - b), alongX = c - a > d - b; // railing posts
    for (let k = 0; k < len; k += 0.6) box(alongX ? a + k : a, alongX ? b : b + k, (alongX ? a + k : a) + 0.05, (alongX ? b : b + k) + 0.05, 0.8, 1.4, C.dark);
    box(a, b, c, d, 1.4, 1.46, C.dark);
  }
  // painted mural wall on the right: waves and fish
  box(111.7, -132, 112, -100, 0, 3.2, C.water); solid(111.7, -132, 112, -100);
  for (let z = -131.5; z < -101; z += 2.2) {
    onWall('w', 111.7, z, z + 1.8, 0.5 + (Math.round(z) & 1) * 0.3, 0.8 + (Math.round(z) & 1) * 0.3, C.white, 0.04);
    const col = [C.orange, C.yellow, C.pink, C.green][Math.abs(Math.round(z)) % 4], y = 1.5 + (Math.abs(Math.round(z * 3)) % 3) * 0.4;
    onWall('w', 111.7, z + 0.4, z + 1.1, y, y + 0.4, col, 0.05); onWall('w', 111.7, z + 1.1, z + 1.35, y + 0.1, y + 0.3, col, 0.05); onWall('w', 111.7, z + 1.35, z + 1.55, y - 0.02, y + 0.42, col, 0.05);
  }
  // white tensile canopy on steel columns
  const canopy = new THREE.CylinderGeometry(17, 17, 28, 20, 1, true, -Math.PI / 3, (2 * Math.PI) / 3);
  canopy.rotateX(-Math.PI / 2); canopy.scale(1, 0.45, 1); canopy.translate(96, 1.0, -117);
  scene.add(new THREE.Mesh(canopy, new THREE.MeshBasicMaterial({ color: C.ceiling, side: THREE.DoubleSide })));
  for (const x of [81.6, 110.4]) for (let z = -130; z <= -103; z += 8.7) { cyl(x, z, 0.14, 0, 5, C.metal); solid(x - 0.15, z - 0.15, x + 0.15, z + 0.15); }
  sign('तरणताल', 'Swimming pool', 96, 4, -116);

  // ---- basketball courts ------------------------------------------------------
  for (const x0 of [40, 56]) {
    flat(x0, -138, x0 + 14, -115, 0.05, C.court);
    flat(x0 + 4.5, -138, x0 + 9.5, -132, 0.07, C.blue); flat(x0 + 4.5, -121, x0 + 9.5, -115, 0.07, C.blue);
    flat(x0, -126.6, x0 + 14, -126.4, 0.08, C.white);
    for (const [z, d] of [[-137.6, 1], [-115.4, -1]]) {
      cyl(x0 + 7, z, 0.12, 0, 3.4, C.metal); solid(x0 + 6.85, z - 0.15, x0 + 7.15, z + 0.15);
      box(x0 + 6.1, z + d * 0.15, x0 + 7.9, z + d * 0.15 + 0.06, 2.9, 4, C.white);
      const hoop = new THREE.TorusGeometry(0.3, 0.035, 6, 16);
      hoop.rotateX(Math.PI / 2); hoop.translate(x0 + 7, 3.05, z + d * 0.55); push(hoop, C.red);
    }
  }
  sign('बास्केटबॉल', 'Basketball', 55, 6, -127);

  // ---- merge and light ----------------------------------------------------------
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const unlit = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const [key, { count, parts }] of buckets) {
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    let offset = 0;
    for (const { g, color, x, y, z, sx, sy, sz } of parts) {
      const vertices = g.attributes.position.array;
      normals.set(g.attributes.normal.array, offset);
      for (let i = 0; i < vertices.length; i += 3) {
        positions[offset] = x + vertices[i] * sx;
        positions[offset + 1] = y + vertices[i + 1] * sy;
        positions[offset + 2] = z + vertices[i + 2] * sz;
        color.toArray(colors, offset);
        offset += 3;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    scene.add(new THREE.Mesh(geometry, key === 'ceiling' ? unlit : lit));
  }
  buckets.clear();
  scene.background = new THREE.Color(0xbfe0f5);
  scene.fog = new THREE.Fog(0xbfe0f5, 130, 340);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8d8468, 2.0));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.3);
  sun.position.set(40, 80, 60);
  scene.add(sun);

  return { scene, colliders, blocks };
}
