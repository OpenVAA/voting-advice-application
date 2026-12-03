import { fileURLToPath } from 'node:url';
import {
  accessTokenOf,
  actionPost,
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
import { createContestantEntityHomePage } from '../../fixtures/contestant/contestantEntityHomePage.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantPasswordResetPage } from '../../fixtures/contestant/contestantPasswordResetPage.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  ADDRESS_CHANGE_NOTICE_SUBJECT,
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  ALLIANCE_A_NAME,
  CANDIDATE_A,
  CANDIDATE_B,
  CANDIDATE_C,
  CANDIDATE_FIX,
  CANDIDATE_IDP,
  ELECTION_NAMES,
  fullNameOf,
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
import { buildRoute } from '../../utils/buildRoute';
import { routeUntilEnded } from '../../utils/endableRoute';
import { freshInvitationAddress } from '../../utils/invitationConstants';
import { assertSignInLinkShape, openMailedLink, runOriginFromEnv, toRunOrigin } from '../../utils/mailedLink';
import { messageOf } from '../../utils/messages';
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { AdminContestantsPersonas } from '../../fixtures/admin/adminContestants.fixture';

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
 * - `detach:` the dialog names the person and the contestant; the detached user's write is refused; a new address is invited in the same flow.
 * - `invitation:` an unclaimed invitation is reissued to a changed address; the same request posted from another contestant's page is refused and changes nothing.
 * - `refusal:` a candidate and another project's admin are refused the contestant page, each of its actions (403) and the admin write functions.
 * - Axe scans, light and dark: the contestant page, and its confirmation, copy-link and detach dialogs.
 *
 * ## What it writes
 *
 * Each of the describes that sign users in makes its own users and cleans up after them as below; the contestant page's describe does so around each test, since its tests change addresses, grants and invitations. Users whose address begins with the spec's own prefix, and the identity-provider account at its placeholder address: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of the stack's default project only, and the identity-provider account, which edits the reserved candidate kept for it. The tests write on the reserved rows only, which are unconfirmed, as are their nominations, so nothing it writes is read by a voter. `beforeAll` removes what an interrupted run left and puts the reserved rows back as the dataset seeds them, then makes the users; `afterAll` does the same removal and restore and asserts that no user, grant or invitation of the spec is left. Audit rows the tests cause on the reserved rows stay: they go only with the project.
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
    // The home's buttons are links with the button role.
    await page.getByRole('button', { name: title, exact: true }).click();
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
    await expect(list.fieldCell(fix, 'state')).toHaveText(messageOf(MESSAGES, 'states.signedIn'));
    await expect(list.fieldCell(fix, 'email')).toHaveText(personas.candidate.email);

    const idp = fullNameOf(CANDIDATE_IDP);
    await expect(list.fieldCell(idp, 'state')).toHaveText(messageOf(MESSAGES, 'states.identityProvider'));
    await expect(list.fieldCell(idp, 'identifier')).toHaveText(IDENTITY_MATCH_VALUE_MASKED);
    await expect(list.fieldCell(idp, 'email')).toHaveText('');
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
    await list.expectUrl({ tab: 'organization' });
    await expect(list.row(ORGANIZATION.name)).toBeVisible({ timeout: 30_000 });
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

    // The page is in the address: a page past the last shows nothing, and its previous-page link keeps the search and the filters.
    await list.open({ q: CANDIDATE_A.lastName, state: 'none', page: '2' });
    await expect(page.getByTestId(LIST_TEST_IDS.noResult)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId(LIST_TEST_IDS.pager)).toBeVisible();
    await list.previousPage();
    await list.expectUrl({ q: CANDIDATE_A.lastName, state: 'none', page: null });
    await expect(alpha).toBeVisible();
    await expect(page.getByTestId(LIST_TEST_IDS.searchInput)).toHaveValue(CANDIDATE_A.lastName);
  });

  test("refusal: a candidate and another project's admin are refused the list page", async ({ browser, page }) => {
    // The control: the project's admin is shown the list at the same address.
    await signInToAdminApp(page, personas.admin);
    await createAdminContestantsList(page).open();
    await expect(page.getByTestId(LIST_TEST_IDS.table)).toBeVisible({ timeout: 30_000 });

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
    await otherLogin.expectLoginAddressSaysLoginFailed();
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
const PAGE_ACTIONS = [
  'saveFields',
  'setConfirmed',
  'uploadImage',
  'detach',
  'createInvitation',
  'replaceInvitation',
  'changeAddress',
  'sendLink',
  'copyLink',
  'reveal'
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
    await contestant.field('first_name').fill(renamed);
    await contestant.saveFields();
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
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
    await contestant.field('short_name', 'fi').fill('ACP-fi');
    await contestant.saveFields();
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
    const organization = await adminContestants.readEntity(ORGANIZATION.externalId);
    expect(organization?.short_name).toEqual({ en: ORGANIZATION.shortName, fi: 'ACP-fi' });
    expect(organization?.name).toEqual({ en: ORGANIZATION.name });
  });

  test('fields: an admin replaces the portrait, and a stale upload is refused', async ({
    page,
    adminContestants,
    adminContestantPage: contestant
  }) => {
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    await expect(contestant.image()).toHaveCount(0);

    await contestant.uploadImage(PORTRAIT);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
    await expect(contestant.image()).toBeVisible({ timeout: TIMEOUTS.slowPage });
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
      messageOf(MESSAGES, 'dialogs.confirm.body').replace('{contestant}', fixName)
    );
    await confirmDialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.confirm'), exact: true }).click();
    await expect(contestant.confirmed()).toHaveText(messageOf(MESSAGES, 'confirmed.yes'), {
      timeout: TIMEOUTS.slowPage
    });
    expect((await adminContestants.readEntity(CANDIDATE_FIX.externalId))?.confirmed).toBe(true);

    const unconfirmDialog = await contestant.openConfirmDialog();
    await expect(unconfirmDialog).toContainText(
      messageOf(MESSAGES, 'dialogs.unconfirm.body').replace('{contestant}', fixName)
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

    await contestant.field('first_name').fill(draft);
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
    await contestant.field('first_name').fill(draft);
    await contestant.saveFields();
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'notices.saved'), { timeout: TIMEOUTS.slowPage });
    await expect(contestant.fieldsChanged()).toHaveCount(0);
    expect(await adminContestants.readEntity(CANDIDATE_FIX.externalId)).toEqual(
      expect.objectContaining({ first_name: draft, last_name: elsewhere })
    );

    // After a refused confirmation the page carries the current version, and the next one lands. The reload is slowed, so a refusal announced before the current row is in place would let the next confirmation carry the stale version.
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
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'refusals.taken'), {
      timeout: TIMEOUTS.slowPage
    });
    await contestant.changeAddress(account, PLACEHOLDER_DOMAIN_ADDRESS);
    await expect(contestant.status()).toHaveText(messageOf(MESSAGES, 'refusals.placeholder'), {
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
    await expect(dialog).toContainText(messageOf(MESSAGES, 'dialogs.copyLink.body').replace('{contestant}', fixName));
    await expect(dialog.getByTestId(`${PAGE_TEST_IDS.copyLink}-link`)).toHaveCount(0);
    const link = await contestant.showCopiedLink(dialog);
    assertSignInLinkShape(link, { locale: 'en', type: 'recovery' });
    await contestant.closeCopyLinkDialog(dialog);
    await expect(contestant.historyEntries().first()).toContainText(messageOf(MESSAGES, 'history.actions.linkCopy'), {
      timeout: TIMEOUTS.slowPage
    });

    const runLink = toRunOrigin(link, runOriginFromEnv());
    const firstContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const firstPage = await firstContext.newPage();
    await openMailedLink(firstPage, runLink);
    await createContestantPasswordResetPage(firstPage).expectShown();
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
    const dialog = await contestant.openDetachDialog(contestant.account(personas.candidate.email));
    await expect(dialog).toContainText(personas.candidate.email);
    await expect(dialog).toContainText(fixName);
    await dialog.getByRole('button', { name: messageOf(MESSAGES, 'actions.detach'), exact: true }).click();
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

    // The same invitation, posted from another contestant's page, is refused and left as it is.
    const [kept] = await adminContestants.invitationsOf(CANDIDATE_C.externalId);
    const otherPath = contestantPageAddress('candidate', await entityIdOf(CANDIDATE_FIX.externalId));
    expect(
      await actionPost(page, otherPath, 'replaceInvitation', {
        invitationId: String(kept.id),
        email: freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}third-`)
      })
    ).toMatchObject({ type: 'failure', status: 403 });
    expect(await adminContestants.invitationsOf(CANDIDATE_C.externalId)).toEqual([
      expect.objectContaining({ id: kept.id, email: second })
    ]);
  });

  test("refusal: a candidate and another project's admin are refused the contestant page, its actions (403) and the admin RPCs", async ({
    browser,
    page,
    adminContestantPage: contestant
  }) => {
    const id = await entityIdOf(CANDIDATE_FIX.externalId);
    const path = contestantPageAddress('candidate', id);
    const unknownUser = crypto.randomUUID();

    // The controls: the project's admin is shown the page, an action of it answers past the gate, and an admin function answers past its own.
    await signInToAdminApp(page, personas.admin);
    await contestant.open('candidate', id);
    expect(await actionPost(page, path, 'detach', { userId: unknownUser })).toMatchObject({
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
      for (const action of PAGE_ACTIONS) {
        expect(await actionPost(poster, path, action, {}), action).toMatchObject({ type: 'failure', status: 403 });
      }
      await outsiderSession.close();
      await context.close();

      const version = String(
        (await new SupabaseAdminClient().findData('candidates', { id: { $eq: id } })).data?.[0]?.updated_at
      );
      const calls: Array<[string, Record<string, unknown>]> = [
        [
          'admin_update_entity',
          { p_entity_type: 'candidate', p_entity_id: id, p_changes: { first_name: 'X' }, p_expected_version: version }
        ],
        ['admin_detach_entity_editor', { p_entity_type: 'candidate', p_entity_id: id, p_user_id: unknownUser }],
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
      name: 'admin-contestant-detach-dialog',
      routeId: 'AdminAppContestant',
      contentTestId: PAGE_TEST_IDS.detachBody,
      open: async (page) => {
        await signInToAdminApp(page, personas.admin);
        await page.goto(await pagePathOf('candidate', CANDIDATE_FIX.externalId), { waitUntil: 'domcontentloaded' });
      },
      reach: async (page) => {
        const contestant = createAdminContestantPage(page);
        await contestant.expectLoaded();
        await contestant.openDetachDialog(contestant.account(personas.candidate.email));
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(PAGE_TEST_IDS.detachBody)).toContainText(personas.candidate.email);
      }
    },
    test
  );
});
