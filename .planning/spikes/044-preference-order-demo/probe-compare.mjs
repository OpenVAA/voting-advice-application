// 044 round 3: borderless ranked list with fitted rank column and icons; the side-by-side comparison.
import { chromium, devices } from 'playwright';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const DIR = '.planning/spikes/044-preference-order-demo';
const browser = await chromium.launch();
const out = {};
for (const [name, opts] of [['desktop', { viewport: { width: 1100, height: 1000 }, deviceScaleFactor: 2 }], ['mobile', { ...devices['iPhone 13'] }]]) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('http://localhost:5173/spike/preference-order?v=044'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500);
  const toggles = p.locator('[data-testid="spike-toggles"] input');
  await toggles.nth(0).check(); await toggles.nth(1).check();
  // voter: economy, climate, health, education (security left unranked); candidate: economy, security, health
  for (const id of ['economy', 'climate', 'health']) await p.locator(`[data-pool-item][data-item-id="${id}"]`).click();
  await p.locator('[data-pool-item][data-item-id="education"]').click();
  const r = { value: await p.textContent('[data-testid="ranking-value"]') };
  r.numberCellsLeft = await p.locator('[data-testid="ranking-list"] li > span:first-child').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left) + '/' + Math.round(e.getBoundingClientRect().width)))]);
  r.poolNumberCell = await p.locator('[data-testid="ranking-pool"] li > span:first-child').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left) + '/' + Math.round(e.getBoundingClientRect().width)));
  r.rankedCardLeft = await p.locator('[data-testid="ranking-list"] [data-ranked-item]').first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  r.poolCardLeft = await p.locator('[data-pool-item]').first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  r.iconsLoaded = await p.locator('[data-testid="ranking-list"] svg').evaluateAll((els) => els.filter((e) => e.innerHTML.includes('<path')).length + '/' + els.length);
  r.compareRows = await p.locator('[data-testid="ranking-compare-row"]').evaluateAll((rows) => rows.map((tr) => [...tr.children].map((c) => (c.hasAttribute('data-shared') ? '[both] ' : '') + c.textContent.trim()).join(' | ')));
  r.compareHead = await p.locator('[data-testid="ranking-compare"] thead th').allTextContents();
  await p.locator('main').screenshot({ path: `${DIR}/r3-${name}.png` });
  await p.addScriptTag({ content: axeSource });
  r.axe = (await p.evaluate(() => window.axe.run('main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }))).violations.map((v) => `${v.id}: ${v.nodes.length} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 2).join(', ')}`);
  r.errors = errors;
  out[name] = r;
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 2));
