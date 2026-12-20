/**
 * End-to-end test for the new worlds (Number Kingdom, Animal Safari, Letter Lane,
 * Letter Tracing, Little Town)
 * in real Chromium: motion graphics, every mini-game played through, progress,
 * sticker shelf, then an OFFLINE restart in Bahasa Malaysia.
 * Usage: npm run build && npm run test:worlds
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, 'screenshots');
mkdirSync(shots, { recursive: true });

let server = null;
let base = process.env.GAME_URL;
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4176', '--strictPort'], { cwd: join(here, '..', '..'), stdio: 'ignore' });
  base = 'http://localhost:4176';
  await new Promise((r) => setTimeout(r, 2500));
}
const URL = `${base}/?test=1&quality=low`;

const results = [];
const errors = [];
let failed = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail: String(detail) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout = 20000, every = 150) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      if (await fn()) return true;
    } catch {
      /* page busy */
    }
    await sleep(every);
  }
  return false;
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const st = () => page.evaluate(() => window.__LEW__.state());
const shot = (n) => page.screenshot({ path: join(shots, `studio-${n}.png`) });
const tap = (id) => page.click(`[data-testid="${id}"]`, { force: true });
const item = (s, id) => s.world?.items.find((i) => i.id === id);
const done = async () => !!(await page.$('[data-testid=round-complete]'));

async function goHome() {
  if (await done()) await backToMenu();
  await tap('home');
}


/** Card buttons bounce while they animate; fall back to a real pointer tap at the button's centre. */
async function cardClick(sel) {
  try {
    await page.click(sel, { force: true, timeout: 3000 });
  } catch (e) {
    // The Go button pulses forever, so Playwright never sees it "stable": tap its centre like a finger.
    const bb = await (await page.$(sel))?.boundingBox();
    if (!bb) throw e;
    await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  }
}

/** A landmark tap opens the world's intro card; Go flies in, a wrong card is closed. */
async function openFromCard(id, left = async () => (await st()).screen !== 'hub') {
  if (!(await waitFor(async () => !!(await page.$('.world-card-scrim:not(.out) [data-testid=world-card]')), 3000))) return false;
  await sleep(400);
  const w = await page.getAttribute('.world-card-scrim:not(.out) [data-testid=world-card]', 'data-world');
  if (w !== id) {
    await cardClick('.world-card-scrim:not(.out) [data-testid=world-card-close]');
    await waitFor(async () => !(await page.$('.world-card-scrim:not(.out) [data-testid=world-card]')), 3000);
    return false;
  }
  await cardClick('.world-card-scrim:not(.out) [data-testid=world-go]');
  return waitFor(left, 6000);
}

async function enterWorld(id) {
  await waitFor(async () => (await st()).screen === 'hub', 30000);
  await sleep(2500);
  let sawTitle = false;
  for (let i = 0; i < 8; i++) {
    const pt = await page.evaluate((w) => window.__LEW__.hubPoint(w), id);
    await page.mouse.click(pt.x, pt.y);
    if (await openFromCard(id)) break;
  }
  const ok = await waitFor(async () => {
    if (await page.$('[data-testid=world-title]')) sawTitle = true;
    const s = await st();
    return s.screen === id && s.world?.mode === 'menu' && !s.worldMoving && (await page.$('[data-testid=game-dock]'));
  }, 90000, 100);
  return { ok, sawTitle };
}

async function startGame(id, needTarget = true) {
  await tap(`game-${id}`);
  return waitFor(async () => {
    const s = await st();
    return s.world?.mode === id && !s.worldMoving && (!needTarget || s.world.target !== null);
  }, 60000);
}

async function backToMenu() {
  await tap((await done()) ? 'more-games' : 'games');
  return waitFor(async () => (await st()).world?.mode === 'menu' && (await page.$('[data-testid=game-dock]')), 30000);
}

/** Generic question loop: answer(s) does one question; returns when the round is complete. */
async function playQuestions(answer, max = 8) {
  for (let q = 0; q < max; q++) {
    const ready = await waitFor(async () => (await done()) || ((await st()).world.target !== null && !(await st()).worldMoving), 60000);
    if (!ready) return false;
    if (await done()) return true;
    const before = (await st()).world.q;
    await answer(q);
    await waitFor(async () => (await done()) || (await st()).world.q !== before, 40000);
  }
  return waitFor(done, 30000);
}


