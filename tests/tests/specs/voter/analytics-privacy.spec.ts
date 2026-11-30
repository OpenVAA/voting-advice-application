/**
 * @file analytics-privacy.spec.ts.
 *
 * What a visitor's browser does and keeps when it goes through all three apps with usage tracking enabled: the requests it makes, the state it leaves on the device, that it sends nothing to the relay from any app before the visitor's choice, the `view` it sends after a grant, the sends made as a page is left, and that the interface never waits for the relay. The browser never sends a pageview: the server counts it as it answers the page request.
 *
 * ## The journey
 *
 * One journey, run once in `beforeAll` in a browser context the describe creates and closes itself, with no consent choice stored until the voter app's grant: the Contestant app's login page and its privacy page, the Admin app's login page, and the voter app's front page with its consent prompt open; then the grant through that prompt, the dataset's question answered and the results reached. The tests of the describe each read what the journey left behind; none depends on another's result, and the describe is not serial, so a failure of one never hides the others.
 *
 * Before the grant, each page is flushed only after it has hydrated (`settleNetworkIdle`, or the voter prompt shown): `reachEveryFlushPoint` makes the tab hidden and visible again and dispatches page hide on the same document, and returns once every send those started has been captured. The journey records, per app, the batches captured by then. Playwright does not report a batch sent as a document is left, so the flushes are made on the live document. After the grant the voter app's pages are left by client navigations, whose batches the capture sees, and the results page is flushed on the same document until its `view` is captured.
 *
 * Before the first navigation the context gets a relay capture, a request recorder and then a route that aborts every request to a third origin. A request to such an origin is therefore recorded, and fails the origin test, but never leaves the machine.
 *
 * ## Arming
 *
 * The dataset is the analytics-tracking template, which enables event tracking in the app settings; consent is granted at run time. The app's origin is the project's `baseURL`; Supabase's is the URL the dev server gives the browser, read from the environment the config loads. The relay forwards only when the server runs with an analytics provider (`ANALYTICS_PROVIDER=log`, as `.env.example` sets it).
 *
 * ## Sends made as the page is left
 *
 * Two tests, each on a context of its own:
 *  - The first starts a keepalive `POST` to the relay from page script and leaves the page in the same step, on a context that reaches the app through a recording proxy (the proxy form). It asserts that the request is captured with its body, which Playwright reports because the send starts while the document is still alive, and that the relay answers it with 204, as the proxy records the answer. The answer is not read as the captured request's own response: Playwright resolves `response()` only when the answer arrives before the page is left, never for one that arrives after. The proxy sees the browser's own request and the relay's answer whenever that answer arrives. The test does not show that the `keepalive` flag is necessary for the send to arrive: that necessity remains not observed.
 *  - The second leaves the results page with no flush by hand, so the application makes its own send at page hide. Playwright reports no such send (see `relayProxy.fixture.ts`), so this context reaches the app through a recording proxy, which sees the batch and the relay's answer to it.
 *
 * ## Each app's own choice
 *
 * Two tests, each on a context of its own:
 *  - A grant made through the voter app's prompt is the voter app's choice only: the Admin App's login page and the Contestant App's login and privacy pages, opened after it, send nothing to the relay.
 *  - A choice stored under the Contestant App's old opt-out key, `contestantDataConsent`, is never read as consent: with a grant stored there, the Contestant App's pages send nothing, and the member is gone from the device once a page has loaded.
 *
 * ## The Admin App's own prompt
 *
 * Three tests, each on a fresh context and signed in as an administrator the describe registers in `beforeAll` and unregisters in `afterAll`:
 *  - On the first protected page, the Admin home, the Admin App's own prompt opens. While it is open nothing is sent to the relay, and the open prompt passes the axe scan. A decline stores the Admin App's choice alone, and nothing is sent afterwards, on that page or when the Admin home is opened again on a new document, where the prompt is not asked again.
 *  - A grant through the prompt stores the Admin App's choice alone, and the next navigation, to the Admin privacy page, sends a `view`; that page's control shows the grant.
 *  - A client navigation from the Admin home to the voter app's front page while the prompt is open closes the prompt and records nothing: the voter app's stored decline stays as it was, and no Admin App choice is stored.
 *
 * ## The interface does not wait
 *
 * A test holds every request to the relay open with a `context.route` handler, walks to the results through an answer, and asserts that the results show while the batch with the answer is still held. It releases the held requests at its end.
 *
 * Rigidity contract (project E2E Hard Rule): every assertion is hard — no soft assertion, no try/catch around expect(), no .catch fallback.
 */

