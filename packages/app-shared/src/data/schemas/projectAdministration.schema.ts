import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { PendingTaskSchema } from './nominationReview.schema';
import { FeatureListSchema } from '../../settings/features';
import { GRANT_PERMISSIONS, GRANT_ROLES, GRANT_SCOPES } from '../grants';

/**
 * The answers project administration reads: the projects a user reaches (`get_user_projects`), a project's people (`admin_project_people`), the pending tasks of many projects (`admin_pending_tasks_across`), the accounts and projects the caller manages (`admin_accounts`, `admin_projects`), the reply of `set_up_account` and the reply of `create_invitations` to one project-scope invitation.
 *
 * Every object is strict at its own level, because strictness does not descend: a key the database adds without this file following is a refused answer rather than a silently passed field.
 */

/** The statuses of a project: the members of the database enum `project_status`, which `supabaseTypes.parity.test.ts`, next to the frontend's Supabase adapter, holds this list equal to. */
export const PROJECT_STATUSES = ['active', 'suspended', 'archived'] as const;

/** The status of a project. */
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

const ProjectStatusSchema = z.enum(PROJECT_STATUSES);

/** The roles a grant or an invitation gives. */
const GrantRoleSchema = z.enum(GRANT_ROLES);

/** The entity types a grant or an invitation may target. */
const TargetTypeSchema = z.enum(ENTITY_TYPE);

/** One project of `get_user_projects`: the project, the widest grant that reaches it and the permissions the caller holds on it. */
const UserProjectSchema = z.strictObject({
  project_id: z.string(),
  account_id: z.string(),
  name: z.string(),
  status: ProjectStatusSchema,
  default_locale: z.string(),
  role: z.strictObject({ scope: z.enum(GRANT_SCOPES), role: GrantRoleSchema }),
  permissions: z.array(z.enum(GRANT_PERMISSIONS))
});

/** One project the caller reaches. */
export type UserProject = z.infer<typeof UserProjectSchema>;

/** The answer of `get_user_projects`: every project the caller's grants reach, ordered by name. */
export const UserProjectsSchema = z.array(UserProjectSchema);

/** The keys a grant row has in either scope. `email` is null for an account without a real address. */
const ProjectPersonGrantFields = {
  grant_id: z.string(),
  user_id: z.string(),
  email: z.string().nullable(),
  role: GrantRoleSchema,
  target_id: z.string(),
  created_at: z.string()
};

/** One grant of `admin_project_people`, discriminated by `scope`: a grant on the project has no target type, a grant on an entity always has one. */
const ProjectPersonGrantSchema = z.discriminatedUnion('scope', [
  z.strictObject({ scope: z.literal('project'), target_type: z.null(), ...ProjectPersonGrantFields }),
  z.strictObject({ scope: z.literal('entity'), target_type: TargetTypeSchema, ...ProjectPersonGrantFields })
]);

/**
 * The keys an invitation row has in either scope. `email` is null for a code invitation and `expires_at` for one that does not expire. `expired` is whether `expires_at` has passed: an expired invitation can no longer be claimed, but it still blocks a new invitation of its address to its target until it is deleted.
 */
const ProjectInvitationRowFields = {
  id: z.string(),
  role: GrantRoleSchema,
  target_id: z.string(),
  email: z.string().nullable(),
  expires_at: z.string().nullable(),
  expired: z.boolean(),
  created_at: z.string()
};

/** One unclaimed invitation of `admin_project_people`, discriminated by `scope` as a grant row is. */
const ProjectInvitationRowSchema = z.discriminatedUnion('scope', [
  z.strictObject({ scope: z.literal('project'), target_type: z.null(), ...ProjectInvitationRowFields }),
  z.strictObject({ scope: z.literal('entity'), target_type: TargetTypeSchema, ...ProjectInvitationRowFields })
]);

/** The answer of `admin_project_people`: one page of the project's own grants and one of its unclaimed invitations, expired ones included, each with the number that pass the scope filter. */
export const ProjectPeoplePageSchema = z.strictObject({
  grants: z.strictObject({ rows: z.array(ProjectPersonGrantSchema), total: z.number().int().nonnegative() }),
  invitations: z.strictObject({ rows: z.array(ProjectInvitationRowSchema), total: z.number().int().nonnegative() })
});

