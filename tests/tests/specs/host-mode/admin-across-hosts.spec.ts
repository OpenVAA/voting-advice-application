import { randomUUID } from 'node:crypto';
import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createAdminForgotPasswordPage, setUpSecondFactor } from '../../fixtures/admin/admin-account-flows';
import { createAdminContestantPage } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createAdminSetPasswordGate } from '../../fixtures/admin/adminSetPasswordGate.fixture';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { expectHostModeRun, setAdminSecondFactor, theOneCentralLink } from '../../fixtures/host-mode/hostMode.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { TIMEOUTS } from '../../helpers';
import { rpcAs, signInWithSecondFactor } from '../../utils/authApi';
import { assertAxeScan } from '../../utils/axeScan';
import {
  ADMIN_ACROSS_HOSTS_ADDRESS_PREFIX as ADDRESS_PREFIX,
  freshPassword,
  RECOVERY_CANDIDATE_EXTERNAL_ID,
  SIGN_IN_LINK_EMAIL_SUBJECT
} from '../../utils/invitationConstants';
import { openMailedLink } from '../../utils/mailedLink';
import { fillMessage, messageOf } from '../../utils/messages';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Page } from '@playwright/test';
import type { AdminSecondFactor } from '../../fixtures/host-mode/hostMode.fixture';

/**
 * # The Admin App's flows that cross hosts
 *
 * It runs only in the opt-in project `admin-across-hosts`, under both `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`: the Admin App is served on the central host 'admin.localhost' alone, the Voter and Contestant Apps on the suite project's host `e2e.localhost` alone, and a session belongs to the host it was made on.
 *
 * 0. The central host serves the Admin App's sign-in page, with no link to a Voter App, and answers 404 at its `/`; the project host does not serve the Admin App.
 * 1. An administrator opens a contestant on the central host, follows "Open in Contestant App", signs in once on the project host, acts as that contestant and exits to the contestant's page on the central host.
 * 2. An administrator who signs in on the project host with no contestant to act as is led to the central host's contestants.
 * 3. A person with no account, invited as a project admin, asks for a mail on the central host, opens its link, sets a password and is in the Admin App; the invitation is their grant.
 * 4. A person with an account and no grant, invited as a project editor, signs in on the central host with their password and is in the Admin App.
 * 5. An address whose one invitation is a candidate's is shown the same "email sent" page and is mailed nothing.
 * 6. While the Contestant App is closed, an administrator still signs in on the project host from a contestant's link and acts as the contestant, and a visitor who opens the sign-in page there is shown the maintenance page.
 * 7. An administrator signed in on the project host who opens a contestant that does not exist is led to the central host's contestants.
 * 8. A person invited to administer an account that has no project asks for a mail on the central host, opens its link and is asked for the account's first project; creating it leads to the set-password gate of that project's Admin App, and then to its home.
 * 9. While the deployment asks every administrator for a second factor, an account's administrator with no project and no factor is shown the set-up in place of the start page, also when opening the start page's address, and reaches the start page once the code is given.
 * 10. An administrator of two projects unfolds the menu's project chooser, which offers both and has no accessibility violation in the light or the dark theme.
 *
 * Each test makes the user it needs, so none depends on another's outcome. Whether a request sent a mail is read from the request's completion witness, never from a fixed wait.
 *
 * ## What it writes
 *
 * Users and invitations under the spec's address prefix, removed before and after with their grants; `afterAll` asserts that nothing is left. It reads one candidate of the base dataset and changes nothing of it. Tests 8 and 9 each make an account named after the prefix, test 8 with the project created in it, and test 10 makes one with an archived project; all three are removed. Test 9 sets the deployment's `admin_second_factor` to `all` and puts the value it replaced back in the test's own hook. Test 6 closes the Contestant App in the project's settings and opens it again, in the test's own hook and once more in `afterAll`.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No token, link or password is logged.
 */

const LOCALE = 'en';

/** The `next` of a link a request made in the Admin App earns. */
const ADMIN_NEXT = '/admin';

const centralOrigin = centralOriginFromEnv();
const projectOrigin = runOriginFromEnv();

