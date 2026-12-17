import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { QuestionFormError, QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
import type { CategoryFormConstituency, CategoryFormElection } from './CategoryForm.type';

/**
 * The candidates' and parties' answers to a question, or `null` when they could not be counted.
 */
export type AnswerCounts = { candidates: number; parties: number } | null;

/**
 * What the editor page's `save` action last answered, as the page's `form` prop holds it.
 *
 * - `saved`: the new version, and the category the question moved to, if it did.
 * - `malformed`: a post no form of the editor could have sent.
 * - `invalid`: the field errors and the posted values.
 * - `changed`: the question was written since the page read it; the row and the counts as they now are.
 * - `confirm`: the save changes what stored answers mean and was not confirmed; the changes and the counts.
 * - `refused`: the reason the write was refused.
 */
export type QuestionFormActionResult =
  | { type: 'saved'; version: string; movedTo: string | null }
  | { type: 'malformed' }
  | { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel }
  | { type: 'changed'; current: AdminQuestionEditorRow; counts: AnswerCounts }
  | { type: 'confirm'; changes: Array<SemanticChange>; counts: AnswerCounts }
  | { type: 'refused'; reason: QuestionRefusal };

export type QuestionFormProps = Omit<SvelteHTMLElements['form'], 'children'> & {
  /**
   * Whether the form creates a new question or edits a stored one.
   */
  mode: 'new' | 'edit';
  /**
   * The question as the page loaded it, or `null` for a new one.
   */
  question: AdminQuestionEditorRow | null;
  /**
   * The project's question categories, in stored order.
   */
  categories: ReadonlyArray<AdminQuestionCategoryRow>;
  /**
   * How many answers candidates and parties have given to the question, or `null` when they could not be counted. Ignored for a new question.
   */
  counts: AnswerCounts;
  /**
   * The category a new question starts in, or `null` for none.
   */
  initialCategoryId: string | null;
  /**
   * The project's elections, in stored order.
   */
  elections: ReadonlyArray<CategoryFormElection>;
  /**
   * The project's constituencies, in stored order.
   */
  constituencies: ReadonlyArray<CategoryFormConstituency>;
  /**
   * What the page's `save` action last answered.
   */
  form: QuestionFormActionResult | null | undefined;
  /**
   * Called after Reload question has re-read the page's data.
   */
  onreload?: () => void;
  /**
   * The page's outcome message, such as the question saved, shown above Save question as a dismissible banner. The page announces it from a live region of its own, because the form is remounted with every new version.
   */
  status?: string;
  /**
   * What a dismissal of `status` hides, new per outcome so that an identical message from a later save shows again. @default `status`
   */
  statusKey?: unknown;
};
