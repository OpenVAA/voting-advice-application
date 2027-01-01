/**
 * @file Steps of the Nominations panel on a contestant's page in the Admin App.
 *
 * Consumed through `createAdminContestantPage().nominationsPanel()` in `adminContestants.fixture.ts`, and by `specs/admin/admin-nomination-review.spec.ts`.
 *
 * Surface:
 *   - `NominationPlace` — where a nomination stands, as the panel's confirm prompts name it.
 *   - `NOMINATIONS_PANEL_COPY` — the panel's statuses, confirmation texts, history actions and prompts, read from the catalogue.
 *   - `createNominationsPanel(page)` — the steps of the panel; a write waits until the page has drawn the panel afresh.
 *   - `NominationsPanelFixture` — the type of those steps.
 *
 * Private to the file: `contestantsMessage(key)`, a message of the Admin App's contestant pages, and `PANEL_MARK`, the property a write sets on the nomination to see it drawn afresh.
 */

import { expect } from '@playwright/test';
import { showSectionPart } from './adminKit.fixture';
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
 * The steps of the Nominations panel on a contestant's page. A write waits until the page has drawn the nomination afresh, so a control a later step presses is the new row's.
 *
 * @param page - The page, on a contestant's page.
 */
export function createNominationsPanel(page: Page) {
  const panel = page.getByTestId(PANEL_TEST_IDS.panel);

  /** Wait for the page's status line to announce `text`. */
  async function expectStatus(text: string): Promise<void> {
    await expect(page.getByTestId(PANEL_TEST_IDS.pageStatus)).toHaveText(text, { timeout: TIMEOUTS.slowPage });
  }

  /**
   * Make a write in the panel, which lists one nomination, and wait until the page has drawn that nomination afresh, which it does whenever its version changes. A control pressed before that is gone with what it was in.
   */
  async function write(action: () => Promise<void>, notice: string): Promise<void> {
    const drawn = panel.getByTestId(PANEL_TEST_IDS.confirmed);
    await drawn.evaluate((element, mark) => Reflect.set(element, mark, true), PANEL_MARK);
    await action();
    await expectStatus(notice);
    await expect
      .poll(() => drawn.evaluate((element, mark) => Reflect.get(element, mark) === true, PANEL_MARK), {
        message: 'the nomination is drawn afresh',
        timeout: TIMEOUTS.slowPage
      })
      .toBe(false);
  }

  /** Press a row's confirm button, check that its prompt says `prompt`, and confirm. */
  async function answerConfirmPrompt(row: Locator, prompt: string): Promise<void> {
    await row.getByTestId(PANEL_TEST_IDS.confirm).click();
    await expect(row.getByTestId(PANEL_TEST_IDS.confirmPrompt)).toContainText(prompt);
    await row.getByTestId(PANEL_TEST_IDS.confirmConfirm).click();
  }

  return {
    /** The panel. */
    panel(): Locator {
      return panel;
    },

    /** Wait until the panel lists exactly one nomination, and answer its row. */
    async onlyRow(): Promise<Locator> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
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

    /** The symbol field of a row, or of every row when none is named. */
    symbolInput(row?: Locator): Locator {
      return (row ?? page).getByTestId(PANEL_TEST_IDS.symbolInput);
    },

    /** The confirm button of a row, or of every row when none is named. */
    confirmButton(row?: Locator): Locator {
      return (row ?? page).getByTestId(PANEL_TEST_IDS.confirm);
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

    /** A row's button that edits the nomination in a dialog. */
    editButton(row: Locator): Locator {
      return row.getByTestId(PANEL_TEST_IDS.edit);
    },

    /** The confirm prompt a row's confirm button opened. */
    confirmPrompt(): Locator {
      return page.getByTestId(PANEL_TEST_IDS.confirmPrompt);
    },

    /** Press a row's confirm button, which shows its prompt. */
    async openConfirmPrompt(row: Locator): Promise<void> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
      await row.getByTestId(PANEL_TEST_IDS.confirm).click();
    },

    /** Save a symbol in a row and wait for the panel to be drawn afresh. */
    async saveSymbol(row: Locator, symbol: string): Promise<void> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
      await write(async () => {
        await row.getByTestId(PANEL_TEST_IDS.symbolInput).fill(symbol);
        await row.getByTestId(PANEL_TEST_IDS.symbolSave).click();
      }, contestantsMessage('nominations.notices.symbolSaved'));
    },

    /** Confirm a row's nomination through its prompt, which says `prompt`, and wait for the panel to be drawn afresh. */
    async confirm(row: Locator, prompt: string): Promise<void> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
      await write(
        () => answerConfirmPrompt(row, prompt),
        contestantsMessage('nominations.notices.nominationConfirmed')
      );
    },

    /** Remove the confirmation of a row's nomination through its prompt, which says `prompt`, and wait for the panel to be drawn afresh. */
    async unconfirm(row: Locator, prompt: string): Promise<void> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
      await write(
        () => answerConfirmPrompt(row, prompt),
        contestantsMessage('nominations.notices.nominationUnconfirmed')
      );
    },

    /** Press Confirm all, check that its dialog says `body`, confirm, and wait for the panel to be drawn afresh. */
    async confirmAll(body: string): Promise<void> {
      await showSectionPart(page, 'admin-contestant', 'nominations');
      await write(async () => {
        await page.getByTestId(PANEL_TEST_IDS.confirmAll).click();
        const dialog = page.getByRole('dialog').filter({ has: page.getByTestId(PANEL_TEST_IDS.confirmAllBody) });
        await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
        await expect(dialog.getByTestId(PANEL_TEST_IDS.confirmAllBody)).toContainText(body);
        await dialog.getByRole('button', { name: contestantsMessage('nominations.actions.confirmAll') }).click();
      }, contestantsMessage('nominations.notices.nominationsConfirmed'));
    }
  };
}

export type NominationsPanelFixture = ReturnType<typeof createNominationsPanel>;

/** The property {@link createNominationsPanel} sets on the nomination before a write, to see afterwards that the page has drawn it afresh. */
const PANEL_MARK = 'e2eBeforeWrite';
