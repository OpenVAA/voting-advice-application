/**
 * The SQLSTATE of each database refusal the writers tell apart. Each is raised for that refusal alone, so a refusal is recognised by its code and never by its text:
 * - `nameImmutable`: a changed name or short name of a confirmed entity, raised by `public.enforce_entity_immutability` in `apps/supabase/supabase/schema/011-validation-functions.sql`.
 * - `answersLocked`: a write while the project's contestant editing is `locked`, raised by `public.upsert_answers`, `public.update_entity_properties` and `public.set_entity_nominations` in `apps/supabase/supabase/schema/503-entity-rpcs.sql`.
 * - `nominationsChanged`: a set of nominations computed from nominations that have changed since they were read, raised by `public.set_entity_nominations`.
 * - `pendingParentCap`: one unconfirmed parent nomination more than a caller may originate, raised by `public.enforce_nomination_confirmation` in `011-validation-functions.sql`.
 * - `listedUnder`: the removal or move of a nomination that other nominations are listed under, raised by `public.set_entity_nominations`.
 * - `nominationsLocked`: a write of nominations while the project's contestant editing is `nominationsLocked`, raised by `public.set_entity_nominations`.
 * - `rowChanged`: a write built on a version of a row that has been written since: an answer or property write on an entity row, raised by `public.upsert_answers` and `public.update_entity_properties`, which the admin writer calls too; by `public.enforce_row_version` on a `questions` or `question_categories` table update that names a version the row no longer holds; and by `public.admin_import_questions` in `505-question-rpcs.sql` for an import planned on a version of a category or question that has been written since, or on an external id that has been created since.
 * - `nameRequestNotConfirmed`: a name-change request for an entity that is not confirmed, whose editor changes its names directly, raised by `public.request_entity_name_change` in `509-admin-nomination-review-rpcs.sql`.
 * - `forbidden`: a caller without an editor or admin grant on the entity, or a write the row's policies refused, raised by the entity and admin RPCs and by row-level security.
 * - `invalid`: a value or an argument the function does not take, raised by the admin RPCs' argument checks.
 * - `duplicate`: an unclaimed invitation, expired or not, of the same address to the same target, raised by the unique index on `public.invitations` through `public.admin_create_invitation`; or a second live job of one feature in a project, raised by the unique index on `public.admin_jobs`.
 * - `notFound`: a user named who is no editor of the entity, raised by `public.admin_detach_entity_editor`.
 * - `referenced`: a foreign-key violation: a delete of a row that other rows still reference, or a write naming a row that does not exist. Today it is raised by the `questions_category_id_fkey` foreign key in `103-questions.sql`, on a category delete while questions still name it.
 * - `questionSetChanged`: a new order of a project's categories and questions that does not name exactly the categories and questions stored, raised by `public.admin_reorder_questions` in `505-question-rpcs.sql`.
 * - `questionDraft`: an answer to a draft question, or to a question of a draft category, raised by `public.validate_answers_jsonb` in `105-answers.sql`.
 * - `answersInvalidated`: a type, choices or bounds change of a question that would make a stored answer invalid, raised by `public.validate_question_type_change` in `105-answers.sql`, and passed through unchanged by `public.admin_import_questions`.
 * - `invalidLabel`: a subdomain that is no valid DNS label, raised by `public.create_project` in `511-access-rpcs.sql`.
 * - `reservedLabel`: a subdomain that is a label the deployment reserves, raised by `public.create_project`.
 * - `noTenantZone`: a subdomain given where the deployment has no tenant zone to put it under, raised by `public.create_project`.
 * - `ownAuthority`: the revocation of the grant that authorises the caller to revoke it, raised by `public.admin_revoke_grant` in `511-access-rpcs.sql`.
 * - `projectArchived`: a NULL, unknown or archived project, one code for the three, raised by `public.enforce_feedback_project` in `apps/supabase/supabase/schema/107-feedback.sql` and by `public.file_support_ticket` in `513-support-ticket-rpcs.sql`.
 * - `supportThrottled`: a support ticket past the caller's or the project's limit, raised by `public.file_support_ticket`.
 * - `checkViolation`: a row a CHECK constraint refused; `public.create_project` raises it for the locale list of `projects` (`projects_locales_check`) and for other checks, told apart by the constraint's name.
 */
export const REFUSAL_CODES = {
  nameImmutable: 'OV001',
  answersLocked: 'OV002',
  nominationsChanged: 'OV003',
  pendingParentCap: 'OV004',
  listedUnder: 'OV005',
  nominationsLocked: 'OV006',
  rowChanged: 'OV007',
  nameRequestNotConfirmed: 'OV009',
  questionDraft: 'OV011',
  forbidden: '42501',
  invalid: '22023',
  duplicate: '23505',
  notFound: 'P0002',
  referenced: '23503',
  questionSetChanged: 'OV013',
  answersInvalidated: 'OV012',
  invalidLabel: 'OV101',
  reservedLabel: 'OV102',
  noTenantZone: 'OV103',
  projectArchived: 'OV105',
  ownAuthority: 'OV106',
  supportThrottled: 'OV107',
  checkViolation: '23514'
} as const;

/** A refusal the writers tell apart, a key of {@link REFUSAL_CODES}. */
export type RefusalKey = keyof typeof REFUSAL_CODES;

/**
 * Whether a failed call was refused for the given reason, told by its SQLSTATE alone.
 * @param error - The error the call answered with.
 * @param reason - The refusal, a key of {@link REFUSAL_CODES}.
 * @returns `true` when the error carries that refusal's code.
 */
export function isRefusal(error: { code?: string }, reason: RefusalKey): boolean {
  return error.code === REFUSAL_CODES[reason];
}
