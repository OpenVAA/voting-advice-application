/**
 * @file contestantPrivacyPage fixture.
 *
 * Function-fixture for the Contestant App's privacy page (`apps/frontend/src/routes/contestant/privacy/+page.svelte`). After the terms text, the page shows the Contestant App's privacy notice built from the live configuration and, under the same condition under which the terms-of-use view offers its opt-in box, the consent control for usage data (`DataConsent`, inline), by which a contestant gives or withdraws the Contestant App's consent.
 *
 * Surface:
 *  - open()                   — navigate to the page, wait for its Home button and for the page to settle, so its controls are hydrated.
 *  - expectNotice()           — the notice built from the live configuration is visible.
 *  - expectConsentControl()   — the control's two buttons are visible: the one that grants and the one that refuses.
 *  - expectGranted()          — the granting button is disabled, as the control marks a stored grant.
 *  - grant()                  — press the granting button, and assert that it is then disabled.
 *  - refuse()                 — press the refusing button, and assert that it is then disabled, as the control marks the current choice.
 *  - goHome()                 — press the page's Home button.
 *
 * The control's buttons carry no test id; they are found by their accessible names, the English labels of `privacy.notice.choice.accept` and `privacy.notice.choice.decline`, shared with the voter specs through `consentPrompt.fixture.ts`.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { settleNetworkIdle, TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { testIds } from '../../utils/testIds';
import { DECLINED_BUTTON as DENIED_BUTTON, GRANTED_BUTTON } from '../voter/consentPrompt.fixture';
import type { Page } from '@playwright/test';

export function createContestantPrivacyPage(page: Page) {
  return {
    /**
     * Navigate to the privacy page and wait until its Home button is visible and the network has settled, so that the consent control is hydrated before it is pressed.
     */
    async open(): Promise<void> {
      await page.goto(buildRoute({ route: 'ContestantAppPrivacy', locale: 'en' }));
      await expect(page.getByTestId(testIds.contestant.privacy.home)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await settleNetworkIdle(page, { timeoutMs: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the privacy notice built from the live configuration is visible.
     */
    async expectNotice(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.privacy.notice)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the control marks a stored grant: its granting button is disabled.
     */
    async expectGranted(): Promise<void> {
      await expect(page.getByRole('button', { name: GRANTED_BUTTON })).toBeDisabled({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the consent control is shown: both of its buttons are visible.
     */
    async expectConsentControl(): Promise<void> {
      await expect(page.getByRole('button', { name: GRANTED_BUTTON })).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByRole('button', { name: DENIED_BUTTON })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Press the granting button and assert that it is disabled afterwards: the control disables the button of the choice that is stored.
     */
    async grant(): Promise<void> {
      const granted = page.getByRole('button', { name: GRANTED_BUTTON });
      await granted.click();
      await expect(granted).toBeDisabled({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Press the refusing button and assert that it is disabled afterwards: the control disables the button of the choice that is stored.
     */
    async refuse(): Promise<void> {
      const denied = page.getByRole('button', { name: DENIED_BUTTON });
      await denied.click();
      await expect(denied).toBeDisabled({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Press the page's Home button, a client navigation to the Contestant App's home.
     */
    async goHome(): Promise<void> {
      await page.getByTestId(testIds.contestant.privacy.home).click();
    }
  };
}

export type ContestantPrivacyPageFixture = ReturnType<typeof createContestantPrivacyPage>;
