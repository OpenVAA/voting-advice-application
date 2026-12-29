import type { ContestantInvitationDetail, ServedEntityType } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ContestantFormSend } from '../contestantWrite.type';
import type { InvitationMode } from '../invitationModes';

export type InvitationListProps = SvelteHTMLElements['div'] & {
  contestant: { type: ServedEntityType; id: string };
  /** The invitations of the contestant. */
  invitations: ReadonlyArray<ContestantInvitationDetail>;
  /** The ways of inviting that the project allows. */
  modes: ReadonlyArray<InvitationMode>;
  /** The registration code just made, shown until it is dismissed, or `null`. Bindable: dismissing it sets it to `null`. */
  issuedCode?: string | null;
  /** The contestant's name, which the copy-link warning names. */
  contestantName: string;
  /** The id of the address input of the new-invitation form, so the page can move focus to it. */
  inviteInputId: string;
  /** The id of the read-only field that shows an issued registration code, so the page can move focus to it. */
  issuedCodeInputId: string;
  /** The id of the visible sentence that says why no sign-in link can be made; while it is set, the buttons that send or copy one are disabled and described by it. */
  noLinkReasonId?: string;
  /** Gives each form its Command, and the page the outcome. */
  send: ContestantFormSend;
};
