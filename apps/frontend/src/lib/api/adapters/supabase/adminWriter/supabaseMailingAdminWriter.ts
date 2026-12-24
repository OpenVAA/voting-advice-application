import { MailingListSchema, MailingSchema } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { contestantFilterFields } from './contestantFilters';
import { SupabaseSettingsAdminWriter } from './supabaseSettingsAdminWriter';
import type { Mailing, MailingList, MailingTemplates, ServedEntityType } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { AdminRpcRefusal } from './adminRpcOutcome';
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
 * Supabase implementation of writing, listing and controlling the mass mails of this adapter's project, on the admin's own session. Nothing is mailed from here: the previews and the start are operations of the `contestant-admin` Edge Function.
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
      // The generated types take none of the arguments as null.
    } as never);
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
      p_expected_updated_at: expected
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
