export type DeleteQuestionsDialogProps = {
  /**
   * Called once a question has been deleted or unpublished, with what was done and the category the questions were in.
   */
  onDone: (text: string, categoryId: string) => Promise<void>;
  /**
   * Called when some of several questions could not be deleted.
   */
  onFailed: (text: string) => Promise<void>;
};
