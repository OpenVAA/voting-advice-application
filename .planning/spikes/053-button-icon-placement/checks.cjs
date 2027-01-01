/* Usage: node checks.cjs [shots-dir]. Drives the built page: what each place gains or loses, that nothing is cut or overflows, axe, and every option once. */
const { chromium } = require('playwright');
const fs = require('fs');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../..', __dirname + '/../../../tests'] }), 'utf8');
const shots = process.argv[2];
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, x));
(async () => {
  const b = await chromium.launch();
  const run = async (name, knobs, { list, scan } = {}) => {
    const c = await b.newContext({ viewport: { width: 1360, height: 900 } });
    await c.addInitScript((k) => localStorage.setItem('openvaa-button-test-bed-2-knobs', JSON.stringify(k)), knobs);
    const p = await c.newPage();
    p.on('pageerror', (e) => ok(`${name}: no page error`, false, e.message.slice(0, 300)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('[data-side] .btn');
    await p.waitForTimeout(400);
    const seen = await p.evaluate(() => {
      const out = [];
      for (const s of document.querySelectorAll('[data-case]')) {
        const title = s.dataset.case;
        const pane = s.querySelector('[data-side=new]');
        const today = s.querySelector('[data-side=today]');
        const cut = (q) => (q ? [...q.querySelectorAll('.btn')].filter((e) => { const r = e.getBoundingClientRect(), o = q.getBoundingClientRect(); return r.left < o.left - 1 || r.right > o.right + 1; }).length : 0);
        const side = (e) => { const i = e.querySelector('svg')?.getBoundingClientRect(), l = e.querySelector('.uc-first')?.getBoundingClientRect(); return !i || !l ? '-' : i.bottom <= l.top + 2 ? 'above' : i.left < l.left ? 'before' : 'after'; };
        const gap = (e) => { const i = e.querySelector('svg')?.getBoundingClientRect(), l = e.querySelector('.uc-first')?.getBoundingClientRect(); return !i || !l ? null : Math.round(Math.max(i.left - l.right, l.left - i.right)); };
        const small = pane ? [...pane.querySelectorAll('.btn')].filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).length : 0;
        out.push({ title, diff: s.querySelector('[data-diff]')?.textContent ?? '', cutNew: cut(pane), cutToday: cut(today), small, n: pane ? [...pane.querySelectorAll('.btn')].map((e) => side(e) + ':' + gap(e)) : [] });
      }
      return out;
    });
    if (list) for (const s of seen) console.log(`   ${s.title}${s.diff}  [${s.n}]`);
    const cut = seen.filter((s) => s.cutNew);
    ok(`${name}: nothing sticks out`, !cut.length, cut.map((s) => `${s.title} (new ${s.cutNew}, today ${s.cutToday})`).join('; '));
    ok(`${name}: targets of 44 px`, !seen.some((s) => s.small), seen.filter((s) => s.small).map((s) => `${s.title} ${s.small}`).join('; '));
    if (scan) {
      await p.addScriptTag({ content: axe });
      const r = await p.evaluate(() => axe.run('main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
      ok(`${name}: axe`, !r.violations.length, r.violations.map((v) => `\n   ${v.id} x${v.nodes.length} ${v.nodes[0].html.slice(0, 160)}`).join(''));
    }
    if (shots) for (const app of name === 'defaults' ? ['voter', 'contestant', 'admin', 'states'] : [null]) {
      if (app) { await p.locator('[data-knob=app]').selectOption(app); await p.waitForTimeout(250); }
      await p.screenshot({ path: `${shots}/${name.replaceAll(' ', '-')}${app ? '-' + app : ''}.png`, fullPage: true });
    }
    await c.close();
  };
  await Promise.all([
    run('defaults', {}, { list: true, scan: true }),
    run('320', { width: '320' }),
    run('476', { width: '476' }),
    run('640', { width: '640' }),
    run('beside', { background: 'beside' }, { scan: true }),
    run('text full', { textOnly: 'full' }),
    run('centre', { align: 'centre' }),
    run('unedited', { edits: 'asis' }),
    run('rtl', { dir: 'rtl' }),
    run('dark', { theme: 'dark' }, { scan: true })
  ]);
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
