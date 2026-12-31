const { chromium, results, order, check } = require('./lib.cjs');
const OUT = __dirname + '/shots/';
(async () => {
  const b = await chromium.launch();
  await Promise.all(['phone', 'desktop'].map(async (vp) => {
    const p = await results(b, vp);
    await p.screenshot({ path: OUT + vp + '-0-results.png' });
    await p.getByTestId('quick-open').click();
    await p.getByTestId('voter-results-list').evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(500);
    await p.screenshot({ path: OUT + vp + '-1-open.png' });
    const before = await order(p); const y = await p.evaluate(() => scrollY);
    await p.getByTestId('compact-choice').first().click();
    await p.waitForTimeout(180);
    await p.screenshot({ path: OUT + vp + '-2-moving.png' });
    await p.waitForTimeout(700);
    await p.screenshot({ path: OUT + vp + '-3-after.png' });
    const after = await order(p);
    check(vp + ' order changed', before.join() !== after.join(), `${after.filter((k, i) => before[i] !== k).length} of ${after.length} places`);
    check(vp + ' scroll kept', Math.abs((await p.evaluate(() => scrollY)) - y) < 2, `${y} -> ${await p.evaluate(() => scrollY)}`);
    check(vp + ' no errors', !p.errors.length, p.errors.slice(0, 3).join(' | '));
  }));
  const p = await results(b, 'phone', { extra: { spikeVariant: 'all' } });
  await p.getByTestId('quick-open').click(); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + 'phone-all.png' });
  await b.close();
})();
