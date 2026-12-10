/**
 * Measures the requests of one candidate session in Chromium, for `candidate-journey-shape.json`, which `candidate-journey.js` replays.
 *
 * Run from the repository root against a local stack and a dev server serving a load project, with an accounts file of
 * `load-accounts create` (at least two accounts, from `ACCOUNT_INDEX`, whose candidates have no answers yet, so that
 * the profile's Save leads to the questions and the overview offers Start):
 *
 *   BASE_URL=http://127.0.0.1:5276 SUPABASE_URL=http://127.0.0.1:54321 ACCOUNTS=<accounts.json> ACCOUNT_INDEX=0 \
 *     LOAD_CANDIDATE_PASSWORD=<password> node infra/scripts/load-check/measure-candidate-shape.mjs > <out.json>
 *
 * The walk: sign in at /contestant/login/email, the protected home, the profile (type the long-text info answer in
 * three bursts with pauses longer than the autosave delay, fill the short info answer, Save), then five opinion
 * questions, each answered and left with the page's own Save. The walk runs twice, each in a fresh browser context with
 * its own account: `cold` (the dev server's first compile) and `warm`. Both are printed; the shape is written from the
 * warm one.
 *
 * Every request to the base or the Supabase origin is recorded as its phase of the walk, method, origin, path template,
 * query keys, the `x-sveltekit-invalidated` value, the query with its ids replaced by placeholders, the member names of
 * a Supabase POST body, resource type and status. Dev-server module requests and static files are left out. No body
 * value, header or cookie is written.
 */

import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5276';
const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const accounts = JSON.parse(readFileSync(process.env.ACCOUNTS, 'utf8'));
const password = process.env.LOAD_CANDIDATE_PASSWORD ?? '';
if (password === '') throw new Error('LOAD_CANDIDATE_PASSWORD is empty');
const MOVES = 5;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

function placeholders(account) {
  const map = new Map();
  map.set(account.entityId, '{entityId}');
  map.set(accounts.projectId, '{projectId}');
  map.set(accounts.electionId, '{electionId}');
  map.set(accounts.constituencyId, '{constituencyId}');
  for (const id of accounts.questions.opinion) map.set(id, '{questionId}');
  for (const id of accounts.questions.infoLongText) map.set(id, '{infoQuestionId}');
  for (const id of accounts.questions.info) map.set(id, '{infoQuestionId}');
  return (text) => text.replace(UUID, (id) => map.get(id) ?? '{uuid}');
}

async function walk(browser, account, label) {
  const template = placeholders(account);
  const context = await browser.newContext();
  const page = await context.newPage();
  const records = [];
  let phase = 'signIn';
  const pending = new Map();
  page.on('request', (request) => {
    const url = new URL(request.url());
    const origin =
      url.origin === new URL(BASE_URL).origin
        ? 'base'
        : url.origin === new URL(SUPABASE_URL).origin
          ? 'supabase'
          : 'other';
    if (origin === 'other') return;
    if (url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/') || url.pathname.startsWith('/src/'))
      return;
    if (/\.(js|css|ts|svelte|woff2?|png|svg|ico|json)$/.test(url.pathname) && !url.pathname.endsWith('__data.json'))
      return;
    const entry = {
      phase,
      method: request.method(),
      origin,
      path: template(url.pathname),
      query: [...url.searchParams.keys()].sort(),
      search: template(decodeURIComponent(url.search)),
      bodyKeys:
        origin === 'supabase' && request.method() === 'POST' ? Object.keys(request.postDataJSON() ?? {}).sort() : null,
      invalidated: url.searchParams.get('x-sveltekit-invalidated'),
      resourceType: request.resourceType(),
      status: null
    };
    records.push(entry);
    pending.set(request, entry);
  });
  page.on('response', (response) => {
    const entry = pending.get(response.request());
    if (entry) entry.status = response.status();
  });

  function settle() {
    return page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => undefined);
  }

  await page.goto(`${BASE_URL}/contestant/login/email`);
  await settle();
  await page.getByTestId('login-email').fill(account.email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByTestId('login-submit').click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 60_000 });
  phase = 'home';
  await page.getByTestId('contestant-home-status').waitFor({ timeout: 60_000 });
  await settle();

  phase = 'profileOpen';
  await page.getByTestId('contestant-home-profile').click();
  await page.waitForURL(/\/profile$/, { timeout: 60_000 });
  await settle();
  phase = 'profileAutosave';
  const items = page.getByTestId('contestant-profile-info-item');
  const bio = items.filter({ hasText: 'Biography' }).locator('textarea').first();
  await bio.click();
  for (const burst of [' I have lived here all my life.', ' I care about schools.', ' And about the parks.']) {
    await bio.pressSequentially(burst, { delay: 20 });
    await page.waitForTimeout(2500);
  }
  await settle();
  phase = 'profileSave';
  await items.filter({ hasText: 'Motto' }).locator('input').first().fill(`Motto ${label}`);
  await page.getByTestId('profile-submit').click();
  await page.waitForURL((url) => !url.pathname.endsWith('/profile'), { timeout: 60_000 });
  await settle();

  phase = 'questionsStart';
  if (process.env.DEBUG_DIR) {
    process.stderr.write(`after profile save: ${template(new URL(page.url()).pathname)}\n`);
    await page.screenshot({ path: `${process.env.DEBUG_DIR}/after-profile-${label}.png`, fullPage: true });
  }
  if (!/\/questions$/.test(new URL(page.url()).pathname)) {
    await page.getByTestId('contestant-home-questions').click();
    await page.waitForURL(/\/questions$/, { timeout: 60_000 });
  }
  await settle();
  await page
    .getByTestId(/^contestant-questions-(start|continue)$/)
    .first()
    .click();
  await page.waitForURL(/\/questions\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await settle();

  for (let move = 1; move <= MOVES; move++) {
    phase = `move${move}`;
    const current = page.url();
    const questionId = new URL(current).pathname.split('/').pop();
    await page.locator(`[data-testid="question-choice"][name="questionChoices-${questionId}"]`).nth(2).check();
    const save = page.getByTestId('contestant-questions-save');
    await save.and(page.locator(':enabled')).waitFor({ timeout: 30_000 });
    await save.click();
    await page.waitForURL((url) => url.toString() !== current, { timeout: 60_000 });
    await settle();
  }
  await context.close();
  return records;
}

const browser = await chromium.launch();
try {
  const cold = await walk(browser, accounts.accounts[Number(process.env.ACCOUNT_INDEX ?? 0)], 'cold');
  const warm = await walk(browser, accounts.accounts[Number(process.env.ACCOUNT_INDEX ?? 0) + 1], 'warm');
  process.stdout.write(`${JSON.stringify({ cold, warm }, null, 1)}\n`);
} finally {
  await browser.close();
}
