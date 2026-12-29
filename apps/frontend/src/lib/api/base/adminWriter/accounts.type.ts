import type {
  AccountPeople,
  AccountsPage,
  Plan,
  ProjectEntitlements,
  ProjectHistoryPage,
  ProjectNewsPage,
  ProjectsOverviewPage,
  ProjectStatus,
  ProjectTemplate,
  ProjectTemplates,
  SubdomainAvailability,
  UserProject
} from '@openvaa/app-shared';
import type { AdminRefusal } from './outcomes.type';
import type { ProgramAdminWriter } from './programs.type';

/** The operations on accounts, on plans and on the projects of many accounts. Each acts on the account or the project it is given and none on a project of the writer's own, so a writer without one has them too. */
export interface AccountAdminWriter extends ProgramAdminWriter {
  /**
   * Every project the signed-in caller's grants reach, in every account and whatever its status, each with the widest grant that reaches it and the permissions the caller holds there.
   * @returns `success` with the projects, or a failure.
   */
  listCallerProjects(): Promise<UserProjectsOutcome>;
  /**
   * One page of the accounts the caller manages, by name, with their limits, suspensions and project counts, whether the caller operates the deployment and the zone its subdomains lie under.
   * @param query - The filters and the page.
   */
  listAccounts(query: AccountsQuery): Promise<AccountsOutcome>;
  /**
   * One page of the projects the caller administers, by name, with their account, status, suspensions, features and hosts.
   * @param query - The filters and the page.
   */
  listProjectsOverview(query: ProjectsOverviewQuery): Promise<ProjectsOverviewOutcome>;
  /**
   * One page of what was done to the project named, its people, hosts and settings, newest first.
   * @param projectId - The project.
   * @param page - The page, from 1.
   */
  listProjectHistory(projectId: string, page: number): Promise<ProjectHistoryOutcome>;
  /**
   * One page of what is new among the projects whose accounts the caller manages, newest first: each project's creation and its first opening to voters.
   * @param page - The page, from 1.
   */
  listProjectNews(page: number): Promise<ProjectNewsOutcome>;
  /** The published templates by name, without their content. */
  listProjectTemplates(): Promise<ProjectTemplatesOutcome>;
  /**
   * The content of the template the project named publishes, which any administrator may read and copy from.
   * @param projectId - The project.
   */
  getProjectTemplate(projectId: string): Promise<ProjectTemplateOutcome>;
  /**
   * Publish content as the template of the project named, in place of what it published before. For a global admin alone.
   * @param projectId - The project.
   * @param description - What the template holds, in at most 1000 characters.
   * @param template - The content and the version of its format.
   */
  writeProjectTemplate(
    projectId: string,
    description: string,
    template: ProjectTemplate
  ): Promise<OperatorWriteOutcome>;
  /**
   * Publish the template of the project named no longer. Projects made from it keep what they copied.
   * @param projectId - The project.
   */
  withdrawProjectTemplate(projectId: string): Promise<OperatorWriteOutcome>;
  /**
   * Create an account with its limits, its first project, closed to voters, and the invitations of the project's and the account's first admins, all or nothing. Nothing is mailed.
   * @param options - The key and what is created.
   */
  setUpAccount(options: SetUpAccountOptions): Promise<SetUpAccountOutcome>;
  /**
   * Create an account without a project, and set what it may hold in the same transaction: a refusal leaves no account behind.
   * @param name - The account's name.
   * @param limits - Every limit, null for none. An account made without them has no limits.
   */
  createAccount(name: string, limits?: AccountLimits): Promise<CreateAccountOutcome>;
  /**
   * Create a project in an account. The project is created closed to voters.
   *
   * The locales are checked against this deployment's pool, `supportedLocales`, before any request, and by the database against its own copy of the pool, when the deployment stores one.
   * @param options - The account, the name, the locales and the subdomain.
   * @returns `success` with the new project's id, `forbidden`, `not-found`, `invalid`, `invalid-label`, `reserved-label`, `no-tenant-zone`, `host-taken`, `invalid-locales`, `project-limit` or a failure.
   */
  createProject(options: CreateProjectOptions): Promise<CreateProjectOutcome>;
  /**
   * Who administers an account: its own admins and the open invitations to become one, each oldest first. Global admins, who reach every account, are not listed.
   * @param accountId - The account.
   */
  listAccountPeople(accountId: string): Promise<AccountPeopleOutcome>;
  /**
   * Invite an address to administer an account. Nothing is mailed before {@link mailAdminInvitation} is called: the invited person asks for a sign-in link in the Admin App, and becomes an admin when they sign in.
   * @param accountId - The account.
   * @param email - The address.
   */
  inviteAccountAdmin(accountId: string, email: string): Promise<InviteAccountAdminOutcome>;
  /**
   * Mail an open invitation to an account, or to a project as its editor or admin, to the invited address. The mail names what the invitation is to and links to the Admin App's page where a sign-in link is asked for, so it works for as long as the invitation does.
   *
   * Only a signed-in caller who may invite may have it mailed, never the service role.
   * @param invitationId - The invitation.
   * @param locale - The language of the mail.
   */
  mailAdminInvitation(invitationId: string, locale: string): Promise<MailAdminInvitationOutcome>;
  /**
   * Delete an open invitation to administer an account, which can then no longer be claimed.
   * @param accountId - The account.
   * @param invitationId - The invitation.
   */
  deleteAccountInvitation(accountId: string, invitationId: string): Promise<DeleteAccountInvitationOutcome>;
  /**
   * Take an admin grant on an account away, never the one that authorises the caller.
   * @param accountId - The account.
   * @param grantId - The grant.
   */
  revokeAccountAdmin(accountId: string, grantId: string): Promise<RevokeAccountAdminOutcome>;
  /**
   * Rename an account.
   * @param accountId - The account.
   * @param name - The new name.
   */
  renameAccount(accountId: string, name: string): Promise<RenameOutcome>;
  /**
   * Rename the project named.
   * @param projectId - The project.
   * @param name - The new name.
   */
  renameProject(projectId: string, name: string): Promise<RenameOutcome>;
  /**
   * Delete the project named with everything in it, which cannot be undone.
   * @param projectId - The project.
   */
  deleteProject(projectId: string): Promise<DeleteProjectOutcome>;
  /**
   * Set what an account may hold, in place of every limit it has. Projects past a lowered limit stay as they are.
   * @param accountId - The account.
   * @param limits - Every limit, null for none.
   */
  setAccountLimits(accountId: string, limits: AccountLimits): Promise<OperatorWriteOutcome>;
  /** Every plan, for whoever operates the deployment. */
  listPlans(): Promise<PlansOutcome>;
  /**
   * Write the plan of a key, a new one or in place of the old one. Projects that were given it keep their copy until {@link setProjectPlan} gives it to them again.
   * @param plan - The plan. As the default, it takes the place of the present default, which new projects get.
   */
  savePlan(plan: Omit<Plan, 'projects'>): Promise<OperatorWriteOutcome>;
  /**
   * Delete a plan. Projects that were given it keep what they have.
   * @param key - The plan's key.
   */
  deletePlan(key: string): Promise<OperatorWriteOutcome>;
  /**
   * Give the project named a copy of a plan as it is now. What it has used and its extras stay.
   *
   * A smaller plan deletes nothing. Contestants past its number stay and can be edited, but none is added. The visits already counted and the days since the original start count against it, so an app whose time is up closes at once, the Voter App not within the protected days. {@link getProjectEntitlements} tells `voters_close_at` and `contestants_close_at` after the change.
   * @param projectId - The project.
   * @param planKey - The plan's key, or null to take every limit and the extras of every key away.
   */
  setProjectPlan(projectId: string, planKey: string | null): Promise<OperatorWriteOutcome>;
  /**
   * Set what one key gives the project named on top of its plan, in place of what that key gave before. What other keys give stays, and the project has the sum of them all. A project without a plan takes none.
   * @param projectId - The project.
   * @param key - Who or what gives the extras, 1 to 200 characters of the caller's own, such as the id of a purchase. Each caller writes its own keys alone; `staff` is for what the deployment's operators give by hand.
   * @param extras - The extras. No limits and no features remove what the key gave.
   */
  setProjectExtras(projectId: string, key: string, extras: ProjectExtras): Promise<SetProjectExtrasOutcome>;
  /**
   * What the project named was given and what it has used, for whoever may edit its settings. Its `extras` tell what each key gives, while the `extra` of a limit and of the features sum every key's.
   * @param projectId - The project.
   */
  getProjectEntitlements(projectId: string): Promise<ProjectEntitlementsOutcome>;
  /**
   * Suspend an account, and with it every project it holds, for one reason. A reason already given changes nothing.
   * @param accountId - The account.
   * @param reason - A keyword of the caller's own: a lower-case letter and up to 31 lower-case letters, digits, `_` and `-`, other than `manual`.
   * @param options.spareProtected - Refuse with `protected-election` while a project of the account that is not archived is within the protected days of its election, when no limit closes its Voter App. An account suspended before those days stays suspended until {@link resumeAccount} lifts the reason. False when absent.
   */
  suspendAccount(
    accountId: string,
    reason: string,
    options?: { spareProtected?: boolean }
  ): Promise<SuspendAccountOutcome>;
  /**
   * Lift one reason an account is suspended. Its projects are active again once no reason of theirs or of the account is left.
   * @param accountId - The account.
   * @param reason - The reason.
   */
  resumeAccount(accountId: string, reason: string): Promise<OperatorWriteOutcome>;
  /**
   * Suspend the project named for one reason, which only {@link resumeProject} lifts.
   * @param projectId - The project.
   * @param reason - A keyword, as {@link suspendAccount} takes it.
   */
  suspendProject(projectId: string, reason: string): Promise<OperatorWriteOutcome>;
  /**
   * Lift one reason the project named is suspended.
   * @param projectId - The project.
   * @param reason - The reason.
   */
  resumeProject(projectId: string, reason: string): Promise<OperatorWriteOutcome>;
  /**
   * Whether a project of an account could take a subdomain now. It holds nothing: the write decides.
   * @param accountId - The account.
   * @param subdomain - The host's label.
   */
  getSubdomainAvailability(accountId: string, subdomain: string): Promise<SubdomainAvailabilityOutcome>;
  /**
   * Give the project named one more host under the deployment's tenant zone. A project's first host is its primary one.
   * @param projectId - The project.
   * @param subdomain - The host's label.
   */
  addProjectSubdomain(projectId: string, subdomain: string): Promise<AddProjectSubdomainOutcome>;
  /**
   * Make one of a project's hosts its primary one, which its own links use.
   * @param projectId - The project.
   * @param host - The host.
   */
  setPrimaryProjectHost(projectId: string, host: string): Promise<ProjectHostOutcome>;
  /**
   * Remove one of a project's hosts, which stops serving the project.
   * @param projectId - The project.
   * @param host - The host.
   */
  removeProjectHost(projectId: string, host: string): Promise<ProjectHostOutcome>;
}

