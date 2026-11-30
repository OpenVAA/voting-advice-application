/**
 * @file contestantTermsOfUsePage fixture.
 *
 * Function-fixture for the terms-of-use acceptance view (`apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte`), which the protected layout renders in place of the page for a signed-in user who has no acceptance for the project.
 *
 * Surface:
 *  - accept()                — toggle the terms-checkbox (no submit click).
 *  - getSubmit(): Locator    — return the terms-of-use-submit Locator.
 *  - getCheckbox(): Locator  — return the terms-checkbox Locator, for a measurement of the box itself.
 *  - acceptAndAdvance()      — composed: accept() + getSubmit().click().
 *  - open()                  — navigate to the app root and wait until the view has hydrated.
 *  - expectShown()           — the view is shown, wherever the user is.
 *  - expectHeadingFocused()  — the view's first-level heading has focus, as after it replaced another view.
 *  - expectNoHorizontalOverflow() — the document is no wider than its viewport.
 *  - expectCheckboxInsideViewport() — the whole terms-checkbox lies inside the viewport once scrolled to.
 *  - tick()                  — check the terms-checkbox and nothing else.
 *  - expectContinueEnabled() — the terms-of-use-submit button is enabled.
 *  - expectLeft()            — the view is no longer shown, as after an accepted Continue.
 *
 * The unticked box by which the user agrees to the collection of usage data (`terms-usage-data-opt-in`), which the view renders after the form, apart from the acceptance, only while there is a consent choice to make:
 *  - expectUsageDataOptInUnticked()       — the box is visible and unticked.
 *  - expectNoUsageDataOptIn()             — the box is not rendered.
 *  - tickUsageDataOptIn()                 — check the box.
 *  - toggleUsageDataOptInByKeyboard()     — reach the box with Tab from the terms-checkbox and press Space.
 *  - isUsageDataOptInTicked(): boolean    — whether the box is ticked.
 *  - getUsageDataOptIn(): Locator         — return the box's Locator, for a measurement of the box itself.
 *  - expectUsageDataOptInInsideViewport() — the whole box lies inside the viewport.
 *  - expectNoUsageDataInTerms()           — open the terms text and assert that neither it nor the rest of the view says that accepting the terms allows usage data.
 *
 * Spec flow at the call site asserts the disabled-state transition:
 *   expect(termsPage.getSubmit()).toBeDisabled() await termsPage.accept() await expect(termsPage.getSubmit()).toBeEnabled() await termsPage.getSubmit().click()
 *
 * `acceptAndAdvance()` is for specs that don't need the disabled-state transition check.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { serverAnswersTimeout, TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildEntityLessRoute } from '../../utils/contestantEntityUrl';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import { createPageGeometry } from '../shared/pageGeometry.fixture';
import type { Locator, Page } from '@playwright/test';

/** The English heading of a privacy notice's usage-data section (`privacy.notice.heading.events`), read from the message source rather than copied. The terms carry no such section. */
const USAGE_DATA_HEADING = messageOf('privacy', 'notice.heading.events');

/** The opening of the sentence that once made accepting the terms allow usage data. The view must hold no text like it. */
const ACCEPTANCE_IMPLIES_CONSENT = /by accepting the terms of use, you allow/i;

