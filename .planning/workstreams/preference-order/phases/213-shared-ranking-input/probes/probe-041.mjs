// Spike 041's keyboard probe, re-pointed at the lib RankingInput on the demo page: tab path, focus after every action,
// announcements, tab stops once complete, and axe in three states and both colour schemes.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.cwd() + '/');
const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.env.BASE ?? 'http://localhost:5173/spike/preference-order';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'probe-041-output.json');
const ROOT = '[data-testid="ranking-demo"]';

const browser = await chromium.launch();
const results = {};

async function open(colorScheme = 'light') {
  const page = await browser.newPage();
  await page.emulateMedia({ colorScheme });
  await page.goto(BASE);
  await page.waitForSelector(`${ROOT} [role="group"]`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  return page;
}

// 1. Keyboard path, as spike 041a
{
  const page = await open();
  const r = { steps: [], lostFocus: 0 };
  const focus = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return a === document.body ? 'BODY' : `${a.tagName.toLowerCase()}[${a.getAttribute('aria-label') ?? a.textContent.trim().slice(0, 30)}]`;
    });
  const status = async () => {
    await page.waitForTimeout(1100);
    return page.textContent('[data-testid="ranking-status"]');
  };
  const step = async (label) => {
    const f = await focus();
    if (f === 'BODY' || /^h[1-6]\[/.test(f)) r.lostFocus++;
    r.steps.push({ label, focus: f, said: (await status()).trim() });
  };

  await page.locator('[data-pool-item]').first().focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await step('rank Education');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await step('rank (focused) item');
  while (await page.locator('[data-pool-item]').count()) {
    await page.keyboard.press('Enter');
    await step('rank next');
  }
  r.poolHidden = (await page.locator('[data-testid="ranking-pool"]').count()) === 0;

  await page.locator('[data-move="up"][data-index="4"]').focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Enter');
    await step(`move up ${i + 1}`);
  }
  await page.keyboard.press('Enter');
  await step('press disabled-at-top');
  r.value = await page.textContent('[data-testid="ranking-value"]');

  // Tab stops inside the input once complete, starting from the toggle that precedes it
  await page.locator('[data-testid="spike-toggles"] input').first().focus();
  let stops = 0;
  for (; stops < 20; stops++) {
    await page.keyboard.press('Tab');
    if (!(await page.evaluate((sel) => document.querySelector(sel).contains(document.activeElement), ROOT))) break;
  }
  r.tabStopsWhenComplete = stops;
  r.tabStopNames = [];
  await page.locator('[data-testid="spike-toggles"] input').first().focus();
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press('Tab');
    r.tabStopNames.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim()));
  }
  results.keyboard = r;
  await page.close();
}

// 2. Axe: empty, partial (two ranked under the Removable toggle) and complete, in the light and the dark scheme
results.axe = {};
for (const scheme of ['light', 'dark']) {
  for (const state of ['empty', 'partial', 'complete']) {
    const page = await open(scheme);
    if (state === 'partial') {
      await page.locator('[data-testid="spike-toggles"] input').first().check();
      for (let i = 0; i < 2; i++) await page.locator('[data-pool-item]').first().click();
    }
    if (state === 'complete') while (await page.locator('[data-pool-item]').count()) await page.locator('[data-pool-item]').first().click();
    await page.waitForTimeout(1200);
    await page.addScriptTag({ content: axeSource });
    const axe = await page.evaluate(
      (sel) => window.axe.run(sel, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }),
      ROOT
    );
    results.axe[`${scheme}/${state}`] = {
      darkApplied: await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches),
      violations: axe.violations.map((x) => `${x.id}: ${x.nodes.length}`),
      passes: axe.passes.length
    };
    await page.close();
  }
}

await browser.close();
writeFileSync(OUT, JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
