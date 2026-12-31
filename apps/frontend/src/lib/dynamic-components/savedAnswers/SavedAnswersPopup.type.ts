import type { ModalProps } from '#lib/components/modal/index.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';

export type SavedAnswersPopupProps = Partial<ModalProps> & {
  /**
   * The voter context, passed as a property because the popup queue renders its popups outside the Voter App.
   */
  voterContext: VoterContext;
  /**
   * Called, once the dialog has closed, when the voter chooses to clear the answers.
   */
  onClear: () => void;
};
