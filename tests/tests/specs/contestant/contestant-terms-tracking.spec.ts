/**
 * @file contestant-terms-tracking.spec.ts.
 *
 * # The consent to usage data at the Contestant App's terms of use
 *
 * In the Contestant App, accepting the terms of use never counts as consent to the collection of usage data. Under the terms the view shows the Contestant App's usage-data notice and a separate, unticked opt-in box; the terms can be accepted with it unticked. Ticking the box writes `granted` to the Contestant App's own member of the stored preferences (`appContext-userPreferences`, `data.contestantConsent.consent`), apart from the voter app's `dataCollection`, and the Contestant App's privacy page offers the consent control by which the choice is given or withdrawn.
 *
 * This spec observes that in a browser, on the `perm-analytics-tracking` dataset, whose settings row turns `analytics.trackEvents` on:
 *  - the view shows the box unticked, passes the suite's axe scan with the box and its notice visible, and the box is reached with Tab and toggled with Space; neither the terms text nor the rest of the view says that accepting the terms allows usage data;
 *  - the unticked box's border has a contrast of at least 3:1 against the view in the light and the dark theme, which axe does not check;
 *  - at 320 px wide the view does not overflow sideways and the box lies inside the viewport;
 *  - ticking the box stores `granted`, after which accepting leads to a menu opening and each Contestant view (`view`, with its visible duration) being sent with a visit id, and no pageview is sent, since the server counts it;
 *  - accepting with the box unticked stores no consent, after which nothing at all is sent to the relay, on the home nor on the next page;
 *  - the privacy page shows the notice and the consent control and passes the axe scan; a grant given there is withdrawn with one click on decline, after which nothing is sent;
 *  - the device holds only allow-listed state in a Contestant session, its Supabase auth cookies included.
 *
 * ## The users
 *
 * Two users, one for each member candidate of the dataset, are registered in `beforeAll` with the suite's helper `registerAndStoreSession` and `acceptTermsOfUse: false`, so each is shown the terms-of-use view at every protected URL until it accepts. The **granting** user ticks the box and accepts in the third test, and the **refusing** user accepts with the box unticked in the fourth; nothing else accepts for them. The helper unregisters any earlier holder of either address first, and the dataset's teardown unregisters both users and asserts that they are gone.
 *
 * Each test opens a browser context from one of the two stored sessions, through `test.use({ storageState })`; the sessions are written by `beforeAll`, before the first context is created. The contexts `beforeAll` opens itself name an empty storage state, since Playwright would otherwise give them the first test's, which does not exist yet. The acceptance is held on the server, so a session stored before it still shows the user's home after it. The consent choice is held in the browser, so each test's context starts with none.
 *
 * ## How events are observed
 *
 * `createRelayCapture` is attached to each test's context before its first navigation. It sees the batches a document sends while it is alive: at a client navigation and at the hidden flush point, which `flushTrackingBuffer` reaches on the same document. A Contestant page counts its view from hydration on, so each page is settled before it is flushed. The server must run with `ANALYTICS_PROVIDER=log`, as `.env.example` sets it, the notice variables set, and in the default consent mode; otherwise the box is not shown and the first assertion about it fails.
 *
 * ## Order
 *
 * The describe is serial: the acceptances of the third and fourth tests remove the view the first two read, and every test reads the dataset's settings row, which only the perm serial chain writes. The project that hosts the spec runs its files one test at a time.
 *
 * The contrast test runs after the serial describe and outside it, so its failure cannot stop the serial tests from running. By then the granting user has accepted, so its own `beforeAll` registers that user again without an acceptance.
 *
 * Rigidity contract: hard assertions only, no retry, every locator behind a fixture.
 */

