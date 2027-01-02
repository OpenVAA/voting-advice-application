import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';

export type CopyLinkDialogProps = {
  contestant: { type: ServedEntityType; id: string };
  /** The account, with the kind of link it gets, or the invitation the link is for. */
  target: ContestantLinkTarget;
  /** The contestant's name, which the warning names. */
  contestantName: string;
  /** The prefix of the test ids of the dialog and its parts. */
  'data-testid'?: string;
};
