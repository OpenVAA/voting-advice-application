/* Usage: node checks.cjs [desktop|phone|options]. Drives the built page through each request, runs axe in light and dark, and takes pictures into shots/. Without a name, all three at once. */
const { chromium } = require('playwright');
const axe = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, c ? '' : typeof x === 'string' ? x : JSON.stringify(x)));
const SIZES = { desktop: { width: 1360, height: 900 }, phone: { width: 390, height: 844 } };
require('fs').mkdirSync(__dirname + '/shots', { recursive: true });

/** What the checks start from, which is not what the operator chose; `inverted` checks that. */
const BASE = { colours: 'app', card: 'row', chosen: 'shade' };

async function open(b, size, knobs = {}, options = {}) {
  const c = await b.newContext({ viewport: SIZES[size], reducedMotion: 'reduce', ...options });
  await c.addInitScript((k) => localStorage.setItem('openvaa-bookmarks-test-bed-2-knobs', JSON.stringify(k)), { ...BASE, ...knobs });
  const p = await c.newPage();
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
  p.on('console', (m) => m.type() === 'error' && ok('no console error', false, m.text().slice(0, 300)));
  await p.goto('file://' + __dirname + '/dist/index.html');
  await p.waitForSelector('[data-testid=entity-card]');
  return p;
}
const shot = (p, name, fullPage = true) => p.screenshot({ path: `${__dirname}/shots/${name}.png`, fullPage });
async function scan(p, name) {
  await p.evaluate(axe);
  const v = await p.evaluate(async () => (await window.axe.run({ exclude: ['[data-bed]'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => [v.id, v.nodes.length, v.nodes[0].html.slice(0, 160), v.nodes[0].failureSummary.slice(0, 260)]));
  ok(`axe: ${name}`, !v.length, v);
}
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const tabsOf = async (p) => (await p.locator('[role=tablist]').first().locator('[role=tab]').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
const headings = (p) => p.locator('[data-testid=opinion-question-category]').allInnerTexts();
const order = (p) => p.locator('[data-question]').evaluateAll((l) => l.map((e) => e.dataset.question));

async function walk(b, size) {
  const n = `${size}: `;
  const p = await open(b, size);
  ok(n + 'the tabs count the bookmarks of the election', (await tabsOf(p)).join() === 'Candidates 4,Parties 2', await tabsOf(p));
  ok(n + 'no heading over the sharing buttons', !(await p.getByText('Take the list with you').count()) && (await p.getByText(size === 'phone' ? 'Share list' : 'Share the list').filter({ visible: true }).count()) === 1);
  const y = async (s) => (await p.locator(s).first().boundingBox()).y;
  ok(n + 'the button is between the tabs and the list', (await y('[role=tablist]')) < (await y('[data-testid=toggle]')) && (await y('[data-testid=toggle]')) < (await y('[data-testid=entity-card]')));
  const share = await p.getByTestId('share').boundingBox();
  ok(n + '"Full results" is below the sharing buttons and above the elections', (await y('[data-testid=to-results]')) >= share.y + share.height - 1 && (await y('[data-testid=to-results]')) < (await y('[data-testid=intro] [role=group]')));
  await shot(p, `${size}-list`);
  await scan(p, n + 'list');

  const textAt = (s) => p.locator(s).evaluate((e) => { const w = document.createTreeWalker(e, 4); let t; while ((t = w.nextNode()) && !t.data.trim()); const r = document.createRange(); r.setStart(t, t.data.search(/\S/)); r.setEndAfter(e.lastChild); const b = r.getBoundingClientRect(), i = e.querySelector('svg').getBoundingClientRect(), c = getComputedStyle(e); return { y: b.top + b.height / 2 + scrollY, icon: i.top + scrollY, gap: b.left - i.right, middle: (i.left + b.right) / 2, font: c.fontSize + c.fontWeight }; });
  const opener = await textAt('[data-testid=toggle]');
  const focused = () => p.evaluate(() => document.activeElement.dataset.testid);
  await p.getByTestId('toggle').click();
  ok(n + 'the comparison opens with the focus on its close button, and nothing else leads back', (await focused()) === 'close-comparison' && !(await p.getByTestId('toggle').count()) && !(await p.getByText('Back to list').count()), await focused());
  await p.keyboard.press('Enter');
  ok(n + 'closing it returns to the list and to the button that opened it', (await focused()) === 'toggle' && (await p.getByTestId('area').getAttribute('data-view')) === 'list', await focused());
  await p.getByTestId('toggle').click();
  const heading = await textAt('#comparing');
  ok(n + 'the title stands where the text of the button did', ['y', 'icon', 'gap', 'middle'].every((k) => Math.abs(opener[k] - heading[k]) < 2) && heading.font.endsWith('700'), [opener, heading]);
  await p.locator('#comparing').click();
  ok(n + 'a press on the title closes too', (await focused()) === 'toggle' && !(await p.getByTestId('comparing').count()));
  await p.getByTestId('toggle').click();
  const corner = await p.getByTestId('comparing').evaluate((e) => { const b = e.getBoundingClientRect(), c = e.querySelector('[data-testid=close-comparison]').getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(e.querySelector('h2')); return [b.right - c.right, c.top - b.top, c.left - t.getBoundingClientRect().right, c.width]; });
  ok(n + 'the close button is in the upper corner, clear of the title', corner[0] < 2 && corner[1] < 2 && corner[2] > 0 && corner[3] >= 40, corner);
  const [tabs, strip] = [await p.locator('[role=tablist]').boundingBox(), await p.getByTestId('tabs-strip').boundingBox()];
  ok(n + 'the tabs are as in the results, on a background from edge to edge', tabs.width <= 576 && strip.width >= SIZES[size].width - 20, [tabs, strip]);
  const count = await p.locator('[role=tab] .text-secondary').first().evaluate((e) => getComputedStyle(e).fontWeight);
  ok(n + 'the counts are not bold', count === '400', count);
  const title = async () => (await p.locator('#comparing').innerText()).trim();
  ok(n + 'the box tells how many are compared', (await title()) === 'Comparing 4 candidates', await title());
  const fits = await p.getByTestId('comparing').evaluate((e) => { const l = [...e.querySelectorAll('li')].map((x) => x.getBoundingClientRect()), h = e.querySelector('h2'), r = document.createRange(); r.selectNodeContents(h); return { box: e.getBoundingClientRect().width, content: Math.max(r.getBoundingClientRect().width, Math.max(...l.map((x) => x.right)) - Math.min(...l.map((x) => x.left))), font: getComputedStyle(h).fontSize, page: innerWidth }; });
  ok(n + 'the box is as wide as what is in it, and no narrower than the tabs', fits.box >= tabs.width - 1 && (Math.abs(fits.box - tabs.width) < 1 || fits.box - fits.content < 28) && fits.box <= fits.page - 18, [fits, tabs]);
  const fonts = await p.evaluate(() => ['[data-testid=entity-info-table] h4', '[data-question] h4'].map((s) => { const c = getComputedStyle(document.querySelector(s)), r = document.querySelector(s).getBoundingClientRect(); return [c.fontSize, c.fontWeight, c.textAlign, Math.round(r.left)].join(); }));
  ok(n + 'the info questions are set as the opinions', fonts[0].split(',').slice(0, 3).join() === fonts[1].split(',').slice(0, 3).join(), fonts);
  const bg = await p.evaluate(() => ['info', 'opinions'].map((id) => getComputedStyle(document.querySelector(`[data-testid=section-${id}]`).closest('div')).backgroundColor));
  ok(n + 'both headings are in the primary colour', bg[0] === bg[1] && !/rgba?\(0, 0, 0, 0\)|255, 255, 255/.test(bg[0]), bg);
  const tag = await p.getByTestId('category-tag').first().evaluate((e) => [parseFloat(getComputedStyle(e).fontSize), Math.round(e.getBoundingClientRect().height)]);
  ok(n + 'the category tags are small', tag[0] < 12 && tag[1] <= 23, tag);
  const edges = await p.evaluate(() => ['[data-testid^=heading-]', '[data-testid=opinion-question-category]', '[data-testid=opinion-question] > div', '[data-testid=score-table] li', '[data-testid=entity-info-table] li'].flatMap((s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return [s, r.left, document.documentElement.clientWidth - r.right]; })).filter(([, a, b]) => a > 0.5 || b > 0.5));
  ok(n + 'headings and lines reach both edges of the page', !edges.length, edges.slice(0, 4));
  const lefts = await p.evaluate(() => ['[data-testid=score-table] h4', '[data-testid=entity-info-table] h4', '[data-question] h4', '[data-testid=section-score]'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left)));
  ok(n + 'their texts stand in one line', size === 'phone' || new Set(lefts).size === 1, lefts);
  const sections = await p.locator('[data-testid^=section-]').evaluateAll((l) => l.map((e) => e.dataset.testid));
  ok(n + 'the score comes before the information', sections.join() === 'section-score,section-info,section-opinions', sections);
  const scoresOf = (s) => p.locator(`${s} [data-testid=match-score]`).allInnerTexts();
  ok(n + 'the scores are those of the cards', (await scoresOf('[data-testid=score-table]')).join() === (await scoresOf('[data-testid=compared-card]')).join(), await scoresOf('[data-testid=score-table]'));
  const gauges = await p.locator('[data-testid=score-table] li').evaluateAll((l) => l.map((e) => [e.querySelector('h4').textContent, e.querySelectorAll('[role=meter]').length]));
  ok(n + 'a row of gauges for each category', gauges.length === 5 && gauges.slice(1).every(([, k]) => k === 4), gauges);
  const inside = await p.getByTestId('compared-card').first().evaluate((e) => { const s = e.querySelector('[data-testid=match-score]').getBoundingClientRect(), i = e.querySelector('input').getBoundingClientRect(), r = e.getBoundingClientRect(); return i.left > s.right && i.right < r.right; });
  ok(n + 'the checkbox is in the card, after the score', inside);
  const circle = await p.locator('[data-testid=compared-card] .avatar.placeholder').first().evaluate((e) => [e, e.closest('figure'), e.closest('li')].map((x) => getComputedStyle(x).backgroundColor));
  ok(n + 'the circle of the initials is white on the card, and the initials have no background', circle[0] === 'rgba(0, 0, 0, 0)' && circle[1] === 'rgb(255, 255, 255)' && circle[1] !== circle[2], circle);
  const sizes = await p.getByTestId('compared-card').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
  ok(n + 'the cards are compact', Math.max(...sizes) <= 58, sizes);
  if (size === 'desktop') {
    const card = p.getByTestId('compared-card').first(), box = await card.boundingBox();
    const colour = () => card.evaluate((e) => getComputedStyle(e).backgroundColor);
    const idle = await colour();
    await p.mouse.move(box.x + 3, box.y + 3);
    await p.waitForTimeout(250);
    ok(n + 'the card shades as a whole from its very corner', (await colour()) !== idle && (await p.getByTestId('entity-card-action').first().evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgba(0, 0, 0, 0)');
    await shot(p, 'desktop-hover', false);
    await p.mouse.move(0, 0);
  }
  const rows = new Set(await p.getByTestId('compared-card').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)))).size;
  ok(n + (size === 'phone' ? 'the cards stand one below another' : 'the cards share rows'), size === 'phone' ? rows === 4 : rows < 4, rows);
  ok(n + 'no sideways overflow', (await overflow(p)) <= 0, await overflow(p));
  ok(n + 'by category: headings, and a tag on the pinned question alone', (await headings(p)).length === 4 && (await p.getByTestId('category-tag').count()) === 1, await headings(p));
  await shot(p, `${size}-comparison`);
  await scan(p, n + 'comparison');

  // The tag, below a question that stands beside its answers and above one that does not
  const [tagY, textY] = await p.locator('[data-question=l15]').evaluate((e) => [e.querySelector('[data-testid=category-tag]'), e.querySelector('h4')].map((x) => x.getBoundingClientRect().top));
  ok(n + 'the category tag is on its side of the question', size === 'phone' ? tagY < textY : tagY > textY, [tagY, textY]);
  // Folding, slowly
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  const shifts = await p.evaluate(async () => {
    const h = document.querySelector('[data-testid=opinion-question-category]'), ul = h.closest('h3').nextElementSibling, q = ul.querySelector('h4');
    const xs = [q.getBoundingClientRect().left];
    let folding = 0;
    const watch = async () => { for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 30)); if (ul.isConnected) { xs.push(q.getBoundingClientRect().left); folding += getComputedStyle(ul).display === 'block'; } } };
    h.click();
    await watch();
    return { xs, folding };
  });
  ok(n + 'a folding category keeps its questions in line', shifts.folding > 0 && new Set(shifts.xs).size === 1, shifts);
  await p.waitForTimeout(500);
  await p.getByTestId('opinion-question-category').first().click();
  await p.waitForTimeout(600);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  for (const id of ['score', 'info', 'opinions']) await p.getByTestId(`section-${id}`).click();
  const bars = await p.locator('[data-testid^=heading-]').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  ok(n + 'a line of 1 px parts the folded headings', bars.slice(1).every(([top], i) => Math.abs(top - bars[i][1] - 1) < 0.1), bars);
  await shot(p, `${size}-folded`);
  await scan(p, n + 'folded');
  for (const id of ['score', 'info', 'opinions']) await p.getByTestId(`section-${id}`).click();
  const pill = async () => (await p.getByTestId('sort').textContent()).trim();
  const high = (await p.getByTestId('sort').boundingBox()).height;
  ok(n + 'the pill has room around its text', Math.abs(high - 28) < 1, high);
  ok(n + 'the pill names the order, after the title', (await pill()) === 'By category' && (await p.evaluate(() => { const [t, s] = ['section-opinions', 'sort'].map((id) => document.querySelector(`[data-testid=${id}]`).getBoundingClientRect()); return s.left - t.right > 0 && s.left - t.right < 20; })), await pill());

  const byCategory = await order(p);
  await p.getByTestId('sort').click();
  await p.getByTestId('section-opinions').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(p, `${size}-menu`, false);
  const menu = await p.getByRole('menu').boundingBox();
  ok(n + 'the menu is within the screen', menu.x >= 0 && menu.x + menu.width <= SIZES[size].width, menu);
  await scan(p, n + 'menu');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  const byDiffer = await order(p);
  ok(n + 'the pill names the new order', (await pill()) === 'By difference', await pill());
  ok(n + 'another order: no headings, a tag on every question', !(await headings(p)).length && (await p.getByTestId('category-tag').count()) === byDiffer.length);
  ok(n + 'the questions are in another order, the pinned one first', byDiffer.join() !== byCategory.join() && byDiffer.length === byCategory.length && byDiffer[0] === 'l15', byDiffer);
  ok(n + 'the focus is back on the sort button', (await p.evaluate(() => document.activeElement.dataset.testid)) === 'sort');
  await p.getByTestId('section-opinions').evaluate((e) => e.scrollIntoView());
  await shot(p, `${size}-differ`, false);
  await scan(p, n + 'by difference');
  await p.getByTestId('sort').click();
  await p.getByRole('menuitemradio', { name: 'Most important' }).click();
  const byWeight = (await order(p)).slice(1);
  ok(n + 'the order goes over the categories', byWeight.slice(0, 2).toSorted().join() === 'l12,l5' && byWeight.at(-1) === 'l1', byWeight);

  // The open menu keeps every press on it, also over a marker
  await p.getByTestId('sort').click();
  const under = await p.evaluate(() => { const m = document.querySelector('[role=menu]').getBoundingClientRect(); return [...document.querySelectorAll('[data-marker]')].map((e) => e.getBoundingClientRect()).map((r) => [r.left + r.width / 2, r.top + r.height / 2]).find(([x, y]) => x > m.left && x < m.right && y > m.top + 8 && y < m.bottom - 8); });
  ok(n + 'a marker is under the menu on a phone', !!under || size === 'desktop');
  if (under) await p.mouse.click(...under);
  else await p.getByRole('menuitemradio', { name: 'By category' }).click();
  await p.waitForTimeout(100);
  ok(n + 'a press on the menu over a marker picks the order alone', !(await p.getByTestId('details').count()) && !(await p.getByRole('menu').count()));
  await p.getByTestId('sort').click();
  await p.getByRole('menuitemradio', { name: 'Most important' }).click();
  await p.getByTestId('sort').click();
  const outside = await p.evaluate(() => { const m = document.querySelector('[role=menu]').getBoundingClientRect(); return [...document.querySelectorAll('[data-question] [data-marker]')].map((e) => e.getBoundingClientRect()).map((r) => [r.left + r.width / 2, r.top + r.height / 2]).find(([x, y]) => (x > m.right || y > m.bottom) && y > 0 && y < innerHeight); });
  ok(n + 'a marker is beside the menu', !!outside);
  if (outside) await p.mouse.click(...outside);
  await p.waitForTimeout(100);
  ok(n + 'a press beside the open menu only closes it', !(await p.getByTestId('details').count()) && !(await p.getByRole('menu').count()));
  const look = await p.getByTestId('sort').evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.fontWeight, getComputedStyle(document.querySelector('[data-testid=tabs-strip]')).backgroundColor]; });
  ok(n + 'the pill is tinted and not bold', look[0] === look[2] && look[1] === '400', look);

  // The details, from a marker on the scale, one in the table and a card
  const name = () => p.locator('[data-testid=details] [data-testid=entity-card-title]').first().innerText();
  const close = async () => { await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('[data-testid=details]')); };
  for (const [where, selector] of [['the scale', '[data-answer] [data-marker=c3]'], ['the list of those without an answer', '[data-testid=opinion-question-no-answer] [data-marker]'], ['a ranking', '[data-question=o5] [data-marker=c0]'], ['the information', '[data-testid=entity-info-table] [data-marker=c7]']]) {
    const marker = p.locator(selector).first();
    await marker.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const m = await marker.boundingBox(), whose = await marker.getAttribute('title');
    await p.mouse.click(m.x + m.width / 2, m.y + m.height / 2);
    await p.waitForSelector('[data-testid=details] [data-testid=entity-card-title]', { timeout: 3000 }).catch(() => {});
    const shown = await name().catch(() => 'nothing');
    ok(n + `a marker on ${where} opens its details`, shown.trim() === whose && !(await p.locator('[data-open]').count()), [whose, shown]);
    if (where === 'the scale') { await p.waitForTimeout(400); await shot(p, `${size}-details`, false); await scan(p, n + 'details'); }
    await close();
  }
  const edit = p.locator('[data-question=l0] [data-edit]');
  await edit.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const e = await edit.boundingBox();
  const at = await p.locator('[data-question=l0] [data-marker]').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().left));
  const free = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => e.x + e.width * f).find((x) => at.every((left) => x < left - 4 || x > left + 34));
  await p.mouse.click(free, e.y + 18);
  ok(n + 'a press beside the markers still opens the question for editing', (await p.locator('[data-question=l0] [data-open]').count()) === 1);
  await p.getByTestId('opinion-question-done').click();
  await p.getByTestId('entity-card-action').nth(1).focus();
  await p.keyboard.press('Enter');
  await p.waitForSelector('[data-testid=details] [data-testid=entity-card-title]');
  ok(n + 'a card opens them from the keyboard', (await name()).trim() === 'Alma Frost', await name());
  await close();

  // One alone
  for (const i of [1, 2, 3]) await p.getByTestId('compared-card').nth(i).getByRole('checkbox').click();
  ok(n + 'one alone is named so', (await title()) === 'Comparing 1 candidate', await title());
  ok(n + 'one alone is compared with the voter', (await p.getByTestId('comparison').count()) === 1 && (await order(p)).length > 20);
  await p.getByTestId('sort').click();
  ok(n + 'one alone has no order by difference', (await p.getByRole('menuitemradio').count()) === 3);
  await p.keyboard.press('Escape');
  await shot(p, `${size}-one`);
  await scan(p, n + 'one alone');
  await p.getByTestId('compared-card').first().getByRole('checkbox').click();
  ok(n + 'none: asks for one', (await p.getByText('Choose at least one').count()) === 1);
  await p.getByTestId('compared-card').first().getByRole('checkbox').click();

  // The parties, then the region with its one party
  await p.locator('[role=tab]').nth(1).click();
  ok(n + 'the comparison stays on another tab', (await p.getByTestId('area').getAttribute('data-view')) === 'comparison' && (await p.getByTestId('compared-card').count()) === 2);
  await p.getByRole('button', { name: /City elections/ }).first().click().catch(() => {});
  await p.getByText('Regional elections', { exact: false }).first().click();
  ok(n + 'the region has its own bookmarks and questions', (await tabsOf(p)).join() === 'Candidates 3,Parties 1' && (await order(p)).length < byCategory.length, [await tabsOf(p), (await order(p)).length]);
  await shot(p, `${size}-region`);
  const alone = await p.getByTestId('comparing').boundingBox();
  ok(n + 'the box keeps the width of the tabs elsewhere too', alone.width >= (await p.locator('[role=tablist]').first().boundingBox()).width - 1, alone);
  await p.getByTestId('close-comparison').click();
  ok(n + 'back to the list', (await p.getByTestId('area').getAttribute('data-view')) === 'list');
  await p.getByRole('button', { name: /^Bookmark / }).first().click();
  ok(n + 'a removed bookmark lowers the count and stays in the list', (await tabsOf(p)).join() === 'Candidates 3,Parties 0' && (await p.getByTestId('entity-card').count()) === 1, await tabsOf(p));
  await p.context().close();
}

