import { fileURLToPath } from 'node:url';
import { createAdminCollectionEditor, openAdminPage } from '../../fixtures/admin/adminCollection.fixture';
import {
  accessTokenOf,
  commandPost,
  contestantAppEntityAddress,
  contestantPageAddress,
  createAdminContestantPage,
  createAdminContestantsList,
  expect,
  listThroughFunction,
  restAs,
  rpcAs,
  sessionContextOf,
  sessionCookieNameOf,
  signInToAdminApp,
  test
} from '../../fixtures/admin/adminContestants.fixture';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantEntityHomePage } from '../../fixtures/contestant/contestantEntityHomePage.fixture';
import { createContestantEntityPages } from '../../fixtures/contestant/contestantEntityPages.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantNominationEditor } from '../../fixtures/contestant/contestantNominationEditor.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  ACT_AS_INFO_QUESTION,
  ACT_AS_OPINION_QUESTION,
  ADDRESS_CHANGE_NOTICE_SUBJECT,
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  ALLIANCE_A_NAME,
  CANDIDATE_A,
  CANDIDATE_B,
  CANDIDATE_C,
  CANDIDATE_FIX,
  CANDIDATE_IDP,
  CONSTITUENCY_EXTERNAL_IDS,
  ELECTION_EXTERNAL_IDS,
  ELECTION_NAMES,
  fullNameOf,
  FULLY_ANSWERED_CANDIDATE,
  IDENTITY_MATCH_VALUE,
  IDENTITY_MATCH_VALUE_MASKED,
  IDENTITY_PROVIDER,
  LIST_TAB_INDEX,
  LIST_TEST_IDS,
  NO_MATCH_SEARCH,
  ORGANIZATION,
  PAGE_TEST_IDS,
  PARTY_AA_NAME,
  PLACEHOLDER_DOMAIN_ADDRESS,
  REGION_NORTH_NAME,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import { signInWithSecondFactor } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { routeUntilEnded } from '../../utils/endableRoute';
import { freshInvitationAddress } from '../../utils/invitationConstants';
import { assertSignInLinkShape, openMailedLink, runOriginFromEnv, toRunOrigin } from '../../utils/mailedLink';
import { fillMessage, messageOf } from '../../utils/messages';
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import type { AdminContestantsFixture, AdminContestantsPersonas } from '../../fixtures/admin/adminContestants.fixture';

/**
 * # The Admin App's contestant management
 *
 * An admin of the project finds, reads and fixes the project's contestants in the Admin App, on rows the base dataset reserves for these tests.
 *
 * ## The cases
 *
 * - `dataset:` the reserved contestants are seeded as the tests expect them: five candidates and one organization, each unconfirmed, with their unconfirmed nominations and election symbols.
 * - `dataset:` the spec's users exist, and the identity-provider account carries the identifier it is matched on.
 * - `list:` the admin reaches the list from the Admin home and from the admin menu. The candidates tab shows each reserved candidate's account state, address, masked identifier and one nomination cell per election: a single nomination as its symbol, party and constituency, two in one election as their count. Each name links to that contestant's page.
 * - `menu:` in English and in Finnish, the admin menu names the jobs page by that locale's jobs title and leads there.
 * - `list:` the parties tab shows the reserved party with its alliance, and the address keeps the tab across a reload.
 * - `search:` a name, an election symbol and a masked identifier find a contestant; a party's and a constituency's names do not.
 * - `filters:` the account state, the confirmation and the election narrow the list, the election to its own column; the address holds the search, the filters and the page, and a search keeps the filters.
 * - `refusal:` a candidate who opens the list is sent to the Contestant App's home, and an admin of another project only is refused at the login and has no session to open it with; the project's admin, as the control, is shown it.
 * - `refusal:` the `contestant-admin` Edge Function answers a list request with no token 401, a candidate's and another project's admin's 403, and the project's admin's 200.
 * - Axe scans, light and dark: the candidates tab, the parties tab, and a search that finds nothing.
 * - `open:` a list row opens the contestant's page, which shows each account's support summary and the history.
 * - `fields:` an admin renames a confirmed candidate, and the candidate, signed in elsewhere on a question page, sees the new name on their profile after one navigation inside the entity, without a reload; saving one locale of a party's short name keeps every other stored locale.
 * - `fields:` an admin replaces the portrait, and an upload from a page read before a newer write is refused and stores nothing; the page then carries the current version, and the next upload lands.
 * - `confirm:` the confirmation is set and cleared through a dialog that says what voters will see, and the history names the admin.
 * - `version:` a save over a newer row is refused; the page says so and every form then carries the current row and its version, so a second save keeps the other writer's change, and the confirmation and the portrait save without a second refusal.
 * - `address:` a changed address is confirmed at once, a notice reaches both addresses, and only the new one signs in; a taken and a placeholder-domain address are refused.
 * - `link:` a copied link is shown only after the warning, opens the Contestant App once and fails the second time; a send right after a copy is refused by the shared throttle.
 * - `reveal:` the identity-provider account's identifier is masked until revealed, and the reveal is in the history.
 * - `detach:` the prompt in place of the button names the person and the contestant; the detached user's write is refused; a new address is invited in the same flow.
 * - `second factor:` the account summary says whether the account has one; an admin removes it through a prompt that names the person, the summary then says it has none and offers no removal, and the history names the removal.
 * - `invitation:` an unclaimed invitation is reissued to a changed address; the same request posted from another contestant's page is refused and changes nothing.
 * - `refusal:` a candidate and another project's admin are refused the contestant page, each of its Commands (403) and the admin write functions.
 * - Axe scans, light and dark: the contestant page, its confirmation and copy-link dialogs, and its detach prompt.
 * - `act-as:` the contestant page's Open in Contestant App link opens, in the same tab, the home of a reserved candidate with no account under a banner that names the candidate and no lock, and Exit returns to the contestant page.
 * - `act-as:` acting as that candidate, the admin finds the names read-only, saves an info answer on the profile, an opinion answer and a nomination's election symbol, each read back; the preview leads to the home while a question is unanswered and opens once every one is.
 * - `act-as:` acting as a candidate that has an editor, the admin meets no terms, set-password or address gate and no Log out, in the top bar or on the home, also after a reload; no terms acceptance is written and the editor's account is issued no session.
 * - `act-as:` a reload and a new tab of the act-as home show it again with no Log out, and the Contestant App's root and settings lead the admin to the contestant list.
 * - `act-as:` an admin's save over the editor's newer write is refused as changed with the draft kept, and the editor's save over the admin's newer write likewise.
 * - `act-as:` the admin's answer, portrait and nomination saves are listed in the contestant page's history by the admin, and the editor's own save adds no audit row.
 * - `act-as:` a candidate and another project's admin are shown no act-as page at the address on which the project's admin is, the admin reads answer them no row or NULL, and their answer write is refused.
 * - Axe scans, light and dark: the act-as home and the act-as profile.
 *
 * ## What it writes
 *
 * Each of the describes that sign users in makes its own users and cleans up after them as below; the contestant page's and the act-as describes do so around each test, since their tests change addresses, grants, invitations, answers, portraits and nominations. Users whose address begins with the spec's own prefix, and the identity-provider account at its placeholder address: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of the stack's default project only, and the identity-provider account, which edits the reserved candidate kept for it. The tests write on the reserved rows only, which are unconfirmed, as are their nominations, so nothing it writes is read by a voter. `beforeAll` removes what an interrupted run left and puts the reserved rows back as the dataset seeds them, their answers, their portraits and their nominations' symbols, parents and confirmation included, then makes the users; `afterAll` does the same removal and restore and asserts that no user, grant or invitation of the spec is left. Audit rows the tests cause on the reserved rows stay: they go only with the project.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a password as its subject.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('the reserved contestants', () => {
  test('dataset: the reserved contestants are seeded unconfirmed, with their nominations', async ({
    adminContestants
  }) => {
    for (const candidate of RESERVED_CANDIDATES) {
      const row = await adminContestants.readEntity(candidate.externalId);
      expect(row, candidate.externalId).toBeDefined();
      expect(row?.confirmed, candidate.externalId).toBe(false);
      expect([row?.first_name, row?.last_name]).toEqual([candidate.firstName, candidate.lastName]);
    }
    const organization = await adminContestants.readEntity(ORGANIZATION.externalId);
    expect(organization?.confirmed).toBe(false);
    expect(organization?.name).toEqual({ en: ORGANIZATION.name });

    const nominations = await adminContestants.readNominations(RESERVED_NOMINATIONS.map((n) => n.externalId));
    expect(
      nominations
        .map((n) => ({ externalId: n.external_id, electionSymbol: n.election_symbol, confirmed: n.confirmed }))
        .sort((a, b) => String(a.electionSymbol).localeCompare(String(b.electionSymbol)))
    ).toEqual(RESERVED_NOMINATIONS.map((n) => ({ ...n, confirmed: false })));
  });
});

test.describe("the Admin App's contestant management", () => {
  test.describe.configure({ mode: 'serial' });

  let personas: AdminContestantsPersonas;

  test.beforeAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    personas = await adminContestants.createPersonas();
  });

  test.afterAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
  });

  test('dataset: the personas exist and the identity-provider account carries its identifier', async ({
    adminContestants
  }) => {
    for (const { email } of [personas.admin, personas.candidate, personas.otherAdmin]) {
      expect(await adminContestants.personaExists(email)).toBe(true);
    }
    const account = await adminContestants.identityAccount();
    expect(account?.app_metadata.identity_provider).toBe(IDENTITY_PROVIDER);
    expect(account?.app_metadata.identity_match_value).toBe(IDENTITY_MATCH_VALUE);
  });
});

/** The id of a reserved row, as the list's links name it. */
/**
 * The page data that SvelteKit reloads after an action. Its response comes after the server has read the row, so a write made once it has arrived is one the page has not read.
 * @param page - The page.
 * @returns The response, once it arrives.
 */
