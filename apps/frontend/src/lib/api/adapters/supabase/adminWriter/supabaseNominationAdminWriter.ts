import {
  ContestantCreatedReplySchema,
  InvitationAudienceSchema,
  InvitationCodesReplySchema,
  MailingStartSchema,
  NominationSavedReplySchema
} from '@openvaa/app-shared';
import { isInvalidValue, reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { contestantAdminResult } from './contestantAdminFunction';
import { SupabaseEntityAdminWriter } from './supabaseEntityAdminWriter';
import type {
  ContestantAdminResults,
  ContestantInvitationInput,
  ExistingInvitationChoice,
  NominationInput,
  ServedEntityType
} from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { Json } from '@openvaa/supabase-types';
import type {
  CreateCodesOutcome,
  CreateContestantOutcome,
  DeleteNominationOutcome,
  InvitationAudienceOutcome,
  SaveNominationOutcome
} from '#lib/api/base/adminWriter/nominations.type.ts';
import type { ContestantAdminOutcome } from '#lib/api/base/adminWriter/outcomes.type.ts';

/**
 * Supabase implementation of the nominations an administrator sets and the invitations made with them or for many entities at once.
 */
export class SupabaseNominationAdminWriter extends SupabaseEntityAdminWriter {
  async saveNomination(
    type: EntityType,
    entityId: string,
    nomination: NominationInput,
    stored?: { id: string; version: string }
  ): Promise<SaveNominationOutcome> {
    const { data, error } = await this.supabase.rpc('admin_save_nomination', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_entity_id: entityId,
      p_nomination: nomination,
      ...(stored && { p_id: stored.id, p_expected_version: stored.version })
    });
    if (error) {
      const refusal = rpcRefusalOf(error, [
        'rowChanged',
        'notFound',
        'parentRequired',
        'shapeRefused',
        'parentUnconfirmed',
        'testMarkMismatch',
        'listedUnder',
        'confirmedUnder',
        'duplicate',
        'forbidden',
        'invalid',
        'checkViolation'
      ]);
      if (refusal.type === 'failure' || refusal.type === 'invalid')
        reportRpcFailure('admin_save_nomination', error.code);
      return refusal;
    }
    const reply = NominationSavedReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_save_nomination', reply.error);
    return { type: 'saved', id: reply.data.id, parentsCreated: reply.data.parents_created };
  }

  async deleteNomination({ id, version }: { id: string; version: string }): Promise<DeleteNominationOutcome> {
    const { error } = await this.supabase.rpc('admin_delete_nomination', {
      p_project_id: this.projectId,
      p_id: id,
      p_expected_version: version
    });
    if (!error) return { type: 'deleted' };
    const refusal = rpcRefusalOf(error, ['rowChanged', 'notFound', 'listedUnder', 'forbidden']);
    if (refusal.type === 'failure') reportRpcFailure('admin_delete_nomination', error.code);
    return refusal;
  }

  async createContestant(
    table: 'candidates' | 'organizations',
    values: Record<string, unknown>,
    nomination: NominationInput | null,
    invitation: ContestantInvitationInput | null
  ): Promise<CreateContestantOutcome> {
    const { data, error } = await this.supabase.rpc('admin_create_contestant', {
      p_project_id: this.projectId,
      p_collection: table,
      p_values: values as Json,
      p_nomination: nomination ?? undefined,
      p_invitation: invitation ?? undefined
    });
    if (error) {
      const refusal = rpcRefusalOf(error, [
        'duplicate',
        'parentRequired',
        'shapeRefused',
        'parentUnconfirmed',
        'testMarkMismatch',
        'modeNotAllowed',
        'contestantLimit',
        'forbidden'
      ]);
      if (refusal.type !== 'failure') return refusal;
      reportRpcFailure('admin_create_contestant', error.code);
      return isInvalidValue(error) ? { type: 'invalid' } : refusal;
    }
    const reply = ContestantCreatedReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_create_contestant', reply.error);
    return { type: 'created', id: reply.data.id, code: reply.data.code };
  }

  /** The codes are in the answer alone and are never logged. */
  async createCodes(
    type: ServedEntityType,
    ids: ReadonlyArray<string>,
    existing: ExistingInvitationChoice
  ): Promise<CreateCodesOutcome> {
    const { data, error } = await this.supabase.rpc('admin_create_codes', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_ids: [...ids],
      p_existing: existing
    });
    if (error) {
      reportRpcFailure('admin_create_codes', error.code);
      return rpcRefusalOf(error, ['modeNotAllowed', 'forbidden', 'invalid']);
    }
    const reply = InvitationCodesReplySchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_create_codes', reply.error);
    return { type: 'success', codes: reply.data };
  }

  async getInvitationAudience(type: ServedEntityType, ids: ReadonlyArray<string>): Promise<InvitationAudienceOutcome> {
    const { data, error } = await this.supabase.rpc('admin_invitation_counts', {
      p_project_id: this.projectId,
      p_entity_type: type,
      p_ids: [...ids]
    });
    if (error) {
      reportRpcFailure('admin_invitation_counts', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const reply = InvitationAudienceSchema.safeParse(data);
    if (!reply.success) return reportAnswerFailure('admin_invitation_counts', reply.error);
    return { type: 'success', audience: reply.data };
  }

  async announceInvitations(
    type: ServedEntityType,
    ids: ReadonlyArray<string>,
    requestId: string
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['announce']>> {
    return contestantAdminResult(this, 'announce', MailingStartSchema, {
      entity_type: type,
      entity_ids: ids,
      request_id: requestId
    });
  }
}
