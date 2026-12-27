import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseAccountAdminWriter } from './supabaseAccountAdminWriter';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

const ACCOUNT = '55555555-5555-4555-8555-555555555555';
const PROJECT = '66666666-6666-4666-8666-666666666666';
const INVITATION = '77777777-7777-4777-8777-777777777777';

const SET_UP = {
  key: 'k1',
  accountName: 'City',
  projectName: 'Election',
  defaultLocale: 'fi',
  adminEmail: 'admin@example.test'
};

type Reply = { data: unknown; error: { code: string; message?: string } | null };

/** A client whose `rpc` a test configures and whose tables answer `tableReply`, with every call on them recorded in order. */
function createMockClient() {
  const tableCalls: Array<[string, ...Array<unknown>]> = [];
  const state: { tableReply: Reply } = { tableReply: { data: [{}], error: null } };
  return {
    rpc: vi.fn<(name: string, args?: Record<string, unknown>) => Promise<Reply>>(),
    from(table: string) {
      tableCalls.push(['from', table]);
      const chain: Record<string, unknown> = {
        then: (resolve: (reply: Reply) => void) => resolve(state.tableReply)
      };
      for (const method of ['insert', 'update', 'delete', 'eq', 'select', 'single'])
        chain[method] = (...args: Array<unknown>) => {
          tableCalls.push([method, ...args]);
          return chain;
        };
      return chain;
    },
    tableCalls,
    state
  };
}

