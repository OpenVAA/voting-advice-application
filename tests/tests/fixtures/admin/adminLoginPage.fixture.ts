/**
 * @file adminLoginPage fixture.
 *
 * Function-fixture for the Admin App's login page and for what proves that a login landed in the Admin App.
 *
 * Surface:
 *  - goToPage(locale)        — navigate to the login page of that locale, English by default, and wait for its form.
 *  - goToHome()              — open the Admin App's home by its address.
 *  - openNoPasswordYet()     — press "I have not set a password yet" and wait for the forgot-password page.
 *  - openForgotPassword()    — press "Forgot Password?" and wait for the forgot-password page.
 *  - login(email, password)  — fill the form and submit it.
 *  - fillAwaitingScript(email, password) — fill the form and wait until the page's script has enabled its submit button.
 *  - submit()                — press the submit button.
 *  - expectAdminHome()       — the address is the Admin App's home and its post-gate content is visible.
 *  - expectProjectHome({ origin, projectId }) — the address is a project's home in the Admin App on that origin, and its post-gate content is visible.
 *  - expectOnLoginPage()     — the address is the login page's and its email field is visible.
 *  - expectEmailFieldLabelled() — the email field is named by its label, whose text is visible.
 *  - expectPasswordFieldInRow() — the password's label is in the same row as its control.
 *  - pageScriptLoaded()      — wait until the login page's script has loaded.
 *  - expectFieldLabelsOnOneLine() — the email and the password labels are each drawn on one line.
 *  - expectIllustrationBelowHeader() — the header paints no image, and the page's illustration is drawn at a size below the header.
 *  - goBackToHomeOrLoginForm() — go back in the browser's history, and wait until the page has settled on the home or on the login form.
 *  - goBackFromLoginFormToLoginForm() — go back in the browser's history from the login form, and wait until the router has drawn the login form again.
 *  - expectHomeShownAtAnyAddress() — the content behind the gate is visible and the login form is not, whatever the address reads.
 *  - expectGateSendsASessionHome() — the server's first response to the login page is a 303 to the home.
 *  - failUserDataRead()      — from now on the browser's read of the user data is answered with a failure.
 *  - restoreUserDataRead()   — that read works again.
 *  - expectErrorPageSays(key, locale) — the error page's title is that key's text in that locale, and the login form is not there.
 *  - expectNoLoginPageRequest() — no data request for the login page has been sent since the fixture was created.
 *  - expectLoginFormStandsWithNoMessage() — the login form is visible and holds no message that the login failed.
 *  - expectLoginAddressGivesNoReason() — the address is the login page's and carries the code of no message.
 *  - expectLoginAddressSaysNotAuthorized() — the address is the login page's and carries the code of the message that the user is not authorized.
 *  - expectSaysWhy(reason)   — the login page's notice holds the sentence of a sign-out the user did not make on the page, and its focused heading has that sentence as its description.
 *  - expectSaysLinkFailed()  — the address is the login page's, and its notice holds the sentence of a mailed link that could not be used.
 *  - expectSignInRefused()   — the login page's notice holds the sentence of a wrong address or password.
 *  - expectSaysNotAuthorized() — the browser is on the login page, and its notice holds the sentence that the user is not authorized.
 *  - writeRunOutCount()      — write a count whose deadline the browser has already dropped, as a tab closed during the Contestant App's logout modal leaves it.
 *  - reload()                — reload the page.
 *  - followLinkInsideTheApp(address) — follow a link to that address, as the application's router takes it.
 *  - followLinkBackToLoginForm(address) — follow a link from the login form to a protected page, and wait until the server has answered it.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { randomBytes } from 'node:crypto';
import { expect } from '@playwright/test';
import { COOKIE } from '../../../../apps/frontend/src/lib/cookies/index';
import {
  ADMIN_LOGIN_REDIRECT_TIMEOUT,
  followLinkInsideTheApp,
  TIMEOUTS,
  waitForNavigationFocusReset
} from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { routeUntilEnded } from '../../utils/endableRoute';
import { expectLabelInRow, expectLabelOnOneLine } from '../../utils/labelInRow';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';
import type { EndRoute } from '../../utils/endableRoute';

/** The reasons the login page states for a sign-out the user did not make on it: a logout count the browser let run out, and a sign-out made in another tab or window. */
export type AdminLoginNoticeReason = 'loggedOutAutomatically' | 'loggedOutElsewhere';

/** The number of random bytes in the id of a count, which `logout-pending` holds as 32 hexadecimal characters. */
const DEADLINE_ID_BYTES = 16;

