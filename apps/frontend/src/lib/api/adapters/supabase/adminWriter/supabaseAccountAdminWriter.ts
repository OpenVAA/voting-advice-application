import {
  AccountPeopleSchema,
  AccountSetUpReplySchema,
  AccountsPageSchema,
  log,
  PlansSchema,
  ProjectEntitlementsSchema,
  ProjectHistoryPageSchema,
  ProjectNewsPageSchema,
  ProjectsOverviewPageSchema,
  ProjectTemplateSchema,
  ProjectTemplatesSchema
} from '@openvaa/app-shared';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { isPlaceholderAddress } from '#lib/contestant/utils/identityProviderAccount.ts';
import { isPoolLocale } from '#lib/i18n/index.ts';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import { REFUSAL_CODES } from '../utils/refusalCodes';
import type {
  AccountPeople,
  AccountsPage,
  Plan,
  PROJECT_STATUSES,
  ProjectEntitlements,
  ProjectHistoryPage,
  ProjectNewsPage,
  ProjectsOverviewPage,
  ProjectTemplate,
  ProjectTemplates
} from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { DataWriterConfig } from '../supabaseAdapter.type';
import type { AdminRpcRefusal } from './adminRpcOutcome';

/** The CHECK of `projects` that refuses a locale list: empty, with a repeat or a malformed code, or without the default locale. */
const LOCALES_CHECK = 'projects_locales_check';

/** The rows of one page of the accounts and of the projects overview. */
export const ACCOUNTS_PAGE_SIZE = 50;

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

/** What a project has on top of its plan. */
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
  status?: (typeof PROJECT_STATUSES)[number];
  /** Part of the project's name, its account's name or one of its hosts. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The outcome of reading one page of the projects overview. A caller who administers no project reads an empty page. */
export type ProjectsOverviewOutcome = { type: 'success'; page: ProjectsOverviewPage } | { type: 'failure' };

/** The entries of one page of a project's history. */
export const PROJECT_HISTORY_PAGE_SIZE = 25;

/** The outcome of reading one page of a project's history. `forbidden`: the caller does not hold `project.manage_editors` on the project. `not-found`: no such project, told only to a global admin. */
export type ProjectHistoryOutcome =
  { type: 'success'; page: ProjectHistoryPage } | { type: 'not-found' } | AdminRpcRefusal;

/** The entries of one page of the news of projects. */
export const PROJECT_NEWS_PAGE_SIZE = 20;

/** The outcome of reading one page of the news of projects. A caller who manages no account's projects reads an empty page. */
export type ProjectNewsOutcome = { type: 'success'; page: ProjectNewsPage } | { type: 'failure' };

/** The outcome of reading the published templates. `forbidden`: the caller administers no project. */
export type ProjectTemplatesOutcome = { type: 'success'; templates: ProjectTemplates } | AdminRpcRefusal;

/** The outcome of reading one template. `not-found`: the project publishes none. */
export type ProjectTemplateOutcome =
  { type: 'success'; template: ProjectTemplate } | { type: 'not-found' } | AdminRpcRefusal;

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

/** The outcome of creating an account. `forbidden`: the caller is no global admin. `invalid`: a blank name. */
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

/** The outcome of withdrawing an invitation to administer an account. `not-found`: the account has no such open invitation. */
export type WithdrawAccountInvitationOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of removing an admin of an account. `not-found`: the account has no such admin. `own-authority`: the grant is what authorises the caller to remove admins, and it is kept. */
export type RevokeAccountAdminOutcome =
  { type: 'success' } | { type: 'not-found' } | { type: 'own-authority' } | AdminRpcRefusal;

/** The outcome of an operator's write of an account's limits or suspensions. `forbidden`: the caller is no global admin. */
export type AccountOperationOutcome = { type: 'success' } | { type: 'not-found' } | AdminRpcRefusal;

/** The outcome of adding a subdomain: `success` with the host. `forbidden`: the caller does not hold `account.manage_projects` on the project's account. `not-found`: no such project, told only to a caller whose authority reaches every account. */
export type AddProjectSubdomainOutcome = { type: 'success'; host: string } | { type: 'not-found' } | SubdomainRefusal;

/** Whether a label is free under the deployment's tenant zone: `available`, `taken` by another project, `reserved` or `invalid`, or `no-zone` on a deployment without one. */
export type SubdomainAvailability = 'available' | 'taken' | 'reserved' | 'invalid' | 'no-zone';

