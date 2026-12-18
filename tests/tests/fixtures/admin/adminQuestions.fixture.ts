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
 *       - `removeOwnedRows()` — delete every owned question and category: the questions by the owned external-id prefix first, then every owned category and every category whose English name carries the UI name marker, each with every question still in it whatever that question's external id (the editor gives a question it creates a generated one).
 *       - `leftovers()` — how many owned rows of either kind exist.
 *       - `seedOwnedRows()` — write the owned categories and questions, every category a draft, each choice question with its choices and each question with its settings in `custom_data`, and answer their ids by key as {@link OwnedIds}.
 *       - `seedProjectLocaleQuestion(key)` — write one owned draft category holding one owned draft yes-no question, both named in the project's locales alone, and answer the question's id. The rows `seedOwnedRows()` writes carry names in every catalogue locale, which an export of a project with fewer locales leaves out, so a round trip over them would not read back unchanged.
 *       - `recordBaseSortOrders()` — keep the `sort_order` of every category and question that is not owned.
 *       - `restoreBaseSortOrders()` — write each recorded `sort_order` back where it changed, then read every recorded row again and assert each holds its recorded value.
 *       - `scopeRows()` — the ids of the project's elections and constituencies, each in stored order.
 *       - `categoryOrder()` — the ids of the project's categories in stored order.
 *       - `projectCounts()` — how many categories and questions the project holds, and how many questions are in categories of each type.
 *       - `baseAnsweredQuestion()` — the first base question by external id that a candidate has answered, with its candidate and party answer counts.
 *       - `answerCounts(questionId)` — how many candidates and parties of the project have answered a question.
 *       - `answeredChoiceIds(questionId)` — the distinct choice ids the stored candidate and party answers of a single-choice question give, sorted; it writes nothing.
 *       - `baseAnsweredQuestionOfType(type)` — the first base question by external id of this type that a candidate has answered, with its answer counts.
 *       - `baseQuestionByExternalId(externalId)` — the one base question of this external id: its id, its stored row and its answer counts, as {@link BaseQuestion}.
 *       - `answeringCandidateNames(questionId)` — the last names and full names of the candidates who have answered a question (a first name alone, such as `Hidden`, can be an ordinary word of the page).
 *       - `recordQuestion(id)` — keep every column of a question as stored but `updated_at`, and answer the row.
 *       - `recordedQuestionIds()` — the ids of the questions recorded and not yet restored.
 *       - `restoreQuestion(id)` — write a recorded question's choices and `custom_data` back where they differ, then read the row and assert every recorded column holds its recorded value.
 *       - `storedDraft(id)` — the stored `draft` flag of a question or category of the project.
 *       - `questionExists(id)`, `categoryExists(id)` — whether the project holds a question or a category of this id.
 *       - `categoryRow(id)` — a category of the project as stored, as {@link StoredCategory}.
 *       - `categoryIdNamed(name)` — the id of the one category of the project whose English name is this.
 *       - `categorySortOrders()` — the `sort_order` of every category of the project, by id.
 *       - `bumpCategoryVersion(id)` — write a category's Danish name as another writer would, without naming `updated_at`, and assert its stored version moved on.
 *       - `categoryAnswerTotal(id)` — how many candidate and party answers the questions of a category have, in all.
 *       - `electionNames()` — the project's elections in stored order, each with its English name.
 *       - `storedOrder(categoryIds)` — these categories in stored order, each with its questions' ids in stored order (`sort_order`, then id), as {@link StoredCategoryOrder}.
 *       - `insertDraftQuestionAfterLoad(categoryKey)` — write one more owned draft question, named with the UI name marker, into an owned category, as another admin would after the list was loaded, and answer its id and English name.
 *       - `readQuestion(id)` — a question of the project as stored, as {@link StoredQuestion}.
 *       - `questionsIn(categoryId)` — the id and `sort_order` of every question in a category, in stored order.
 *       - `bumpQuestionVersion(id, locale)` — write a question's description in one locale, Danish by default, as another writer would, without naming `updated_at`, and assert its stored version moved on.
 *       - `writeQuestionNameIn(id, locale, text)` — write a question's name in one locale, keeping the others, as another writer would, and assert it is stored.
 *       - `writeQuestionInfo(id, info)` — write a question's description, every locale at once, as another writer would, and assert it is stored.
 *       - `questionByExternalId(externalId)`, `categoryByExternalId(externalId)` — the question or category of the project with this external id as stored, or `undefined` when the project holds none.
 *       - `writeJobKey(id, key, value)` — merge one key into a question's `custom_data` through `merge_question_custom_data`, as a background job does, and assert the key is stored.
 *   - `adminQuestionsList` — the test-scoped page object of the question list, {@link createAdminQuestionsList}.
 *   - `adminQuestionCategoryPage` — the test-scoped page object of the category create and edit pages, {@link createAdminQuestionCategoryPage}.
 *   - `adminQuestionEditor` — the test-scoped page object of the question editor's new and edit pages, {@link createAdminQuestionEditorPage}: besides opening, filling and saving, `gotoNew(categoryId?)` opens the new-question page, `fillChoice(index, locale, label)` and `fillChoiceValue(index, value)` write a choice's label and value, `addChoice()` presses Add choice, and `setSetting(key, value)` writes a type setting.
 *   - `adminQuestionImport` — the test-scoped page object of the import dialog, {@link createAdminQuestionImportDialog}: `open()`, `choose(file)`, `check()`, `section(kind)`, `rows(kind)`, `rowFor(externalId)`, `acknowledge()`, `unacknowledge()`, `absentLine()`, `staleBanner()`, `commit()`, `commitExpectingStale()`, `recheck()`, `close()`, `cancel()` and `commitReason()`.
 *   - `adminQuestionExport` — the test-scoped page object of the export dialog, {@link createAdminQuestionExportDialog}: `open()`, `chooseFormat(format)`, `chooseExpansion(expansion)`, `imagesNotice()`, `unservedNotice()` (the notice of the languages the export leaves out) and `download()`, which answers the downloaded file's name and bytes.
 *   - `selectedMessageOf(file, key, values, locale)` — a catalogue message that varies with one or more of its inputs, filled for them.
 *   - `signInToAdminApp(page, persona)` — re-exported from the contestant-management fixture.
 *   - `expect` — re-exported from @playwright/test.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { staticSettings } from '@openvaa/app-shared';
