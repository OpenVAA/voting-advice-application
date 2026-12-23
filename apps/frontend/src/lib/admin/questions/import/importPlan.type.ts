import { SHARED_NOTICE_CODES } from '#lib/admin/collections/import/importPlan.type.ts';
import type {
  AdminQuestionEditorRow,
  BulkImportQuestionCategoryItem,
  BulkImportQuestionItem,
  InterchangeCategory,
  InterchangeQuestion,
  QuestionImportPatch,
  QuestionInterchange
} from '@openvaa/app-shared';
import type {
  ExportedReply as BaseExportedReply,
  ImportedReply as BaseImportedReply,
  ImportIssue as BaseImportIssue,
  ImportNotice as BaseImportNotice,
  ImportPlan as BaseImportPlan,
  ImportPlanRow as BaseImportPlanRow,
  ImportRowVersion as BaseRowVersion,
  ImportSummaryCounts,
  RefusedRow as BaseRefusedRow
} from '#lib/admin/collections/import/importPlan.type.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * What the question import adds to the shared import's contract: the snapshot of the stored rows, the answer counts and the server's verdicts its planner reads, the codes of its own rules, and the shared plan narrowed to categories and questions.
 */

/**
 * The stored rows an import is planned against, read in one go.
 * - `categories`: each category in its interchange form, with its row id, its version and its status.
 * - `questions`: each question in its interchange form, with the editor's row, which the editor's semantic and readiness rules read and whose `updated_at` is its version.
 * - `scope`: the uuid of each election and constituency by its external id.
 * - `unservedLocales`: the locales of stored text the snapshot leaves out because the project does not serve them.
 *
 * Every `updated_at` is the string exactly as PostgREST delivered it, never passed through `Date`, so the commit can compare it in SQL.
 */
export type ImportStoredSnapshot = {
  categories: Array<{ item: InterchangeCategory; id: string; updated_at: string; draft: boolean }>;
  questions: Array<{ item: InterchangeQuestion; editorRow: AdminQuestionEditorRow }>;
  scope: { elections: Record<string, string>; constituencies: Record<string, string> };
  unservedLocales?: Array<string>;
};

/**
 * The input of the planner.
 * - `patch`: the file read as a patch.
 * - `stored`: the stored rows.
 * - `counts`: the answer counts by question external id. A stored question the record lacks counts as uncounted (`null`), so a semantic change to it asks first.
 * - `answersFit`: the server's verdict by question external id on whether every stored answer still fits the question after the import; absent in the browser before the server check.
 * - `locales`: the project's locales, default first.
 * - `defaultLocale`: the locale a plain-text choice label is read in.
 */
export type PlanQuestionImportInput = {
  patch: QuestionImportPatch;
  stored: ImportStoredSnapshot;
  counts: Record<string, AnswerTotal | null>;
  answersFit?: Record<string, boolean>;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
};

/**
 * The issue codes the planner adds to the interchange codes.
 * - `not_ready`: a new row whose `draft` cell is `false` fails the readiness checks of publishing (`params.reasons`).
 * - `refused_answers`: the server reports that a stored answer would no longer fit the question.
 * - `min_above_max`, `ranking_ids_not_text`: the voter-safety rule refuses the question.
 *
 * A choice without a value answers the interchange code `missing_normalizable_value`, an empty number range or a flat scale `zero_value_range`.
 */
export const IMPORT_PLAN_ISSUE_CODES = [
  'not_ready',
  'refused_answers',
  'min_above_max',
  'ranking_ids_not_text'
] as const;

/** An issue code the planner adds. */
export type ImportPlanIssueCode = (typeof IMPORT_PLAN_ISSUE_CODES)[number];

/** One reason a row cannot be imported. */
export type ImportIssue = BaseImportIssue<ImportPlanIssueCode>;