const flow = createInvitationFlow(new SupabaseAdminClient(), {
  addressPrefix: ADDRESS_PREFIX,
  dedicatedRows: { candidate: RECOVERY_CANDIDATE_EXTERNAL_ID }
});

test.use({ baseURL: centralOrigin });

/** The account of the start page's test, and the label its project's address starts with. */
const ACCOUNT_NAME = `${ADDRESS_PREFIX}account`;
const START_LABEL = 'admin-start';

/** The account of the second-factor test, which gets no project. */
const SECOND_FACTOR_ACCOUNT_NAME = `${ADDRESS_PREFIX}second-factor-account`;

/** The account of the project chooser's test, and its one project. */
const CHOOSER_ACCOUNT_NAME = `${ADDRESS_PREFIX}chooser-account`;
const CHOOSER_PROJECT_NAME = 'Another project';

const service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());

/** Remove the spec's accounts with every project in them. */
async function removeAccount(): Promise<void> {
  const { data, error } = await service
    .from('accounts')
    .select('id')
    .in('name', [ACCOUNT_NAME, SECOND_FACTOR_ACCOUNT_NAME, CHOOSER_ACCOUNT_NAME]);
  if (error) throw new Error(`reading the test accounts failed: ${error.message}`);
  for (const { id } of data) {
    const projects = await service.from('projects').delete().eq('account_id', id);
    const account = await service.from('accounts').delete().eq('id', id);
    const failed = projects.error ?? account.error;
    if (failed) throw new Error(`removing the test account failed: ${failed.message}`);
  }
}

/** Make an account with no project; answers its id. */
async function createAccount(name: string): Promise<string> {
  const { data: account, error } = await service.from('accounts').insert({ name }).select('id').single();
  if (error) throw new Error(`creating the test account failed: ${error.message}`);
  return account.id;
}

/** Make the account of the start page's test, with no project, and invite an address to administer it, as a global admin. */
async function accountInviting(email: string): Promise<string> {
  const accountId = await createAccount(ACCOUNT_NAME);
  const operator = await flow.createUserWithPassword();
  const operatorId = (await new SupabaseAdminClient().getAuthUserByEmail(operator.email))?.id;
  const granted = await service
    .from('grants')
    .insert({ user_id: String(operatorId), scope: 'global', role: 'admin', target_type: null, target_id: null });
  if (granted.error) throw new Error(`the operator's grant failed: ${granted.error.message}`);
  const { accessToken } = await signInWithSecondFactor(operator);
  const { status } = await rpcAs('invite_account_admin', { p_account_id: accountId, p_email: email }, accessToken);
  expect(status, 'the invitation').toBe(200);
  return accountId;
}

test.beforeAll(async () => {
  await flow.removeEverythingUnderPrefix();
  await removeAccount();
});

test.afterAll(async () => {
  await openContestantApp(true);
  await removeAccount();
  await flow.removeEverythingUnderPrefix();
  expect(await flow.leftoversUnderPrefix(), 'what the spec left under its address prefix').toEqual({
    invitations: 0,
    users: 0
  });
});

/** Open or close the suite project's Contestant App. */
async function openContestantApp(open: boolean): Promise<void> {
  await new SupabaseAdminClient().updateAppSettings({ access: { contestantApp: open } });
}

/** The address of the candidate's page in the Admin App, with the project named. */
function adminContestantPath(id: string): string {
  return `/admin/${resolveE2eProjectId()}/contestants/candidate/${id}`;
}

/** Wait until the browser is at a path of an origin, whatever locale prefix and search the address has. */
async function expectAt(page: Page, origin: string, path: string, what: string): Promise<void> {
  await expect(page, what).toHaveURL(
    (url) => url.origin === origin && url.pathname.replace(/^\/[a-z]{2}(?=\/)/, '') === path,
    { timeout: TIMEOUTS.slowPage }
  );
}

/** The home of the suite project's Admin App, as `expectProjectHome` takes it. */
const ADMIN_HOME = { origin: centralOrigin, projectId: resolveE2eProjectId() };

