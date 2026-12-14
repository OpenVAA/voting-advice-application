// Spike 042's drag probe, re-pointed at the lib RankingInput on the demo page: mouse and CDP touch drags, a click
// that still adds, and a swipe on the pool. The spike read its event log; this copy records values, cues and announcements.
import { chromium, devices } from 'playwright';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const BASE = process.env.BASE ?? 'http://localhost:5173/spike/preference-order';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'probe-042-output.json');
const browser = await chromium.launch();
const r = {};

const value = (p) => p.textContent('[data-testid="ranking-value"]').then(JSON.parse);
const said = async (p) => {
  await p.waitForTimeout(1100);
  return (await p.textContent('[data-testid="ranking-status"]')).trim();
};
const center = async (loc) => {
  const b = await loc.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const rowTop = async (p, i) => (await p.locator('[data-ranked-item]').nth(i).boundingBox()).y + 2;
const focused = (p) => p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName);

async function mouseDrag(p, from, to) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  for (let s = 1; s <= 12; s++) await p.mouse.move(from.x + ((to.x - from.x) * s) / 12, from.y + ((to.y - from.y) * s) / 12);
  const cue = await p.locator('[data-testid="drop-cue"]').count();
  await p.mouse.up();
  await p.waitForTimeout(150);
  return cue;
}
async function touchDrag(p, cdp, from, to, steps = 12) {
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x, from.y) });
  for (let s = 1; s <= steps; s++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: pt(from.x + ((to.x - from.x) * s) / steps, from.y + ((to.y - from.y) * s) / steps)
    });
    await p.waitForTimeout(16);
  }
  const cue = await p.locator('[data-testid="drop-cue"]').count();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300);
  return cue;
}
async function open(ctx) {
  const p = await ctx.newPage();
  await p.goto(BASE);
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1500);
  // seed: click Climate, Economy
  await p.locator('[data-pool-item]').nth(0).click();
  await p.locator('[data-pool-item]').nth(0).click();
  return p;
}

// Mouse
const desk = await browser.newContext();
let p = await open(desk);
const security = p.locator('[data-pool-item][data-item-id="security"]');
r.mouse_poolToTop = {
  cue: await mouseDrag(p, await center(security), { x: (await center(p.locator('[data-ranked-item]').first())).x, y: await rowTop(p, 0) }),
  value: await value(p),
  said: await said(p),
  focus: await focused(p)
};
const handle3 = p.locator('[data-ranked-item]').nth(2).locator('[aria-hidden="true"]').first();
r.mouse_lastToSecond = {
  cue: await mouseDrag(p, await center(handle3), { x: (await center(handle3)).x, y: await rowTop(p, 1) }),
  value: await value(p),
  said: await said(p),
  focus: await focused(p)
};
await p.locator('[data-pool-item]').first().click();
await p.waitForTimeout(100);
r.mouse_clickStillAdds = await value(p);
await desk.close();

// Touch (iPhone 13 emulation, CDP touch events)
const mob = await browser.newContext({ ...devices['iPhone 13'] });
p = await open(mob);
const cdp = await mob.newCDPSession(p);
const sec = p.locator('[data-pool-item][data-item-id="security"]');
r.touch_poolToTop = {
  cue: await touchDrag(p, cdp, await center(sec), { x: (await center(p.locator('[data-ranked-item]').first())).x, y: await rowTop(p, 0) }),
  value: await value(p)
};
// The pool rows sit further below the ranking than the spike's chips, so that swipe scrolls the handles off screen
r.touch_poolToTop.scrolledBy = await p.evaluate(() => scrollY);
await p.evaluate(() => scrollTo(0, 0));
await p.waitForTimeout(200);
const h = p.locator('[data-ranked-item]').last().locator('[aria-hidden="true"]').first();
r.touch_lastToFirst = {
  cue: await touchDrag(p, cdp, await center(h), { x: (await center(h)).x, y: await rowTop(p, 0) }),
  value: await value(p),
  said: await said(p)
};
// Swipe up on a pool item, as to scroll the page
const before = await value(p);
const y0 = await p.evaluate(() => scrollY);
const pool0 = await center(p.locator('[data-pool-item]').first());
await touchDrag(p, cdp, pool0, { x: pool0.x, y: pool0.y - 250 }, 10);
r.touch_swipeOnPool = {
  scrolledBy: (await p.evaluate(() => scrollY)) - y0,
  rankingChanged: JSON.stringify(before) !== JSON.stringify(await value(p))
};
await mob.close();
await browser.close();
writeFileSync(OUT, JSON.stringify(r, null, 2) + '\n');
console.log(JSON.stringify(r, null, 2));
