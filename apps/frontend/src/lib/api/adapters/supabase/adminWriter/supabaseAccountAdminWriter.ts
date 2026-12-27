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
  ProjectTemplatesSchema,
  SubdomainAvailabilitySchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import {
  checkedAnswer,
  emptyReplyOutcome,
  reportAnswerFailure,
  reportRpcFailure,
  rowWriteOutcome,
  rpcRefusalOf
} from './adminRpcOutcome';
import { isInvitableAddress, isValidLocaleSubset, pageOffset } from './adminWriteChecks';
import { httpStatusOf } from './contestantAdminFunction';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import { isRefusal } from '../utils/refusalCodes';
import type { Plan, ProjectTemplate } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { DataWriterConfig } from '../supabaseAdapter.type';
import type {
  AccountLimits,
  AccountPeopleOutcome,
  AccountsOutcome,
  AccountsQuery,
  AddProjectSubdomainOutcome,
  CreateAccountOutcome,
  CreateProjectOptions,
  CreateProjectOutcome,
  DeleteAccountInvitationOutcome,
  DeleteProjectOutcome,
  InviteAccountAdminOutcome,
  MailAdminInvitationOutcome,
  NewProjectRefusal,
  OperatorWriteOutcome,
  PlansOutcome,
  ProjectEntitlementsOutcome,
  ProjectExtras,
  ProjectHistoryOutcome,
  ProjectHostOutcome,
  ProjectNewsOutcome,
  ProjectsOverviewOutcome,
  ProjectsOverviewQuery,
  ProjectTemplateOutcome,
  ProjectTemplatesOutcome,
  RenameOutcome,
  RevokeAccountAdminOutcome,
  SetProjectExtrasOutcome,
  SetUpAccountOptions,
  SetUpAccountOutcome,
  SubdomainAvailabilityOutcome,
  SubdomainRefusal,
  SuspendAccountOutcome
} from './accountAdminOutcomes';
import type { OutcomeRefusalKey, RefusalType } from './adminRpcOutcome';

/** The CHECK of `projects` that refuses a locale list: empty, with a repeat or a malformed code, or without the default locale. */
const LOCALES_CHECK = 'projects_locales_check';

/** The refusals of every write that only a global admin may make. */
const OPERATOR_REFUSALS = ['notFound', 'forbidden', 'invalid', 'checkViolation'] as const;

/** The rows of one page of the accounts and of the projects overview. */
export const ACCOUNTS_PAGE_SIZE = 50;

/** The entries of one page of a project's history. */
export const PROJECT_HISTORY_PAGE_SIZE = 25;

