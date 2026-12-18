import {
  ADMIN_QUESTION_CATEGORY_COLUMNS,
  ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS,
  ADMIN_QUESTION_COLUMNS,
  ADMIN_QUESTION_EDITOR_COLUMNS,
  ADMIN_QUESTION_INTERCHANGE_COLUMNS,
  AdminCandidateRowSchema,
  AdminEntityUpdateReplySchema,
  AdminInvitationReplySchema,
  AdminOrganizationRowSchema,
  AdminQuestionCategoryInterchangeRowSchema,
  AdminQuestionCategoryRowSchema,
  AdminQuestionEditorRowSchema,
  AdminQuestionInterchangeRowSchema,
  AdminQuestionRowSchema,
  ContestantAccountSummarySchema,
  ContestantAddressChangeSchema,
  ContestantAdminEnvelopeSchema,
  ContestantIdentifierRevealSchema,
  ContestantLinkCopySchema,
  ContestantLinkSentSchema,
  ContestantListPageSchema,
  diffToMoves,
  FeatureListSchema,
  fetchAllRows,
  isPlainObject,
  log,
  NominationActionsReplySchema,
  NominationPanelSchema,
  NotifyReplySchema,
  orderKeyBetween,
  orderKeyMoves,
  ParentEntityListSchema,
  PendingTasksAcrossPageSchema,
  PendingTasksPageSchema,
  ProjectInvitationReplySchema,
  ProjectPeoplePageSchema,
  QuestionAnswerCountsSchema,
  QuestionAnswersFitSchema,
  QuestionImportResultSchema,
  SendEmailResultSchema,
  SupportResolveReplySchema,
  SupportTicketsAcrossPageSchema,
  SupportTicketsPageSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { generateCategoryExternalId, generateQuestionExternalId } from '#lib/admin/questions/externalId.ts';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { isOfferedLocale } from '#lib/i18n/index.ts';
import { constants } from '#lib/utils/constants.ts';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import {
  removePublicAssets,
  removeUploadedEntityImages,
  uploadEntityImage as uploadEntityImageFile
} from '../utils/entityImageUpload';
import { mapRowToDb } from '../utils/mapRow';
import { parseWithPartialPreserve, reportParseFailure } from '../utils/parseOutcome';
import { isRefusal, REFUSAL_CODES } from '../utils/refusalCodes';
import { parseStoredImage } from '../utils/storageUrl';
import { readUserProjects } from '../utils/userProjects';
import type {
  AdminCandidateRow,
  AdminOrganizationRow,
  AdminQuestionCategoryFields,
  AdminQuestionCategoryInterchangeRow,
  AdminQuestionCategoryRow,
  AdminQuestionEditorRow,
  AdminQuestionFields,
  AdminQuestionInterchangeRow,
  AdminQuestionRow,
  ContestantAccountState,
  ContestantAccountSummary,
  ContestantAdminOperation,
  ContestantAdminRefusal,
  ContestantAdminResults,
  ContestantLinkMail,
  ContestantListPage,
  LocalizedString,
  NominationAction,
  NominationActionResult,
  NominationPanelElement,
  OrderKeyedRow,
  OrderKeyMove,
  ParentEntity,
  PendingTaskKind,
  PendingTasksAcrossPage,
  PendingTasksPage,
  ProjectPeoplePage,
  QuestionReorderPayload,
  SendEmailResult,
  ServedEntityType,
  StoredImage,
  SupportResolveResult,
  SupportTicketCategory,
  SupportTicketsAcrossPage,
  SupportTicketsPage,
  SupportTicketStatus
} from '@openvaa/app-shared';
import type { Enums, Json, TablesUpdate } from '@openvaa/supabase-types';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/questions/import/importPlan.type.ts';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type {
  ListJobRecordsOptions,
  SetQuestionLocaleOptions,
  SetQuestionOptions,
  StartJobRecordOptions,
  UpdateJobRecordOptions
} from '#lib/api/base/dataWriter.type.ts';
import type { JobInfo, JobMessage, JobMessageParams, JobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { EntityImageTable } from '../utils/entityImageUpload';
import type { ParseSource } from '../utils/parseOutcome.type';
import type { UserProjectsOutcome } from '../utils/userProjects';

/**
 * The event name a malformed or absent `send-email` result is reported under.
 *
 * A constant, never an interpolation: a downstream sink keys events on a stable message, and every varying value belongs in the attribute bag instead. It covers both non-`ok` outcomes because they are the same event from the operator's side: the function was invoked and did not report a usable outcome.
 */
const SEND_EMAIL_PARSE_FAILURE_MESSAGE = 'A send-email result did not match its schema.';

/**
 * Where the `send-email` result came from, for the failure record.
 *
 * {@link ParseSource} names a `table.column` because every other site in this adapter reads a JSONB column. This value is an Edge Function response, so the locator carries the function name in the same field, and one attribute bag shape serves every parse failure.
 */
const SEND_EMAIL_SOURCE: ParseSource = { column: 'send-email' };

/**
 * What {@link SupabaseAdminWriter.sendEmail} resolves to.
 *
 * The failure arm speaks the `type` discriminant of {@link DataApiActionResult}, which this class's other write methods already return. It is a union rather than a success shape with zeroed counts, so a caller has to read `type` before it can reach an outcome that was never verified.
 */
export type SendEmailOutcome =
  | { type: 'success'; sent: number; failed: number; results: SendEmailResult['results'] }
  | { type: 'failure'; status?: number };

/** The event name of a `contestant-admin` call that answered with no usable result. A constant, so a sink keys on it; the operation and the status go in the attributes. */
const CONTESTANT_ADMIN_FAILURE_MESSAGE = 'A contestant-admin call did not answer with a usable result.';

/** The event name of a `contestant-admin` answer or an admin RPC reply that did not match its schema. The call goes in the record's `column`. */
const ADMIN_ANSWER_PARSE_FAILURE_MESSAGE = 'An admin contestant answer did not match its schema.';

/** The event name of an admin write RPC that failed or replied out of shape. The RPC and the SQLSTATE go in the attributes. */
const ADMIN_RPC_FAILURE_MESSAGE = 'An admin contestant write did not complete.';

/** The event name of replaced branding files that could not be removed. */
const ORPHAN_BRANDING_MESSAGE = 'Replaced branding files could not be removed.';

/** The table of each entity type the admin pages serve, which is also the folder segment of its image uploads. */
const ADMIN_ENTITY_TABLES = {
  candidate: 'candidates',
  organization: 'organizations'
} as const satisfies Record<ServedEntityType, EntityImageTable>;

/** The CHECK of `projects` that refuses a locale list: empty, with a repeat or a malformed code, or without the default locale. */
const LOCALES_CHECK = 'projects_locales_check';

/**
 * What a `contestant-admin` operation resolves to: its result spread into the `success` arm, a refusal with its reason, or a failure.
 *
 * A failure is an invocation that did not answer 2xx (`status` is then its HTTP status, when the client reported one), or an answer that did not match its schema. Nothing of the request or the answer is carried on it.
 */
export type ContestantAdminOutcome<TOk extends object> =
  | ({ type: 'success' } & TOk)
  | { type: 'refused'; reason: ContestantAdminRefusal }
  | { type: 'failure'; status?: number };

/** The list's filters as the list query holds them. An absent filter does not narrow the list. */
export interface ContestantListFilters {
  state?: ContestantAccountState;
  confirmed?: boolean;
  /** An election id. */
  election?: string;
  /** A constituency id. */
  constituency?: string;
}

/** What one list page is asked with. The page size is the Edge Function's and is never sent. */
export interface ListContestantsOptions {
  /** The entity type listed. */
  tab: ServedEntityType;
  /** The search text. */
  q?: string;
  /** The page, from 1. */
  page: number;
  filters: ContestantListFilters;
  /** The locale names are sorted in; the project's default when absent. */
  locale?: string;
}

/** The account or the open invitation a link is for: a recovery link for an account, a sign-in link for an invitation. */
export type ContestantLinkTarget = { userId: string } | { invitationId: string };

/** The properties an administrator sets on an entity through `update_entity_properties`, the one writer of an entity's properties, mapped to their columns on the way. A candidate takes the person names, an organization `name`; both take the rest. */
export type AdminEntityChanges = {
  firstName?: string;
  lastName?: string;
  name?: LocalizedString;
  shortName?: LocalizedString | null;
  image?: StoredImage | null;
  confirmed?: boolean;
};

/** The outcome of a version-guarded write: saved with the row's new version, refused because the row changed since it was read, refused for the caller, or failed. */
export type VersionedWriteOutcome =
  { type: 'saved'; version: string } | { type: 'changed' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of an admin entity write, a {@link VersionedWriteOutcome}. */
export type AdminEntityUpdateOutcome = VersionedWriteOutcome;

/**
 * The outcome of reading the project's stored customization: the column as it is, unvalidated, so the editor can show a member that no longer passes, with the row's `updated_at` as the version a save carries. `version` is null when the project has no settings row yet.
 */
export type CustomizationReadOutcome =
  { type: 'success'; customization: Record<string, unknown>; version: string | null } | { type: 'failure' };

/** The outcome of saving the project's customization, a {@link VersionedWriteOutcome}. */
export type CustomizationSaveOutcome = VersionedWriteOutcome;

/** An entity as the admin page edits it, with `version` the exact `updated_at` string every write of it carries. */
export type AdminContestantEntity =
  | ({ entityType: 'candidate' } & AdminEntityFields & { firstName: string; lastName: string })
  | ({ entityType: 'organization' } & AdminEntityFields & { name: LocalizedString | null });

/** The fields every entity the admin page edits has. */
interface AdminEntityFields {
  id: string;
  shortName: LocalizedString | null;
  image: StoredImage | null;
  /** The public address of `image`, or null when the entity has none. */
  imageUrl: string | null;
  confirmed: boolean;
  externalId: string | null;
  version: string;
}

/** The outcome of reading an entity for the admin page. `not-found` is an entity the caller's row-level security does not show in this project. */
export type AdminContestantEntityOutcome =
  { type: 'success'; entity: AdminContestantEntity } | { type: 'not-found' } | { type: 'failure' };

/** The refusals every admin write RPC can answer besides its own. */
type AdminRpcRefusal = { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of detaching an editor. `not-found`: the user is no editor of the entity. */
export type AdminDetachOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of replacing an invitation: the new invitation, and its code once for a code invitation. */
export type AdminReplaceInvitationOutcome =
  { type: 'success'; invitationId: string; code: string | null } | AdminRpcRefusal;

/** The outcome of creating an invitation. `duplicate`: the address already holds an unclaimed invitation to the entity, expired or not. */
export type AdminCreateInvitationOutcome =
  { type: 'success'; invitationId: string } | { type: 'duplicate' } | AdminRpcRefusal;

/** The rows of one page of the pending-tasks queue, as `admin_pending_tasks` clamps it. */
export const PENDING_TASKS_PAGE_SIZE = 50;

/** The columns of an `admin_jobs` row a `JobInfo` is read from. */
const JOB_RECORD_COLUMNS =
  'job_id, job_type, author, end_status, progress, start_time, end_time, heartbeat_at, messages, created_at';

/** The statuses of a live job, one whose task is still running it. */
const LIVE_JOB_STATUSES: Array<JobStatus> = ['running', 'aborting'];

/** Every value of `admin_jobs.end_status`. */
const JOB_STATUSES: ReadonlyArray<JobStatus> = ['running', 'aborting', 'completed', 'failed', 'aborted'];

/** The most jobs one listing returns. */
export const JOB_LIST_LIMIT = 100;

/**
 * What one page of the pending-tasks queue is asked with. An absent filter does not narrow the queue.
 *
 * The keys are the ones the queue's address bar carries, so a query parsed from the URL is passed here as it is.
 */
export interface PendingTasksQuery {
  /** The kind of task shown; absent for every kind. */
  kind?: PendingTaskKind;
  /** An election id, in lower case; absent for every election. */
  election?: string;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the pending-tasks queue. */
export type PendingTasksOutcome = { type: 'success'; page: PendingTasksPage } | { type: 'failure' };

/**
 * The outcome of applying a list of nomination actions: `success` with the batch the call's notices share (null when it recorded none) and one result per action in their order, or a refusal of the whole call.
 *
 * `forbidden`: the caller may not resolve nominations in the project. `invalid`: an argument of another shape, which nothing was read for.
 */
export type NominationActionsOutcome =
  | { type: 'success'; batchId: string | null; results: Array<NominationActionResult> }
  | { type: 'forbidden' }
  | { type: 'invalid' }
  | { type: 'failure' };

/** The outcome of mailing a batch's request outcomes: how many mails the transport accepted and how many it did not, or a failure. */
export type NotifyOutcome = { type: 'success'; mailed: number; failed: number } | { type: 'failure' };

/** The outcome of an admin read of one entity. `not-found`: the entity is not the project's, or the caller may not read it. */
export type AdminEntityReadOutcome<TOk extends object> =
  ({ type: 'success' } & TOk) | { type: 'not-found' } | { type: 'failure' };

/** The outcome of listing a project's parties or alliances. */
export type ParentEntitiesOutcome = { type: 'success'; entities: Array<ParentEntity> } | { type: 'failure' };

/** The outcome of reading every category and question of the project, drafts included, each table in its stored order. */
export type QuestionsAndCategoriesOutcome =
  | { type: 'success'; categories: Array<AdminQuestionCategoryRow>; questions: Array<AdminQuestionRow> }
  | { type: 'failure' };

/** How many candidates and organizations answered one question. */
export type AnswerTotal = { candidates: number; organizations: number };

/** The answer counts of the project's questions, keyed by question id. A question with no entry has no answers. */
export type AnswerCounts = Map<string, AnswerTotal>;

/** The outcome of reading the answer counts. */
export type AnswerCountsOutcome = { type: 'success'; counts: AnswerCounts } | { type: 'failure' };

/** The outcome of reading one question, with the columns the editor writes, and its category. `not-found`: no such question is visible to the caller in this project. */
export type QuestionReadOutcome =
  | { type: 'success'; question: AdminQuestionEditorRow; category: AdminQuestionCategoryRow }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The outcome of reading one category with its questions in their stored order. `not-found`: no such category is visible to the caller in this project. */
export type QuestionCategoryReadOutcome =
  | { type: 'success'; category: AdminQuestionCategoryRow; questions: Array<AdminQuestionRow> }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The columns of a question category the admin edits. A null list means every election, constituency or entity type. */
export type QuestionCategoryFields = AdminQuestionCategoryFields;

/** The outcome of creating a question category: its id, or a refusal for the caller, or a failure. */
export type CreateCategoryOutcome = { type: 'created'; id: string } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a row. `not-found`: no such row is visible to the caller in this project. */
export type DeleteOutcome = { type: 'deleted' } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a question category. `notEmpty`: questions still belong to it. */
export type DeleteCategoryOutcome = DeleteOutcome | { type: 'notEmpty' };

/** The outcome of storing a new question order: `stale` when the categories or questions changed since the order was made. */
export type AdminReorderOutcome =
  { type: 'saved' } | { type: 'stale' } | { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** A question category as an export or an import reads it: every column the interchange maps, and its version, without its image. */
export type QuestionCategoryInterchangeRow = Omit<AdminQuestionCategoryInterchangeRow, 'image'>;

/** A question as an export or an import reads it: every column the interchange maps, the editor's columns and its version, without its image. */
export type QuestionInterchangeRow = Omit<AdminQuestionInterchangeRow, 'image'>;

/** The outcome of reading every category and question of the project for an export or an import, with how many of them carry an image. */
export type QuestionInterchangeRowsOutcome =
  | {
      type: 'success';
      categories: Array<QuestionCategoryInterchangeRow>;
      questions: Array<QuestionInterchangeRow>;
      imageCount: number;
    }
  | { type: 'failure' };

/** A row of the project's elections or constituencies with its external id, which is null when it has none. */
export type ScopeExternalIdRow = { id: string; external_id: string | null };

/** The outcome of reading the external ids of the project's elections and constituencies. */
export type ScopeExternalIdsOutcome =
  | { type: 'success'; elections: Array<ScopeExternalIdRow>; constituencies: Array<ScopeExternalIdRow> }
  | { type: 'failure' };

/** One question the answer-fit check asks about: its external id and the type, choices and custom data it would have. A key left out stands for the stored value, a null for no value. */
export type AnswersFitItem = { external_id: string; type?: string; choices?: unknown; custom_data?: unknown };

/** The outcome of the answer-fit check: by question external id, whether every stored answer still fits. A question the project lacks has no entry. */
export type AnswersFitOutcome = { type: 'success'; fits: Record<string, boolean> } | { type: 'failure' };

/**
 * The outcome of an import. `imported`: the rows created and updated across both collections. `changed` (OV007): a row the import touches was written, or an external id it creates was taken, since the plan's versions were read. `answersInvalidated` (OV012): the import would make a stored answer invalid. `invalid`: a payload or a value the database does not take.
 */
export type ImportQuestionsOutcome =
  | { type: 'imported'; created: number; updated: number }
  | { type: 'changed' }
  | { type: 'answersInvalidated' }
  | { type: 'invalid' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** The keys of {@link QuestionCategoryFields}, the only columns a category write sets. */
const QUESTION_CATEGORY_FIELD_KEYS = [
  'name',
  'short_name',
  'info',
  'category_type',
  'election_ids',
  'constituency_ids',
  'entity_type'
] as const satisfies ReadonlyArray<keyof QuestionCategoryFields>;

/** The outcome of reading every category of the project, drafts included, in their stored order. */
export type QuestionCategoriesOutcome =
  { type: 'success'; categories: Array<AdminQuestionCategoryRow> } | { type: 'failure' };

/** The outcome of reading the highest order key of a sibling list: null when the list is empty. */
type LastKeyOutcome = { type: 'success'; sortOrder: number | null } | { type: 'failure' };

/** The outcome of computing the order key that places a new row after every sibling. */
export type NextSortOrderOutcome = { type: 'success'; sortOrder: number } | { type: 'failure' };

/** The outcome of creating a question: its id, a refusal for the caller or for a value the database does not take, or a failure. */
export type CreateQuestionOutcome =
  { type: 'created'; id: string } | { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/**
 * The outcome of saving a question's columns. `changed` (OV007): the row was written since it was read. `answersInvalidated` (OV012): the change would make a stored answer invalid. `invalid`: a value the database does not take. `not-found`: no such question is visible to the caller in this project.
 */
export type SaveQuestionOutcome =
  | { type: 'saved'; version: string }
  | { type: 'changed' }
  | { type: 'answersInvalidated' }
  | { type: 'invalid' }
  | { type: 'forbidden' }
  | { type: 'not-found' }
  | { type: 'failure' };

/** The keys of {@link AdminQuestionFields}, the only columns a question write from the editor sets. */
export const QUESTION_FIELD_KEYS = [
  'name',
  'short_name',
  'info',
  'type',
  'category_id',
  'choices',
  'election_ids',
  'constituency_ids',
  'entity_type',
  'allow_open',
  'required',
  'custom_data',
  'sort_order'
] as const satisfies ReadonlyArray<keyof AdminQuestionFields>;

/** The SQLSTATEs of a question value the database does not take: a trigger's own check (P0001), a check constraint (23514) and an argument check (22023). */
const INVALID_QUESTION_CODES: ReadonlyArray<string> = ['P0001', '23514', '22023'];

/** Every category row of a read, parsed as a whole. */
const AdminQuestionCategoryRowsSchema = AdminQuestionCategoryRowSchema.array();

/** Every question row of a read, parsed as a whole. */
const AdminQuestionRowsSchema = AdminQuestionRowSchema.array();

/** Every category row of an interchange read, parsed as a whole. */
const AdminQuestionCategoryInterchangeRowsSchema = AdminQuestionCategoryInterchangeRowSchema.array();

/** Every question row of an interchange read, parsed as a whole. */
const AdminQuestionInterchangeRowsSchema = AdminQuestionInterchangeRowSchema.array();

/** The election and constituency rows an export or an import maps external ids with. */
const ScopeExternalIdRowsSchema = z.array(z.strictObject({ id: z.string(), external_id: z.string().nullable() }));

/** The project row an export names its file after. */
const ProjectNameRowSchema = z.strictObject({ name: z.string() });
/** What a new project is created with. An absent `locales` gives the project its default locale alone; an absent `subdomain` gives it no host. */
export interface CreateProjectOptions {
  /** The account the project is created in. */
  accountId: string;
  name: string;
  defaultLocale: string;
  locales?: Array<string>;
  /** The label of the project's primary host under the deployment's tenant zone. */
  subdomain?: string;
}

/**
 * The outcome of creating a project: `ok` with the new project's id, or a refusal.
 *
 * `forbidden`: the caller does not hold `account.manage_projects` on the account. `not-found`: the account does not exist, told only to a caller whose authority reaches every account. `invalid`: an argument the function does not take, or a row a CHECK constraint other than the locales check refuses. `invalid-label`, `reserved-label`, `no-tenant-zone` and `host-taken` refuse the subdomain: no DNS label, one the deployment reserves, a deployment without a tenant zone, a host another project holds. `invalid-locales`: the default or a listed locale is outside this deployment's pool, `supportedLocales`, or the list is empty, repeats a code or leaves out the default; a locale outside the pool is refused before any request.
 */
export type CreateProjectOutcome =
  | { type: 'ok'; projectId: string }
  | { type: 'forbidden' }
  | { type: 'not-found' }
  | { type: 'invalid' }
  | { type: 'invalid-label' }
  | { type: 'reserved-label' }
  | { type: 'no-tenant-zone' }
  | { type: 'host-taken' }
  | { type: 'invalid-locales' }
  | { type: 'failure' };

/** The lifecycle statuses of a project. */
export type ProjectStatus = Enums<'project_status'>;

/** The outcome of changing a project's status. `not-found`: no such project, told only to a caller whose authority reaches every account. */
export type SetProjectStatusOutcome =
  { type: 'ok' } | { type: 'forbidden' } | { type: 'not-found' } | { type: 'invalid' } | { type: 'failure' };

export type { UserProjectsOutcome } from '../utils/userProjects';

/** The grants and the unclaimed invitations of one page of a project's people, as `admin_project_people` takes its limit. */
export const PROJECT_PEOPLE_PAGE_SIZE = 50;

/** What one page of a project's people is asked with. An absent scope lists both. */
export interface ProjectPeopleQuery {
  scope?: 'project' | 'entity';
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of a project's people. `forbidden`: the caller does not hold `project.manage_editors` on the project. */
export type ProjectPeopleOutcome = { type: 'ok'; people: ProjectPeoplePage } | AdminRpcRefusal;

/**
 * The outcome of revoking a grant. `not-found`: the grant is not one of the project's, or is already gone, told only to a caller who may revoke some grant of the project, a project editor included. `own-authority`: the grant is what authorises the caller to revoke it, and it is kept.
 */
export type RevokeGrantOutcome = { type: 'ok' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRpcRefusal;

/** What one page of the combined pending-tasks queue is asked with. An absent filter does not narrow the queue; absent `projectIds` reads every project the caller reaches. */
export interface PendingTasksAcrossQuery {
  projectIds?: Array<string>;
  kind?: PendingTaskKind;
  /** The search text. */
  search?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the combined pending-tasks queue. `invalid`: a kind the queue does not have. */
export type PendingTasksAcrossOutcome =
  { type: 'ok'; page: PendingTasksAcrossPage } | { type: 'invalid' } | { type: 'failure' };

/**
 * The outcome of inviting a project editor or admin. `duplicate`: the address already holds an unclaimed project invitation of the project, whatever its role, expired or not; an expired one is listed by `listProjectPeople` with `expired` set, and `deleteInvitation` removes it. `forbidden`: the caller may not promise that role. `invalid`: an address no invitation can go to, or an argument the function does not take.
 */
export type InviteProjectMemberOutcome = { type: 'ok'; invitationId: string } | { type: 'duplicate' } | AdminRpcRefusal;

/** The outcome of deleting an unclaimed invitation. */
export type DeleteInvitationOutcome = { type: 'ok' } | { type: 'not-deleted' } | { type: 'failure' };

/**
 * The outcome of writing a project's enabled features. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. `invalid`: a malformed or repeated keyword, or an argument the function does not take.
 */
export type SetProjectFeaturesOutcome =
  { type: 'ok' } | { type: 'not-found' } | { type: 'invalid' } | { type: 'forbidden' } | { type: 'failure' };

/**
 * The outcome of {@link SupabaseAdminWriter.setProjectLocales}. `forbidden`: the caller does not hold `project.edit_project_settings` on the project. `not-found`: no such project, told only to a caller whose authority reaches every project. `invalid`: a locale outside `supportedLocales`, an empty list, a repeat, a default outside the list, or a value the database refuses.
 */
export type SetProjectLocalesOutcome =
  { type: 'ok' } | { type: 'forbidden' } | { type: 'not-found' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of reading the project's enabled features. `forbidden`: the caller may not read the project's structure. */
export type EnabledFeaturesOutcome =
  { type: 'ok'; features: Array<string> } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of recording the caller's contact opt-in. `forbidden`: the caller holds no direct admin grant on the project. */
export type ContactOptInOutcome = { type: 'ok' } | AdminRpcRefusal;

/** The rows of one page of the support queue, as `admin_support_tickets` clamps it. */
export const SUPPORT_TICKETS_PAGE_SIZE = 50;

/**
 * What one page of a project's support queue is asked with. An absent filter does not narrow the queue; `all` reads every status.
 *
 * The keys are the ones the Support page's address bar carries, so a query parsed from the URL is passed here as it is.
 */
export interface SupportTicketsQuery {
  status?: SupportTicketStatus | 'all';
  category?: SupportTicketCategory;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** What one page of the support queue over many projects is asked with; absent `projectIds` reads every project the caller reads tickets of. */
export interface SupportTicketsAcrossQuery extends SupportTicketsQuery {
  projectIds?: Array<string>;
}

/** The outcome of reading one page of a project's support queue. `forbidden`: the caller does not hold `feedback.read` on the project. `invalid`: a status or category the queue does not have. */
export type SupportTicketsOutcome = { type: 'success'; page: SupportTicketsPage } | AdminRpcRefusal;

/** The outcome of reading one page of the support queue over many projects. A project the caller cannot read contributes nothing, so there is no `forbidden`. */
export type SupportTicketsAcrossOutcome =
  { type: 'success'; page: SupportTicketsAcrossPage } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of resolving, reopening or marking tickets as spam: one result per item, in their order. `forbidden`: the caller does not hold `feedback.manage` on the project. */
export type ResolveSupportTicketsOutcome = { type: 'success'; results: Array<SupportResolveResult> } | AdminRpcRefusal;

/** The outcome of deleting tickets: how many of the project's tickets were deleted. `forbidden`: the caller does not hold `feedback.manage` on the project. */
export type DeleteSupportTicketsOutcome = { type: 'success'; deleted: number } | AdminRpcRefusal;

/**
 * Supabase implementation of admin-specific write operations.
 *
 * It provides the access point for:
 * - Question custom data operations (the merge_question_custom_data and merge_question_custom_data_locale RPCs)
 * - The admin job store (admin_jobs table)
 * - Email sending (send-email Edge Function)
 * - Contestant management: the `contestant-admin` Edge Function, the admin write RPCs and the entity read
 * - Nomination review: the pending-tasks queue, the nomination actions and their outcome mail, the nomination panel and the parent list
 * - Question management: the draft-inclusive category and question reads, the answer counts, the version-guarded draft and category writes, category creation and the question and category deletes, and the reorder, which writes only the order keys of the rows that move; and for export and import, the full-column reads of every category and question, the external ids of the elections and constituencies, the project's name, the read-only answer-fit check and the one-transaction import
 * - The question editor: the editor's question read, the category list, the last order key of a category, question creation and the version-guarded question save
 * - Project administration: projects, people, grants and the combined queue
 *
 * TODO: Rename to something more descriptive (future requirement).
 */
export class SupabaseAdminWriter extends supabaseAdapterMixin(UniversalAdapter) {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  /**
   * Whether the caller holds `permission` on this adapter's configured project, as the database's `user_can` answers it.
   *
   * Asked through this adapter's own client, so the answer is about the request's verified session and its `grants` claim -- the same claim every RLS policy reads -- and the matrix is never re-derived in TypeScript. The project is the adapter's configured one, never a caller-supplied id.
   *
   * Fails closed: an RPC error, which is logged by its SQLSTATE, or any answer other than a literal `true` is `false`.
   * @param permission - A member of the database's `grant_permission` enum.
   * @returns `true` only when `user_can` answers `true`.
   */
  async callerMayOnProject(permission: Enums<'grant_permission'>): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('user_can', {
      p_scope: 'project',
      p_target_id: this.projectId,
      p_permission: permission
    });
    if (error) {
      reportRpcFailure('user_can', error.code);
      return false;
    }
    return data === true;
  }

  /**
   * Update a question's custom data by merging new data into the existing JSONB.
   * Uses the `merge_question_custom_data` RPC function.
   */
  async updateQuestion({ id, data: { customData } }: SetQuestionOptions): Promise<DataApiActionResult> {
    if (!customData || typeof customData !== 'object')
      throw new Error(`Expected a customData object but got type: ${typeof customData}`);

    const { error } = await this.supabase.rpc('merge_question_custom_data', {
      p_question_id: id,
      p_patch: customData
    });
    if (error) throw new Error(`updateQuestion: ${error.message}`);
    return { type: 'success' as const };
  }

  /**
   * Write one locale's lists of a question's locale-keyed custom data (`arguments`, `infoSections`, `terms`), keeping the other locales' lists.
   * Uses the `merge_question_custom_data_locale` RPC function.
   */
  async updateQuestionLocale({
    id,
    locale,
    data: { customData }
  }: SetQuestionLocaleOptions): Promise<DataApiActionResult> {
    if (!customData || typeof customData !== 'object')
      throw new Error(`Expected a customData object but got type: ${typeof customData}`);

    const { error } = await this.supabase.rpc('merge_question_custom_data_locale', {
      p_question_id: id,
      p_locale: locale,
      p_patch: customData
    });
    if (error) throw new Error(`updateQuestionLocale: ${error.message}`);
    return { type: 'success' as const };
  }

  /**
   * Start an admin job: insert its `admin_jobs` row as `running`.
   *
   * The database admits one live job per project and feature, so a start while the feature has a live job is refused by the unique index and answers `undefined`. A live job whose task has stopped writing is set to `failed` before the row is inserted, so it does not hold the feature.
   * @param options - The feature, the admin starting it and the election it is scoped to.
   * @returns The new job, or `undefined` when a job of the feature is already live.
   */
  async startJobRecord({ jobType, author, electionId }: StartJobRecordOptions): Promise<JobInfo | undefined> {
    const { data, error } = await this.scopedFrom('admin_jobs')
      .insert({
        job_id: crypto.randomUUID(),
        job_type: jobType,
        author,
        election_id: electionId ?? null,
        end_status: 'running',
        start_time: new Date().toISOString()
      })
      .select(JOB_RECORD_COLUMNS)
      .single();
    if (error && isRefusal(error, 'duplicate')) return undefined;
    if (error) throw new Error(`startJobRecord: ${error.message}`);
    return jobInfoFromRow(data);
  }

  /**
   * Write a live job's row, as the task running the job does about once a second and once more when the job ends.
   *
   * Only a live row (`running` or `aborting`) is written: a finished row, or one the stale rule has set to `failed`, is left as it is.
   * @param options - The job and the columns to write.
   * @returns The job's status after the write, `aborting` when an admin has asked it to stop, or `undefined` when the job is no longer live.
   */
  async updateJobRecord({ jobId, data }: UpdateJobRecordOptions): Promise<JobStatus | undefined> {
    const { progress, messages, endStatus, input, output, metadata } = data;
    const { data: row, error } = await this.scopedFrom('admin_jobs')
      .update({
        ...(progress === undefined ? {} : { progress: Math.max(0, Math.min(1, progress)) }),
        ...(messages === undefined ? {} : { messages: messages as unknown as Json }),
        ...(endStatus === undefined ? {} : { end_status: endStatus, end_time: new Date().toISOString() }),
        ...(input === undefined ? {} : { input: input as Json }),
        ...(output === undefined ? {} : { output: output as Json }),
        ...(metadata === undefined ? {} : { metadata: metadata as Json })
      })
      .eq('job_id', jobId)
      .in('end_status', LIVE_JOB_STATUSES)
      .select('end_status')
      .maybeSingle();
    if (error) throw new Error(`updateJobRecord: ${error.message}`);
    return row ? toJobStatus(row.end_status) : undefined;
  }

  /**
   * List the project's live or ended jobs, newest first. The project's stale live jobs are first set to `failed`, so a job whose task has stopped is listed as ended.
   * @param options - Which jobs to list.
   * @returns The jobs, at most {@link JOB_LIST_LIMIT}.
   */
  async listJobRecords({ live, jobType, statuses, updatedAfter }: ListJobRecordsOptions): Promise<Array<JobInfo>> {
    const { error: staleError } = await this.supabase.rpc('fail_stale_admin_jobs', { p_project_id: this.projectId });
    if (staleError) throw new Error(`listJobRecords: ${staleError.message}`);
    let query = this.scopedFrom('admin_jobs')
      .select(JOB_RECORD_COLUMNS)
      .order('start_time', { ascending: false })
      .limit(JOB_LIST_LIMIT);
    query = live ? query.in('end_status', LIVE_JOB_STATUSES) : query.not('end_status', 'in', `(${LIVE_JOB_STATUSES})`);
    if (jobType) query = query.eq('job_type', jobType);
    if (statuses) query = query.in('end_status', [...statuses]);
    if (updatedAfter) query = query.gt('updated_at', updatedAfter.toISOString());
    const { data, error } = await query;
    if (error) throw new Error(`listJobRecords: ${error.message}`);
    return data.map(jobInfoFromRow);
  }

  /**
   * Read one job of the project.
   * @param jobId - The job's id.
   * @returns The job, or `undefined` when the project has no such job.
   */
  async getJobRecord(jobId: string): Promise<JobInfo | undefined> {
    const { error: staleError } = await this.supabase.rpc('fail_stale_admin_jobs', { p_project_id: this.projectId });
    if (staleError) throw new Error(`getJobRecord: ${staleError.message}`);
    const { data, error } = await this.scopedFrom('admin_jobs')
      .select(JOB_RECORD_COLUMNS)
      .eq('job_id', jobId)
      .maybeSingle();
    if (error) throw new Error(`getJobRecord: ${error.message}`);
    return data ? jobInfoFromRow(data) : undefined;
  }

  /**
   * Ask running jobs of the project to stop by setting them `aborting`. The task running each job reads this on its next write and stops at its next abort check.
   * @param jobId - The job to stop, or none to stop every running job of the project.
   * @returns The number of jobs asked to stop.
   */
  async requestJobAbort(jobId?: string): Promise<number> {
    let query = this.scopedFrom('admin_jobs').update({ end_status: 'aborting' }).eq('end_status', 'running');
    if (jobId) query = query.eq('job_id', jobId);
    const { data, error } = await query.select('job_id');
    if (error) throw new Error(`requestJobAbort: ${error.message}`);
    return data.length;
  }

  /**
   * Send emails via the send-email Edge Function.
   *
   * Each template is `{ subject, body }`, the shape the function validates; it renders `body` as both the plain-text and the HTML part, escaping substituted values in the HTML one.
   *
   * The response is validated before `sent`, `failed` and `results` are read. `sent` and `failed` are absent from the dry-run branch, which sends nothing, so both default to zero.
   *
   * A response that fails validation, or an invocation that answers with no body at all, returns the failure arm of {@link SendEmailOutcome} and emits one structured record. A transport error throws instead, because it signals that nothing was attempted.
   */
  async sendEmail({
    templates,
    recipientUserIds,
    from,
    dryRun
  }: {
    templates: Record<string, { subject: string; body: string }>;
    recipientUserIds: Array<string>;
    from?: string;
    dryRun?: boolean;
  }): Promise<SendEmailOutcome> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.supabase.functions.invoke('send-email', {
        body: {
          templates,
          recipient_user_ids: recipientUserIds,
          // The Edge Function refuses an invocation naming a project other than the one its deployment serves, so the names rendered into these messages can only come from this project.
          project_id: this.projectId,
          from,
          dry_run: dryRun
        }
      })
    );

    if (error) throw new Error(`send-email: ${error.message}`);

    const outcome = parseWithPartialPreserve<SendEmailResult>(
      SendEmailResultSchema,
      data,
      SEND_EMAIL_SOURCE,
      SEND_EMAIL_PARSE_FAILURE_MESSAGE
    );

    if (outcome.status !== 'ok') {
      // The helper reports a `malformed` outcome itself and stays silent for an `absent` one, which is right for a column and wrong for an invocation, so the `absent` record is emitted here. Either way exactly one record is emitted, carrying the function name, the issue paths and the refused key names, never the recipient addresses or message bodies the payload holds.
      if (outcome.status === 'absent')
        reportParseFailure(SEND_EMAIL_PARSE_FAILURE_MESSAGE, SEND_EMAIL_SOURCE, [], false);
      // A partially preserved survivor is not reported as a success: its counts come from a response that did not validate as a whole.
      return { type: 'failure' as const };
    }

    return {
      type: 'success' as const,
      sent: outcome.value.sent ?? 0,
      failed: outcome.value.failed ?? 0,
      results: outcome.value.results
    };
  }

  /**
   * One page of the contestant list.
   * @param options - The list query and the locale names are sorted in.
   * @returns The page, or a refusal or a failure.
   */
  async listContestants({
    tab,
    q,
    page,
    filters,
    locale
  }: ListContestantsOptions): Promise<ContestantAdminOutcome<{ page: ContestantListPage }>> {
    const outcome = await this.#invokeContestantAdmin('list', ContestantListPageSchema, {
      entity_type: tab,
      query: q ?? null,
      filters: {
        account_state: filters.state,
        confirmed: filters.confirmed,
        election_id: filters.election,
        constituency_id: filters.constituency
      },
      page,
      locale
    });
    return outcome.type === 'success' ? { type: 'success', page: outcome.result } : outcome;
  }

  /**
   * The support summary of an entity's accounts, invitations and history.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The summary, `refused` with `not-found` for an entity that is not the project's, or a failure.
   */
  async getContestantAccount(
    type: ServedEntityType,
    id: string
  ): Promise<ContestantAdminOutcome<{ summary: ContestantAccountSummary }>> {
    const outcome = await this.#invokeContestantAdmin('account', ContestantAccountSummarySchema, {
      entity_type: type,
      entity_id: id
    });
    return outcome.type === 'success' ? { type: 'success', summary: outcome.result } : outcome;
  }

  /**
   * The full identifier of one account of the entity. The Edge Function records the reveal.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The account.
   * @returns `{ value }`, null when the account has none, or a refusal or a failure.
   */
  async revealIdentifier(
    type: ServedEntityType,
    id: string,
    userId: string
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['reveal']>> {
    const outcome = await this.#invokeContestantAdmin('reveal', ContestantIdentifierRevealSchema, {
      entity_type: type,
      entity_id: id,
      user_id: userId
    });
    return outcome.type === 'success' ? { type: 'success', ...outcome.result } : outcome;
  }

  /**
   * Change the address of one account of the entity, and mail a notice to the old and the new address.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The account.
   * @param email - The new address.
   * @returns The address now set and whether a notice failed, or `taken`, `placeholder`, `privileged` or `not-found`, or a failure.
   */
  async changeAddress(
    type: ServedEntityType,
    id: string,
    userId: string,
    email: string
  ): Promise<ContestantAdminOutcome<{ email: string; noticeFailed: boolean; auditFailed: boolean }>> {
    const outcome = await this.#invokeContestantAdmin('change-address', ContestantAddressChangeSchema, {
      entity_type: type,
      entity_id: id,
      user_id: userId,
      email
    });
    return outcome.type === 'success'
      ? {
          type: 'success',
          email: outcome.result.email,
          noticeFailed: outcome.result.notice_failed,
          auditFailed: outcome.result.audit_failed
        }
      : outcome;
  }

  /**
   * Mail a recovery link to an account of the entity, or a sign-in link to an open invitation of it.
   * @param type - The entity type.
   * @param id - The entity.
   * @param target - The account or the invitation.
   * @returns The mail sent, or `throttled`, `no-address`, `privileged` or `not-found`, or a failure.
   */
  async sendSignInLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<{ mail: ContestantLinkMail }>> {
    const outcome = await this.#invokeContestantAdmin(
      'send-link',
      ContestantLinkSentSchema,
      linkBody(type, id, target)
    );
    return outcome.type === 'success' ? { type: 'success', ...outcome.result } : outcome;
  }

  /**
   * Make the link {@link sendSignInLink} would mail and return it instead, once. The link is as good as a password: it is returned only inside the `success` arm and is never logged here.
   * @param type - The entity type.
   * @param id - The entity.
   * @param target - The account or the invitation.
   * @returns The mail kind and the link, or the refusals of {@link sendSignInLink}, or a failure.
   */
  async copySignInLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['copy-link']>> {
    const outcome = await this.#invokeContestantAdmin(
      'copy-link',
      ContestantLinkCopySchema,
      linkBody(type, id, target)
    );
    return outcome.type === 'success' ? { type: 'success', ...outcome.result } : outcome;
  }

  /**
   * Read an entity for the admin page, through the caller's own row-level security in this project.
   *
   * `version` is the row's `updated_at` exactly as PostgREST delivered it, never passed through `Date`, so the database compares it with the stored value unchanged.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The entity, `not-found` when no row is visible, or a failure for a read error or a row out of shape.
   */
  async getContestantEntity(type: ServedEntityType, id: string): Promise<AdminContestantEntityOutcome> {
    if (type === 'candidate') {
      const { data, error } = await this.scopedFrom('candidates')
        .select('id, first_name, last_name, short_name, image, confirmed, external_id, updated_at')
        .eq('id', id)
        .maybeSingle();
      return this.#entityOutcome(type, error, data, (row) => {
        const parsed = AdminCandidateRowSchema.safeParse(row);
        return parsed.success ? candidateEntity(parsed.data) : undefined;
      });
    }
    const { data, error } = await this.scopedFrom('organizations')
      .select('id, name, short_name, image, confirmed, external_id, updated_at')
      .eq('id', id)
      .maybeSingle();
    return this.#entityOutcome(type, error, data, (row) => {
      const parsed = AdminOrganizationRowSchema.safeParse(row);
      return parsed.success ? organizationEntity(parsed.data) : undefined;
    });
  }

  /**
   * Set columns of an entity as an administrator, while the row still holds the version the edit was made on.
   * @param type - The entity type.
   * @param id - The entity.
   * @param changes - The columns to set; a column left out keeps its value.
   * @param expectedVersion - The `updated_at` the entity was read with.
   * @returns `saved` with the new version, `changed` when the row was written since it was read, `forbidden`, or a failure.
   */
  async updateEntity(
    type: ServedEntityType,
    id: string,
    changes: AdminEntityChanges,
    expectedVersion: string
  ): Promise<AdminEntityUpdateOutcome> {
    const { data, error } = await this.supabase.rpc('update_entity_properties', {
      p_entity_type: type,
      p_entity_id: id,
      p_properties: mapRowToDb(changes) as Json,
      p_expected_version: expectedVersion
    });
    if (error) {
      if (isRefusal(error, 'rowChanged')) return { type: 'changed' };
      reportRpcFailure('update_entity_properties', error.code);
      if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };
      return { type: 'failure' };
    }
    const reply = AdminEntityUpdateReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('update_entity_properties', reply.error);
    return { type: 'saved', version: reply.data.updated_at };
  }

  /**
   * Upload a new image for an entity and set it, while the row still holds the version the edit was made on.
   *
   * The file goes through the shared upload helper, so its path is `<project>/<table>/<id>/<uuid>.<known-ext>`. When the write does not land, `changed` included, the uploaded file is removed, best effort, so no file is left that no row names.
   * @param type - The entity type.
   * @param id - The entity.
   * @param file - The image file.
   * @param expectedVersion - The `updated_at` the entity was read with. Never null: the database refuses a write without a version.
   * @returns The {@link updateEntity} outcome, or a failure when the upload is refused.
   */
  async uploadEntityImage(
    type: ServedEntityType,
    id: string,
    file: File,
    expectedVersion: string
  ): Promise<AdminEntityUpdateOutcome> {
    let path: string;
    try {
      path = await uploadEntityImageFile({
        client: this.supabase,
        projectId: this.projectId,
        table: ADMIN_ENTITY_TABLES[type],
        id,
        file
      });
    } catch {
      reportRpcFailure('storage.upload', undefined);
      return { type: 'failure' };
    }
    const outcome = await this.updateEntity(type, id, { image: { path } }, expectedVersion);
    if (outcome.type !== 'saved') await removeUploadedEntityImages(this.supabase, [path]);
    return outcome;
  }

  /**
   * Remove one user's editor grant on the entity. The user's account stays.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The editor.
   * @returns `success`, `not-found` when the user is no editor of the entity, `forbidden`, `invalid` or a failure.
   */
  async detachEditor(type: ServedEntityType, id: string, userId: string): Promise<AdminDetachOutcome> {
    const { error } = await this.supabase.rpc('admin_detach_entity_editor', {
      p_entity_type: type,
      p_entity_id: id,
      p_user_id: userId
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('admin_detach_entity_editor', error.code);
    if (isRefusal(error, 'notFound')) return { type: 'not-found' };
    return rpcRefusalOf(error, ['forbidden', 'invalid']);
  }

  /**
   * Replace an unclaimed invitation of the entity, in the project this writer serves: an email invitation by one to the given or the same address, a code invitation by one with a new code.
   * @param type - The entity type.
   * @param id - The entity the invitation must be to.
   * @param invitationId - The invitation.
   * @param options.email - The new address of an email invitation.
   * @param options.expiresAt - When the new invitation expires; never when absent.
   * @returns The new invitation and its code, once, or `forbidden` (an invitation of another entity or project included), `invalid` or a failure.
   */
  async replaceInvitation(
    type: ServedEntityType,
    id: string,
    invitationId: string,
    { email, expiresAt }: { email?: string; expiresAt?: string } = {}
  ): Promise<AdminReplaceInvitationOutcome> {
    const { data, error } = await this.supabase.rpc('admin_replace_invitation', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_entity_id: id,
      p_invitation_id: invitationId,
      ...(email === undefined ? {} : { p_email: email }),
      ...(expiresAt === undefined ? {} : { p_expires_at: expiresAt })
    });
    if (error) {
      reportRpcFailure('admin_replace_invitation', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const reply = AdminInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_replace_invitation', reply.error);
    return { type: 'success', invitationId: reply.data.invitation_id, code: reply.data.code };
  }

  /**
   * Invite an address to edit the entity. Nothing is mailed: {@link sendSignInLink} mails the invitation's link.
   * @param type - The entity type.
   * @param id - The entity.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns The invitation, `duplicate` when the address holds an unclaimed invitation to the entity, expired or not, `invalid` for an address no invitation can go to, `forbidden`, or a failure.
   */
  async createInvitation(
    type: ServedEntityType,
    id: string,
    email: string,
    expiresAt?: string
  ): Promise<AdminCreateInvitationOutcome> {
    const { data, error } = await this.supabase.rpc('admin_create_invitation', {
      p_entity_type: type,
      p_entity_id: id,
      p_email: email,
      ...(expiresAt === undefined ? {} : { p_expires_at: expiresAt })
    });
    if (error) {
      reportRpcFailure('admin_create_invitation', error.code);
      if (isRefusal(error, 'duplicate')) return { type: 'duplicate' };
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const reply = AdminInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_create_invitation', reply.error);
    return { type: 'success', invitationId: reply.data.invitation_id };
  }

  /**
   * One page of the project's pending tasks, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or a failure for an error, a refused read or a page out of shape.
   */
  async listPendingTasks({ kind, election, q, page }: PendingTasksQuery): Promise<PendingTasksOutcome> {
    const { data, error } = await this.supabase.rpc('admin_pending_tasks', {
      p_project_id: this.projectId,
      // reason: the generator types every argument non-null, and NULL is how the function is told not to filter by kind, election or text.
      p_kind: (kind ?? null) as string,
      // reason: as above.
      p_election_id: (election ?? null) as string,
      // reason: as above.
      p_search: (q ?? null) as string,
      p_offset: (Math.max(1, Math.trunc(page)) - 1) * PENDING_TASKS_PAGE_SIZE,
      p_limit: PENDING_TASKS_PAGE_SIZE
    });
    if (error || data === null) {
      reportRpcFailure('admin_pending_tasks', error ? error.code : 'refused');
      return { type: 'failure' };
    }
    const parsed = PendingTasksPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_pending_tasks', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * Apply a list of nomination actions. Each action is written on its own, so its result is its own; versions are passed exactly as they were read.
   * @param actions - The actions, 1 to 1000.
   * @returns `success` with one result per action, or `forbidden`, `invalid` or a failure for the whole call.
   */
  async nominationActions(actions: Array<NominationAction>): Promise<NominationActionsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_nomination_actions', {
      p_project_id: this.projectId,
      p_actions: actions as Array<Json>
    });
    if (error) {
      reportRpcFailure('admin_nomination_actions', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const reply = NominationActionsReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_nomination_actions', reply.error);
    const { results } = reply.data;
    if (results.length !== actions.length || results.some((result, index) => result.index !== index)) {
      reportRpcFailure('admin_nomination_actions', 'results');
      return { type: 'failure' };
    }
    return { type: 'success', batchId: reply.data.batch_id, results };
  }

  /**
   * Mail the request outcomes a call of {@link nominationActions} recorded under its batch. The resolution stands whether or not a mail goes out.
   *
   * One call of the function mails the notices of a limited number of contestants and answers `more` while others remain, so the call is repeated until none do. Each call claims the notices it mails, so every repetition makes progress.
   * @param batchId - The batch the call answered.
   * @returns The counts of mails accepted and failed over every call, or a failure when a call fails.
   */
  async notifyOutcome(batchId: string): Promise<NotifyOutcome> {
    let mailed = 0;
    let failed = 0;
    for (;;) {
      const outcome = await this.#invokeContestantAdmin('notify', NotifyReplySchema, { batch_id: batchId });
      if (outcome.type !== 'success') {
        if (outcome.type === 'refused') reportRpcFailure('contestant-admin.notify', outcome.reason);
        return { type: 'failure' };
      }
      mailed += outcome.result.mailed;
      failed += outcome.result.failed;
      if (!outcome.result.more) return { type: 'success', mailed, failed };
    }
  }

  /**
   * The nominations of one entity, each with its parent's status, for the admin panel.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The nominations, `not-found`, or a failure.
   */
  async getNominationPanel(
    type: ServedEntityType,
    id: string
  ): Promise<AdminEntityReadOutcome<{ nominations: Array<NominationPanelElement> }>> {
    const { data, error } = await this.supabase.rpc('admin_get_nomination_panel', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_entity_id: id
    });
    if (error) {
      reportRpcFailure('admin_get_nomination_panel', error.code);
      return { type: 'failure' };
    }
    if (data === null) return { type: 'not-found' };
    const parsed = NominationPanelSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_get_nomination_panel', parsed.error);
    return { type: 'success', nominations: parsed.data };
  }

  /**
   * The project's parties or alliances, by id and name, for a link or merge choice.
   * @param kind - `organization` for parties, `alliance` for alliances.
   * @returns The entities, or a failure.
   */
  async listParentEntities(kind: 'organization' | 'alliance'): Promise<ParentEntitiesOutcome> {
    const table = kind === 'organization' ? 'organizations' : 'alliances';
    const { data, error } =
      kind === 'organization'
        ? await this.scopedFrom('organizations').select('id, name')
        : await this.scopedFrom('alliances').select('id, name');
    if (error) {
      reportRpcFailure(`${table}.select`, error.code);
      return { type: 'failure' };
    }
    const parsed = ParentEntityListSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure(`${table}.select`, parsed.error);
    return { type: 'success', entities: parsed.data };
  }

  /**
   * Read every category and every question of the project, drafts included, from the tables on the admin's own session under row-level security. Each table is in its stored order: `sort_order` with unset last, then `id`.
   *
   * `updated_at` is the version every write of the row carries, exactly as PostgREST delivered it, never passed through `Date`.
   * @returns Both tables' rows, or a failure for a read error or any row out of shape.
   */
  async listQuestionsAndCategories(): Promise<QuestionsAndCategoriesOutcome> {
    let categories: QuestionCategoriesOutcome;
    let questionRows: Array<unknown>;
    try {
      [categoryRows, questionRows] = await Promise.all([
        fetchAllRows<unknown>(
          (from, to) =>
            this.scopedFrom('question_categories')
              .select(ADMIN_QUESTION_CATEGORY_COLUMNS)
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readQuestionManagement' }
        ),
        fetchAllRows<unknown>(
          (from, to) =>
            this.scopedFrom('questions')
              .select(ADMIN_QUESTION_COLUMNS)
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readQuestionManagement' }
        )
      ]);
    } catch {
      reportRpcFailure('questions.select', 'read');
      return { type: 'failure' };
    }
    if (categories.type === 'failure') return categories;
    const questions = AdminQuestionRowsSchema.safeParse(questionRows);
    if (!questions.success) return reportAnswerFailure('questions.select', questions.error);
    return { type: 'success', categories: categories.categories, questions: questions.data };
  }

  /**
   * Read how many candidates and organizations answered each question of the project, through `admin_question_answer_counts` on the admin's own session. The project is this adapter's, never a caller's.
   * @returns The counts keyed by question id, or a failure for an error, no answer or a row out of shape.
   */
  async getQuestionAnswerCounts(): Promise<AnswerCountsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_question_answer_counts', { p_project_id: this.projectId });
    if (error || data === null) {
      reportRpcFailure('admin_question_answer_counts', error ? error.code : 'refused');
      return { type: 'failure' };
    }
    const parsed = QuestionAnswerCountsSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_question_answer_counts', parsed.error);
    const counts: AnswerCounts = new Map();
    for (const row of parsed.data)
      counts.set(row.question_id, { candidates: row.candidate_count, organizations: row.organization_count });
    return { type: 'success', counts };
  }

  /**
   * Read every category and every question of the project, drafts included, with every column an export or an import maps, on the admin's own session under row-level security. Each table is in its stored order: `sort_order` with unset last, then `id`.
   *
   * The image column is read only to be counted: each row is answered without it, because the interchange format does not carry images. `updated_at` is the row version an import carries, exactly as PostgREST delivered it, never passed through `Date`.
   * @returns Both tables' rows without their images and the number of rows with an image, or a failure for a read error or any row out of shape.
   */
  async listQuestionInterchangeRows(): Promise<QuestionInterchangeRowsOutcome> {
    let categoryRows: Array<unknown>;
    let questionRows: Array<unknown>;
    try {
      [categoryRows, questionRows] = await Promise.all([
        fetchAllRows<unknown>(
          (from, to) =>
            this.scopedFrom('question_categories')
              .select(ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS)
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readQuestionInterchangeRows' }
        ),
        fetchAllRows<unknown>(
          (from, to) =>
            this.scopedFrom('questions')
              .select(ADMIN_QUESTION_INTERCHANGE_COLUMNS)
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readQuestionInterchangeRows' }
        )
      ]);
    } catch {
      reportRpcFailure('question_categories.select', 'read');
      return { type: 'failure' };
    }
    const categories = AdminQuestionCategoryInterchangeRowsSchema.safeParse(categoryRows);
    if (!categories.success) return reportAnswerFailure('question_categories.select', categories.error);
    const questions = AdminQuestionInterchangeRowsSchema.safeParse(questionRows);
    if (!questions.success) return reportAnswerFailure('questions.select', questions.error);
    const imageCount = [...categories.data, ...questions.data].filter(({ image }) => image !== null).length;
    return {
      type: 'success',
      categories: categories.data.map(withoutImage),
      questions: questions.data.map(withoutImage),
      imageCount
    };
  }

  /**
   * Read the id and external id of every election and every constituency of the project, on the admin's own session under row-level security, for mapping scope lists between uuids and external ids.
   * @returns Both tables' rows, or a failure for a read error or any row out of shape.
   */
  async listScopeExternalIds(): Promise<ScopeExternalIdsOutcome> {
    let electionRows: Array<unknown>;
    let constituencyRows: Array<unknown>;
    try {
      [electionRows, constituencyRows] = await Promise.all([
        fetchAllRows<unknown>(
          (from, to) => this.scopedFrom('elections').select('id, external_id').order('id').range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readScopeExternalIds' }
        ),
        fetchAllRows<unknown>(
          (from, to) => this.scopedFrom('constituencies').select('id, external_id').order('id').range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readScopeExternalIds' }
        )
      ]);
    } catch {
      reportRpcFailure('elections.select', 'read');
      return { type: 'failure' };
    }
    const elections = ScopeExternalIdRowsSchema.safeParse(electionRows);
    if (!elections.success) return reportAnswerFailure('elections.select', elections.error);
    const constituencies = ScopeExternalIdRowsSchema.safeParse(constituencyRows);
    if (!constituencies.success) return reportAnswerFailure('constituencies.select', constituencies.error);
    return { type: 'success', elections: elections.data, constituencies: constituencies.data };
  }

  /**
   * Read the name of this adapter's project, which an export names its file after, on the admin's own session. The project row is read by the adapter's own project id, never a caller's.
   * @returns The name, or null when the row cannot be read or has no usable name.
   */
  async getProjectName(): Promise<string | null> {
    try {
      const { data, error } = await this.supabase
        .from('projects')
        .select('name')
        .eq('id', this.projectId)
        .maybeSingle();
      if (error) {
        reportRpcFailure('projects.select', error.code);
        return null;
      }
      const parsed = ProjectNameRowSchema.safeParse(data);
      return parsed.success && parsed.data.name.trim() !== '' ? parsed.data.name : null;
    } catch {
      reportRpcFailure('projects.select', 'threw');
      return null;
    }
  }

  /**
   * Ask the database whether every stored answer of each given question still fits the type, choices and custom data it would have, through the read-only `admin_question_answers_fit` on the admin's own session. The project is this adapter's, never a caller's. Nothing is written and no row is locked.
   * @param items - The questions by external id, each with only the keys that change.
   * @returns The verdicts by external id, or a failure, reported by its SQLSTATE alone.
   */
  async questionAnswersFit(items: ReadonlyArray<AnswersFitItem>): Promise<AnswersFitOutcome> {
    let response: { data: unknown; error: { code?: string } | null };
    try {
      response = await this.supabase.rpc('admin_question_answers_fit', {
        p_project_id: this.projectId,
        p_questions: [...items] as Json
      });
    } catch {
      reportRpcFailure('admin_question_answers_fit', 'threw');
      return { type: 'failure' };
    }
    if (response.error || response.data === null) {
      reportRpcFailure('admin_question_answers_fit', response.error ? response.error.code : 'refused');
      return { type: 'failure' };
    }
    const parsed = QuestionAnswersFitSchema.safeParse(response.data);
    if (!parsed.success) return reportAnswerFailure('admin_question_answers_fit', parsed.error);
    return {
      type: 'success',
      fits: Object.fromEntries(parsed.data.map(({ external_id, fits }) => [external_id, fits]))
    };
  }

  /**
   * Commit an import in one transaction through `admin_import_questions`, on the admin's own session. The project is this adapter's, never a caller's: the function stamps it on every item, locks the rows the versions name and refuses the whole import when any of them differs.
   *
   * The versions are the `updated_at` strings exactly as PostgREST delivered them, never passed through `Date`, so the database compares them at full precision; a created external id carries `null`.
   * @param items - The categories and questions to write, categories first, referencing rows only by external id.
   * @param versions - The version of every row the import touches.
   * @returns `imported` with the created and updated counts; `changed` (OV007); `answersInvalidated` (OV012); `forbidden` (42501); `invalid` (P0001, 23514, 22023); or a failure for any other code, a thrown call or an answer out of shape. Only the SQLSTATE is logged.
   */
  async importQuestions(
    items: ImportCommit['items'],
    versions: ReadonlyArray<ImportRowVersion>
  ): Promise<ImportQuestionsOutcome> {
    let response: { data: unknown; error: { code?: string } | null };
    try {
      response = await this.supabase.rpc('admin_import_questions', {
        p_project_id: this.projectId,
        p_data: items as Json,
        p_versions: [...versions] as Json
      });
    } catch {
      reportRpcFailure('admin_import_questions', 'threw');
      return { type: 'failure' };
    }
    const { data, error } = response;
    if (error) {
      reportRpcFailure('admin_import_questions', error.code);
      return questionWriteRefusalOf(error, ['rowChanged', 'answersInvalidated', 'forbidden']);
    }
    const parsed = QuestionImportResultSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_import_questions', parsed.error);
    const collections = [parsed.data.question_categories, parsed.data.questions];
    return {
      type: 'imported',
      created: collections.reduce((sum, counts) => sum + (counts?.created ?? 0), 0),
      updated: collections.reduce((sum, counts) => sum + (counts?.updated ?? 0), 0)
    };
  }

  /**
   * Read one question of the project, draft or not, with the columns the editor writes and its category, on the admin's own session under row-level security.
   *
   * `updated_at` is the version every write of the row carries, exactly as PostgREST delivered it, never passed through `Date`.
   * @param id - The question.
   * @returns The question and its category, `not-found`, or a failure for a read error or a row out of shape.
   */
  async getQuestion(id: string): Promise<QuestionReadOutcome> {
    const { data, error } = await this.scopedFrom('questions')
      .select(ADMIN_QUESTION_EDITOR_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error) {
      reportRpcFailure('questions.select', error.code);
      return { type: 'failure' };
    }
    if (data == null) return { type: 'not-found' };
    const question = AdminQuestionEditorRowSchema.safeParse(data);
    if (!question.success) return reportAnswerFailure('questions.select', question.error);
    const category = await this.#readCategory(question.data.category_id);
    if (category.type === 'not-found') {
      reportRpcFailure('question_categories.select', 'missing');
      return { type: 'failure' };
    }
    if (category.type === 'failure') return category;
    return { type: 'success', question: question.data, category: category.category };
  }

  /**
   * Read one category of the project, draft or not, with every question in it in the list's order, on the admin's own session under row-level security.
   *
   * `updated_at` is the version every write of the row carries, exactly as PostgREST delivered it, never passed through `Date`.
   * @param id - The category.
   * @returns The category and its questions, `not-found`, or a failure for a read error or a row out of shape.
   */
  async getQuestionCategory(id: string): Promise<QuestionCategoryReadOutcome> {
    const category = await this.#readCategory(id);
    if (category.type !== 'success') return category;
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom('questions')
            .select(ADMIN_QUESTION_COLUMNS)
            .eq('category_id', id)
            .order('sort_order', { nullsFirst: false })
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'getQuestionCategory' }
      );
    } catch {
      reportRpcFailure('questions.select', 'read');
      return { type: 'failure' };
    }
    const questions = AdminQuestionRowsSchema.safeParse(rows);
    if (!questions.success) return reportAnswerFailure('questions.select', questions.error);
    return { type: 'success', category: category.category, questions: questions.data };
  }

  /**
   * Publish or unpublish a question, while the row still holds the version it was read with, on the admin's own session under row-level security.
   * @param id - The question.
   * @param draft - Whether the question is a draft afterwards.
   * @param expectedVersion - The `updated_at` the question was read with.
   * @returns `saved` with the new version, `changed` (OV007) when the row was written since it was read, `forbidden` (42501), or a failure.
   */
  async setQuestionDraft(id: string, draft: boolean, expectedVersion: string): Promise<VersionedWriteOutcome> {
    const { data, error } = await this.scopedFrom('questions')
      .update({ draft, updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return versionedWriteOutcome('questions.update', error, data);
  }

  /**
   * Publish or unpublish a question category, while the row still holds the version it was read with, on the admin's own session under row-level security. Its questions keep their own draft flags.
   * @param id - The category.
   * @param draft - Whether the category is a draft afterwards.
   * @param expectedVersion - The `updated_at` the category was read with.
   * @returns `saved` with the new version, `changed` (OV007) when the row was written since it was read, `forbidden` (42501), or a failure.
   */
  async setCategoryDraft(id: string, draft: boolean, expectedVersion: string): Promise<VersionedWriteOutcome> {
    const { data, error } = await this.scopedFrom('question_categories')
      .update({ draft, updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return versionedWriteOutcome('question_categories.update', error, data);
  }

  /**
   * Create a question category in the project on the admin's own session under row-level security: a draft, placed after every stored category (see {@link nextSortOrder}), with a generated external id that is generated again once if it collides.
   * @param fields - The category's editable columns.
   * @returns The new category's id, `forbidden` (42501), or a failure, a second collision and a failed key read or keying write included.
   */
  async createQuestionCategory(fields: QuestionCategoryFields): Promise<CreateCategoryOutcome> {
    const next = await this.nextSortOrder(null);
    if (next.type === 'failure') return next;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await this.scopedFrom('question_categories')
        .insert({
          ...pickFields(QUESTION_CATEGORY_FIELD_KEYS, fields),
          draft: true,
          external_id: generateCategoryExternalId(),
          sort_order: next.sortOrder
        })
        .select('id')
        .single();
      if (!error) return { type: 'created', id: data.id };
      reportRpcFailure('question_categories.insert', error.code);
      if (isRefusal(error, 'duplicate')) continue;
      return rpcRefusalOf(error, ['forbidden']);
    }
    return { type: 'failure' };
  }

  /**
   * Set editable columns of a question category, while the row still holds the version it was read with, on the admin's own session under row-level security. Only the keys present are written, and only the columns of {@link QuestionCategoryFields}.
   * @param id - The category.
   * @param changes - The columns to set; a column left out keeps its value.
   * @param expectedVersion - The `updated_at` the category was read with.
   * @returns `saved` with the new version, `changed` (OV007) when the row was written since it was read, `forbidden` (42501), or a failure.
   */
  async updateQuestionCategory(
    id: string,
    changes: Partial<QuestionCategoryFields>,
    expectedVersion: string
  ): Promise<VersionedWriteOutcome> {
    const { data, error } = await this.scopedFrom('question_categories')
      .update({ ...pickFields(QUESTION_CATEGORY_FIELD_KEYS, changes), updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return versionedWriteOutcome('question_categories.update', error, data);
  }

  /**
   * Read every category of the project, drafts included, in their stored order, on the admin's own session under row-level security.
   * @returns The categories, or a failure for a read error or a row out of shape.
   */
  async listQuestionCategories(): Promise<QuestionCategoriesOutcome> {
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom('question_categories')
            .select(ADMIN_QUESTION_CATEGORY_COLUMNS)
            .order('sort_order', { nullsFirst: false })
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'listQuestionCategories' }
      );
    } catch {
      reportRpcFailure('question_categories.select', 'read');
      return { type: 'failure' };
    }
    const categories = AdminQuestionCategoryRowsSchema.safeParse(rows);
    if (!categories.success) return reportAnswerFailure('question_categories.select', categories.error);
    return { type: 'success', categories: categories.data };
  }

  /**
   * The order key that places a new row after every sibling, on the admin's own session under row-level security: after every question of a category, or after every category of the project.
   *
   * Every reader orders a row without a key after every keyed one, so no key alone places a row after such a row. When the list holds a row without a key, its rows without one are therefore first given keys that keep the stored order, through `admin_reorder_questions`, and the key is placed after the highest key then stored.
   * @param categoryId - The category whose questions are the siblings, or `null` for the project's categories.
   * @returns The key, or a failure for a read error, a refused keying write or no key left above the highest one, which is reported.
   */
  async nextSortOrder(categoryId: string | null): Promise<NextSortOrderOutcome> {
    const table = categoryId === null ? 'question_categories' : 'questions';
    const { data, error } =
      categoryId === null
        ? await this.scopedFrom('question_categories')
            .select('sort_order')
            .order('sort_order', { ascending: false, nullsFirst: true })
            .limit(1)
        : await this.scopedFrom('questions')
            .select('sort_order')
            .eq('category_id', categoryId)
            .order('sort_order', { ascending: false, nullsFirst: true })
            .limit(1);
    if (error) {
      reportRpcFailure(`${table}.select`, error.code);
      return { type: 'failure' };
    }
    let last = data[0]?.sort_order ?? null;
    if (data.length > 0 && last === null) {
      const keyed = await this.#keyUnkeyedSiblings(categoryId);
      if (keyed.type === 'failure') return keyed;
      last = keyed.sortOrder;
    }
    const sortOrder = orderKeyBetween(last, undefined);
    if (sortOrder === undefined) {
      reportRpcFailure(`${table}.insert`, 'key');
      return { type: 'failure' };
    }
    return { type: 'success', sortOrder };
  }

  /**
   * Give every row of one sibling list that has no order key a key that keeps the stored order, and answer the list's highest key afterwards. The keys are written through `admin_reorder_questions` with the project's stored arrangement, and only the rows of this list are sent keys. A stale refusal is retried once with the keys read again.
   * @param categoryId - The category whose questions are keyed, or `null` for the project's categories.
   * @returns The list's highest key, null for an empty list, or a failure, which is reported.
   */
  async #keyUnkeyedSiblings(categoryId: string | null): Promise<LastKeyOutcome> {
    let error: { code?: string } | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const stored = await this.#readOrderKeys();
      if (!stored) return { type: 'failure' };
      const siblings =
        categoryId === null ? stored.categories : stored.questions.filter((row) => row.category_id === categoryId);
      const storedOrder = siblings.map(({ id }) => id);
      const moves = orderKeyMoves(siblings, storedOrder);
      const lastRow = siblings[siblings.length - 1];
      const sortOrder = lastRow ? (moves.find(({ id }) => id === lastRow.id)?.sort_order ?? lastRow.sort_order) : null;
      if (moves.length === 0) return { type: 'success', sortOrder };
      try {
        ({ error } = await this.supabase.rpc('admin_reorder_questions', {
          p_project_id: this.projectId,
          p_order: storedArrangement(stored),
          p_order_keys:
            categoryId === null ? { categories: moves, questions: [] } : { categories: [], questions: moves }
        }));
      } catch {
        reportRpcFailure('admin_reorder_questions', 'threw');
        return { type: 'failure' };
      }
      if (!error) return { type: 'success', sortOrder };
      if (!isRefusal(error, 'questionSetChanged')) break;
    }
    reportRpcFailure('admin_reorder_questions', error?.code);
    return { type: 'failure' };
  }

  /**
   * Create a question in the project on the admin's own session under row-level security: a draft, placed after every question of its category (see {@link nextSortOrder}), with a generated external id that is generated again once if it collides. Only the columns of {@link QUESTION_FIELD_KEYS} are taken from `fields`.
   * @param fields - The question's editable columns; `category_id` and `type` are required.
   * @returns The new question's id; `forbidden` (42501); `invalid` for no category or type or a value the database does not take; or a failure, a second collision and a failed key read included.
   */
  async createQuestion(fields: AdminQuestionFields): Promise<CreateQuestionOutcome> {
    const { category_id: categoryId, type } = fields;
    if (!categoryId || !type) return { type: 'invalid' };
    const next = await this.nextSortOrder(categoryId);
    if (next.type === 'failure') return next;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await this.scopedFrom('questions')
        .insert({
          ...questionColumns(fields),
          category_id: categoryId,
          type,
          draft: true,
          external_id: generateQuestionExternalId(),
          sort_order: next.sortOrder
        })
        .select('id')
        .single();
      if (!error) return { type: 'created', id: data.id };
      reportRpcFailure('questions.insert', error.code);
      if (isRefusal(error, 'duplicate')) continue;
      return questionWriteRefusalOf(error, ['forbidden']);
    }
    return { type: 'failure' };
  }

  /**
   * Set editable columns of a question, while the row still holds the version it was read with, on the admin's own session under row-level security. Only the keys present are written, and only the columns of {@link QUESTION_FIELD_KEYS}; the draft flag, the external id and the id never are. The version is sent exactly as it was read.
   * @param id - The question.
   * @param changes - The columns to set; a column left out keeps its value.
   * @param expectedVersion - The `updated_at` the question was read with.
   * @returns `saved` with the new version; `changed` (OV007); `answersInvalidated` (OV012); `forbidden` (42501); `invalid` (P0001, 23514, 22023); `not-found` when no row was updated; or a failure for any other code.
   */
  async saveQuestion(id: string, changes: AdminQuestionFields, expectedVersion: string): Promise<SaveQuestionOutcome> {
    const { data, error } = await this.scopedFrom('questions')
      .update({ ...questionColumns(changes), updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    if (error) {
      const refusal = questionWriteRefusalOf(error, ['rowChanged', 'answersInvalidated', 'forbidden']);
      if (refusal.type !== 'changed') reportRpcFailure('questions.update', error.code);
      return refusal;
    }
    if (data == null) return { type: 'not-found' };
    return { type: 'saved', version: data.updated_at };
  }

  /**
   * Delete a question of the project on the admin's own session under row-level security. The answers to it go with it.
   * @param id - The question.
   * @returns `deleted`, `not-found` when no such question is visible, `forbidden` (42501), or a failure.
   */
  async deleteQuestion(id: string): Promise<DeleteOutcome> {
    const { data, error } = await this.scopedFrom('questions').delete().eq('id', id).select('id');
    if (error) {
      reportRpcFailure('questions.delete', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    return data.length > 0 ? { type: 'deleted' } : { type: 'not-found' };
  }

  /**
   * Delete a question category of the project on the admin's own session under row-level security. A category that still holds questions is refused by the database.
   * @param id - The category.
   * @returns `deleted`, `notEmpty` (23503) while questions belong to it, `not-found` when no such category is visible, `forbidden` (42501), or a failure.
   */
  async deleteQuestionCategory(id: string): Promise<DeleteCategoryOutcome> {
    const { data, error } = await this.scopedFrom('question_categories').delete().eq('id', id).select('id');
    if (error) {
      const refusal = rpcRefusalOf(error, ['referenced', 'forbidden']);
      if (refusal.type !== 'notEmpty') reportRpcFailure('question_categories.delete', error.code);
      return refusal;
    }
    return data.length > 0 ? { type: 'deleted' } : { type: 'not-found' };
  }

  /**
   * Store a new order of the project's categories and of every category's questions through `admin_reorder_questions`, on the admin's own session. The project is this adapter's, never a caller's.
   *
   * The stored keys are read first, and each sibling list -- the categories, and each category's questions -- is diffed with `orderKeyMoves`, so only the rows that move are sent a new key. A list whose ids differ from the stored ones is sent without keys, and the function refuses the call as stale. On a stale refusal the keys are read and diffed again and the call is made once more, so an order built from a view whose set is unchanged still lands after a concurrent reorder.
   *
   * The order is written in one transaction and refused whole: a refusal leaves the stored order as it was.
   * @param order - Every category of the project in its new order, each with every one of its questions' ids in their new order.
   * @returns `saved`; `stale` (OV013) when the order does not name exactly the stored categories and questions, or its keys no longer give that order, twice; `forbidden` (42501); `invalid` (22023) for a payload the function does not take; or a failure for a failed key read or any other error, which is reported.
   */
  async reorderQuestions(order: QuestionReorderPayload): Promise<AdminReorderOutcome> {
    let error: { code?: string } | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const stored = await this.#readOrderKeys();
      if (!stored) return { type: 'failure' };
      try {
        ({ error } = await this.supabase.rpc('admin_reorder_questions', {
          p_project_id: this.projectId,
          p_order: order,
          p_order_keys: arrangementKeyMoves(order, stored)
        }));
      } catch {
        reportRpcFailure('admin_reorder_questions', 'threw');
        return { type: 'failure' };
      }
      if (!error) return { type: 'saved' };
      if (!isRefusal(error, 'questionSetChanged')) break;
    }
    if (!error) return { type: 'saved' };
    const refusal = rpcRefusalOf(error, ['questionSetChanged', 'forbidden', 'invalid']);
    if (refusal.type === 'failure') reportRpcFailure('admin_reorder_questions', error.code);
    return refusal;
  }

  /** Read the stored order keys of every category and every question of the project; `undefined`, reported by code, when a read fails. */
  async #readOrderKeys(): Promise<StoredOrderKeys | undefined> {
    try {
      const [categories, questions] = await Promise.all([
        fetchAllRows<KeyedRow>(
          (from, to) =>
            this.scopedFrom('question_categories')
              .select('id, sort_order')
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readOrderKeys' }
        ),
        fetchAllRows<KeyedRow & { category_id: string }>(
          (from, to) =>
            this.scopedFrom('questions')
              .select('id, category_id, sort_order')
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'readOrderKeys' }
        )
      ]);
      return { categories, questions };
    } catch {
      reportRpcFailure('questions.select', 'read');
      return undefined;
    }
  }

  /**
   * Read every row of a table of the project, or the questions of one category, in their stored order: `sort_order` with unset last, then `id`. A failed read throws.
   * @param table - The table.
   * @param columns - The columns read.
   * @param label - The read's name in a thrown error.
   * @param categoryId - The category whose questions are read; every question when absent.
   * @returns The rows, unparsed.
   */
  async #readInStoredOrder<TRow = unknown>(
    table: 'questions' | 'question_categories',
    columns: string,
    label: string,
    categoryId?: string
  ): Promise<Array<TRow>> {
    return fetchAllRows<TRow>(
      (from, to) => {
        const query =
          table === 'questions' && categoryId !== undefined
            ? this.scopedFrom('questions').select(columns).eq('category_id', categoryId)
            : this.scopedFrom(table).select(columns);
        // reason: the columns are a runtime string, which PostgREST's types cannot parse into a row; each caller parses the rows with its own schema
        return query.order('sort_order', { nullsFirst: false }).order('id').range(from, to) as unknown as PromiseLike<{
          data: Array<TRow> | null;
          error: { message: string } | null;
        }>;
      },
      { pageSize: staticSettings.dataAdapter.pageSize, label }
    );
  }

  /** Read one category of the project, draft or not; `not-found` when none is visible. */
  async #readCategory(
    id: string
  ): Promise<{ type: 'success'; category: AdminQuestionCategoryRow } | { type: 'not-found' } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom('question_categories')
      .select(ADMIN_QUESTION_CATEGORY_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error) {
      reportRpcFailure('question_categories.select', error.code);
      return { type: 'failure' };
    }
    if (data == null) return { type: 'not-found' };
    const category = AdminQuestionCategoryRowSchema.safeParse(data);
    if (!category.success) return reportAnswerFailure('question_categories.select', category.error);
    return { type: 'success', category: category.data };
  }

  /**
   * Invoke one `contestant-admin` operation for this adapter's project and validate its answer.
   *
   * The project is set after the operation's own fields, so no field can name another one; the function refuses a project other than the one its deployment serves.
   *
   * The envelope is validated first, then the result by the operation's own schema, so a refusal never needs a result and a result is never read unvalidated.
   * @param operation - The operation.
   * @param resultSchema - The schema of the operation's result.
   * @param fields - The operation's fields, under the function's keys.
   * @returns The validated result, the refusal, or a failure.
   */
  async #invokeContestantAdmin<TResult>(
    operation: ContestantAdminOperation,
    resultSchema: z.ZodType<TResult>,
    fields: Record<string, unknown>
  ): Promise<
    | { type: 'success'; result: TResult }
    | { type: 'refused'; reason: ContestantAdminRefusal }
    | { type: 'failure'; status?: number }
  > {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.supabase.functions.invoke('contestant-admin', {
        body: { ...fields, operation, project_id: this.projectId }
      })
    );
    if (error) {
      const status = httpStatusOf(error);
      log.warn(CONTESTANT_ADMIN_FAILURE_MESSAGE, { operation, status });
      return status === undefined ? { type: 'failure' } : { type: 'failure', status };
    }
    const envelope = ContestantAdminEnvelopeSchema.safeParse(data);
    if (!envelope.success) return reportAnswerFailure(`contestant-admin.${operation}`, envelope.error);
    if (!envelope.data.ok) return { type: 'refused', reason: envelope.data.refused };
    const result = resultSchema.safeParse(envelope.data.result);
    if (!result.success) return reportAnswerFailure(`contestant-admin.${operation}`, result.error);
    return { type: 'success', result: result.data };
  }

  /**
   * Read the project's stored customization: its settings row's `customization` and `updated_at`, through the caller's own client.
   *
   * The column is returned unvalidated: a member the read side would drop is still shown to the editor, who can then correct or reset it. A column that is not an object is answered as an empty customization.
   * @returns The customization and its version, null when the project has no settings row, or a failure.
   */
  async getStoredCustomization(): Promise<CustomizationReadOutcome> {
    const { data, error } = await this.scopedFrom('app_settings').select('customization, updated_at').maybeSingle();
    if (error) {
      reportRpcFailure('app_settings.select', error.code);
      return { type: 'failure' };
    }
    if (!data) return { type: 'success', customization: {}, version: null };
    return {
      type: 'success',
      customization: isPlainObject(data.customization) ? data.customization : {},
      version: data.updated_at
    };
  }

  /**
   * Write the project's customization, while its settings row still holds the version the edit was made on.
   *
   * The update is filtered by the project and by `updated_at`, so a row written since it was read matches nothing and is never overwritten. Row-level security refuses an update silently as well, by matching no row, so when nothing matched the caller's `project.edit_app_settings` is asked through `user_can` to tell a concurrent edit (`changed`) from a refusal (`forbidden`). With no version the project has no row yet and one is inserted: a row inserted meanwhile answers `changed`, a refusal `forbidden`.
   *
   * A failure is logged by the call and its SQLSTATE alone, never the customization.
   * @param customization - The whole customization to store, already validated.
   * @param expectedVersion - The `updated_at` the customization was read with, or null when it was read with no row.
   * @returns The outcome, `saved` carrying the row's new version.
   */
  async saveCustomization(
    customization: StoredCustomization,
    expectedVersion: string | null
  ): Promise<CustomizationSaveOutcome> {
    if (expectedVersion === null) {
      const { data, error } = await this.scopedFrom('app_settings')
        .insert({ customization })
        .select('updated_at')
        .single();
      if (error && isRefusal(error, 'duplicate')) return { type: 'changed' };
      return versionedWriteOutcome('app_settings.insert', error, data);
    }
    const { data, error } = await this.scopedFrom('app_settings')
      .update({ customization })
      .eq('updated_at', expectedVersion)
      .select('updated_at');
    const [row] = data ?? [];
    if (!error && !row)
      return (await this.callerMayOnProject('project.edit_app_settings')) ? { type: 'changed' } : { type: 'forbidden' };
    return versionedWriteOutcome('app_settings.update', error, row ?? null);
  }

  /**
   * Store one branding file in `public-assets`, never overwriting an object already there.
   *
   * The path is built by the caller; this method only refuses one that is not a file directly under this project's branding prefix, `<project>/project/branding/`.
   * @param object.path - The object path, `<project>/project/branding/<uuid>.<ext>`.
   * @param object.bytes - The file's bytes.
   * @param object.contentType - The content type the file is served with.
   * @returns The stored path, or a failure, logged by kind alone, when Storage refuses the upload.
   * @throws When the path is not a file directly under this project's branding prefix.
   */
  async uploadBrandingObject({
    path,
    bytes,
    contentType
  }: {
    path: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<{ type: 'success'; path: string } | { type: 'failure' }> {
    if (!this.#isBrandingPath(path))
      throw new Error("uploadBrandingObject: the path is not under the project's branding prefix");
    try {
      const { error } = await this.supabase.storage
        .from('public-assets')
        .upload(path, bytes, { contentType, upsert: false, cacheControl: STORED_IMAGE_CACHE_CONTROL });
      if (!error) return { type: 'success', path };
    } catch {
      // A transport failure is answered as a refusal is.
    }
    reportRpcFailure('storage.upload', undefined);
    return { type: 'failure' };
  }

  /**
   * Remove branding files no longer referenced, best effort, in one call.
   *
   * Only the paths of files directly under this project's branding prefix are removed; any other path is ignored. A failure is logged with a fixed message and never thrown: the save it follows has already landed.
   * @param paths - The object paths to remove.
   */
  async removeBrandingObjects(paths: ReadonlyArray<string>): Promise<void> {
    await removePublicAssets({
      client: this.supabase,
      paths: paths.filter((path) => this.#isBrandingPath(path)),
      failureMessage: ORPHAN_BRANDING_MESSAGE
    });
  }

  /** Whether a path names a file directly under this project's branding prefix. */
  #isBrandingPath(path: string): boolean {
    const prefix = `${this.projectId}/project/branding/`;
    if (!path.startsWith(prefix)) return false;
    const name = path.slice(prefix.length);
    return name !== '' && !name.includes('/');
  }

  /** Map an entity read to its outcome; `toEntity` answers undefined for a row out of shape. */
  #entityOutcome(
    type: ServedEntityType,
    error: { code?: string } | null,
    data: unknown,
    toEntity: (row: unknown) => AdminContestantEntity | undefined
  ): AdminContestantEntityOutcome {
    if (error) {
      reportRpcFailure(`${ADMIN_ENTITY_TABLES[type]}.select`, error.code);
      return { type: 'failure' };
    }
    if (data == null) return { type: 'not-found' };
    const entity = toEntity(data);
    if (!entity) {
      reportRpcFailure(`${ADMIN_ENTITY_TABLES[type]}.select`, 'reply');
      return { type: 'failure' };
    }
    return { type: 'success', entity };
  }

  /**
   * Create a project in an account. The project is created closed to voters. Acts on the account named, never on this adapter's project.
   *
   * The locales are checked against this deployment's pool, `supportedLocales`, before any request: the database checks only the shape of a code.
   * @param options - The account, the name, the locales and the subdomain.
   * @returns `ok` with the new project's id, `forbidden`, `not-found`, `invalid`, `invalid-label`, `reserved-label`, `no-tenant-zone`, `host-taken`, `invalid-locales` or a failure.
   */
  async createProject({
    accountId,
    name,
    defaultLocale,
    locales,
    subdomain
  }: CreateProjectOptions): Promise<CreateProjectOutcome> {
    if (!isValidLocaleSubset(locales ?? null, defaultLocale)) return { type: 'invalid-locales' };
    const { data, error } = await this.supabase.rpc('create_project', {
      p_account_id: accountId,
      p_name: name,
      p_default_locale: defaultLocale,
      ...(locales === undefined ? {} : { p_locales: locales }),
      ...(subdomain === undefined ? {} : { p_subdomain: subdomain })
    });
    if (error) {
      reportRpcFailure('create_project', error.code);
      switch (error.code) {
        case REFUSAL_CODES.notFound:
          return { type: 'not-found' };
        case REFUSAL_CODES.invalidLabel:
          return { type: 'invalid-label' };
        case REFUSAL_CODES.reservedLabel:
          return { type: 'reserved-label' };
        case REFUSAL_CODES.noTenantZone:
          return { type: 'no-tenant-zone' };
        case REFUSAL_CODES.duplicate:
          return { type: 'host-taken' };
        case REFUSAL_CODES.checkViolation:
          return namesConstraint(error, LOCALES_CHECK) ? { type: 'invalid-locales' } : { type: 'invalid' };
        default:
          return rpcRefusalOf(error);
      }
    }
    if (typeof data !== 'string') {
      reportRpcFailure('create_project', 'reply');
      return { type: 'failure' };
    }
    return { type: 'ok', projectId: data };
  }

  /**
   * Change the lifecycle status of the project named, which need not be this adapter's.
   * @param projectId - The project.
   * @param status - The new status.
   * @returns `ok`, `forbidden`, `not-found`, `invalid` or a failure.
   */
  async setProjectStatus(projectId: string, status: ProjectStatus): Promise<SetProjectStatusOutcome> {
    const { error } = await this.supabase.rpc('set_project_status', { p_project_id: projectId, p_status: status });
    if (!error) return { type: 'ok' };
    reportRpcFailure('set_project_status', error.code);
    if (isRefusal(error, 'notFound')) return { type: 'not-found' };
    return rpcRefusalOf(error);
  }

  /**
   * Every project the caller's own grants reach, in every account and whatever its status, each with the widest grant that reaches it and the permissions the caller holds there. Asks about no particular project.
   * @returns `ok` with the projects, or a failure.
   */
  async listMyProjects(): Promise<UserProjectsOutcome> {
    return readUserProjects(this.supabase);
  }

  /**
   * One page of this adapter's project's own grants and of its unclaimed invitations, an expired one flagged `expired`. Grants that reach the project from its account or from above are not listed.
   * @param query - The scope and the page.
   * @returns `ok` with the page, `forbidden`, `invalid` or a failure.
   */
  async listProjectPeople({ scope, page }: ProjectPeopleQuery): Promise<ProjectPeopleOutcome> {
    const { data, error } = await this.supabase.rpc('admin_project_people', {
      p_project_id: this.projectId,
      ...(scope === undefined ? {} : { p_scope: scope }),
      p_offset: (Math.max(1, Math.trunc(page)) - 1) * PROJECT_PEOPLE_PAGE_SIZE,
      p_limit: PROJECT_PEOPLE_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_project_people', error.code);
      return rpcRefusalOf(error);
    }
    const parsed = ProjectPeoplePageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_project_people', parsed.error);
    return { type: 'ok', people: parsed.data };
  }

  /**
   * Revoke one grant of this adapter's project. Which grants the caller may revoke is the database's to decide.
   * @param grantId - The grant.
   * @returns `ok`, `forbidden`, `not-found`, `invalid`, `own-authority` or a failure.
   */
  async revokeGrant(grantId: string): Promise<RevokeGrantOutcome> {
    const { error } = await this.supabase.rpc('admin_revoke_grant', {
      p_project_id: this.projectId,
      p_grant_id: grantId
    });
    if (!error) return { type: 'ok' };
    reportRpcFailure('admin_revoke_grant', error.code);
    if (isRefusal(error, 'notFound')) return { type: 'not-found' };
    if (isRefusal(error, 'ownAuthority')) return { type: 'own-authority' };
    return rpcRefusalOf(error);
  }

  /**
   * One page of the pending tasks of many projects, oldest first: the projects named, or every project the caller reaches. A project where the caller may not edit entities contributes nothing. Never asks about this adapter's project unless it is named.
   * @param query - The projects, the filters and the page.
   * @returns `ok` with the page, `invalid` or a failure.
   */
  async listPendingTasksAcross({
    projectIds,
    kind,
    search,
    page
  }: PendingTasksAcrossQuery): Promise<PendingTasksAcrossOutcome> {
    const { data, error } = await this.supabase.rpc('admin_pending_tasks_across', {
      // reason: the generator types every argument non-null, and NULL is how the function is told to read every project the caller reaches.
      p_project_ids: (projectIds ?? null) as Array<string>,
      // reason: as above, NULL being how the function is told not to filter by kind.
      p_kind: (kind ?? null) as string,
      // reason: as above, NULL being how the function is told not to filter by text.
      p_search: (search ?? null) as string,
      p_offset: (Math.max(1, Math.trunc(page)) - 1) * PENDING_TASKS_PAGE_SIZE,
      p_limit: PENDING_TASKS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_pending_tasks_across', error.code);
      if (isRefusal(error, 'invalid')) return { type: 'invalid' };
      return { type: 'failure' };
    }
    const parsed = PendingTasksAcrossPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_pending_tasks_across', parsed.error);
    return { type: 'ok', page: parsed.data };
  }

  /**
   * Invite an address to edit this adapter's project, or to administer it. Nothing is mailed: the invitee signs in with the address and claims the grant.
   *
   * A project admin may invite an editor; an account or global admin an admin too. The insert policy of `invitations` decides, and this method does not re-derive it. The address is lower-cased, trimmed and checked first, because `create_invitations` does not check it, and the invitation is always bound to it: one without an address would get a code nothing in the Admin App can redeem.
   * @param role - The role promised.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns `ok` with the invitation, `duplicate`, `forbidden`, `invalid` (an address refused before any call included) or a failure.
   */
  async inviteProjectMember(
    role: 'editor' | 'admin',
    email: string,
    expiresAt?: string
  ): Promise<InviteProjectMemberOutcome> {
    const address = email.trim().toLowerCase();
    if (!isInvitableAddress(address)) return { type: 'invalid' };
    const { data, error } = await this.supabase.rpc('create_invitations', {
      p_project_id: this.projectId,
      p_invitations: [
        { scope: 'project', role, email: address, ...(expiresAt === undefined ? {} : { expires_at: expiresAt }) }
      ],
      p_confirm_entity: false
    });
    if (error) {
      reportRpcFailure('create_invitations', error.code);
      if (isRefusal(error, 'duplicate')) return { type: 'duplicate' };
      return rpcRefusalOf(error);
    }
    const reply = ProjectInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('create_invitations', reply.error);
    return { type: 'ok', invitationId: reply.data[0].id };
  }

  /**
   * Delete one unclaimed invitation of this adapter's project, expired or not.
   *
   * `not-deleted` covers an invitation that does not exist, is claimed, is another project's or is not the caller's to delete: row-level security does not tell them apart.
   * @param invitationId - The invitation.
   * @returns `ok` for one deleted invitation, `not-deleted` for none, or a failure.
   */
  async deleteInvitation(invitationId: string): Promise<DeleteInvitationOutcome> {
    const { data, error } = await this.scopedFrom('invitations')
      .delete()
      .eq('id', invitationId)
      .is('claimed_at', null)
      .select('id');
    if (error) {
      reportRpcFailure('invitations.delete', error.code);
      return { type: 'failure' };
    }
    return data.length === 1 ? { type: 'ok' } : { type: 'not-deleted' };
  }

  /**
   * Write the enabled features of the project named, which need not be this adapter's, through `set_project_features`. Only an account admin of the project's account and a global admin may; a project admin may not.
   * @param projectId - The project.
   * @param features - The keywords, or null to reset the project to the deployment's default list.
   * @returns `ok`; `forbidden` for a caller without `account.manage_projects` on the project's account; `not-found` for a missing project, told only to a global admin; `invalid` for a malformed or repeated keyword; or a failure.
   */
  async setProjectFeatures(
    projectId: string,
    features: ReadonlyArray<string> | null
  ): Promise<SetProjectFeaturesOutcome> {
    const { error } = await this.supabase.rpc('set_project_features', {
      p_project_id: projectId,
      // reason: the generator types the list non-null, and NULL is how the function is told to reset the project to the deployment's default.
      p_features: (features === null ? null : [...features]) as Array<string>
    });
    if (!error) return { type: 'ok' };
    reportRpcFailure('set_project_features', error.code);
    if (isRefusal(error, 'notFound')) return { type: 'not-found' };
    if (isRefusal(error, 'checkViolation') || isRefusal(error, 'invalid')) return { type: 'invalid' };
    return rpcRefusalOf(error);
  }

  /**
   * Write the offered locales and the default of the project named, which need not be this adapter's, through `set_project_locales`. A holder of `project.edit_project_settings` on the project may: its admins, its account's admins, a global admin.
   *
   * The values are checked against this deployment's pool, `supportedLocales`, before any request: the database checks only the shape of a code. A localized value stored in a locale the new list leaves out is kept, hidden, and is offered again when the locale is added back.
   * @param projectId - The project.
   * @param locales - The offered locales, in order, or null to offer every supported locale.
   * @param defaultLocale - The default locale, one of `locales` when a list is given.
   * @returns `ok`; `forbidden` for a caller without `project.edit_project_settings` on the project; `not-found` for a missing project, told only to a global admin; `invalid` for a value outside the pool, an empty list, a repeat, a default outside the list or a value the database refuses; or a failure.
   */
  async setProjectLocales(
    projectId: string,
    locales: ReadonlyArray<string> | null,
    defaultLocale: string
  ): Promise<SetProjectLocalesOutcome> {
    if (!isValidLocaleSubset(locales, defaultLocale)) return { type: 'invalid' };
    const { error } = await this.supabase.rpc('set_project_locales', {
      p_project_id: projectId,
      // reason: the generator types the list non-null, and NULL is how the function is told to offer every supported locale.
      p_locales: (locales === null ? null : [...locales]) as Array<string>,
      p_default_locale: defaultLocale
    });
    if (!error) return { type: 'ok' };
    reportRpcFailure('set_project_locales', error.code);
    if (isRefusal(error, 'notFound')) return { type: 'not-found' };
    if (isRefusal(error, 'checkViolation') || isRefusal(error, 'invalid')) return { type: 'invalid' };
    return rpcRefusalOf(error);
  }

  /**
   * The enabled features of this adapter's project, through `project_features`: the project's own list, or the deployment's default when it has none. Any holder of `project.read_structure` on the project may read it.
   * @returns `ok` with the keywords; `forbidden` for a caller who may not read the project's structure; or a failure for any other error or an answer out of shape.
   */
  async getEnabledFeatures(): Promise<EnabledFeaturesOutcome> {
    const { data, error } = await this.supabase.rpc('project_features', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('project_features', error.code);
      return isRefusal(error, 'forbidden') ? { type: 'forbidden' } : { type: 'failure' };
    }
    const parsed = FeatureListSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('project_features', parsed.error);
    return { type: 'ok', features: parsed.data };
  }

  /**
   * Record whether the caller receives this adapter's project's support-ticket notifications, through `set_admin_contact_opt_in`. Only a holder of a direct admin grant on the project may opt in. The opt-in never publishes the caller's address: it is not the project's public contact and is never sent to a client.
   * @param optIn - True to receive the notifications, false to stop.
   * @returns `ok`; `forbidden` for a caller without a direct admin grant on the project, a missing project included; `invalid` for an argument the function does not take; or a failure.
   */
  async setAdminContactOptIn(optIn: boolean): Promise<ContactOptInOutcome> {
    const { error } = await this.supabase.rpc('set_admin_contact_opt_in', {
      p_project_id: this.projectId,
      p_opt_in: optIn
    });
    if (!error) return { type: 'ok' };
    reportRpcFailure('set_admin_contact_opt_in', error.code);
    return rpcRefusalOf(error);
  }

  /**
   * One page of the project's support tickets, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or `forbidden`, `invalid` or a failure.
   */
  async listSupportTickets({ status, category, q, page }: SupportTicketsQuery): Promise<SupportTicketsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_support_tickets', {
      p_project_id: this.projectId,
      // reason: the generator types every argument non-null, and NULL is how the function is told not to filter by status, category or text.
      p_status: (status === 'all' ? null : (status ?? null)) as string,
      // reason: as above.
      p_category: (category ?? null) as string,
      // reason: as above.
      p_search: (q ?? null) as string,
      p_offset: supportTicketsOffset(page),
      p_limit: SUPPORT_TICKETS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_support_tickets', error.code);
      return rpcRefusalOf(error);
    }
    const parsed = SupportTicketsPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_support_tickets', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * One page of the support tickets of many projects, oldest first, each project kept only where the caller reads tickets.
   * @param query - The projects, the filters and the page.
   * @returns The page, or `invalid` or a failure.
   */
  async listSupportTicketsAcross({
    projectIds,
    status,
    category,
    q,
    page
  }: SupportTicketsAcrossQuery): Promise<SupportTicketsAcrossOutcome> {
    const { data, error } = await this.supabase.rpc('admin_support_tickets_across', {
      // reason: the generator types every argument non-null, and NULL is how the function is told to read every project the caller reaches.
      p_project_ids: (projectIds ?? null) as Array<string>,
      // reason: as above, NULL being how the function is told not to filter by status, category or text.
      p_status: (status === 'all' ? null : (status ?? null)) as string,
      // reason: as above.
      p_category: (category ?? null) as string,
      // reason: as above.
      p_search: (q ?? null) as string,
      p_offset: supportTicketsOffset(page),
      p_limit: SUPPORT_TICKETS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_support_tickets_across', error.code);
      if (isRefusal(error, 'invalid')) return { type: 'invalid' };
      return { type: 'failure' };
    }
    const parsed = SupportTicketsAcrossPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_support_tickets_across', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * Resolve, reopen or mark as spam some of the project's tickets, each named with the version it was listed at.
   * @param items - The tickets, 1 to 50; an empty list is `invalid` without a call.
   * @param status - The status they get.
   * @param note - A resolution note; the stored one is kept when absent.
   * @returns One result per item, or `forbidden`, `invalid` or a failure.
   */
  async resolveSupportTickets(
    items: Array<{ id: string; version: string }>,
    status: SupportTicketStatus,
    note?: string
  ): Promise<ResolveSupportTicketsOutcome> {
    if (items.length === 0) return { type: 'invalid' };
    const { data, error } = await this.supabase.rpc('admin_resolve_support_tickets', {
      p_project_id: this.projectId,
      p_items: items.map(({ id, version }) => ({ id, version })),
      p_status: status,
      // reason: the generator types every argument non-null, and NULL is how the function is told to keep the stored note.
      p_note: (note ?? null) as string
    });
    if (error) {
      reportRpcFailure('admin_resolve_support_tickets', error.code);
      return rpcRefusalOf(error);
    }
    const parsed = SupportResolveReplySchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_resolve_support_tickets', parsed.error);
    return { type: 'success', results: parsed.data };
  }

  /**
   * Delete some of the project's tickets; another project's id is skipped.
   * @param ids - The tickets, 1 to 50; an empty list is `invalid` without a call.
   * @returns How many were deleted, or `forbidden`, `invalid` or a failure.
   */
  async deleteSupportTickets(ids: Array<string>): Promise<DeleteSupportTicketsOutcome> {
    if (ids.length === 0) return { type: 'invalid' };
    const { data, error } = await this.supabase.rpc('admin_delete_support_tickets', {
      p_project_id: this.projectId,
      p_ids: ids
    });
    if (error) {
      reportRpcFailure('admin_delete_support_tickets', error.code);
      return rpcRefusalOf(error);
    }
    const parsed = z.number().int().nonnegative().safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_delete_support_tickets', parsed.error);
    return { type: 'success', deleted: parsed.data };
  }
}

/**
 * The offset of a page of the support queue.
 * @param page - The page, from 1; anything below is the first.
 * @returns The offset.
 */
function supportTicketsOffset(page: number): number {
  return (Math.max(1, Math.trunc(page)) - 1) * SUPPORT_TICKETS_PAGE_SIZE;
}

/**
 * Whether a PostgREST error names one constraint, in its message or its details, where PostgreSQL puts the name of a violated constraint.
 * @param error - The error.
 * @param constraint - The constraint's name.
 */
function namesConstraint(error: { message?: string; details?: string | null }, constraint: string): boolean {
  return [error.message, error.details].some((text) => typeof text === 'string' && text.includes(`"${constraint}"`));
}

/**
 * Record an answer that did not match its schema, by the call and the refused paths alone, and answer the failure.
 * @param call - The `contestant-admin` operation or the RPC the answer came from.
 * @param error - The zod error.
 * @returns The failure arm.
 */
function reportAnswerFailure(call: string, error: z.ZodError): { type: 'failure' } {
  reportParseFailure(
    ADMIN_ANSWER_PARSE_FAILURE_MESSAGE,
    { column: call },
    error.issues.map((issue) => ({ path: issue.path.join('.') })),
    false
  );
  return { type: 'failure' };
}

/** The body fields of a link operation: exactly one of the account and the invitation. */
function linkBody(type: ServedEntityType, id: string, target: ContestantLinkTarget): Record<string, unknown> {
  return 'userId' in target
    ? { entity_type: type, entity_id: id, user_id: target.userId }
    : { entity_type: type, entity_id: id, invitation_id: target.invitationId };
}

/**
 * The HTTP status of a failed Edge Function invocation, when the client reported one: a non-2xx answer carries its `Response` as `context`.
 * @param error - The invocation error.
 * @returns The status, or undefined for a transport failure.
 */
function httpStatusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('context' in error)) return undefined;
  const { context } = error;
  return typeof Response !== 'undefined' && context instanceof Response ? context.status : undefined;
}

/** The stored order keys of a project's categories and questions. */
type StoredOrderKeys = {
  categories: Array<OrderKeyedRow>;
  questions: Array<OrderKeyedRow & { category_id: string }>;
};

/**
 * The new keys of the rows an order moves, one sibling list at a time: the categories, and each category's questions. A list whose ids are not exactly the stored ones, or a category the order names twice, contributes no key, so the function refuses the order as stale.
 * @param order - The arranged categories, each with its questions.
 * @param stored - The stored keys.
 * @returns The `p_order_keys` argument of `admin_reorder_questions`.
 */
function arrangementKeyMoves(
  order: QuestionReorderPayload,
  stored: StoredOrderKeys
): { categories: Array<OrderKeyMove>; questions: Array<OrderKeyMove> } {
  const categoryIds = order.map((entry) => entry.category_id);
  const categories = sameIds(stored.categories, categoryIds) ? orderKeyMoves(stored.categories, categoryIds) : [];
  const repeated = categoryIds.filter((id, index) => categoryIds.indexOf(id) !== index);
  const questions = order.flatMap((entry) => {
    if (repeated.includes(entry.category_id)) return [];
    const siblings = stored.questions.filter((row) => row.category_id === entry.category_id);
    return sameIds(siblings, entry.question_ids) ? orderKeyMoves(siblings, entry.question_ids) : [];
  });
  return { categories, questions };
}

/** The project's stored arrangement: every category in its stored order, each with its questions in their stored order. */
function storedArrangement(stored: StoredOrderKeys): QuestionReorderPayload {
  return stored.categories.map(({ id }) => ({
    category_id: id,
    question_ids: stored.questions.filter((row) => row.category_id === id).map((row) => row.id)
  }));
}

/** Whether `ids` names every stored row exactly once and nothing else. */
function sameIds(rows: ReadonlyArray<OrderKeyedRow>, ids: ReadonlyArray<string>): boolean {
  if (rows.length !== ids.length || new Set(ids).size !== ids.length) return false;
  const stored = new Set(rows.map((row) => row.id));
  return ids.every((id) => stored.has(id));
}

/** A row without its image column. */
function withoutImage<TRow extends { image: unknown }>({ image: _image, ...row }: TRow): Omit<TRow, 'image'> {
  return row;
}

/** An address an invitation can go to: one `@`, no whitespace and a dot after the `@`, as `admin_create_invitation` requires, and not a bank-authenticated account's placeholder, as `private.is_placeholder_email` defines it (both in `507-admin-contestant-rpcs.sql`). */
function isInvitableAddress(address: string): boolean {
  const placeholderSuffix = '@bank-auth.placeholder';
  if (address.length > placeholderSuffix.length && address.endsWith(placeholderSuffix)) return false;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);
}

/** A locale subset `createProject` and `setProjectLocales` may send to `create_project` or `set_project_locales`: a default this deployment offers and, when a list is given, a non-empty list of offered locales without a repeat that holds the default. */
function isValidLocaleSubset(locales: ReadonlyArray<string> | null, defaultLocale: string): boolean {
  if (!isOfferedLocale(defaultLocale)) return false;
  if (locales === null) return true;
  return (
    locales.length > 0 &&
    new Set(locales).size === locales.length &&
    locales.every(isOfferedLocale) &&
    locales.includes(defaultLocale)
  );
}

/** Log a failed admin write by the call and the SQLSTATE alone, never a value it carried. */
function reportRpcFailure(call: string, code: string | undefined): void {
  log.warn(ADMIN_RPC_FAILURE_MESSAGE, { call, code });
}

/**
 * The outcome of a version-guarded table write: the version the row now holds, or the refusal its SQLSTATE names.
 * @param call - The table and operation, for the failure record.
 * @param error - The write's error.
 * @param data - The written row's `updated_at`, or null when no row was written. A value that is not a string is a failure.
 * @returns `saved`, `changed`, `forbidden` or a failure.
 */
function versionedWriteOutcome(
  call: string,
  error: { code?: string } | null,
  data: { updated_at: unknown } | null
): VersionedWriteOutcome {
  if (error) {
    const refusal = rpcRefusalOf(error, ['rowChanged', 'forbidden']);
    if (refusal.type !== 'changed') reportRpcFailure(call, error.code);
    return refusal;
  }
  if (data == null) {
    reportRpcFailure(call, 'no-row');
    return { type: 'failure' };
  }
  if (typeof data.updated_at !== 'string') {
    reportRpcFailure(call, 'reply');
    return { type: 'failure' };
  }
  return { type: 'saved', version: data.updated_at };
}

/**
 * The editable columns of a write, the keys present among `keys` alone.
 * @param keys - The columns the write may set.
 * @param fields - The columns given.
 * @returns The columns to write.
 */
function pickFields<TFields extends object>(
  keys: ReadonlyArray<keyof TFields>,
  fields: Partial<TFields>
): Partial<TFields> {
  const picked: Partial<TFields> = {};
  for (const key of keys) {
    if (fields[key] !== undefined) picked[key] = fields[key];
  }
  return picked;
}

/**
 * The columns of a question write as the table types them: the keys of {@link QUESTION_FIELD_KEYS} given, with the JSON columns typed as JSON.
 * @param fields - The columns given.
 * @returns The columns to write.
 */
function questionColumns(fields: AdminQuestionFields): Omit<TablesUpdate<'questions'>, 'project_id'> {
  const { choices, custom_data: customData, ...columns } = pickFields<AdminQuestionFields>(QUESTION_FIELD_KEYS, fields);
  return {
    ...columns,
    // reason: both columns are parsed from or built as plain JSON values; their schemas type object members as `unknown`, which `Json` does not name
    ...(choices === undefined ? {} : { choices: choices as Json }),
    ...(customData === undefined ? {} : { custom_data: customData as Json })
  };
}

/** Whether a question write was refused for a value the database does not take, told by its SQLSTATE alone. */
function isInvalidQuestionWrite(error: { code?: string }): boolean {
  return error.code !== undefined && INVALID_QUESTION_CODES.includes(error.code);
}

/** The outcome type each database refusal an admin write tells apart is answered with. */
const REFUSAL_OUTCOMES = {
  rowChanged: 'changed',
  answersInvalidated: 'answersInvalidated',
  questionSetChanged: 'stale',
  referenced: 'notEmpty',
  forbidden: 'forbidden',
  invalid: 'invalid'
} as const satisfies Partial<Record<RefusalKey, string>>;

/** A refusal an admin write can answer with an outcome of its own. */
type OutcomeRefusalKey = keyof typeof REFUSAL_OUTCOMES;

/** The outcome type a refusal is answered with. */
type RefusalType<TKey extends OutcomeRefusalKey> = (typeof REFUSAL_OUTCOMES)[TKey];

/**
 * The outcome a failed admin write's SQLSTATE means, among the refusals the write accepts.
 * @param error - The write's error.
 * @param accepted - The refusals the write answers with an outcome of their own.
 * @returns The outcome of the accepted refusal the code names, or a failure for any other code.
 */
function rpcRefusalOf<TKey extends OutcomeRefusalKey>(
  error: { code?: string },
  accepted: ReadonlyArray<TKey>
): { type: RefusalType<TKey> } | { type: 'failure' } {
  const refusal = accepted.find((key) => isRefusal(error, key));
  return refusal === undefined ? { type: 'failure' } : { type: REFUSAL_OUTCOMES[refusal] };
}

/** {@link rpcRefusalOf} for a question write, which answers `invalid` for a value the database does not take. */
function questionWriteRefusalOf<TKey extends OutcomeRefusalKey>(
  error: { code?: string },
  accepted: ReadonlyArray<TKey>
): { type: RefusalType<TKey> } | { type: 'invalid' } | { type: 'failure' } {
  const refusal = rpcRefusalOf(error, accepted);
  return refusal.type === 'failure' && isInvalidQuestionWrite(error) ? { type: 'invalid' } : refusal;
}

/** The fields a candidate and an organization row share, as the admin page edits them. */
function adminEntityFields(row: AdminCandidateRow | AdminOrganizationRow): AdminEntityFields {
  return {
    id: row.id,
    shortName: row.short_name,
    image: row.image,
    imageUrl: parseStoredImage(row.image, constants.PUBLIC_SUPABASE_URL)?.url ?? null,
    confirmed: row.confirmed,
    externalId: row.external_id,
    version: row.updated_at
  };
}

/** A candidate row as the admin page edits it. */
function candidateEntity(row: AdminCandidateRow): AdminContestantEntity {
  return { entityType: 'candidate', ...adminEntityFields(row), firstName: row.first_name, lastName: row.last_name };
}

/** An organization row as the admin page edits it. */
function organizationEntity(row: AdminOrganizationRow): AdminContestantEntity {
  return { entityType: 'organization', ...adminEntityFields(row), name: row.name };
}

/**
 * Read a stored `end_status` as a job status.
 * @param value - The column's value.
 * @returns The status; a value the column's check constraint does not admit reads as `failed`.
 */
function toJobStatus(value: string): JobStatus {
  return (JOB_STATUSES as ReadonlyArray<string>).includes(value) ? (value as JobStatus) : 'failed';
}

/**
 * Read the stored messages of a job. The column is an opaque JSON array written by the task running the job. An entry is read when it has a known type, a timestamp and a translation key, with its parameters when they are an object of strings and numbers; an entry holding a `message` text instead of a key is read as the text of `adminApp.jobs.log.detail`. Any other entry is skipped.
 * @param value - The `messages` column.
 * @returns The messages, in their stored order.
 */
function jobMessagesFromColumn(value: Json | null): Array<JobMessage> {
  if (!Array.isArray(value)) return [];
  const messages: Array<JobMessage> = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const { type, timestamp, key, params, message } = entry;
    if ((type !== 'info' && type !== 'warning' && type !== 'error') || typeof timestamp !== 'string') continue;
    if (typeof key === 'string') {
      const jobParams = jobMessageParams(params);
      messages.push({
        type,
        // reason: the key is written by the job from the `TranslationKey` union; one the catalogue has since dropped renders as the key itself
        key: key as TranslationKey,
        ...(jobParams ? { params: jobParams } : {}),
        timestamp
      });
    } else if (typeof message === 'string') {
      messages.push({ type, key: 'adminApp.jobs.log.detail', params: { detail: message }, timestamp });
    }
  }
  return messages;
}

