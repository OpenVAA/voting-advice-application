/* Usage: node checks.cjs. LOOK=wheel or LOOK=strip leaves out the speed, SPEED=1 measures it alone. Drives the built page: the text is the true score at every frame, the wheels end on it, nothing is left behind, the cards still slide, reduced motion, a turn that starts in another, and speed with the processor slowed 4x. */
const { chromium } = require('playwright');
let bad = 0;
const ok = (n, c, x = '') => (c || bad++, console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x));
(async () => {
  const b = await chromium.launch();
  const open = async (knobs, { rate = 1, ...options } = {}) => {
    const c = await b.newContext({ viewport: { width: 1360, height: 900 }, ...options });
    await c.addInitScript((k) => localStorage.setItem('openvaa-rotating-scores-test-bed-1-knobs', JSON.stringify(k)), knobs);
    const p = await c.newPage();
    p.on('pageerror', (e) => ok('no page error', false, e.message.slice(0, 300)));
    await p.goto('file://' + __dirname + '/dist/index.html');
    await p.waitForSelector('[data-testid=match-score]');
    await p.waitForTimeout(400);
    if (rate > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate });
    return p;
  };
  /** Presses answers and reads every frame: what the layer shows in its middle line, and the text. */
  const follow = (p, picks, wait) => p.evaluate(async ({ picks, wait }) => {
    const pause = (ms) => new Promise((f) => setTimeout(f, ms));
    const radios = [...document.querySelectorAll('section input[type=radio]')];
    const out = { turning: 0, cards: 0, wrongText: [], wrongEnd: [], left: 0, frames: [], jump: 0, hidden: 0 };
    /** The digits in the middle of the window, one from each wheel. On a drum the one in front is the largest. */
    const seen = (layer) => {
      const box = layer.getBoundingClientRect(), mid = (box.top + box.bottom) / 2;
      return [...layer.children].map((w) => {
        if (w.dataset.digit !== undefined) return w.dataset.digit;
        const near = [...w.firstChild.children].map((f) => { const r = f.getBoundingClientRect(); return [Math.abs((r.top + r.bottom) / 2 - mid), f.dataset.digit, r.height]; }).filter((x) => x[0] < 6 && x[2] > 8).sort((x, y) => y[2] - x[2])[0];
        return near ? near[1] : '';
      }).join('');
    };
    for (const n of picks) {
      let on = true, last = performance.now();
      const ends = new Map();
      radios[n].click();
      await null;
      (function look() {
        const now = performance.now(); out.frames.push(now - last); last = now;
        const layers = [...document.querySelectorAll('[data-roll]')];
        out.turning = Math.max(out.turning, layers.length);
        out.cards = Math.max(out.cards, [...document.querySelectorAll('[data-card]')].filter((e) => e.getAnimations().some((a) => a.effect.getComputedTiming().duration > 1)).length);
        for (const l of layers) {
          if (!/^\d+%$/.test(l.parentElement.textContent)) out.wrongText.push(l.parentElement.textContent);
          ends.set(l, [seen(l), l.parentElement.textContent]);
        }
        if (on) requestAnimationFrame(look);
      })();
      await pause(wait); on = false;
      if (wait > 1000) for (const [shown, text] of ends.values()) if (shown !== text) out.wrongEnd.push(`${shown} for ${text}`);
    }
    await pause(1500);
    out.left = document.querySelectorAll('[data-roll]').length;
    out.hidden = [...document.querySelectorAll('[data-testid=match-score] > span')].filter((e) => e.style.opacity).length;
    out.frames.sort((x, y) => y - x);
    return out;
  }, { picks, wait });
  const picks = [0, 4, 7, 1, 13, 10];

  if (!process.env.SPEED) {
    for (const look of process.env.LOOK?.split(',') ?? ['wheel', 'strip'])
      for (const path of ['digits', 'count', 'step']) {
        const p = await open({ look, path });
        const r = await follow(p, picks, 1100);
        const n = `${look}, ${path}: `;
        ok(n + 'scores turn and cards slide', r.turning > 5 && r.cards > 5, JSON.stringify(r).slice(0, 300));
        ok(n + 'the text is always the true score', !r.wrongText.length, r.wrongText.slice(0, 5));
        ok(n + 'the wheels land on the score', !r.wrongEnd.length, `${r.wrongEnd.length}: ${r.wrongEnd.slice(0, 5)}`);
        ok(n + 'nothing is left behind', !r.left && !r.hidden, `${r.left} ${r.hidden}`);
        const q = await follow(p, picks, 180);
        ok(n + 'answers one on another leave nothing behind', q.turning > 5 && !q.left && !q.hidden, JSON.stringify(q).slice(0, 300));
        await p.context().close();
      }
    const p = await open({}, { reducedMotion: 'reduce' });
    const r = await follow(p, picks.slice(0, 2), 400);
    ok('reduced motion: nothing turns', r.turning === 0 && r.cards === 0, JSON.stringify(r).slice(0, 200));
    // A width of its own: a score of another length, and the start of a second turn where the first was
    const s = await open({ shown: 'quick' });
    ok('no sideways overflow', (await s.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  }
  if (!process.env.LOOK) for (const look of ['none', 'wheel', 'strip']) {
    const p = await open({ look, shown: 'list' }, { rate: 4, viewport: { width: 390, height: 844 } });
    const r = await follow(p, picks, 1100);
    console.log(`4x ${look}: longest frames ${r.frames.slice(0, 6).map(Math.round)} ms (the first of each answer is the new order), median ${Math.round(r.frames[r.frames.length >> 1])} ms, turning at once ${r.turning}`);
    await p.context().close();
  }
  await b.close();
  console.log(bad ? `${bad} FAILED` : 'all passed');
  process.exit(bad ? 1 : 0);
})();