function nextPageDataReload(page: Page): Promise<unknown> {
  return page.waitForResponse((response) => response.url().includes('/__data.json'), { timeout: TIMEOUTS.slowPage });
}

async function entityIdOf(externalId: string): Promise<string> {
  const id = (
    await new SupabaseAdminClient().findData(externalId.includes('-or-') ? 'organizations' : 'candidates', {
      external_id: { $eq: externalId }
    })
  ).data?.[0]?.id;
  if (typeof id !== 'string') throw new Error(`no reserved row with external_id ${externalId}`);
  return id;
}

/** A canonical uuid, as the list writes an election id into the address. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const MESSAGES = 'adminApp.contestants';

// Not serial: each case signs in on its own and reads the list as the hooks leave it, so a failure leaves the next case to run.
test.describe('the contestant list', () => {
  let personas: AdminContestantsPersonas;

  test.beforeAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    personas = await adminContestants.createPersonas();
  });

  test.afterAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
  });

  test('list: the candidates tab shows the reserved contestants with their states and nomination cells', async ({
    page,
    adminContestantsList: list
  }) => {
    const title = messageOf(MESSAGES, 'title');
    const listPath = buildRoute({ route: 'AdminAppContestants', locale: 'en' });
    await signInToAdminApp(page, personas.admin);

    // From the Admin home.
    await page.getByRole('link', { name: title, exact: true }).click();
    await list.expectUrl({ tab: null, page: null });
    await list.expectLoaded();

    // From the admin menu.
    const menu = createNavMenu(page);
    await menu.openMobileNav();
    await menu.expectItemLeadsTo(title, listPath);

    await expect(page.getByTestId(LIST_TEST_IDS.tabs).getByTestId(`tab-${LIST_TAB_INDEX.candidate}`)).toHaveAttribute(
      'aria-selected',
      'true'
    );

    const alpha = fullNameOf(CANDIDATE_A);
    const regional = await list.cell(alpha, ELECTION_NAMES.regional);
    await expect(regional).toContainText(CANDIDATE_A.nominations[0].electionSymbol);
    await expect(regional).toContainText(PARTY_AA_NAME);
    await expect(regional).toContainText(REGION_NORTH_NAME);
    await expect(list.fieldCell(alpha, 'state')).toHaveText(messageOf(MESSAGES, 'states.none'));
    await expect(list.fieldCell(alpha, 'confirmed')).toHaveText(messageOf(MESSAGES, 'confirmed.no'));
    await expect(list.nameLink(alpha)).toHaveAttribute(
      'href',
      new RegExp(
        `${buildRoute({ route: 'AdminAppContestants', locale: 'en' })}/candidate/${await entityIdOf(CANDIDATE_A.externalId)}$`
      )
    );

    await expect(await list.cell(fullNameOf(CANDIDATE_B), ELECTION_NAMES.municipal)).toHaveText('2 nominations');
    await expect(await list.cell(fullNameOf(CANDIDATE_B), ELECTION_NAMES.regional)).toHaveText('');
    await expect(list.fieldCell(fullNameOf(CANDIDATE_C), 'externalId')).toHaveText(CANDIDATE_C.externalId);

    const fix = fullNameOf(CANDIDATE_FIX);
    await expect(list.fieldCell(fix, 'state')).toHaveText(messageOf(MESSAGES, 'states.email'));
    await expect(list.fieldCell(fix, 'email')).toHaveText(personas.candidate.email);

    const idp = fullNameOf(CANDIDATE_IDP);
    await expect(list.fieldCell(idp, 'state')).toHaveText(messageOf(MESSAGES, 'states.identityProvider'));
    await expect(list.fieldCell(idp, 'identifier')).toHaveText(IDENTITY_MATCH_VALUE_MASKED);
    await expect(list.fieldCell(idp, 'email')).toHaveText('');
  });

  test("menu: the admin menu names the jobs page in the admin's locale", async ({ page }) => {
    const jobsPath = buildRoute({ route: 'AdminAppJobs', locale: 'en' });
    // The base locale is served without a prefix; every other locale carries its code as the first path segment.
    const locales = [
      { locale: 'en', home: buildRoute({ route: 'AdminAppHome', locale: 'en' }), prefix: '(?:/en)?' },
      { locale: 'fi', home: `/fi${buildRoute({ route: 'AdminAppHome', locale: 'fi' })}`, prefix: '/fi' }
    ];
    await signInToAdminApp(page, personas.admin);

    for (const { locale, home, prefix } of locales) {
      await page.goto(home);
      const menu = createNavMenu(page);
      await menu.openMobileNav();
      const jobsItem = menu
        .items()
        .and(menu.menu.getByRole('link', { name: messageOf('adminApp.jobs', 'title', locale), exact: true }));
      await expect(jobsItem, `the ${locale} menu's jobs item`).toHaveCount(1);
      await expect(jobsItem).toHaveAttribute('href', new RegExp(`^${prefix}${jobsPath}$`));
      await menu.closeNav();
    }
  });

  test('list: the parties tab shows the reserved party with its alliance, and the URL holds the tab', async ({
    page,
    adminContestantsList: list
  }) => {
    await signInToAdminApp(page, personas.admin);
    await list.open();
    await list.expectLoaded();
    await list.tab('organization');
    await expect(list.row(fullNameOf(CANDIDATE_A))).toHaveCount(0);

    const regional = await list.cell(ORGANIZATION.name, ELECTION_NAMES.regional);
    await expect(regional).toContainText(ORGANIZATION.nominations[0].electionSymbol);
    await expect(regional).toContainText(ALLIANCE_A_NAME);
    await expect(regional).toContainText(REGION_NORTH_NAME);
    await expect(list.nameLink(ORGANIZATION.name)).toHaveAttribute(
      'href',
      new RegExp(`/organization/${await entityIdOf(ORGANIZATION.externalId)}$`)
    );

    await page.reload();
    await list.expectLoaded();
    await list.expectUrl({ tab: 'organization' });
    await expect(list.row(ORGANIZATION.name)).toBeVisible();
    await expect(
      page.getByTestId(LIST_TEST_IDS.tabs).getByTestId(`tab-${LIST_TAB_INDEX.organization}`)
    ).toHaveAttribute('aria-selected', 'true');
  });

  test('search: name, election symbol and masked identifier find a contestant; party and constituency names do not', async ({
    page,
    adminContestantsList: list
  }) => {
    const alpha = list.row(fullNameOf(CANDIDATE_A));
    const bravo = list.row(fullNameOf(CANDIDATE_B));
    const echo = list.row(fullNameOf(CANDIDATE_IDP));
    const noResult = page.getByTestId(LIST_TEST_IDS.noResult);
    await signInToAdminApp(page, personas.admin);
    await list.open();
    await list.expectLoaded();

    await list.search(CANDIDATE_B.lastName);
    await expect(bravo).toBeVisible();
    await expect(alpha).toHaveCount(0);

    await list.search(CANDIDATE_A.nominations[0].electionSymbol);
    await expect(alpha).toBeVisible();
    await expect(bravo).toHaveCount(0);

    await list.search(IDENTITY_MATCH_VALUE_MASKED);
    await expect(echo).toBeVisible();
    await expect(alpha).toHaveCount(0);

    // Each name search starts from a list that shows the candidate, so its absence is the search's doing.
    await list.search(CANDIDATE_A.nominations[0].electionSymbol);
    await expect(alpha).toBeVisible();
    await list.search(PARTY_AA_NAME);
    await expect(noResult).toBeVisible();
    await expect(alpha).toHaveCount(0);

    await list.search(CANDIDATE_A.nominations[0].electionSymbol);
    await expect(alpha).toBeVisible();
    await list.search(REGION_NORTH_NAME);
    await expect(noResult).toBeVisible();
    await expect(alpha).toHaveCount(0);
  });

  test('filters: state, confirmed and election narrow the list, and query, filters and page are in the URL', async ({
    page,
    adminContestantsList: list
  }) => {
    const alpha = list.row(fullNameOf(CANDIDATE_A));
    const charlie = list.row(fullNameOf(CANDIDATE_C));
    const echo = list.row(fullNameOf(CANDIDATE_IDP));
    await signInToAdminApp(page, personas.admin);
    await list.open();
    await list.expectLoaded();
    await expect(alpha).toBeVisible();

    await list.filter('state', { value: 'identity-provider' });
    await list.applyFilters();
    await list.expectUrl({ state: 'identity-provider', page: null });
    await expect(echo).toBeVisible();
    await expect(alpha).toHaveCount(0);

    await list.filter('state', { value: '' });
    await list.filter('election', { label: ELECTION_NAMES.municipal });
    await list.applyFilters();
    await list.expectUrl({ state: null, election: UUID });
    await expect(alpha).toBeVisible();
    await expect(charlie).toHaveCount(0);
    expect(await list.nominationHeaders()).toEqual([ELECTION_NAMES.municipal]);

    await list.filter('confirmed', { value: 'yes' });
    await list.applyFilters();
    await list.expectUrl({ confirmed: 'yes', election: UUID });
    await expect(alpha).toHaveCount(0);

    // A search keeps the filters.
    await list.search(CANDIDATE_A.lastName);
    await list.expectUrl({ q: CANDIDATE_A.lastName, confirmed: 'yes', election: UUID });
    await expect(page.getByTestId(LIST_TEST_IDS.noResult)).toBeVisible();

    // The page is in the address: a page past the last says so, and its previous-page link keeps the search and the filters.
    await list.open({ q: CANDIDATE_A.lastName, state: 'none', page: '2' });
    await list.expectLoaded();
    await expect(page.getByTestId(LIST_TEST_IDS.outOfRange)).toBeVisible();
    await expect(page.getByTestId(LIST_TEST_IDS.pager)).toBeVisible();
    await list.previousPage();
    await list.expectUrl({ q: CANDIDATE_A.lastName, state: 'none', page: null });
    await expect(alpha).toBeVisible();
    await expect(page.getByTestId(LIST_TEST_IDS.searchInput)).toHaveValue(CANDIDATE_A.lastName);
  });

  test("refusal: a candidate and another project's admin are refused the list page", async ({ browser, page }) => {
    // The control: the project's admin is shown the list at the same address.
    await signInToAdminApp(page, personas.admin);
    const list = createAdminContestantsList(page);
    await list.open();
    await list.expectLoaded();
    await expect(page.getByTestId(LIST_TEST_IDS.table)).toBeVisible();

    const contestantContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const contestantPage = await contestantContext.newPage();
    const contestantLogin = createContestantLoginPage(contestantPage);
    const contestantHome = createContestantEntityHomePage(contestantPage, new SupabaseAdminClient());
    const fixEntity = { entityType: 'candidate' as const, externalId: CANDIDATE_FIX.externalId };
    await contestantLogin.goToPage();
    await contestantLogin.login(personas.candidate.email, personas.candidate.password);
    await contestantHome.expectLanded(fixEntity);
    await createAdminContestantsList(contestantPage).open();
    await contestantHome.expectLanded(fixEntity);
    await expect(contestantPage.getByTestId(LIST_TEST_IDS.table)).toHaveCount(0);
    await contestantContext.close();

    const otherContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const otherPage = await otherContext.newPage();
    const otherLogin = createAdminLoginPage(otherPage);
    await otherLogin.goToPage();
    await otherLogin.login(personas.otherAdmin.email, personas.otherAdmin.password);
    await otherLogin.expectSaysNotAuthorized();
    await createAdminContestantsList(otherPage).open();
    await otherLogin.expectLoginAddressGivesNoReason();
    await expect(otherPage.getByTestId(LIST_TEST_IDS.table)).toHaveCount(0);
    await otherContext.close();
  });

  test("refusal: the contestant-admin function answers 401 without a token and 403 to a candidate and to another project's admin", async () => {
    expect(await listThroughFunction()).toBe(401);
    expect(await listThroughFunction(await accessTokenOf(personas.candidate))).toBe(403);
    expect(await listThroughFunction(await accessTokenOf(personas.otherAdmin))).toBe(403);
    // The control: the same request as the project's admin is answered.
    expect(await listThroughFunction(await accessTokenOf(personas.admin))).toBe(200);
  });

  declareLightAndDarkScans(
    {
      name: 'admin-contestants-list-candidates',
      routeId: 'AdminAppContestants',
      contentTestId: LIST_TEST_IDS.table,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await createAdminContestantsList(page).open();
      },
      reach: (page) => createAdminContestantsList(page).expectLoaded(),
      proveReach: async (page) => {
        await expect(createAdminContestantsList(page).row(fullNameOf(CANDIDATE_A))).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestants-list-parties',
      routeId: 'AdminAppContestants',
      contentTestId: LIST_TEST_IDS.table,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await createAdminContestantsList(page).open({ tab: 'organization' });
      },
      reach: (page) => createAdminContestantsList(page).expectLoaded(),
      proveReach: async (page) => {
        await expect(createAdminContestantsList(page).row(ORGANIZATION.name)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestants-list-no-result',
      routeId: 'AdminAppContestants',
      contentTestId: LIST_TEST_IDS.noResult,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await createAdminContestantsList(page).open({ q: NO_MATCH_SEARCH });
      },
      reach: (page) => createAdminContestantsList(page).expectLoaded(),
      proveReach: async (page) => {
        await expect(page.getByTestId(LIST_TEST_IDS.table)).toHaveCount(0);
      }
    },
    test
  );
});

/** A portrait the uploads use: a small JPEG. */
const PORTRAIT = fileURLToPath(new URL('../../data/assets/test-poster.jpg', import.meta.url));

