import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { MailingPreviewSchema, MailingStartSchema, MailingTestSchema } from './mailing.schema';
import { NotifyReplySchema } from './nominationReview.schema';
import { StoredImageSchema } from './storedImage.schema';

/**
 * The answers an administrator's contestant management reads: the answers of the `contestant-admin` Edge Function (`apps/supabase/supabase/functions/contestant-admin/contract.ts`), the replies of the admin write RPCs and the entity row the admin page edits.
 *
 * The shapes of the `list` and `account` answers are stated here alone: the function passes the JSON of their SQL functions through as it is.
 *
 * Every object is strict at its own level, because strictness does not descend: a key the producer adds without this file following is a refused answer rather than a silently dropped field.
 */

/** The reasons a `contestant-admin` operation refuses, as the function's contract names them. */
export const CONTESTANT_ADMIN_REFUSALS = [
  'in-use',
  'placeholder',
  'privileged',
  'suspended',
  'throttled',
  'no-address',
  'not-found',
  'not-ready',
  'changed',
  'empty',
  'limit',
  'inactive'
] as const;

/** A refusal reason of a `contestant-admin` operation. */
export type ContestantAdminRefusal = (typeof CONTESTANT_ADMIN_REFUSALS)[number];

/** The account states a contestant is listed and filtered by: no account and no open invitation, an open invitation, an account that signs in by email, an account an identity provider made. */
export const CONTESTANT_ACCOUNT_STATES = ['none', 'invited', 'email', 'identity-provider'] as const;

/** A contestant's account state. */
export type ContestantAccountState = (typeof CONTESTANT_ACCOUNT_STATES)[number];

/** The times since the last sign-in a contestant list is filtered by: no account has signed in, or the last one did within seven days, more than seven or more than thirty days ago. */
export const CONTESTANT_LAST_SIGN_INS = ['never', 'last-7-days', 'over-7-days', 'over-30-days'] as const;

/** A time since the last sign-in of a contestant. */
export type ContestantLastSignIn = (typeof CONTESTANT_LAST_SIGN_INS)[number];

/** How a contestant list is filtered by the opinion questions the contestants are asked: some are unanswered, or all are. */
export const CONTESTANT_UNANSWERED = ['any', 'all'] as const;

/** How many of a contestant's opinion questions are unanswered. */
export type ContestantUnanswered = (typeof CONTESTANT_UNANSWERED)[number];

/** The actions the administrator audit log records, as its `action` check constraint lists them. */
export const CONTESTANT_AUDIT_ACTIONS = [
  'entity.update',
  'entity.confirm',
  'entity.unconfirm',
  'entity.image',
  'address.change',
  'link.send',
  'link.copy',
  'invitation.reissue',
  'invitation.address',
  'invitation.create',
  'invitation.announce',
  'mail.send',
  'editor.detach',
  'identifier.reveal',
  'answers.write',
  'nominations.write',
  'profile.write',
  'nomination.confirm',
  'nomination.unconfirm',
  'nomination.symbol',
  'nomination.parent',
  'nomination.merge',
  'nomination.delete',
  'entity.create',
  'entity.delete',
  'name.reject',
  'name.approve'
] as const;

/** An action of the administrator audit log. */
export type ContestantAuditAction = (typeof CONTESTANT_AUDIT_ACTIONS)[number];

/** One account of a list row. `email` is null for a placeholder address, `masked_identifier` when the account has no identifier. */
const ContestantListAccountSchema = z.strictObject({
  user_id: z.string(),
  email: z.string().nullable(),
  masked_identifier: z.string().nullable()
});

/** One nomination of a list row. `parent_name` is the party's name for a candidate and the alliance's for a party. */
const ContestantListNominationSchema = z.strictObject({
  election_id: z.string(),
  election_symbol: z.string().nullable(),
  parent_name: LocalizedStringSchema.nullable(),
  constituency_name: LocalizedStringSchema.nullable(),
  confirmed: z.boolean()
});

/** One row of the contestant list. A candidate carries `first_name` and `last_name`, an organization `name`. */
const ContestantListRowSchema = z.strictObject({
  id: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  name: LocalizedStringSchema.nullable(),
  short_name: LocalizedStringSchema.nullable(),
  confirmed: z.boolean(),
  external_id: z.string(),
  updated_at: z.string(),
  account_state: z.enum(CONTESTANT_ACCOUNT_STATES),
  account_count: z.number().int().nonnegative(),
  accounts: z.array(ContestantListAccountSchema),
  nominations: z.array(ContestantListNominationSchema)
});

