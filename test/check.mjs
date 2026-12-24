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

// Jump to every place from the map.
const places = await page.evaluate(() => window.__tour.PLACES.map((p) => ({ id: p.id, en: p.en, pos: p.pos })));
await page.click('#startWalk');
for (const [i, p] of places.entries()) {
  await page.click('#mapBtn');
  if (i === 0) await shot('01-map');
  await page.locator('#mapList button').nth(i).click();
  await page.waitForTimeout(700);
  check(await page.locator('#cardSub').innerText() === p.en, `${p.id}: card not shown after map jump`);
  check(await page.locator('#cardLink').isVisible(), `${p.id}: no video or photo link on the card`);
  if (await page.locator('#cardPhoto').isVisible()) {
    check(await page.locator('#cardImg').evaluate((i) => i.complete && i.naturalWidth > 0), `${p.id}: photo did not load`);
  }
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
}, null, { timeout: 40000 }).catch(() => failures.push('tour did not walk to the second stop'));
await page.click('#exitBtn');

// Keyboard walking moves the visitor.
const before = await page.evaluate(() => ({ ...window.__tour.me }));
await page.keyboard.down('KeyW');
await page.waitForTimeout(900);
await page.keyboard.up('KeyW');
const after = await page.evaluate(() => ({ ...window.__tour.me }));
check(Math.hypot(after.x - before.x, after.z - before.z) > 0.3, 'keyboard walking did not move');

await browser.close();
server.close();
failures.push(...errors.map((e) => 'page error: ' + e));
console.log(failures.length ? 'FAIL\n' + failures.join('\n') : `OK: ${places.length} places, no page errors`);
process.exit(failures.length ? 1 : 0);
