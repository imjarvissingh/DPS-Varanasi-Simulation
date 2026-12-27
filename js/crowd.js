// Moves the drawn students. Each place has one mesh with a few "bones" per
// figure (body, head, arms, legs), so a whole class costs one draw call. Only
// the places near the visitor and in front of them are animated.
import * as THREE from 'three';

export const BONE = { root: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, thighR: 9, shinR: 10 };
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9];
const TURN = Math.PI * 2;

// 0, rising to 1 and back over `length` seconds, once every `period` seconds
const pulse = (t, period, length) => {
  const u = ((t % period) + period) % period;
  return u < length ? Math.sin((Math.PI * u) / length) : 0;
};

// ---- walking loops -------------------------------------------------------------
// Two straight stretches from a to b joined by half circles of radius r (a plain
// circle when a and b are the same spot). `s` is the distance round it.
export function loop(a, b, r) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = length ? (b[0] - a[0]) / length : 1, dz = length ? (b[1] - a[1]) / length : 0;
  const nx = dz, nz = -dx, arc = Math.PI * r, total = 2 * length + 2 * arc;
  // where a walker is, and which way they head, `aside` metres off the line
  function at(s, aside = 0) {
    s = ((s % total) + total) % total;
    let x, z, hx, hz;
    if (s < length) { x = a[0] + dx * s + nx * r; z = a[1] + dz * s + nz * r; hx = dx; hz = dz; }
    else if (s < length + arc) {
      const t = (s - length) / r;
      x = b[0] + (nx * Math.cos(t) + dx * Math.sin(t)) * r; z = b[1] + (nz * Math.cos(t) + dz * Math.sin(t)) * r;
      hx = -nx * Math.sin(t) + dx * Math.cos(t); hz = -nz * Math.sin(t) + dz * Math.cos(t);
    } else if (s < 2 * length + arc) {
      const d = s - length - arc;
      x = b[0] - dx * d - nx * r; z = b[1] - dz * d - nz * r; hx = -dx; hz = -dz;
    } else {
      const t = (s - 2 * length - arc) / r;
      x = a[0] - (nx * Math.cos(t) + dx * Math.sin(t)) * r; z = a[1] - (nz * Math.cos(t) + dz * Math.sin(t)) * r;
      hx = nx * Math.sin(t) - dx * Math.cos(t); hz = nz * Math.sin(t) - dz * Math.cos(t);
    }
    return { x: x - hz * aside, z: z + hx * aside, hx, hz, yaw: Math.atan2(-hx, -hz) };
  }
  return { at, total };
}

// ---- what each kind of student does --------------------------------------------
// b = bones, T = this student's own clock, t = the place's clock (for things
// done together, like a rally), f = the figure.
const look = (f, T, amount = 0.8) => pulse(T, 7.3, 2.8) * f.side * amount;
function legs(b, f, run) {
  const p = f.stride, k = f.going; // k falls to 0 when a walker stops
  for (const [thigh, shin, arm, sign] of [[BONE.thighL, BONE.shinL, BONE.armL, 1], [BONE.thighR, BONE.shinR, BONE.armR, -1]]) {
    b[thigh].rotation.x = sign * Math.sin(p) * (run ? 0.75 : 0.45) * k;
    b[shin].rotation.x = -Math.max(0, sign * Math.cos(p)) * (run ? 1.3 : 0.7) * k;
    b[arm].rotation.x = -sign * Math.sin(p) * (run ? 0.6 : 0.35) * k;
  }
  if (run) b[BONE.foreL].rotation.x = b[BONE.foreR].rotation.x = 0.4 + 0.9 * k;
  b[BONE.torso].rotation.x = run ? -0.16 * k : -0.03;
  return Math.abs(Math.cos(p)) * (run ? 0.07 : 0.03) * k; // bob
}

