// Collects all the small shapes of the campus and merges them into a few
// meshes: one per surface type per 64 m square, so phones draw it quickly.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { surfaceMap, reliefMap, leafMap, frondMap, contactMap, edgeMap, screenMap } from './textures.js';

const CHUNK = 80;
// how deep each surface's joints and grain are
const RELIEF = { plaster: 0.8, tile: 1.4, wood: 0.7, paving: 2.6, concrete: 1.3, asphalt: 1.6, soil: 2, court: 0.9, fabric: 0.8, bark: 3 };

export function createBuilder(scene, mobile) {
  const textured = (name, props) => {
    const map = surfaceMap(name, mobile);
    return { map, ...(RELIEF[name] && { normalMap: reliefMap(map, RELIEF[name]) }), ...props };
  };
  // surface types: how rough or shiny, and which grain
  const SURFACE = {
    plaster: textured('plaster', { roughness: 0.94 }),
    // ceilings get no sun or sky from below, so they give off a little light
    ceiling: { roughness: 0.95 },
    tile: textured('tile', { roughness: 0.36, envMapIntensity: 0.6 }),
    // cloth roofs, seen from below as much as from above
    tent: { roughness: 0.8, side: THREE.DoubleSide, emissive: 0x8a877e },
    wood: textured('wood', { roughness: 0.48 }),
    paving: textured('paving', { roughness: 0.88 }),
    concrete: textured('concrete', { roughness: 0.92 }),
    asphalt: textured('asphalt', { roughness: 0.95 }),
    soil: textured('soil', { roughness: 1 }),
    grass: textured('grass', { roughness: 1 }),
    court: textured('court', { roughness: 0.55 }),
    fabric: textured('fabric', { roughness: 1 }),
    bark: textured('bark', { roughness: 1 }),
    paint: { roughness: 0.42 },
    plain: { roughness: 0.75 },
    metal: { roughness: 0.34, metalness: 0.85 },
    glass: { roughness: 0.06, metalness: 0.75, envMapIntensity: 1.5 },
    leaf: { map: leafMap(mobile), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.82 },
    frond: { map: frondMap(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 },
    screen: { map: screenMap(), unlit: true },
    lamp: { unlit: true },
    halo: { map: contactMap(), unlit: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
    contact: { map: contactMap(), unlit: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 },
    edge: { map: edgeMap(), unlit: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide },
  };
  const OWN_UV = new Set(['leaf', 'frond', 'screen', 'contact', 'edge', 'halo']);
  const materials = new Map();
  // Rooms get no sun and have no lamps that could afford to be real lights, so
  // whatever is indoors gives back a little of its own colour.
  function lightIndoors(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float indoor;\nvarying float vIndoor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIndoor = indoor;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vIndoor;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vIndoor;');
  }
  function material(kind) {
    if (!materials.has(kind)) {
      const { unlit, ...props } = SURFACE[kind];
      const Type = unlit ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
      const m = new Type({ vertexColors: true, ...props });
      if (unlit) m.toneMapped = kind !== 'lamp' && kind !== 'screen';
      if (kind === 'lamp') m.color.setScalar(3.5);
      else m.onBeforeCompile = lightIndoors;
      materials.set(kind, m);
    }
    return materials.get(kind);
  }

  const buckets = new Map();
  const palette = new Map();
  const colour = (hex) => {
    if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
    return palette.get(hex);
  };
  const cube = new THREE.BoxGeometry().toNonIndexed();
  const centre = new THREE.Vector3();

  // g is positioned in world space, except the shared unit cube
  function add(g, hex, kind, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, alpha = 1) {
    if (g.index) g = g.toNonIndexed();
    if (g === cube) centre.set(x, y, z);
    else { g.computeBoundingBox(); g.boundingBox.getCenter(centre).add({ x, y, z }); }
    const key = `${kind}|${Math.floor(centre.x / CHUNK)},${Math.floor(centre.z / CHUNK)}`;
    if (!buckets.has(key)) buckets.set(key, { kind, count: 0, parts: [] });
    const b = buckets.get(key);
    b.count += g.attributes.position.count;
    b.parts.push({ g, hex, x, y, z, sx, sy, sz, alpha });
  }

  const box = (x1, z1, x2, z2, y1, y2, hex, kind) =>
    add(cube, hex, kind, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, x2 - x1, y2 - y1, z2 - z1);

  // a box with its edges rounded off; the same size is built once and reused
  const rounded = new Map();
  function rbox(x1, z1, x2, z2, y1, y2, hex, kind, radius = 0.03, turn = 0) {
    const w = x2 - x1, h = y2 - y1, d = z2 - z1;
    const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const k = [w, h, d, r].map((v) => v.toFixed(3)).join();
    if (!rounded.has(k)) rounded.set(k, new RoundedBoxGeometry(w, h, d, 1, r));
    let g = rounded.get(k);
    if (turn) g = g.clone().rotateY(turn);
    add(g, hex, kind, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
  }

  // a round bar between two points
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion();
  const rods = new Map();
  function bar(a, b, r, hex, kind = 'metal', seg = 6, rTop = r) {
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    const k = `${r.toFixed(3)},${rTop.toFixed(3)},${seg}`;
    if (!rods.has(k)) rods.set(k, new THREE.CylinderGeometry(rTop, r, 1, seg).toNonIndexed());
    const g = rods.get(k).clone().scale(1, len, 1).applyQuaternion(q.setFromUnitVectors(up, dir.normalize()));
    add(g, hex, kind, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }

  // a flat rectangle with its own texture coordinates (decals, screens)
  function quad(corners, hex, kind, alpha = 1) {
    const g = new THREE.BufferGeometry();
    const [a, b, c, d] = corners; // bottom-left, bottom-right, top-right, top-left
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    g.computeVertexNormals();
    add(g, hex, kind, 0, 0, 0, 1, 1, 1, alpha);
  }
  // soft shadow on the floor under an object
  function contact(x1, z1, x2, z2, y = 0.095, strength = 0.42) {
    const mx = (x2 - x1) * 0.3 + 0.06, mz = (z2 - z1) * 0.3 + 0.06;
    quad([[x1 - mx, y, z2 + mz], [x2 + mx, y, z2 + mz], [x2 + mx, y, z1 - mz], [x1 - mx, y, z1 - mz]], 0x000000, 'contact', strength);
  }
  // shading along a line where a wall meets a floor or ceiling
  function crease(p, q2, rise, strength = 0.3) {
    quad([p, q2, [q2[0] + rise[0], q2[1] + rise[1], q2[2] + rise[2]], [p[0] + rise[0], p[1] + rise[1], p[2] + rise[2]]], 0x000000, 'edge', strength);
  }

  // many leaf cards in a rough ball; lit as if the ball were solid
  let n = 1;
  const next = () => ((n = (n * 48271) % 2147483647) / 2147483647);
  function foliage(x, y, z, rx, ry, count, size, hex) {
    const pos = [], nor = [], uv = [];
    const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const t = next() * 6.283, cz = next() * 2 - 1, rr = Math.sqrt(1 - cz * cz), d = 0.45 + next() * 0.55;
      const px = x + Math.cos(t) * rr * rx * d, py = y + cz * ry * d, pz = z + Math.sin(t) * rr * rx * d;
      e1.set(next() - 0.5, next() - 0.5, next() - 0.5).normalize();
      e2.set(next() - 0.5, next() - 0.5, next() - 0.5).cross(e1).normalize();
      const s = size * (0.75 + next() * 0.5);
      const corner = (a, b) => [px + (e1.x * a + e2.x * b) * s, py + (e1.y * a + e2.y * b) * s, pz + (e1.z * a + e2.z * b) * s];
      for (const [a, b, u, w] of [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, -0.5, 0, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]]) {
        const p = corner(a, b);
        pos.push(...p); uv.push(u, w);
        v.set((p[0] - x) / rx, (p[1] - y) / ry + 0.45, (p[2] - z) / rx).normalize();
        nor.push(v.x, v.y, v.z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    add(g, hex, 'leaf');
  }

  // interiors: [x1, z1, x2, z2, height] of every roofed space
  function finish(interiors = []) {
    let vertices = 0;
    const inside = (x, y, z) => interiors.some(([x1, z1, x2, z2, h]) => x > x1 && x < x2 && z > z1 && z < z2 && y < h + 0.05);
    for (const { kind, count, parts } of buckets.values()) {
      const own = OWN_UV.has(kind);
      const hasMap = !!SURFACE[kind].map;
      const alpha = kind === 'contact' || kind === 'edge' || kind === 'halo';
      const metres = SURFACE[kind].map?.userData.metres || 1;
      const positions = new Float32Array(count * 3);
      const normals = new Int8Array(count * 3);
      const size = alpha ? 4 : 3;
      const colors = new Uint16Array(count * size);
      const uvs = hasMap ? new Float32Array(count * 2) : null;
      const lit = SURFACE[kind].unlit ? null : new Uint8Array(count);
      let o = 0;
      for (const { g, hex, x, y, z, sx, sy, sz, alpha: a } of parts) {
        const p = g.attributes.position.array, nn = g.attributes.normal.array;
        const c = colour(hex);
        if (lit) {
          if (g === cube) centre.set(x, y, z);
          else { g.computeBoundingBox(); g.boundingBox.getCenter(centre).add({ x, y, z }); }
          if (inside(centre.x, centre.y, centre.z)) lit.fill(Math.round((kind === 'ceiling' ? 0.55 : 0.36) * 255), o, o + p.length / 3);
        }
        for (let i = 0; i < p.length; i += 3, o++) {
          const vx = x + p[i] * sx, vy = y + p[i + 1] * sy, vz = z + p[i + 2] * sz;
          positions[o * 3] = vx; positions[o * 3 + 1] = vy; positions[o * 3 + 2] = vz;
          normals[o * 3] = nn[i] * 127; normals[o * 3 + 1] = nn[i + 1] * 127; normals[o * 3 + 2] = nn[i + 2] * 127;
          colors[o * size] = c.r * 65535; colors[o * size + 1] = c.g * 65535; colors[o * size + 2] = c.b * 65535;
          if (alpha) colors[o * size + 3] = a * 65535;
          if (!hasMap) continue;
          if (own) { uvs[o * 2] = g.attributes.uv.array[(i / 3) * 2]; uvs[o * 2 + 1] = g.attributes.uv.array[(i / 3) * 2 + 1]; continue; }
          // lay the grain flat on whichever way the face points
          const ax = Math.abs(nn[i]), ay = Math.abs(nn[i + 1]), az = Math.abs(nn[i + 2]);
          const u = ay >= ax && ay >= az ? vx : ax >= az ? vz : vx;
          const w = ay >= ax && ay >= az ? vz : vy;
          uvs[o * 2] = u / metres; uvs[o * 2 + 1] = w / metres;
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3, true));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, size, true));
      if (uvs) geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (lit) geometry.setAttribute('indoor', new THREE.BufferAttribute(lit, 1, true));
      const mesh = new THREE.Mesh(geometry, material(kind));
      const flatKind = SURFACE[kind].unlit || kind === 'glass';
      if (kind === 'tent') mesh.userData.tent = true;
      mesh.castShadow = !flatKind;
      mesh.receiveShadow = !SURFACE[kind].unlit && kind !== 'tent';
      scene.add(mesh);
      vertices += count;
    }
    buckets.clear();
    return vertices;
  }

  return { add, box, rbox, bar, quad, contact, crease, foliage, finish, material };
}
