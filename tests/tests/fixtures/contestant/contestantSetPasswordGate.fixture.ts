/**
 * @file contestantSetPasswordGate fixture.
 *
 * Function-fixture for the set-password view of the Contestant App: the view a signed-in user whose account has no password is shown in place of every protected page, until a password is saved or the user signs out.
 *
 * The view's form is the password setter every page that sets a password renders, so its two fields and its main button are reached by the setter's ids. A password is a credential: the steps type it and never assert on it.
 *
 * Surface:
 *  - open(locale?)                 — go to the Contestant App's home, in English or in the locale given, where the view replaces the page, and wait for the view.
 *  - expectShown()                 — the view is shown.
 *  - openProtectedPageDirectly(entityType, entityId, locale?) — go to the address of an entity's profile page, in English or in the locale given. It waits for nothing but the locale.
 *  - expectShownInPlaceOfPage()    — the view is shown at the profile page's address, and nothing of that page is rendered.
 *  - expectTitle(locale)           — the view's first-level heading is its title in this locale.
 *  - expectGone()                  — the view is not rendered.
 *  - expectAddress(address)        — the view names the account by this address.
 *  - setPassword(password)         — type the password and the same confirmation, then press the main button.
 *  - submit(password, confirmation) — type a password and a confirmation that may differ, then press the main button.
 *  - expectPasswordErrorShown(locale?) — the password field shows the error of a password that does not meet the requirements, in this locale, and is marked invalid.
 *  - expectPasswordErrorShowsWholeText() — the password field's error shows its whole sentence in its box.
 *  - expectSaving()                — the view states that it is saving.
 *  - expectSaveFailure()           — the view states that the save failed, and shows its message.
 *  - expectUsernameField(address)  — the form holds the account's address in a field a password manager reads and a user does not see.
 *  - expectInputAttributes()       — the form's three controls tell a browser what they hold.
 *  - expectLabelsInFields()          — each of the form's two password fields has its label inside it.
 *  - logOut()                      — once the view's script runs, press the view's Log Out button.
 *  - expectNoHorizontalOverflow()  — the document is no wider than its viewport.
 *  - expectAddressInsideView()     — the account's address lies inside the view and shows its whole text.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { contestantUrlRe } from '../../utils/contestantEntityUrl';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { expectLabelInField } from '../../utils/labelInField';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import { createPageGeometry } from '../shared/pageGeometry.fixture';
import type { Locator, Page } from '@playwright/test';
import type { EntityGrantTarget } from '../../utils/supabaseAdminClient';

/**
 * @param page - The page the view is rendered on.
 * @param scope - Where the password setter's fields, the main button and the account's address are looked for: the page by default, or the root of another app's view that renders the same set-password view inside it.
 */
