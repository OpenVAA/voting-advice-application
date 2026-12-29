import {
  MailingListSchema,
  MailingPreviewSchema,
  MailingSchema,
  MailingStartSchema,
  MailingTestSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { MAILINGS_PAGE_SIZE } from '#lib/api/base/adminWriter/pageSizes.ts';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { contestantAdminResult, invokeContestantAdmin } from './contestantAdminFunction';
import { contestantFilterFields, contestantFiltersOf } from './contestantFilters';
import { SupabaseSettingsAdminWriter } from './supabaseSettingsAdminWriter';
import type { ContestantAdminResults, MailingList, MailingTemplates, ServedEntityType } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type {
  MailingAdminWriter,
  MailingDetails,
  MailingGroup,
  MailingWriteOutcome
} from '#lib/api/base/adminWriter/mailings.type.ts';
import type { ContestantAdminOutcome } from '#lib/api/base/adminWriter/outcomes.type.ts';

const TextSchema = z.string();

/**
 * Supabase implementation of writing, previewing, sending, listing and controlling the mass mails of this adapter's project, on the admin's own session. The preview, the test mail and the start are operations of the `contestant-admin` Edge Function; the rest are database functions.
 */
export class SupabaseMailingAdminWriter extends SupabaseSettingsAdminWriter implements MailingAdminWriter {
  async createMailing(type: ServedEntityType, group: MailingGroup): Promise<MailingWriteOutcome<{ id: string }>> {
    const { data, error } = await this.supabase.rpc('admin_create_mailing', {
      p_project_id: this.projectId,
      p_entity_type: type,
      ...('ids' in group
        ? { p_ids: [...group.ids], p_query: null, p_filters: null }
        : { p_ids: null, p_query: group.q ?? null, p_filters: contestantFilterFields(group.filters) as Json })
    });
    if (error) return writeRefusal('admin_create_mailing', error);
    const id = TextSchema.safeParse(data);
    return id.success ? { type: 'success', id: id.data } : reportAnswerFailure('admin_create_mailing', id.error);
  }

  async listMailings(page: number): Promise<{ type: 'success'; list: MailingList } | { type: 'failure' }> {
    const { data, error } = await this.supabase.rpc('admin_list_mailings', {
      p_project_id: this.projectId,
      p_limit: MAILINGS_PAGE_SIZE,
      p_offset: (page - 1) * MAILINGS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_list_mailings', error.code);
      return { type: 'failure' };
    }
    const list = MailingListSchema.safeParse(data);
    return list.success ? { type: 'success', list: list.data } : reportAnswerFailure('admin_list_mailings', list.error);
  }

  async getMailing(
    id: string
  ): Promise<{ type: 'success'; mailing: MailingDetails } | { type: 'not-found' } | { type: 'failure' }> {
    const { data, error } = await this.supabase.rpc('admin_get_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id
    });
    if (error) {
      reportRpcFailure('admin_get_mailing', error.code);
      return { type: 'failure' };
    }
    if (data === null) return { type: 'not-found' };
    const mailing = MailingSchema.safeParse(data);
    if (!mailing.success) return reportAnswerFailure('admin_get_mailing', mailing.error);
    const { group } = mailing.data;
    return {
      type: 'success',
      mailing: {
        ...mailing.data,
        group:
          'ids' in group
            ? { count: group.ids }
            : { q: group.query ?? undefined, filters: contestantFiltersOf(group.filters) }
      }
    };
  }

  async saveMailing(id: string, templates: MailingTemplates, expected: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_save_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id,
      p_templates: templates,
      p_expected_version: expected
    });
    return error ? writeRefusal('admin_save_mailing', error) : { type: 'success' };
  }

  async deleteMailing(id: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_delete_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id
    });
    return error ? writeRefusal('admin_delete_mailing', error) : { type: 'success' };
  }

  async previewMailing(
    id: string,
    recipient: number
  ): Promise<ContestantAdminOutcome<{ preview: ContestantAdminResults['mailing-preview'] }>> {
    const outcome = await invokeContestantAdmin(this, 'mailing-preview', MailingPreviewSchema, {
      mailing_id: id,
      recipient
    });
    return outcome.type === 'success' ? { type: 'success', preview: outcome.result } : outcome;
  }

  async testMailing(
    id: string,
    recipient: number
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['mailing-test']>> {
    return contestantAdminResult(this, 'mailing-test', MailingTestSchema, { mailing_id: id, recipient });
  }

  async startMailing(
    id: string,
    preview: { digest: string; updated_at: string; recipients: number }
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['mailing-start']>> {
    return contestantAdminResult(this, 'mailing-start', MailingStartSchema, {
      mailing_id: id,
      digest: preview.digest,
      updated_at: preview.updated_at,
      recipients: preview.recipients
    });
  }

  async stopMailing(id: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_stop_mailing', { p_project_id: this.projectId, p_mailing_id: id });
    return error ? writeRefusal('admin_stop_mailing', error) : { type: 'success' };
  }

  async continueMailing(id: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_continue_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id
    });
    return error ? writeRefusal('admin_continue_mailing', error) : { type: 'success' };
  }
}

/** What a refused write means. */
function writeRefusal(call: string, error: { code?: string }): Exclude<MailingWriteOutcome, { type: 'success' }> {
  const refusal = rpcRefusalOf(error, ['rowChanged', 'notFound', 'invalid', 'forbidden']);
  if (refusal.type !== 'changed' && refusal.type !== 'not-found') reportRpcFailure(call, error.code);
  return refusal;
}
