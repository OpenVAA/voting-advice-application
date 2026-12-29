import type {
  AdminQuestionEditorRow,
  InterchangeCategory,
  InterchangeQuestion,
  QuestionImportPatch
} from '@openvaa/app-shared';
import type { SemanticChange, WordingField } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * What the question import adds to the shared import's contract: the snapshot of the stored rows, the answer counts and the server's verdicts its planner reads, the codes of its own rules, and what a row that needs confirmation says.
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
 * What an import of questions reads of the stored categories and questions besides their items, in the items' order.
 * - `scope`, `counts`, `answersFit`: see {@link ImportStoredSnapshot} and {@link PlanQuestionImportInput}.
 * - `categories`: each category's row id and status.
 * - `editorRows`: each question as the editor's row.
 */
export type QuestionImportContext = Pick<PlanQuestionImportInput, 'counts' | 'answersFit'> &
  Pick<ImportStoredSnapshot, 'scope'> & {
    categories: ReadonlyArray<{ id: string; draft: boolean }>;
    editorRows: ReadonlyArray<AdminQuestionEditorRow>;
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
 * - `published_incomplete`: an updated row is published and would lack something it does not lack now (`params.reasons`).
 * - `refused_answers`: the server reports that a stored answer would no longer fit the question.
 * - `min_above_max`, `ranking_ids_not_text`: the voter-safety rule refuses the question.
 *
 * A choice without a value answers the interchange code `missing_normalizable_value`, an empty number range or a flat scale `zero_value_range`, a scale in no order `scale_not_monotonic`.
 */
export const IMPORT_PLAN_ISSUE_CODES = [
  'not_ready',
  'published_incomplete',
  'refused_answers',
  'min_above_max',
  'ranking_ids_not_text'
] as const;

/** An issue code the planner adds. */
export type ImportPlanIssueCode = (typeof IMPORT_PLAN_ISSUE_CODES)[number];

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

/** What the admin confirms of an updated question with answers, or of a category of such questions whose type changes: the changes that alter what the answers mean, the reworded texts, and the answer counts, `null` when they could not be read. */
export type QuestionConfirmation = {
  changes: Array<SemanticChange>;
  wording: Array<WordingField>;
  counts: AnswerTotal | null;
  /** How many questions the change goes to, which the counts are of together. @default 1 */
  questions?: number;
};
