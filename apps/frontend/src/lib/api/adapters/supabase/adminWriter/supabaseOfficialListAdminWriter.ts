import { OfficialListDataSchema, OfficialListMatchSchema, OfficialListWriteSchema } from '@openvaa/app-shared';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseMailingAdminWriter } from './supabaseMailingAdminWriter';
import type {
  OfficialListChange,
  OfficialListData,
  OfficialListMatch,
  PersonalIdentifierKind
} from '@openvaa/app-shared';
import type { AdminRpcRefusal } from './adminRpcOutcome';

/** Why one change kept its batch from being written. */
export type OfficialListRefusal =
  | 'changed'
  | 'not-found'
  | 'parent-required'
  | 'shape'
  | 'parent-unconfirmed'
  | 'listed'
  | 'duplicate'
  | 'invalid'
  | 'forbidden'
  | 'failure';

/** The outcome of a batch of changes. `refused`: nothing was written, for the change at `index`. */
export type ApplyOfficialListOutcome =
  | { type: 'success'; written: number; created: Array<string> }
  | { type: 'refused'; index: number; reason: OfficialListRefusal }
  | AdminRpcRefusal;

/**
 * Supabase implementation of comparing an official nomination list with this adapter's project and writing what an administrator chose from it, on the admin's own session. The list's personal identifiers go to the database as arguments alone and none is answered or logged.
 */
export class SupabaseOfficialListAdminWriter extends SupabaseMailingAdminWriter {
  /**
   * What an official list of an election's candidates is compared with.
   * @param electionId - The election; the project's first when left out.
   */
  async getOfficialListData(
    electionId?: string
  ): Promise<{ type: 'success'; data: OfficialListData } | { type: 'not-found' } | { type: 'failure' }> {
    const { data, error } = await this.supabase.rpc('admin_official_list_data', {
      p_project_id: this.projectId,
      ...(electionId && { p_election_id: electionId })
    });
    if (error) {
      reportRpcFailure('admin_official_list_data', error.code);
      return { type: 'failure' };
    }
    if (data === null) return { type: 'not-found' };
    const read = OfficialListDataSchema.safeParse(data);
    return read.success
      ? { type: 'success', data: read.data }
      : reportAnswerFailure('admin_official_list_data', read.error);
  }

  /**
   * The candidates a list's personal identifiers name.
   * @param kind - What the identifiers are.
   * @param values - The identifiers, a birth date as `YYYY-MM-DD` or as an age in full years on election day.
   * @param electionId - The election whose date an age is counted on.
   */
  async matchIdentifiers(
    kind: PersonalIdentifierKind,
    values: ReadonlyArray<string>,
    electionId?: string
  ): Promise<({ type: 'success' } & OfficialListMatch) | AdminRpcRefusal> {
    const { data, error } = await this.supabase.rpc('admin_match_identifiers', {
      p_project_id: this.projectId,
      p_kind: kind,
      p_values: [...values],
      ...(electionId && { p_election_id: electionId })
    });
    if (error) {
      reportRpcFailure('admin_match_identifiers', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const read = OfficialListMatchSchema.safeParse(data);
    return read.success
      ? { type: 'success', ...read.data }
      : reportAnswerFailure('admin_match_identifiers', read.error);
  }

  /**
   * Write a batch of changes, all or none.
   * @param changes - At most `OFFICIAL_LIST_MAX_CHANGES`.
   */
  async applyOfficialList(changes: ReadonlyArray<OfficialListChange>): Promise<ApplyOfficialListOutcome> {
    const { data, error } = await this.supabase.rpc('admin_apply_official_list', {
      p_project_id: this.projectId,
      p_changes: [...changes]
    });
    if (error) {
      reportRpcFailure('admin_apply_official_list', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const read = OfficialListWriteSchema.safeParse(data);
    if (!read.success) return reportAnswerFailure('admin_apply_official_list', read.error);
    if (!('refused' in read.data)) return { type: 'success', ...read.data };
    const { index, code } = read.data.refused;
    const { type: reason } = rpcRefusalOf({ code }, [
      'rowChanged',
      'notFound',
      'parentRequired',
      'shapeRefused',
      'parentUnconfirmed',
      'listedUnder',
      'duplicate',
      'invalid',
      'checkViolation',
      'forbidden'
    ]);
    if (reason === 'failure') reportRpcFailure('admin_apply_official_list', code);
    return { type: 'refused', index, reason };
  }
}
