import type { ContestantAccountDetail, PersonalIdentifierKind, ServedEntityType } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ContestantFormSend } from '../contestantWrite.type';

export type AccountSummaryProps = SvelteHTMLElements['section'] & {
  contestant: { type: ServedEntityType; id: string };
  /** The account. */
  account: ContestantAccountDetail;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** The full identifier and the personal identifiers the identity provider gave, once revealed. Bindable: revealing them sets it. */
  revealed?: { value: string | null; personal_identifiers: Partial<Record<PersonalIdentifierKind, string>> };
  /** Whether the admin may remove the account's second sign-in step, which takes the permission `project.manage_editors`. */
  mayRemoveSecondFactor: boolean;
  /** The id of the visible sentence that says why no link can be made; while it is set, the buttons that send or copy one are disabled and described by it. */
  noLinkReasonId?: string;
  /** Gives each form its Command, and the page the outcome. */
  send: ContestantFormSend;
};
