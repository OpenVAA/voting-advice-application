import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';

export type MoveQuestionsDialogProps = {
  /**
   * The categories to choose from, in order.
   */
  categories: ReadonlyArray<AdminQuestionCategoryRow>;
  /**
   * Called with the questions and the category chosen for them, once the dialog has closed.
   */
  onMove: (ids: ReadonlyArray<string>, categoryId: string) => void;
  /**
   * Add a category by its name in the project's default language.
   * @returns The id of the category, or the sentence saying why it was not added.
   */
  onCreateCategory: (name: string, ids: ReadonlyArray<string>) => Promise<{ id: string } | { error: string }>;
};
