import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkTarget } from '#lib/api/adminWriter.ts';
import type { ContestantFormSend } from '../contestantWrite.type';

export type ContestantLinkButtonsProps = {
  contestant: { type: ServedEntityType; id: string };
  /** The account, with the kind of link it gets, or the invitation the link is for. */
  target: ContestantLinkTarget;
  /** The contestant's name, which the copy warning names. */
  contestantName: string;
  /** The id of the visible sentence that says why no link can be made; while it is set, both buttons are disabled and described by it. */
  noLinkReasonId?: string;
  /** Gives each form its Command, and the page the outcome. */
  send: ContestantFormSend;
  /** The prefix of the buttons' test ids: `-send-link` and `-copy-link`, or `-send-reset` and `-copy-reset` for a password reset. */
  testIdPrefix: string;
};