import { devices, expect, test } from '@playwright/test';
import { RELAY_PATH } from '../../../../apps/frontend/src/lib/analytics/constants';
import { ADMIN, CONTESTANT, ROUTE, VOTER } from '../../../../apps/frontend/src/lib/routes/route';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { expectOnlyAllowedDeviceState } from '../../fixtures/shared/deviceStores.fixture';
import {
  createRelayCapture,
  describeBatches,
  flushTrackingBuffer,
  flushUntil,
  GRANTED_BUTTON,
  PREFS_KEY,
  reachEveryFlushPoint,
  seedStoredPreferences
} from '../../fixtures/shared/relayCapture.fixture';
import { startRelayRecordingProxy } from '../../fixtures/shared/relayProxy.fixture';
import {
  attachRequestRecorder,
  blockForeignOrigins,
  expectOnlyAllowedOrigins
} from '../../fixtures/shared/requestOrigins.fixture';
import { DECLINED_BUTTON } from '../../fixtures/voter/consentPrompt.fixture';
import { answerAndAdvanceToResults } from '../../fixtures/voter/voter-journey.fixture';
import { createVoterHomePage } from '../../fixtures/voter/voterHomePage.fixture';
import { settleNetworkIdle, TIMEOUTS } from '../../helpers';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { routeUntilEnded } from '../../utils/endableRoute';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import { navigateToFirstQuestion, walkVoterStages } from '../../utils/voterNavigation';
import type { BrowserContext, Page, Route, TestInfo } from '@playwright/test';
import type { RelayBatch, RelayCaptureFixture } from '../../fixtures/shared/relayCapture.fixture';
import type { ProxiedRelayExchange, RelayRecordingProxy } from '../../fixtures/shared/relayProxy.fixture';
import type { RequestRecorder } from '../../fixtures/shared/requestOrigins.fixture';
import type { RawAxeRoute } from '../../utils/axeScan';

/** The duration the page-leave batch's view carries; no view the app sends in this test lasts exactly this long, so it tells the test's own request from the app's batches. */
const PAGE_LEAVE_MARKER_DURATION = 987_600;

/** A valid one-event batch for the voter front page, as the browser would send it. */
const PAGE_LEAVE_BATCH: RelayBatch = {
  routeId: ROUTE.Home,
  locale: 'en',
  events: [{ name: 'view', ago: 0, attributes: { params: {}, duration: PAGE_LEAVE_MARKER_DURATION } }]
};

/** The request init of the page-leave send, as the browser's transport makes it. */
const PAGE_LEAVE_REQUEST_INIT = {
  method: 'POST',
  keepalive: true,
  credentials: 'omit',
  headers: { 'content-type': 'application/json' }
} as const;

/** True when `body` is the page-leave batch, told apart from the app's own batches by its marker duration. */
function isPageLeaveBody(body: string | null): boolean {
  return body !== null && body.includes(`"duration":${PAGE_LEAVE_MARKER_DURATION}`);
}

/**
 * The origin of the Supabase URL the browser is given.
 *
 * The dev server hands the browser `PUBLIC_SUPABASE_URL`; the Playwright config loads the same environment file, so the value read here is the one the browser uses. `SUPABASE_URL`, which the harness's own clients read, is the fallback. With neither set the origin cannot be known, and the spec stops rather than guess one.
 */
function resolveSupabaseOrigin(): string {
  const url = process.env.PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (!url) {
    throw new Error(
      'analytics-privacy: neither PUBLIC_SUPABASE_URL nor SUPABASE_URL is set, so the Supabase origin the browser may talk to is unknown.'
    );
  }
  return new URL(url).origin;
}

