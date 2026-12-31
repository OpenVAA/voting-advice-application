// Shared by the walks of spikes 046 and 047: a voter with some answers, on the results.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const BASE = process.env.SPIKE_BASE || 'http://localhost:5173';
const sql = (q) => execFileSync('docker', ['exec', 'supabase_db_openvaa-local', 'psql', '-U', 'postgres', '-qtAc', q]).toString().trim();
const VP = { phone: { width: 390, height: 844 }, small: { width: 320, height: 640 }, desktop: { width: 1280, height: 860 } };
const PROJECT = '00000000-0000-0000-0000-000000000001';
const election = sql(`select id from elections where project_id='${PROJECT}' limit 1`);
const constituency = sql(`select constituency_id from nominations where candidate_id is not null and project_id='${PROJECT}' group by 1 order by count(*) desc limit 1`);
const ordinal = sql(`select q.id from questions q join question_categories c on c.id=q.category_id where q.type='singleChoiceOrdinal' and c.category_type='opinion' and q.project_id='${PROJECT}' order by c.sort_order,q.sort_order`).split('\n');
async function results(browser, vp, { answers = 9, scale = 2, extra = {}, tab = 'candidates' } = {}) {
  const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: scale, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.goto(BASE + '/about', { waitUntil: 'networkidle' });
  const version = await page.evaluate(() => { const k = Object.keys(localStorage)[0]; return k ? JSON.parse(localStorage[k]).version : 1; });
  const data = Object.fromEntries(ordinal.slice(0, answers).map((id, i) => [id, { value: String([4, 2, 5, 1, 4, 3, 2, 5, 1][i % 9]) }]));
  await page.evaluate(([d, v, x]) => {
    localStorage['VoterContext-answerStore'] = JSON.stringify({ version: v, data: d });
    for (const k in x) localStorage[k] = x[k];
  }, [data, version, extra]);
  await page.goto(`${BASE}/results/${election}/${tab}?electionId=${election}&constituencyId=${constituency}`, { waitUntil: 'networkidle' });
  await page.getByTestId('entity-card').first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  return page;
}
const order = (page) => page.evaluate(() => [...document.querySelectorAll('[data-key]')].map((e) => e.dataset.key));
let failures = 0;
const check = (n, ok, d = '') => { if (!ok) failures++; console.log(ok ? 'PASS' : 'FAIL', n, d); };
module.exports = { chromium, sql, results, order, check, VP, BASE, election, constituency, ordinal, failures: () => failures };
