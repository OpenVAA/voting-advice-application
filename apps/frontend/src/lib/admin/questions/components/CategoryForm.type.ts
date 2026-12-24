import type { AdminQuestionCategoryRow, LocalizedString } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { CategoryFormError, CategoryFormValues } from '#lib/admin/questions/categoryForm.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';

/**
 * One election a category's scope is chosen from.
 */
export type CategoryFormElection = {
  /**
   * The election's id, which the form posts.
   */
  id: string;
  /**
   * The election's name in the UI locale.
   */
  name: string;
};

/**
 * One constituency a category's scope is chosen from.
 */
export type CategoryFormConstituency = {
  /**
   * The constituency's id, which the form posts.
   */
  id: string;
  /**
   * The constituency's name in the UI locale.
   */
  name: string;
};

/**
 * What the page's `save` action last answered, as the page's `form` prop holds it.
 */
export type CategoryFormActionResult =
  | { type: 'invalid'; errors: Array<CategoryFormError>; values: CategoryFormValues }
  | { type: 'changed'; current: AdminQuestionCategoryRow }
  | { type: 'saved'; version: string }
  | { type: 'confirm'; total: number | null }
  | { type: 'notReady'; reasons: Array<ReadinessReason>; questionNames: Record<string, LocalizedString | null> }
  | { type: 'refused'; reason: string }
  | { type: 'error'; error: string }
  | null
  | undefined;

export type CategoryFormProps = Omit<SvelteHTMLElements['form'], 'children'> & {
  /**
   * Whether the form creates a new category or edits a stored one.
   */
  mode: 'new' | 'edit';
  /**
   * The category as the page loaded it. Required when `mode` is `edit`.
   */
  category?: AdminQuestionCategoryRow | null;
  /**
   * How many candidate and party answers the category's questions have, or null when that could not be read. @default null
   */
  answerTotal?: number | null;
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
  form?: CategoryFormActionResult;
  /**
   * The page's outcome, shown above Save category as a dismissible copy. The page announces it from a live region of its own.
   */
  status?: FormStatus;
};
