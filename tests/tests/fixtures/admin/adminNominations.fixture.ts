/**
 * @file The page objects of the Admin App's nomination dialog and of the page that adds a contestant, which share the controls of a nomination.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { openAdminPage } from './adminCollection.fixture';
import { openMenu, pickOption } from './adminKit.fixture';
import { TIMEOUTS } from '../../helpers';
import { messageOf } from '../../utils/messages';
import type { Page } from '@playwright/test';

/** The test ids of a nomination's controls and of its dialog. */
export const NOMINATION_TEST_IDS = Object.freeze({
  add: 'admin-nomination-add',
  dialog: 'admin-nomination-dialog',
  election: 'admin-nomination-election',
  constituency: 'admin-nomination-constituency',
  confirmed: 'admin-nomination-confirmed',
  save: 'admin-nomination-save',
  rowActions: 'admin-contestant-nomination-actions',
  edit: 'admin-nomination-edit',
  remove: 'admin-nomination-remove',
  removeDialog: 'admin-nomination-remove-dialog',
  status: 'admin-nominations-status'
});

/** The test ids of the page that adds a candidate. */
export const NEW_CANDIDATE_TEST_IDS = Object.freeze({
  firstName: 'admin-candidates-field-first_name',
  lastName: 'admin-candidates-field-last_name',
  invitationMode: 'admin-new-contestant-invitation-mode',
  invitationEmail: 'admin-new-contestant-invitation-email',
  save: 'admin-candidates-save',
  code: 'admin-new-contestant-code'
});

/** Choose the election of a nomination and wait for the controls that depend on it. */
async function chooseElection(page: Page, election: string): Promise<void> {
  await page.getByTestId(NOMINATION_TEST_IDS.election).selectOption({ label: election });
  await expect(page.getByTestId(NOMINATION_TEST_IDS.constituency)).toBeVisible();
}

/**
 * The page object of the nomination dialog of an alliance's or a faction's page.
 *
 * @param page - The page, on the editor of an alliance or a faction.
 */
export function createAdminNominationDialog(page: Page) {
  const dialog = page.getByTestId(NOMINATION_TEST_IDS.dialog);

  /** Choose an action in the menu of the first nomination. */
  async function chooseOfFirst(action: string): Promise<void> {
    await openMenu(page.getByTestId(NOMINATION_TEST_IDS.rowActions).first());
    await page.getByTestId(action).click();
  }

  return {
    /** Open the dialog for a new nomination and choose its election. */
    async open(election: string): Promise<void> {
      await page.getByTestId(NOMINATION_TEST_IDS.add).click();
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      await chooseElection(page, election);
    },

    /** Add a confirmed nomination and wait until the page says that it was saved. */
    async addConfirmed({ election, constituency }: { election: string; constituency: string }): Promise<void> {
      await this.open(election);
      await pickOption(page, page.getByTestId(NOMINATION_TEST_IDS.constituency), constituency, {
        exact: false
      });
      await page.getByTestId(NOMINATION_TEST_IDS.confirmed).check();
      await page.getByTestId(NOMINATION_TEST_IDS.save).click();
      await expect(page.getByTestId(NOMINATION_TEST_IDS.status)).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
      await expect(dialog).toBeHidden();
    },

    /** Take the confirmation off the first nomination, and wait until the page says that it was saved. */
    async unconfirmFirst(): Promise<void> {
      await chooseOfFirst(NOMINATION_TEST_IDS.edit);
      await page.getByTestId(NOMINATION_TEST_IDS.confirmed).uncheck();
      await page.getByTestId(NOMINATION_TEST_IDS.save).click();
      await expect(page.getByTestId(NOMINATION_TEST_IDS.status)).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
      await expect(dialog).toBeHidden();
    },

    /** Remove the first nomination, through the dialog that asks first, and wait until the page says so. */
    async removeFirst(): Promise<void> {
      await chooseOfFirst(NOMINATION_TEST_IDS.remove);
      const name = messageOf('adminApp.nominations', 'remove');
      await page.getByTestId(NOMINATION_TEST_IDS.removeDialog).getByRole('button', { name, exact: true }).click();
      await expect(page.getByTestId(NOMINATION_TEST_IDS.status)).toContainText(
        messageOf('adminApp.nominations', 'removed'),
        { timeout: TIMEOUTS.slowPage }
      );
    }
  };
}

/**
 * The page object of the page that adds a candidate.
 *
 * @param page - The page, signed in as an admin.
 */
export function createAdminNewCandidate(page: Page) {
  return {
    /** Open the empty form. */
    async open(): Promise<void> {
      await openAdminPage(page, 'AdminAppContestantNew', { entityType: 'candidate' });
    },

    /** Choose the election of the candidate's first nomination. */
    async chooseElection(election: string): Promise<void> {
      await chooseElection(page, election);
    },

    /** Choose an invitation by email, which asks for the address. */
    async chooseEmailInvitation(): Promise<void> {
      await page.getByTestId(NEW_CANDIDATE_TEST_IDS.invitationMode).selectOption('email');
      await expect(page.getByTestId(NEW_CANDIDATE_TEST_IDS.invitationEmail)).toBeVisible();
    },

    /** Add a candidate who is invited by a registration code, and wait until the page shows the code. */
    async createWithCode({ firstName, lastName }: { firstName: string; lastName: string }): Promise<void> {
      await page.getByTestId(NEW_CANDIDATE_TEST_IDS.firstName).fill(firstName);
      await page.getByTestId(NEW_CANDIDATE_TEST_IDS.lastName).fill(lastName);
      await page.getByTestId(NEW_CANDIDATE_TEST_IDS.invitationMode).selectOption('code');
      await page.getByTestId(NEW_CANDIDATE_TEST_IDS.save).click();
      await expect(page.getByTestId(NEW_CANDIDATE_TEST_IDS.code).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    }
  };
}
