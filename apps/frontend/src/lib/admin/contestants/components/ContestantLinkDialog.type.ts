import type { ServedEntityType } from '@openvaa/app-shared';

export type ContestantLinkDialogProps = {
  /** The type of the contestants the dialog is opened for. */
  type: ServedEntityType;
  /** Called with the sentence that says a link was sent, once the dialog has closed. */
  onSent: (message: string) => void;
};