/** The outcome of asking whether a subdomain is free. `forbidden`: the caller does not hold `account.manage_projects` on the account. */
export type SubdomainAvailabilityOutcome =
  { type: 'success'; availability: SubdomainAvailability } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of having an invitation to the Admin App mailed. `not-sent`: the caller may not have it mailed, it was mailed within the last minute, or the mail could not be sent. */
export type MailAdminInvitationOutcome = { type: 'success' } | { type: 'not-sent' };

/** The outcome of making a host the primary one or removing it. `not-changed`: the project has no such host, or the caller may not change it. `primary-host`: the primary host is removed only after another is made primary, or as the project's last. */
export type ProjectHostOutcome =
  { type: 'success' } | { type: 'not-changed' } | { type: 'primary-host' } | { type: 'failure' };

/**
 * Supabase implementation of the operations on accounts and on the projects of many of them, the part of the admin writer `SupabaseProjectAdminWriter` extends.
 *
 * Every method acts on the account or the project it is given and none on this adapter's project. What the caller may do is the database's to decide.
 */
export class SupabaseAccountAdminWriter extends supabaseAdapterMixin(UniversalAdapter) {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in. Its project may be `null`, since no method here reads one.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: DataWriterConfig) {
    super(config);
  }

  /**
   * One page of the accounts the caller manages, by name, with their limits, suspensions and project counts, whether the caller operates the deployment and the zone its subdomains lie under.
   * @param query - The filters and the page.
   */
  async listAccounts({ accountId, q, page }: AccountsQuery): Promise<AccountsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_accounts', {
      ...(accountId === undefined ? {} : { p_account_id: accountId }),
      ...(q === undefined ? {} : { p_search: q }),
      p_offset: pageOffset(page, ACCOUNTS_PAGE_SIZE),
      p_limit: ACCOUNTS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_accounts', error.code);
      return { type: 'failure' };
    }
    const parsed = AccountsPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_accounts', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * One page of the projects the caller administers, by name, with their account, status, suspensions, features and hosts.
   * @param query - The filters and the page.
   */
  async listProjectsOverview({
    projectId,
    accountId,
    status,
    q,
    page
  }: ProjectsOverviewQuery): Promise<ProjectsOverviewOutcome> {
    const { data, error } = await this.supabase.rpc('admin_projects', {
      ...(projectId === undefined ? {} : { p_project_id: projectId }),
      ...(accountId === undefined ? {} : { p_account_id: accountId }),
      ...(status === undefined ? {} : { p_status: status }),
      ...(q === undefined ? {} : { p_search: q }),
      p_offset: pageOffset(page, ACCOUNTS_PAGE_SIZE),
      p_limit: ACCOUNTS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_projects', error.code);
      return { type: 'failure' };
    }
    const parsed = ProjectsOverviewPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_projects', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * One page of what was done to the project named, its people, hosts and settings, newest first.
   * @param projectId - The project.
   * @param page - The page, from 1.
   */
  async listProjectHistory(projectId: string, page: number): Promise<ProjectHistoryOutcome> {
    const { data, error } = await this.supabase.rpc('admin_project_history', {
      p_project_id: projectId,
      p_offset: pageOffset(page, PROJECT_HISTORY_PAGE_SIZE),
      p_limit: PROJECT_HISTORY_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_project_history', error.code);
      return rpcRefusalOf(error, ['notFound', 'forbidden', 'invalid']);
    }
    const parsed = ProjectHistoryPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_project_history', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /**
   * One page of what is new among the projects whose accounts the caller manages, newest first: each project's creation and its first opening to voters.
   * @param page - The page, from 1.
   */
  async listProjectNews(page: number): Promise<ProjectNewsOutcome> {
    const { data, error } = await this.supabase.rpc('admin_project_news', {
      p_offset: pageOffset(page, PROJECT_NEWS_PAGE_SIZE),
      p_limit: PROJECT_NEWS_PAGE_SIZE
    });
    if (error) {
      reportRpcFailure('admin_project_news', error.code);
      return { type: 'failure' };
    }
    const parsed = ProjectNewsPageSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_project_news', parsed.error);
    return { type: 'success', page: parsed.data };
  }

  /** The published templates by name, without their content. */
  async listProjectTemplates(): Promise<ProjectTemplatesOutcome> {
    const { data, error } = await this.supabase.rpc('project_templates');
    if (error) {
      reportRpcFailure('project_templates', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    const parsed = ProjectTemplatesSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('project_templates', parsed.error);
    return { type: 'success', templates: parsed.data };
  }

  /**
   * The content of the template the project named publishes, which any administrator may read and copy from.
   * @param projectId - The project.
   */
  async getProjectTemplate(projectId: string): Promise<ProjectTemplateOutcome> {
    const { data, error } = await this.supabase.rpc('project_template', { p_project_id: projectId });
    if (error) {
      reportRpcFailure('project_template', error.code);
      return rpcRefusalOf(error, ['notFound', 'forbidden']);
    }
    const parsed = ProjectTemplateSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('project_template', parsed.error);
    return { type: 'success', template: parsed.data };
  }

  /**
   * Publish content as the template of the project named, in place of what it published before. For a global admin alone.
   * @param projectId - The project.
   * @param description - What the template holds, in at most 1000 characters.
   * @param template - The content and the version of its format.
   */
  async writeProjectTemplate(
    projectId: string,
    description: string,
    { version, content }: ProjectTemplate
  ): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('publish_project_template', {
      p_project_id: projectId,
      p_description: description,
      p_version: version,
      p_content: content as Json
    });
    return accountOperationOutcomeOf('publish_project_template', error);
  }

  /**
   * Publish the template of the project named no longer. Projects made from it keep what they copied.
   * @param projectId - The project.
   */
  async withdrawProjectTemplate(projectId: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('withdraw_project_template', { p_project_id: projectId });
    return accountOperationOutcomeOf('withdraw_project_template', error);
  }

  /**
   * Create an account with its limits, its first project, closed to voters, and the invitations of the project's and the account's first admins, all or nothing. Nothing is mailed.
   * @param options - The key and what is created.
   */
  async setUpAccount({
    key,
    accountName,
    projectName,
    defaultLocale,
    locales,
    subdomain,
    adminEmail,
    accountAdminEmail,
    limits
  }: SetUpAccountOptions): Promise<SetUpAccountOutcome> {
    if (!isValidLocaleSubset(locales ?? null, defaultLocale)) return { type: 'invalid-locales' };
    const { data, error } = await this.supabase.rpc('set_up_account', {
      p_key: key,
      p_account_name: accountName,
      p_project_name: projectName,
      p_default_locale: defaultLocale,
      ...(adminEmail === undefined ? {} : { p_admin_email: adminEmail }),
      ...(accountAdminEmail === undefined ? {} : { p_account_admin_email: accountAdminEmail }),
      ...(locales === undefined ? {} : { p_locales: locales }),
      ...(subdomain === undefined ? {} : { p_subdomain: subdomain }),
      ...(limits?.maxProjects == null ? {} : { p_max_projects: limits.maxProjects }),
      ...(limits?.allowedFeatures == null ? {} : { p_allowed_features: [...limits.allowedFeatures] }),
      ...(limits?.maxArchivedProjects == null ? {} : { p_max_archived_projects: limits.maxArchivedProjects }),
      ...(limits?.maxStorageBytes == null ? {} : { p_max_storage_bytes: limits.maxStorageBytes }),
      ...(limits?.maxDailyMails == null ? {} : { p_max_daily_mails: limits.maxDailyMails })
    });
    if (error) {
      reportRpcFailure('set_up_account', error.code);
      const refusal = rpcRefusalOf(error, ['keyReused']);
      return refusal.type === 'key-reused' ? refusal : newProjectRefusalOf(error);
    }
    const parsed = AccountSetUpReplySchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('set_up_account', parsed.error);
    const { account_id, project_id, invitation_id, account_invitation_id, created } = parsed.data;
    return {
      type: 'success',
      accountId: account_id,
      projectId: project_id,
      invitationId: invitation_id,
      accountInvitationId: account_invitation_id,
      created
    };
  }

  /**
   * Create an empty account.
   * @param name - The account's name.
   */
  async createAccount(name: string): Promise<CreateAccountOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const { data, error } = await this.supabase.from('accounts').insert({ name: name.trim() }).select('id').single();
    if (error) {
      reportRpcFailure('accounts.insert', error.code);
      return rpcRefusalOf(error, ['forbidden', 'checkViolation']);
    }
    return { type: 'success', accountId: data.id };
  }

  /**
   * Create a project in an account. The project is created closed to voters.
   *
   * The locales are checked against this deployment's pool, `supportedLocales`, before any request: the database checks only the shape of a code.
   * @param options - The account, the name, the locales and the subdomain.
   * @returns `success` with the new project's id, `forbidden`, `not-found`, `invalid`, `invalid-label`, `reserved-label`, `no-tenant-zone`, `host-taken`, `invalid-locales`, `project-limit` or a failure.
   */
  async createProject({
    accountId,
    name,
    defaultLocale,
    locales,
    subdomain
  }: CreateProjectOptions): Promise<CreateProjectOutcome> {
    if (!isValidLocaleSubset(locales ?? null, defaultLocale)) return { type: 'invalid-locales' };
    const { data, error } = await this.supabase.rpc('create_project', {
      p_account_id: accountId,
      p_name: name,
      p_default_locale: defaultLocale,
      ...(locales === undefined ? {} : { p_locales: locales }),
      ...(subdomain === undefined ? {} : { p_subdomain: subdomain })
    });
    if (error) {
      reportRpcFailure('create_project', error.code);
      const refusal = rpcRefusalOf(error, ['notFound']);
      return refusal.type === 'not-found' ? refusal : newProjectRefusalOf(error);
    }
    if (typeof data !== 'string') {
      reportRpcFailure('create_project', 'reply');
      return { type: 'failure' };
    }
    return { type: 'success', projectId: data };
  }

  /**
   * Who administers an account: its own admins and the open invitations to become one, each oldest first. Global admins, who reach every account, are not listed.
   * @param accountId - The account.
   */
  async listAccountPeople(accountId: string): Promise<AccountPeopleOutcome> {
    const { data, error } = await this.supabase.rpc('admin_account_people', { p_account_id: accountId });
    if (error) {
      reportRpcFailure('admin_account_people', error.code);
      return rpcRefusalOf(error, ['forbidden', 'invalid']);
    }
    const parsed = AccountPeopleSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_account_people', parsed.error);
    return { type: 'success', people: parsed.data };
  }

  /**
   * Invite an address to administer an account. Nothing is mailed before {@link mailAdminInvitation} is called: the invited person asks for a sign-in link in the Admin App, and becomes an admin when they sign in.
   * @param accountId - The account.
   * @param email - The address.
   */
  async inviteAccountAdmin(accountId: string, email: string): Promise<InviteAccountAdminOutcome> {
    const address = email.trim().toLowerCase();
    if (!isInvitableAddress(address)) return { type: 'invalid' };
    const { data, error } = await this.supabase.rpc('invite_account_admin', {
      p_account_id: accountId,
      p_email: address
    });
    if (error) {
      reportRpcFailure('invite_account_admin', error.code);
      return rpcRefusalOf(error, ['duplicate', 'notFound', 'forbidden', 'invalid']);
    }
    return { type: 'success', invitationId: data };
  }

  /**
   * Mail an open invitation to an account, or to a project as its editor or admin, to the invited address. The mail names what the invitation is to and links to the Admin App's page where a sign-in link is asked for, so it works for as long as the invitation does.
   * @param invitationId - The invitation.
   * @param locale - The language of the mail.
   */
  async mailAdminInvitation(invitationId: string, locale: string): Promise<MailAdminInvitationOutcome> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.supabase.functions.invoke('account-access', {
        body: { operation: 'mail-admin-invitation', invitation_id: invitationId, locale }
      })
    );
    if (error) log.warn('An invitation to the Admin App could not be mailed.', { err: error });
    return { type: !error && data?.result === 'sent' ? 'success' : 'not-sent' };
  }

  /**
   * Withdraw an open invitation to administer an account.
   * @param accountId - The account.
   * @param invitationId - The invitation.
   */
  async withdrawAccountInvitation(accountId: string, invitationId: string): Promise<WithdrawAccountInvitationOutcome> {
    const { error } = await this.supabase.rpc('withdraw_account_invitation', {
      p_account_id: accountId,
      p_invitation_id: invitationId
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('withdraw_account_invitation', error.code);
    return rpcRefusalOf(error, ['notFound', 'forbidden', 'invalid']);
  }

  /**
   * Take an admin grant on an account away, never the one that authorises the caller.
   * @param accountId - The account.
   * @param grantId - The grant.
   */
  async revokeAccountAdmin(accountId: string, grantId: string): Promise<RevokeAccountAdminOutcome> {
    const { error } = await this.supabase.rpc('revoke_account_admin', {
      p_account_id: accountId,
      p_grant_id: grantId
    });
    if (!error) return { type: 'success' };
    reportRpcFailure('revoke_account_admin', error.code);
    return rpcRefusalOf(error, ['notFound', 'ownAuthority', 'forbidden', 'invalid']);
  }

  /**
   * Rename an account.
   * @param accountId - The account.
   * @param name - The new name.
   */
  async renameAccount(accountId: string, name: string): Promise<RenameOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const { data, error } = await this.supabase
      .from('accounts')
      .update({ name: name.trim() })
      .eq('id', accountId)
      .select('id');
    return renameOutcomeOf('accounts.update', data, error);
  }

  /**
   * Rename the project named.
   * @param projectId - The project.
   * @param name - The new name.
   */
  async renameProject(projectId: string, name: string): Promise<RenameOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const { data, error } = await this.supabase
      .from('projects')
      .update({ name: name.trim() })
      .eq('id', projectId)
      .select('id');
    return renameOutcomeOf('projects.update', data, error);
  }

  /**
   * Delete the project named with everything in it, which cannot be undone.
   * @param projectId - The project.
   */
  async deleteProject(projectId: string): Promise<DeleteProjectOutcome> {
    const { data, error } = await this.supabase.from('projects').delete().eq('id', projectId).select('id');
    if (error) {
      reportRpcFailure('projects.delete', error.code);
      return { type: 'failure' };
    }
    return data.length === 1 ? { type: 'success' } : { type: 'not-deleted' };
  }

  /**
   * Set what an account may hold. Projects past a lowered limit stay as they are.
   * @param accountId - The account.
   * @param limits - Both limits, null for none.
   */
  async setAccountLimits(
    accountId: string,
    { maxProjects, maxArchivedProjects, maxStorageBytes, maxDailyMails, allowedFeatures }: AccountLimits
  ): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('set_account_limits', {
      p_account_id: accountId,
      p_max_projects: maxProjects,
      p_allowed_features: allowedFeatures === null ? null : [...allowedFeatures],
      p_max_archived_projects: maxArchivedProjects,
      p_max_storage_bytes: maxStorageBytes,
      p_max_daily_mails: maxDailyMails
    });
    return accountOperationOutcomeOf('set_account_limits', error);
  }

  /** Every plan, for whoever operates the deployment. */
  async listPlans(): Promise<PlansOutcome> {
    const { data, error } = await this.supabase.rpc('plans');
    if (error) {
      reportRpcFailure('plans', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    const parsed = PlansSchema.safeParse(data);
    return parsed.success ? { type: 'success', plans: parsed.data } : reportAnswerFailure('plans', parsed.error);
  }

  /**
   * Write the plan of a key, a new one or in place of the old one. Projects that were given it keep their copy until {@link setProjectPlan} gives it to them again.
   * @param plan - The plan. As the default, it takes the place of the present default, which new projects get.
   */
  async savePlan({
    key,
    name,
    limits,
    features,
    is_default
  }: Omit<Plan, 'projects'>): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('save_plan', {
      p_key: key,
      p_name: name,
      p_limits: limits,
      p_features: features,
      p_is_default: is_default
    });
    return accountOperationOutcomeOf('save_plan', error);
  }

  /**
   * Delete a plan. Projects that were given it keep what they have.
   * @param key - The plan's key.
   */
  async deletePlan(key: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('delete_plan', { p_key: key });
    return accountOperationOutcomeOf('delete_plan', error);
  }

  /**
   * Give the project named a copy of a plan as it is now. What it has used and its extras stay.
   * @param projectId - The project.
   * @param planKey - The plan's key, or null to take every limit and the extras away.
   */
  async setProjectPlan(projectId: string, planKey: string | null): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('set_project_plan', { p_project_id: projectId, p_plan_key: planKey });
    return accountOperationOutcomeOf('set_project_plan', error);
  }

  /**
   * Set what the project named has on top of its plan, in place of its present extras. A project without a plan takes none.
   * @param projectId - The project.
   * @param extras - The extras.
   */
  async setProjectExtras(projectId: string, { limits, features }: ProjectExtras): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('set_project_extras', {
      p_project_id: projectId,
      p_limits: limits,
      p_features: [...features]
    });
    return accountOperationOutcomeOf('set_project_extras', error);
  }

  /**
   * What the project named was given and what it has used, for whoever may edit its settings.
   * @param projectId - The project.
   */
  async getProjectEntitlements(projectId: string): Promise<ProjectEntitlementsOutcome> {
    const { data, error } = await this.supabase.rpc('project_entitlements', { p_project_id: projectId });
    if (error) {
      reportRpcFailure('project_entitlements', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    const parsed = ProjectEntitlementsSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('project_entitlements', parsed.error);
    return { type: 'success', entitlements: parsed.data };
  }

  /**
   * Suspend an account, and with it every project it holds, for one reason. A reason already given changes nothing.
   * @param accountId - The account.
   * @param reason - A keyword of the caller's own: a lower-case letter and up to 31 lower-case letters, digits, `_` and `-`, other than `manual`.
   */
  async suspendAccount(accountId: string, reason: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('suspend_account', { p_account_id: accountId, p_reason: reason });
    return accountOperationOutcomeOf('suspend_account', error);
  }

  /**
   * Lift one reason an account is suspended. Its projects are active again once no reason of theirs or of the account is left.
   * @param accountId - The account.
   * @param reason - The reason.
   */
  async resumeAccount(accountId: string, reason: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('resume_account', { p_account_id: accountId, p_reason: reason });
    return accountOperationOutcomeOf('resume_account', error);
  }

  /**
   * Suspend the project named for one reason, which only {@link resumeProject} lifts.
   * @param projectId - The project.
   * @param reason - A keyword, as {@link suspendAccount} takes it.
   */
  async suspendProject(projectId: string, reason: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('suspend_project', { p_project_id: projectId, p_reason: reason });
    return accountOperationOutcomeOf('suspend_project', error);
  }

  /**
   * Lift one reason the project named is suspended.
   * @param projectId - The project.
   * @param reason - The reason.
   */
  async resumeProject(projectId: string, reason: string): Promise<AccountOperationOutcome> {
    const { error } = await this.supabase.rpc('resume_project', { p_project_id: projectId, p_reason: reason });
    return accountOperationOutcomeOf('resume_project', error);
  }

  /**
   * Whether a project of an account could take a subdomain now. It holds nothing: the write decides.
   * @param accountId - The account.
   * @param subdomain - The host's label.
   */
  async getSubdomainAvailability(accountId: string, subdomain: string): Promise<SubdomainAvailabilityOutcome> {
    const { data, error } = await this.supabase.rpc('subdomain_availability', {
      p_account_id: accountId,
      p_subdomain: subdomain
    });
    if (!error) return { type: 'success', availability: data as SubdomainAvailability };
    reportRpcFailure('subdomain_availability', error.code);
    return { type: error.code === REFUSAL_CODES.forbidden ? 'forbidden' : 'failure' };
  }

  /**
   * Give the project named one more host under the deployment's tenant zone. A project's first host is its primary one.
   * @param projectId - The project.
   * @param subdomain - The host's label.
   */
  async addProjectSubdomain(projectId: string, subdomain: string): Promise<AddProjectSubdomainOutcome> {
    const { data, error } = await this.supabase.rpc('add_project_subdomain', {
      p_project_id: projectId,
      p_subdomain: subdomain
    });
    if (error) {
      reportRpcFailure('add_project_subdomain', error.code);
      const refusal = rpcRefusalOf(error, ['notFound']);
      return refusal.type === 'not-found' ? refusal : subdomainRefusalOf(error);
    }
    return { type: 'success', host: data };
  }

  /**
   * Make one of a project's hosts its primary one, which its own links use.
   * @param projectId - The project.
   * @param host - The host.
   */
  async setPrimaryProjectHost(projectId: string, host: string): Promise<ProjectHostOutcome> {
    const { data, error } = await this.supabase
      .from('project_domains')
      .update({ is_primary: true })
      .eq('project_id', projectId)
      .eq('host', host)
      .select('host');
    return hostOutcomeOf('project_domains.update', data, error);
  }

  /**
   * Remove one of a project's hosts, which stops serving the project.
   * @param projectId - The project.
   * @param host - The host.
   */
  async removeProjectHost(projectId: string, host: string): Promise<ProjectHostOutcome> {
    const { data, error } = await this.supabase
      .from('project_domains')
      .delete()
      .eq('project_id', projectId)
      .eq('host', host)
      .select('host');
    return hostOutcomeOf('project_domains.delete', data, error);
  }
}

/** An error of a call, as PostgREST answers it. */
type CallError = { code?: string; message?: string; details?: string | null };

/**
 * The offset of a page of a list.
 * @param page - The page, from 1; anything below is the first.
 * @param pageSize - The rows of one page.
 * @returns The offset.
 */
export function pageOffset(page: number, pageSize: number): number {
  return (Math.max(1, Math.trunc(page)) - 1) * pageSize;
}

/** A locale subset a method may send to `set_up_account`, `create_project` or `set_project_locales`: a default of the pool and, when a list is given, a non-empty list of pool locales without a repeat that holds the default. */
export function isValidLocaleSubset(locales: ReadonlyArray<string> | null, defaultLocale: string): boolean {
  if (!isPoolLocale(defaultLocale)) return false;
  if (locales === null) return true;
  return (
    locales.length > 0 &&
    new Set(locales).size === locales.length &&
    locales.every(isPoolLocale) &&
    locales.includes(defaultLocale)
  );
}

/** The refusal of a subdomain a failed write's error means, or one of the refusals every admin write can answer. */
function subdomainRefusalOf(error: CallError): SubdomainRefusal {
  switch (error.code) {
    case REFUSAL_CODES.invalidLabel:
      return { type: 'invalid-label' };
    case REFUSAL_CODES.reservedLabel:
      return { type: 'reserved-label' };
    case REFUSAL_CODES.noTenantZone:
      return { type: 'no-tenant-zone' };
    case REFUSAL_CODES.duplicate:
      return { type: 'host-taken' };
    default:
      return rpcRefusalOf(error, ['forbidden', 'invalid', 'checkViolation']);
  }
}

/** The refusal of a new project a failed write's error means. */
export function newProjectRefusalOf(error: CallError): NewProjectRefusal {
  if (error.code === REFUSAL_CODES.projectLimit) return { type: 'project-limit' };
  if (error.code === REFUSAL_CODES.checkViolation && namesConstraint(error, LOCALES_CHECK))
    return { type: 'invalid-locales' };
  return subdomainRefusalOf(error);
}

/**
 * Whether a PostgREST error names one constraint, in its message or its details, where PostgreSQL puts the name of a violated constraint.
 * @param error - The error.
 * @param constraint - The constraint's name.
 */
function namesConstraint(error: CallError, constraint: string): boolean {
  return [error.message, error.details].some((text) => typeof text === 'string' && text.includes(`"${constraint}"`));
}

/** The outcome of an operator's RPC, whose reply is empty. */
function accountOperationOutcomeOf(call: string, error: CallError | null): AccountOperationOutcome {
  if (!error) return { type: 'success' };
  reportRpcFailure(call, error.code);
  return rpcRefusalOf(error, ['notFound', 'forbidden', 'invalid', 'checkViolation']);
}

/** The outcome of a write of one row's name, which row-level security answers with no row when the caller may not make it. */
function renameOutcomeOf(call: string, rows: ReadonlyArray<unknown> | null, error: CallError | null): RenameOutcome {
  if (error) {
    reportRpcFailure(call, error.code);
    return rpcRefusalOf(error, ['checkViolation']);
  }
  return rows?.length === 1 ? { type: 'success' } : { type: 'not-changed' };
}

/** The outcome of a write of one host, as {@link renameOutcomeOf} reads it. */
function hostOutcomeOf(call: string, rows: ReadonlyArray<unknown> | null, error: CallError | null): ProjectHostOutcome {
  if (error) {
    reportRpcFailure(call, error.code);
    return rpcRefusalOf(error, ['primaryHost']);
  }
  return rows?.length === 1 ? { type: 'success' } : { type: 'not-changed' };
}

/** An address an invitation can go to: one `@`, no whitespace and a dot after the `@`, as `admin_create_invitation` in `507-admin-contestant-rpcs.sql` requires, and not a bank-authenticated account's placeholder, as {@link isPlaceholderAddress} tells it. */
export function isInvitableAddress(address: string): boolean {
  return !isPlaceholderAddress(address) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);
}
