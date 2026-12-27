/** The options, queries and outcomes of `SupabaseAccountAdminWriter`. */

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
  SubdomainAvailability
} from '@openvaa/app-shared';
import type { AdminRpcRefusal } from './adminRpcOutcome';

export type { SubdomainAvailability } from '@openvaa/app-shared';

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

/** What one key gives a project on top of its plan. An extra on a limit that the plan does not name has no effect, and `getProjectEntitlements` does not list it. */
export interface ProjectExtras {
  /** What is added to the plan's numbers, by key. */
  limits: Readonly<Record<string, number>>;
  /** What is added to the plan's features. */
  features: ReadonlyArray<string>;
}

/** The outcome of reading every plan. */
export type PlansOutcome = { type: 'success'; plans: Array<Plan> } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of reading what a project was given and has used. */
export type ProjectEntitlementsOutcome =
  { type: 'success'; entitlements: ProjectEntitlements } | { type: 'forbidden' } | { type: 'failure' };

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
  { type: 'success'; page: ProjectHistoryPage } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of reading one page of the news of projects. A caller who manages no account's projects reads an empty page. */
export type ProjectNewsOutcome = { type: 'success'; page: ProjectNewsPage } | { type: 'failure' };

/** The outcome of reading the published templates. `forbidden`: the caller administers no project. */
export type ProjectTemplatesOutcome =
  { type: 'success'; templates: ProjectTemplates } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of reading one template. `not-found`: the project publishes none. `forbidden`: the caller administers no project. */
export type ProjectTemplateOutcome =
  { type: 'success'; template: ProjectTemplate } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/**
 * The refusals of a new project. `invalid`: an argument the function does not take, or a row a CHECK constraint other than the locales check refuses. `invalid-label`, `reserved-label`, `no-tenant-zone` and `host-taken` refuse the subdomain: no DNS label, one the deployment reserves, a deployment without a tenant zone, a host another project holds. `invalid-locales`: the default or a listed locale is outside this deployment's pool, `supportedLocales`, or the list is empty, repeats a code or leaves out the default; a locale outside the pool is refused before any request. `project-limit`: the account already holds as many projects as it may.
 */
export type NewProjectRefusal = SubdomainRefusal | { type: 'invalid-locales' } | { type: 'project-limit' };

/** The refusals of a subdomain, as {@link NewProjectRefusal} describes them. */
export type SubdomainRefusal =
  | { type: 'invalid-label' }
  | { type: 'reserved-label' }
  | { type: 'no-tenant-zone' }
  | { type: 'host-taken' }
  | AdminRpcRefusal;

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

/** The outcome of creating an account, after which a refusal leaves nothing behind. `forbidden`: the caller is no global admin. `invalid`: a blank name, or a limit or feature keyword the database does not take. */
export type CreateAccountOutcome = { type: 'success'; accountId: string } | AdminRpcRefusal;

/** The outcome of renaming an account or a project. `not-changed`: no such row, or not one the caller may rename. `invalid`: a blank name. */
export type RenameOutcome = { type: 'success' } | { type: 'not-changed' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of deleting a project. `not-deleted`: no such project, or not one the caller may delete. */
export type DeleteProjectOutcome = { type: 'success' } | { type: 'not-deleted' } | { type: 'failure' };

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
export type AccountPeopleOutcome = { type: 'success'; people: AccountPeople } | AdminRpcRefusal;

/** The outcome of inviting an address to administer an account. `duplicate`: the address administers the account or is invited to already. `forbidden`: the caller does not hold `account.manage_admins` on the account. `not-found`: no such account, told only to a global admin. `invalid`: an address no invitation can go to. */
export type InviteAccountAdminOutcome =
  { type: 'success'; invitationId: string } | { type: 'duplicate' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of deleting an open invitation to administer an account. `not-found`: the account has no such open invitation. */
export type DeleteAccountInvitationOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of removing an admin of an account. `not-found`: the account has no such admin. `own-authority`: the grant is what authorises the caller to remove admins, and it is kept. */
export type RevokeAccountAdminOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRpcRefusal;

/** The outcome of a write that only a global admin may make. `forbidden`: the caller is none. `not-found`: the account, project, plan or template named does not exist. */
export type OperatorWriteOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of suspending an account. `protected-election`: asked to spare protected elections, and a project of the account that is not archived has one now. The account is not suspended. */
export type SuspendAccountOutcome = OperatorWriteOutcome | { type: 'protected-election' };

/** The outcome of setting a project's extras. `no-plan`: the project was given no plan, so it has no limits an extra could add to. */
export type SetProjectExtrasOutcome = OperatorWriteOutcome | { type: 'no-plan' };

/** The outcome of adding a subdomain: `success` with the host. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. */
export type AddProjectSubdomainOutcome = { type: 'success'; host: string } | { type: 'not-found' } | SubdomainRefusal;

/** The outcome of asking whether a subdomain is free. `forbidden`: the caller does not hold `account.manage_projects` on the account. */
export type SubdomainAvailabilityOutcome =
  { type: 'success'; availability: SubdomainAvailability } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of having an invitation to the Admin App mailed. `limited`: a limit on how often mails are sent held it back, so it can be asked for again later. `inactive`: the account is suspended, and none is mailed until it no longer is. `not-sent`: the caller may not have it mailed, or the mail could not be sent. */
export type MailAdminInvitationOutcome =
  { type: 'success' } | { type: 'limited' } | { type: 'inactive' } | { type: 'not-sent' };

/** The outcome of making a host the primary one or removing it. `not-changed`: the project has no such host, or the caller may not change it. `primary-host`: the primary host is removed only after another is made primary, or as the project's last. */
export type ProjectHostOutcome =
  { type: 'success' } | { type: 'not-changed' } | { type: 'primary-host' } | { type: 'failure' };
