import type {
  AdminQuestionCategoryFields,
  AdminQuestionCategoryInterchangeRow,
  AdminQuestionCategoryRow,
  AdminQuestionEditorRow,
  AdminQuestionFields,
  AdminQuestionInterchangeRow,
  AdminQuestionRow,
  QuestionReorderPayload
} from '@openvaa/app-shared';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminRefusal, ContentPolicyRefusal, ContentWriteOutcome, DeleteOutcome } from './outcomes.type';

/** The questions and question categories of this writer's project, drafts included. */
export interface QuestionAdminWriter {
  /**
   * Read every category and every question of the project, drafts included, each list in its stored order.
   * @returns Both lists, or a failure.
   */
  listQuestionsAndCategories(): Promise<QuestionsAndCategoriesOutcome>;
  /**
   * Read how many candidates and organizations answered each question of the project.
   * @returns The counts keyed by question id, or a failure.
   */
  getQuestionAnswerCounts(): Promise<AnswerCountsOutcome>;
  /**
   * Read every category and every question of the project, drafts included, with every field an export or an import maps, each list in its stored order.
   *
   * Images are only counted, because the interchange format does not carry them.
   * @returns Both lists without their images and the number of rows with an image, or a failure.
   */
  listQuestionInterchangeRows(): Promise<QuestionInterchangeRowsOutcome>;
  /**
   * Read the id and external id of every election and every constituency of the project, for mapping scope lists between ids and external ids.
   * @returns Both lists, or a failure.
   */
  listScopeExternalIds(): Promise<ScopeExternalIdsOutcome>;
  /**
   * Ask whether every stored answer of each given question still fits the type, choices and custom data it would have. Nothing is written.
   * @param items - The questions by external id, each with only the keys that change.
   */
  questionAnswersFit(items: ReadonlyArray<AnswersFitItem>): Promise<AnswersFitOutcome>;
  /**
   * Commit an import of categories and questions in one transaction: all of it, or nothing when any row it touches has changed since its version was read.
   * @param items - The categories and questions to write, categories first, referencing rows only by external id.
   * @param versions - The version of every row the import touches.
   * @param options.confirmed - Whether the person confirmed the changes that alter what stored answers mean or reword an answered question. @default false
   * @returns `imported` with the created and updated counts; `changed`; `answersInvalidated`; `incomplete`; `forbidden`; `invalid`; or a failure.
   */
  importQuestions(
    items: ImportCommit['items'],
    versions: ReadonlyArray<ImportRowVersion>,
    options?: { confirmed?: boolean }
  ): Promise<ImportQuestionsOutcome>;
  /**
   * Read one question of the project, draft or not, with the fields the editor writes and its category.
   * @param id - The question.
   * @returns The question and its category, `not-found`, or a failure.
   */
  getQuestion(id: string): Promise<QuestionReadOutcome>;
  /**
   * Read one category of the project, draft or not, with every question in it in the list's order.
   * @param id - The category.
   * @returns The category and its questions, `not-found`, or a failure.
   */
  getQuestionCategory(id: string): Promise<QuestionCategoryReadOutcome>;
  /**
   * Publish or unpublish a question, while the row still holds the version it was read with.
   * @param id - The question.
   * @param draft - Whether the question is a draft afterwards.
   * @param expectedVersion - The version the question was read with.
   * @returns `saved` with the new version, `changed` when the row was written since it was read, `notReady` with what a publish lacks, `forbidden`, `invalid`, or a failure.
   */
  setQuestionDraft(id: string, draft: boolean, expectedVersion: string): Promise<ContentWriteOutcome>;
  /**
   * Publish or unpublish a question category, while the row still holds the version it was read with. Its questions keep their own draft flags.
   * @param id - The category.
   * @param draft - Whether the category is a draft afterwards.
   * @param expectedVersion - The version the category was read with.
   * @returns `saved` with the new version, `changed` when the row was written since it was read, `notReady` with what a publish lacks, `forbidden`, `invalid`, or a failure.
   */
  setQuestionCategoryDraft(id: string, draft: boolean, expectedVersion: string): Promise<ContentWriteOutcome>;
  /**
   * Create a question category in the project: a draft, placed after every stored category (see {@link nextSortOrder}), with a generated external id.
   * @param fields - The category's editable fields.
   * @returns The new category's id; `forbidden`; `invalid` for a value the database does not take; or a failure.
   */
  createQuestionCategory(fields: QuestionCategoryFields): Promise<CreateCategoryOutcome>;
  /**
   * Set fields of a question category, while it still holds the version it was read with.
   * @param id - The category.
   * @param changes - The fields to set; one left out keeps its value.
   * @param expectedVersion - The version the category was read with.
   * @param options.confirmed - Whether the person confirmed that the change alters what stored answers mean. @default false
   * @returns `saved` with the new version, `changed` when the row was written since it was read, a {@link ContentPolicyRefusal}, `forbidden`, `invalid`, or a failure.
   */
  saveQuestionCategory(
    id: string,
    changes: Partial<QuestionCategoryFields>,
    expectedVersion: string,
    options?: { confirmed?: boolean }
  ): Promise<ContentWriteOutcome>;
  /**
   * Read every category of the project, drafts included, in their stored order.
   * @returns The categories, or a failure.
   */
  listQuestionCategories(): Promise<QuestionCategoriesOutcome>;
  /**
   * The order key that places a new row after every sibling: after every question of a category, or after every category of the project.
   * @param categoryId - The category whose questions are the siblings, or `null` for the project's categories.
   * @returns The key, or a failure.
   */
  nextSortOrder(categoryId: string | null): Promise<NextSortOrderOutcome>;
  /**
   * Create a question in the project: a draft with a generated external id.
   * @param fields - The question's editable fields; `category_id` and `type` are required.
   * @param options.after - The question of the same category to place it right after. @default the last one (see {@link nextSortOrder})
   * @returns The new question's id; `forbidden`; `invalid` for no category or type or a value the database does not take; or a failure.
   */
  createQuestion(fields: AdminQuestionFields, options?: { after?: string }): Promise<CreateQuestionOutcome>;
  /**
   * Set fields of a question, while it still holds the version it was read with. The draft flag, the external id and the id are never written.
   * @param id - The question.
   * @param changes - The fields to set; one left out keeps its value.
   * @param expectedVersion - The version the question was read with.
   * @param options.confirmed - Whether the person confirmed a change that alters what stored answers mean or rewords an answered question. @default false
   * @returns `saved` with the new version; `changed`; `answersInvalidated`; a {@link ContentPolicyRefusal}; `forbidden`; `invalid`; `not-found` when no row was updated; or a failure.
   */
  saveQuestion(
    id: string,
    changes: AdminQuestionFields,
    expectedVersion: string,
    options?: { confirmed?: boolean }
  ): Promise<SaveQuestionOutcome>;
  /**
   * Save the edits of several questions: all of them, or none.
   * @param edits - Each question once, with the version it was read with and the columns to write.
   * @param options.confirmed - Whether the person confirmed changes that alter what stored answers mean. @default false
   * @returns `saved` with the new version of each question by its id, or why none was saved, as of the first question refused.
   */
  saveQuestions(edits: ReadonlyArray<QuestionEdit>, options?: { confirmed?: boolean }): Promise<SaveQuestionsOutcome>;
  /**
   * Delete a question of the project. The answers to it go with it.
   * @param id - The question.
   * @returns `deleted`, `not-found` when no such question is visible, `forbidden`, or a failure.
   */
  deleteQuestion(id: string): Promise<DeleteOutcome>;
  /**
   * Delete a question category of the project. A category that still holds questions is refused by the database.
   * @param id - The category.
   * @returns `deleted`, `inUse` while questions belong to it, `not-found` when no such category is visible, `forbidden`, or a failure.
   */
  deleteQuestionCategory(id: string): Promise<DeleteCategoryOutcome>;
  /**
   * Store a new order of the project's categories and of every category's questions: all of it, or nothing. An order built from a view whose set is unchanged still lands after a concurrent reorder.
   * @param order - Every category of the project in its new order, each with every one of its questions' ids in their new order.
   * @param options.moved - The questions that the order puts in another category, each with the category it is moved from. @default none
   * @param options.confirmed - Whether the person confirmed that a move alters what stored answers mean. @default false
   * @returns `saved`; `stale` when the order and the moves do not name exactly the stored categories and questions; `unconfirmed`; `forbidden`; `invalid`; or a failure.
   */
  reorderQuestions(
    order: QuestionReorderPayload,
    options?: { moved?: ReadonlyArray<QuestionMove>; confirmed?: boolean }
  ): Promise<ReorderQuestionsOutcome>;
}

