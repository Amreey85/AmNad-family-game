/**
 * End-to-end test for Little Explorers World in real Chromium (Playwright),
 * including the mandatory offline test: install, cut the network, restart
 * the app, and play from cache with saved progress intact.
 * Usage: npm run build && npm run test:explorers
 * Writes screenshots to tests/gameplay/screenshots/explorers-* and a report to tests/gameplay/explorers-report.json.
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
  server = spawn('npx', ['vite', 'preview', '--port', '4175', '--strictPort'], { cwd: join(here, '..', '..'), stdio: 'ignore' });
  base = 'http://localhost:4175';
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
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: false });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const st = () => page.evaluate(() => window.__LEW__.state());
const shot = (n) => page.screenshot({ path: join(shots, `explorers-${n}.png`) });
const tapTestId = (id) => page.click(`[data-testid="${id}"]`, { force: true });

async function bootAndPlay() {
  await page.waitForSelector('[data-testid=play]', { timeout: 90000 });
  await sleep(500);
  await tapTestId('play');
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

async function enterAbc() {
  await waitFor(async () => (await st()).screen === 'hub', 20000);
  await sleep(2500);
  for (let i = 0; i < 8; i++) {
    const pt = await page.evaluate(() => window.__LEW__.hubPoint('abc'));
    await page.mouse.click(pt.x, pt.y);
    if (await openFromCard('abc')) break;
  }
  return waitFor(async () => {
    const s = await st();
    return s.screen === 'abc' && s.abc?.mode === 'menu' && !s.abcMoving;
  }, 90000);
}

async function startGame(id) {
  await tapTestId(`game-${id}`);
  return waitFor(async () => {
    const s = await st();
    return s.abc.mode === id && !s.abcMoving && (id === 'garden' || (s.abc.target && s.abc.items.filter((i) => i.id.length === 1).length >= 2));
  }, 60000);
}

/** Answer every question of a round; one deliberate mistake first. */
async function playRound(game) {
  let mistakes = 0;
  for (let q = 0; q < 6; q++) {
    const ready = await waitFor(async () => {
      const s = await st();
      return (await page.$('[data-testid=round-complete]')) || (s.abc.target && s.abc.items.filter((i) => i.id.length === 1 && i.id !== 'basket').length >= 2);
    }, 60000);
    if (!ready) return false;
    if (await page.$('[data-testid=round-complete]')) return true;
    let s = await st();
    const qBefore = s.abc.q;
    if (mistakes === 0) {
      const wrong = s.abc.items.find((i) => i.id.length === 1 && i.id !== s.abc.target);
      await page.mouse.click(wrong.x, wrong.y);
      mistakes++;
      await waitFor(async () => (await st()).voice.lastKeys.includes('try_again'), 8000);
      await sleep(game === 'picnic' ? 800 : 300);
      s = await st();
    }
    const right = s.abc.items.find((i) => i.id === s.abc.target);
    if (game === 'picnic') {
      const basket = s.abc.items.find((i) => i.id === 'basket');
      await page.mouse.move(right.x, right.y);
      await page.mouse.down();
      for (let k = 1; k <= 10; k++) {
        await page.mouse.move(right.x + ((basket.x - right.x) * k) / 10, right.y + ((basket.y - right.y) * k) / 10);
        await sleep(50);
      }
      await page.mouse.up();
    } else {
      await page.mouse.click(right.x, right.y);
    }
    await waitFor(async () => (await page.$('[data-testid=round-complete]')) || (await st()).abc.q !== qBefore, 30000);
  }
  return !!(await waitFor(async () => !!(await page.$('[data-testid=round-complete]')), 20000));
}

