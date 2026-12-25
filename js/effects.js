// The moving and glowing things: pool water, grass, falling leaves and, on
// computers, a soft bloom round the lamps. Everything here is optional: it is
// switched off for people who ask for less motion and on a slow device.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/postprocessing/OutputPass.js';

let seed = 911;
const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

// ---- water ---------------------------------------------------------------------
function water(pool, sunDir, time) {
  const material = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sun: { value: new THREE.Vector3() } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vAt;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        vAt = at.xyz;
        vec4 mvPosition = viewMatrix * at;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 sun;
      uniform float time;
      varying vec3 vAt;
      #include <fog_pars_fragment>
      // slope of one travelling ripple
      vec2 ripple(vec2 p, vec2 d, float f, float a, float s) {
        return d * cos(dot(d, p) * f + time * s) * a * f;
      }
      void main() {
        vec2 p = vAt.xz;
        vec2 g = ripple(p, vec2(0.96, 0.28), 2.1, 0.018, 1.7)
               + ripple(p, vec2(-0.45, 0.89), 3.4, 0.010, 2.3)
               + ripple(p, vec2(0.60, -0.80), 6.2, 0.004, 3.1)
               + ripple(p, vec2(-0.90, -0.43), 9.7, 0.002, 4.3);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 view = normalize(cameraPosition - vAt);
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
        vec3 r = reflect(-view, n);
        vec3 sky = mix(vec3(0.60, 0.70, 0.74), vec3(0.16, 0.34, 0.60), clamp(r.y * 1.6, 0.0, 1.0));
        // bright net of light that ripples throw on the pool floor
        vec2 q = p + n.xz * 2.5;
        float net = sin(q.x * 2.7 + time) + sin(q.y * 3.1 - time * 0.8) + sin((q.x + q.y) * 1.9 + time * 1.3);
        float caustic = pow(1.0 - min(abs(net), 1.0), 6.0);
        vec3 body = vec3(0.045, 0.30, 0.42) + caustic * vec3(0.10, 0.22, 0.24);
        vec3 colour = mix(body, sky, fresnel) + pow(max(dot(r, sun), 0.0), 240.0) * vec3(5.0, 4.5, 3.6);
        gl_FragColor = vec4(colour, mix(0.62, 0.96, fresnel));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  material.uniforms.sun.value.copy(sunDir);
  material.uniforms.time = time;
  const { x1, z1, x2, z2, y } = pool;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2), material);
  mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  return mesh;
}