/** The project's `baseURL`, without which the app's origin is unknown. */
function requireBaseURL(testInfo: TestInfo): string {
  const baseURL = testInfo.project.use.baseURL;
  if (!baseURL) throw new Error('analytics-privacy: the project has no baseURL, so the app origin is unknown.');
  return baseURL;
}

/**
 * Grant data-collection consent through the voter app's consent popup, which opens on its own while no choice is stored.
 */
async function grantConsentViaPopup(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  const grantedButton = dialog.getByRole('button', { name: GRANTED_BUTTON });
  await expect(grantedButton).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await grantedButton.click();
  await expect(dialog).toBeHidden({ timeout: TIMEOUTS.slowPage });
}

/** From the front page, start and walk to the first question, whose choices must show. */
async function startToFirstQuestion(page: Page): Promise<void> {
  await createVoterHomePage(page).clickStart();
  await walkVoterStages(page, ['question']);
  await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({
    timeout: TIMEOUTS.slowPage
  });
}

/**
 * Flush until `arrived` holds or the slow-page budget runs out, asserting nothing. The journey runs in `beforeAll`, where a failed assertion would fail every test of the describe, so the test that needs the batch asserts it. A flush made before the page has hydrated reaches no listener, and a flush with nothing to send sends nothing, so the repeats add no batch.
 */
