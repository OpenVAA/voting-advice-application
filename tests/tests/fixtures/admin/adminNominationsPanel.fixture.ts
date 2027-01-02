/**
 * @file Steps of the Nominations panel on a contestant's page in the Admin App.
 *
 * Consumed through `createAdminContestantPage().nominationsPanel()` in `adminContestants.fixture.ts`, and by `specs/admin/admin-nomination-review.spec.ts`.
 *
 * Surface:
 *   - `NominationPlace` — where a nomination stands, as the panel's confirm prompts name it.
 *   - `NOMINATIONS_PANEL_COPY` — the panel's statuses, confirmation texts, history actions and prompts, read from the catalogue.
 *   - `createNominationsPanel(page)` — the steps of the panel; a write waits until the page has announced it, which it does once it shows what was written.
 *   - `NominationsPanelFixture` — the type of those steps.
 *
 * Private to the file: `contestantsMessage(key)`, a message of the Admin App's contestant pages.
 */

import { expect } from '@playwright/test';
import { openMenu, showPagePart } from './adminKit.fixture';
import { TIMEOUTS } from '../../helpers';
import { PANEL_TEST_IDS } from '../../utils/adminNominationReviewData';
import { fillMessage, messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';

/** Where a nomination stands, as the Nominations panel's confirm prompts name it. */
export interface NominationPlace {
  readonly contestant: string;
  readonly election: string;
  readonly constituency: string;
}

/** The copy of the Nominations panel that a spec asserts, read from the catalogue. */
export const NOMINATIONS_PANEL_COPY = Object.freeze({
  status: Object.freeze({
    requested: contestantsMessage('nominations.status.requested'),
    provisional: contestantsMessage('nominations.status.provisional'),
    linked: contestantsMessage('nominations.status.linked'),
    none: contestantsMessage('nominations.status.none')
  }),
  noParent: contestantsMessage('nominations.noParent'),
  confirmed: Object.freeze({
    yes: contestantsMessage('confirmed.yes'),
    no: contestantsMessage('confirmed.no')
  }),
  history: Object.freeze({
    symbol: contestantsMessage('history.actions.nominationSymbol'),
    confirm: contestantsMessage('history.actions.nominationConfirm'),
    unconfirm: contestantsMessage('history.actions.nominationUnconfirm')
  }),
  /** The confirm prompt of a nomination whose contestant is not confirmed. */
  confirmBody: (place: NominationPlace) =>
    fillMessage(contestantsMessage('nominations.dialogs.confirm.bodyHidden'), { ...place }),
  /** The prompt that removes the confirmation of a candidate's nomination. */
  unconfirmBody: (place: NominationPlace) =>
    fillMessage(contestantsMessage('nominations.dialogs.unconfirm.body'), { ...place }),
  /** The Confirm all prompt of a contestant of `entityType` who is not confirmed. */
  confirmAllBody: (entityType: 'candidate' | 'organization', contestant: string, count: number) =>
    fillMessage(contestantsMessage(`nominations.dialogs.confirmAll.bodyHidden.${entityType}`), { contestant, count })
});

/** A message of the Admin App's contestant pages. */
function contestantsMessage(key: string): string {
  return messageOf('adminApp.contestants', key);
}

/**
 * The steps of the Nominations panel on a contestant's page. What can be done to a nomination is in its row's menu, and each write but Confirm all is asked in a dialog opened from there.
 *
 * @param page - The page, on a contestant's page.
 */
export function createNominationsPanel(page: Page) {
  const panel = page.getByTestId(PANEL_TEST_IDS.panel);

  /** Wait for the page's status line to announce `text`. */
  async function expectStatus(text: string): Promise<void> {
    await expect(page.getByTestId(PANEL_TEST_IDS.pageStatus)).toHaveText(text, { timeout: TIMEOUTS.slowPage });
  }

  /** Choose an action in a row's menu. */
  async function choose(row: Locator, action: string): Promise<void> {
    await showPagePart(page, 'admin-contestant', 'nominations');
    await openMenu(row.getByTestId(PANEL_TEST_IDS.rowActions));
    await page.getByTestId(action).click();
  }

  /** Choose Confirm or Remove confirmation in a row's menu, check that the dialog says `prompt`, and confirm. */
  async function answerConfirmPrompt(row: Locator, prompt: string): Promise<void> {
    await choose(row, PANEL_TEST_IDS.confirm);
    await expect(page.getByTestId(PANEL_TEST_IDS.confirmPrompt)).toContainText(prompt);
    await page.getByTestId(PANEL_TEST_IDS.confirmConfirm).click();
  }

  return {
    /** The panel. */
    panel(): Locator {
      return panel;
    },

    /** Wait until the panel lists exactly one nomination, and answer its row. */
    async onlyRow(): Promise<Locator> {
      await showPagePart(page, 'admin-contestant', 'nominations');
      const row = panel.getByTestId(PANEL_TEST_IDS.row);
      await expect(row).toHaveCount(1, { timeout: TIMEOUTS.slowPage });
      return row;
    },

    /** The parent status of a row. */
    status(row: Locator): Locator {
      return row.getByTestId(PANEL_TEST_IDS.status);
    },

    /** The text that says whether a row's nomination is confirmed. */
    confirmed(row: Locator): Locator {
      return row.getByTestId(PANEL_TEST_IDS.confirmed);
    },

    /** The symbol a row shows. */
    symbol(row: Locator): Locator {
      return row.getByTestId(PANEL_TEST_IDS.symbol);
    },

    /** Open a row's menu, whose actions are then found by the steps below. */
    async openActions(row: Locator): Promise<void> {
      await openMenu(row.getByTestId(PANEL_TEST_IDS.rowActions));
    },

    /** The action of the open menu that gives the nomination its symbol. */
    symbolAction(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.symbolOpen);
    },

    /** The action of the open menu that confirms the nomination or removes its confirmation. */
    confirmAction(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.confirm);
    },

    /** The line of a row that says its party request waits for a review, or of every row when none is named. */
    requested(row?: Locator): Locator {
      return (row ?? page).getByTestId(PANEL_TEST_IDS.requested);
    },

    /** The panel's Confirm all button. */
    confirmAllButton(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.confirmAll);
    },

    /** The button that adds a nomination. */
    addButton(): Locator {
      return panel.getByTestId(PANEL_TEST_IDS.add);
    },

    /** The action of the open menu that edits the nomination in a dialog. */
    editAction(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.edit);
    },

    /** The dialog that a row's confirm action opened. */
    confirmPrompt(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.confirmPrompt);
    },

    /** Choose a row's confirm action, which opens its dialog. */
    async openConfirmPrompt(row: Locator): Promise<void> {
      await choose(row, PANEL_TEST_IDS.confirm);
    },

    /** Save a symbol in the dialog of a row, and wait until the page says so. */
    async saveSymbol(row: Locator, symbol: string): Promise<void> {
      await choose(row, PANEL_TEST_IDS.symbolOpen);
      await page.getByTestId(PANEL_TEST_IDS.symbolInput).fill(symbol);
      await page.getByTestId(PANEL_TEST_IDS.symbolSave).click();
      await expectStatus(contestantsMessage('nominations.notices.symbolSaved'));
    },

    /** Confirm a row's nomination through its dialog, which says `prompt`, and wait until the page says so. */
    async confirm(row: Locator, prompt: string): Promise<void> {
      await answerConfirmPrompt(row, prompt);
      await expectStatus(contestantsMessage('nominations.notices.nominationConfirmed'));
    },

    /** Remove the confirmation of a row's nomination through its dialog, which says `prompt`, and wait until the page says so. */
    async unconfirm(row: Locator, prompt: string): Promise<void> {
      await answerConfirmPrompt(row, prompt);
      await expectStatus(contestantsMessage('nominations.notices.nominationUnconfirmed'));
    },

    /** Press Confirm all, check that its dialog says `body`, confirm, and wait until the page says so. */
    async confirmAll(body: string): Promise<void> {
      await showPagePart(page, 'admin-contestant', 'nominations');
      await page.getByTestId(PANEL_TEST_IDS.confirmAll).click();
      const dialog = page.getByRole('dialog').filter({ has: page.getByTestId(PANEL_TEST_IDS.confirmAllBody) });
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(dialog.getByTestId(PANEL_TEST_IDS.confirmAllBody)).toContainText(body);
      await dialog.getByRole('button', { name: contestantsMessage('nominations.actions.confirmAll') }).click();
      await expectStatus(contestantsMessage('nominations.notices.nominationsConfirmed'));
    }
  };
}

export type NominationsPanelFixture = ReturnType<typeof createNominationsPanel>;