/**
 * Read the stored parameters of a job message.
 * @param value - The entry's `params`.
 * @returns The parameters whose values are strings or numbers, or `undefined` when the value is not an object.
 */
function jobMessageParams(value: Json | undefined): JobMessageParams | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const params: JobMessageParams = {};
  for (const [name, param] of Object.entries(value)) {
    if (typeof param === 'string' || typeof param === 'number') params[name] = param;
  }
  return params;
}

/**
 * Build the `JobInfo` the Admin App shows from a job's row.
 * @param row - The row's {@link JOB_RECORD_COLUMNS}.
 * @returns The job.
 */
function jobInfoFromRow(row: {
  job_id: string;
  job_type: string;
  author: string;
  end_status: string;
  progress: number;
  start_time: string | null;
  end_time: string | null;
  heartbeat_at: string;
  messages: Json | null;
  created_at: string;
}): JobInfo {
  const messages = jobMessagesFromColumn(row.messages);
  return {
    id: row.job_id,
    jobType: row.job_type as AdminFeature,
    author: row.author,
    status: toJobStatus(row.end_status),
    progress: row.progress,
    startTime: row.start_time ?? row.created_at,
    ...(row.end_time ? { endTime: row.end_time } : {}),
    lastActivityTime: row.heartbeat_at,
    infoMessages: messages.filter(({ type }) => type === 'info'),
    warningMessages: messages.filter(({ type }) => type === 'warning'),
    errorMessages: messages.filter(({ type }) => type === 'error')
  };
}
