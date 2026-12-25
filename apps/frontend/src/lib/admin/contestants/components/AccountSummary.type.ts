import type { ContestantAccountDetail, PersonalIdentifierKind, ServedEntityType } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';

export type AccountSummaryProps = SvelteHTMLElements['section'] & {
  /** The contestant's type. */
  entityType: ServedEntityType;
  /** The account. */
  account: ContestantAccountDetail;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** The full identifier and the personal identifiers the identity provider gave, once revealed. */
  revealed?: { value: string | null; personal_identifiers: Partial<Record<PersonalIdentifierKind, string>> };
  /** The id of the visible sentence that says why no link can be made; while it is set, the buttons that send or copy one are disabled and described by it. */
  noLinkReasonId?: string;
  /** The enhance callback of every form of the account. */
  submit: SubmitFunction;
};
