/* Usage: node checks.cjs. ONLY=moves leaves out the speed, SPEED=80,640 measures it alone. Drives the built page: whether cards move for each kind of list, what is kept, reduced motion, and speed with the processor slowed 4x. */
const { chromium } = require('playwright');
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, x));
const RADIO = 'section input[type=radio]';
(async () => {
  const b = await chromium.launch();
  const open = async (knobs, { rate = 1, ...options } = {}) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 }, ...options });
    await c.addInitScript((k) => { localStorage.setItem('openvaa-moving-list-test-bed-2-knobs', JSON.stringify(k)); window.anims = 0; const o = Element.prototype.animate; Element.prototype.animate = function (k, t) { if ((t?.duration ?? t) > 0) window.anims++; return o.call(this, k, t); }; }, knobs);
    const p = await c.newPage();
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('[data-testid=entity-card]');
    await p.waitForTimeout(500);
    if (rate > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate });
    return p;
  };
  /** Presses the radio button and follows every frame of the next second and a half. */
  const press = async (p, n, ms = 1500) => {
    const radio = p.locator(RADIO).nth(n);
    await radio.scrollIntoViewIfNeeded();
    const y = await p.evaluate(() => scrollY);
    await p.evaluate((ms) => {
      const cards = () => [...document.querySelectorAll('[data-testid=entity-list] [class*=contain-intrinsic]')];
      const first = new Map(cards().map((e) => [e, e.getBoundingClientRect().top]));
      window.f = []; window.anims = 0; window.ev = null;
      new PerformanceObserver((l, o) => { for (const e of l.getEntries()) if (e.name === 'click') { window.ev = e.duration; o.disconnect(); } }).observe({ type: 'event', durationThreshold: 16 });
      addEventListener('click', () => {
        const t0 = performance.now();
        const order = () => document.querySelector('[data-testid=entity-list]').innerText.length + cards().slice(0, 6).map((e) => e.querySelector('[data-testid=entity-card-title]').textContent).join();
        const was = order(); let changed = 0;
        (function look() {
          const t = performance.now() - t0;
          if (!changed && order() !== was) changed = t;
          const seen = cards().slice(0, 12);
          window.f.push({ t, changed, between: seen.filter((e) => e.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 0)).length, first: first.size });
          if (t < ms) requestAnimationFrame(look);
        })();
      }, { capture: true, once: true });
    }, ms);
    await radio.click();
    await p.waitForTimeout(ms + 200);
    return p.evaluate((y) => {
      const at = window.f.find((x) => x.changed)?.changed ?? null;
      const during = window.f.filter((x) => at !== null && x.t >= at && x.t < at + 600);
      const gaps = during.slice(1).map((x, i) => x.t - during[i].t);
      return { list: at && Math.round(at), touch: window.ev, moving: Math.max(...window.f.map((x) => x.between)), anims: window.anims, worstFrame: Math.round(Math.max(0, ...gaps)), frames: during.length, kept: scrollY === y };
    }, y);
  };
  const picks = [0, 4, 7, 1, 13, 10];
  const med = (a) => a.toSorted((x, y) => x - y)[a.length >> 1];

  if (!process.env.SPEED) await Promise.all([
    ...['today', 'paged', 'flat'].map(async (list) => {
      const p = await open({ list });
      const r = [];
      for (const n of picks.slice(0, 3)) r.push(await press(p, n));
      const moved = r.some((x) => x.moving > 0);
      ok(`${list}: cards ${list === 'today' ? 'do not move (the fault)' : 'move'}`, list === 'today' ? !moved : moved, JSON.stringify(r));
      ok(`${list}: scroll kept`, r.every((x) => x.kept));
    }),
    (async () => {
      const p = await open({}, { reducedMotion: 'reduce' });
      ok('reduced motion: nothing moves', (await press(p, 0)).moving === 0);
    })(),
    (async () => {
      const p = await open({});
      await press(p, 0);
      ok('no sideways overflow', (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      await p.getByTestId('entity-list-show-more').click(); await p.waitForTimeout(700);
      const before = await p.locator('[data-card]').count();
      await press(p, 4);
      ok('the number shown is kept', before > 50 && (await p.locator('[data-card]').count()) === before, before);
    })()
  ]);
  // Cards that enter or leave: every one in view starts or ends below the screen
  if (!process.env.SPEED) await Promise.all([['640', {}], ['640', { reducedMotion: 'reduce' }]].map(async ([count, options]) => {
    const p = await open({ count }, options);
    const name = options.reducedMotion ? 'reduced motion: ' : '';
    const r = await p.evaluate(async () => {
      const wait = (ms) => new Promise((f) => setTimeout(f, ms));
      const all = () => [...document.querySelectorAll('[data-card]')];
      const radios = [...document.querySelectorAll('section input[type=radio]')];
      const out = { entered: [], left: [], stuck: 0, extra: 0 };
      for (const n of [0, 4, 7, 13, 1, 10]) {
        const before = new Set(all()), wasIn = new Set(all().filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }));
        const path = new Map(); let on = true;
        radios[n].click();
        (function look() { for (const e of all()) { if (!path.has(e)) path.set(e, []); path.get(e).push(Math.round(e.getBoundingClientRect().top)); } if (on) requestAnimationFrame(look); })();
        await wait(900); on = false;
        const now = new Set(all());
        for (const [e, y] of path) {
          const changed = y.findIndex((v, i) => i && v !== y[i - 1]);
          if (!before.has(e) && now.has(e) && y.at(-1) < innerHeight && y.at(-1) > -100) out.entered.push([y[0], y.at(-1), new Set(y).size]);
          if (before.has(e) && !now.has(e) && wasIn.has(e)) out.left.push([y[0], y.at(-1), changed, new Set(y.slice(changed)).size]);
        }
        out.extra = Math.max(out.extra, now.size - 50);
        out.stuck += document.getAnimations().length;
      }
      out.height = innerHeight;
      const s = document.querySelector('input[type=search]'); s.value = 'sofia'; s.dispatchEvent(new Event('input', { bubbles: true })); await wait(60);
      out.moving = document.getAnimations().filter((a) => a.playState === 'running' && !a.effect.target.closest('[data-card]')?.isSameNode(a.effect.target) === false).length;
      out.found = all().length;
      return out;
    });
    const h = r.height;
    if (options.reducedMotion) ok('reduced motion: cards enter and leave at once', r.left.every((x) => x[3] <= 3) && r.entered.every((x) => x[2] <= 3), JSON.stringify(r));
    else {
      ok('cards enter from below the screen', r.entered.length > 0 && r.entered.every((x) => x[0] >= h - 60), JSON.stringify(r.entered));
      ok('cards leave below the screen', r.left.length > 0 && r.left.every((x) => x[1] >= h - 60), JSON.stringify(r.left));
    }
    ok(`${name}nothing is left behind`, r.stuck === 0 && r.extra === 0, `${r.stuck} ${r.extra}`);
    ok(`${name}a search leaves no card behind`, r.found > 0 && r.found < 50, `${r.found} found, ${r.moving} cards moving`);
  }));
  // Speed is measured one page at a time, so that the pages do not slow each other
  for (const count of process.env.SPEED?.split(',') ?? (process.env.ONLY === 'moves' ? [] : ['80', '640']))
    for (const [name, k] of [['today', { list: 'today' }], ['flat, all move', { list: 'flat', animate: 'all' }], ['flat, in view', { list: 'flat', animate: 'view' }]]) {
      const p = await open({ ...k, count }, { rate: 4, viewport: { width: 390, height: 844 } });
      const r = [];
      for (const n of picks.slice(0, 5)) r.push(await press(p, n, 1300));
      const l = r.filter((x) => x.list);
      console.log(`4x ${count} ${name}: choice ${med(r.map((x) => x.touch ?? 0))} ms, list ${med(l.map((x) => x.list))} ms (worst ${Math.max(...l.map((x) => x.list))}), longest frame of a move ${med(l.map((x) => x.worstFrame))} ms, frames in 600 ms ${med(l.map((x) => x.frames))}, animations ${med(l.map((x) => x.anims))}, n ${l.length}`);
      await p.context().close();
    }
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
