// Camera, controls, guided tour, map and place cards.
import * as THREE from 'three';
import { buildWorld, BOUNDS } from './world.js';
import { lightScene, SUN } from './lighting.js';
import { createEffects } from './effects.js';
import { PLACES, TAGS, VIDEO } from './places.js';

import { movement } from './movement.js';

const mobile = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (id) => document.getElementById(id);
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: mobile ? 'default' : 'high-performance' });
} catch (err) {
  // no 3D on this device: say so and offer the video, instead of dead buttons
  $('start').hidden = true;
  $('noWebgl').hidden = false;
  throw err;
}
let pixelRatio = Math.min(devicePixelRatio, mobile ? 1.25 : 1.75), slowFrames = 0;
renderer.setPixelRatio(pixelRatio);
const camera = new THREE.PerspectiveCamera(70, 1, 0.2, 600);
camera.rotation.order = 'YXZ';

const { scene, colliders, blocks, effects: world, people, crowd } = buildWorld(mobile);
const followSun = lightScene(renderer, scene, mobile);
const effects = createEffects({ renderer, scene, camera, mobile, still: () => reduced.matches, sunDir: SUN, world });

const EYE = 1.65;
const me = { x: 0, z: 70, yaw: 0, pitch: 0.06 };

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep a comfortable horizontal view on a tall phone screen
  camera.fov = w < h ? 82 : 68;
  camera.updateProjectionMatrix();
  effects.resize();
}
addEventListener('resize', resize);
resize();

const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));

const { blocked, move } = movement(me, BOUNDS, colliders);

// ---- place cards --------------------------------------------------------------
let shown = null, dismissed = null;
// mini = only the name and a "Details" button, so walking keeps a clear view
function showCard(p, mini = false) {
  shown = p;
  $('location').replaceChildren(p.hi + ' · ');
  const english = document.createElement('span');
  english.lang = 'en';
  english.textContent = p.en;
  $('location').append(english);
  $('card').classList.toggle('mini', mini);
  $('cardTitle').textContent = p.hi;
  $('cardSub').textContent = p.en;
  $('cardHi').textContent = p.textHi;
  $('cardEn').textContent = p.textEn;
  $('cardTag').textContent = TAGS[p.tag];
  $('cardTag').className = 'tag ' + p.tag;
  $('cardPhoto').hidden = !p.photo;
  if (p.photo) { $('cardImg').src = p.photo; }
  const href = p.video !== undefined ? `${VIDEO}&t=${p.video}s` : p.link;
  $('cardLink').hidden = !href;
  if (href) {
    $('cardLink').href = href;
    $('cardLink').textContent = p.video !== undefined
      ? `▶ असली जगह स्कूल के वीडियो में देखें · See the real place in the school video (${Math.floor(p.video / 60)}:${String(p.video % 60).padStart(2, '0')})`
      : p.linkText || '📷 स्कूल की वेबसाइट पर फ़ोटो · Photos on the school’s website';
  }
  $('cardAdmit').hidden = p.id !== 'reception';
  $('cardPano').hidden = !p.pano;
  $('card').scrollTop = 0;
  $('card').hidden = false;
}
function hideCard() { shown = null; $('location').textContent = ''; $('card').hidden = true; }
$('cardClose').onclick = () => { dismissed = shown; hideCard(); };
$('cardMore').onclick = () => {
  $('card').classList.remove('mini');
  $('cardTitle').focus();
};

function currentPlace() {
  return PLACES.find(({ zone: [x1, z1, x2, z2] }) =>
    me.x >= x1 && me.x <= x2 && me.z >= z1 && me.z <= z2) || null;
}

function updateCardFromPosition() {
  const here = currentPlace();
  // Keep a dismissed card closed while inside its zone.
  if (here !== dismissed) dismissed = null;
  if (here && here !== shown && here !== dismissed) showCard(here, roaming);
  if (!here && shown) hideCard();
}

