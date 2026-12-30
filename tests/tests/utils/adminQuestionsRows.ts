/**
 * @file The rows of the Admin App's question-management spec and its service-role steps, which act in the suite's project, for `fixtures/admin/adminQuestions.fixture.ts` and the spec.
 *
 * Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { fetchAllRows } from '@openvaa/app-shared';
import { expect } from '@playwright/test';
import {
  ADMIN_QUESTIONS_ADDRESS_PREFIX,
  CATALOGUE_LOCALES,
  editorLocalized,
  OWNED,
  OWNED_PREFIX,
  ownedExternalId,
  UI_NAME_MARKER
} from './adminQuestionsData';
import { rpcAs, signInWithPassword } from './authApi';
import { freshInvitationAddress, freshPassword } from './invitationConstants';
import { SupabaseAdminClient } from './supabaseAdminClient';
import type { Persona } from '../fixtures/admin/adminContestants.fixture';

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

/** A category's place in the stored order, with its questions' ids in stored order. */
export interface StoredCategoryOrder {
  readonly id: string;
  readonly questionIds: ReadonlyArray<string>;
}

/**
 * The spec's service-role steps.
 *
 * @param admin - The suite project's service-role client.
 */
export function createAdminQuestions(admin: AdminQuestionsClient = new AdminQuestionsClient()) {
  let recorded: Array<RecordedOrder> | undefined;

  async function ordered(table: QuestionTable) {
    return (
      await admin.rows<{ id: string; external_id: string | null; sort_order: number }>(
        table,
        'id, external_id, sort_order'
      )
    ).sort(byStoredOrder);
  }

  async function answerSets(): Promise<AnswerSets> {
    const candidates = await admin.rows<{ answers: unknown }>('candidates', 'id, answers');
    const organizations = await admin.rows<{ answers: unknown }>('organizations', 'id, answers');
    return {
      candidates: candidates.map((row) => answerKeys(row.answers)),
      organizations: organizations.map((row) => answerKeys(row.answers))
    };
  }

  function countsOf(sets: AnswerSets, id: string): AnswerCounts {
    return {
      candidates: sets.candidates.filter((keys) => keys.has(id)).length,
      organizations: sets.organizations.filter((keys) => keys.has(id)).length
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

    /**
     * Store drafts of a language model on a question in one locale, in the administrator's own session: the drafts are kept where the service role does not write. They go with the question.
     *
     * @param drafts - The lists written, by `arguments`, `infoSections` and `terms`.
     */
    async saveAiDrafts(
      persona: Persona,
      questionId: string,
      locale: string,
      drafts: Record<string, Array<Record<string, unknown>>>
    ): Promise<void> {
      const { accessToken } = await signInWithPassword(persona);
      const { status } = await rpcAs(
        'save_question_ai_drafts',
        { p_question_id: questionId, p_locale: locale, p_drafts: drafts },
        accessToken
      );
      if (status >= 300) throw new Error(`${STEP}: save_question_ai_drafts answered ${status}`);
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
      const idsByExternalId = async (table: QuestionTable) =>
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

    async seedProjectLocaleQuestion(key: string, name = `Owned ${key}`): Promise<string> {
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
            name: editorLocalized(name),
            category: { external_id: categoryExternalId },
            sort_order: 0,
            draft: true
          }
        ]
      });
      return admin.idByExternalId('questions', ownedExternalId(key));
    },

    async recordBaseSortOrders(): Promise<void> {
      const rows: Array<RecordedOrder> = [];
      for (const table of QUESTION_TABLES) {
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
        for (const table of QUESTION_TABLES) {
          for (const row of await ordered(table)) now.set(`${table}/${row.id}`, row.sort_order);
        }
        return now;
      };
      const before = await current();
      for (const row of recorded) {
        if (before.get(`${row.table}/${row.id}`) !== row.sort_order) {
          await admin.writeRow(row.table, row.id, { sort_order: row.sort_order });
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

    async baseAnsweredQuestion(type?: string): Promise<AnsweredQuestion> {
      const questions = (
        await admin.rows<{
          id: string;
          external_id: string | null;
          category_id: string;
          type: string;
          name: Record<string, string> | null;
        }>('questions', 'id, external_id, category_id, type, name')
      )
        .filter(
          (row) => typeof row.external_id === 'string' && !isOwned(row) && (type === undefined || row.type === type)
        )
        .sort((a, b) => String(a.external_id).localeCompare(String(b.external_id)));
      const sets = await answerSets();
      for (const question of questions) {
        const counts = countsOf(sets, question.id);
        if (counts.candidates === 0) continue;
        const name = question.name?.en;
        if (!name) throw new Error(`${STEP}: the base question ${question.external_id} has no English name`);
        return {
          id: question.id,
          categoryId: question.category_id,
          externalId: String(question.external_id),
          name,
          ...counts
        };
      }
      throw new Error(
        `${STEP}: no base question${type === undefined ? '' : ` of the type ${type}`} has a candidate answer`
      );
    },

    async baseQuestionByExternalId(externalId: string): Promise<BaseQuestion> {
      const id = await admin.idByExternalId('questions', externalId);
      return { id, row: await admin.questionRow(id), counts: countsOf(await answerSets(), id) };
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
        await admin.writeRow('questions', id, { choices: record.choices, custom_data: record.custom_data });
      }
      expect(withoutVersion(await admin.questionRow(id))).toEqual(record);
      recordedQuestions.delete(id);
    },

    async answerCounts(questionId: string): Promise<AnswerCounts> {
      return countsOf(await answerSets(), questionId);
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
      for (const table of QUESTION_TABLES) {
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
      await admin.writeRow('question_categories', id, { name });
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
        const counts = countsOf(sets, question.id);
        total += counts.candidates + counts.organizations;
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
            name: Object.fromEntries(CATALOGUE_LOCALES.map((locale) => [locale, name])),
            category: { external_id: ownedExternalId(categoryKey) },
            sort_order: 1000,
            draft: true
          }
        ]
      });
      return { id: await admin.idByExternalId('questions', externalId), name };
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
      await admin.writeRow('questions', id, { info });
      const after = await admin.questionRow(id);
      expect(after.updated_at).not.toBe(before.updated_at);
    },

    async writeQuestionNameIn(id: string, locale: string, text: string): Promise<void> {
      const before = await admin.questionRow(id);
      await admin.writeRow('questions', id, { name: { ...(before.name ?? {}), [locale]: text } });
      expect((await admin.questionRow(id)).name?.[locale]).toBe(text);
    },

    async writeQuestionInfo(id: string, info: Record<string, string>): Promise<void> {
      await admin.writeRow('questions', id, { info });
      expect((await admin.questionRow(id)).info).toEqual(info);
    },

    questionByExternalId(externalId: string): Promise<StoredQuestion | undefined> {
      return admin.storedRowByExternalId<StoredQuestion>('questions', STORED_QUESTION_COLUMNS, externalId);
    },

    categoryByExternalId(externalId: string): Promise<StoredCategory | undefined> {
      return admin.storedRowByExternalId<StoredCategory>('question_categories', STORED_CATEGORY_COLUMNS, externalId);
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

/** The name the spec's service-role steps throw under. */
const STEP = 'adminQuestions';

/** The display order of the category `seedProjectLocaleQuestion` writes: after every owned category. */
const PROJECT_LOCALE_CATEGORY_SORT_ORDER = 10100;

/** The two tables of questions and categories, whose display order the spec protects. */
type QuestionTable = 'question_categories' | 'questions';

const QUESTION_TABLES: ReadonlyArray<QuestionTable> = ['question_categories', 'questions'];

/** The columns of {@link StoredQuestion}. */
const STORED_QUESTION_COLUMNS =
  'id, external_id, name, short_name, info, type, choices, category_id, sort_order, custom_data, draft, updated_at';

/** The columns of {@link StoredCategory}. */
const STORED_CATEGORY_COLUMNS =
  'id, external_id, name, short_name, info, category_type, draft, sort_order, entity_type, election_ids, constituency_ids, updated_at';

/** A recorded display position. */
interface RecordedOrder {
  readonly table: QuestionTable;
  readonly id: string;
  readonly sort_order: number;
}

/** The question ids each candidate and each party has answered. */
interface AnswerSets {
  readonly candidates: Array<Set<string>>;
  readonly organizations: Array<Set<string>>;
}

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
  rows<TRow extends Record<string, unknown>>(table: string, columns: string): Promise<Array<TRow>> {
    return fetchAllRows<TRow>(
      (from, to) =>
        this.client
          .from(table)
          .select(columns)
          .eq('project_id', this.projectId)
          .order('id')
          .range(from, to) as unknown as PromiseLike<{
          data: Array<TRow> | null;
          error: { message: string } | null;
        }>,
      { pageSize: 1000, label: `${STEP}: reading ${table}` }
    );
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
   * One row of the project as stored.
   *
   * @throws Error if the read fails or finds no such row.
   */
  async storedRow<TRow>(table: QuestionTable, columns: string, id: string): Promise<TRow> {
    const { data, error } = await this.client.from(table).select(columns).eq('project_id', this.projectId).eq('id', id);
    if (error) throw new Error(`${STEP}: reading ${table} ${id} failed: ${error.message}`);
    if (data.length !== 1) throw new Error(`${STEP}: the project holds ${data.length} ${table} rows ${id}`);
    return data[0] as unknown as TRow;
  }

  /**
   * The row of the project with this external id as stored, `undefined` when the project holds none.
   *
   * @throws Error if the read fails or finds several rows.
   */
  async storedRowByExternalId<TRow>(
    table: QuestionTable,
    columns: string,
    externalId: string
  ): Promise<TRow | undefined> {
    const { data, error } = await this.client
      .from(table)
      .select(columns)
      .eq('project_id', this.projectId)
      .eq('external_id', externalId);
    if (error) throw new Error(`${STEP}: reading ${table} ${externalId} failed: ${error.message}`);
    if (data.length > 1) throw new Error(`${STEP}: the project holds ${data.length} ${table} rows ${externalId}`);
    return data[0] as unknown as TRow | undefined;
  }

  /** One category of the project as stored. */
  categoryRow(id: string): Promise<StoredCategory> {
    return this.storedRow<StoredCategory>('question_categories', STORED_CATEGORY_COLUMNS, id);
  }

  /** One question of the project as stored. */
  questionRow(id: string): Promise<StoredQuestion> {
    return this.storedRow<StoredQuestion>('questions', STORED_QUESTION_COLUMNS, id);
  }

  /**
   * Write these columns of one row, and nothing else.
   *
   * @throws Error if the write fails or reaches a row count other than one.
   */
  async writeRow(table: QuestionTable, id: string, fields: Record<string, unknown>): Promise<void> {
    const what = `${STEP}: writing ${Object.keys(fields).join(', ')} of ${table} ${id}`;
    const { data, error } = await this.client
      .from(table)
      .update(fields)
      .eq('id', id)
      .eq('project_id', this.projectId)
      .select('id');
    if (error) throw new Error(`${what} failed: ${error.message}`);
    if (data.length !== 1) throw new Error(`${what} reached ${data.length} rows`);
  }

  /**
   * Merge a patch into a question's stored `custom_data`, key by key, without naming the row's version.
   *
   * @throws Error if the question cannot be read or written.
   */
  async mergeQuestionCustomData(id: string, patch: Record<string, unknown>): Promise<void> {
    const { custom_data } = await this.questionRow(id);
    await this.writeRow('questions', id, { custom_data: { ...custom_data, ...patch } });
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
