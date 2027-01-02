/**
 * Cold / direct-URL entry dataRoot reactivity regression.
 *
 * Root cause (LOCKED): an intermediate `const dataRoot = $derived(ctx.dataRoot)` alias over the identity-stable, `#version`-bridge `DataRoot` yields the SAME object reference on every version bump, so Svelte 5's referential-equality rule SKIPS downstream notification. On cold/direct-URL entry (data provided AFTER mount) the downstream consumer keeps the empty pre-mount snapshot → the elections list / info election region never renders.
 *
 * These tests are the negative control for the codemod: they FAIL against the pre-fix (aliased) source (the data-dependent region never appears → timeout) and PASS once each consumer reads `ctx.dataRoot.<prop>` directly in its tracking scope. NO intro→Continue walk — a bare hard navigation IS the cold entry; the warm intro walk MASKS the bug (data present before the alias first computes).
 *
 * Seed: `data-setup-base` (`e2e/base`) — multi-election. Voter routes are public (no auth). Post-hydration mount hazard: the list mounts a beat after navigation, so use the WAITING assertion `toBeVisible({ timeout })`, never one-shot `isVisible()`.
 *
 * Rigidity contract (project E2E Hard Rule): every assertion is HARD — no expect.soft, no try/catch around expect(), no .catch fallback.
 *
 * ## The two question-category rollup consumers
 *
 * `voterContext.svelte.ts` and `contestantContext.svelte.ts` share one `questionCategories` rollup utility. Both rollups read the data root, so both could reintroduce the alias-skip above, and the two elections/info cases do not cover them. One case per rollup consumer covers them.
 *
 * Neither view is shown for a BARE `page.goto`: on a cold hit `/en/results` and `/en/questions` show the first step of the selection in their place, because there is nothing to imply the selection from on a multi-election dataset. The contestant app additionally requires a session. So each case reaches its cold entry differently, and each keeps the cold property intact:
 *
 *   - The RESULTS case discovers the located URL by walking once on `page`, then asserts in a BRAND-NEW browser context that shares nothing with that walk but the URL string. The walk is URL discovery, never the observation. The warm-walk masking this file warns about comes from data being present in the SAME document before the alias first computes; a fresh context performing a full document load has no such carry-over.
 *   - The CANDIDATE case is a genuinely bare hard navigation, carrying only a stored session cookie — the cold entry a returning candidate performs when they open a bookmark. It runs under its own Playwright project (`cold-entry-dataroot-contestant`) because it needs `storageState`, mirroring the split the a11y family already makes for exactly this reason. The `@contestant-session` tag in its describe title is what routes it there.
 *
 * Rigidity is the same for every case: waiting `toBeVisible({ timeout })` assertions on `testIds` constants, no `isVisible()`, no soft assertion, no fallback catch.
 *
 * ## Budget of the first data-dependent wait
 *
 * A cold entry is a full document load, then hydration, then the data root's provide. Each case's FIRST data-dependent wait runs to the test's own budget (`TIMEOUTS.testMax`) rather than a fixed 10s window: it asserts the state renders, and how long a cold load takes is the runner's speed, not the contract. Measured in CI run 36463977144: cold `/en/elections` and `/en/info` 8.5s (1.1s locally), and the located `/en/results` election picker missed a 10s wait. A stale data root still fails, at the test budget, because the region never renders.
 *
 * ## A returning visitor's expired session
 *
 * The server reads the session from the cookies of every request before it generates the response, and when the session's `expires_at` has passed, that read refreshes it and writes the refreshed cookies through the request's cookie adapter. The case sends the data request a client-side navigation to `/results` makes, whose server loads read no session, carrying a real session whose `expires_at` lies in the past. It asserts that the data response's `set-cookie` headers carry the session cookie with a new value, and that the refreshed session is signed in: the contestant login page, an entry route, redirects it away. It then asks the server for two more answers.
 *
 * The third request goes to the contestant login page with a second expired session, whose session gate writes its refresh on the response. That `Set-Cookie` proves the cookie name the case derives is the one the server reads: with a wrong name the case would pass without any refresh.
 *
 * ## The intro step list
 *
 * The intro page lists the steps ahead from whether the data root offers a choice of elections and of constituencies. A document load of `/intro` renders the page on the server, where the data root is still empty, so a list rendered there names the steps of an empty data root. The case shows the page twice, once entered client-side from the front page, once by a document load, records every list of steps each shows from its first appearance until it has stayed unchanged for a second, and expects each to show one list, the same one.
 */

