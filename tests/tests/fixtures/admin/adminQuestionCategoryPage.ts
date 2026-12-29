/**
 * @file The page object of the Admin App's category create and edit pages, served to specs as the `adminQuestionCategoryPage` fixture of `adminQuestions.fixture.ts`.
 */

import { expect } from '@playwright/test';
import { fillLocalizedField, kitSaveRow } from './adminKit.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { CATEGORY_PAGE_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { CategoryPageField, CategoryScopeGroup } from '../../utils/adminQuestionsData';

/** The catalogue file of the question pages. */
const MESSAGES = 'adminApp.questions';

/** The legend of each scope group of the category page, by its `fields.*` message key. */
const SCOPE_LEGEND_KEYS: Readonly<Record<CategoryScopeGroup, string>> = {
  elections: 'fields.elections',
  constituencies: 'fields.constituencies',
  entityTypes: 'fields.entityTypes'
};

/** The test-id prefix of each localized field of the category page. */
const FIELD_PREFIXES: Readonly<Record<CategoryPageField, string>> = {
  name: CATEGORY_PAGE_TEST_IDS.namePrefix,
  shortName: CATEGORY_PAGE_TEST_IDS.shortNamePrefix,
  info: CATEGORY_PAGE_TEST_IDS.infoPrefix
};

/**
 * The page object of the Admin App's category create and edit pages. Every step waits for what it caused; none asserts the page's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 * @param locale - The locale the pages' addresses are built for, their prefix included. @default 'en'
 */
export function createAdminQuestionCategoryPage(page: Page, locale = 'en') {
  const save = page.getByTestId(CATEGORY_PAGE_TEST_IDS.save);

  return {
    /** The address of the new-category page. */
    newPath(): string {
      return localePath(locale) + buildRoute({ route: 'AdminAppQuestionCategoryNew', locale });
    },

    /** The address of a category's page. */
    editPath(id: string): string {
      return localePath(locale) + buildRoute({ route: 'AdminAppQuestionCategory', locale, params: { categoryId: id } });
    },

    /** Open the new-category page and wait until it has hydrated: text typed earlier is read as the form's starting point, so Save category would stay out of sight. */
    async gotoNew(): Promise<void> {
      await page.goto(this.newPath(), { waitUntil: 'domcontentloaded' });
      await this.expectLoaded();
      await waitForNavigationFocusReset(page);
    },

    /** Open a category's page and wait until it has hydrated, as `gotoNew` does. */
    async gotoEdit(id: string): Promise<void> {
      await page.goto(this.editPath(id), { waitUntil: 'domcontentloaded' });
      await this.expectLoaded();
      await waitForNavigationFocusReset(page);
    },

    /** Wait until the page shows its form. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(CATEGORY_PAGE_TEST_IDS.form)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** The input of a localized field in one locale. */
    input(field: CategoryPageField, code: string): Locator {
      return page.getByTestId(`${FIELD_PREFIXES[field]}-${code}`);
    },

    /** Write texts into a localized field's inputs, by locale code, showing its translations first when one of them is not shown; the other locales' inputs are left as they are. */
    async fillLocalized(field: CategoryPageField, values: Readonly<Record<string, string>>): Promise<void> {
      await fillLocalizedField(page, FIELD_PREFIXES[field], values);
    },

    /** The radio of a category type. */
    typeRadio(type: 'opinion' | 'info'): Locator {
      return page
        .getByTestId(CATEGORY_PAGE_TEST_IDS.type)
        .getByRole('radio', { name: messageOf(MESSAGES, `categoryTypes.${type}`), exact: true });
    },

    /** Choose a category type. */
    async chooseType(type: 'opinion' | 'info'): Promise<void> {
      await this.typeRadio(type).check();
    },

    /** The checkbox of a scope group's option, by its label. */
    scopeOption(group: CategoryScopeGroup, label: string): Locator {
      return page
        .getByRole('group', { name: messageOf(MESSAGES, SCOPE_LEGEND_KEYS[group]), exact: true })
        .getByRole('checkbox', { name: label, exact: true });
    },

    /** Check a scope group's option, by its label. */
    async checkScope(group: CategoryScopeGroup, label: string): Promise<void> {
      await this.scopeOption(group, label).check();
    },

    /** The Save button, whose label changes after a conflict. */
    saveButton(): Locator {
      return save;
    },

    /** Press Save. What it causes is the caller's to assert. */
    async save(): Promise<void> {
      await save.click();
    },

    /** The error summary a refused save shows. */
    errorSummary(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.errors);
    },

    /** The banner a save over a newer version shows. */
    conflictBanner(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.conflict);
    },

    /** The page's outcome message, shown above Save category. */
    banner(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.status);
    },

    /** The Cancel link of the save row, left of Save category. */
    cancelButton(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.cancel);
    },

    /** The save row: Cancel, Save category and the messages above them. */
    saveRow(): Locator {
      return kitSaveRow(page);
    },

    /** The live region outside the form that announces the page's outcome. */
    announcer(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.announcer);
    },

    /** The Reload category button of the conflict banner. */
    reloadButton(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.reload);
    },

    /** Press Reload category. */
    async reload(): Promise<void> {
      await this.reloadButton().click();
    },

    /** The read-only external id field of a category's page. */
    externalId(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.externalId);
    },

    /** The Back to questions link. */
    back(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.back);
    },

    /** The page's title. */
    title(): Locator {
      return page.getByRole('heading', { level: 1 });
    },

    /** The open dialog. A closed native dialog is not rendered, so it is never matched. */
    dialog(): Locator {
      return page.getByRole('dialog');
    }
  };
}

export type AdminQuestionCategoryPageFixture = ReturnType<typeof createAdminQuestionCategoryPage>;
