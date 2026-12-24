/**
 * @file The page object of the Admin App's question list, served to specs as the `adminQuestionsList` fixture of `adminQuestions.fixture.ts`.
 */

import { expect } from '@playwright/test';
import { kitDismissButton, kitSaveRow } from './adminKit.fixture';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { TIMEOUTS } from '../../helpers';
import { LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { fillMessage, messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { QuestionListFilter } from '../../utils/adminQuestionsData';

/** The catalogue file of the question pages. */
const MESSAGES = 'adminApp.questions';

/**
 * The page object of the Admin App's question list. Every step waits for what it caused; none asserts the list's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 * @param locale - The locale the list's address is built for, its prefix included. @default 'en'
 */
export function createAdminQuestionsList(page: Page, locale = 'en') {
  const listPath = localePath(locale) + buildRoute({ route: 'AdminAppQuestions', locale });
  const sections = page.getByTestId(LIST_TEST_IDS.category);

  /** The data columns a step reads, by their `columns.*` message key. */
  type DataColumn = 'candidateAnswers' | 'partyAnswers' | 'status';

  /**
   * A row's data cell in a column. Every question table has the same columns, so the column is found among the first table's headers by its text; the row's data cells skip the row header, which the Question column holds.
   */
  async function cell(row: Locator, column: DataColumn): Promise<Locator> {
    const headers = page.getByTestId(LIST_TEST_IDS.table).first().getByRole('columnheader');
    await expect(headers.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    const texts = (await headers.allTextContents()).map((text) => text.trim());
    const index = texts.indexOf(messageOf(MESSAGES, `columns.${column}`));
    const rowHeaderIndex = texts.indexOf(messageOf(MESSAGES, 'columns.question'));
    if (index < 0 || rowHeaderIndex < 0)
      throw new Error(`adminQuestionsList: the table has no ${column} or question column`);
    return row.getByRole('cell').nth(index > rowHeaderIndex ? index - 1 : index);
  }

  return {
    /** Open the list at its address, with an optional search part such as `?status=draft`. What the address then shows is the caller's to assert. */
    async goto(query = ''): Promise<void> {
      await page.goto(`${listPath}${query}`, { waitUntil: 'domcontentloaded' });
    },

    /** Wait until the list shows its total line, which it does whenever it has read the project's questions. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(LIST_TEST_IDS.total)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Every category section, in the order the page shows them. */
    sections(): Locator {
      return sections;
    },

    /** The section of a category. */
    section(categoryId: string): Locator {
      // reason: a section is told apart by its `data-category-id`, a uuid the markup declares beside the shared test id; it reads no translated string.
      // eslint-disable-next-line playwright/no-restricted-locators
      return page.locator(`[data-testid="${LIST_TEST_IDS.category}"][data-category-id="${categoryId}"]`);
    },

    /** The ids of the sections the page shows, in order. */
    async sectionIds(): Promise<Array<string>> {
      await expect(sections.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      return sections.evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('data-category-id') ?? '')
      );
    },

    /** A section's heading. */
    heading(section: Locator): Locator {
      return section.getByRole('heading', { level: 2 });
    },

    /** The row of a section whose row header begins with the question's name. */
    row(section: Locator, name: string): Locator {
      return section
        .getByTestId(LIST_TEST_IDS.row)
        .filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${escapeRegExp(name)}`) }) });
    },

    /** Every row on the page whose row header begins with the question's name. */
    rowsNamed(name: string): Locator {
      return page
        .getByTestId(LIST_TEST_IDS.row)
        .filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${escapeRegExp(name)}`) }) });
    },

    /** Every column header and data cell of the question tables: all their cells but the row headers, which hold the questions' names and external ids. */
    labelCells(): Locator {
      const tables = page.getByTestId(LIST_TEST_IDS.table);
      return tables.getByRole('columnheader').or(tables.getByRole('cell'));
    },

    /** A row's status cell. */
    async statusOf(row: Locator): Promise<Locator> {
      return cell(row, 'status');
    },

    /** A question's readiness line, by the question's id. */
    readinessOf(row: Locator, questionId: string): Locator {
      // reason: the readiness line carries no test id; its id is the question's uuid followed by `-readiness`, which the status cell's publish button names as its reason and which reads no translated string.
      // eslint-disable-next-line playwright/no-restricted-locators
      return row.locator(`[id="${questionId}-readiness"]`);
    },

    /** A row's candidate and party answer cells. */
    async countsOf(row: Locator): Promise<{ candidates: Locator; organizations: Locator }> {
      return { candidates: await cell(row, 'candidateAnswers'), organizations: await cell(row, 'partyAnswers') };
    },

    /** Choose an option of a filter by its value. The filter applies when {@link apply} is pressed. */
    async filter(name: QuestionListFilter, value: string): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.filter[name]).selectOption({ value });
    },

    /** A filter's control. */
    filterControl(name: QuestionListFilter): Locator {
      return page.getByTestId(LIST_TEST_IDS.filter[name]);
    },

    /** Press Apply filters and wait until the address is the list's with exactly these filters. */
    async apply(expected: Partial<Record<QuestionListFilter, string>>): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.filtersApply).click();
      await this.expectQuery(expected);
    },

    /** Follow Clear filters and wait until the address is the list's with no filter. */
    async clear(): Promise<void> {
      await page.getByRole('link', { name: messageOf('adminApp.common', 'filters.clear'), exact: true }).click();
      await this.expectQuery({});
    },

    /** Wait until the address is the list's and carries exactly these filters. */
    async expectQuery(expected: Partial<Record<QuestionListFilter, string>>): Promise<void> {
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === listPath &&
          (['election', 'constituency', 'entityType', 'categoryType', 'status'] as const).every(
            (key) => url.searchParams.get(key) === (expected[key] ?? null)
          ),
        { timeout: TIMEOUTS.slowPage }
      );
    },

    /** The total line. */
    total(): Locator {
      return page.getByTestId(LIST_TEST_IDS.total);
    },

    /** The page banner. */
    banner(): Locator {
      return page.getByTestId(LIST_TEST_IDS.status);
    },

    /** The publish toggle of the question whose row header begins with the name. */
    questionToggle(name: string): Locator {
      return this.rowsNamed(name).getByTestId(LIST_TEST_IDS.rowVisibility);
    },

    /** Press the publish toggle of the question whose row header begins with the name. What it causes is the caller's to assert. */
    async toggleQuestion(name: string): Promise<void> {
      await this.questionToggle(name).click();
    },

    /** The publish toggle of a category. */
    categoryToggle(categoryId: string): Locator {
      return this.section(categoryId).getByTestId(LIST_TEST_IDS.categoryVisibility);
    },

    /** Press a category's publish toggle and wait for the dialog it opens. */
    async toggleCategory(categoryId: string): Promise<Locator> {
      await this.categoryToggle(categoryId).click();
      const dialog = this.dialog();
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** The Delete button of a row. */
    rowDelete(row: Locator): Locator {
      return row.getByTestId(LIST_TEST_IDS.rowDelete);
    },

    /** Press a row's Delete and wait for the dialog it opens. */
    async openDelete(row: Locator): Promise<Locator> {
      await this.rowDelete(row).click();
      const dialog = this.dialog();
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** The Delete category button of a category. */
    categoryDelete(categoryId: string): Locator {
      return this.section(categoryId).getByTestId(LIST_TEST_IDS.categoryDelete);
    },

    /** Press a category's Delete category and wait for the dialog it opens. */
    async openCategoryDelete(categoryId: string): Promise<Locator> {
      await this.categoryDelete(categoryId).click();
      const dialog = this.dialog();
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** The toolbar's Add category link. */
    addCategory(): Locator {
      return page.getByTestId(LIST_TEST_IDS.addCategory);
    },

    /** The Edit category link of a category. */
    categoryEdit(categoryId: string): Locator {
      return this.section(categoryId).getByTestId(LIST_TEST_IDS.categoryEdit);
    },

    /** The open dialog. A closed native dialog is not rendered, so it is never matched. */
    dialog(): Locator {
      return page.getByRole('dialog');
    },

    /** Wait until the locator's element has focus. */
    async expectFocused(locator: Locator): Promise<void> {
      await expect(locator).toBeFocused({ timeout: TIMEOUTS.page });
    },

    /** The toolbar's Reorder questions button. */
    reorderButton(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorder);
    },

    /** Press Reorder questions and wait until reorder mode shows Save order. */
    async enterReorder(): Promise<void> {
      await this.reorderButton().click();
      await expect(this.saveOrderButton()).toBeVisible({ timeout: TIMEOUTS.page });
    },

    /** The Save order button of reorder mode. */
    saveOrderButton(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderSave);
    },

    /** The Discard new order button of reorder mode. */
    discardButton(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderDiscard);
    },

    /** Press Save order. What it causes is the caller's to assert. */
    async saveOrder(): Promise<void> {
      await this.saveOrderButton().click();
    },

    /** The live region that announces each reorder move. */
    announcer(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderAnnouncer);
    },

    /** The alert banner of a refused write. */
    refused(): Locator {
      return page.getByTestId(LIST_TEST_IDS.refused);
    },

    /** The Dismiss message button of the refusal banner. */
    dismissRefused(): Locator {
      return kitDismissButton(page, LIST_TEST_IDS.refused);
    },

    /** Reorder mode's save row: Discard new order, Save order and the messages above them. */
    reorderSaveRow(): Locator {
      return kitSaveRow(page);
    },

    /** The Reload questions button a stale reorder save offers. */
    reloadQuestionsButton(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderReload);
    },

    /** The Move up or Move down button of a category or a question in reorder mode, by the item's displayed name. */
    moveButton(kind: 'category' | 'question', name: string, direction: 'up' | 'down'): Locator {
      const key = `reorder.move${kind === 'category' ? 'Category' : 'Question'}${direction === 'up' ? 'Up' : 'Down'}`;
      return page.getByRole('button', {
        name: fillMessage(messageOf(MESSAGES, key), kind === 'category' ? { category: name } : { question: name }),
        exact: true
      });
    },

    /** The ids of the questions a section's rows show, in the order shown. */
    async rowQuestionIds(section: Locator): Promise<Array<string>> {
      await expect(section.getByTestId(LIST_TEST_IDS.row).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      return section
        .getByTestId(LIST_TEST_IDS.row)
        .evaluateAll((rows) =>
          rows.map((row) => row.querySelector('th[scope="row"] [id$="-name"]')?.id.replace(/-name$/, '') ?? '')
        );
    },

    /**
     * Drag the question whose row header begins with `name` by its handle: press on the handle, move past the drag threshold in steps, then release over the upper quarter of the row of the question named `to`, which drops it in that row's place, or over the centre of a `to` locator.
     */
    async dragQuestion(name: string, to: string | Locator): Promise<void> {
      const target = typeof to === 'string' ? this.rowsNamed(to) : to;
      await dragTo(this.rowsNamed(name).getByTestId(LIST_TEST_IDS.dragHandle), target, typeof to === 'string');
    },

    /** Drag a category by its header's handle and release it over the upper quarter of another category's section, which drops it in that section's place. */
    async dragCategory(categoryId: string, toCategoryId: string): Promise<void> {
      await dragTo(
        this.section(categoryId).getByTestId(LIST_TEST_IDS.dragHandle).first(),
        this.section(toCategoryId),
        true
      );
    }
  };

  /** Press on `handle`, move past the drag threshold in steps, bring `target` into view and release over its upper quarter, or its centre. */
  async function dragTo(handle: Locator, target: Locator, upperQuarter: boolean): Promise<void> {
    await handle.scrollIntoViewIfNeeded();
    const from = await handle.boundingBox();
    if (!from) throw new Error('adminQuestionsList: the drag handle has no box');
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 4, y + 4, { steps: 2 });
    await page.mouse.move(x + 12, y + 12, { steps: 4 });
    await target.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const box = await target.boundingBox();
    if (!box) throw new Error('adminQuestionsList: the drop target has no box');
    const toX = box.x + box.width / 2;
    const toY = upperQuarter ? box.y + Math.min(box.height / 4, 12) : box.y + box.height / 2;
    await page.mouse.move(toX, toY, { steps: 12 });
    await page.mouse.up();
  }
}

export type AdminQuestionsListFixture = ReturnType<typeof createAdminQuestionsList>;
