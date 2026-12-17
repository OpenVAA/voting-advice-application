import {
  AdminCandidateRowSchema,
  AdminEntityUpdateReplySchema,
  AdminInvitationReplySchema,
  AdminOrganizationRowSchema,
  ContestantAccountSummarySchema,
  ContestantAddressChangeSchema,
  ContestantAdminEnvelopeSchema,
  ContestantIdentifierRevealSchema,
  ContestantLinkCopySchema,
  ContestantLinkSentSchema,
  ContestantListPageSchema,
  EntityNoticesSchema,
  log,
  NominationActionsReplySchema,
  NominationPanelSchema,
  NotifyReplySchema,
  ParentEntityListSchema,
  PendingTasksPageSchema,
  SendEmailResultSchema,
  STORED_IMAGE_CACHE_CONTROL
} from '@openvaa/app-shared';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { constants } from '#lib/utils/constants.ts';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import { uploadEntityImage as uploadEntityImageFile } from '../utils/entityImageUpload';
import { parseWithPartialPreserve, reportParseFailure } from '../utils/parseOutcome';
import { parseStoredImage } from '../utils/storageUrl';
import type {
  AdminCandidateRow,
  AdminOrganizationRow,
  ContestantAccountState,
  ContestantAccountSummary,
  ContestantAdminOperation,
  ContestantAdminRefusal,
  ContestantAdminResults,
  ContestantLinkMail,
  ContestantListPage,
  EntityNotices,
  LocalizedText,
  NominationAction,
  NominationActionResult,
  NominationPanelElement,
  ParentEntity,
  PendingTasksPage,
  QueueKind,
  SendEmailResult,
  ServedEntityType,
  StoredCustomization,
  StoredImage
} from '@openvaa/app-shared';
import type { Enums, Json } from '@openvaa/supabase-types';
import type { z } from 'zod';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { InsertJobResultOptions, SetQuestionOptions } from '#lib/api/base/dataWriter.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { EntityImageTable } from '../utils/entityImageUpload';
import type { ParseSource } from '../utils/parseOutcome.type';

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

/** The event name of an uploaded image file that could not be removed after its write did not land. */
const ORPHAN_IMAGE_MESSAGE = 'An uploaded entity image could not be removed after its write did not land.';

/** The event name of replaced branding files that could not be removed. */
const ORPHAN_BRANDING_MESSAGE = 'Replaced branding files could not be removed.';

/** The table of each entity type the admin pages serve, which is also the folder segment of its image uploads. */
const ADMIN_ENTITY_TABLES = {
  candidate: 'candidates',
  organization: 'organizations'
} as const satisfies Record<ServedEntityType, EntityImageTable>;

/** The SQLSTATEs the admin write RPCs refuse with, each told apart by its code alone. */
const ADMIN_RPC_CODES = {
  /** The row was written since the caller read it. */
  changed: 'OV007',
  /** The caller may not edit the entity, or the row's policies refused the write. */
  forbidden: '42501',
  /** A value or an argument the function does not take. */
  invalid: '22023',
  /** An open invitation of the same address to the same entity already exists. */
  duplicate: '23505',
  /** The user named is no editor of the entity. */
  notFound: 'P0002'
} as const;

/**
 * What a `contestant-admin` operation resolves to: its result spread into the `ok` arm, a refusal with its reason, or a failure.
 *
 * A failure is an invocation that did not answer 2xx (`status` is then its HTTP status, when the client reported one), or an answer that did not match its schema. Nothing of the request or the answer is carried on it.
 */
export type ContestantAdminOutcome<TOk extends object> =
  ({ type: 'ok' } & TOk) | { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number };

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

/** The columns an administrator may set on an entity through `admin_update_entity`. A candidate takes the person names, an organization `name`; both take the rest. */
export type AdminEntityChanges = {
  first_name?: string;
  last_name?: string;
  name?: LocalizedText;
  short_name?: LocalizedText | null;
  image?: StoredImage | null;
  confirmed?: boolean;
};

