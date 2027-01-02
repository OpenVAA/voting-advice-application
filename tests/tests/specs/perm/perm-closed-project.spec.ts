/**
 * @file perm-closed-project.spec.ts — a project that is not open for voters.
 *
 * Runs on the terminal Playwright node: `data-setup-perm-closed-project` seeds `perm-closed-project`, whose `openForVoters: false` closes the E2E project the dev server serves. The node depends on every leaf of the suite, so no other spec observes the closed project.
 *
 * What it pins: an anonymous visitor sees the existing `MaintenancePage` with `dynamic.voterAppNotAccessible` on the voter app, including on deep links, never the global `ErrorMessage`; the contestant app's login screen still renders its entries, its sign-in screen and the admin login their forms, and a candidate can log in and reach the candidate home, because candidates must be able to answer before a project opens. A grant holder (the admin stored session) sees the real voter app and the admin shell, because preview is decided by what RLS returns to the caller, not by a client-side role check. Over the voter app that grant holder is shown the Preview button, whose card leads back to the Admin App; the open card is scanned in both themes as `voter-home-preview`, which also pins the button's name, its description and its arrow keys.
 *
 * Preview links: the administrator adds a test party with a candidate and makes a preview link on the Admin App's page for trying the apps; a visitor with no session who opens the link reaches the voter app and finds a test candidate in the results; and once the link is withdrawn, the same visitor sees the closed notice again. The describe's `afterAll` withdraws every link and removes every test candidate and party.
 *
 * The project's branding on the entry screens: the closed project carries the `perm-branding` customization, and with no script, in light and in dark, an anonymous visitor's contestant login and admin login paint the brand's theme and font with its logo and favicon, and show the Contestant App poster and the Admin App poster with their alt texts, so the branding, posters included, reaches anon through `get_public_app_settings` before the project opens. Expected colours come from `deriveTheme(PERM_BRANDING_THEME)` and addresses from the customization the writer stored; the teardown empties the column and removes the branding objects.
 *
 * The seeded settings keep the app out of maintenance, so a maintenance page seen here can only have been caused by the project being closed, which the data provider answers as `projectClosed`.
 *
 * The `afterAll` reopens the project (restore layer 1 of 3; the teardown project and the next run's global setup are layers 2 and 3).
 *
 * The last describe pins the contestant app's configuration as an anonymous visitor of the closed project receives it, through `get_public_app_settings`. On the login screen: that it offers sign-in alone for an empty registration matrix and Register beside it for the `code` mode and for the `identity_provider` mode, for candidates and for organizations alone; that it says so while answers are locked, and then offers sign-in alone whatever the matrix allows; and that the heading names the app after the served entity types. On the registration page: that Register leads to it, that it shows the one listed mode's panel directly, and that it offers the identity provider's panel for candidates, and for a party alone without asking. For the registration addresses: that the registration page ends on the login screen where no mode is listed — an empty matrix and answers locked — and that the two screens a registration code leads to end there where the `code` mode is off. Each of those tests first replaces the served entity types whole, each with its registration modes, so nothing a test before it wrote is kept. The answers lock is written by one describe, which takes it off again when it ends. Nothing else is written back: the next setup to run replaces the settings row whole.
 *
 * One state of the login screen and three states of the registration page are scanned in both themes through `declareEntryScans`, which ends in `assertAxeScan`, the scan body the a11y specs share: the one listed mode's panel, the identity provider's panel asking which of the two entity types it registers, and that question after Continue with none chosen. The panel asking the type is also measured at two phone widths, 320 and 390 pixels, in English: no wider than its viewport. Last, under the same settings, every radio of the registration page, of the modes and of the entity types, draws its border, and the provider's panel names each type by its catalogue text.
 *
 * Rigidity contract: every assertion is HARD — no expect.soft, no try/catch wrapping expect(), no .catch fallbacks. Testid-only via `testIds` (`getByRole('heading')` permitted per the maintenance-page pattern); the login screen, the sign-in screen and the registration page are driven through their page objects. The one soft assertion that can fire here is not this file's: `assertAxeScan` reports its raw-i18n-key verdict softly on its own account, so that it cannot hide the axe verdict taken on the same page.
 */

