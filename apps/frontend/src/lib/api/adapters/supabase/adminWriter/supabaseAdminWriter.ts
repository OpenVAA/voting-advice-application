import {
  ADMIN_QUESTION_CATEGORY_COLUMNS,
  ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS,
  ADMIN_QUESTION_COLUMNS,
  ADMIN_QUESTION_EDITOR_COLUMNS,
  ADMIN_QUESTION_INTERCHANGE_COLUMNS,
  AdminCandidateRowSchema,
  AdminInvitationReplySchema,
  AdminOrganizationRowSchema,
  AdminQuestionCategoryInterchangeRowSchema,
  AdminQuestionCategoryRowSchema,
  AdminQuestionEditorRowSchema,
  AdminQuestionInterchangeRowSchema,
  AdminQuestionRowSchema,
  ContestantAccountSummarySchema,
  ContestantAddressChangeSchema,
  ContestantIdentifierRevealSchema,
  ContestantLinkCopySchema,
  ContestantLinkSentSchema,
  ContestantListPageSchema,
  ContestantMatchesSchema,
  ContestantNameRowSchema,
  fetchAllRows,
  isPlainObject,
  NominationActionsReplySchema,
  NominationPanelSchema,
  NotifyReplySchema,
  orderKeyBetween,
  orderKeyMoves,
  ParentEntityListSchema,
  PendingTasksPageSchema,
  QuestionAnswerCountsSchema,
  QuestionAnswersFitSchema,
  QuestionImportResultSchema,
  STORED_IMAGE_CACHE_CONTROL
} from '@openvaa/app-shared';
import { z } from 'zod';
import { generateCategoryExternalId, generateQuestionExternalId } from '#lib/admin/questions/externalId.ts';
import { JOB_LIST_LIMIT, PENDING_TASKS_PAGE_SIZE } from '#lib/api/base/adminWriter/pageSizes.ts';
import { constants } from '#lib/utils/constants.ts';
import {
  contentPolicyRefusalOf,
  contentWriteOutcome,
  isInvalidValue,
  reportAnswerFailure,
  reportRpcFailure,
  rpcRefusalOf,
  versionedWriteOutcome
} from './adminRpcOutcome';
import { pageOffset } from './adminWriteChecks';
import { contestantAdminResult, invokeContestantAdmin } from './contestantAdminFunction';
import { contestantFilterFields } from './contestantFilters';
import { SupabaseOfficialListAdminWriter } from './supabaseOfficialListAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { removePublicAssets } from '../utils/entityImageUpload';
import { CONFIRM_ANSWER_CHANGE, isRefusal } from '../utils/refusalCodes';
import { storageIsFull } from '../utils/storageIsFull';
import { parseStoredImage, toPublicAssetUrl } from '../utils/storageUrl';
import type {
  AdminCandidateRow,
  AdminOrganizationRow,
  AdminQuestionCategoryRow,
  AdminQuestionFields,
  ContestantAccountSummary,
  ContestantAdminResults,
  ContestantLinkMail,
  ContestantListPage,
  ContestantNameRow,
  NominationAction,
  NominationPanelElement,
  OrderKeyedRow,
  OrderKeyMove,
  QuestionReorderPayload,
  ServedEntityType,
  StoredCustomization
} from '@openvaa/app-shared';
import type { EntityType, Image } from '@openvaa/data';
import type { Enums, Json, TablesUpdate } from '@openvaa/supabase-types';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { AdminWriter } from '#lib/api/base/adminWriter/adminWriter.type.ts';
import type { CustomizationReadOutcome, CustomizationSaveOutcome } from '#lib/api/base/adminWriter/branding.type.ts';
import type { EntityCollection } from '#lib/api/base/adminWriter/collections.type.ts';
import type {
  AdminContestantEntity,
  AdminContestantEntityOutcome,
  AdminEntityFields,
  ContestantLinkTarget,
  ContestantSearch,
  CreateInvitationOutcome,
  DetachAccountOutcome,
  ListContestantsOptions,
  ReplaceInvitationOutcome
} from '#lib/api/base/adminWriter/contestants.type.ts';
import type {
  QuestionAiDraftsOutcome,
  ResolveQuestionAiDraftsOptions,
  SaveQuestionAiDraftsOptions
} from '#lib/api/base/adminWriter/jobs.type.ts';
import type {
  AdminEntityReadOutcome,
  ApplyNominationActionsOutcome,
  NotifyOutcome,
  ParentEntitiesOutcome,
  PendingTasksOutcome,
  PendingTasksQuery
} from '#lib/api/base/adminWriter/nominations.type.ts';
import type {
  ContentWriteOutcome,
  ContestantAdminOutcome,
  DeleteOutcome
} from '#lib/api/base/adminWriter/outcomes.type.ts';
import type {
  AnswerCounts,
  AnswerCountsOutcome,
  AnswersFitItem,
  AnswersFitOutcome,
  CreateCategoryOutcome,
  CreateQuestionOutcome,
  DeleteCategoryOutcome,
  ImportQuestionsOutcome,
  NextSortOrderOutcome,
  QuestionCategoriesOutcome,
  QuestionCategoryFields,
  QuestionCategoryReadOutcome,
  QuestionEdit,
  QuestionInterchangeRowsOutcome,
  QuestionMove,
  QuestionReadOutcome,
  QuestionsAndCategoriesOutcome,
  ReorderQuestionsOutcome,
  SaveQuestionOutcome,
  SaveQuestionsOutcome,
  ScopeExternalIdsOutcome
} from '#lib/api/base/adminWriter/questions.type.ts';
import type {
  ListJobRecordsOptions,
  StartJobOutcome,
  StartJobRecordOptions,
  UpdateJobRecordOptions
} from '#lib/api/base/dataWriter.type.ts';
import type { JobInfo, JobMessage, JobMessageParams, JobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { OutcomeRefusalKey, RefusalType } from './adminRpcOutcome';

/** The event name of replaced branding files that could not be removed. */
const ORPHAN_BRANDING_MESSAGE = 'Replaced branding files could not be removed.';

/** The table of each entity type the admin pages serve, which is also the folder segment of its image uploads. */
const ADMIN_ENTITY_TABLES = {
  candidate: 'candidates',
  organization: 'organizations'
} as const satisfies Record<ServedEntityType, EntityCollection>;

/** The ids one request reads by, few enough that its address stays under the 8 KB the local API gateway takes. */
const IDS_PER_READ = 100;

/** The columns of an `admin_jobs` row a `JobInfo` is read from. */
const JOB_RECORD_COLUMNS =
  'job_id, job_type, author, end_status, progress, start_time, end_time, heartbeat_at, messages, created_at';

/** The statuses of a live job, one whose task is still running it. */
const LIVE_JOB_STATUSES: Array<JobStatus> = ['running', 'aborting'];

/** Every value of `admin_jobs.end_status`. */
const JOB_STATUSES: ReadonlyArray<JobStatus> = ['running', 'aborting', 'completed', 'failed', 'aborted'];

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

/** The outcome of reading the highest order key of a sibling list: null when the list is empty. */
type LastKeyOutcome = { type: 'success'; sortOrder: number | null } | { type: 'failure' };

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

/** The lists of one kind of a question's drafts by locale. */
const AiDraftListsSchema = z.record(z.string(), z.array(z.record(z.string(), z.unknown())));

/** The answer of `list_question_ai_drafts`: each question that has drafts, with the version a decision names. */
const QuestionAiDraftsAnswerSchema = z.array(
  z.object({
    question_id: z.string(),
    question_name: z.record(z.string(), z.string()).nullable(),
    version: z.string(),
    drafts: z.object({
      arguments: AiDraftListsSchema.optional(),
      infoSections: AiDraftListsSchema.optional(),
      terms: AiDraftListsSchema.optional()
    })
  })
);

/** The project row an export names its file after. */
const ProjectNameRowSchema = z.strictObject({ name: z.string() });

/**
 * Supabase implementation of admin-specific write operations.
 *
 * It provides the access point for:
 * - The drafts a language model wrote for the questions (the save, list and resolve RPCs of question AI drafts)
 * - The admin job store (admin_jobs table)
 * - Contestant management: the `contestant-admin` Edge Function, the admin write RPCs and the entity read
 * - Nomination review: the pending-tasks queue, the nomination actions and their outcome mail, the nomination panel and the parent list
 * - Question management: the draft-inclusive category and question reads, the answer counts, the version-guarded draft and category writes, category creation and the question and category deletes, and the reorder, which writes only the order keys of the rows that move; and for export and import, the full-column reads of every category and question, the external ids of the elections and constituencies, the project's name, the read-only answer-fit check and the one-transaction import
 * - The question editor: the question read with the editor's columns, the category list, the order key that places a new row last, question creation and the version-guarded question save
 *
 * The rest is inherited from a chain of classes, one per subject, nearest last:
 * - {@link SupabaseAccountAdminWriter}: accounts, plans, templates and the projects of many accounts
 * - {@link SupabaseProjectAdminWriter}: one project's administration and the support queue
 * - {@link SupabaseCollectionAdminWriter}: the rows of a described collection
 * - {@link SupabaseStructureAdminWriter}: the structure import and the names of nominations
 * - {@link SupabaseEntityAdminWriter}: the entities' files and their visibility to voters
 * - {@link SupabaseNominationAdminWriter}: nominations and invitations
 * - {@link SupabaseImportAdminWriter}: the entities' import
 * - {@link SupabaseSettingsAdminWriter}: settings and texts
 * - {@link SupabaseMailingAdminWriter}: mass mails
 * - {@link SupabaseOfficialListAdminWriter}: the official list
 *
 * TODO: Rename to something more descriptive (future requirement).
 */
export class SupabaseAdminWriter extends SupabaseOfficialListAdminWriter implements AdminWriter {
  /** Asked through `user_can` on this writer's own client, so the answer is about the request's verified session and its `grants` claim, the same claim every policy reads. Any answer other than a literal `true` is `false`. */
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

  async saveQuestionAiDrafts({ id, locale, drafts }: SaveQuestionAiDraftsOptions): Promise<void> {
    const { error } = await this.supabase.rpc('save_question_ai_drafts', {
      p_question_id: id,
      p_locale: locale,
      p_drafts: drafts as Json
    });
    if (error) throw new Error(`saveQuestionAiDrafts: ${error.message}`);
  }

  async listQuestionAiDrafts(): Promise<QuestionAiDraftsOutcome> {
    const { data, error } = await this.supabase.rpc('list_question_ai_drafts', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('list_question_ai_drafts', error.code);
      return { type: 'failure' };
    }
    const rows = QuestionAiDraftsAnswerSchema.safeParse(data);
    if (!rows.success) return reportAnswerFailure('list_question_ai_drafts', rows.error);
    return {
      type: 'success',
      questions: rows.data.map(({ question_id, question_name, version, drafts }) => ({
        questionId: question_id,
        name: question_name,
        version,
        drafts
      }))
    };
  }

  async resolveQuestionAiDrafts({
    id,
    locale,
    list,
    decision,
    expectedVersion
  }: ResolveQuestionAiDraftsOptions): Promise<{ type: 'success' } | { type: 'changed' } | { type: 'failure' }> {
    const { error } = await this.supabase.rpc('resolve_question_ai_drafts', {
      p_question_id: id,
      p_locale: locale,
      p_list: list,
      p_decision: decision,
      p_expected_version: expectedVersion
    });
    if (!error) return { type: 'success' };
    if (isRefusal(error, 'rowChanged')) return { type: 'changed' };
    reportRpcFailure('resolve_question_ai_drafts', error.code);
    return { type: 'failure' };
  }

  /** The database's one-live-job index and its feature rule refuse the insert. A live row whose task has stopped writing is set to `failed` first, so it does not hold the feature. */
  async startJobRecord({ jobType, electionId }: StartJobRecordOptions): Promise<StartJobOutcome> {
    const { data, error } = await this.scopedFrom('admin_jobs')
      .insert({
        job_id: crypto.randomUUID(),
        job_type: jobType,
        election_id: electionId ?? null,
        end_status: 'running',
        start_time: new Date().toISOString()
      })
      .select(JOB_RECORD_COLUMNS)
      .single();
    if (error && isRefusal(error, 'duplicate')) return { type: 'running' };
    if (error && isRefusal(error, 'featureOff')) return { type: 'featureOff' };
    if (error) throw new Error(`startJobRecord: ${error.message}`);
    return { type: 'success', job: jobInfoFromRow(data) };
  }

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

  /** The project's stale live rows are first set to `failed`. */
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

  async stopJobs(jobId?: string): Promise<number> {
    let query = this.scopedFrom('admin_jobs').update({ end_status: 'aborting' }).eq('end_status', 'running');
    if (jobId) query = query.eq('job_id', jobId);
    const { data, error } = await query.select('job_id');
    if (error) throw new Error(`stopJobs: ${error.message}`);
    return data.length;
  }

  async listContestants({
    tab,
    q,
    page,
    filters,
    locale
  }: ListContestantsOptions): Promise<
    ContestantAdminOutcome<{ page: ContestantListPage; portraits: Record<string, Image> }>
  > {
    const outcome = await invokeContestantAdmin(this, 'list', ContestantListPageSchema, {
      entity_type: tab,
      query: q ?? null,
      filters: contestantFilterFields(filters),
      page,
      locale
    });
    if (outcome.type !== 'success') return outcome;
    const portraits: Record<string, Image> = {};
    for (const { id, image } of outcome.result.rows) {
      const parsed = parseStoredImage(image, constants.PUBLIC_SUPABASE_URL);
      if (parsed) portraits[id] = parsed;
    }
    return { type: 'success', page: outcome.result, portraits };
  }

  async listContestantIds({
    tab,
    q,
    filters
  }: ContestantSearch): Promise<ContestantAdminOutcome<{ ids: Array<string> }>> {
    return contestantAdminResult(this, 'matches', ContestantMatchesSchema, {
      entity_type: tab,
      query: q ?? null,
      filters: contestantFilterFields(filters)
    });
  }

  async listContestantNames(
    type: ServedEntityType,
    ids: ReadonlyArray<string>
  ): Promise<{ type: 'success'; contestants: Array<ContestantNameRow> } | { type: 'failure' }> {
    const reads = Array.from({ length: Math.ceil(ids.length / IDS_PER_READ) }, (_, index) =>
      this.#readContestantNames(type, ids.slice(index * IDS_PER_READ, (index + 1) * IDS_PER_READ))
    );
    const contestants: Array<ContestantNameRow> = [];
    for (const { data, error } of await Promise.all(reads)) {
      if (error) {
        reportRpcFailure(`${ADMIN_ENTITY_TABLES[type]}.select`, error.code);
        return { type: 'failure' };
      }
      const parsed = z.array(ContestantNameRowSchema).safeParse(data);
      if (!parsed.success) return reportAnswerFailure(`${ADMIN_ENTITY_TABLES[type]}.select`, parsed.error);
      contestants.push(...parsed.data);
    }
    return { type: 'success', contestants };
  }

  /** One read of {@link listContestantNames}, the names the type does not have as null. */
  async #readContestantNames(type: ServedEntityType, ids: ReadonlyArray<string>) {
    if (type === 'candidate') {
      const { data, error } = await this.scopedFrom('candidates')
        .select('id, first_name, last_name, short_name, external_id')
        .in('id', [...ids]);
      return { data: data?.map((row) => ({ ...row, name: null })), error };
    }
    const { data, error } = await this.scopedFrom('organizations')
      .select('id, name, short_name, external_id')
      .in('id', [...ids]);
    return { data: data?.map((row) => ({ ...row, first_name: null, last_name: null })), error };
  }

  async getContestantAccount(
    type: ServedEntityType,
    id: string
  ): Promise<ContestantAdminOutcome<{ summary: ContestantAccountSummary }>> {
    const outcome = await invokeContestantAdmin(this, 'account', ContestantAccountSummarySchema, {
      entity_type: type,
      entity_id: id
    });
    return outcome.type === 'success' ? { type: 'success', summary: outcome.result } : outcome;
  }

  async revealIdentifier(
    type: ServedEntityType,
    id: string,
    userId: string
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['reveal']>> {
    return contestantAdminResult(this, 'reveal', ContestantIdentifierRevealSchema, {
      entity_type: type,
      entity_id: id,
      user_id: userId
    });
  }

  async changeAccountEmail(
    type: ServedEntityType,
    id: string,
    userId: string,
    email: string
  ): Promise<ContestantAdminOutcome<{ email: string; noticeFailed: boolean; auditFailed: boolean }>> {
    const outcome = await invokeContestantAdmin(this, 'change-address', ContestantAddressChangeSchema, {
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

  async sendLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<{ mail: ContestantLinkMail }>> {
    return contestantAdminResult(this, 'send-link', ContestantLinkSentSchema, linkBody(type, id, target));
  }

  /** The link is as good as a password: it is returned only inside the `success` arm and is never logged here. */
  async copyLink(
    type: ServedEntityType,
    id: string,
    target: ContestantLinkTarget
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['copy-link']>> {
    return contestantAdminResult(this, 'copy-link', ContestantLinkCopySchema, linkBody(type, id, target));
  }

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

  async detachAccount(type: ServedEntityType, id: string, userId: string): Promise<DetachAccountOutcome> {
    const { error } = await this.supabase.rpc('admin_detach_entity_editor', {
      p_entity_type: type,
      p_entity_id: id,
      p_user_id: userId
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('admin_detach_entity_editor', error.code);
    return rpcRefusalOf(error, ['notFound', 'forbidden', 'invalid']);
  }

  async replaceInvitation(
    type: ServedEntityType,
    id: string,
    invitationId: string,
    { email, expiresAt }: { email?: string; expiresAt?: string } = {}
  ): Promise<ReplaceInvitationOutcome> {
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

  async createInvitation(
    type: ServedEntityType,
    id: string,
    email: string,
    expiresAt?: string
  ): Promise<CreateInvitationOutcome> {
    const { data, error } = await this.supabase.rpc('admin_create_invitation', {
      p_entity_type: type,
      p_entity_id: id,
      p_email: email,
      ...(expiresAt === undefined ? {} : { p_expires_at: expiresAt })
    });
    if (error) {
      reportRpcFailure('admin_create_invitation', error.code);
      return rpcRefusalOf(error, ['duplicate', 'forbidden', 'invalid']);
    }
    const reply = AdminInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_create_invitation', reply.error);
    return { type: 'success', invitationId: reply.data.invitation_id };
  }

  async listPendingTasks({ kind, election, q, page }: PendingTasksQuery): Promise<PendingTasksOutcome> {
    const { data, error } = await this.supabase.rpc('admin_pending_tasks', {
      p_project_id: this.projectId,
      p_kind: kind ?? null,
      p_election_id: election ?? null,
      p_search: q ?? null,
      p_offset: pageOffset(page, PENDING_TASKS_PAGE_SIZE),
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

  async applyNominationActions(actions: Array<NominationAction>): Promise<ApplyNominationActionsOutcome> {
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

  /** One call of the function mails the notices of a limited number of contestants and answers `more` while others remain, so the call is repeated until none do. Each call claims the notices it mails, so every repetition makes progress. */
  async notifyOutcome(batchId: string): Promise<NotifyOutcome> {
    let mailed = 0;
    let failed = 0;
    for (;;) {
      const outcome = await invokeContestantAdmin(this, 'notify', NotifyReplySchema, { batch_id: batchId });
      if (outcome.type !== 'success') {
        if (outcome.type === 'refused') reportRpcFailure('contestant-admin.notify', outcome.reason);
        return { type: 'failure' };
      }
      mailed += outcome.result.mailed;
      failed += outcome.result.failed;
      if (!outcome.result.more) return { type: 'success', mailed, failed };
    }
  }

  async getNominationPanel(
    type: EntityType,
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

  async listQuestionsAndCategories(): Promise<QuestionsAndCategoriesOutcome> {
    let categories: QuestionCategoriesOutcome;
    let questionRows: Array<unknown>;
    try {
      [categories, questionRows] = await Promise.all([
        this.listQuestionCategories(),
        this.#readInStoredOrder('questions', ADMIN_QUESTION_COLUMNS, 'listQuestionsAndCategories')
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

  /** The image column is read only to be counted. */
  async listQuestionInterchangeRows(): Promise<QuestionInterchangeRowsOutcome> {
    let categoryRows: Array<unknown>;
    let questionRows: Array<unknown>;
    try {
      [categoryRows, questionRows] = await Promise.all([
        this.#readInStoredOrder(
          'question_categories',
          ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS,
          'listQuestionInterchangeRows'
        ),
        this.#readInStoredOrder('questions', ADMIN_QUESTION_INTERCHANGE_COLUMNS, 'listQuestionInterchangeRows')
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

  async listScopeExternalIds(): Promise<ScopeExternalIdsOutcome> {
    let electionRows: Array<unknown>;
    let constituencyRows: Array<unknown>;
    try {
      [electionRows, constituencyRows] = await Promise.all([
        fetchAllRows<unknown>(
          (from, to) => this.scopedFrom('elections').select('id, external_id').order('id').range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'listScopeExternalIds' }
        ),
        fetchAllRows<unknown>(
          (from, to) => this.scopedFrom('constituencies').select('id, external_id').order('id').range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'listScopeExternalIds' }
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

  async importQuestions(
    items: ImportCommit['items'],
    versions: ReadonlyArray<ImportRowVersion>,
    { confirmed = false }: { confirmed?: boolean } = {}
  ): Promise<ImportQuestionsOutcome> {
    let response: { data: unknown; error: { code?: string } | null };
    try {
      const write = this.supabase.rpc('admin_import_questions', {
        p_project_id: this.projectId,
        p_data: items as Json,
        p_versions: [...versions] as Json
      });
      if (confirmed) write.setHeader(...CONFIRM_ANSWER_CHANGE);
      response = await write;
    } catch {
      reportRpcFailure('admin_import_questions', 'threw');
      return { type: 'failure' };
    }
    const { data, error } = response;
    if (error) {
      reportRpcFailure('admin_import_questions', error.code);
      return questionWriteRefusalOf(error, [
        'rowChanged',
        'answersInvalidated',
        'unconfirmed',
        'incomplete',
        'forbidden'
      ]);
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

  async getQuestionCategory(id: string): Promise<QuestionCategoryReadOutcome> {
    const category = await this.#readCategory(id);
    if (category.type !== 'success') return category;
    let rows: Array<unknown>;
    try {
      rows = await this.#readInStoredOrder('questions', ADMIN_QUESTION_COLUMNS, 'getQuestionCategory', id);
    } catch {
      reportRpcFailure('questions.select', 'read');
      return { type: 'failure' };
    }
    const questions = AdminQuestionRowsSchema.safeParse(rows);
    if (!questions.success) return reportAnswerFailure('questions.select', questions.error);
    return { type: 'success', category: category.category, questions: questions.data };
  }

  async setQuestionDraft(id: string, draft: boolean, expectedVersion: string): Promise<ContentWriteOutcome> {
    const { data, error } = await this.scopedFrom('questions')
      .update({ draft, updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return contentWriteOutcome('questions.update', error, data);
  }

  async setQuestionCategoryDraft(id: string, draft: boolean, expectedVersion: string): Promise<ContentWriteOutcome> {
    const { data, error } = await this.scopedFrom('question_categories')
      .update({ draft, updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    return contentWriteOutcome('question_categories.update', error, data);
  }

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
      return questionWriteRefusalOf(error, ['forbidden']);
    }
    return { type: 'failure' };
  }

  /** Only the columns of {@link QUESTION_CATEGORY_FIELD_KEYS} are written. */
  async saveQuestionCategory(
    id: string,
    changes: Partial<QuestionCategoryFields>,
    expectedVersion: string,
    { confirmed = false }: { confirmed?: boolean } = {}
  ): Promise<ContentWriteOutcome> {
    const write = this.scopedFrom('question_categories')
      .update({ ...pickFields(QUESTION_CATEGORY_FIELD_KEYS, changes), updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at');
    if (confirmed) write.setHeader(...CONFIRM_ANSWER_CHANGE);
    const { data, error } = await write.maybeSingle();
    return contentWriteOutcome('question_categories.update', error, data);
  }

  async listQuestionCategories(): Promise<QuestionCategoriesOutcome> {
    let rows: Array<unknown>;
    try {
      rows = await this.#readInStoredOrder(
        'question_categories',
        ADMIN_QUESTION_CATEGORY_COLUMNS,
        'listQuestionCategories'
      );
    } catch {
      reportRpcFailure('question_categories.select', 'read');
      return { type: 'failure' };
    }
    const categories = AdminQuestionCategoryRowsSchema.safeParse(rows);
    if (!categories.success) return reportAnswerFailure('question_categories.select', categories.error);
    return { type: 'success', categories: categories.data };
  }

  /** Every reader orders a row without a key after every keyed one, so no key alone places a row after such a row. When the list holds a row without a key, its rows without one are therefore first given keys that keep the stored order, and the key is placed after the highest key then stored. */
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
   * The order key that places a new question right after another of its category, or after all of them when that one is not there or no key fits below it.
   * @param categoryId - The category.
   * @param after - The question to place it after.
   */
  async #sortOrderAfter(categoryId: string, after: string): Promise<NextSortOrderOutcome> {
    const read = async () => {
      const stored = await this.#readOrderKeys();
      return stored?.questions.filter((row) => row.category_id === categoryId);
    };
    let siblings = await read();
    if (siblings?.some(({ sort_order }) => sort_order === null)) {
      const keyed = await this.#keyUnkeyedSiblings(categoryId);
      if (keyed.type === 'failure') return keyed;
      siblings = await read();
    }
    if (!siblings) return { type: 'failure' };
    const at = siblings.findIndex(({ id }) => id === after);
    const key = at < 0 ? undefined : orderKeyBetween(siblings[at].sort_order, siblings[at + 1]?.sort_order);
    return key === undefined ? this.nextSortOrder(categoryId) : { type: 'success', sortOrder: key };
  }

  /** Only the columns of {@link QUESTION_FIELD_KEYS} are taken from `fields`. */
  async createQuestion(
    fields: AdminQuestionFields,
    { after }: { after?: string } = {}
  ): Promise<CreateQuestionOutcome> {
    const { category_id: categoryId, type } = fields;
    if (!categoryId || !type) return { type: 'invalid' };
    const next = await (after ? this.#sortOrderAfter(categoryId, after) : this.nextSortOrder(categoryId));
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

  /** Only the columns of {@link QUESTION_FIELD_KEYS} are written. */
  async saveQuestion(
    id: string,
    changes: AdminQuestionFields,
    expectedVersion: string,
    { confirmed = false }: { confirmed?: boolean } = {}
  ): Promise<SaveQuestionOutcome> {
    const write = this.scopedFrom('questions')
      .update({ ...questionColumns(changes), updated_at: expectedVersion })
      .eq('id', id)
      .select('updated_at');
    if (confirmed) write.setHeader(...CONFIRM_ANSWER_CHANGE);
    const { data, error } = await write.maybeSingle();
    if (error) return savedQuestionRefusalOf(error, 'questions.update');
    if (data == null) return { type: 'not-found' };
    return { type: 'saved', version: data.updated_at };
  }

  async saveQuestions(
    edits: ReadonlyArray<QuestionEdit>,
    { confirmed = false }: { confirmed?: boolean } = {}
  ): Promise<SaveQuestionsOutcome> {
    const write = this.supabase.rpc('admin_save_questions', {
      p_project_id: this.projectId,
      p_questions: edits.map(({ id, changes, expectedVersion }) => ({
        ...questionColumns(changes),
        id,
        updated_at: expectedVersion
      })) as Json
    });
    if (confirmed) write.setHeader(...CONFIRM_ANSWER_CHANGE);
    const { data, error } = await write;
    if (error) return savedQuestionRefusalOf(error, 'admin_save_questions');
    const versions = z.record(z.string(), z.string()).safeParse(data);
    if (!versions.success) return reportAnswerFailure('admin_save_questions', versions.error);
    return { type: 'saved', versions: versions.data };
  }

  async deleteQuestion(id: string): Promise<DeleteOutcome> {
    const { data, error } = await this.scopedFrom('questions').delete().eq('id', id).select('id');
    if (error) {
      reportRpcFailure('questions.delete', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    return data.length > 0 ? { type: 'deleted' } : { type: 'not-found' };
  }

  async deleteQuestionCategory(id: string): Promise<DeleteCategoryOutcome> {
    const { data, error } = await this.scopedFrom('question_categories').delete().eq('id', id).select('id');
    if (error) {
      const refusal = rpcRefusalOf(error, ['referenced', 'forbidden']);
      if (refusal.type !== 'inUse') reportRpcFailure('question_categories.delete', error.code);
      return refusal;
    }
    return data.length > 0 ? { type: 'deleted' } : { type: 'not-found' };
  }

  /** The stored keys are read first, and each sibling list (the categories, and each category's questions) is diffed with `orderKeyMoves`, so only the rows that move are sent a new key. A list whose ids differ from the stored ones is sent without keys, and the function refuses the call as stale. On a stale refusal the keys are read and diffed again and the call is made once more. */
  async reorderQuestions(
    order: QuestionReorderPayload,
    { moved = [], confirmed = false }: { moved?: ReadonlyArray<QuestionMove>; confirmed?: boolean } = {}
  ): Promise<ReorderQuestionsOutcome> {
    let error: { code?: string } | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const stored = await this.#readOrderKeys();
      if (!stored) return { type: 'failure' };
      try {
        const write = this.supabase.rpc('admin_reorder_questions', {
          p_project_id: this.projectId,
          p_order: order,
          p_order_keys: arrangementKeyMoves(order, stored, moved),
          p_moved: [...moved]
        });
        if (confirmed) write.setHeader(...CONFIRM_ANSWER_CHANGE);
        ({ error } = await write);
      } catch {
        reportRpcFailure('admin_reorder_questions', 'threw');
        return { type: 'failure' };
      }
      if (!error) return { type: 'saved' };
      if (!isRefusal(error, 'questionSetChanged')) break;
    }
    if (!error) return { type: 'saved' };
    if (isRefusal(error, 'unconfirmed')) return { type: 'unconfirmed' };
    const refusal = rpcRefusalOf(error, ['questionSetChanged', 'forbidden', 'invalid']);
    if (refusal.type === 'failure') reportRpcFailure('admin_reorder_questions', error.code);
    return refusal;
  }

  /** Read the stored order keys of every category and every question of the project; `undefined`, reported by code, when a read fails. */
  async #readOrderKeys(): Promise<StoredOrderKeys | undefined> {
    try {
      const [categories, questions] = await Promise.all([
        this.#readInStoredOrder<OrderKeyedRow>('question_categories', 'id, sort_order', 'readOrderKeys'),
        this.#readInStoredOrder<OrderKeyedRow & { category_id: string }>(
          'questions',
          'id, category_id, sort_order',
          'readOrderKeys'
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
      { pageSize: SUPABASE_PAGE_SIZE, label }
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

  /** The update is filtered by the project and by `updated_at`, so a row written since it was read matches nothing and is never overwritten. Row-level security refuses an update silently as well, by matching no row, so when nothing matched the caller's `project.edit_app_settings` is asked through `user_can` to tell a concurrent edit (`changed`) from a refusal (`forbidden`). With no version the project has no row yet and one is inserted: a row inserted meanwhile answers `changed`, a refusal `forbidden`. */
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

  /** The path is built by the caller; this method only refuses one that is not a file directly under the branding prefix. */
  async uploadBrandingObject({
    path,
    bytes,
    contentType
  }: {
    path: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<{ type: 'success'; path: string } | { type: 'storage-full' } | { type: 'failure' }> {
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
    if (await storageIsFull(this.supabase, this.projectId, bytes.byteLength)) return { type: 'storage-full' };
    reportRpcFailure('storage.upload', undefined);
    return { type: 'failure' };
  }

  brandingObjectUrl(path: string): string {
    return toPublicAssetUrl(path, constants.PUBLIC_SUPABASE_URL);
  }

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
}

/** The body fields of a link operation: the account and its kind of link, or the invitation. */
function linkBody(type: ServedEntityType, id: string, target: ContestantLinkTarget): Record<string, unknown> {
  return 'userId' in target
    ? { entity_type: type, entity_id: id, user_id: target.userId, mail: target.mail }
    : { entity_type: type, entity_id: id, invitation_id: target.invitationId };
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
 * @param moved - The questions the order puts in another category. Each is a row without a key among its new siblings.
 * @returns The `p_order_keys` argument of `admin_reorder_questions`.
 */
function arrangementKeyMoves(
  order: QuestionReorderPayload,
  stored: StoredOrderKeys,
  moved: ReadonlyArray<QuestionMove>
): { categories: Array<OrderKeyMove>; questions: Array<OrderKeyMove> } {
  const categoryIds = order.map((entry) => entry.category_id);
  const categories = sameIds(stored.categories, categoryIds) ? orderKeyMoves(stored.categories, categoryIds) : [];
  const repeated = categoryIds.filter((id, index) => categoryIds.indexOf(id) !== index);
  const movedIds = new Set(moved.map(({ id }) => id));
  const questions = order.flatMap((entry) => {
    if (repeated.includes(entry.category_id)) return [];
    const siblings = stored.questions.flatMap((row) => {
      if (!movedIds.has(row.id)) return row.category_id === entry.category_id ? [row] : [];
      return entry.question_ids.includes(row.id) ? [{ ...row, sort_order: null }] : [];
    });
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

/** {@link rpcRefusalOf} for a write of a question or a category, which answers `invalid` for a value the database does not take. */
function questionWriteRefusalOf<TKey extends OutcomeRefusalKey>(
  error: { code?: string },
  accepted: ReadonlyArray<TKey>
): { type: RefusalType<TKey> } | { type: 'invalid' } | { type: 'failure' } {
  const refusal = rpcRefusalOf(error, accepted);
  return refusal.type === 'failure' && isInvalidValue(error) ? { type: 'invalid' } : refusal;
}

/** The refusal of a save of one question or of several, reported by code unless a question was only written since it was read. */
function savedQuestionRefusalOf(
  error: Parameters<typeof contentPolicyRefusalOf>[0],
  call: string
): Exclude<SaveQuestionOutcome, { type: 'saved' }> {
  const policy = contentPolicyRefusalOf(error);
  if (policy) return policy;
  const refusal = questionWriteRefusalOf(error, ['rowChanged', 'answersInvalidated', 'forbidden']);
  if (refusal.type !== 'changed') reportRpcFailure(call, error.code);
  return refusal;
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