async function flushUntilCaptured(page: Page, arrived: () => boolean): Promise<void> {
  const deadline = Date.now() + TIMEOUTS.slowPage;
  while (!arrived() && Date.now() < deadline) {
    await flushTrackingBuffer(page);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** True when `routeId` belongs to the app whose root route id is `root`. */
function isUnder(root: string, routeId: string): boolean {
  return routeId === root || routeId.startsWith(`${root}/`);
}

/** True when a `view` was captured in a batch for a route of the app whose root route id is `root`. */
function hasViewUnder(capture: RelayCaptureFixture, root: string): boolean {
  return capture.getEvents().some((event) => event.name === 'view' && isUnder(root, event.routeId));
}

/** The apps the journey visits before the choice, in its order. */
type AppName = 'Contestant' | 'Admin' | 'voter';

/** The batch a request body holds. */
function parseBatch(body: string | null): RelayBatch {
  return JSON.parse(body ?? '') as RelayBatch;
}

/** The relay exchanges whose batch belongs to a results view. */
function resultsExchanges(proxy: RelayRecordingProxy): Array<ProxiedRelayExchange> {
  return proxy.getExchanges().filter((exchange) => parseBatch(exchange.body).routeId.startsWith(ROUTE.Results));
}

test.describe('analytics privacy across the voter, Contestant and Admin apps', () => {
  let context: BrowserContext;
  let page: Page;
  let recorder: RequestRecorder;
  let capture: RelayCaptureFixture;
  let appOrigin: string;
  let supabaseOrigin: string;
  /** Per app, the batches captured by the time that app's last page before the choice had been flushed. */
  const sentBeforeChoice: Partial<Record<AppName, Array<string>>> = {};

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = requireBaseURL(testInfo);
    appOrigin = new URL(baseURL).origin;
    supabaseOrigin = resolveSupabaseOrigin();

    context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL });
    capture = createRelayCapture(context);
    recorder = attachRequestRecorder(context);
    await blockForeignOrigins(context, appOrigin, supabaseOrigin);
    page = await context.newPage();

    // The Contestant app, before any choice: its login page and its privacy page, each hydrated and flushed on the same document (see the file header).
    await page.goto(buildRoute({ route: 'ContestantAppLogin', locale: 'en' }));
    await expect(page.getByTestId(testIds.contestant.login.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    await page.goto(buildRoute({ route: 'ContestantAppPrivacy', locale: 'en' }));
    await expect(page.getByTestId(testIds.contestant.privacy.home)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    sentBeforeChoice.Contestant = describeBatches(capture);

    // The Admin app, before any choice: its login page, hydrated and flushed.
    await createAdminLoginPage(page).goToPage();
    await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    sentBeforeChoice.Admin = describeBatches(capture);

    // The voter app's front page, with its consent prompt open and no choice stored; the prompt shows once the page has hydrated.
    await page.goto('/en/');
    await expect(page.getByRole('dialog').getByRole('button', { name: GRANTED_BUTTON })).toBeVisible({
      timeout: TIMEOUTS.slowPage
    });
    await reachEveryFlushPoint(page);
    sentBeforeChoice.voter = describeBatches(capture);

    // The grant, one answer and the results, whose view is flushed on the same document.
    await grantConsentViaPopup(page);
    await navigateToFirstQuestion(page);
    await answerAndAdvanceToResults(page, 'max');
    await flushUntilCaptured(page, () => hasViewUnder(capture, ROUTE.Results));
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test('every request went to the app or to Supabase, and every script was same-origin', () => {
    expectOnlyAllowedOrigins(recorder, appOrigin, supabaseOrigin);
  });

  test('the device holds only allow-listed state after the journey', async () => {
    await expectOnlyAllowedDeviceState(context, page);
  });

  test('nothing is sent to the relay before the choice, in the Contestant, Admin and voter apps', () => {
    expect(
      sentBeforeChoice.Contestant,
      `the Contestant app (${CONTESTANT}) sent batches before any choice`
    ).toStrictEqual([]);
    expect(sentBeforeChoice.Admin, `the Admin app (${ADMIN}) sent batches before any choice`).toStrictEqual([]);
    expect(
      sentBeforeChoice.voter,
      `the voter app (${VOTER}) sent batches while its consent prompt was open`
    ).toStrictEqual([]);
  });

  test('after the grant the voter app sends a view with its duration, and no batch holds a pageview', () => {
    const batches = capture.getBatches();
    const resultsViews = batches.flatMap((batch) =>
      isUnder(ROUTE.Results, batch.routeId)
        ? batch.events.flatMap((event) => (event.name === 'view' ? [{ batch, event }] : []))
        : []
    );
    expect(
      resultsViews.length,
      `no view of the results was sent; batches: ${describeBatches(capture).join(' | ')}`
    ).toBeGreaterThan(0);
    for (const { batch, event } of resultsViews) {
      expect(batch.locale, `the locale of the batch with the view of ${batch.routeId}`).toBe('en');
      const { duration } = event.attributes;
      expect(typeof duration, `the view of ${batch.routeId} carries a numeric duration`).toBe('number');
      expect(duration, `the view of ${batch.routeId} carries a non-negative duration`).toBeGreaterThanOrEqual(0);
    }

    const pageviews = describeBatches(capture).filter((description) => /\bpageview\b/.test(description));
    expect(pageviews, 'a batch holds a pageview').toStrictEqual([]);
  });
});

/** True when `routeId` belongs to the Admin App or the Contestant App. */
function isOtherApp(routeId: string): boolean {
  return isUnder(ADMIN, routeId) || isUnder(CONTESTANT, routeId);
}

/** The descriptions of the captured batches sent from Admin App or Contestant App routes. */
function otherAppBatches(capture: RelayCaptureFixture): Array<string> {
  return capture
    .getBatches()
    .filter((batch) => isOtherApp(batch.routeId))
    .map((batch) => `${batch.routeId}: ${batch.events.map((event) => event.name).join(', ')}`);
}

/** Open the Contestant App's login page and then its privacy page, each hydrated and flushed on its own document. */
async function visitContestantPages(page: Page): Promise<void> {
  await page.goto(buildRoute({ route: 'ContestantAppLogin', locale: 'en' }));
  await expect(page.getByTestId(testIds.contestant.login.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
  await reachEveryFlushPoint(page);
  await page.goto(buildRoute({ route: 'ContestantAppPrivacy', locale: 'en' }));
  await expect(page.getByTestId(testIds.contestant.privacy.home)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
  await reachEveryFlushPoint(page);
}

test.describe("each app's own consent choice", () => {
  test('the Admin App and the Contestant App do not inherit the voter app choice: no relay request after a voter grant', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);

    // The grant, made in the voter app; its front page's view then reaches the relay, so the grant took effect.
    await page.goto('/en/');
    await grantConsentViaPopup(page);
    await flushUntil(
      page,
      () => hasViewUnder(capture, VOTER),
      'the voter app sent no view after its grant, so the grant did not take effect'
    );

    // The Admin App's login page, hydrated and flushed.
    await createAdminLoginPage(page).goToPage();
    await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    // The Contestant App's login and privacy pages.
    await visitContestantPages(page);

    const sent = otherAppBatches(capture);
    expect(sent, 'the Admin App or the Contestant App sent batches under the voter app grant').toStrictEqual([]);
    expect(sent, 'relay requests from the Admin App and the Contestant App').toHaveLength(0);
  });

  test('a grant stored under the old contestantDataConsent key is not consent: nothing is sent and the member is removed', async ({
    context,
    page
  }) => {
    await seedStoredPreferences(context, {
      contestantDataConsent: { consent: 'granted', date: '2026-01-01T00:00:00.000Z' }
    });
    const capture = createRelayCapture(context);

    await visitContestantPages(page);

    expect(describeBatches(capture), 'the Contestant App sent batches under the old opt-out key').toStrictEqual([]);
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), PREFS_KEY);
    expect(stored, 'the user preferences are still stored').not.toBeNull();
    const data = (JSON.parse(stored ?? '{}') as { data?: Record<string, unknown> }).data ?? {};
    expect(Object.keys(data), 'the stored preferences after the Contestant App loaded').not.toContain(
      'contestantDataConsent'
    );
    expect(data.contestantConsent, 'the old choice was copied into the Contestant App choice').toBeUndefined();
  });
});

/** The administrator the Admin App's prompt tests sign in as. Registered by their `beforeAll` and unregistered by their `afterAll`. */
const ANALYTICS_ADMIN_EMAIL = 'analytics-privacy-admin@test.openvaa.local';

/** The Admin App's consent prompt, open over the Admin home, as the axe scan reaches it: the page is opened by signing in, not by the scan. */
const ADMIN_CONSENT_PROMPT_SCAN: RawAxeRoute = {
  name: 'admin-consent-prompt',
  fixture: 'raw',
  routeId: 'AdminAppHome',
  contentTestId: testIds.admin.consentPrompt
};

/** The consent members stored in the browser's user preferences, by member. */
async function storedConsents(page: Page): Promise<Record<string, unknown>> {
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), PREFS_KEY);
  const data = (JSON.parse(stored ?? '{}') as { data?: Record<string, { consent?: unknown }> }).data ?? {};
  return Object.fromEntries(
    ['dataCollection', 'contestantConsent', 'adminConsent'].flatMap((member) =>
      data[member] ? [[member, data[member].consent]] : []
    )
  );
}

