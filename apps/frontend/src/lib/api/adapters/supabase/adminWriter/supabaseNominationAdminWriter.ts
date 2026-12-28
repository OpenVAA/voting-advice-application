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
  InvitationAudience,
  InvitationCodeOutcome,
  NominationInput,
  ServedEntityType
} from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { Json } from '@openvaa/supabase-types';
import type { AdminRpcRefusal } from './adminRpcOutcome';
import type { ContestantAdminOutcome } from './contestantAdminFunction';

/** The refusals of a nomination that its contest gives. `parent-required` and `shape`: the election's nomination shape; `parent-unconfirmed`: it was to be confirmed under a parent that is not; `listed`: others are listed under it where it was; `confirmed-under`: confirmed ones are under it, and the caller may not confirm nominations; `duplicate`: the entity has the same nomination already. */
export type NominationContestRefusal = {
  type: 'parent-required' | 'shape' | 'parent-unconfirmed' | 'listed' | 'confirmed-under' | 'duplicate';
};

/** The outcome of saving a nomination. `parentsCreated`: how many nominations of the entities above it were added. */
export type SaveNominationOutcome =
  | { type: 'saved'; id: string; parentsCreated: number }
  | { type: 'changed' | 'not-found' }
  | NominationContestRefusal
  | AdminRpcRefusal;

/** The outcome of deleting a nomination. */
export type DeleteNominationOutcome =
  { type: 'deleted' } | { type: 'changed' | 'not-found' | 'listed' | 'forbidden' | 'failure' };

/** The outcome of creating a candidate or an organization with its nomination and its invitation. `duplicate`: the external id is taken. `mode`: the project does not allow the way of registering. `contestant-limit`: the project has all the contestants it may have. */
export type CreateContestantOutcome =
  | { type: 'created'; id: string; code: string | null }
  | { type: Exclude<NominationContestRefusal['type'], 'listed' | 'confirmed-under'> }
  | { type: 'mode' | 'contestant-limit' }
  | AdminRpcRefusal;

/** The outcome of making codes, one entry per entity asked for. */
export type CreateCodesOutcome =
  { type: 'success'; codes: Array<InvitationCodeOutcome> } | { type: 'mode' } | AdminRpcRefusal;

/** The outcome of asking whom an announcement reaches. */
export type InvitationAudienceOutcome = { type: 'success'; audience: InvitationAudience } | AdminRpcRefusal;

/**
 * Supabase implementation of the nominations an administrator sets and the invitations made with them or for many entities at once.
 */
export class SupabaseNominationAdminWriter extends SupabaseEntityAdminWriter {
  /**
   * Add a nomination to an entity, or save a stored one over the version it was read at. A parent that is not nominated at the contest is nominated there too, unconfirmed unless the nomination is confirmed with its parents.
   * @param type - The entity's type.
   * @param entityId - The entity.
   * @param nomination - The nomination.
   * @param stored - The stored nomination and its version; none for a new one.
   */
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

  /**
   * Delete a nomination over the version it was read at.
   * @param stored - The nomination and its version.
   */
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

  /**
   * Create a candidate or an organization, with its nomination and its invitation: everything, or nothing. Nothing is mailed.
   * @param table - The entity's table.
   * @param values - The columns' values, as `createCollectionRow` takes them.
   * @param nomination - The nomination; none for an entity that is not nominated yet.
   * @param invitation - The invitation; none for an entity nobody is invited to edit yet.
   */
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

  /**
   * Give entities an invitation with a registration code each. The codes are in the answer alone and are never logged.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_INVITATION_CODES_PER_CALL` different entities.
   * @param existing - What an entity that can already be reached gets.
   */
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

  /**
   * Ask how many of the given entities can be reached and how, for an announcement.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_ANNOUNCED_ENTITIES` entities.
   */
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

  /**
   * Start a mail that tells the people invited by email to edit the given entities where to ask for a sign-in link. Called again with the same request id, it answers for the mail already started, so nobody is mailed twice.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_ANNOUNCED_ENTITIES` entities.
   * @param requestId - The announcement's id, new for each announcement. The mailing it starts has the same id.
   */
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
