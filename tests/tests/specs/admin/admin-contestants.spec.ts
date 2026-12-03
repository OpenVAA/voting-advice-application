import {
  accessTokenOf,
  createAdminContestants,
  createAdminContestantsList,
  expect,
  listThroughFunction,
  signInToAdminApp,
  test
} from '../../fixtures/admin/adminContestants.fixture';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createContestantEntityHomePage } from '../../fixtures/contestant/contestantEntityHomePage.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import {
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
  PARTY_AA_NAME,
  REGION_NORTH_NAME,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import { buildRoute } from '../../utils/buildRoute';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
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
 * - `list:` the parties tab shows the reserved party with its alliance, and the address keeps the tab across a reload.
 * - `search:` a name, an election symbol and a masked identifier find a contestant; a party's and a constituency's names do not.
 * - `filters:` the account state, the confirmation and the election narrow the list, the election to its own column; the address holds the search, the filters and the page, and a search keeps the filters.
 * - `refusal:` a candidate who opens the list is sent to the Contestant App's home, and an admin of another project only is refused at the login and has no session to open it with; the project's admin, as the control, is shown it.
 * - `refusal:` the `contestant-admin` Edge Function answers a list request with no token 401, a candidate's and another project's admin's 403, and the project's admin's 200.
 * - Axe scans, light and dark: the candidates tab, the parties tab, and a search that finds nothing.
 *
 * ## What it writes
 *
 * Each of the two describes that sign users in makes its own users and cleans up after them as below. Users whose address begins with the spec's own prefix, and the identity-provider account at its placeholder address: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of the stack's default project only, and the identity-provider account, which edits the reserved candidate kept for it. The tests write on the reserved rows only, which are unconfirmed, as are their nominations, so nothing it writes is read by a voter. `beforeAll` removes what an interrupted run left and puts the reserved rows back as the dataset seeds them, then makes the users; `afterAll` does the same removal and restore and asserts that no user, grant or invitation of the spec is left. Audit rows the tests cause on the reserved rows stay: they go only with the project.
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
  // The hooks make their own steps rather than take the worker fixture: the scans below are declared through the plain Playwright `test`, which knows no fixture of this spec, and a hook that asked for one would fail them.
  let steps: AdminContestantsFixture;

  test.beforeAll(async () => {
    steps = createAdminContestants();
    await steps.removeEverythingUnderPrefix();
    await steps.restoreReservedRows();
    personas = await steps.createPersonas();
  });

  test.afterAll(async () => {
    await steps.removeEverythingUnderPrefix();
    await steps.restoreReservedRows();
    expect(await steps.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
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

    const candidateContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const candidatePage = await candidateContext.newPage();
    const contestantLogin = createContestantLoginPage(candidatePage);
    const contestantHome = createContestantEntityHomePage(candidatePage, new SupabaseAdminClient());
    const fixEntity = { entityType: 'candidate' as const, externalId: CANDIDATE_FIX.externalId };
    await contestantLogin.goToPage();
    await contestantLogin.login(personas.candidate.email, personas.candidate.password);
    await contestantHome.expectLanded(fixEntity);
    await createAdminContestantsList(candidatePage).open();
    await contestantHome.expectLanded(fixEntity);
    await expect(candidatePage.getByTestId(LIST_TEST_IDS.table)).toHaveCount(0);
    await candidateContext.close();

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

  declareLightAndDarkScans({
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
  });

  declareLightAndDarkScans({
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
  });

  declareLightAndDarkScans({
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
  });
});
