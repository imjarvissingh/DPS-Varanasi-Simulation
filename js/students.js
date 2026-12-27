// Drawn students in DPS uniform. Every figure is invented: simple shapes and a
// plain face, not a copy of any child. They stand still.
//
// Uniform after photos on the school's website: white shirt, green sleeveless
// sweater, green tie and grey trousers; house T-shirts with a coloured chest
// band and track pants; white skirts with a green belt; white lab coats.
// Approximate: the junior uniform, the blue house's track pants and when each
// set is worn.
import * as THREE from 'three';

const SHIRT = 0xf4f4ef, VEST = 0x1f4a38, TIE = 0x14362a, GREY = 0x6b6d73, SHOE = 0x1c1c1f, CARD = 0xffffff;
const LANYARD = 0x1d6b45, WHITE = 0xfafaf7, BALL = 0xd9661f, BOOK = [0x2f6fae, 0xb03a2e, 0xd9a21b];
const HOUSE = [0xb32d2f, 0x2c7a49, 0xe8b820, 0x24335e];
const SKIN = [0xc68a62, 0xa9714f, 0xd9a07a, 0x935f41];
const HAIR = [0x1a1412, 0x241913, 0x0f0c0b];

export function addStudents({ build, solid, mobile, hub }) {
  const people = []; // where each one is, for the checks
  const [round, ring] = mobile ? [8, 6] : [12, 9]; // fewer facets on phones
  let n = 0;

  // ---- one figure ----------------------------------------------------------
  // floor: the height of the ground under the feet; seat: the top of the seat.
  // u is to the figure's right and v is ahead of it.
  function person(x, z, yaw, { outfit = 'winter', pose = 'stand', arms, floor = 0, seat, top, junior = false, girl, house } = {}) {
    const i = n++;
    const isGirl = girl ?? i % 2 === 1;
    const colour = HOUSE[house ?? i % 4];
    const skin = SKIN[(i * 7) % SKIN.length], hair = HAIR[(i * 5) % HAIR.length];
    const s = (junior ? 0.74 : 0.96) + ((i * 37) % 9) * 0.008;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const at = (u, y, v) => [x + u * cos - v * sin, y, z - u * sin - v * cos];
    const put = (g, hex, u, y, v) => {
      g.translate(u, 0, -v); g.rotateY(yaw); g.translate(x, y, z);
      build.add(g, hex, 'plain');
    };
    const limb = (a, b, r, hex, r2 = r) => build.bar(at(...a), at(...b), r, hex, 'plain', 6, r2);
    const block = (w, h, d, hex, u, y, v) => put(new THREE.BoxGeometry(w, h, d).toNonIndexed(), hex, u, y, v);
    const ball = (r, hex, u, y, v, w = round, h = ring) => put(new THREE.SphereGeometry(r, w, h), hex, u, y, v);
    const tube = (rTop, rBottom, h, hex, y, v = 0, flat = 0.66) => put(new THREE.CylinderGeometry(rTop, rBottom, h, round).scale(1, 1, flat), hex, 0, y, v);

    const sitting = pose === 'sit';
    const hip = sitting ? seat + 0.07 : floor + 0.84 * s;
    const shoulder = hip + 0.45 * s;
    const head = shoulder + 0.2 * s;

    // legs and shoes
    const skirt = outfit === 'white' && isGirl;
    const trousers = outfit === 'house' ? colour : outfit === 'white' ? WHITE : GREY;
    for (const side of [-1, 1]) {
      const u = side * 0.085 * s;
      let knee = [u, floor + 0.45 * s, 0], ankle = [u, floor + 0.07, 0];
      if (sitting) { knee = [u * 1.1, Math.max(hip + 0.01, floor + 0.45 * s), 0.36 * s]; ankle = [u * 1.1, floor + 0.07, 0.4 * s]; }
      if (pose === 'walk') { ankle = [u, floor + 0.07, side * 0.2 * s]; knee = [u, floor + 0.46 * s, side * 0.11 * s]; }
      if (pose === 'run') {
        ankle = side > 0 ? [u, floor + 0.07, 0.3 * s] : [u, floor + 0.2 * s, -0.4 * s];
        knee = side > 0 ? [u, floor + 0.47 * s, 0.22 * s] : [u, floor + 0.44 * s, -0.12 * s];
      }
      if (pose === 'kick' && side > 0) { ankle = [u, floor + 0.25 * s, 0.5 * s]; knee = [u, floor + 0.5 * s, 0.22 * s]; }
      limb([u, hip, 0], knee, 0.07 * s, skirt ? skin : trousers, 0.052 * s);
      limb(knee, ankle, 0.052 * s, skirt ? skin : trousers, 0.04 * s);
      if (skirt) limb([ankle[0], ankle[1] + 0.2 * s, ankle[2]], ankle, 0.045 * s, WHITE, 0.043 * s); // socks
      if (outfit === 'house') limb([u + side * 0.066 * s, hip, 0], [knee[0] + side * 0.05 * s, knee[1], knee[2]], 0.01, WHITE);
      if (outfit === 'house') limb([knee[0] + side * 0.05 * s, knee[1], knee[2]], [ankle[0] + side * 0.037 * s, ankle[1], ankle[2]], 0.01, WHITE);
      block(0.09 * s, 0.07, 0.2 * s, SHOE, ankle[0], ankle[1] - 0.035, ankle[2] + 0.04 * s);
    }

    // body
    const bodyColour = outfit === 'winter' ? VEST : SHIRT;
    tube(0.155 * s, 0.135 * s, 0.47 * s, bodyColour, hip + 0.235 * s);
    tube(0.075 * s, 0.155 * s, 0.05 * s, bodyColour, shoulder + 0.045 * s); // shoulders
    if (skirt) { tube(0.14 * s, 0.24 * s, 0.4 * s, WHITE, hip - 0.16 * s, 0, 0.8); tube(0.145 * s, 0.145 * s, 0.05 * s, LANYARD, hip + 0.03 * s); }
    else tube(0.138 * s, 0.138 * s, 0.07 * s, trousers, hip + 0.02 * s);
    const front = 0.1 * s;
    if (outfit === 'winter' || outfit === 'shirt') {
      block(0.12 * s, 0.06 * s, 0.02, SHIRT, 0, shoulder + 0.02 * s, front * 0.8); // collar
      block(0.04 * s, 0.24 * s, 0.014, TIE, 0, shoulder - 0.12 * s, front + 0.004);
    }
    if (outfit === 'house') {
      tube(0.158 * s, 0.15 * s, 0.1 * s, colour, hip + 0.29 * s);
      tube(0.085 * s, 0.1 * s, 0.035 * s, colour, shoulder + 0.07 * s);
    }
    if (outfit === 'lab') {
      tube(0.163 * s, 0.17 * s, 0.5 * s, WHITE, hip + 0.21 * s);
      if (!sitting) tube(0.17 * s, 0.19 * s, 0.34 * s, WHITE, hip - 0.19 * s, 0, 0.72); // coat tails
      for (const side of [-1, 1]) limb([side * 0.06 * s, shoulder + 0.04 * s, front], [0, shoulder - 0.22 * s, front + 0.022 * s], 0.008, LANYARD);
      block(0.07 * s, 0.09 * s, 0.01, CARD, 0, shoulder - 0.26 * s, front + 0.028 * s);
    }

    // arms and hands
    const long = outfit === 'winter' || outfit === 'lab';
    const gesture = arms ?? (pose === 'walk' || pose === 'run' || pose === 'kick' ? 'swing' : sitting ? 'lap' : 'down');
    for (const side of [-1, 1]) {
      const su = side * 0.175 * s, start = [su, shoulder - 0.02 * s, 0];
      let elbow = [side * 0.22 * s, shoulder - 0.29 * s, 0], hand = [side * 0.22 * s, shoulder - 0.54 * s, 0.03];
      if (gesture === 'lap') { elbow = [side * 0.21 * s, shoulder - 0.28 * s, 0.05]; hand = [side * 0.08 * s, hip + 0.09, 0.22 * s]; }
      if (gesture === 'desk') { elbow = [side * 0.22 * s, shoulder - 0.25 * s, 0.1 * s]; hand = [side * 0.11 * s, top + 0.035, 0.34 * s]; }
      if (gesture === 'read') { elbow = [side * 0.21 * s, shoulder - 0.27 * s, 0.1 * s]; hand = [side * 0.1 * s, shoulder - 0.2 * s, 0.3 * s]; }
      if (gesture === 'swing') { elbow = [side * 0.22 * s, shoulder - 0.28 * s, -side * 0.08 * s]; hand = [side * 0.22 * s, shoulder - 0.46 * s, -side * 0.22 * s]; }
      if (gesture === 'reach' && side > 0) { elbow = [0.22 * s, shoulder - 0.04 * s, 0.2 * s]; hand = [0.14 * s, shoulder + 0.14 * s, 0.4 * s]; }
      if (gesture === 'up') { elbow = [side * 0.22 * s, shoulder + 0.05 * s, 0.14 * s]; hand = [side * 0.1 * s, shoulder + 0.3 * s, 0.2 * s]; }
      if (gesture === 'dance') { elbow = [side * 0.42 * s, shoulder + 0.02 * s, 0]; hand = [side * 0.52 * s, shoulder + (side > 0 ? 0.26 : -0.16) * s, 0.06]; }
      limb(start, elbow, 0.048 * s, outfit === 'winter' || outfit === 'lab' ? SHIRT : bodyColour, 0.038 * s);
      limb(elbow, hand, 0.037 * s, long ? SHIRT : skin, 0.028 * s);
      ball(0.033 * s, skin, ...hand, 6, 4);
    }
    if (gesture === 'read') { block(0.24 * s, 0.015, 0.17 * s, BOOK[i % 3], 0, shoulder - 0.19 * s, 0.33 * s); block(0.22 * s, 0.012, 0.15 * s, WHITE, 0, shoulder - 0.178 * s, 0.33 * s); }

    // head
    limb([0, shoulder + 0.04 * s, 0], [0, head - 0.07 * s, 0], 0.048 * s, skin);
    ball(0.112 * s, skin, 0, head, 0, round, ring);
    put(new THREE.SphereGeometry(0.122 * s, round, ring - 2, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(0.5), hair, 0, head, -0.004);
    for (const side of [-1, 1]) block(0.018 * s, 0.022 * s, 0.01, 0x231a17, side * 0.038 * s, head + 0.004, 0.108 * s);
    if (isGirl) {
      ball(0.05 * s, hair, 0, head + 0.02 * s, -0.11 * s);
      limb([0, head, -0.12 * s], [0, shoulder - 0.08 * s, -0.135 * s], 0.036 * s, hair, 0.018 * s);
    }

    // a small collider for anyone on their feet, so the visitor walks round them
    if (!sitting) {
      solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
      build.contact(x - 0.18, z - 0.18, x + 0.18, z + 0.18, floor + 0.012, 0.35);
    }
    people.push({ x, z, sitting });
    return { at, shoulder, head, s, ball, block, limb };
  }

  // on phones, every other one of a group is left out
  const group = (list, draw) => list.forEach((item, i) => { if (!mobile || i % 2 === 0) draw(item, i); });

  const north = 0, south = Math.PI, west = Math.PI / 2, east = -Math.PI / 2;
  const ROOM = 0.08; // top of the floor tiles indoors

  // ---- classroom: at the desks, facing the screen --------------------------
  const desks = [];
  for (const [x, z] of [[-23.4, -21.8], [-21.6, -19.5], [-19.8, -21.8], [-18, -19.5], [-23.4, -14.5], [-21.6, -12.2], [-19.8, -14.5], [-18, -12.2], [-23.4, -19.5], [-19.8, -19.5], [-21.6, -14.5], [-18, -14.5]]) {
    desks.push([x + 0.7, z - 0.38], [x + 0.7, z + 0.38]);
  }
  group(desks, ([x, z], i) => person(x, z, west, { pose: 'sit', seat: 0.47, floor: ROOM, top: 0.74, arms: i % 6 ? 'desk' : 'up' }));

  // ---- library: reading at the tables, one at the shelf --------------------
  group([[-22.6, -41.33, south], [-20.4, -41.33, south], [-22.6, -38.67, north], [-20.4, -36.83, south], [-22.6, -34.17, north], [-20.4, -34.17, north], [-22.6, -32.33, south], [-20.4, -29.67, north]],
    ([x, z, yaw]) => person(x, z, yaw, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'read', outfit: 'shirt' }));
  person(-18.4, -25.5, south, { outfit: 'shirt', floor: ROOM, arms: 'reach', girl: true });

  // ---- science lab: lab coats at the benches -------------------------------
  group([[28.6, -23.35, north], [30.6, -23.35, north], [29, -20.15, south], [31.6, -20.15, south], [28.6, -17.85, north], [31, -17.85, north], [29.4, -14.65, south], [32, -14.65, south]],
    ([x, z, yaw]) => person(x, z, yaw, { outfit: 'lab', floor: ROOM }));

  // ---- computer lab --------------------------------------------------------
  const computers = [];
  for (const z of [-43, -39, -35, -31]) for (const x of [28.1, 30.1, 32.1]) computers.push([x, z]);
  group(computers.filter((_, i) => i % 3 !== 2), ([x, z]) => person(x, z, east, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'shirt' }));

  // ---- art table and dance mats --------------------------------------------
  person(19.5, -3.65, south, { outfit: 'house', house: 2, floor: ROOM });
  if (!mobile) person(20.8, -2.2, west, { outfit: 'house', house: 1, floor: ROOM });
  group([[25.6, -2.5], [28.6, -2.5], [27.1, -1.8]], ([x, z]) => person(x, z, north, { outfit: 'white', girl: true, floor: 0.1, arms: 'dance' }));

  // ---- auditorium: a few rows of an audience -------------------------------
  const audience = [];
  for (const x of [-19, -15.6, -13.9, -10.5, -7.1]) for (const z of [-85.12, -83.68, -80.8, -77.2, -74.32, -66.4, -63.52, -61.36]) if ((Math.round(x * 3 + z * 7) & 3) < 2) audience.push([x, z]);
  group(audience, ([x, z]) => person(x - 0.04, z, west, { pose: 'sit', seat: 0.5, floor: 0.02 }));
  group([[-23.6, -75.2], [-23.2, -72], [-23.6, -68.8]], ([x, z]) => person(x, z, east, { outfit: 'white', girl: true, floor: 0.815, arms: 'dance' })); // on the stage

  // ---- amphitheatre: seated on the curved steps ----------------------------
  const steps = [];
  for (const [row, angles] of [[0, [-0.62, -0.4, -0.2, 0.18, 0.46, 0.66]], [1, [-0.7, -0.52, -0.3, -0.16, 0.24, 0.4, 0.6]], [2, [-0.66, -0.34, 0.15, 0.3, 0.52, 0.72]]]) {
    for (const a of angles) steps.push([row, a]);
  }
  group(steps, ([row, a]) => {
    const r = 6.4 + row * 1.9 + 0.42, h = 0.17 + row * 0.17;
    person(hub[0] + Math.sin(a) * r, hub[1] + Math.cos(a) * r, a, { pose: 'sit', seat: h, floor: row ? h - 0.17 : 0 });
  });

  // ---- cafeteria: eating at the long tables --------------------------------
  const diners = [];
  for (const [x, z] of [[36, -75], [40, -63], [44, -75], [36, -63], [41, -68], [40, -75]]) {
    for (const [dx, dz] of [[-1.3, -1], [1.3, 0], [-1.3, 1], [1.3, -1]]) diners.push([x + dx, z + dz, dx < 0 ? east : west, x + dx * 0.55, z + dz]);
  }
  group(diners, ([x, z, yaw, px, pz]) => {
    person(x, z, yaw, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'house' });
    const plate = new THREE.CylinderGeometry(0.17, 0.15, 0.025, 14); plate.translate(px, 0.763, pz); build.add(plate, 0xc3c8cc, 'metal');
  });

  // ---- tinkering and language labs -----------------------------------------
  group([[-11, -106.6, north], [-7, -106.6, north], [-9, -97.9, south]], ([x, z, yaw]) => person(x, z, yaw, { pose: 'sit', seat: 0.62, floor: ROOM, arms: 'desk', top: 0.85, outfit: 'shirt' }));
  group([[33.7, -108.65], [37.2, -108.65], [40.7, -108.65], [35.45, -105.45], [38.95, -105.45]], ([x, z]) => person(x, z, north, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'shirt' }));

  // ---- indoor hall: badminton, table tennis and chess ----------------------
  const racket = (p, hex = 0x26272b) => {
    p.limb([0.22 * p.s, p.shoulder - 0.46 * p.s, 0.22 * p.s], [0.26 * p.s, p.shoulder - 0.3 * p.s, 0.4 * p.s], 0.012, hex);
    const ring = new THREE.TorusGeometry(0.09, 0.01, 4, 14); ring.translate(...p.at(0.28 * p.s, p.shoulder - 0.22 * p.s, 0.45 * p.s)); build.add(ring, hex, 'plain');
  };
  for (const [x, z, yaw] of [[78, -79.5, south], [80.5, -68.5, north]]) racket(person(x, z, yaw, { outfit: 'house', pose: 'run', floor: 0.02 }));
  group([[67.45, -78.9, east], [72.55, -78.9, west], [85.45, -71.9, east], [90.55, -71.9, west]], ([x, z, yaw]) => person(x, z, yaw, { outfit: 'house', floor: 0.02 }));
  group([[68, -64.4, east], [70, -64.4, west], [84.5, -64.4, east], [86.5, -64.4, west]], ([x, z, yaw]) => person(x, z, yaw, { pose: 'sit', seat: 0.47, floor: 0.02, arms: 'desk', top: 0.73, outfit: 'house' }));

  // ---- basketball: white uniform on one court, house kit on the other ------
  const shooter = person(47, -133.8, north, { outfit: 'white', girl: true, floor: 0.05, arms: 'up' });
  shooter.ball(0.12, BALL, 0, shooter.shoulder + 0.4, 0.22);
  group([[44.5, -130, 0.5], [50, -131, -0.6], [45.5, -123.5, 0.1], [51, -125, -0.3], [42.5, -127.5, 0.9]], ([x, z, yaw]) => person(x, z, yaw, { outfit: 'white', girl: true, pose: 'run', floor: 0.05 }));
  group([[61, -131, -0.2], [65, -127, 0.6], [59, -122, 2.6], [66, -120.5, -2.8]], ([x, z, yaw], i) => person(x, z, yaw, { outfit: 'house', house: i % 2, girl: false, pose: 'run', floor: 0.05 }));
  const orange = new THREE.SphereGeometry(0.12, 10, 8); orange.translate(63, 0.9, -128.6); build.add(orange, BALL, 'plain');

  // ---- playground: football ------------------------------------------------
  const kicker = person(105, 24, east + 0.3, { outfit: 'house', house: 2, girl: false, pose: 'kick', floor: 0.06 });
  kicker.ball(0.11, WHITE, 0.08, 0.2, 0.68);
  group([[108.5, 20, 2.4], [110, 28.5, 1.2], [102.5, 30, -0.6], [113, 23, 1.6], [100, 19, -2.2], [86, -6, 1.1], [89.5, -10, -2], [84, -13, 0.2], [75.5, -19, -1.9], [77, -14.5, 0.5]],
    ([x, z, yaw], i) => person(x, z, yaw, { outfit: 'house', house: (i % 3) + (i % 3 === 2 ? 1 : 0), girl: false, pose: 'run', floor: 0.02 }));

  // ---- play area: younger children -----------------------------------------
  group([[-24, 8.5, 1.9], [-21.5, 9.5, -2.4], [-28, 13.6, 0.4], [-34.5, 12.5, -1.3], [-20.5, 5.5, 2.8]],
    ([x, z, yaw], i) => person(x, z, yaw, { outfit: 'house', junior: true, pose: i % 2 ? 'walk' : 'run', floor: 0.05 }));

  // ---- courtyard, front path and buses -------------------------------------
  person(-1.1, -21.7, north, { pose: 'sit', seat: 0.5, arms: 'read' });
  if (!mobile) person(0.1, -21.7, north, { pose: 'sit', seat: 0.5 });
  group([[6.2, -31, south + 0.5], [7, -31.2, south + 0.5], [12, -25.5, -2.4], [12.9, -26.3, 0.7]], ([x, z, yaw], i) => person(x, z, yaw, { pose: i < 2 ? 'walk' : 'stand', floor: 0.03 }));
  group([[-5.5, 24, 0.15], [-4.6, 24.3, 0.15], [5.5, 44, 0.1]], ([x, z, yaw]) => person(x, z, yaw, { pose: 'walk' }));
  group([[-15, 37.2, west], [-15, 38.3, west], [-15.2, 39.6, west - 0.3]], ([x, z, yaw], i) => {
    const p = person(x, z, yaw, {});
    p.block(0.28 * p.s, 0.36 * p.s, 0.14 * p.s, BOOK[i % 3], 0, p.shoulder - 0.2 * p.s, -0.17 * p.s);
  });

  return people;
}