/** Adding more from the popup, from the comparison and from the end of the list, in the operator's look. */
async function adding(b, size, knobs = {}, context = {}) {
  const n = `add ${size}${knobs.added ? ' ' + knobs.added : ''}${context.colorScheme ? ' dark' : ''}: `;
  const p = await open(b, size, { colours: 'inverted', card: 'vertical', chosen: 'white', ...knobs }, { hasTouch: size === 'phone', ...context });
  const title = async () => (await p.locator('#comparing').innerText()).trim();
  const focused = () => p.evaluate(() => [document.activeElement.dataset.testid, document.activeElement.getAttribute('aria-label')].join('|'));
  const opened = () => p.waitForFunction(() => document.activeElement.dataset.testid === 'add-status');
  const rows = p.getByTestId('add-row');
  const names = async () => (await rows.locator('h3').allInnerTexts()).map((s) => s.trim());

  // The end of the list
  const [clear, more] = await Promise.all(['clear', 'add-more'].map((id) => p.getByTestId(id).boundingBox()));
  const list = await p.getByTestId('entity-list').boundingBox();
  ok(n + 'clear is on the left and add on the right, in one row', Math.abs(clear.y - more.y) < 1 && Math.abs(clear.x - list.x) < 2 && Math.abs(more.x + more.width - list.x - list.width) < 2, [clear, more, list]);
  const gaps = await p.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=entity-list] [data-testid=entity-card]')].map((e) => e.getBoundingClientRect()), end = document.querySelector('[data-testid=list-end]').getBoundingClientRect(); return [c[1].top - c[0].bottom, end.top - c.at(-1).bottom]; });
  ok(n + 'the buttons are as far from the last card as the cards from each other', Math.abs(gaps[0] - gaps[1]) < 1, gaps);
  const icon = await p.locator('h1 svg').boundingBox(), h1 = await p.locator('h1').boundingBox();
  ok(n + 'the heading starts with the icon', icon.x < SIZES[size].width / 2 && icon.y >= h1.y - 2 && icon.y + icon.height <= h1.y + h1.height + 4, [icon, h1]);
  await p.getByTestId('add-more').click();
  await opened();
  const bookmarked = (await p.getByTestId('entity-card').locator('h3').allInnerTexts()).slice(0, 4).map((s) => s.trim());
  const before = await names();
  ok(n + 'those bookmarked are not listed', before.length > 5 && !before.some((x) => bookmarked.includes(x)), [bookmarked, before]);
  const scores = (await rows.getByTestId('match-score').allInnerTexts()).map((s) => parseInt(s));
  ok(n + 'best match first', scores.length === before.length && scores.every((x, i) => !i || x <= scores[i - 1]), scores);
  await shot(p, `add-${size}${knobs.added ?? ''}${context.colorScheme ?? ''}`, false);
  await scan(p, n + 'popup');
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('[data-testid=add-row]'));
  ok(n + 'closing returns the focus to the button', (await focused()).startsWith('add-more'), await focused());

  // The comparison
  await p.getByTestId('toggle').click();
  const cards = p.getByTestId('compared-card');
  const add = p.getByTestId('comparing').getByTestId('add-more');
  const [last, own] = [await cards.last().boundingBox(), await add.boundingBox()];
  ok(n + 'the button is a card after the others', Math.abs(own.width - last.width) < 3 && (own.x > last.x || own.y > last.y) && own.height >= 100, [last, own]);
  await cards.nth(1).getByRole('checkbox').click();
  await shot(p, `add-card-${size}${knobs.add ?? ''}${context.colorScheme ?? ''}`, false);
  await scan(p, n + 'comparison');
  await add.click();
  await opened();
  const [first, second, third] = await names();
  await rows.nth(0).click();
  if (knobs.added === 'stay') {
    ok(n + 'the added one stays, checked', (await names())[0] === first && (await p.getByTestId('add-one').first().getAttribute('aria-pressed')) === 'true');
    await p.getByTestId('add-one').first().click();
    ok(n + 'a second press takes it back', (await p.getByTestId('add-one').first().getAttribute('aria-pressed')) === 'false' && (await p.getByTestId('add-status').innerText()).includes('removed'));
    await p.getByTestId('add-one').first().click();
  } else {
    await p.waitForFunction((x) => !document.querySelector('[data-testid=add-list]').textContent.includes(x), first);
    ok(n + 'the added one leaves, and the focus is on the next', (await names())[0] === second && (await focused()) === `add-one|Add ${second}`, [await names(), await focused()]);
  }
  ok(n + 'the popup tells what happened', (await p.getByTestId('add-status').innerText()).trim() === `${first} added. Comparing 4 candidates.`, await p.getByTestId('add-status').innerText());
  const height = () => p.locator('[data-testid=add-dialog] .modal-box').evaluate((e) => e.getBoundingClientRect().height);
  const tall = await height();
  await p.getByTestId('entity-list-search').locator('input').fill(third.split(' ')[0]);
  await p.waitForFunction((x) => [...document.querySelectorAll('[data-testid=add-row] h3')].every((e) => e.textContent.includes(x)), third.split(' ')[0]);
  ok(n + 'the search narrows the list, and the popup keeps its size', (await names()).includes(third) && Math.abs((await height()) - tall) < 1, await names());
  await shot(p, `add-search-${size}${knobs.added ?? ''}${context.colorScheme ?? ''}`, false);
  await p.getByRole('button', { name: `Add ${third}` }).press('Enter');
  await p.getByTestId('entity-list-search').locator('input').fill('xyzzy');
  await p.waitForFunction(() => !document.querySelector('[data-testid=add-row]'));
  ok(n + 'a search without results says so', (await p.getByTestId('add-dialog').innerText()).match(/no /i), await p.getByTestId('add-dialog').innerText());
  await p.getByTestId('add-done').click();
  await p.waitForFunction(() => !document.querySelector('[data-testid=add-list]'));
  ok(n + 'both are compared, the one left out still is not', (await title()) === 'Comparing 5 candidates' && (await cards.count()) === 6, await title());
  ok(n + 'the focus is back on the card', (await focused()).startsWith('add-more') && (await p.evaluate(() => !!document.activeElement.closest('[data-testid=comparing]'))), await focused());
  ok(n + 'they are bookmarked', (await tabsOf(p))[0] === 'Candidates 6', await tabsOf(p));
  ok(n + 'no sideways overflow', (await overflow(p)) <= 0);
  await shot(p, `add-after-${size}`, false);
  await p.context().close();
}

