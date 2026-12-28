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
import {
  ACCOUNTS_PAGE_SIZE,
  PROJECT_HISTORY_PAGE_SIZE,
  PROJECT_NEWS_PAGE_SIZE
} from '#lib/api/base/adminWriter/pageSizes.ts';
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
import { SupabaseProgramAdminWriter } from './supabaseProgramAdminWriter';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import { isRefusal } from '../utils/refusalCodes';
import { readUserProjects } from '../utils/userProjects';
import type { Plan, ProjectTemplate } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type {
  AccountAdminWriter,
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
  SuspendAccountOutcome,
  UserProjectsOutcome
} from '#lib/api/base/adminWriter/accounts.type.ts';
import type { OutcomeRefusalKey, RefusalType } from './adminRpcOutcome';

/** The CHECK of `projects` that refuses a locale list: empty, with a repeat or a malformed code, or without the default locale. */
const LOCALES_CHECK = 'projects_locales_check';

/** The refusals of every write that only a global admin may make. */
const OPERATOR_REFUSALS = ['notFound', 'forbidden', 'invalid', 'checkViolation'] as const;

/**
 * Supabase implementation of the operations on accounts and on the projects of many of them, the part of the admin writer `SupabaseProjectAdminWriter` extends.
 *
 * Every method acts on the account or the project it is given and none on this adapter's project. What the caller may do is the database's to decide.
 */
export class SupabaseAccountAdminWriter extends SupabaseProgramAdminWriter implements AccountAdminWriter {
  async listCallerProjects(): Promise<UserProjectsOutcome> {
    return readUserProjects(this.supabase);
  }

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

  async listProjectNews(page: number): Promise<ProjectNewsOutcome> {
    const reply = await this.supabase.rpc('admin_project_news', {
      p_offset: pageOffset(page, PROJECT_NEWS_PAGE_SIZE),
      p_limit: PROJECT_NEWS_PAGE_SIZE
    });
    const read = checkedAnswer('admin_project_news', reply, ProjectNewsPageSchema);
    return read.type === 'success' ? { type: 'success', page: read.value } : read;
  }

  async listProjectTemplates(): Promise<ProjectTemplatesOutcome> {
    const reply = await this.supabase.rpc('project_templates');
    const read = checkedAnswer('project_templates', reply, ProjectTemplatesSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', templates: read.value } : read;
  }

  async getProjectTemplate(projectId: string): Promise<ProjectTemplateOutcome> {
    const reply = await this.supabase.rpc('project_template', { p_project_id: projectId });
    const read = checkedAnswer('project_template', reply, ProjectTemplateSchema, ['notFound', 'forbidden']);
    return read.type === 'success' ? { type: 'success', template: read.value } : read;
  }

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

  async withdrawProjectTemplate(projectId: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('withdraw_project_template', { p_project_id: projectId });
    return operatorWriteOutcomeOf('withdraw_project_template', error);
  }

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

  async listAccountPeople(accountId: string): Promise<AccountPeopleOutcome> {
    const reply = await this.supabase.rpc('admin_account_people', { p_account_id: accountId });
    const read = checkedAnswer('admin_account_people', reply, AccountPeopleSchema, ['forbidden', 'invalid']);
    return read.type === 'success' ? { type: 'success', people: read.value } : read;
  }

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

  async deleteAccountInvitation(accountId: string, invitationId: string): Promise<DeleteAccountInvitationOutcome> {
    const { error } = await this.supabase.rpc('delete_account_invitation', {
      p_account_id: accountId,
      p_invitation_id: invitationId
    });
    return emptyReplyOutcome('delete_account_invitation', error, ['notFound', 'forbidden', 'invalid']);
  }

  async revokeAccountAdmin(accountId: string, grantId: string): Promise<RevokeAccountAdminOutcome> {
    const { error } = await this.supabase.rpc('revoke_account_admin', {
      p_account_id: accountId,
      p_grant_id: grantId
    });
    return emptyReplyOutcome('revoke_account_admin', error, ['notFound', 'ownAuthority', 'forbidden', 'invalid']);
  }

  async renameAccount(accountId: string, name: string): Promise<RenameOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const { data, error } = await this.supabase
      .from('accounts')
      .update({ name: name.trim() })
      .eq('id', accountId)
      .select('id');
    return rowWriteOutcome('accounts.update', data, error, ['checkViolation']);
  }

