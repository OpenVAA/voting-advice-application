// Spike 042's swipe probe, re-pointed at the lib RankingInput on the demo page: does a vertical touch swipe that starts
// on a pool row still scroll the page, or does it start a drag? Raw CDP touch, 10 px steps; control = swipe from the heading.
import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const BASE = process.env.BASE ?? 'http://localhost:5173/spike/preference-order';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'swipe-output.txt');
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
await p.goto(BASE);
await p.waitForLoadState('networkidle');
await p.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(p);
const swipe = async (x, y) => {
  const pt = (yy) => [{ x, y: yy, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(y) });
  for (let yy = y - 10; yy >= y - 200; yy -= 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(yy) });
    await p.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(500);
  const d = await p.evaluate(() => scrollY);
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(200);
  return d;
};
const h1 = await p.locator('h1').boundingBox();
const b = await p.locator('[data-pool-item]').first().boundingBox();
const res = { control_fromHeading: await swipe(h1.x + 20, h1.y + 10), fromPoolItem: await swipe(b.x + b.width / 2, b.y + b.height / 2) };
res.value = await p.textContent('[data-testid="ranking-value"]');
res.ghosts = await p.evaluate(() => document.querySelectorAll('[data-drag-ghost]').length);
res.status = (await p.textContent('[data-testid="ranking-status"]')).trim();
const line = `lib ${JSON.stringify(res)}`;
await ctx.close();
await browser.close();
writeFileSync(OUT, line + '\n');
console.log(line);