/** The actions of the contestant page, each of which refuses a caller who is not the project's admin. */
const PAGE_COMMANDS = [
  'saveRow',
  'confirmNominations',
  'detachAccount',
  'removeAccountSecondFactor',
  'createInvitation',
  'replaceInvitation',
  'changeAccountEmail',
  'sendLink',
  'copyLink',
  'revealIdentifier'
] as const;

/** The path of a reserved row's contestant page. */
async function pagePathOf(type: 'candidate' | 'organization', externalId: string): Promise<string> {
  return contestantPageAddress(type, await entityIdOf(externalId));
}

// Not serial: each case makes its own users and puts the reserved rows back, so a failure leaves the next case to run.
test.describe('the contestant page', () => {
  let personas: AdminContestantsPersonas;
  const fixName = fullNameOf(CANDIDATE_FIX);

  test.beforeEach(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    personas = await adminContestants.createPersonas();
  });

  test.afterEach(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
  });

  test.afterAll(async ({ adminContestants }) => {
    expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
  });

  test('open: a row opens the contestant page with its support summary and history', async ({
    page,
    adminContestantsList: list,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await list.open();
    await list.expectLoaded();
    await list.nameLink(fixName).click();
    await expect(page).toHaveURL(new RegExp(`${await pagePathOf('candidate', CANDIDATE_FIX.externalId)}$`), {
      timeout: TIMEOUTS.slowPage
    });
    await contestant.expectLoaded();
    await expect(contestant.title()).toHaveText(fixName);

    const account = contestant.account(personas.candidate.email);
    await expect(account).toHaveCount(1);
    await expect(contestant.accountField(account, 'email')).toHaveText(personas.candidate.email);
    await expect(contestant.accountField(account, 'email-confirmed')).toHaveText(
      messageOf(MESSAGES, 'account.emailConfirmed')
    );
    await expect(contestant.accountField(account, 'password')).toHaveText(messageOf(MESSAGES, 'account.passwordSet'));
    await expect(contestant.accountField(account, 'method')).toHaveText(messageOf(MESSAGES, 'account.methods.email'));
    await expect(contestant.accountField(account, 'last-sign-in')).not.toBeEmpty();
    await expect(contestant.accountField(account, 'locale')).not.toBeEmpty();
    await expect(contestant.accountField(account, 'identifier')).toHaveCount(0);
    await expect(page.getByTestId(PAGE_TEST_IDS.history)).toBeVisible();
    await expect(page.getByTestId(PAGE_TEST_IDS.invitations)).toBeVisible();
  });

  test('fields: an admin renames the contestant, and the contestant sees it in the profile, the menu heading and the home greeting without a reload', async ({
    browser,
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    // The candidate is confirmed, whose names only an admin may change.
    await adminContestants.setEntityConfirmed(CANDIDATE_FIX.externalId, true);
    const renamed = 'Renamed';

    const contestantContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const contestantPage = await contestantContext.newPage();
    const contestantHome = createContestantEntityHomePage(contestantPage, new SupabaseAdminClient());
    const firstName = contestantPage.getByTestId(testIds.contestant.profile.firstName);
    const menu = createNavMenu(contestantPage);
    const fixEntity = { entityType: 'candidate' as const, externalId: CANDIDATE_FIX.externalId };
    const contestantLogin = createContestantLoginPage(contestantPage);
    await contestantLogin.goToPage();
    await contestantLogin.login(personas.candidate.email, personas.candidate.password);
    await contestantHome.expectLanded(fixEntity);
    await contestantHome.expectHydrated();
    // The candidate looks at their profile, then moves on to the questions, both inside the entity.
    await menu.openMobileNav();
    await menu.menu.getByTestId(testIds.contestant.nav.profile).click();
    await expect(firstName).toHaveValue(CANDIDATE_FIX.firstName, { timeout: TIMEOUTS.slowPage });
    await menu.openMobileNav();
    await menu.menu.getByTestId(testIds.contestant.nav.questions).click();
    await expect(contestantPage).toHaveURL(/\/questions/, { timeout: TIMEOUTS.slowPage });
    // A mark on the document, which a reload would drop.
    await contestantPage.evaluate(() => Object.assign(window, { __notReloaded: true }));

    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    await contestant.fillField('first_name', renamed);
    await contestant.saveFields();
    await expect(contestant.fieldsStatus()).toHaveText(messageOf(MESSAGES, 'notices.saved'), {
      timeout: TIMEOUTS.slowPage
    });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.first_name).toBe(renamed);

    // One navigation inside the entity, from the questions back to the profile, shows the new name.
    await menu.openMobileNav();
    await menu.menu.getByTestId(testIds.contestant.nav.profile).click();
    await expect(firstName).toHaveValue(renamed, { timeout: TIMEOUTS.slowPage });
    // The menu's heading and the home's greeting name the entity by the same refreshed read.
    const renamedWord = new RegExp(`\\b${renamed}\\b`);
    await menu.openMobileNav();
    await menu.expectEntityGroupTitle(renamedWord);
    await menu.menu.getByTestId(testIds.contestant.nav.home).click();
    await contestantHome.expectLanded(fixEntity);
    await expect(contestantPage.getByRole('heading', { level: 1 })).toHaveText(renamedWord, {
      timeout: TIMEOUTS.slowPage
    });
    await expect(contestantPage.getByRole('heading', { level: 1 })).not.toContainText(CANDIDATE_FIX.firstName);
    expect(await contestantPage.evaluate(() => (window as { __notReloaded?: boolean }).__notReloaded)).toBe(true);
    await contestantContext.close();

    // A party's short name: one locale saved, every other stored locale kept.
    await contestant.open('organization', await entityIdOf(ORGANIZATION.externalId));
    await expect(contestant.field('short_name', 'en')).toHaveValue(ORGANIZATION.shortName);
    await contestant.openFieldTranslations('short_name');
    await contestant.fillField('short_name', 'ACP-fi', 'fi');
    await contestant.saveFields();
    await expect(contestant.fieldsStatus()).toHaveText(messageOf(MESSAGES, 'notices.saved'), {
      timeout: TIMEOUTS.slowPage
    });
    const organization = await adminContestants.readEntity(ORGANIZATION.externalId);
    expect(organization?.short_name).toEqual({ en: ORGANIZATION.shortName, fi: 'ACP-fi' });
    expect(organization?.name).toEqual({ en: ORGANIZATION.name });
  });

  test('answers: an admin answers an information question for the contestant on the edit page', async ({
    page,
    adminContestants
  }) => {
    await signInToAdminApp(page, personas.admin);
    await openAdminPage(page, 'AdminAppContestantEdit', {
      entityType: 'candidate',
      entityId: await entityIdOf(CANDIDATE_FIX.externalId)
    });
    const editor = createAdminCollectionEditor(page, 'admin-candidates');
    const answer = page.getByRole('textbox', { name: ACT_AS_INFO_QUESTION.label });
    await answer.fill('Answered by the office');
    // The form takes a text over when its field is left.
    await answer.blur();
    await editor.save();
    await page.reload();
    await expect(answer).toHaveValue('Answered by the office');
    expect(await storedAnswerOf(adminContestants, CANDIDATE_FIX.externalId, ACT_AS_INFO_QUESTION.externalId)).toContain(
      'Answered by the office'
    );
  });

  test("contestant page: the fields' Save stays in view while the form is on screen, and its saved message above Save can be dismissed", async ({
    page,
    adminContestantPage: contestant
  }) => {
    const viewportHeight = 600;
    const savedText = messageOf(MESSAGES, 'notices.saved');
    await page.setViewportSize({ width: 1280, height: viewportHeight });
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    const row = contestant.fieldsRow();
    const save = contestant.fieldsSaveButton();

    const form = await page.getByTestId(PAGE_TEST_IDS.fieldsForm).boundingBox();
    expect(form && form.y + form.height, 'the fields form reaches below the window').toBeGreaterThan(viewportHeight);
    await expect(row).toBeInViewport({ ratio: 1 });
    const stuck = await row.boundingBox();
    expect(stuck && viewportHeight - (stuck.y + stuck.height)).toBeGreaterThanOrEqual(0);
    expect(stuck && viewportHeight - (stuck.y + stuck.height)).toBeLessThanOrEqual(8);

    await contestant.fillField('short_name', 'AA-short', 'en');
    await contestant.saveFields();
    await expect(contestant.fieldsStatus()).toHaveText(savedText, { timeout: TIMEOUTS.slowPage });
    await expect(row.getByTestId(PAGE_TEST_IDS.fieldsStatus)).toHaveCount(1);
    const statusBox = await contestant.fieldsStatus().boundingBox();
    const saveBox = await save.boundingBox();
    expect(statusBox && saveBox && statusBox.y + statusBox.height <= saveBox.y).toBe(true);
    await expect(contestant.status()).toHaveText('');
    await expect(contestant.announcer()).toHaveText(savedText);

    await contestant.fieldsStatusDismiss().click();
    await expect(contestant.fieldsStatus()).toHaveText('');
    await expect(save).toBeFocused();

    // Another action's outcome is shown at the top of the page, not above the fields' Save.
    await contestant.uploadImage(PORTRAIT);
    await expect(contestant.status()).toHaveText(savedText, { timeout: TIMEOUTS.slowPage });
    await expect(contestant.fieldsStatus()).toHaveText('');
    await expect(contestant.announcer()).toHaveText(savedText);
  });

  test('fields: an admin replaces the portrait, and a stale upload is refused', async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    await expect(contestant.image()).toHaveCount(0);

    const uploadReloaded = nextPageDataReload(page);
    await contestant.uploadImage(PORTRAIT);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
    await expect(contestant.image()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await uploadReloaded;
    const uploaded = (await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.image;
    expect(uploaded).toEqual(expect.objectContaining({ path: expect.stringContaining('/candidates/') }));

    // A newer write the page has not read.
    await adminContestants.bumpEntityVersion(CANDIDATE_FIX.externalId);
    await contestant.uploadImage(PORTRAIT);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'changed'), { timeout: TIMEOUTS.slowPage });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.image).toEqual(uploaded);

    // The refusal left the page on the current version, so the next upload lands.
    await contestant.uploadImage(PORTRAIT);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.image).not.toEqual(uploaded);
  });

  test('confirm: confirmed is set and cleared through a dialog that says what voters will see', async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    await expect(contestant.confirmed()).toHaveText(messageOf(MESSAGES, 'confirmed.no'));

    const confirmDialog = await contestant.openConfirmDialog();
    await expect(confirmDialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'dialogs.confirm.body'), { contestant: fixName })
    );
    await confirmDialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.confirm'), exact: true }).click();
    await expect(contestant.confirmed()).toHaveText(messageOf(MESSAGES, 'confirmed.yes'), {
      timeout: TIMEOUTS.slowPage
    });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.confirmed).toBe(true);

    const unconfirmDialog = await contestant.openConfirmDialog();
    await expect(unconfirmDialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'dialogs.unconfirm.body'), { contestant: fixName })
    );
    await unconfirmDialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.unconfirm'), exact: true }).click();
    await expect(contestant.confirmed()).toHaveText(messageOf(MESSAGES, 'confirmed.no'), {
      timeout: TIMEOUTS.slowPage
    });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.confirmed).toBe(false);

    const [latest, before] = [contestant.historyEntries().nth(0), contestant.historyEntries().nth(1)];
    await expect(latest).toContainText(messageOf(MESSAGES, 'history.actions.entityUnconfirm'));
    await expect(latest).toContainText(personas.admin.email);
    await expect(before).toContainText(messageOf(MESSAGES, 'history.actions.entityConfirm'));
  });

  test("version: an admin save over a newer row is refused, and every form then carries the current row, so saving again keeps the other writer's change", async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const draft = 'Drafted';
    const elsewhere = 'Elsewhere';
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    // Another writer changes the last name after the page was read.
    await adminContestants.writeEntityNames(CANDIDATE_FIX.externalId, { last_name: elsewhere });

    await contestant.fillField('first_name', draft);
    await contestant.saveFields();
    await expect(contestant.fieldsChanged()).toHaveText(messageOf(MESSAGES, 'changed'), {
      timeout: TIMEOUTS.slowPage
    });
    // The form shows the row as it now is, the other writer's change included.
    await expect(contestant.field('last_name')).toHaveValue(elsewhere, { timeout: TIMEOUTS.slowPage });
    await expect(contestant.field('first_name')).toHaveValue(CANDIDATE_FIX.firstName);
    expect(await adminContestants.readEntity(CANDIDATE_FIX.externalId)).toEqual(
      expect.objectContaining({ first_name: CANDIDATE_FIX.firstName, last_name: elsewhere })
    );

    // Saving again writes the admin's edit over the current row and keeps the other writer's change.
    await contestant.fillField('first_name', draft);
    const saveReloaded = nextPageDataReload(page);
    await contestant.saveFields();
    await expect(contestant.fieldsStatus()).toHaveText(messageOf(MESSAGES, 'notices.saved'), {
      timeout: TIMEOUTS.slowPage
    });
    await saveReloaded;
    await expect(contestant.fieldsChanged()).toHaveCount(0);
    expect(await adminContestants.readEntity(CANDIDATE_FIX.externalId)).toEqual(
      expect.objectContaining({ first_name: draft, last_name: elsewhere })
    );

    // After a refused confirmation the page carries the current version, and the next one lands. The version is bumped only once the page has read the row after the save above. The reload is slowed, so a refusal announced before the current row is in place would let the next confirmation carry the stale version.
    await adminContestants.bumpEntityVersion(CANDIDATE_FIX.externalId);
    const endSlowReload = await routeUntilEnded(page, '**/__data.json*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.fallback();
    });
    const staleDialog = await contestant.openConfirmDialog();
    await staleDialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.confirm'), exact: true }).click();
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'changed'), { timeout: TIMEOUTS.slowPage });
    endSlowReload();
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.confirmed).toBe(false);
    const confirmDialog = await contestant.openConfirmDialog();
    await confirmDialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.confirm'), exact: true }).click();
    await expect(contestant.confirmed()).toHaveText(messageOf(MESSAGES, 'confirmed.yes'), {
      timeout: TIMEOUTS.slowPage
    });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.confirmed).toBe(true);
  });

  test('address: a changed address is confirmed at once, both addresses get a notice, and only the new one signs in', async ({
    browser,
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const oldAddress = personas.candidate.email;
    const newAddress = freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}changed-`);
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    await contestant.changeAddress(contestant.account(oldAddress), newAddress);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.addressChanged'), {
      timeout: TIMEOUTS.slowPage
    });
    const changed = contestant.account(newAddress);
    await expect(changed).toHaveCount(1);
    await expect(contestant.accountField(changed, 'email-confirmed')).toHaveText(
      messageOf(MESSAGES, 'account.emailConfirmed')
    );

    for (const address of [oldAddress, newAddress]) {
      await expect
        .poll(
          async () => (await adminContestants.mailsTo(address)).some((s) => ADDRESS_CHANGE_NOTICE_SUBJECT.test(s)),
          {
            message: 'the address-change notice reached the address',
            timeout: TIMEOUTS.slowPage
          }
        )
        .toBe(true);
    }

    const signInContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const signInPage = await signInContext.newPage();
    const login = createContestantLoginPage(signInPage);
    await login.goToPage();
    await login.login(oldAddress, personas.candidate.password);
    await login.expectErrorMessage();
    await login.goToPage();
    await login.login(newAddress, personas.candidate.password);
    await createContestantEntityHomePage(signInPage, new SupabaseAdminClient()).expectLanded({
      entityType: 'candidate',
      externalId: CANDIDATE_FIX.externalId
    });
    await signInContext.close();
  });

  test('address: a taken and a placeholder-domain address are refused', async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    const account = contestant.account(personas.candidate.email);

    await contestant.changeAddress(account, personas.admin.email);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'refusals.inUse'), {
      timeout: TIMEOUTS.slowPage
    });
    await contestant.changeAddress(account, PLACEHOLDER_DOMAIN_ADDRESS);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'refusals.placeholderAddress'), {
      timeout: TIMEOUTS.slowPage
    });
    expect(await adminContestants.personaExists(personas.candidate.email)).toBe(true);
  });

  test('link: a copied link is shown after the warning, opens the Contestant App once and fails the second time', async ({
    browser,
    page,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    const dialog = await contestant.openCopyLinkDialog(contestant.account(personas.candidate.email));
    await expect(dialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'dialogs.copyLink.body'), { contestant: fixName })
    );
    await expect(dialog.getByTestId(`${PAGE_TEST_IDS.copyLink}-value`)).toHaveCount(0);
    const link = await contestant.showCopiedLink(dialog);
    assertSignInLinkShape(link, { locale: 'en', type: 'magiclink' });
    await contestant.closeCopyLinkDialog(dialog);
    await expect(contestant.historyEntries().first()).toContainText(messageOf(MESSAGES, 'history.actions.linkCopy'), {
      timeout: TIMEOUTS.slowPage
    });

    const runLink = toRunOrigin(link, runOriginFromEnv());
    const firstContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const firstPage = await firstContext.newPage();
    await openMailedLink(firstPage, runLink);
    await createContestantEntityHomePage(firstPage, new SupabaseAdminClient()).expectLanded({
      entityType: 'candidate',
      externalId: CANDIDATE_FIX.externalId
    });
    await firstContext.close();

    const secondContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const secondPage = await secondContext.newPage();
    await openMailedLink(secondPage, runLink);
    await createContestantLoginPage(secondPage).expectNotice('authError');
    await secondContext.close();
  });

  test('link: a send right after a copy is refused by the shared throttle', async ({
    page,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    const account = contestant.account(personas.candidate.email);
    const dialog = await contestant.openCopyLinkDialog(account);
    await contestant.showCopiedLink(dialog);
    await contestant.closeCopyLinkDialog(dialog);

    await contestant.sendLink(account);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'refusals.throttled'), {
      timeout: TIMEOUTS.slowPage
    });
  });

  test("reveal: the identity-provider account's identifier is masked until revealed, and the reveal is in the history", async ({
    page,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_IDP.externalId));
    const account = contestant.accounts().first();
    await expect(contestant.accountField(account, 'method')).toHaveText(
      messageOf(MESSAGES, 'account.methods.identityProvider')
    );
    await expect(contestant.accountField(account, 'identifier')).toHaveText(IDENTITY_MATCH_VALUE_MASKED);

    await contestant.reveal(account);
    await expect(contestant.accountField(account, 'identifier')).toHaveText(IDENTITY_MATCH_VALUE, {
      timeout: TIMEOUTS.slowPage
    });
    const latest = contestant.historyEntries().first();
    await expect(latest).toContainText(messageOf(MESSAGES, 'history.actions.identifierReveal'), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(latest).toContainText(personas.admin.email);
  });

  test("detach: detaching names the person and the contestant, the detached user's answer write is refused, and a new address is invited", async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const id = await entityIdOf(CANDIDATE_FIX.externalId);
    const answers = (await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.answers ?? {};
    const writeAnswers = () => restAs(personas.candidate, 'PATCH', `candidates?id=eq.${id}`, { answers });
    // The control: the editor's write lands before access is removed.
    const before = await writeAnswers();
    expect(before.status).toBe(200);
    expect(before.body).toHaveLength(1);

    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', id);
    const account = contestant.account(personas.candidate.email);
    const prompt = await contestant.openDetachPrompt(account);
    await expect(prompt).toContainText(personas.candidate.email);
    await expect(prompt).toContainText(fixName);
    await contestant.confirmDetach(account);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.detached'), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(contestant.accounts()).toHaveCount(0);
    await expect(contestant.inviteInput()).toBeFocused();

    const after = await writeAnswers();
    expect(after.body).toEqual([]);

    const invited = freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}invited-`);
    await contestant.invite(invited);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.invitationCreated'), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(contestant.invitations().filter({ hasText: invited })).toHaveCount(1);
  });

  test('second factor: an admin removes the second factor of a contestant, and the summary and the history say so', async ({
    page,
    adminContestantPage: contestant
  }) => {
    await signInWithSecondFactor(personas.candidate);

    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    const account = contestant.account(personas.candidate.email);
    await expect(contestant.accountField(account, 'second-factor')).toHaveText(
      messageOf(MESSAGES, 'account.secondFactorSet')
    );
    const removal = account.getByTestId('admin-contestant-remove-second-factor');
    await removal.click();
    await expect(account.getByTestId('admin-contestant-remove-second-factor-prompt')).toContainText(
      personas.candidate.email
    );
    await account.getByTestId('admin-contestant-remove-second-factor-confirm').click();
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.secondFactorRemoved'), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(contestant.accountField(account, 'second-factor')).toHaveText(
      messageOf(MESSAGES, 'account.secondFactorNotSet')
    );
    await expect(removal).toHaveCount(0);
    await expect(contestant.historyEntries().first()).toContainText(
      messageOf(MESSAGES, 'history.actions.editorSecondFactorRemove')
    );
  });

  test("invitation: an unclaimed invitation is re-issued to a changed address, and is refused from another contestant's page", async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const first = freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}first-`);
    const second = freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}second-`);
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_C.externalId));
    await contestant.invite(first);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.invitationCreated'), {
      timeout: TIMEOUTS.slowPage
    });
    const invitation = contestant.invitations().filter({ hasText: first });
    await expect(invitation).toHaveCount(1);
    await expect(invitation.getByTestId(PAGE_TEST_IDS.invitationState)).toHaveText(
      messageOf(MESSAGES, 'invitation.states.open')
    );

    await contestant.replaceInvitation(invitation, second);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.invitationReplaced'), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(contestant.invitations().filter({ hasText: second })).toHaveCount(1);
    await expect(contestant.invitations().filter({ hasText: first })).toHaveCount(0);
    expect((await adminContestants.invitationsOf(CANDIDATE_C.externalId)).map((row) => row.email)).toEqual([second]);

    // The same invitation, named as another contestant's, is refused and left as it is.
    const [kept] = await adminContestants.invitationsOf(CANDIDATE_C.externalId);
    const other = { type: 'candidate', id: await entityIdOf(CANDIDATE_FIX.externalId) };
    expect(
      await commandPost(page, 'replaceInvitation', {
        contestant: other,
        invitationId: String(kept.id),
        email: freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}third-`)
      })
    ).toMatchObject({ type: 'failure', status: 403 });
    expect(await adminContestants.invitationsOf(CANDIDATE_C.externalId)).toEqual([
      expect.objectContaining({ id: kept.id, email: second })
    ]);
  });

  test("refusal: a candidate and another project's admin are refused the contestant page, its Commands (403) and the admin RPCs", async ({
    browser,
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const id = await entityIdOf(CANDIDATE_FIX.externalId);
    const path = contestantPageAddress('candidate', id);
    const unknownUser = crypto.randomUUID();
    const versionOf = async (): Promise<string> =>
      String((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.updated_at);

    // The controls: the project's admin is shown the page, a Command of it answers past the gate, and an admin function answers past its own.
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', id);
    expect(
      await commandPost(page, 'detachAccount', { contestant: { type: 'candidate', id }, userId: unknownUser })
    ).toMatchObject({
      type: 'failure',
      status: 422
    });
    expect(
      (
        await rpcAs(personas.admin, 'admin_detach_entity_editor', {
          p_entity_type: 'candidate',
          p_entity_id: id,
          p_user_id: unknownUser
        })
      ).code
    ).toBe('P0002');
    const cookieName = await sessionCookieNameOf(page);

    for (const persona of [personas.candidate, personas.otherAdmin]) {
      const context = await sessionContextOf(browser, persona, cookieName);
      const outsider = await context.newPage();
      await outsider.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(outsider).not.toHaveURL(new RegExp(`${path}$`), { timeout: TIMEOUTS.slowPage });
      await expect(outsider.getByTestId(PAGE_TEST_IDS.details)).toHaveCount(0);

      const outsiderSession = await sessionContextOf(browser, persona, cookieName);
      const poster = await outsiderSession.newPage();
      for (const command of PAGE_COMMANDS) {
        expect(await commandPost(poster, command, {}), command).toMatchObject({ type: 'failure', status: 403 });
      }
      await outsiderSession.close();
      await context.close();

      // The confirmation is the property only an administrator sets: the candidate, the entity's own editor, is refused it by enforce_entity_immutability, and another project's admin reads no row to write.
      const version = await versionOf();
      const write = await rpcAs(persona, 'update_entity_properties', {
        p_entity_type: 'candidate',
        p_entity_id: id,
        p_properties: { confirmed: true },
        p_expected_version: version
      });
      expect(write.code, 'update_entity_properties').toBe('P0001');
      expect((write.body as { message?: string }).message, 'update_entity_properties').toMatch(
        persona === personas.candidate
          ? /requires the entity\.confirm permission/
          : /^Entity not found or access denied/
      );
      expect(await versionOf(), 'the refused write left the row as it was').toBe(version);
      const calls: Array<[string, Record<string, unknown>]> = [
        ['admin_detach_entity_editor', { p_entity_type: 'candidate', p_entity_id: id, p_user_id: unknownUser }],
        ['admin_remove_editor_second_factor', { p_entity_type: 'candidate', p_entity_id: id, p_user_id: unknownUser }],
        [
          'admin_create_invitation',
          {
            p_entity_type: 'candidate',
            p_entity_id: id,
            p_email: freshInvitationAddress(ADMIN_CONTESTANTS_ADDRESS_PREFIX)
          }
        ],
        [
          'admin_replace_invitation',
          {
            p_project_id: E2E_PROJECT_ID,
            p_entity_type: 'candidate',
            p_entity_id: id,
            p_invitation_id: crypto.randomUUID()
          }
        ]
      ];
      for (const [name, args] of calls) expect((await rpcAs(persona, name, args)).code, name).toBe('42501');
    }
  });

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-page',
      routeId: 'AdminAppContestant',
      contentTestId: PAGE_TEST_IDS.details,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await page.goto(await pagePathOf('candidate', CANDIDATE_FIX.externalId), { waitUntil: 'domcontentloaded' });
      },
      reach: (page) => createAdminContestantPage(page).expectLoaded(),
      proveReach: async (page) => {
        await expect(createAdminContestantPage(page).account(personas.candidate.email)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-confirm-dialog',
      routeId: 'AdminAppContestant',
      contentTestId: PAGE_TEST_IDS.confirmBody,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await page.goto(await pagePathOf('candidate', CANDIDATE_FIX.externalId), { waitUntil: 'domcontentloaded' });
      },
      reach: async (page) => {
        const contestant = createAdminContestantPage(page);
        await contestant.expectLoaded();
        await contestant.openConfirmDialog();
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(PAGE_TEST_IDS.confirmBody)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-copy-link-dialog',
      routeId: 'AdminAppContestant',
      contentTestId: `${PAGE_TEST_IDS.copyLink}-dialog`,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await page.goto(await pagePathOf('candidate', CANDIDATE_FIX.externalId), { waitUntil: 'domcontentloaded' });
      },
      reach: async (page) => {
        const contestant = createAdminContestantPage(page);
        await contestant.expectLoaded();
        await contestant.openCopyLinkDialog(contestant.account(personas.candidate.email));
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(`${PAGE_TEST_IDS.copyLink}-show`)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-detach-prompt',
      routeId: 'AdminAppContestant',
      contentTestId: `${PAGE_TEST_IDS.detach}-prompt`,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await page.goto(await pagePathOf('candidate', CANDIDATE_FIX.externalId), { waitUntil: 'domcontentloaded' });
      },
      reach: async (page) => {
        const contestant = createAdminContestantPage(page);
        await contestant.expectLoaded();
        await contestant.openDetachPrompt(contestant.account(personas.candidate.email));
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(`${PAGE_TEST_IDS.detach}-prompt`)).toContainText(personas.candidate.email);
      }
    },
    test
  );
});

/** A reserved row as the Contestant App's fixtures take it. */
function reserved(candidate: { externalId: string }): { entityType: 'candidate'; externalId: string } {
  return { entityType: 'candidate', externalId: candidate.externalId };
}

/** The pages an admin acts through in the Contestant App, over one page. */
function actAsPagesOf(page: Page) {
  const admin = new SupabaseAdminClient();
  return {
    banner: createContestantActAsBanner(page),
    entityPages: createContestantEntityPages(page, admin),
    profile: createContestantProfilePage(page),
    question: createContestantQuestionPage(page),
    nominationEditor: createContestantNominationEditor(page, admin)
  };
}

/** Sign a persona in to the Contestant App in a browser context of its own, and wait for the home of the entity it edits. */
async function contestantSignedIn(
  browser: Browser,
  persona: { email: string; password: string },
  entity: { entityType: 'candidate'; externalId: string }
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const login = createContestantLoginPage(page);
  await login.goToPage();
  await login.login(persona.email, persona.password);
  await createContestantEntityHomePage(page, new SupabaseAdminClient()).expectLanded(entity);
  return { context, page };
}

/** The stored answer to a question, as JSON, or `'null'` when there is none. */
async function storedAnswerOf(
  adminContestants: AdminContestantsFixture,
  externalId: string,
  questionExternalId: string
): Promise<string> {
  const answers = ((await adminContestants.readEntity(externalId))?.answers ?? {}) as Record<string, unknown>;
  return JSON.stringify(answers[await adminContestants.questionIdOf(questionExternalId)] ?? null);
}

/** The election symbol a nomination editor save writes in place of the seeded one. */
const ACT_AS_SYMBOL = '898';

// Not serial: each case makes its own users and puts the reserved rows back, so a failure leaves the next case to run.
test.describe('acting as a contestant', () => {
  let personas: AdminContestantsPersonas;
  const alpha = reserved(CANDIDATE_A);
  const fix = reserved(CANDIDATE_FIX);
  const alphaName = new RegExp(CANDIDATE_A.lastName);
  const fixName = new RegExp(CANDIDATE_FIX.lastName);

  test.beforeEach(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    personas = await adminContestants.createPersonas();
  });

  test.afterEach(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
  });

  test.afterAll(async ({ adminContestants }) => {
    expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
  });

  test('act-as: the contestant page opens the Contestant App as the contestant in the same tab, and Exit returns to it', async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const id = await adminContestants.entityIdOf(CANDIDATE_A.externalId);
    const { banner } = actAsPagesOf(page);
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', id);
    await expect(contestant.openInContestantAppLink()).not.toHaveAttribute('target', /.+/);
    await contestant.openInContestantAppLink().click();

    await expect(page).toHaveURL(new RegExp(`${contestantAppEntityAddress('candidate', id)}$`), {
      timeout: TIMEOUTS.slowPage
    });
    await banner.expectBanner(alphaName);
    await banner.expectLock(null);
    await expect(page.getByTestId(testIds.contestant.home.tasks)).toBeVisible();

    await banner.exit();
    await expect(page).toHaveURL(new RegExp(`${contestantPageAddress('candidate', id)}$`), {
      timeout: TIMEOUTS.slowPage
    });
    await contestant.expectLoaded();
    await expect(contestant.title()).toHaveText(fullNameOf(CANDIDATE_A));
  });

  test('act-as: the profile, an info answer, an opinion answer and a nomination detail save as the contestant, the names are read-only and the preview opens', async ({
    page,
    adminContestants
  }) => {
    const pages = actAsPagesOf(page);
    await signInToAdminApp(page, personas.admin);

    // The profile: the names are read-only, and an info answer is saved as it is typed.
    await pages.entityPages.request(alpha, 'profile');
    await pages.entityPages.expectOnProfile(alpha);
    await pages.profile.expectLoaded();
    await pages.banner.expectBanner(alphaName);
    await expect(page.getByTestId(testIds.contestant.profile.identity)).toHaveAttribute(
      'data-name-state',
      'locked-act-as'
    );
    await expect(page.getByTestId(testIds.contestant.profile.firstName)).toBeDisabled();
    await expect(page.getByTestId(testIds.contestant.profile.lastName)).toBeDisabled();
    await pages.profile.typeIntoQuestion(ACT_AS_INFO_QUESTION.label, 'Q');
    await pages.profile.expectAutosaveStatus(ACT_AS_INFO_QUESTION.label, 'saved');
    expect(await storedAnswerOf(adminContestants, CANDIDATE_A.externalId, ACT_AS_INFO_QUESTION.externalId)).toContain(
      '"Q"'
    );

    // An opinion question.
    await pages.entityPages.openQuestion(alpha, { externalId: ACT_AS_OPINION_QUESTION });
    await pages.banner.expectBanner(alphaName);
    await pages.question.selectChoice(0);
    await pages.question.saveAndLeave();
    await expect
      .poll(() => storedAnswerOf(adminContestants, CANDIDATE_A.externalId, ACT_AS_OPINION_QUESTION), {
        timeout: TIMEOUTS.slowPage
      })
      .not.toBe('null');

    // The nominations editor: one detail of the municipal nomination.
    await pages.nominationEditor.openStep(alpha, 'details', {
      elections: [ELECTION_EXTERNAL_IDS.regional, ELECTION_EXTERNAL_IDS.municipal],
      constituencies: [CONSTITUENCY_EXTERNAL_IDS.regionNorth, CONSTITUENCY_EXTERNAL_IDS.municipalityNorthEast]
    });
    await pages.nominationEditor.expectStep('details');
    await pages.banner.expectBanner(alphaName);
    await pages.nominationEditor.typeSymbol({ election: ELECTION_NAMES.municipal }, ACT_AS_SYMBOL);
    await pages.nominationEditor.submit();
    await pages.nominationEditor.expectNoStep();
    const [municipal] = await adminContestants.readNominations([CANDIDATE_A.nominations[1].externalId]);
    expect(municipal?.election_symbol).toBe(ACT_AS_SYMBOL);

    // The preview follows the contestant's rule: closed, and led to the home, while a question is unanswered; open once every question is answered.
    await pages.entityPages.request(alpha, 'preview');
    await pages.entityPages.expectOnHome(alpha);
    await pages.banner.expectBanner(alphaName);
    await expect(page.getByTestId(testIds.contestant.home.preview)).toHaveAttribute('data-preview', 'closed');
    await adminContestants.copyAnswers(FULLY_ANSWERED_CANDIDATE, CANDIDATE_A.externalId);
    await pages.entityPages.request(alpha, 'preview');
    await pages.entityPages.expectOnPreview(alpha);
    await pages.banner.expectBanner(alphaName);
  });

  test('act-as: no gate is shown, no terms acceptance is written, no session is made for the contestant, and no Log out is offered, also after a reload', async ({
    page,
    adminContestants
  }) => {
    const pages = actAsPagesOf(page);
    const adminId = await adminContestants.userIdOf(personas.admin.email);
    const candidateId = await adminContestants.userIdOf(personas.candidate.email);
    const before = {
      adminTerms: await adminContestants.termsAcceptanceCount(adminId),
      candidateTerms: await adminContestants.termsAcceptanceCount(candidateId),
      candidateSignIn: await adminContestants.lastSignInAt(candidateId)
    };
    const headerLogout = page.getByTestId(testIds.shared.header.logout);
    const homeLogout = page.getByTestId(testIds.contestant.home.logout);
    const expectNoGateAndNoLogout = async (): Promise<void> => {
      await pages.banner.expectBanner(fixName);
      await expect(page.getByTestId(testIds.contestant.home.continue)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(testIds.contestant.terms.submit)).toHaveCount(0);
      await expect(page.getByTestId(testIds.contestant.setPasswordGate.container)).toHaveCount(0);
      await expect(page.getByTestId(testIds.contestant.identityProviderGate.container)).toHaveCount(0);
      await expect(headerLogout).toHaveCount(0);
      await expect(homeLogout).toHaveCount(0);
    };

    await signInToAdminApp(page, personas.admin);
    await pages.entityPages.requestHome(fix);
    await pages.entityPages.expectOnHome(fix);
    await expectNoGateAndNoLogout();

    await page.reload();
    await pages.entityPages.expectOnHome(fix);
    await expectNoGateAndNoLogout();

    expect(await adminContestants.termsAcceptanceCount(adminId)).toBe(before.adminTerms);
    expect(await adminContestants.termsAcceptanceCount(candidateId)).toBe(before.candidateTerms);
    expect(await adminContestants.lastSignInAt(candidateId)).toBe(before.candidateSignIn);
  });

  test('act-as: a reload and a new tab show the same act-as page with no Log out, and the app root and the settings lead to the contestant list', async ({
    page,
    adminContestants
  }) => {
    const pages = actAsPagesOf(page);
    const home = contestantAppEntityAddress('candidate', await adminContestants.entityIdOf(CANDIDATE_A.externalId));
    const expectActAsHome = async (on: Page): Promise<void> => {
      await createContestantActAsBanner(on).expectBanner(alphaName);
      await expect(on.getByTestId(testIds.shared.header.logout)).toHaveCount(0);
      await expect(on.getByTestId(testIds.contestant.home.logout)).toHaveCount(0);
    };
    await signInToAdminApp(page, personas.admin);
    await pages.entityPages.requestHome(alpha);
    await pages.entityPages.expectOnHome(alpha);
    await expectActAsHome(page);

    await page.reload();
    await pages.entityPages.expectOnHome(alpha);
    await expectActAsHome(page);

    const tab = await page.context().newPage();
    await tab.goto(home, { waitUntil: 'domcontentloaded' });
    await createContestantEntityPages(tab, new SupabaseAdminClient()).expectOnHome(alpha);
    await expectActAsHome(tab);
    await tab.close();

    const list = createAdminContestantsList(page);
    for (const route of ['ContestantAppHome', 'ContestantAppSettings'] as const) {
      await page.goto(buildRoute({ route, locale: 'en' }), { waitUntil: 'domcontentloaded' });
      await list.expectUrl({});
      await list.expectLoaded();
    }
  });

  test("act-as: a save over the contestant's newer write is refused with the draft kept, and the contestant's save over the admin's likewise", async ({
    browser,
    page,
    adminContestants
  }) => {
    const label = ACT_AS_INFO_QUESTION.label;
    const stored = () => storedAnswerOf(adminContestants, CANDIDATE_FIX.externalId, ACT_AS_INFO_QUESTION.externalId);
    const pages = actAsPagesOf(page);
    await signInToAdminApp(page, personas.admin);
    await pages.entityPages.request(fix, 'profile');
    await pages.entityPages.expectOnProfile(fix);
    await pages.profile.expectLoaded();
    await pages.banner.expectBanner(fixName);

    const own = await contestantSignedIn(browser, personas.candidate, fix);
    const ownPages = actAsPagesOf(own.page);
    await ownPages.entityPages.request(fix, 'profile');
    await ownPages.entityPages.expectOnProfile(fix);
    await ownPages.profile.expectLoaded();
    await ownPages.banner.expectNoBanner();

    // The contestant saves first; the admin's page still holds the version it read.
    await ownPages.profile.typeIntoQuestion(label, 'Own');
    await ownPages.profile.expectAutosaveStatus(label, 'saved');
    await pages.profile.typeIntoQuestion(label, 'Admin');
    await pages.profile.expectAutosaveStatus(label, 'changed');
    await pages.profile.expectQuestionText(label, 'Admin');
    expect(await stored()).toContain('"Own"');

    // The admin saves the draft again over the current row; now the contestant's page holds a stale version.
    await pages.profile.saveAutosaveAgain(label);
    await pages.profile.expectAutosaveStatus(label, 'saved');
    expect(await stored()).toContain('"Admin"');
    await ownPages.profile.typeIntoQuestion(label, 'Later');
    await ownPages.profile.expectAutosaveStatus(label, 'changed');
    await ownPages.profile.expectQuestionText(label, 'OwnLater');
    expect(await stored()).toContain('"Admin"');
    await own.context.close();
  });

  test("act-as: the contestant page's history lists the admin's answer, profile and nomination writes, and the contestant's own save adds no row", async ({
    browser,
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    const pages = actAsPagesOf(page);
    const adminId = await adminContestants.userIdOf(personas.admin.email);
    const byAdmin = async (action: string) =>
      (await adminContestants.auditRowsOn(CANDIDATE_FIX.externalId)).filter(
        (row) => row.action === action && row.actorId === adminId
      );
    await signInToAdminApp(page, personas.admin);

    await pages.entityPages.openQuestion(fix, { externalId: ACT_AS_OPINION_QUESTION });
    await pages.banner.expectBanner(fixName);
    await pages.question.selectChoice(0);
    await pages.question.saveAndLeave();
    await expect
      .poll(() => storedAnswerOf(adminContestants, CANDIDATE_FIX.externalId, ACT_AS_OPINION_QUESTION), {
        timeout: TIMEOUTS.slowPage
      })
      .not.toBe('null');
    expect(await byAdmin('answers.write')).toHaveLength(1);

    await pages.entityPages.request(fix, 'profile');
    await pages.entityPages.expectOnProfile(fix);
    await pages.profile.expectLoaded();
    await pages.profile.uploadPortrait({ path: PORTRAIT });
    await pages.profile.expectLogo();
    await pages.profile.save({ expect: 'navigation' });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.image).not.toBeNull();
    // update_entity_properties records an image as `entity.image`, and the unchanged names and colour add no row.
    const imageWrites = await byAdmin('entity.image');
    expect(imageWrites).toHaveLength(1);
    expect(imageWrites[0].fields).toEqual(['image']);
    expect(await byAdmin('profile.write')).toHaveLength(0);
    expect(await byAdmin('entity.update')).toHaveLength(0);

    await pages.nominationEditor.openStep(fix, 'details', {
      elections: [ELECTION_EXTERNAL_IDS.regional],
      constituencies: [CONSTITUENCY_EXTERNAL_IDS.regionSouth]
    });
    await pages.nominationEditor.expectStep('details');
    await pages.nominationEditor.typeSymbol({ election: ELECTION_NAMES.regional }, ACT_AS_SYMBOL);
    await pages.nominationEditor.submit();
    await pages.nominationEditor.expectNoStep();
    const [nomination] = await adminContestants.readNominations([CANDIDATE_FIX.nominations[0].externalId]);
    expect(nomination?.election_symbol).toBe(ACT_AS_SYMBOL);
    expect(await byAdmin('nominations.write')).toHaveLength(1);

    await contestant.open('candidate', await adminContestants.entityIdOf(CANDIDATE_FIX.externalId));
    // The audit rows on the reserved row stay across tests, so the entries are those of this test's admin.
    for (const action of ['answersWrite', 'entityImage', 'nominationsWrite']) {
      const entry = contestant
        .historyEntries()
        .filter({ hasText: messageOf(MESSAGES, `history.actions.${action}`) })
        .filter({ hasText: personas.admin.email });
      await expect(entry).toHaveCount(1);
    }

    // The contestant's own save is not an admin's write.
    const rowsBefore = (await adminContestants.auditRowsOn(CANDIDATE_FIX.externalId)).length;
    const answerBefore = await storedAnswerOf(adminContestants, CANDIDATE_FIX.externalId, ACT_AS_OPINION_QUESTION);
    const own = await contestantSignedIn(browser, personas.candidate, fix);
    const ownPages = actAsPagesOf(own.page);
    await ownPages.entityPages.openQuestion(fix, { externalId: ACT_AS_OPINION_QUESTION });
    await ownPages.question.selectOtherChoice();
    await ownPages.question.saveAndLeave();
    await expect
      .poll(() => storedAnswerOf(adminContestants, CANDIDATE_FIX.externalId, ACT_AS_OPINION_QUESTION), {
        timeout: TIMEOUTS.slowPage
      })
      .not.toBe(answerBefore);
    expect(await adminContestants.auditRowsOn(CANDIDATE_FIX.externalId)).toHaveLength(rowsBefore);
    await own.context.close();
  });

  test("act-as: a candidate and another project's admin are refused the act-as page, the admin reads and the answer write, where the project's admin is let in", async ({
    browser,
    page,
    adminContestants
  }) => {
    const id = await adminContestants.entityIdOf(CANDIDATE_A.externalId);
    const home = contestantAppEntityAddress('candidate', id);
    const entity = { p_project_id: E2E_PROJECT_ID, p_entity_type: 'candidate', p_entity_id: id };
    const questionId = await adminContestants.questionIdOf(ACT_AS_OPINION_QUESTION);
    const answersBefore = (await adminContestants.readEntity(CANDIDATE_A.externalId))?.answers ?? null;

    // The control: the project's admin, on the same address, acts as the contestant.
    await signInToAdminApp(page, personas.admin);
    await page.goto(home, { waitUntil: 'domcontentloaded' });
    await createContestantActAsBanner(page).expectBanner(alphaName);
    expect((await rpcAs(personas.admin, 'get_entity_user_data', entity)).body).toEqual([
      expect.objectContaining({ id })
    ]);
    const cookieName = await sessionCookieNameOf(page);

    for (const persona of [personas.candidate, personas.otherAdmin]) {
      const context = await sessionContextOf(browser, persona, cookieName);
      const outsider = await context.newPage();
      await outsider.goto(home, { waitUntil: 'load' });
      // A refused user is shown a page of their own, in place or after a redirect, and never the contestant's home.
      const heading = outsider.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(heading).not.toContainText(CANDIDATE_A.lastName);
      await createContestantActAsBanner(outsider).expectNoBanner();
      await context.close();

      const userData = await rpcAs(persona, 'get_entity_user_data', entity);
      expect(userData.status).toBe(200);
      expect(userData.body).toEqual([]);
      const nominations = await rpcAs(persona, 'get_entity_nominations', entity);
      expect(nominations.status).toBe(200);
      expect(nominations.body).toBeNull();
      const parentOptions = await rpcAs(persona, 'get_nomination_parent_options', { ...entity, p_contests: [] });
      expect(parentOptions.status).toBe(200);
      expect(parentOptions.body).toBeNull();

      const version = String((await adminContestants.readEntity(CANDIDATE_A.externalId))?.updated_at);
      const write = await rpcAs(persona, 'upsert_answers', {
        p_entity_type: 'candidate',
        p_entity_id: id,
        p_answers: { [questionId]: { value: 1 } },
        p_expected_version: version
      });
      expect(write.status).toBeGreaterThanOrEqual(400);
      expect(write.code).toBe('P0001');
      expect((await adminContestants.readEntity(CANDIDATE_A.externalId))?.answers ?? null).toEqual(answersBefore);
    }
  });

  declareLightAndDarkScans(
    {
      name: 'admin-act-as-contestant-home',
      routeId: 'ContestantAppEntityHome',
      contentTestId: testIds.contestant.home.tasks,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await createContestantEntityPages(page, new SupabaseAdminClient()).requestHome(reserved(CANDIDATE_A));
      },
      reach: (page) => createContestantEntityPages(page, new SupabaseAdminClient()).expectOnHome(reserved(CANDIDATE_A)),
      proveReach: async (page) => {
        await createContestantActAsBanner(page).expectBanner(new RegExp(CANDIDATE_A.lastName));
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-act-as-contestant-profile',
      routeId: 'ContestantAppProfile',
      contentTestId: testIds.contestant.profile.identity,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await createContestantEntityPages(page, new SupabaseAdminClient()).request(reserved(CANDIDATE_A), 'profile');
      },
      reach: (page) => createContestantProfilePage(page).expectLoaded(),
      proveReach: async (page) => {
        await createContestantActAsBanner(page).expectBanner(new RegExp(CANDIDATE_A.lastName));
      }
    },
    test
  );
});
