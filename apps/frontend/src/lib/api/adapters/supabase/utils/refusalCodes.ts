/**
 * The SQLSTATE of each database refusal the writers tell apart. Each but `raised` is raised for that refusal alone, so a refusal is recognised by its code and never by its text:
 * - `nameImmutable`: a changed name or short name of a confirmed entity, raised by `public.enforce_entity_immutability` in `apps/supabase/supabase/schema/011-validation-functions.sql`.
 * - `answersLocked`: a write while the project's contestant editing is `locked`, raised by `public.upsert_answers`, `public.update_entity_properties` and `public.set_entity_nominations` in `apps/supabase/supabase/schema/503-entity-rpcs.sql`.
 * - `nominationsChanged`: a set of nominations computed from nominations that have changed since they were read, raised by `public.set_entity_nominations`.
 * - `pendingParentCap`: one unconfirmed parent nomination more than a caller may originate, raised by `public.enforce_nomination_confirmation` in `011-validation-functions.sql`.
 * - `listedUnder`: the removal or move of a nomination that other nominations are listed under, raised by `public.set_entity_nominations`, `public.admin_save_nomination` and `public.admin_delete_nomination`.
 * - `nominationsLocked`: a write of nominations while the project's contestant editing is `nominationsLocked`, raised by `public.set_entity_nominations`.
 * - `rowChanged`: a write built on a version of a row that has been written since: an answer or property write on an entity row, raised by `public.upsert_answers` and `public.update_entity_properties`, which the admin writer calls too; by `public.enforce_row_version` on an update of a content table that names a version the row no longer holds; and by `public.admin_import_questions` in `505-question-rpcs.sql` for an import planned on a version of a category or question that has been written since, or on an external id that has been created since; and by the functions of `514-structure-rpcs.sql` for the same of the electoral structure, and for a delete that does anything else than was shown.
 * - `parentRequired`: a nomination without the parent its election's shape requires, raised by `public.admin_save_nomination` in `516-admin-nomination-rpcs.sql`.
 * - `shapeRefused`: a nomination of a type its election's shape does not admit, its own or its parent's, raised by the same function.
 * - `parentUnconfirmed`: the confirmation of a nomination under a parent nomination that is not confirmed, or whose entity is not, raised by `public.enforce_nomination_confirmation`.
 * - `confirmedUnder`: an edit, by a caller who may not confirm nominations, of a confirmed nomination with confirmed ones under it, raised by the same function.
 * - `modeNotAllowed`: an invitation by a registration mode the project does not allow for the type, raised by the inviting functions of `523-admin-invitation-rpcs.sql`.
 * - `nameRequestNotConfirmed`: a name-change request for an entity that is not confirmed, whose editor changes its names directly, raised by `public.request_entity_name_change` in `509-admin-nomination-review-rpcs.sql`.
 * - `forbidden`: a caller without an editor or admin grant on the entity, or a write the row's policies refused, raised by the entity and admin RPCs and by row-level security.
 * - `invalid`: a value or an argument the function does not take, raised by the admin RPCs' argument checks.
 * - `duplicate`: a row a unique index refused, such as a second open invitation, a second live job or a host already taken.
 * - `notFound`: something the call names does not exist or is not the project's, told only to a caller allowed to know.
 * - `referenced`: a foreign-key violation: a delete of a row that other rows still reference, or a write naming a row that does not exist. It is raised by the `questions_category_id_fkey` foreign key in `103-questions.sql`, on a category delete while questions still name it, and by `public.admin_delete_structure_row` while nominations or questions depend on the row alone, and by the trigger `enforce_content_rule` in `532-content-rules.sql` for a question's or category's scope that names an election or constituency the project does not have.
 * - `questionSetChanged`: a new order of a project's categories and questions that does not name exactly the categories and questions stored, raised by `public.admin_reorder_questions` in `505-question-rpcs.sql`.
 * - `questionDraft`: an answer to a draft question, or to a question of a draft category, raised by `public.validate_answers_jsonb` in `105-answers.sql`.
 * - `answersInvalidated`: a type, choices or bounds change of a question that would make a stored answer invalid, raised by `public.validate_question_type_change` in `105-answers.sql`, and passed through unchanged by `public.admin_import_questions`.
 * - `parentCycle`: a parent that would nest a constituency in itself, raised by `public.validate_constituency_parent` in `514-structure-rpcs.sql`.
 * - `nominationsContradict`: a signed-in user's change of a link, a constituency group or a nomination shape that stored nominations contradict, raised by `private.structure_change_refused` in the same file with the number of nominations and the ids of the first of them in its detail.
 * - `unconfirmed`: a change of what stored answers mean or of the wording they were given to, sent without the confirmation that {@link CONFIRM_ANSWER_CHANGE} states, raised by the trigger `enforce_content_rule` in `532-content-rules.sql`.
 * - `incomplete`: a published question or category that would lack a text or a choice it needs, raised by the same trigger, its detail the JSON of the reasons.
 * - `featureOff`: a job of a feature the project does not have on, raised by the trigger `enforce_job_feature` in the same file.
 * - `localeNotSupported`: a project locale the deployment does not support, raised by the trigger `enforce_supported_locales` in the same file.
 * - `opinionAnswerKept`: a connected program's change of a stored answer to an opinion question, raised by the trigger `enforce_program_answers` in `533-program-changes.sql`.
 * - `answerOutsideLimit`: an answer outside a limit of its question, such as a number below its smallest, a text above its length or a ranking of more choices than it allows, raised by `public.validate_answers_jsonb` in `105-answers.sql`, its detail the JSON of the question's id and the limit's name.
 * - `termsOfUseNotAccepted`: a write by an entity's editor who has not accepted the project's terms of use, raised by the trigger `enforce_terms_of_use_accepted` in `304-terms-of-use-acceptances.sql` and by `public.request_entity_name_change`.
 * - `scaleNotMonotonic`: choices of a scale whose values do not all rise or all fall from each choice to the next, raised by `public.validate_question_choices` in `103-questions.sql`.
 * - `outsideCategory`: a question whose list of elections, election rounds, constituencies or entity types names something its category's does not, or a change of a category's lists that would leave one of its questions so, raised by the triggers `enforce_question_within_category` and `enforce_questions_within_category` in `103-questions.sql`.
 * - `testMarkMismatch`: a nomination that would put a test contestant under a real one or a real one under a test one, raised by the trigger function `private.set_nomination_test_mark` in `536-test-contestants.sql`.
 * - `testContestantLimit`: more test contestants than a project may hold, raised by `public.admin_add_test_contestants` in the same file.
 * - `invalidLabel`: a subdomain that is no valid DNS label, raised by the trigger of `public.project_domains` in `306-project-domains.sql` and passed through by `public.create_project`.
 * - `reservedLabel`: a subdomain that is a label the deployment reserves, raised by the same trigger.
 * - `noTenantZone`: a subdomain given where the deployment has no tenant zone to put it under, raised by the same trigger.
 * - `ownAuthority`: the revocation of the grant that authorises the caller to revoke it, raised by `public.admin_revoke_grant` in `511-access-rpcs.sql` and `public.revoke_account_admin` in `526-account-people-rpcs.sql`.
 * - `projectArchived`: a NULL, unknown or archived project, one code for the three, raised by `public.enforce_feedback_project` in `apps/supabase/supabase/schema/107-feedback.sql` and by `public.file_support_ticket` in `513-support-ticket-rpcs.sql`.
 * - `supportThrottled`: a support ticket past the caller's or the project's limit, raised by `public.file_support_ticket`.
 * - `primaryHost`: the removal of a project's primary host while the project has another, raised by `public.enforce_project_domain_primary` in `306-project-domains.sql`.
 * - `projectLimit`: one more project than the account may hold, raised by `public.enforce_project_account_rules` in `308-account-limits.sql`.
 * - `archivedLimit`: one more archived project than the account may hold, raised by the same trigger.
 * - `featureNotAllowed`: a feature keyword that the project's account or its plan does not allow, raised by the same trigger.
 * - `previewLinkLimit`: one more preview link than a project may hold, raised by `public.admin_create_preview_link` in `537-preview-links.sql`.
 * - `keyReused`: a set-up key already used for another request, raised by `public.set_up_account` in `524-account-rpcs.sql`.
 * - `contestantLimit`: contestants past the number the project may have, raised by `public.enforce_contestant_limit` in `114-entitlements.sql`.
 * - `noPlan`: extras for a project without a plan, raised by `public.set_project_extras` in `528-plan-rpcs.sql`.
 * - `protectedElection`: the suspension, asked to spare protected elections, of an account with one now, raised by `public.suspend_account` in `524-account-rpcs.sql`.
 * - `checkViolation`: a row a CHECK constraint refused; the error names the constraint.
 * - `raised`: a trigger's own check without a code of its own, the default code of a raised exception.
 */