describe('SupabaseAccountAdminWriter', () => {
  let client: ReturnType<typeof createMockClient>;
  let writer: SupabaseAccountAdminWriter;

  beforeEach(() => {
    client = createMockClient();
    writer = new SupabaseAccountAdminWriter({
      fetch: vi.fn(),
      // reason: the mock carries only the members this writer calls
      client: client as unknown as SupabaseClient<Database>,
      projectId: TEST_PROJECT_ID
    });
  });

  it('asks for a page of accounts by its offset and refuses an answer out of shape', async () => {
    const page = {
      rows: [
        {
          id: ACCOUNT,
          name: 'City',
          created_at: '2026-12-01T10:00:00+00:00',
          limits: { max_projects: 1, max_storage_bytes: 1048576, max_daily_mails: 500, max_other: 2 },
          max_projects: 1,
          max_archived_projects: null,
          max_storage_bytes: 1048576,
          max_daily_mails: 500,
          allowed_features: null,
          stored_bytes: 2048,
          daily_mails: 3,
          suspensions: ['billing'],
          projects: { active: 0, suspended: 1, archived: 0 }
        }
      ],
      total: 51,
      may_operate: false,
      tenant_zone: 'vaa.example.org'
    };
    client.rpc.mockResolvedValueOnce({ data: page, error: null });
    await expect(writer.listAccounts({ q: 'ci', page: 2 })).resolves.toEqual({ type: 'success', page });
    expect(client.rpc).toHaveBeenCalledWith('admin_accounts', { p_search: 'ci', p_offset: 50, p_limit: 50 });
    client.rpc.mockResolvedValueOnce({ data: { ...page, extra: 1 }, error: null });
    await expect(writer.listAccounts({ page: 1 })).resolves.toEqual({ type: 'failure' });
  });

  it('narrows the projects overview by the filters given alone', async () => {
    client.rpc.mockResolvedValue({ data: { rows: [], total: 0 }, error: null });
    await writer.listProjectsOverview({ page: 1 });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_projects', { p_offset: 0, p_limit: 50 });
    await writer.listProjectsOverview({ accountId: ACCOUNT, status: 'suspended', q: 'x', page: 1 });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_projects', {
      p_account_id: ACCOUNT,
      p_status: 'suspended',
      p_search: 'x',
      p_offset: 0,
      p_limit: 50
    });
  });

  it('reads one account and one project by id', async () => {
    client.rpc.mockResolvedValue({ data: null, error: null });
    await writer.listAccounts({ accountId: ACCOUNT, page: 1 });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_accounts', { p_account_id: ACCOUNT, p_offset: 0, p_limit: 50 });
    await writer.listProjectsOverview({ projectId: PROJECT, page: 1 });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_projects', { p_project_id: PROJECT, p_offset: 0, p_limit: 50 });
  });

  it('lists, reads, publishes and withdraws templates', async () => {
    const templates = [{ project_id: PROJECT, name: 'A', description: 'B', published_at: '2026-12-26T10:00:00+00:00' }];
    client.rpc.mockResolvedValueOnce({ data: templates, error: null });
    await expect(writer.listProjectTemplates()).resolves.toEqual({ type: 'success', templates });
    const template = { version: 1, content: { rows: {} } };
    client.rpc.mockResolvedValueOnce({ data: template, error: null });
    await expect(writer.getProjectTemplate(PROJECT)).resolves.toEqual({ type: 'success', template });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } });
    await expect(writer.getProjectTemplate(PROJECT)).resolves.toEqual({ type: 'not-found' });
    client.rpc.mockResolvedValue({ data: null, error: null });
    await expect(writer.writeProjectTemplate(PROJECT, 'B', template)).resolves.toEqual({ type: 'success' });
    expect(client.rpc).toHaveBeenLastCalledWith('publish_project_template', {
      p_project_id: PROJECT,
      p_description: 'B',
      p_version: 1,
      p_content: template.content
    });
    client.rpc.mockResolvedValue({ data: null, error: { code: '42501' } });
    await expect(writer.withdrawProjectTemplate(PROJECT)).resolves.toEqual({ type: 'forbidden' });
  });

  it("reads a page of a project's history and tells its refusals apart", async () => {
    const page = { rows: [], total: 0 };
    client.rpc.mockResolvedValueOnce({ data: page, error: null });
    await expect(writer.listProjectHistory(PROJECT, 2)).resolves.toEqual({ type: 'success', page });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_project_history', {
      p_project_id: PROJECT,
      p_offset: 25,
      p_limit: 25
    });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
    await expect(writer.listProjectHistory(PROJECT, 1)).resolves.toEqual({ type: 'forbidden' });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002', message: 'x' } });
    await expect(writer.listProjectHistory(PROJECT, 1)).resolves.toEqual({ type: 'not-found' });
  });

  it('reads a page of the news of projects, and answers a refused read or an unknown shape as a failure', async () => {
    const page = {
      total: 21,
      rows: [
        {
          kind: 'opened',
          created_at: '2026-12-26T10:00:00+00:00',
          actor_email: null,
          actor_scope: 'deployment',
          project_id: PROJECT,
          name: 'Election',
          status: 'active',
          account_id: ACCOUNT,
          account_name: 'City'
        }
      ]
    };
    client.rpc.mockResolvedValueOnce({ data: page, error: null });
    await expect(writer.listProjectNews(2)).resolves.toEqual({ type: 'success', page });
    expect(client.rpc).toHaveBeenLastCalledWith('admin_project_news', { p_offset: 20, p_limit: 20 });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
    await expect(writer.listProjectNews(1)).resolves.toEqual({ type: 'failure' });
    client.rpc.mockResolvedValueOnce({ data: { total: 1, rows: [{ kind: 'closed' }] }, error: null });
    await expect(writer.listProjectNews(1)).resolves.toEqual({ type: 'failure' });
  });

  describe('setUpAccount', () => {
    it('sends only the limits that are set and answers the ids', async () => {
      client.rpc.mockResolvedValue({
        data: {
          account_id: ACCOUNT,
          project_id: PROJECT,
          invitation_id: INVITATION,
          account_invitation_id: null,
          created: true
        },
        error: null
      });
      await expect(
        writer.setUpAccount({
          ...SET_UP,
          limits: {
            maxProjects: 0,
            maxArchivedProjects: null,
            maxStorageBytes: 5000,
            maxDailyMails: 0,
            allowedFeatures: null
          }
        })
      ).resolves.toEqual({
        type: 'success',
        accountId: ACCOUNT,
        projectId: PROJECT,
        invitationId: INVITATION,
        accountInvitationId: null,
        created: true
      });
      expect(client.rpc).toHaveBeenCalledWith('set_up_account', {
        p_key: 'k1',
        p_account_name: 'City',
        p_project_name: 'Election',
        p_default_locale: 'fi',
        p_admin_email: 'admin@example.test',
        p_limits: { max_projects: 0, max_storage_bytes: 5000, max_daily_mails: 0 }
      });
    });

    it('invites an account admin alone', async () => {
      client.rpc.mockResolvedValue({
        data: {
          account_id: ACCOUNT,
          project_id: PROJECT,
          invitation_id: null,
          account_invitation_id: INVITATION,
          created: true
        },
        error: null
      });
      await expect(
        writer.setUpAccount({ ...SET_UP, adminEmail: undefined, accountAdminEmail: 'boss@example.test' })
      ).resolves.toMatchObject({ type: 'success', invitationId: null, accountInvitationId: INVITATION });
      expect(client.rpc).toHaveBeenCalledWith('set_up_account', {
        p_key: 'k1',
        p_account_name: 'City',
        p_project_name: 'Election',
        p_default_locale: 'fi',
        p_account_admin_email: 'boss@example.test',
        p_limits: {}
      });
    });

    it('refuses a locale outside the pool without a request', async () => {
      await expect(writer.setUpAccount({ ...SET_UP, defaultLocale: 'da' })).resolves.toEqual({
        type: 'invalid-locales'
      });
      expect(client.rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['OV110', 'key-reused'],
      ['OV108', 'project-limit'],
      ['OV102', 'reserved-label'],
      ['23505', 'host-taken'],
      ['42501', 'forbidden'],
      ['22023', 'invalid'],
      ['XX000', 'failure']
    ])('answers %s as %s', async (code, type) => {
      client.rpc.mockResolvedValue({ data: null, error: { code } });
      await expect(writer.setUpAccount(SET_UP)).resolves.toEqual({ type });
    });
  });

  it('reads the plans and what a project was given, and refuses answers of another shape', async () => {
    const plan = {
      key: 'small',
      name: 'Small',
      limits: { contestants: 5 },
      features: null,
      is_default: true,
      projects: 1
    };
    client.rpc.mockResolvedValueOnce({ data: [plan], error: null });
    await expect(writer.listPlans()).resolves.toEqual({ type: 'success', plans: [plan] });
    client.rpc.mockResolvedValueOnce({ data: [{ ...plan, price: 1 }], error: null });
    await expect(writer.listPlans()).resolves.toEqual({ type: 'failure' });

    const entitlements = {
      plan: { key: 'small', name: 'Small', given_at: '2026-01-01T00:00:00Z', changed: false },
      limits: [{ key: 'contestants', max: 6, extra: 1, used: 3 }],
      features: { plan: null, extra: [] },
      extras: [{ key: 'staff', limits: { contestants: 1 }, features: [] }],
      voters_close_at: null,
      contestants_close_at: '2026-02-01T00:00:00Z',
      protected: false
    };
    client.rpc.mockResolvedValueOnce({ data: entitlements, error: null });
    await expect(writer.getProjectEntitlements(PROJECT)).resolves.toEqual({ type: 'success', entitlements });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501' } });
    await expect(writer.getProjectEntitlements(PROJECT)).resolves.toEqual({ type: 'forbidden' });
  });

  it.each([
    [
      'suspend_account',
      () => writer.suspendAccount(ACCOUNT, 'billing'),
      { p_account_id: ACCOUNT, p_reason: 'billing', p_spare_protected: false }
    ],
    ['resume_account', () => writer.resumeAccount(ACCOUNT, 'billing'), { p_account_id: ACCOUNT, p_reason: 'billing' }],
    ['suspend_project', () => writer.suspendProject(PROJECT, 'abuse'), { p_project_id: PROJECT, p_reason: 'abuse' }],
    ['resume_project', () => writer.resumeProject(PROJECT, 'abuse'), { p_project_id: PROJECT, p_reason: 'abuse' }],
    [
      'save_plan',
      () =>
        writer.savePlan({ key: 'small', name: 'Small', limits: { contestants: 5 }, features: null, is_default: true }),
      { p_key: 'small', p_name: 'Small', p_limits: { contestants: 5 }, p_features: null, p_is_default: true }
    ],
    ['delete_plan', () => writer.deletePlan('small'), { p_key: 'small' }],
    ['set_project_plan', () => writer.setProjectPlan(PROJECT, null), { p_project_id: PROJECT, p_plan_key: null }],
    [
      'set_project_extras',
      () => writer.setProjectExtras(PROJECT, 'staff', { limits: { contestants: 5 }, features: ['identity_provider'] }),
      { p_project_id: PROJECT, p_key: 'staff', p_limits: { contestants: 5 }, p_features: ['identity_provider'] }
    ],
    [
      'set_account_limits',
      () =>
        writer.setAccountLimits(ACCOUNT, {
          maxProjects: null,
          maxArchivedProjects: 2,
          maxStorageBytes: 5000,
          maxDailyMails: null,
          allowedFeatures: ['llm']
        }),
      {
        p_account_id: ACCOUNT,
        p_limits: { max_archived_projects: 2, max_storage_bytes: 5000 },
        p_allowed_features: ['llm']
      }
    ]
  ])('%s sends what it is given and tells its refusals apart', async (name, call, args) => {
    client.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(call()).resolves.toEqual({ type: 'success' });
    expect(client.rpc).toHaveBeenCalledWith(name, args);
    for (const [code, type] of [
      ['42501', 'forbidden'],
      ['P0002', 'not-found'],
      ['23514', 'invalid']
    ]) {
      client.rpc.mockResolvedValueOnce({ data: null, error: { code } });
      await expect(call()).resolves.toEqual({ type });
    }
  });

  it('answers extras for a project without a plan as no-plan', async () => {
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: 'OV113' } });
    await expect(writer.setProjectExtras(PROJECT, 'staff', { limits: {}, features: [] })).resolves.toEqual({
      type: 'no-plan'
    });
  });

  it('suspends no account with a protected election when asked to spare one', async () => {
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: 'OV114' } });
    await expect(writer.suspendAccount(ACCOUNT, 'billing', { spareProtected: true })).resolves.toEqual({
      type: 'protected-election'
    });
    expect(client.rpc).toHaveBeenCalledWith('suspend_account', {
      p_account_id: ACCOUNT,
      p_reason: 'billing',
      p_spare_protected: true
    });
  });

  it('creates an account with the limits that are set, and tells its refusals apart', async () => {
    client.rpc.mockResolvedValue({ data: ACCOUNT, error: null });
    await expect(writer.createAccount(' City ')).resolves.toEqual({ type: 'success', accountId: ACCOUNT });
    expect(client.rpc).toHaveBeenLastCalledWith('create_account', { p_name: 'City', p_limits: {} });
    await writer.createAccount('City', {
      maxProjects: 0,
      maxArchivedProjects: null,
      maxStorageBytes: null,
      maxDailyMails: null,
      allowedFeatures: []
    });
    expect(client.rpc).toHaveBeenLastCalledWith('create_account', {
      p_name: 'City',
      p_limits: { max_projects: 0 },
      p_allowed_features: []
    });
    for (const [code, type] of [
      ['42501', 'forbidden'],
      ['22023', 'invalid'],
      ['23514', 'invalid'],
      ['XX000', 'failure']
    ]) {
      client.rpc.mockResolvedValueOnce({ data: null, error: { code } });
      await expect(writer.createAccount('City')).resolves.toEqual({ type });
    }
  });

  it.each([
    ['createAccount', () => writer.createAccount(' ')],
    ['renameAccount', () => writer.renameAccount(ACCOUNT, ' ')],
    ['renameProject', () => writer.renameProject(PROJECT, ' ')]
  ])('%s refuses a blank name without a request', async (_name, call) => {
    await expect(call()).resolves.toEqual({ type: 'invalid' });
    expect(client.tableCalls).toEqual([]);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [
      'renameAccount',
      () => writer.renameAccount(ACCOUNT, ' New '),
      'not-changed',
      [
        ['from', 'accounts'],
        ['update', { name: 'New' }],
        ['eq', 'id', ACCOUNT],
        ['select', 'id']
      ]
    ],
    [
      'renameProject',
      () => writer.renameProject(PROJECT, ' New '),
      'not-changed',
      [
        ['from', 'projects'],
        ['update', { name: 'New' }],
        ['eq', 'id', PROJECT],
        ['select', 'id']
      ]
    ],
    [
      'deleteProject',
      () => writer.deleteProject(PROJECT),
      'not-deleted',
      [['from', 'projects'], ['delete'], ['eq', 'id', PROJECT], ['select', 'id']]
    ],
    [
      'setPrimaryProjectHost',
      () => writer.setPrimaryProjectHost(PROJECT, 'a.zone'),
      'not-changed',
      [
        ['from', 'project_domains'],
        ['update', { is_primary: true }],
        ['eq', 'project_id', PROJECT],
        ['eq', 'host', 'a.zone'],
        ['select', 'host']
      ]
    ],
    [
      'removeProjectHost',
      () => writer.removeProjectHost(PROJECT, 'a.zone'),
      'not-changed',
      [
        ['from', 'project_domains'],
        ['delete'],
        ['eq', 'project_id', PROJECT],
        ['eq', 'host', 'a.zone'],
        ['select', 'host']
      ]
    ]
  ])('%s names the row it writes and answers a write of no row apart', async (_name, call, none, calls) => {
    await expect(call()).resolves.toEqual({ type: 'success' });
    expect(client.tableCalls).toEqual(calls);
    client.state.tableReply = { data: [], error: null };
    await expect(call()).resolves.toEqual({ type: none });
  });

  it('answers the removal of a primary host among others as primary-host', async () => {
    client.state.tableReply = { data: null, error: { code: 'OV104' } };
    await expect(writer.removeProjectHost(PROJECT, 'a.zone')).resolves.toEqual({ type: 'primary-host' });
  });

  it('answers the host a subdomain gives, and a missing project', async () => {
    client.rpc.mockResolvedValueOnce({ data: 'b.zone', error: null });
    await expect(writer.addProjectSubdomain(PROJECT, 'b')).resolves.toEqual({ type: 'success', host: 'b.zone' });
    client.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } });
    await expect(writer.addProjectSubdomain(PROJECT, 'b')).resolves.toEqual({ type: 'not-found' });
  });

  describe("an account's admins", () => {
    const GRANT = '88888888-8888-4888-8888-888888888888';

    it('reads who administers the account and refuses an answer out of shape', async () => {
      const people = {
        admins: [{ grant_id: GRANT, email: null, created_at: '2026-12-01T10:00:00+00:00', is_caller: true }],
        invitations: [{ id: INVITATION, email: 'new@example.test', created_at: '2026-12-01T10:00:00+00:00' }]
      };
      client.rpc.mockResolvedValueOnce({ data: people, error: null });
      await expect(writer.listAccountPeople(ACCOUNT)).resolves.toEqual({ type: 'success', people });
      expect(client.rpc).toHaveBeenCalledWith('admin_account_people', { p_account_id: ACCOUNT });
      client.rpc.mockResolvedValueOnce({ data: { admins: [] }, error: null });
      await expect(writer.listAccountPeople(ACCOUNT)).resolves.toEqual({ type: 'failure' });
    });

    it('invites a trimmed, lower-cased address and refuses one no mail can reach before any call', async () => {
      client.rpc.mockResolvedValue({ data: INVITATION, error: null });
      await expect(writer.inviteAccountAdmin(ACCOUNT, ' New@Example.test ')).resolves.toEqual({
        type: 'success',
        invitationId: INVITATION
      });
      expect(client.rpc).toHaveBeenCalledWith('invite_account_admin', {
        p_account_id: ACCOUNT,
        p_email: 'new@example.test'
      });
      await expect(writer.inviteAccountAdmin(ACCOUNT, 'nobody')).resolves.toEqual({ type: 'invalid' });
      expect(client.rpc).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['23505', 'duplicate'],
      ['P0002', 'not-found'],
      ['42501', 'forbidden'],
      ['XX000', 'failure']
    ])('answers the refusal %s of an invitation as %s', async (code, type) => {
      client.rpc.mockResolvedValue({ data: null, error: { code } });
      await expect(writer.inviteAccountAdmin(ACCOUNT, 'new@example.test')).resolves.toEqual({ type });
    });

    it.each([
      ['the function mailed it', { data: { result: 'sent' }, error: null }, 'success'],
      ['a limit held it back', { data: { result: 'limited' }, error: null }, 'limited'],
      ['the account is suspended', { data: { result: 'inactive' }, error: null }, 'inactive'],
      ['the function refused', { data: { result: 'refused' }, error: null }, 'not-sent'],
      ['the function failed', { data: null, error: new Error('down') }, 'not-sent']
    ])('mails an invitation, and says so when %s', async (_case, answer, type) => {
      const invoke = vi.fn().mockResolvedValue(answer);
      Object.assign(client, { functions: { invoke } });
      await expect(writer.mailAdminInvitation(INVITATION, 'fi')).resolves.toEqual({ type });
      expect(invoke).toHaveBeenCalledWith('account-access', {
        body: { operation: 'mail-admin-invitation', invitation_id: INVITATION, locale: 'fi' }
      });
    });

    it('logs a mail that failed by its HTTP status alone', async () => {
      const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
      const error = Object.assign(new Error('non-2xx'), { context: new Response(null, { status: 403 }) });
      Object.assign(client, { functions: { invoke: vi.fn().mockResolvedValue({ data: null, error }) } });
      await writer.mailAdminInvitation(INVITATION, 'fi');
      expect(warn).toHaveBeenCalledExactlyOnceWith('An invitation to the Admin App could not be mailed.', {
        operation: 'mail-admin-invitation',
        status: 403
      });
      warn.mockRestore();
    });

    it('tells whether a subdomain is free, and why it could not be asked', async () => {
      client.rpc.mockResolvedValueOnce({ data: 'host-taken', error: null });
      await expect(writer.getSubdomainAvailability(ACCOUNT, 'foo')).resolves.toEqual({
        type: 'success',
        availability: 'host-taken'
      });
      expect(client.rpc).toHaveBeenCalledWith('subdomain_availability', { p_account_id: ACCOUNT, p_subdomain: 'foo' });
      client.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501' } });
      await expect(writer.getSubdomainAvailability(ACCOUNT, 'foo')).resolves.toEqual({ type: 'forbidden' });
      client.rpc.mockResolvedValueOnce({ data: 'perhaps', error: null });
      await expect(writer.getSubdomainAvailability(ACCOUNT, 'foo')).resolves.toEqual({ type: 'failure' });
    });

    it('deletes an invitation and removes an admin, and tells why it could not', async () => {
      client.rpc.mockResolvedValue({ data: null, error: null });
      await expect(writer.deleteAccountInvitation(ACCOUNT, INVITATION)).resolves.toEqual({ type: 'success' });
      expect(client.rpc).toHaveBeenLastCalledWith('delete_account_invitation', {
        p_account_id: ACCOUNT,
        p_invitation_id: INVITATION
      });
      await expect(writer.revokeAccountAdmin(ACCOUNT, GRANT)).resolves.toEqual({ type: 'success' });
      expect(client.rpc).toHaveBeenLastCalledWith('revoke_account_admin', {
        p_account_id: ACCOUNT,
        p_grant_id: GRANT
      });
      client.rpc.mockResolvedValue({ data: null, error: { code: 'OV106' } });
      await expect(writer.revokeAccountAdmin(ACCOUNT, GRANT)).resolves.toEqual({ type: 'own-authority' });
      client.rpc.mockResolvedValue({ data: null, error: { code: 'P0002' } });
      await expect(writer.deleteAccountInvitation(ACCOUNT, INVITATION)).resolves.toEqual({ type: 'not-found' });
    });
  });

  it('works with no project, as on a request that names none', async () => {
    const projectless = new SupabaseAccountAdminWriter({
      fetch: vi.fn(),
      // reason: the mock carries only the members this writer calls
      client: client as unknown as SupabaseClient<Database>,
      projectId: null
    });
    client.rpc.mockResolvedValue({ data: PROJECT, error: null });
    await expect(
      projectless.createProject({ accountId: ACCOUNT, name: 'First', defaultLocale: 'en' })
    ).resolves.toEqual({ type: 'success', projectId: PROJECT });
  });
});
