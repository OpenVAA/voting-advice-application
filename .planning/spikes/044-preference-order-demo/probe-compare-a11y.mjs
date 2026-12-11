// 044: the comparison table's caption, header ids and the shared cells' names, as the accessibility tree has them.
import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('http://localhost:5173/spike/preference-order?v=044'); await p.waitForTimeout(1500);
for (const id of ['economy', 'climate', 'health', 'education']) await p.locator(`[data-pool-item][data-item-id="${id}"]`).click();
const t = p.locator('[data-testid="ranking-compare"]');
const out = {
  caption: await t.locator('caption').textContent(),
  shared: await t.locator('td[data-shared]').evaluateAll((tds) => tds.map((td) => ({ headers: td.getAttribute('headers').split(' ').map((id) => document.getElementById(id)?.textContent.trim()), text: td.textContent.replace(/\s+/g, ' ').trim() }))),
  snapshot: await t.ariaSnapshot(),
  errors
};
console.log(JSON.stringify(out, null, 2));
await b.close();