import { expect, test } from '@playwright/test';
import { walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildEntityLessRoute } from '../../utils/contestantEntityUrl';
import { linkWithSelection } from '../../utils/keptSelection';
import { RUN_ADDRESS_TAG, runScopedAddress } from '../../utils/runAddressTag';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import type { APIResponse, Page } from '@playwright/test';

/** The test id of the intro page's step list. */
const INTRO_STEPS_TEST_ID = 'voter-intro-steps';

/** The window property under which the intro case's observer keeps its record. */
const INTRO_STEP_RECORD = '__introStepRecord';

/** How long the intro step list must stay unchanged before its record is read, in milliseconds. */
const INTRO_STEPS_SETTLED_MS = 1000;

/** Every list of steps the intro page has shown in the document, in order, each as its items' texts, and when it last changed (`performance.now()`). */
type IntroStepRecord = { lists: Array<Array<string>>; changedAt: number };

/** The address prefix of the user the expired-session case signs in as. */
const EXPIRED_SESSION_ADDRESS_PREFIX = 'cold-entry-expired-';

/** The longest value `@supabase/ssr` writes into one cookie before it splits the session into `.0`, `.1`, … chunks. */
const SESSION_COOKIE_CHUNK = 3180;

/**
 * The name of the session cookie the application reads: `sb-`, the first label of its Supabase host, then `-auth-token`.
 *
 * @returns The cookie name.
 * @throws Error when `PUBLIC_SUPABASE_URL` is unset, because no name can be derived without it.
 */
