import {
  MailingListSchema,
  MailingPreviewSchema,
  MailingSchema,
  MailingStartSchema,
  MailingTestSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { contestantAdminResult, invokeContestantAdmin } from './contestantAdminFunction';
import { contestantFilterFields } from './contestantFilters';
import { SupabaseSettingsAdminWriter } from './supabaseSettingsAdminWriter';
import type {
  ContestantAdminResults,
  Mailing,
  MailingList,
  MailingTemplates,
  ServedEntityType
} from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { AdminRpcRefusal } from './adminRpcOutcome';
import type { ContestantAdminOutcome } from './contestantAdminFunction';
import type { ContestantListFilters } from './contestantFilters';

/** Whom a new mailing goes to: named contestants, or everyone a search of the contestant list finds, counted anew until the mailing is started. */
export type MailingGroup = { ids: ReadonlyArray<string> } | { q?: string; filters: ContestantListFilters };

/** The outcome of a write to a mailing. `changed`: its state or its texts are no longer those that the write was made against. */
export type MailingWriteOutcome<TOk extends object = object> =
  ({ type: 'success' } & TOk) | { type: 'changed' } | { type: 'not-found' } | AdminRpcRefusal;

/** How many mailings one page of the list shows. */
export const MAILINGS_PAGE_SIZE = 50;

const TextSchema = z.string();

/**
 * Supabase implementation of writing, previewing, sending, listing and controlling the mass mails of this adapter's project, on the admin's own session. The preview, the test mail and the start are operations of the `contestant-admin` Edge Function; the rest are database functions.
 */
export class SupabaseMailingAdminWriter extends SupabaseSettingsAdminWriter {
  /**
   * Create a draft without texts.
   * @param type - The contestants' type.
   * @param group - Whom it goes to.
   * @returns The draft's id, or a refusal.
   */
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

  /**
   * One page of the mailings, the newest first.
   * @param page - The page, from 1.
   */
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

  /**
   * One mailing, with its texts, its group and the recipients who were not sent it.
   * @param id - The mailing.
   */
  async getMailing(
    id: string
  ): Promise<{ type: 'success'; mailing: Mailing } | { type: 'not-found' } | { type: 'failure' }> {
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
    return mailing.success
      ? { type: 'success', mailing: mailing.data }
      : reportAnswerFailure('admin_get_mailing', mailing.error);
  }

  /**
   * Store a draft's texts.
   * @param id - The mailing.
   * @param templates - The subject and the body by locale.
   * @param expected - The version the texts were written over.
   */
  async saveMailing(id: string, templates: MailingTemplates, expected: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_save_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id,
      p_templates: templates,
      p_expected_version: expected
    });
    return error ? writeRefusal('admin_save_mailing', error) : { type: 'success' };
  }

  /**
   * Delete a draft.
   * @param id - The mailing.
   */
  async deleteMailing(id: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_delete_mailing', {
      p_project_id: this.projectId,
      p_mailing_id: id
    });
    return error ? writeRefusal('admin_delete_mailing', error) : { type: 'success' };
  }

  /**
   * Whom a saved draft would go to now, what keeps it from being sent, and one recipient's copy.
   * @param id - The mailing.
   * @param recipient - The recipient whose copy is shown, by its place among the preview's `people`.
   */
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

  /**
   * Mail one recipient's copy of a saved draft to the caller's own address.
   * @param id - The mailing.
   * @param recipient - The recipient, by its place among the preview's `people`.
   */
  async testMailing(
    id: string,
    recipient: number
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['mailing-test']>> {
    return contestantAdminResult(this, 'mailing-test', MailingTestSchema, { mailing_id: id, recipient });
  }

  /**
   * Send a draft to the recipients of its preview. The function sends nothing when the texts, the recipients or how many of them get a complete mail have changed since.
   * @param id - The mailing.
   * @param preview - The `digest`, the `updated_at` and the count of `recipients` of the preview that was confirmed.
   */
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

  /**
   * Send no more of a mailing under way.
   * @param id - The mailing.
   */
  async stopMailing(id: string): Promise<MailingWriteOutcome> {
    const { error } = await this.supabase.rpc('admin_stop_mailing', { p_project_id: this.projectId, p_mailing_id: id });
    return error ? writeRefusal('admin_stop_mailing', error) : { type: 'success' };
  }

  /**
   * Ask for the next run of a mailing under way that stands still.
   * @param id - The mailing.
   */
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
