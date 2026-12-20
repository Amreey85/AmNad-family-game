import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
// Screenshot the start, buddy, map and ABC screens on phone, iPad and Android-tablet sizes.
// Usage: npm run build && npx vite preview --port 4176 & node tests/gameplay/device-shots.mjs [iphone-p,ipad-l,...]
const BASE = process.env.BASE || 'http://localhost:4176';
const which = process.argv[2] || 'all';
const list = {
  'iphone-p': devices['iPhone 13'],
  'iphone-l': devices['iPhone 13 landscape'],
  'ipad-p': devices['iPad (gen 7)'],
  'ipad-l': devices['iPad (gen 7) landscape'],
  'tab-l': devices['Galaxy Tab S4 landscape'],
};
const b = await chromium.launch();
for (const [name, dev] of Object.entries(list)) {
  if (which !== 'all' && !which.split(',').includes(name)) continue;
  const ctx = await b.newContext({ ...dev, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log(name, 'pageerror', e.message));
  await page.goto(`${BASE}/?test=1&quality=low`);
  await page.waitForSelector('[data-testid=play]', { timeout: 120000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.OUT || '/tmp'}/dev-${name}-0boot.png` });
  await page.click('[data-testid=play]', { force: true });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${process.env.OUT || '/tmp'}/dev-${name}-1buddy.png` });
  const bud = await page.$('[data-testid=buddy-biscuit]'); if (bud) await bud.click({ force: true });
  await page.waitForFunction(() => window.__LEW__?.state().screen === 'hub', null, { timeout: 60000 });
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${process.env.OUT || '/tmp'}/dev-${name}-2hub.png` });
  for (let i = 0; i < 8; i++) {
    const pt = await page.evaluate(() => window.__LEW__.hubPoint('abc'));
    await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(2500);
    const card = await page.$('.world-card-scrim:not(.out) [data-testid=world-card]');
    if (card) {
      if (i === 0) await page.screenshot({ path: `${process.env.OUT || '/tmp'}/dev-${name}-2card.png` });
      if ((await card.getAttribute('data-world')) === 'abc') { await page.click('.world-card-scrim:not(.out) [data-testid=world-go]', { force: true }); await page.waitForTimeout(3000); }
      else { await page.click('.world-card-scrim:not(.out) [data-testid=world-card-close]', { force: true }); await page.waitForTimeout(800); }
    }
    if ((await page.evaluate(() => window.__LEW__.state().screen)) !== 'hub') break;
  }
  await page.waitForFunction(() => { const s = window.__LEW__.state(); return s.screen === 'abc' && !s.abcMoving; }, null, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${process.env.OUT || '/tmp'}/dev-${name}-3abc.png` });
  console.log(name, 'ok');
  await ctx.close();
}
await b.close();