export function createContestantTermsOfUsePage(page: Page) {
  return {
    /**
     * Toggle the terms-checkbox. Does NOT click submit — the spec must follow this with `getSubmit().click()` (or call `acceptAndAdvance` for the composed shortcut).
     */
    async accept(): Promise<void> {
      await page.getByTestId(testIds.contestant.terms.checkbox).click();
    },

    /**
     * Return the terms-of-use-submit Locator. Spec callers use this for disabled-state assertions and for the click itself.
     */
    getSubmit(): Locator {
      return page.getByTestId(testIds.contestant.terms.submit);
    },

    /**
     * Return the terms-checkbox Locator, for a measurement of the box itself, such as its border contrast.
     */
    getCheckbox(): Locator {
      return page.getByTestId(testIds.contestant.terms.checkbox);
    },

    /**
     * Composed convenience: tick the checkbox + click the submit button.
     * Use only when the spec does not need to assert the disabled→enabled state transition.
     */
    async acceptAndAdvance(): Promise<void> {
      await this.accept();
      // Submit is `disabled` until the checkbox toggle propagates. Bare `.click()` auto-waits for actionability against the 90s per-test timeout — a stuck-disabled button produces a 346× click-retry dump.
      // Assert enabled first so a genuine stuck-disabled state fails fast at the (bounded) expect timeout with a clear message. Mirrors the documented disabled→enabled spec flow above.
      await expect(this.getSubmit()).toBeEnabled();
      await this.getSubmit().click();
    },

    /**
     * Navigate to the app root and wait until the view has hydrated: its Continue button is visible and the root layout's post-navigation focus reset has landed. A signed-in user who has not accepted the terms of use is shown the view there. The server renders the view's checkbox before the page's script has run, and a box ticked before then does not enable Continue.
     */
    async open(): Promise<void> {
      await page.goto(buildEntityLessRoute({ route: 'ContestantAppHome', locale: 'en' }));
      await expect(page.getByTestId(testIds.contestant.terms.submit)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      // reason: the first wait after a cold document load spans the page's hydration, which waits on two server answers in a row, the page's script and the root layout's data the browser reads again, so the wait has the budget of that chain.
      await waitForNavigationFocusReset(page, { timeout: serverAnswersTimeout(2) });
    },

    /**
     * Assert that the view is shown: its Continue button is visible. The step opens nothing, so it is for the view a rerun load or a navigation has led to.
     */
    async expectShown(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.terms.submit)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the view's first-level heading has focus. When the view replaces another without a navigation, as after a gate before it is passed, the protected layout moves focus there; without the move it would be left on the document body.
     */
    async expectHeadingFocused(): Promise<void> {
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert the document is no wider than its viewport. A failure names the elements that do not fit.
     */
    async expectNoHorizontalOverflow(): Promise<void> {
      await createPageGeometry(page).expectNoHorizontalOverflow();
    },

    /**
     * Assert the whole terms-checkbox lies inside the viewport once it is scrolled to. A box that is rendered but lies beside the viewport is visible to a visibility check and fails this one. The box is scrolled into view first, so how much content sits above it decides nothing: what is asserted is that no part of it lies beside the viewport, where no scrolling reaches it.
     */
    async expectCheckboxInsideViewport(): Promise<void> {
      const box = page.getByTestId(testIds.contestant.terms.checkbox);
      await box.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.page });
      await expect(box).toBeInViewport({ ratio: 1 });
    },

    /**
     * Check the terms-checkbox, and press nothing else. The timeout is explicit so that a box that cannot be reached fails as an action timeout on this step.
     */
    async tick(): Promise<void> {
      await page.getByTestId(testIds.contestant.terms.checkbox).check({ timeout: TIMEOUTS.page });
    },

    /**
     * Assert the view's Continue button is enabled.
     */
    async expectContinueEnabled(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.terms.submit)).toBeEnabled();
    },

    /**
     * Assert that the view is no longer shown: its Continue button is gone. After an accepted Continue the rerun load removes the view, so this is the step that waits for the acceptance to take effect.
     */
    async expectLeft(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.terms.submit)).toBeHidden({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the opt-in box is visible and unticked.
     */
    async expectUsageDataOptInUnticked(): Promise<void> {
      const box = page.getByTestId(testIds.contestant.terms.usageDataOptIn);
      await expect(box).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(box).not.toBeChecked();
    },

    /**
     * Assert that the opt-in box is not rendered.
     */
    async expectNoUsageDataOptIn(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.terms.usageDataOptIn)).toHaveCount(0);
    },

    /**
     * Check the opt-in box. The timeout is explicit so that a box that cannot be reached fails as an action timeout on this step.
     */
    async tickUsageDataOptIn(): Promise<void> {
      await page.getByTestId(testIds.contestant.terms.usageDataOptIn).check({ timeout: TIMEOUTS.page });
    },

    /**
     * Reach the opt-in box by keyboard and toggle it: focus the terms-checkbox, press Tab, assert that the opt-in box now has the focus, and press Space. The box is the next stop in the tab order after the terms-checkbox, so this also holds that order.
     */
    async toggleUsageDataOptInByKeyboard(): Promise<void> {
      await page.getByTestId(testIds.contestant.terms.checkbox).focus();
      await page.keyboard.press('Tab');
      await expect(page.getByTestId(testIds.contestant.terms.usageDataOptIn)).toBeFocused();
      await page.keyboard.press('Space');
    },

    /**
     * Whether the opt-in box is ticked. The box must be rendered.
     */
    async isUsageDataOptInTicked(): Promise<boolean> {
      return page.getByTestId(testIds.contestant.terms.usageDataOptIn).isChecked();
    },

    /**
     * Return the opt-in box's Locator, for a measurement of the box itself, such as its border contrast.
     */
    getUsageDataOptIn(): Locator {
      return page.getByTestId(testIds.contestant.terms.usageDataOptIn);
    },

    /**
     * Assert that the whole opt-in box lies inside the viewport once it is scrolled to, as `expectCheckboxInsideViewport` does for the terms-checkbox: what is asserted is that no part of it lies beside the viewport, where no scrolling reaches it.
     */
    async expectUsageDataOptInInsideViewport(): Promise<void> {
      const box = page.getByTestId(testIds.contestant.terms.usageDataOptIn);
      await box.scrollIntoViewIfNeeded({ timeout: TIMEOUTS.page });
      await expect(box).toBeInViewport({ ratio: 1 });
    },

    /**
     * Open the terms text, which the view keeps in a collapsed section, and assert that the view says nothing that makes accepting the terms allow usage data: no text like "By accepting the terms of use, you allow" and no heading named like a usage-data section. The section is opened through the toggle the section's component renders, the checkbox named "Expand or collapse this section".
     */
    async expectNoUsageDataInTerms(): Promise<void> {
      const toggle = page.getByRole('checkbox', { name: /expand or collapse/i });
      await expect(toggle).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await toggle.check();
      await expect(toggle).toBeChecked();
      await expect(page.getByRole('main')).not.toContainText(ACCEPTANCE_IMPLIES_CONSENT);
      await expect(page.getByRole('heading', { name: USAGE_DATA_HEADING, exact: true })).toHaveCount(0);
    }
  };
}

export type ContestantTermsOfUsePageFixture = ReturnType<typeof createContestantTermsOfUsePage>;