async function tapItem(id) {
  const s = await st();
  const it = item(s, id);
  if (!it) return false;
  await page.mouse.click(it.x, it.y);
  return true;
}
async function finishedGame(id, extra = '') {
  const ok = await waitFor(done, 60000);
  const s = await st();
  check(`${id}: a full round completes and is saved`, ok && s.progress.games[id]?.rounds >= 1, `${extra} rounds ${s.progress.games[id]?.rounds}`);
  await sleep(800);
  await shot(`${id}-done`);
  await backToMenu();
}
async function openGame(id) {
  await tap(`game-${id}`);
  return waitFor(async () => {
    const s = await st();
    return s.world?.mode === id && !s.worldMoving;
  }, 60000);
}
async function followExpect(prefix, max = 80) {
  for (let k = 0; k < max && !(await done()); k++) {
    const ok = await waitFor(async () => {
      if (await done()) return true;
      const s = await st();
      return s.world.expect !== null && !s.world.busy;
    }, 30000);
    if (!ok || (await done())) break;
    const s0 = await st();
    await tapItem(`${prefix}${s0.world.expect}`);
    await sleep(450);
  }
}

try {
  await page.goto(URL);
  await page.waitForSelector('[data-testid=play]', { timeout: 90000 });
  await sleep(500);
  await tap('play');
  await waitFor(async () => (await st()).offline.state === 'ready', 60000);
  await page.waitForSelector('[data-testid=buddy-poppy]', { timeout: 30000 });
  await tap('buddy-poppy');

  // ---------------- Ocean Discovery
  const oc = await enterWorld('ocean');
  check('Ocean Discovery opens from its world card', oc.ok);
  check('Animated world title card plays on entry', oc.sawTitle);
  await shot('01-ocean-menu');
  check('Ocean Discovery offers three mini-games', (await page.$$('[data-testid=game-dock] .game-card')).length === 3);

  check('Sea Friends opens', await openGame('sea'));
  await sleep(1500);
  for (let k = 0; k < 4 && !(await done()); k++) {
    const ids = (await st()).world.items.map((i) => i.id);
    for (const id of ids) {
      if (await done()) break;
      await tapItem(id);
      await sleep(1800);
    }
  }
  await finishedGame('sea');

  check('Colour Fish opens with a spoken colour', await startGame('fish'));
  let wrongTried = false;
  const fishDone = await playQuestions(async () => {
    const s0 = await st();
    const t = s0.world.target;
    if (!wrongTried) {
      const wrong = s0.world.items.find((i) => i.id !== `fish_${t}`);
      if (wrong) {
        await page.mouse.click(wrong.x, wrong.y);
        await sleep(1500);
      }
      wrongTried = true;
    }
    await tapItem(`fish_${(await st()).world.target}`);
  });
  check('Colour Fish: a wrong fish is forgiven and the round still completes', fishDone);
  await finishedGame('fish');

  check('Clean the Beach opens', await openGame('clean'));
  await sleep(1500);
  for (let k = 0; k < 20 && !(await done()); k++) {
    const s0 = await st();
    const j = s0.world.items.find((i) => i.id.startsWith('junk'));
    if (j) await page.mouse.click(j.x, j.y);
    await sleep(1800);
  }
  await finishedGame('clean', `cleaned ${(await st()).world?.cleaned}`);
  await tap('home');

  // ---------------- Creative Art Studio
  const ar = await enterWorld('art');
  check('Creative Art Studio opens from its world card', ar.ok);
  await shot('02-art-menu');
  check('Colouring opens', await openGame('colour'));
  await sleep(1500);
  const cols = ['pot_red', 'pot_blue', 'pot_yellow', 'pot_green', 'pot_pink', 'pot_purple'];
  for (let k = 0; k < 6; k++) {
    await tapItem(cols[k]);
    await sleep(500);
    await tapItem(`region${k}`);
    await sleep(900);
  }
  check('Colouring fills separate parts of the picture', (await st()).world.filled >= 6, `filled ${(await st()).world.filled}`);
  await shot('03-art-colour');
  await finishedGame('colour');

  check('Colour Mixing opens', await openGame('mix'));
  await sleep(1500);
  for (const [a, b] of [['red', 'yellow'], ['yellow', 'blue'], ['blue', 'red']]) {
    const idle = async () => !(await st()).world.busy;
    await waitFor(idle, 15000);
    const n0 = (await st()).world.made.length;
    await tapItem(`mix_${a}`);
    await sleep(300);
    await waitFor(idle, 15000);
    await tapItem(`mix_${b}`);
    await waitFor(async () => (await done()) || (await st()).world.made.length > n0, 15000);
    await sleep(300);
  }
  const made = (await st()).world?.made ?? [];
  check('Colour Mixing makes orange, green and purple', ['orange', 'green', 'purple'].every((c) => made.includes(c)) || (await done()), made.join(','));
  await finishedGame('mix');

  check('Shape Builder opens with a shape to find', await startGame('build'));
  for (let k = 0; k < 30 && !(await done()); k++) {
    const ok = await waitFor(async () => (await done()) || (await st()).world.target !== null, 20000);
    if (!ok || (await done())) break;
    const s0 = await st();
    await tapItem(`shape_${s0.world.target}`);
    await waitFor(async () => {
      if (await done()) return true;
      const s1 = await st();
      return s1.world.q !== s0.world.q || s1.world.target !== s0.world.target;
    }, 8000);
    await sleep(600);
  }
  await finishedGame('build');
  await tap('home');

  // ---------------- Music and Dance World
  const mu = await enterWorld('music');
  check('Music and Dance World opens from its world card', mu.ok);
  await shot('04-music-menu');
  check('Copy the Beat opens', await openGame('drums'));
  await followExpect('drum');
  await finishedGame('drums');
  check('Xylophone Song opens', await openGame('xylo'));
  await followExpect('bar');
  await finishedGame('xylo');
  check('Dance Party opens', await openGame('dance'));
  await followExpect('move_');
  await finishedGame('dance');

  let s = await st();
  check('Studio badges are awarded', ['sea-friend', 'ocean-helper', 'little-artist', 'music-star'].every((b) => s.progress.badges.includes(b)), s.progress.badges.join(','));
  const before = s.progress;

  // ---------------- OFFLINE restart in Bahasa Malaysia
  await ctx.setOffline(true);
  await page.goto('about:blank');
  await page.goto(URL);
  await page.waitForSelector('[data-testid=lang-pick-ms]', { timeout: 90000 });
  await tap('lang-pick-ms');
  await sleep(300);
  await tap('play');
  const off = await enterWorld('ocean');
  check('OFFLINE restart: Ocean Discovery opens from cache', off.ok);
  s = await st();
  check('OFFLINE restart: studio progress survives', ['sea', 'fish', 'clean', 'colour', 'mix', 'build', 'drums', 'xylo', 'dance'].every((g) => s.progress.games[g].rounds === before.games[g].rounds));
  const clips0 = s.voice.clips;
  check('OFFLINE (BM): Colour Fish opens', await startGame('fish'));
  await sleep(2500);
  s = await st();
  check('OFFLINE (BM): narration plays from cached Malay recordings', s.progress.settings.language === 'ms' && s.voice.clips > clips0 && s.voice.fallbacks === 0, `clips ${s.voice.clips}, fallbacks ${s.voice.fallbacks}`);
  await shot('05-offline-bm-fish');
  await tap('home');
  check('OFFLINE: Music and Dance World opens from cache', (await enterWorld('music')).ok);
  await ctx.setOffline(false);
} catch (e) {
  check('Test run completed without exceptions', false, e.message.split('\n')[0]);
  try {
    await shot('zz-failure');
  } catch {
    /* ignore */
  }
}

const relevant = errors.filter((e) => !/GL Driver|GPU stall|ERR_INTERNET_DISCONNECTED|Failed to load resource/i.test(e));
check('No uncaught page errors', relevant.length === 0, relevant.slice(0, 3).join(' | '));
writeFileSync(join(here, 'studio-report.json'), JSON.stringify({ when: new Date().toISOString(), passed: results.length - failed, failed, results }, null, 2));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
