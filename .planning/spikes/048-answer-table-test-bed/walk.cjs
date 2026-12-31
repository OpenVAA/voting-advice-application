/* Usage: node walk.cjs <out dir>. Screenshots of the built page, with its errors. */
const { chromium } = require('playwright');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const run = async (name, view, theme, fn) => {
    const p = await b.newPage({ viewport: view, hasTouch: view.width < 800, colorScheme: theme });
    p.on('pageerror', (e) => console.log(name, 'ERROR', e.message.slice(0, 300)));
    p.on('console', (m) => m.type() === 'error' && !/fonts|ERR_/.test(m.text()) && console.log(name, 'console', m.text().slice(0, 300)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('header', { timeout: 8000 });
    await fn(p, (s = '') => p.screenshot({ path: `${out}/${name}${s}.png` }));
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) console.log(name, 'too wide by', over);
    await p.close();
  };
  const phone = { width: 390, height: 844 };
  const tab = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
  await run('results', phone, 'light', async (p, s) => {
    await s('-1');
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.waitForTimeout(300);
    await s('-2');
    await p.locator('.sheet .panel-scroll').evaluate((e) => (e.scrollTop = 900));
    await s('-3');
    await p.getByRole('button', { name: 'Options' }).click({ timeout: 1000 }).catch((e) => console.log('options covered'));
    await s('-4');
  });
  await run('opinions', phone, 'light', async (p, s) => {
    await tab(p, 'Opinions');
    await s('-1');
    await p.locator('[data-edit]').nth(1).click();
    await p.waitForTimeout(200);
    await s('-2');
  });
  await run('slide', phone, 'light', async (p, s) => {
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.waitForTimeout(300);
    await p.locator('[data-question=l0] input').nth(0).click();
    await p.locator('[data-question=l1] input').nth(4).click();
    for (const i of [1, 2, 3, 4]) { await p.waitForTimeout(60); await p.screenshot({ path: `${out}/slide-${i}.png`, clip: { x: 0, y: 56, width: 390, height: 90 } }); }
    await p.locator('.sheet .panel-scroll').evaluate((e) => (e.scrollTop = 99999));
    await p.waitForTimeout(500);
    await s('-end');
    await p.locator('[data-question=o4]').evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await p.locator('[data-question=o3]').evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await p.locator('[data-question=o3] input').nth(1).click();
    await s('-number');
    await p.locator('[data-question=o4] input').fill('30');
    await p.getByRole('button', { name: 'Done' }).click();
    await tab(p, 'Opinions');
    await p.locator('[data-opinion=o4]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await s('-numshow');
  });
  await run('compare', phone, 'light', async (p, s) => {
    await tab(p, 'Compare');
    await s('-1');
    await p.evaluate(() => scrollTo(0, 1500));
    await s('-2');
  });
  await run('desktop', { width: 1280, height: 800 }, 'light', async (p, s) => {
    await s('-1');
    await tab(p, 'Compare');
    await s('-2');
    await p.getByRole('button', { name: 'Options' }).click();
    await s('-3');
  });
  const set = (o) => (p) => p.evaluate((o) => { localStorage.setItem('openvaa-answer-test-bed-2', JSON.stringify({ knobs: o })); location.reload(); }, o).then(() => p.waitForTimeout(500));
  await run('x1', phone, 'dark', async (p, s) => {
    await set({ labels: 'bottom', others: 'folded', set: 'few', cutoff: '50', strip: 'list', count: '3', weights: 'full' })(p);
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.waitForTimeout(300);
    await s('-few');
    await set({ labels: 'bottom', others: 'folded', set: 'some', weights: 'full', dots: 'dark' })(p);
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.waitForTimeout(300);
    await s('-some');
  });
  await run('x2', phone, 'light', async (p, s) => {
    await set({ order: 'common' })(p);
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.locator('.sheet .panel-scroll').evaluate((e) => (e.scrollTop = 99999));
    await p.waitForTimeout(300);
    await s('-others');
    await set({ drag: 'on' })(p);
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await p.waitForTimeout(300);
    const g = await p.locator('.grip').boundingBox();
    await p.mouse.move(195, g.y + 10); await p.mouse.down(); await p.mouse.move(195, g.y + 200, { steps: 5 }); await p.mouse.up();
    await p.waitForTimeout(400);
    await s('-one');
  });
  await run('x3', { width: 360, height: 780 }, 'light', async (p, s) => {
    await set({ layout: 'columns', color: 'order' })(p);
    await tab(p, 'Compare');
    await p.evaluate(() => scrollTo(0, 500));
    await p.waitForTimeout(200);
    await s('-cols');
    await set({ picture: 'portrait', order: 'common', set: 'few', cutoff: '50' })(p);
    await tab(p, 'Compare');
    await p.evaluate(() => scrollTo(0, 1100));
    await p.waitForTimeout(200);
    await s('-types');
    await p.locator('[data-question=o4]').scrollIntoViewIfNeeded();
    await p.locator('[data-question=o4]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await s('-types2');
  });
  await b.close();
})();
