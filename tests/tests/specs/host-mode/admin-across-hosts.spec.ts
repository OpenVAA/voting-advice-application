import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createAdminForgotPasswordPage } from '../../fixtures/admin/admin-account-flows';
import { createAdminContestantPage } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createAdminSetPasswordGate } from '../../fixtures/admin/adminSetPasswordGate.fixture';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  ADMIN_ACROSS_HOSTS_ADDRESS_PREFIX as ADDRESS_PREFIX,
  freshPassword,
  RECOVERY_CANDIDATE_EXTERNAL_ID,
  SIGN_IN_LINK_EMAIL_SUBJECT
} from '../../utils/invitationConstants';
import { assertSignInLinkShape, openMailedLink } from '../../utils/mailedLink';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Page } from '@playwright/test';

/**
 * # The Admin App's flows that cross hosts
 *
 * It runs only in the opt-in project `admin-across-hosts`, under both `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`: the Admin App is served on the central host `admin.localhost` alone, the Voter and Contestant Apps on the suite project's host `e2e.localhost` alone, and a session belongs to the host it was made on.
 *
 * 0. The central host serves the Admin App's sign-in page, with no link to a Voter App, and the project host does not serve it.
 * 1. An administrator opens a contestant on the central host, follows "Open in Contestant App", signs in once on the project host, acts as that contestant and exits to the contestant's page on the central host.
 * 2. The administrator's "Edit nominations" leads to that contestant's nominations on the project host.
 * 3. An administrator who signs in on the project host with no contestant to act as is led to the central host's contestants.
 * 4. A person with no account, invited as a project admin, asks for a mail on the central host, opens its link, sets a password and is in the Admin App; the invitation is their grant.
 * 5. A person with an account and no grant, invited as a project editor, signs in on the central host with their password and is in the Admin App.
 * 6. An address whose one invitation is a candidate's is shown the same "email sent" page and is mailed nothing.
 * 7. While the Contestant App is closed, an administrator still signs in on the project host from a contestant's link and acts as the contestant, and a visitor who opens the sign-in page there is shown the maintenance page.
 * 8. An administrator signed in on the project host who opens a contestant that does not exist is led to the central host's contestants.
 *
 * Each test makes the user it needs, so none depends on another's outcome. Whether a request sent a mail is read from the request's completion witness, never from a fixed wait.
 *
 * ## What it writes
 *
 * Users and invitations under the spec's address prefix, removed before and after with their grants; `afterAll` asserts that nothing is left. It reads one candidate of the base dataset and changes nothing of it. Test 7 closes the Contestant App in the project's settings and opens it again, in the test's own hook and once more in `afterAll`.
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

test.beforeAll(async () => {
  await flow.removeEverythingUnderPrefix();
});

test.afterAll(async () => {
  await openContestantApp(true);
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

/** Assert that the browser is in the Admin App of the suite project, on the central host. */
async function expectAdminHome(page: Page): Promise<void> {
  await expectAt(page, centralOrigin, `/admin/${resolveE2eProjectId()}`, "the Admin App's home on the central host");
  await expect(page.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** Sign a fresh project admin in on the central host and open the candidate's page. */
async function adminOnCandidatePage(page: Page): Promise<{ email: string; password: string; candidateId: string }> {
  const admin = { email: flow.freshAddress(), password: freshPassword() };
  await new SupabaseAdminClient().forceRegisterAdmin(admin.email, admin.password);
  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage(LOCALE);
  await loginPage.login(admin.email, admin.password);
  await expectAdminHome(page);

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
  expect(new URL(projectOrigin).hostname, 'the runner names no project host').toBe('e2e.localhost');
  expect(new URL(centralOrigin).hostname, 'the runner names no central host').toBe('admin.localhost');
  expect((await page.goto(`${projectOrigin}/admin/login`))?.status(), 'the project host serves the Admin App').toBe(
    404
  );
  await createAdminLoginPage(page).goToPage(LOCALE);
  await expect(page.getByRole('button', { name: 'Election Compass for voters' })).toHaveCount(0);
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

test('admin across hosts: Edit nominations leads to the contestant’s nominations on the project host', async ({
  page
}) => {
  const admin = await adminOnCandidatePage(page);
  await page.getByTestId('admin-contestant-edit-nominations').click();
  await signInOnProjectHost(page, admin);
  await expectAt(
    page,
    projectOrigin,
    `/contestant/candidate/${admin.candidateId}/nominations`,
    "the contestant's nominations"
  );
  await createContestantActAsBanner(page).expectBanner(/\S/);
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

  await createAdminLoginPage(page).goToPage(LOCALE);
  await createAdminLoginPage(page).openNoPasswordYet();
  const forgotPasswordPage = createAdminForgotPasswordPage(page);
  const outcome = await flow.witnessPageRequest(page, () => forgotPasswordPage.submit(email));
  expect(outcome, 'the request handed a mail over').toBe('sent');
  await forgotPasswordPage.expectLedToEmailSent(email);

  const mailbox = createEmailBucket(null, email);
  const links = await mailbox.getLinksInEmail(SIGN_IN_LINK_EMAIL_SUBJECT);
  expect(await mailbox.listSubjects(), 'the mails the address holds').toEqual([SIGN_IN_LINK_EMAIL_SUBJECT]);
  expect(links, 'the mail holds exactly one link').toHaveLength(1);
  assertSignInLinkShape(links[0], { locale: LOCALE, next: ADMIN_NEXT });
  expect(new URL(links[0]).origin, 'the origin of the mailed link').toBe(centralOrigin);

  await openMailedLink(page, links[0]);
  const gate = createAdminSetPasswordGate(page);
  await gate.expectShown();
  await gate.expectEmail(email);
  await gate.setPassword(freshPassword());
  await expectAdminHome(page);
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
  await expectAdminHome(page);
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
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: TIMEOUTS.slowPage });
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