/** The outcome of reading every category and question of the project, drafts included, each list in its stored order. */
export type QuestionsAndCategoriesOutcome =
  | { type: 'success'; categories: Array<AdminQuestionCategoryRow>; questions: Array<AdminQuestionRow> }
  | { type: 'failure' };

/** The outcome of reading the answer counts. */
export type AnswerCountsOutcome = { type: 'success'; counts: AnswerCounts } | { type: 'failure' };

/** The answer counts of the project's questions, keyed by question id. A question with no entry has no answers. */
export type AnswerCounts = Map<string, AnswerTotal>;

/** How many candidates and organizations answered one question. */
export type AnswerTotal = { candidates: number; organizations: number };

/** The outcome of reading every category and question of the project for an export or an import, with how many of them carry an image. */
export type QuestionInterchangeRowsOutcome =
  | {
      type: 'success';
      categories: Array<QuestionCategoryInterchangeRow>;
      questions: Array<QuestionInterchangeRow>;
      imageCount: number;
    }
  | { type: 'failure' };

/** A question category as an export or an import reads it: every field the interchange maps, and its version, without its image. */
export type QuestionCategoryInterchangeRow = Omit<AdminQuestionCategoryInterchangeRow, 'image'>;

/** A question as an export or an import reads it: every field the interchange maps, the editor's fields and its version, without its image. */
export type QuestionInterchangeRow = Omit<AdminQuestionInterchangeRow, 'image'>;

