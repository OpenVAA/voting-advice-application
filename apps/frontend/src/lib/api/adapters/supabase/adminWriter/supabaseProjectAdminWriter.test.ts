import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseProjectAdminWriter } from './supabaseProjectAdminWriter';
import type { LogRecord } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

/** The project the writer under test is built for: calls about the writer's own project must carry it, and calls that act on something else they are given must not. */
const PROJECT_ID = TEST_PROJECT_ID;

/**
 * Creates a mock Supabase client whose `rpc` a test configures, and whose tables settle a delete with their response in `_mockResponses`. Every chain handed out is kept in `_chains`, so a test can assert what was called on it.
 */
function createMockSupabaseClient() {
  const mockResponses: Record<string, { data: unknown; error: unknown }> = {};

  function createChain(table: string) {
    return {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      select: vi.fn(() => Promise.resolve(mockResponses[table] ?? { data: null, error: null }))
    };
  }

  const chains: Array<{ table: string; chain: ReturnType<typeof createChain> }> = [];

  return {
    rpc: vi.fn(),
    from: vi.fn((table: string) => {
      const chain = createChain(table);
      chains.push({ table, chain });
      return chain;
    }),
    _mockResponses: mockResponses,
    _chains: chains
  };
}

type MockClient = ReturnType<typeof createMockSupabaseClient>;

/**
 * Run `call` with the structured logger capturing into an array, then restore the silent default.
 * The logger's configuration is module-scoped and starts at `'silent'`, so a parse-failure record is invisible until the level is raised. The restore runs in a `finally` so one failing expectation cannot leave the level raised for the rest of the file.
 * @param call - The writer call under test.
 * @returns The call's result and every record emitted while it ran.
 */
