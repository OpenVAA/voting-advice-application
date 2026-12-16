import { contestantListAddress } from '../../fixtures/admin/adminContestants.fixture';
import { expect, test } from '../../fixtures/contestant/invitation-landing';
import { ADMIN_LOGIN_REDIRECT_TIMEOUT, TIMEOUTS } from '../../helpers';
import { openMailedLink } from '../../utils/mailedLink';
import { messageOf } from '../../utils/messages';
import { signedInAddress } from '../../utils/sessionCookie';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { AdminContestantsListFixture } from '../../fixtures/admin/adminContestants.fixture';
import type { AdminLoginPageFixture } from '../../fixtures/admin/adminLoginPage.fixture';

/**
 * # Where a claim lands
 *
 * An invitation that promises a role on the project itself, followed through the browser. The server contract of invitations is observed with no screen by `invitation-contract.spec.ts`; this spec shows what the application does with a claim: who is signed in, where they land, and that the grant the landing depends on is the one the claim wrote in that same request.
 *
 * ## The cases
 *
 * - A user who has a password is promised the project's editor role, asks for a sign-in link, opens it and confirms it on the confirm page, which verifies it, claims and lands them on the Contestant App's root, which sends a project editor to the Admin App's contestant list: a project role names no entity, and an editor of the project works on the contestants in the Admin App.
 * - A user who has a password is promised the project's admin role and signs in at the Admin App's login. The login action claims and refreshes before its gate reads the session, so a user who held no grant when they submitted the form is let in.
 * - A user nobody invited signs in at the Contestant App's login while an invitation is open for another address. They are refused as any user with no grant is, hold no grant afterwards, and the invitation stays open.
 * - A returning user's sign-in link, as in the first case, opened as received: it opens the confirm page, which verifies and claims nothing until Continue is pressed; then it verifies, claims and lands the user.
 *
 * ## The confirm page
 *
 * The cases of its own describe, which is not serial, so that one of them failing leaves the others to run.
 *
 * - A link fetched twice without a browser, as a mail scanner or a prefetcher does, before the user opens it: the link still signs the user in.
 * - A link opened in a browser signed in to another account: the page says that continuing signs that account out. Cancel leads back to that account's app, still signed in, and spends nothing; the link opened again and confirmed signs the first account out and the link's account in.
 * - A mailed link, followed by the browser, ends on the confirm page's address with the link's token and type, and Continue there signs the user in.
 * - Continue pressed while the page's scripts are still held back, before it has hydrated, posts nothing; pressed once it has, it signs the user in.
 * - In a browser without JavaScript the page shows one Continue, which posts the form itself, and pressing it signs the user in.
 * - When the page's scripts fail to load, Continue posts the form itself, and the post signs the user in.
 *
 * Neither the Admin App's home nor its contestant list names an account, so the account a browser is signed in to is read from its session cookie.
 *
 * ## The Admin App's login
 *
 * The password field of the page an invited admin signs in at: its label is in its row. It writes nothing.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix, project-scope invitations for such addresses, and the grants their claims write. Each test removes what it created; `beforeAll` removes what an interrupted run left and `afterAll` asserts that nothing is left. It writes on no entity and seeds no entity invitation, so it changes nothing a voter reads.
 *
 * ## Grants
 *
 * No step writes a grant for a user this spec creates. Every grant asserted here is read with the service role after the application's own request claimed it, and each test first asserts that the user holds none.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a link, a token or a password as its subject.
 */

/**
 * What the sign-in screen tells a user whose session carries none of the grants the app admits. Read from the English message source rather than copied.
 */
const NO_PROFILE_MESSAGE = messageOf('contestantApp.login', 'noProfile');

/** The label of the confirm page's Continue, read from the English message source. */
const CONTINUE_LABEL = messageOf('authConfirm', 'continue');

/** The confirm page's path, matched against a request's address without its query. */
const CONFIRM_PATH_RE = /\/auth\/confirm$/;

/** How long each of the page's scripts is held back while the early press is made, in milliseconds. */
const SCRIPT_DELAY_MS = 4000;

/**
 * Whether the page has hydrated, read from the root layout's post-navigation focus reset, the sign `waitForNavigationFocusReset` waits for.
 *
 * @param page - The page under test.
 * @returns Whether the reset has landed.
 */
async function hasHydrated(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const target = document.querySelector('[data-focus-on-nav]') ?? document.querySelector('h1');
    return target !== null && document.activeElement === target;
  });
}