import { expect, test as base } from '@playwright/test';
import { signInToAdminApp } from './adminContestants.fixture';
import { createAdminQuestionExportDialog, createAdminQuestionImportDialog } from './adminQuestionImport';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import {
  ADMIN_QUESTIONS_ADDRESS_PREFIX,
  CATEGORY_PAGE_TEST_IDS,
  EDITOR_TEST_IDS,
  editorLocalized,
  LIST_TEST_IDS,
  LOCALES,
  OWNED,
  OWNED_PREFIX,
  ownedExternalId,
  UI_NAME_MARKER
} from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress, freshPassword } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { fillMessage, messageOf, messagesOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Locator, Page } from '@playwright/test';
import type {
  CategoryPageField,
  CategoryScopeGroup,
  EditorField,
  QuestionListFilter
} from '../../utils/adminQuestionsData';
import type { Persona } from './adminContestants.fixture';
import type { AdminQuestionExportDialogFixture, AdminQuestionImportDialogFixture } from './adminQuestionImport';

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

/** A base question found by its external id: its id, its stored row and its answer counts. */
export interface BaseQuestion {
  readonly id: string;
  readonly row: StoredQuestion;
  readonly counts: AnswerCounts;
}

/** What the project holds. */
export interface ProjectCounts {
  readonly categories: number;
  readonly questions: number;
  /** The questions in categories of each type. */
  readonly questionsByCategoryType: Readonly<Record<'opinion' | 'info', number>>;
}

