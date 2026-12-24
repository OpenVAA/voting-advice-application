/**
 * @file The page objects of the Admin App's described collections: their lists, editors and imports.
 *
 * One object serves every collection, because each carries the same test ids under its own stem: `admin-elections-add`, `admin-factions-add`.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { IMPORT_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import type { Locator, Page } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';
import type { ImportFile } from './adminQuestionImport';

/** A described collection: the stem of its test ids and the routes of its list and its new page. */
export interface AdminCollectionPages {
  readonly testId: string;
  readonly list: Route;
  readonly create: Route;
}

/** The collections of the electoral structure and of the groups of entities, by name. */
export const ADMIN_COLLECTIONS = Object.freeze({
  elections: { testId: 'admin-elections', list: 'AdminAppElections', create: 'AdminAppElectionNew' },
  constituencyGroups: {
    testId: 'admin-constituency-groups',
    list: 'AdminAppConstituencyGroups',
    create: 'AdminAppConstituencyGroupNew'
  },
  constituencies: {
    testId: 'admin-constituencies',
    list: 'AdminAppConstituencies',
    create: 'AdminAppConstituencyNew'
  },
  alliances: { testId: 'admin-alliances', list: 'AdminAppAlliances', create: 'AdminAppAllianceNew' },
  factions: { testId: 'admin-factions', list: 'AdminAppFactions', create: 'AdminAppFactionNew' }
} satisfies Record<string, AdminCollectionPages>);

/**
 * Open a page of the Admin App and wait until it has hydrated.
 *
 * @param page - The page, signed in as an admin.
 * @param route - The page's route.
 * @param params - The route's params.
 */
export async function openAdminPage(page: Page, route: Route, params: Record<string, string> = {}): Promise<void> {
  await page.goto(buildRoute({ route, locale: 'en', params }), { waitUntil: 'domcontentloaded' });
  await waitForNavigationFocusReset(page);
}

/**
 * The page object of one collection's list and editor.
 *
 * @param page - The page, signed in as an admin.
 * @param testId - The stem of the collection's test ids.
 */
export function createAdminCollectionEditor(page: Page, testId: string) {
  const announcement = page.getByTestId(`${testId}-announcer`);

  return {
    /** The input of a field; a translated field's name ends with its locale. */
    field(name: string): Locator {
      return page.getByTestId(`${testId}-field-${name}`);
    },

    /** Choose an option in a searchable picker. */
    async pick(name: string, option: string): Promise<void> {
      const picker = this.field(name);
      await picker.click();
      await picker.fill(option);
      await page.getByRole('option', { name: option }).first().click();
      await page.keyboard.press('Escape');
    },

    /** The Save button. */
    saveButton(): Locator {
      return page.getByTestId(`${testId}-save`);
    },

    /** Save a new row that returns to its list, and wait until the list says that it was added. */
    async saveToList(name: string): Promise<void> {
      await this.saveButton().click();
      await this.expectListed(name);
    },

    /** Wait until the collection's list shows a row of the name. */
    async expectListed(name: string): Promise<void> {
      await expect(page.getByTestId(`${testId}-add`)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByRole('link', { name, exact: true })).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Save a new row whose editor opens again on the stored row, and wait until it says that it was added. */
    async saveToEditor(): Promise<void> {
      await this.saveButton().click();
      await expect(page.getByTestId(`${testId}-created`)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await waitForNavigationFocusReset(page);
    },

    /** Save the open row and wait until the page says so. */
    async save(): Promise<void> {
      await this.saveButton().click();
      await expect(announcement).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
    }
  };
}

/**
 * The page object of a collection's import dialog.
 *
 * @param page - The page, on a list that offers an import.
 * @param testId - The stem of the test ids of the list's import and export.
 */
export function createAdminImport(page: Page, testId: string) {
  const dialog = page.getByTestId(`${testId}-import-dialog`);

  return {
    /** Choose a file and wait until its preview is shown. */
    async check(file: ImportFile): Promise<void> {
      await page.getByTestId(`${testId}-import`).click();
      await dialog.getByTestId(IMPORT_TEST_IDS.file).setInputFiles({ ...file });
      await dialog.getByTestId(IMPORT_TEST_IDS.check).click();
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.preview)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** The preview's rows, in every section. */
    rows(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.row);
    },

    /** The line a file that changes nothing shows. */
    noChanges(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.noChanges);
    },

    /** The button that writes the previewed rows. */
    commitButton(): Locator {
      return dialog.getByTestId(IMPORT_TEST_IDS.commit);
    }
  };
}
