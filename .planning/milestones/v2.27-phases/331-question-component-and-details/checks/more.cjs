const { chromium } = require('playwright'); const fs = require('fs'); const off = process.argv[2] === 'off';
const ok = (n, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', n, x);
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 390, height: 844 }, storageState: 'voter.json' }); const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(fs.readFileSync('results-url.txt', 'utf8')); await p.waitForTimeout(6000);
  await p.getByTestId('entity-card').first().click(); await p.waitForTimeout(1000);
  const d = p.locator('dialog[open]'); await d.getByRole('tab', { name: /opinions/i }).click(); await p.waitForTimeout(600);
  const qs = p.getByTestId('opinion-question'); ok('questions', await qs.count() > 5, await qs.count());
  if (off) { ok('no edit', (await p.getByTestId('opinion-question-edit').count()) === 0); ok('no pin', (await p.getByTestId('opinion-question-pin').count()) === 0); await b.close(); return; }
  const score = async () => (await d.getByTestId('entity-details').locator('header').first().innerText()).match(/\d+%/)?.[0];
  const info = await qs.evaluateAll((x) => x.map((e) => ({ id: e.dataset.question, checked: e.querySelectorAll('[data-answer] input:checked').length, radios: e.querySelectorAll('[data-answer] input').length, rank: !!e.querySelector('ol,[data-testid*=rank]'), t: e.innerText.slice(0, 40).replace(/\n/g, ' ') })));
  
  // unanswered, by keyboard only
  const un = info.find((i) => i.radios && !i.checked); 
  if (un) { const q = p.locator(`[data-question="${un.id}"]`); const s = await score(); const e = q.getByTestId('opinion-question-edit'); await e.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    for (let i = 0; i < 8 && !(await q.locator('[data-answer] input:focus').count()); i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(400);
    ok('unanswered answered by keyboard', (await q.locator('[data-answer] input:checked').count()) === 1, `${s} -> ${await score()}`);
    for (let i = 0; i < 12 && !(await p.evaluate(() => document.activeElement?.dataset.testid === 'opinion-question-done')); i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok('done by keyboard', (await q.getByTestId('opinion-question-done').count()) === 0); } else console.log('no unanswered question');
  const rk = info.find((i) => i.rank);
  if (rk) { const q = p.locator(`[data-question="${rk.id}"]`); const s = await score(); await q.getByTestId('opinion-question-edit').click(); await p.waitForTimeout(600); await p.screenshot({ path: 'rank1.png' });
    console.log(await q.locator('button').evaluateAll((x) => x.map((e) => (e.getAttribute('aria-label') || e.innerText).trim()).join(' | ')));
    const down = q.getByRole('button', { name: /as number 1/i }); const n = await down.count(); if (n) { await down.first().click(); await p.waitForTimeout(500); } await p.screenshot({ path: 'rank2.png' }); console.log('rank score', s, await score()); } else console.log('no ranking');
  await b.close();
})();