/** Sign in to the Admin App as the prompt tests' administrator and land on the Admin home. */
async function signInToAdminHome(page: Page): Promise<void> {
  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage();
  await loginPage.login(ANALYTICS_ADMIN_EMAIL, TEST_PASSWORD);
  await loginPage.expectAdminHome();
}

test.describe("the Admin App's own consent prompt", () => {
  const admin = new SupabaseAdminClient();

  test.beforeAll(async () => {
    await admin.unregisterUser(ANALYTICS_ADMIN_EMAIL);
    await admin.forceRegisterAdmin(ANALYTICS_ADMIN_EMAIL, TEST_PASSWORD);
  });

  test.afterAll(async () => {
    await admin.unregisterUser(ANALYTICS_ADMIN_EMAIL);
  });

  test('the prompt opens on the first protected page, sends nothing before the choice, passes the axe scan, and after a decline nothing is sent', async ({
    context,
    page
  }, testInfo) => {
    const capture = createRelayCapture(context);
    await signInToAdminHome(page);

    const prompt = page.getByTestId(testIds.admin.consentPrompt);
    await expect(prompt).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    expect(describeBatches(capture), 'the Admin App sent batches while its prompt was open').toStrictEqual([]);

    await assertAxeScan(page, ADMIN_CONSENT_PROMPT_SCAN, testInfo, ADMIN_CONSENT_PROMPT_SCAN.name);

    await prompt.getByRole('button', { name: DECLINED_BUTTON }).click();
    await expect(prompt).toBeHidden({ timeout: TIMEOUTS.slowPage });
    expect(await storedConsents(page), "the stored choices after the Admin App's decline").toStrictEqual({
      adminConsent: 'denied'
    });
    await reachEveryFlushPoint(page);

    // The protected pages again, on a document of their own: the prompt is not asked again and nothing is sent.
    await page.goto(buildRoute({ route: 'AdminAppHome', locale: 'en' }));
    await createAdminLoginPage(page).expectAdminHome();
    await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    await reachEveryFlushPoint(page);
    await expect(prompt).toBeHidden();
    expect(describeBatches(capture), 'the Admin App sent batches after its decline').toStrictEqual([]);
  });

  test('a grant through the prompt stores the Admin App choice alone, and the next navigation sends a view', async ({
    context,
    page
  }) => {
    const capture = createRelayCapture(context);
    await signInToAdminHome(page);

    const prompt = page.getByTestId(testIds.admin.consentPrompt);
    await prompt.getByRole('button', { name: GRANTED_BUTTON }).click();
    await expect(prompt).toBeHidden({ timeout: TIMEOUTS.slowPage });
    expect(await storedConsents(page), "the stored choices after the Admin App's grant").toStrictEqual({
      adminConsent: 'granted'
    });

    await page.goto(buildRoute({ route: 'AdminAppPrivacy', locale: 'en' }));
    await expect(page.getByTestId(testIds.admin.privacy.content)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await flushUntil(
      page,
      () => hasViewUnder(capture, ROUTE.AdminAppPrivacy),
      'the Admin App sent no view of its privacy page after its grant'
    );
    await expect(page.getByTestId(testIds.admin.privacy.content)).toContainText(
      messageOf('privacy', 'notice.choice.current.granted')
    );
  });

  test('a client navigation to the voter app while the prompt is open closes it and records no choice', async ({
    context,
    page
  }) => {
    await seedStoredPreferences(context, { dataCollection: { consent: 'denied', date: '2026-01-01T00:00:00.000Z' } });
    await signInToAdminHome(page);
    const prompt = page.getByTestId(testIds.admin.consentPrompt);
    await expect(prompt).toBeVisible({ timeout: TIMEOUTS.slowPage });

    await createAdminLoginPage(page).followLinkInsideTheApp('/en/');
    await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });

    await expect(prompt, "the Admin App's prompt stayed open on a voter app page").toBeHidden({
      timeout: TIMEOUTS.slowPage
    });
    expect(
      await storedConsents(page),
      'the stored choices after leaving the Admin App with its prompt open'
    ).toStrictEqual({ dataCollection: 'denied' });
  });
});

