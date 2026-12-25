// Sky, sun, soft shadows and the light the sky throws on every surface.
import * as THREE from 'three';
import { skyMap } from './textures.js';

// towards the sun: a winter late morning, from the south-east
export const SUN = new THREE.Vector3(0.42, 0.7, 0.56).normalize();

export function lightScene(renderer, scene, mobile) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const sky = skyMap(mobile);
  scene.background = sky;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(sky).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.55;
  scene.fog = new THREE.Fog(0xd3dcdd, 110, 390);
  scene.add(new THREE.HemisphereLight(0xf1f4f8, 0xa39378, 0.5));

  const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -55;
  cam.right = cam.top = 55;
  cam.near = 10;
  cam.far = 280;
  cam.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // nothing in the school moves, so shadows are redrawn only when the visitor
  // has walked far enough to need a new patch of them
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let cx = Infinity, cz = Infinity;
  const follow = (x, z) => {
    if (!sun.castShadow || Math.hypot(x - cx, z - cz) < 12) return false;
    cx = x; cz = z;
    sun.target.position.set(x, 0, z);
    sun.position.copy(SUN).multiplyScalar(130).add(sun.target.position);
    renderer.shadowMap.needsUpdate = true;
    return true;
  };
  // the last resort on a slow phone
  follow.drop = () => { sun.castShadow = false; };
  return follow;
}
