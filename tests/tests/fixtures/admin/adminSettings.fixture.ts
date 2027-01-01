/**
 * @file The page object of the Admin App's settings and texts.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`.
 */

import { expect } from '@playwright/test';
import { openAdminPage } from './adminCollection.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import type { Locator, Page } from '@playwright/test';

/** The test ids of the pages. A setting's id is `setting` followed by its path. */
export const SETTINGS_TEST_IDS = Object.freeze({
  setting: 'admin-setting-',
  servedTypes: 'contestantApp.servedEntityTypes',
  save: 'admin-settings-save',
  effectsConfirm: 'admin-settings-effects-confirm',
  announcer: 'admin-settings-announcer',
  conflict: 'admin-settings-conflict',
  text: 'admin-text-en',
  textSave: 'admin-text-save',
  textAnnouncer: 'admin-text-announcer'
});

/**
 * The page object of the settings and the texts.
 *
 * @param page - The page, signed in as an admin.
 */
export function createAdminSettings(page: Page) {
  const saveButton = page.getByTestId(SETTINGS_TEST_IDS.save);

  async function expectSaved(): Promise<void> {
    await expect(page.getByTestId(SETTINGS_TEST_IDS.announcer)).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
  }

  return {
    /** Open the settings with a group unfolded. */
    async openGroup(group: string): Promise<void> {
      await page.goto(`${buildRoute({ route: 'AdminAppSettings', locale: 'en' })}?group=${group}`, {
        waitUntil: 'domcontentloaded'
      });
      await waitForNavigationFocusReset(page);
      await expect(page.getByTestId(`admin-settings-group-${group}-toggle`)).toHaveAttribute('aria-expanded', 'true', {
        timeout: TIMEOUTS.slowPage
      });
    },

    /** The control of a setting, by the path or the column it is stored in. */
    setting(path: string): Locator {
      return page.getByTestId(`${SETTINGS_TEST_IDS.setting}${path}`);
    },

    /** Save the settings and wait until the page says that it was saved. */
    async save(): Promise<void> {
      await saveButton.click();
      await expectSaved();
    },

    /** Save the settings, agree to what the save leads to, and wait until the page says that it was saved. */
    async saveWithEffects(): Promise<void> {
      await saveButton.click();
      await page.getByTestId(SETTINGS_TEST_IDS.effectsConfirm).click();
      await expectSaved();
    },

    /** Save the settings and wait until the page says that somebody else has changed it. */
    async saveExpectingConflict(): Promise<void> {
      await saveButton.click();
      await expect(page.getByTestId(SETTINGS_TEST_IDS.conflict)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Let candidates be invited in a way, which the project serves already. */
    async allowCandidatesBy(mode: 'email' | 'code'): Promise<void> {
      await this.openGroup('access');
      const candidates = this.setting(`${SETTINGS_TEST_IDS.servedTypes}-candidate`);
      await expect(candidates).toBeChecked();
      await this.setting(`${SETTINGS_TEST_IDS.servedTypes}-candidate-${mode}`).check();
      await this.save();
    },

    /** Open a text of the application by its key, reword it in English and save it. */
    async saveText(id: string, text: string): Promise<void> {
      await openAdminPage(page, 'AdminAppText', { textKey: id });
      await page.getByTestId(SETTINGS_TEST_IDS.text).fill(text);
      await page.getByTestId(SETTINGS_TEST_IDS.textSave).click();
      await expect(page.getByTestId(SETTINGS_TEST_IDS.textAnnouncer)).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
    }
  };
}
