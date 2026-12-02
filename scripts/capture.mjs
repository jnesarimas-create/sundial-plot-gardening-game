// SUNDIAL PLOT — scripts/capture.mjs
// Deterministic Playwright real-play capture: serves game/ on an ephemeral
// port, then PLAYS the game with real keyboard and mouse inputs across
// Days 1–9 (no staging, no stat overrides, no DOM hacks) and captures the
// four screenshots at 1280x720. Every state read comes from the game's own
// window.__sundial hook; every action is a real key or mouse event.
//
// Usage: node scripts/capture.mjs [--out <dir>]  (default: screenshots/)
// Writes screenshots/01-hero-watering.png, 02-season-calendar.png,
// 03-seed-harvest-inventory.png, 04-day-end-growth.png and prints a JSON
// summary. Exits 1 on any console error, any external network request, or
// any missed wait.

import { createReadStream, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex === -1 ? shotsDir : resolve(args[outIndex + 1]);
mkdirSync(outDir, { recursive: true });

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/cindermoor-tools/node_modules/playwright-core/index.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';

function serve() {
  return new Promise((resolveListen) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { response.writeHead(400).end('bad request'); return; }
      if (pathname.endsWith('/')) pathname += 'index.html';
      if (pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
      const file = resolve(join(gameDir, normalize(pathname)));
      if (file !== gameDir && !file.startsWith(gameDir + sep)) { response.writeHead(403).end('forbidden'); return; }
      let size;
      try { const s = statSync(file); if (!s.isFile()) throw new Error('not a file'); size = s.size; }
      catch { response.writeHead(404).end('not found'); return; }
      response.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': size, 'cache-control': 'no-store' });
      createReadStream(file).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolveListen(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
const externalRequests = [];

const server = await serve();
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('request', (req) => {
  const u = req.url();
  if (!u.startsWith('http://127.0.0.1') && !u.startsWith('http://localhost') && !u.startsWith('data:')) {
    externalRequests.push(u);
  }
});

await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__sundial, null, { timeout: 15000 });
await sleep(600);

const box = await page.locator('#game').boundingBox();
if (!box) throw new Error('canvas #game has no bounding box');
const toPage = (x, y) => ({ x: box.x + (x * box.width) / 1280, y: box.y + (y * box.height) / 720 });

async function state() { return page.evaluate(() => window.__sundial.state()); }
async function geo() { return page.evaluate(() => window.__sundial.geometry()); }

async function waitFor(fn, label, timeout = 20000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeout) {
    last = await fn();
    if (last) return last;
    await sleep(80);
  }
  const s = await state();
  throw new Error(`timeout waiting for ${label}; state=${JSON.stringify(s).slice(0, 600)}`);
}

const idle = async () => {
  const s = await state();
  return !s.gardener.walking && s.gardener.actPlot == null;
};
const pouring = async () => (await state()).gardener.pouring === true;
const hasPop = async () => (await state()).pops.length > 0;
const phaseIs = (p) => async () => (await state()).phase === p;
const dayIs = (d) => async () => (await state()).day === d && (await state()).phase === 'morning';

async function clickAt(x, y) {
  const p = toPage(x, y);
  await page.mouse.click(p.x, p.y);
  await sleep(60);
}
async function clickPlot(id) {
  const g = await geo();
  const plot = g.plots[id];
  await clickAt(plot.cx, plot.cy);
  await waitFor(idle, `gardener idle after plot ${id}`);
}
async function pressKey(key) {
  await page.keyboard.press(key);
  await sleep(120);
}
async function ensurePours(n) {
  const s = await state();
  if (s.canPours >= n) return;
  const g = await geo();
  await clickAt(g.barrel.cx, g.barrel.cy);
  await waitFor(async () => (await state()).canPours === 8, 'can refilled to 8');
}

// Plant `plotIds` with seed hotkey `key`, then water each of them.
async function plantAndWater(plotIds, key) {
  await pressKey(key);
  for (const id of plotIds) await clickPlot(id);
  await pressKey('w');
  for (const id of plotIds) {
    await ensurePours(1);
    await clickPlot(id);
  }
}

async function waterPlots(plotIds) {
  await pressKey('w');
  for (const id of plotIds) {
    await ensurePours(1);
    await clickPlot(id);
  }
}

// Plant without watering (dry replant): the plot keeps its moisture (0),
// so the seedling stays a sprout and does not pollute the Day 9 ledger.
async function plantOnly(plotIds, key) {
  await pressKey(key);
  for (const id of plotIds) await clickPlot(id);
}

async function mulchPlots(plotIds) {
  await pressKey('m');
  for (const id of plotIds) await clickPlot(id);
}

async function endDayAndBegin() {
  await pressKey('e');
  await waitFor(phaseIs('ledger'), 'ledger after End Day');
  await sleep(200);
  await clickAt(910, 530); // Begin Day button (BEGIN_BTN 800,508 + centre)
  await waitFor(phaseIs('morning'), 'morning after Begin Day');
  await sleep(150);
}

async function shoot(name) {
  const rawPath = join(outDir, name + '.raw.png');
  await page.screenshot({ path: rawPath, type: 'png' });
  // Rev 6: 256-color perceptual palette (PIL median-cut + Floyd-Steinberg
  // dither) + oxipng -o max, via scripts/postprocess.py. Deterministic,
  // ~60% smaller than the raw capture (Rev 5: shot 03 260,450 -> 103,430 B)
  // with no visible banding on this flat procedural art — kills the
  // 1,694 B size cliff on shot 03 and the 4:2:0 JPEG softening on the cover.
  const pngPath = join(outDir, name + '.png');
  const { unlinkSync } = await import('node:fs');
  execFileSync('python3', [join(here, 'postprocess.py'), 'quantize', rawPath, pngPath], { stdio: 'pipe' });
  const size = statSync(pngPath).size;
  if (size <= 220160) { unlinkSync(rawPath); return { file: name + '.png', bytes: size, format: 'png' }; }
  // Quantized PNG still over the 215 KiB soft target: 4:4:4 JPEG q90
  // (chroma-preserved — no 4:2:0 softening of thin icons/outlines).
  const jpgPath = join(outDir, name + '.jpg');
  execFileSync('python3', [join(here, 'postprocess.py'), 'jpeg444', rawPath, jpgPath, '90'], { stdio: 'pipe' });
  const jsize = statSync(jpgPath).size;
  unlinkSync(rawPath);
  if (jsize <= 262144) { unlinkSync(pngPath); return { file: name + '.jpg', bytes: jsize, format: 'jpeg' }; }
  if (size <= 262144) { unlinkSync(jpgPath); return { file: name + '.png', bytes: size, format: 'png' }; }
  unlinkSync(pngPath);
  return { file: name + '.jpg', bytes: jsize, format: 'jpeg' };
}

const results = { base, shots: [] };
const t0 = Date.now();

// (PNG post-processing lives in shoot() above via scripts/postprocess.py.)

// --- Day 1: Tomato (5d) in Bed 4 ------------------------------------------
// Rev 2 choreography (validated headless in /tmp/sim-choreo.mjs — all four
// shot targets hit: Day 6 stages [4,4,4,4] ripe 3; Day 7 tomato 100% / 85% /
// mulched / pea+marigold; Day 8 five ripe harvests; Day 9 ledger 8 damp,
// 8 advanced, 5 ripe). Tomato stock is exactly 4 (plots 5, 8, 11, 15).
await plantAndWater([15], '5');
await endDayAndBegin();
await waitFor(dayIs(2), 'Day 2 morning');

// --- Day 2: Pea (4d) in Bed 4 ----------------------------------------------
await plantAndWater([14], '3');
await endDayAndBegin();
await waitFor(dayIs(3), 'Day 3 morning');

// --- Day 3: featured bed — Tomato 8 + Pea 9 + Tomato 11 --------------------
// Tomato 8 sits between Pea 9 (+15 fertility) and Marigold 10 (+25% value).
await plantAndWater([8], '5');
await plantAndWater([9], '3');
await plantAndWater([11], '5');
await endDayAndBegin();
await waitFor(dayIs(4), 'Day 4 morning');

// --- Day 4: Carrot 0, Sunflower 7, Radish 13; re-water Tomato 15 ----------
await plantAndWater([0], '4');
await plantAndWater([7], '6');
await plantAndWater([13], '1');
await waterPlots([15]);
await endDayAndBegin();
await waitFor(dayIs(5), 'Day 5 morning');

// --- Day 5: Pea 1, Radish 2, Sunflower 3, Marigold 4, Tomato 5, Marigold 10 -
// --- plus re-water the Day 1-3 plantings so they keep growing ---------------
await plantAndWater([1], '3');
await plantAndWater([2], '1');
await plantAndWater([3], '6');
await plantAndWater([4], '2');
await plantAndWater([5], '5');
await plantAndWater([10], '2');
await waterPlots([8, 11, 14]);
await endDayAndBegin();
await waitFor(dayIs(6), 'Day 6 morning');

// --- Day 6: Pea 6 + Sunflower 12 complete the 4-stage spread, SHOT 01 ------
// Stage spread on Day 6: 4 sprouts, 4 mid-growth, 4 budding, 3 ripe + 1 near.
await plantAndWater([6], '3');
await plantAndWater([12], '6');
// The radish pour leaves a stale pouring flag for ~0.6s; wait it out so the
// shot's waitFor(pouring) matches the Bed 2 pour, not the old one.
await waitFor(async () => !(await state()).gardener.pouring, 'previous pour finished');
await pressKey('w');
{
  const g = await geo();
  const plot = g.plots[6]; // Pea in Bed 2 — wet tile beside dry loam
  const p = toPage(plot.cx, plot.cy);
  await page.mouse.click(p.x, p.y);
  await waitFor(pouring, 'mid-pour for shot 01');
  // Move the mouse off the plot so the hover tooltip clears for a clean hero.
  const neutral = toPage(640, 620);
  await page.mouse.move(neutral.x, neutral.y);
  // Rev 20: 30 ms settle (was 120 ms) — the 0.6 s pour window is tight:
  // detection lag + settle + screenshot must land mid-pour, and the Rev 20
  // run missed the spray with the 120 ms sleep. The hover clears on the
  // next frame (~16 ms), so 30 ms is ample.
  await sleep(30);
  const shot = await shoot('01-hero-watering');
  results.shots.push({ ...shot, day: 6, note: 'Day 6 morning, mid-pour on Bed 2 pea, 4-stage spread' });
  await waitFor(idle, 'idle after shot 01 pour');
}
await endDayAndBegin();
await waitFor(dayIs(7), 'Day 7 morning');

// --- Day 7: water + mulch the featured bed, re-water Carrot 0, SHOT 02 -----
// Carrot 0 was dry (m0) — this pour makes it grow on night 7 so it is ripe
// for the Day 8 harvest. Tomato 8 hovers at 100% moisture, 85% fertility,
// mulched, Pea +15, Marigold +25%.
await waterPlots([8, 9, 10]);
await mulchPlots([8, 9, 10]);
await waterPlots([0]);
// Park the gardener in the open middle lane (Rev 16): the (628,195)
// spot put the brass rose ~18 px onto Bed 2's left cedar rail (x=672)
// — geometrically forced by the 70 px corridor between the hover card
// (x<=602) and the rail, since the gardener+can spans ~90 px facing
// east. Gemini's suggested (540,325) is NOT usable: the plot-8 hover
// tooltip spans x 334-602, y 175-326 (measured in Rev 15 shot 02), and
// the gardener's hat/head/torso at (540,325) would sit behind it —
// drawUI paints the tooltip after the gardener. Nearest clean spot in
// the same middle lane is (200,306), west of the lantern: hat ~15 px
// clear of the lantern cage, ~110 px clear of the tooltip, can facing
// west with the rose ~525 px clear of Bed 2's rail.
await clickAt(200, 306);
await waitFor(idle, 'gardener parked clear of potting bench');
await pressKey('c');
await sleep(300);
{
  const g = await geo();
  const plot = g.plots[8]; // Tomato in Bed 3 — hover card
  const p = toPage(plot.cx, plot.cy);
  await page.mouse.move(p.x, p.y);
  await sleep(350);
  const shot = await shoot('02-season-calendar');
  results.shots.push({ ...shot, day: 7, note: 'Day 7 morning, calendar drawer + thriving tomato hover (100% / 85% / mulched / pea+marigold)' });
}
await pressKey('c'); // close drawer
await sleep(150);
await endDayAndBegin();
await waitFor(dayIs(8), 'Day 8 morning');

// --- Day 8: harvest 5 ripe plots, SHOT 03 (inventory + pops) ---------------
// Pops live 3.0 s now, so all five stay visible if the harvests run back to
// back; the shot fires right after the last pop appears.
await pressKey('h');
await clickPlot(8); // +2 Heirloom Tomato
await waitFor(hasPop, 'tomato harvest pop');
await clickPlot(9); // +2 Sugar Snap Pea
await waitFor(hasPop, 'pea harvest pop');
await clickPlot(10); // +1 French Marigold
await waitFor(hasPop, 'marigold harvest pop');
await clickPlot(11); // +2 Heirloom Tomato
await waitFor(hasPop, 'tomato harvest pop');
await clickPlot(0); // +2 Golden Carrot
await waitFor(hasPop, 'carrot harvest pop');
// Park the gardener clear of the pop lanes (Rev 10): Rev 9's gardener
// ended at plot 0's south rim (188,302), right in the x≈188 pop lane,
// and the ★ Marigold aura pop crossed his chin and trowel. The gravel
// gap between the north and south beds (330,302) is clear of both the
// x≈188 and x≈460 lanes; the pop has ~70% alpha left when he arrives.
await clickAt(330, 302);
await waitFor(idle, 'gardener parked clear of pop lanes');
// Move the mouse off the plots so no "Empty plot" hover tooltip shows in
// the shot (the mouse is still over plot 0, which was just harvested).
const neutral3 = toPage(640, 620);
await page.mouse.move(neutral3.x, neutral3.y);
await pressKey('i');
await sleep(180);
{
  const shot = await shoot('03-seed-harvest-inventory');
  results.shots.push({ ...shot, day: 8, note: 'Day 8 morning, 5 harvest pops + satchel drawer' });
}
await pressKey('i'); // close drawer
await sleep(150);
// Do NOT harvest the remaining ripe plots yet: a Day 8 sale would land in
// salesToday and be reset by advanceDay before the Day 9 ledger reads it,
// so shot 04 would show "+0g from market sales" (Rev 4 bug). The extra
// harvests move to Day 9 morning, after the sale.
// Plant plot 0's radish NOW, though: its plot still holds residual moisture
// (65 — the carrot was re-watered on Day 7), so the seedling grows to g1
// overnight and ripens on night 9, keeping the ledger's "ripe" count at 5.
// (Validated in /tmp/sim-choreo-rev5b.mjs: without this, ripe drops to 4.)
await plantOnly([0], '1'); // Radish in the cleared Bed 1 plot 0
await endDayAndBegin();
await waitFor(dayIs(9), 'Day 9 morning');

// --- Day 9: SELL FIRST, then harvest + replant, then water/mulch, SHOT 04 --
// The basket holds exactly the five shot-03 harvests (Tomato x4 64g + Pea
// x2 8g + Marigold x1 8g + Carrot x2 28g = +108g). Selling now puts +108g
// into salesToday, which advanceDay copies into the ledger before the
// reset. The extra harvests (plots 2, 4, 13, 14, 15 = 56g) happen after
// the sale and stay unsold in the basket.
await pressKey('i');
await sleep(180);
await clickAt(1175, 620); // SELL_BTN centre (1090,600,170x40)
await waitFor(async () => Object.keys((await state()).basket).length === 0, 'basket empty after sell');
await sleep(150);
await pressKey('i'); // close drawer
await sleep(150);
// Harvest the remaining ripe plots, then replant the cleared ones DRY (no
// water): their moisture is 0, so they stay sprouts and do not pollute the
// Day 9 ledger. Plot 10 is left EMPTY on purpose — it is mulched (m66), so
// a replant there would grow on night 9 and push "advanced" past 8.
await pressKey('h');
await clickPlot(2);
await clickPlot(4);
await clickPlot(13);
await clickPlot(14);
await clickPlot(15);
await plantOnly([2], '1'); // Radish in the cleared Bed 1 plot 2 (plot 0 was planted on Day 8)
await plantOnly([4], '2'); // Marigold
await plantOnly([13], '4'); // Carrot
// Ledger target (validated): 8/16 damp, 8 advanced, 5 ripe, +108g earnings,
// Rain tomorrow. Plots 8 and 9 are already mulched from Day 7 — water only.
await mulchPlots([0, 1, 3, 5, 6, 12]);
// Water the dusk plots (Rev 10: plot 8 last — it parks the gardener on
// plot 8's west rim (26,387), visible at the ledger shot's far left;
// Rev 9's order ended him behind the Almanac modal).
await waterPlots([0, 1, 3, 5, 6, 12, 9, 8]);
// Park the gardener on the bottom path for the ledger shot (Rev 11):
// plot 8's east rim (622,387) sits behind the Almanac modal (x>=560),
// and its old west rim (26,387) clipped the hat off the left edge.
// (188,562) is clear of the modal, the beds, and the viewport edge.
await clickAt(188, 562);
await waitFor(idle, 'gardener parked for ledger shot');
await pressKey('e');
await waitFor(phaseIs('ledger'), 'ledger for shot 04');
await sleep(300);
{
  const shot = await shoot('04-day-end-growth');
  results.shots.push({ ...shot, day: 9, note: 'Day 9 dusk, Day-End Almanac ledger (8 damp, 8 advanced, 5 ripe)' });
}

results.elapsedMs = Date.now() - t0;
results.finalState = await state();
results.consoleErrors = errors;
results.externalRequests = externalRequests;

await browser.close();
server.close();

if (errors.length > 0) {
  console.error(JSON.stringify({ ...results, ok: false }, null, 2));
  throw new Error(`capture failed: ${errors.join(' | ')}`);
}
if (externalRequests.length > 0) {
  console.error(JSON.stringify({ ...results, ok: false }, null, 2));
  throw new Error(`capture failed: external network requests: ${externalRequests.join(', ')}`);
}
console.log(JSON.stringify({ ...results, ok: true }, null, 2));
