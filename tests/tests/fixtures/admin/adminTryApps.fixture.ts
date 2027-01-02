/**
 * @file The page object of the Admin App's page for trying the apps: its test candidates and parties, and its preview links.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { openAdminPage } from './adminCollection.fixture';
import { openMenu, pressPageAction } from './adminKit.fixture';
import { TIMEOUTS } from '../../helpers';
import { messageOf, pluralMessageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';

/** The catalogue file of the page. */
const MESSAGES = 'adminApp.tryApps';

/** The test ids of the page. */
const TRY_APPS_TEST_IDS = Object.freeze({
  status: 'admin-try-status',
  parties: 'admin-try-parties',
  listSize: 'admin-try-list-size',
  addMany: 'admin-try-add-many',
  tests: 'admin-try-list',
  testRow: 'admin-try-tests-row',
  remove: 'admin-try-remove',
  removeConfirm: 'admin-try-remove-confirm',
  links: 'admin-try-links',
  linkRow: 'admin-try-links-row',
  linkActions: 'admin-try-links-row-actions',
  linkName: 'admin-try-link-name',
  linkMake: 'admin-try-link-make',
  linkAddress: 'admin-try-link-address',
  linkWithdraw: 'admin-try-link-withdraw'
});

/**
 * The page object of the page for trying the apps. Every step that writes waits until the page shows what was written.
 *
 * @param page - The page, signed in as an admin.
 */
export function createAdminTryApps(page: Page) {
  const tests = page.getByTestId(TRY_APPS_TEST_IDS.testRow);
  const links = page.getByTestId(TRY_APPS_TEST_IDS.linkRow);

  /** Withdraw a listed link and wait until it is gone from the list. */
  async function withdraw(link: Locator): Promise<void> {
    const count = await links.count();
    await openMenu(link.getByTestId(TRY_APPS_TEST_IDS.linkActions));
    await page.getByTestId(TRY_APPS_TEST_IDS.linkWithdraw).filter({ visible: true }).click();
    await expect(links).toHaveCount(count - 1, { timeout: TIMEOUTS.slowPage });
  }

  return {
    /** Open the page and wait until it shows both of its lists. */
    async open(): Promise<void> {
      await openAdminPage(page, 'AdminAppTryApps');
      await expect(page.getByTestId(TRY_APPS_TEST_IDS.links)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(TRY_APPS_TEST_IDS.tests)).toBeVisible();
    },

    /**
     * Add test parties with candidates of each, to a project that holds no test contestant, and wait until the page lists them.
     *
     * The page adds the candidates in every constituency of every election, so how many there are follows from the datasets the project holds.
     *
     * @param options.parties - How many parties.
     * @param options.listSize - How many candidates of each party in one constituency.
     * @returns The names of the test candidates, at least `parties * listSize`.
     */
    async addTestContestants({ parties, listSize }: { parties: number; listSize: number }): Promise<Array<string>> {
      await page.getByTestId(TRY_APPS_TEST_IDS.parties).fill(String(parties));
      await page.getByTestId(TRY_APPS_TEST_IDS.listSize).fill(String(listSize));
      await page.getByTestId(TRY_APPS_TEST_IDS.addMany).click();
      const status = page.getByTestId(TRY_APPS_TEST_IDS.status);
      await expect(status).toContainText(pluralMessageOf(MESSAGES, 'outcome.addedOrganizations', parties), {
        timeout: TIMEOUTS.slowPage
      });
      const candidateCell = page.getByRole('cell', { name: messageOf(MESSAGES, 'list.candidate'), exact: true });
      const candidates = tests.filter({ has: candidateCell });
      await expect(candidates.nth(parties * listSize - 1)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      const count = await candidates.count();
      expect(count % (parties * listSize), 'candidates beyond the same number in every constituency').toBe(0);
      await expect(status).toContainText(pluralMessageOf(MESSAGES, 'outcome.addedCandidates', count));
      await expect(tests).toHaveCount(parties + count);
      const names: Array<string> = [];
      for (const row of await candidates.all()) names.push((await row.getByRole('link').first().innerText()).trim());
      return names;
    },

    /**
     * Make a preview link that works for the days the page proposes, and wait until the page lists it.
     *
     * @param name - Who the link is for.
     * @returns The link's address, which the page shows only now.
     */
    async makeLink(name: string): Promise<string> {
      await page.getByTestId(TRY_APPS_TEST_IDS.linkName).fill(name);
      await page.getByTestId(TRY_APPS_TEST_IDS.linkMake).click();
      const address = page.getByTestId(TRY_APPS_TEST_IDS.linkAddress);
      await expect(address).toHaveValue(/\/preview\/[\w-]+$/, { timeout: TIMEOUTS.slowPage });
      await expect(links.filter({ hasText: name })).toHaveCount(1, { timeout: TIMEOUTS.slowPage });
      return address.inputValue();
    },

    /** Withdraw the preview link of this name and wait until it is gone from the list. */
    async withdrawLink(name: string): Promise<void> {
      await withdraw(links.filter({ hasText: name }));
    },

    /** Withdraw every preview link and remove every test candidate and party the page lists. */
    async removeEverything(): Promise<void> {
      while ((await links.count()) > 0) await withdraw(links.first());
      if ((await tests.count()) === 0) return;
      await pressPageAction(page, TRY_APPS_TEST_IDS.remove);
      await page.getByTestId(TRY_APPS_TEST_IDS.removeConfirm).click();
      await expect(tests).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
    }
  };
}

export type AdminTryAppsFixture = ReturnType<typeof createAdminTryApps>;
