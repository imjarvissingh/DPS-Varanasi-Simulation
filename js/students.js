// Drawn students in DPS uniform. Every figure is invented: simple shapes and a
// plain face, not a copy of any child. How they move is in crowd.js.
//
// Uniform after photos on the school's website: white shirt, green sleeveless
// sweater, green tie and grey trousers; house T-shirts with a coloured chest
// band and track pants; white skirts with a green belt; white lab coats.
// Approximate: the junior uniform, the blue house's track pants and when each
// set is worn.
import * as THREE from 'three';
import { createCrowd, loop, BONE } from './crowd.js';

const SHIRT = 0xf4f4ef, VEST = 0x1f4a38, TIE = 0x14362a, GREY = 0x6b6d73, SHOE = 0x1c1c1f, CARD = 0xffffff;
const LANYARD = 0x1d6b45, WHITE = 0xfafaf7, BALL = 0xd9661f, BOOK = [0x2f6fae, 0xb03a2e, 0xd9a21b];
const HOUSE = [0xb32d2f, 0x2c7a49, 0xe8b820, 0x24335e];
const SKIN = [0xc68a62, 0xa9714f, 0xd9a07a, 0x935f41];
const HAIR = [0x1a1412, 0x241913, 0x0f0c0b];

export function addStudents({ scene, build, solid, mobile, hub, interiors }) {
  const people = []; // where each one is, for the checks
  const crowd = createCrowd({ scene, build, interiors });
  const up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(), turn = new THREE.Quaternion();
  const [round, ring] = mobile ? [8, 6] : [12, 9]; // fewer facets on phones
  let n = 0;

  // ---- one figure ----------------------------------------------------------
  // floor: the height of the ground under the feet; seat: the top of the seat.
  // u is to the figure's right and v is ahead of it.
  function person(x, z, yaw, { outfit = 'winter', pose = 'stand', arms, floor = 0, seat, top, junior = false, girl, house, act = 'chat', unit, aside = 0 } = {}) {
    if (unit) ({ x, z, yaw } = unit.spot(aside));
    const i = n++;
    const isGirl = girl ?? i % 2 === 1;
    const colour = HOUSE[house ?? i % 4];
    const skin = SKIN[(i * 7) % SKIN.length], hair = HAIR[(i * 5) % HAIR.length];
    const s = (junior ? 0.74 : 0.96) + ((i * 37) % 9) * 0.008;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const at = (u, y, v) => [x + u * cos - v * sin, y, z - u * sin - v * cos];
    const sitting = pose === 'sit';
    const hip = sitting ? seat + 0.07 : floor + 0.84 * s;
    const shoulder = hip + 0.45 * s;
    const head = shoulder + 0.2 * s;

    // elbows and hands, then knees and ankles: they are also where the joints are
    const gesture = arms ?? (sitting ? 'lap' : 'down');
    const arm = [-1, 1].map((side) => {
      const su = side * 0.175 * s, start = [su, shoulder - 0.02 * s, 0];
      let elbow = [side * 0.22 * s, shoulder - 0.29 * s, 0], hand = [side * 0.22 * s, shoulder - 0.54 * s, 0.03];
      if (gesture === 'lap') { elbow = [side * 0.21 * s, shoulder - 0.28 * s, 0.05]; hand = [side * 0.08 * s, hip + 0.09, 0.22 * s]; }
      if (gesture === 'desk') { elbow = [side * 0.22 * s, shoulder - 0.25 * s, 0.1 * s]; hand = [side * 0.11 * s, top + 0.035, 0.34 * s]; }
      if (gesture === 'read') { elbow = [side * 0.21 * s, shoulder - 0.27 * s, 0.1 * s]; hand = [side * 0.1 * s, shoulder - 0.2 * s, 0.3 * s]; }
      if (gesture === 'reach' && side > 0) { elbow = [0.22 * s, shoulder - 0.04 * s, 0.2 * s]; hand = [0.14 * s, shoulder + 0.14 * s, 0.4 * s]; }
      if (gesture === 'up') { elbow = [side * 0.22 * s, shoulder + 0.05 * s, 0.14 * s]; hand = [side * 0.1 * s, shoulder + 0.3 * s, 0.2 * s]; }
      return { side, start, elbow, hand };
    });
    const skirt = outfit === 'white' && isGirl;
    const leg = [-1, 1].map((side) => {
      const u = side * 0.085 * s;
      let knee = [u, floor + 0.45 * s, 0], ankle = [u, floor + 0.07, 0];
      if (sitting) { knee = [u * 1.1, Math.max(hip + 0.01, floor + 0.45 * s), 0.36 * s]; ankle = [u * 1.1, floor + 0.07, 0.4 * s]; }
      return { side, u, knee, ankle };
    });

    const pivots = [[0, floor, 0], [0, hip, 0], [0, head - 0.08 * s, 0], arm[0].start, arm[0].elbow, arm[1].start, arm[1].elbow];
    if (!sitting) pivots.push([leg[0].u, hip, 0], leg[0].knee, [leg[1].u, hip, 0], leg[1].knee);
    const f = crowd.figure({ x, z, floor, yaw, pivots, act });
    Object.assign(f, { s, shoulder, at });
    if (unit) unit.join(f, aside);

    // every shape hangs on one bone
    let bone = BONE.root;
    const put = (g, hex, u, y, v) => {
      g.translate(u, 0, -v); g.rotateY(yaw); g.translate(x, y, z);
      f.add(g, hex, bone);
    };
    const limb = (a, b, r, hex, r2 = r) => {
      const [p, q] = [at(...a), at(...b)];
      along.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const g = new THREE.CylinderGeometry(r2, r, along.length(), 6).applyQuaternion(turn.setFromUnitVectors(up, along.normalize()));
      g.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
      f.add(g, hex, bone);
    };
    const block = (w, h, d, hex, u, y, v) => put(new THREE.BoxGeometry(w, h, d), hex, u, y, v);
    const ball = (r, hex, u, y, v, w = round, h = ring) => put(new THREE.SphereGeometry(r, w, h), hex, u, y, v);
    const tube = (rTop, rBottom, h, hex, y, v = 0, flat = 0.66) => put(new THREE.CylinderGeometry(rTop, rBottom, h, round).scale(1, 1, flat), hex, 0, y, v);

    // legs and shoes
    const trousers = outfit === 'house' ? colour : outfit === 'white' ? WHITE : GREY;
    for (const { side, u, knee, ankle } of leg) {
      // the legs of someone sitting stay still with the hips
      const thigh = sitting ? BONE.root : side < 0 ? BONE.thighL : BONE.thighR;
      const shin = sitting ? BONE.root : side < 0 ? BONE.shinL : BONE.shinR;
      bone = thigh;
      limb([u, hip, 0], knee, 0.07 * s, skirt ? skin : trousers, 0.052 * s);
      bone = shin;
      limb(knee, ankle, 0.052 * s, skirt ? skin : trousers, 0.04 * s);
      if (skirt) limb([ankle[0], ankle[1] + 0.2 * s, ankle[2]], ankle, 0.045 * s, WHITE, 0.043 * s); // socks
      bone = thigh;
      if (outfit === 'house') limb([u + side * 0.066 * s, hip, 0], [knee[0] + side * 0.05 * s, knee[1], knee[2]], 0.01, WHITE);
      bone = shin;
      if (outfit === 'house') limb([knee[0] + side * 0.05 * s, knee[1], knee[2]], [ankle[0] + side * 0.037 * s, ankle[1], ankle[2]], 0.01, WHITE);
      block(0.09 * s, 0.07, 0.2 * s, SHOE, ankle[0], ankle[1] - 0.035, ankle[2] + 0.04 * s);
    }

    // body
    bone = BONE.torso;
    const bodyColour = outfit === 'winter' ? VEST : SHIRT;
    tube(0.155 * s, 0.135 * s, 0.47 * s, bodyColour, hip + 0.235 * s);
    tube(0.075 * s, 0.155 * s, 0.05 * s, bodyColour, shoulder + 0.045 * s); // shoulders
    bone = BONE.root; // the skirt or waistband stays with the hips
    if (skirt) { tube(0.14 * s, 0.24 * s, 0.4 * s, WHITE, hip - 0.16 * s, 0, 0.8); tube(0.145 * s, 0.145 * s, 0.05 * s, LANYARD, hip + 0.03 * s); }
    else tube(0.138 * s, 0.138 * s, 0.07 * s, trousers, hip + 0.02 * s);
    bone = BONE.torso;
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
      bone = BONE.root;
      if (!sitting) tube(0.17 * s, 0.19 * s, 0.34 * s, WHITE, hip - 0.19 * s, 0, 0.72); // coat tails
      bone = BONE.torso;
      for (const side of [-1, 1]) limb([side * 0.06 * s, shoulder + 0.04 * s, front], [0, shoulder - 0.22 * s, front + 0.022 * s], 0.008, LANYARD);
      block(0.07 * s, 0.09 * s, 0.01, CARD, 0, shoulder - 0.26 * s, front + 0.028 * s);
    }

    // arms and hands
    const long = outfit === 'winter' || outfit === 'lab';
    for (const { side, start, elbow, hand } of arm) {
      bone = side < 0 ? BONE.armL : BONE.armR;
      limb(start, elbow, 0.048 * s, long ? SHIRT : bodyColour, 0.038 * s);
      bone = side < 0 ? BONE.foreL : BONE.foreR;
      limb(elbow, hand, 0.037 * s, long ? SHIRT : skin, 0.028 * s);
      ball(0.033 * s, skin, ...hand, 6, 4);
    }
    bone = BONE.torso;
    if (gesture === 'read') { block(0.24 * s, 0.015, 0.17 * s, BOOK[i % 3], 0, shoulder - 0.19 * s, 0.33 * s); block(0.22 * s, 0.012, 0.15 * s, WHITE, 0, shoulder - 0.178 * s, 0.33 * s); }

    // head
    limb([0, shoulder + 0.04 * s, 0], [0, head - 0.07 * s, 0], 0.048 * s, skin);
    bone = BONE.head;
    ball(0.112 * s, skin, 0, head, 0, round, ring);
    put(new THREE.SphereGeometry(0.122 * s, round, ring - 2, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(0.5), hair, 0, head, -0.004);
    for (const side of [-1, 1]) block(0.018 * s, 0.022 * s, 0.01, 0x231a17, side * 0.038 * s, head + 0.004, 0.108 * s);
    if (isGirl) {
      ball(0.05 * s, hair, 0, head + 0.02 * s, -0.11 * s);
      limb([0, head, -0.12 * s], [0, shoulder - 0.08 * s, -0.135 * s], 0.036 * s, hair, 0.018 * s);
    }

    // a small collider for anyone standing about, so the visitor walks round
    // them. Walkers have none: they wait for the visitor instead.
    if (!sitting && !unit) {
      solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2);
      build.contact(x - 0.18, z - 0.18, x + 0.18, z + 0.18, floor + 0.012, 0.35);
    }
    people.push({ x, z, sitting, figure: f });
    return f;
  }

  // on phones, every other one of a group is left out
  const group = (list, draw) => list.forEach((item, i) => { if (!mobile || i % 2 === 0) draw(item, i); });

  const north = 0, south = Math.PI, west = Math.PI / 2, east = -Math.PI / 2;
  const ROOM = 0.08; // top of the floor tiles indoors

  // ---- classroom: at the desks, facing the screen --------------------------
  crowd.room('classroom', { range: 22 });
  const desks = [];
  for (const [x, z] of [[-23.4, -21.8], [-21.6, -19.5], [-19.8, -21.8], [-18, -19.5], [-23.4, -14.5], [-21.6, -12.2], [-19.8, -14.5], [-18, -12.2], [-23.4, -19.5], [-19.8, -19.5], [-21.6, -14.5], [-18, -14.5]]) {
    desks.push([x + 0.7, z - 0.38], [x + 0.7, z + 0.38]);
  }
  group(desks, ([x, z], i) => {
    // Invented classroom activity. Match the device desks in world.js.
    const laptop = i === 2 || i === 10 || i === 16;
    const act = laptop ? 'type' : i % 6 === 0 ? 'raise' : i % 8 === 2 ? 'listen' : 'write';
    person(x, z, west, { pose: 'sit', seat: 0.47, floor: ROOM, top: laptop ? 0.76 : 0.74,
      arms: act === 'raise' ? 'up' : 'desk', act });
  });

  // ---- library: reading at the tables, one at the shelf --------------------
  crowd.room('library', { range: 22 });
  group([[-22.6, -41.33, south], [-20.4, -41.33, south], [-22.6, -38.67, north], [-20.4, -36.83, south], [-22.6, -34.17, north], [-20.4, -34.17, north], [-22.6, -32.33, south], [-20.4, -29.67, north]],
    ([x, z, yaw]) => person(x, z, yaw, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'read', outfit: 'shirt', act: 'read' }));
  person(-18.4, -25.5, south, { outfit: 'shirt', floor: ROOM, arms: 'reach', girl: true, act: 'shelf' });

  // ---- science lab: lab coats at the benches -------------------------------
  crowd.room('science', { range: 22 });
  group([[28.6, -23.35, north], [30.6, -23.35, north], [29, -20.15, south], [31.6, -20.15, south], [28.6, -17.85, north], [31, -17.85, north], [29.4, -14.65, south], [32, -14.65, south]],
    ([x, z, yaw]) => person(x, z, yaw, { outfit: 'lab', floor: ROOM, act: 'lab' }));

  // ---- computer lab --------------------------------------------------------
  crowd.room('computer', { range: 22 });
  const computers = [];
  for (const z of [-43, -39, -35, -31]) for (const x of [28.1, 30.1, 32.1]) computers.push([x, z]);
  group(computers.filter((_, i) => i % 3 !== 2), ([x, z]) => person(x, z, east, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'shirt', act: 'type' }));

  // ---- art table and dance mats --------------------------------------------
  crowd.room('arts', { range: 22 });
  person(19.5, -3.65, south, { outfit: 'house', house: 2, floor: ROOM, act: 'paint' });
  if (!mobile) person(20.8, -2.2, west, { outfit: 'house', house: 1, floor: ROOM, act: 'paint' });
  group([[25.6, -2.5], [28.6, -2.5], [27.1, -1.8]], ([x, z]) => person(x, z, north, { outfit: 'white', girl: true, floor: 0.1, act: 'dance' }));

  // ---- auditorium: a few rows of an audience -------------------------------
  crowd.room('auditorium', { range: 30 });
  const audience = [];
  for (const x of [-19, -15.6, -13.9, -10.5, -7.1]) for (const z of [-85.12, -83.68, -80.8, -77.2, -74.32, -66.4, -63.52, -61.36]) if ((Math.round(x * 3 + z * 7) & 3) < 2) audience.push([x, z]);
  group(audience, ([x, z]) => person(x - 0.04, z, west, { pose: 'sit', seat: 0.5, floor: 0.02, act: 'listen' }));
  group([[-23.6, -75.2], [-23.2, -72], [-23.6, -68.8]], ([x, z]) => person(x, z, east, { outfit: 'white', girl: true, floor: 0.815, act: 'dance' })); // on the stage

  // ---- amphitheatre: seated on the curved steps ----------------------------
  crowd.room('amphitheatre', { range: 35 });
  const steps = [];
  for (const [row, angles] of [[0, [-0.62, -0.4, -0.2, 0.18, 0.46, 0.66]], [1, [-0.7, -0.52, -0.3, -0.16, 0.24, 0.4, 0.6]], [2, [-0.66, -0.34, 0.15, 0.3, 0.52, 0.72]]]) {
    for (const a of angles) steps.push([row, a]);
  }
  group(steps, ([row, a]) => {
    const r = 6.4 + row * 1.9 + 0.42, h = 0.17 + row * 0.17;
    person(hub[0] + Math.sin(a) * r, hub[1] + Math.cos(a) * r, a, { pose: 'sit', seat: h, floor: row ? h - 0.17 : 0, act: 'listen' });
  });

  // ---- cafeteria: eating at the long tables --------------------------------
  crowd.room('cafeteria', { range: 28 });
  const diners = [];
  for (const [x, z] of [[36, -75], [40, -63], [44, -75], [36, -63], [41, -68], [40, -75]]) {
    for (const [dx, dz] of [[-1.3, -1], [1.3, 0], [-1.3, 1], [1.3, -1]]) diners.push([x + dx, z + dz, dx < 0 ? east : west, x + dx * 0.55, z + dz]);
  }
  group(diners, ([x, z, yaw, px, pz]) => {
    person(x, z, yaw, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'house', act: 'eat' });
    const plate = new THREE.CylinderGeometry(0.17, 0.15, 0.025, 14); plate.translate(px, 0.763, pz); build.add(plate, 0xc3c8cc, 'metal');
  });

  // ---- tinkering and language labs -----------------------------------------
  crowd.room('tinkering', { range: 22 });
  group([[-11, -106.6, north], [-7, -106.6, north], [-9, -97.9, south]], ([x, z, yaw], i) => person(x, z, yaw, { pose: 'sit', seat: 0.62, floor: ROOM, arms: 'desk', top: 0.85, outfit: 'shirt', act: i % 2 ? 'write' : 'type' }));
  crowd.room('languages', { range: 22 });
  group([[33.7, -108.65], [37.2, -108.65], [40.7, -108.65], [35.45, -105.45], [38.95, -105.45]], ([x, z], i) => person(x, z, north, { pose: 'sit', seat: 0.47, floor: ROOM, arms: 'desk', top: 0.75, outfit: 'shirt', act: i % 2 ? 'type' : 'write' }));

  // ---- indoor hall: badminton, table tennis and chess ----------------------
  crowd.room('indoor hall', { range: 32 });
  const racket = (f) => {
    const [p, q] = [f.at(0.22 * f.s, f.shoulder - 0.54 * f.s, 0.04), f.at(0.25 * f.s, f.shoulder - 0.56 * f.s, 0.24)];
    along.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const shaft = new THREE.CylinderGeometry(0.012, 0.012, along.length(), 4).applyQuaternion(turn.setFromUnitVectors(up, along.normalize()));
    shaft.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
    f.add(shaft, 0x26272b, BONE.foreR);
    const hoop = new THREE.TorusGeometry(0.09, 0.01, 4, 14);
    hoop.rotateX(Math.PI / 2); hoop.translate(...f.at(0.26 * f.s, f.shoulder - 0.57 * f.s, 0.33));
    f.add(hoop, 0x26272b, BONE.foreR);
  };
  // the shuttle goes over the net and back, 1.6 s each way
  const badminton = [[78, -79.5, south], [80.5, -68.5, north]].map(([x, z, yaw], i) => {
    const f = person(x, z, yaw, { outfit: 'house', floor: 0.02, act: 'rally' });
    Object.assign(f, { hitAt: i * 1.6, every: 3.2, reach: 1 });
    racket(f);
    return [x, z + (i ? -0.55 : 0.55)];
  });
  crowd.ball(0.06, WHITE, (t) => {
    const u = (t % 3.2) / 1.6, k = u % 1;
    const [a, b] = u < 1 ? badminton : [badminton[1], badminton[0]];
    return [a[0] + (b[0] - a[0]) * k, 1.4 + 2.1 * Math.sin(Math.PI * k), a[1] + (b[1] - a[1]) * k];
  });
  // table tennis: two to a table (one table on phones)
  for (const [x, z] of mobile ? [[70, -78.9]] : [[70, -78.9], [88, -71.9]]) {
    [[-2.55, east], [2.55, west]].forEach(([dx, yaw], i) => {
      Object.assign(person(x + dx, z, yaw, { outfit: 'house', floor: 0.02, act: 'rally' }), { hitAt: i * 0.55, every: 1.1, reach: 0.55 });
    });
    crowd.ball(0.035, 0xffa21f, (t) => {
      const u = (t % 1.1) / 0.55, k = u % 1;
      return [x + (u < 1 ? 1 : -1) * (k * 4.2 - 2.1), 0.84 + 0.3 * Math.abs(Math.sin(Math.PI * (1.6 * k + 0.2))), z];
    });
  }
  for (const x of mobile ? [69] : [69, 85.5]) {
    for (const [dx, yaw] of [[-1, east], [1, west]]) person(x + dx, -64.4, yaw, { pose: 'sit', seat: 0.47, floor: 0.02, arms: 'desk', top: 0.73, outfit: 'house', act: 'chess' });
  }

  // ---- walkers and runners go round loops: from, to, half-width, speed ------
  const walk = (a, b, r, speed, start = 0) => crowd.unit(loop(a, b, r), speed, start);
  const runner = (path, options) => person(0, 0, 0, { floor: 0.05, act: 'run', unit: path, ...options });

  // ---- basketball: white uniform on one court, house kit on the other ------
  crowd.room('basketball courts', { range: 60, shadows: false });
  const shooter = person(47, -133.8, north, { outfit: 'white', girl: true, floor: 0.05, arms: 'up', act: 'shoot' });
  const hands = [47, 0.05 + shooter.shoulder + 0.4, -134.05], rim = [47, 3.15, -137.05], under = [47, 0.17, -136.6];
  const arc = (a, b, k, lift) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + lift * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
  crowd.ball(0.12, BALL, (t) => {
    const u = t % 3.5, up = [hands[0], hands[1] + 0.3, hands[2]];
    if (u < 0.6) return [hands[0], hands[1] - 0.12 * Math.sin((Math.PI * u) / 0.6), hands[2]];
    if (u < 0.9) return arc(hands, up, (u - 0.6) / 0.3, 0);
    if (u < 1.9) return arc(up, rim, u - 0.9, 1.1);
    if (u < 2.4) return arc(rim, under, (u - 1.9) * 2, 0);
    return arc(under, hands, (u - 2.4) / 1.1, 0.5);
  });
  [[44, -130.5, 1.5, 0], [50.5, -131, 1.5, 3], [44, -122, 2, 5], [50.5, -122, 2, 1], [47, -126.5, 1.2, 2]].forEach(([x, z, r, start], i) => {
    if (!mobile || i % 2 === 0) runner(walk([x, z], [x, z], r, 2.2, start), { outfit: 'white', girl: true });
  });
  const dribblers = [[61, -131, 2], [65.5, -125, 2], [59.5, -122, 2], [66, -118.5, 1.4]].map(([x, z, r], i) =>
    (mobile && i % 2 ? null : runner(walk([x, z], [x, z], r, 2.4, i * 3), { outfit: 'house', house: i % 2, girl: false })));
  const orange = dribblers[0];
  crowd.ball(0.12, BALL, (t) => {
    const dx = -Math.sin(orange.yaw), dz = -Math.cos(orange.yaw);
    return [orange.x + dx * 0.4 - dz * 0.22, 0.17 + 0.72 * Math.abs(Math.sin(t * 5.5)), orange.z + dz * 0.4 + dx * 0.22];
  });

  // ---- playground: football ------------------------------------------------
  crowd.room('playground', { range: 60, shadows: false });
  const kicker = person(105, 24, east + 0.3, { outfit: 'house', house: 2, girl: false, floor: 0.06, act: 'kick' });
  const tee = kicker.at(0.08, 0.17, 0.62), ahead = [-Math.sin(east + 0.3), -Math.cos(east + 0.3)];
  crowd.ball(0.11, WHITE, (t) => {
    const u = t % 4, d = u > 0.7 && u < 3.7 ? 2.6 * Math.sin((Math.PI * (u - 0.7)) / 3) : 0;
    return [tee[0] + ahead[0] * d, tee[1], tee[2] + ahead[1] * d];
  });
  [[[101, 12], [116, 12], 1.6], [[101, 40], [116, 40], 1.6], [[113, 24], [113, 24], 3], [[97.5, 29], [97.5, 29], 2.4], [[112, 33], [112, 33], 2.2],
    [[72, -31], [90, -31], 2], [[88, -6], [88, -6], 3], [[86, -18], [86, -18], 2.4], [[62, 8], [62, 28], 2], [[75, -17], [75, -17], 2.4]]
    .forEach(([a, b, r], i) => {
      if (!mobile || i % 2 === 0) runner(walk(a, b, r, 2.7, i * 5), { outfit: 'house', house: i % 4, girl: false, floor: 0.02 });
    });

  // ---- play area: younger children -----------------------------------------
  crowd.room('play area', { range: 40, shadows: false });
  [[-28, 10.3, 1.1], [-23.2, 10, 0.8], [-27, 13.8, 1], [-23, 14.8, 1], [-35, 11, 1]].forEach(([x, z, r], i) => {
    const run = i % 2 === 0;
    if (!mobile || run) runner(walk([x, z], [x, z], r, run ? 1.5 : 0.7, i * 2), { outfit: 'house', junior: true, act: run ? 'run' : 'walk' });
  });

  // ---- courtyard, front path and buses -------------------------------------
  crowd.room('courtyard', { range: 40, shadows: false });
  person(-1.1, -21.7, north, { pose: 'sit', seat: 0.5, arms: 'read', act: 'read' });
  if (!mobile) person(0.1, -21.7, north, { pose: 'sit', seat: 0.5, act: 'listen' });
  const friends = walk([5.6, -27], [7.6, -37], 1.1, 0.85);
  for (const aside of [-0.34, 0.34]) person(0, 0, 0, { floor: 0.03, act: 'walk', unit: friends, aside });
  group([[12, -25.5, -2.4], [12.9, -26.3, 0.7]], ([x, z, yaw]) => person(x, z, yaw, { floor: 0.03 }));
  crowd.room('front path', { range: 45, shadows: false });
  const pair = walk([-9, 12], [-9, 27], 1, 0.95, 3);
  for (const aside of [-0.34, 0.34]) person(0, 0, 0, { act: 'walk', unit: pair, aside });
  person(0, 0, 0, { act: 'walk', unit: walk([6, 39], [6, 52], 0.9, 0.9) });
  crowd.room('buses', { range: 45 });
  group([[-15, 37.2, west], [-15, 38.3, west], [-15.2, 39.6, west - 0.3]], ([x, z, yaw], i) => {
    const f = person(x, z, yaw, {});
    const bag = new THREE.BoxGeometry(0.28 * f.s, 0.36 * f.s, 0.14 * f.s);
    bag.rotateY(yaw); bag.translate(...f.at(0, f.shoulder - 0.2 * f.s, -0.17 * f.s));
    f.add(bag, BOOK[i % 3], BONE.torso);
  });

  crowd.finish();
  return { people, crowd };
}
