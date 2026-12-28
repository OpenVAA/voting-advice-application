import type {
  ContestantAdminResults,
  ContestantInvitationInput,
  ExistingInvitationChoice,
  InvitationAudience,
  InvitationCodeOutcome,
  NominationAction,
  NominationActionResult,
  NominationInput,
  NominationPanelElement,
  ParentEntity,
  PendingTaskKind,
  PendingTasksPage,
  ServedEntityType
} from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { AdminRefusal, ContestantAdminOutcome } from './outcomes.type';

/** Nominations of this writer's project: writing and reviewing them, and creating and inviting whom they nominate. */
export interface NominationAdminWriter {
  /**
   * Add a nomination to an entity, or save a stored one over the version it was read at. A parent that is not nominated at the contest is nominated there too, unconfirmed unless the nomination is confirmed with its parents.
   * @param type - The entity's type.
   * @param entityId - The entity.
   * @param nomination - The nomination.
   * @param stored - The stored nomination and its version; none for a new one.
   */
  saveNomination(
    type: EntityType,
    entityId: string,
    nomination: NominationInput,
    stored?: { id: string; version: string }
  ): Promise<SaveNominationOutcome>;
  /**
   * Delete a nomination over the version it was read at.
   * @param stored - The nomination and its version.
   */
  deleteNomination(stored: { id: string; version: string }): Promise<DeleteNominationOutcome>;
  /**
   * Create a candidate or an organization, with its nomination and its invitation: everything, or nothing. Nothing is mailed.
   * @param collection - The collection of the entity.
   * @param values - The values by field, as `createCollectionRow` takes them.
   * @param nomination - The nomination; none for an entity that is not nominated yet.
   * @param invitation - The invitation; none for an entity nobody is invited to edit yet.
   */
  createContestant(
    collection: 'candidates' | 'organizations',
    values: Record<string, unknown>,
    nomination: NominationInput | null,
    invitation: ContestantInvitationInput | null
  ): Promise<CreateContestantOutcome>;
  /**
   * Give entities an invitation with a registration code each. The codes are in the answer alone and are never logged.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_INVITATION_CODES_PER_CALL` different entities.
   * @param existing - What an entity that can already be reached gets.
   */
  createCodes(
    type: ServedEntityType,
    ids: ReadonlyArray<string>,
    existing: ExistingInvitationChoice
  ): Promise<CreateCodesOutcome>;
  /**
   * Ask how many of the given entities can be reached and how, for an announcement.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_ANNOUNCED_ENTITIES` entities.
   */
  getInvitationAudience(type: ServedEntityType, ids: ReadonlyArray<string>): Promise<InvitationAudienceOutcome>;
  /**
   * Start a mail that tells the people invited by email to edit the given entities where to ask for a sign-in link. Called again with the same request id, it answers for the mail already started, so nobody is mailed twice.
   * @param type - The entities' type.
   * @param ids - Up to `MAX_ANNOUNCED_ENTITIES` entities.
   * @param requestId - The announcement's id, new for each announcement. The mailing it starts has the same id.
   */
  announceInvitations(
    type: ServedEntityType,
    ids: ReadonlyArray<string>,
    requestId: string
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['announce']>>;
  /**
   * One page of the project's pending tasks, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or a failure for an error, a refused read or a page out of shape.
   */
  listPendingTasks(query: PendingTasksQuery): Promise<PendingTasksOutcome>;
  /**
   * Apply a list of nomination actions. Each action is written on its own, so its result is its own; versions are passed exactly as they were read.
   * @param actions - The actions, 1 to 1000.
   * @returns `success` with one result per action, or `forbidden`, `invalid` or a failure for the whole call.
   */
  applyNominationActions(actions: Array<NominationAction>): Promise<ApplyNominationActionsOutcome>;
  /**
   * Mail the request outcomes a call of {@link applyNominationActions} recorded under its batch. The resolution stands whether or not a mail goes out.
   *
   * Each call claims the notices it mails, so every repetition makes progress.
   * @param batchId - The batch the call answered.
   * @returns The counts of mails accepted and failed over every call, or a failure when a call fails.
   */
  notifyOutcome(batchId: string): Promise<NotifyOutcome>;
  /**
   * The nominations of one entity, each with its parent's status, for the admin panel.
   * @param type - The entity type.
   * @param id - The entity.
   * @returns The nominations, `not-found`, or a failure.
   */
  getNominationPanel(
    type: EntityType,
    id: string
  ): Promise<AdminEntityReadOutcome<{ nominations: Array<NominationPanelElement> }>>;
  /**
   * The project's parties or alliances, by id and name, for a link or merge choice.
   * @param kind - `organization` for parties, `alliance` for alliances.
   * @returns The entities, or a failure.
   */
  listParentEntities(kind: 'organization' | 'alliance'): Promise<ParentEntitiesOutcome>;
}

/** The outcome of saving a nomination. `parentsCreated`: how many nominations of the entities above it were added. */
export type SaveNominationOutcome =
  | { type: 'saved'; id: string; parentsCreated: number }
  | { type: 'changed' | 'not-found' }
  | NominationContestRefusal
  | AdminRefusal;

/** The refusals of a nomination that its contest gives. `parent-required` and `shape`: the election's nomination shape; `parent-unconfirmed`: it was to be confirmed under a parent that is not; `listed`: others are listed under it where it was; `confirmed-under`: confirmed ones are under it, and the caller may not confirm nominations; `duplicate`: the entity has the same nomination already. */
export type NominationContestRefusal = {
  type: 'parent-required' | 'shape' | 'parent-unconfirmed' | 'listed' | 'confirmed-under' | 'duplicate';
};

/** The outcome of deleting a nomination. */
export type DeleteNominationOutcome =
  { type: 'deleted' } | { type: 'changed' | 'not-found' | 'listed' | 'forbidden' | 'failure' };

/** The outcome of creating a candidate or an organization with its nomination and its invitation. `duplicate`: the external id is taken. `mode`: the project does not allow the way of registering. `contestant-limit`: the project has all the contestants it may have. */
export type CreateContestantOutcome =
  | { type: 'created'; id: string; code: string | null }
  | { type: Exclude<NominationContestRefusal['type'], 'listed' | 'confirmed-under'> }
  | { type: 'mode' | 'contestant-limit' }
  | AdminRefusal;

/** The outcome of making codes, one entry per entity asked for. */
export type CreateCodesOutcome =
  { type: 'success'; codes: Array<InvitationCodeOutcome> } | { type: 'mode' } | AdminRefusal;

/** The outcome of asking whom an announcement reaches. */
export type InvitationAudienceOutcome = { type: 'success'; audience: InvitationAudience } | AdminRefusal;

/**
 * What one page of the pending-tasks queue is asked with. An absent filter does not narrow the queue.
 *
 * The keys are the ones the queue's address bar carries, so a query parsed from the URL is passed here as it is.
 */
export interface PendingTasksQuery {
  /** The kind of task shown; absent for every kind. */
  kind?: PendingTaskKind;
  /** An election id, in lower case; absent for every election. */
  election?: string;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the pending-tasks queue. */
export type PendingTasksOutcome = { type: 'success'; page: PendingTasksPage } | { type: 'failure' };

/**
 * The outcome of applying a list of nomination actions: `success` with the batch the call's notices share (null when it recorded none) and one result per action in their order, or a refusal of the whole call.
 *
 * `forbidden`: the caller may not resolve nominations in the project. `invalid`: an argument of another shape, which nothing was read for.
 */
export type ApplyNominationActionsOutcome =
  { type: 'success'; batchId: string | null; results: Array<NominationActionResult> } | AdminRefusal;

/** The outcome of mailing a batch's request outcomes: how many mails the transport accepted and how many it did not, or a failure. */
export type NotifyOutcome = { type: 'success'; mailed: number; failed: number } | { type: 'failure' };

/** The outcome of an admin read of one entity. `not-found`: the entity is not the project's, or the caller may not read it. */
export type AdminEntityReadOutcome<TOk extends object> =
  ({ type: 'success' } & TOk) | { type: 'not-found' } | { type: 'failure' };

/** The outcome of listing a project's parties or alliances. */
export type ParentEntitiesOutcome = { type: 'success'; entities: Array<ParentEntity> } | { type: 'failure' };
