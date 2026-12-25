/**
 * @file The page object of the Admin App's official nomination list.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { openAdminPage } from './adminCollection.fixture';
import { TIMEOUTS } from '../../helpers';
import type { Locator, Page } from '@playwright/test';
import type { ImportFile } from './adminQuestionImport';

/** The test ids of the page. A section's id is `section` followed by the status of its rows. */
export const OFFICIAL_LIST_TEST_IDS = Object.freeze({
  noElection: 'admin-list-no-election',
  file: 'admin-list-file',
  mapping: 'admin-list-mapping',
  compare: 'admin-list-compare',
  summary: 'admin-list-summary',
  withoutIdentityCode: 'admin-list-unidentified-identity_code',
  values: 'admin-list-values',
  section: 'admin-list-section-',
  row: 'admin-list-row',
  suggestion: 'admin-list-suggestion',
  choose: 'admin-list-choose',
  pick: 'admin-list-pick',
  candidate: 'admin-list-candidate',
  write: 'admin-list-write',
  writeConfirm: 'admin-list-write-confirm',
  absentRow: 'admin-list-absent-row'
});

/** A section of the comparison, by the status of its rows. */
export type OfficialListSection = 'choose' | 'differs' | 'published';

/**
 * The page object of the official list.
 *
 * @param page - The page, signed in as an admin.
 */
export function createAdminOfficialList(page: Page) {
  function section(status: OfficialListSection): Locator {
    return page.getByTestId(`${OFFICIAL_LIST_TEST_IDS.section}${status}`);
  }

  const suggestions = section('choose').getByTestId(OFFICIAL_LIST_TEST_IDS.suggestion);

  return {
    /** Open the page with no file chosen. */
    async open(): Promise<void> {
      await openAdminPage(page, 'AdminAppOfficialList');
    },

    /** The line of a project that has no election to compare a list with. */
    noElection(): Locator {
      return page.getByTestId(OFFICIAL_LIST_TEST_IDS.noElection);
    },

    /** Choose a file and wait for its columns. */
    async choose(file: ImportFile): Promise<void> {
      await page.getByTestId(OFFICIAL_LIST_TEST_IDS.file).setInputFiles(file);
      await expect(page.getByTestId(OFFICIAL_LIST_TEST_IDS.mapping)).toBeVisible();
    },

    /** Compare the chosen list with the project. */
    async compare(): Promise<void> {
      await page.getByTestId(OFFICIAL_LIST_TEST_IDS.compare).click();
      await expect(page.getByTestId(OFFICIAL_LIST_TEST_IDS.summary)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Open the list of the candidates who have no identity code to be compared by. */
    async openWithoutIdentityCode(): Promise<void> {
      const expander = page.getByTestId(OFFICIAL_LIST_TEST_IDS.withoutIdentityCode);
      await expander.getByRole('button').click();
      await expect(expander.getByRole('region')).toBeVisible();
    },

    /** Open the dialog that chooses a candidate for the first row nobody was found for with certainty. */
    async openCandidatePicker(): Promise<void> {
      await page.getByTestId(OFFICIAL_LIST_TEST_IDS.pick).first().click();
      await expect(page.getByTestId(OFFICIAL_LIST_TEST_IDS.candidate)).toBeVisible();
    },

    /** The rows of a section. */
    rows(status: OfficialListSection): Locator {
      return section(status).getByTestId(OFFICIAL_LIST_TEST_IDS.row);
    },

    /** The stored nominations that the list leaves out. */
    absentRows(): Locator {
      return page.getByTestId(OFFICIAL_LIST_TEST_IDS.absentRow);
    },

    /** The candidates suggested for the rows that nobody was found for with certainty. */
    suggestions(): Locator {
      return suggestions;
    },

    /** Take the suggested candidate of every row, one row at a time. */
    async acceptSuggestions(): Promise<void> {
      for (let left = await suggestions.count(); left > 0; left--) {
        await suggestions.first().getByTestId(OFFICIAL_LIST_TEST_IDS.choose).click();
        await expect(suggestions).toHaveCount(left - 1);
      }
    },

    /** Ask to write the rows that differ from their nominations, which opens the confirmation. */
    async askToWriteDiffering(): Promise<void> {
      await section('differs').getByTestId(OFFICIAL_LIST_TEST_IDS.write).click();
      await expect(page.getByTestId(OFFICIAL_LIST_TEST_IDS.writeConfirm)).toBeVisible();
    },

    /** Confirm the writing that {@link askToWriteDiffering} asked for. */
    async confirmDiffering(): Promise<void> {
      await page.getByRole('dialog').getByTestId(OFFICIAL_LIST_TEST_IDS.writeConfirm).click();
    }
  };
}
