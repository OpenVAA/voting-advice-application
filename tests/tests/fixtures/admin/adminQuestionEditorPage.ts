/**
 * @file The page object of the Admin App's question editor, served to specs as the `adminQuestionEditor` fixture of `adminQuestions.fixture.ts`.
 */

import { expect } from '@playwright/test';
import { fillLocalizedField, kitSaveRow } from './adminKit.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { EDITOR_DEFAULT_LOCALE, EDITOR_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { EditorField, EditorPart } from '../../utils/adminQuestionsData';

/** The catalogue file of the question pages. */
const MESSAGES = 'adminApp.questions';

/** The test-id prefix of each localized field of the question editor. */
const EDITOR_FIELD_PREFIXES: Readonly<Record<EditorField, string>> = {
  name: EDITOR_TEST_IDS.namePrefix,
  shortName: EDITOR_TEST_IDS.shortNamePrefix,
  info: EDITOR_TEST_IDS.infoPrefix
};

/**
 * The page object of the Admin App's question editor, on the new-question page or a stored question's page. Every step waits for what it caused; none asserts the page's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 * @param locale - The locale the page's address is built for, its prefix included. @default 'en'
 */
export function createAdminQuestionEditorPage(page: Page, locale = 'en') {
  const save = page.getByTestId(EDITOR_TEST_IDS.save);
  const choices = page.getByTestId(EDITOR_TEST_IDS.choice);

  return {
    /** The address of a question's page. */
    path(id: string): string {
      return localePath(locale) + buildRoute({ route: 'AdminAppQuestion', locale, params: { questionId: id } });
    },

    /** The address of the new-question page, with the category to preselect when one is given. */
    newPath(categoryId?: string): string {
      const path = localePath(locale) + buildRoute({ route: 'AdminAppQuestionNew', locale });
      return categoryId === undefined ? path : `${path}?category=${encodeURIComponent(categoryId)}`;
    },

    /** Open the new-question page, with a category to preselect when one is given, and wait until it has hydrated: the server-rendered form is shown earlier, but a type chosen before hydration seeds no choices and shows no settings. */
    async gotoNew(categoryId?: string): Promise<void> {
      await page.goto(this.newPath(categoryId), { waitUntil: 'domcontentloaded' });
      await this.expectLoaded();
      await waitForNavigationFocusReset(page);
    },

    /** Open a question's page and wait until it has hydrated: text typed earlier is read as the form's starting point, so Save question would stay out of sight. */
    async goto(id: string): Promise<void> {
      await page.goto(this.path(id), { waitUntil: 'domcontentloaded' });
      await this.expectLoaded();
      await waitForNavigationFocusReset(page);
    },

    /** Wait until the page shows its form. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(EDITOR_TEST_IDS.form)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Show a part of the form, by its tab, when another is shown. */
    async showPart(part: EditorPart): Promise<void> {
      const panel = page.getByTestId(`${EDITOR_TEST_IDS.panelPrefix}-${part}`);
      if (await panel.isHidden())
        await page.getByRole('tab', { name: messageOf(MESSAGES, `editor.sections.${part}`) }).click();
      await expect(panel).toBeVisible();
    },

    /** The page's title. */
    title(): Locator {
      return page.getByRole('heading', { level: 1 });
    },

    /** The input of a localized field in one locale. */
    field(field: EditorField, code: string): Locator {
      return page.getByTestId(`${EDITOR_FIELD_PREFIXES[field]}-${code}`);
    },

    /** Write texts into a localized field's inputs, by locale code, showing its translations first when one of them is not shown; the other locales' inputs are left as they are. */
    async fill(field: EditorField, values: Readonly<Record<string, string>>): Promise<void> {
      await this.showPart('text');
      await fillLocalizedField(page, EDITOR_FIELD_PREFIXES[field], values);
    },

    /** Show the inputs of every locale of a localized field, when they are not shown already. */
    async showTranslations(field: EditorField): Promise<void> {
      await this.showPart('text');
      const button = page.getByTestId(`${EDITOR_FIELD_PREFIXES[field]}-translations`);
      if ((await button.count()) && (await button.getAttribute('aria-expanded')) === 'false') await button.click();
    },

    /** The answer type select. */
    typeSelect(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.type);
    },

    /** Choose an answer type by its stored value. */
    async selectType(type: string): Promise<void> {
      await this.showPart('answers');
      await this.typeSelect().selectOption({ value: type });
    },

    /** The category select. */
    categorySelect(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.category);
    },

    /** Choose a category by its id. */
    async selectCategory(categoryId: string): Promise<void> {
      await this.showPart('scope');
      await this.categorySelect().selectOption({ value: categoryId });
    },

    /** Every choice's row, in the order shown. */
    choices(): Locator {
      return choices;
    },

    /** The ids of the choices, in the order shown. */
    async choiceIds(): Promise<Array<string>> {
      await this.showPart('answers');
      await expect(choices.first()).toBeVisible({ timeout: TIMEOUTS.page });
      return choices.evaluateAll((cards) => cards.map((card) => card.getAttribute('data-choice-id') ?? ''));
    },

    /** Choose Move up or Move down in the menu of the choice at a position (from 0), and wait until another choice holds that position. */
    async moveChoice(index: number, direction: 'up' | 'down'): Promise<void> {
      await this.showPart('answers');
      const row = choices.nth(index);
      const id = await row.getAttribute('data-choice-id');
      await row.getByTestId(EDITOR_TEST_IDS.choiceActions).click();
      await page.getByTestId(direction === 'up' ? EDITOR_TEST_IDS.choiceUp : EDITOR_TEST_IDS.choiceDown).click();
      await expect(choices.nth(index)).not.toHaveAttribute('data-choice-id', id ?? '', { timeout: TIMEOUTS.page });
    },

    /** Let the choices be edited on a question that shares its scale with others: press Edit choices and choose whether the change goes to this question alone or to every question with the scale. */
    async unlockChoices(scope: 'this' | 'all'): Promise<void> {
      await this.showPart('answers');
      await page.getByTestId(EDITOR_TEST_IDS.choiceUnlock).click();
      await page.getByTestId(scope === 'this' ? EDITOR_TEST_IDS.sharedThis : EDITOR_TEST_IDS.sharedAll).click();
      await expect(page.getByTestId(EDITOR_TEST_IDS.choiceUnlock)).toHaveCount(0);
    },

    /** The Save button, whose label changes after a conflict. */
    saveButton(): Locator {
      return save;
    },

    /** The Cancel button left of Save question. */
    cancelButton(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.cancel);
    },

    /** The save row at the end of the form: Cancel, Save question and the messages above them. */
    saveRow(): Locator {
      return kitSaveRow(page);
    },

    /** Press Save question. What it causes is the caller's to assert. */
    async save(): Promise<void> {
      await save.click();
    },

    /** Wait until the Save button reads Save question again, then press it. What it causes is the caller's to assert. */
    async saveAgain(): Promise<void> {
      await expect(save).toHaveAccessibleName(messageOf(MESSAGES, 'editor.saveAgain'), { timeout: TIMEOUTS.page });
      await save.click();
    },

    /** The Reload question button of the conflict banner. */
    reloadButton(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.reload);
    },

    /** Press Reload question. */
    async reload(): Promise<void> {
      await this.reloadButton().click();
    },

    /** The banner a save over a newer version shows. */
    conflictBanner(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.conflict);
    },

    /** The outcome banner above Save question. */
    banner(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.status);
    },

    /** The edit page's screen-reader live region that announces each outcome. */
    announcer(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.announcer);
    },

    /** The error summary a refused save shows. */
    errorSummary(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.errors);
    },

    /** The line under a localized field that names the languages it is missing in. */
    async missingLine(field: EditorField): Promise<Locator> {
      const code = EDITOR_DEFAULT_LOCALE;
      const inputId = await this.field(field, code).getAttribute('id');
      if (!inputId?.endsWith(`-${code}`)) throw new Error(`adminQuestionEditor: the ${field} input has no id`);
      // reason: the missing line carries the test id every such line shares; its id is the field's id followed by `-missing`, which reads no translated string.
      // eslint-disable-next-line playwright/no-restricted-locators
      return page.locator(`[id="${inputId.slice(0, -code.length - 1)}-missing"]`);
    },

    /** The Before-publishing line. */
    readinessLine(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.readiness);
    },

    /** The Back to questions link. */
    back(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.back);
    },

    /** The label input of the choice at a position (from 0) in one locale. */
    choiceLabel(index: number, code: string): Locator {
      return choices.nth(index).getByTestId(`${EDITOR_TEST_IDS.choiceLabelPrefix}-${code}`);
    },

    /** The input of a type setting, by its `custom_data` key. */
    setting(key: string): Locator {
      return page.getByTestId(`${EDITOR_TEST_IDS.settingPrefix}-${key}`);
    },

    /** Write a type setting: a box is checked or cleared, a number is typed. */
    async setSetting(key: string, value: number | boolean): Promise<void> {
      await this.showPart('answers');
      const input = this.setting(key);
      if (typeof value === 'boolean') await input.setChecked(value);
      else await input.fill(String(value));
    },

    /** Write the label of the choice at a position (from 0) in one locale. */
    async fillChoice(index: number, code: string, label: string): Promise<void> {
      await this.showPart('answers');
      await this.choiceLabel(index, code).fill(label);
    },

    /** Press Add choice and wait until one more choice is shown. */
    async addChoice(): Promise<void> {
      await this.showPart('answers');
      const before = await choices.count();
      await page.getByTestId(EDITOR_TEST_IDS.choiceAdd).click();
      await expect(choices).toHaveCount(before + 1, { timeout: TIMEOUTS.page });
    },

    /** The banner a refused save shows. */
    refusedBanner(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.refused);
    },

    /** The dialog a save that changes what stored answers mean opens, found by its title. */
    confirmDialog(): Locator {
      return page.getByRole('dialog').filter({ hasText: messageOf(MESSAGES, 'editor.confirm.title') });
    },

    /** The dialog a navigation away with unsaved changes opens, found by its title. */
    leaveDialog(): Locator {
      return page.getByRole('dialog').filter({ hasText: messageOf('adminApp.components', 'editorForm.leave.title') });
    },

    /** Press Cancel in a dialog and wait until it has closed. */
    async cancelDialog(dialog: Locator): Promise<void> {
      await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
      await expect(dialog).toHaveCount(0);
    }
  };
}

export type AdminQuestionEditorPageFixture = ReturnType<typeof createAdminQuestionEditorPage>;