/**
 * The notice codes the question import adds to the shared ones.
 * - `draftIgnored`: an updated row's `draft` cell differs from its stored status, which it keeps.
 * - `newDraftDefault`: a new row arrives as a draft because its `draft` cell is empty.
 * - `newPublished`: a new question is published; `whenClause` says whether voters see it at once or once its category is published.
 * - `categoryPublishes`: a new category is published, making `count` questions public.
 * - `autoCategory`, `autoCategoryNoMatch`: a question names a category the project lacks, which the import creates as a draft; with the closest existing external id, or none.
 * - `sortOrderAppended`, `sortOrderAppendedCategory`: a new row without a `sort_order` goes last in its category, or after the last category.
 */
export const QUESTION_NOTICE_CODES = [
  'draftIgnored',
  'newDraftDefault',
  'newPublished',
  'categoryPublishes',
  'autoCategory',
  'autoCategoryNoMatch',
  'sortOrderAppended',
  'sortOrderAppendedCategory'
] as const;

/** Every notice code of a question import's plan. */
export const IMPORT_NOTICE_CODES = [...SHARED_NOTICE_CODES, ...QUESTION_NOTICE_CODES] as const;

/** A notice code. */
export type ImportNoticeCode = (typeof IMPORT_NOTICE_CODES)[number];

/** One notice. */
export type ImportNotice = BaseImportNotice<ImportNoticeCode>;

/** The kind of a plan row: a category or question of the file, or a category the import creates because a question names it. */
export type ImportPlanRowKind = 'category' | 'question' | 'autoCategory';

/**
 * One row of a plan.
 * - `confirm`: for an update of an answered question whose change alters what its answers mean, the changes and the answer counts.
 * - `categoryExternalId`: a question's category after the import.
 */
export type ImportPlanRow = Omit<BaseImportPlanRow, 'kind' | 'issues' | 'notices' | 'confirm'> & {
  kind: ImportPlanRowKind;
  issues: Array<ImportIssue>;
  notices: Array<ImportNotice>;
  confirm?: { changes: Array<SemanticChange>; counts: AnswerTotal | null };
  categoryExternalId?: string;
};

/** The version a commit expects of one row it touches. */
export type ImportRowVersion = BaseRowVersion<'category' | 'question'>;

/** The values of a bulk import item made optional and clearable, as an update carries only what changes and `null` for a cleared value. */
type CommitItem<TItem extends { external_id: string }> = { external_id: string } & {
  [TKey in Exclude<keyof TItem, 'external_id'>]?: TItem[TKey] | null;
};

/** A category of a commit: a whole item for a create, `external_id` and the changed values for an update. */
export type ImportCommitCategoryItem = CommitItem<BulkImportQuestionCategoryItem>;

/** A question of a commit: a whole item for a create, `external_id` and the changed values for an update. */
export type ImportCommitQuestionItem = CommitItem<BulkImportQuestionItem>;

/** What a commit writes: the shared commit with the items of `bulk_import`, categories first. */
export type ImportCommit = {
  items: { question_categories: Array<ImportCommitCategoryItem>; questions: Array<ImportCommitQuestionItem> };
  versions: Array<ImportRowVersion>;
  confirmed: Array<string>;
};

/** The plan of an import. `summary.autoCategories` counts the categories the import creates because a question names them. */
export type ImportPlan = Omit<BaseImportPlan, 'rows' | 'fileNotices' | 'summary' | 'commit'> & {
  rows: Array<ImportPlanRow>;
  fileNotices: Array<ImportNotice>;
  summary: ImportSummaryCounts & { autoCategories: number };
  commit: ImportCommit | null;
};

/** A stored row the interchange format cannot carry. */
export type RefusedRow = BaseRefusedRow<'category' | 'question'>;

/** The reply of the `exportQuestions` action, with the two row counts. */
export type ExportedReply = BaseExportedReply<QuestionInterchange> & { categories: number; questions: number };

/**
 * The reply of the `checkImport` action: the stored rows the browser plans against, the answer counts by question external id (null for a question that could not be counted) and the database's verdict by external id on whether the stored answers still fit.
 */
export type CheckedReply = {
  type: 'checked';
  stored: ImportStoredSnapshot;
  counts: Record<string, AnswerTotal | null>;
  answersFit: Record<string, boolean>;
};

/** The reply of the `commitImport` action, with the categories created because a question names them and the questions created as drafts. */
export type ImportedReply = BaseImportedReply & { autoCategories: number; drafts: number };