/** The answer of `list`: one page of rows, the total over every page, and the elections, constituencies and, for candidates, parties the filters offer. */
export const ContestantListPageSchema = z.strictObject({
  total: z.number().int().nonnegative(),
  rows: z.array(ContestantListRowSchema),
  elections: z.array(
    z.strictObject({ id: z.string(), name: LocalizedStringSchema.nullable(), sort_order: z.number().nullable() })
  ),
  constituencies: z.array(
    z.strictObject({ id: z.string(), name: LocalizedStringSchema.nullable(), election_ids: z.array(z.string()) })
  ),
  organizations: z.array(z.strictObject({ id: z.string(), name: LocalizedStringSchema.nullable() }))
});

/** The answer of `matches`: the ids of everyone a search of the list finds, on every page. */
export const ContestantMatchesSchema = z.strictObject({ ids: z.array(z.string()) });

/** What names a contestant: the names of its type, null those of the other, and the external id. */
export const ContestantNameRowSchema = ContestantListRowSchema.pick({
  id: true,
  first_name: true,
  last_name: true,
  name: true,
  short_name: true,
  external_id: true
});

/** One account in the support summary. `privileged` marks an account holding a grant beyond editing this project's contestants, to which links and changes are refused. */
const ContestantAccountDetailSchema = z.strictObject({
  user_id: z.string(),
  email: z.string().nullable(),
  email_confirmed: z.boolean(),
  password_set: z.boolean(),
  sign_in_method: z.enum(['email', 'identity-provider']),
  last_sign_in_at: z.string().nullable(),
  preferred_locale: z.string().nullable(),
  masked_identifier: z.string().nullable(),
  privileged: z.boolean()
});

/** The states of an invitation in the support summary. A `suspended` invitation is open but not honoured, because the project does not allow its way of registering or the Contestant App is closed. */
export const CONTESTANT_INVITATION_STATES = ['open', 'suspended', 'claimed', 'expired'] as const;

/** One invitation in the support summary. */
const ContestantInvitationDetailSchema = z.strictObject({
  id: z.string(),
  kind: z.enum(['email', 'code']),
  email: z.string().nullable(),
  state: z.enum(CONTESTANT_INVITATION_STATES),
  created_at: z.string(),
  expires_at: z.string().nullable()
});

/** One audit entry in the support summary: what was done, to which fields, what it concerned beside them, when and by whom. `action` is kept as text so an action this file does not list yet still shows. */
const ContestantHistoryEntrySchema = z.strictObject({
  action: z.string(),
  fields: z.array(z.string()),
  details: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  actor_email: z.string().nullable()
});

/** The answer of `account`: an entity's accounts, invitations and history. */
export const ContestantAccountSummarySchema = z.strictObject({
  accounts: z.array(ContestantAccountDetailSchema),
  invitations: z.array(ContestantInvitationDetailSchema),
  history: z.array(ContestantHistoryEntrySchema)
});

/** The kinds of personal identifier an identity provider gives and the project keeps: the database's `identity_identifier_kind` without `identity_code`, which is never kept. The frontend's unit tests hold this list to that. */
export const PERSONAL_IDENTIFIER_KINDS = ['birth_date', 'other'] as const;
/** One of {@link PERSONAL_IDENTIFIER_KINDS}. */
export type PersonalIdentifierKind = (typeof PERSONAL_IDENTIFIER_KINDS)[number];

/** The answer of `reveal`: the full identifier, or null when the account has none, and the personal identifiers its identity provider gave, by kind. */
export const ContestantIdentifierRevealSchema = z.strictObject({
  value: z.string().nullable(),
  personal_identifiers: z.partialRecord(z.enum(PERSONAL_IDENTIFIER_KINDS), z.string())
});

/** The answer of `change-address`: the address now set, whether a notice could not be mailed and whether the change could not be recorded in the audit log. The change stands either way. */
export const ContestantAddressChangeSchema = z.strictObject({
  email: z.string(),
  notice_failed: z.boolean(),
  audit_failed: z.boolean()
});

/** The mail a link is: a recovery link, which sets a new password, or a sign-in link. An invitation only gets a sign-in link. */
export const CONTESTANT_LINK_MAILS = ['recovery', 'sign-in'] as const;

const ContestantLinkMailSchema = z.enum(CONTESTANT_LINK_MAILS);

/** The answer of `send-link`. */
export const ContestantLinkSentSchema = z.strictObject({ mail: ContestantLinkMailSchema });

/** The answer of `copy-link`: the link, given once and stored nowhere. */
export const ContestantLinkCopySchema = z.strictObject({ mail: ContestantLinkMailSchema, link: z.string() });

