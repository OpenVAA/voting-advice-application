// What the picture cannot show: that the cards really move, reduced motion, search and shown count, editing in the drawer, unanswered only, too few answers.
const { chromium, results, order, check, failures } = require('./lib.cjs');
const OUT = __dirname + '/shots/';
const moving = (p) => p.evaluate(() => [...document.querySelectorAll('[data-key]')].filter((e) => e.getAnimations().length).length);
const other = async (p, n = 0) => { const q = p.getByTestId('compact-question').nth(n).getByTestId('compact-choice'); const i = await q.evaluateAll((ls) => ls.findIndex((l) => !l.querySelector('input').checked)); await q.nth(i).click(); };
(async () => {
  const b = await chromium.launch();
  const cases = {
    async motion() {
      const p = await results(b, 'phone', { scale: 1 });
      await p.getByTestId('quick-open').click(); await p.getByTestId('voter-results-list').evaluate((e) => e.scrollIntoView()); await p.waitForTimeout(300); await other(p);
      let n = 0; for (let i = 0; i < 12; i++) { n = Math.max(n, await moving(p)); await p.waitForTimeout(25); } check('cards move', n > 0, n);
      const o = await p.evaluate(() => document.activeElement?.closest('[data-testid=compact-choice]') !== null); check('focus stays on the choice', o);
      await p.emulateMedia({ reducedMotion: 'reduce' }); await p.reload({ waitUntil: 'networkidle' }); await p.getByTestId('entity-card').first().waitFor();
      await p.getByTestId('quick-open').click(); await p.getByTestId('voter-results-list').evaluate((e) => e.scrollIntoView()); const was = await order(p); await other(p); await p.waitForTimeout(250);
      check('reduced motion: no movement, new order', (await moving(p)) === 0 && was.join() !== (await order(p)).join());
    },
    async list() {
      const p = await results(b, 'desktop', { scale: 1 });
      await p.getByTestId('entity-list-show-more').click(); await p.waitForTimeout(700);
      const n = (await order(p)).length;
      await p.getByTestId('quick-open').click(); await other(p); await p.waitForTimeout(600);
      check('shown count kept', (await order(p)).length === n, `${n} -> ${(await order(p)).length}`);
      await p.getByRole('textbox').first().fill('an'); await p.waitForTimeout(600);
      const s = (await order(p)).sort().join(); await other(p, 1); await p.waitForTimeout(600);
      check('search kept', s === (await order(p)).sort().join() && s.split(',').length < n, s.split(',').length);
    },
    async drawer() {
      const p = await results(b, 'phone', { scale: 2 });
      await p.getByTestId('entity-card').first().click(); const d = p.getByRole('dialog').first(); await d.waitFor(); await p.waitForTimeout(500);
      const tab = d.getByRole('tab', { name: /opinion/i }); if (await tab.count()) await tab.click();
      const btn = d.getByTestId('opinion-edit'); const n = await btn.count(); check('edit button on every question', n > 20, n);
      await btn.nth(1).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + 'drawer-0.png' });
      const texts = await btn.allTextContents(); check('unanswered can be answered', texts.some((t) => t.includes('Answer this')), texts.filter((t) => t.includes('Answer this')).length);
      const score = () => d.innerText().then((t) => (t.match(/(\d+)\s?%/) || [])[1]);
      const s0 = await score(); await btn.nth(1).click();
      const c = d.getByTestId('compact-question'); await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      const top = () => c.evaluate((e) => e.getBoundingClientRect().top); const y = await top(); await c.evaluate((e) => (e.mark = 1));
      const url = p.url(); await c.getByTestId('compact-choice').first().click(); await p.waitForTimeout(700);
      check('drawer stays, no remount', p.url() === url && (await c.evaluate((e) => e.mark === 1)));
      check('drawer scroll kept', Math.abs((await top()) - y) < 2, `${y} -> ${await top()}`);
      check('score in the drawer follows', s0 !== (await score()), `${s0} -> ${await score()}`);
      await p.screenshot({ path: OUT + 'drawer-1.png' }); check('drawer no errors', !p.errors.length, p.errors.slice(0, 2).join());
    },
    async unanswered() {
      const p = await results(b, 'phone', { scale: 1 });
      await p.getByTestId('quick-open').click(); await p.getByTestId('quick-unanswered').click();
      const t = () => p.getByTestId('compact-question').innerText().then((x) => x.split('\n')[0]); const a = await t();
      const ch = p.getByTestId('compact-choice'); if (await ch.count()) await ch.first().click(); await p.waitForTimeout(300);
      check('answered question stays in view', a === (await t()));
      for (let i = 0; i < 18; i++) if (await p.getByTestId('quick-next').isEnabled()) { await p.getByTestId('quick-next').click(); const h = await p.getByTestId('quick-edit').evaluate((e) => e.offsetHeight / innerHeight); if (h > 0.6) console.log('NOTE tall panel', i, h.toFixed(2)); }
    },
    async few() {
      const p = await results(b, 'phone', { answers: 5, scale: 1 });
      const s = () => p.getByTestId('entity-card').first().innerText().then((t) => /%/.test(t));
      const had = await s(); await p.getByTestId('quick-open').click(); await p.getByTestId('compact-clear').click(); await p.waitForTimeout(700);
      check('below the minimum: scores go, panel and list stay', had && !(await s()) && (await p.getByTestId('quick-edit').isVisible()), `${had} -> ${await s()} ${p.url().split('?')[0].slice(-30)}`);
      if (await p.getByTestId('compact-choice').count()) { await p.getByTestId('compact-choice').first().click(); await p.waitForTimeout(700); check('scores come back', await s()); }
      check('few no errors', !p.errors.length, p.errors.slice(0, 2).join());
    }
  };
  const pick = process.argv.slice(2); const names = pick.length ? pick : Object.keys(cases);
  for (let i = 0; i < names.length; i += 2) await Promise.all(names.slice(i, i + 2).map((n) => cases[n]().catch((e) => check(n + ' ran', false, e.message.slice(0, 300)))));
  await b.close(); console.log('failures', failures());
})();