// ---- tour ---------------------------------------------------------------------
let stop = -1;       // index of the current tour stop, -1 = not touring
let route = null;    // points still to walk
let roaming = false; // the visitor is walking on their own

function place(p) {
  [me.x, me.z] = p.pos;
  me.yaw = yawTo(me.x, me.z, ...p.look);
  me.pitch = p.pitch ?? -0.1;
}
let jumping = 0;
function jump(p, done) {
  const token = ++jumping;
  route = null;
  roaming = false;
  resetInput();
  if (reduced.matches) {
    $('fade').classList.remove('on');
    place(p);
    done?.();
    return;
  }
  $('fade').classList.add('on');
  setTimeout(() => {
    if (token !== jumping) return;
    place(p);
    $('fade').classList.remove('on');
    done?.();
  }, 230);
}

// Honour an OS preference change even halfway through a guided walk. This is a
// second query on purpose: reading .matches on `reduced` every frame can
// swallow its change event.
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
  if (!e.matches) return;
  resetInput();
  if (route) {
    place(PLACES[stop]);
    arrive();
  }
});

function goStop(i) {
  resetInput();
  const from = PLACES[stop], to = PLACES[i];
  const walkable = !reduced.matches && to.path && i === stop + 1 && from && Math.hypot(me.x - from.pos[0], me.z - from.pos[1]) < 0.001;
  stop = i;
  roaming = false;
  updateTourButtons();
  hideCard();
  if (walkable) { jumping++; $('fade').classList.remove('on'); route = [...to.path, to.pos]; }
  else jump(to, () => showCard(to));
}
function arrive() {
  route = null;
  showCard(PLACES[stop]);
}
function updateTourButtons() {
  const on = stop >= 0;
  const focusLost = (stop <= 0 && document.activeElement === $('prevBtn')) ||
    (!on && document.activeElement === $('exitBtn'));
  $('prevBtn').hidden = !on || stop === 0;
  $('exitBtn').hidden = !on;
  document.body.classList.toggle('touring', on);
  const next = PLACES[stop + 1];
  $('tourBtn').setAttribute('aria-label', !on ? 'टूर Tour' : !next ? 'पूरा Finish' :
    `आगे Next · ${next.hi} · ${next.en} (${stop + 2}/${PLACES.length})`);
  if (focusLost) $('tourBtn').focus();
  $('tourLabel').textContent = !on ? 'टूर Tour' : stop === PLACES.length - 1 ? 'पूरा Finish' : `आगे Next\n${stop + 2}/${PLACES.length}`;
}
function endTour() { jumping++; $('fade').classList.remove('on'); stop = -1; route = null; updateTourButtons(); }
function freeWalk() {
  endTour();
  roaming = true;
  $('card').classList.add('mini');
}

$('tourBtn').onclick = () => {
  if (stop === PLACES.length - 1) { endTour(); return; }
  goStop(stop + 1);
};
$('prevBtn').onclick = () => goStop(stop - 1);
$('exitBtn').onclick = freeWalk;

function followRoute(dt) {
  const [tx, tz] = route[0];
  const dx = tx - me.x, dz = tz - me.z, d = Math.hypot(dx, dz), step = 9 * dt;
  const turn = (target, rate) => {
    const diff = Math.atan2(Math.sin(target - me.yaw), Math.cos(target - me.yaw));
    me.yaw += diff * (1 - Math.exp(-rate * dt));
  };
  if (d <= step) {
    me.x = tx; me.z = tz;
    route.shift();
    if (!route.length) { place(PLACES[stop]); arrive(); }
    return;
  }
  me.x += (dx / d) * step; me.z += (dz / d) * step;
  const approaching = route.length === 1 && d < 6;
  const target = approaching ? yawTo(tx, tz, ...PLACES[stop].look) : yawTo(me.x, me.z, tx, tz);
  turn(target, 6);
  const pitch = approaching ? (PLACES[stop].pitch ?? -0.1) : -0.04;
  me.pitch += (pitch - me.pitch) * (1 - Math.exp(-6 * dt));
}

