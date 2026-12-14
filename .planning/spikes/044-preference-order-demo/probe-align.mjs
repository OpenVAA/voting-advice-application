import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 1000 } });
await p.goto('http://localhost:5173/spike/preference-order?v=044'); await p.waitForTimeout(1500);
await p.locator('[data-testid="spike-toggles"] input').nth(0).check();
await p.locator('[data-pool-item]').first().click();
console.log(await p.evaluate(() => {
  const x = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return [Math.round(r.left), Math.round(r.width), cs.paddingLeft, cs.borderLeftWidth]; };
  return { box: x('[data-testid="ranking-list"]'), num: x('[data-testid="ranking-list"] li > span'), card: x('[data-ranked-item]'), pool: x('[data-testid="ranking-pool"]'), poolSpacer: x('[data-testid="ranking-pool"] li > span'), poolCard: x('[data-pool-item]') };
}));
await b.close();
