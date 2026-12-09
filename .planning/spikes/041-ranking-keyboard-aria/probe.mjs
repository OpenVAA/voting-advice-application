// Keyboard-only ranking of 5 items in each 041 variant: tab path, focus after every action, announcements, axe.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:5173/spike/preference-order';

const browser = await chromium.launch();
const results = {};
for (const v of ['041a', '041b']) {
  const page = await browser.newPage();
  await page.goto(`${BASE}?v=${v}`);
  await page.waitForSelector(`[data-testid="ranking-${v}"]`);
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  const r = { steps: [], lostFocus: 0 };
  const focus = () => page.evaluate(() => {
    const a = document.activeElement;
    return a === document.body ? 'BODY' : `${a.tagName.toLowerCase()}[${a.getAttribute('aria-label') ?? a.textContent.trim().slice(0, 30)}]`;
  });
  const status = async () => { await page.waitForTimeout(1100); return page.textContent('[data-testid="ranking-status"]'); };
  const step = async (label) => { const f = await focus(); if (f === 'BODY') r.lostFocus++; r.steps.push({ label, focus: f, said: (await status()).trim() }); };

  // Tab to the first pool item, rank in order: Education, Climate, then the rest by Enter
  await page.locator('[data-pool-item]').first().focus();
  // pick Education (index 3): ArrowRight doesn't move between buttons, so Tab
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); await step('rank Education');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter'); await step('rank (focused) item');
  while (await page.locator('[data-pool-item]').count()) { await page.keyboard.press('Enter'); await step('rank next'); }
  r.poolHidden = (await page.locator('[data-testid="ranking-pool"]').count()) === 0;

  // Move the item at rank 5 to rank 1
  if (v === '041a') {
    await page.locator('[data-move="up"][data-index="4"]').focus();
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Enter'); await step(`move up ${i + 1}`); }
    await page.keyboard.press('Enter'); await step('press disabled-at-top');
  } else {
    await page.keyboard.press('End'); await step('End');
    await page.keyboard.press(' '); await step('grab');
    for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowUp'); await step(`move up ${i + 1}`); }
    await page.keyboard.press(' '); await step('drop');
    await page.keyboard.press(' '); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape'); await step('grab, 2 down, Escape');
  }
  r.value = await page.textContent('[data-testid="ranking-value"]');
  // Tab stops inside the widget once complete
  await page.locator(`[data-testid="ranking-${v}"] h3`).evaluate((h) => { h.tabIndex = -1; h.focus(); });
  let stops = 0; for (; stops < 20; stops++) { await page.keyboard.press('Tab'); if (!(await page.evaluate((v) => document.querySelector(`[data-testid="ranking-${v}"]`).contains(document.activeElement), v))) break; }
  r.tabStopsWhenComplete = stops;
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate((v) => window.axe.run(`[data-testid="ranking-${v}"]`, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }), v);
  r.axe = axe.violations.map((x) => `${x.id}: ${x.nodes.length}`);
  r.blursWhileGrabbed = await page.evaluate(() => window.__spikeLog?.filter((e) => e.kind === 'blur-while-grabbed').length ?? 'n/a');
  r.log = await page.evaluate(() => [...document.querySelectorAll('[data-testid="spike-log"] li')].map((l) => l.textContent));
  results[v] = r;
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