/** One page of a project's people. */
export type ProjectPeoplePage = z.infer<typeof ProjectPeoplePageSchema>;

/** One row of `admin_pending_tasks_across`: the project and a row exactly as `admin_pending_tasks` answers it. */
const PendingTaskAcrossRowSchema = z.strictObject({ project_id: z.string(), task: PendingTaskSchema });

/** One project of the working set of `admin_pending_tasks_across`, with whether the caller may resolve its nomination rows and its name-change rows. */
const PendingTasksProjectSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  default_locale: z.string(),
  may_resolve_nominations: z.boolean(),
  may_resolve_names: z.boolean()
});

/** The answer of `admin_pending_tasks_across`: one page of rows over every project read, the number that pass the filters and the projects read. */
export const PendingTasksAcrossPageSchema = z.strictObject({
  rows: z.array(PendingTaskAcrossRowSchema),
  total: z.number().int().nonnegative(),
  projects: z.array(PendingTasksProjectSchema)
});

/** One page of the combined queue. */
export type PendingTasksAcrossPage = z.infer<typeof PendingTasksAcrossPageSchema>;

/** The answer of `create_invitations` to a batch of one project-scope invitation bound to an address. */
export const ProjectInvitationReplySchema = z
  .array(
    z.strictObject({
      id: z.string(),
      scope: z.literal('project'),
      target_type: z.null(),
      target_id: z.string(),
      role: GrantRoleSchema,
      email: z.string(),
      expires_at: z.string().nullable(),
      code: z.null(),
      entity_confirmed: z.null()
    })
  )
  .length(1);

/** What an account may hold. `limits` has every limit it was given by key, and the others each of the limits the database enforces, null for no limit: projects that are not archived, archived ones, the bytes of all its projects' stored files, the mails to many of all of them within 24 hours, and a list of feature keywords. */
const AccountLimitsFields = {
  limits: z.record(z.string(), z.number().int().nonnegative()),
  max_projects: z.number().int().nonnegative().nullable(),
  max_archived_projects: z.number().int().nonnegative().nullable(),
  max_storage_bytes: z.number().int().nonnegative().nullable(),
  max_daily_mails: z.number().int().nonnegative().nullable(),
  allowed_features: FeatureListSchema.nullable()
};

/** One account of `admin_accounts`: its limits, the bytes its files take and the mails it sent to many within the last 24 hours, the reasons it is suspended and how many projects it holds in each status. */
const AccountRowSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  created_at: z.string(),
  ...AccountLimitsFields,
  stored_bytes: z.number().int().nonnegative(),
  daily_mails: z.number().int().nonnegative(),
  suspensions: z.array(z.string()),
  projects: z.strictObject({
    active: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    archived: z.number().int().nonnegative()
  })
});

/** The answer of `admin_accounts`: one page of the accounts the caller manages, by name, the number that pass the filters, whether the caller operates the deployment, and the zone its subdomains lie under, null when there is none or the caller manages no account. */
export const AccountsPageSchema = z.strictObject({
  rows: z.array(AccountRowSchema),
  total: z.number().int().nonnegative(),
  may_operate: z.boolean(),
  tenant_zone: z.string().nullable()
});

/** One page of accounts. */
export type AccountsPage = z.infer<typeof AccountsPageSchema>;

/** The answer of `admin_account_people`: the account's own admins and the open invitations to become one, each oldest first. `email` is null for an account without a real address, and `is_caller` marks the caller's own grant. */
export const AccountPeopleSchema = z.strictObject({
  admins: z.array(
    z.strictObject({
      grant_id: z.string(),
      email: z.string().nullable(),
      created_at: z.string(),
      is_caller: z.boolean()
    })
  ),
  invitations: z.array(z.strictObject({ id: z.string(), email: z.string(), created_at: z.string() }))
});

/** Who administers an account. */
export type AccountPeople = z.infer<typeof AccountPeopleSchema>;

/** One project of `admin_projects`: its account and whether the caller manages that account's projects, the reasons it is suspended, its account's included, the features it may use now, the number of its pending tasks and its hosts, the primary first. */
const ProjectOverviewRowSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  status: ProjectStatusSchema,
  open_for_voters: z.boolean(),
  default_locale: z.string(),
  created_at: z.string(),
  account_id: z.string(),
  account_name: z.string(),
  may_manage: z.boolean(),
  suspensions: z.array(z.string()),
  features: FeatureListSchema,
  pending_tasks: z.number().int().nonnegative(),
  hosts: z.array(z.strictObject({ host: z.string(), is_primary: z.boolean(), verified: z.boolean() }))
});

