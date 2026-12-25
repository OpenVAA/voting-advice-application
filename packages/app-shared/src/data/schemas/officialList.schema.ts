import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { NominationInputSchema } from './nominationAdmin.schema';

/**
 * The comparison of an official nomination list as the Admin App reads and writes it: the answers of `admin_official_list_data`, `admin_match_identifiers` and `admin_apply_official_list`, and the changes the last one takes.
 *
 * Every object of an answer is strict, so a key the producer adds without this file following is a refused answer.
 */

/** How many changes one call of `admin_apply_official_list` takes. */
export const OFFICIAL_LIST_MAX_CHANGES = 500;

/** How many values one call of `admin_match_identifiers` takes. */
export const OFFICIAL_LIST_MAX_ROWS = 5000;

/** The longest value the look-up of a list's identifiers takes. A longer one names nobody. */
export const OFFICIAL_LIST_MAX_VALUE_LENGTH = 64;

const NamedSchema = z.strictObject({
  id: z.string(),
  name: LocalizedStringSchema.nullable(),
  short_name: LocalizedStringSchema.nullable(),
  external_id: z.string().nullable()
});

/** What an official list of one election's candidates is compared with. */
export const OfficialListDataSchema = z.strictObject({
  elections: z.array(z.strictObject({ id: z.string(), name: LocalizedStringSchema.nullable() })),
  election: z.strictObject({ id: z.string(), round: z.number(), parent_required: z.boolean() }),
  constituencies: z.array(NamedSchema),
  organizations: z.array(NamedSchema),
  candidates: z.array(
    z.strictObject({
      id: z.string(),
      first_name: z.string().nullable(),
      last_name: z.string().nullable(),
      external_id: z.string()
    })
  ),
  nominations: z.array(
    z.strictObject({
      id: z.string(),
      candidate_id: z.string(),
      constituency_id: z.string().nullable(),
      organization_id: z.string().nullable(),
      election_symbol: z.string().nullable(),
      updated_at: z.string(),
      confirmed: z.boolean(),
      public: z.boolean(),
      waiting: z.boolean()
    })
  )
});
/** An election's candidates, nominations, organizations and constituencies, as a list is compared with them. */
export type OfficialListData = z.infer<typeof OfficialListDataSchema>;

/** Whom a list's identifiers name, each by the value's place in the list sent, and the candidates without an identifier of the kind. */
export const OfficialListMatchSchema = z.strictObject({
  matches: z.array(z.strictObject({ index: z.number(), ids: z.array(z.string()) })),
  unidentified: z.array(z.string())
});
/** The candidates a list's identifiers name, and those without an identifier. */
export type OfficialListMatch = z.infer<typeof OfficialListMatchSchema>;

/** A nomination as a list gives it. The database checks the symbol's length, because its answer names the change that is wrong. */
const NominationSchema = NominationInputSchema.omit({ election_round: true, confirmed: true }).extend({
  election_symbol: z.string().nullable()
});

/** One change to a project's nominations that an administrator chose from the comparison. */
export const OfficialListChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['confirm', 'unconfirm']), id: z.guid(), version: z.string() }),
  z.strictObject({
    action: z.literal('correct'),
    entity_id: z.guid(),
    id: z.guid(),
    version: z.string(),
    nomination: NominationSchema
  }),
  z.strictObject({ action: z.literal('add'), entity_id: z.guid(), nomination: NominationSchema }),
  z.strictObject({
    action: z.literal('create'),
    values: z.strictObject({ first_name: z.string(), last_name: z.string() }),
    nomination: NominationSchema
  })
]);
/** A change an administrator chose from the comparison. */
export type OfficialListChange = z.infer<typeof OfficialListChangeSchema>;

/** The answer of a batch of changes: how many were written and the created candidates in order, or the change that kept the whole batch from being written. */
export const OfficialListWriteSchema = z.union([
  z.strictObject({ written: z.number(), created: z.array(z.string()) }),
  z.strictObject({ refused: z.strictObject({ index: z.number(), code: z.string() }) })
]);
/** What became of a batch of changes: all written, or none. */
export type OfficialListWrite = z.infer<typeof OfficialListWriteSchema>;