/** Everyone added: the buttons go. */
async function addAll(b) {
  const p = await open(b, 'desktop', { colours: 'inverted', card: 'vertical', chosen: 'white' });
  await p.locator('[role=tab]').nth(1).click();
  await p.getByTestId('toggle').click();
  await p.getByTestId('comparing').getByTestId('add-more').click();
  await p.waitForSelector('[data-testid=add-row]');
  // Each has gone before the next is pressed
  for (let left = await p.getByTestId('add-row').count(); left > 0; left--) {
    await p.getByTestId('add-one').first().click();
    await p.waitForFunction((k) => document.querySelectorAll('[data-testid=add-row]').length < k, left);
  }
  ok('add all: the popup says that no one is left', (await p.getByText('All parties are in your bookmarks.').count()) === 1);
  await shot(p, 'add-all', false);
  await p.getByTestId('add-done').click();
  ok('add all: then there is no button', !(await p.getByTestId('add-more').count()));
  ok('add all: the focus is not lost', (await p.evaluate(() => document.activeElement !== document.body)), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 100)));
}

/** Clearing empties the list at once, and without bookmarks each tab only offers to add some. */
async function empty(b, size, context = {}) {
  const n = `empty ${size}${context.colorScheme ? ' dark' : ''}: `;
  const look = { colours: 'inverted', card: 'vertical', chosen: 'white' };
  const p = await open(b, size, look, context);
  const texts = async () => (await p.getByTestId('list-end').locator('button').allInnerTexts()).map((s) => s.trim()).join();
  const isEmpty = async () => !(await p.getByTestId('entity-card').count()) && !(await p.getByTestId('toggle').count()) && (await texts()) === 'Add bookmarks';
  const add = async (k) => { await p.getByTestId('add-more').click(); await p.waitForSelector('[data-testid=add-row]'); for (let i = 0; i < k; i++) { await p.getByTestId('add-one').first().click(); await p.waitForTimeout(50); } await p.getByTestId('add-done').click(); await p.waitForFunction(() => !document.querySelector('[data-testid=add-list]')); };
  await add(1);
  ok(n + 'five before clearing', (await p.getByTestId('entity-card').count()) === 5);
  await p.getByTestId('clear').click();
  ok(n + 'clearing takes away those from before and those added', await isEmpty(), [await p.getByTestId('entity-card').count(), await texts()]);
  ok(n + 'the tabs stay, with zeros', (await tabsOf(p)).join() === 'Candidates 0,Parties 0', await tabsOf(p));
  ok(n + 'the focus is on the button that adds', (await p.evaluate(() => document.activeElement.dataset.testid)) === 'add-more');
  const [button, tabs] = [await p.getByTestId('add-more').boundingBox(), await p.locator('[role=tablist]').first().boundingBox()];
  ok(n + 'the button is in the middle', Math.abs(button.x + button.width / 2 - tabs.x - tabs.width / 2) < 2, [button, tabs]);
  await shot(p, `empty-${size}${context.colorScheme ?? ''}`, false);
  await scan(p, n + 'page');
  await p.locator('[role=tab]').nth(1).click();
  ok(n + 'the other tab is the same', await isEmpty());
  await add(2);
  ok(n + 'the first ones are added from here', (await tabsOf(p)).join() === 'Candidates 0,Parties 2' && (await p.getByTestId('entity-card').count()) === 2 && (await texts()) === 'Clear bookmarks,Add more' && (await p.getByTestId('toggle').count()) === 1, [await tabsOf(p), await texts()]);
  ok(n + 'the focus is back on the button', (await p.evaluate(() => document.activeElement.dataset.testid)) === 'add-more');
  await p.getByTestId('entity-bookmark').first().click();
  await p.getByTestId('entity-bookmark').nth(1).click();
  ok(n + 'one removed by its own button', (await tabsOf(p))[1] === 'Parties 0' && (await texts()) === 'Add bookmarks', [await tabsOf(p), await texts()]);
  await p.context().close();
}