  async renameProject(projectId: string, name: string): Promise<RenameOutcome> {
    if (!name.trim()) return { type: 'invalid' };
    const { data, error } = await this.supabase
      .from('projects')
      .update({ name: name.trim() })
      .eq('id', projectId)
      .select('id');
    return rowWriteOutcome('projects.update', data, error, ['checkViolation']);
  }

  async deleteProject(projectId: string): Promise<DeleteProjectOutcome> {
    const { data, error } = await this.supabase.from('projects').delete().eq('id', projectId).select('id');
    if (error) {
      reportRpcFailure('projects.delete', error.code);
      return { type: 'failure' };
    }
    return data.length === 1 ? { type: 'success' } : { type: 'not-deleted' };
  }

  async setAccountLimits(accountId: string, limits: AccountLimits): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('set_account_limits', {
      p_account_id: accountId,
      p_limits: limitsArgumentOf(limits),
      p_allowed_features: limits.allowedFeatures === null ? null : [...limits.allowedFeatures]
    });
    return operatorWriteOutcomeOf('set_account_limits', error);
  }

  async listPlans(): Promise<PlansOutcome> {
    const reply = await this.supabase.rpc('plans');
    const read = checkedAnswer('plans', reply, PlansSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', plans: read.value } : read;
  }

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

  async deletePlan(key: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('delete_plan', { p_key: key });
    return operatorWriteOutcomeOf('delete_plan', error);
  }

  async setProjectPlan(projectId: string, planKey: string | null): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('set_project_plan', { p_project_id: projectId, p_plan_key: planKey });
    return operatorWriteOutcomeOf('set_project_plan', error);
  }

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

  async getProjectEntitlements(projectId: string): Promise<ProjectEntitlementsOutcome> {
    const reply = await this.supabase.rpc('project_entitlements', { p_project_id: projectId });
    const read = checkedAnswer('project_entitlements', reply, ProjectEntitlementsSchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', entitlements: read.value } : read;
  }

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

  async resumeAccount(accountId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('resume_account', { p_account_id: accountId, p_reason: reason });
    return operatorWriteOutcomeOf('resume_account', error);
  }

  async suspendProject(projectId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('suspend_project', { p_project_id: projectId, p_reason: reason });
    return operatorWriteOutcomeOf('suspend_project', error);
  }

  async resumeProject(projectId: string, reason: string): Promise<OperatorWriteOutcome> {
    const { error } = await this.supabase.rpc('resume_project', { p_project_id: projectId, p_reason: reason });
    return operatorWriteOutcomeOf('resume_project', error);
  }

  async getSubdomainAvailability(accountId: string, subdomain: string): Promise<SubdomainAvailabilityOutcome> {
    const reply = await this.supabase.rpc('subdomain_availability', {
      p_account_id: accountId,
      p_subdomain: subdomain
    });
    const read = checkedAnswer('subdomain_availability', reply, SubdomainAvailabilitySchema, ['forbidden']);
    return read.type === 'success' ? { type: 'success', availability: read.value } : read;
  }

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

  async setPrimaryProjectHost(projectId: string, host: string): Promise<ProjectHostOutcome> {
    const { data, error } = await this.supabase
      .from('project_domains')
      .update({ is_primary: true })
      .eq('project_id', projectId)
      .eq('host', host)
      .select('host');
    return rowWriteOutcome('project_domains.update', data, error, ['primaryHost']);
  }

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
