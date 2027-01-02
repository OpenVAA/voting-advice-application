import type { AdminQuestionRow } from '@openvaa/app-shared';
import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';

/** What publishing or unpublishing a category answers when it was not done. */
type CategoryDraftRefusal = Exclude<
  Awaited<ReturnType<AdminCommands['setQuestionCategoryDraft']>>,
  { type: 'success' }
>;

/** What a category's dialog asks about. */
export type CategoryDialogKind = 'publish' | 'unpublish' | 'delete';

export type CategoryDialogsProps = {
  /**
   * Every question of each category by the category's id, whatever the list's filters.
   */
  questionsByCategory: ReadonlyMap<string, ReadonlyArray<AdminQuestionRow>>;
  /**
   * The name of the category with the id.
   */
  categoryName: (id: string) => string;
  /**
   * The text of a refusal to publish or unpublish the item named.
   */
  refusalOf: (result: CategoryDraftRefusal, item: string) => string;
  /**
   * Called once the category has been published, unpublished or deleted, with what was done.
   */
  onDone: (text: string) => Promise<void>;
  /**
   * Called when the category could not be deleted because it has questions.
   */
  onInUse: (id: string) => Promise<void>;
  /**
   * Called once a dialog has closed, however it closed, to place the focus.
   */
  onClose: (id: string) => void;
};