/** What the data API answers when a read fails. */
const USER_DATA_READ_FAILURE = { status: 500, json: { message: 'The read failed.' } };

export function createAdminLoginPage(page: Page) {
  const adminHome = buildRoute({ route: 'AdminAppHome', locale: 'en' });
  const adminLogin = buildRoute({ route: 'AdminAppLogin', locale: 'en' });

  // reason: the admin login page declares no test id on its email input or its submit button. `#email` is the id the markup itself declares and `button[type="submit"]` is a type attribute; neither reads a translated string, so neither breaks on a locale change. The submit button is the one of the form that holds `#email`: the root layout's feedback dialog holds a form with a submit button of its own on every page. The password field is addressed through the shared test id the page gives it.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const emailInput = page.locator('#email');
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const submitButton = page.locator('form:has(#email) button[type="submit"]');
  // reason: the label is found by the `for` it ties to the email field's id, which reads no translated string.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  const emailLabel = page.locator('label[for="email"]');
  const notice = page.getByTestId(testIds.admin.login.notice);
  const heading = page.getByRole('main').getByRole('heading', { level: 1 });

  let loginPageDataRequests = 0;
  /** Ends each failure of the user data read that `failUserDataRead()` started and nothing has ended yet. */
  const userDataReadFailureEnds: Array<EndRoute> = [];

  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/admin/login/__data.json')) loginPageDataRequests += 1;
  });

  /** Assert that the notice holds `sentence` and is an alert, mounted before the sentence arrives, so that the sentence is announced when it is put there. The notice ends with a Dismiss message button, so the sentence is looked for inside it. */
  async function expectNoticeHolds(sentence: string): Promise<void> {
    await expect(notice).toContainText(sentence, { timeout: TIMEOUTS.slowPage });
    await expect(notice).toHaveAttribute('role', 'alert');
  }

  /** Wait until the address matches, with the budget of the two server answers that lead to it. */
  async function expectAddress(pattern: RegExp | ((url: URL) => boolean)): Promise<void> {
    await expect(page).toHaveURL(pattern, { timeout: ADMIN_LOGIN_REDIRECT_TIMEOUT });
  }

  return {
    /**
     * Navigate to the login page and wait for its form.
     *
     * @param locale - The locale of the page.
     */
    async goToPage(locale = 'en'): Promise<void> {
      await page.goto(localePath(locale) + buildRoute({ route: 'AdminAppLogin', locale }) || '/', {
        waitUntil: 'domcontentloaded'
      });
      await expect(emailInput).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Open the Admin App's home by its address. The caller asserts where the browser ends.
     */
    async goToHome(): Promise<void> {
      await page.goto(adminHome, { waitUntil: 'domcontentloaded' });
    },

    /**
     * Press the login page's link for a user who has not set a password, and wait for the forgot-password page it leads to.
     */
    async openNoPasswordYet(): Promise<void> {
      await page.getByTestId(testIds.admin.login.noPasswordYet).click();
      await expect(page.getByTestId(testIds.admin.forgotPassword.page)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Press the login page's "Forgot Password?" link, and wait for the forgot-password page it leads to.
     */
    async openForgotPassword(): Promise<void> {
      await page.getByTestId(testIds.admin.login.forgotPassword).click();
      await expect(page.getByTestId(testIds.admin.forgotPassword.page)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Fill the login form and submit it.
     */
    async login(email: string, password: string): Promise<void> {
      await emailInput.fill(email);
      await page.getByTestId(testIds.shared.account.password.field).fill(password);
      await submitButton.click();
    },

    /**
     * Fill the login form and wait until its submit button is enabled. The button is disabled until the page's script has read both fields, so this also shows that the script has loaded.
     */
    async fillAwaitingScript(email: string, password: string): Promise<void> {
      await emailInput.fill(email);
      await page.getByTestId(testIds.shared.account.password.field).fill(password);
      await expect(submitButton).toBeEnabled({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Press the login form's submit button.
     */
    async submit(): Promise<void> {
      await submitButton.click();
    },

    /**
     * Assert that the browser is in the Admin App: the address is its home, not its login page, and the content behind its gate is visible.
     *
     * A redirect is followed silently, so the address alone cannot tell a landing from a bounce that came back; the content is what a refused login never shows.
     */
    async expectAdminHome(): Promise<void> {
      await expectAddress(new RegExp(`${adminHome}$`));
      await expect(page).not.toHaveURL(new RegExp(`${adminLogin}(\\?|$)`));
      await expect(page.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the browser is in the Admin App of a named project on one origin: the address is `/admin/<projectId>` there, with or without a locale prefix, and the content behind the gate is visible.
     *
     * @param origin - The origin the Admin App is served on.
     * @param projectId - The project the address names.
     */
    async expectProjectHome({ origin, projectId }: { origin: string; projectId: string }): Promise<void> {
      await expect(page, `the Admin App's home of ${projectId} on ${origin}`).toHaveURL(
        (url) =>
          url.origin === origin &&
          url.pathname.replace(/^\/[a-z]{2}(?=\/)/, '') === `/admin/${projectId}` &&
          url.search === '',
        { timeout: TIMEOUTS.slowPage }
      );
      await expect(page.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the browser is on the login page: the address is the login page's and the email field is visible.
     */
    async expectOnLoginPage(): Promise<void> {
      await expectAddress(new RegExp(`${adminLogin}(\\?|$)`));
      await expect(emailInput).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the email field is named by its label: the control's accessible name is the English text of `common.email`, read from the message source, and the label's text is visible.
     */
    async expectEmailFieldLabelled(): Promise<void> {
      const emailText = messageOf('common', 'email');
      await expect(emailInput).toHaveAccessibleName(emailText);
      await expect(emailLabel).toHaveText(emailText);
      await expect(emailLabel).toBeVisible();
    },

    /**
     * Assert that the login page's password label is in the same row as its control.
     */
    async expectPasswordFieldInRow(): Promise<void> {
      await expectLabelInRow(page.getByTestId(testIds.shared.account.password.field));
    },

    /**
     * Wait until the login page's script has loaded: the root layout's focus reset, which follows the page's mount, has landed on the page's heading. The step is for a page opened by its address, on which nothing has moved focus yet.
     */
    async pageScriptLoaded(): Promise<void> {
      await expect(emailInput).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await waitForNavigationFocusReset(page);
    },

    /**
     * Assert that the login page's email label and password label are each drawn on one line, the password's beside the toggle that shows what was typed.
     */
    async expectFieldLabelsOnOneLine(): Promise<void> {
      await expectLabelOnOneLine(emailInput);
      await expectLabelOnOneLine(page.getByTestId(testIds.shared.account.password.field));
    },

    /**
     * Assert that the login page's illustration leaves the header's logo clear: nothing in the header paints an image, and the illustration the page draws is painted at a size and starts below the header.
     */
    async expectIllustrationBelowHeader(): Promise<void> {
      const menuToggle = page.getByTestId(testIds.shared.navigation.menuToggle);
      await expect(menuToggle).toBeVisible();
      const placement = await readIllustrationPlacement(menuToggle);
      expect(placement.headerImage, 'the image the header paints').toBeNull();
      expect(placement.illustration, 'the illustration the page draws').not.toBeNull();
      expect(
        placement.illustration!.width * placement.illustration!.height,
        'the illustration is painted at a size'
      ).toBeGreaterThan(0);
      expect(placement.illustration!.top, 'the top of the illustration').toBeGreaterThanOrEqual(placement.headerBottom);
    },

    /**
     * Go back in the browser's history, and wait until the page has settled on the home or on the login form. The caller reads which of the two stands.
     *
     * This is not the header fixture's `goBackAndSettle`, which waits for the focus reset alone: this step also settles on the login form when it is shown.
     */
    async goBackToHomeOrLoginForm(): Promise<void> {
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await page.goBack();
      await expect
        .poll(
          async () => {
            const focusReset = await page.evaluate(() => {
              const target = document.querySelector('[data-focus-on-nav]') ?? document.querySelector('h1');
              return target !== null && document.activeElement === target;
            });
            return focusReset || (await emailInput.isVisible());
          },
          { message: 'Back settled neither on the home nor on the login form', timeout: TIMEOUTS.slowPage }
        )
        .toBe(true);
    },

    /**
     * Go back in the browser's history from the login form, and wait until the router has drawn the page Back leads to, which is the login form again.
     *
     * The form stands before Back and after it, so its being visible says nothing about the navigation, and a field filled before the page is drawn can lose what was typed. The email field is focused first: the router takes focus from the focused element as it draws the new page, so the field losing focus is what shows the page has been drawn.
     */
    async goBackFromLoginFormToLoginForm(): Promise<void> {
      await emailInput.focus();
      await expect(emailInput).toBeFocused();
      await page.goBack();
      await expect(emailInput).not.toBeFocused({ timeout: TIMEOUTS.slowPage });
      await expect(emailInput).toBeVisible();
    },

    /**
     * Assert that the home stands: the content behind the gate is visible and the login form is not.
     *
     * The address is not read: a Back the gate redirects writes no history entry, so the address bar keeps the login page's address until the next navigation.
     */
    async expectHomeShownAtAnyAddress(): Promise<void> {
      await expect(page.getByRole('link', { name: 'Jobs Monitoring' })).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(emailInput).toHaveCount(0);
    },

    /**
     * Assert that the gate answers a live session on the login page: the server's first response is a 303 to the home. The request carries this context's cookies.
     */
    async expectGateSendsASessionHome(): Promise<void> {
      const response = await page.request.get(adminLogin, { maxRedirects: 0 });
      expect(response.status()).toBe(303);
      expect(response.headers().location).toContain(adminHome);
    },

    /**
     * From now on answer the browser's read of the user data with a failure. This is the account-state read, the last one `getBasicUserData` makes for an administrator, and it runs in the browser on a client-side navigation, while a document request reads on the server, out of this step's reach. {@link restoreUserDataRead} ends it.
     */
    async failUserDataRead(): Promise<void> {
      userDataReadFailureEnds.push(
        await routeUntilEnded(page, isUserDataRead, (route) => route.fulfill(USER_DATA_READ_FAILURE))
      );
    },

    /**
     * End what {@link failUserDataRead} started: the read works again.
     */
    async restoreUserDataRead(): Promise<void> {
      for (const end of userDataReadFailureEnds.splice(0)) end();
    },

    /**
     * Assert that the error page stands: its title is the text of the key, read from the message source in the given locale, and the login form is not there.
     *
     * @param key - The key under `error`.
     * @param locale - The locale of the text.
     */
    async expectErrorPageSays(key: 'default' | '403', locale = 'en'): Promise<void> {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(messageOf('error', key, locale), {
        timeout: TIMEOUTS.slowPage
      });
      await expect(emailInput).toHaveCount(0);
    },

    /**
     * Assert that no data request for the login page has been sent since the fixture was created.
     */
    async expectNoLoginPageRequest(): Promise<void> {
      expect(loginPageDataRequests).toBe(0);
    },

    /**
     * Assert that the login form is visible and holds no message that the login failed.
     *
     * The form was there before the navigation, so this reads what stands, not that a navigation has ended.
     */
    async expectLoginFormStandsWithNoMessage(): Promise<void> {
      await expect(emailInput).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByRole('main')).not.toContainText(messageOf('error', 'loginFailed'));
    },

    /**
     * Assert that the address is the login page's and carries the code of no message, as for a visitor who has not tried to sign in.
     */
    async expectLoginAddressGivesNoReason(): Promise<void> {
      await expectAddress((url) => url.pathname.endsWith(adminLogin) && !url.searchParams.has('errorMessage'));
    },

    /**
     * Assert that the address is the login page's and carries the code of the message that the user is not authorized.
     */
    async expectLoginAddressSaysNotAuthorized(): Promise<void> {
      await expectAddress(new RegExp(`${adminLogin}\\?.*errorMessage=userNotAuthorized`));
    },

    /**
     * Assert that the login page says why the browser was sent here: its notice holds the sentence the message source has for the reason, and its heading, which the root layout focuses after a navigation, has focus and has that sentence as its accessible description, so that a screen reader landing on the heading is given the sentence with it.
     *
     * What a screen reader says is not established here: the step reads what the browser computes. The heading names only the notice's sentence, never its Dismiss message button.
     *
     * @param reason - `loggedOutAutomatically` for a logout count the browser let run out, `loggedOutElsewhere` for a sign-out made in another tab or window.
     */
    async expectSaysWhy(reason: AdminLoginNoticeReason): Promise<void> {
      const sentence = messageOf('common', reason);
      await expectNoticeHolds(sentence);
      await expect(heading).toBeFocused({ timeout: TIMEOUTS.slowPage });
      await expect(heading).toHaveAccessibleDescription(sentence);
    },

    /**
     * Assert that the browser is on the login page, whose notice holds the sentence of a mailed link that could not be used, as the page's English catalogue words it.
     */
    async expectSaysLinkFailed(): Promise<void> {
      await expectAddress((url) => url.pathname === adminLogin);
      await expectNoticeHolds(messageOf('adminApp.login', 'errors.linkFailed'));
    },

    /**
     * Assert that the login page's notice holds the sentence of a wrong address or password, as a sign-in with a password the account no longer holds is answered.
     */
    async expectSignInRefused(): Promise<void> {
      await expectNoticeHolds(messageOf('error', 'wrongEmailOrPassword'));
    },

    /**
     * Assert that the browser is on the login page and that its notice holds the sentence that the user is not authorized, as the page's English catalogue words it.
     */
    async expectSaysNotAuthorized(): Promise<void> {
      await this.expectOnLoginPage();
      await expectNoticeHolds(messageOf('error', '403'));
    },

    /**
     * Write a count whose deadline the browser has already dropped, as a tab closed during the Contestant App's logout modal leaves it: the context holds `logout-pending` with a fresh id of 32 hexadecimal characters for this page's origin, and no `logout-deadline`. The next request the server's hook sees then meets a count that has run out. Assert that the context holds that one cookie of the count.
     */
    async writeRunOutCount(): Promise<void> {
      const context = page.context();
      await context.clearCookies({ name: COOKIE.logoutDeadline });
      await context.addCookies([
        {
          name: COOKIE.logoutPending,
          value: randomBytes(DEADLINE_ID_BYTES).toString('hex'),
          url: new URL(page.url()).origin,
          sameSite: 'Lax'
        }
      ]);
      const countCookies = (await context.cookies())
        .map(({ name }) => name)
        .filter((name) => name === COOKIE.logoutPending || name === COOKIE.logoutDeadline);
      expect(countCookies).toEqual([COOKIE.logoutPending]);
    },

    /**
     * Reload the page. The caller asserts where the browser ends.
     */
    async reload(): Promise<void> {
      await page.reload();
    },

    /**
     * Follow a link to the address from the page's own script, so that the application's router takes it as a client-side navigation. The anchor is added for this, because the login page and the Contestant App hold no link to the address. The caller asserts where the browser ends.
     *
     * @param address - The address the link leads to.
     */
    async followLinkInsideTheApp(address: string): Promise<void> {
      await followLinkInsideTheApp(page, address);
    },

    /**
     * Follow a link from the login form to a protected page that sends the visitor back to the form, and wait until the server has answered the page's data request.
     *
     * The answer is what settles the link, because neither the form nor its address changes.
     *
     * @param address - The address of the protected page.
     */
    async followLinkBackToLoginForm(address: string): Promise<void> {
      const answered = page.waitForResponse(
        (response) => new URL(response.url()).pathname.endsWith(`${address}/__data.json`),
        { timeout: ADMIN_LOGIN_REDIRECT_TIMEOUT }
      );
      await followLinkInsideTheApp(page, address);
      await answered;
    }
  };
}

export type AdminLoginPageFixture = ReturnType<typeof createAdminLoginPage>;

/** What the header paints, and where the page draws its illustration. */
type IllustrationPlacement = {
  /** The address of an image painted by the header or an element inside it, as a background or an `<img>`, or `null` when there is none. */
  headerImage: string | null;
  /** The bottom edge of the header, in viewport pixels. */
  headerBottom: number;
  /** The box of the page's illustration, the first `picture img` outside the header, or `null` when the page draws none. */
  illustration: { top: number; width: number; height: number } | null;
};

/**
 * Read, in the page, whether the header paints an image and where the page's illustration is drawn.
 *
 * @param menuToggle - The header's menu button, which holds the logo.
 * @returns The header's image, its bottom edge and the illustration's box.
 */
async function readIllustrationPlacement(menuToggle: Locator): Promise<IllustrationPlacement> {
  return menuToggle.evaluate(async (toggle) => {
    const header = toggle.closest('header');
    if (!header) throw new Error('the header is missing');
    const inHeader = [header, ...header.querySelectorAll('*')];
    const painter = inHeader.find((element) => getComputedStyle(element).backgroundImage.startsWith('url('));
    const headerImg = header.querySelector('img');
    const headerImage = painter
      ? getComputedStyle(painter).backgroundImage.slice(4, -1).replace(/^"|"$/g, '')
      : (headerImg?.currentSrc ?? null);
    const img = [...document.querySelectorAll('picture img')].find((element) => !header.contains(element));
    let illustration: IllustrationPlacement['illustration'] = null;
    if (img instanceof HTMLImageElement) {
      await img.decode();
      const box = img.getBoundingClientRect();
      illustration = { top: box.top, width: box.width, height: box.height };
    }
    return { headerImage, headerBottom: header.getBoundingClientRect().bottom, illustration };
  });
}

/** Whether a request's address is the user data's read of the account state, the last read an administrator's user data makes. */
function isUserDataRead(url: URL): boolean {
  return url.pathname.endsWith('/rest/v1/rpc/get_caller_account_state');
}
