/* Usage: node checks.cjs [folder for screenshots]. Drives the built page: every option, the tables, choices and save bar, axe and the width of each view. */
const { chromium } = require('playwright');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../..', __dirname + '/../../../tests'] }), 'utf8');
const out = process.argv[2];
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, (!c || !/^(axe|fits)/.test(n)) && console.log(c ? 'PASS' : 'FAIL', n, x));
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 360, height: 780 };
(async () => {
  const b = await chromium.launch();
  const page = async (viewport, knobs) => {
    const c = await b.newContext({ viewport, hasTouch: viewport === PHONE });
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
    if (knobs) await p.addInitScript((k) => (localStorage['openvaa-admin-test-bed-1'] = JSON.stringify(k)), knobs);
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('main h1');
    return p;
  };
  const view = async (p, name) => { await p.getByRole('navigation', { name: 'Views' }).getByRole('button', { name }).click(); await p.waitForTimeout(60); };
  const look = async (p, n, full = true) => {
    const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok('fits ' + n, w <= 0, w);
    await p.evaluate(axe);
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
    ok('axe ' + n, !r.violations.length, r.violations.map((v) => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].html.slice(0, 200) + ' ' + (v.nodes[0].any[0]?.message ?? '')).join('\n   '));
    if (out) await p.screenshot({ path: `${out}/${n}.png`, fullPage: full });
  };
  const rows = (p) => p.locator('tbody tr:not(.band) .name').allInnerTexts();

  const looks = async () => {
    const variants = [
      ['default', {}],
      ['b', { categories: 'column', header: 'sort', indicators: 'icon', density: 'roomy', lines: 'zebra', field: 'columns', choices: 'fold', save: 'float', saveShown: 'always', title: 'center', place: 'center' }],
      ['c', { categories: 'tabs', indicators: 'full', lines: 'none', field: 'today', choices: 'cards', save: 'top', saveShown: 'always', width: 'wide', languages: '5', translations: 'all' }],
      ['d', { choices: 'today', save: 'today', languages: '2', scaleValues: 'hidden', translations: 'none' }],
      ['e', { choices: 'grid', languages: '5', scaleValues: 'hidden' }]
    ];
    for (const [s, v] of [['desktop', DESKTOP], ['phone', PHONE]])
      await Promise.all(variants.map(async ([n, k]) => {
        const p = await page(v, k);
        for (const name of ['Questions', 'Edit', 'Candidates', 'Components']) {
          if ('de'.includes(n) && name !== 'Edit') continue;
          await view(p, name);
          await look(p, `${s}-${n}-${name}`);
          if (name === 'Edit') {
            await p.getByRole('button', { name: 'Edit choices' }).click();
            await p.getByRole('dialog').getByRole('button', { name: 'Only this question' }).click();
            await look(p, `${s}-${n}-Edit-open`);
          }
        }
        await p.close();
      }));
  };

  const tables = async () => {
    const p = await page(DESKTOP);
    const first = (await rows(p))[0];
    const header = (name) => p.locator('thead').getByRole('button', { name, exact: true }).click();
    await header('Question');
    if (out) await p.screenshot({ path: `${out}/menu.png` });
    await p.getByRole('button', { name: 'Z to A' }).click();
    ok('sorts within the category', (await rows(p))[0] !== first && (await p.locator('.band').count()) === 5);
    await header('Question');
    await p.getByRole('button', { name: 'Z to A' }).click();
    ok('own order comes back', (await rows(p))[0] === first);
    await header('Status');
    await p.getByLabel(/^Draft/).check();
    await p.keyboard.press('Escape');
    ok('filters by status', (await rows(p)).length === 3 && (await p.locator('.band').count()) === 3, (await rows(p)).length);
    await look(p, 'filtered', false);
    await p.getByRole('button', { name: /Remove the filter/ }).click();
    const box = (n) => p.locator('tbody tr:not(.band) input[type=checkbox]').nth(n);
    await box(0).click();
    await box(3).click({ modifiers: ['Shift'] });
    ok('shift selects a range', (await p.locator('.chosen').innerText()) === '4 selected', await p.locator('.chosen').innerText());
    await look(p, 'selected', false);
    await p.getByRole('button', { name: 'Unpublish' }).click();
    ok('bulk unpublishes', (await p.getByText('4 questions unpublished.').count()) > 0);
    await box(0).click();
    await p.getByRole('button', { name: 'Move to a category' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Basic information' }).click();
    ok('bulk moves', (await p.locator('.band').last().innerText()).includes('6'), (await p.locator('.band').last().innerText()).replace(/\s+/g, ' '));
    await box(0).click();
    await p.getByRole('button', { name: 'Move to a category' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'New category' }).click();
    await p.keyboard.type('Transport');
    await look(p, 'new-category', false);
    await p.keyboard.press('Enter');
    ok('moves to a new category', (await p.locator('.band').last().innerText()).replace(/\s+/g, ' ').includes('Transport 1'), (await p.locator('.band').last().innerText()).replace(/\s+/g, ' '));
    await p.reload();
    await p.waitForSelector('main h1');
    await p.getByRole('button', { name: /^Actions of Forests/ }).click();
    await p.waitForTimeout(100);
    if (out) await p.screenshot({ path: `${out}/row-menu.png` });
    await p.getByRole('menuitem', { name: 'Move up' }).click();
    const names = await rows(p);
    ok('moves up from the menu', names.findIndex((n) => n.startsWith('Forests')) < names.findIndex((n) => n.startsWith('Petrol')));
    await p.evaluate(() => scrollTo(0, 0));
    const moved = (await rows(p))[0];
    const a = await p.locator('tbody tr:not(.band) .grip').first().boundingBox();
    const z = await p.locator('tbody tr', { hasText: 'Building a new' }).boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await p.mouse.down();
    await p.mouse.move(a.x + 20, a.y + 40, { steps: 4 });
    await p.mouse.move(z.x + 100, z.y + 6, { steps: 8 });
    await p.waitForTimeout(80);
    if (out) await p.screenshot({ path: `${out}/drag.png` });
    await p.mouse.up();
    await p.waitForTimeout(80);
    const head = (await p.locator('.band').first().innerText()).replace(/\s+/g, ' ');
    ok('drag to another category', (await rows(p)).indexOf(moved) > 0 && head.trim().endsWith(' 5'), head);
    const cat = (await p.locator('.band .fold').first().innerText()).trim();
    await p.getByRole('button', { name: `Actions of ${cat}` }).click();
    await p.getByRole('menuitem', { name: 'Move down' }).click();
    ok('category moves', (await p.locator('.band .fold').nth(1).innerText()).trim() === cat);
    await p.locator('.band .fold').first().click();
    ok('category folds', (await p.locator('.fold[aria-expanded=false]').count()) === 1);
    await p.reload();
    await p.waitForSelector('main h1');
    const heads = () => p.locator('thead .head-button').allInnerTexts();
    const columns = () => p.getByRole('button', { name: 'Choose columns' }).click();
    ok('limits have columns', (await heads()).includes('Constituency') && (await p.locator('tbody tr', { hasText: 'Forests should' }).innerText()).includes('North'));
    await header('Constituency');
    await p.getByLabel(/^North/).check();
    await p.keyboard.press('Escape');
    ok('filters by one of several values', (await rows(p)).length === 3, (await rows(p)).length);
    await p.getByRole('button', { name: /Remove the filter/ }).click();
    await columns();
    await p.getByLabel('Type', { exact: true }).uncheck();
    await look(p, 'columns', false);
    await p.keyboard.press('Escape');
    ok('hides a column', !(await heads()).includes('Type'));
    await p.reload();
    await p.waitForSelector('main h1');
    ok('columns are remembered', !(await heads()).includes('Type') && (await heads()).includes('Election'));
    for (const w of [1440, 1280, 1024, 820, 600, 360]) {
      await p.setViewportSize({ width: w, height: 900 });
      await p.waitForTimeout(80);
      const buttons = await p.locator('.page-actions button:visible').evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).map((b) => [b.left, b.right, b.top + b.height / 2]));
      ok(`page actions stand on one line ${w}`, buttons.every(([l, r, y]) => l >= 0 && r <= w && Math.abs(y - buttons[0][2]) < 2) && buttons.length === (w < 480 ? 2 : 4), JSON.stringify(buttons.at(-1)));
      const [t, r] = await p.evaluate(() => [document.querySelector('.data-table table').offsetWidth, document.querySelector('.region').clientWidth]);
      ok(`table fits ${w}`, t <= r, `${t} of ${r}`);
    }
    await look(p, 'phone-actions', false);
    await p.getByRole('button', { name: 'More actions' }).click();
    ok('the menu has the tools on a phone', (await p.getByRole('menuitem').allInnerTexts()).map((t) => t.trim()).join() === 'Add category,Export questions,Import questions');
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 820, height: 900 });
    await columns();
    for (const name of ['Constituency', 'Election']) await p.locator('.column-menu label', { hasText: name }).getByRole('checkbox').check();
    await p.keyboard.press('Escape');
    ok('a chosen column comes before the usual ones', (await heads()).includes('Constituency') && (await heads()).includes('Election'), (await heads()).join());
    await columns();
    await p.getByRole('button', { name: 'Back to the usual columns' }).click();
    await p.keyboard.press('Escape');
    await p.setViewportSize(DESKTOP);
    await p.waitForTimeout(80);
    ok('usual columns come back', (await heads()).includes('Type'));
    await view(p, 'Candidates');
    ok('pages', (await p.locator('tbody tr').count()) === 25);
    await p.getByLabel('Select all on this page').click();
    await p.getByRole('button', { name: 'Select all 84' }).click();
    ok('selects over pages', (await p.locator('.chosen').innerText()) === '84 selected');
    await p.getByRole('button', { name: 'Clear', exact: true }).click();
    await header('Number');
    await p.getByRole('button', { name: 'Largest first' }).click();
    ok('sorts numbers', (await p.locator('tbody tr').first().innerText()).includes('85'));
  };

  const edit = async () => {
    const p = await page(DESKTOP);
    await view(p, 'Edit');
    await p.getByLabel('Choice 2, English').click();
    ok('asks before the choices are edited', (await p.getByRole('dialog').innerText()).includes('other questions have the same choices'));
    await look(p, 'share', false);
    await p.getByRole('dialog').getByRole('button', { name: 'Only this question' }).click();
    ok('no bar before a change', !(await p.locator('.save-bar').isVisible()));
    await p.locator('#question-text-en').fill('A new wording');
    ok('bar after a change', await p.locator('.save-bar').isVisible());
    await p.locator('#question-text-en').fill('');
    await p.getByLabel('Choice 5, English').fill('');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    ok('says what to fix', (await p.locator('.save-state').innerText()).includes('2 things to fix'));
    await p.getByRole('button', { name: 'Show', exact: true }).click();
    await look(p, 'to-fix', false);
    await p.getByRole('link', { name: 'Write choice 5 in English' }).click();
    const focused = () => p.evaluate(() => document.activeElement.getAttribute('aria-label'));
    ok('leads to the field', (await focused()) === 'Choice 5, English', await focused());
    await p.keyboard.type('Fully agree');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(50);
    ok('Enter adds a row', (await p.locator('.choice').count()) === 6 && (await focused()) === 'Choice 6, English', await focused());
    await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'One\tYksi\tEtt\nTwo\tKaksi\tTvå'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    ok('paste fills rows and languages', (await p.getByLabel('Choice 7, Swedish').inputValue()) === 'Två');
    await p.getByRole('button', { name: 'Actions of choice 1' }).click();
    await p.getByRole('menuitem', { name: 'Remove' }).click();
    ok('choice removed', (await p.locator('.choice').count()) === 6);
    await p.locator('#question-text-en').fill('A new wording');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await p.waitForSelector('.save-state .good');
    ok('saved', (await p.locator('.save-state').innerText()).trim() === 'Saved');
    await p.locator('#question-text-en').fill('Another');
    await p.getByRole('button', { name: 'Cancel', exact: true }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
    await p.waitForTimeout(100);
    ok('discards', (await p.locator('#question-text-en').inputValue()) === 'A new wording', await p.locator('#question-text-en').inputValue());
    await view(p, 'Questions');
    ok('the table shows it', (await rows(p))[0] === 'A new wording');
    const q = await page(DESKTOP, { result: 'conflict' });
    await view(q, 'Edit');
    await q.locator('#question-text-en').fill('Mine');
    await q.getByRole('button', { name: 'Save', exact: true }).click();
    await q.getByRole('button', { name: 'Save mine instead' }).waitFor();
    if (out) await q.screenshot({ path: `${out}/conflict.png` });
    await q.getByRole('button', { name: 'Save mine instead' }).click();
    await q.waitForSelector('.save-state .good');
    await q.getByRole('button', { name: 'Options' }).click();
    await q.waitForTimeout(100);
    await look(q, 'options', false);
  };

  const scales = async () => {
    const p = await page(DESKTOP);
    const values = () => p.locator('.choices .value').evaluateAll((all) => all.map((v) => v.value ?? v.innerText.replace(/\D/g, '')).join());
    const open = async (name, whom) => {
      await view(p, 'Questions');
      await p.locator('.name', { hasText: name }).first().click();
      if (!whom) return;
      await p.getByRole('button', { name: 'Edit choices' }).click();
      await p.getByRole('dialog').getByRole('button', { name: whom }).click();
    };
    const save = async () => { await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(800); };
    await open('Building a new', /^Change all 3/);
    ok('values are automatic', (await values()) === '1,2,3,4', await values());
    await p.getByRole('button', { name: 'Actions of choice 1' }).click();
    await p.getByRole('menuitem', { name: 'Move down' }).click();
    ok('and follow the order', (await values()) === '1,2,3,4' && (await p.getByLabel('Choice 2, English').inputValue()) === 'Strongly disagree');
    await p.getByRole('button', { name: 'Set the values by hand…' }).click();
    await look(p, 'by-hand', false);
    await p.getByRole('dialog').getByRole('button', { name: 'Set by hand' }).click();
    await p.getByLabel('Value of choice 4').fill('5.5');
    ok('warns of uneven values', await p.getByText('not evenly spaced').isVisible());
    await look(p, 'uneven', false);
    await p.getByRole('button', { name: 'Actions of choice 4' }).click();
    await p.getByRole('menuitem', { name: 'Add a choice above' }).click();
    ok('a new value goes between', (await values()) === '1,2,3,4.25,5.5', await values());
    await p.keyboard.type('Between');
    await p.getByLabel('Value of choice 4').fill('9');
    await save();
    ok('values must rise or fall', (await p.locator('.save-state').innerText()).includes('1 thing') && (await p.getByText('Each value must be higher').isVisible()));
    await p.getByRole('button', { name: 'Use automatic values' }).click();
    await save();
    await open('Forests should');
    ok('all questions got the change', (await p.getByLabel('Choice 4, English').inputValue()) === 'Between' && (await p.locator('.shared-info').innerText()).startsWith('2 other'), await p.locator('.shared-info').innerText());
    await open('Phones should', 'Only this question');
    await p.getByRole('button', { name: 'Use a ready-made set' }).click();
    await p.getByRole('menuitem', { name: 'From another question…' }).click();
    await p.waitForTimeout(400);
    await look(p, 'from-question', false);
    await p.getByLabel('Search questions and choices').fill('state should take');
    ok('finds the choices by a question', (await p.locator('.scales button').count()) === 1);
    await p.locator('.scales button').click();
    ok('uses them', (await p.locator('.choice').count()) === 3 && (await p.getByLabel('Choice 1, English').inputValue()) === 'Much less');
    await save();
    await open('The state should');
    ok('only this question was changed', (await p.locator('.shared-info').innerText()).startsWith('2 other'), await p.locator('.shared-info').innerText());
    await view(p, 'Questions');
    await p.getByRole('button', { name: /^Actions of Forests/ }).click();
    await p.getByRole('menuitem', { name: 'Duplicate' }).click();
    const names = await rows(p);
    ok('duplicates below the original', names[names.findIndex((x) => x === 'Forests should be felled less than today.') + 1] === 'Forests should be felled less than today. (copy)');
    await p.close();
  };

  const parts = { looks, tables, edit, scales };
  const only = process.argv[3];
  const results = await Promise.allSettled(Object.entries(parts).filter(([n]) => !only || n === only).map(([, run]) => run()));
  for (const r of results) if (r.status === 'rejected') ok('ran to the end', false, r.reason.message.slice(0, 1500));
  await b.close();
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
