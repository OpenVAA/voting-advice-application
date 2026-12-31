/* Usage: node checks.cjs [shots-dir]. Drives the built page at five widths: room, opening, switching, closing, focus, live order, precedence, reduced motion, axe. */
const { chromium } = require('playwright');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../..', __dirname + '/../../../tests'] }), 'utf8');
const shots = process.argv[2];
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, x));
(async () => {
  const b = await chromium.launch();
  const open = async (width, options = {}, knobs = {}) => {
    const c = await b.newContext({ viewport: { width, height: 850 }, colorScheme: 'light', ...options });
    await c.addInitScript((k) => localStorage.setItem('openvaa-two-column-test-bed-1-knobs', JSON.stringify(k)), knobs);
    const p = await c.newPage();
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('main h1');
    return p;
  };
  const go = (p, name) => p.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name }).click();
  const card = (p, i) => p.locator('main li').nth(i).getByTestId('entity-card-action');
  const drawer = (p) => p.locator('[data-testid=second-column][open]');
  const isOpen = async (p) => (await drawer(p).count()) > 0;
  const side = (p) => drawer(p).getAttribute('data-side');
  const box = (l) => l.boundingBox();
  const order = (p) => p.locator('main li').evaluateAll((es) => es.map((e) => e.dataset.id).join());
  const isModal = (p) => p.evaluate(() => !!document.querySelector('dialog:modal'));
  const focused = (p) => p.evaluate(() => document.activeElement.closest('li')?.dataset.id ?? (document.activeElement.matches('[data-testid=second-column]') ? 'column' : document.activeElement.outerHTML.slice(0, 90)));
  /** What each painted frame shows for half a second after an action. */
  const frames = async (p, act) => {
    await p.evaluate(() => {
      window.seen = [];
      const item = document.querySelectorAll('main li')[1];
      const left = (s) => document.querySelector(`dialog[data-side=${s}][open]`)?.getBoundingClientRect().left;
      const end = performance.now() + 900;
      (function look() {
        const r = item.getBoundingClientRect();
        window.seen.push({ x: r.left, y: r.top, over: document.documentElement.scrollWidth - innerWidth, start: left('start'), end: left('end') });
        if (performance.now() < end) requestAnimationFrame(look);
      })();
    });
    await act();
    await p.waitForTimeout(950);
    return p.evaluate(() => window.seen);
  };
  const settle = (p) => p.waitForTimeout(550);
  const check = async (p, n) => {
    await settle(p);
    if (shots) await p.screenshot({ path: `${shots}/${n.replaceAll(' ', '-')}.png` });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.addScriptTag({ content: axe });
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
    ok(`${n}: fits, axe`, over <= 0 && !r.violations.length, over + r.violations.map((v) => `\n   ${v.id} x${v.nodes.length} ${v.nodes[0].html.slice(0, 200)} ${v.nodes[0].failureSummary.slice(0, 200)}`).join(''));
  };

  for (const width of process.env.WIDTHS?.split(',').map(Number) ?? [390, 768, 900, 1024, 1280, 1600]) {
    const two = width >= 900;
    const p = await open(width);
    await check(p, `${width} results`);
    const x0 = (await box(p.locator('main'))).x;
    const y0 = (await box(card(p, 1))).y;
    await card(p, 1).click();
    await settle(p);
    ok(`${width} opens ${two ? 'beside' : 'over'} the list`, (await isModal(p)) !== two);
    if (two) {
      const [m, d] = [await box(p.locator('main')), await box(drawer(p))];
      ok(`${width} the list moves left, the column is at its right`, m.x < x0 && d.x >= m.x + m.width, `${x0} > ${m.x}, ${m.width} + ${d.width}`);
      ok(`${width} the pressed card stays where it was`, Math.abs((await box(card(p, 1))).y - y0) < 2, `${y0} > ${(await box(card(p, 1))).y}`);
    }
    await check(p, `${width} candidate`);
    await p.getByRole('tab', { name: /opinions/i }).click();
    await check(p, `${width} opinions`);
    const before = await order(p);
    for (const [q, i] of [['l0', 0], ['l3', 0]]) {
      await drawer(p).locator(`[data-question=${q}]`).getByRole('button', { name: /edit/i }).first().click().catch(() => {});
      await drawer(p).locator(`[data-question=${q}] input`).nth(i).click({ force: true });
    }
    await settle(p);
    ok(`${width} an answer in the drawer re-sorts the list`, (await order(p)) !== before);
    if (two) {
      const list = await p.locator('main ul').elementHandle();
      await card(p, 3).scrollIntoViewIfNeeded();
      const id = await p.locator('main li').nth(3).getAttribute('data-id');
      await card(p, 3).click();
      await settle(p);
      ok(`${width} another card replaces it, on the same tab, and is marked`, (await p.locator('main li[aria-current=true]').getAttribute('data-id')) === id && (await p.getByRole('tab', { name: /opinions/i }).getAttribute('aria-selected')) === 'true');
      ok(`${width} the list is not drawn anew`, await list.evaluate((e) => e.isConnected));
      ok(`${width} the focus is in the column`, (await focused(p)) === 'column', await focused(p));
      await p.keyboard.press('Escape');
      await settle(p);
      ok(`${width} Escape closes, the focus is back on the card`, !(await isOpen(p)) && (await focused(p)) === id, await focused(p));
      ok(`${width} the list is in the centre again`, Math.abs((await box(p.locator('main'))).x - x0) < 2);
    } else {
      await p.keyboard.press('Escape');
      await settle(p);
      ok(`${width} Escape closes`, !(await isOpen(p)));
    }
    await p.getByRole('button', { name: 'Edit your answers' }).click();
    await check(p, `${width} answers`);
    ok(`${width} quick results ${two ? 'are left out' : 'are shown'}`, ((await p.getByTestId('answer-editor-top-matches').count()) === 0) === two);
    if (two) {
      const [m, d] = [await box(p.locator('main')), await box(drawer(p))];
      ok(`${width} the answers are at the left, the list at their right`, (await side(p)) === 'start' && m.x >= d.x + d.width, `${d.x} + ${d.width}, ${m.x} + ${m.width}`);
      ok(`${width} Tab goes the way the eye does`, await p.evaluate(() => { const at = (s) => document.querySelector(s); return !!(at('header').compareDocumentPosition(at('dialog[open]')) & 4) && !!(at('dialog[open]').compareDocumentPosition(at('main')) & 4); }));
      const y = (await box(card(p, 1))).y;
      const seen = await frames(p, () => card(p, 1).click());
      ok(`${width} a candidate takes over from the answers, at the right`, (await drawer(p).count()) === 1 && (await side(p)) === 'end' && (await box(p.locator('main'))).x < m.x && (await focused(p)) === 'column');
      ok(`${width} the list crosses over in steps, at the same height, with no scroll bar`, new Set(seen.map((f) => Math.round(f.x))).size > 4 && seen.every((f) => f.over <= 0 && Math.abs(f.y - y) < 2), `${seen.length} frames, y ${y} ${[...new Set(seen.map((f) => Math.round(f.y)))]}, over ${Math.max(...seen.map((f) => f.over))}`);
      ok(`${width} both columns pass their own edges`, seen.some((f) => f.start < 0) && seen.some((f) => f.end > width - 300), `${Math.min(...seen.map((f) => f.start ?? 0))} ${Math.max(...seen.map((f) => f.end ?? 0))}`);
      await check(p, `${width} from answers to candidate`);
      await p.getByRole('button', { name: 'Edit your answers' }).click();
      await settle(p);
      ok(`${width} and back`, (await drawer(p).count()) === 1 && (await side(p)) === 'start');
    }
    await p.keyboard.press('Escape');
    await settle(p);
    if (two) ok(`${width} Escape closes the answers, the focus is back on their button`, !(await isOpen(p)) && (await p.evaluate(() => document.activeElement.textContent)) === 'Edit your answers');

    await go(p, 'Question');
    ok(`${width} the best matches are in the page`, (await p.locator('main').getByTestId('voter-questions-preview').count()) === 1 && !(await isOpen(p)));
    await check(p, `${width} question`);
    await p.getByTestId('voter-questions-popup-info-button').click();
    await check(p, `${width} question info`);
    ok(`${width} its popup is ${two ? 'at the right' : 'a drawer'}`, (await isModal(p)) !== two && (!two || (await side(p)) === 'end'));
    await p.keyboard.press('Escape');
    await settle(p);
    await go(p, 'Compare');
    await p.locator('main li button').nth(1).click();
    await check(p, `${width} compare`);
    ok(`${width} the comparison asks for more room`, (await isModal(p)) === width < 1224);
    await p.context().close();
  }

  // The window changes under an open drawer: what is in it stays.
  let p = await open(1280);
  await card(p, 0).click();
  await p.getByRole('tab', { name: /opinions/i }).click();
  await p.setViewportSize({ width: 800, height: 850 });
  await settle(p);
  ok('narrowed: a modal drawer on the same tab', (await isModal(p)) && (await p.getByRole('tab', { name: /opinions/i }).getAttribute('aria-selected')) === 'true');
  await p.setViewportSize({ width: 1280, height: 850 });
  await settle(p);
  ok('widened: the column on the same tab', !(await isModal(p)) && (await p.getByRole('tab', { name: /opinions/i }).getAttribute('aria-selected')) === 'true');
  await p.context().close();

  // By keyboard alone.
  p = await open(1280);
  await card(p, 2).focus();
  await p.keyboard.press('Enter');
  await settle(p);
  ok('keyboard: Enter opens and moves the focus', (await focused(p)) === 'column');
  await p.keyboard.press('Tab');
  ok('keyboard: Tab goes to the close button first', await p.evaluate(() => /Close/.test(document.activeElement.textContent)));
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.press('Shift+Tab');
  ok('keyboard: the page is still in reach', await p.evaluate(() => !!document.activeElement.closest('main')), await focused(p));
  await p.keyboard.press('Escape');
  await settle(p);
  ok('keyboard: Escape closes from the list too', !(await isOpen(p)));
  await p.context().close();

  // A modal above the column takes Escape first.
  p = await open(1280);
  await card(p, 0).click();
  await p.getByRole('button', { name: 'Clear answers' }).click();
  await settle(p);
  await p.keyboard.press('Escape');
  await settle(p);
  ok('Escape closes a modal popup before the column', !(await isModal(p)) && (await isOpen(p)));
  await p.context().close();

  // The list narrows below the width of equal columns, without a step.
  let last = 0;
  for (const width of [900, 920, 960, 1000, 1024]) {
    p = await open(width);
    for (const [name, act] of [['candidate', () => card(p, 1).click()], ['answers', () => p.getByRole('button', { name: 'Edit your answers' }).click()]]) {
      await act();
      await settle(p);
      const [m, d] = [await box(p.locator('main')), await box(drawer(p))];
      const broken = await p.locator('main li').evaluateAll((es) => es.filter((e) => e.scrollWidth > e.clientWidth || [...e.querySelectorAll('h3')].some((h) => h.scrollWidth > h.clientWidth || h.offsetHeight > 30)).map((e) => e.querySelector('h3').textContent));
      ok(`${width} ${name}: list ${m.width}, column ${d.width}, the names are whole`, !broken.length && m.width >= 352 && m.width >= last && m.width <= d.width + 1, broken.join());
      if (name === 'answers') last = m.width;
      if (shots) await p.screenshot({ path: `${shots}/narrow-${width}-${name}.png` });
    }
    await p.context().close();
  }

  // Far down the list, with each way of scrolling and with slimmer cards.
  for (const knobs of [{}, { cards: 'slim' }, { cards: 'names' }, { scroll: 'areas' }, { scroll: 'one' }]) {
    p = await open(1280, {}, knobs);
    await card(p, 14).scrollIntoViewIfNeeded();
    const y = (await box(card(p, 14))).y;
    await card(p, 14).click();
    await settle(p);
    const y1 = (await box(card(p, 14))).y;
    await p.keyboard.press('Escape');
    await settle(p);
    ok(`far down ${JSON.stringify(knobs)}: the focus is back`, (await p.evaluate(() => document.activeElement.dataset.testid)) === 'entity-card-action');
    ok(`far down ${JSON.stringify(knobs)}: the card stays put when opened and closed`, Math.abs(y1 - y) < 2 && Math.abs((await box(card(p, 14))).y - y) < 2, `${y} > ${y1} > ${(await box(card(p, 14))).y}`);
    await p.context().close();
  }
  for (const resort of ['hold', 'stay']) {
    p = await open(1280, {}, { resort });
    await card(p, 14).click();
    await settle(p);
    await p.getByRole('tab', { name: /opinions/i }).click();
    const open14 = p.locator('main li[aria-current=true]');
    const y = (await box(open14)).y, scroll = await p.evaluate(() => scrollY), was = await order(p);
    for (const q of ['l2', 'l4', 'l7']) {
      await drawer(p).locator(`[data-question=${q}]`).getByRole('button', { name: /answer/i }).first().evaluate((e) => e.click());
      await drawer(p).locator(`[data-question=${q}] input`).nth(4).evaluate((e) => e.click());
    }
    await settle(p);
    const moved = Math.abs((await box(open14)).y - y), scrolled = Math.abs((await p.evaluate(() => scrollY)) - scroll);
    ok(`order changes, ${resort}`, (await order(p)) !== was && (resort === 'hold' ? moved < 2 : scrolled < 2), `card ${moved}, page ${scrolled}`);
    await p.context().close();
  }

  // Reduced motion: nothing moves gradually.
  for (const reducedMotion of ['no-preference', 'reduce']) {
  p = await open(1280, { reducedMotion });
  await card(p, 1).click();
  const moving = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(document.getAnimations().filter((a) => a.effect.getTiming().duration > 1 && (a.effect.target.closest('dialog.host, li') || a.effect.target.matches('main'))).length))));
  ok(`motion ${reducedMotion}`, (moving === 0) === (reducedMotion === 'reduce'), moving);
  await p.context().close();
  }

  // Every option once.
  for (const width of [390, 1440]) {
    p = await open(width);
    for (const view of ['Results', 'Question', 'Compare']) {
      await go(p, view);
      await p.getByRole('button', { name: 'Options' }).click();
      const n = await p.locator('aside[aria-label=Options] label').count();
      let wide = 0;
      for (let i = 0; i < n; i++) {
        await p.locator('aside[aria-label=Options] label').nth(i).click();
        if (view === 'Results' && width > 1000 && !(await isOpen(p))) await card(p, 1).evaluate((e) => e.click());
        await p.waitForTimeout(60);
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) wide++;
        if (await isModal(p)) await p.keyboard.press('Escape');
      }
      ok(`${width} ${view}: ${n} options fit`, wide === 0, wide);
      await p.getByRole('button', { name: 'Start over' }).click();
      await p.getByRole('button', { name: 'Close options' }).click();
    }
    await p.context().close();
  }
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})();
