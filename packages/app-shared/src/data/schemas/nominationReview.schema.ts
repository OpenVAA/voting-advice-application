import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { ContestantNameSchema, VersionSchema } from './rowFragments.schema';
import { SERVED_ENTITY_TYPES } from '../../settings/contestantAppSettings';

/**
 * The answers an administrator's nomination review reads, and the actions it sends: the pending-tasks queue (`admin_pending_tasks`), the actions and their per-row outcomes (`admin_nomination_actions`), a name-change request's reply (`request_entity_name_change`), an entity's notices (`get_entity_notices`), an entity's nomination panel (`admin_get_nomination_panel`), a project's parties or alliances and the `notify` result of the `contestant-admin` Edge Function.
 *
 * Every object is strict at its own level, because strictness does not descend: a key the producer adds without this file following is a refused answer rather than a silently dropped field. Every version is the `updated_at` string exactly as PostgREST delivered it, passed back untouched.
 */

/** The kinds of pending task, as `admin_pending_tasks` names them. */
export const PENDING_TASK_KINDS = [
  'requested-party',
  'requested-alliance',
  'provisional',
  'unconfirmed',
  'name-change'
] as const;

/** A kind of pending task. */
export type PendingTaskKind = (typeof PENDING_TASK_KINDS)[number];

/** The outcomes of one action of `admin_nomination_actions`. */
export const NOMINATION_ACTION_OUTCOMES = [
  'done',
  'changed',
  'parent-required',
  'parent-unconfirmed',
  'forbidden',
  'duplicate',
  'ambiguous',
  'contestant-limit',
  'not-found',
  'failed'
] as const;

/** The outcome of one action. */
export type NominationActionOutcome = (typeof NOMINATION_ACTION_OUTCOMES)[number];

/** The entity types the database names. */
const EntityTypeSchema = z.enum(ENTITY_TYPE);

/** An object by id and localized name: an election, a constituency, or a party or alliance a link or merge can name. */
const NamedSchema = z.strictObject({ id: z.string(), name: LocalizedStringSchema.nullable() });

/** The names a candidate asks for or holds. */
const CandidateNamesSchema = z.strictObject({ first_name: z.string(), last_name: z.string() });

/** The names an organization asks for or holds. `short_name` is absent when it holds none or a request leaves it as it is, and null in a request that asks for it to be cleared. */
const OrganizationNamesSchema = z.strictObject({
  name: LocalizedStringSchema,
  short_name: LocalizedStringSchema.nullable().optional()
});

/** An entity's names, of a candidate or of an organization. */
export const EntityNamesSchema = z.union([CandidateNamesSchema, OrganizationNamesSchema]);

/** The names an entity holds now. An organization's stored name may be null. */
const CurrentNamesSchema = z.union([
  CandidateNamesSchema,
  z.strictObject({ name: LocalizedStringSchema.nullable(), short_name: LocalizedStringSchema.optional() })
]);

/** What accepting a requested-party group does: link to the one party with the name, refuse because several have it, or create the party. */
const AcceptEffectSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create') }),
  z.strictObject({ type: z.literal('ambiguous') }),
  z.strictObject({ type: z.literal('link'), entity_id: z.string(), name: LocalizedStringSchema.nullable() })
]);

/** One member of a requested-party group, oldest first. */
const PendingTaskGroupMemberSchema = z.strictObject({
  nomination_id: z.string(),
  version: VersionSchema,
  entity_type: EntityTypeSchema,
  entity_id: z.string(),
  contestant_name: ContestantNameSchema,
  constituency: NamedSchema
});

/** The keys every queue row has. */
const PendingTaskBase = { id: z.string(), sort_at: z.string() };

/** The keys of a requested-parent group, of either kind. */
const PendingTaskGroupFields = {
  ...PendingTaskBase,
  election: NamedSchema,
  requested_name: z.string(),
  name_key: z.string(),
  parent_required: z.boolean(),
  accept_effect: AcceptEffectSchema,
  members: z.array(PendingTaskGroupMemberSchema).min(1)
};

/** The keys a provisional parent, an unconfirmed nomination and their members name a nomination by. */
const PendingTaskNominationFields = {
  nomination_id: z.string(),
  version: VersionSchema,
  entity_type: EntityTypeSchema,
  entity_id: z.string(),
  election: NamedSchema,
  constituency: NamedSchema
};