// ---- input --------------------------------------------------------------------
const keys = new Set();
let panel = $('start');
let opener;
function openPanel(id) {
  resetInput();
  opener = document.activeElement;
  panel = $(id);
  $('visit').inert = true;
  panel.hidden = false;
  panel.querySelector('button').focus();
}
function closePanel() {
  panel.hidden = true;
  panel = null;
  $('visit').inert = false;
  opener?.focus();
}
addEventListener('keydown', (e) => {
  if (panel) {
    if (e.key === 'Tab') {
      const items = [...panel.querySelectorAll('button:not(:disabled), a[href]')];
      const first = items[0], last = items.at(-1);
      if (document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    }
    if (e.key === 'Escape' && panel !== $('start')) closePanel();
    return;
  }
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (pano && e.key === 'Escape') return closePano();
  if (e.target.closest?.('#card') && e.code.startsWith('Arrow')) return;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
let forward = 0, right = 0, pan = 0, tilt = 0;
function resetInput() {
  keys.clear();
  walk = look = null;
  forward = right = pan = tilt = stickVec.x = stickVec.y = 0;
  padHome();
}
addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', resetInput);
addEventListener('resize', resetInput);

let walk = null, look = null; // active pointers
const stickVec = { x: 0, y: 0 };
function takeControl() {
  if (stop >= 0 || $('fade').classList.contains('on')) endTour();
  roaming = true;
  if (shown && !$('card').classList.contains('mini')) $('card').classList.add('mini');
}
const pad = $('stick'), knob = $('knob');
function steer(e) {
  let dx = (e.clientX - walk.x) / 50, dy = (e.clientY - walk.y) / 50;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  const strength = Math.max(0, (Math.min(1, len) - 0.12) / 0.88);
  const gain = strength ** 1.35 / (Math.min(1, len) || 1);
  stickVec.x = dx * gain; stickVec.y = dy * gain;
  knob.style.transform = `translate(${dx * 36}px, ${dy * 36}px)`;

}
function padHome() {
  pad.style.left = pad.style.top = knob.style.transform = '';
  pad.classList.remove('active');
}

canvas.addEventListener('pointerdown', (e) => {
  if (panel || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  // Walk with the pad (finger or mouse). A thumb elsewhere in the lower left
  // brings the pad to it. Any other drag looks around.
  const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const onPad = Math.hypot(e.clientX - cx, e.clientY - cy) < r.width * 0.7;
  const nearThumb = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.55;
  if (!pano && !walk && (onPad || nearThumb)) {
    walk = { id: e.pointerId, x: onPad ? cx : e.clientX, y: onPad ? cy : e.clientY };
    if (!onPad) { pad.style.left = e.clientX + 'px'; pad.style.top = e.clientY + 'px'; }
    pad.classList.add('active');
    steer(e);
  } else if (!look) {
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (walk && e.pointerId === walk.id) {
    steer(e);
  } else if (look && e.pointerId === look.id) {
    // the view turns the way the finger or mouse goes, as in phone games
    if (route) takeControl();
    const sensitivity = Math.min(0.006, 2.4 / Math.min(innerWidth, innerHeight));
    pan -= (e.clientX - look.x) * sensitivity; // yaw grows to the left
    tilt -= (e.clientY - look.y) * sensitivity * 0.75; // screen y grows downwards
    look.x = e.clientX; look.y = e.clientY;
  }
});
function release(e) {
  if (walk && e.pointerId === walk.id) { walk = null; stickVec.x = stickVec.y = 0; padHome(); }
  if (look && e.pointerId === look.id) look = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);

function walkByInput(dt) {
  const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
  const turn = k('KeyQ', 'ArrowLeft') - k('KeyE', 'ArrowRight');
  const pitch = k('KeyR') - k('KeyF');
  if (route && (turn || pitch)) takeControl();
  const blend = reduced.matches ? 1 : 1 - Math.exp(-32 * dt);
  me.yaw += turn * 2 * dt + pan * blend;
  me.pitch = THREE.MathUtils.clamp(me.pitch + pitch * dt + tilt * blend, -0.9, 0.9);
  pan *= 1 - blend;
  tilt *= 1 - blend;
  if (Math.abs(pan) < 0.0001) pan = 0;
  if (Math.abs(tilt) < 0.0001) tilt = 0;
  if (pano) return; // looking round a photo: no walking
  let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stickVec.y;
  let r = k('KeyD') - k('KeyA') + stickVec.x;
  const len = Math.hypot(f, r);
  if (!len) { forward = right = 0; return; }
  if (len > 1) { f /= len; r /= len; }
  takeControl();
  const ease = reduced.matches ? 1 : 1 - Math.exp(-16 * dt);
  forward += (f - forward) * ease;
  right += (r - right) * ease;
  f = forward;
  r = right;
  const speed = (keys.has('ShiftLeft') ? 12 : 6) * dt;
  const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
  move((-sin * f + cos * r) * speed, (-cos * f - sin * r) * speed);
}

// ---- real 360° photos ----------------------------------------------------------
// An equirectangular photo wrapped round the visitor. A stop offers it when
// places.js gives it a `pano` file.
let pano = null;
function openPano(p) {
  resetInput();
  const scene360 = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(10, 64, 40).scale(-1, 1, 1); // seen from inside
  const material = new THREE.MeshBasicMaterial({ color: 0x222222, toneMapped: false });
  scene360.add(new THREE.Mesh(sphere, material));
  pano = { scene: scene360, sphere, material, back: { yaw: me.yaw, pitch: me.pitch } };
  const opened = pano;
  new THREE.TextureLoader().load(p.pano, (t) => {
    if (pano !== opened) return t.dispose();
    t.colorSpace = THREE.SRGBColorSpace;
    material.map = t;
    material.color.set(0xffffff);
    material.needsUpdate = true;
    dirty = true;
    $('panoName').textContent = `${p.hi} · ${p.en}`;
  }, undefined, () => {
    if (pano === opened) $('panoName').textContent = 'फ़ोटो नहीं खुली · The photo did not load';
  });
  me.yaw = 0;
  me.pitch = 0;
  dirty = true;
  $('panoName').textContent = 'फ़ोटो खुल रही है… · Loading photo…';
  $('panoBar').hidden = false;
  document.body.classList.add('pano');
  $('panoClose').focus();
}
function closePano() {
  if (!pano) return;
  resetInput();
  pano.material.map?.dispose();
  pano.material.dispose();
  pano.sphere.dispose();
  Object.assign(me, pano.back);
  pano = null;
  dirty = true;
  $('panoBar').hidden = true;
  document.body.classList.remove('pano');
  $('cardPano').focus();
}
$('cardPano').onclick = () => openPano(shown);
$('panoClose').onclick = closePano;

// ---- map ----------------------------------------------------------------------
const map = $('map'), mc = map.getContext('2d');
const VIEW = { x1: -58, x2: 132, z1: -148, z2: 85 };
const S = Math.min(map.width / (VIEW.x2 - VIEW.x1), map.height / (VIEW.z2 - VIEW.z1));
const OX = (map.width - (VIEW.x2 - VIEW.x1) * S) / 2;
const mx = (x) => OX + (x - VIEW.x1) * S, mz = (z) => (z - VIEW.z1) * S;

function drawMap(compact = false) {
  const rect = (x1, z1, x2, z2, c) => { mc.fillStyle = c; mc.fillRect(mx(x1), mz(z1), (x2 - x1) * S, (z2 - z1) * S); };
  rect(VIEW.x1 - 20, VIEW.z1, VIEW.x2 + 20, VIEW.z2, '#cfe3bd');
  rect(VIEW.x1 - 20, 76, VIEW.x2 + 20, VIEW.z2, '#4a4e52');
  rect(-16, 0, 16, 76, '#e6dfce'); rect(-38, -112, 53, 0, '#e6dfce');
  rect(54, -50, 126, 56, '#9cc474'); rect(96, 8, 122, 46, '#4ea672');
  rect(40, -138, 54, -115, '#c97b68'); rect(56, -138, 70, -115, '#c97b68');
  rect(84, -128, 108, -106, '#48b5d6'); rect(-44, 20, -16, 54, '#d6cdb6'); rect(20, 8, 50, 52, '#6e9d55');
  for (const b of blocks) { rect(...b, '#d9c99d'); mc.strokeStyle = '#8c7a4e'; mc.lineWidth = 2; mc.strokeRect(mx(b[0]), mz(b[1]), (b[2] - b[0]) * S, (b[3] - b[1]) * S); }
  mc.font = '700 17px system-ui, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle';
  PLACES.forEach((p, i) => {
    const x = mx(p.pos[0]), y = mz(p.pos[1]);
    mc.beginPath(); mc.arc(x, y, compact ? 21 : 14, 0, Math.PI * 2); mc.fillStyle = '#14532d'; mc.fill();
    mc.strokeStyle = '#fff'; mc.lineWidth = 2; mc.stroke();
    if (compact) return;
    mc.fillStyle = '#fff'; mc.fillText(String(i + 1), x, y + 1);
  });
  if (!compact) heading(mc, 20);
}

const mini = $('mini'), context = mini.getContext('2d');
const base = document.createElement('canvas');
base.width = mini.width;
base.height = mini.height;
function heading(ctx, size) {
  ctx.save();
  ctx.translate(mx(me.x), mz(me.z));
  ctx.rotate(-me.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * .7, size * .65);
  ctx.lineTo(0, size * .35);
  ctx.lineTo(-size * .7, size * .65);
  ctx.closePath();
  ctx.fillStyle = '#c01724';
  ctx.fill();
  ctx.strokeStyle = 'white';
  ctx.lineWidth = size * .16;
  ctx.stroke();
  ctx.restore();
}
function drawMini() {
  context.drawImage(base, 0, 0);
  context.save();
  context.scale(mini.width / map.width, mini.height / map.height);
  heading(context, 45);
  context.restore();
}

function visit(i) {
  if (panel) closePanel();
  endTour();
  hideCard();
  dismissed = null;
  jump(PLACES[i], () => showCard(PLACES[i]));
}
PLACES.forEach((p, i) => {
  const b = document.createElement('button');
  const name = document.createElement('span');
  name.lang = 'en';
  name.textContent = p.en;
  b.append(`${i + 1}. ${p.hi} · `, name);
  b.onclick = () => visit(i);
  $('mapList').appendChild(b);
});
function openMap() {
  const current = PLACES.indexOf(currentPlace());
  [...$('mapList').children].forEach((button, i) => {
    if (i === current) button.setAttribute('aria-current', 'location');
    else button.removeAttribute('aria-current');
  });
  drawMap();
  openPanel('mapPanel');
  $('mapPanel').querySelector('.panel').scrollTop = 0;
}
function pick(canvas, e) {
  const r = canvas.getBoundingClientRect();
  const distances = PLACES.map(({ pos: [x, z] }, i) => ({
    i, d: Math.hypot(mx(x) * r.width / map.width + r.left - e.clientX,
                     mz(z) * r.height / map.height + r.top - e.clientY),
  })).sort((a, b) => a.d - b.d);
  const [best, next] = distances;
  // Expand ambiguous taps instead of guessing between adjacent rooms.
  const radius = Math.max(12, Math.min(16, r.width * 0.15));
  if (canvas === mini && (best.d > radius || next.d - best.d < 4)) openMap();
  else if (best.d <= 20) visit(best.i);
}
map.onclick = (e) => pick(map, e);
$('miniBtn').onclick = (e) => e.detail ? pick(mini, e) : openMap();
$('mapBtn').onclick = openMap;
$('mapClose').onclick = $('aboutClose').onclick = closePanel;
$('about').querySelector('ul').before($('instructions').cloneNode(true));
$('about').querySelector('.how').removeAttribute('id');
$('aboutBtn').onclick = () => openPanel('about');
// say where to drag, until the visitor first touches the view or presses a key
let hintTimer;
function hideHint() { clearTimeout(hintTimer); $('hint').hidden = true; }
canvas.addEventListener('pointerdown', hideHint);
addEventListener('keydown', hideHint);
$('startWalk').onclick = () => {
  closePanel(); roaming = true; $('mapBtn').focus();
  $('hint').hidden = false;
  hintTimer = setTimeout(hideHint, 9000);
};
$('startTour').onclick = () => { closePanel(); goStop(0); $('tourBtn').focus(); };

drawMap(true);
base.getContext('2d').drawImage(map, 0, 0, base.width, base.height);
$('loading').hidden = true;
$('startWalk').disabled = $('startTour').disabled = false;
$('startWalk').focus({ preventScroll: true });

// The buildings are static, so a new frame is drawn only when the view or the
// viewport changes, or while water, grass, leaves or students are moving in
// sight. A hidden page draws nothing.
let crowdTime = 0, crowdActive = false;
let last = performance.now(), dirty = true, moving = false, waited = 0, animating = false, breeze = false;
addEventListener('resize', () => { dirty = true; });
canvas.addEventListener('webglcontextrestored', () => { dirty = true; });
function frame(now) {
  const elapsed = now - last;
  const dt = Math.min(0.05, elapsed / 1000);
  last = now;
  if (!panel && !document.hidden && !$('fade').classList.contains('on')) {
    walkByInput(dt);
    if (route) followRoute(dt);
    else if (!pano && (stop < 0 || roaming)) updateCardFromPosition();
  }
  const changed = camera.position.x !== me.x || camera.position.z !== me.z ||
    camera.rotation.x !== me.pitch || camera.rotation.y !== me.yaw;
  if ((moving && changed) || animating) {
    slowFrames = elapsed > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames >= 24) {
      // first give up bloom, then draw fewer pixels, then stop the moving
      // leaves and water, then the students, and last of all the shadows
      if (effects.bloom) effects.drop();
      else if (pixelRatio > 0.85) {
        pixelRatio = Math.max(0.85, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
      } else if (!effects.drop() && !crowd.drop()) followSun.drop();
      dirty = true;
      slowFrames = 0;
    }
  }
  moving = changed;
  // things that move by themselves; on a phone 30 frames a second is enough,
  // and about 20 when only students are moving
  waited += elapsed / 1000;
  let alive = false;
  if (!pano && !panel && !document.hidden && (changed || dirty || waited >= (mobile ? (breeze ? 1 / 32 : 1 / 22) : 0))) {
    const step = Math.min(0.1, waited);
    breeze = effects.update(step, me.x, me.z);
    // the students need to know what is in view
    camera.position.set(me.x, EYE, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
    camera.updateMatrixWorld();
    // Keep camera input responsive while limiting phone skinning work.
    crowdTime += step;
    if (!mobile || dirty || reduced.matches || crowdTime >= 1 / 32) {
      crowdActive = crowd.update(Math.min(0.1, crowdTime), me, camera, reduced.matches);
      crowdTime = 0;
    }
    const busy = crowdActive;
    alive = animating = breeze || busy;
    waited = 0;
  }
  if ((!dirty && !changed && !alive) || document.hidden) return;
  const mapChanged = dirty || changed;
  dirty = false;
  if (pano) {
    camera.position.set(0, 0, 0);
    camera.rotation.set(me.pitch, me.yaw, 0);
    renderer.render(pano.scene, camera);
    return;
  }
  followSun(me.x, me.z);
  camera.position.set(me.x, EYE, me.z);
  camera.rotation.set(me.pitch, me.yaw, 0);
  effects.render();
  if (mapChanged) drawMini();
}
renderer.setAnimationLoop(frame);

window.__tour = { me, blocked, PLACES, move, renderer, scene, people, crowd };
