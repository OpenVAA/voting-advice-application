// Uses the built test bed as a person would: focus, dragging, Tab, removing. Usage: node interact.cjs [folder]
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const out = process.argv[2] ?? path.join(__dirname, 'shots');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { throw e; });
  await page.goto('file://' + path.join(__dirname, 'dist/index.html'));
  const view = (name) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();

  await view('Lists');
  await page.waitForTimeout(300);
  const list = (title) => page.locator('section.case', { has: page.getByRole('heading', { name: title, exact: true }) });
  const drag = async (handle, target) => {
    await handle.scrollIntoViewIfNeeded();
    const a = await handle.boundingBox();
    const b = await target.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 40, b.y + b.height - 4, { steps: 8 });
    await page.screenshot({ path: `${out}/drag.png` });
    await page.mouse.up();
    await page.waitForTimeout(50);
  };
  // Choose several: drag the first below the third
  const several = list('Choose several');
  const chosen = () => several.getByTestId('input-option-selected').allTextContents().then((x) => x.slice(0, 3));
  await drag(several.locator('[data-row-id]').first(), several.locator('[data-row]').nth(2));
  assert.deepEqual(await chosen(), ['English', 'Northern Sámi', 'Finnish']);
  await several.getByRole('combobox').first().click();
  await page.getByRole('option', { name: 'Swedish' }).click();
  assert.equal((await several.getByTestId('input-option-selected').allTextContents())[3], 'Swedish');

  // The last choice takes the combobox away and keeps focus in the list; taking one back brings it again
  const first = several.locator('[data-version="new"] > div > div').first();
  await first.getByRole('combobox').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await first.getByText('All selected', { exact: true }).waitFor();
  assert.equal(await first.getByRole('combobox').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.rowPart), 'remove');
  await page.keyboard.press('Enter');
  await first.getByRole('combobox').waitFor();

  // Several texts: dragging, the buttons while editing, and Tab to them
  const texts = list('Several short texts');
  const values = () => texts.getByTestId('multiple-text-row').evaluateAll((e) => e.slice(0, 3).map((x) => x.value));
  await drag(texts.locator('[data-row-id]').first(), texts.locator('[data-row]').nth(2));
  assert.deepEqual(await values(), ['Schools', 'Affordable housing', 'Public transport']);
  const second = texts.getByTestId('multiple-text-row').nth(1);
  const width = async () => (await second.boundingBox()).width;
  await page.evaluate(() => document.activeElement.blur());
  const idle = await width();
  await second.click();
  assert.ok((await width()) > idle + 100, 'the buttons make room');
  await list('Several short texts').screenshot({ path: `${out}/editing.png` });
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.rowPart), 'move-up');
  assert.equal(await width(), idle);
  assert.equal(await list('Several short texts in many languages').locator('[data-row-part^="move"], [data-row-part="remove"]').count(), 0);

  // Ranking: no Start over; the last ✕ brings back an empty ranking
  const ranking = list('Opinion question: rank them all');
  assert.equal(await ranking.getByText('Start over').count(), 0);
  while (await ranking.locator('[data-remove]').count()) await ranking.locator('[data-remove]').first().click();
  assert.equal(await ranking.locator('[data-pool-item]').count(), 4);

  // A picture opens larger and gives focus back, by Escape, the close button and a press outside; an empty one has a button with its text
  const pictures = list('Pictures and yes or no');
  await pictures.getByText('Add an image').waitFor();
  const thumb = pictures.getByTestId('input-image-open');
  const dialog = page.getByRole('dialog', { name: 'Portrait, locked' });
  for (const close of [() => page.keyboard.press('Escape'), () => dialog.getByRole('button', { name: 'Close' }).click(), () => page.mouse.click(20, 450)]) {
    await thumb.click();
    await dialog.waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/lightbox.png` });
    await close();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.testid), 'input-image-open');
  }
  await pictures.screenshot({ path: `${out}/pictures.png` });

  // The focus outline of every kind, and nothing after the last thing inside a field
  await view('All kinds');
  await page.waitForTimeout(300);
  const fields = page.locator('[data-version="new"]').nth(1);
  const ends = await page.locator('[data-testid="password-field-toggle"]').evaluate((b) => b.closest('.relative.z-3, .absolute').parentElement.getBoundingClientRect().right - b.getBoundingClientRect().right);
  assert.ok(ends <= 1, `space after the show button: ${ends}`);
  let i = 0;
  for (const sel of ['input[type=text]', 'input[type=password]', 'input[type=number]', 'textarea', '[role=combobox]', '[lang=fi]:is(textarea)', '[lang=fi]:is(input)']) {
    await fields.locator(sel).first().focus();
    const box = await fields.locator(sel).first().boundingBox();
    await page.screenshot({ path: `${out}/focus-${i++}.png`, clip: { x: box.x - 20, y: box.y - 40, width: box.width + 40, height: box.height + 90 } });
  }
  await browser.close();
  console.log('ok');
})();
