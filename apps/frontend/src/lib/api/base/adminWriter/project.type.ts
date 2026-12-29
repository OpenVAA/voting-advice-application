import type {
  GrantPermission,
  PendingTaskKind,
  PendingTasksAcrossPage,
  ProjectPeoplePage,
  ProjectStatus,
  SupportResolveResult,
  SupportTicketCategory,
  SupportTicketsAcrossPage,
  SupportTicketsPage,
  SupportTicketStatus
} from '@openvaa/app-shared';
import type { AdminRefusal } from './outcomes.type';
import type { ApplyPreviewOutcome } from './previews.type';

/** Administering one project, and the support tickets. */
export interface ProjectAdminWriter {
  /** The project this writer is for. */
  readonly projectId: string;
  /**
   * The verified primary host of this writer's project, which its Contestant App is served on when the deployment serves several hosts.
   * @returns `success` with the bare host name, or with `null` when the project has no such host or no Admin App grant of the caller reaches it; or a failure, logged with its code.
   */
  getPrimaryHost(): Promise<{ type: 'success'; host: string | null } | { type: 'failure' }>;
  /**
   * Change the lifecycle status of the project named, which need not be this writer's.
   * @param projectId - The project.
   * @param status - The new status.
   * @returns `success`, `forbidden`, `not-found`, `project-limit`, `archived-limit`, `invalid` or a failure.
   */
  setProjectStatus(projectId: string, status: ProjectStatus): Promise<SetProjectStatusOutcome>;
  /**
   * One page of this writer's project's own grants and of its unclaimed invitations, an expired one flagged `expired`. Grants that reach the project from its account or from above are not listed.
   * @param query - The scope and the page.
   * @returns `success` with the page, `forbidden`, `invalid` or a failure.
   */
  listProjectPeople(query: ProjectPeopleQuery): Promise<ProjectPeopleOutcome>;
  /**
   * Revoke one grant of this writer's project. Which grants the caller may revoke is the database's to decide.
   * @param grantId - The grant.
   * @returns `success`, `forbidden`, `not-found`, `invalid`, `own-authority` or a failure.
   */
  revokeGrant(grantId: string): Promise<RevokeGrantOutcome>;
  /**
   * One page of the pending tasks of many projects, oldest first: the projects named, or every project the caller reaches. A project where the caller may not edit entities contributes nothing. Never asks about this writer's project unless it is named.
   * @param query - The projects, the filters and the page.
   * @returns `success` with the page, `invalid` or a failure.
   */
  listPendingTasksAcross(query: PendingTasksAcrossQuery): Promise<PendingTasksAcrossOutcome>;
  /**
   * Invite an address to edit this writer's project, or to administer it. Nothing is mailed before `mailAdminInvitation` is called: the invitee signs in with the address and claims the grant.
   *
   * A project admin may invite an editor; an account or global admin an admin too.
   * @param role - The role promised.
   * @param email - The address.
   * @param expiresAt - When the invitation expires; never when absent.
   * @returns `success` with the invitation, `duplicate`, `forbidden`, `invalid` or a failure.
   */
  inviteProjectMember(role: 'editor' | 'admin', email: string, expiresAt?: string): Promise<InviteProjectMemberOutcome>;
  /**
   * Delete one unclaimed invitation of this writer's project, expired or not. An invitation that does not exist, is claimed, is another project's or is not the caller's to delete is `not-deleted`.
   * @param invitationId - The invitation.
   * @returns `success` for one deleted invitation, `not-deleted` for none, or a failure.
   */
  deleteInvitation(invitationId: string): Promise<DeleteInvitationOutcome>;
  /**
   * Write the enabled features of the project named, which need not be this writer's. Only an account admin of the project's account and a global admin may; a project admin may not.
   * @param projectId - The project.
   * @param features - The keywords, or null to reset the project to the deployment's default list.
   * @returns `success`; `forbidden` for a caller without `account.manage_projects` on the project's account; `not-found` for a missing project, told only to a global admin; `feature-not-allowed` for a feature keyword that the project's account or its plan does not allow; `invalid` for a malformed or repeated one; or a failure.
   */
  setProjectFeatures(projectId: string, features: ReadonlyArray<string> | null): Promise<SetProjectFeaturesOutcome>;
  /**
   * Write the offered locales and the default of the project named, which need not be this writer's. A holder of `project.edit_project_settings` on the project may: its admins, its account's admins, a global admin.
   *
   * The values are checked against this deployment's pool, `supportedLocales`. A localized value stored in a locale the new list leaves out is kept, hidden, and is offered again when the locale is added back.
   * @param projectId - The project.
   * @param locales - The offered locales, in order, or null to offer every supported locale.
   * @param defaultLocale - The default locale, one of `locales` when a list is given.
   * @returns `success`; `forbidden` for a caller without `project.edit_project_settings` on the project; `not-found` for a missing project, told only to a global admin; `invalid` for a value outside the pool, an empty list, a repeat, a default outside the list or a value the database refuses; or a failure.
   */
  setProjectLocales(
    projectId: string,
    locales: ReadonlyArray<string> | null,
    defaultLocale: string
  ): Promise<SetProjectLocalesOutcome>;
  /**
   * The enabled features of this writer's project: the project's own list, or the deployment's default when it has none. Any holder of `project.read_entities` on the project may read it.
   * @returns `success` with the keywords; `forbidden` for a caller who does not hold it; or a failure for any other error or an answer out of shape.
   */
  getEnabledFeatures(): Promise<EnabledFeaturesOutcome>;
  /**
   * The features this writer's project may use.
   * @returns `success` with the features, null when the project may use every one, or a failure.
   */
  getAllowedFeatures(): Promise<AllowedFeaturesOutcome>;
  /**
   * Record whether the caller receives this writer's project's support-ticket notifications. Only a holder of a direct admin grant on the project may opt in. The opt-in never publishes the caller's address: it is not the project's public contact and is never sent to a browser.
   * @param optIn - True to receive the notifications, false to stop.
   * @returns `success`; `forbidden` for a caller without a direct admin grant on the project, a missing project included; `invalid` for a value the database does not take; or a failure.
   */
  setSupportNotices(optIn: boolean): Promise<SetSupportNoticesOutcome>;
  /**
   * One page of the project's support tickets, oldest first.
   * @param query - The filters and the page.
   * @returns The page, or `forbidden`, `invalid` or a failure.
   */
  listSupportTickets(query: SupportTicketsQuery): Promise<SupportTicketsOutcome>;
  /**
   * One page of the support tickets of many projects, oldest first, each project kept only where the caller reads tickets.
   * @param query - The projects, the filters and the page.
   * @returns The page, or `invalid` or a failure.
   */
  listSupportTicketsAcross(query: SupportTicketsAcrossQuery): Promise<SupportTicketsAcrossOutcome>;
  /**
   * Resolve, reopen or mark as spam some of the project's tickets, each named with the version it was listed at.
   * @param items - The tickets, 1 to 50; an empty list is `invalid`.
   * @param status - The status they get.
   * @param note - A resolution note; the stored one is kept when absent.
   * @returns One result per item, or `forbidden`, `invalid` or a failure.
   */
  resolveTickets(
    items: Array<{ id: string; version: string }>,
    status: SupportTicketStatus,
    note?: string
  ): Promise<ResolveTicketsOutcome>;
  /**
   * Delete some of the project's tickets; another project's id is skipped.
   * @param ids - The tickets, 1 to 50; an empty list is `invalid`.
   * @returns How many were deleted, or `forbidden`, `invalid` or a failure.
   */
  deleteTickets(ids: Array<string>): Promise<DeleteTicketsOutcome>;
  /**
   * Whether the caller holds `permission` on this writer's project. A question that cannot be answered is answered `false`.
   * @param permission - The permission.
   */
  callerMayOnProject(permission: GrantPermission): Promise<boolean>;
  /**
   * Read the name of this writer's project, which an export names its file after.
   * @returns The name, or null when it cannot be read or is unusable.
   */
  getProjectName(): Promise<string | null>;
  /**
   * Make a change that a connected program previewed in this writer's project, all of it or nothing.
   * @param previewId - The preview.
   */
  applyPreview(previewId: string): Promise<ApplyPreviewOutcome>;
}

