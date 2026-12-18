import { z } from 'zod';
import { PendingTaskSchema } from './nominationReview.schema';

/**
 * The answers project administration reads: the projects a user reaches (`get_user_projects`), a project's people (`admin_project_people`), the pending tasks of many projects (`admin_pending_tasks_across`) and the reply of `create_invitations` to one project-scope invitation.
 *
 * Every object is strict at its own level, because strictness does not descend: a key the database adds without this file following is a refused answer rather than a silently passed field.
 */

/** The statuses of a project. */
const ProjectStatusSchema = z.enum(['active', 'suspended', 'archived']);

/** The roles a grant or an invitation gives. */
const GrantRoleSchema = z.enum(['admin', 'editor']);

/** The entity types a grant or an invitation may target. */
const TargetTypeSchema = z.enum(['candidate', 'organization', 'faction', 'alliance']);

/**
 * The members of the database enum `grant_permission`, in its order. The frontend's unit tests hold this list equal to the generated `Constants.public.Enums.grant_permission` of `@openvaa/supabase-types`, which this package does not depend on.
 */
export const GRANT_PERMISSIONS = [
  'feedback.read',
  'feedback.manage',
  'account.edit_settings',
  'account.manage_projects',
  'account.manage_admins',
  'project.manage_editors',
  'project.edit_project_settings',
  'project.edit_app_settings',
  'project.edit_structure',
  'project.edit_questions',
  'project.read_structure',
  'project.edit_entities',
  'project.edit_nominations',
  'project.read_entities',
  'entity.edit_answers',
  'entity.read_answers',
  'entity.edit_immutable',
  'entity.invite_children',
  'entity.confirm',
  'nomination.edit',
  'nomination.read',
  'nomination.confirm',
  'nomination.create_parent'
] as const;

/** One member of the database enum `grant_permission`. */
export type GrantPermission = (typeof GRANT_PERMISSIONS)[number];

/** The scopes a project's own grants and invitations have. */
const ProjectPersonScopeSchema = z.enum(['project', 'entity']);

/** One project of `get_user_projects`: the project, the widest grant that reaches it and the permissions the caller holds on it. */
export const UserProjectSchema = z.strictObject({
  project_id: z.string(),
  account_id: z.string(),
  name: z.string(),
  status: ProjectStatusSchema,
  default_locale: z.string(),
  role: z.strictObject({ scope: z.enum(['global', 'account', 'project', 'entity']), role: GrantRoleSchema }),
  permissions: z.array(z.enum(GRANT_PERMISSIONS))
});

/** One project the caller reaches. */
export type UserProject = z.infer<typeof UserProjectSchema>;

/** The answer of `get_user_projects`: every project the caller's grants reach, ordered by name. */
export const UserProjectsSchema = z.array(UserProjectSchema);

/** One grant of `admin_project_people`. `email` is null for an account without a real address. */
export const ProjectPersonGrantSchema = z.strictObject({
  grant_id: z.string(),
  user_id: z.string(),
  email: z.string().nullable(),
  scope: ProjectPersonScopeSchema,
  role: GrantRoleSchema,
  target_type: TargetTypeSchema.nullable(),
  target_id: z.string(),
  created_at: z.string()
});

/** One grant held in a project. */
export type ProjectPersonGrant = z.infer<typeof ProjectPersonGrantSchema>;

/**
 * One unclaimed invitation of `admin_project_people`. `email` is null for a code invitation and `expires_at` for one that does not expire. `expired` is whether `expires_at` has passed: an expired invitation can no longer be claimed, but it still blocks a new invitation of its address to its target until it is deleted.
 */
export const ProjectInvitationRowSchema = z.strictObject({
  id: z.string(),
  scope: ProjectPersonScopeSchema,
  role: GrantRoleSchema,
  target_type: TargetTypeSchema.nullable(),
  target_id: z.string(),
  email: z.string().nullable(),
  expires_at: z.string().nullable(),
  expired: z.boolean(),
  created_at: z.string()
});

/** One unclaimed invitation of a project. */
export type ProjectInvitationRow = z.infer<typeof ProjectInvitationRowSchema>;

/** The answer of `admin_project_people`: one page of the project's own grants and one of its unclaimed invitations, expired ones included, each with the number that pass the scope filter. */
export const ProjectPeoplePageSchema = z.strictObject({
  grants: z.strictObject({ rows: z.array(ProjectPersonGrantSchema), total: z.number().int().nonnegative() }),
  invitations: z.strictObject({ rows: z.array(ProjectInvitationRowSchema), total: z.number().int().nonnegative() })
});

/** One page of a project's people. */
export type ProjectPeoplePage = z.infer<typeof ProjectPeoplePageSchema>;

/** One row of `admin_pending_tasks_across`: the project and a row exactly as `admin_pending_tasks` answers it. */
export const PendingTaskAcrossRowSchema = z.strictObject({ project_id: z.string(), task: PendingTaskSchema });

/** One pending task of one project. */
export type PendingTaskAcrossRow = z.infer<typeof PendingTaskAcrossRowSchema>;

/** One project of the working set of `admin_pending_tasks_across`, with whether the caller may resolve its nomination rows and its name-change rows. */
export const PendingTasksProjectSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  default_locale: z.string(),
  may_resolve_nominations: z.boolean(),
  may_resolve_names: z.boolean()
});

/** One project whose tasks the combined queue reads. */
export type PendingTasksProject = z.infer<typeof PendingTasksProjectSchema>;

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

/** The reply to one project-scope invitation. */
export type ProjectInvitationReply = z.infer<typeof ProjectInvitationReplySchema>;
