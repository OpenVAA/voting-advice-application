/**
 * The grant scopes.
 *
 * The database's `grant_scope_type` enum is the source of truth. The list is kept in this package, which does not depend on the generated database types, and `supabaseTypes.parity.test.ts`, next to the frontend's Supabase adapter, holds it equal to them. The same holds for `GRANT_ROLES`.
 */
export const GRANT_SCOPES = ['global', 'account', 'project', 'entity'] as const;

/**
 * A grant scope.
 */
export type GrantScope = (typeof GRANT_SCOPES)[number];

/**
 * The grant role levels, mirroring the database's `grant_role_type` enum.
 */
export const GRANT_ROLES = ['admin', 'editor'] as const;

/**
 * A grant role level.
 */
export type GrantRole = (typeof GRANT_ROLES)[number];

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