test.describe('the relay at page leave', () => {
  let proxy: RelayRecordingProxy | undefined;
  let proxiedContext: BrowserContext | undefined;

  test.afterEach(async () => {
    await proxiedContext?.close();
    await proxy?.close();
  });

  test('a keepalive POST to the relay made as the page is left is captured and answered (proxy form)', async ({
    browser
  }, testInfo) => {
    const recording = await startRelayRecordingProxy();
    proxy = recording;
    proxiedContext = await browser.newContext({
      ...devices['Desktop Chrome'],
      baseURL: requireBaseURL(testInfo),
      proxy: { server: recording.server }
    });
    const capture = createRelayCapture(proxiedContext);
    const page = await proxiedContext.newPage();

    await page.goto('/en/');
    await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });

    // Start the send without awaiting it, and leave the page at once.
    await page.evaluate(
      ({ path, body, init }) => {
        void fetch(path, { ...init, body });
      },
      { path: RELAY_PATH, body: JSON.stringify(PAGE_LEAVE_BATCH), init: PAGE_LEAVE_REQUEST_INIT }
    );
    await page.goto('about:blank');

    const pageLeaveBatches = (): Array<RelayBatch> =>
      capture.getBatches().filter((batch) => isPageLeaveBody(JSON.stringify(batch)));
    await expect
      .poll(() => pageLeaveBatches().length, {
        message: 'the send made as the page was left was not captured',
        timeout: TIMEOUTS.slowPage
      })
      .toBe(1);
    expect(pageLeaveBatches()[0], 'the captured request holds the body that was sent').toStrictEqual(PAGE_LEAVE_BATCH);

    // The answer may arrive after the document is gone, when Playwright no longer reports it, so it is read where the request leaves the browser.
    await expect
      .poll(
        () =>
          recording
            .getExchanges()
            .filter((exchange) => isPageLeaveBody(exchange.body))
            .map((exchange) => exchange.status),
        {
          message: "the relay's answer to the send made as the page was left, observed by the recording proxy",
          timeout: TIMEOUTS.slowPage
        }
      )
      .toStrictEqual([204]);
  });
});