/** The pill of the order fades as its section folds, and as it opens. */
async function pillFades(b) {
  const p = await open(b, 'desktop', { card: 'vertical' }, { reducedMotion: 'no-preference' });
  await p.getByTestId('toggle').click();
  const watch = () => p.evaluate(async () => {
    document.querySelector('[data-testid=section-opinions]').click();
    const seen = [];
    for (const end = performance.now() + 400; performance.now() < end; ) { await new Promise(requestAnimationFrame); const e = document.querySelector('[data-testid=sort]')?.parentElement.parentElement; seen.push(e ? Number(getComputedStyle(e).opacity) : -1); }
    return seen;
  });
  const [out, back] = [await watch(), await watch()];
  const between = (l) => l.some((x) => x > 0 && x < 1);
  ok('the pill fades out and in', between(out) && out.at(-1) === -1 && between(back) && back.at(-1) === 1, [out.slice(0, 12), back.slice(0, 12)]);
}

async function options(b) {
  await Promise.all([
    adding(b, 'desktop'), adding(b, 'phone'), adding(b, 'phone', { added: 'stay', add: 'dashed' }), adding(b, 'desktop', { add: 'dashed' }, { colorScheme: 'dark' }), addAll(b), pillFades(b), empty(b, 'desktop'), empty(b, 'phone'), empty(b, 'desktop', { colorScheme: 'dark' }),
    ...['outline', 'none'].flatMap((box) => [['desktop', 'shade'], ['phone', 'white']].map(async ([size, chosen]) => {
      const n = `box ${box} ${size}: `;
      const p = await open(b, size, { box, chosen, card: size === 'phone' ? 'vertical' : 'row' });
      await p.getByTestId('toggle').click();
      await p.getByTestId('compared-card').nth(1).getByRole('checkbox').click();
      await p.mouse.move(0, 0);
      await p.waitForTimeout(250);
      const [bg, line] = await p.getByTestId('comparing').evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopWidth]);
      ok(n + 'as asked', bg === 'rgba(0, 0, 0, 0)' && line === (box === 'outline' ? '1px' : '0px'), [bg, line]);
      const lost = await p.getByTestId('compared-card').evaluateAll((l) => l.filter((e) => getComputedStyle(e).borderTopColor === 'rgb(255, 255, 255)').length);
      ok(n + 'every card shows on the white page', !lost, lost);
      ok(n + 'no sideways overflow', (await overflow(p)) <= 0);
      await shot(p, `box-${box}-${size}`, false);
      await scan(p, n + 'comparison');
    })),
    ...[['desktop', {}], ['phone', { saved: 'many' }], ['phone', { chosen: 'primary' }], ['desktop', { chosen: 'white' }, { colorScheme: 'dark' }]].map(async ([size, knobs, context], i) => {
      const n = `vertical ${i} ${size}: `;
      const p = await open(b, size, { card: 'vertical', ...knobs }, context);
      await p.getByTestId('toggle').click();
      const cards = p.getByTestId('compared-card');
      const boxes = await cards.evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.top].map(Math.round); }));
      ok(n + 'the cards are small and share rows', boxes.every(([w, h]) => w <= 110 && h <= 170) && boxes[0][2] === boxes[2][2], boxes);
      ok(n + 'no portrait and no score', !(await cards.locator('img, figure, [data-testid=match-score]').count()) && (await cards.first().innerText()).includes('HP'), await cards.first().innerText());
      ok(n + 'no sideways overflow', (await overflow(p)) <= 0);
      await cards.nth(1).getByRole('checkbox').click();
      await shot(p, `vertical-${i}`, false);
      await scan(p, n + 'comparison');
      await cards.nth(1).click({ position: { x: 5, y: 5 } });
      await p.waitForSelector('[data-testid=details] [data-testid=entity-card-title]');
      ok(n + 'the whole card opens the details', (await p.locator('[data-testid=details] [data-testid=entity-card-title]').first().innerText()).trim() === 'Alma Frost');
      await p.waitForTimeout(400);
      await shot(p, `vertical-${i}-details`, false);
    }),
    (async () => {
      const p = await open(b, 'desktop', { chosen: 'primary', saved: 'many' });
      await p.getByTestId('toggle').click();
      await p.getByTestId('compared-card').nth(1).getByRole('checkbox').click();
      ok('nine: no sideways overflow of the page', (await overflow(p)) <= 0);
      await shot(p, 'nine-primary');
      await scan(p, 'nine, chosen in the primary colour');
    })(),
    (async () => {
      const p = await open(b, 'phone', { saved: 'many' });
      await p.getByTestId('toggle').click();
      ok('nine on a phone: no sideways overflow of the page', (await overflow(p)) <= 0);
      await shot(p, 'nine-phone');
    })(),
    ...['desktop', 'phone'].map(async (size) => {
      const p = await open(b, size, { colours: 'inverted', card: 'vertical', chosen: 'white' });
      if (size === 'phone') {
        await p.getByTestId('share-menu').click();
        ok('phone: one button opens the three ways to share', (await p.getByRole('menuitem').count()) === 3);
        await shot(p, 'share-menu', false);
        await scan(p, 'share menu');
        await p.keyboard.press('Escape');
      }
      const [intro, area, card] = await Promise.all(['intro', 'area', 'entity-card'].map((id) => p.getByTestId(id).first().evaluate((e) => getComputedStyle(e).backgroundColor)));
      ok(`inverted ${size}: the intro and the cards are tinted, the list is white`, intro === card && area === 'rgb(255, 255, 255)' && intro !== area, [intro, area, card]);
      await shot(p, `inverted-${size}-list`);
      await scan(p, `inverted ${size} list`);
      await p.getByTestId('toggle').click();
      await p.getByTestId('compared-card').nth(1).getByRole('checkbox').click();
      await shot(p, `inverted-${size}-comparison`, false);
      await scan(p, `inverted ${size} comparison`);
    }),
    ...['desktop', 'phone'].map(async (size) => {
      const p = await open(b, size, { chosen: size === 'phone' ? 'primary' : 'shade' }, { colorScheme: 'dark' });
      await scan(p, `dark ${size} list`);
      await p.getByTestId('toggle').click();
      await p.getByTestId('compared-card').nth(1).getByRole('checkbox').click();
      await shot(p, `dark-${size}`);
      await scan(p, `dark ${size} comparison`);
    }),
    (async () => {
      const p = await open(b, 'phone', { menu: 'device', saved: 'one' });
      ok('one type: a tab for the other too', (await tabsOf(p)).join() === 'Candidates 1,Parties 0', await tabsOf(p));
      await p.getByTestId('toggle').click();
      await p.getByTestId('sort').selectOption('distance');
      ok("the device's picker orders too", !(await headings(p)).length);
      await scan(p, "the device's picker");
    })()
  ]);
}

(async () => {
  const b = await chromium.launch();
  const parts = { desktop: () => walk(b, 'desktop'), phone: () => walk(b, 'phone'), options: () => options(b) };
  const names = process.argv[2] ? [process.argv[2]] : Object.keys(parts);
  await Promise.all(names.map((name) => parts[name]().catch((e) => ok(`${name} ran to its end`, false, (e.stack ?? e.message).slice(0, 2500)))));
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
