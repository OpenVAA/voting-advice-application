/* Frames of a turn: node shots.cjs [look] [path] */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const [look = 'wheel', path = 'step'] = process.argv.slice(2);
  const c = await b.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  await c.addInitScript((k) => localStorage.setItem('openvaa-rotating-scores-test-bed-1-knobs', JSON.stringify(k)), { look, path });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/dist/index.html');
  await p.waitForSelector('[data-testid=entity-card]'); await p.waitForTimeout(400);
  require('fs').mkdirSync(__dirname + '/shots', { recursive: true });
  await p.screenshot({ path: `${__dirname}/shots/${look}-0.png` });
  // Hold the animations still at chosen moments
  await p.evaluate(() => document.querySelectorAll('section input[type=radio]')[0].click());
  await p.waitForTimeout(30);
  for (const [i, t] of [60, 160, 320].entries()) {
    await p.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = Math.min(t, a.effect.getComputedTiming().endTime - 1); } }, t);
    const q = await p.locator('aside').boundingBox();
    await p.screenshot({ path: `${__dirname}/shots/${look}-${path}-${i + 1}.png`, clip: { x: q.x, y: q.y, width: 900, height: 460 } });
  }
  await b.close();
})();