import { deriveTheme } from '@openvaa/app-shared';
import {
  PERM_BRANDING_ADMIN_POSTER_ALT,
  PERM_BRANDING_CONTESTANT_POSTER_ALT,
  PERM_BRANDING_THEME
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createAdminTryApps } from '../../fixtures/admin/adminTryApps.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantRegisterPage } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { createPreviewButton, PREVIEW_TEST_IDS } from '../../fixtures/shared/previewButton.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults } from '../../fixtures/voter/voter-journey.fixture';
import { createVoterHomePage } from '../../fixtures/voter/voterHomePage.fixture';
import { SIGN_IN_REDIRECT_TIMEOUT, TIMEOUTS } from '../../helpers';
import { ADMIN_STORAGE_STATE } from '../../utils/adminCredentials';
import {
  brandingUrlsOf,
  expectBrandFavicon,
  expectBrandFont,
  expectHeaderLogo,
  expectPalettePainted,
  expectPoster,
  shownUrl
} from '../../utils/branding';
import { buildRoute } from '../../utils/buildRoute';
import { declareEntryScans } from '../../utils/entryAxeScan';
import { messageOf, messagesOf } from '../../utils/messages';
import { COLOR_SCHEMES } from '../../utils/nonTextContrast';
import { PHONE_VIEWPORTS, phoneUse } from '../../utils/phoneViewports';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import { startToFirstQuestion } from '../../utils/voterNavigation';
import type { DynamicSettings } from '@openvaa/app-shared';
import type { BrowserContext, Page } from '@playwright/test';
import type { ContestantRegisterPageFixture } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import type { BrandingUrls, ImageUrls } from '../../utils/branding';

/** The candidate the setup project force-registers (its email follows the perm-template fallback contract). */
const CANDIDATE_EMAIL = 'e2e-perm-closed-project-cand-1@test.openvaa.local';

/**
 * The English title of the page a closed voter app shows, read from the message source rather than copied, so a copy edit to a message cannot turn this spec into an assertion about a stale string.
 */
const MAINTENANCE_TITLE = messageOf('dynamic', 'voterAppNotAccessible.title');

/** The three names the contestant app shows for itself, by the entity types the project serves. */
const APP_NAME = messagesOf('dynamic').contestantAppName as {
  candidate: string;
  organization: string;
  candidateAndOrganization: string;
};

const LOGIN_ROUTE = buildRoute({ route: 'ContestantAppLogin', locale: 'en' });
const ADMIN_HOME_ROUTE = buildRoute({ route: 'AdminAppHome', locale: 'en' });
const ADMIN_LOGIN_ROUTE = buildRoute({ route: 'AdminAppLogin', locale: 'en' });
const REGISTER_ROUTE = buildRoute({ route: 'ContestantAppRegister', locale: 'en' });
/** The two screens a checked registration code leads to: the one that asks for an address, and the one that signs in the holder of a used code. */
const REGISTER_EMAIL_ROUTE = buildRoute({ route: 'ContestantAppRegisterCodeEmail', locale: 'en' });
const REGISTER_SIGN_IN_ROUTE = buildRoute({ route: 'ContestantAppRegisterCodeSignIn', locale: 'en' });

/** The brand the closed project carries, derived from the template's inputs. */
const BRAND_THEME = deriveTheme(PERM_BRANDING_THEME);

/** The served entity types as the settings store them. */
type ServedEntityTypes = DynamicSettings['contestantApp']['servedEntityTypes'];

/** Settings that let the identity provider's mode register candidates and organizations, beside the email and code modes for candidates. */
const PROVIDER_FOR_BOTH_TYPES = {
  candidate: { registrationModes: ['identity_provider', 'email', 'code'] },
  organization: { registrationModes: ['identity_provider'] }
} satisfies ServedEntityTypes;

/**
 * Open the registration page under settings that let the identity provider register both entity types, and open the provider's option, which asks which type with none chosen.
 */
async function openProviderAskingTheType(page: Page): Promise<ContestantRegisterPageFixture> {
  const registerPage = createContestantRegisterPage(page);
  await registerPage.open();
  await registerPage.expectListedModes(['identity_provider', 'email', 'code']);
  await registerPage.chooseMode('identity_provider');
  await registerPage.expectPanelOpen('identity_provider');
  await registerPage.expectIdentityProviderPanel(['candidate', 'organization']);
  return registerPage;
}

/**
 * Match a settled URL whose path ends with the given route, whatever locale prefix and search parameters it carries.
 */
