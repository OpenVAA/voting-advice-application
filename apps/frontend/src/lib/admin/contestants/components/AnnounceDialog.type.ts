import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantTarget } from '../contestantTargets';

export type AnnounceDialogProps = {
  /** The contestants' type. */
  type: ServedEntityType;
  /** The contestants whose invited people are told. */
  targets: ReadonlyArray<ContestantTarget>;
  /** Called after every message was sent or tried, with the sentence that says how many. */
  onDone: (message: string) => void;
};
