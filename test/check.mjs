// Loads the page in a headless phone-sized browser and checks that it renders,
// that no stop or tour path runs through a wall, and that the controls work.
//
//   npx playwright install chromium      (once)
//   node test/check.mjs [screenshot-folder]
//
// CHROME_PATH and CHROME_ARGS can point at another Chromium build.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const shots = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };

const server = http.createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^\/+/, '') || 'index.html';
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); };

await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.waitForFunction(() => window.__tour, null, { timeout: 30000 });
if (shots) await mkdir(shots, { recursive: true });
const shot = async (name) => { if (shots) await page.screenshot({ path: join(shots, name + '.png') }); };
await page.waitForTimeout(1200);
await shot('00-start');

const bad = await page.evaluate(() => {
  const { PLACES, blocked } = window.__tour;
  const out = [];
  PLACES.forEach((p, i) => {
    if (blocked(...p.pos)) out.push(`${p.id}: stands inside an object`);
    if (!p.path) return;
    let [x, z] = PLACES[i - 1].pos;
    for (const [tx, tz] of [...p.path, p.pos]) {
      const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.2);
      for (let k = 1; k <= n; k++) {
        const px = x + ((tx - x) * k) / n, pz = z + ((tz - z) * k) / n;
        if (blocked(px, pz)) { out.push(`${p.id}: path hits something at ${px.toFixed(1)}, ${pz.toFixed(1)}`); break; }
      }
      [x, z] = [tx, tz];
    }
  });
  return out;
});
failures.push(...bad);