/** A category as stored, with the columns the category page edits and the ones it must not. */
export interface StoredCategory {
  readonly id: string;
  readonly external_id: string | null;
  readonly name: Record<string, string> | null;
  readonly short_name: Record<string, string> | null;
  readonly info: Record<string, string> | null;
  readonly category_type: 'opinion' | 'info';
  readonly draft: boolean;
  readonly sort_order: number;
  readonly entity_type: Array<string> | null;
  readonly election_ids: Array<string> | null;
  readonly constituency_ids: Array<string> | null;
  readonly updated_at: string;
}

/** One choice of a question as stored. */
export interface StoredChoice {
  readonly id: string | number;
  readonly label: Record<string, string> | string;
  readonly normalizableValue?: number;
}

/** A question as stored, with the columns the editor edits and the ones it must not. */
export interface StoredQuestion {
  readonly id: string;
  readonly external_id: string | null;
  readonly name: Record<string, string> | null;
  readonly short_name: Record<string, string> | null;
  readonly info: Record<string, string> | null;
  readonly type: string;
  readonly choices: Array<StoredChoice> | null;
  readonly category_id: string;
  readonly sort_order: number;
  readonly custom_data: Record<string, unknown> | null;
  readonly draft: boolean;
  readonly updated_at: string;
}

/** The columns of {@link StoredQuestion}. */
const STORED_QUESTION_COLUMNS =
  'id, external_id, name, short_name, info, type, choices, category_id, sort_order, custom_data, draft, updated_at';

/** A category's place in the stored order, with its questions' ids in stored order. */
export interface StoredCategoryOrder {
  readonly id: string;
  readonly questionIds: ReadonlyArray<string>;
}

/** The columns of {@link StoredCategory}. */
const STORED_CATEGORY_COLUMNS =
  'id, external_id, name, short_name, info, category_type, draft, sort_order, entity_type, election_ids, constituency_ids, updated_at';

/** The two tables whose display order the spec protects. */
type OrderedTable = 'question_categories' | 'questions';

/** A recorded display position. */
interface RecordedOrder {
  readonly table: OrderedTable;
  readonly id: string;
  readonly sort_order: number;
}

export const test = base.extend<
  {
    adminQuestionsList: AdminQuestionsListFixture;
    adminQuestionCategoryPage: AdminQuestionCategoryPageFixture;
    adminQuestionEditor: AdminQuestionEditorPageFixture;
    adminQuestionImport: AdminQuestionImportDialogFixture;
    adminQuestionExport: AdminQuestionExportDialogFixture;
  },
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
  },
  adminQuestionCategoryPage: async ({ page }, use) => {
    await use(createAdminQuestionCategoryPage(page));
  },
  adminQuestionEditor: async ({ page }, use) => {
    await use(createAdminQuestionEditorPage(page));
  },
  adminQuestionImport: async ({ page }, use) => {
    await use(createAdminQuestionImportDialog(page));
  },
  adminQuestionExport: async ({ page }, use) => {
    await use(createAdminQuestionExportDialog(page));
  }
});

export { expect };

