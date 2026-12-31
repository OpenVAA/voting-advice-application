const { chromium } = require('playwright'); const fs = require('fs');
const ok = (n, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', n, x);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: 'voter.json' }); const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && !/posthog|Failed to load/.test(m.text()) && console.log('CON', m.text().slice(0, 300)));
  const url = fs.readFileSync('results-url.txt', 'utf8');
  await p.goto(url); await p.waitForTimeout(5000);
  await p.getByTestId('entity-card').first().click(); await p.waitForTimeout(1000);
  const d = p.locator('dialog[open]'); await d.getByRole('tab', { name: /opinions/i }).click(); await p.waitForTimeout(600);
  const qs = p.getByTestId('opinion-question'); const Q = (t) => qs.filter({ hasText: t });
  const score = () => d.getByTestId('entity-details').locator('header').first().innerText();
  const s0 = await score();
  const t = Q('Tepidus depulso');
  await t.getByTestId('opinion-question-edit').click(); await p.waitForTimeout(500);
  ok('weights in open question', await t.getByTestId('question-weight-option').count() === 3);
  await t.locator('[data-answer] input').nth(2).check({ force: true }); await p.waitForTimeout(400);
  await t.getByTestId('question-weight-option').nth(2).check({ force: true }); await p.waitForTimeout(400);
  ok('score follows', (await score()) !== s0, s0.replace(/\n/g, ' ').match(/\d+%/) + ' -> ' + (await score()).match(/\d+%/));
  await p.screenshot({ path: 'b1.png' });
  const scroll = () => p.evaluate(() => document.querySelector('dialog .overflow-y-auto').scrollTop); 
  const before = await scroll(); await t.getByTestId('opinion-question-info').click(); await p.waitForTimeout(900);
  ok('info over', (await p.locator('dialog .overflow-y-auto').count()) === 2); await p.screenshot({ path: 'b2.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  ok('info closed, same place, focus back', (await p.locator('dialog .overflow-y-auto').count()) === 1 && (await scroll()) === before && await t.getByTestId('opinion-question-info').evaluate((e) => e === document.activeElement), `${before} ${await scroll()}`);
  await t.getByTestId('opinion-question-done').click(); await p.waitForTimeout(400);
  ok('weight shown after', await t.getByTestId('opinion-question-weight').count() === 1); ok('focus on edit', await t.getByTestId('opinion-question-edit').evaluate((e) => e === document.activeElement));
  await p.screenshot({ path: 'b3.png' });
  // pin
  const a = Q('Animus deputo'); await a.scrollIntoViewIfNeeded(); const n = Q('Communis suspendo'); const yn = (await n.locator('> div').first().boundingBox()).y;
  await a.getByTestId('opinion-question-pin').click(); await p.waitForTimeout(700); const yn2 = (await n.locator('> div').first().boundingBox()).y;
  ok('pinned is first', (await qs.first().innerText()).includes('Animus')); ok('next stays', Math.abs(yn - yn2) < 3, `${yn} ${yn2}`);
  ok('focus on pin', await p.evaluate(() => document.activeElement?.getAttribute('data-testid')) === 'opinion-question-pin');
  await p.evaluate(() => (document.querySelector('dialog .overflow-y-auto').scrollTop = 0)); await p.waitForTimeout(300); await p.screenshot({ path: 'b4.png' });
  await d.getByTestId('opinion-question-category').first().click(); await p.waitForTimeout(500); await p.screenshot({ path: 'b5.png' });
  await d.getByTestId('opinion-question-category').first().click(); await p.waitForTimeout(500);
  // reload keeps
  await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(4000); await d.getByRole('tab', { name: /opinions/i }).click(); await p.waitForTimeout(500);
  ok('kept after reload', (await qs.first().innerText()).includes('Animus') && await Q('Tepidus depulso').getByTestId('opinion-question-weight').count() === 1);
  // below the minimum
  for (let i = 0; i < 30; i++) {
    const answered = qs.filter({ has: p.locator('[data-answer] input:checked') }); if (!(await answered.count())) break;
    const id = await answered.first().getAttribute('data-question'); const q = p.locator(`[data-question="${id}"]`);
    await q.getByTestId('opinion-question-edit').click(); await p.waitForTimeout(400); await q.getByTestId('opinion-question-delete').click(); await p.waitForTimeout(250);
  }
  ok('drawer open without a score', await d.isVisible() && !/%/.test(await score()), (await score()).replace(/\n/g, ' ')); await p.screenshot({ path: 'b6.png' });
  await c.close();
  // the details over a question page
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: 'voter.json' }); const p2 = await c2.newPage(); p2.on('pageerror', (e) => console.log('ERR2', e.message));
  for (const [id, title, pick] of [['b7b4a3a9-53b5-4469-9bd3-abdf74000682', 'Succedo demitto', [0, 1]], ['5c4ca76b-02a2-4994-a954-99c444cec372', 'Tepidus depulso', [2]]]) {
    await p2.goto(`http://localhost:5173/questions/${id}${new URL(url).search}`); await p2.waitForTimeout(4000);
    const chip = p2.getByTestId('voter-questions-preview-chip'); if (!(await chip.count())) console.log(await p2.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((x) => x.dataset.testid).join(' ')));
    await chip.first().click(); await p2.waitForTimeout(900);
    const d2 = p2.locator('dialog[open]'); await d2.getByRole('tab', { name: /opinions/i }).click(); await p2.waitForTimeout(500);
    const q = p2.getByTestId('opinion-question').filter({ hasText: title }); const h0 = (await d2.locator('header').first().innerText()).match(/\d+%/);
    await q.getByTestId('opinion-question-edit').click(); await p2.waitForTimeout(400); for (const i of pick) { await q.locator('[data-answer] input').nth(i).check({ force: true }); await p2.waitForTimeout(200); }
    console.log('   score', h0, (await d2.locator('header').first().innerText()).match(/\d+%/));
    await d2.getByRole('button', { name: /close/i }).last().click(); await p2.waitForTimeout(700);
    const checked = await p2.locator('main [data-testid=opinion-question-input] input').evaluateAll((x) => x.map((e, i) => (e.checked ? i : -1)).filter((i) => i >= 0));
    ok('page follows ' + title, pick.every((i) => checked.includes(i)), checked.join());
  }
  await b.close();
})();