/** A row of the queue, discriminated by `kind`. One row of the per-project queue, and the `task` of a row of the combined queue. `parent_confirmed`: whether the parent nomination and its entity are both confirmed; null without a parent. */
export const PendingTaskSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('requested-party'), ...PendingTaskGroupFields }),
  z.strictObject({ kind: z.literal('requested-alliance'), ...PendingTaskGroupFields }),
  z.strictObject({
    kind: z.literal('provisional'),
    ...PendingTaskBase,
    ...PendingTaskNominationFields,
    name: LocalizedStringSchema.nullable(),
    entity_confirmed: z.boolean(),
    children_count: z.number().int().nonnegative(),
    parent_required: z.boolean(),
    created_at: z.string()
  }),
  z.strictObject({
    kind: z.literal('unconfirmed'),
    ...PendingTaskBase,
    ...PendingTaskNominationFields,
    contestant_name: ContestantNameSchema,
    entity_confirmed: z.boolean(),
    parent_confirmed: z.boolean().nullable(),
    election_symbol: z.string().nullable()
  }),
  z.strictObject({
    kind: z.literal('name-change'),
    ...PendingTaskBase,
    request_id: z.string(),
    request_version: VersionSchema,
    entity_type: z.enum(SERVED_ENTITY_TYPES),
    entity_id: z.string(),
    entity_version: VersionSchema,
    current: CurrentNamesSchema,
    requested: EntityNamesSchema
  })
]);

/** The answer of `admin_pending_tasks`: one page of rows, the number that pass the filters, whether the caller may resolve the nomination rows (`nomination.confirm`) and the name-change rows (`project.edit_entities`), the project's default locale and its elections. */
export const PendingTasksPageSchema = z.strictObject({
  rows: z.array(PendingTaskSchema),
  total: z.number().int().nonnegative(),
  may_resolve_nominations: z.boolean(),
  may_resolve_names: z.boolean(),
  default_locale: z.string(),
  elections: z.array(NamedSchema)
});

/** A nomination named with the version it was read at. */
const VersionedIdSchema = z.strictObject({ id: z.string(), version: VersionSchema });

/** The most nominations one group action acts on, as `admin_nomination_actions` takes them. */
export const MAX_ACTION_MEMBERS = 1000;

/** The 1 to {@link MAX_ACTION_MEMBERS} distinct nominations one call names with their versions. */
export const VersionedIdsSchema = z
  .array(VersionedIdSchema)
  .min(1)
  .max(MAX_ACTION_MEMBERS)
  .refine((members) => new Set(members.map(({ id }) => id.toLowerCase())).size === members.length, {
    message: 'Members must be distinct'
  });

/** An administrator's reason, shown to the contestant. */
const ReasonSchema = z.string().max(1000).nullable().optional();

/** The colour of a created party. */
const ColorSchema = z.strictObject({ normal: z.string(), dark: z.string().optional() });

/** One action of `admin_nomination_actions`, discriminated by `action`. `with_parents`: confirm the nominations above it and their entities first. */
export const NominationActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('link'), members: VersionedIdsSchema, parent_entity_id: z.string() }),
  z.strictObject({
    action: z.literal('create'),
    members: VersionedIdsSchema,
    entity: z.strictObject({
      name: LocalizedStringSchema,
      short_name: LocalizedStringSchema.nullable().optional(),
      color: ColorSchema.nullable().optional()
    })
  }),
  z.strictObject({ action: z.literal('accept'), members: VersionedIdsSchema }),
  z.strictObject({ action: z.literal('reject'), members: VersionedIdsSchema, reason: ReasonSchema }),
  z.strictObject({
    action: z.literal('confirm'),
    id: z.string(),
    version: VersionSchema,
    with_parents: z.boolean().optional()
  }),
  z.strictObject({ action: z.literal('unconfirm'), id: z.string(), version: VersionSchema }),
  z.strictObject({
    action: z.literal('symbol'),
    id: z.string(),
    version: VersionSchema,
    symbol: z.string().max(50).nullable()
  }),
  z.strictObject({ action: z.literal('merge'), id: z.string(), version: VersionSchema, parent_entity_id: z.string() }),
  z.strictObject({ action: z.literal('delete'), id: z.string(), version: VersionSchema, reason: ReasonSchema }),
  z.strictObject({
    action: z.literal('approve-name'),
    request_id: z.string(),
    request_version: VersionSchema,
    entity_version: VersionSchema
  }),
  z.strictObject({
    action: z.literal('reject-name'),
    request_id: z.string(),
    request_version: VersionSchema,
    reason: ReasonSchema
  })
]);

/** The 1 to 1000 actions of one call. */
export const NominationActionsSchema = z.array(NominationActionSchema).min(1).max(1000);

/** The result of one action: its 0-based index and outcome; a landed link, create or accept adds the parents it created, and a created party its id, type and version. */
const NominationActionResultSchema = z.strictObject({
  index: z.number().int().nonnegative(),
  outcome: z.enum(NOMINATION_ACTION_OUTCOMES),
  parents_created: z.number().int().nonnegative().optional(),
  created_entity_id: z.string().optional(),
  created_entity_type: EntityTypeSchema.optional(),
  created_entity_version: VersionSchema.optional()
});

