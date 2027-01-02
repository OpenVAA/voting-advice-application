import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { QuestionEditorReplyBody } from '#lib/admin/questions/questionEditorReply.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { CategoryFormConstituency, CategoryFormElection } from './CategoryForm.type';

/**
 * What the last save answered, as the page's `form` prop holds it.
 */
export type QuestionFormActionResult = QuestionEditorReplyBody;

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
   * How many answers candidates and organizations have given to the question, or `null` when they could not be counted. Ignored for a new question.
   */
  counts: AnswerTotal | null;
  /**
   * The project's other scale questions, whose choices can be used in this one or changed with its.
   */
  scaleQuestions: ReadonlyArray<ScaleQuestion>;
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
   * What the last save answered.
   */
  form: QuestionFormActionResult | null | undefined;
  /**
   * Called after Reload question has re-read the page's data.
   */
  onreload?: () => void;
  /**
   * The page's outcome, such as the question saved, shown above Save question as a dismissible banner. The page announces it from a live region of its own, because the form is remounted with every new version.
   */
  status?: FormStatus;
};
