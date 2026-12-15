import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { Snippet } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { QuestionListSection } from '../listModel.ts';

/** The answer counts of questions keyed by question id; a question with no entry has no count available. */
export type QuestionSectionCounts = Readonly<Record<string, { candidates: number; organizations: number }>>;

/** A direction of a reorder move. */
export type ReorderDirection = 'up' | 'down';

/** What a section needs in reorder mode: its place among the categories, its questions' order, the moves and the drag attachments. */
export type QuestionSectionReorder = {
  /**
   * The category's 0-based position among the categories.
   */
  index: number;
  /**
   * How many categories there are.
   */
  count: number;
  /**
   * The ids of the category's questions in their current order, which the rows follow.
   */
  questionOrder: ReadonlyArray<string>;
  /**
   * Called with the direction of the category's Move up or Move down.
   */
  onmoveCategory: (direction: ReorderDirection) => void;
  /**
   * Called with a question and the direction of its Move up or Move down.
   */
  onmoveQuestion: (questionId: string, direction: ReorderDirection) => void;
  /**
   * The drag attachment of the category's handle.
   */
  categoryHandle?: Attachment<HTMLElement>;
  /**
   * The drag attachment of a question's handle.
   */
  questionHandle?: (id: string) => Attachment<HTMLElement>;
  /**
   * The drop-zone attachment of the category's questions, set on the region around the table.
   */
  questionZone?: Attachment<HTMLElement>;
  /**
   * The question being dragged, which is dimmed.
   */
  draggingQuestionId?: string;
  /**
   * The gap among the questions where a drop would land, 0 being before the first, which shows the insertion cue.
   */
  questionGap?: number;
  /**
   * Whether every move is disabled, such as while the order is being saved.
   */
  disabled: boolean;
};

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
   * The category's actions, rendered at the end of its header band. Not rendered in reorder mode.
   */
  headerActions?: Snippet<[AdminQuestionCategoryRow]>;
  /**
   * A question's actions. When given, and not in reorder mode, the table has an Actions column holding them.
   */
  rowActions?: Snippet<[AdminQuestionRow]>;
  /**
   * The action of an empty category, given the category, rendered below the sentence saying it has no questions. Not rendered in reorder mode.
   */
  emptyAction?: Snippet<[AdminQuestionCategoryRow]>;
  /**
   * A question's name, in place of the plain name, such as a link to its editor.
   */
  nameCell?: Snippet<[AdminQuestionRow]>;
  /**
   * Reorder mode: when given, the header holds the category's reorder controls before its heading, the table has no Actions column, the rows follow `questionOrder` and each # cell holds the question's reorder controls.
   */
  reorder?: QuestionSectionReorder;
};
