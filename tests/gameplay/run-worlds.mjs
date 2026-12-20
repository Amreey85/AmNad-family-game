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
const shot = (n) => page.screenshot({ path: join(shots, `worlds-${n}.png`) });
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

try {
  await page.goto(URL);
  await page.waitForSelector('[data-testid=play]', { timeout: 90000 });
  await sleep(500);
  await tap('play');
  await waitFor(async () => (await st()).offline.state === 'ready', 60000);
  await page.waitForSelector('[data-testid=buddy-poppy]', { timeout: 30000 });
  await tap('buddy-poppy');

  // ---------------- Number Kingdom
  const nk = await enterWorld('numbers');
  check('Number Kingdom opens from the world map', nk.ok);
  check('Animated world title card plays on entry', nk.sawTitle);
  await shot('01-numbers-menu');
  let s = await st();
  check('Number Kingdom offers three mini-games', (await page.$$('[data-testid=game-dock] .game-card')).length === 3);
  const stone = item(s, 'stone7');
  await page.mouse.click(stone.x, stone.y);
  check('Tapping a number stone says the number with a big animated numeral', await waitFor(async () => !!(await page.$('[data-testid=big-num]')) && (await st()).voice.lastKeys.includes('num_7'), 6000));

  check('Feed Momo opens with a spoken count', await startGame('count'));
  await shot('02-count');
  let sawBig = false;
  const countDone = await playQuestions(async () => {
    const s0 = await st();
    const n = s0.world.target;
    const cakes = s0.world.items.filter((i) => i.id.startsWith('c'));
    for (let k = 0; k < n && k < cakes.length; k++) {
      await page.mouse.click(cakes[k].x, cakes[k].y);
      await sleep(250);
      if (await page.$('[data-testid=big-num]')) sawBig = true;
    }
  });
  s = await st();
  check('Feed Momo: a full counting round completes', countDone, `rounds ${s.progress.games.count.rounds}`);
  check('Each counted cupcake pops a big number', sawBig);
  await sleep(1200);
  await shot('03-count-done');
  await backToMenu();

  check('Shape Sort opens', await startGame('shapes'));
  await shot('04-shapes');
  let mistake = false;
  let dragged = false;
  const shapesDone = await playQuestions(async () => {
    let s0 = await st();
    await waitFor(async () => { const x = await st(); return !!item(x, 'piece') && x.world.piece === 'idle' && !x.world.busy; }, 15000);
    s0 = await st();
    if (process.env.DEBUG) console.log('shapes q', JSON.stringify({ q: s0.world.q, t: s0.world.target, busy: s0.world.busy, piece: s0.world.piece, keys: s0.voice.lastKeys }));
    const right = item(s0, `hole_${s0.world.target}`);
    if (!mistake) {
      const wrong = s0.world.items.find((i) => i.id.startsWith('hole_') && i.id !== `hole_${s0.world.target}`);
      await page.mouse.click(wrong.x, wrong.y);
      mistake = true;
      await waitFor(async () => (await st()).voice.lastKeys.includes('shapes_hint'), 8000);
      await sleep(1500);
      return page.mouse.click(right.x, right.y);
    }
    if (!dragged) {
      dragged = true;
      const p = item(s0, 'piece');
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      for (let k = 1; k <= 12; k++) {
        await page.mouse.move(p.x + ((right.x - p.x) * k) / 12, p.y + ((right.y - p.y) * k) / 12);
        await sleep(60);
      }
      await page.mouse.up();
      return;
    }
    await page.mouse.click(right.x, right.y);
  }, 10);
  s = await st();
  check('Shape Sort: tap and drag both sort shapes; a round completes', shapesDone, `rounds ${s.progress.games.shapes.rounds}`);
  check('A wrong hole gets a gentle "try again", never a penalty', mistake && s.progress.games.shapes.stars >= 1);
  await backToMenu();

  check('Number Bubbles opens', await startGame('pop'));
  await shot('05-pop');
  const popDone = await playQuestions(async () => {
    for (let k = 0; k < 6; k++) {
      const s0 = await st();
      const b = item(s0, `n${s0.world.target}`);
      if (b) {
        await page.mouse.click(b.x, b.y);
        return;
      }
      await sleep(400);
    }
  }, 10);
  s = await st();
  check('Number Bubbles: popping the spoken number completes a round', popDone, `rounds ${s.progress.games.pop.rounds}`);
  check('Counting-star badge is awarded', s.progress.badges.includes('counting-star'), s.progress.badges.join(','));
  await shot('06-pop-done');

  // ---------------- Animal Safari
  await goHome();
  const sf = await enterWorld('safari');
  check('Animal Safari opens from the world map with its title card', sf.ok && sf.sawTitle);
  await shot('07-safari-menu');
  check('Animal Friends opens', await startGame('hello', false));
  for (const a of ['lion', 'elephant', 'parrot']) {
    const it = item(await st(), a);
    await page.mouse.click(it.x, it.y);
    await waitFor(async () => (await st()).progress.animalsMet.includes(a), 8000);
    await sleep(600);
  }
  s = await st();
  check('Tapping animals introduces them and adds them to the sticker book', ['lion', 'elephant', 'parrot'].every((a) => s.progress.animalsMet.includes(a)), s.progress.animalsMet.join(','));
  check('Animal names play from recorded clips', s.voice.lastKeys.some((k) => k.startsWith('animal_')), s.voice.lastKeys.join(','));
  await shot('08-hello');
  await backToMenu();

  check('Who Says That? opens', await startGame('sounds'));
  await shot('09-sounds');
  const soundsDone = await playQuestions(async () => {
    const s0 = await st();
    const it = item(s0, `pick_${s0.world.target}`);
    await page.mouse.click(it.x, it.y);
  });
  check('Who Says That?: a full round completes', soundsDone);
  await backToMenu();

  check('Peek-a-boo opens', await startGame('hide'));
  let hideMistake = false;
  const hideDone = await playQuestions(async () => {
    await waitFor(async () => (await st()).world.items.some((i) => i.id.endsWith('_hider')), 15000);
    const s0 = await st();
    if (!hideMistake) {
      const wrong = s0.world.items.find((i) => i.id.startsWith('bush') && !i.id.endsWith('_hider'));
      await page.mouse.click(wrong.x, wrong.y);
      hideMistake = true;
      await sleep(1800);
    }
    const s1 = await st();
    const it = s1.world.items.find((i) => i.id.endsWith('_hider'));
    await page.mouse.click(it.x, it.y);
  });
  s = await st();
  check('Peek-a-boo: finding hidden animals completes a round', hideDone, `rounds ${s.progress.games.hide.rounds}`);
  check('Safari-explorer badge is awarded', s.progress.badges.includes('safari-explorer'), s.progress.badges.join(','));
  await shot('10-hide-done');

  // ---------------- Letter Lane (from ABC Adventure)
  await goHome();
  const abc = await enterWorld('abc');
  check('ABC Adventure shows five game cards including Letter Lane and Tracing', abc.ok && (await page.$$('[data-testid=game-dock] .game-card')).length === 5 && !!(await page.$('[data-testid=game-trace]')) && !!(await page.$('[data-testid=game-lane]')));
  await tap('game-lane');
  const laneOpen = await waitFor(async () => {
    const x = await st();
    return x.screen === 'lane' && x.world?.mode === 'lane' && x.world.target;
  }, 90000);
  check('Letter Lane opens', laneOpen);
  await shot('11-lane');
  let lastQ = -1;
  const laneDone = await waitFor(async () => {
    if (await done()) return true;
    const x = await st();
    if (!x.world || x.world.mode !== 'lane') return false;
    const t = x.world.items.find((i) => i.id === x.world.target);
    if (t && (x.world.lane !== t.lane || x.world.q !== lastQ) && t.z < 26) {
      await page.mouse.click(t.x, t.y);
      lastQ = x.world.q;
    }
    return false;
  }, 240000, 200);
  s = await st();
  check('Letter Lane: steering into the spoken letters completes a run', laneDone, `caught ${s.world?.caught}, rounds ${s.progress.games.lane.rounds}`);
  check('Lane-runner badge is awarded', s.progress.badges.includes('lane-runner'));
  await sleep(1000);
  await shot('12-lane-done');
  await tap('more-games');
  check('"More games" from Letter Lane returns to the ABC menu', await waitFor(async () => (await st()).screen === 'abc' && (await page.$('[data-testid=game-dock]')), 60000));

  // ---------------- Letter Tracing
  await tap('game-trace');
  check('Letter Tracing opens over ABC Adventure', await waitFor(async () => ((await st()).trace?.path?.length ?? 0) > 0, 30000));
  await sleep(800);
  let t0 = (await st()).trace;
  await page.mouse.click(40, 700);
  await sleep(400);
  check('Tapping away from the letter changes nothing (no penalty)', (await st()).trace.index === 0 && (await st()).trace.stroke === 0);
  await shot('13-trace');
  let strokesDone = 0;
  const traceKeys = new Set();
  const traceDone = await waitFor(async () => {
    if (await done()) return true;
    const s1 = await st();
    s1.voice.lastKeys.forEach((k) => traceKeys.add(k));
    const t = s1.trace;
    if (!t || t.paused || t.done || !t.path.length) return false;
    const p = t.path;
    await page.mouse.move(p[0][0], p[0][1]);
    await page.mouse.down();
    for (let i = 1; i < p.length; i += 2) await page.mouse.move(p[i][0], p[i][1], { steps: 1 });
    await page.mouse.move(p[p.length - 1][0], p[p.length - 1][1]);
    await page.mouse.up();
    strokesDone++;
    if (strokesDone === 2) await shot('14-trace-mid');
    return false;
  }, 300000, 250);
  s = await st();
  check('Letter Tracing: three letters, capital and small, complete a round', traceDone && s.progress.traced.length >= 3, `traced ${s.progress.traced.join('')}, strokes ${strokesDone}, letters ${t0?.letters?.join('')}`);
  check('Little-writer badge is awarded', s.progress.badges.includes('little-writer'));
  check('Traced letters count as found in the sticker book', ['A', 'B', 'C'].every((l) => s.progress.lettersFound.includes(l)));
  check('Tracing narration plays from recordings', [...traceKeys].some((k) => k.startsWith('trace_') || k.startsWith('phonic_')), [...traceKeys].join(','));
  await shot('15-trace-done');
  await backToMenu();

  // ---------------- Little Town (role-play)
  await goHome();
  const town = await enterWorld('town');
  check('Little Town opens from the world map with its title card', town.ok && town.sawTitle);
  check('Little Town offers four role-play games', (await page.$$('[data-testid=game-dock] .game-card')).length === 4);
  await shot('18-town');

  /** Taps whatever the world asks for until the round is complete. */
  async function playTargets(onState = async () => {}, limit = 240000) {
    return waitFor(async () => {
      if (await done()) return true;
      const x = await st();
      await onState(x);
      const t = x.world?.target;
      if (!t || x.worldMoving) return false;
      const it = item(x, t) ?? (t === 'bug' ? x.world.items.find((i) => i.id.startsWith('bug')) : null);
      if (!it) return false;
      await page.mouse.click(it.x, it.y);
      await sleep(450);
      return false;
    }, limit, 300);
  }

  check('Pet Doctor opens', await startGame('vet'));
  s = await st();
  const wrongTool = s.world.items.find((i) => ['thermometer', 'plaster', 'medicine'].includes(i.id) && i.id !== s.world.target);
  await page.mouse.click(wrongTool.x, wrongTool.y);
  check('Pet Doctor: a wrong tool gets a gentle "try again" and the patient waits', await waitFor(async () => (await st()).voice.lastKeys.includes('try_again'), 8000) && (await st()).world.q === 0);
  await shot('19-vet');
  check('Pet Doctor: three patients are made better', await playTargets(), `rounds ${(await st()).progress.games.vet.rounds}`);
  await backToMenu();

  check('Brush Teeth opens with sugar bugs', await startGame('teeth') && (await st()).world.items.filter((i) => i.id.startsWith('bug')).length >= 4);
  s = await st();
  const bug0 = s.world.items.find((i) => i.id.startsWith('bug'));
  const bugsBefore = s.world.items.filter((i) => i.id.startsWith('bug')).length;
  await page.mouse.move(bug0.x - 30, bug0.y);
  await page.mouse.down();
  for (let k = 0; k < 14; k++) await page.mouse.move(bug0.x + (k % 2 ? 30 : -30), bug0.y + (k % 3) * 4, { steps: 3 });
  await page.mouse.up();
  await sleep(800);
  check('Brush Teeth: scrubbing with the toothbrush pops a bug', (await st()).world.items.filter((i) => i.id.startsWith('bug')).length < bugsBefore);
  await shot('20-teeth');
  check('Brush Teeth: all bugs gone, rinse, round complete', await playTargets(), `rounds ${(await st()).progress.games.teeth.rounds}`);
  await backToMenu();

  check('Bake a Cake opens', await startGame('bake'));
  let sawCake = false;
  let sawCount = false;
  let shotCake = false;
  const bakeDone = await playTargets(async (x) => {
    if (x.world.items.some((i) => i.id === 'cake')) sawCake = true;
    if (await page.$('[data-testid=big-num]')) sawCount = true;
    if (sawCake && !shotCake) {
      shotCake = true;
      await shot('21-bake-cake');
    }
  });
  s = await st();
  check('Bake a Cake: flour, eggs, milk, stir, bake, count strawberries', bakeDone && sawCake && sawCount && s.voice.lastKeys.some((k) => k.startsWith('bake_') || k.startsWith('num_') || k === 'round_done'), `rounds ${s.progress.games.bake.rounds}`);
  await backToMenu();

  check('Bedtime opens', await startGame('bed'));
  let maxNight = 0;
  let shotNight = false;
  const bedDone = await playTargets(async (x) => {
    maxNight = Math.max(maxNight, x.world.night ?? 0);
    if (maxNight > 0.6 && !shotNight) {
      shotNight = true;
      await shot('22-bed-night');
    }
  });
  s = await st();
  check('Bedtime: bath, pyjamas, teeth, story, lights off', bedDone && s.progress.games.bed.rounds >= 1);
  check('Bedtime: lights dim and stars come out', maxNight > 0.5, `night ${maxNight}`);
  check('Town badges are awarded (little doctor, little baker, town helper)', ['little-doctor', 'little-baker', 'town-helper'].every((b) => s.progress.badges.includes(b)), s.progress.badges.join(','));
  await backToMenu();
  await sleep(2500);
  check('Daylight returns after leaving Bedtime', ((await st()).world.night ?? 0) < 0.2, `night ${(await st()).world.night}`);

  // ---------------- Sticker book animal shelf
  await tap('home');
  await waitFor(async () => (await st()).screen === 'hub', 30000);
  await tap('stickers');
  await page.waitForSelector('[data-testid=animal-shelf]', { timeout: 10000 });
  check('Sticker book shows the animals met', (await page.$$('[data-testid=animal-shelf] .sticker.found')).length >= 3);
  await shot('16-stickers');
  await tap('stickers-close');
  await page.evaluate(() => window.__LEW__.flush());
  const before = (await st()).progress;

  // ---------------- OFFLINE restart in Bahasa Malaysia
  await ctx.setOffline(true);
  await page.goto('about:blank');
  await page.goto(URL);
  await page.waitForSelector('[data-testid=lang-pick-ms]', { timeout: 90000 });
  await tap('lang-pick-ms');
  await sleep(300);
  await tap('play');
  const off = await enterWorld('numbers');
  check('OFFLINE restart: Number Kingdom opens from cache', off.ok);
  s = await st();
  check('OFFLINE restart: new-game progress survives', s.progress.games.count.rounds === before.games.count.rounds && s.progress.animalsMet.length === before.animalsMet.length);
  const clips0 = s.voice.clips;
  check('OFFLINE (BM): Feed Momo opens', await startGame('count'));
  await sleep(2500);
  s = await st();
  check('OFFLINE (BM): narration plays from cached Malay recordings', s.progress.settings.language === 'ms' && s.voice.clips > clips0 && s.voice.fallbacks === 0, `clips ${s.voice.clips}, fallbacks ${s.voice.fallbacks}`);
  await shot('17-offline-bm-count');
  await tap('home');
  const offSafari = await enterWorld('safari');
  check('OFFLINE: Animal Safari opens from cache', offSafari.ok);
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
writeFileSync(join(here, 'worlds-report.json'), JSON.stringify({ when: new Date().toISOString(), passed: results.length - failed, failed, results }, null, 2));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