/** The answer of `admin_projects`: one page of the projects the caller administers, by name, and the number that pass the filters. */
export const ProjectsOverviewPageSchema = z.strictObject({
  rows: z.array(ProjectOverviewRowSchema),
  total: z.number().int().nonnegative()
});

/** One page of the projects overview. */
export type ProjectsOverviewPage = z.infer<typeof ProjectsOverviewPageSchema>;

/** For whom somebody acted on a project: `deployment` for a global admin, `account` for an admin of the project's account, null for anyone else. */
const ActorScopeSchema = z.enum(['deployment', 'account']).nullable();

/** One entry of a project's history: what was done, to which fields, by whom and, for a grant, to whom. An address is null when nobody signed in, the user is gone or has no real address, or the caller may not see it; `actor_scope` then still tells for whom they acted. `program_name` names the connected program that acted for them, and is null when they acted themselves. `details` depends on the action. */
const ProjectHistoryRowSchema = z.strictObject({
  id: z.number().int(),
  action: z.string(),
  fields: z.array(z.string()),
  details: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  actor_email: z.string().nullable(),
  actor_scope: ActorScopeSchema,
  subject_email: z.string().nullable(),
  program_name: z.string().nullable()
});

/** The answer of `admin_project_history`: one page of the entries, newest first, and the number of them all. */
export const ProjectHistoryPageSchema = z.strictObject({
  rows: z.array(ProjectHistoryRowSchema),
  total: z.number().int().nonnegative()
});

/** One page of a project's history. */
export type ProjectHistoryPage = z.infer<typeof ProjectHistoryPageSchema>;

/** One piece of news about a project: it was created, or opened to voters for the first time. `actor_email` and `actor_scope` tell who did it, as in the project's history. */
const ProjectNewsRowSchema = z.strictObject({
  kind: z.enum(['created', 'opened']),
  created_at: z.string(),
  actor_email: z.string().nullable(),
  actor_scope: ActorScopeSchema,
  project_id: z.string(),
  name: z.string(),
  status: ProjectStatusSchema,
  account_id: z.string(),
  account_name: z.string()
});

/** The answer of `admin_project_news`: one page of the news of the projects whose accounts the caller manages, newest first, and the number of it all. */
export const ProjectNewsPageSchema = z.strictObject({
  rows: z.array(ProjectNewsRowSchema),
  total: z.number().int().nonnegative()
});

/** One page of the news of projects. */
export type ProjectNewsPage = z.infer<typeof ProjectNewsPageSchema>;

/** The answer of `project_templates`: the published templates by the name of the project each was taken from. */
export const ProjectTemplatesSchema = z.array(
  z.strictObject({
    project_id: z.string(),
    name: z.string(),
    description: z.string(),
    published_at: z.string()
  })
);

/** What `subdomain_availability` answers: `available`, or why a label cannot be a project's subdomain: another project holds the host, the deployment reserves the label, it is no DNS label, or the deployment has no zone for subdomains. */
export const SubdomainAvailabilitySchema = z.enum([
  'available',
  'host-taken',
  'reserved-label',
  'invalid-label',
  'no-tenant-zone'
]);

/** Whether a label is free under the deployment's tenant zone. */
export type SubdomainAvailability = z.infer<typeof SubdomainAvailabilitySchema>;

/** The published templates. */
export type ProjectTemplates = z.infer<typeof ProjectTemplatesSchema>;

/** The answer of `project_template`: a template's content and the version of its format. */
export const ProjectTemplateSchema = z.strictObject({
  version: z.number().int(),
  content: z.record(z.string(), z.unknown())
});

/** A template's content and the version of its format. */
export type ProjectTemplate = z.infer<typeof ProjectTemplateSchema>;

/** The answer of `set_up_account`: what the set-up made, and whether this call made it or an earlier one with the same key. */
export const AccountSetUpReplySchema = z.strictObject({
  account_id: z.string(),
  project_id: z.string(),
  invitation_id: z.string().nullable(),
  account_invitation_id: z.string().nullable(),
  created: z.boolean()
});
