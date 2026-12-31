// Real clicks on a processor slowed 4x (a mid-range phone): `touch` is the browser's own Event Timing (input to next paint), `list` the time until the reordered list is painted. SPIKE_BASE picks the server.
const lib = require('./lib.cjs');
const { chromium, results } = lib;
(async () => {
  const b = await chromium.launch(); const p = await results(b, 'phone', { answers: 20, scale: 1 });
  await p.getByTestId('quick-open').click(); await p.getByTestId('voter-results-list').evaluate((e) => e.scrollIntoView());
  const n = (await p.locator('main h3').first().innerText()).replace(/\s+/g, ' ');
  await p.evaluate(() => {
    window.ev = []; window.li = []; let s = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => e.name === 'click' && ev.push(e.duration))).observe({ type: 'event', durationThreshold: 16 });
    addEventListener('pointerdown', () => (s = performance.now()), true);
    new MutationObserver(() => { if (!s) return; const t = s; s = 0; requestAnimationFrame(() => setTimeout(() => li.push(performance.now() - t))); }).observe(document.querySelector('[data-key]').parentElement, { childList: true, subtree: true, characterData: true });
  });
  const cdp = await p.context().newCDPSession(p);
  for (const rate of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await p.evaluate(() => { ev = []; li = []; });
    const boxes = await p.getByTestId('compact-choice').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    for (let i = 0; i < 11; i++) { await p.mouse.click(...boxes[i % boxes.length]); await p.waitForTimeout(rate === 1 ? 700 : 1500); }
    const [ev, li] = await p.evaluate(() => [ev, li]); const f = (a) => { a = a.sort((x, y) => x - y); return a.length ? `${a[a.length >> 1].toFixed(0)} ms (worst ${a.at(-1).toFixed(0)}, n ${a.length})` : 'none over 16 ms'; };
    console.log(`${n} slowdown ${rate}x: touch ${f(ev)}, list ${f(li)}`);
  }
  await b.close();
})();
