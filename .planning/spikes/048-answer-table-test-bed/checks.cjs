/* Usage: node checks.cjs [phone|folding|mixed|desktop]. Drives the built page: every option, every question type, live results, axe. */
const { chromium } = require('playwright');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../..', __dirname + '/../../../tests'] }), 'utf8');
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, x));
(async () => {
  const b = await chromium.launch();
  const page = async (o) => {
    const p = await b.newPage(o);
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 200)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('main h1');
    return p;
  };
  const scan = async (p, n) => {
    await p.addScriptTag({ content: axe });
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
    ok('axe ' + n, !r.violations.length, r.violations.map((v) => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].html.slice(0, 160)).join('\n   '));
  };
  const fits = async (p, n) => { const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) ok('fits ' + n, false, w); };
  const nav = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click();
  const setKnobs = async (p, knobs) => {
    await p.evaluate((k) => { const n = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[n]); Object.assign(s.knobs, k); localStorage[n] = JSON.stringify(s); }, knobs);
    await p.reload(); await p.waitForSelector('main h1');
  };
  const top = (p) => p.locator('[data-strip]').innerText();

  const part = process.argv[2];
  let p;
  if (!part || part === 'phone') {
  p = await page({ viewport: { width: 360, height: 780 }, hasTouch: true });
  await setKnobs(p, { tools: 'beside', text: 'start', terms: 'off' });
  await scan(p, 'results');
  await p.getByRole('button', { name: 'Edit your answers' }).click();
  await scan(p, 'table');
  const count = () => p.locator('.sheet h2 small').innerText();
  const before = await top(p);
  await p.locator('[data-question=l0] input').nth(0).click();
  await p.locator('[data-question=l3] input').nth(0).click();
  await p.waitForTimeout(700);
  ok('results follow the answers', (await top(p)) !== before);
  const c0 = await count();
  await p.locator('[data-question=o2] input').nth(1).click();
  await p.locator('[data-question=o3] input').nth(0).click();
  await p.locator('[data-question=o3] input').nth(2).click();
  await p.waitForTimeout(300);
  ok('single and multiple choice are counted', (await count()) !== c0, c0 + ' > ' + (await count()));
  const w0 = await top(p);
  await p.locator('[data-question=l0]').getByRole('button', { name: /Importance/ }).click();
  await p.locator('[data-question=l5]').getByRole('button', { name: /Importance/ }).click();
  await p.waitForTimeout(500);
  ok('importance changes results', (await top(p)) !== w0);
  await p.locator('[data-question=l0]').getByRole('button', { name: /Remove/ }).click();
  await p.waitForTimeout(200);
  ok('answer removed', (await p.locator('[data-question=l0] input:checked').count()) === 0);
  await p.getByRole('button', { name: 'Unanswered' }).click();
  ok('unanswered filter', (await p.locator('[data-question]').count()) < 24, await p.locator('[data-question]').count());
  await p.reload(); await p.waitForSelector('main h1');
  await p.getByRole('button', { name: 'Edit your answers' }).click();
  ok('kept after reload', (await p.locator('[data-question=l3] input').nth(0).isChecked()));
  await p.getByRole('button', { name: 'Done' }).click();

  // Every option once in each view it belongs to, on a narrow phone.
  for (const v of ['Results', 'Opinions', 'Compare']) {
    await nav(p, v);
    await p.getByRole('button', { name: 'Options' }).click();
    const n = await p.locator('aside input').count();
    for (let i = 0; i < n; i++) {
      await p.locator('aside label').nth(i).click();
      if (v === 'Results') { await p.locator('.opener').evaluate((e) => e.click()); await p.waitForTimeout(40); await fits(p, v + i); await p.locator('.done').evaluate((e) => e.click()); }
      else { await p.waitForTimeout(40); await fits(p, v + i); }
    }
    ok('options tried in ' + v, n > 5, n);
    if (v === 'Results') await scan(p, 'options');
    await p.getByRole('button', { name: 'Start over' }).click();
    await p.locator('aside .top button').click();
  }
  await setKnobs(p, { tools: 'beside', text: 'start', terms: 'off' });
  await nav(p, 'Opinions');
  await scan(p, 'opinions');
  await p.locator('[data-question=l0] [data-edit]').click();
  await scan(p, 'opinions editing');
  ok('importance is one row of joined segments', (await p.locator('[data-question=l0] [data-testid=question-weight-option]').evaluateAll((es) => es.map((e) => e.parentElement.getBoundingClientRect()).every((r, i, all) => Math.round(r.height) === 32 && (!i || Math.abs(all[i - 1].right - r.left) <= 1.5)))));
  const heights = await p.evaluate(async () => {
    const row = document.querySelector('[data-question=l0]');
    const seen = [row.offsetHeight];
    [...row.querySelectorAll('button')].find((b) => /Done/.test(b.textContent)).click();
    for (const end = performance.now() + 450; performance.now() < end; await new Promise(requestAnimationFrame)) seen.push(row.offsetHeight);
    return [...new Set(seen)];
  });
  ok('the height changes smoothly', heights.length > 5 && heights.at(-1) < heights[0], heights.length);
  await p.locator('[data-question=l0] [data-edit]').click();
  await p.locator('[data-question=l0] input').nth(0).click();
  await p.waitForTimeout(600);
  const editors = () => p.locator('[data-question]').filter({ has: p.getByRole('button', { name: 'Done' }) }).count();
  ok('stays open after choosing', (await editors()) === 1);
  const y = () => p.locator('[data-question=l8]').evaluate((e) => Math.round(e.getBoundingClientRect().top));
  await p.locator('[data-question=l7] [data-edit]').click();
  await p.locator('[data-question=l8]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  await p.locator('[data-question=l8] [data-edit]').scrollIntoViewIfNeeded();
  const y0 = await y();
  await p.locator('[data-question=l8] [data-edit]').click();
  await p.waitForTimeout(100);
  ok('another question closes the first', (await editors()) === 1 && (await p.locator('[data-question=l7] [data-edit]').count()) === 1);
  ok('and stays in place', Math.abs((await y()) - y0) < 3, y0 + ' > ' + (await y()));
  await p.getByRole('button', { name: 'Done' }).click();
  ok('Done closes and returns the focus', (await editors()) === 0 && (await p.evaluate(() => document.activeElement.matches('[data-question=l8] [data-edit]'))));
  await p.locator('[data-question=o5] [data-edit]').click();
  // Each press ranks the first option left, until none is.
  for (let i = 0; i < 4; i++) {
    await p.locator('[data-question=o5]').getByRole('button', { name: /tram|concert|swimming|skate/i }).last().click();
    await p.waitForTimeout(150);
  }
  await p.locator('[data-question=o4] [data-edit]').click();
  await p.locator('[data-question=o4] input').first().fill('30');
  await p.waitForTimeout(200);
  console.log('ranking stored:', await p.evaluate(() => JSON.stringify(JSON.parse(localStorage['openvaa-answer-test-bed-2']).answers.o5) + localStorage['openvaa-answer-test-bed-2'].match(/"o4":[^}]*/)));
  await nav(p, 'Compare');
  await scan(p, 'compare');
  await p.locator('[data-question]').nth(6).getByRole('button', { name: /Keep first/ }).click();
  ok('pinned first', (await p.locator('[data-question]').first().getByRole('button', { name: /Keep first/ }).getAttribute('aria-pressed')) === 'true');
  const rankings = p.locator('[data-question=o5] [data-ranking-columns]');
  ok('ranking has a column for each candidate', (await rankings.locator('thead th').count()) === 5 && (await rankings.locator('tbody tr').count()) === 4);
  await p.getByRole('button', { name: '+ Add' }).click();
  for (let i = 0; i < 5; i++) await p.locator('.choose button').nth(i).click();
  await fits(p, 'compare with 8');
  await scan(p, 'compare with 8');

  // One column each: labels, lines, matches, sideways scrolling and the info questions.
  const layout = async (name) => { await p.getByRole('button', { name: 'Options' }).click(); await p.locator('aside').getByText(name, { exact: true }).click(); await p.locator('aside .top button').click(); };
  ok('mixed by default, with the pictures at each question', (await p.locator('[data-sideways]').count()) === 0 && (await p.locator('[data-question=o5] thead .marker').count()) === 8);
  await layout('One column each');
  ok('the columns are kept', (await p.locator('[data-sideways]').count()) === 1);
  await layout('Mixed');
  ok('the other layout is kept', (await p.locator('[data-sideways]').count()) === 0);
  await scan(p, 'on the choices with 8');
  const buttons = () => p.locator('[data-question]').first().getByRole('button', { name: /^(Delete|Done)/ }).count();
  const closed = await buttons();
  await p.locator('[data-question]').first().locator('[data-edit]').click();
  ok('Compare: a tap on the answer opens it, with Delete and Done', closed === 0 && (await buttons()) === 2);
  await p.reload(); await p.waitForSelector('main h1');
  await nav(p, 'Compare');
  ok('a chosen layout is remembered', (await p.locator('[data-sideways]').count()) === 0);
  await layout('One column each');
  await p.evaluate(() => {
    const k = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[k]);
    Object.assign(s.answers, { l0: { value: '4' }, o5: { value: ['1', '2', '3', '4'] } });
    localStorage[k] = JSON.stringify(s);
  });
  await p.reload(); await p.waitForSelector('main h1');
  await nav(p, 'Compare');
  const q0 = p.locator('[data-question=l0]');
  ok('no labels before a tap', (await q0.locator('.cell .said-here > .sr-only').count()) > 1);
  const tools = () => q0.locator('[data-testid=question-weight-option], .actions > *').count();
  ok('no delete or importance before a tap', (await tools()) === 0);
  await q0.locator('[data-edit]').click();
  ok('both after it', (await tools()) >= 5);
  ok('labels after a tap', (await q0.locator('.cell .said-here > .sr-only').count()) === 0 && (await q0.locator('.no-names').count()) === 0 && (await q0.locator('.under [data-testid=opinion-question-input] fieldset, .under fieldset[data-testid=opinion-question-input]').count()) === 1);
  const minis = await p.locator('[data-mini]').evaluateAll((es) => es.map((e) => [e.dataset.mini, !!e.querySelector('.line')]));
  ok('a line exactly where the answers differ', minis.every(([k, l]) => l === (k === 'apart')) && minis.some(([k]) => k === 'same') && minis.some(([k]) => k === 'apart'), minis.length);
  const wide = p.locator('[data-sideways]');
  const left = (s) => p.locator(s).first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
  const l0 = await left('[data-question=l0] .you-cell');
  await wide.evaluate((e) => (e.scrollLeft = 200));
  await p.waitForTimeout(100);
  ok('the category headings fill the width', await p.locator('.category .head').first().evaluate((e) => { const r = e.getBoundingClientRect(); return Math.round(r.left) === 0 && Math.round(r.right) === innerWidth; }));
  ok('scrolls sideways, own column stays', (await wide.evaluate((e) => e.scrollLeft)) === 200 && (await left('[data-question=l0] .you-cell')) === l0 && (await left('.people .you-cell')) === l0 && (await left('[data-question=o5] td.you-cell')) === l0, l0);
  ok('names follow', (await left('.people .who')) === (await left('[data-question=l0] .cells > .cell')));
  await fits(p, 'columns with 8');
  const o5 = p.locator('[data-question=o5]');
  await o5.locator('[data-edit]').press('Enter');
  ok('a ranking opens its input and closes the question open before', (await o5.locator('.under fieldset, .under [data-testid=opinion-question-input]').count()) > 0 && (await q0.locator('.actions').count()) === 0);
  await o5.getByRole('button', { name: 'Done' }).click();
  ok('and Done closes it', (await o5.locator('.actions').count()) === 0);
  await p.getByLabel('Show basic information').check();
  ok('info questions shown', (await p.locator('[data-info]').count()) === 6);
  await p.getByRole('button', { name: /Show all/ }).first().click();
  const pop = p.locator('[popover]:popover-open');
  const at = await pop.boundingBox();
  ok('long text in a popover on the screen', at.x >= 0 && at.y >= 0 && at.x + at.width <= 360 && at.y + at.height <= 780, JSON.stringify(at));
  await scan(p, 'columns with info and popover');
  await p.keyboard.press('Escape');
  ok('Escape closes it', (await pop.count()) === 0);
  await scan(p, 'columns with info');
  await p.getByRole('button', { name: 'Options' }).click();
  await p.locator('aside').getByText('All dots joined, yours marked').click();
  await p.locator('aside').getByText('Both shown').click();
  await p.locator('aside .top button').click();
  const joined = await p.locator('[data-mini=apart]').evaluateAll((es) => es.map((e) => [!!e.querySelector('.line.all'), e.querySelectorAll('.line').length, e.querySelector('.yours').offsetWidth === e.querySelector('i').offsetWidth]));
  ok('dots joined, the voter marked at the same size', joined.length > 0 && joined.every(([a, n, w]) => a && n === 1 && w));
  await scan(p, 'columns joined and foldable');
  for (const [name, rows] of [['Basic information', '[data-info]'], ['Opinions', '[data-question]']]) {
    const b = p.getByRole('button', { name, exact: true }).last();
    ok(name + ' shown at first', (await p.locator(rows).count()) > 0);
    await b.click();
    await p.waitForTimeout(400);
    ok(name + ' folds', (await p.locator(rows).count()) === 0 && (await b.getAttribute('aria-expanded')) === 'false');
    await b.click();
  }
  await fits(p, 'foldable');
  await p.close();

  // The buttons below the choices, centred texts with terms, and the ranking cleared by the delete button.
  p = await page({ viewport: { width: 360, height: 780 }, hasTouch: true });
  await p.evaluate(() => { const k = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[k]); Object.assign(s.knobs, { tools: 'below', text: 'center', terms: 'on' }); localStorage[k] = JSON.stringify(s); });
  await p.reload(); await p.waitForSelector('main h1');
  await p.getByRole('button', { name: 'Edit your answers' }).click();
  const box = (s) => p.locator(s).first().boundingBox();
  ok('the first buttons are below the names', (await box('.after .tool')).y >= (await box('[data-sticky-names]')).y + (await box('[data-sticky-names]')).height - 1);
  ok('buttons are larger', (await box('.after .tool')).height === 48);
  await scan(p, 'buttons below, centred, terms');
  await p.locator('.panel-scroll').evaluate((e) => (e.scrollTop = 400));
  await p.waitForTimeout(100);
  const [names, line] = [await box('[data-sticky-names]'), await box('.line')];
  ok('the line sticks under the names', Math.abs(names.y + names.height - line.y) < 1);
  await p.locator('[data-question=l1] [data-testid=voter-questions-term-trigger]').tap();
  const tip = await box('[role=tooltip]');
  ok('a definition opens on the screen', tip.x >= 0 && tip.x + tip.width <= 360);
  const rank = p.locator('[data-question=o5]');
  await rank.locator('[data-pool-item]').first().click();
  ok('no Start over, but a delete button for an unfinished ranking', (await rank.getByRole('button', { name: 'Start over' }).count()) === 0 && (await rank.locator('[data-pool-item]').count()) === 3);
  await rank.getByRole('button', { name: /Remove your answer/ }).click();
  ok('which empties it', (await rank.locator('[data-pool-item]').count()) === 4 && (await rank.getByRole('button', { name: /Remove your answer/ }).count()) === 0);
  await p.getByRole('button', { name: 'Done' }).click();
  await nav(p, 'Compare');
  const l1 = p.locator('[data-question=l1]');
  await l1.locator('[data-testid=voter-questions-term-trigger]').click();
  ok('a term does not open the question', (await l1.locator('.actions').count()) === 0);
  await l1.locator('[data-edit]').press('Enter');
  ok('the answer does', (await l1.locator('.actions').count()) === 1);
  await scan(p, 'compare with terms');
  await p.close();
  }

  if (!part || part === 'folding') {
  // The categories that fold, the info button, the shade in the opinions and the candidates on the line.
  p = await page({ viewport: { width: 390, height: 780 }, hasTouch: true });
  await p.getByRole('button', { name: 'Edit your answers' }).click();
  await p.waitForTimeout(300);
  const economy = p.getByRole('button', { name: 'Economy', exact: true });
  const under = () => p.locator('[data-sticky-names]').evaluate((e) => e.previousElementSibling.dataset.question);
  ok('the names start at the first question', (await under()) === 'l0');
  const tops = await p.evaluate(async () => {
    const [first, next] = document.querySelectorAll('.category');
    first.querySelector('button').click();
    const seen = [];
    for (const end = performance.now() + 400; performance.now() < end; await new Promise(requestAnimationFrame)) seen.push(Math.round(next.getBoundingClientRect().top));
    return [...new Set(seen)];
  });
  ok('a category folds smoothly', tops.length > 5 && tops.at(-1) < tops[0], tops.length);
  ok('and the names move on to the next', (await economy.getAttribute('aria-expanded')) === 'false' && (await p.locator('[data-question=l0]').count()) === 0 && (await under()) === 'l5');
  await scan(p, 'a category folded');
  await economy.click();
  await p.waitForTimeout(400);
  await p.locator('.panel-scroll').evaluate((e) => (e.scrollTop = 2500));
  await p.waitForTimeout(100);
  const stuck = await p.evaluate(() => document.querySelector('[data-sticky-names]').getBoundingClientRect().top - document.querySelector('.sheet .panel-scroll').getBoundingClientRect().top);
  ok('the names still stick past their category', Math.abs(stuck) < 1, stuck);
  await p.locator('.panel-scroll').evaluate((e) => (e.scrollTop = 0));
  await p.getByRole('button', { name: /Read more: The city should borrow/ }).click();
  const info = p.getByRole('dialog', { name: /borrow money/ });
  await info.getByRole('button', { name: /How much does the city owe/ }).click();
  ok('the info opens with its sections', await info.getByText('3,200 euros').isVisible());
  await p.waitForTimeout(400);
  await scan(p, 'info');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  ok('Escape closes the info and not the panel', (await p.locator('dialog[open]').count()) === 0 && (await p.locator('.sheet').count()) === 1);
  ok('and the focus returns', await p.evaluate(() => /Read more/.test(document.activeElement.getAttribute('aria-label'))));
  ok('no info button without info', (await p.locator('[data-question=l3]').getByRole('button', { name: /Read more/ }).count()) === 0);
  await p.getByRole('button', { name: 'Done' }).click();
  await nav(p, 'Opinions');
  const l1o = p.locator('[data-question=l1]');
  await l1o.scrollIntoViewIfNeeded();
  const headY = () => l1o.locator('h4').evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const h0 = await headY();
  await l1o.locator('[data-edit]').click();
  await p.waitForTimeout(500);
  ok('the shade moves nothing', Math.abs((await headY()) - h0) < 2, h0 + ' > ' + (await headY()));
  ok('shaded with base-300', await l1o.evaluate((e) => { const d = document.createElement('i'); d.style.background = 'var(--color-base-300)'; document.body.append(d); return getComputedStyle(e).backgroundColor === getComputedStyle(d).backgroundColor; }));
  const mid = await l1o.locator('.actions').evaluate((e) => { const r = [...e.children].map((c) => c.getBoundingClientRect()); return Math.round((r[0].left + r.at(-1).right) / 2); });
  ok('Delete and Done are centred', Math.abs(mid - 195) <= 1, mid);
  await l1o.locator('[data-testid=voter-questions-term-trigger]').tap();
  ok('terms in the opinions', await l1o.locator('[role=tooltip]').isVisible());
  await scan(p, 'opinions editing with terms');
  const tint = await l1o.evaluate((e) => {
    const color = (name) => { const d = document.createElement('i'); d.style.background = `var(--color-${name})`; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; };
    const label = e.querySelector('[data-testid=question-weight-option]:not(:checked)').closest('label');
    return getComputedStyle(label).backgroundColor === color('base-100') && getComputedStyle(e.querySelector('fieldset input')).outlineColor === color('base-300');
  });
  ok('the inputs are drawn for the shade', tint);
  await p.locator('[data-question=o4] [data-edit]').click();
  await p.waitForTimeout(400);
  ok('opening goes to the input and not to a term', (await p.locator('[data-question=o4] [role=tooltip]:visible').count()) === 0 && (await p.evaluate(() => document.activeElement.type)) === 'range', await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
  ok('the texts pass under the candidate', await p.evaluate(() => {
    const card = document.querySelector('.card').getBoundingClientRect(), h = document.querySelector('[data-question=o0] h4');
    scrollBy({ top: h.getBoundingClientRect().top - card.top - 20, behavior: 'instant' });
    const r = h.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + 10)?.closest('.card');
  }));
  ok('no pencil by default', (await p.locator('.pencil').count()) === 0);
  await setKnobs(p, { mini: 'both', layout: 'columns' });
  await nav(p, 'Compare');
  const heads = p.locator('.category button');
  ok('the comparison has the category headings', (await heads.allInnerTexts()).map((t) => t.trim()).join() === 'Economy,Environment,Services,Society', await heads.allInnerTexts());
  const minis = await p.locator('[data-mini]').evaluateAll((es) => es.map((e) => {
    const c = (s) => { const x = e.querySelector(s); return x && getComputedStyle(x); };
    const link = c('.link'), all = c('.all'), yours = e.querySelector('.yours');
    return { kind: e.dataset.mini, dot: c('.on').backgroundColor, link: link?.backgroundColor, thick: link && link.height === all.height, front: yours && !!(e.querySelector('.link').compareDocumentPosition(yours) & 4) };
  }));
  const primary = minis.find((m) => m.kind === 'you').dot;
  const apart = minis.filter((m) => m.kind === 'apart');
  ok('dots have the own colour of each candidate, primary where they agree', new Set(apart.map((m) => m.dot)).size === 3 && apart.every((m) => m.dot !== primary) && minis.filter((m) => m.kind === 'same').every((m) => m.dot === primary));
  ok('a line in that colour, as thin as the one behind it', apart.every((m) => m.link === m.dot && m.thick && m.front));
  await scan(p, 'coloured lines');
  await heads.first().click();
  await p.waitForTimeout(400);
  ok('a category of the comparison folds', (await p.locator('[data-question=l0]').count()) === 0);
  await heads.first().click();
  await p.getByLabel('Show basic information').check();
  ok('basic information has the same heading', (await heads.first().innerText()).trim() === 'Basic information');
  await setKnobs(p, { layout: 'scale' });
  await nav(p, 'Compare');
  await p.locator('[data-question=l0] [data-edit]').click();
  await p.waitForTimeout(400);
  const line = await p.locator('[data-question=l0]').evaluate((row) => {
    const middle = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const dots = [...row.querySelectorAll('input')];
    return [...row.querySelectorAll('.on-line > span')].map((g, i) => {
      const at = [...g.querySelectorAll('.marker')].map(middle), dot = middle(dots[i]);
      return { n: at.length, own: dots[i].checked, x: Math.max(0, ...at.map((m) => Math.abs(m[0] - dot[0]))), y: at.length ? at[0][1] - dot[1] : 0, down: at.every((m, j) => !j || m[1] > at[j - 1][1] + 20) };
    });
  });
  ok('candidates start on the line, below the own answer', line.some((l) => l.n) && line.every((l) => !l.n || (l.x < 1.5 && l.down && (l.own ? l.y > 25 : Math.abs(l.y) < 1.5))), JSON.stringify(line.filter((l) => l.n)));
  const covered = line.findIndex((l) => l.n && !l.own);
  await p.locator('[data-question=l0]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const spot = await p.locator('[data-question=l0] input').nth(covered).boundingBox();
  await p.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await p.waitForTimeout(100);
  ok('a covered dot can still be chosen', await p.locator('[data-question=l0] input').nth(covered).isChecked());
  const order = p.locator('[data-question=o5]');
  ok('own ranking in the same table', (await order.locator('[data-ranking-columns] thead th').count()) === 5 && (await order.locator('[data-pool-item]').count()) === 0);
  await order.locator('[data-edit]').click();
  ok('which opens the input', (await order.locator('[data-pool-item]').count()) === 4);
  await scan(p, 'on the choices, ranking open');
  await fits(p, 'on the choices');
  await p.close();
  }

  if (!part || part === 'mixed') {
  // The mixed display, and the same one in the opinions.
  p = await page({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await p.evaluate(() => { const k = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[k]); Object.assign(s.answers, { o3: { value: ['1', '3'] }, o4: { value: 20 }, o5: { value: ['3', '1', '2', '4'] } }); s.info = true; localStorage[k] = JSON.stringify(s); });
  await p.reload(); await p.waitForSelector('main h1');
  await nav(p, 'Compare');
  const kinds = await p.locator('[data-question]').evaluateAll((es) => es.map((e) => [e.dataset.type, e.querySelector('[data-display]').dataset.display]));
  ok('scales, lists and numbers on the choices, all others in columns', kinds.every(([t, d]) => d === ({ singleChoiceCategorical: 'list', multipleChoiceCategorical: 'list', number: 'number', singleChoiceOrdinal: 'scale', boolean: 'scale' }[t] ?? 'columns')) && new Set(kinds.map((k) => k[1])).size === 4);
  const lists = () => p.locator('[data-question=o3]').evaluate((row) => {
    const mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    return [...row.querySelectorAll('input')].map((i, n) => {
      const [x, y] = mid(i), m = [...row.querySelectorAll('.toward')[n].querySelectorAll('.marker')].map(mid);
      return { own: i.checked, n: m.length, level: m.every((a) => Math.abs(a[1] - y) < 1.5), first: m.length ? x - m[0][0] : 0, left: m.every((a, j) => !j || a[0] < m[j - 1][0]), label: i.closest('label').lastElementChild.getBoundingClientRect().left > x };
    });
  });
  const l = await lists();
  ok('pictures from each input to the left, the name to the right', l.every((r) => r.level && r.left && r.label && (!r.n || (r.own ? r.first > 30 : Math.abs(r.first) < 1.5))) && l.some((r) => r.own && r.n) && l.some((r) => !r.own && r.n), JSON.stringify(l));
  const o4 = p.locator('[data-question=o4]');
  const said = async () => (await o4.locator('.numbers li').allInnerTexts()).map((t) => +t.match(/\d+$/)[0]);
  ok('numbers in ascending order, a picture for each on the line', (await said()).join() === '20,50,50' && (await o4.locator('.on-number .marker').count()) === 2);
  const spots = await o4.locator('.on-number > span').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().top)));
  ok('equal numbers do not cover each other', Math.abs(spots[0] - spots[1]) >= 30);
  await o4.locator('[data-edit]').click();
  await p.waitForTimeout(400);
  await o4.locator('input').first().fill('50');
  await p.waitForTimeout(200);
  const [thumb, first] = [await o4.locator('.on-number > i').boundingBox(), await o4.locator('.on-number > span').first().boundingBox()];
  ok('the own number is in front', Math.abs(thumb.x + 16 - first.x - 15) < 2 && Math.abs(thumb.y + 16 - first.y - 15) < 2 && (await o4.evaluate((e) => !e.querySelector('.on-number > i').nextElementSibling)));
  const none = o4.locator('.missing');
  const [text, box4] = [await none.innerText(), await none.locator('.marker').boundingBox()];
  ok('No answer is to the right, before the pictures', /^No answer/.test(text) && Math.abs(box4.x + box4.width - 378) < 2, text);
  const merged = await p.locator('[data-question=o5] td').evaluateAll((es) => es.map((e) => [e.colSpan, e.innerText.trim()]).filter(([n]) => n > 1));
  ok('neighbours with the same item share a cell', merged.length > 0, JSON.stringify(merged));
  const stick = await p.evaluate(async () => {
    const at = (s) => document.querySelector(s).getBoundingClientRect(), row = '[data-info-section] .people';
    const go = async (y) => { scrollBy({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 50)); };
    await go(at('[data-info=i3]').top - 200);
    const inside = at(row).top;
    await go(at('[data-question]').top - 100);
    return { inside, bar: Math.round(at('main').top + scrollY), after: at(row).bottom, over: document.querySelectorAll('[data-info-section] .who').length };
  });
  ok('the pictures stick within the basic information and leave with it', Math.abs(stick.inside - 56) < 1 && stick.after < 56 && stick.over === 3, JSON.stringify(stick));
  await p.evaluate(() => scrollTo(0, 0));
  await scan(p, 'mixed');
  await fits(p, 'mixed');
  await nav(p, 'Opinions');
  ok('the opinions have the category headings', (await p.locator('.category button').allInnerTexts()).map((t) => t.trim()).join() === 'Economy,Environment,Services,Society');
  ok('and the same displays', (await p.locator('[data-question=l0] [data-display=scale], [data-question=o3] [data-display=list], [data-question=o4] [data-display=number], [data-question=o5] [data-display=columns]').count()) === 4);
  const tap = p.locator('[data-question=l1] [data-edit]');
  await tap.hover();
  ok('the tooltip is in front of the text', await p.locator('[data-question=l1]').evaluate((e) => +getComputedStyle(e.querySelector('.answer')).zIndex > 0));
  await tap.click();
  await p.waitForTimeout(400);
  ok('the answers stay while editing', (await p.locator('[data-question=l1] .on-line .marker').count()) === 1 && (await p.locator('[data-question=l1] fieldset input[type=radio]:enabled').count()) >= 5);
  await scan(p, 'opinions mixed');
  await p.locator('.category button').first().click();
  await p.waitForTimeout(400);
  ok('a category of the opinions folds', (await p.locator('[data-question=l0]').count()) === 0);
  await fits(p, 'opinions mixed');
  await setKnobs(p, { layout: 'scale' });
  await nav(p, 'Opinions');
  await p.locator('[data-question=o1] [data-edit]').click();
  await scan(p, 'opinions on the choices');
  await p.close();
  // One question component: the same text, pin and lines in every view, and the shared names in the opinions.
  const looks = {};
  for (const v of ['Results', 'Opinions', 'Compare']) {
    p = await page({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await nav(p, v);
    if (v === 'Results') await p.getByRole('button', { name: 'Edit your answers' }).click();
    looks[v] = await p.locator('[data-question=l3]').evaluate((e) => {
      const box = (x) => x.getBoundingClientRect(), text = e.querySelector('.text'), s = getComputedStyle(text), r = getComputedStyle(e), t = document.createRange();
      t.selectNodeContents(text);
      return [s.fontSize, s.fontWeight, s.lineHeight, r.borderTopWidth, r.borderTopColor, Math.round((box(t).left + box(t).right) / 2 - (box(e).left + box(e).right) / 2), box(text).width];
    });
    await p.getByRole('button', { name: /^Keep first: Shops/ }).click();
    ok('the pin puts a question first in ' + v, (await p.locator('[data-question]').first().getAttribute('data-question')) === 'l3', await p.locator('[data-question]').first().getAttribute('data-question'));
    if (v === 'Opinions') {
      const names = await p.evaluate(async () => {
        const at = (s) => document.querySelector(s).getBoundingClientRect();
        scrollBy({ top: at('[data-question=l8]').top - 300, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 100));
        return [document.querySelectorAll('[data-sticky-names]').length, at('[data-sticky-names]').top - at('.card').bottom];
      });
      ok('the choice names stick under the candidate', names[0] === 1 && Math.abs(names[1]) <= 1.5, names);
      await scan(p, 'opinions scrolled');
    }
    await p.close();
  }
  ok('the text, its place and the lines are the same in every view', JSON.stringify(looks.Results) === JSON.stringify(looks.Opinions) && JSON.stringify(looks.Opinions) === JSON.stringify(looks.Compare) && looks.Results[0] === '17px' && Math.abs(looks.Results[5]) <= 1, JSON.stringify(looks));
  // Comments: the app's own box in the opinions, dots and a button in the comparison.
  p = await page({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await nav(p, 'Opinions');
  ok('comments are shown in the opinions, without dots or buttons', (await p.locator('[data-comments]').count()) > 4 && (await p.locator('[data-comment-dot]').count()) === 0 && (await p.getByRole('button', { name: /^Show \d/ }).count()) === 0);
  await scan(p, 'opinions with comments');
  await nav(p, 'Compare');
  const counts = () => p.locator('[data-question]').evaluateAll((es) => es.map((e) => {
    const after = e.nextElementSibling?.matches('.names') ? e.parentElement.querySelector(':scope > .after') : null;
    const b = (e.querySelector('[data-comments] button') ?? after?.querySelector('[data-comments] button'))?.textContent.match(/\d+/)[0];
    return [e.dataset.question, e.querySelectorAll('.answer [data-comment-dot]').length, +(b ?? 0)];
  }));
  for (const layout of ['scale', 'columns']) {
    await setKnobs(p, { layout });
    await nav(p, 'Compare');
    const n = await counts();
    // A candidate who picked several choices has a picture at each
    ok('as many dots as comments, ' + layout, n.every(([id, a, c]) => a === c || (id === 'o3' && a > c && c)) && new Set(n.map(([, , c]) => c)).size > 2, JSON.stringify(n));
  }
  await setKnobs(p, { layout: 'scale' });
  await nav(p, 'Compare');
  const l0c = p.locator('[data-question=l0]');
  await l0c.getByRole('button', { name: /^Show 3 comments/ }).click();
  await p.waitForTimeout(400);
  ok('the button shows them all, the names for screen readers only', (await l0c.locator('.by .sr-only').allTextContents()).map((t) => t.trim()).join() === 'Aino Berg:,Elias Rowe:,Oskar Vale:', await l0c.locator('.by').allInnerTexts());
  await l0c.locator('[data-edit]').click();
  await p.waitForTimeout(400);
  const boxes = await l0c.locator('.by').evaluateAll((es) => es.map((e) => { const b = e.getBoundingClientRect(), m = e.querySelector('.marker').getBoundingClientRect(); return m.width === 24 && m.left > b.left && m.top > b.top && m.bottom < b.bottom; }));
  ok('each with a small picture inside its box', boxes.length === 3 && boxes.every(Boolean));
  const dots = await l0c.locator('.answer .dotted').evaluateAll((es) => es.map((e) => { const [m, d] = [...e.children].map((x) => x.getBoundingClientRect()); return Math.hypot(d.x + 2 - m.x - m.width / 2, d.y + 2 - m.y - m.height / 2) - m.width / 2 - 2; }));
  ok('the dots are outside the pictures, and one is on the button', dots.length === 3 && dots.every((d) => d >= 0) && (await l0c.locator('[data-comments] button [data-comment-dot]').count()) === 1, dots);
  ok('they stay while editing', (await l0c.locator('.by').count()) === 3);
  await scan(p, 'compare editing with comments');
  const closing = await l0c.locator('[data-comments]').evaluate(async (e) => {
    const seen = [];
    e.querySelector('button').click();
    for (const end = performance.now() + 400; performance.now() < end; await new Promise(requestAnimationFrame)) seen.push([e.offsetHeight, e.querySelectorAll('.by').length]);
    return seen;
  });
  const moving = closing.filter(([h]) => h < closing[0][0] && h > closing.at(-1)[0]);
  ok('the comments close smoothly and stay in view until they are closed', new Set(moving.map(([h]) => h)).size > 5 && moving.every(([, n]) => n === 3), moving.length);
  ok('and are hidden again', (await l0c.locator('.by').count()) === 0);
  await fits(p, 'comments');
  await setKnobs(p, { edit: 'off' });
  await nav(p, 'Compare');
  ok('shown only: nothing to press', (await p.locator('[data-edit]').count()) === 0);
  await p.close();
  p = await page({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await p.getByRole('button', { name: 'Edit your answers' }).click();
  ok('the info button is before the importance', (await p.locator('.after .tool').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label').split(' ')[0]))).join() === 'Read,Importance,Remove');
  await p.close();
  }

  if (!part || part === 'desktop') for (const colorScheme of ['light', 'dark']) {
    p = await page({ viewport: { width: 1280, height: 800 }, colorScheme });
    await scan(p, colorScheme + ' desktop results');
    await p.evaluate(() => { const k = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[k]); s.knobs.terms = 'on'; localStorage[k] = JSON.stringify(s); });
    await p.reload(); await p.waitForSelector('main h1');
    await p.locator('[data-question=l1] [data-testid=voter-questions-term-trigger]').hover();
    const [side, tip] = [await p.locator('.side').boundingBox(), await p.locator('[role=tooltip]').boundingBox()];
    ok('the definition fits in the side panel', tip.x >= side.x && tip.x + tip.width <= side.x + side.width);
    await nav(p, 'Compare');
    await scan(p, colorScheme + ' desktop compare');
    await p.evaluate(() => { const k = 'openvaa-answer-test-bed-2', s = JSON.parse(localStorage[k]); s.knobs.layout = 'columns'; s.saved = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']; s.info = true; localStorage[k] = JSON.stringify(s); });
    await p.reload(); await p.waitForSelector('main h1');
    await nav(p, 'Compare');
    await p.locator('[data-sideways]').evaluate((e) => (e.scrollLeft = 60));
    await p.waitForTimeout(100);
    const xs = await p.locator('.people .who, [data-question=l0] .cells > .cell').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().left)));
    ok('names above their columns', xs.length === 16 && xs.slice(0, 8).every((v, i) => v === xs[i + 8]), xs.slice(0, 3));
    await scan(p, colorScheme + ' desktop columns');
    await p.close();
  }
  await b.close();
  console.log(bad ? bad + ' FAILED' : 'ALL PASS');
})();
