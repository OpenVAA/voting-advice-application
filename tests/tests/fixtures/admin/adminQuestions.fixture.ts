/**
 * @file Composition root for the Admin App's question-management spec.
 *
 * Consumed by `specs/admin/admin-questions.spec.ts`.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the worker-scoped `adminQuestions` steps, which act through the service role in the suite's project:
 *       - `createAdmin()` — make the spec's project admin under its own address prefix and answer it as a {@link Persona}.
 *       - `removeAdmins()` — remove every user whose address begins with the spec's prefix, with their grants.
 *       - `adminsLeft()` — how many users under the spec's prefix exist.
 *       - `removeOwnedRows()` — delete every owned question and category: by the owned external-id prefix, questions first, then every category whose English name carries the UI name marker, its questions first.
 *       - `leftovers()` — how many owned rows of either kind exist.
 *       - `seedOwnedRows()` — write the owned categories and questions, every category a draft, and answer their ids by key as {@link OwnedIds}.
 *       - `recordBaseSortOrders()` — keep the `sort_order` of every category and question that is not owned.
 *       - `restoreBaseSortOrders()` — write each recorded `sort_order` back where it changed, then read every recorded row again and assert each holds its recorded value.
 *       - `scopeRows()` — the ids of the project's elections and constituencies, each in stored order.
 *       - `categoryOrder()` — the ids of the project's categories in stored order.
 *       - `projectCounts()` — how many categories and questions the project holds, and how many questions are in categories of each type.
 *       - `baseAnsweredQuestion()` — the first base question by external id that a candidate has answered, with its candidate and party answer counts.
 *       - `answerCounts(questionId)` — how many candidates and parties of the project have answered a question.
 *       - `storedDraft(id)` — the stored `draft` flag of a question or category of the project.
 *       - `questionExists(id)`, `categoryExists(id)` — whether the project holds a question or a category of this id.
 *   - `adminQuestionsList` — the test-scoped page object of the question list, {@link createAdminQuestionsList}.
 *   - `selectedMessageOf(file, key, values, locale)` — a catalogue message that varies with one or more of its inputs, filled for them.
 *   - `signInToAdminApp(page, persona)` — re-exported from the contestant-management fixture.
 *   - `expect` — re-exported from @playwright/test.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { expect, test as base } from '@playwright/test';
import { signInToAdminApp } from './adminContestants.fixture';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { TIMEOUTS } from '../../helpers';
import {
  ADMIN_QUESTIONS_ADDRESS_PREFIX,
  LIST_TEST_IDS,
  OWNED,
  OWNED_PREFIX,
  ownedExternalId,
  UI_NAME_MARKER
} from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress, freshPassword } from '../../utils/invitationConstants';
import { fillMessage, messageOf, messagesOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Locator, Page } from '@playwright/test';
import type { QuestionListFilter } from '../../utils/adminQuestionsData';
import type { Persona } from './adminContestants.fixture';

export { signInToAdminApp };
export type { Persona };

/** The ids of the owned rows, by their keys in `OWNED`. */
export interface OwnedIds {
  readonly categories: Readonly<Record<string, string>>;
  readonly questions: Readonly<Record<string, string>>;
}

/** How many candidates and parties of the project have answered a question. */
export interface AnswerCounts {
  readonly candidates: number;
  readonly organizations: number;
}

/** A base question with answers, and its answer counts. */
export interface AnsweredQuestion extends AnswerCounts {
  readonly id: string;
  readonly categoryId: string;
  readonly externalId: string;
  /** The question's English name, as the list shows it in English. */
  readonly name: string;
}

/** What the project holds. */
export interface ProjectCounts {
  readonly categories: number;
  readonly questions: number;
  /** The questions in categories of each type. */
  readonly questionsByCategoryType: Readonly<Record<'opinion' | 'info', number>>;
}

/** The two tables whose display order the spec protects. */
type OrderedTable = 'question_categories' | 'questions';

