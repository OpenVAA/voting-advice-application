/**
 * @file The page object of a mailing in the Admin App: a mass mail or an announcement of invitations.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { messageOf } from '../../utils/messages';
import type { Page } from '@playwright/test';

/** The test ids of the page. */
export const MAILING_TEST_IDS = Object.freeze({
  group: 'admin-mailing-group',
  subject: 'admin-mailing-en-subject',
  body: 'admin-mailing-en-body',
  save: 'admin-mailing-save',
  count: 'admin-mailing-count',
  test: 'admin-mailing-test',
  send: 'admin-mailing-send',
  sendConfirm: 'admin-mailing-send-confirm',
  progress: 'admin-mailing-progress',
  state: 'admin-mailing-state',
  announcement: 'admin-mailing-announcement'
});

/**
 * The page object of a mailing.
 *
 * @param page - The page, on a mailing's page or on its way there.
 */
export function createAdminMailing(page: Page) {
  return {
    /** Write the mail in English, save it and wait until it is ready to send. */
    async write({ subject, body }: { subject: string; body: string }): Promise<void> {
      await expect(page.getByTestId(MAILING_TEST_IDS.group)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await page.getByTestId(MAILING_TEST_IDS.subject).fill(subject);
      await page.getByTestId(MAILING_TEST_IDS.body).fill(body);
      await page.getByTestId(MAILING_TEST_IDS.save).click();
      await this.expectReady();
    },

    /** Wait until the page says how many the saved mail would reach. */
    async expectReady(): Promise<void> {
      await expect(page.getByTestId(MAILING_TEST_IDS.count)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Send the copy the page shows to the admin alone, and wait until the page says so. */
    async sendCopy(): Promise<void> {
      await page.getByTestId(MAILING_TEST_IDS.test).click();
      await expect(page.getByRole('status').filter({ hasText: /A test copy was sent/ })).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /** Send the mail and wait until the sending has started. */
    async send(): Promise<void> {
      await page.getByTestId(MAILING_TEST_IDS.send).click();
      await page.getByTestId(MAILING_TEST_IDS.sendConfirm).click();
      await expect(page.getByTestId(MAILING_TEST_IDS.progress)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Wait until the sending has ended, which the page finds out by itself. No mail of the mailing is sent after this. */
    async expectSent(): Promise<void> {
      await expect(page.getByTestId(MAILING_TEST_IDS.state)).toHaveText(
        messageOf('adminApp.mailings', 'statuses.sent'),
        { timeout: TIMEOUTS.slowPage }
      );
    }
  };
}