/** The result schema of each `contestant-admin` operation. */
export const CONTESTANT_ADMIN_RESULT_SCHEMAS = {
  list: ContestantListPageSchema,
  matches: ContestantMatchesSchema,
  account: ContestantAccountSummarySchema,
  reveal: ContestantIdentifierRevealSchema,
  'change-address': ContestantAddressChangeSchema,
  'send-link': ContestantLinkSentSchema,
  'copy-link': ContestantLinkCopySchema,
  notify: NotifyReplySchema,
  announce: MailingStartSchema,
  'mailing-preview': MailingPreviewSchema,
  'mailing-test': MailingTestSchema,
  'mailing-start': MailingStartSchema
} as const;

/** A `contestant-admin` operation's name. */
export type ContestantAdminOperation = keyof typeof CONTESTANT_ADMIN_RESULT_SCHEMAS;

/**
 * The envelope of an operation's 200 answer: `{ ok: true, result }` or `{ ok: false, refused }`. The result is validated by the operation's own schema in {@link CONTESTANT_ADMIN_RESULT_SCHEMAS} once the envelope has said it is there.
 *
 * A fixed error (`{ error }`) never reaches it: the function answers one with a non-2xx status, which the client delivers as an invocation error.
 */
export const ContestantAdminEnvelopeSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), result: z.unknown() }),
  z.strictObject({ ok: z.literal(false), refused: z.enum(CONTESTANT_ADMIN_REFUSALS) })
]);

/** The reply of `update_entity_properties`, the one writer of an entity's properties: the row's version after the call and the columns the call set, as stored. */
export const AdminEntityUpdateReplySchema = z.strictObject({
  updated_at: z.string().min(1),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  name: LocalizedStringSchema.nullable().optional(),
  short_name: LocalizedStringSchema.nullable().optional(),
  image: z.json().optional(),
  color: z.json().optional(),
  confirmed: z.boolean().optional()
});

/** The reply of `admin_replace_invitation` and `admin_create_invitation`: the new invitation, and its code once when it is a code invitation. */
export const AdminInvitationReplySchema = z.strictObject({
  invitation_id: z.string(),
  code: z.string().nullable()
});

/** The columns the admin page reads of every entity it edits. `updated_at` is the version every write of the row carries. */
const AdminEntityRowBase = {
  id: z.string(),
  short_name: LocalizedStringSchema.nullable(),
  image: StoredImageSchema.nullable(),
  confirmed: z.boolean(),
  external_id: z.string(),
  updated_at: z.string().min(1)
};

/** A candidate row as the admin page reads it. */
export const AdminCandidateRowSchema = z.strictObject({
  ...AdminEntityRowBase,
  first_name: z.string(),
  last_name: z.string()
});

/** An organization row as the admin page reads it. */
export const AdminOrganizationRowSchema = z.strictObject({
  ...AdminEntityRowBase,
  name: LocalizedStringSchema.nullable()
});

/** The answer of `list`. */
export type ContestantListPage = z.infer<typeof ContestantListPageSchema>;
/** One row of the contestant list. */
export type ContestantListRow = z.infer<typeof ContestantListRowSchema>;
/** What names a contestant. */
export type ContestantNameRow = z.infer<typeof ContestantNameRowSchema>;
/** One nomination of a list row. */
export type ContestantListNomination = z.infer<typeof ContestantListNominationSchema>;
/** The answer of `account`. */
export type ContestantAccountSummary = z.infer<typeof ContestantAccountSummarySchema>;
/** One account in the support summary. */
export type ContestantAccountDetail = z.infer<typeof ContestantAccountDetailSchema>;
/** One invitation in the support summary. */
export type ContestantInvitationDetail = z.infer<typeof ContestantInvitationDetailSchema>;
/** One audit entry in the support summary. */
export type ContestantHistoryEntry = z.infer<typeof ContestantHistoryEntrySchema>;
/** The mail a link is. */
export type ContestantLinkMail = z.infer<typeof ContestantLinkMailSchema>;
/** The result of each `contestant-admin` operation. */
export type ContestantAdminResults = {
  [TOperation in ContestantAdminOperation]: z.infer<(typeof CONTESTANT_ADMIN_RESULT_SCHEMAS)[TOperation]>;
};
/** A candidate row as the admin page reads it. */
export type AdminCandidateRow = z.infer<typeof AdminCandidateRowSchema>;
/** An organization row as the admin page reads it. */
export type AdminOrganizationRow = z.infer<typeof AdminOrganizationRowSchema>;