export function createContestantSetPasswordGate(page: Page, scope: Page | Locator = page) {
  const ids = { ...testIds.shared.account.setPasswordGate, container: testIds.contestant.setPasswordGate.container };
  const setterIds = testIds.shared.account.passwordSetter;

  /** Type into both fields of the password setter, then press the view's main button once the view's script runs. */
  async function fillAndPress(password: string, confirmation: string): Promise<void> {
    const field = testIds.shared.account.password.field;
    await scope.getByTestId(setterIds.password).getByTestId(field).fill(password);
    await scope.getByTestId(setterIds.confirm).getByTestId(field).fill(confirmation);
    const submit = scope.getByTestId(testIds.shared.account.password.submit);
    await expect(submit).toBeEnabled({ timeout: TIMEOUTS.slowPage });
    await submit.click();
  }

  return {
    /**
     * Go to the Contestant App's home and wait for the set-password view, which replaces the page there for a user whose account has no password.
     *
     * @param locale - The locale to open it in, English by default.
     */
    async open(locale = 'en'): Promise<void> {
      await page.goto(localePath(locale) + buildRoute({ route: 'ContestantAppHome', locale }));
      await expect(page.getByTestId(ids.container)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expectDocumentLocale(page, locale);
    },

    /**
     * Assert that the set-password view is shown. The step opens nothing: the view replaces whichever protected page the user asked for.
     */
    async expectShown(): Promise<void> {
      await expect(page.getByTestId(ids.container)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Go to the address of the profile page of an entity, as a user who types it or follows a link kept from before does. The profile is a protected page that names its entity in its address.
     *
     * The step waits for nothing but the document's locale: the caller asserts what is shown there.
     *
     * @param entityType - The entity's type, as the address names it.
     * @param entityId - The entity's id.
     * @param locale - The locale to open it in, English by default.
     */
    async openProtectedPageDirectly(
      entityType: EntityGrantTarget['entityType'],
      entityId: string,
      locale = 'en'
    ): Promise<void> {
      await page.goto(
        localePath(locale) + buildRoute({ route: 'ContestantAppProfile', locale, params: { entityType, entityId } })
      );
      await expectDocumentLocale(page, locale);
    },

    /**
     * Assert that the view is shown in place of an entity's profile page: the view is visible, the address is still the profile page's, and the profile's own identity section is not rendered.
     *
     * For the page {@link openProtectedPageDirectly} entered. A user sent on to another page fails the address, and a profile rendered beside the view fails the last assertion.
     */
    async expectShownInPlaceOfPage(): Promise<void> {
      await expect(page.getByTestId(ids.container)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page).toHaveURL(contestantUrlRe('/profile'));
      await expect(page.getByTestId(testIds.contestant.profile.identity)).toHaveCount(0);
    },

    /**
     * Assert that the view's first-level heading is its title in a locale.
     *
     * @param locale - The locale the page was asked for in.
     */
    async expectTitle(locale: string): Promise<void> {
      await expect(page.getByTestId(ids.container).getByRole('heading', { level: 1 })).toHaveText(
        messageOf('common', 'account.setPassword.title', locale)
      );
    },

    /**
     * Assert that the view is not rendered: a saved password was read by the rerun load, and another view or the page has replaced it.
     */
    async expectGone(): Promise<void> {
      await expect(page.getByTestId(ids.container)).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the view names the account by an address, shown as text.
     */
    async expectAddress(address: string): Promise<void> {
      await expect(scope.getByTestId(ids.email)).toHaveText(address);
    },

    /**
     * Type a password and the same password as its confirmation, then press the main button. The caller asserts what follows.
     */
    async setPassword(password: string): Promise<void> {
      await fillAndPress(password, password);
    },

    /**
     * Type a password and a confirmation, then press the main button. For a password the form does not accept or a confirmation that differs; the caller asserts the field's error through the password setter's steps.
     */
    async submit(password: string, confirmation: string): Promise<void> {
      await fillAndPress(password, confirmation);
    },

    /**
     * Assert that the password field shows the error of a password that does not meet the requirements, in a locale's words, and that its control is marked invalid. For the view after {@link submit} with such a password.
     *
     * @param locale - The locale the view is shown in, English by default.
     */
    async expectPasswordErrorShown(locale = 'en'): Promise<void> {
      const error = scope.getByTestId(setterIds.passwordError);
      await expect(error).toBeVisible();
      await expect(error).toContainText(messageOf('common', 'account.setPassword.passwordNotValid', locale));
      await expect(
        scope.getByTestId(setterIds.password).getByTestId(testIds.shared.account.password.field)
      ).toHaveAttribute('aria-invalid', 'true');
    },

    /**
     * Assert that the password field's error shows its whole sentence: no word of it reaches beyond the error's own box. For the view after {@link submit} with a password that does not meet the requirements.
     */
    async expectPasswordErrorShowsWholeText(): Promise<void> {
      await createPageGeometry(page).expectShowsWholeText(
        scope.getByTestId(setterIds.passwordError),
        "the password field's error"
      );
    },

    /**
     * Assert that the view states that it is saving the password.
     */
    async expectSaving(): Promise<void> {
      await expect(page.getByTestId(ids.container)).toHaveAttribute('data-set-password-state', 'saving');
    },

    /**
     * Assert that the save failed: the view states so, and shows the message of a failed save.
     */
    async expectSaveFailure(): Promise<void> {
      await expect(page.getByTestId(ids.container)).toHaveAttribute('data-set-password-state', 'failed');
      await expect(page.getByTestId(ids.error)).toBeVisible();
    },

    /**
     * Assert that the form holds the account's address for a password manager: exactly one control named `username` inside a form, holding the address, read-only, and not shown.
     */
    async expectUsernameField(address: string): Promise<void> {
      // reason: the field is not rendered, so no role reaches it, and it carries no test id: a password manager finds it by its name, and so does this step. The name is not a translated string.
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      const username = page.locator('form input[name="username"]');
      await expect(username).toHaveCount(1);
      await expect(username).toHaveValue(address);
      await expect(username).toHaveAttribute('readonly', '');
      await expect(username).toBeHidden();
    },

    /**
     * Assert what the form's three controls tell a browser and a password manager: the field with the account's address is an email field that holds a user name, and the password and its confirmation are named `new-password` and `new-password-confirmation` and each holds a new password.
     *
     * The `type` of the two password controls is not asserted: their show and hide toggles change it.
     */
    async expectInputAttributes(): Promise<void> {
      // reason: the field is not rendered, so no role reaches it, and it carries no test id: a password manager finds it by its name, and so does this step. The name is not a translated string.
      // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
      const username = page.locator('form input[name="username"]');
      await expect(username).toHaveAttribute('type', 'email');
      await expect(username).toHaveAttribute('autocomplete', 'username');
      const field = testIds.shared.account.password.field;
      const password = page.getByTestId(setterIds.password).getByTestId(field);
      await expect(password).toHaveAttribute('name', 'new-password');
      await expect(password).toHaveAttribute('autocomplete', 'new-password');
      const confirmation = page.getByTestId(setterIds.confirm).getByTestId(field);
      await expect(confirmation).toHaveAttribute('name', 'new-password-confirmation');
      await expect(confirmation).toHaveAttribute('autocomplete', 'new-password');
    },

    /**
     * Assert that each of the form's two password fields has its label inside it.
     */
    async expectLabelsInFields(): Promise<void> {
      const field = testIds.shared.account.password.field;
      await expectLabelInField(page.getByTestId(setterIds.password).getByTestId(field));
      await expectLabelInField(page.getByTestId(setterIds.confirm).getByTestId(field));
    },

    /**
     * Press the view's Log Out button once the view's script runs: the button signs out from the script, so a press before then does nothing. The main button is unavailable until the script runs, so it is the witness. The caller asserts the screen it leads to.
     */
    async logOut(): Promise<void> {
      await expect(page.getByTestId(testIds.shared.account.password.submit)).toBeEnabled({
        timeout: TIMEOUTS.slowPage
      });
      await page.getByTestId(ids.logout).click();
    },

    /**
     * Assert the document is no wider than its viewport. A failure names the elements that do not fit.
     */
    async expectNoHorizontalOverflow(): Promise<void> {
      await createPageGeometry(page).expectNoHorizontalOverflow();
    },

    /**
     * Assert that the account's address lies wholly inside the view's frame and that its text does not reach beyond its own box: a long address wraps inside the content column instead of running out of it.
     */
    async expectAddressInsideView(): Promise<void> {
      const geometry = createPageGeometry(page);
      const address = page.getByTestId(ids.email);
      await geometry.expectInside(address, page.getByTestId(ids.container), 'the address in the set-password view');
      await geometry.expectShowsWholeText(address, 'the address in the set-password view');
    }
  };
}

export type ContestantSetPasswordGateFixture = ReturnType<typeof createContestantSetPasswordGate>;
