import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantTarget } from '../contestantTargets';

export type CodesDialogProps = {
  /** The contestants' type. */
  type: ServedEntityType;
  /** The contestants to make codes for. */
  targets: ReadonlyArray<ContestantTarget>;
  /** Called after every contestant was handled and the file was downloaded, with the sentence that says so. */
  onDone: (message: string) => void;
};