/** A recorded display position. */
interface RecordedOrder {
  readonly table: OrderedTable;
  readonly id: string;
  readonly sort_order: number;
}

export const test = base.extend<
  { adminQuestionsList: AdminQuestionsListFixture },
  { adminQuestions: AdminQuestionsFixture }
>({
  adminQuestions: [
    async ({}, use) => {
      await use(createAdminQuestions());
    },
    { scope: 'worker' }
  ],
  adminQuestionsList: async ({ page }, use) => {
    await use(createAdminQuestionsList(page));
  }
});

export { expect };

/** The name the spec's service-role steps throw under. */
const STEP = 'adminQuestions';

/** The service-role client of the spec, with the reads and writes on the question tables the shared client has no step for. */
class AdminQuestionsClient extends SupabaseAdminClient {
  /** The id of the project every read and write is scoped to. */
  get project(): string {
    return this.projectId;
  }

  /**
   * Rows of a table in the suite's project, every page read.
   *
   * @throws Error if a read fails.
   */
  async rows<TRow extends Record<string, unknown>>(table: string, columns: string): Promise<Array<TRow>> {
    const pageSize = 1000;
    const all: Array<TRow> = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await this.client
        .from(table)
        .select(columns)
        .eq('project_id', this.projectId)
        .order('id')
        .range(from, from + pageSize - 1);
      if (error) throw new Error(`${STEP}: reading ${table} failed: ${error.message}`);
      all.push(...(data as unknown as Array<TRow>));
      if (data.length < pageSize) return all;
    }
  }

  /**
   * The ids of the categories whose English name carries the UI name marker.
   *
   * @throws Error if the read fails.
   */
  async markedCategoryIds(): Promise<Array<string>> {
    const { data, error } = await this.client
      .from('question_categories')
      .select('id')
      .eq('project_id', this.projectId)
      .like('name->>en', `%${UI_NAME_MARKER}%`);
    if (error) throw new Error(`${STEP}: reading the marked categories failed: ${error.message}`);
    return data.map((row) => row.id);
  }

  /**
   * Delete the questions of these categories, then the categories.
   *
   * @throws Error if a delete fails.
   */
  async deleteCategoriesWithQuestions(categoryIds: Array<string>): Promise<void> {
    if (categoryIds.length === 0) return;
    const questions = await this.client
      .from('questions')
      .delete()
      .eq('project_id', this.projectId)
      .in('category_id', categoryIds);
    if (questions.error)
      throw new Error(`${STEP}: deleting the marked categories' questions failed: ${questions.error.message}`);
    const categories = await this.client
      .from('question_categories')
      .delete()
      .eq('project_id', this.projectId)
      .in('id', categoryIds);
    if (categories.error)
      throw new Error(`${STEP}: deleting the marked categories failed: ${categories.error.message}`);
  }

  /**
   * Write one row's `sort_order`, and nothing else.
   *
   * @throws Error if the write fails or names no row.
   */
  async writeSortOrder(table: OrderedTable, id: string, sortOrder: number): Promise<void> {
    const { data, error } = await this.client
      .from(table)
      .update({ sort_order: sortOrder })
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${STEP}: writing ${table} ${id} sort_order failed: ${error.message}`);
    if (data.length !== 1) throw new Error(`${STEP}: writing ${table} ${id} sort_order reached ${data.length} rows`);
  }
}

/** Order rows by `sort_order`, then by id, as the list does. */
function byStoredOrder<TRow extends { id: string; sort_order: number | null }>(a: TRow, b: TRow): number {
  return (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id.localeCompare(b.id);
}

/** Whether a row is one the spec owns by its external id. */
function isOwned(row: { external_id: string | null }): boolean {
  return typeof row.external_id === 'string' && row.external_id.startsWith(OWNED_PREFIX);
}

/** The keys of a JSON object column, none when it holds no object. */
function answerKeys(answers: unknown): Set<string> {
  return new Set(
    typeof answers === 'object' && answers !== null && !Array.isArray(answers) ? Object.keys(answers) : []
  );
}

/**
 * The spec's service-role steps.
 *
 * @param admin - The suite project's service-role client.
 */
export function createAdminQuestions(admin: AdminQuestionsClient = new AdminQuestionsClient()) {
  let recorded: Array<RecordedOrder> | undefined;

  async function ordered(table: OrderedTable) {
    return (
      await admin.rows<{ id: string; external_id: string | null; sort_order: number }>(
        table,
        'id, external_id, sort_order'
      )
    ).sort(byStoredOrder);
  }

  async function answerSets(): Promise<{ candidates: Array<Set<string>>; organizations: Array<Set<string>> }> {
    const candidates = await admin.rows<{ answers: unknown }>('candidates', 'id, answers');
    const organizations = await admin.rows<{ answers: unknown }>('organizations', 'id, answers');
    return {
      candidates: candidates.map((row) => answerKeys(row.answers)),
      organizations: organizations.map((row) => answerKeys(row.answers))
    };
  }

  return {
    async createAdmin(): Promise<Persona> {
      const persona: Persona = {
        email: freshInvitationAddress(`${ADMIN_QUESTIONS_ADDRESS_PREFIX}admin-`),
        password: freshPassword()
      };
      await admin.forceRegisterAdmin(persona.email, persona.password);
      return persona;
    },

    async removeAdmins(): Promise<void> {
      await admin.removeUsersByEmailPrefix(ADMIN_QUESTIONS_ADDRESS_PREFIX);
    },

    async adminsLeft(): Promise<number> {
      return admin.countUsersByEmailPrefix(ADMIN_QUESTIONS_ADDRESS_PREFIX);
    },

    async removeOwnedRows(): Promise<void> {
      await admin.bulkDelete({ questions: { prefix: OWNED_PREFIX } });
      await admin.bulkDelete({ question_categories: { prefix: OWNED_PREFIX } });
      await admin.deleteCategoriesWithQuestions(await admin.markedCategoryIds());
    },

    async leftovers(): Promise<number> {
      const categories = (await ordered('question_categories')).filter(isOwned).length;
      const questions = (await ordered('questions')).filter(isOwned).length;
      return categories + questions + (await admin.markedCategoryIds()).length;
    },

    async scopeRows(): Promise<{ elections: Array<string>; constituencies: Array<string> }> {
      const elections = await admin.rows<{ id: string; sort_order: number }>('elections', 'id, sort_order');
      const constituencies = await admin.rows<{ id: string; sort_order: number }>('constituencies', 'id, sort_order');
      return {
        elections: elections.sort(byStoredOrder).map((row) => row.id),
        constituencies: constituencies.sort(byStoredOrder).map((row) => row.id)
      };
    },

    async seedOwnedRows(): Promise<OwnedIds> {
      const elections = await admin.rows<{ id: string; external_id: string | null; sort_order: number }>(
        'elections',
        'id, external_id, sort_order'
      );
      const constituencies = await admin.rows<{ id: string; external_id: string | null; sort_order: number }>(
        'constituencies',
        'id, external_id, sort_order'
      );
      const election = elections.sort(byStoredOrder)[1]?.external_id;
      const constituency = constituencies.sort(byStoredOrder)[0]?.external_id;
      if (!election || !constituency) {
        throw new Error(
          `${STEP}: the project needs a second election and a constituency with external ids to scope owned questions`
        );
      }
      const project_id = admin.project;
      await admin.bulkImport({
        question_categories: OWNED.map((category) => ({
          external_id: ownedExternalId(category.key),
          project_id,
          name: category.name,
          category_type: category.categoryType,
          sort_order: category.sortOrder,
          draft: true
        })),
        questions: OWNED.flatMap((category) =>
          category.questions.map((question, index) => ({
            external_id: ownedExternalId(question.key),
            project_id,
            type: question.type,
            name: question.name,
            category: { external_id: ownedExternalId(category.key) },
            sort_order: index,
            draft: question.draft,
            ...(question.scope === 'election' ? { elections: [{ external_id: election }] } : {}),
            ...(question.scope === 'constituency' ? { constituencies: [{ external_id: constituency }] } : {}),
            ...(question.scope === 'party' ? { entity_type: ['organization'] } : {})
          }))
        )
      });
      const idsByExternalId = async (table: OrderedTable) =>
        new Map(
          (
            await admin.rows<{ id: string; external_id: string | null; draft: boolean }>(
              table,
              'id, external_id, draft'
            )
          )
            .filter(isOwned)
            .map((row) => [row.external_id, row])
        );
      const categoryRows = await idsByExternalId('question_categories');
      const questionRows = await idsByExternalId('questions');
      const pick = (rows: typeof categoryRows, key: string, draft: boolean): string => {
        const row = rows.get(ownedExternalId(key));
        if (!row) throw new Error(`${STEP}: the owned row ${key} was not written`);
        if (row.draft !== draft) throw new Error(`${STEP}: the owned row ${key} was written with draft ${row.draft}`);
        return row.id;
      };
      return {
        categories: Object.fromEntries(OWNED.map((category) => [category.key, pick(categoryRows, category.key, true)])),
        questions: Object.fromEntries(
          OWNED.flatMap((category) => category.questions).map((question) => [
            question.key,
            pick(questionRows, question.key, question.draft)
          ])
        )
      };
    },

    async recordBaseSortOrders(): Promise<void> {
      const rows: Array<RecordedOrder> = [];
      for (const table of ['question_categories', 'questions'] as const) {
        for (const row of await ordered(table)) {
          if (!isOwned(row)) rows.push({ table, id: row.id, sort_order: row.sort_order });
        }
      }
      if (rows.length === 0) throw new Error(`${STEP}: the project holds no base category or question to record`);
      recorded = rows;
    },

    async restoreBaseSortOrders(): Promise<void> {
      if (!recorded) throw new Error(`${STEP}: restoreBaseSortOrders before recordBaseSortOrders`);
      const current = async () => {
        const now = new Map<string, number>();
        for (const table of ['question_categories', 'questions'] as const) {
          for (const row of await ordered(table)) now.set(`${table}/${row.id}`, row.sort_order);
        }
        return now;
      };
      const before = await current();
      for (const row of recorded) {
        if (before.get(`${row.table}/${row.id}`) !== row.sort_order) {
          await admin.writeSortOrder(row.table, row.id, row.sort_order);
        }
      }
      const after = await current();
      expect(recorded.map((row) => ({ ...row, sort_order: after.get(`${row.table}/${row.id}`) }))).toEqual(recorded);
    },

    async categoryOrder(): Promise<Array<string>> {
      return (await ordered('question_categories')).map((row) => row.id);
    },

    async projectCounts(): Promise<ProjectCounts> {
      const categories = await admin.rows<{ id: string; category_type: 'opinion' | 'info' }>(
        'question_categories',
        'id, category_type'
      );
      const questions = await admin.rows<{ id: string; category_id: string }>('questions', 'id, category_id');
      const typeOf = new Map(categories.map((row) => [row.id, row.category_type]));
      const byType = { opinion: 0, info: 0 };
      for (const question of questions) {
        const type = typeOf.get(question.category_id);
        if (!type) throw new Error(`${STEP}: the question ${question.id} names no category of the project`);
        byType[type] += 1;
      }
      return { categories: categories.length, questions: questions.length, questionsByCategoryType: byType };
    },

    async baseAnsweredQuestion(): Promise<AnsweredQuestion> {
      const questions = (
        await admin.rows<{
          id: string;
          external_id: string | null;
          category_id: string;
          name: Record<string, string> | null;
        }>('questions', 'id, external_id, category_id, name')
      )
        .filter((row) => typeof row.external_id === 'string' && !isOwned(row))
        .sort((a, b) => String(a.external_id).localeCompare(String(b.external_id)));
      const sets = await answerSets();
      for (const question of questions) {
        const candidates = sets.candidates.filter((keys) => keys.has(question.id)).length;
        if (candidates === 0) continue;
        const name = question.name?.en;
        if (!name) throw new Error(`${STEP}: the base question ${question.external_id} has no English name`);
        return {
          id: question.id,
          categoryId: question.category_id,
          externalId: String(question.external_id),
          name,
          candidates,
          organizations: sets.organizations.filter((keys) => keys.has(question.id)).length
        };
      }
      throw new Error(`${STEP}: no base question has a candidate answer`);
    },

    async answerCounts(questionId: string): Promise<AnswerCounts> {
      const sets = await answerSets();
      return {
        candidates: sets.candidates.filter((keys) => keys.has(questionId)).length,
        organizations: sets.organizations.filter((keys) => keys.has(questionId)).length
      };
    },

    async storedDraft(id: string): Promise<boolean> {
      for (const table of ['questions', 'question_categories'] as const) {
        const row = (await admin.rows<{ id: string; draft: boolean }>(table, 'id, draft')).find((r) => r.id === id);
        if (row) return row.draft;
      }
      throw new Error(`${STEP}: no question or category ${id} in the project`);
    },

    async questionExists(id: string): Promise<boolean> {
      return (await admin.rows<{ id: string }>('questions', 'id')).some((row) => row.id === id);
    },

    async categoryExists(id: string): Promise<boolean> {
      return (await admin.rows<{ id: string }>('question_categories', 'id')).some((row) => row.id === id);
    }
  };
}

export type AdminQuestionsFixture = ReturnType<typeof createAdminQuestions>;

/** The catalogue file of the question pages. */
const MESSAGES = 'adminApp.questions';

/**
 * The page object of the Admin App's question list. Every step waits for what it caused; none asserts the list's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 * @param locale - The locale the list's address is built for. @default 'en'
 */
export function createAdminQuestionsList(page: Page, locale = 'en') {
  const listPath = buildRoute({ route: 'AdminAppQuestions', locale });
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

    /** The open dialog. A closed native dialog is not rendered, so it is never matched. */
    dialog(): Locator {
      return page.getByRole('dialog');
    },

    /** Wait until the locator's element has focus. */
    async expectFocused(locator: Locator): Promise<void> {
      await expect(locator).toBeFocused({ timeout: TIMEOUTS.page });
    }
  };
}

export type AdminQuestionsListFixture = ReturnType<typeof createAdminQuestionsList>;

/**
 * A catalogue message that varies with one or more of its inputs, filled for them: the first variant each of whose conditions names the input's value or `*`.
 *
 * @param file - The file's name under `apps/frontend/messages/<locale>`, without `.json`.
 * @param key - The message's key inside the file's namespace; dots walk into nested groups.
 * @param values - The value of every input and placeholder, by name.
 * @param locale - The locale whose folder holds the file.
 * @throws Error when the key holds no varying message or no variant matches.
 */
export function selectedMessageOf(
  file: string,
  key: string,
  values: Record<string, string | number>,
  locale = 'en'
): string {
  const declaration = walk(messagesOf(file, locale), key);
  const match = Array.isArray(declaration) && isRecord(declaration[0]) ? declaration[0].match : undefined;
  if (!isRecord(match)) throw new Error(`${locale}/${file}.json holds no varying message ${key}`);
  for (const [conditions, variant] of Object.entries(match)) {
    const matches = conditions.split(',').every((condition) => {
      const [name, expected] = condition.trim().split('=');
      return expected === '*' || String(values[name]) === expected;
    });
    if (matches && typeof variant === 'string') return fillMessage(variant, values);
  }
  throw new Error(`${locale}/${file}.json: no variant of ${key} matches ${JSON.stringify(values)}`);
}

function walk(value: unknown, key: string): unknown {
  for (const part of key.split('.')) value = isRecord(value) ? value[part] : undefined;
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
