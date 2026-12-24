// Camera, controls, guided tour, map and place cards.
import * as THREE from 'three';
import { buildWorld, BOUNDS } from './world.js';
import { PLACES, TAGS, VIDEO } from './places.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  // no 3D on this device: say so and offer the video, instead of dead buttons
  $('start').hidden = true;
  $('noWebgl').hidden = false;
  throw err;
}
let pixelRatio = Math.min(devicePixelRatio, 1.75), slowFrames = 0;
renderer.setPixelRatio(pixelRatio);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600);
camera.rotation.order = 'YXZ';

const { scene, colliders, blocks } = buildWorld();

const EYE = 1.65, RADIUS = 0.35;
const me = { x: 0, z: 70, yaw: 0, pitch: 0.06 };

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep a comfortable horizontal view on a tall phone screen
  camera.fov = w < h ? 82 : 68;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));

function blocked(x, z) {
  if (x < BOUNDS.x1 || x > BOUNDS.x2 || z < BOUNDS.z1 || z > BOUNDS.z2) return true;
  return colliders.some(([x1, z1, x2, z2]) => x > x1 - RADIUS && x < x2 + RADIUS && z > z1 - RADIUS && z < z2 + RADIUS);
}
function move(dx, dz) {
  // small steps so a fast frame cannot pass through a wall
  const n = Math.ceil(Math.hypot(dx, dz) / 0.2) || 1;
  for (let i = 0; i < n; i++) {
    if (!blocked(me.x + dx / n, me.z)) me.x += dx / n;
    if (!blocked(me.x, me.z + dz / n)) me.z += dz / n;
  }
}

// ---- place cards --------------------------------------------------------------
let shown = null, dismissed = null;
// mini = only the name and a "Details" button, so walking keeps a clear view
function showCard(p, mini = false) {
  shown = p;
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
      ? `▶ स्कूल के वीडियो में देखें · See it in the school’s video (${Math.floor(p.video / 60)}:${String(p.video % 60).padStart(2, '0')})`
      : '📷 स्कूल की वेबसाइट पर फ़ोटो · Photos on the school’s website';
  }
  $('card').scrollTop = 0;
  $('card').hidden = false;
}
function hideCard() { shown = null; $('card').hidden = true; }
$('cardClose').onclick = () => { dismissed = shown; hideCard(); };
$('cardMore').onclick = () => $('card').classList.remove('mini');

function updateCardFromPosition() {
  const here = PLACES.find(({ zone: [x1, z1, x2, z2] }) => me.x >= x1 && me.x <= x2 && me.z >= z1 && me.z <= z2) || null;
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
  $('fade').classList.add('on');
  setTimeout(() => {
    if (token !== jumping) return;
    place(p);
    $('fade').classList.remove('on');
    done?.();
  }, 230);
}

function goStop(i) {
  const from = PLACES[stop], to = PLACES[i];
  const walkable = to.path && i === stop + 1 && from && Math.hypot(me.x - from.pos[0], me.z - from.pos[1]) < 1.5;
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
  $('prevBtn').hidden = !on || stop === 0;
  $('exitBtn').hidden = !on;
  $('mapBtn').hidden = on && innerWidth < 380;
  document.body.classList.toggle('touring', on);
  $('tourLabel').textContent = !on ? 'टूर Tour' : stop === PLACES.length - 1 ? 'पूरा Finish' : `आगे ${stop + 1}/${PLACES.length}`;
}
function endTour() { stop = -1; route = null; updateTourButtons(); }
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
    me.yaw += diff * Math.min(1, rate * dt);
  };
  if (d <= step) {
    me.x = tx; me.z = tz;
    route.shift();
    if (!route.length) { me.yaw = yawTo(me.x, me.z, ...PLACES[stop].look); arrive(); }
    return;
  }
  me.x += (dx / d) * step; me.z += (dz / d) * step;
  turn(yawTo(me.x, me.z, tx, tz), 6);
  me.pitch += (-0.04 - me.pitch) * Math.min(1, 3 * dt);
}