/** The outcome of reading the external ids of the project's elections and constituencies. */
export type ScopeExternalIdsOutcome =
  | { type: 'success'; elections: Array<ScopeExternalIdRow>; constituencies: Array<ScopeExternalIdRow> }
  | { type: 'failure' };

/** A row of the project's elections or constituencies with its external id, which is null when it has none. */
export type ScopeExternalIdRow = { id: string; external_id: string | null };

/** One question the answer-fit check asks about: its external id and the type, choices and custom data it would have. A key left out stands for the stored value, a null for no value. */
export type AnswersFitItem = { external_id: string; type?: string; choices?: unknown; custom_data?: unknown };

/** The outcome of the answer-fit check: by question external id, whether every stored answer still fits. A question the project lacks has no entry. */
export type AnswersFitOutcome = { type: 'success'; fits: Record<string, boolean> } | { type: 'failure' };

/**
 * The outcome of an import. `imported`: the rows created and updated across both collections. `changed`: a row the import touches was written, or an external id it creates was taken, since the plan's versions were read. `answersInvalidated`: the import would make a stored answer invalid. `invalid`: a payload or a value the database does not take.
 */
export type ImportQuestionsOutcome =
  | { type: 'incomplete' }
  | { type: 'imported'; created: number; updated: number }
  | { type: 'changed' }
  | { type: 'answersInvalidated' }
  | AdminRefusal;

/** The outcome of reading one question, with the fields the editor writes, and its category. `not-found`: no such question is visible to the caller in this project. */
export type QuestionReadOutcome =
  | { type: 'success'; question: AdminQuestionEditorRow; category: AdminQuestionCategoryRow }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The outcome of reading one category with its questions in their stored order. `not-found`: no such category is visible to the caller in this project. */
export type QuestionCategoryReadOutcome =
  | { type: 'success'; category: AdminQuestionCategoryRow; questions: Array<AdminQuestionRow> }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The fields of a question category the admin edits. A null list means every election, constituency or entity type. */
export type QuestionCategoryFields = AdminQuestionCategoryFields;

/** The outcome of creating a question category: its id, a refusal for the caller or for a value the database does not take, or a failure. */
export type CreateCategoryOutcome = { type: 'created'; id: string } | AdminRefusal;

/** The outcome of reading every category of the project, drafts included, in their stored order. */
export type QuestionCategoriesOutcome =
  { type: 'success'; categories: Array<AdminQuestionCategoryRow> } | { type: 'failure' };

/** The outcome of computing the order key that places a new row after every sibling. */
export type NextSortOrderOutcome = { type: 'success'; sortOrder: number } | { type: 'failure' };

/** The outcome of creating a question: its id, a refusal for the caller or for a value the database does not take, or a failure. */
export type CreateQuestionOutcome = { type: 'created'; id: string } | AdminRefusal;

/**
 * The outcome of saving a question. `changed`: the row was written since it was read. `answersInvalidated`: the change would make a stored answer invalid. `invalid`: a value the database does not take. `not-found`: no such question is visible to the caller in this project.
 */
export type SaveQuestionOutcome =
  | { type: 'saved'; version: string }
  | ContentPolicyRefusal
  | { type: 'changed' }
  | { type: 'answersInvalidated' }
  | { type: 'not-found' }
  | AdminRefusal;

/** An edit of one question: the columns to write and the version it was read with. */
export type QuestionEdit = { id: string; changes: AdminQuestionFields; expectedVersion: string };

/** The outcome of saving several questions: as of saving one, with the new version of each by its id. */
export type SaveQuestionsOutcome =
  { type: 'saved'; versions: Readonly<Record<string, string>> } | Exclude<SaveQuestionOutcome, { type: 'saved' }>;

/** The outcome of deleting a question category. `inUse`: questions still belong to it. */
export type DeleteCategoryOutcome = DeleteOutcome | { type: 'inUse' };

/** A question that changes category, and the id of the category it is moved from. */
export type QuestionMove = { id: string; from: string };

/** The outcome of storing a new question order: `stale` when the categories or questions changed since the order was made, `unconfirmed` when a move alters what stored answers mean. */
export type ReorderQuestionsOutcome = { type: 'saved' } | { type: 'stale' } | { type: 'unconfirmed' } | AdminRefusal;
