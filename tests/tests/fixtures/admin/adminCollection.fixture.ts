/**
 * @file The page objects of the Admin App's described collections: their lists and editors.
 *
 * One object serves every collection, because each carries the same test ids under its own stem: `admin-elections-add`, `admin-factions-add`.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';

/** A described collection: the stem of its test ids and the routes of its list, its new page and its editor. */
export interface AdminCollectionPages {
  readonly testId: string;
  readonly list: Route;
  readonly create: Route;
  readonly edit: Route;
}

/** The collections of the electoral structure and of the groups of entities, by name. */
export const ADMIN_COLLECTIONS = Object.freeze({
  elections: {
    testId: 'admin-elections',
    list: 'AdminAppElections',
    create: 'AdminAppElectionNew',
    edit: 'AdminAppElection'
  },
  constituencyGroups: {
    testId: 'admin-constituency-groups',
    list: 'AdminAppConstituencyGroups',
    create: 'AdminAppConstituencyGroupNew',
    edit: 'AdminAppConstituencyGroup'
  },
  constituencies: {
    testId: 'admin-constituencies',
    list: 'AdminAppConstituencies',
    create: 'AdminAppConstituencyNew',
    edit: 'AdminAppConstituency'
  },
  alliances: {
    testId: 'admin-alliances',
    list: 'AdminAppAlliances',
    create: 'AdminAppAllianceNew',
    edit: 'AdminAppAlliance'
  },
  factions: {
    testId: 'admin-factions',
    list: 'AdminAppFactions',
    create: 'AdminAppFactionNew',
    edit: 'AdminAppFaction'
  }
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
 * Search a searchable picker for an option and choose it. The options of a picker that takes several stay open.
 *
 * @param page - The page.
 * @param picker - The picker's input.
 * @param option - The option's text.
 */
export async function pickOption(page: Page, picker: Locator, option: string): Promise<void> {
  await picker.click();
  await picker.fill(option);
  await page.getByRole('option', { name: option }).first().click();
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
      await pickOption(page, this.field(name), option);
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

    /** Delete the open row, typing its name into the dialog that asks for it, and wait until the page has gone to the list. */
    async deleteNamed(name: string): Promise<void> {
      await page.getByRole('button', { name: messageOf('adminApp.collections', 'editor.delete'), exact: true }).click();
      const confirm = page.getByTestId(`${testId}-delete-confirm`);
      await expect(page.getByTestId(`${testId}-deletion`)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await page.getByRole('dialog').getByRole('textbox').fill(name);
      await confirm.click();
      await expect(page.getByTestId(`${testId}-add`)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Save the open row and wait until the page says so. */
    async save(): Promise<void> {
      await this.saveButton().click();
      await expect(announcement).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
    }
  };
}
