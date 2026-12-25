import type { ServedEntityType } from '@openvaa/app-shared';

export type CodesDialogProps = {
  /** The contestants' type. */
  type: ServedEntityType;
  /** The contestants to make codes for. */
  ids: ReadonlyArray<string>;
  /** Called after every contestant was handled and the file was downloaded, with the sentence that says so. */
  onDone: (message: string) => void;
};
