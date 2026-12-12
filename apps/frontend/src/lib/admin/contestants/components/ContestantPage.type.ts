import type {
  ContestantAccountDetail,
  ContestantHistoryEntry,
  ContestantInvitationDetail,
  LocalizedString
} from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';

/** The fields of an entity the contestant page shows and edits. `version` is the row version every write of it carries. */
interface ContestantEntityFields {
  id: string;
  shortName: LocalizedString | null;
  /** The public address of the portrait, or null when there is none. */
  imageUrl: string | null;
  confirmed: boolean;
  externalId: string | null;
  version: string;
}

/** An entity as the contestant page shows it: a candidate with person names, or an organization with a localized name. */
export type ContestantEntityView =
  | ({ entityType: 'candidate'; firstName: string; lastName: string } & ContestantEntityFields)
  | ({ entityType: 'organization'; name: LocalizedString | null } & ContestantEntityFields);

/** A locale a localized name is edited in, with its name in its own language. */
export interface EditedLocale {
  code: string;
  name: string;
}

/** The account or the invitation a sign-in link is for. */
export type LinkTarget = { userId: string } | { invitationId: string };

export type AccountSummaryProps = SvelteHTMLElements['section'] & {
  /** The account. */
  account: ContestantAccountDetail;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** The full identifier, once revealed. */
  revealed?: string | null;
  /** The enhance callback of every form of the account. */
  submit: SubmitFunction;
};

export type InvitationListProps = SvelteHTMLElements['div'] & {
  /** The invitations of the contestant. */
  invitations: ReadonlyArray<ContestantInvitationDetail>;
  /** The registration code a reissue just made, shown until it is dismissed, or `null`. Bindable: dismissing it sets it to `null`. */
  issuedCode?: string | null;
  /** The contestant's name, which the copy-link warning names. */
  contestantName: string;
  /** The id of the address input of the new-invitation form, so the page can move focus to it. */
  inviteInputId: string;
  /** The enhance callback of every form of the list. */
  submit: SubmitFunction;
};

export type ContestantHistoryProps = SvelteHTMLElements['div'] & {
  /** The audit entries, newest first. */
  history: ReadonlyArray<ContestantHistoryEntry>;
  /** The type of the entity the entries were recorded on, which some action labels name. Default: `'organization'`. */
  entityType?: EntityType;
};

export type EntityFieldsFormProps = SvelteHTMLElements['form'] & {
  /** The entity as the page loaded it. */
  entity: ContestantEntityView;
  /** The locales a localized name is edited in. */
  locales: ReadonlyArray<EditedLocale>;
  /** Whether the last save was refused because the entity had changed. The page then passes the entity as it now is. */
  changed?: boolean;
  /** The enhance callback of the form. */
  submit: SubmitFunction;
};

export type CopyLinkDialogProps = {
  /** The account or the invitation the link is for. */
  target: LinkTarget;
  /** The contestant's name, which the warning names. */
  contestantName: string;
  /** The test id of the opening button; the dialog's parts carry it with a suffix. */
  'data-testid'?: string;
};
