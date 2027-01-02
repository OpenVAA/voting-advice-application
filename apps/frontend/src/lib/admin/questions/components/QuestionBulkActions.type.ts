import type { RowSelection } from '#lib/admin/components/selection/index.ts';
import type { QuestionListRow } from '../listModel.ts';

export type QuestionBulkActionsProps = {
  /**
   * The selected questions.
   */
  selection: RowSelection<QuestionListRow>;
  /**
   * Publish the questions, or make them drafts again.
   */
  onSetDraft: (rows: ReadonlyArray<QuestionListRow>, draft: boolean) => Promise<void>;
  /**
   * Called to move the questions to a category.
   */
  onMove: (rows: ReadonlyArray<QuestionListRow>) => void;
  /**
   * Called to ask whether to delete the questions.
   */
  onDelete: (rows: ReadonlyArray<QuestionListRow>) => void;
};
