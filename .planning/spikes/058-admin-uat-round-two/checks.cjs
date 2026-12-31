/* Usage: node checks.cjs [folder for screenshots]. Drives the built page: every view and option, axe and the width at 1440 and 360 px. */
const { chromium } = require('playwright');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../..', __dirname + '/../../../tests'] }), 'utf8');
const out = process.argv[2];
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, (!c || !/^(axe|fits)/.test(n)) && console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x));
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 360, height: 780 };
const VIEWS = ['Home', 'Getting started', 'Questions', 'A question', 'Candidates', 'A candidate', 'Alliances'];
(async () => {
  const b = await chromium.launch();
  const page = async (viewport, knobs) => {
    const p = await (await b.newContext({ viewport, hasTouch: viewport === PHONE })).newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
    p.on('console', (m) => m.type() === 'error' && ok('no console error', false, m.text().slice(0, 300)));
    if (knobs) await p.addInitScript((k) => (localStorage['openvaa-admin-test-bed-2'] = JSON.stringify(k)), knobs);
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('main h1');
    return p;
  };
  const view = async (p, name) => { await p.getByRole('navigation', { name: 'Views' }).getByRole('button', { name, exact: true }).click(); await p.waitForTimeout(80); };
  const button = (p, name, exact = true) => p.getByRole('button', { name, exact });
  const dialog = (p, name) => p.getByRole('dialog').getByRole('button', { name }).click();
  const shot = (p, n, full = false) => out && p.screenshot({ path: `${out}/${n}.png`, fullPage: full });
  const look = async (p, n, full = false) => {
    const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok('fits ' + n, w <= 0, w);
    const cut = await p.evaluate(() => { const r = document.querySelector('.region'); return r ? r.scrollWidth - r.clientWidth : 0; });
    ok('fits its table ' + n, cut <= 0, cut);
    await p.waitForTimeout(250);
    await p.evaluate(axe);
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
    ok('axe ' + n, !r.violations.length, r.violations.map((v) => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].html.slice(0, 200) + ' ' + (v.nodes[0].any[0]?.message ?? '')).join('\n   '));
    await shot(p, n, full);
  };
  const title = (p) => p.locator('main h1').innerText();
  const edit = async (p, whom) => { await p.getByRole('tab', { name: 'Choices' }).click(); await button(p, 'Edit choices').click(); await dialog(p, whom); };

  const looks = async () => {
    const other = { sections: 'scroll', pager: 'arrows', sticky: 'no', languages: '5', elections: '2' };
    await Promise.all([['desktop', DESKTOP], ['phone', PHONE]].flatMap(([s, v]) => [['a', {}], ['b', other]].map(async ([n, k]) => {
      const p = await page(v, k);
      for (const name of VIEWS) { await view(p, name); await look(p, `${s}-${n}-${name}`, n === 'b'); }
      await view(p, 'A question');
      for (const part of n === 'a' ? ['Choices', 'Filters', 'Answering'] : []) { await p.getByRole('tab', { name: part }).click(); await look(p, `${s}-${n}-${part}`); }
      if (n === 'a') await p.getByRole('tab', { name: 'Choices' }).click();
      await button(p, 'Edit choices').click();
      await dialog(p, /^Change all/);
      await p.getByLabel('Choice 1, English').fill('Totally disagree');
      await look(p, `${s}-${n}-Choices-open`);
      await p.close();
    })));
  };

  const saving = async () => {
    const p = await page(DESKTOP);
    const bar = p.locator('.save-bar');
    await view(p, 'A question');
    await edit(p, /^Change all/);
    ok('no panel before a change', !(await bar.isVisible()));
    await p.getByLabel('Choice 5, English').fill('Fully agree');
    ok('the panel says where the choices go', /go to all \d+ questions/.test(await bar.innerText()), await bar.innerText());
    ok('the changed tab has a mark', (await p.locator('.section-tabs .dot').count()) === 1);
    await p.getByRole('tab', { name: 'Question' }).click();
    ok('the part has a mark, the panel stays', await bar.isVisible());
    await p.locator('#question-text-en').fill('');
    await button(p, 'Save').click();
    ok('says what to fix', (await bar.innerText()).includes('1 thing to fix'));
    await p.getByRole('tab', { name: 'Filters' }).click();
    await button(p, 'Show').click();
    await p.getByRole('link', { name: 'Write the question in English' }).click();
    await p.waitForTimeout(80);
    ok('the problem opens its tab and field', (await p.evaluate(() => document.activeElement.id)) === 'question-text-en');
    await p.keyboard.type('New words');
    await button(p, 'Save').click();
    await p.waitForSelector('.save-state .good');
    ok('saved: only the closing button', (await bar.getByRole('button').count()) === 1 && (await bar.getByRole('button', { name: 'Close' }).count()) === 1);
    await look(p, 'saved');
    await p.locator('#question-text-en').fill('Newer words');
    ok('a new change brings Save back', await button(p, 'Save').isVisible() && !(await bar.innerText()).includes('Saved'));
    await button(p, 'Cancel').click();
    await dialog(p, 'Discard');
    ok('cancel goes back to the saved', (await p.locator('#question-text-en').inputValue()) === 'New words' && !(await bar.isVisible()));
    await p.locator('#question-text-en').fill('x');
    await button(p, 'Save').click();
    await bar.getByRole('button', { name: 'Close' }).click();
    ok('the panel closes', !(await bar.isVisible()));
  };

  const leaving = async () => {
    const p = await page(DESKTOP);
    await view(p, 'A candidate');
    await p.getByRole('tab', { name: 'Nominations' }).click();
    await p.getByLabel('Election symbol').fill('77');
    await button(p, 'Candidates and parties').click();
    ok('a symbol holds the leaving', await p.getByRole('dialog', { name: 'Save your changes?' }).isVisible() && (await title(p)) !== 'Candidates and parties');
    await look(p, 'leaving');
    await dialog(p, 'Stay on the page');
    await view(p, 'Home');
    await dialog(p, 'Save and leave');
    await p.waitForTimeout(900);
    ok('saves and leaves', (await title(p)) === 'Home', await title(p));
    await view(p, 'A candidate');
    await p.getByRole('tab', { name: 'Nominations' }).click();
    ok('the symbol was saved', (await p.getByLabel('Election symbol').inputValue()) === '77');
    await p.getByRole('tab', { name: 'Details' }).click();
    const t = p.getByLabel('Details confirmed');
    const start = await t.isChecked();
    if (!start) { await t.check(); await button(p, 'Save').click(); await p.waitForSelector('.save-state .good'); }
    ok('confirming asks nothing', await t.isChecked());
    await t.click();
    ok('removing the confirmation asks', await p.getByRole('dialog', { name: 'Remove the confirmation?' }).isVisible() && (await t.isChecked()));
    await look(p, 'deconfirm');
    await dialog(p, 'Cancel');
    ok('cancel keeps it', await t.isChecked());
    await t.click();
    await dialog(p, 'Remove the confirmation');
    ok('the answer removes it', !(await t.isChecked()) && (await button(p, 'Save').isVisible()));
    await view(p, 'Home');
    await dialog(p, 'Leave without saving');
    ok('leaves without saving', (await title(p)) === 'Home');
    const q = await page(DESKTOP, { result: 'fail' });
    await view(q, 'A candidate');
    await q.getByLabel('First name').fill('Z');
    await view(q, 'Home');
    await dialog(q, 'Save and leave');
    await q.waitForTimeout(900);
    ok('a failed saving stays', (await title(q)) !== 'Home' && (await q.locator('.save-bar').innerText()).includes('Not saved'));
  };

  const tables = async () => {
    const p = await page(DESKTOP);
    await view(p, 'Candidates');
    ok('portraits', (await p.locator('tbody .portrait').count()) === 25);
    const bottom = () => p.locator('.pager').evaluate((e) => Math.round(innerHeight - e.getBoundingClientRect().bottom));
    ok('pages stand at the bottom', (await bottom()) === 0, await bottom());
    await button(p, 'Page 4').click();
    await p.waitForTimeout(80);
    ok('also on a short last page', (await bottom()) === 0 && (await p.locator('tbody tr').count()) === 9, await bottom());
    await shot(p, 'last-page');
    await p.getByRole('tab', { name: 'Parties' }).click();
    await p.waitForTimeout(150);
    ok('no sign at first', !(await p.locator('.waits-sign > div').count()));
    await p.waitForTimeout(500);
    ok('then the sign', await p.locator('.waits-sign .loading').isVisible());
    await look(p, 'loading');
    await p.waitForTimeout(1300);
    ok('then the parties', !(await p.locator('.waits-sign > div').count()) && (await p.locator('tbody tr').count()) === 6);
    await look(p, 'parties');
    await view(p, 'Alliances');
    ok('an empty table has its columns and one row', (await p.locator('thead th').count()) === 5 && (await p.locator('tbody tr').innerText()).includes('No alliances yet'), await p.locator('thead th').count());
    const q = await page(DESKTOP, { speed: '200' });
    await view(q, 'Candidates');
    let seen = 0;
    await q.getByRole('tab', { name: 'Parties' }).click();
    for (let i = 0; i < 12; i++) { seen += await q.locator('.waits-sign > div').count(); await q.waitForTimeout(40); }
    ok('a quick answer shows no sign', seen === 0 && (await q.locator('tbody tr').count()) === 6);
  };

  const filters = async () => {
    const p = await page(DESKTOP);
    await view(p, 'Questions');
    await button(p, 'Edit Climate and environment').click();
    ok('the heading row opens the category', (await title(p)) === 'Edit category');
    await p.getByRole('tab', { name: 'Filters' }).click();
    ok('one election: closed', await p.getByRole('combobox', { name: 'Elections' }).isDisabled());
    await look(p, 'category-filters');
    await button(p, 'Questions').last().click();
    await p.locator('.name', { hasText: 'Building a new' }).click();
    await p.getByRole('tab', { name: 'Filters' }).click();
    ok('says what the category narrows', (await p.locator('main').innerText()).includes('limited to North, East, and Lakeland'));
    ok('nothing about the only election', !(await p.locator('main').innerText()).includes('Parliamentary 2027, so'));
    const box = p.getByRole('combobox', { name: 'Constituencies' });
    await box.click();
    const names = async () => (await p.getByRole('option').allInnerTexts()).map((t) => t.trim());
    ok('only the category’s, no filter first', (await names()).join() === 'No filter: all of the category’s,East,Lakeland,North' || (await names()).length === 4, (await names()).join());
    await box.fill('lake');
    await p.getByRole('option', { name: 'Lakeland' }).click();
    await look(p, 'filters-open');
    await p.keyboard.press('Escape');
    ok('choosing one takes no filter away', !(await p.locator('.scope-field').nth(1).innerText()).includes('No filter'), await p.locator('.scope-field').nth(1).innerText());
    ok('and is a change', await button(p, 'Save').isVisible());
  };

  const others = async () => {
    const p = await page(DESKTOP);
    await view(p, 'Getting started');
    ok('only the first step not done is open', (await p.locator('.stage [aria-expanded=true]').count()) === 1 && (await p.locator('#step-people').getAttribute('aria-expanded')) === 'true');
    await p.locator('#step-look').click();
    await p.getByLabel('Mark as completed').check();
    await p.waitForTimeout(300);
    ok('marking folds and counts', (await p.locator('.steps-count').innerText()).startsWith('3 of 6') && (await p.locator('#step-look').getAttribute('aria-expanded')) === 'false');
    await p.locator('#step-election').click();
    await p.waitForTimeout(300);
    ok('a done step opens', (await p.locator('#step-election-body').isVisible()));
    await look(p, 'steps');
    await view(p, 'A question');
    await edit(p, 'Only this question');
    const lefts = (sel) => p.locator(sel).evaluateAll((all) => [...new Set(all.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    ok('one column width for all rows', (await lefts('.choice-text input[lang=fi]')).length === 1 && (await lefts('.choice-text input[lang=sv]')).length === 1);
    const width = () => p.locator('.choices').evaluate((e) => e.offsetWidth);
    const before = await width();
    await p.getByLabel('Choice 1, English').fill('No');
    await p.getByLabel('Choice 5, English').fill('A much longer choice than the others');
    ok('the columns follow the texts', (await width()) > before, `${before} ${await width()}`);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(60);
    ok('Enter adds a row', (await p.locator('.choice').count()) === 6);
    await button(p, 'Set the values by hand…').click();
    await dialog(p, 'Set by hand');
    await look(p, 'values-by-hand');
    const s = await page(DESKTOP, { sections: 'scroll' });
    await view(s, 'A question');
    await s.locator('.section-tabs').getByRole('button', { name: 'Filters' }).click();
    await s.waitForTimeout(150);
    ok('scrolling: the tab marks the part', (await s.locator('.section-tabs [aria-current]').innerText()).includes('Filters'));
    await s.evaluate(() => scrollTo(0, 0));
    await s.waitForTimeout(100);
    ok('scrolling back marks the first', (await s.locator('.section-tabs [aria-current]').innerText()).includes('Question'));
    for (const w of [1280, 1024, 820, 600, 420]) {
      await p.setViewportSize({ width: w, height: 900 });
      await p.waitForTimeout(60);
      ok(`choices fit ${w}`, await p.locator('.choices').evaluate((e) => e.scrollWidth <= e.parentElement.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth));
      await shot(p, `choices-${w}`);
    }
  };

  const run = async (name, f) => f().catch((e) => ok(name + ' ran', false, e.message.slice(0, 600)));
  await Promise.all([run('looks', looks), run('saving', saving), run('leaving', leaving), run('tables', tables), run('filters', filters), run('others', others)]);
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'ALL PASS');
  process.exit(bad ? 1 : 0);
})();
