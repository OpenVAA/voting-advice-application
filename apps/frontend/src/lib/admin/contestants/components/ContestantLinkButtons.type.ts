import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
import type { SubmitFunction } from '$app/forms';

export type ContestantLinkButtonsProps = {
  /** The contestant's type. */
  entityType: ServedEntityType;
  /** The account, with the kind of link it gets, or the invitation the link is for. */
  target: ContestantLinkTarget;
  /** The contestant's name, which the copy warning names. */
  contestantName: string;
  /** The id of the visible sentence that says why no link can be made; while it is set, both buttons are disabled and described by it. */
  noLinkReasonId?: string;
  /** The enhance callback of the send form. */
  submit: SubmitFunction;
  /** The prefix of the buttons' test ids: `-send-link` and `-copy-link`, or `-send-reset` and `-copy-reset` for a password reset. */
  testIdPrefix: string;
};
