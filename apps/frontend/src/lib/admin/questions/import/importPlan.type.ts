import type {
  AdminQuestionEditorRow,
  BulkImportQuestionCategoryItem,
  BulkImportQuestionItem,
  ImportSource,
  InterchangeCategory,
  InterchangeIssue,
  InterchangeQuestion,
  LocalizedString,
  QuestionImportPatch,
  QuestionInterchange
} from '@openvaa/app-shared';
import type { FieldChange } from '#lib/admin/questions/import/fieldChanges.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * The contract of the question import's planner: what it reads (a patch, a snapshot of the stored rows, answer counts and the server's verdicts) and what it answers (one outcome per row, the notices, the confirmation set and the commit with its row versions). The browser's preview, the server's check and commit actions and the dialog's components share these types.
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

/**
 * One reason a row cannot be imported: an interchange issue, or one of the planner's own. `path` is the JSON path of the value (`[collection, position, …keys]`) or of the item alone when the offending value is stored; `row` and `column` locate it in a table file.
 */
export type ImportIssue =
  | InterchangeIssue
  | {
      code: ImportPlanIssueCode;
      path: ReadonlyArray<string | number>;
      row?: number;
      column?: string;
      params?: Record<string, unknown>;
    };

/**
 * The notice codes of a plan. Notices never block a commit.
 * - `emptyOverStored`: an empty cell over a non-empty stored value that the clear token could remove.
 * - `draftIgnored`: an updated row's `draft` cell differs from its stored status, which it keeps.
 * - `newDraftDefault`: a new row arrives as a draft because its `draft` cell is empty.
 * - `newPublished`: a new question is published; `whenClause` says whether voters see it at once or once its category is published.
 * - `categoryPublishes`: a new category is published, making `count` questions public.
 * - `autoCategory`, `autoCategoryNoMatch`: a question names a category the project lacks, which the import creates as a draft; with the closest existing external id, or none.
 * - `unservedLocales`: the file has text in locales the project does not serve (file-level).
 * - `storedUnservedLocales`: stored text in locales the project does not serve, left out of the preview and kept by the commit (file-level).
 * - `sortOrderAppended`, `sortOrderAppendedCategory`: a new row without a `sort_order` goes last in its category, or after the last category.
 * - `digitsId`: a new external id of digits only differs from a stored one only by leading zeros.
 * - `decimalComma`, `scientificId`: a spreadsheet rewrote a number or an external id.
 * - `clearOnEmptyStored`: the clear token on a value that is already empty.
 */
export const IMPORT_NOTICE_CODES = [
  'emptyOverStored',
  'draftIgnored',
  'newDraftDefault',
  'newPublished',
  'categoryPublishes',
  'autoCategory',
  'autoCategoryNoMatch',
  'unservedLocales',
  'storedUnservedLocales',
  'sortOrderAppended',
  'sortOrderAppendedCategory',
  'digitsId',
  'decimalComma',
  'scientificId',
  'clearOnEmptyStored'
] as const;

/** A notice code. */
export type ImportNoticeCode = (typeof IMPORT_NOTICE_CODES)[number];

/** One notice, with the values its message needs and, in a table file, the column it concerns. */
export type ImportNotice = { code: ImportNoticeCode; params: Record<string, unknown>; column?: string };

/** The kind of a plan row: a category or question of the file, or a category the import creates because a question names it. */
export type ImportPlanRowKind = 'category' | 'question' | 'autoCategory';

/** What the import does with a row. */
export type ImportOutcome = 'create' | 'update' | 'unchanged' | 'error';

/**
 * One row of a plan.
 * - `kind`, `externalId`: what the row is.
 * - `source`: where it came from in the file; absent for an auto-created category.
 * - `outcome`: exactly one of error, create, update or unchanged.
 * - `changes`: the field-level changes; for a create, every value it sets.
 * - `issues`: why it cannot be imported, non-empty exactly when the outcome is `error`.
 * - `notices`: what the admin should know about it.
 * - `confirm`: for an update of an answered question whose change alters what its answers mean, the changes and the answer counts.
 * - `names`: the name in the file and the stored name, for the row's title.
 * - `categoryExternalId`: a question's category after the import.
 */
export type ImportPlanRow = {
  kind: ImportPlanRowKind;
  externalId: string;
  source?: ImportSource;
  outcome: ImportOutcome;
  changes: Array<FieldChange>;
  issues: Array<ImportIssue>;
  notices: Array<ImportNotice>;
  confirm?: { changes: Array<SemanticChange>; counts: AnswerTotal | null };
  names: { file?: LocalizedString; stored?: LocalizedString };
  categoryExternalId?: string;
};

/** The version a commit expects of one row it touches: the stored `updated_at`, or `null` for an external id it creates, which must still be free. */
export type ImportRowVersion = { kind: 'category' | 'question'; external_id: string; updated_at: string | null };

/** The values of a bulk import item made optional and clearable, as an update carries only what changes and `null` for a cleared value. */
type CommitItem<TItem extends { external_id: string }> = { external_id: string } & {
  [TKey in Exclude<keyof TItem, 'external_id'>]?: TItem[TKey] | null;
};

/** A category of a commit: a whole item for a create, `external_id` and the changed values for an update. */
export type ImportCommitCategoryItem = CommitItem<BulkImportQuestionCategoryItem>;

/** A question of a commit: a whole item for a create, `external_id` and the changed values for an update. */
export type ImportCommitQuestionItem = CommitItem<BulkImportQuestionItem>;

/**
 * What a commit writes: the `bulk_import` items, categories first, with references as `{ external_id }` and never a project, a row id, an image or a version; the version of every row it touches; and the external ids of the answered questions whose semantic change the admin confirmed.
 */
export type ImportCommit = {
  items: { question_categories: Array<ImportCommitCategoryItem>; questions: Array<ImportCommitQuestionItem> };
  versions: Array<ImportRowVersion>;
  confirmed: Array<string>;
};

/**
 * The plan of an import.
 * - `rows`: auto-created categories first, then the file's categories and questions in file order.
 * - `fileNotices`: notices about the file as a whole.
 * - `absentCount`: stored categories and questions the file does not name, which the import leaves alone.
 * - `summary`: the counts of the preview's summary band; `update` includes the rows needing confirmation, `autoCategories` counts the categories the import creates because a question names them, `notices` counts every notice line, `errors` counts rows.
 * - `confirmSet`: the external ids of the questions needing confirmation.
 * - `commit`: what to write, or `null` when a row has an error or nothing would change.
 */
export type ImportPlan = {
  rows: Array<ImportPlanRow>;
  fileNotices: Array<ImportNotice>;
  absentCount: number;
  summary: {
    create: number;
    update: number;
    confirm: number;
    unchanged: number;
    errors: number;
    autoCategories: number;
    notices: number;
  };
  confirmSet: Array<string>;
  commit: ImportCommit | null;
};

/** A stored row the interchange format cannot carry, named by its kind, its row id and the issue's code. */
export type RefusedRow = { kind: 'category' | 'question'; id: string; code: string };

/**
 * The reply of the `exportQuestions` action: the interchange document, how many rows carry an image it leaves out, the locales of stored text it leaves out because the project does not serve them, the project's name (null when it cannot be read) and the two row counts.
 */
export type ExportedReply = {
  type: 'exported';
  document: QuestionInterchange;
  imageCount: number;
  unservedLocales: Array<string>;
  projectName: string | null;
  categories: number;
  questions: number;
};

/**
 * The reply of the `checkImport` action: the stored rows the browser plans against, the answer counts by question external id (null for a question that could not be counted) and the database's verdict by external id on whether the stored answers still fit.
 */
export type CheckedReply = {
  type: 'checked';
  stored: ImportStoredSnapshot;
  counts: Record<string, AnswerTotal | null>;
  answersFit: Record<string, boolean>;
};

/** The reply of the `commitImport` action: the rows created and updated, the categories created because a question names them and the questions created as drafts. */
export type ImportedReply = {
  type: 'imported';
  created: number;
  updated: number;
  autoCategories: number;
  drafts: number;
};
