/**
 * @file The page object of the Admin App's question list, served to specs as the `adminQuestionsList` fixture of `adminQuestions.fixture.ts`.
 */

import { expect } from '@playwright/test';
import { openFilters, openMenu, pickOption } from './adminKit.fixture';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { GROUP_ENTRY_PREFIX, LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';
import type { QuestionListFilter } from '../../utils/adminQuestionsData';

/** The catalogue file of the question pages. */
const MESSAGES = 'adminApp.questions';

/** The test id prefix of the list. */
const PREFIX = 'admin-questions';

/**
 * The page object of the Admin App's question list. Every step waits for what it caused; none asserts the list's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 * @param locale - The locale the list's address is built for, its prefix included. @default 'en'
 */
export function createAdminQuestionsList(page: Page, locale = 'en') {
  const listPath = localePath(locale) + buildRoute({ route: 'AdminAppQuestions', locale });
  const sections = page.getByTestId(LIST_TEST_IDS.group);

  /** The data columns a step reads, by their `columns.*` message key. */
  type DataColumn = 'candidateAnswers' | 'partyAnswers' | 'status';

  /**
   * A row's data cell in a column. The column is found among the table's headers by the start of its text, which a filter adds to; the row's data cells skip the row header, which the Question column holds.
   */
  async function cell(row: Locator, column: DataColumn): Promise<Locator> {
    const headers = page.getByTestId(LIST_TEST_IDS.table).getByRole('columnheader');
    await expect(headers.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    const texts = (await headers.allTextContents()).map((text) => text.trim());
    const indexOf = (key: string) => texts.findIndex((text) => text.startsWith(messageOf(MESSAGES, `columns.${key}`)));
    const index = indexOf(column);
    const rowHeaderIndex = indexOf('question');
    if (index < 0 || rowHeaderIndex < 0)
      throw new Error(`adminQuestionsList: the table has no ${column} or question column`);
    return row.getByRole('cell').nth(index > rowHeaderIndex ? index - 1 : index);
  }

  /** The row or the category heading of a `data-entry`. */
  function entry(key: string): Locator {
    // reason: an entry is told apart by its `data-entry`, a uuid the markup declares beside the shared test id; it reads no translated string.
    // eslint-disable-next-line playwright/no-restricted-locators
    return page.getByTestId(LIST_TEST_IDS.table).locator(`tr[data-entry="${key}"]`);
  }

  /** The open dialog. A closed native dialog is not rendered, so it is never matched. */
  function dialog(): Locator {
    return page.getByRole('dialog');
  }

  /** Open a menu, choose an item and wait for the dialog it opens. */
  async function chooseForDialog(trigger: Locator, item: string): Promise<Locator> {
    await openMenu(trigger);
    await page.getByTestId(item).click();
    await expect(dialog()).toBeVisible({ timeout: TIMEOUTS.page });
    return dialog();
  }

  return {
    /** Open the list at its address, with an optional search part such as `?status=draft`, and wait until the page has hydrated. What the address then shows is the caller's to assert. */
    async goto(query = ''): Promise<void> {
      await page.goto(`${listPath}${query}`, { waitUntil: 'domcontentloaded' });
      await waitForNavigationFocusReset(page);
    },

    /** Wait until the list shows its total line, which it does whenever it has read the project's questions. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(LIST_TEST_IDS.total)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Every category's heading, in the order the table shows them. */
    sections(): Locator {
      return sections;
    },

    /** The heading of a category. */
    section(categoryId: string): Locator {
      return entry(`${GROUP_ENTRY_PREFIX}${categoryId}`);
    },

    /** The ids of the categories the table shows, in order. */
    async sectionIds(): Promise<Array<string>> {
      await expect(sections.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      const keys = await sections.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-entry') ?? ''));
      return keys.map((key) => key.slice(GROUP_ENTRY_PREFIX.length));
    },

    /** The button in a category's heading that folds its questions, named by the category. */
    heading(categoryId: string): Locator {
      return this.section(categoryId).getByRole('button', { expanded: true });
    },

    /** The row of a question. */
    row(questionId: string): Locator {
      return entry(questionId);
    },

    /** Every row whose row header begins with the question's name. */
    rowsNamed(name: string): Locator {
      return page
        .getByTestId(LIST_TEST_IDS.row)
        .filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${escapeRegExp(name)}`) }) });
    },

    /** Every column header and data cell of the table: all its cells but the row headers, which hold the questions' names and external ids. */
    labelCells(): Locator {
      const table = page.getByTestId(LIST_TEST_IDS.table);
      return table.getByRole('columnheader').or(table.getByRole('cell'));
    },

    /** A row's status cell. */
    async statusOf(row: Locator): Promise<Locator> {
      return cell(row, 'status');
    },

    /** What a draft question lacks before it can be published, in its row. */
    lackOf(row: Locator): Locator {
      return row.getByTestId(LIST_TEST_IDS.rowLack);
    },

    /** A row's candidate and party answer cells. */
    async countsOf(row: Locator): Promise<{ candidates: Locator; organizations: Locator }> {
      return { candidates: await cell(row, 'candidateAnswers'), organizations: await cell(row, 'partyAnswers') };
    },

    /** Open Filters and choose options of a filter by their labels. The filter applies when {@link apply} is pressed. */
    async filter(name: QuestionListFilter, ...labels: ReadonlyArray<string>): Promise<void> {
      await openFilters(page, PREFIX);
      for (const label of labels) await pickOption(page, page.getByTestId(LIST_TEST_IDS.filter[name]), label);
    },

    /** Press Apply filters and wait until the address is the list's with exactly these filters. */
    async apply(expected: Partial<Record<QuestionListFilter, string>>): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.filtersApply).click();
      await this.expectQuery(expected);
    },

    /** The filters that are set, each a link that takes it away. */
    activeFilters(): Locator {
      return page.getByTestId(LIST_TEST_IDS.filtersActive).getByRole('link');
    },

    /** Follow Clear filters and wait until the address is the list's with no filter. */
    async clear(): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.filtersClear).click();
      await this.expectQuery({});
    },

    /** Open the menu of a column from its header, named by its text. */
    async openColumn(header: string): Promise<Locator> {
      const button = page
        .getByTestId(LIST_TEST_IDS.table)
        .getByRole('columnheader')
        .getByRole('button', {
          name: new RegExp(`^${escapeRegExp(header)}`)
        });
      await openMenu(button);
      const menu = dialog();
      await expect(menu).toBeVisible();
      return menu;
    },

    /** Open the choice of columns in the header row. */
    async openColumnPicker(): Promise<void> {
      await openMenu(page.getByTestId(LIST_TEST_IDS.columns));
      await expect(this.columnChoice('status')).toBeVisible();
    },

    /** The checkbox of a column in the choice of columns, by the column's id. */
    columnChoice(id: string): Locator {
      return page.getByTestId(`${LIST_TEST_IDS.columns}-${id}`);
    },

    /** Wait until the address is the list's and carries exactly these filters. */
    async expectQuery(expected: Partial<Record<QuestionListFilter, string>>): Promise<void> {
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === listPath &&
          (Object.keys(LIST_TEST_IDS.filter) as Array<QuestionListFilter>).every(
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

    /** The menu button of a question's row or a category's heading. */
    menuOf(entry: Locator): Locator {
      return entry.getByTestId(LIST_TEST_IDS.rowActions).or(entry.getByTestId(LIST_TEST_IDS.groupActions));
    },

    /** Open the menu of a question's row or a category's heading and give one of its items. */
    async openItem(entry: Locator, testId: string): Promise<Locator> {
      await openMenu(this.menuOf(entry));
      const item = page.getByTestId(testId);
      await expect(item).toBeVisible();
      return item;
    },

    /** Close the open menu with Escape. */
    async closeMenu(): Promise<void> {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
    },

    /** Choose an item in the menu of a question's row or a category's heading. What it causes is the caller's to assert. */
    async choose(entry: Locator, testId: string): Promise<void> {
      await (await this.openItem(entry, testId)).click();
    },

    /** Choose Publish or Unpublish in the menu of the question whose row header begins with the name. What it causes is the caller's to assert. */
    async toggleQuestion(name: string): Promise<void> {
      await this.choose(this.rowsNamed(name), LIST_TEST_IDS.rowVisibility);
    },

    /** Choose Publish category or Unpublish category in a category's menu and wait for the dialog it opens. */
    async toggleCategory(categoryId: string): Promise<Locator> {
      return chooseForDialog(this.menuOf(this.section(categoryId)), LIST_TEST_IDS.categoryVisibility);
    },

    /** Choose Delete in a row's menu and wait for the dialog it opens. */
    async openDelete(row: Locator): Promise<Locator> {
      return chooseForDialog(this.menuOf(row), LIST_TEST_IDS.rowDelete);
    },

    /** Choose Delete category in a category's menu and wait for the dialog it opens. */
    async openCategoryDelete(categoryId: string): Promise<Locator> {
      return chooseForDialog(this.menuOf(this.section(categoryId)), LIST_TEST_IDS.categoryDelete);
    },

    /** Choose Move to a category in a row's menu and wait for the dialog it opens. */
    async openMove(row: Locator): Promise<Locator> {
      return chooseForDialog(this.menuOf(row), LIST_TEST_IDS.rowMove);
    },

    /** Select the rows of the questions whose row headers begin with these names. */
    async select(...names: ReadonlyArray<string>): Promise<void> {
      for (const name of names) await this.rowsNamed(name).getByRole('checkbox').check();
    },

    /** The page's Add category link. */
    addCategory(): Locator {
      return page.getByTestId(LIST_TEST_IDS.addCategory);
    },

    /** The open dialog. A closed native dialog is not rendered, so it is never matched. */
    dialog,

    /** Wait until the locator's element has focus. */
    async expectFocused(locator: Locator): Promise<void> {
      await expect(locator).toBeFocused({ timeout: TIMEOUTS.page });
    },

    /** The live region that announces each reorder move. */
    announcer(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderAnnouncer);
    },

    /** The alert banner of a refused write. */
    refused(): Locator {
      return page.getByTestId(LIST_TEST_IDS.refused);
    },

    /** The Reload questions button a refused stale move offers. */
    reloadQuestionsButton(): Locator {
      return page.getByTestId(LIST_TEST_IDS.reorderReload);
    },

    /** The ids of the questions shown below a category's heading, in order. */
    async rowQuestionIds(categoryId: string): Promise<Array<string>> {
      const entries = page.getByTestId(LIST_TEST_IDS.group).or(page.getByTestId(LIST_TEST_IDS.row));
      await expect(this.section(categoryId)).toBeVisible({ timeout: TIMEOUTS.slowPage });
      const keys = await entries.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-entry') ?? ''));
      const below = keys.slice(keys.indexOf(`${GROUP_ENTRY_PREFIX}${categoryId}`) + 1);
      const next = below.findIndex((key) => key.startsWith(GROUP_ENTRY_PREFIX));
      return next < 0 ? below : below.slice(0, next);
    },

    /** Drag a question or a category by its handle and release it over the upper quarter of another entry, which puts it before that entry. */
    async dragBefore(entry: Locator, target: Locator): Promise<void> {
      await dragTo(entry.getByTestId(LIST_TEST_IDS.dragHandle), target);
    }
  };

  /** Press on `handle`, move past the drag threshold in steps, bring `target` into view and release over its upper quarter. */
  async function dragTo(handle: Locator, target: Locator): Promise<void> {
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
    const toY = box.y + Math.min(box.height / 4, 12);
    await page.mouse.move(toX, toY, { steps: 12 });
    await page.mouse.up();
  }
}

export type AdminQuestionsListFixture = ReturnType<typeof createAdminQuestionsList>;
