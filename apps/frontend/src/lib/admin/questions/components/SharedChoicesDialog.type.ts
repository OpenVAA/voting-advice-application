import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';

/** Where an edit of a question's choices goes: to every question with the same choices, or to this one only. */
export type ChoiceSharing = 'all' | 'this';

export type SharedChoicesDialogProps = {
  /**
   * The other questions with the same choices.
   */
  peers: ReadonlyArray<ScaleQuestion>;
  /**
   * Called with the answer once the dialog has closed.
   */
  onChoose: (sharing: ChoiceSharing) => void;
};
