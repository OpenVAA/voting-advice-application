const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message)); 
  await p.goto('http://localhost:5173/'); await p.waitForTimeout(6000);
  let last = '', same = 0, n = 0;
  for (let i = 0; i < 90; i++) {
    const u = p.url(); if (u.includes('/results')) break;
    if (u.includes('/questions/') && !u.includes('/category')) {
      const r = p.locator('main input[type=radio]:not([data-testid=question-weight-option]), main input[type=checkbox]');
      const k = await r.count();
      if (k) { await r.nth((n * 3) % k).click({ force: true }).catch(() => {}); n++; await p.waitForTimeout(900); if (p.url() !== u) continue; }
      if (n > 16) { await p.goto('http://localhost:5173/results' + new URL(p.url()).search); await p.waitForTimeout(4000); break; }
      await p.getByTestId('question-next').click().catch(() => {}); await p.waitForTimeout(700); continue;
    }
    const cons = p.locator('dialog[open] button'); 
    if (await cons.count()) await cons.last().click().catch(() => {});
    for (const sel of ['main select']) for (const s of await p.locator(sel).all()) await s.selectOption({ index: 1 }).catch(() => {});
    const cb = p.locator('main [role=combobox]'); if (u.includes('constituencies') && await cb.count()) { await cb.first().click(); await p.waitForTimeout(400); await p.locator('[role=option]').nth(1).click().catch(() => {}); await p.waitForTimeout(400); }
    const btn = p.locator('main .btn-primary, main .btn-prominent').last();
    await btn.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(1200);
    if (p.url() === last) { if (++same > 6) break; } else same = 0; last = p.url();
  }
  console.log(p.url(), n); await p.screenshot({ path: 'flow.png' }); require('fs').writeFileSync('results-url.txt', p.url()); await c.storageState({ path: 'voter.json' }); await b.close();
})();
