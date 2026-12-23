import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { PendingTaskSchema } from './nominationReview.schema';
import { GRANT_PERMISSIONS, GRANT_ROLES, GRANT_SCOPES } from '../grants';

/**
 * The answers project administration reads: the projects a user reaches (`get_user_projects`), a project's people (`admin_project_people`), the pending tasks of many projects (`admin_pending_tasks_across`) and the reply of `create_invitations` to one project-scope invitation.
 *
 * Every object is strict at its own level, because strictness does not descend: a key the database adds without this file following is a refused answer rather than a silently passed field.
 */

/** The statuses of a project: the members of the database enum `project_status`, which `supabaseTypes.parity.test.ts`, next to the frontend's Supabase adapter, holds this list equal to. */
export const PROJECT_STATUSES = ['active', 'suspended', 'archived'] as const;

/** The status of a project. */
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
