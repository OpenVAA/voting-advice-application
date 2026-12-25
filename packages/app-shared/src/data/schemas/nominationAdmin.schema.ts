import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { VersionSchema } from './rowFragments.schema';

/**
 * What an administrator sends to set an entity's nominations and to invite its people, and the answers of the functions of `516-admin-nomination-rpcs.sql` and `523-admin-invitation-rpcs.sql` that write them.
 *
 * Every object is strict at its own level: an answer with a key that this file does not name is refused rather than silently cut.
 */

/** How an entity that can already be reached is treated when codes are made: left out, given a new code in place of its open ones, or given a further one. */
export const EXISTING_INVITATION_CHOICES = ['skip', 'replace', 'add'] as const;

/** One of {@link EXISTING_INVITATION_CHOICES}. */
export type ExistingInvitationChoice = (typeof EXISTING_INVITATION_CHOICES)[number];

/** The most entities one call makes codes for. */
export const MAX_INVITATION_CODES_PER_CALL = 1000;

/** The most entities one announcement names. */
export const MAX_ANNOUNCED_ENTITIES = 5000;

/** The longest election symbol the database stores. */
export const MAX_ELECTION_SYMBOL_LENGTH = 50;

/** The parent a nomination is given. `keep`: the one it has or asks for, in an edit alone. */
const NominationParentInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('keep') }),
  z.strictObject({ kind: z.literal('entity'), entity_type: z.enum(ENTITY_TYPE), entity_id: z.guid() })
]);

/** A nomination as an administrator sets it. Without `election_round`, a new one is for the election's current round and a stored one keeps its own. Without `confirmed`, a new one is unconfirmed and a stored one keeps what it has. `confirm_parents`: when it is confirmed, confirm the nominations above it and their entities too. */
export const NominationInputSchema = z.strictObject({
  election_id: z.guid(),
  constituency_id: z.guid(),
  election_round: z.number().int().positive().optional(),
  election_symbol: z.string().max(MAX_ELECTION_SYMBOL_LENGTH).nullable(),
  parent: NominationParentInputSchema,
  confirmed: z.boolean().optional(),
  confirm_parents: z.boolean().optional()
});

/** The answer of `admin_save_nomination`. `parents_created`: how many nominations of the entities above it were added. */
export const NominationSavedReplySchema = z.strictObject({
  id: z.string(),
  updated_at: VersionSchema,
  parents_created: z.number().int().nonnegative()
});

/** The answer of `admin_create_contestant`. The code is told here alone. */
export const ContestantCreatedReplySchema = z.strictObject({
  id: z.string(),
  updated_at: VersionSchema,
  code: z.string().nullable(),
  parents_created: z.number().int().nonnegative()
});

/** The answer of `admin_create_codes`: one entry per entity asked for, in that order. Only a `created` one has a code, which is told here alone. */
export const InvitationCodesReplySchema = z.array(
  z.discriminatedUnion('outcome', [
    z.strictObject({ id: z.string(), outcome: z.literal('created'), invitation_id: z.string(), code: z.string() }),
    z.strictObject({
      id: z.string(),
      outcome: z.enum(['account', 'invited', 'missing']),
      invitation_id: z.null(),
      code: z.null()
    })
  ])
);

/** The answer of `admin_invitation_counts`: of the entities asked for, how many there are, how many have an account, an open code and an open invitation by email (with an account or not), and how many addresses those invitations go to. */
export const InvitationAudienceSchema = z.strictObject({
  entities: z.number().int().nonnegative(),
  accounts: z.number().int().nonnegative(),
  codes: z.number().int().nonnegative(),
  emails: z.number().int().nonnegative(),
  addresses: z.number().int().nonnegative()
});

/** A nomination as an administrator sets it. */
export type NominationInput = z.infer<typeof NominationInputSchema>;
/** One entity's outcome of `admin_create_codes`. */
export type InvitationCodeOutcome = z.infer<typeof InvitationCodesReplySchema>[number];
/** Whom an announcement reaches. */
export type InvitationAudience = z.infer<typeof InvitationAudienceSchema>;
/** How a new contestant is invited. */
export type ContestantInvitationInput = { mode: 'email'; email: string } | { mode: 'code' };