/** The answer of `admin_nomination_actions`: the batch the call's notices share, null when it recorded none, and one result per action. */
export const NominationActionsReplySchema = z.strictObject({
  batch_id: z.string().nullable(),
  results: z.array(NominationActionResultSchema)
});

/** What a decided parent notice says: the name asked for, whether an approval created the party, and the party it is about. The outcome is the notice's `status`. */
const ParentNoticeDetailsSchema = z.strictObject({
  requested: z.string().nullable(),
  created: z.literal(true).optional(),
  parent_entity_type: EntityTypeSchema.optional(),
  parent_entity_id: z.string().optional()
});

/** The keys every decided notice has. */
const NoticeBase = {
  id: z.string(),
  reason: z.string().nullable(),
  decided_at: z.string()
};

/** One decided notice, discriminated by `kind`: a name request's outcome, or a parent outcome of one nomination. */
const EntityNoticeSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('name'),
    ...NoticeBase,
    status: z.enum(['approved', 'rejected']),
    nomination_id: z.null(),
    details: EntityNamesSchema
  }),
  z.strictObject({
    kind: z.literal('parent'),
    ...NoticeBase,
    status: z.enum(['approved', 'rejected', 'removed']),
    nomination_id: z.string(),
    details: ParentNoticeDetailsSchema
  })
]);

/** The answer of `get_entity_notices`: the entity's pending name request or null, and its undismissed decided notices, newest first. */
export const EntityNoticesSchema = z.strictObject({
  pending: z.strictObject({ id: z.string(), updated_at: VersionSchema, requested: EntityNamesSchema }).nullable(),
  notices: z.array(EntityNoticeSchema)
});

/** The party a nomination stands under, with its names. */
const PanelParentSchema = z.strictObject({
  entity_type: EntityTypeSchema,
  entity_id: z.string(),
  name: LocalizedStringSchema.nullable(),
  short_name: LocalizedStringSchema.nullable()
});

/** One nomination of the admin panel: the `get_entity_nominations` element with its parent's status and how many nominations are listed under it. `confirmed_under`: how many confirmed ones there are below it, at any depth. `parent_confirmed`: whether its parent nomination and that nomination's entity are both confirmed; null without a parent. */
const NominationPanelElementSchema = z.strictObject({
  id: z.string(),
  election_id: z.string(),
  election_name: LocalizedStringSchema.nullable(),
  constituency_id: z.string(),
  constituency_name: LocalizedStringSchema.nullable(),
  election_round: z.number().int().nullable(),
  election_symbol: z.string().nullable(),
  confirmed: z.boolean(),
  confirmed_under: z.number().int().nonnegative(),
  custom_data: z.json(),
  updated_at: VersionSchema,
  writable: z.boolean(),
  parent: PanelParentSchema.nullable(),
  parent_status: z.enum(['requested', 'provisional', 'linked', 'none']),
  parent_nomination_id: z.string().nullable(),
  parent_confirmed: z.boolean().nullable(),
  parent_required: z.boolean(),
  listed_under: z.number().int().nonnegative()
});

/** The answer of `admin_get_nomination_panel`: the entity's nominations in their order. */
export const NominationPanelSchema = z.array(NominationPanelElementSchema);

/** The answer of `request_entity_name_change`: the pending request's id and version. */
export const NameChangeRequestReplySchema = z.strictObject({ id: z.string(), updated_at: VersionSchema });

/** The answer of `notify`: how many mails the transport accepted and how many it did not, and whether recipients remain for another call. */
export const NotifyReplySchema = z.strictObject({
  mailed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  more: z.boolean()
});

/** The parties or alliances of a project, by id and localized name, as a link or merge choice lists them. */
export const ParentEntityListSchema = z.array(NamedSchema);

/** The answer of `admin_pending_tasks`. */
export type PendingTasksPage = z.infer<typeof PendingTasksPageSchema>;
/** One row of the queue. */
export type PendingTask = z.infer<typeof PendingTaskSchema>;
/** What accepting a requested-party group does. */
export type AcceptEffect = z.infer<typeof AcceptEffectSchema>;
/** An entity's names, of a candidate or of an organization. */
export type EntityNames = z.infer<typeof EntityNamesSchema>;
/** One action of `admin_nomination_actions`. */
export type NominationAction = z.infer<typeof NominationActionSchema>;
/** The result of one action. */
export type NominationActionResult = z.infer<typeof NominationActionResultSchema>;
/** An entity's pending name request and decided notices. */
export type EntityNotices = z.infer<typeof EntityNoticesSchema>;
/** One decided notice. */
export type EntityNotice = z.infer<typeof EntityNoticeSchema>;
/** One nomination of the admin panel. */
export type NominationPanelElement = z.infer<typeof NominationPanelElementSchema>;
/** A party or alliance a link or merge can name. */
export type ParentEntity = z.infer<typeof ParentEntityListSchema>[number];