const ACTS = {
  write(b, f, T) {
    const away = look(f, T);
    const busy = away ? 0 : pulse(T, 6, 4.4) > 0 ? 1 : 0;
    b[BONE.head].rotation.set(away ? 0 : -0.18 - 0.06 * Math.sin(T * 0.9), away, 0);
    b[BONE.foreR].rotation.set(0.06 * Math.sin(T * 4.5) * busy, 0.22 * Math.sin(T * 9) * busy, 0);
    b[BONE.torso].rotation.x = -0.1 * pulse(T, 9, 5);
  },
  read(b, f, T) {
    const page = pulse(T, 5.5, 1.3);
    b[BONE.head].rotation.set(-0.16 + 0.07 * Math.sin(T * 0.8), look(f, T, 0.6), 0);
    b[BONE.armR].rotation.x = 0.3 * page;
    b[BONE.foreR].rotation.set(0.5 * page, 1.1 * page, 0);
  },
  raise(b, f, T) {
    const down = pulse(T, 11, 5);
    b[BONE.armR].rotation.set(-1.15 * down, 0, 0.22 * Math.sin(T * 6) * (1 - down));
    b[BONE.foreR].rotation.x = -0.5 * down;
    b[BONE.head].rotation.y = look(f, T, 0.5);
  },
  type(b, f, T) {
    // Guessed rhythm. Rest the hands while looking away from the screen.
    const away = pulse(T, 7.3, 2.8);
    const keys = 0.08 * (1 - away) * pulse(T, 3.1, 2.5);
    b[BONE.foreR].rotation.x = keys * Math.sin(T * 11);
    b[BONE.foreL].rotation.x = keys * Math.sin(T * 13 + 2);
    b[BONE.head].rotation.set(-0.22 * (1 - away), away * f.side * 0.48, 0);
    b[BONE.torso].rotation.x = -0.07 * pulse(T, 10, 5);
  },
  eat(b, f, T) {
    const bite = pulse(T, 3.8, 1.6);
    b[BONE.armR].rotation.x = 0.25 * bite;
    b[BONE.foreR].rotation.set(1.35 * bite, 0.3 * bite, 0);
    b[BONE.head].rotation.set(-0.16 * bite, look(f, T), 0);
  },
  listen(b, f, T) {
    b[BONE.head].rotation.set(0.07 * Math.sin(T * 1.3), look(f, T, 0.9), 0);
    b[BONE.torso].rotation.z = 0.05 * Math.sin(T * 0.7);
    if (f.seed % 3 > 1) return;
    const clap = pulse(T, 13, 3.5), beat = 0.3 * Math.sin(T * 15);
    b[BONE.armL].rotation.x = b[BONE.armR].rotation.x = 0.5 * clap;
    b[BONE.foreL].rotation.set(1.1 * clap, -(0.5 + beat) * clap, 0);
    b[BONE.foreR].rotation.set(1.1 * clap, (0.5 + beat) * clap, 0);
  },
  lab(b, f, T) {
    b[BONE.head].rotation.set(-0.2 - 0.15 * Math.sin(T * 0.6), look(f, T), 0);
    b[BONE.armR].rotation.x = 0.3;
    b[BONE.foreR].rotation.set(1.15 + 0.3 * Math.sin(T * 2.2), 0.3 * Math.sin(T * 1.4), 0);
    b[BONE.armL].rotation.x = 0.2;
    b[BONE.foreL].rotation.x = 0.95 + 0.12 * Math.sin(T * 1.7);
    b[BONE.torso].rotation.x = -0.14 * pulse(T, 8, 4);
  },
  shelf(b, f, T) {
    const down = pulse(T, 9, 4);
    b[BONE.armR].rotation.x = 0.14 * Math.sin(T * 1.7) * (1 - down) - 1.1 * down;
    b[BONE.foreR].rotation.x = 0.8 * down;
    b[BONE.head].rotation.x = 0.12 - 0.45 * down;
  },
  paint(b, f, T) {
    b[BONE.armR].rotation.x = 0.7 + 0.25 * Math.sin(T * 2);
    b[BONE.foreR].rotation.set(0.8 + 0.2 * Math.sin(T * 3.1), 0.35 * Math.sin(T * 2.6), 0);
    b[BONE.head].rotation.y = look(f, T);
  },
  dance(b, f, T, t, out) {
    const beat = Math.sin(t * 3.2);
    out.y = Math.abs(beat) * 0.08;
    out.yaw = 0.6 * Math.sin(t * 0.9);
    b[BONE.torso].rotation.z = 0.14 * beat;
    b[BONE.head].rotation.z = -0.1 * beat;
    b[BONE.armR].rotation.z = b[BONE.armL].rotation.z = 0.55 * beat;
    b[BONE.foreR].rotation.z = b[BONE.foreL].rotation.z = 0.35 * Math.cos(t * 3.2);
    b[BONE.thighL].rotation.x = 0.3 * Math.max(0, beat);
    b[BONE.shinL].rotation.x = -0.55 * Math.max(0, beat);
    b[BONE.thighR].rotation.x = 0.3 * Math.max(0, -beat);
    b[BONE.shinR].rotation.x = -0.55 * Math.max(0, -beat);
  },
  chat(b, f, T, t, out) {
    const hand = pulse(T, 6, 2.6);
    out.yaw = 0.18 * Math.sin(T * 0.5);
    b[BONE.torso].rotation.z = 0.04 * Math.sin(T * 0.8);
    b[BONE.head].rotation.set(0.09 * Math.sin(T * 2.3) * (hand ? 1 : 0), 0.5 * Math.sin(T * 0.7), 0);
    b[BONE.armR].rotation.x = 0.5 * hand;
    b[BONE.foreR].rotation.x = 1.1 * hand + 0.12 * Math.sin(T * 5) * hand;
  },
  walk(b, f, T, t, out) {
    out.y = legs(b, f, false);
    b[BONE.head].rotation.y = look(f, T, 0.5);
  },
  run(b, f, T, t, out) {
    out.y = legs(b, f, true);
  },
  kick(b, f, T, t) {
    const u = t % 4;
    const swing = u < 0.45 ? -0.7 * Math.sin((Math.PI * u) / 0.45) : u < 0.95 ? 1.1 * Math.sin((Math.PI * (u - 0.45)) / 0.5) : 0;
    b[BONE.thighR].rotation.x = swing;
    b[BONE.shinR].rotation.x = Math.min(0, swing);
    b[BONE.armL].rotation.z = -0.5 * Math.abs(swing);
    b[BONE.armR].rotation.z = 0.5 * Math.abs(swing);
    b[BONE.head].rotation.x = -0.2;
  },
  shoot(b, f, T, t, out) {
    const crouch = pulse(t, 3.5, 0.6), jump = pulse(t - 0.6, 3.5, 0.6);
    out.y = 0.3 * jump - 0.12 * crouch;
    b[BONE.thighL].rotation.x = b[BONE.thighR].rotation.x = 0.5 * crouch;
    b[BONE.shinL].rotation.x = b[BONE.shinR].rotation.x = -0.9 * crouch;
    b[BONE.armL].rotation.x = b[BONE.armR].rotation.x = -0.9 * crouch + 0.35 * jump;
    b[BONE.head].rotation.x = 0.15;
  },
  rally(b, f, T, t, out) {
    // their stroke is timed to the shuttle or ball arriving
    const u = (((t - f.hitAt) % f.every) + f.every) % f.every;
    const back = u > f.every - 0.35 ? Math.sin((Math.PI * (u - f.every + 0.35)) / 0.7) : 0;
    const hit = u < 0.35 ? Math.cos((Math.PI * u) / 0.7) : 0;
    const swing = hit * 1.4 - back * 0.7;
    b[BONE.armR].rotation.x = swing * f.reach;
    b[BONE.foreR].rotation.x = 0.5 * hit * f.reach;
    b[BONE.torso].rotation.y = 0.35 * swing;
    b[BONE.head].rotation.x = 0.1 * f.reach;
    out.side = 0.35 * f.reach * Math.sin((t - f.hitAt) * (Math.PI / f.every));
    b[BONE.thighL].rotation.x = 0.22 * Math.sin(t * 5) * f.reach;
    b[BONE.thighR].rotation.x = -0.22 * Math.sin(t * 5) * f.reach;
  },
  chess(b, f, T) {
    const move = pulse(T, 8, 2.2);
    b[BONE.armR].rotation.x = 0.55 * move;
    b[BONE.foreR].rotation.x = 0.25 * move;
    b[BONE.head].rotation.set(-0.2 - 0.12 * move, look(f, T, 0.3), 0);
    b[BONE.torso].rotation.x = -0.12 * pulse(T, 8, 3);
  },
};

