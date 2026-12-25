import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';

export type CopyLinkDialogProps = {
  /** The contestant's type. */
  entityType: ServedEntityType;
  /** The account, with the kind of link it gets, or the invitation the link is for. */
  target: ContestantLinkTarget;
  /** The contestant's name, which the warning names. */
  contestantName: string;
  /** The id of the visible sentence that says why no link can be made; while it is set, the opening button is disabled and described by it. */
  noLinkReasonId?: string;
  /** The test id of the opening button; the dialog's parts carry it with a suffix. */
  'data-testid'?: string;
};