export const REFUSAL_CODES = {
  nameImmutable: 'OV001',
  answersLocked: 'OV002',
  nominationsChanged: 'OV003',
  pendingParentCap: 'OV004',
  listedUnder: 'OV005',
  nominationsLocked: 'OV006',
  rowChanged: 'OV007',
  parentRequired: 'OV008',
  shapeRefused: 'OV016',
  modeNotAllowed: 'OV017',
  parentUnconfirmed: 'OV018',
  confirmedUnder: 'OV019',
  nameRequestNotConfirmed: 'OV009',
  questionDraft: 'OV011',
  forbidden: '42501',
  invalid: '22023',
  duplicate: '23505',
  notFound: 'P0002',
  referenced: '23503',
  questionSetChanged: 'OV013',
  answersInvalidated: 'OV012',
  parentCycle: 'OV014',
  nominationsContradict: 'OV015',
  unconfirmed: 'OV020',
  incomplete: 'OV021',
  featureOff: 'OV022',
  localeNotSupported: 'OV023',
  opinionAnswerKept: 'OV024',
  answerOutsideLimit: 'OV025',
  termsOfUseNotAccepted: 'OV026',
  scaleNotMonotonic: 'OV027',
  outsideCategory: 'OV028',
  testMarkMismatch: 'OV029',
  testContestantLimit: 'OV030',
  previewLinkLimit: 'OV031',
  invalidLabel: 'OV101',
  reservedLabel: 'OV102',
  noTenantZone: 'OV103',
  primaryHost: 'OV104',
  projectArchived: 'OV105',
  ownAuthority: 'OV106',
  supportThrottled: 'OV107',
  projectLimit: 'OV108',
  archivedLimit: 'OV111',
  featureNotAllowed: 'OV109',
  keyReused: 'OV110',
  contestantLimit: 'OV112',
  noPlan: 'OV113',
  protectedElection: 'OV114',
  checkViolation: '23514',
  raised: 'P0001'
} as const;

/** The request header, as its name and value, by which a person confirms a change of an answered question. */
export const CONFIRM_ANSWER_CHANGE = ['x-openvaa-confirm', 'answers'] as const;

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