function urlOf(route: string): RegExp {
  const escaped = route.replace(/^\/*/, '/').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escaped}(?:[?#]|$)`);
}

/**
 * A poster the closed project's customization must store.
 *
 * @param poster - The poster's addresses, absent when it is not stored.
 * @param name - The poster's name, for the error.
 * @throws When the poster is not stored.
 */
function storedPoster(poster: ImageUrls | undefined, name: string): ImageUrls {
  if (!poster) throw new Error(`perm-closed-project: the closed project stores no ${name}`);
  return poster;
}

/**
 * Request a route directly and assert that the visitor ends on the login page. `toHaveURL` waits, which covers both ways a refusal arrives: a redirect response, and for a page rendered in the browser only, a redirect delivered through the page's data request.
 */
async function expectRefusedToLogin(page: Page, target: string): Promise<void> {
  await page.goto(target);
  await expect(page).toHaveURL(urlOf(LOGIN_ROUTE), { timeout: TIMEOUTS.slowPage });
}

// Declared before the serial describe below, whose `afterAll` reopens the project, so these tests read the branding a closed project serves, and outside it, so that a failure of one does not skip the rest.
test.describe("an anonymous visitor sees the project's branding on the entry screens of a closed project", () => {
  let urls: BrandingUrls;

  test.beforeAll(async () => {
    urls = brandingUrlsOf(await new SupabaseAdminClient().getAppCustomization());
  });

  for (const scheme of COLOR_SCHEMES) {
    test.describe(`${scheme}, with no script`, () => {
      test.use({ javaScriptEnabled: false, colorScheme: scheme });

      test(`the contestant login and the admin login paint the brand (${scheme})`, async ({ page }) => {
        await page.goto(LOGIN_ROUTE);
        await expect(page.getByTestId(testIds.contestant.login.page)).toBeVisible();
        await expectPalettePainted(page, BRAND_THEME[scheme]);
        await expectBrandFont(page, urls.fontFamily);
        await expectHeaderLogo(page, urls.logo[scheme]);
        await expectBrandFavicon(page, urls.favicon);
        const contestantPoster = storedPoster(urls.contestantPoster, 'contestantPoster');
        await expectPoster(
          page,
          contestantPoster,
          shownUrl(contestantPoster, scheme),
          PERM_BRANDING_CONTESTANT_POSTER_ALT.en
        );

        await page.goto(ADMIN_LOGIN_ROUTE);
        await expect(page.getByTestId(testIds.shared.account.password.field)).toBeVisible();
        await expectPalettePainted(page, BRAND_THEME[scheme]);
        await expectBrandFont(page, urls.fontFamily);
        await expectHeaderLogo(page, urls.logo[scheme]);
        await expectBrandFavicon(page, urls.favicon);
        const adminPoster = storedPoster(urls.adminPoster, 'adminPoster');
        await expectPoster(page, adminPoster, shownUrl(adminPoster, scheme), PERM_BRANDING_ADMIN_POSTER_ALT.en);
      });
    });
  }
});

test.describe('a project that is not open for voters', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterAll(async () => {
    await new SupabaseAdminClient().ensureProject();
  });

  test('anon voter home shows the not-released maintenance page, not an error', async ({ page }) => {
    await page.goto('/en');
    await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(MAINTENANCE_TITLE);
    await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();
    await expect(page.getByTestId(testIds.voter.home.startButton)).toBeHidden();
  });

  test('anon voter deep links show maintenance, never an error', async ({ page }) => {
    for (const route of ['/en/elections', '/en/questions']) {
      await page.goto(route);
      await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(MAINTENANCE_TITLE);
      await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();
    }
  });

  test('anon can reach the candidate login and the admin login on a closed project', async ({ page }) => {
    const loginPage = createContestantLoginPage(page);
    await loginPage.openEntryDirectly();
    await loginPage.expectEntryShown();
    await loginPage.expectNoNotice();
    await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();

    // The sign-in screen the login screen leads to, with its form.
    await loginPage.followSignIn();
    await loginPage.expectSignInShown();
    await loginPage.expectInputAttributes();
    await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();

    await page.goto('/en/admin/login');
    await expect(page.getByTestId(testIds.shared.account.password.field)).toBeVisible();
    await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();
  });

  test('a candidate can log in and reach the candidate home on a closed project', async ({ page }) => {
    const loginPage = createContestantLoginPage(page);
    await loginPage.goToPage();
    await loginPage.login(CANDIDATE_EMAIL, TEST_PASSWORD);
    await expect(page).not.toHaveURL(/\/contestant\/login/, { timeout: SIGN_IN_REDIRECT_TIMEOUT });
    await expect(page.getByTestId(testIds.contestant.home.statusMessage)).toBeVisible();
    await expect(page.getByTestId(testIds.shared.errorMessage)).toBeHidden();
  });

  test.describe('grant holder preview', () => {
    test.use({ storageState: ADMIN_STORAGE_STATE });

    test('a grant holder sees the real voter app and the admin shell on a closed project', async ({ page }) => {
      await page.goto('/en');
      await expect(page.getByTestId(testIds.voter.home.startButton)).toBeVisible();
      await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeHidden();

      const preview = createPreviewButton(page);
      await expect(preview.button()).toBeVisible();
      await preview.open();
      await expect(preview.leave()).toBeVisible();
      await expect(preview.leave()).toHaveAttribute('href', urlOf(ADMIN_HOME_ROUTE));

      await page.goto(ADMIN_HOME_ROUTE);
      await expect(page.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible();
    });

    // The voter app's home as an administrator previews it, with the Preview button's card open.
    declareLightAndDarkScans({
      name: 'voter-home-preview',
      routeId: 'Home',
      contentTestId: PREVIEW_TEST_IDS.leave,
      reach: async (page) => {
        await createVoterHomePage(page).goToPage();
        await createPreviewButton(page).open();
      },
      proveReach: async (page) => {
        const preview = createPreviewButton(page);
        await preview.expectNamedAndDescribed();
        await preview.expectMovedByArrowKeys();
      }
    });

    test.describe('a preview link', () => {
      const LINK_NAME = 'E2E preview visitor';
      /** A visitor with no session, who keeps the link's cookie from one test to the next. */
      let visitorContext: BrowserContext;
      let visitor: Page;
      let linkAddress: string;
      /** One in every constituency, so the visitor meets one wherever they choose. */
      let testCandidates: Array<string>;

      test.beforeAll(async ({ browser }) => {
        visitorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
        visitor = await visitorContext.newPage();
      });

      test.afterAll(async ({ browser }) => {
        await visitorContext.close();
        const adminContext = await browser.newContext({ storageState: ADMIN_STORAGE_STATE });
        const tryApps = createAdminTryApps(await adminContext.newPage());
        await tryApps.open();
        await tryApps.removeEverything();
        await adminContext.close();
      });

      test('the administrator adds a test party with a candidate and makes a preview link', async ({ page }) => {
        const tryApps = createAdminTryApps(page);
        await tryApps.open();
        testCandidates = await tryApps.addTestContestants({ parties: 1, listSize: 1 });
        linkAddress = await tryApps.makeLink(LINK_NAME);
        expect(testCandidates).not.toContain('');
      });

      test('a visitor with no session who opens the link reaches the voter app and finds a test candidate in the results', async () => {
        await visitor.goto(linkAddress);
        await createVoterHomePage(visitor).expectPageVisible();
        await expect(visitor.getByTestId(testIds.shared.maintenancePage)).toBeHidden();
        await expect(createPreviewButton(visitor).button()).toBeVisible();

        await startToFirstQuestion(visitor);
        await answerAndAdvanceToResults(visitor, 'max');
        const results = createResultsPage(visitor);
        await results.selectEntityTab('cands');
        await expect(await results.getEntityCard(new RegExp(testCandidates.join('|')))).toBeVisible();
      });

      test('the same visitor sees the closed notice again once the link is withdrawn', async ({ page }) => {
        const tryApps = createAdminTryApps(page);
        await tryApps.open();
        await tryApps.withdrawLink(LINK_NAME);

        await visitor.goto('/en');
        await expect(visitor.getByTestId(testIds.shared.maintenancePage)).toBeVisible();
        await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(MAINTENANCE_TITLE);
        await expect(createPreviewButton(visitor).button()).toHaveCount(0);
      });
    });
  });

  test.describe('the login screen, the registration page and the registration addresses an anonymous visitor receives under each registration matrix', () => {
    let client: SupabaseAdminClient;

    test.beforeAll(() => {
      client = new SupabaseAdminClient();
    });

    test('an empty matrix offers sign-in only, names the app for candidates and refuses every registration address', async ({
      page
    }) => {
      await client.updateAppSettings({
        contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } satisfies ServedEntityTypes }
      });

      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await loginPage.expectRegisterOffered(false);
      await loginPage.expectAnswersLocked(false);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME.candidate);

      await expectRefusedToLogin(page, REGISTER_ROUTE);
      await expectRefusedToLogin(page, REGISTER_EMAIL_ROUTE);
      await expectRefusedToLogin(page, REGISTER_SIGN_IN_ROUTE);
    });

    test('the code mode offers Register on the login screen, and the registration page shows the code field directly', async ({
      page
    }) => {
      await client.updateAppSettings({
        contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['code'] } } satisfies ServedEntityTypes }
      });

      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await loginPage.expectRegisterOffered(true);

      // Register leads to the registration page, which lists the code mode alone.
      const registerPage = createContestantRegisterPage(page);
      await loginPage.followRegister();
      await expect(page).toHaveURL(urlOf(REGISTER_ROUTE), { timeout: TIMEOUTS.slowPage });
      await registerPage.expectSingleMode('code');

      // The two screens a checked code leads to are served, and each leads a visitor who holds no code to the registration page.
      await registerPage.openEmailEntryDirectly();
      await expect(page).toHaveURL(urlOf(REGISTER_ROUTE), { timeout: TIMEOUTS.slowPage });
      await registerPage.expectSingleMode('code');
      await registerPage.openCodeSignInDirectly();
      await expect(page).toHaveURL(urlOf(REGISTER_ROUTE), { timeout: TIMEOUTS.slowPage });
      await registerPage.expectSingleMode('code');
    });

    test("the identity provider mode offers Register on the login screen, and the registration page offers the provider's panel for candidates", async ({
      page
    }) => {
      await client.updateAppSettings({
        contestantApp: {
          servedEntityTypes: { candidate: { registrationModes: ['identity_provider'] } } satisfies ServedEntityTypes
        }
      });

      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await loginPage.expectRegisterOffered(true);

      // Register leads to the registration page, which lists the provider's mode alone and offers its panel for candidates. Leaving for the provider is walked by the identity-provider projects, whose browser trusts the mock issuer's certificate.
      const registerPage = createContestantRegisterPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.followRegister();
      await expect(page).toHaveURL(urlOf(REGISTER_ROUTE), { timeout: TIMEOUTS.slowPage });
      await registerPage.expectSingleMode('identity_provider');
      await registerPage.expectIdentityProviderPanel(['candidate']);

      // The code mode is off, so the two screens a registration code leads to are refused.
      await expectRefusedToLogin(page, REGISTER_EMAIL_ROUTE);
      await expectRefusedToLogin(page, REGISTER_SIGN_IN_ROUTE);
    });

    test("the identity provider mode allowed for organizations alone offers Register, and the registration page offers the provider's panel for a party without asking", async ({
      page
    }) => {
      await client.updateAppSettings({
        contestantApp: {
          servedEntityTypes: {
            candidate: { registrationModes: [] },
            organization: { registrationModes: ['identity_provider'] }
          } satisfies ServedEntityTypes
        }
      });

      const loginPage = createContestantLoginPage(page);
      await loginPage.openEntryDirectly();
      await loginPage.expectEntryShown();
      await loginPage.expectRegisterOffered(true);

      // Register leads to the registration page, which lists the provider's mode alone and names the party as what it registers.
      const registerPage = createContestantRegisterPage(page);
      await loginPage.followRegister();
      await expect(page).toHaveURL(urlOf(REGISTER_ROUTE), { timeout: TIMEOUTS.slowPage });
      await registerPage.expectSingleMode('identity_provider');
      await registerPage.expectIdentityProviderPanel(['organization']);

      // The code mode is off, so the two screens a registration code leads to are refused.
      await expectRefusedToLogin(page, REGISTER_EMAIL_ROUTE);
      await expectRefusedToLogin(page, REGISTER_SIGN_IN_ROUTE);
    });

    test('the heading names the app after the served entity types', async ({ page }) => {
      await client.updateAppSettings({
        contestantApp: { servedEntityTypes: { organization: { registrationModes: [] } } satisfies ServedEntityTypes }
      });
      await page.goto(LOGIN_ROUTE);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME.organization);

      await client.updateAppSettings({
        contestantApp: {
          servedEntityTypes: {
            candidate: { registrationModes: [] },
            organization: { registrationModes: [] }
          } satisfies ServedEntityTypes
        }
      });
      await page.goto(LOGIN_ROUTE);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME.candidateAndOrganization);
    });

    test.describe('while answers are locked', () => {
      test.afterAll(async () => {
        await client.updateAppSettings({ access: { contestantEditing: 'open' } });
      });

      test('the login screen says so to an anonymous visitor, offers sign-in only and refuses every registration address', async ({
        page
      }) => {
        // The matrix allows candidates two modes, so the answers lock is the one thing that closes registration.
        await client.updateAppSettings({
          contestantApp: {
            servedEntityTypes: { candidate: { registrationModes: ['email', 'code'] } } satisfies ServedEntityTypes
          }
        });
        await client.updateAppSettings({ access: { contestantEditing: 'locked' } });

        const loginPage = createContestantLoginPage(page);
        await loginPage.openEntryDirectly();
        await loginPage.expectEntryShown();
        await loginPage.expectAnswersLocked(true);
        await loginPage.expectRegisterOffered(false);

        // The sign-in screen its entry leads to says the same.
        await loginPage.followSignIn();
        await loginPage.expectSignInShown();
        await loginPage.expectSignInAnswersLocked();

        await expectRefusedToLogin(page, REGISTER_ROUTE);
        await expectRefusedToLogin(page, REGISTER_EMAIL_ROUTE);
        await expectRefusedToLogin(page, REGISTER_SIGN_IN_ROUTE);
      });
    });

    declareEntryScans([
      {
        // The login screen where no registration mode is listed: the one entry that leads to the sign-in screen, with nothing beside it.
        // Marker: the sign-in entry, on a screen that says it offers no registration.
        name: 'contestant-login-sign-in-only',
        routeId: 'ContestantAppLogin',
        reach: async (page) => {
          await client.updateAppSettings({
            contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } satisfies ServedEntityTypes }
          });
          const loginPage = createContestantLoginPage(page);
          await loginPage.openEntryDirectly();
          await loginPage.expectEntryShown();
          await loginPage.expectRegisterOffered(false);
        },
        marker: { testId: testIds.contestant.login.signInLink },
        alsoShown: [
          { testId: testIds.contestant.login.page, state: { attribute: 'data-register-offered', value: 'false' } }
        ]
      },
      {
        // The registration page where the code mode is the one listed: its field directly, with nothing to choose.
        // Marker: the code field, on a page that says it lists the code mode alone.
        name: 'contestant-register-single-mode',
        routeId: 'ContestantAppRegister',
        reach: async (page) => {
          await client.updateAppSettings({
            contestantApp: {
              servedEntityTypes: { candidate: { registrationModes: ['code'] } } satisfies ServedEntityTypes
            }
          });
          const registerPage = createContestantRegisterPage(page);
          await registerPage.open();
          await registerPage.expectSingleMode('code');
        },
        marker: { testId: testIds.contestant.register.code },
        alsoShown: [{ testId: testIds.contestant.register.page, state: { attribute: 'data-modes', value: 'code' } }]
      },
      {
        // The registration page with all three modes listed and the identity provider's chosen, so that its panel is the one open, asking which of the two entity types it registers with none chosen.
        // Marker: the group of types, which only the provider's panel registering several renders.
        name: 'contestant-register-identity-provider',
        routeId: 'ContestantAppRegister',
        reach: async (page) => {
          await client.updateAppSettings({ contestantApp: { servedEntityTypes: PROVIDER_FOR_BOTH_TYPES } });
          await openProviderAskingTheType(page);
        },
        marker: { testId: testIds.contestant.register.entityTypes }
      },
      {
        // The same panel after Continue with no type chosen: the group says to choose one, and focus is on the first type.
        // Marker: the group's error.
        name: 'contestant-register-identity-provider-type-required',
        routeId: 'ContestantAppRegister',
        reach: async (page) => {
          await client.updateAppSettings({ contestantApp: { servedEntityTypes: PROVIDER_FOR_BOTH_TYPES } });
          const registerPage = await openProviderAskingTheType(page);
          await registerPage.pressContinue();
          await registerPage.expectEntityTypesError();
        },
        marker: { testId: testIds.contestant.register.entityTypesError }
      }
    ]);

    for (const viewport of PHONE_VIEWPORTS) {
      const width = viewport.width;

      test.describe(`${width}px wide`, () => {
        test.use(phoneUse(viewport));

        test(`phone ${width}: the identity provider's panel asking which entity type to register does not overflow`, async ({
          page
        }) => {
          await client.updateAppSettings({ contestantApp: { servedEntityTypes: PROVIDER_FOR_BOTH_TYPES } });
          await openProviderAskingTheType(page);
          await createPageGeometry(page).expectNoHorizontalOverflow();
        });
      });
    }

    test("the registration page's radios draw their border, and the provider's panel names each entity type from the catalogue", async ({
      page
    }) => {
      await client.updateAppSettings({ contestantApp: { servedEntityTypes: PROVIDER_FOR_BOTH_TYPES } });
      const registerPage = await openProviderAskingTheType(page);
      await registerPage.expectRadiosBordered();
    });
  });
});
