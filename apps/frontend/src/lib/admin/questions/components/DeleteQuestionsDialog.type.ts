import type { QuestionListRow } from '../listModel.ts';

export type DeleteQuestionsDialogProps = {
  /**
   * Called once a question has been deleted or unpublished, with what was done.
   */
  onDone: (text: string) => Promise<void>;
  /**
   * Called when some of several questions could not be deleted.
   */
  onFailed: (text: string) => Promise<void>;
  /**
   * Called with the first of the questions once the dialog has closed, however it closed, to place the focus.
   */
  onClose: (row: QuestionListRow) => void;
};