/** The display order of the category {@link createAdminQuestions}' `seedProjectLocaleQuestion` writes: after every owned category. */
const PROJECT_LOCALE_CATEGORY_SORT_ORDER = 10100;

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
   * One category of the project as stored.
   *
   * @throws Error if the read fails or finds no such category.
   */
  async categoryRow(id: string): Promise<StoredCategory> {
    const { data, error } = await this.client
      .from('question_categories')
      .select(STORED_CATEGORY_COLUMNS)
      .eq('project_id', this.projectId)
      .eq('id', id);
    if (error) throw new Error(`${STEP}: reading the category ${id} failed: ${error.message}`);
    if (data.length !== 1) throw new Error(`${STEP}: the project holds ${data.length} categories ${id}`);
    return data[0] as unknown as StoredCategory;
  }

  /**
   * Write a category's name and nothing else.
   *
   * @throws Error if the write fails or names no row.
   */
  async writeCategoryName(id: string, name: Record<string, string>): Promise<void> {
    const { data, error } = await this.client
      .from('question_categories')
      .update({ name })
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${STEP}: writing the name of the category ${id} failed: ${error.message}`);
    if (data.length !== 1)
      throw new Error(`${STEP}: writing the name of the category ${id} reached ${data.length} rows`);
  }

  /**
   * One question of the project as stored.
   *
   * @throws Error if the read fails or finds no such question.
   */
  async questionRow(id: string): Promise<StoredQuestion> {
    const { data, error } = await this.client
      .from('questions')
      .select(STORED_QUESTION_COLUMNS)
      .eq('project_id', this.projectId)
      .eq('id', id);
    if (error) throw new Error(`${STEP}: reading the question ${id} failed: ${error.message}`);
    if (data.length !== 1) throw new Error(`${STEP}: the project holds ${data.length} questions ${id}`);
    return data[0] as unknown as StoredQuestion;
  }

  /**
   * Write a question's name and nothing else.
   *
   * @throws Error if the write fails or names no row.
   */
  async writeQuestionName(id: string, name: Record<string, string>): Promise<void> {
    const { data, error } = await this.client
      .from('questions')
      .update({ name })
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${STEP}: writing the name of the question ${id} failed: ${error.message}`);
    if (data.length !== 1)
      throw new Error(`${STEP}: writing the name of the question ${id} reached ${data.length} rows`);
  }

  /**
   * Write a question's description and nothing else.
   *
   * @throws Error if the write fails or names no row.
   */
  async writeQuestionInfo(id: string, info: Record<string, string>): Promise<void> {
    const { data, error } = await this.client
      .from('questions')
      .update({ info })
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${STEP}: writing the description of the question ${id} failed: ${error.message}`);
    if (data.length !== 1)
      throw new Error(`${STEP}: writing the description of the question ${id} reached ${data.length} rows`);
  }

  /**
   * Write a question's choices and `custom_data`, and nothing else.
   *
   * @throws Error if the write fails or names no row.
   */
  async writeQuestionChoicesAndSettings(
    id: string,
    fields: Pick<StoredQuestion, 'choices' | 'custom_data'>
  ): Promise<void> {
    const { data, error } = await this.client
      .from('questions')
      .update({ choices: fields.choices, custom_data: fields.custom_data })
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${STEP}: writing the choices of the question ${id} failed: ${error.message}`);
    if (data.length !== 1)
      throw new Error(`${STEP}: writing the choices of the question ${id} reached ${data.length} rows`);
  }

  /**
   * Merge a patch into a question's `custom_data` through `merge_question_custom_data`, the function background jobs write through.
   *
   * @throws Error if the call fails.
   */
  async mergeQuestionCustomData(id: string, patch: Record<string, unknown>): Promise<void> {
    const { error } = await this.client.rpc('merge_question_custom_data', { p_question_id: id, p_patch: patch });
    if (error) throw new Error(`${STEP}: merging into the custom data of the question ${id} failed: ${error.message}`);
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

/** A recorded question: every column of {@link StoredQuestion} but `updated_at`. */
type RecordedQuestion = Omit<StoredQuestion, 'updated_at'>;

/** The questions recorded and not yet restored, by id. Module-scoped, so a scan's own steps and the spec's worker-scoped steps share one record. */
const recordedQuestions = new Map<string, RecordedQuestion>();

/** A stored question without its version, for comparing with a record. */
function withoutVersion(row: StoredQuestion): RecordedQuestion {
  const { updated_at: _version, ...rest } = row;
  return rest;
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

/** The stored value of one answer in a JSON answers column, `undefined` when the column holds no answer to the question. */
function answerValue(answers: unknown, questionId: string): unknown {
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) return undefined;
  const answer = (answers as Record<string, unknown>)[questionId];
  return typeof answer === 'object' && answer !== null ? (answer as { value?: unknown }).value : undefined;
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
      const ownedCategories = (await ordered('question_categories')).filter(isOwned).map((row) => row.id);
      await admin.deleteCategoriesWithQuestions([...ownedCategories, ...(await admin.markedCategoryIds())]);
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
            ...(question.choices
              ? {
                  choices: question.choices.map((choice) => ({
                    id: choice.id,
                    label: choice.label,
                    normalizableValue: choice.value
                  }))
                }
              : {}),
            ...(question.settings ? { custom_data: question.settings } : {}),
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

    async seedProjectLocaleQuestion(key: string): Promise<string> {
      const project_id = admin.project;
      const categoryExternalId = ownedExternalId(`${key}-category`);
      await admin.bulkImport({
        question_categories: [
          {
            external_id: categoryExternalId,
            project_id,
            name: editorLocalized(`Owned ${key} category`),
            category_type: 'opinion',
            sort_order: PROJECT_LOCALE_CATEGORY_SORT_ORDER,
            draft: true
          }
        ],
        questions: [
          {
            external_id: ownedExternalId(key),
            project_id,
            type: 'boolean',
            name: editorLocalized(`Owned ${key}`),
            category: { external_id: categoryExternalId },
            sort_order: 0,
            draft: true
          }
        ]
      });
      const row = (await admin.rows<{ id: string; external_id: string | null }>('questions', 'id, external_id')).find(
        ({ external_id }) => external_id === ownedExternalId(key)
      );
      if (!row) throw new Error(`${STEP}: the owned question ${key} was not written`);
      return row.id;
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

    async baseAnsweredQuestionOfType(type: string): Promise<AnsweredQuestion> {
      const questions = (
        await admin.rows<{
          id: string;
          external_id: string | null;
          category_id: string;
          type: string;
          name: Record<string, string> | null;
        }>('questions', 'id, external_id, category_id, type, name')
      )
        .filter((row) => typeof row.external_id === 'string' && !isOwned(row) && row.type === type)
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
      throw new Error(`${STEP}: no base question of the type ${type} has a candidate answer`);
    },

    async baseQuestionByExternalId(externalId: string): Promise<BaseQuestion> {
      const matches = (
        await admin.rows<{ id: string; external_id: string | null }>('questions', 'id, external_id')
      ).filter((row) => row.external_id === externalId);
      if (matches.length !== 1) throw new Error(`${STEP}: the project holds ${matches.length} questions ${externalId}`);
      const id = matches[0].id;
      const sets = await answerSets();
      return {
        id,
        row: await admin.questionRow(id),
        counts: {
          candidates: sets.candidates.filter((keys) => keys.has(id)).length,
          organizations: sets.organizations.filter((keys) => keys.has(id)).length
        }
      };
    },

    async answeringCandidateNames(questionId: string): Promise<Array<string>> {
      const candidates = await admin.rows<{ answers: unknown; first_name: string | null; last_name: string | null }>(
        'candidates',
        'id, answers, first_name, last_name'
      );
      return candidates
        .filter((row) => answerKeys(row.answers).has(questionId))
        .flatMap((row) => [row.last_name, `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim()])
        .filter((name): name is string => typeof name === 'string' && name.length > 0);
    },

    async recordQuestion(id: string): Promise<StoredQuestion> {
      const row = await admin.questionRow(id);
      recordedQuestions.set(id, withoutVersion(row));
      return row;
    },

    recordedQuestionIds(): Array<string> {
      return [...recordedQuestions.keys()];
    },

    async restoreQuestion(id: string): Promise<void> {
      const record = recordedQuestions.get(id);
      if (!record) throw new Error(`${STEP}: the question ${id} was not recorded`);
      const current = await admin.questionRow(id);
      if (
        JSON.stringify(current.choices) !== JSON.stringify(record.choices) ||
        JSON.stringify(current.custom_data) !== JSON.stringify(record.custom_data)
      ) {
        await admin.writeQuestionChoicesAndSettings(id, { choices: record.choices, custom_data: record.custom_data });
      }
      expect(withoutVersion(await admin.questionRow(id))).toEqual(record);
      recordedQuestions.delete(id);
    },

    async answerCounts(questionId: string): Promise<AnswerCounts> {
      const sets = await answerSets();
      return {
        candidates: sets.candidates.filter((keys) => keys.has(questionId)).length,
        organizations: sets.organizations.filter((keys) => keys.has(questionId)).length
      };
    },

    async answeredChoiceIds(questionId: string): Promise<Array<string>> {
      const ids = new Set<string>();
      for (const table of ['candidates', 'organizations'] as const) {
        for (const row of await admin.rows<{ answers: unknown }>(table, 'id, answers')) {
          const value = answerValue(row.answers, questionId);
          if (typeof value === 'string' || typeof value === 'number') ids.add(String(value));
        }
      }
      return [...ids].sort();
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
    },

    categoryRow(id: string): Promise<StoredCategory> {
      return admin.categoryRow(id);
    },

    async categoryIdNamed(name: string): Promise<string> {
      const rows = (
        await admin.rows<{ id: string; name: Record<string, string> | null }>('question_categories', 'id, name')
      ).filter((row) => row.name?.en === name);
      if (rows.length !== 1) throw new Error(`${STEP}: the project holds ${rows.length} categories named ${name}`);
      return rows[0].id;
    },

    async categorySortOrders(): Promise<Map<string, number>> {
      return new Map((await ordered('question_categories')).map((row) => [row.id, row.sort_order]));
    },

    async bumpCategoryVersion(id: string): Promise<void> {
      const before = await admin.categoryRow(id);
      const name = { ...(before.name ?? {}) };
      name.da = `${name.da ?? ''} (changed elsewhere)`;
      await admin.writeCategoryName(id, name);
      const after = await admin.categoryRow(id);
      expect(after.updated_at).not.toBe(before.updated_at);
    },

    async categoryAnswerTotal(id: string): Promise<number> {
      const questions = (await admin.rows<{ id: string; category_id: string }>('questions', 'id, category_id')).filter(
        (row) => row.category_id === id
      );
      const sets = await answerSets();
      let total = 0;
      for (const question of questions) {
        total += sets.candidates.filter((keys) => keys.has(question.id)).length;
        total += sets.organizations.filter((keys) => keys.has(question.id)).length;
      }
      return total;
    },

    async storedOrder(categoryIds: ReadonlyArray<string>): Promise<Array<StoredCategoryOrder>> {
      const wanted = new Set(categoryIds);
      const questions = (
        await admin.rows<{ id: string; category_id: string; sort_order: number }>(
          'questions',
          'id, category_id, sort_order'
        )
      ).sort(byStoredOrder);
      return (await ordered('question_categories'))
        .filter((row) => wanted.has(row.id))
        .map((row) => ({
          id: row.id,
          questionIds: questions.filter((question) => question.category_id === row.id).map((question) => question.id)
        }));
    },

    async insertDraftQuestionAfterLoad(categoryKey: string): Promise<{ id: string; name: string }> {
      const token = Math.random().toString(36).slice(2, 10);
      const externalId = ownedExternalId(`q-late-${token}`);
      const name = `${UI_NAME_MARKER} Late ${token}`;
      await admin.bulkImport({
        questions: [
          {
            external_id: externalId,
            project_id: admin.project,
            type: 'boolean',
            name: Object.fromEntries(LOCALES.map((locale) => [locale, name])),
            category: { external_id: ownedExternalId(categoryKey) },
            sort_order: 1000,
            draft: true
          }
        ]
      });
      const row = (await admin.rows<{ id: string; external_id: string | null }>('questions', 'id, external_id')).find(
        (candidate) => candidate.external_id === externalId
      );
      if (!row) throw new Error(`${STEP}: the late question ${externalId} was not written`);
      return { id: row.id, name };
    },

    readQuestion(id: string): Promise<StoredQuestion> {
      return admin.questionRow(id);
    },

    async questionsIn(categoryId: string): Promise<Array<{ id: string; sort_order: number }>> {
      return (
        await admin.rows<{ id: string; category_id: string; sort_order: number }>(
          'questions',
          'id, category_id, sort_order'
        )
      )
        .filter((row) => row.category_id === categoryId)
        .sort(byStoredOrder)
        .map(({ id, sort_order }) => ({ id, sort_order }));
    },

    async bumpQuestionVersion(id: string, locale = 'da'): Promise<void> {
      const before = await admin.questionRow(id);
      const info = { ...(before.info ?? {}) };
      info[locale] = `${info[locale] ?? ''} (changed elsewhere)`;
      await admin.writeQuestionInfo(id, info);
      const after = await admin.questionRow(id);
      expect(after.updated_at).not.toBe(before.updated_at);
    },

    async writeQuestionNameIn(id: string, locale: string, text: string): Promise<void> {
      const before = await admin.questionRow(id);
      await admin.writeQuestionName(id, { ...(before.name ?? {}), [locale]: text });
      expect((await admin.questionRow(id)).name?.[locale]).toBe(text);
    },

    async writeQuestionInfo(id: string, info: Record<string, string>): Promise<void> {
      await admin.writeQuestionInfo(id, info);
      expect((await admin.questionRow(id)).info).toEqual(info);
    },

    async questionByExternalId(externalId: string): Promise<StoredQuestion | undefined> {
      const row = (await admin.rows<{ id: string; external_id: string | null }>('questions', 'id, external_id')).find(
        (candidate) => candidate.external_id === externalId
      );
      return row ? admin.questionRow(row.id) : undefined;
    },

    async categoryByExternalId(externalId: string): Promise<StoredCategory | undefined> {
      const row = (
        await admin.rows<{ id: string; external_id: string | null }>('question_categories', 'id, external_id')
      ).find((candidate) => candidate.external_id === externalId);
      return row ? admin.categoryRow(row.id) : undefined;
    },

    async writeJobKey(id: string, key: string, value: unknown): Promise<void> {
      await admin.mergeQuestionCustomData(id, { [key]: value });
      expect((await admin.questionRow(id)).custom_data?.[key]).toEqual(value);
    },

    async electionNames(): Promise<Array<{ id: string; name: string }>> {
      const elections = await admin.rows<{ id: string; sort_order: number; name: Record<string, string> | null }>(
        'elections',
        'id, sort_order, name'
      );
      return elections.sort(byStoredOrder).map((row) => {
        const name = row.name?.en;
        if (!name) throw new Error(`${STEP}: the election ${row.id} has no English name`);
        return { id: row.id, name };
      });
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

    /** Press Discard new order. What it causes is the caller's to assert. */
    async discard(): Promise<void> {
      await this.discardButton().click();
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
      return page.getByTestId(`${LIST_TEST_IDS.refused}-dismiss`);
    },

    /** Reorder mode's save row: Discard new order, Save order and the messages above them. */
    reorderSaveRow(): Locator {
      return page.getByRole('group', { name: messageOf('adminApp.components', 'formActions.label'), exact: true });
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

    /** Open the new-category page and wait until it has hydrated: text typed earlier is read as the form's starting point, so Save category would stay idle. */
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

    /** Wait until the page shows its form's Save button. */
    async expectLoaded(): Promise<void> {
      await expect(save).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** The input of a localized field in one locale. */
    input(field: CategoryPageField, code: string): Locator {
      return page.getByTestId(`${FIELD_PREFIXES[field]}-${code}`);
    },

    /** Write texts into a localized field's inputs, by locale code; the other locales' inputs are left as they are. */
    async fillLocalized(field: CategoryPageField, values: Readonly<Record<string, string>>): Promise<void> {
      for (const [code, text] of Object.entries(values)) await this.input(field, code).fill(text);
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

    /** The page's outcome message, shown above Save category where it can be dismissed. */
    banner(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.status);
    },

    /** The Cancel link of the save row, left of Save category. */
    cancelButton(): Locator {
      return page.getByTestId(CATEGORY_PAGE_TEST_IDS.cancel);
    },

    /** The save row: Cancel, Save category and the messages above them. */
    saveRow(): Locator {
      return page.getByRole('group', { name: messageOf('adminApp.components', 'formActions.label'), exact: true });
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

/** The project's default locale, whose inputs every localized field has. */
function staticSettingsDefaultLocale(): string {
  const locales = staticSettings.supportedLocales;
  return (locales.find(({ isDefault }) => isDefault) ?? locales[0]).code;
}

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

    /** Open a question's page and wait until it has hydrated: text typed earlier is read as the form's starting point, so Save question would stay idle. */
    async goto(id: string): Promise<void> {
      await page.goto(this.path(id), { waitUntil: 'domcontentloaded' });
      await this.expectLoaded();
      await waitForNavigationFocusReset(page);
    },

    /** Wait until the page shows its form's Save button. */
    async expectLoaded(): Promise<void> {
      await expect(save).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** The page's title. */
    title(): Locator {
      return page.getByRole('heading', { level: 1 });
    },

    /** The input of a localized field in one locale. */
    field(field: EditorField, code: string): Locator {
      return page.getByTestId(`${EDITOR_FIELD_PREFIXES[field]}-${code}`);
    },

    /** Write texts into a localized field's inputs, by locale code; the other locales' inputs are left as they are. */
    async fill(field: EditorField, values: Readonly<Record<string, string>>): Promise<void> {
      for (const [code, text] of Object.entries(values)) await this.field(field, code).fill(text);
    },

    /** The answer type select. */
    typeSelect(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.type);
    },

    /** Choose an answer type by its stored value. */
    async selectType(type: string): Promise<void> {
      await this.typeSelect().selectOption({ value: type });
    },

    /** The category select. */
    categorySelect(): Locator {
      return page.getByTestId(EDITOR_TEST_IDS.category);
    },

    /** Choose a category by its id. */
    async selectCategory(categoryId: string): Promise<void> {
      await this.categorySelect().selectOption({ value: categoryId });
    },

    /** Every choice card, in the order shown. */
    choices(): Locator {
      return choices;
    },

    /** The ids of the choices, in the order shown. */
    async choiceIds(): Promise<Array<string>> {
      await expect(choices.first()).toBeVisible({ timeout: TIMEOUTS.page });
      return choices.evaluateAll((cards) => cards.map((card) => card.getAttribute('data-choice-id') ?? ''));
    },

    /** Press Move up or Move down on the choice at a position (from 0), and wait until another choice holds that position. */
    async moveChoice(index: number, direction: 'up' | 'down'): Promise<void> {
      const card = choices.nth(index);
      const id = await card.getAttribute('data-choice-id');
      await card.getByTestId(direction === 'up' ? EDITOR_TEST_IDS.choiceUp : EDITOR_TEST_IDS.choiceDown).click();
      await expect(choices.nth(index)).not.toHaveAttribute('data-choice-id', id ?? '', { timeout: TIMEOUTS.page });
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
      return page.getByRole('group', { name: messageOf('adminApp.components', 'formActions.label'), exact: true });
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

    /** The outcome banner's Dismiss message button. */
    dismissBanner(): Locator {
      return page.getByTestId(`${EDITOR_TEST_IDS.status}-dismiss`);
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
      const code = staticSettingsDefaultLocale();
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
      const input = this.setting(key);
      if (typeof value === 'boolean') await input.setChecked(value);
      else await input.fill(String(value));
    },

    /** Write the label of the choice at a position (from 0) in one locale. */
    async fillChoice(index: number, code: string, label: string): Promise<void> {
      await this.choiceLabel(index, code).fill(label);
    },

    /** Write the value of the ordinal choice at a position (from 0). */
    async fillChoiceValue(index: number, value: number): Promise<void> {
      await choices.nth(index).getByTestId(EDITOR_TEST_IDS.choiceValue).fill(String(value));
    },

    /** Press Add choice and wait until one more choice card is shown. */
    async addChoice(): Promise<void> {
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
      return page.getByRole('dialog').filter({ hasText: messageOf(MESSAGES, 'editor.leave.title') });
    },

    /** Press Cancel in a dialog and wait until it has closed. */
    async cancelDialog(dialog: Locator): Promise<void> {
      await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
      await expect(dialog).toHaveCount(0);
    }
  };
}

export type AdminQuestionEditorPageFixture = ReturnType<typeof createAdminQuestionEditorPage>;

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