function sessionCookieName(): string {
  const url = process.env.PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('PUBLIC_SUPABASE_URL is unset; the session cookie name cannot be derived');
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

/**
 * Sign in with a password and return a `Cookie` header carrying that session as `@supabase/ssr` stores it, with `expires_at` an hour in the past, so the server refreshes the session before using it.
 *
 * The header holds credentials: it goes into no log, title or assertion message.
 *
 * @param email - The user's address.
 * @returns The `Cookie` header value.
 * @throws Error naming the status when the auth service issues no session.
 */
async function expiredSessionCookieHeader(email: string): Promise<string> {
  const key = supabasePublishableKey();
  const response = await fetch(`${supabaseUrl()}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ email, password: TEST_PASSWORD })
  });
  if (!response.ok) throw new Error(`password sign-in failed with status ${response.status}`);
  const session = (await response.json()) as Record<string, unknown>;
  const expired = { ...session, expires_at: Math.floor(Date.now() / 1000) - 3600 };
  const value = `base64-${Buffer.from(JSON.stringify(expired)).toString('base64url')}`;
  const name = sessionCookieName();
  if (value.length <= SESSION_COOKIE_CHUNK) return `${name}=${value}`;
  const chunks: Array<string> = [];
  for (let start = 0; start < value.length; start += SESSION_COOKIE_CHUNK) {
    chunks.push(`${name}.${chunks.length}=${value.slice(start, start + SESSION_COOKIE_CHUNK)}`);
  }
  return chunks.join('; ');
}

/**
 * The session cookies a response writes with a value, in the order it writes them. A cookie it clears, written with an empty value, is left out.
 *
 * The values are credentials: they go into no log, title or assertion message.
 *
 * @param response - The response whose `set-cookie` headers are read.
 * @returns Each written session cookie's name and value: the cookie itself, or its `.0`, `.1`, … chunks.
 */
function writtenSessionCookies(response: APIResponse): Array<{ name: string; value: string }> {
  const sessionCookie = sessionCookieName();
  return response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === 'set-cookie')
    .map(({ value }) => {
      const pair = value.split(';', 1)[0];
      const separator = pair.indexOf('=');
      return { name: pair.slice(0, separator), value: pair.slice(separator + 1) };
    })
    .filter(({ name, value }) => value !== '' && (name === sessionCookie || name.startsWith(`${sessionCookie}.`)));
}

/**
 * Record, in the page, every list of steps the intro page shows, from its first appearance: in a server-rendered document as the parser inserts it, and on every later change. The record starts again with every document. Call before the page's first navigation.
 *
 * @param page - The page under test.
 */
async function recordIntroSteps(page: Page): Promise<void> {
  // The function runs in the page, so the names it needs travel as an argument.
  await page.addInitScript(
    ({ listTestId, recordKey }) => {
      const record: IntroStepRecord = { lists: [], changedAt: 0 };
      (window as unknown as Record<string, IntroStepRecord>)[recordKey] = record;
      new MutationObserver(() => {
        const list = document.querySelector(`[data-testid="${listTestId}"]`);
        if (!list) return;
        const steps = [...list.querySelectorAll(':scope > li')].map((item) => item.textContent?.trim() ?? '');
        if (record.lists.at(-1)?.join('\n') === steps.join('\n')) return;
        record.lists.push(steps);
        record.changedAt = performance.now();
      }).observe(document, { childList: true, subtree: true, characterData: true });
    },
    { listTestId: INTRO_STEPS_TEST_ID, recordKey: INTRO_STEP_RECORD }
  );
}

/**
 * Wait until the intro list is shown and has stayed unchanged for {@link INTRO_STEPS_SETTLED_MS}, then return every list of steps the document has shown.
 *
 * @param page - The page under test, recording through {@link recordIntroSteps}.
 * @returns The lists, in the order the page showed them.
 */
async function settledIntroSteps(page: Page): Promise<Array<Array<string>>> {
  await expect(page.getByTestId(INTRO_STEPS_TEST_ID)).toBeVisible({ timeout: TIMEOUTS.testMax });
  const readRecord = (): Promise<IntroStepRecord & { now: number }> =>
    page.evaluate(
      (recordKey) => ({ ...(window as unknown as Record<string, IntroStepRecord>)[recordKey], now: performance.now() }),
      INTRO_STEP_RECORD
    );
  await expect
    .poll(
      async () => {
        const { changedAt, now } = await readRecord();
        return now - changedAt;
      },
      { message: 'the step list stayed unchanged for a second', timeout: TIMEOUTS.testMax }
    )
    .toBeGreaterThan(INTRO_STEPS_SETTLED_MS);
  return (await readRecord()).lists;
}

test.describe('cold-entry-dataroot', () => {
  test('cold direct-URL entry to /en/elections renders the populated elections list', async ({ page }) => {
    // COLD: bare hard navigation, no Home→Intro→Continue walk.
    await page.goto('/en/elections');

    // The data-dependent list is gated behind `{#if elections.length}` and is EMPTY when `voterCtx.dataRoot.elections` is stale. WAITING assertion covers the post-hydration mount window.
    await expect(page.getByTestId(testIds.voter.elections.list)).toBeVisible({ timeout: TIMEOUTS.testMax });

    // Stronger signal: at least one selectable election option present.
    await expect(page.getByTestId(testIds.voter.elections.option).first()).toBeVisible({ timeout: TIMEOUTS.element });
  });

  test('cold direct-URL entry to /en/info renders the election-data region', async ({ page }) => {
    // COLD: bare hard navigation.
    await page.goto('/en/info');

    // Assert the `{#each ctx.dataRoot.elections}` region (NOT the static `voter-info-content` {@html} div) — this region is empty when `dataRoot.elections` is stale, so it proves the cold-path populate landed.
    await expect(page.getByTestId(testIds.voter.info.electionList)).toBeVisible({ timeout: TIMEOUTS.testMax });
  });

  test('cold direct-URL entry to the located /en/results renders the election-data region', async ({
    page,
    browser
  }) => {
    // LINK DISCOVERY ONLY, and deliberately on a page nothing is asserted against: the cold target names the seeded elections and constituencies by their database ids, which the suite learns from the walk's own selection.
    await walkUntilQuestionsIntro(page);
    const coldTarget = await linkWithSelection(page, '/en/results');

    // COLD: a full document load in a context with no cookies, no local storage and no prior mount — the walk above cannot mask anything here.
    const coldContext = await browser.newContext();
    const coldPage = await coldContext.newPage();
    await coldPage.goto(coldTarget);

    // The election accordion is gated behind a DIRECT `voterCtx.dataRoot.elections.length > 1` read in the results layout, so it is absent for exactly as long as the data root looks empty. WAITING assertion covers the post-hydration mount window.
    await expect(coldPage.getByTestId(testIds.voter.results.electionAccordion)).toBeVisible({
      timeout: TIMEOUTS.testMax
    });

    // Second, independent data-dependent region on the same page: the ingress renders inside the nominations-gated main content, so it is present only once the located layout has resolved real nomination data.
    await expect(coldPage.getByTestId(testIds.voter.results.ingress)).toBeVisible({ timeout: TIMEOUTS.element });

    await coldContext.close();
  });

  test('a data request carrying an expired session leaves the server answering', async ({ request }) => {
    const admin = new SupabaseAdminClient();
    const email = runScopedAddress(EXPIRED_SESSION_ADDRESS_PREFIX, RUN_ADDRESS_TAG);
    await admin.removeUsersByEmailPrefix(EXPIRED_SESSION_ADDRESS_PREFIX);
    await admin.forceRegisterUser(email, TEST_PASSWORD, { acceptTermsOfUse: false });
    try {
      // The data request of a client-side navigation to /results: its server loads read no session, yet the refresh of the expired session is written on its response.
      const sent = await expiredSessionCookieHeader(email);
      const data = await request.get('/results/__data.json', { headers: { cookie: sent } });
      expect(data.status()).toBe(200);
      const refreshed = writtenSessionCookies(data);
      expect(refreshed.length, 'set-cookie of the data response carries the refreshed session cookie').toBeGreaterThan(
        0
      );
      const refreshedHeader = refreshed.map(({ name, value }) => `${name}=${value}`).join('; ');
      expect(refreshedHeader !== sent, 'set-cookie of the data response carries a new session value').toBe(true);

      // The refreshed session is a signed-in one: the contestant login page, an entry route, redirects it away rather than rendering the form.
      const followUp = await request.get('/contestant/login', {
        headers: { cookie: refreshedHeader },
        maxRedirects: 0
      });
      expect(
        followUp.status(),
        'the refreshed session is signed in at the contestant login page'
      ).toBeGreaterThanOrEqual(300);
      expect(followUp.status(), 'the refreshed session is signed in at the contestant login page').toBeLessThan(400);

      // The session gate awaits the session, so this refresh is written on the response.
      const gate = await request.get('/contestant/login', {
        headers: { cookie: await expiredSessionCookieHeader(email) },
        maxRedirects: 0
      });
      expect(gate.status()).toBeLessThan(400);
      const written = gate
        .headersArray()
        .filter(({ name }) => name.toLowerCase() === 'set-cookie')
        .map(({ value }) => value.split('=')[0]);
      // A session too long for one cookie is written in chunks named `<name>.0`, `<name>.1`, ….
      const sessionCookie = sessionCookieName();
      expect(
        written.filter((name) => name === sessionCookie || name.startsWith(`${sessionCookie}.`)),
        'session cookies written on the response'
      ).not.toHaveLength(0);

      const home = await request.get('/');
      expect(home.status()).toBe(200);
    } finally {
      await admin.unregisterUser(email);
    }
  });

  test('the intro step list is shown once, with the same steps on a client-side entry as on a document load', async ({
    page
  }) => {
    await recordIntroSteps(page);

    await page.goto('/');
    // Pressed before hydration, Start would load a new document rather than enter /intro client-side.
    await waitForNavigationFocusReset(page);
    await page.getByTestId(testIds.voter.home.startButton).click();
    const clientSide = await settledIntroSteps(page);
    expect(clientSide, 'the step lists shown on a client-side entry').toHaveLength(1);

    await page.goto(new URL(page.url()).pathname);
    const documentLoad = await settledIntroSteps(page);
    expect(documentLoad, 'the step lists shown on a document load').toEqual(clientSide);
  });
});

test.describe('the first response, with scripts off', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of ['/elections', '/questions', '/results'])
    test(`${path} holds the elections to choose from, at its own address`, async ({ page }) => {
      await page.goto(path);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.getByTestId(testIds.voter.elections.option).first()).toBeVisible();
      // No script has taken the page over, so a press would be lost.
      const list = page.getByTestId(testIds.voter.elections.list);
      expect(await list.evaluate((element) => !!element.closest('[inert]'))).toBe(true);
    });

  test('the front page holds its page and its start button', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
  });
});

test.describe('cold-entry-dataroot candidate @contestant-session', () => {
  test('cold direct-URL entry to /contestant/questions renders the question overview', async ({ page }) => {
    // COLD: bare hard navigation, carrying only the stored session. No login walk, no in-app navigation.
    await page.goto(buildEntityLessRoute({ route: 'ContestantAppQuestions', locale: 'en' }));

    // The overview list is built from `contestantCtx.opinionQuestionCategories`, the shared rollup, so it is empty for exactly as long as the candidate context's view of the data root is stale.
    await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible({ timeout: TIMEOUTS.testMax });
  });
});
