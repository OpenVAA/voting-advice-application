/**
 * @file contestantIdentityProviderError fixture.
 *
 * Function-fixture for the screen an identification failure in the identity provider's flow lands on. The screen shows one of four classes — `cancelled`, `retry`, `noRetry` and `noAccount` — chosen by the code on its address, and nothing else of that code.
 *
 * Surface:
 *  - open(code, locale?)     — open the screen by its address with a code, as the callback's redirect does, in English or in the locale given, and wait for it.
 *  - expectShown(errorClass, locale?) — the screen is shown in that class, with that class's sentence read from its catalogue file.
 *  - expectCode(code)        — the screen's address carries that code.
 *  - expectTryAgain(offered, locale?) — Try again is a link to the registration page with the provider's option named, or is not rendered.
 *  - expectReturn(locale?)   — Return is a link to the login screen.
 *  - expectReturnWithoutTryAgain(locale?) — Try again is not rendered, and Return is a link to the login screen.
 *  - expectSupportInSentence(locale?) — support is offered as a control inside the support sentence that opens the support form, and by no Contact support button.
 *  - expectSupportButtonWithoutIcon() — support is offered by the Contact support button, which carries no icon, and by no support sentence.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** The four classes the screen can be shown in. */
export type IdentityProviderErrorClass = 'cancelled' | 'retry' | 'noRetry' | 'noAccount';

/** The test id of the support form the support sentence's control opens in its dialog. */
const SUPPORT_FORM = 'support-form';

export function createContestantIdentityProviderErrorPage(page: Page) {
  const ids = testIds.contestant.identityProviderError;

  return {
    /**
     * Open the screen by its address with a code on it, and wait for its frame.
     *
     * @param code - The value of the `error` parameter: one of the codes the callback reports, or any other text.
     * @param locale - The locale to open it in, English by default.
     */
    async open(code: string, locale = 'en'): Promise<void> {
      const path = localePath(locale) + buildRoute({ route: 'ContestantAppIdentityProviderError', locale });
      await page.goto(`${path}?${new URLSearchParams({ error: code })}`);
      await expect(page.getByTestId(ids.page)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expectDocumentLocale(page, locale);
    },

    /**
     * Assert that the screen is shown in a class: its frame carries the class, and its sentence is that class's.
     *
     * @param errorClass - The class expected.
     * @param locale - The locale the screen is shown in, English by default.
     */
    async expectShown(errorClass: IdentityProviderErrorClass, locale = 'en'): Promise<void> {
      const screen = page.getByTestId(ids.page);
      await expect(screen).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(screen).toHaveAttribute('data-error-class', errorClass);
      await expect(page.getByTestId(ids.message)).toHaveText(sentenceOf(errorClass, locale));
    },

    /**
     * Assert that the screen's address carries a code as its `error` parameter: the code the flow reported, which the screen itself never shows.
     *
     * @param code - The code expected.
     */
    async expectCode(code: string): Promise<void> {
      await expect.poll(() => new URL(page.url()).searchParams.get('error')).toBe(code);
    },

    /**
     * Assert whether Try again is offered: a link to the registration page with the provider's option named in its address, or no element at all.
     *
     * @param offered - Whether the provider's mode is listed.
     * @param locale - The locale the screen is shown in, English by default.
     */
    async expectTryAgain(offered: boolean, locale = 'en'): Promise<void> {
      const tryAgain = page.getByTestId(ids.tryAgain);
      if (!offered) {
        await expect(tryAgain).toHaveCount(0);
        return;
      }
      await expect(tryAgain).toBeVisible();
      const href = await tryAgain.getAttribute('href');
      const target = new URL(href ?? '', page.url());
      expect(target.pathname).toBe(localePath(locale) + buildRoute({ route: 'ContestantAppRegister', locale }));
      expect(target.searchParams.get('mode')).toBe('identity_provider');
    },

    /**
     * Assert that Return is a link to the login screen.
     *
     * @param locale - The locale the screen is shown in, English by default.
     */
    async expectReturn(locale = 'en'): Promise<void> {
      const back = page.getByTestId(ids.return);
      await expect(back).toBeVisible();
      const href = await back.getAttribute('href');
      expect(new URL(href ?? '', page.url()).pathname).toBe(
        localePath(locale) + buildRoute({ route: 'ContestantAppLogin', locale })
      );
    },

    /**
     * Assert that the screen offers no Try again, as where the provider's mode is no longer listed, and that Return is a link to the login screen.
     *
     * @param locale - The locale the screen is shown in, English by default.
     */
    async expectReturnWithoutTryAgain(locale = 'en'): Promise<void> {
      await this.expectTryAgain(false, locale);
      await this.expectReturn(locale);
    },

    /**
     * Assert that support is offered inside the support sentence: its one control is a button with the link words of the catalogue file that opens the support dialog holding the form, which Escape closes again, and the screen holds no Contact support button.
     *
     * @param locale - The locale the screen is shown in, English by default.
     */
    async expectSupportInSentence(locale = 'en'): Promise<void> {
      const sentence = page.getByTestId(ids.support);
      await expect(sentence).toBeVisible();
      await expect(sentence.getByRole('link')).toHaveCount(0);
      const control = sentence.getByRole('button');
      await expect(control).toHaveCount(1);
      await expect(control).toHaveText(messageOf('contestantApp.common', 'contactSupportLink', locale));
      await expect(page.getByTestId(testIds.contestant.common.contactSupport)).toHaveCount(0);

      const dialog = page.getByRole('dialog', { name: messageOf('support', 'title', locale) });
      // The screen is a document the server redirected to, and its control has no handler until it hydrates.
      await waitForNavigationFocusReset(page);
      await control.click();
      await expect(dialog.getByTestId(SUPPORT_FORM), 'the support form, in its dialog').toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    },

    /**
     * Assert that support is offered by the Contact support button of the screen, with no icon, and that the screen holds no support sentence.
     */
    async expectSupportButtonWithoutIcon(): Promise<void> {
      const button = page.getByTestId(ids.page).getByTestId(testIds.contestant.common.contactSupport);
      await expect(button).toBeVisible();
      await expect.poll(() => button.evaluate((element) => element.querySelectorAll('svg').length)).toBe(0);
      await expect(page.getByTestId(ids.support)).toHaveCount(0);
    }
  };
}

export type ContestantIdentityProviderErrorPageFixture = ReturnType<typeof createContestantIdentityProviderErrorPage>;

/** The screen's sentence for a class in a locale, read from the catalogue file. */
function sentenceOf(errorClass: IdentityProviderErrorClass, locale: string): string {
  return messageOf('contestantApp.identityProvider', `error.${errorClass}.content`, locale);
}
