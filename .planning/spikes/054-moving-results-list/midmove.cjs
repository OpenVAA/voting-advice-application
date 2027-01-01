/* Usage: node midmove.cjs. A second answer while the cards still move: they turn from where they are, without a jump. Also takes shots/midmove.png. */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file://' + __dirname + '/dist/index.html');
  await p.waitForTimeout(700);
  const max = await p.evaluate(async () => {
    const radios = [...document.querySelectorAll('section input[type=radio]')];
    const step = (ms) => new Promise((r) => setTimeout(r, ms));
    const top = () => new Map([...document.querySelectorAll('[data-card]')].slice(0, 15).map((e) => [e, e.getBoundingClientRect().top]));
    let last = top(), worst = 0, on = true;
    (function look() { const now = top(); for (const [e, y] of now) if (last.has(e) && Math.min(y, last.get(e)) < innerHeight) worst = Math.max(worst, Math.abs(y - last.get(e))); last = now; if (on) requestAnimationFrame(look); })();
    radios[0].click(); await step(180); radios[4].click(); await step(180); radios[1].click(); await step(900); on = false;
    return { worst: Math.round(worst), left: document.querySelectorAll('[data-card]').length, running: document.getAnimations().length };
  });
  console.log('largest step of a card between two frames, px:', max);
  await p.locator('section input[type=radio]').nth(4).click(); await p.waitForTimeout(170);
  await p.screenshot({ path: __dirname + '/shots/midmove.png' });
  await b.close();
})();
