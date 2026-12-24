import {
  FeatureListSchema,
  PendingTasksAcrossPageSchema,
  ProjectInvitationReplySchema,
  ProjectPeoplePageSchema,
  SupportResolveReplySchema,
  SupportTicketsAcrossPageSchema,
  SupportTicketsPageSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { isPlaceholderAddress } from '#lib/contestant/utils/identityProviderAccount.ts';
import { isPoolLocale } from '#lib/i18n/index.ts';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { REFUSAL_CODES } from '../utils/refusalCodes';
import type {
  PendingTaskKind,
  PendingTasksAcrossPage,
  ProjectPeoplePage,
  SupportResolveResult,
  SupportTicketCategory,
  SupportTicketsAcrossPage,
  SupportTicketsPage,
  SupportTicketStatus
} from '@openvaa/app-shared';
import type { Enums } from '@openvaa/supabase-types';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { AdminRpcRefusal } from './adminRpcOutcome';

/** The CHECK of `projects` that refuses a locale list: empty, with a repeat or a malformed code, or without the default locale. */
const LOCALES_CHECK = 'projects_locales_check';

/** The rows of one page of the pending-tasks queue, as `admin_pending_tasks` clamps it. */
export const PENDING_TASKS_PAGE_SIZE = 50;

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
 * The outcome of creating a project: `success` with the new project's id, or a refusal.
 *
 * `forbidden`: the caller does not hold `account.manage_projects` on the account. `not-found`: the account does not exist, told only to a caller whose authority reaches every account. `invalid`: an argument the function does not take, or a row a CHECK constraint other than the locales check refuses. `invalid-label`, `reserved-label`, `no-tenant-zone` and `host-taken` refuse the subdomain: no DNS label, one the deployment reserves, a deployment without a tenant zone, a host another project holds. `invalid-locales`: the default or a listed locale is outside this deployment's pool, `supportedLocales`, or the list is empty, repeats a code or leaves out the default; a locale outside the pool is refused before any request.
 */
export type CreateProjectOutcome =
  | { type: 'success'; projectId: string }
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
export type SetProjectStatusOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The grants and the unclaimed invitations of one page of a project's people, as `admin_project_people` takes its limit. */
export const PROJECT_PEOPLE_PAGE_SIZE = 50;

/** What one page of a project's people is asked with. An absent scope lists both. */
export interface ProjectPeopleQuery {
  scope?: 'project' | 'entity';
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of a project's people. `forbidden`: the caller does not hold `project.manage_editors` on the project. */
export type ProjectPeopleOutcome = { type: 'success'; people: ProjectPeoplePage } | AdminRpcRefusal;

/**
 * The outcome of revoking a grant. `not-found`: the grant is not one of the project's, or is already gone, told only to a caller who may revoke some grant of the project, a project editor included. `own-authority`: the grant is what authorises the caller to revoke it, and it is kept.
 */
export type RevokeGrantOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRpcRefusal;

/** What one page of the combined pending-tasks queue is asked with. An absent filter does not narrow the queue; absent `projectIds` reads every project the caller reaches. */
export interface PendingTasksAcrossQuery {
  projectIds?: Array<string>;
  kind?: PendingTaskKind;
  /** The search text. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the combined pending-tasks queue. `invalid`: a kind the queue does not have. */
export type PendingTasksAcrossOutcome =
  { type: 'success'; page: PendingTasksAcrossPage } | { type: 'invalid' } | { type: 'failure' };

/**
 * The outcome of inviting a project editor or admin. `duplicate`: the address already holds an unclaimed project invitation of the project, whatever its role, expired or not; an expired one is listed by `listProjectPeople` with `expired` set, and `deleteInvitation` removes it. `forbidden`: the caller may not promise that role. `invalid`: an address no invitation can go to, or an argument the function does not take.
 */
export type InviteProjectMemberOutcome =
  { type: 'success'; invitationId: string } | { type: 'duplicate' } | AdminRpcRefusal;

/** The outcome of deleting an unclaimed invitation. */
export type DeleteInvitationOutcome = { type: 'success' } | { type: 'not-deleted' } | { type: 'failure' };

/**
 * The outcome of writing a project's enabled features. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. `invalid`: a malformed or repeated keyword, or an argument the function does not take.
 */
export type SetProjectFeaturesOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/**
 * The outcome of {@link SupabaseProjectAdminWriter.setProjectLocales}. `forbidden`: the caller does not hold `project.edit_project_settings` on the project. `not-found`: no such project, told only to a caller whose authority reaches every project. `invalid`: a locale outside `supportedLocales`, an empty list, a repeat, a default outside the list, or a value the database refuses.
 */
export type SetProjectLocalesOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of reading the project's enabled features. `forbidden`: the caller does not hold `project.read_entities` on the project. */
export type EnabledFeaturesOutcome =
  { type: 'success'; features: Array<string> } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of recording the caller's contact opt-in. `forbidden`: the caller holds no direct admin grant on the project. */
export type ContactOptInOutcome = { type: 'success' } | AdminRpcRefusal;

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
 * Supabase implementation of the operations that administer projects, the part of the admin writer `SupabaseAdminWriter` extends.
 *
 * It provides the access point for:
 * - Project administration: projects, people, grants, the combined queue, enabled features, locales, the primary host and the contact opt-in
 * - The support queue: the tickets of one project or of many, their resolution and their deletion
 */
export class SupabaseProjectAdminWriter extends supabaseAdapterMixin(UniversalAdapter) {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  /**
   * The verified primary host of this adapter's project, which its Contestant App is served on when the deployment serves several hosts.
   * @returns `success` with the bare host name, or with `null` when the project has no such host or no Admin App grant of the caller reaches it; or a failure, logged with its code.
   */
  async getPrimaryHost(): Promise<{ type: 'success'; host: string | null } | { type: 'failure' }> {
    const { data, error } = await this.supabase.rpc('admin_project_host', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('admin_project_host', error.code);
      return { type: 'failure' };
    }
    return { type: 'success', host: data ?? null };
  }

  /**
   * Create a project in an account. The project is created closed to voters. Acts on the account named, never on this adapter's project.
   *
   * The locales are checked against this deployment's pool, `supportedLocales`, before any request: the database checks only the shape of a code.
   * @param options - The account, the name, the locales and the subdomain.
   * @returns `success` with the new project's id, `forbidden`, `not-found`, `invalid`, `invalid-label`, `reserved-label`, `no-tenant-zone`, `host-taken`, `invalid-locales` or a failure.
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
          return rpcRefusalOf(error, ['forbidden', 'invalid']);
      }
    }
    if (typeof data !== 'string') {
      reportRpcFailure('create_project', 'reply');
      return { type: 'failure' };
    }
    return { type: 'success', projectId: data };
  }

  /**
   * Change the lifecycle status of the project named, which need not be this adapter's.
   * @param projectId - The project.
   * @param status - The new status.
   * @returns `success`, `forbidden`, `not-found`, `invalid` or a failure.
   */
  async setProjectStatus(projectId: string, status: ProjectStatus): Promise<SetProjectStatusOutcome> {
    const { error } = await this.supabase.rpc('set_project_status', { p_project_id: projectId, p_status: status });
    if (!error) return { type: 'success' };
    reportRpcFailure('set_project_status', error.code);
    return rpcRefusalOf(error, ['notFound', 'forbidden', 'invalid']);
  }

  /**
   * One page of this adapter's project's own grants and of its unclaimed invitations, an expired one flagged `expired`. Grants that reach the project from its account or from above are not listed.
   * @param query - The scope and the page.
   * @returns `success` with the page, `forbidden`, `invalid` or a failure.
   */
  async listProjectPeople({ scope, page }: ProjectPeopleQuery): Promise<ProjectPeopleOutcome> {
    const { data, error } = await this.supabase.rpc('admin_project_people', {
      p_project_id: this.projectId,
      ...(scope === undefined ? {} : { p_scope: scope }),
      p_offset: pageOffset(page, PROJECT_PEOPLE_PAGE_SIZE),
      p_limit: PROJECT_PEOPLE_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_project_people', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const parsed = ProjectPeoplePageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_project_people', parsed.error);
    return { type: 'success', people: parsed.data };
  }

  /**
   * Revoke one grant of this adapter's project. Which grants the caller may revoke is the database's to decide.
   * @param grantId - The grant.
   * @returns `success`, `forbidden`, `not-found`, `invalid`, `own-authority` or a failure.
   */
  async revokeGrant(grantId: string): Promise<RevokeGrantOutcome> {
    const { error } = await this.supabase.rpc('admin_revoke_grant', {
      p_project_id: this.projectId,
      p_grant_id: grantId
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('admin_revoke_grant', error.code);
    return rpcRefusalOf(error, ['notFound', 'ownAuthority', 'forbidden', 'invalid']);
  }

  /**
   * One page of the pending tasks of many projects, oldest first: the projects named, or every project the caller reaches. A project where the caller may not edit entities contributes nothing. Never asks about this adapter's project unless it is named.
   * @param query - The projects, the filters and the page.
   * @returns `success` with the page, `invalid` or a failure.
   */
  async listPendingTasksAcross({
    projectIds,
    kind,
    q,
    page
  }: PendingTasksAcrossQuery): Promise<PendingTasksAcrossOutcome> {
    const { data, error } = await this.supabase.rpc('admin_pending_tasks_across', {
      p_project_ids: projectIds ?? null,
      p_kind: kind ?? null,
      p_search: q ?? null,
      p_offset: pageOffset(page, PENDING_TASKS_PAGE_SIZE),
      p_limit: PENDING_TASKS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_pending_tasks_across', error.code);
      return rpcRefusalOf(error, ['invalid']);
    }
    const parsed = PendingTasksAcrossPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_pending_tasks_across', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * Invite an address to edit this adapter's project, or to administer it. Nothing is mailed: the invitee signs in with the address and claims the grant.
   *
   * A project admin may invite an editor; an account or global admin an admin too. The insert policy of `invitations` decides, and this method does not re-derive it. The address is lower-cased, trimmed and checked first, because `create_invitations` does not check it, and the invitation is always bound to it: one without an address would get a code nothing in the Admin App can redeem.
   * @param role - The role promised.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns `success` with the invitation, `duplicate`, `forbidden`, `invalid` (an address refused before any call included) or a failure.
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
      return rpcRefusalOf(error, ['duplicate', 'forbidden', 'invalid']);
    }
    const reply = ProjectInvitationReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('create_invitations', reply.error);
    return { type: 'success', invitationId: reply.data[0].id };
  }

  /**
   * Delete one unclaimed invitation of this adapter's project, expired or not.
   *
   * `not-deleted` covers an invitation that does not exist, is claimed, is another project's or is not the caller's to delete: row-level security does not tell them apart.
   * @param invitationId - The invitation.
   * @returns `success` for one deleted invitation, `not-deleted` for none, or a failure.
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
    return data.length === 1 ? { type: 'success' } : { type: 'not-deleted' };
  }

  /**
   * Write the enabled features of the project named, which need not be this adapter's, through `set_project_features`. Only an account admin of the project's account and a global admin may; a project admin may not.
   * @param projectId - The project.
   * @param features - The keywords, or null to reset the project to the deployment's default list.
   * @returns `success`; `forbidden` for a caller without `account.manage_projects` on the project's account; `not-found` for a missing project, told only to a global admin; `invalid` for a malformed or repeated keyword; or a failure.
   */
  async setProjectFeatures(
    projectId: string,
    features: ReadonlyArray<string> | null
  ): Promise<SetProjectFeaturesOutcome> {
    const { error } = await this.supabase.rpc('set_project_features', {
      p_project_id: projectId,
      p_features: features === null ? null : [...features]
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('set_project_features', error.code);
    return rpcRefusalOf(error, ['notFound', 'checkViolation', 'forbidden', 'invalid']);
  }

  /**
   * Write the offered locales and the default of the project named, which need not be this adapter's, through `set_project_locales`. A holder of `project.edit_project_settings` on the project may: its admins, its account's admins, a global admin.
   *
   * The values are checked against this deployment's pool, `supportedLocales`, before any request: the database checks only the shape of a code. A localized value stored in a locale the new list leaves out is kept, hidden, and is offered again when the locale is added back.
   * @param projectId - The project.
   * @param locales - The offered locales, in order, or null to offer every supported locale.
   * @param defaultLocale - The default locale, one of `locales` when a list is given.
   * @returns `success`; `forbidden` for a caller without `project.edit_project_settings` on the project; `not-found` for a missing project, told only to a global admin; `invalid` for a value outside the pool, an empty list, a repeat, a default outside the list or a value the database refuses; or a failure.
   */
  async setProjectLocales(
    projectId: string,
    locales: ReadonlyArray<string> | null,
    defaultLocale: string
  ): Promise<SetProjectLocalesOutcome> {
    if (!isValidLocaleSubset(locales, defaultLocale)) return { type: 'invalid' };
    const { error } = await this.supabase.rpc('set_project_locales', {
      p_project_id: projectId,
      p_locales: locales === null ? null : [...locales],
      p_default_locale: defaultLocale
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('set_project_locales', error.code);
    return rpcRefusalOf(error, ['notFound', 'checkViolation', 'forbidden', 'invalid']);
  }

  /**
   * The enabled features of this adapter's project, through `project_features`: the project's own list, or the deployment's default when it has none. Any holder of `project.read_entities` on the project may read it.
   * @returns `success` with the keywords; `forbidden` for a caller who does not hold it; or a failure for any other error or an answer out of shape.
   */
  async getEnabledFeatures(): Promise<EnabledFeaturesOutcome> {
    const { data, error } = await this.supabase.rpc('project_features', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('project_features', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    const parsed = FeatureListSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('project_features', parsed.error);
    return { type: 'success', features: parsed.data };
  }

  /**
   * Record whether the caller receives this adapter's project's support-ticket notifications, through `set_admin_contact_opt_in`. Only a holder of a direct admin grant on the project may opt in. The opt-in never publishes the caller's address: it is not the project's public contact and is never sent to a client.
   * @param optIn - True to receive the notifications, false to stop.
   * @returns `success`; `forbidden` for a caller without a direct admin grant on the project, a missing project included; `invalid` for an argument the function does not take; or a failure.
   */
  async setAdminContactOptIn(optIn: boolean): Promise<ContactOptInOutcome> {
    const { error } = await this.supabase.rpc('set_admin_contact_opt_in', {
      p_project_id: this.projectId,
      p_opt_in: optIn
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('set_admin_contact_opt_in', error.code);
    return rpcRefusalOf(error, ['forbidden', 'invalid']);
  }

  /**
   * One page of the project's support tickets, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or `forbidden`, `invalid` or a failure.
   */
  async listSupportTickets({ status, category, q, page }: SupportTicketsQuery): Promise<SupportTicketsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_support_tickets', {
      p_project_id: this.projectId,
      p_status: status === 'all' ? null : (status ?? null),
      p_category: category ?? null,
      p_search: q ?? null,
      p_offset: pageOffset(page, SUPPORT_TICKETS_PAGE_SIZE),
      p_limit: SUPPORT_TICKETS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_support_tickets', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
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
      p_project_ids: projectIds ?? null,
      p_status: status === 'all' ? null : (status ?? null),
      p_category: category ?? null,
      p_search: q ?? null,
      p_offset: pageOffset(page, SUPPORT_TICKETS_PAGE_SIZE),
      p_limit: SUPPORT_TICKETS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_support_tickets_across', error.code);
      return rpcRefusalOf(error, ['invalid']);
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
      p_note: note ?? null
    });
    if (error) {
      reportRpcFailure('admin_resolve_support_tickets', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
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
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const parsed = z.number().int().nonnegative().safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_delete_support_tickets', parsed.error);
    return { type: 'success', deleted: parsed.data };
  }
}

/**
 * The offset of a page of a list.
 * @param page - The page, from 1; anything below is the first.
 * @param pageSize - The rows of one page.
 * @returns The offset.
 */
export function pageOffset(page: number, pageSize: number): number {
  return (Math.max(1, Math.trunc(page)) - 1) * pageSize;
}

/** An address an invitation can go to: one `@`, no whitespace and a dot after the `@`, as `admin_create_invitation` in `507-admin-contestant-rpcs.sql` requires, and not a bank-authenticated account's placeholder, as {@link isPlaceholderAddress} tells it. */
function isInvitableAddress(address: string): boolean {
  return !isPlaceholderAddress(address) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);
}

/**
 * Whether a PostgREST error names one constraint, in its message or its details, where PostgreSQL puts the name of a violated constraint.
 * @param error - The error.
 * @param constraint - The constraint's name.
 */
function namesConstraint(error: { message?: string; details?: string | null }, constraint: string): boolean {
  return [error.message, error.details].some((text) => typeof text === 'string' && text.includes(`"${constraint}"`));
}

/** A locale subset `createProject` and `setProjectLocales` may send to `create_project` or `set_project_locales`: a default of the pool and, when a list is given, a non-empty list of pool locales without a repeat that holds the default. */
function isValidLocaleSubset(locales: ReadonlyArray<string> | null, defaultLocale: string): boolean {
  if (!isPoolLocale(defaultLocale)) return false;
  if (locales === null) return true;
  return (
    locales.length > 0 &&
    new Set(locales).size === locales.length &&
    locales.every(isPoolLocale) &&
    locales.includes(defaultLocale)
  );
}
