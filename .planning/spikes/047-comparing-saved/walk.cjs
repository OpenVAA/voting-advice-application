const { chromium, results, check, failures, VP } = require('../046-quick-edit-live-results/lib.cjs');
const fs = require('fs'); const OUT = __dirname + '/shots/';
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), process.cwd() + '/tests'] }), 'utf8');
const axe = async (p, sel) => { await p.evaluate(AXE); return p.evaluate(async (s) => (await axe.run(s, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id} x${v.nodes.length}: ${v.nodes[0].html.slice(0, 120)}`), sel); };
const save = async (p, idx) => { for (const i of idx) await p.getByTestId('save-toggle').nth(i).click(); };
(async () => {
  const b = await chromium.launch();
  const run = async (vp, idx, tab = 'candidates') => {
    const p = await results(b, vp, { tab }); const name = `${vp}-${tab}-`;
    check(name + 'card links hold no button', (await p.locator('a [data-testid=save-toggle]').count()) === 0);
    await save(p, idx); await p.getByTestId('compare-open').click(); const c = p.getByTestId('compare'); await p.waitForTimeout(400);
    await p.screenshot({ path: OUT + name + 'scale.png' });
    const first = () => c.locator('h3').allTextContents().then((x) => x.slice(0, 3)); const before = await first();
    if (tab === 'candidates') {
      await c.getByTestId('sort').selectOption('you'); await p.waitForTimeout(500); check(name + 'sort changes the order', before.join() !== (await first()).join());
      await c.getByTestId('sort').selectOption('differences'); await c.getByTestId('compact-pin').nth(5).click(); await p.waitForTimeout(500);
      check(name + 'pinned first', (await c.getByTestId('compact-pin').first().getAttribute('aria-pressed')) === 'true');
      await c.getByTestId('copy').click(); console.log(await p.evaluate(() => navigator.clipboard.readText()));
    }
    console.log(name, 'axe scale', await axe(p, '[data-testid=compare]'));
    await c.getByTestId('layout').click(); await p.waitForTimeout(300); await p.screenshot({ path: OUT + name + 'table.png' });
    console.log(name, 'axe table', await axe(p, '[data-testid=compare]'));
    check(name + 'no sideways page scroll', await c.evaluate((e) => e.scrollWidth <= e.clientWidth), await c.evaluate((e) => `${e.scrollWidth}/${e.clientWidth}`));
    check(name + 'no errors', !p.errors.length, p.errors.slice(0, 2).join());
    if (vp === 'phone' && tab === 'candidates') { await p.reload({ waitUntil: 'networkidle' }); check('list kept after reload', /3/.test(await p.getByTestId('compare-open').innerText())); }
  };
  await Promise.all([run('phone', [0, 7, 40]), run('desktop', [0, 3, 12, 45])]);
  await Promise.all([run('small', [0, 9, 20, 44]), run('phone', [0, 1, 3], 'organizations')]);
  await b.close(); console.log('failures', failures());
})().catch((e) => { console.log(e); process.exit(1); });
