// Spike 044's drag-fix probe, re-pointed at the lib RankingInput on the demo page: the stale-press freeze, a cue that
// moves no row and hides at the dragged row, rank numbers, remove, announcements. Pool rows are always rows here, so the
// one remaining toggle is Removable.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://localhost:5173/spike/preference-order';
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1100, height: 1000 }, deviceScaleFactor: 2 });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(BASE);
await p.waitForLoadState('networkidle');
await p.waitForTimeout(1500);
const r = {};
await p.locator('[data-testid="spike-toggles"] input').first().check();
for (const id of ['climate', 'security']) await p.locator(`[data-pool-item][data-item-id="${id}"]`).click();
await p.locator('main').screenshot({ path: `${DIR}/fix-1-partial-rows.png` });
while (await p.locator('[data-pool-item]').count()) await p.locator('[data-pool-item]').first().click();
const value = () => p.textContent('[data-testid="ranking-value"]');
r.ranked = await value();
const handle = (i) => p.locator('[data-ranked-item]').nth(i).locator('span.cursor-grab');
const centre = async (l) => {
  const b = await l.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const tops = () =>
  p.locator('[data-testid="ranking-list"] [data-ranked-item]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
const numberTops = () =>
  p.locator('[data-testid="ranking-list"] ol > li > span:first-child').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));

// 1. A press that leaves the handle in one jump, below the threshold inside it, and is released far away
let h = await centre(handle(1));
await p.mouse.move(h.x, h.y);
await p.mouse.down();
await p.mouse.move(h.x + 400, h.y + 300, { steps: 1 });
await p.mouse.up();
r.afterStalePress = await value();
// then drag row 0 across row 1's handle to below row 2
const before = await tops();
const numsBefore = await numberTops();
h = await centre(handle(0));
await p.mouse.move(h.x, h.y);
await p.mouse.down();
await p.mouse.move(h.x, h.y + 10, { steps: 3 });
r.cueAtOwnRow = await p.locator('[data-testid="drop-cue"]').count();
const h1 = await centre(handle(1));
await p.mouse.move(h1.x, h1.y, { steps: 5 });
const h2 = await centre(handle(2));
await p.mouse.move(h2.x, h2.y + 20, { steps: 5 });
r.rowsStill = JSON.stringify(before) === JSON.stringify(await tops());
r.numbersStill = JSON.stringify(numsBefore) === JSON.stringify(await numberTops());
r.cue = await p.locator('[data-testid="drop-cue"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
await p.locator('main').screenshot({ path: `${DIR}/fix-2-dragging.png` });
await p.mouse.up();
r.ghostsLeft = await p.evaluate(() => document.querySelectorAll('[data-drag-ghost]').length);
r.afterDrag = await value();
await p.waitForTimeout(1200);
r.dragAnnouncement = await p.textContent('[data-testid="ranking-status"]');
r.focusAfterDrop = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));

// 2. Fast fling out of the box and back: ends cleanly, no change
h = await centre(handle(0));
await p.mouse.move(h.x, h.y);
await p.mouse.down();
await p.mouse.move(h.x + 10, h.y, { steps: 2 });
await p.mouse.move(h.x + 900, h.y - 500, { steps: 1 });
await p.mouse.up();
r.afterFling = await value();
r.ghostsAfterFling = await p.evaluate(() => document.querySelectorAll('[data-drag-ghost]').length);

// 3. Escape cancels
h = await centre(handle(0));
await p.mouse.move(h.x, h.y);
await p.mouse.down();
await p.mouse.move(h.x, h.y + 120, { steps: 5 });
await p.keyboard.press('Escape');
await p.mouse.up();
r.afterEscape = await value();
r.ghostsAfterEscape = await p.evaluate(() => document.querySelectorAll('[data-drag-ghost]').length);

// 4. Button move and remove
await p.locator('[data-move="down"][data-index="0"]').click();
await p.waitForTimeout(1200);
r.buttonAnnouncement = await p.textContent('[data-testid="ranking-status"]');
await p.locator('[data-remove][data-index="0"]').click();
await p.waitForTimeout(1200);
r.removeAnnouncement = await p.textContent('[data-testid="ranking-status"]');
r.afterRemove = await value();
r.focused = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
r.poolBack = await p.locator('[data-pool-item]').allTextContents();
await p.locator('main').screenshot({ path: `${DIR}/fix-3-removed.png` });
r.errors = errors;
await browser.close();
writeFileSync(join(DIR, 'probe-dragfix-044-output.json'), JSON.stringify(r, null, 2) + '\n');
console.log(JSON.stringify(r, null, 2));