/**
 * Assert that the browser shows the Admin App's home, signed in to the account with this address.
 *
 * @param page - The page under test.
 * @param adminLoginPage - The Admin App's login page fixture, whose step asserts the home.
 * @param email - The address of the account the browser must be signed in to.
 */
async function expectAdminHomeSignedInAs(
  page: Page,
  adminLoginPage: AdminLoginPageFixture,
  email: string
): Promise<void> {
  await adminLoginPage.expectAdminHome();
  expect(await signedInAddress(page), 'the account the browser is signed in to').toBe(email);
}

/**
 * Assert that the browser shows the Admin App's contestant list, signed in to the account with this address.
 *
 * @param page - The page under test.
 * @param adminContestantsList - The contestant list's page object, whose step asserts that the list has read a page.
 * @param email - The address of the account the browser must be signed in to.
 */
async function expectContestantListSignedInAs(
  page: Page,
  adminContestantsList: AdminContestantsListFixture,
  email: string
): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`${contestantListAddress()}$`), { timeout: ADMIN_LOGIN_REDIRECT_TIMEOUT });
  await adminContestantsList.expectLoaded();
  expect(await signedInAddress(page), 'the account the browser is signed in to').toBe(email);
}

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('where a claimed invitation lands its user', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ invitationFlow }) => {
    await invitationFlow.removeEverythingUnderPrefix();
  });

  test.afterEach(async ({ invitationFlow }) => {
    await invitationFlow.removeEverythingUnderPrefix();
  });

  test.afterAll(async ({ invitationFlow }) => {
    expect(await invitationFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
  });

  test("a returning user promised a project role is signed in by the mailed link with the grant claimed, and lands on the Admin App's contestant list", async ({
    page,
    invitationFlow,
    adminContestantsList
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
    expect(await invitationFlow.grantRowsOf(user.email), 'grants before the link is opened').toEqual([]);

    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');

    // The link is opened as received, on the run's origin, and confirmed on the confirm page, which verifies it, claims, refreshes and lands a user who has a password on the Contestant App's root, which sends a project editor to the Admin App's contestant list.
    await openMailedLink(page, await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' }));

    await expectContestantListSignedInAs(page, adminContestantsList, user.email);

    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
    const invitations = await invitationFlow.invitationsAddressedTo(user.email);
    expect(invitations).toHaveLength(1);
    expect(invitations[0].claimed_at, 'the invitation is claimed').not.toBeNull();
  });

  test('an invited project admin enters the Admin App through its login, with the grant claimed in the same request', async ({
    invitationFlow,
    adminLoginPage
  }) => {
    const user = await invitationFlow.createUserWithPassword();
    await invitationFlow.seedProjectInvitation('admin', user.email, { confirmEntity: true });
    // The user holds no grant when the form is submitted: only a claim and a refresh ahead of the login's gate can let them in.
    expect(await invitationFlow.grantRowsOf(user.email), 'grants before the login').toEqual([]);

    await adminLoginPage.goToPage();
    await adminLoginPage.login(user.email, user.password);

    await adminLoginPage.expectAdminHome();

    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('admin')]);
    const invitations = await invitationFlow.invitationsAddressedTo(user.email);
    expect(invitations).toHaveLength(1);
    expect(invitations[0].claimed_at, 'the invitation is claimed').not.toBeNull();
  });

  test("a signed-in stranger gains nothing from another person's invitation", async ({
    page,
    invitationFlow,
    contestantLoginPage
  }) => {
    // An invitation is open for an address that is not the stranger's.
    const invitedAddress = invitationFlow.freshAddress();
    await invitationFlow.seedProjectInvitation('editor', invitedAddress, { confirmEntity: true });
    const stranger = await invitationFlow.createUserWithPassword();

    await contestantLoginPage.goToPage();
    await contestantLoginPage.login(stranger.email, stranger.password);

    // The password is right, so the stranger is signed in and the claim runs as them. It claims nothing, and the login refuses them as it refuses any user with no grant.
    await contestantLoginPage.expectErrorMessage(NO_PROFILE_MESSAGE);
    await expect(page).toHaveURL(/\/contestant\/login/);

    expect(await invitationFlow.grantRowsOf(stranger.email)).toEqual([]);
    const invitations = await invitationFlow.invitationsAddressedTo(invitedAddress);
    expect(invitations).toHaveLength(1);
    expect(invitations[0].claimed_at, 'the invitation is still open').toBeNull();
  });

  test('a mailed sign-in link confirmed on the confirm page signs the user in with the grant claimed', async ({
    page,
    invitationFlow,
    authConfirmPage,
    adminContestantsList
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });

    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');

    // The link is opened as received, on the run's origin: it opens the confirm page.
    await authConfirmPage.open(await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' }));
    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.expectSignedInNotice(false);
    expect(await invitationFlow.grantRowsOf(user.email), 'grants while the page is shown').toEqual([]);

    await authConfirmPage.pressContinue();

    await expectContestantListSignedInAs(page, adminContestantsList, user.email);
    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
    const invitations = await invitationFlow.invitationsAddressedTo(user.email);
    expect(invitations).toHaveLength(1);
    expect(invitations[0].claimed_at, 'the invitation is claimed').not.toBeNull();
  });
});