/**
 * The outcome of changing a project's status. `not-found`: no such project, told only to a caller whose authority reaches every account. `project-limit`: an archived project would come back into an account that already holds as many as it may. `archived-limit`: the account already holds as many archived projects as it may.
 *
 * `success` for `active` means that the suspension the status recorded is lifted: a project suspended for another reason too stays `suspended`, as the `suspensions` of `listProjectsOverview` tell.
 */
export type SetProjectStatusOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'project-limit' } | { type: 'archived-limit' } | AdminRefusal;

/** What one page of a project's people is asked with. An absent scope lists both. */
export interface ProjectPeopleQuery {
  scope?: 'project' | 'entity';
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of a project's people. `forbidden`: the caller does not hold `project.manage_editors` on the project. */
export type ProjectPeopleOutcome = { type: 'success'; people: ProjectPeoplePage } | AdminRefusal;

/**
 * The outcome of revoking a grant. `not-found`: the grant is not one of the project's, or is already gone, told only to a caller who may revoke some grant of the project, a project editor included. `own-authority`: the grant is what authorises the caller to revoke it, and it is kept.
 */
export type RevokeGrantOutcome = { type: 'success' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRefusal;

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
 * The outcome of inviting a project editor or admin. `duplicate`: the address already holds an unclaimed project invitation of the project, whatever its role, expired or not; an expired one is listed by `listProjectPeople` with `expired` set, and `deleteInvitation` removes it. `forbidden`: the caller may not promise that role. `invalid`: an address no invitation can go to, or a value the database does not take.
 */
export type InviteProjectMemberOutcome =
  { type: 'success'; invitationId: string } | { type: 'duplicate' } | AdminRefusal;

/** The outcome of deleting an unclaimed invitation. */
export type DeleteInvitationOutcome = { type: 'success' } | { type: 'not-deleted' } | { type: 'failure' };

/**
 * The outcome of writing a project's enabled features. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. `invalid`: a malformed or repeated keyword, or a value the database does not take. `feature-not-allowed`: a feature keyword that the project's account or its plan does not allow. The `allowed_features` of `listAccounts` and the `features` of `getProjectEntitlements` tell the two apart.
 */
export type SetProjectFeaturesOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'feature-not-allowed' } | AdminRefusal;

/**
 * The outcome of {@link ProjectAdminWriter.setProjectLocales}. `forbidden`: the caller does not hold `project.edit_project_settings` on the project. `not-found`: no such project, told only to a caller whose authority reaches every project. `invalid`: a locale outside `supportedLocales`, an empty list, a repeat, a default outside the list, or a value the database refuses.
 */
export type SetProjectLocalesOutcome = { type: 'success' } | { type: 'not-found' } | AdminRefusal;

/** The outcome of reading the project's enabled features. `forbidden`: the caller does not hold `project.read_entities` on the project. */
export type EnabledFeaturesOutcome =
  { type: 'success'; features: Array<string> } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of reading the features the project may use, null for every one. */
export type AllowedFeaturesOutcome = { type: 'success'; features: Array<string> | null } | { type: 'failure' };

/** The outcome of recording the caller's contact opt-in. `forbidden`: the caller holds no direct admin grant on the project. */
export type SetSupportNoticesOutcome = { type: 'success' } | AdminRefusal;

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

/** The outcome of reading one page of a project's support queue. `forbidden`: the caller does not hold `feedback.read` on the project. `invalid`: a status or category the queue does not have. */
export type SupportTicketsOutcome = { type: 'success'; page: SupportTicketsPage } | AdminRefusal;

/** What one page of the support queue over many projects is asked with; absent `projectIds` reads every project the caller reads tickets of. */
export interface SupportTicketsAcrossQuery extends SupportTicketsQuery {
  projectIds?: Array<string>;
}

/** The outcome of reading one page of the support queue over many projects. A project the caller cannot read contributes nothing, so there is no `forbidden`. */
export type SupportTicketsAcrossOutcome =
  { type: 'success'; page: SupportTicketsAcrossPage } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of resolving, reopening or marking tickets as spam: one result per item, in their order. `forbidden`: the caller does not hold `feedback.manage` on the project. */
export type ResolveTicketsOutcome = { type: 'success'; results: Array<SupportResolveResult> } | AdminRefusal;

/** The outcome of deleting tickets: how many of the project's tickets were deleted. `forbidden`: the caller does not hold `feedback.manage` on the project. */
export type DeleteTicketsOutcome = { type: 'success'; deleted: number } | AdminRefusal;