/** The outcome of reading the caller's projects. */
export type UserProjectsOutcome = { type: 'success'; projects: Array<UserProject> } | { type: 'failure' };

/** What one page of accounts is asked with. */
export interface AccountsQuery {
  /** The one account to read. */
  accountId?: string;
  /** Part of the account's name. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of accounts. A caller who manages none reads an empty page. */
export type AccountsOutcome = { type: 'success'; page: AccountsPage } | { type: 'failure' };

/** What one page of the projects overview is asked with. An absent filter does not narrow it. */
export interface ProjectsOverviewQuery {
  /** The one project to read. */
  projectId?: string;
  accountId?: string;
  status?: ProjectStatus;
  /** Part of the project's name, its account's name or one of its hosts. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the projects overview. A caller who administers no project reads an empty page. */
export type ProjectsOverviewOutcome = { type: 'success'; page: ProjectsOverviewPage } | { type: 'failure' };

/** The outcome of reading one page of a project's history. `forbidden`: the caller does not hold `project.manage_editors` on the project. `not-found`: no such project, told only to a global admin. */
export type ProjectHistoryOutcome =
  { type: 'success'; page: ProjectHistoryPage } | { type: 'not-found' } | AdminRefusal;

/** The outcome of reading one page of the news of projects. A caller who manages no account's projects reads an empty page. */
export type ProjectNewsOutcome = { type: 'success'; page: ProjectNewsPage } | { type: 'failure' };

/** The outcome of reading the published templates. `forbidden`: the caller administers no project. */
export type ProjectTemplatesOutcome =
  { type: 'success'; templates: ProjectTemplates } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of reading one template. `not-found`: the project publishes none. `forbidden`: the caller administers no project. */
export type ProjectTemplateOutcome =
  { type: 'success'; template: ProjectTemplate } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of a write that only a global admin may make. `forbidden`: the caller is none. `not-found`: the account, project, plan or template named does not exist. */
export type OperatorWriteOutcome = { type: 'success' } | { type: 'not-found' } | AdminRefusal;

/** What an account is set up with. An absent `locales` gives the project its default locale alone, an absent `subdomain` no host, and absent `limits` none. */
export interface SetUpAccountOptions {
  /** Names this set-up: a repeated call with the same key and values creates nothing more. */
  key: string;
  accountName: string;
  projectName: string;
  defaultLocale: string;
  locales?: Array<string>;
  /** The label of the project's primary host under the deployment's tenant zone. */
  subdomain?: string;
  /** The address invited to administer the project. At least one of the two addresses is given. */
  adminEmail?: string;
  /** The address invited to administer the account with all its projects. */
  accountAdminEmail?: string;
  limits?: AccountLimits;
}

/**
 * The outcome of setting an account up: `success` with the ids, an invitation's null when none was asked for, `created` false when an earlier call with the same key made them, or a refusal, after which nothing is left behind. `forbidden`: the caller is no global admin. `key-reused`: the key was used with other values. `invalid`: a blank name, no address, or one no invitation can go to.
 */
export type SetUpAccountOutcome =
  | {
      type: 'success';
      accountId: string;
      projectId: string;
      invitationId: string | null;
      accountInvitationId: string | null;
      created: boolean;
    }
  | { type: 'key-reused' }
  | NewProjectRefusal;

/**
 * The refusals of a new project. `invalid`: a value the database does not take, or a value the database refuses. `invalid-label`, `reserved-label`, `no-tenant-zone` and `host-taken` refuse the subdomain: no DNS label, one the deployment reserves, a deployment without a tenant zone, a host another project holds. `invalid-locales`: the default or a listed locale is outside this deployment's pool, `supportedLocales`, or the list is empty, repeats a code or leaves out the default; a locale outside the pool is refused before any request. `project-limit`: the account already holds as many projects as it may.
 */
export type NewProjectRefusal = SubdomainRefusal | { type: 'invalid-locales' } | { type: 'project-limit' };

/** The refusals of a subdomain, as {@link NewProjectRefusal} describes them. */
export type SubdomainRefusal =
  | { type: 'invalid-label' }
  | { type: 'reserved-label' }
  | { type: 'no-tenant-zone' }
  | { type: 'host-taken' }
  | AdminRefusal;

/** What an account may hold. Null means no limit. */
export interface AccountLimits {
  /** How many projects that are not archived. */
  maxProjects: number | null;
  /** How many archived projects, beside those. */
  maxArchivedProjects: number | null;
  /** How many bytes the stored files of all its projects take together, the archived ones' included. */
  maxStorageBytes: number | null;
  /** How many mails all its projects together send to many people within 24 hours. Sign-in mails are not counted. */
  maxDailyMails: number | null;
  /** The feature keywords its projects may use. */
  allowedFeatures: ReadonlyArray<string> | null;
}

/** The outcome of creating an account, after which a refusal leaves nothing behind. `forbidden`: the caller is no global admin. `invalid`: a blank name, or a limit or feature keyword the database does not take. */
export type CreateAccountOutcome = { type: 'success'; accountId: string } | AdminRefusal;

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
 * The outcome of creating a project: `success` with the new project's id, or a refusal, as {@link NewProjectRefusal} tells them apart. `forbidden`: the caller does not hold `account.manage_projects` on the account. `not-found`: the account does not exist, told only to a caller whose authority reaches every account.
 */
export type CreateProjectOutcome = { type: 'success'; projectId: string } | { type: 'not-found' } | NewProjectRefusal;

/** The outcome of reading who administers an account. `forbidden`: the caller does not hold `account.manage_admins` on the account. */
export type AccountPeopleOutcome = { type: 'success'; people: AccountPeople } | AdminRefusal;

/** The outcome of inviting an address to administer an account. `duplicate`: the address administers the account or is invited to already. `forbidden`: the caller does not hold `account.manage_admins` on the account. `not-found`: no such account, told only to a global admin. `invalid`: an address no invitation can go to. */
export type InviteAccountAdminOutcome =
  { type: 'success'; invitationId: string } | { type: 'duplicate' } | { type: 'not-found' } | AdminRefusal;

/** The outcome of having an invitation to the Admin App mailed. `limited`: a limit on how often mails are sent held it back, so it can be asked for again later. `inactive`: the account is suspended, and none is mailed until it no longer is. `not-sent`: the caller may not have it mailed, or the mail could not be sent. */
export type MailAdminInvitationOutcome =
  { type: 'success' } | { type: 'limited' } | { type: 'inactive' } | { type: 'not-sent' };

/** The outcome of deleting an open invitation to administer an account. `not-found`: the account has no such open invitation. */
export type DeleteAccountInvitationOutcome = { type: 'success' } | { type: 'not-found' } | AdminRefusal;

/** The outcome of removing an admin of an account. `not-found`: the account has no such admin. `own-authority`: the grant is what authorises the caller to remove admins, and it is kept. */
export type RevokeAccountAdminOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRefusal;

/** The outcome of renaming an account or a project. `not-changed`: no such row, or not one the caller may rename. `invalid`: a blank name. */
export type RenameOutcome = { type: 'success' } | { type: 'not-changed' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of deleting a project. `not-deleted`: no such project, or not one the caller may delete. */
export type DeleteProjectOutcome = { type: 'success' } | { type: 'not-deleted' } | { type: 'failure' };

/** The outcome of reading every plan. */
export type PlansOutcome = { type: 'success'; plans: Array<Plan> } | { type: 'forbidden' } | { type: 'failure' };

/** What one key gives a project on top of its plan. An extra on a limit that the plan does not name has no effect, and `getProjectEntitlements` does not list it. */
export interface ProjectExtras {
  /** What is added to the plan's numbers, by key. */
  limits: Readonly<Record<string, number>>;
  /** What is added to the plan's features. */
  features: ReadonlyArray<string>;
}

/** The outcome of setting a project's extras. `no-plan`: the project was given no plan, so it has no limits an extra could add to. */
export type SetProjectExtrasOutcome = OperatorWriteOutcome | { type: 'no-plan' };

/** The outcome of reading what a project was given and has used. */
export type ProjectEntitlementsOutcome =
  { type: 'success'; entitlements: ProjectEntitlements } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of suspending an account. `protected-election`: asked to spare protected elections, and a project of the account that is not archived has one now. The account is not suspended. */
export type SuspendAccountOutcome = OperatorWriteOutcome | { type: 'protected-election' };

/** The outcome of asking whether a subdomain is free. `forbidden`: the caller does not hold `account.manage_projects` on the account. */
export type SubdomainAvailabilityOutcome =
  { type: 'success'; availability: SubdomainAvailability } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of adding a subdomain: `success` with the host. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. */
export type AddProjectSubdomainOutcome = { type: 'success'; host: string } | { type: 'not-found' } | SubdomainRefusal;

/** The outcome of making a host the primary one or removing it. `not-changed`: the project has no such host, or the caller may not change it. `primary-host`: the primary host is removed only after another is made primary, or as the project's last. */
export type ProjectHostOutcome =
  { type: 'success' } | { type: 'not-changed' } | { type: 'primary-host' } | { type: 'failure' };