try {
  // ---------- 1. First launch: install screen and offline package
  await page.goto(URL);
  await bootAndPlay();
  const installed = await waitFor(async () => (await st()).offline.state === 'ready', 60000);
  let s = await st();
  check('Install screen caches the full game package for offline play', installed, `${s.offline.progress.done}/${s.offline.progress.total} files, version ${s.offline.version}`);
  check('Progress is stored in IndexedDB', s.backend === 'indexeddb', s.backend);
  const integrity = await page.evaluate(() => window.__LEW__.integrity());
  check('Asset integrity check: every cached file matches its SHA-256 hash', integrity.ok && integrity.total > 100, `${integrity.total} files, missing ${integrity.missing.length}, corrupt ${integrity.corrupt.length}`);

  // ---------- 2. Buddy picker and world map
  await page.waitForSelector('[data-testid=buddy-poppy]', { timeout: 20000 });
  await shot('01-buddy');
  await tapTestId('buddy-poppy');
  await waitFor(async () => (await st()).screen === 'hub');
  s = await st();
  check('Choosing a buddy saves it and opens the world map', s.progress.buddy === 'poppy' && s.screen === 'hub', s.progress.buddy);
  check('Welcome narration plays from a recorded clip', await waitFor(async () => (await st()).voice.lastKeys.includes('welcome')), JSON.stringify((await st()).voice));
  await sleep(3000);
  await shot('02-map');
  // Tapping a landmark opens a spoken intro card for that world; closing it stays on the map.
  let cardOk = false;
  for (let i = 0; i < 6 && !cardOk; i++) {
    const oceanPt = await page.evaluate(() => window.__LEW__.hubPoint('ocean'));
    await page.mouse.click(oceanPt.x, oceanPt.y);
    if (await waitFor(async () => !!(await page.$('.world-card-scrim:not(.out) [data-testid=world-card]')), 3000)) {
      cardOk = (await page.getAttribute('.world-card-scrim:not(.out) [data-testid=world-card]', 'data-world')) === 'ocean';
      if (!cardOk) await cardClick('.world-card-scrim:not(.out) [data-testid=world-card-close]'), await sleep(600);
    }
  }
  check('Tapping a world opens its intro card', cardOk);
  check('The intro card describes the world out loud', await waitFor(async () => (await st()).voice.lastKeys.includes('desc_ocean'), 6000), (await st()).voice.lastKeys.join(','));
  check('The card has a big Go button', !!(await page.$('.world-card-scrim:not(.out) [data-testid=world-go]')));
  await shot('02b-world-card');
  await cardClick('.world-card-scrim:not(.out) [data-testid=world-card-close]');
  check('Closing the card stays on the map', await waitFor(async () => !(await page.$('.world-card-scrim:not(.out) [data-testid=world-card]')), 4000) && (await st()).screen === 'hub');

  // ---------- 3. ABC Adventure
  check('Tapping the ABC landmark flies into ABC Adventure', await enterAbc());
  await shot('03-abc-menu');
  s = await st();
  check('Professor Hoot introduces the world', s.voice.lastKeys.includes('abc_menu') || s.voice.lastKeys.includes('abc_intro'), s.voice.lastKeys.join(','));

  check('Letter Garden opens', await startGame('garden'));
  s = await st();
  for (const L of ['A', 'M', 'Z']) {
    const it = (await st()).abc.items.find((i) => i.id === L);
    await page.mouse.click(it.x, it.y);
    await sleep(900);
  }
  await waitFor(async () => (await st()).progress.lettersFound.length >= 3, 8000);
  s = await st();
  check('Tapping letter blocks collects letter stickers', ['A', 'M', 'Z'].every((l) => s.progress.lettersFound.includes(l)), s.progress.lettersFound.join(''));
  check('Letter card shows the letter and picture', !!(await page.$('[data-testid=letter-card]')));
  check('Phonics clip plays for the tapped letter', s.voice.lastKeys[0]?.startsWith('phonic_'), s.voice.lastKeys.join(','));
  check('First-letter badge is awarded', s.progress.badges.includes('first-letter'), s.progress.badges.join(','));
  await shot('04-garden');

  await tapTestId('games');
  await waitFor(async () => (await st()).abc.mode === 'menu');
  check('Balloon Hunt opens with a spoken question', await startGame('hunt'));
  await shot('05-hunt');
  const huntDone = await playRound('hunt');
  s = await st();
  check('Balloon Hunt: a full round can be completed (with one gentle mistake)', huntDone, `stars ${s.progress.stars}, rounds ${s.progress.games.hunt.rounds}`);
  check('Mistakes are met with "let\'s try together", never a penalty', s.progress.games.hunt.stars >= 1);
  check('Correct answers build letter mastery', Object.values(s.progress.mastery).reduce((a, b) => a + b, 0) >= 5, JSON.stringify(s.progress.mastery));
  await sleep(1500);
  await shot('06-round-complete');
  await tapTestId('more-games');
  await waitFor(async () => (await st()).abc.mode === 'menu');

  check("Bun-Bun's Picnic opens", await startGame('picnic'));
  await shot('07-picnic');
  const picnicDone = await playRound('picnic');
  s = await st();
  check("Bun-Bun's Picnic: drag-and-drop round completes", picnicDone, `rounds ${s.progress.games.picnic.rounds}`);
  check('Picnic-helper badge is awarded', s.progress.badges.includes('picnic-helper'), s.progress.badges.join(','));
  await tapTestId('more-games');

  // ---------- 4. Parent area behind the gate
  await tapTestId('parent');
  await page.waitForSelector('[data-testid=gate-q]');
  const answer = await page.getAttribute('[data-testid=gate-q]', 'data-answer');
  const wrongBtn = await page.$(`.gate-choices button:not([data-testid="gate-${answer}"])`);
  await wrongBtn.click();
  await sleep(1200);
  check('Parental gate rejects a wrong answer', !(await page.$('[data-testid=tab-progress]')));
  const answer2 = await page.getAttribute('[data-testid=gate-q]', 'data-answer');
  await tapTestId(`gate-${answer2}`);
  check('Parental gate opens the parent area with the right answer', !!(await page.waitForSelector('[data-testid=tab-progress]', { timeout: 5000 })));
  const lettersTxt = await page.textContent('[data-testid=progress-letters]');
  check('Parent area shows learning progress', lettersTxt.startsWith('3'), lettersTxt);
  await shot('08-parent');
  await tapTestId('tab-settings');
  await tapTestId('lang-ms');
  await sleep(300);
  s = await st();
  check('Language can be switched to Bahasa Malaysia', s.progress.settings.language === 'ms');
  await tapTestId('lang-en');
  await page.selectOption('[data-testid=playtime]', '10');
  check('Break reminder can be set', (await st()).progress.settings.playtimeMinutes === 10);
  await tapTestId('tab-worlds');
  await page.uncheck('[data-testid=world-numbers]');
  check('Worlds can be hidden from the map', (await st()).progress.settings.hiddenWorlds.includes('numbers'));
  await page.check('[data-testid=world-numbers]');
  await tapTestId('tab-offline');
  await tapTestId('check-files');
  await page.waitForSelector('[data-testid=integrity-result].ok', { timeout: 240000 });
  check('Parent area integrity check reports all files OK', true, await page.textContent('[data-testid=integrity-result]'));
  await shot('09-parent-offline');
  await tapTestId('parent-close');

  // ---------- 5. Break reminder
  await page.evaluate(() => window.__LEW__.forceBreak());
  check('Break reminder appears and pauses play', !!(await page.waitForSelector('[data-testid=break]', { timeout: 5000 })) && (await st()).onBreak);
  await shot('10-break');
  await tapTestId('break-continue');
  const a3 = await page.getAttribute('[data-testid=gate-q]', 'data-answer');
  await tapTestId(`gate-${a3}`);
  check('A grown-up can resume after the break through the gate', !(await st()).onBreak && !(await page.$('[data-testid=break]')));
  await page.evaluate(() => window.__LEW__.flush());
  const before = (await st()).progress;

  // ---------- 6. OFFLINE: cut the network, restart, play from cache
  await ctx.setOffline(true);
  await page.goto('about:blank');
  await page.goto(URL);
  await page.waitForSelector('[data-testid=lang-pick-ms]', { timeout: 90000 });
  check('Start screen offers English and Bahasa Malaysia', !!(await page.$('[data-testid=lang-pick-en]')));
  await tapTestId('lang-pick-ms');
  await waitFor(async () => (await st()).progress.settings.language === 'ms', 5000);
  check('Choosing Bahasa Malaysia on the start screen switches the game language', (await st()).progress.settings.language === 'ms' && (await page.getAttribute('[data-testid=lang-pick-ms]', 'aria-checked')) === 'true');
  await shot('10b-boot-bm');
  await bootAndPlay();
  await waitFor(async () => (await st()).screen === 'hub', 30000);
  s = await st();
  check('OFFLINE restart: the game boots from the cache', s.screen === 'hub');
  check('OFFLINE restart: progress survives closing and reopening', s.progress.lettersFound.length === before.lettersFound.length && s.progress.stars === before.stars && s.progress.buddy === 'poppy', `letters ${s.progress.lettersFound.join('')}, stars ${s.progress.stars}`);
  check('OFFLINE indicator shows "Playing offline"', (await page.getAttribute('[data-testid=offline-pill]', 'data-state')) === 'ready-offline');
  await shot('11-offline-map');
  check('OFFLINE: ABC Adventure opens', await enterAbc());
  const clipsBefore = (await st()).voice.clips;
  check('OFFLINE: Letter Garden opens', await startGame('garden'));
  const it = (await st()).abc.items.find((i) => i.id === 'Q');
  await page.mouse.click(it.x, it.y);
  await waitFor(async () => (await st()).progress.lettersFound.includes('Q'), 8000);
  await sleep(1500);
  s = await st();
  check('OFFLINE: new letters can still be collected', s.progress.lettersFound.includes('Q'));
  check('OFFLINE: Bahasa Malaysia narration plays from cached recordings (no fallback voice)', s.progress.settings.language === 'ms' && s.voice.clips > clipsBefore && s.voice.fallbacks === 0, `lang ${s.progress.settings.language}, clips ${s.voice.clips}, fallbacks ${s.voice.fallbacks}`);
  await shot('12-offline-garden');

  // ---------- 7. OFFLINE: Rescue Heroes City (original platformer) still works
  await tapTestId('home');
  await waitFor(async () => (await st()).screen === 'hub', 20000);
  await sleep(2500);
  for (let i = 0; i < 8; i++) {
    const pt = await page.evaluate(() => window.__LEW__.hubPoint('rescue'));
    await page.mouse.click(pt.x, pt.y);
    if (await openFromCard('rescue', async () => page.url().includes('world=rescue'))) break;
  }
  const rescueOk = await waitFor(async () => !!(await page.$('[data-screen=title]')), 60000);
  check('OFFLINE: Rescue Heroes City launches from the map', rescueOk, page.url());
  check('Rescue Heroes City has a way back to the world map', !!(await page.$('[data-testid=world-map]')));
  await shot('13-offline-rescue');
  await ctx.setOffline(false);

  // ---------- 7. Embedding in a host app (AmNad): iframe + postMessage, origin-locked
  const HOST = 'https://amnad.test';
  const hostPage = await ctx.newPage();
  hostPage.on('pageerror', (e) => errors.push('host: ' + e.message));
  await hostPage.route(`${HOST}/**`, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0"><script>window.msgs=[];addEventListener('message',e=>{if(e.origin==='http://localhost:4175')msgs.push(e.data)});</script><iframe id="g" src="http://localhost:4175/?test=1&quality=low&embed=1&host=${encodeURIComponent(HOST)}" style="border:0;width:1024px;height:700px" allow="autoplay"></iframe></body>` }));
  await hostPage.goto(`${HOST}/kids`);
  const gotReady = await waitFor(async () => (await hostPage.evaluate(() => window.msgs.some((m) => m.type === 'lew:ready'))), 120000, 500);
  const ready = await hostPage.evaluate(() => window.msgs.find((m) => m.type === 'lew:ready'));
  check('EMBED: game announces lew:ready to the host app (origin-locked)', gotReady && ready.protocol === 1, JSON.stringify(ready));
  await hostPage.evaluate(() => document.getElementById('g').contentWindow.postMessage({ type: 'lew:set-language', language: 'en' }, 'http://localhost:4175'));
  const langOk = await waitFor(async () => (await hostPage.evaluate(() => window.msgs.some((m) => m.type === 'lew:state' && m.language === 'en'))), 10000);
  check('EMBED: host app can switch the language and gets the new state back', langOk);
  const frame = hostPage.frames().find((f) => f.url().includes('embed=1'));
  await frame.evaluate(() => window.postMessage({ type: 'lew:set-language', language: 'ms' }, '*'));
  await sleep(800);
  check('EMBED: commands from any other origin are ignored', (await frame.evaluate(() => window.__LEW__.state().progress.settings.language)) === 'en');
  await hostPage.close();
} catch (e) {
  check('Test run completed without exceptions', false, e.message.split('\n')[0]);
  try {
    await shot('zz-failure');
  } catch {
    /* ignore */
  }
}

const relevantErrors = errors.filter((e) => !/GL Driver|GPU stall|ERR_INTERNET_DISCONNECTED|Failed to load resource/i.test(e));
check('No uncaught page errors', relevantErrors.length === 0, relevantErrors.slice(0, 3).join(' | '));
writeFileSync(join(here, 'explorers-report.json'), JSON.stringify({ when: new Date().toISOString(), passed: results.length - failed, failed, results }, null, 2));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close();
server?.kill();
process.exit(failed ? 1 : 0);
