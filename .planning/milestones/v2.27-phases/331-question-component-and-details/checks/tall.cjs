const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [w, scheme, tag, open] = process.argv.slice(2);
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: +w, height: 2600 }, colorScheme: scheme, storageState: 'voter.json' }); const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(fs.readFileSync('results-url.txt', 'utf8')); await p.waitForTimeout(5000);
  await p.getByTestId('entity-card').first().click(); await p.waitForTimeout(1200);
  const d = p.getByRole('dialog'); await d.getByRole('tab', { name: /opinions/i }).click(); await p.waitForTimeout(800);
  if (open) { await p.getByTestId('opinion-question').nth(+open).getByTestId('opinion-question-edit').click(); await p.waitForTimeout(700); }
  const s = await d.locator('.overflow-y-auto').first(); await s.evaluate((e) => (e.scrollTop = 1e6)); await p.waitForTimeout(400);
  console.log('sideways', await s.evaluate((e) => [e.scrollWidth, e.clientWidth]));
  await p.addScriptTag({ path: '/home/user/voting-advice-application/node_modules/axe-core/axe.min.js' });
  const v = await p.evaluate(async () => (await axe.run('dialog', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((x) => [x.id, x.nodes.length, x.nodes[0].html.slice(0, 160), x.nodes[0].failureSummary.slice(0, 250)]));
  console.log('axe', JSON.stringify(v, null, 1));
  await p.screenshot({ path: `tall-${tag}.png` }); await b.close();
})();