import { devices, expect, test } from '@playwright/test';
import { isUuidV7 } from '../../../../apps/frontend/src/lib/analytics/uuidv7';
import { CONTESTANT } from '../../../../apps/frontend/src/lib/routes/route';
import { createContestantEntityHomePage } from '../../fixtures/contestant/contestantEntityHomePage.fixture';
import { createContestantPrivacyPage } from '../../fixtures/contestant/contestantPrivacyPage.fixture';
import { createContestantTermsOfUsePage } from '../../fixtures/contestant/contestantTermsOfUsePage.fixture';
import { expectOnlyAllowedDeviceState, readDeviceState } from '../../fixtures/shared/deviceStores.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import {
  createRelayCapture,
  expectNoRelayRequest,
  flushUntil,
  hasVisitId,
  visitIdOf
} from '../../fixtures/shared/relayCapture.fixture';
import { settleNetworkIdle, TIMEOUTS } from '../../helpers';
import { registerAndStoreSession } from '../../setup/shared/registerAndStoreSession';
import { assertAxeScan } from '../../utils/axeScan';
import { assertContestantReach } from '../../utils/contestantAxeScan';
import { measureBorderContrastInSchemes, NON_TEXT_CONTRAST_MINIMUM } from '../../utils/nonTextContrast';
import { NARROW_PHONE, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import {
  ANALYTICS_TERMS_GRANTING_EMAIL,
  ANALYTICS_TERMS_GRANTING_EXTERNAL_ID,
  ANALYTICS_TERMS_GRANTING_STORAGE_STATE,
  ANALYTICS_TERMS_REFUSING_EMAIL,
  ANALYTICS_TERMS_REFUSING_EXTERNAL_ID,
  ANALYTICS_TERMS_REFUSING_STORAGE_STATE,
  TEST_PASSWORD
} from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import { toScanEntry } from '../../utils/themedAxeScans';
import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';
import type { ContestantTermsOfUsePageFixture } from '../../fixtures/contestant/contestantTermsOfUsePage.fixture';
import type { CapturedRelayEvent, RelayCaptureFixture } from '../../fixtures/shared/relayCapture.fixture';
import type { StoredSessionIdentity } from '../../setup/shared/registerAndStoreSession';
import type { RawAxeRoute } from '../../utils/axeScan';
import type { ThemedScanEntry } from '../../utils/themedAxeScans';

/** The message of the waits for a batch, which fail when the relay forwards nothing. */
const RELAY_MESSAGE =
  'the expected batch was not captured: the server must run with ANALYTICS_PROVIDER=log, as .env.example sets it, and in the default consent mode';

/** The terms-of-use view with the opt-in box and its notice, as the suite's shared scan core scans it. Anchored on the box, so the scan waits until the box is rendered; the reach proof's marker is the view's Continue button, which only the protected layout renders for a user who has not accepted. */
const OPT_IN_SCAN: ThemedScanEntry = {
  name: 'contestant-terms-gate-with-opt-in',
  routeId: 'ContestantAppHome',
  contentTestId: testIds.contestant.terms.usageDataOptIn,
  // The test opens the view itself and reads it before the scan, so the scan reaches nothing more.
  reach: async () => {},
  proveReach: (page, label) => assertContestantReach(page, { postLoginTestId: testIds.contestant.terms.submit }, label)
};

/** The Contestant privacy page with its notice and its consent control, scanned where the test has opened it. */
const PRIVACY_CONTROL_SCAN: RawAxeRoute = {
  name: 'contestant-privacy-consent-control',
  fixture: 'raw',
  routeId: 'ContestantAppPrivacy',
  contentTestId: testIds.contestant.privacy.notice
};

/** The two users, registered as editors of the dataset's two member candidates without an acceptance of the terms of use. Each session is stored only once the terms-of-use view has rendered for its user. */
const TERMS_PENDING_IDENTITIES: ReadonlyArray<StoredSessionIdentity> = [
  {
    entityGrants: [{ entityType: 'candidate', externalId: ANALYTICS_TERMS_GRANTING_EXTERNAL_ID }],
    email: ANALYTICS_TERMS_GRANTING_EMAIL,
    password: TEST_PASSWORD,
    storageStatePath: ANALYTICS_TERMS_GRANTING_STORAGE_STATE,
    acceptTermsOfUse: false,
    settledTestId: testIds.contestant.terms.submit
  },
  {
    entityGrants: [{ entityType: 'candidate', externalId: ANALYTICS_TERMS_REFUSING_EXTERNAL_ID }],
    email: ANALYTICS_TERMS_REFUSING_EMAIL,
    password: TEST_PASSWORD,
    storageStatePath: ANALYTICS_TERMS_REFUSING_STORAGE_STATE,
    acceptTermsOfUse: false,
    settledTestId: testIds.contestant.terms.submit
  }
];

/** The base URL of the project, which a context `beforeAll` opens itself does not inherit. */
function requireBaseURL(testInfo: TestInfo): string {
  const baseURL = testInfo.project.use.baseURL;
  if (!baseURL) throw new Error('contestant-terms-tracking: the project has no baseURL.');
  return baseURL;
}

/**
 * Register each identity without an acceptance of the terms of use and store its session, each in a browser context of its own, so that no state of one sign-in reaches another's stored session.
 */
async function registerTermsPendingUsers(
  browser: Browser,
  testInfo: TestInfo,
  identities: ReadonlyArray<StoredSessionIdentity>
): Promise<void> {
  const baseURL = requireBaseURL(testInfo);
  for (const identity of identities) {
    // The empty storage state is explicit: Playwright fills every option `newContext` leaves out from the use options of the test that runs this hook, and the first test's `storageState` names a file this hook has not written yet.
    const context = await browser.newContext({
      ...devices['Desktop Chrome'],
      baseURL,
      storageState: { cookies: [], origins: [] }
    });
    const page = await context.newPage();
    await registerAndStoreSession(page, identity);
    await context.close();
  }
}

/** True when `routeId` belongs to the route whose id is `root`, or to a route under it. */
function isUnder(root: string, routeId: string): boolean {
  return routeId === root || routeId.startsWith(`${root}/`);
}

/** A short description of a captured event, for failure messages. */
function describeEvent(event: CapturedRelayEvent): string {
  return `${event.name} on ${event.routeId}${hasVisitId(event) ? ` with visit id ${String(visitIdOf(event))}` : ''}`;
}

/** The captured events named `name`. */
function eventsNamed(capture: RelayCaptureFixture, name: string): Array<CapturedRelayEvent> {
  return capture.getEvents().filter((event) => event.name === name);
}

/**
 * The consent choice stored on the device, read from the user preferences' `{ version, data }` envelope; `undefined` when no choice is stored.
 */
async function readStoredConsent(context: BrowserContext, page: Page): Promise<string | undefined> {
  const { userPreferences } = await readDeviceState(context, page);
  if (userPreferences === null) return undefined;
  const envelope = JSON.parse(userPreferences) as { data?: { contestantConsent?: { consent?: string } } };
  return envelope.data?.contestantConsent?.consent;
}

/** Open the menu, which buffers a `menu_open` event, and close it again. */
async function openAndCloseMenu(page: Page): Promise<void> {
  const navMenu = createNavMenu(page);
  await navMenu.openMobileNav();
  await navMenu.closeNav();
}

/**
 * Open the terms-of-use view and wait until it has hydrated, so its checkboxes are bound before they are pressed and its view is counted.
 */
async function openTermsView(page: Page): Promise<ContestantTermsOfUsePageFixture> {
  const termsPage = createContestantTermsOfUsePage(page);
  await termsPage.open();
  await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
  return termsPage;
}

test.describe('the consent to usage data at the Contestant terms of use', () => {
  test.describe.configure({ mode: 'serial' });

  let capture: RelayCaptureFixture;

  test.beforeAll(async ({ browser }, testInfo) => {
    await registerTermsPendingUsers(browser, testInfo, TERMS_PENDING_IDENTITIES);
  });

  test.beforeEach(({ context }) => {
    capture = createRelayCapture(context);
  });

  test.describe('as the user who will tick the box', () => {
    test.use({ storageState: ANALYTICS_TERMS_GRANTING_STORAGE_STATE });

    test('the opt-in box is shown unticked, accessible and apart from the terms', async ({ page }, testInfo) => {
      const termsPage = await openTermsView(page);
      await termsPage.expectUsageDataOptInUnticked();

      await assertAxeScan(page, toScanEntry(OPT_IN_SCAN, OPT_IN_SCAN.name, false), testInfo, OPT_IN_SCAN.name);

      await termsPage.toggleUsageDataOptInByKeyboard();
      await expect.poll(() => termsPage.isUsageDataOptInTicked(), { message: 'Space did not tick the box' }).toBe(true);
      await termsPage.toggleUsageDataOptInByKeyboard();
      await expect
        .poll(() => termsPage.isUsageDataOptInTicked(), { message: 'Space did not untick the box' })
        .toBe(false);

      await termsPage.expectNoUsageDataInTerms();
    });
  });

  test.describe('as the same user at 320 px wide', () => {
    test.use({ ...phoneUse(NARROW_PHONE), storageState: ANALYTICS_TERMS_GRANTING_STORAGE_STATE });

    test('the view reflows at 320 px', async ({ page }) => {
      const termsPage = await openTermsView(page);
      await termsPage.expectNoHorizontalOverflow();
      await termsPage.expectUsageDataOptInUnticked();
      await termsPage.expectUsageDataOptInInsideViewport();
    });
  });

  test.describe('as the user who ticks the box', () => {
    test.use({ storageState: ANALYTICS_TERMS_GRANTING_STORAGE_STATE });

    test('ticking the box grants, and the Contestant views after accepting are sent', async ({ context, page }) => {
      const termsPage = await openTermsView(page);
      await termsPage.expectUsageDataOptInUnticked();
      await termsPage.tickUsageDataOptIn();
      await expect
        .poll(() => readStoredConsent(context, page), { message: 'the consent choice stored by the box' })
        .toBe('granted');

      await termsPage.acceptAndAdvance();
      await termsPage.expectLeft();
      await createContestantEntityHomePage(page, new SupabaseAdminClient()).expectLanded({
        entityType: 'candidate',
        externalId: ANALYTICS_TERMS_GRANTING_EXTERNAL_ID
      });

      await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
      await openAndCloseMenu(page);
      await flushUntil(page, () => eventsNamed(capture, 'menu_open').length > 0, RELAY_MESSAGE);

      const unlinkedMenuOpens = eventsNamed(capture, 'menu_open').filter((event) => !isUuidV7(visitIdOf(event)));
      expect(
        unlinkedMenuOpens.map(describeEvent),
        'a menu opening was sent without a UUIDv7 visit id after a grant'
      ).toEqual([]);

      const views = eventsNamed(capture, 'view');
      expect(views.length, 'no view was captured').toBeGreaterThan(0);
      expect(
        views.filter((event) => !isUnder(CONTESTANT, event.routeId)).map(describeEvent),
        `a view outside the Contestant App (${CONTESTANT}) was captured`
      ).toEqual([]);
      expect(
        views.filter((event) => !isUuidV7(visitIdOf(event))).map(describeEvent),
        'a view was sent without a UUIDv7 visit id after a grant'
      ).toEqual([]);
      expect(eventsNamed(capture, 'pageview').map(describeEvent), 'a pageview was sent from the browser').toEqual([]);
    });
  });

  test.describe('as the user who accepts with the box unticked', () => {
    test.use({ storageState: ANALYTICS_TERMS_REFUSING_STORAGE_STATE });

    test('accepting with the box unticked stores no consent and sends nothing', async ({ context, page }) => {
      const termsPage = await openTermsView(page);
      await termsPage.expectUsageDataOptInUnticked();
      await termsPage.acceptAndAdvance();
      await termsPage.expectLeft();
      await createContestantEntityHomePage(page, new SupabaseAdminClient()).expectLanded({
        entityType: 'candidate',
        externalId: ANALYTICS_TERMS_REFUSING_EXTERNAL_ID
      });

      // The home has hydrated once the network settles; the menu opening is buffered, and every flush point of the same document then sends nothing, before or after the acceptance.
      await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
      await openAndCloseMenu(page);
      await expectNoRelayRequest(page, capture, 'a batch was sent before or after an acceptance with the box unticked');

      // The next document load is a navigation away from the home, so the home's page-hide flush is captured too.
      const privacyPage = createContestantPrivacyPage(page);
      await privacyPage.open();
      await openAndCloseMenu(page);
      await expectNoRelayRequest(page, capture, 'a batch was sent on the page after the acceptance');

      expect(await readStoredConsent(context, page), 'the acceptance stored a consent choice').toBeUndefined();
    });
  });

  test.describe('on the privacy page and in the session', () => {
    test.use({ storageState: ANALYTICS_TERMS_GRANTING_STORAGE_STATE });

    test('a grant is withdrawn on the privacy page in one click, and nothing is sent after it', async ({
      context,
      page
    }, testInfo) => {
      const privacyPage = createContestantPrivacyPage(page);
      await privacyPage.open();
      await privacyPage.expectNotice();
      await privacyPage.expectConsentControl();
      await assertAxeScan(page, PRIVACY_CONTROL_SCAN, testInfo, PRIVACY_CONTROL_SCAN.name);

      await privacyPage.grant();
      await expect
        .poll(() => readStoredConsent(context, page), { message: 'the stored consent choice after agreeing' })
        .toBe('granted');
      await openAndCloseMenu(page);
      await flushUntil(page, () => eventsNamed(capture, 'menu_open').length > 0, RELAY_MESSAGE);

      capture.clear();
      await privacyPage.refuse();
      await expect
        .poll(() => readStoredConsent(context, page), { message: 'the stored consent choice after declining' })
        .toBe('denied');
      await openAndCloseMenu(page);
      await expectNoRelayRequest(page, capture, 'a batch was sent on the privacy page after the withdrawal');

      await privacyPage.goHome();
      await createContestantEntityHomePage(page, new SupabaseAdminClient()).expectLanded({
        entityType: 'candidate',
        externalId: ANALYTICS_TERMS_GRANTING_EXTERNAL_ID
      });
      await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
      await openAndCloseMenu(page);
      await expectNoRelayRequest(page, capture, 'a batch was sent after navigating on from the withdrawal');
    });

    test('the device holds only allow-listed state', async ({ context, page }) => {
      const homePage = createContestantEntityHomePage(page, new SupabaseAdminClient());
      await homePage.open();
      await homePage.expectLanded({ entityType: 'candidate', externalId: ANALYTICS_TERMS_GRANTING_EXTERNAL_ID });
      await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
      await openAndCloseMenu(page);
      await expectOnlyAllowedDeviceState(context, page);
    });
  });
});

test.describe('the opt-in box in the light and the dark theme', () => {
  test.use({ storageState: ANALYTICS_TERMS_GRANTING_STORAGE_STATE });

  test.beforeAll(async ({ browser }, testInfo) => {
    await registerTermsPendingUsers(browser, testInfo, [TERMS_PENDING_IDENTITIES[0]]);
  });

  test('the unchecked opt-in box has a border of at least 3:1 contrast in the light and the dark theme', async ({
    page
  }, testInfo) => {
    const ratios = await measureBorderContrastInSchemes(page, async () => {
      const termsPage = await openTermsView(page);
      await termsPage.expectUsageDataOptInUnticked();
      return termsPage.getUsageDataOptIn();
    });
    for (const [scheme, ratio] of Object.entries(ratios))
      testInfo.annotations.push({ type: 'border-contrast', description: `${scheme}=${ratio.toFixed(2)}` });
    for (const [scheme, ratio] of Object.entries(ratios))
      expect(ratio, `the border contrast of the unchecked opt-in box in the ${scheme} theme`).toBeGreaterThanOrEqual(
        NON_TEXT_CONTRAST_MINIMUM
      );
  });
});