/** Sign a fresh project admin in on the central host and open the candidate's page. */
async function adminOnCandidatePage(page: Page): Promise<{ email: string; password: string; candidateId: string }> {
  const admin = { email: flow.freshAddress(), password: freshPassword() };
  await new SupabaseAdminClient().forceRegisterAdmin(admin.email, admin.password);
  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage(LOCALE);
  await loginPage.login(admin.email, admin.password);
  await loginPage.expectProjectHome(ADMIN_HOME);

  const { id: candidateId } = await flow.readDedicatedRow('candidate');
  await page.goto(adminContestantPath(candidateId));
  await createAdminContestantPage(page).expectLoaded();
  return { ...admin, candidateId };
}

/** Pass the project host's sign-in, which an administrator meets once there: its entry screen, then the form. */
async function signInOnProjectHost(
  page: Page,
  { email, password }: { email: string; password: string }
): Promise<void> {
  const loginPage = createContestantLoginPage(page);
  await loginPage.expectEntryShown();
  expect(new URL(page.url()).origin, 'the sign-in is on the project host').toBe(projectOrigin);
  await loginPage.followSignIn();
  await loginPage.login(email, password);
}

test('admin across hosts: each host serves its own apps, and the central sign-in page offers no Voter App', async ({
  page
}) => {
  await expectHostModeRun();
  expect((await page.goto(`${projectOrigin}/admin/login`))?.status(), 'the project host serves the Admin App').toBe(
    404
  );
  await createAdminLoginPage(page).goToPage(LOCALE);
  await expect(page.getByRole('button', { name: messageOf('contestantApp.common', 'voterApp', LOCALE) })).toHaveCount(
    0
  );
});

test('admin across hosts: an administrator acts as a contestant on the project host and exits to the central host', async ({
  page
}) => {
  const admin = await adminOnCandidatePage(page);
  await createAdminContestantPage(page).openInContestantAppLink().click();
  await signInOnProjectHost(page, admin);

  await expectAt(page, projectOrigin, `/contestant/candidate/${admin.candidateId}`, "the contestant's home");
  const banner = createContestantActAsBanner(page);
  await banner.expectBanner(/\S/);
  await banner.exit();
  await expectAt(page, centralOrigin, adminContestantPath(admin.candidateId), "the contestant's page after Exit");
  await createAdminContestantPage(page).expectLoaded();
});

test('admin across hosts: an administrator with no contestant to act as is led from the project host to the Admin App', async ({
  page
}) => {
  const admin = await adminOnCandidatePage(page);
  await page.goto(`${projectOrigin}/contestant`);
  await signInOnProjectHost(page, admin);
  await expectAt(
    page,
    centralOrigin,
    `/admin/${resolveE2eProjectId()}/contestants`,
    "the Admin App's contestants on the central host"
  );
});

test('admin across hosts: an invited administrator with no account gets in by a mail asked for on the central host', async ({
  page
}) => {
  const email = flow.freshAddress();
  await flow.seedProjectInvitation('admin', email, { confirmEntity: false });

  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage(LOCALE);
  await loginPage.openNoPasswordYet();
  const forgotPasswordPage = createAdminForgotPasswordPage(page);
  const outcome = await flow.witnessPageRequest(page, () => forgotPasswordPage.submit(email));
  expect(outcome, 'the request handed a mail over').toBe('sent');
  await forgotPasswordPage.expectLedToEmailSent(email);

  await openMailedLink(
    page,
    await theOneCentralLink(email, SIGN_IN_LINK_EMAIL_SUBJECT, { locale: LOCALE, next: ADMIN_NEXT })
  );
  const gate = createAdminSetPasswordGate(page);
  await gate.expectShown();
  await gate.expectEmail(email);
  await gate.setPassword(freshPassword());
  await loginPage.expectProjectHome(ADMIN_HOME);
  expect(await flow.grantRowsOf(email)).toEqual([flow.projectGrant('admin')]);
});

