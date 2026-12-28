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
import {
  PENDING_TASKS_PAGE_SIZE,
  PROJECT_PEOPLE_PAGE_SIZE,
  SUPPORT_TICKETS_PAGE_SIZE
} from '#lib/api/base/adminWriter/pageSizes.ts';
import {
  checkedAnswer,
  emptyReplyOutcome,
  reportAnswerFailure,
  reportRpcFailure,
  rpcRefusalOf
} from './adminRpcOutcome';
import { isInvitableAddress, isValidLocaleSubset, pageOffset } from './adminWriteChecks';
import { SupabaseAccountAdminWriter } from './supabaseAccountAdminWriter';
import { applyProgramPreview } from '../utils/programPreviews';
import type { ProjectStatus, SupportTicketStatus } from '@openvaa/app-shared';
import type { ApplyPreviewOutcome } from '#lib/api/base/adminWriter/previews.type.ts';
import type {
  AllowedFeaturesOutcome,
  DeleteInvitationOutcome,
  DeleteTicketsOutcome,
  EnabledFeaturesOutcome,
  InviteProjectMemberOutcome,
  PendingTasksAcrossOutcome,
  PendingTasksAcrossQuery,
  ProjectPeopleOutcome,
  ProjectPeopleQuery,
  ResolveTicketsOutcome,
  RevokeGrantOutcome,
  SetProjectFeaturesOutcome,
  SetProjectLocalesOutcome,
  SetProjectStatusOutcome,
  SetSupportNoticesOutcome,
  SupportTicketsAcrossOutcome,
  SupportTicketsAcrossQuery,
  SupportTicketsOutcome,
  SupportTicketsQuery
} from '#lib/api/base/adminWriter/project.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

/**
 * Supabase implementation of the operations that administer projects, the part of the admin writer `SupabaseAdminWriter` extends.
 *
 * It provides the access point for:
 * - Project administration: a project's status, people, grants, the combined queue, enabled features, locales, the primary host and the contact opt-in
 * - The support queue: the tickets of one project or of many, their resolution and their deletion
 */
export class SupabaseProjectAdminWriter extends SupabaseAccountAdminWriter {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  async applyPreview(previewId: string): Promise<ApplyPreviewOutcome> {
    return applyProgramPreview(this.supabase, this.projectId, previewId);
  }

  async getPrimaryHost(): Promise<{ type: 'success'; host: string | null } | { type: 'failure' }> {
    const { data, error } = await this.supabase.rpc('admin_project_host', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('admin_project_host', error.code);
      return { type: 'failure' };
    }
    return { type: 'success', host: data ?? null };
  }

  async setProjectStatus(projectId: string, status: ProjectStatus): Promise<SetProjectStatusOutcome> {
    const { error } = await this.supabase.rpc('set_project_status', { p_project_id: projectId, p_status: status });
    return emptyReplyOutcome('set_project_status', error, [
      'notFound',
      'projectLimit',
      'archivedLimit',
      'forbidden',
      'invalid'
    ]);
  }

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

  async revokeGrant(grantId: string): Promise<RevokeGrantOutcome> {
    const { error } = await this.supabase.rpc('admin_revoke_grant', {
      p_project_id: this.projectId,
      p_grant_id: grantId
    });
    return emptyReplyOutcome('admin_revoke_grant', error, ['notFound', 'ownAuthority', 'forbidden', 'invalid']);
  }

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

  /** The insert policy of `invitations` decides who may invite whom. The address is lower-cased, trimmed and checked first, because `create_invitations` does not check it, and the invitation is always bound to it: one without an address would get a code nothing in the Admin App can redeem. */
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

  /** Row-level security does not tell apart why no row was deleted. */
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

  async setProjectFeatures(
    projectId: string,
    features: ReadonlyArray<string> | null
  ): Promise<SetProjectFeaturesOutcome> {
    const { error } = await this.supabase.rpc('set_project_features', {
      p_project_id: projectId,
      p_features: features === null ? null : [...features]
    });
    return emptyReplyOutcome('set_project_features', error, [
      'notFound',
      'featureNotAllowed',
      'checkViolation',
      'forbidden',
      'invalid'
    ]);
  }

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
    return emptyReplyOutcome('set_project_locales', error, [
      'notFound',
      'checkViolation',
      'localeNotSupported',
      'forbidden',
      'invalid'
    ]);
  }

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

  async getAllowedFeatures(): Promise<AllowedFeaturesOutcome> {
    const reply = await this.supabase.rpc('project_allowed_features', { p_project_id: this.projectId });
    const read = checkedAnswer('project_allowed_features', reply, FeatureListSchema.nullable());
    return read.type === 'success' ? { type: 'success', features: read.value } : read;
  }

  async setSupportNotices(optIn: boolean): Promise<SetSupportNoticesOutcome> {
    const { error } = await this.supabase.rpc('set_admin_contact_opt_in', {
      p_project_id: this.projectId,
      p_opt_in: optIn
    });
    return emptyReplyOutcome('set_admin_contact_opt_in', error, ['forbidden', 'invalid']);
  }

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

  async resolveTickets(
    items: Array<{ id: string; version: string }>,
    status: SupportTicketStatus,
    note?: string
  ): Promise<ResolveTicketsOutcome> {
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

  async deleteTickets(ids: Array<string>): Promise<DeleteTicketsOutcome> {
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