export function createCrowd({ scene, build, interiors }) {
  const places = []; // one mesh each
  const units = [];  // walkers and runners, alone or side by side
  const figures = [];
  const balls = [];
  let place, seed = 0;

  // start a new place; its figures share one mesh
  function room(name, { range = 40, shadows = true } = {}) {
    place = { name, range, shadows, figures: [], parts: [], units: [], balls: [], bones: [], roots: [], t: 0 };
    places.push(place);
  }

  // pivots: [u, height, v] for each bone, in the figure's own frame
  function figure({ x, z, floor, yaw, pivots, act }) {
    const first = place.bones.length;
    const bones = pivots.map(() => new THREE.Bone());
    const local = pivots.map(([u, y, v], i) => new THREE.Vector3(u, i ? y - floor : 0, -v));
    bones.forEach((bone, i) => {
      if (!i) return;
      bone.position.copy(local[i]).sub(local[PARENT[i]]);
      bones[PARENT[i]].add(bone);
    });
    bones[0].position.set(x, floor, z);
    bones[0].rotation.y = yaw;
    place.roots.push(bones[0]);
    place.bones.push(...bones);
    seed++;
    const f = {
      x, z, floor, yaw, act, bones, first, place: place.name,
      seed: (seed * 2.3999) % 19, rate: 0.85 + ((seed * 7) % 10) * 0.035, side: seed % 2 ? 1 : -1,
      stride: Math.PI / 2, going: 1, hitAt: 0, every: 2.4, reach: 1, unit: null,
    };
    place.figures.push(f);
    figures.push(f);
    // g is already in world space; bone is one of BONE
    f.add = (g, hex, bone) => {
      place.parts.push({ g, hex, bone: first + (bone < bones.length ? bone : 0), x, z });
    };
    return f;
  }

  // put a figure on a walking loop, `ahead` metres along and `aside` metres over
  function unit(path, speed, start = 0) {
    const u = { path, speed, s: start, v: speed, members: [] };
    units.push(u);
    place.units.push(u);
    return {
      spot: (aside = 0) => path.at(start, aside),
      join(f, aside = 0) { f.unit = u; f.aside = aside; u.members.push(f); },
    };
  }

  // at(t) gives [x, y, z]
  function ball(radius, hex, at, kind = 'plain') {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 }));
    mesh.position.set(...at(0));
    mesh.matrixAutoUpdate = true;
    scene.add(mesh);
    const b = { mesh, at };
    place.balls.push(b);
    balls.push(b);
  }

  // ---- posing -------------------------------------------------------------
  const out = { y: 0, yaw: 0, side: 0 };
  function pose(p) {
    for (const f of p.figures) {
      for (let i = 1; i < f.bones.length; i++) f.bones[i].rotation.set(0, 0, 0);
      out.y = out.yaw = out.side = 0;
      let { x, z, yaw } = f;
      if (f.unit) {
        const to = f.unit.path.at(f.unit.s, f.aside);
        ({ x, z, yaw } = to);
        f.x = x; f.z = z; f.yaw = yaw;
      }
      ACTS[f.act](f.bones, f, p.t * f.rate + f.seed, p.t, out);
      const root = f.bones[0];
      root.position.set(x + Math.cos(yaw) * out.side, f.floor + out.y, z - Math.sin(yaw) * out.side);
      root.rotation.y = yaw + out.yaw;
    }
    for (const b of p.balls) b.mesh.position.set(...b.at(p.t));
    p.mesh.updateMatrixWorld(true);
  }

  // walkers keep going, and wait rather than walk into the visitor
  function advance(p, dt, me) {
    p.t = (p.t + dt) % 3600;
    for (const u of p.units) {
      const waiting = me && u.members.some((f) => {
        const dx = me.x - f.x, dz = me.z - f.z, d = Math.hypot(dx, dz);
        return d < 0.7 || (d < 1.7 && -Math.sin(f.yaw) * dx - Math.cos(f.yaw) * dz > 0);
      });
      u.v += ((waiting ? 0 : u.speed) - u.v) * Math.min(1, dt * 6);
      u.s = (u.s + u.v * dt) % u.path.total;
      for (const f of u.members) {
        f.going = Math.min(1, u.v / u.speed);
        f.stride = (f.stride + (u.v * dt * TURN) / (f.act === 'run' ? 2 : 1.25)) % TURN;
      }
    }
  }

  // ---- the meshes ---------------------------------------------------------
  let blobs, walkers = [];
  const dummy = new THREE.Object3D();
  function placeBlobs() {
    walkers.forEach((f, i) => {
      dummy.position.set(f.x, f.floor + 0.012, f.z);
      dummy.updateMatrix();
      blobs.setMatrixAt(i, dummy.matrix);
    });
    blobs.instanceMatrix.needsUpdate = true;
  }

  function finish() {
    const base = build.material('plain');
    const material = base.clone();
    material.onBeforeCompile = base.onBeforeCompile;
    const inside = (x, z) => interiors.some(([x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2);
    const colour = new THREE.Color();
    for (const p of places) {
      const count = p.parts.reduce((n, { g }) => n + g.attributes.position.count, 0);
      const positions = new Float32Array(count * 3), normals = new Int8Array(count * 3), colors = new Uint16Array(count * 3);
      const skinIndex = new Uint16Array(count * 4), skinWeight = new Uint8Array(count * 4), indoor = new Uint8Array(count);
      // Preserve shared vertices within each part, including its normal seams.
      const Index = count >= 65535 ? Uint32Array : Uint16Array;
      const indices = new Index(p.parts.reduce((n, { g }) => n + (g.index?.count ?? g.attributes.position.count), 0));
      let o = 0, cursor = 0;
      for (const { g, hex, bone, x, z } of p.parts) {
        const at = g.attributes.position.array, n = g.attributes.normal.array;
        const index = g.index?.array;
        const size = index ? index.length : g.attributes.position.count;
        for (let i = 0; i < size; i++) indices[cursor++] = o + (index ? index[i] : i);
        colour.set(hex);
        const lit = inside(x, z) ? 92 : 0;
        for (let i = 0; i < at.length; i += 3, o++) {
          for (let k = 0; k < 3; k++) { positions[o * 3 + k] = at[i + k]; normals[o * 3 + k] = n[i + k] * 127; }
          colors[o * 3] = colour.r * 65535; colors[o * 3 + 1] = colour.g * 65535; colors[o * 3 + 2] = colour.b * 65535;
          skinIndex[o * 4] = bone;
          skinWeight[o * 4] = 255;
          indoor[o] = lit;
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
      geometry.setAttribute('indoor', new THREE.BufferAttribute(indoor, 1, true));
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.name = 'students: ' + p.name;
      mesh.add(...p.roots);
      mesh.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(p.bones), mesh.matrixWorld);
      // bones are only worked out again when this place is animated
      mesh.matrixWorldAutoUpdate = false;
      // a ball round everywhere these figures can get to
      const points = [];
      for (const f of p.figures) {
        if (!f.unit) { points.push(new THREE.Vector3(f.x, 1, f.z)); continue; }
        for (let s = 0; s < f.unit.path.total; s += 1) {
          const q = f.unit.path.at(s, f.aside);
          points.push(new THREE.Vector3(q.x, 1, q.z));
        }
      }
      mesh.boundingSphere = new THREE.Box3().setFromPoints(points).getBoundingSphere(new THREE.Sphere());
      mesh.boundingSphere.radius += 1.8;
      geometry.boundingSphere = mesh.boundingSphere.clone();
      // shadows are only redrawn as the visitor walks, so walkers would leave theirs behind
      mesh.castShadow = p.shadows;
      mesh.receiveShadow = true;
      scene.add(mesh);
      p.mesh = mesh;
      p.parts = null;
    }
    // walkers get a soft patch of shadow that goes with them
    walkers = figures.filter((f) => f.unit);
    const patch = new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2);
    patch.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 0, 0.4, 0, 0, 0, 0.4, 0, 0, 0, 0.4, 0, 0, 0, 0.4], 4));
    blobs = new THREE.InstancedMesh(patch, build.material('contact').clone(), walkers.length);
    blobs.frustumCulled = false;
    scene.add(blobs);
    for (const p of places) pose(p);
    placeBlobs();
  }

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
  let going = true, posed = false;
  return {
    BONE, room, figure, unit, ball, finish, figures,
    // moves whoever is near and in view; true if a new picture is due
    update(dt, me, camera, still) {
      if (still || !going) {
        if (!posed) return false;
        // settle everyone into a resting pose
        posed = false;
        for (const p of places) { p.t = 0; for (const f of p.figures) { f.stride = Math.PI / 2; f.going = 1; } pose(p); }
        placeBlobs();
        return true;
      }
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let any = false, walkersMoved = false;
      for (const p of places) {
        const { center, radius } = p.mesh.boundingSphere;
        if (Math.hypot(me.x - center.x, me.z - center.z) - radius > p.range || !frustum.intersectsSphere(p.mesh.boundingSphere)) continue;
        advance(p, dt, me);
        pose(p);
        if (p.units.length) walkersMoved = true;
        any = true;
      }
      if (any) posed = true;
      if (walkersMoved) placeBlobs();
      return any;
    },
    // moves everyone, seen or not (for the checks)
    step(dt, me) {
      for (const p of places) { advance(p, dt, me); pose(p); }
      posed = true;
      placeBlobs();
    },
    // for a phone that cannot keep up
    drop() {
      if (!going) return false;
      going = false;
      return true;
    },
  };
}
