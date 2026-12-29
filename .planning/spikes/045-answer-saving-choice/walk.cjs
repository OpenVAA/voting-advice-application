// Walks the Voter App under each setting and checks where the answers are kept. Usage: node walk.cjs [a|b|results|election|rest]
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const OUT = __dirname + '/shots/';
const BASE = 'http://localhost:5173';
function settings(answerSaving, extra = {}) {
  const json = JSON.stringify({ answerSaving, analytics: { trackEvents: false }, ...extra });
  execFileSync('docker', ['exec', 'supabase_db_openvaa-local', 'psql', '-U', 'postgres', '-qc',
    `update app_settings set settings = settings || '${json}'::jsonb where project_id='00000000-0000-0000-0000-000000000001'`]);
}
const OFF = { prompt: 'never', saveByDefault: true, expireFrom: 'lastChange', expireAfterDays: 0 };
const sql = (q) => execFileSync('docker', ['exec', 'supabase_db_openvaa-local', 'psql', '-U', 'postgres', '-qAtc', q]).toString().trim();
const PROJECT = "project_id='00000000-0000-0000-0000-000000000001'";
let failures = 0;
function check(name, ok, detail = '') { if (!ok) failures++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail); }
const stored = (page) => page.evaluate(() => {
  const pick = (s) => Object.fromEntries(Object.keys(s).filter((k) => /^VoterContext-/.test(k)).map((k) => [k, s.getItem(k)]));
  return { device: pick(localStorage), session: pick(sessionStorage) };
});
const answersIn = (s) => { const v = s['VoterContext-answerStore']; if (!v) return 0; const p = JSON.parse(v); return Object.keys(p.data ?? p).length; };
async function toQuestions(page) {
  await page.goto(BASE + '/constituencies', { waitUntil: 'networkidle' });
  if (/elections/.test(page.url())) await page.getByTestId('voter-elections-continue').click();
  const sel = page.locator('[data-testid="voter-constituencies-list"] select').first();
  await page.waitForTimeout(800);
  if (await sel.count()) await sel.selectOption({ index: 1 });
  else { await page.locator('[data-testid="voter-constituencies-list"] input').first().click(); await page.getByRole('option').first().click(); }
  await page.getByTestId('voter-constituencies-continue').click();
  await page.waitForURL(/questions/);
  await page.locator('h1').first().waitFor();
  await page.waitForTimeout(900);
}
async function startAnswering(page) {
  await page.getByTestId('voter-questions-start').click();
  await page.waitForTimeout(900);
  const cat = page.getByTestId('voter-questions-category-start');
  if (await cat.count()) await cat.click();
  await page.getByTestId('voter-questions-heading').waitFor();
  await page.waitForTimeout(700);
}
async function answer(page) { await page.locator('[data-testid="voter-questions-input"] input[type=radio]').first().click({ force: true }); await page.waitForTimeout(1300); }
module.exports = { chromium, settings, OFF, check, stored, answersIn, toQuestions, startAnswering, answer, OUT, BASE, done: () => { console.log('failures', failures);  } };
if (require.main === module) (async () => {
  const browser = await chromium.launch();
  const VP = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
  const open = async (vp) => { const c = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 2 }); const p = await c.newPage(); p.on('pageerror', (e) => check('no page error', false, e.message)); return p; };
  const shot = (p, n) => p.screenshot({ path: OUT + n + '.png' });
  const only = process.argv[2];
  // Option A
  settings({ ...OFF, prompt: 'beforeQuestions', saveByDefault: false, expireAfterDays: 30 });
  for (const vp of only && only !== 'a' ? [] : ['phone', 'desktop']) {
    const p = await open(vp);
    await toQuestions(p);
    check(`A ${vp}: asks`, await p.getByTestId('voter-answer-saving-save').isVisible());
    await shot(p, `a-${vp}-1-ask`);
    await p.getByTestId(vp === 'phone' ? 'voter-answer-saving-dont-save' : 'voter-answer-saving-save').click();
    await p.waitForTimeout(700);
    check(`A ${vp}: focus on heading`, (await p.evaluate(() => document.activeElement?.tagName)) !== 'BODY');
    await shot(p, `a-${vp}-2-after`);
    await startAnswering(p); await answer(p);
    const s = await stored(p);
    check(`A ${vp}: answers kept where chosen`, vp === 'phone' ? answersIn(s.session) === 1 && !Object.keys(s.device).length : answersIn(s.device) === 1 && !answersIn(s.session), JSON.stringify(s));
    const url = p.url();
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    check(`A ${vp}: a reload keeps them, no second ask`, !(await p.getByTestId('voter-answer-saving-save').count()) && (vp === 'phone' ? answersIn((await stored(p)).session) : answersIn((await stored(p)).device)) === 1);
    const p2 = await p.context().newPage(); await p.close();
    await p2.goto(url, { waitUntil: 'networkidle' }); await p2.waitForTimeout(800);
    const asked = await p2.getByTestId('voter-answer-saving-save').count(); const s2 = await stored(p2);
    check(`A ${vp}: new tab`, vp === 'phone' ? asked === 1 && !answersIn(s2.device) && !answersIn(s2.session) : asked === 0 && answersIn(s2.device) === 1, asked + JSON.stringify(s2));
    if (vp === 'desktop') {
      await p2.getByTestId('nav-menu-toggle').click(); await p2.waitForTimeout(500); await shot(p2, 'a-desktop-3-menu');
      await p2.getByTestId('voter-nav-answer-saving').click(); await p2.waitForTimeout(300);
      const s3 = await stored(p2); check('A menu: moves answers off the device', answersIn(s3.session) === 1 && !Object.keys(s3.device).length, JSON.stringify(s3));
      check('A menu: stays open, switch off', (await p2.getByTestId('voter-nav-answer-saving').getAttribute('aria-checked')) === 'false'); await p2.getByTestId('voter-nav-answer-saving').click();
      await p2.waitForTimeout(300); check('A menu: moves them back', answersIn((await stored(p2)).device) === 1);
      await p2.evaluate(() => localStorage.setItem('VoterContext-answersChangedAt', JSON.stringify({ ...JSON.parse(localStorage.getItem('VoterContext-answersChangedAt')), data: { changedAt: Date.now() - 31 * 864e5, expiresAt: Date.now() - 864e5 } })));
      await p2.reload({ waitUntil: 'networkidle' }); await p2.waitForTimeout(800);
      const s4 = await stored(p2); check('expired after 31 days: removed and asked again', !answersIn(s4.device) && (await p2.getByTestId('voter-answer-saving-save').count()) === 1, JSON.stringify(s4));
    }
    await p2.context().close();
  }
  // Option B, both defaults
  for (const [name, saveByDefault] of only && only !== 'b' ? [] : [['off', false], ['on', true]]) {
    settings({ ...OFF, prompt: 'popup', saveByDefault, expireAfterDays: 30 });
    for (const vp of ['phone', 'desktop']) {
      const p = await open(vp);
      await toQuestions(p);
      const tip = p.getByTestId('voter-answer-saving-popup');
      check(`B ${name} ${vp}: popup opens`, await tip.isVisible());
      await shot(p, `b-${name}-${vp}-1-popup`);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); check(`B ${name} ${vp}: no sideways scroll`, !overflow);
      await startAnswering(p); await shot(p, `b-${name}-${vp}-2-question`);
      await answer(p);
      check(`B ${name} ${vp}: default place`, answersIn((await stored(p))[saveByDefault ? 'device' : 'session']) === 1, JSON.stringify(await stored(p)));
      check(`B ${name} ${vp}: the popup leaves the page usable`, await tip.isVisible());
      if (vp === 'phone') await p.getByTestId(saveByDefault ? 'voter-answer-saving-dont-save' : 'voter-answer-saving-save').click();
      else { await p.getByTestId('voter-answer-saving-popup-close').click(); await p.waitForTimeout(300); check(`B ${name} ${vp}: closes without a choice`, !(await tip.count()));
        await p.getByTestId('nav-menu-toggle').click(); await p.waitForTimeout(500); await shot(p, `b-${name}-${vp}-3-menu`); await p.getByTestId('voter-nav-answer-saving').click(); }
      await p.waitForTimeout(300); check(`B ${name} ${vp}: popup gone after the choice`, !(await tip.count()));
      const s = await stored(p); check(`B ${name} ${vp}: toggle moves answers`, answersIn(s[saveByDefault ? 'session' : 'device']) === 1 && !answersIn(s[saveByDefault ? 'device' : 'session']), JSON.stringify(s));
      await p.context().close();
    }
  }
  // The clear button on the results page, and the privacy page's text
  settings({ ...OFF, prompt: 'beforeQuestions', saveByDefault: false, expireAfterDays: 30 });
  for (const vp of only && only !== 'results' ? [] : ['phone', 'desktop']) {
    const p = await open(vp);
    const clear = p.getByTestId('voter-results-clear-answers');
    await toQuestions(p);
    await p.getByTestId('voter-answer-saving-save').click(); await p.waitForTimeout(700);
    await p.goto(p.url().replace('/questions', '/results'), { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    check(`results ${vp}: no clear button without answers`, (await clear.count()) === 0);
    await p.goBack({ waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    await startAnswering(p); for (let i = 0; i < 6; i++) { const next = p.getByTestId('voter-questions-category-start'); if (await next.count()) { await next.click(); await p.waitForTimeout(900); } await answer(p); }
    const n = answersIn((await stored(p)).device);
    await p.goto(BASE + '/results' + new URL(p.url()).search, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const title = await p.locator('h1').first().innerText();
    await shot(p, `results-${vp}-1-button`);
    await clear.click(); await p.waitForTimeout(300); await shot(p, `results-${vp}-2-question`);
    check(`results ${vp}: asks first`, answersIn((await stored(p)).device) === n && n > 0, 'n=' + n);
    await p.getByTestId('voter-results-clear-answers-confirm').click(); await p.waitForTimeout(900);
    const s = await stored(p); check(`results ${vp}: cleared from the device`, !answersIn(s.device) && !answersIn(s.session), JSON.stringify(s));
    check(`results ${vp}: focus on the new heading`, (await p.evaluate(() => document.activeElement?.tagName)) === 'H1' && (await p.locator('h1').first().innerText()) !== title, title);
    check(`results ${vp}: button gone`, (await clear.count()) === 0); await shot(p, `results-${vp}-3-cleared`);
    await p.goto(BASE + '/privacy', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    const text = await p.getByTestId('voter-privacy-answer-saving').innerText(); check(`privacy ${vp}: names the limit`, /30/.test(text), text); console.log(text);
    await p.getByTestId('voter-privacy-answer-saving').scrollIntoViewIfNeeded(); await shot(p, `privacy-${vp}`);
    await p.context().close();
  }
  // The default time of removal, 7 days after the last election; the election's own date is put back
  if (!only || only === 'election') {
    const [id, date] = sql(`select id, election_date from elections where ${PROJECT} order by election_date desc nulls last limit 1`).split('|');
    const setDate = (value) => sql(`update elections set election_date = ${value} where id = '${id}'`);
    settings({ prompt: 'beforeQuestions', saveByDefault: false, expireFrom: 'lastElection', expireAfterDays: 7 });
    try {
      setDate("'2030-04-18'");
      const p = await open('phone'); await toQuestions(p);
      check('election: the page names the day', /April 25, 2030/.test(await p.locator('main').innerText()), await p.locator('main').innerText()); await shot(p, 'election-phone-1-ask');
      await p.getByTestId('voter-answer-saving-save').click(); await p.waitForTimeout(700); await startAnswering(p); await answer(p);
      const url = p.url();
      await p.goto(BASE + '/privacy', { waitUntil: 'networkidle' }); const text = await p.getByTestId('voter-privacy-answer-saving').innerText(); check('election: the privacy page names the day', /April 25, 2030/.test(text), text);
      await p.getByTestId('voter-privacy-answer-saving').scrollIntoViewIfNeeded(); await shot(p, 'election-phone-2-privacy');
      const age = (days) => p.evaluate((ms) => { const k = 'VoterContext-answersChangedAt'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), data: { changedAt: Date.now() - ms, expiresAt: null } })); }, days * 864e5);
      await age(100); await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(800); check('election: kept 100 days before the day', answersIn((await stored(p)).device) === 1);
      setDate("current_date - 9"); await age(10); await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      check('election: removed once the day has come', !answersIn((await stored(p)).device) && (await p.getByTestId('voter-answer-saving-save').count()) === 1, JSON.stringify(await stored(p)));
      check('election: after the day, 30 days from the last change', /30 days/.test(await p.locator('main').innerText())); await p.context().close();
    } finally { setDate(date ? `'${date}'` : 'null'); }
  }
  if (only && only !== 'rest') { settings(OFF); await browser.close(); return module.exports.done(); }
  // Consent popup together with B
  settings({ ...OFF, prompt: 'popup', saveByDefault: false, expireAfterDays: 30 }, { analytics: { trackEvents: true } });
  { const p = await open('phone'); await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    const c = p.getByTestId('voter-consent-prompt'); console.log('consent on front page:', await c.isVisible()); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    await toQuestions(p); check('consent first, then popup', await p.getByTestId('voter-answer-saving-popup').isVisible());
    const u = p.url(); await p.evaluate(() => localStorage.clear()); await p.goto(u, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const t0 = await p.getByTestId('voter-answer-saving-popup').count(); check('deep link: popup waits for the consent popup', (await c.isVisible()) && t0 === 0, 't=' + t0);
    await shot(p, 'b-consent-deeplink'); await p.keyboard.press('Escape'); await p.waitForTimeout(600); check('then opens', await p.getByTestId('voter-answer-saving-popup').isVisible()); await p.context().close(); }
  // Shipped defaults: nothing stored
  settings(OFF);
  execFileSync('docker', ['exec', 'supabase_db_openvaa-local', 'psql', '-U', 'postgres', '-qc', "update app_settings set settings = settings - 'answerSaving' where project_id='00000000-0000-0000-0000-000000000001'"]);
  { const p = await open('phone'); await toQuestions(p); check('defaults: asks before the questions', await p.getByTestId('voter-answer-saving-save').isVisible()); check('defaults: nothing on the device', !answersIn((await stored(p)).device)); await p.context().close(); }
  // Off: as today
  settings(OFF);
  { const p = await open('desktop'); await toQuestions(p); check('off: nothing asked', !(await p.getByTestId('voter-answer-saving-popup').count()) && !(await p.getByTestId('voter-answer-saving-save').count())); await startAnswering(p); await answer(p); check('off: on device', answersIn((await stored(p)).device) === 1); }
  await browser.close(); module.exports.done();
})().catch((e) => { console.error(e); process.exit(1); });