test.describe('a mailed link on the confirm page', () => {
  test.beforeAll(async ({ invitationFlow }) => {
    await invitationFlow.removeEverythingUnderPrefix();
  });

  test.afterEach(async ({ invitationFlow }) => {
    await invitationFlow.removeEverythingUnderPrefix();
  });

  test.afterAll(async ({ invitationFlow }) => {
    expect(await invitationFlow.leftoversUnderPrefix()).toEqual({ invitations: 0, users: 0 });
  });

  test('fetching the confirm page spends nothing: the link still signs in after two fetches', async ({
    page,
    invitationFlow,
    authConfirmPage,
    adminContestantsList
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');
    const link = await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' });

    await authConfirmPage.fetchWithoutOpening(link);
    await authConfirmPage.fetchWithoutOpening(link);
    expect(await invitationFlow.grantRowsOf(user.email), 'grants after the two fetches').toEqual([]);

    await authConfirmPage.open(link);
    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.pressContinue();

    await expectContestantListSignedInAs(page, adminContestantsList, user.email);
    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
  });

  test('a link opened in a browser signed in to another account is confirmed only after a notice, and Cancel keeps that account', async ({
    page,
    invitationFlow,
    authConfirmPage,
    adminLoginPage,
    adminContestantsList
  }) => {
    // The browser is signed in as the first user, through that user's own mailed link.
    const signedIn = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', signedIn.email, { confirmEntity: true });
    const firstRequest = await invitationFlow.askForLink({ email: signedIn.email, locale: 'en' });
    expect(firstRequest.outcome, "the first user's link request handed a mail over").toBe('sent');
    await openMailedLink(page, await invitationFlow.signInLinkToOpen(signedIn.email, { locale: 'en' }));
    await expectContestantListSignedInAs(page, adminContestantsList, signedIn.email);

    // The second user's link is opened in that browser.
    const linked = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', linked.email, { confirmEntity: true });
    const secondRequest = await invitationFlow.askForLink({ email: linked.email, locale: 'en' });
    expect(secondRequest.outcome, "the second user's link request handed a mail over").toBe('sent');
    const link = await invitationFlow.signInLinkToOpen(linked.email, { locale: 'en' });

    await authConfirmPage.open(link);
    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.expectSignedInNotice(true);
    await authConfirmPage.pressCancel();

    // Cancel led back to the first user's app, still signed in as that user, and spent nothing.
    await expectAdminHomeSignedInAs(page, adminLoginPage, signedIn.email);
    expect(await invitationFlow.grantRowsOf(linked.email), "the second user's grants after Cancel").toEqual([]);

    // The link still works: confirmed, it signs the first user out and the second in.
    await authConfirmPage.open(link);
    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.expectSignedInNotice(true);
    await authConfirmPage.pressContinue();

    await expectContestantListSignedInAs(page, adminContestantsList, linked.email);
    expect(await invitationFlow.grantRowsOf(linked.email)).toEqual([invitationFlow.projectGrant('editor')]);
  });

  test('a mailed link lands on the confirm page with its parameters, and Continue signs in', async ({
    page,
    invitationFlow,
    authConfirmPage,
    adminContestantsList
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');

    // The browser that follows the link as received ends on the confirm page, whose address carries the link's token and type.
    await authConfirmPage.open(await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' }));
    await authConfirmPage.expectAtConfirmAddress('magiclink');
    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.expectFillsViewport();
    expect(await invitationFlow.grantRowsOf(user.email), 'grants while the page is shown').toEqual([]);

    await authConfirmPage.pressContinue();

    await expectContestantListSignedInAs(page, adminContestantsList, user.email);
    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
  });

  test('a press of Continue before the page has hydrated posts nothing, and a press once it has signs in', async ({
    page,
    invitationFlow,
    authConfirmPage,
    adminContestantsList
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');
    const link = await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' });

    // Only a count is kept: the posted address holds the token.
    let confirmPosts = 0;
    page.on('request', (sent) => {
      if (sent.method() === 'POST' && CONFIRM_PATH_RE.test(new URL(sent.url()).pathname)) confirmPosts += 1;
    });
    let delayScripts = true;
    await page.route('**/*', async (route) => {
      if (delayScripts && route.request().resourceType() === 'script') {
        await new Promise((resolve) => setTimeout(resolve, SCRIPT_DELAY_MS));
      }
      await route.fallback();
    });

    // The page is shown as soon as its document arrives, while its scripts are held back.
    await page.goto(link, { waitUntil: 'commit' });
    const continueButton = page.getByTestId(testIds.auth.confirm.continue);
    await expect(continueButton).toBeVisible();
    expect(await hasHydrated(page), 'the page had hydrated when Continue was pressed').toBe(false);
    await continueButton.click();
    delayScripts = false;

    await expect
      .poll(async () => confirmPosts > 0 || (await hasHydrated(page)), {
        message: 'a post was made or the page hydrated',
        timeout: TIMEOUTS.slowPage
      })
      .toBe(true);
    expect(confirmPosts, 'posts of the confirm form made before the page hydrated').toBe(0);

    await authConfirmPage.expectShown('magiclink');
    await authConfirmPage.pressContinue();

    await expectContestantListSignedInAs(page, adminContestantsList, user.email);
    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
  });

  test('when the page scripts fail to load, Continue posts the form itself and signs in', async ({
    page,
    invitationFlow
  }) => {
    const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
    await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
    const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
    expect(request.outcome, 'the link request handed a mail over').toBe('sent');
    const link = await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' });

    let blockScripts = true;
    let blockedScripts = 0;
    await page.route('**/*', async (route) => {
      if (blockScripts && route.request().resourceType() === 'script') {
        blockedScripts += 1;
        await route.abort();
        return;
      }
      await route.fallback();
    });

    await page.goto(link);
    const continueButton = page.getByTestId(testIds.auth.confirm.continue);
    await expect(continueButton).toBeVisible();
    expect(blockedScripts, 'script requests refused').toBeGreaterThan(0);
    expect(await hasHydrated(page), 'the page hydrated with its scripts refused').toBe(false);

    await continueButton.click();
    blockScripts = false;

    await expect(page).toHaveURL(new RegExp(`${contestantListAddress()}$`), { timeout: ADMIN_LOGIN_REDIRECT_TIMEOUT });
    expect(await signedInAddress(page), 'the account the browser is signed in to').toBe(user.email);
    expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
  });

  test.describe('in a browser without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the page shows one Continue, and pressing it signs in', async ({ page, invitationFlow }) => {
      const user = await invitationFlow.createUserWithPassword({ acceptTermsOfUse: true });
      await invitationFlow.seedProjectInvitation('editor', user.email, { confirmEntity: true });
      const request = await invitationFlow.askForLink({ email: user.email, locale: 'en' });
      expect(request.outcome, 'the link request handed a mail over').toBe('sent');

      await page.goto(await invitationFlow.signInLinkToOpen(user.email, { locale: 'en' }));
      const continueButtons = page.getByRole('button', { name: CONTINUE_LABEL, exact: true });
      await expect(continueButtons, 'the Continue buttons shown').toHaveCount(1);
      await expect(continueButtons).toBeEnabled();

      await continueButtons.click();

      await expect(page).toHaveURL(new RegExp(`${contestantListAddress()}$`), {
        timeout: ADMIN_LOGIN_REDIRECT_TIMEOUT
      });
      expect(await signedInAddress(page), 'the account the browser is signed in to').toBe(user.email);
      expect(await invitationFlow.grantRowsOf(user.email)).toEqual([invitationFlow.projectGrant('editor')]);
    });
  });
});

test.describe("the Admin App's login", () => {
  test("the Admin App's password field is the shared input, with its label in its row", async ({ adminLoginPage }) => {
    await adminLoginPage.goToPage();
    await adminLoginPage.expectPasswordFieldInRow();
  });
});