// ---- input --------------------------------------------------------------------
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { $('mapPanel').hidden = true; $('about').hidden = true; }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let walk = null, look = null; // active pointers
const stickVec = { x: 0, y: 0 };
function takeControl() {
  if (route) { route = null; showCard(PLACES[stop], true); }
  roaming = true;
  $('card').classList.add('mini');
}
const pad = $('stick'), knob = $('knob');
function steer(e) {
  let dx = (e.clientX - walk.x) / 50, dy = (e.clientY - walk.y) / 50;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  stickVec.x = dx; stickVec.y = dy;
  knob.style.transform = `translate(${dx * 36}px, ${dy * 36}px)`;
  if (len > 0.1) takeControl();
}
function padHome() {
  pad.style.left = pad.style.top = knob.style.transform = '';
  pad.classList.remove('active');
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  // Walk with the pad (finger or mouse). A thumb elsewhere in the lower left
  // brings the pad to it. Any other drag looks around.
  const r = pad.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const onPad = Math.hypot(e.clientX - cx, e.clientY - cy) < r.width * 0.7;
  const nearThumb = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.55;
  if (!walk && (onPad || nearThumb)) {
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
    // the scene follows the finger
    me.yaw += (e.clientX - look.x) * 0.0052;
    me.pitch = Math.max(-0.9, Math.min(0.9, me.pitch + (e.clientY - look.y) * 0.0042));
    look.x = e.clientX; look.y = e.clientY;
  }
});
function release(e) {
  if (walk && e.pointerId === walk.id) { walk = null; stickVec.x = stickVec.y = 0; padHome(); }
  if (look && e.pointerId === look.id) look = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

function walkByInput(dt) {
  const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
  me.yaw += (k('KeyQ', 'ArrowLeft') - k('KeyE', 'ArrowRight')) * 2 * dt;
  let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stickVec.y;
  let r = k('KeyD') - k('KeyA') + stickVec.x;
  const len = Math.hypot(f, r);
  if (len < 0.05) return;
  if (len > 1) { f /= len; r /= len; }
  takeControl();
  const speed = (keys.has('ShiftLeft') ? 12 : 7) * dt;
  const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
  move((-sin * f + cos * r) * speed, (-cos * f - sin * r) * speed);
}

// ---- map ----------------------------------------------------------------------
const map = $('map'), mc = map.getContext('2d');
const VIEW = { x1: -58, x2: 132, z1: -148, z2: 80 };
const S = Math.min(map.width / (VIEW.x2 - VIEW.x1), map.height / (VIEW.z2 - VIEW.z1));
const OX = (map.width - (VIEW.x2 - VIEW.x1) * S) / 2;
const mx = (x) => OX + (x - VIEW.x1) * S, mz = (z) => (z - VIEW.z1) * S;

function drawMap() {
  const rect = (x1, z1, x2, z2, c) => { mc.fillStyle = c; mc.fillRect(mx(x1), mz(z1), (x2 - x1) * S, (z2 - z1) * S); };
  rect(VIEW.x1 - 20, VIEW.z1, VIEW.x2 + 20, VIEW.z2, '#cfe3bd');
  rect(VIEW.x1 - 20, 76, VIEW.x2 + 20, 80, '#4a4e52');
  rect(-16, 0, 16, 76, '#e6dfce'); rect(-38, -112, 53, 0, '#e6dfce');
  rect(54, -50, 126, 56, '#9cc474'); rect(96, 8, 122, 46, '#4ea672');
  rect(40, -138, 54, -115, '#c97b68'); rect(56, -138, 70, -115, '#c97b68');
  rect(84, -128, 108, -106, '#48b5d6'); rect(-44, 20, -16, 54, '#d6cdb6'); rect(20, 8, 50, 52, '#6e9d55');
  for (const b of blocks) { rect(...b, '#d9c99d'); mc.strokeStyle = '#8c7a4e'; mc.lineWidth = 2; mc.strokeRect(mx(b[0]), mz(b[1]), (b[2] - b[0]) * S, (b[3] - b[1]) * S); }
  mc.font = '700 17px system-ui, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle';
  PLACES.forEach((p, i) => {
    const x = mx(p.pos[0]), y = mz(p.pos[1]);
    mc.beginPath(); mc.arc(x, y, 14, 0, Math.PI * 2); mc.fillStyle = '#14532d'; mc.fill();
    mc.strokeStyle = '#fff'; mc.lineWidth = 2; mc.stroke();
    mc.fillStyle = '#fff'; mc.fillText(String(i + 1), x, y + 1);
  });
  mc.beginPath(); mc.arc(mx(me.x), mz(me.z), 9, 0, Math.PI * 2); mc.fillStyle = '#dc2626'; mc.fill();
  mc.beginPath(); mc.moveTo(mx(me.x), mz(me.z)); mc.lineTo(mx(me.x) - Math.sin(me.yaw) * 26, mz(me.z) - Math.cos(me.yaw) * 26);
  mc.strokeStyle = '#dc2626'; mc.lineWidth = 4; mc.stroke();
}
function visit(i) {
  $('mapPanel').hidden = true;
  endTour();
  hideCard();
  dismissed = null;
  jump(PLACES[i], () => showCard(PLACES[i]));
}
PLACES.forEach((p, i) => {
  const b = document.createElement('button');
  b.textContent = `${i + 1}. ${p.hi} · ${p.en}`;
  b.onclick = () => visit(i);
  $('mapList').appendChild(b);
});
map.addEventListener('click', (e) => {
  const r = map.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * map.width, y = ((e.clientY - r.top) / r.height) * map.height;
  let best = 0, bd = Infinity;
  PLACES.forEach((p, i) => { const d = Math.hypot(mx(p.pos[0]) - x, mz(p.pos[1]) - y); if (d < bd) { bd = d; best = i; } });
  if (bd < 44) visit(best);
});
$('mapBtn').onclick = () => { keys.clear(); drawMap(); $('mapPanel').hidden = false; };
$('mapClose').onclick = () => { $('mapPanel').hidden = true; };
$('aboutBtn').onclick = () => { keys.clear(); $('about').hidden = false; };
$('aboutClose').onclick = () => { $('about').hidden = true; };
$('startWalk').onclick = () => { $('start').hidden = true; roaming = true; };
$('startTour').onclick = () => { $('start').hidden = true; goStop(0); };

// ---- loop ---------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  // a slower phone: after many slow frames, draw at a lower resolution
  slowFrames = now - last > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames > 45 && pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); resize(); }
  last = now;
  if ($('start').hidden && $('mapPanel').hidden && $('about').hidden) {
    walkByInput(dt);
    if (route) followRoute(dt);
    else if (stop < 0 || roaming) updateCardFromPosition();
  }
  camera.position.set(me.x, EYE, me.z);
  camera.rotation.set(me.pitch, me.yaw, 0);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// handles used by test/check.mjs
window.__tour = { me, blocked, PLACES };