test('admin across hosts: an invited project editor with an account is admitted by a password sign-in on the central host', async ({
  page
}) => {
  const { email, password } = await flow.createUserWithPassword();
  await flow.seedProjectInvitation('editor', email, { confirmEntity: false });
  expect(await flow.grantRowsOf(email)).toEqual([]);

  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage(LOCALE);
  await loginPage.login(email, password);
  await loginPage.expectProjectHome(ADMIN_HOME);
  expect(await flow.grantRowsOf(email)).toEqual([flow.projectGrant('editor')]);
});

test('admin across hosts: an address invited as a candidate only is shown the same page and mailed nothing', async ({
  page
}) => {
  const email = flow.freshAddress();
  await flow.seedEmailInvitation('candidate', email, { confirmEntity: false });
  const forgotPasswordPage = createAdminForgotPasswordPage(page);
  await forgotPasswordPage.open(LOCALE);
  const outcome = await flow.witnessPageRequest(page, () => forgotPasswordPage.submit(email));
  await forgotPasswordPage.expectLedToEmailSent(email);
  await flow.expectNoMailAfter(outcome, { address: email });
});

test.describe('admin across hosts: the Contestant App is closed', () => {
  test.beforeEach(async () => {
    await openContestantApp(false);
  });

  test.afterEach(async () => {
    await openContestantApp(true);
  });

  test('admin across hosts: an administrator acts as a contestant while the Contestant App is closed to everyone else', async ({
    page
  }) => {
    await page.goto(`${projectOrigin}/contestant/login`);
    await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await createContestantLoginPage(page).expectEntryNotShown();

    const admin = await adminOnCandidatePage(page);
    await createAdminContestantPage(page).openInContestantAppLink().click();
    await signInOnProjectHost(page, admin);
    await expectAt(page, projectOrigin, `/contestant/candidate/${admin.candidateId}`, "the contestant's home");
    const banner = createContestantActAsBanner(page);
    await banner.expectBanner(/\S/);
    await banner.expectLock('closed');
  });
});

test('admin across hosts: a contestant that does not exist leads an administrator to the Admin App’s contestants', async ({
  page
}) => {
  const admin = await adminOnCandidatePage(page);
  await page.goto(`${projectOrigin}/contestant/candidate/${randomUUID()}`);
  await signInOnProjectHost(page, admin);
  await expectAt(
    page,
    centralOrigin,
    `/admin/${resolveE2eProjectId()}/contestants`,
    "the Admin App's contestants on the central host"
  );
});