// ---- grass ---------------------------------------------------------------------
// Tufts of three blades, drawn thousands of times from one shape (instancing).
// They shrink away with distance and sway a little in the breeze.
function tuftShape() {
  const position = [], colour = [], normal = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 1.27 + 0.4, dx = Math.cos(a), dz = Math.sin(a), lean = 0.045;
    const h = 0.07 + (k % 3) * 0.022;
    position.push(dx * 0.03 - dz * 0.014, 0, dz * 0.03 + dx * 0.014, dx * 0.03 + dz * 0.014, 0, dz * 0.03 - dx * 0.014, dx * (0.03 + lean), h, dz * (0.03 + lean));
    colour.push(0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 1.3, 1.3, 1.1);
    normal.push(0, 1, 0, 0, 1, 0, 0, 1, 0); // lit like the lawn it grows from
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return g;
}
function grass(lawns, paved, avoid, mobile, time) {
  const reach = mobile ? 26 : 40;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    // both sides of a blade are lit like the lawn, not turned away from the sky
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        transformed *= 1.0 - smoothstep(${(reach * 0.65).toFixed(1)}, ${reach.toFixed(1)}, distance(root.xz, cameraPosition.xz));
        transformed.x += sin(time * 1.6 + root.x * 0.9 + root.z * 0.7) * position.y * position.y * 1.2;`);
  };
  const shape = tuftShape();
  const density = mobile ? 1.3 : 3.2; // tufts per square metre
  const cell = 18;
  const group = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
  for (const { x1, z1, x2, z2, y, colour, tone } of lawns) {
    const hard = [...avoid, ...paved.filter((p) => p[4] > y)];
    for (let ax = x1; ax < x2; ax += cell) for (let az = z1; az < z2; az += cell) {
      const bx = Math.min(x2, ax + cell), bz = Math.min(z2, az + cell);
      const spots = [];
      for (let i = Math.round((bx - ax) * (bz - az) * density); i > 0; i--) {
        const x = ax + rand() * (bx - ax), z = az + rand() * (bz - az);
        if (!hard.some(([u1, v1, u2, v2]) => x > u1 - 0.15 && x < u2 + 0.15 && z > v1 - 0.15 && z < v2 + 0.15)) spots.push([x, z]);
      }
      if (!spots.length) continue;
      const mesh = new THREE.InstancedMesh(shape, material, spots.length);
      spots.forEach(([x, z], i) => {
        const s = 0.7 + rand() * 0.7;
        m.compose(at.set(x, y, z), q.setFromAxisAngle(up, rand() * 6.28), size.set(s, s * (0.8 + rand() * 0.5), s));
        mesh.setMatrixAt(i, m);
        if (tone) tone(x, z, tint);
        else tint.set(colour);
        mesh.setColorAt(i, tint.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.05));
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      mesh.userData.centre = [(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) / 2 + reach];
      group.add(mesh);
    }
  }
  const near = (x, z) => {
    for (const mesh of group.children) {
      const [cx, cz, r] = mesh.userData.centre;
      mesh.visible = Math.hypot(x - cx, z - cz) < r;
    }
  };
  return { group, near };
}

// ---- falling leaves (particles) -------------------------------------------------
function leaves(trees, mobile) {
  const count = mobile ? 40 : 90;
  const shape = new THREE.CircleGeometry(0.07, 6).scale(1, 0.55, 1);
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(shape, material, count);
  mesh.frustumCulled = false;
  const tones = [0xb58a2e, 0x8f8a34, 0xa4672c, 0x6f8c35];
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, tint.set(tones[i % tones.length]));
  const flakes = Array.from({ length: count }, () => ({ y: -1, x: 0, z: 0, fall: 0, spin: 0, phase: 0 }));
  const dummy = new THREE.Object3D();
  let close = [], fx = Infinity, fz = Infinity;
  const update = (dt, t, x, z) => {
    if (Math.hypot(x - fx, z - fz) > 4) {
      fx = x; fz = z;
      close = trees.filter(([tx, tz]) => Math.hypot(tx - x, tz - z) < 24);
    }
    mesh.visible = close.length > 0;
    if (!mesh.visible) return false;
    flakes.forEach((f, i) => {
      f.y -= f.fall * dt;
      if (f.y < 0.02 || Math.hypot(f.x - x, f.z - z) > 30) {
        const [tx, tz, s] = close[Math.floor(rand() * close.length)];
        const begun = f.fall > 0;
        f.x = tx + (rand() - 0.5) * 3.4 * s; f.z = tz + (rand() - 0.5) * 3.4 * s;
        f.y = begun ? (2.6 + rand() * 1.4) * s : rand() * 4 * s;
        f.fall = 0.3 + rand() * 0.35; f.spin = 1 + rand() * 3; f.phase = rand() * 6.28;
      }
      dummy.position.set(f.x + Math.sin(t * 1.1 + f.phase) * 0.35, f.y, f.z + Math.cos(t * 0.9 + f.phase) * 0.3);
      dummy.rotation.set(t * f.spin + f.phase, f.phase, Math.sin(t * f.spin * 0.6) * 1.2);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    return true;
  };
  return { mesh, update };
}

export function createEffects({ renderer, scene, camera, mobile, still, sunDir, world }) {
  const { pool, lawns, paved, avoid, trees, interiors } = world;
  const time = { value: 0 };
  scene.add(water(pool, sunDir, time));
  const lawn = grass(lawns, paved, avoid, mobile, time);
  scene.add(lawn.group);
  const drift = leaves(trees, mobile);
  scene.add(drift.mesh);

  // bloom needs the picture drawn a second time, so phones make do with the
  // painted haloes round the lamps
  let composer = null;
  if (!mobile) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    // only what is brighter than white glows: lamps and glints on the water
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.5));
    composer.addPass(new OutputPass());
  }
  const resize = () => {
    if (!composer) return;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
  };
  resize();

  let moving = true;
  return {
    resize,
    // true when something on screen is moving by itself, so a new frame is due
    update(dt, x, z) {
      const indoors = interiors.some(([x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2);
      if (still() || !moving || indoors) { drift.mesh.visible = false; return false; }
      time.value = (time.value + dt) % 3600;
      const falling = drift.update(dt, time.value, x, z);
      const byWater = Math.hypot(x - (pool.x1 + pool.x2) / 2, z - (pool.z1 + pool.z2) / 2) < 55;
      const onGrass = lawn.group.children.some((mesh) => mesh.visible);
      return falling || byWater || onGrass;
    },
    render() {
      lawn.near(camera.position.x, camera.position.z);
      if (composer) composer.render();
      else renderer.render(scene, camera);
    },
    // the first things to give up on a slow device
    drop() {
      if (composer) { composer.dispose(); composer = null; return true; }
      if (moving) { moving = false; drift.mesh.visible = false; return true; }
      return false;
    },
    get bloom() { return !!composer; },
  };
}
