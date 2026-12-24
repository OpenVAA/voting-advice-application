import { expect, test } from '@playwright/test';
import { createAdminForgotPasswordPage, createAdminPasswordResetPage } from '../../fixtures/admin/admin-account-flows';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { expectHostModeRun, theOneCentralLink } from '../../fixtures/host-mode/hostMode.fixture';
import { createInvitationFlow } from '../../fixtures/shared/invitationFlow.fixture';
import { requestLink, requestRecovery } from '../../utils/accountAccessClient';
import {
  CENTRAL_RECOVERY_ADDRESS_PREFIX as ADDRESS_PREFIX,
  freshPassword,
  RECOVERY_CANDIDATE_EXTERNAL_ID,
  RECOVERY_LINK_EMAIL_SUBJECT
} from '../../utils/invitationConstants';
import { openMailedLink } from '../../utils/mailedLink';
import { centralOriginFromEnv } from '../../utils/runOrigin';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Page } from '@playwright/test';

/**
 * # The Admin App's password recovery on the central host
 *
 * It runs only in the opt-in project `central-recovery`, under both `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`, with the wrapper serving the frontend on `*.localhost:5173` (the central host `admin.localhost`) and the Edge Functions in host mode. No default run serves that posture, since it answers 404 on every host no project holds.
 *
 * The forgot-password page on the central host names no project. Its request asks `account-access` for an Admin App recovery as the deployment, which mails a link on the central origin to an address holding an Admin App grant anywhere, and nothing to any other address.
 *
 * 0. Both modes are on: the central host serves the Admin App's forgot-password page and no voter page, and the functions answer a request-link that names no project with their bad-request answer and an Admin App recovery that names no project as accepted, which they do only in host mode.
 * 1. An admin's request on the central host's forgot-password page leads to the "email sent" page and mails the address exactly one recovery link, on the central origin.
 * 2. An admin opens that link and presses Continue, lands on the password-reset page on the central host, sets a new password and is in the Admin App of the admin's project on the central host; signed out, the old password is refused and the new one signs the admin in.
 * 3. An address holding only a candidate's editor grant, asked the same way, is shown the same "email sent" page and is mailed nothing.
 *
 * The tests run in file order in one worker, and each is independent of the others' outcome: each makes and reads the mail of a user of its own. Whether a request sent a mail is read from the request's completion witness, never from a fixed wait.
 *
 * ## What it writes
 *
 * Per test, one user under the spec's address prefix: a project admin of the suite project with a password, or (3) a user with a password whose one grant edits the base dataset's recovery candidate. The candidate's row is not changed. `beforeAll` and `afterAll` remove every user under the prefix with the user's grants, whatever run left them, and `afterAll` asserts that nothing is left.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No token, link or password is logged.
 */

/** The locale the central host's pages are served in, and so the locale the request names. */
const LOCALE = 'en';

/** The `next` of a link a request made in the Admin App earns. */
const ADMIN_NEXT = '/admin';

const centralOrigin = centralOriginFromEnv();

const flow = createInvitationFlow(new SupabaseAdminClient(), {
  addressPrefix: ADDRESS_PREFIX,
  dedicatedRows: { candidate: RECOVERY_CANDIDATE_EXTERNAL_ID }
});

test.use({ baseURL: centralOrigin });

test.beforeAll(async () => {
  await flow.removeEverythingUnderPrefix();
});

test.afterAll(async () => {
  await flow.removeEverythingUnderPrefix();
  expect(await flow.leftoversUnderPrefix(), 'what the spec left under its address prefix').toEqual({
    invitations: 0,
    users: 0
  });
});

/** A project admin of the suite project with a password, under the spec's prefix. */
async function freshAdmin(): Promise<{ email: string; password: string }> {
  const admin = { email: flow.freshAddress(), password: freshPassword() };
  await new SupabaseAdminClient().forceRegisterAdmin(admin.email, admin.password);
  return admin;
}

/**
 * Ask for a recovery on the central host's forgot-password page and return what the request's work did, once it is over.
 *
 * @param page - The page.
 * @param email - The address typed.
 * @returns The request's outcome: `sent` or `not-sent`.
 */
async function requestOnCentralHost(page: Page, email: string): Promise<'sent' | 'not-sent'> {
  const forgotPasswordPage = createAdminForgotPasswordPage(page);
  await forgotPasswordPage.open(LOCALE);
  await expect(page, 'the forgot-password page is on the central host').toHaveURL(
    (url) => url.origin === centralOrigin
  );
  const outcome = await flow.witnessPageRequest(page, () => forgotPasswordPage.submit(email));
  await forgotPasswordPage.expectLedToEmailSent(email);
  return outcome;
}

/**
 * The one recovery link of an address, for the Admin App.
 *
 * @param email - The recipient.
 */
function theOneRecoveryLink(email: string): Promise<string> {
  return theOneCentralLink(email, RECOVERY_LINK_EMAIL_SUBJECT, { locale: LOCALE, type: 'recovery', next: ADMIN_NEXT });
}

test('central recovery: the central host and the functions are served in host mode', async ({ page }) => {
  await expectHostModeRun();
  const forgotPassword = await page.goto(`${centralOrigin}/admin/forgot-password`);
  expect(forgotPassword?.status(), "the central host does not serve the Admin App's forgot-password page").toBe(200);

  const linkRequest = await requestLink({ email: flow.freshAddress() });
  expect(linkRequest, 'account-access is not up: a request-link that names no project').toEqual({
    status: 400,
    body: { error: 'bad-request' }
  });
  const recovery = await requestRecovery({ email: flow.freshAddress(), locale: LOCALE, app: 'admin' });
  expect(
    recovery,
    'account-access refuses an Admin App recovery that names no project: the functions run in single mode, not host mode'
  ).toEqual({ status: 200, body: { accepted: true } });
});

test("central recovery: an admin's request on the central host mails one link on the central origin", async ({
  page
}) => {
  const { email } = await freshAdmin();
  expect(await requestOnCentralHost(page, email), 'the request handed a mail over').toBe('sent');
  await theOneRecoveryLink(email);
});

test('central recovery: the mailed link resets the password on the central host and the new one signs the admin in', async ({
  page
}) => {
  const { email, password } = await freshAdmin();
  expect(await requestOnCentralHost(page, email), 'the request handed a mail over').toBe('sent');
  await openMailedLink(page, await theOneRecoveryLink(email));

  const passwordResetPage = createAdminPasswordResetPage(page);
  await passwordResetPage.expectShown();
  await expect(page, 'the password-reset page on the central host').toHaveURL(
    (url) => url.origin === centralOrigin && /^(\/[a-z]{2})?\/admin\/password-reset$/.test(url.pathname)
  );
  await passwordResetPage.expectAddress(email);
  const newPassword = freshPassword();
  await passwordResetPage.setPassword(newPassword);
  const loginPage = createAdminLoginPage(page);
  const home = { origin: centralOrigin, projectId: resolveE2eProjectId() };
  await loginPage.expectProjectHome(home);

  await page.context().clearCookies();
  await loginPage.goToPage(LOCALE);
  await loginPage.login(email, password);
  await loginPage.expectSignInRefused();
  await loginPage.goToPage(LOCALE);
  await loginPage.login(email, newPassword);
  await loginPage.expectProjectHome(home);
});

test('central recovery: an address holding only a candidate grant is shown the same page and mailed nothing', async ({
  page
}) => {
  const { email } = await flow.createUserWithPassword({ editorOf: 'candidate' });
  const outcome = await requestOnCentralHost(page, email);
  await flow.expectNoMailAfter(outcome, { address: email });
});
