// 044: rank by mixing tap, keyboard and drag; check display reacts; axe; screenshots desktop + mobile at each stage.
import { chromium, devices } from 'playwright';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const DIR = '.planning/spikes/044-preference-order-demo';
const URL = 'http://localhost:5173/spike/preference-order?v=044';
const browser = await chromium.launch();
const out = {};
for (const [name, opts] of [['desktop', { viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 }], ['mobile', { ...devices['iPhone 13'] }]]) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  await p.goto(URL); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500);
  const shot = (s) => p.locator('main').screenshot({ path: `${DIR}/${name}-${s}.png` });
  await shot('1-empty');
  // tap two
  await p.locator('[data-pool-item][data-item-id="health"]').click();
  await p.locator('[data-pool-item][data-item-id="climate"]').click();
  await shot('2-partial');
  // keyboard: rank the rest with Enter
  await p.locator('[data-pool-item]').first().focus();
  while (await p.locator('[data-pool-item]').count()) await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  await shot('3-complete');
  const r = { afterRanking: await p.textContent('[data-testid="ranking-value"]') };
  r.poolHidden = (await p.locator('[data-testid="ranking-pool"]').count()) === 0;
  r.displayYours = await p.locator('[data-testid="ranking-display"]').nth(1).locator('li').allTextContents();
  r.displayCandidate = (await p.locator('[data-testid="ranking-display"]').nth(0).locator('li').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
  await p.addScriptTag({ content: axeSource });
  r.axe = (await p.evaluate(() => window.axe.run('main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }))).violations.map((v) => `${v.id}: ${v.nodes.length}`);
  out[name] = r;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 2));