/** The outcome of an admin entity write: saved with the row's new version and the columns that changed, refused because the row changed since it was read, refused for the caller, or failed. */
export type AdminEntityUpdateOutcome =
  | { type: 'saved'; version: string; changed: Array<string> }
  | { type: 'changed' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/**
 * The outcome of reading the project's branding: the stored `customization` as it is, unvalidated, so the editor can show a member that no longer passes, with the row's `updated_at` as the version a save carries. `version` is null when the project has no settings row yet.
 */
export type BrandingReadOutcome =
  { type: 'ok'; customization: Record<string, unknown>; version: string | null } | { type: 'failure' };

/** The outcome of saving the project's branding: saved with the row's new version, refused because the row changed since it was read, refused for the caller, or failed. */
export type BrandingSaveOutcome =
  { type: 'saved'; version: string } | { type: 'changed' } | { type: 'forbidden' } | { type: 'failure' };

/** An entity as the admin page edits it, with `version` the exact `updated_at` string every write of it carries. */
export type AdminContestantEntity =
  | ({ entityType: 'candidate' } & AdminEntityFields & { firstName: string; lastName: string })
  | ({ entityType: 'organization' } & AdminEntityFields & { name: LocalizedText | null });

/** The fields every entity the admin page edits has. */
interface AdminEntityFields {
  id: string;
  shortName: LocalizedText | null;
  image: StoredImage | null;
  /** The public address of `image`, or null when the entity has none. */
  imageUrl: string | null;
  confirmed: boolean;
  externalId: string | null;
  version: string;
}

/** The outcome of reading an entity for the admin page. `not-found` is an entity the caller's row-level security does not show in this project. */
export type AdminContestantEntityOutcome =
  { type: 'ok'; entity: AdminContestantEntity } | { type: 'not-found' } | { type: 'failure' };

/** The refusals every admin write RPC can answer besides its own. */
type AdminRpcRefusal = { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of detaching an editor. `not-found`: the user is no editor of the entity. */
export type AdminDetachOutcome = { type: 'ok' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of replacing an invitation: the new invitation, and its code once for a code invitation. */
export type AdminReplaceInvitationOutcome = { type: 'ok'; invitationId: string; code: string | null } | AdminRpcRefusal;

/** The outcome of creating an invitation. `duplicate`: the address already holds an open invitation to the entity. */
export type AdminCreateInvitationOutcome =
  { type: 'ok'; invitationId: string } | { type: 'duplicate' } | AdminRpcRefusal;

/** The rows of one page of the pending-tasks queue, as `admin_pending_tasks` clamps it. */
export const PENDING_TASKS_PAGE_SIZE = 50;

/** What one page of the pending-tasks queue is asked with. An absent filter does not narrow the queue. */
export interface PendingTasksQuery {
  kind?: QueueKind;
  /** An election id. */
  electionId?: string;
  /** The search text. */
  search?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the pending-tasks queue. */
export type PendingTasksOutcome = { type: 'ok'; page: PendingTasksPage } | { type: 'failure' };

/**
 * The outcome of applying a list of nomination actions: `done` with the batch the call's notices share (null when it recorded none) and one result per action in their order, or a refusal of the whole call.
 *
 * `forbidden`: the caller may not resolve nominations in the project. `bad-input`: an argument of another shape, which nothing was read for.
 */
export type NominationActionsOutcome =
  | { type: 'done'; batchId: string | null; results: Array<NominationActionResult> }
  | { type: 'forbidden' }
  | { type: 'bad-input' }
  | { type: 'failure' };

/** The outcome of mailing a batch's request outcomes: how many mails the transport accepted and how many it did not, or a failure. */
export type NotifyOutcome = { type: 'sent'; mailed: number; failed: number } | { type: 'failure' };

/** The outcome of an admin read of one entity. `not-found`: the entity is not the project's, or the caller may not read it. */
export type AdminEntityReadOutcome<TOk extends object> =
  ({ type: 'ok' } & TOk) | { type: 'not-found' } | { type: 'failure' };

/** The outcome of listing a project's parties or alliances. */
export type ParentEntitiesOutcome = { type: 'ok'; entities: Array<ParentEntity> } | { type: 'failure' };

/**
 * Supabase implementation of admin-specific write operations.
 *
 * It provides the access point for:
 * - Question custom data operations (merge_question_custom_data RPC)
 * - Admin job result storage (admin_jobs table)
 * - Email sending (send-email Edge Function)
 * - Contestant management: the `contestant-admin` Edge Function, the admin write RPCs and the entity read
 * - Nomination review: the pending-tasks queue, the nomination actions and their outcome mail, the nomination panel, the notices and the parent list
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
   * Fails closed: an RPC error or any answer other than a literal `true` is `false`.
   * @param permission - A member of the database's `grant_permission` enum.
   * @returns `true` only when `user_can` answers `true`.
   */
  async callerMayOnProject(permission: Enums<'grant_permission'>): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('user_can', {
      p_scope: 'project',
      p_target_id: this.projectId,
      p_permission: permission
    });
    return !error && data === true;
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
   * Insert a completed admin job result into the admin_jobs table.
   * The project comes from the adapter's configured project, not from the job's electionId.
   */
  async insertJobResult({ data }: InsertJobResultOptions): Promise<DataApiActionResult> {
    // `AdminJobRecord` carries no project id and the `admin_jobs` table requires one for RLS. The scoped table access supplies it from the adapter's configured project, so this insert needs no lookup of its own.
    const { error } = await this.scopedFrom('admin_jobs').insert({
      job_id: data.jobId,
      job_type: data.jobType,
      election_id: data.electionId,
      author: data.author,
      end_status: data.endStatus,
      start_time: data.startTime ?? null,
      end_time: data.endTime ?? null,
      input: data.input ?? null,
      output: data.output ?? null,
      messages: data.messages ?? null,
      metadata: data.metadata ?? null
    });
    if (error) throw new Error(`insertJobResult: ${error.message}`);
    return { type: 'success' as const };
  }

  /**
   * Send emails via the send-email Edge Function.
   *
   * Each template is `{ subject, body }`, the shape the function validates; it renders `body` as both the plain-text and the HTML part, escaping substituted values in the HTML one.
   *
   * The response is validated before `sent`, `failed` and `results` are read. `sent` and `failed` are absent from the dry-run branch, which sends nothing, so both default to zero.
   *
   * A response that fails validation, or an invocation that answers with no body at all, returns the failure arm of {@link SendEmailOutcome} and emits one structured record. A transport error throws instead, because it signals that nothing was attempted.
   *
   * A request the edge runtime refused before any worker ran it is sent once more after a short wait; the function did no work for it, so no mail goes out twice.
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
    return outcome.type === 'ok' ? { type: 'ok', page: outcome.result } : outcome;
  }

  /**
   * The support summary of an entity's accounts, invitations and history.
   * @param type - The entity type.
   * @param id - The entity.
   * @param locale - The locale of the history's names; the project's default when absent.
   * @returns The summary, `refused` with `not-found` for an entity that is not the project's, or a failure.
   */
  async getContestantAccount(
    type: ServedEntityType,
    id: string,
    locale?: string
  ): Promise<ContestantAdminOutcome<{ summary: ContestantAccountSummary }>> {
    const outcome = await this.#invokeContestantAdmin('account', ContestantAccountSummarySchema, {
      entity_type: type,
      entity_id: id,
      locale
    });
    return outcome.type === 'ok' ? { type: 'ok', summary: outcome.result } : outcome;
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
    return outcome.type === 'ok' ? { type: 'ok', ...outcome.result } : outcome;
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
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['change-address']>> {
    const outcome = await this.#invokeContestantAdmin('change-address', ContestantAddressChangeSchema, {
      entity_type: type,
      entity_id: id,
      user_id: userId,
      email
    });
    return outcome.type === 'ok' ? { type: 'ok', ...outcome.result } : outcome;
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
    return outcome.type === 'ok' ? { type: 'ok', ...outcome.result } : outcome;
  }

  /**
   * Make the link {@link sendSignInLink} would mail and return it instead, once. The link is as good as a password: it is returned only inside the `ok` arm and is never logged here.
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
    return outcome.type === 'ok' ? { type: 'ok', ...outcome.result } : outcome;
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
    const { data, error } = await this.supabase.rpc('admin_update_entity', {
      p_entity_type: type,
      p_entity_id: id,
      p_changes: changes,
      p_expected_version: expectedVersion
    });
    if (error) {
      if (error.code === ADMIN_RPC_CODES.changed) return { type: 'changed' };
      reportRpcFailure('admin_update_entity', error.code);
      if (error.code === ADMIN_RPC_CODES.forbidden) return { type: 'forbidden' };
      return { type: 'failure' };
    }
    const reply = AdminEntityUpdateReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_update_entity', reply.error);
    return { type: 'saved', version: reply.data.updated_at, changed: reply.data.changed };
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
    if (outcome.type !== 'saved') await this.#removeUploadedImage(path);
    return outcome;
  }

  /**
   * Remove one user's editor grant on the entity. The user's account stays.
   * @param type - The entity type.
   * @param id - The entity.
   * @param userId - The editor.
   * @returns `ok`, `not-found` when the user is no editor of the entity, `forbidden`, `invalid` or a failure.
   */
  async detachEditor(type: ServedEntityType, id: string, userId: string): Promise<AdminDetachOutcome> {
    const { error } = await this.supabase.rpc('admin_detach_entity_editor', {
      p_entity_type: type,
      p_entity_id: id,
      p_user_id: userId
    });
    if (!error) return { type: 'ok' };
    reportRpcFailure('admin_detach_entity_editor', error.code);
    if (error.code === ADMIN_RPC_CODES.notFound) return { type: 'not-found' };
    return rpcRefusalOf(error.code);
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
      return rpcRefusalOf(error.code);
    }
    const reply = AdminInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_replace_invitation', reply.error);
    return { type: 'ok', invitationId: reply.data.invitation_id, code: reply.data.code };
  }

  /**
   * Invite an address to edit the entity. Nothing is mailed: {@link sendSignInLink} mails the invitation's link.
   * @param type - The entity type.
   * @param id - The entity.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns The invitation, `duplicate` when the address holds an open invitation to the entity, `invalid` for an address no invitation can go to, `forbidden`, or a failure.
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
      if (error.code === ADMIN_RPC_CODES.duplicate) return { type: 'duplicate' };
      return rpcRefusalOf(error.code);
    }
    const reply = AdminInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_create_invitation', reply.error);
    return { type: 'ok', invitationId: reply.data.invitation_id };
  }

  /**
   * One page of the project's pending tasks, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or a failure for an error, a refused read or a page out of shape.
   */
  async listPendingTasks({ kind, electionId, search, page }: PendingTasksQuery): Promise<PendingTasksOutcome> {
    const { data, error } = await this.supabase.rpc('admin_pending_tasks', {
      p_project_id: this.projectId,
      // reason: the generator types every argument non-null, and NULL is how the function is told not to filter by kind, election or text.
      p_kind: (kind ?? null) as string,
      // reason: as above.
      p_election_id: (electionId ?? null) as string,
      // reason: as above.
      p_search: (search ?? null) as string,
      p_offset: (Math.max(1, Math.trunc(page)) - 1) * PENDING_TASKS_PAGE_SIZE,
      p_limit: PENDING_TASKS_PAGE_SIZE
    });
    if (error || data === null) {
      reportRpcFailure('admin_pending_tasks', error ? error.code : 'refused');
      return { type: 'failure' };
    }
    const parsed = PendingTasksPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_pending_tasks', parsed.error);
    return { type: 'ok', page: parsed.data };
  }

  /**
   * Apply a list of nomination actions. Each action is written on its own, so its result is its own; versions are passed exactly as they were read.
   * @param actions - The actions, 1 to 1000.
   * @returns `done` with one result per action, or `forbidden`, `bad-input` or a failure for the whole call.
   */
  async nominationActions(actions: Array<NominationAction>): Promise<NominationActionsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_nomination_actions', {
      p_project_id: this.projectId,
      p_actions: actions as Array<Json>
    });
    if (error) {
      reportRpcFailure('admin_nomination_actions', error.code);
      if (error.code === ADMIN_RPC_CODES.forbidden) return { type: 'forbidden' };
      if (error.code === ADMIN_RPC_CODES.invalid) return { type: 'bad-input' };
      return { type: 'failure' };
    }
    const reply = NominationActionsReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_nomination_actions', reply.error);
    const { results } = reply.data;
    if (results.length !== actions.length || results.some((result, index) => result.index !== index)) {
      reportRpcFailure('admin_nomination_actions', 'results');
      return { type: 'failure' };
    }
    return { type: 'done', batchId: reply.data.batch_id, results };
  }

  /**
   * Mail the request outcomes a call of {@link nominationActions} recorded under its batch. The resolution stands whether or not a mail goes out.
   * @param batchId - The batch the call answered.
   * @returns The counts of mails accepted and failed, or a failure.
   */
  async notifyOutcome(batchId: string): Promise<NotifyOutcome> {
    const outcome = await this.#invokeContestantAdmin('notify', NotifyReplySchema, { batch_id: batchId });
    if (outcome.type === 'ok') return { type: 'sent', ...outcome.result };
    if (outcome.type === 'refused') reportRpcFailure('contestant-admin.notify', outcome.reason);
    return { type: 'failure' };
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
    return { type: 'ok', nominations: parsed.data };
  }

  /**
   * One entity's pending name request and its undismissed decided notices, as an administrator reads them.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The notices, `not-found`, or a failure.
   */
  async getContestantNotices(
    type: ServedEntityType,
    id: string
  ): Promise<AdminEntityReadOutcome<{ notices: EntityNotices }>> {
    const { data, error } = await this.supabase.rpc('admin_get_entity_notices', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_entity_id: id
    });
    if (error) {
      reportRpcFailure('admin_get_entity_notices', error.code);
      return { type: 'failure' };
    }
    if (data === null) return { type: 'not-found' };
    const parsed = EntityNoticesSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_get_entity_notices', parsed.error);
    return { type: 'ok', notices: parsed.data };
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
    return { type: 'ok', entities: parsed.data };
  }

  /**
   * Invoke one `contestant-admin` operation for this adapter's project and validate its answer.
   *
   * The project is set after the operation's own fields, so no field can name another one; the function refuses a project other than the one its deployment serves.
   *
   * The envelope is validated first, then the result by the operation's own schema, so a refusal never needs a result and a result is never read unvalidated.
   *
   * A request the edge runtime refused before any worker ran it is sent once more after a short wait; the function did no work for it.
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
    | { type: 'ok'; result: TResult }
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
    return { type: 'ok', result: result.data };
  }

  /**
   * Read the project's branding: its settings row's `customization` and `updated_at`, through the caller's own client.
   *
   * The column is returned unvalidated: a member the read side would drop is still shown to the editor, who can then correct or reset it. A column that is not an object is answered as an empty customization.
   * @returns The customization and its version, null when the project has no settings row, or a failure.
   */
  async getBranding(): Promise<BrandingReadOutcome> {
    const { data, error } = await this.scopedFrom('app_settings').select('customization, updated_at').maybeSingle();
    if (error) {
      reportRpcFailure('app_settings.select', error.code);
      return { type: 'failure' };
    }
    if (!data) return { type: 'ok', customization: {}, version: null };
    const { customization } = data;
    return {
      type: 'ok',
      customization:
        typeof customization === 'object' && customization !== null && !Array.isArray(customization)
          ? customization
          : {},
      version: data.updated_at
    };
  }

  /**
   * Write the project's branding, while its settings row still holds the version the edit was made on.
   *
   * The update is filtered by the project and by `updated_at`, so a row written since it was read matches nothing and is never overwritten. Row-level security refuses an update silently as well, by matching no row, so when nothing matched the caller's `project.edit_app_settings` is asked through `user_can` to tell a concurrent edit (`changed`) from a refusal (`forbidden`). With no version the project has no row yet and one is inserted: a row inserted meanwhile answers `changed`, a refusal `forbidden`.
   *
   * A failure is logged by the call and its SQLSTATE alone, never the customization.
   * @param customization - The whole customization to store, already validated.
   * @param expectedVersion - The `updated_at` the branding was read with, or null when it was read with no row.
   * @returns The outcome, `saved` carrying the row's new version.
   */
  async saveBranding(customization: StoredCustomization, expectedVersion: string | null): Promise<BrandingSaveOutcome> {
    if (expectedVersion === null) {
      const { data, error } = await this.scopedFrom('app_settings')
        .insert({ customization })
        .select('updated_at')
        .single();
      if (error) {
        if (error.code === ADMIN_RPC_CODES.duplicate) return { type: 'changed' };
        reportRpcFailure('app_settings.insert', error.code);
        return error.code === ADMIN_RPC_CODES.forbidden ? { type: 'forbidden' } : { type: 'failure' };
      }
      return savedBranding('app_settings.insert', data);
    }
    const { data, error } = await this.scopedFrom('app_settings')
      .update({ customization })
      .eq('updated_at', expectedVersion)
      .select('updated_at');
    if (error) {
      reportRpcFailure('app_settings.update', error.code);
      return { type: 'failure' };
    }
    const [row] = data ?? [];
    if (!row)
      return (await this.callerMayOnProject('project.edit_app_settings')) ? { type: 'changed' } : { type: 'forbidden' };
    return savedBranding('app_settings.update', row);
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
  }): Promise<{ type: 'ok'; path: string } | { type: 'failure' }> {
    if (!this.#isBrandingPath(path))
      throw new Error("uploadBrandingObject: the path is not under the project's branding prefix");
    try {
      const { error } = await this.supabase.storage
        .from('public-assets')
        .upload(path, bytes, { contentType, upsert: false, cacheControl: STORED_IMAGE_CACHE_CONTROL });
      if (!error) return { type: 'ok', path };
    } catch {
      // A transport failure is answered as a refusal is.
    }
    reportRpcFailure('storage.upload', undefined);
    return { type: 'failure' };
  }

  /**
   * Remove branding files no longer referenced, best effort, in one call.
   *
   * Only the paths of files directly under this project's branding prefix are removed; any other path is ignored. A failure is logged by its step alone and never thrown: the save it follows has already landed.
   * @param paths - The object paths to remove.
   */
  async removeBrandingObjects(paths: ReadonlyArray<string>): Promise<void> {
    const removable = paths.filter((path) => this.#isBrandingPath(path));
    if (removable.length === 0) return;
    try {
      const { error } = await this.supabase.storage.from('public-assets').remove(removable);
      if (error) log.warn(ORPHAN_BRANDING_MESSAGE, { step: 'remove-branding' });
    } catch {
      log.warn(ORPHAN_BRANDING_MESSAGE, { step: 'remove-branding' });
    }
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
    return { type: 'ok', entity };
  }

  /** Remove an uploaded file no row names, best effort: a failure is logged by kind only. */
  async #removeUploadedImage(path: string): Promise<void> {
    try {
      const { error } = await this.supabase.storage.from('public-assets').remove([path]);
      if (error) log.warn(ORPHAN_IMAGE_MESSAGE, { step: 'remove' });
    } catch {
      log.warn(ORPHAN_IMAGE_MESSAGE, { step: 'remove' });
    }
  }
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

/** Log a failed admin write by the call and the SQLSTATE alone, never a value it carried. */
function reportRpcFailure(call: string, code: string | undefined): void {
  log.warn(ADMIN_RPC_FAILURE_MESSAGE, { call, code });
}

/**
 * The saved outcome of a branding write's returned row, or a failure, logged by the call, when the row carries no version.
 * @param call - The write, for the failure record.
 * @param row - The row the write returned.
 * @returns The outcome.
 */
function savedBranding(call: string, row: { updated_at: unknown } | null): BrandingSaveOutcome {
  if (typeof row?.updated_at === 'string') return { type: 'saved', version: row.updated_at };
  reportRpcFailure(call, 'reply');
  return { type: 'failure' };
}

/** The refusal an admin write RPC's SQLSTATE means, failure for any code that is not one. */
function rpcRefusalOf(code: string | undefined): AdminRpcRefusal {
  if (code === ADMIN_RPC_CODES.forbidden) return { type: 'forbidden' };
  if (code === ADMIN_RPC_CODES.invalid) return { type: 'invalid' };
  return { type: 'failure' };
}

/** A candidate row as the admin page edits it. */
function candidateEntity(row: AdminCandidateRow): AdminContestantEntity {
  return {
    entityType: 'candidate',
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    shortName: row.short_name,
    image: row.image,
    imageUrl: parseStoredImage(row.image, constants.PUBLIC_SUPABASE_URL)?.url ?? null,
    confirmed: row.confirmed,
    externalId: row.external_id,
    version: row.updated_at
  };
}

/** An organization row as the admin page edits it. */
function organizationEntity(row: AdminOrganizationRow): AdminContestantEntity {
  return {
    entityType: 'organization',
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    image: row.image,
    imageUrl: parseStoredImage(row.image, constants.PUBLIC_SUPABASE_URL)?.url ?? null,
    confirmed: row.confirmed,
    externalId: row.external_id,
    version: row.updated_at
  };
}