// The drawn students keep clear of every stop and tour path.
const crowd = await page.evaluate(() => {
  const { PLACES, people } = window.__tour;
  const out = [];
  const near = (p, [ax, az], [bx, bz]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
  };
  // where each one is, and for walkers everywhere their loop takes them
  const spots = people.map((p) => {
    const f = p.figure;
    if (!f.unit) return { unit: null, at: [p] };
    const at = [];
    for (let s = 0; s < f.unit.path.total; s += 0.2) at.push(f.unit.path.at(s, f.aside));
    return { unit: f.unit, at };
  });
  PLACES.forEach((place, i) => {
    const line = [...(place.path ? [PLACES[i - 1].pos, ...place.path] : []), place.pos];
    for (const p of spots.flatMap((w) => w.at)) {
      const d = Math.min(...line.map((a, k) => near(p, a, line[Math.min(k + 1, line.length - 1)])));
      if (d < 0.9) out.push(`${place.id}: a student at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} is ${d.toFixed(2)} m from the path`);
    }
  });
  // walkers go round without meeting walls, furniture or anyone else
  const { blocked } = window.__tour;
  spots.forEach((w, i) => {
    if (!w.unit) return;
    const hit = w.at.find((p) => blocked(p.x, p.z));
    if (hit) out.push(`walker ${i} walks into something at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
    for (let j = 0; j < spots.length; j++) {
      if (spots[j].unit === w.unit || (spots[j].unit && j < i)) continue;
      const near = w.at.find((p) => spots[j].at.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.6));
      if (near) out.push(`walker ${i} crosses student ${j} at ${near.x.toFixed(1)}, ${near.z.toFixed(1)}`);
    }
  });
  return { out: [...new Set(out)].slice(0, 40), count: people.length, walkers: spots.filter((w) => w.unit).length };
});
failures.push(...crowd.out);
check(crowd.count > 40 && crowd.count < 120, 'phone student count: ' + crowd.count);

check(crowd.walkers > 8, 'walkers: ' + crowd.walkers);

// The students move: walking loops and small movements everywhere.
const moved = await page.evaluate(() => {
  const { crowd, me } = window.__tour;
  const read = () => crowd.figures.map((f) => [f.place, f.act, ...f.bones.flatMap((b) => [b.rotation.x, b.rotation.y, b.rotation.z]),
    f.bones[0].position.x, f.bones[0].position.y, f.bones[0].position.z]);
  const away = { x: 500, z: 500 }; // nobody for the walkers to wait for
  const largest = new Array(crowd.figures.length).fill(0);
  const first = read();
  for (let n = 0; n < 160; n++) {
    crowd.step(0.1, away);
    read().forEach((row, i) => row.forEach((v, k) => { if (k > 1) largest[i] = Math.max(largest[i], Math.abs(v - first[i][k])); }));
  }
  const still = crowd.figures.filter((f, i) => largest[i] < 0.08).map((f) => `${f.place} ${f.act}`);
  // a walker waits for the visitor instead of walking into them
  const walker = crowd.figures.find((f) => f.act === 'walk');
  const ahead = { x: walker.x - Math.sin(walker.yaw), z: walker.z - Math.cos(walker.yaw) };
  for (let n = 0; n < 30; n++) crowd.step(0.1, ahead);
  const gap = Math.hypot(walker.x - ahead.x, walker.z - ahead.z), held = walker.x;
  for (let n = 0; n < 10; n++) crowd.step(0.1, ahead);
  const waits = Math.abs(walker.x - held) < 0.01 && gap > 0.5;
  for (let n = 0; n < 20; n++) crowd.step(0.1, away);
  return { still, waits, resumes: Math.abs(walker.x - held) + Math.abs(walker.z - ahead.z) > 0.3 };
});
check(!moved.still.length, 'students that never move: ' + moved.still.join(', '));
check(moved.waits, 'walker did not wait for the visitor');
check(moved.resumes, 'walker did not set off again');

check(await page.evaluate(() => document.activeElement.id === 'startWalk' && visit.inert), 'welcome focus');
await page.keyboard.press('Shift+Tab');
check(await page.evaluate(() => document.activeElement.id === 'startTour'), 'welcome focus wrap');

// Jump to every place from the map.
const places = await page.evaluate(() => window.__tour.PLACES.map((p) => ({ id: p.id, en: p.en, pos: p.pos })));
await page.click('#startWalk');
check(await page.locator('#hint .walk').isVisible(), 'walking hint not shown');
await shot('00b-hint');
await page.touchscreen.tap(250, 450);
check(!(await page.locator('#hint').isVisible()), 'hint stayed after a touch');
await page.click('#aboutBtn');
check(await page.locator('#about .how [lang=hi]').count() > 0, 'help not available');
await page.keyboard.press('Escape');
check(await page.evaluate(() => document.activeElement.id === 'aboutBtn' && !visit.inert), 'help focus restoration');

// Standing still in a classroom, the picture keeps changing.
await page.click('#mapBtn');
await page.locator('#mapList button', { hasText: 'Smart classroom' }).click();
await page.waitForTimeout(1500);
const view = () => page.screenshot({ clip: { x: 0, y: 120, width: 390, height: 360 } });
const one = await view();
await page.waitForTimeout(1500);
check(!one.equals(await view()), 'classroom picture did not change while standing still');

// Tap the isolated pool marker using its position on the schematic.
const mini = await page.locator('#mini').boundingBox();
await page.touchscreen.tap(mini.x + mini.width * 0.79, mini.y + mini.height * 0.22);
await page.waitForFunction(() => window.__tour.me.x === 95);
check(await page.locator('#cardTitle').innerText() === 'Swimming pool', 'mini map tap');
await page.locator('#miniBtn').focus();
await page.keyboard.press('Enter');
check(await page.locator('#mapPanel').isVisible(), 'keyboard mini map');
await page.keyboard.press('Escape');
for (const [i, p] of places.entries()) {
  await page.click('#mapBtn');
  if (i === 0) await shot('01-map');
  await page.locator('#mapList button').nth(i).click();
  // the jump ends on a timer, which a busy software-drawn frame can hold back
  await page.waitForFunction((en) => !document.querySelector('#card').hidden && document.querySelector('#cardTitle').textContent === en, p.en, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  check(await page.locator('#cardTitle').innerText() === p.en, `${p.id}: card not shown after map jump`);
  check(await page.locator('#cardLink').isVisible(), `${p.id}: no video or photo link on the card`);
  if (await page.locator('#cardPhoto').isVisible()) {
    check(await page.locator('#cardImg').evaluate((i) => i.complete && i.naturalWidth > 0), `${p.id}: photo did not load`);
  }
  if (p.id === 'reception') check(await page.locator('#cardAdmit').isVisible(), 'no admissions link at reception');
  await shot(`${String(i + 2).padStart(2, '0')}-${p.id}`);
}

// Guided tour: two stops, the second one walked.
await page.click('#mapBtn');
await page.locator('#mapList button').nth(0).click();
await page.waitForTimeout(500);
await page.click('#tourBtn');
await page.waitForTimeout(600);
await page.click('#tourBtn');
await page.waitForFunction(() => {
  const { me, PLACES } = window.__tour;
  return Math.hypot(me.x - PLACES[1].pos[0], me.z - PLACES[1].pos[1]) < 0.5;
}, null, { timeout: 180000 }).catch(() => failures.push('tour did not walk to the second stop'));
await page.click('#exitBtn');

// Every stop can be reached on foot from the gate (needed for free walking).
const unreachable = await page.evaluate(() => {
  const { PLACES, blocked } = window.__tour;
  const step = 0.5, key = (i, j) => i + ',' + j;
  const seen = new Set([key(0, 140)]), queue = [[0, 140]];
  for (let n = 0; n < queue.length; n++) {
    const [i, j] = queue[n];
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (seen.has(key(a, b)) || blocked(a * step, b * step)) continue;
      seen.add(key(a, b)); queue.push([a, b]);
    }
  }
  return PLACES.filter((p) => !seen.has(key(Math.round(p.pos[0] / step), Math.round(p.pos[1] / step)))).map((p) => p.id);
});
check(!unreachable.length, 'cannot walk to: ' + unreachable.join(', '));

// The walking pad works by touch, and a wall stops the visitor.
const touch = await page.context().newCDPSession(page);
const finger = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function pushPad(ms) {
  const b = await page.locator('#stick').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await finger('touchStart', x, y);
  await finger('touchMove', x, y - 60);
  await page.waitForTimeout(ms);
  if (ms < 1500) await shot('30-walking');
  await finger('touchEnd');
}
await page.locator('#mapBtn').click();
await page.locator('#mapList button').nth(0).click();
await page.waitForTimeout(700);
const start = await page.evaluate(() => ({ ...window.__tour.me }));
await pushPad(900);
const walked = await page.evaluate(() => ({ ...window.__tour.me }));
check(walked.z < start.z - 0.5, 'walking pad did not move the visitor');
check((await page.locator('#card').getAttribute('class') || '').includes('mini'), 'card did not shrink while walking');
await page.click('#cardMore');
check(await page.locator('#cardLink').isVisible(), 'Details did not open the card');
await page.evaluate(() => Object.assign(window.__tour.me, { x: -25, z: -17, yaw: Math.PI / 2 })); // facing the classroom's far wall
await pushPad(2500);
const atWall = await page.evaluate(() => window.__tour.me.x);
check(atWall > -28 && atWall < -26, 'visitor went through the classroom wall or did not reach it: x=' + atWall.toFixed(2));

// Keyboard walking moves the visitor.
await page.evaluate(() => Object.assign(window.__tour.me, { x: 0, z: 45, yaw: 0 })); // open ground
const before = await page.evaluate(() => ({ ...window.__tour.me }));
await page.keyboard.down('KeyW');
await page.waitForFunction(() => window.__tour.me.z < 44.7, null, { timeout: 8000 })
  .catch(() => failures.push('keyboard movement timed out'));
await page.keyboard.up('KeyW');
const after = await page.evaluate(() => ({ ...window.__tour.me }));
check(Math.hypot(after.x - before.x, after.z - before.z) > 0.3, 'keyboard walking did not move');

// Every control goes the way the finger or the key points.
// Open ground between the gate and the building, so nothing stops a step.
const stand = (yaw) => page.evaluate((yaw) => Object.assign(window.__tour.me, { x: 0, z: 45, yaw, pitch: 0 }), yaw);
const read = () => page.evaluate(() => ({ ...window.__tour.me }));
// How far the visitor went ahead and to their right, and how far the view turned.
async function effect(yaw, act) {
  // a few frames with nothing held first, so the last key or drag has finished gliding
  await page.evaluate(() => new Promise((ok) => { let n = 4; const f = () => (--n ? requestAnimationFrame(f) : ok()); requestAnimationFrame(f); }));
  await stand(yaw);
  await page.waitForTimeout(150);
  const a = await read();
  await act();
  const b = await read();
  const dx = b.x - a.x, dz = b.z - a.z;
  return {
    ahead: -dx * Math.sin(yaw) - dz * Math.cos(yaw), right: dx * Math.cos(yaw) - dz * Math.sin(yaw),
    turnLeft: b.yaw - a.yaw, up: b.pitch - a.pitch,
  };
}
const changed = () => page.waitForFunction(() => {
  const { me } = window.__tour;
  return Math.hypot(me.x, me.z - 45) > 0.3 || Math.abs(me.pitch) > 0.05 || Math.abs(me.yaw - window.__yaw) > 0.1;
}, null, { timeout: 15000 }).catch(() => {});
const expect = (got, want, name) => {
  const [axis, sign] = want;
  const moved = ['ahead', 'right'].includes(axis);
  const others = moved ? ['ahead', 'right'] : ['turnLeft', 'up'];
  check(got[axis] * sign > (moved ? 0.2 : 0.05) && others.every((o) => o === axis || Math.abs(got[o]) < 0.05),
    `${name}: went the wrong way or not at all ${JSON.stringify(got, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v))}`);
};
const armed = () => page.evaluate(() => { window.__yaw = window.__tour.me.yaw; });
for (const yaw of [0, 2.2, -1.9]) {
  for (const [name, dx, dy, want] of [['up', 0, -55, ['ahead', 1]], ['down', 0, 55, ['ahead', -1]], ['left', -55, 0, ['right', -1]], ['right', 55, 0, ['right', 1]]]) {
    expect(await effect(yaw, async () => {
      const b = await page.locator('#stick').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await armed();
      await finger('touchStart', x, y);
      await finger('touchMove', x + dx, y + dy);
      await changed();
      await finger('touchEnd');
      await page.waitForTimeout(200);
    }), want, `walking pad ${name}, facing ${yaw}`);
  }
}
const drags = [['left', -90, 0, ['turnLeft', 1]], ['right', 90, 0, ['turnLeft', -1]], ['up', 0, -90, ['up', 1]], ['down', 0, 90, ['up', -1]]];
for (const [name, dx, dy, want] of drags) {
  expect(await effect(0, async () => {
    await finger('touchStart', 260, 420);
    for (let i = 1; i <= 4; i++) await finger('touchMove', 260 + (dx * i) / 4, 420 + (dy * i) / 4);
    await finger('touchEnd');
    await page.waitForTimeout(900);
  }), want, `swipe ${name}`);
  expect(await effect(0, async () => {
    await page.mouse.move(260, 420);
    await page.mouse.down();
    await page.mouse.move(260 + dx, 420 + dy, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(900);
  }), want, `mouse drag ${name}`);
}
for (const [code, want] of [['KeyW', ['ahead', 1]], ['ArrowUp', ['ahead', 1]], ['KeyS', ['ahead', -1]], ['ArrowDown', ['ahead', -1]],
  ['KeyA', ['right', -1]], ['KeyD', ['right', 1]], ['ArrowLeft', ['turnLeft', 1]], ['KeyQ', ['turnLeft', 1]],
  ['ArrowRight', ['turnLeft', -1]], ['KeyE', ['turnLeft', -1]], ['KeyR', ['up', 1]], ['KeyF', ['up', -1]]]) {
  expect(await effect(0, async () => {
    await armed();
    await page.keyboard.down(code);
    await changed();
    await page.keyboard.up(code);
    await page.waitForTimeout(300);
  }), want, `key ${code}`);
}
await stand(0);

// Cancelling a touch clears the stick. Looking vertically has a limit.
await page.evaluate(() => {
  const pad = document.querySelector('#stick').getBoundingClientRect();
  const fire = (type, x, y, id) => view.dispatchEvent(new PointerEvent(type, {
    pointerId: id, pointerType: 'touch', clientX: x, clientY: y,
  }));
  // Synthetic pointers do not have an OS capture target.
  view.setPointerCapture = () => {};
  fire('pointerdown', pad.x + 56, pad.y + 56, 1);
  fire('pointermove', pad.x + 56, pad.y, 1);
  fire('pointerdown', 260, 460, 2);
  fire('pointermove', 320, 1800, 2);
  fire('pointercancel', 260, 460, 2);
  fire('pointercancel', pad.x + 56, pad.y, 1);
  delete view.setPointerCapture;
});
await page.waitForFunction(() => window.__tour.me.pitch === -0.9);
check(await page.evaluate(() => !stick.classList.contains('active') && window.__tour.me.yaw < 0), 'cancel or look failed');
// Turning motion off halfway through a guided walk finishes the walk at once.
await page.click('#tourBtn');
await page.waitForTimeout(600);
await page.click('#tourBtn');
await page.waitForTimeout(400);
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.waitForFunction(() => window.__tour.me.z === 31, null, { timeout: 8000 })
  .catch(() => failures.push('turning motion off did not stop the guided walk'));
await page.click('#exitBtn');
await page.evaluate(() => Object.assign(window.__tour.me, { x: -16, z: -17, yaw: Math.PI / 2, pitch: -0.1 }));
await page.waitForTimeout(1500);
const calm = await view();
const pose = () => page.evaluate(() => JSON.stringify(window.__tour.crowd.figures.map((f) => [f.x, f.z, ...f.bones.map((b) => b.rotation.x)])));
const posed = await pose();
await page.waitForTimeout(1500);
check(calm.equals(await view()) && posed === await pose(), 'students still move with reduced motion');
await page.click('#tourBtn');
await page.click('#tourBtn');
check(await page.evaluate(() => window.__tour.me.z === 31 && !fade.classList.contains('on')), 'reduced motion tour');
for (const [width, height] of [[320, 568], [640, 360], [390, 780]]) {
  await page.setViewportSize({ width, height });
  check(await page.evaluate(() => ['stick', 'miniBtn', 'mapBtn', 'exitBtn'].every(id => {
    const el = document.getElementById(id), r = el.getBoundingClientRect();
    const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return id === 'stick' ? target === view : el.contains(target);
  })), 'obstructed controls at ' + width);
}

// A stop with a 360° photo offers it, and Back returns to the same spot.
// (A wide picture from the app stands in for a real panorama.)
await page.setViewportSize({ width: 390, height: 780 });
await page.evaluate(() => { window.__tour.PLACES.find((p) => p.id === 'library').pano = 'photos/aerial.webp'; });
await page.click('#mapBtn');
await page.locator('#mapList button', { hasText: 'Library' }).click();
await page.waitForSelector('#cardPano', { state: 'visible' });
const spot = await page.evaluate(() => ({ ...window.__tour.me }));
await page.click('#cardPano');
await page.waitForFunction(() => /Library/.test(document.querySelector('#panoName').textContent));
await page.keyboard.down('KeyW');
await page.waitForTimeout(400);
await page.keyboard.up('KeyW');
await shot('31-pano');
check(await page.evaluate(() => !document.querySelector('#card').checkVisibility()), 'card still over the photo');
await page.click('#panoClose');
const back = await page.evaluate(() => ({ ...window.__tour.me }));
check(back.x === spot.x && back.z === spot.z && back.yaw === spot.yaw, 'leaving the photo did not return to the same view');
check(await page.locator('#cardPano').isVisible(), 'card did not come back after the photo');

// A device without 3D support gets a message and the video, not dead buttons.
const plain = await browser.newPage({ viewport: { width: 390, height: 780 } });
await plain.addInitScript(() => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
});
await plain.goto(page.url());
await plain.waitForTimeout(1500);
check(await plain.locator('#noWebgl').isVisible(), 'no message on a device without 3D');

await browser.close();
server.close();
failures.push(...errors.map((e) => 'page error: ' + e));
console.log(failures.length ? 'FAIL\n' + failures.join('\n') : `OK: ${places.length} places, no page errors`);
process.exit(failures.length ? 1 : 0);