/** The entries of one page of the news of projects. */
export const PROJECT_NEWS_PAGE_SIZE = 20;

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
    const reply = await this.supabase.rpc('admin_accounts', {
      ...(accountId === undefined ? {} : { p_account_id: accountId }),
      ...(q === undefined ? {} : { p_search: q }),
      p_offset: pageOffset(page, ACCOUNTS_PAGE_SIZE),
      p_limit: ACCOUNTS_PAGE_SIZE
    });
    const read = checkedAnswer('admin_accounts', reply, AccountsPageSchema);
    return read.type === 'success' ? { type: 'success', page: read.value } : read;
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
    const reply = await this.supabase.rpc('admin_projects', {
      ...(projectId === undefined ? {} : { p_project_id: projectId }),
      ...(accountId === undefined ? {} : { p_account_id: accountId }),
      ...(status === undefined ? {} : { p_status: status }),
      ...(q === undefined ? {} : { p_search: q }),
      p_offset: pageOffset(page, ACCOUNTS_PAGE_SIZE),
      p_limit: ACCOUNTS_PAGE_SIZE
    });
    const read = checkedAnswer('admin_projects', reply, ProjectsOverviewPageSchema);
    return read.type === 'success' ? { type: 'success', page: read.value } : read;
  }

  /**
   * One page of what was done to the project named, its people, hosts and settings, newest first.
   * @param projectId - The project.
   * @param page - The page, from 1.
   */
  async listProjectHistory(projectId: string, page: number): Promise<ProjectHistoryOutcome> {
    const reply = await this.supabase.rpc('admin_project_history', {
      p_project_id: projectId,
      p_offset: pageOffset(page, PROJECT_HISTORY_PAGE_SIZE),
      p_limit: PROJECT_HISTORY_PAGE_SIZE
    });
    const read = checkedAnswer('admin_project_history', reply, ProjectHistoryPageSchema, [
      'notFound',
      'forbidden',
      'invalid'
    ]);
    return read.type === 'success' ? { type: 'success', page: read.value } : read;
  }

  /**
   * One page of what is new among the projects whose accounts the caller manages, newest first: each project's creation and its first opening to voters.
   * @param page - The page, from 1.
   */
  async listProjectNews(page: number): Promise<ProjectNewsOutcome> {
    const reply = await this.supabase.rpc('admin_project_news', {
      p_offset: pageOffset(page, PROJECT_NEWS_PAGE_SIZE),
      p_limit: PROJECT_NEWS_PAGE_SIZE
    });
    const read = checkedAnswer('admin_project_news', reply, ProjectNewsPageSchema);
    return read.type === 'success' ? { type: 'success', page: read.value } : read;
  }

  /** The published templates by name, without their content. */
  async listProjectTemplates(): Promise<ProjectTemplatesOutcome> {
    const reply = await this.supabase.rpc('project_templates');
    const read = checkedAnswer('project_templates', reply, ProjectTemplatesSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', templates: read.value } : read;
  }

  /**
   * The content of the template the project named publishes, which any administrator may read and copy from.
   * @param projectId - The project.
   */
  async getProjectTemplate(projectId: string): Promise<ProjectTemplateOutcome> {
    const reply = await this.supabase.rpc('project_template', { p_project_id: projectId });
    const read = checkedAnswer('project_template', reply, ProjectTemplateSchema, ['notFound', 'forbidden']);
    return read.type === 'success' ? { type: 'success', template: read.value } : read;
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
  ): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('publish_project_template', {
      p_project_id: projectId,
      p_description: description,
      p_version: version,
      p_content: content as Json
    });
    return operatorWriteOutcomeOf('publish_project_template', error);
  }

  /**
   * Publish the template of the project named no longer. Projects made from it keep what they copied.
   * @param projectId - The project.
   */
  async withdrawProjectTemplate(projectId: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('withdraw_project_template', { p_project_id: projectId });
    return operatorWriteOutcomeOf('withdraw_project_template', error);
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
      p_limits: limitsArgumentOf(limits),
      ...(limits?.allowedFeatures == null ? {} : { p_allowed_features: [...limits.allowedFeatures] })
    });
    if (error) {
      reportRpcFailure('set_up_account', error.code);
      return newProjectRefusalOf(error, ['keyReused']);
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
   * Create an account without a project, and set what it may hold in the same transaction: a refusal leaves no account behind.
   * @param name - The account's name.
   * @param limits - Every limit, null for none. An account made without them has no limits.
   */
  async createAccount(name: string, limits?: AccountLimits): Promise<CreateAccountOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const reply = await this.supabase.rpc('create_account', {
      p_name: name.trim(),
      p_limits: limitsArgumentOf(limits),
      ...(limits?.allowedFeatures == null ? {} : { p_allowed_features: [...limits.allowedFeatures] })
    });
    const created = checkedAnswer('create_account', reply, z.string(), ['forbidden', 'invalid', 'checkViolation']);
    return created.type === 'success' ? { type: 'success', accountId: created.value } : created;
  }

  /**
   * Create a project in an account. The project is created closed to voters.
   *
   * The locales are checked against this deployment's pool, `supportedLocales`, before any request, and by the database against its own copy of the pool, when the deployment stores one.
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
      return newProjectRefusalOf(error, ['notFound']);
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
    const reply = await this.supabase.rpc('admin_account_people', { p_account_id: accountId });
    const read = checkedAnswer('admin_account_people', reply, AccountPeopleSchema, ['forbidden', 'invalid']);
    return read.type === 'success' ? { type: 'success', people: read.value } : read;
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
   *
   * Only a signed-in caller who may invite may have it mailed, never the service role.
   * @param invitationId - The invitation.
   * @param locale - The language of the mail.
   */
  async mailAdminInvitation(invitationId: string, locale: string): Promise<MailAdminInvitationOutcome> {
    const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
      this.supabase.functions.invoke('account-access', {
        body: { operation: 'mail-admin-invitation', invitation_id: invitationId, locale }
      })
    );
    if (error) {
      log.warn('An invitation to the Admin App could not be mailed.', {
        operation: 'mail-admin-invitation',
        status: httpStatusOf(error)
      });
      return { type: 'not-sent' };
    }
    if (data?.result === 'limited' || data?.result === 'inactive') return { type: data.result };
    return { type: data?.result === 'sent' ? 'success' : 'not-sent' };
  }

  /**
   * Delete an open invitation to administer an account, which can then no longer be claimed.
   * @param accountId - The account.
   * @param invitationId - The invitation.
   */
  async deleteAccountInvitation(accountId: string, invitationId: string): Promise<DeleteAccountInvitationOutcome> {
    const { error } = await this.supabase.rpc('delete_account_invitation', {
      p_account_id: accountId,
      p_invitation_id: invitationId
    });
    return emptyReplyOutcome('delete_account_invitation', error, ['notFound', 'forbidden', 'invalid']);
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
    return emptyReplyOutcome('revoke_account_admin', error, ['notFound', 'ownAuthority', 'forbidden', 'invalid']);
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
    return rowWriteOutcome('accounts.update', data, error, ['checkViolation']);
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
    return rowWriteOutcome('projects.update', data, error, ['checkViolation']);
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
   * Set what an account may hold, in place of every limit it has. Projects past a lowered limit stay as they are.
   * @param accountId - The account.
   * @param limits - Every limit, null for none.
   */
  async setAccountLimits(accountId: string, limits: AccountLimits): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('set_account_limits', {
      p_account_id: accountId,
      p_limits: limitsArgumentOf(limits),
      p_allowed_features: limits.allowedFeatures === null ? null : [...limits.allowedFeatures]
    });
    return operatorWriteOutcomeOf('set_account_limits', error);
  }

  /** Every plan, for whoever operates the deployment. */
  async listPlans(): Promise<PlansOutcome> {
    const reply = await this.supabase.rpc('plans');
    const read = checkedAnswer('plans', reply, PlansSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', plans: read.value } : read;
  }

  /**
   * Write the plan of a key, a new one or in place of the old one. Projects that were given it keep their copy until {@link setProjectPlan} gives it to them again.
   * @param plan - The plan. As the default, it takes the place of the present default, which new projects get.
   */
  async savePlan({ key, name, limits, features, is_default }: Omit<Plan, 'projects'>): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('save_plan', {
      p_key: key,
      p_name: name,
      p_limits: limits,
      p_features: features,
      p_is_default: is_default
    });
    return operatorWriteOutcomeOf('save_plan', error);
  }

  /**
   * Delete a plan. Projects that were given it keep what they have.
   * @param key - The plan's key.
   */
  async deletePlan(key: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('delete_plan', { p_key: key });
    return operatorWriteOutcomeOf('delete_plan', error);
  }

  /**
   * Give the project named a copy of a plan as it is now. What it has used and its extras stay.
   *
   * A smaller plan deletes nothing. Contestants past its number stay and can be edited, but none is added. The visits already counted and the days since the original start count against it, so an app whose time is up closes at once, the Voter App not within the protected days. {@link getProjectEntitlements} tells `voters_close_at` and `contestants_close_at` after the change.
   * @param projectId - The project.
   * @param planKey - The plan's key, or null to take every limit and the extras of every key away.
   */
  async setProjectPlan(projectId: string, planKey: string | null): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('set_project_plan', { p_project_id: projectId, p_plan_key: planKey });
    return operatorWriteOutcomeOf('set_project_plan', error);
  }

  /**
   * Set what one key gives the project named on top of its plan, in place of what that key gave before. What other keys give stays, and the project has the sum of them all. A project without a plan takes none.
   * @param projectId - The project.
   * @param key - Who or what gives the extras, 1 to 200 characters of the caller's own, such as the id of a purchase. Each caller writes its own keys alone; `staff` is for what the deployment's operators give by hand.
   * @param extras - The extras. No limits and no features remove what the key gave.
   */
  async setProjectExtras(
    projectId: string,
    key: string,
    { limits, features }: ProjectExtras
  ): Promise<SetProjectExtrasOutcome> {
    const { error } = await this.supabase.rpc('set_project_extras', {
      p_project_id: projectId,
      p_key: key,
      p_limits: limits,
      p_features: [...features]
    });
    return emptyReplyOutcome('set_project_extras', error, [...OPERATOR_REFUSALS, 'noPlan']);
  }

  /**
   * What the project named was given and what it has used, for whoever may edit its settings. Its `extras` tell what each key gives, while the `extra` of a limit and of the features sum every key's.
   * @param projectId - The project.
   */
  async getProjectEntitlements(projectId: string): Promise<ProjectEntitlementsOutcome> {
    const reply = await this.supabase.rpc('project_entitlements', { p_project_id: projectId });
    const read = checkedAnswer('project_entitlements', reply, ProjectEntitlementsSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', entitlements: read.value } : read;
  }

  /**
   * Suspend an account, and with it every project it holds, for one reason. A reason already given changes nothing.
   * @param accountId - The account.
   * @param reason - A keyword of the caller's own: a lower-case letter and up to 31 lower-case letters, digits, `_` and `-`, other than `manual`.
   * @param options.spareProtected - Refuse with `protected-election` while a project of the account that is not archived is within the protected days of its election, when no limit closes its Voter App. An account suspended before those days stays suspended until {@link resumeAccount} lifts the reason. False when absent.
   */
  async suspendAccount(
    accountId: string,
    reason: string,
    { spareProtected = false }: { spareProtected?: boolean } = {}
  ): Promise<SuspendAccountOutcome> {
    const { error } = await this.supabase.rpc('suspend_account', {
      p_account_id: accountId,
      p_reason: reason,
      p_spare_protected: spareProtected
    });
    return emptyReplyOutcome('suspend_account', error, [...OPERATOR_REFUSALS, 'protectedElection']);
  }

  /**
   * Lift one reason an account is suspended. Its projects are active again once no reason of theirs or of the account is left.
   * @param accountId - The account.
   * @param reason - The reason.
   */
  async resumeAccount(accountId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('resume_account', { p_account_id: accountId, p_reason: reason });
    return operatorWriteOutcomeOf('resume_account', error);
  }

  /**
   * Suspend the project named for one reason, which only {@link resumeProject} lifts.
   * @param projectId - The project.
   * @param reason - A keyword, as {@link suspendAccount} takes it.
   */
  async suspendProject(projectId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('suspend_project', { p_project_id: projectId, p_reason: reason });
    return operatorWriteOutcomeOf('suspend_project', error);
  }

  /**
   * Lift one reason the project named is suspended.
   * @param projectId - The project.
   * @param reason - The reason.
   */
  async resumeProject(projectId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('resume_project', { p_project_id: projectId, p_reason: reason });
    return operatorWriteOutcomeOf('resume_project', error);
  }

  /**
   * Whether a project of an account could take a subdomain now. It holds nothing: the write decides.
   * @param accountId - The account.
   * @param subdomain - The host's label.
   */
  async getSubdomainAvailability(accountId: string, subdomain: string): Promise<SubdomainAvailabilityOutcome> {
    const reply = await this.supabase.rpc('subdomain_availability', {
      p_account_id: accountId,
      p_subdomain: subdomain
    });
    const read = checkedAnswer('subdomain_availability', reply, SubdomainAvailabilitySchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', availability: read.value } : read;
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
      return subdomainRefusalOf(error, ['notFound']);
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
    return rowWriteOutcome('project_domains.update', data, error, ['primaryHost']);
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
    return rowWriteOutcome('project_domains.delete', data, error, ['primaryHost']);
  }
}

/** An error of a call, as PostgREST answers it. */
type CallError = { code?: string; message?: string; details?: string | null };

/** The refusal of a subdomain a failed write's error means, one of the refusals in `also`, or one of those every admin write can answer. */
function subdomainRefusalOf<TKey extends OutcomeRefusalKey = never>(
  error: CallError,
  also: ReadonlyArray<TKey> = []
): SubdomainRefusal | { type: RefusalType<TKey> } {
  if (isRefusal(error, 'duplicate')) return { type: 'host-taken' };
  const refusal = rpcRefusalOf(error, also);
  if (refusal.type !== 'failure') return refusal;
  const own: SubdomainRefusal = rpcRefusalOf(error, [
    'invalidLabel',
    'reservedLabel',
    'noTenantZone',
    'forbidden',
    'invalid',
    'checkViolation'
  ]);
  return own;
}

/** The refusal of a new project a failed write's error means, or one of the refusals in `also`. */
function newProjectRefusalOf<TKey extends OutcomeRefusalKey = never>(
  error: CallError,
  also: ReadonlyArray<TKey> = []
): NewProjectRefusal | { type: RefusalType<TKey> } {
  if (isRefusal(error, 'checkViolation') && namesConstraint(error, LOCALES_CHECK)) return { type: 'invalid-locales' };
  if (isRefusal(error, 'projectLimit')) return { type: 'project-limit' };
  return subdomainRefusalOf(error, also);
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
function operatorWriteOutcomeOf(call: string, error: CallError | null): OperatorWriteOutcome {
  return emptyReplyOutcome(call, error, OPERATOR_REFUSALS);
}

/** The limits as the database takes them, by key, where a key left out is no limit. */
function limitsArgumentOf(limits: AccountLimits | undefined): Record<string, number> {
  const stated = {
    max_projects: limits?.maxProjects,
    max_archived_projects: limits?.maxArchivedProjects,
    max_storage_bytes: limits?.maxStorageBytes,
    max_daily_mails: limits?.maxDailyMails
  };
  return Object.fromEntries(Object.entries(stated).filter((entry): entry is [string, number] => entry[1] != null));
}