test('admin across hosts: a person invited to an account with no project creates its first one and is in its Admin App', async ({
  page
}, testInfo) => {
  const email = flow.freshAddress();
  const accountId = await accountInviting(email);

  const forgotPasswordPage = createAdminForgotPasswordPage(page);
  await forgotPasswordPage.open(LOCALE);
  const outcome = await flow.witnessPageRequest(page, () => forgotPasswordPage.submit(email));
  expect(outcome, 'the request handed a mail over').toBe('sent');
  await openMailedLink(
    page,
    await theOneCentralLink(email, SIGN_IN_LINK_EMAIL_SUBJECT, { locale: LOCALE, next: ADMIN_NEXT })
  );

  const start = testIds.admin.start;
  await expect(page.getByTestId(start.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expectAt(page, centralOrigin, '/admin/start', 'the start page');
  await assertAxeScan(
    page,
    { name: 'admin-start', fixture: 'located', contentTestId: start.page },
    testInfo,
    'the start page'
  );
  await page.getByTestId(start.name).fill('First project');
  await expect(page.getByTestId(start.subdomain), 'a subdomain suggested from the name').toHaveValue('first-project');
  const subdomainStatus = page.getByTestId(`${start.subdomain}-status`);
  await expect(subdomainStatus).toHaveText(
    fillMessage(messageOf('adminApp.common', 'subdomain.available', LOCALE), { host: 'first-project.localhost' })
  );
  await page.getByTestId(start.subdomain).fill('admin');
  const reserved = fillMessage(messageOf('adminApp.common', 'subdomain.reserved-label', LOCALE), {
    host: 'admin.localhost'
  });
  await expect(subdomainStatus, 'a reserved one, before the form is sent').toHaveText(reserved);
  await page.getByTestId(start.create).click();
  await expect(page.getByTestId(start.subdomain), 'the refused subdomain').toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId(start.page)).toContainText(reserved);
  await expect(page.getByTestId(start.subdomain), 'a refusal moves focus to its field').toBeFocused();
  await expect(page.getByTestId(start.name), 'a refusal keeps what was typed').toHaveValue('First project');
  await page.getByTestId(start.subdomain).fill(START_LABEL);
  await page.getByTestId(start.create).click();

  const gate = createAdminSetPasswordGate(page);
  await gate.expectShown();
  await gate.expectEmail(email);
  await gate.setPassword(freshPassword());
  const { data: project } = await service.from('projects').select('id').eq('account_id', accountId).single();
  await createAdminLoginPage(page).expectProjectHome({ origin: centralOrigin, projectId: String(project?.id) });
});

test.describe('admin across hosts: the deployment asks every administrator for a second factor', () => {
  let replaced: AdminSecondFactor | undefined;

  test.beforeEach(async () => {
    replaced = await setAdminSecondFactor('all');
  });

  test.afterEach(async () => {
    if (replaced) await setAdminSecondFactor(replaced);
    replaced = undefined;
  });

  test('admin across hosts: an account administrator with no project sets up a second factor before the start page', async ({
    page
  }) => {
    const { email, password } = await flow.createUserWithPassword();
    await new SupabaseAdminClient().grantAccount(email, await createAccount(SECOND_FACTOR_ACCOUNT_NAME), 'admin');

    const loginPage = createAdminLoginPage(page);
    await loginPage.goToPage(LOCALE);
    await loginPage.login(email, password);
    const gate = page.getByTestId(testIds.admin.secondFactor.gate);
    const startPage = page.getByTestId(testIds.admin.start.page);
    await expect(gate, 'the second-factor view after the sign-in').toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(startPage, 'the start page while the code is owed').toHaveCount(0);

    await page.goto('/admin/start');
    await expect(gate, "the second-factor view at the start page's address").toBeVisible({
      timeout: TIMEOUTS.slowPage
    });
    await expect(startPage, 'the start page while the code is owed').toHaveCount(0);

    await setUpSecondFactor(page);
    await expect(startPage).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expectAt(page, centralOrigin, '/admin/start', 'the start page');
  });
});

test.describe('admin across hosts: an administrator of two projects', () => {
  const admin = { email: flow.freshAddress(), password: freshPassword() };

  test.beforeAll(async () => {
    // Archived, so that the sign-in leads to the suite project and the chooser shows a status.
    const { data: project, error } = await service
      .from('projects')
      .insert({
        account_id: await createAccount(CHOOSER_ACCOUNT_NAME),
        name: CHOOSER_PROJECT_NAME,
        status: 'archived'
      })
      .select('id')
      .single();
    if (error) throw new Error(`creating the second project failed: ${error.message}`);
    const client = new SupabaseAdminClient();
    await client.forceRegisterAdmin(admin.email, admin.password);
    const user = await client.getAuthUserByEmail(admin.email);
    const granted = await service
      .from('grants')
      .insert({ user_id: String(user?.id), scope: 'project', role: 'admin', target_type: null, target_id: project.id });
    if (granted.error) throw new Error(`the grant on the second project failed: ${granted.error.message}`);
  });

  declareLightAndDarkScans({
    name: 'admin-project-chooser',
    routeId: 'AdminAppHome',
    contentTestId: 'admin-project-link',
    open: async (page) => {
      const loginPage = createAdminLoginPage(page);
      await loginPage.goToPage(LOCALE);
      await loginPage.login(admin.email, admin.password);
      await loginPage.expectProjectHome(ADMIN_HOME);
    },
    reach: async (page) => {
      await createNavMenu(page).openMobileNav();
      await page.getByTestId('admin-project-change').click();
    },
    proveReach: async (page) => {
      const links = page.getByTestId('admin-project-link');
      await expect(links).toHaveCount(2);
      await expect(links.first()).toBeVisible();
      await expect(links.filter({ hasText: CHOOSER_PROJECT_NAME })).toContainText(
        messageOf('adminApp.common', 'access.archived', LOCALE)
      );
    }
  });
});
