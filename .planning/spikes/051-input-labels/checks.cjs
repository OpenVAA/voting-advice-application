// Drives the built test bed: a screenshot of every view, sideways overflow, errors in the console and axe. Usage: node checks.cjs [folder]
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2] ?? path.join(__dirname, 'shots');
const axe = require.resolve('axe-core', { paths: [path.join(__dirname, '../../..'), path.join(__dirname, '../../../tests')] });
const VIEWS = ['Sign-in', 'Candidate', 'Party', 'Other pages', 'Admin App', 'Lists', 'All kinds'];
(async () => {
  const browser = await chromium.launch();
  let failed = false;
  for (const [name, width] of [['wide', 1280], ['phone', 360]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('pageerror', (e) => ((failed = true), console.log(name, 'error', e.message.slice(0, 300))));
    page.on('console', (m) => m.type() === 'error' && ((failed = true), console.log(name, 'console', m.text().slice(0, 300))));
    await page.goto('file://' + path.join(__dirname, 'dist/index.html'));
    await page.addScriptTag({ path: axe });
    for (const view of VIEWS) {
      await page.getByRole('navigation').getByRole('button', { name: view, exact: true }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${name}-${view.replaceAll(' ', '-')}.png`, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const found = await page.evaluate(() => axe.run('[data-version="new"]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)));
      if (over > 0 || found.length) failed = true;
      console.log(name, view, 'overflow', over, 'axe', found.length ? found : 'ok');
    }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