async function withCapturedLogs<TResult>(
  call: () => Promise<TResult>
): Promise<{ result: TResult; records: Array<LogRecord> }> {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    const result = await call();
    return { result, records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

describe('SupabaseProjectAdminWriter', () => {
  let writer: SupabaseProjectAdminWriter;
  let mockSupabase: MockClient;

  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    writer = new SupabaseProjectAdminWriter({
      fetch: vi.fn(),
      // reason: the mock carries only the members this writer calls
      client: mockSupabase as unknown as SupabaseClient<Database>,
      projectId: TEST_PROJECT_ID
    });
  });

  describe('getPrimaryHost', () => {
    it("asks about the adapter's own project and answers the host, or null for none", async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: 't1.zone.example', error: null });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'success', host: 't1.zone.example' });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_project_host', { p_project_id: PROJECT_ID });
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'success', host: null });
    });

    it('answers a failure for an RPC error', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'failure' });
    });
  });

  describe('project administration', () => {
    const ACCOUNT = '55555555-5555-4555-8555-555555555555';
    const OTHER_PROJECT = '66666666-6666-4666-8666-666666666666';
    const NEW_PROJECT = '77777777-7777-4777-8777-777777777777';
    const GRANT = '88888888-8888-4888-8888-888888888888';
    const TIME = '2026-12-01T10:00:00.123456+00:00';
    const PEOPLE = {
      grants: {
        rows: [
          {
            grant_id: GRANT,
            user_id: 'u1',
            email: 'editor@example.test',
            scope: 'project',
            role: 'editor',
            target_type: null,
            target_id: PROJECT_ID,
            created_at: TIME
          }
        ],
        total: 1
      },
      invitations: { rows: [], total: 0 }
    };
    const ACROSS_PAGE = {
      rows: [],
      total: 0,
      projects: [
        {
          id: OTHER_PROJECT,
          name: 'Municipal election',
          default_locale: 'en',
          may_resolve_nominations: false,
          may_resolve_names: true
        }
      ]
    };

    /** The arguments of the last `rpc` call, serialized, to assert that the adapter's own project is not among them. */
    function lastRpcArguments(): string {
      return JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1] ?? null);
    }

    describe('createProject', () => {
      it('asks for the project in the named account and answers its id, without sending the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: NEW_PROJECT, error: null });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type: 'success', projectId: NEW_PROJECT });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
        await writer.createProject({
          accountId: ACCOUNT,
          name: 'Regional election',
          defaultLocale: 'fi',
          locales: ['fi', 'sv'],
          subdomain: 'regional'
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi',
          p_locales: ['fi', 'sv'],
          p_subdomain: 'regional'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it.each<[string, Array<string> | undefined, string]>([
        ['a default outside the pool', undefined, 'da'],
        ['a locale outside the pool', ['fi', 'da'], 'fi'],
        ['an empty list', [], 'fi'],
        ['a repeat', ['fi', 'fi'], 'fi'],
        ['a default outside the list', ['fi', 'en'], 'sv']
      ])('refuses %s as invalid-locales without a request', async (_label, locales, defaultLocale) => {
        mockSupabase.rpc.mockClear();
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale, locales })
        ).resolves.toEqual({ type: 'invalid-locales' });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it('sends a subset of the pool as given, and no list when none is given', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: NEW_PROJECT, error: null });
        await expect(
          writer.createProject({
            accountId: ACCOUNT,
            name: 'Regional election',
            defaultLocale: 'fi',
            locales: ['fi', 'en']
          })
        ).resolves.toEqual({ type: 'success', projectId: NEW_PROJECT });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi',
          p_locales: ['fi', 'en']
        });
        await writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'en' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'en'
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV101', 'invalid-label'],
        ['OV102', 'reserved-label'],
        ['OV103', 'no-tenant-zone'],
        ['23505', 'host-taken'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type });
      });

      it.each([
        [
          'the locales check',
          'new row for relation "projects" violates check constraint "projects_locales_check"',
          'invalid-locales'
        ],
        [
          'the host shape check',
          'new row for relation "project_domains" violates check constraint "project_domains_host_shape_check"',
          'invalid'
        ],
        ['no named constraint', 'x', 'invalid']
      ])('answers 23514 naming %s as the matching outcome', async (_what, message, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '23514', message, details: null } });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type });
      });

      it('logs a failure by the call and the code alone, and answers failure for a reply that is no id', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'x' } });
        const { records } = await withCapturedLogs(() =>
          writer.createProject({
            accountId: ACCOUNT,
            name: 'Secret election',
            defaultLocale: 'fi',
            subdomain: 'secret-host'
          })
        );
        expect(records).toHaveLength(1);
        const logged = JSON.stringify(records);
        expect(logged).toContain('create_project');
        expect(logged).toContain('XX000');
        expect(logged).not.toContain('Secret election');
        expect(logged).not.toContain('secret-host');
        expect(logged).not.toContain(ACCOUNT);
        mockSupabase.rpc.mockResolvedValueOnce({ data: { id: NEW_PROJECT }, error: null });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('setProjectStatus', () => {
      it('sets the status of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectStatus(OTHER_PROJECT, 'suspended')).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_status', {
          p_project_id: OTHER_PROJECT,
          p_status: 'suspended'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV108', 'project-limit'],
        ['OV111', 'archived-limit'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectStatus(OTHER_PROJECT, 'archived')).resolves.toEqual({ type });
      });
    });

    describe('listProjectPeople', () => {
      it("asks for one page of the adapter's project, and sends the scope only when given", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: PEOPLE, error: null });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'success', people: PEOPLE });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_project_people', {
          p_project_id: PROJECT_ID,
          p_offset: 0,
          p_limit: 50
        });
        await writer.listProjectPeople({ scope: 'entity', page: 3 });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_project_people', {
          p_project_id: PROJECT_ID,
          p_scope: 'entity',
          p_offset: 100,
          p_limit: 50
        });
      });

      it('answers forbidden, invalid and failure', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'forbidden' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'invalid' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a grant row with an extra key, logging the refused path and not the value', async () => {
        const leaked = { ...PEOPLE.grants.rows[0], code_hash: 'hidden-hash-value' };
        mockSupabase.rpc.mockResolvedValue({ data: { ...PEOPLE, grants: { rows: [leaked], total: 1 } }, error: null });
        const { result, records } = await withCapturedLogs(() => writer.listProjectPeople({ page: 1 }));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('admin_project_people');
        expect(logged).toContain('grants.rows.0');
        expect(logged).not.toContain('hidden-hash-value');
        expect(logged).not.toContain('editor@example.test');
      });
    });

    describe('revokeGrant', () => {
      it("revokes the grant in the adapter's project", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.revokeGrant(GRANT)).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_revoke_grant', {
          p_project_id: PROJECT_ID,
          p_grant_id: GRANT
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV106', 'own-authority'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.revokeGrant(GRANT)).resolves.toEqual({ type });
      });
    });

    describe('listPendingTasksAcross', () => {
      it('asks for every reachable project, kind and text with null, and never sends the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: ACROSS_PAGE, error: null });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({
          type: 'success',
          page: ACROSS_PAGE
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks_across', {
          p_project_ids: null,
          p_kind: null,
          p_search: null,
          p_offset: 0,
          p_limit: 50
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
        await writer.listPendingTasksAcross({
          projectIds: [OTHER_PROJECT],
          kind: 'unconfirmed',
          q: 'green',
          page: 3
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks_across', {
          p_project_ids: [OTHER_PROJECT],
          p_kind: 'unconfirmed',
          p_search: 'green',
          p_offset: 100,
          p_limit: 50
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it('answers invalid for 22023 and failure for another code', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({ type: 'invalid' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a page with an extra key, logging the refused path and not the value', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { ...ACROSS_PAGE, leaked: 'hidden-value' }, error: null });
        const { result, records } = await withCapturedLogs(() => writer.listPendingTasksAcross({ page: 1 }));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('admin_pending_tasks_across');
        expect(logged).not.toContain('hidden-value');
        expect(logged).not.toContain('Municipal election');
      });
    });
  });

  describe('project people writes', () => {
    const INVITATION = '99999999-9999-4999-8999-999999999999';
    const EXPIRES = '2027-01-01T00:00:00+00:00';
    const ITEM = {
      id: INVITATION,
      scope: 'project',
      target_type: null,
      target_id: PROJECT_ID,
      role: 'editor',
      email: 'person@example.org',
      expires_at: null,
      code: null,
      entity_confirmed: null
    };

    describe('inviteProjectMember', () => {
      it("invites the checked address to the adapter's project and answers the invitation", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [ITEM], error: null });
        await expect(writer.inviteProjectMember('editor', ' Person@Example.org ')).resolves.toEqual({
          type: 'success',
          invitationId: INVITATION
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_invitations', {
          p_project_id: PROJECT_ID,
          p_invitations: [{ scope: 'project', role: 'editor', email: 'person@example.org' }],
          p_confirm_entity: false
        });
      });

      it('sends the expiry on the item when given', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [{ ...ITEM, role: 'admin', expires_at: EXPIRES }], error: null });
        await expect(writer.inviteProjectMember('admin', 'person@example.org', EXPIRES)).resolves.toEqual({
          type: 'success',
          invitationId: INVITATION
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_invitations', {
          p_project_id: PROJECT_ID,
          p_invitations: [{ scope: 'project', role: 'admin', email: 'person@example.org', expires_at: EXPIRES }],
          p_confirm_entity: false
        });
      });

      it.each([
        ['23505', 'duplicate'],
        ['42501', 'forbidden'],
        ['22023', 'invalid'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.inviteProjectMember('editor', 'person@example.org')).resolves.toEqual({ type });
      });

      it('answers failure for a reply of two items or with an extra key, and logs no address', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: [ITEM, ITEM], error: null });
        await expect(writer.inviteProjectMember('editor', 'person@example.org')).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: [{ ...ITEM, code_hash: 'hidden' }], error: null });
        const { result, records } = await withCapturedLogs(() =>
          writer.inviteProjectMember('editor', 'person@example.org')
        );
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('create_invitations');
        expect(logged).not.toContain('person@example.org');
      });

      it.each(['person.example.org', 'per son@example.org', 'person@example', 'x@bank-auth.placeholder', '   '])(
        'answers invalid for %j without calling the database',
        async (address) => {
          await expect(writer.inviteProjectMember('editor', address)).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        }
      );
    });

    describe('deleteInvitation', () => {
      it("deletes one open invitation of the adapter's project through the scoped table", async () => {
        mockSupabase._mockResponses.invitations = { data: [{ id: INVITATION }], error: null };
        await expect(writer.deleteInvitation(INVITATION)).resolves.toEqual({ type: 'success' });
        expect(mockSupabase._chains.map(({ table }) => table)).toEqual(['invitations']);
        const [{ chain }] = mockSupabase._chains;
        expect(chain.delete).toHaveBeenCalledTimes(1);
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', INVITATION);
        expect(chain.is).toHaveBeenCalledWith('claimed_at', null);
        expect(chain.select).toHaveBeenCalledWith('id');
      });

      it('answers not-deleted for no row and failure for an error, logged by call and code', async () => {
        mockSupabase._mockResponses.invitations = { data: [], error: null };
        await expect(writer.deleteInvitation(INVITATION)).resolves.toEqual({ type: 'not-deleted' });
        mockSupabase._mockResponses.invitations = { data: null, error: { code: '42501', message: 'x' } };
        const { result, records } = await withCapturedLogs(() => writer.deleteInvitation(INVITATION));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('invitations.delete');
        expect(logged).toContain('42501');
        expect(logged).not.toContain(INVITATION);
      });
    });
  });

  describe('project features and the contact opt-in', () => {
    const OTHER_PROJECT = '66666666-6666-4666-8666-666666666666';

    describe('setProjectFeatures', () => {
      it('writes the list of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, ['llm'])).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_features', {
          p_project_id: OTHER_PROJECT,
          p_features: ['llm']
        });
        expect(JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1])).not.toContain(PROJECT_ID);
      });

      it('passes a NULL list to reset the project to the deployment default', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, null)).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_features', {
          p_project_id: OTHER_PROJECT,
          p_features: null
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['23514', 'invalid'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, ['x'])).resolves.toEqual({ type });
      });

      it('logs a refusal by call and code, never the list', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
        const { records } = await withCapturedLogs(() => writer.setProjectFeatures(OTHER_PROJECT, ['secretword']));
        const logged = JSON.stringify(records);
        expect(logged).toContain('set_project_features');
        expect(logged).toContain('42501');
        expect(logged).not.toContain('secretword');
      });
    });

    describe('setProjectLocales', () => {
      it('writes the subset and the default of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectLocales(OTHER_PROJECT, ['fi', 'en'], 'fi')).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_locales', {
          p_project_id: OTHER_PROJECT,
          p_locales: ['fi', 'en'],
          p_default_locale: 'fi'
        });
        expect(JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1])).not.toContain(PROJECT_ID);
      });

      it('passes a NULL list to offer every supported locale', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectLocales(OTHER_PROJECT, null, 'en')).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_locales', {
          p_project_id: OTHER_PROJECT,
          p_locales: null,
          p_default_locale: 'en'
        });
      });

      it.each<[string, Array<string> | null, string]>([
        ['a locale outside the pool', ['fi', 'da'], 'fi'],
        ['an empty list', [], 'fi'],
        ['a repeat', ['fi', 'fi'], 'fi'],
        ['a default outside the list', ['fi', 'en'], 'sv'],
        ['a default outside the pool', null, 'da']
      ])('refuses %s as invalid without a request', async (_label, locales, defaultLocale) => {
        mockSupabase.rpc.mockClear();
        await expect(writer.setProjectLocales(OTHER_PROJECT, locales, defaultLocale)).resolves.toEqual({
          type: 'invalid'
        });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['23514', 'invalid'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectLocales(OTHER_PROJECT, ['en'], 'en')).resolves.toEqual({ type });
      });

      it('logs a refusal by call and code', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
        const { records } = await withCapturedLogs(() => writer.setProjectLocales(OTHER_PROJECT, ['sv'], 'sv'));
        const logged = JSON.stringify(records);
        expect(logged).toContain('set_project_locales');
        expect(logged).toContain('42501');
      });
    });

    describe('getEnabledFeatures', () => {
      it("reads the adapter's project and answers the parsed list", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: ['llm'], error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'success', features: ['llm'] });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('project_features', { p_project_id: PROJECT_ID });
      });

      it('answers an empty list as success', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [], error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'success', features: [] });
      });

      it.each([[['LLM']], ['llm'], [['llm', 'llm']], [null]])('answers %j as failure', async (data) => {
        mockSupabase.rpc.mockResolvedValue({ data, error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'failure' });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'failure'],
        ['22023', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type });
      });
    });

    describe('getAllowedFeatures', () => {
      it("answers null when the adapter's project may use every feature", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.getAllowedFeatures()).resolves.toEqual({ type: 'success', features: null });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('project_allowed_features', { p_project_id: PROJECT_ID });
      });

      it('answers an empty list as success', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [], error: null });
        await expect(writer.getAllowedFeatures()).resolves.toEqual({ type: 'success', features: [] });
      });

      it('answers a value of another shape as failure', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: 'llm', error: null });
        await expect(writer.getAllowedFeatures()).resolves.toEqual({ type: 'failure' });
      });

      it('answers an error as failure', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.getAllowedFeatures()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('setAdminContactOptIn', () => {
      it.each([true, false])("records the caller's opt-in %s on the adapter's project", async (optIn) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setAdminContactOptIn(optIn)).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_admin_contact_opt_in', {
          p_project_id: PROJECT_ID,
          p_opt_in: optIn
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['22023', 'invalid'],
        ['P0002', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setAdminContactOptIn(true)).resolves.toEqual({ type });
      });
    });

    describe('support tickets', () => {
      const TICKET = '55555555-5555-4555-8555-555555555555';
      const VERSION = '2026-12-18T10:00:00.123456+00:00';
      const ROW = {
        id: TICKET,
        reference: 'AB12CD34',
        version: VERSION,
        created_at: '2026-12-18T09:00:00+00:00',
        status: 'open',
        category: 'sign-in',
        message: 'A private message',
        reply_email: 'reporter@example.org',
        reply_verified: false,
        reporter_signed_in: false,
        entity: null,
        context: { app: 'voter' },
        user_agent: 'UA',
        notify_claimed_at: null,
        notify_state: null,
        resolved_at: null,
        resolution_note: null,
        purged: false
      };
      const PAGE = {
        rows: [ROW],
        total: 1,
        may_resolve: true,
        opted_in: false,
        may_opt_in: true,
        default_locale: 'en'
      };
      const ACROSS = {
        rows: [{ project_id: PROJECT_ID, ticket: ROW }],
        total: 1,
        projects: [{ id: PROJECT_ID, name: 'Project', default_locale: 'en', may_resolve: true }]
      };

      describe('listSupportTickets', () => {
        it('asks for one page of 50 on the adapter project with the filters, and null for a filter not set or all', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: PAGE, error: null });
          await expect(
            writer.listSupportTickets({ status: 'resolved', category: 'results', q: 'blank', page: 3 })
          ).resolves.toEqual({ type: 'success', page: PAGE });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets', {
            p_project_id: PROJECT_ID,
            p_status: 'resolved',
            p_category: 'results',
            p_search: 'blank',
            p_offset: 100,
            p_limit: 50
          });
          await writer.listSupportTickets({ status: 'all', page: 1 });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets', {
            p_project_id: PROJECT_ID,
            p_status: null,
            p_category: null,
            p_search: null,
            p_offset: 0,
            p_limit: 50
          });
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.listSupportTickets({ page: 1 })).resolves.toEqual({ type });
        });

        it('answers a page out of shape as one failure, reported without row content', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: { ...PAGE, rows: [{ ...ROW, user_id: 'u1' }] }, error: null });
          const { result, records } = await withCapturedLogs(() => writer.listSupportTickets({ page: 1 }));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records)).not.toContain('A private message');
          expect(JSON.stringify(records)).not.toContain('reporter@example.org');
        });
      });

      describe('listSupportTicketsAcross', () => {
        it('asks for one page of 50 over the projects asked for, null for every project and filter not set', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: ACROSS, error: null });
          await expect(writer.listSupportTicketsAcross({ page: 1 })).resolves.toEqual({
            type: 'success',
            page: ACROSS
          });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets_across', {
            p_project_ids: null,
            p_status: null,
            p_category: null,
            p_search: null,
            p_offset: 0,
            p_limit: 50
          });
          await writer.listSupportTicketsAcross({
            projectIds: [PROJECT_ID],
            status: 'open',
            category: 'other',
            q: 'x',
            page: 2
          });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets_across', {
            p_project_ids: [PROJECT_ID],
            p_status: 'open',
            p_category: 'other',
            p_search: 'x',
            p_offset: 50,
            p_limit: 50
          });
        });

        it.each([
          ['22023', 'invalid'],
          ['42501', 'failure'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.listSupportTicketsAcross({ page: 1 })).resolves.toEqual({ type });
        });

        it('answers a page out of shape as one failure, reported without row content', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: { ...ACROSS, projects: null }, error: null });
          const { result, records } = await withCapturedLogs(() => writer.listSupportTicketsAcross({ page: 1 }));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records)).not.toContain('A private message');
        });
      });

      describe('resolveSupportTickets', () => {
        it('sends the items as id and version, the status and the note, and answers the parsed results', async () => {
          const results = [{ id: TICKET, outcome: 'changed' }];
          mockSupabase.rpc.mockResolvedValue({ data: results, error: null });
          await expect(
            writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'spam', 'Advertising')
          ).resolves.toEqual({ type: 'success', results });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_resolve_support_tickets', {
            p_project_id: PROJECT_ID,
            p_items: [{ id: TICKET, version: VERSION }],
            p_status: 'spam',
            p_note: 'Advertising'
          });
          await writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'open');
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_resolve_support_tickets', {
            p_project_id: PROJECT_ID,
            p_items: [{ id: TICKET, version: VERSION }],
            p_status: 'open',
            p_note: null
          });
        });

        it('answers an empty list as invalid without a call', async () => {
          await expect(writer.resolveSupportTickets([], 'resolved')).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'resolved')).resolves.toEqual({
            type
          });
        });

        it('answers a reply out of shape as one failure', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: [{ id: TICKET, outcome: 'lost' }], error: null });
          const { result, records } = await withCapturedLogs(() =>
            writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'resolved')
          );
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
        });
      });

      describe('deleteSupportTickets', () => {
        it('sends the ids on the adapter project and answers how many were deleted', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: 1, error: null });
          await expect(writer.deleteSupportTickets([TICKET])).resolves.toEqual({ type: 'success', deleted: 1 });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_delete_support_tickets', {
            p_project_id: PROJECT_ID,
            p_ids: [TICKET]
          });
        });

        it('answers an empty list as invalid without a call', async () => {
          await expect(writer.deleteSupportTickets([])).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.deleteSupportTickets([TICKET])).resolves.toEqual({ type });
        });

        it('answers a count out of shape as one failure', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: 'one', error: null });
          const { result, records } = await withCapturedLogs(() => writer.deleteSupportTickets([TICKET]));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
        });
      });
    });
  });
});
