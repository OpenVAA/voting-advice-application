import type { ServedEntityType } from '@openvaa/app-shared';

export type AnnounceDialogProps = {
  /** The contestants' type. */
  type: ServedEntityType;
  /** The contestants whose invited people are told. */
  ids: ReadonlyArray<string>;
  /** Called once the message is being sent, with the sentence that says to how many addresses. */
  onDone: (message: string) => void;
};