test.describe("the application's own send at page leave", () => {
  let proxy: RelayRecordingProxy | undefined;
  let proxiedContext: BrowserContext | undefined;

  test.afterEach(async () => {
    await proxiedContext?.close();
    await proxy?.close();
  });

  test("the application's own send at page leave arrives", async ({ browser }, testInfo) => {
    const recording = await startRelayRecordingProxy();
    proxy = recording;
    proxiedContext = await browser.newContext({
      ...devices['Desktop Chrome'],
      baseURL: requireBaseURL(testInfo),
      proxy: { server: recording.server }
    });
    const page = await proxiedContext.newPage();

    // Consent, then the dataset's one question: the answer makes the navigation to the results, and that navigation sends the batch with the answer.
    await page.goto('/en/');
    await grantConsentViaPopup(page);
    await startToFirstQuestion(page);
    await answerAndAdvanceToResults(page, 'max');
    await expect
      .poll(
        () =>
          recording
            .getExchanges()
            .filter((exchange) => parseBatch(exchange.body).events.some((event) => event.name === 'answer'))
            .map((exchange) => exchange.status),
        {
          message: `the batch with the answer did not reach the relay ${RELAY_PATH} and get 204: the server must run with ANALYTICS_PROVIDER=log, as .env.example sets it`,
          timeout: TIMEOUTS.slowPage
        }
      )
      .toStrictEqual([204]);

    // The results view waits for the view's first flush point, and none is reached before the page is left.
    expect(
      resultsExchanges(recording).map((exchange) => exchange.body),
      'a batch of the results view was sent before the page was left'
    ).toStrictEqual([]);

    // Leave the page, with no flush by hand.
    await page.goto('about:blank');

    await expect
      .poll(() => resultsExchanges(recording).length, {
        message: 'the results view sent no batch to the relay when the page was left',
        timeout: TIMEOUTS.slowPage
      })
      .toBeGreaterThan(0);
    const sentAtLeave = resultsExchanges(recording);
    const names = sentAtLeave.flatMap((exchange) => parseBatch(exchange.body).events.map((event) => event.name));
    expect(names, "the batch sent at page leave holds the results view's view").toContain('view');
    expect(names, 'the batch sent at page leave holds no pageview').not.toContain('pageview');
    expect(
      sentAtLeave.map((exchange) => exchange.status),
      'the relay answered every batch sent at page leave with 204'
    ).toStrictEqual(sentAtLeave.map(() => 204));
  });
});

test.describe('the relay does not hold up the interface', () => {
  test('the interface does not wait for the relay', async ({ context, page }) => {
    // Hold every request to the relay open until the route is ended below.
    const held: Array<Route> = [];
    const endHolding = await routeUntilEnded(
      context,
      (url) => url.pathname === RELAY_PATH,
      (route) => {
        held.push(route);
      }
    );
    const heldNames = (): Array<string> =>
      held.flatMap((route) => parseBatch(route.request().postData()).events.map((event) => event.name));

    await page.goto('/en/');
    await grantConsentViaPopup(page);
    await startToFirstQuestion(page);
    // The answer makes the navigation to the results, and that navigation sends the batch with the answer; the results must show while that batch is held.
    await answerAndAdvanceToResults(page, 'max');
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect
      .poll(heldNames, {
        message: `the batch with the answer is not among the requests to the relay ${RELAY_PATH} held while the results show`,
        timeout: TIMEOUTS.slowPage
      })
      .toContain('answer');
    expect(page.url(), 'the page is still on the results while the relay requests are held').toContain('/results');

    // Stop holding new requests, then release the held ones.
    endHolding();
    for (const route of held.splice(0)) await route.continue();
  });
});
