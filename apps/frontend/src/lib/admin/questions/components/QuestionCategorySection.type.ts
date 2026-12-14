import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { QuestionListSection } from '../listModel.ts';

/** The answer counts of questions keyed by question id; a question with no entry has no count available. */
export type QuestionSectionCounts = Readonly<Record<string, { candidates: number; organizations: number }>>;

export type QuestionCategorySectionProps = SvelteHTMLElements['section'] & {
  /**
   * The category and the questions of it the list shows, as `buildQuestionList` makes them.
   */
  section: QuestionListSection;
  /**
   * Every question of the category whatever the filters, which the category's readiness and the questions' positions are read from. @default the section's questions
   */
  categoryQuestions?: ReadonlyArray<AdminQuestionRow>;
  /**
   * The answer counts by question id, or null when they could not be read.
   */
  counts: QuestionSectionCounts | null;
  /**
   * The category's actions, rendered at the end of its header band.
   */
  headerActions?: Snippet<[AdminQuestionCategoryRow]>;
  /**
   * A question's actions. When given, the table has an Actions column holding them.
   */
  rowActions?: Snippet<[AdminQuestionRow]>;
  /**
   * A question's name, in place of the plain name, such as a link to its editor.
   */
  nameCell?: Snippet<[AdminQuestionRow]>;
};
