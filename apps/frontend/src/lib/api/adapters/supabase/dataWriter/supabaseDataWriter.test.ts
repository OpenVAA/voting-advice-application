import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BotCheckRefusedError } from '#lib/api/base/botCheckRefusedError.ts';
import { TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseDataWriter } from './supabaseDataWriter';
import { mapRow } from '../utils/mapRow';
import type { LogRecord } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoredGrantClaim } from '#lib/auth/roles.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type * as EntityImageUpload from '../utils/entityImageUpload';

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

/** The project the writer under test is built for, and therefore the one every scoped query and every Storage path must name. */
const PROJECT_ID = TEST_PROJECT_ID;

/** The version of the entity row a write is built on, as the backend gives it: a string that is passed on exactly and never parsed. */
const VERSION = '2026-11-30 10:00:00.123456+00';
/** The version a stored write answers. */
const NEW_VERSION = '2026-11-30T10:05:00.654321+00:00';

// Mock #lib/i18n so tests can assert locale flow into _logout's server POST. The mock replaces the whole module, so the pool-locale test and the project's offered locales are supplied too.
const i18nMocks = vi.hoisted(() => ({ getLocale: vi.fn(() => 'en'), getDefaultLocale: vi.fn(() => 'en') }));
// The database's slot answer is stood in for, so a test's own `rpc` mock answers only the write it is about: the helper is the real one, handed a client whose `request_upload_slot` issues a path of the upload convention with the 20 MiB limit.
vi.mock('../utils/entityImageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof EntityImageUpload>();
  type Options = Parameters<typeof actual.uploadEntityFileToSlot>[0];
  type SlotArgs = { p_entity_type: string; p_entity_id: string; p_extension: string };
  return {
    ...actual,
    uploadEntityFileToSlot: (options: Options) =>
      actual.uploadEntityFileToSlot({
        ...options,
        client: Object.create(options.client, {
          rpc: {
            value: (name: string, args: SlotArgs) =>
              name === 'request_upload_slot'
                ? Promise.resolve({
                    data: {
                      path: `${PROJECT_ID}/${args.p_entity_type}s/${args.p_entity_id}/${crypto.randomUUID()}.${args.p_extension}`,
                      maxBytes: 20971520
                    },
                    error: null
                  })
                : options.client.rpc(name as never, args as never)
          }
        })
      })
  };
});

vi.mock('#lib/i18n/index.ts', () => ({
  getLocale: i18nMocks.getLocale,
  getDefaultLocale: i18nMocks.getDefaultLocale,
  isPoolLocale: (value: unknown) => typeof value === 'string' && ['en', 'fi', 'sv'].includes(value),
  getProjectLocales: () => ['en', 'fi', 'sv']
}));

/**
 * One recorded PostgREST chain. Every builder method returns the chain itself, and the chain is thenable, so a test can await the query and then read what was called on it.
 *
 * The writer reaches every project-scoped table through the adapter's `scopedFrom` facade, which appends `.eq('project_id', …)` to a builder the test never holds a reference to otherwise. Retaining the chain is what makes that filter observable; without it an assertion claiming to check the project filter would be checking nothing.
 * @param table - The table the chain was created for.
 * @param responses - The per-table response map the chain resolves from.
 * @returns The chain.
 */
function createChain(table: string, responses: Record<string, { data: unknown; error: unknown }>) {
  /**
   * The response this chain's table is configured to answer with, read at settle time so a test may configure it after the chain was handed out.
   * @returns The configured response, or an empty one.
   */
  function settle() {
    return Promise.resolve(responses[table] ?? { data: null, error: null });
  }
  const chain = {
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    upsert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockImplementation(settle),
    maybeSingle: vi.fn().mockImplementation(settle),
    then: undefined as unknown as PromiseLike<unknown>['then']
  };
  // Params are left unannotated so they are contextually typed from PromiseLike<unknown>['then'], matching the field type.
  chain.then = (resolve, reject) => settle().then(resolve, reject);
  return chain;
}

/**
 * Creates a mock Supabase client with auth methods as vi.fn() stubs and a recording chain behind `from`.
 */
function createMockSupabaseClient() {
  const mockResponses: Record<string, { data: unknown; error: unknown }> = {};
  const chains: Array<{ table: string; chain: ReturnType<typeof createChain> }> = [];
  const authListeners = new Set<AuthListener>();

  return {
    auth: {
      signOut: vi.fn(),
      updateUser: vi.fn(),
      getUser: vi.fn(),
      getSession: vi.fn(),
      setSession: vi.fn(),
      mfa: { listFactors: vi.fn(), challengeAndVerify: vi.fn() },
      onAuthStateChange: vi.fn((callback: AuthListener) => {
        authListeners.add(callback);
        const subscription = { unsubscribe: vi.fn(() => authListeners.delete(callback)) };
        return { data: { subscription } };
      })
    },
    rpc: vi.fn(),
    from: vi.fn((table: string) => {
      const chain = createChain(table, mockResponses);
      chains.push({ table, chain });
      return chain;
    }),
    storage: {
      from: vi.fn()
    },
    functions: {
      invoke: vi.fn()
    },
    _mockResponses: mockResponses,
    _chains: chains,
    /**
     * Tell every subscriber of the client's auth events of one event, as the auth library does in this document, or on a message from another tab.
     * @param event - The event's name.
     */
    _emitAuthEvent: (event: string) => {
      for (const listener of [...authListeners]) listener(event, null);
    }
  };
}

/** A subscriber of the mock client's auth events. */
type AuthListener = (event: string, session: null) => void;

/**
 * Every `(column, value)` pair passed to `.eq()` on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.eq()` call, across every chain created for that table.
 */
function eqCallsFor(client: MockClient, table: string): Array<[string, unknown]> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.eq.mock.calls as Array<[string, unknown]>);
}

/**
 * Every table name `from` was called with, in call order.
 *
 * The assertions below count these rather than only checking membership: an extra round-trip is observable only as an extra table reached.
 * @param client - The mock client under test.
 * @returns The table names.
 */
function tablesReached(client: MockClient): Array<string> {
  return client.from.mock.calls.map((call) => call[0] as string);
}

/**
 * The arguments of the one RPC call a test made.
 * @param client - The mock client under test.
 * @returns The arguments object of that call. The test fails when the client was not called exactly once.
 */
function onlyRpcArguments(client: MockClient) {
  expect(client.rpc).toHaveBeenCalledTimes(1);
  return client.rpc.mock.calls[0][1];
}

/**
 * Answer the property write's function call: the columns it stored with the row's new version, or the error it raised.
 * @param client - The mock client under test.
 * @param data - The stored columns, or `null` for a call that raised.
 * @param error - The raised error, or `null`.
 */
function mockPropertiesRpc(client: MockClient, data: Record<string, unknown> | null, error: unknown = null): void {
  client.rpc.mockResolvedValue({ data: data && { ...data, updated_at: NEW_VERSION }, error });
}

/**
 * The properties each property write sent, in their stored form.
 * @param client - The mock client under test.
 * @returns One entry per `update_entity_properties` call, holding its `p_properties`.
 */
function propertiesSent(client: MockClient): Array<Array<unknown>> {
  return (client.rpc.mock.calls as Array<[string, { p_properties?: unknown }]>)
    .filter(([name]) => name === 'update_entity_properties')
    .map(([, args]) => [args.p_properties]);
}

/**
 * The argument list of every `.upsert()` call on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.upsert()` call, each holding every argument the call was given.
 */
function upsertCallsFor(client: MockClient, table: string): Array<Array<unknown>> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.upsert.mock.calls as Array<Array<unknown>>);
}

type MockClient = ReturnType<typeof createMockSupabaseClient>;
// reason: createMockSupabaseClient is structural-only; SupabaseClient<Database> has 50+ methods we don't mock
function asSupabaseMock(m: MockClient): SupabaseClient<Database> {
  return m as unknown as SupabaseClient<Database>;
}

/**
 * Stub a session that PASSES verification: `getUser()` returns the user — the round-trip `_getBasicUserData` makes FIRST — and `getSession()` returns the access token whose grant claim the coarse role is then derived from.
 *
 * Both halves are required, and that is the point. A stub supplying only `getSession` describes a token no auth server ever confirmed, which is exactly the forged-cookie shape the rejection case below asserts against.
 * @param client - The mock client to stub.
 * @param options.user - The user the verification round-trip returns.
 * @param options.grants - The `grants` claim encoded into the access token.
 */
function mockVerifiedSession(
  client: MockClient,
  { user, grants }: { user: Record<string, unknown>; grants: Array<Record<string, unknown>> }
): void {
  const accessToken = `header.${btoa(JSON.stringify({ grants }))}.signature`;
  client.auth.getUser.mockResolvedValue({ data: { user }, error: null });
  client.auth.getSession.mockResolvedValue({ data: { session: { user, access_token: accessToken } }, error: null });
}

/**
 * Run `write` with the structured logger capturing into an array, then restore the silent default.
 * The logger's configuration is module-scoped and starts at `'silent'`, so a parse-failure record is invisible until the level is raised. The restore runs in a `finally` so one failing expectation cannot leave the level raised for the rest of the file. Same shape as the helper in `supabaseDataProvider.test.ts`; the `'warn'` threshold admits the `error`-level records these sites emit.
 * @param write - The writer call under test.
 * @returns The call's result and every record emitted while it ran.
 */
async function withCapturedLogs<TResult>(
  write: () => Promise<TResult>
): Promise<{ result: TResult; records: Array<LogRecord> }> {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    const result = await write();
    return { result, records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

/**
 * Stub the RPCs the user-data read makes: the list of the caller's entities, awaited directly, the one-entity read, awaited through `maybeSingle()`, and the entity's nominations, awaited directly.
 * @param client - The mock client to stub.
 * @param options.list - What `get_user_entities` resolves with. Defaults to one candidate entry, `cand-1`.
 * @param options.row - What the one-entity read resolves with.
 * @param options.nominations - What `get_entity_nominations` resolves with. When it is not given, a call of that function fails the test.
 * @returns The `maybeSingle` stub, so a test can assert whether the one-entity read was made.
 */
function mockEntityRpcs(
  client: MockClient,
  {
    list = { data: { entities: [listedCandidate('cand-1')] }, error: null },
    row,
    nominations
  }: {
    list?: { data: unknown; error: unknown };
    row: { data: unknown; error: unknown };
    nominations?: { data: unknown; error: unknown };
  }
) {
  const maybeSingle = vi.fn().mockResolvedValue(row);
  client.rpc.mockImplementation((name: string) => {
    if (name === 'get_user_entities') return Promise.resolve(list);
    if (name === 'get_entity_user_data') return { maybeSingle };
    if (name === 'get_entity_nominations' && nominations) return Promise.resolve(nominations);
    throw new Error(`Unexpected RPC in this test: ${name}`);
  });
  return maybeSingle;
}

/**
 * One nomination as `get_entity_nominations` states it: under an organization's nomination, with every column stored.
 * @param overrides - Members to state otherwise.
 * @returns The element.
 */
function nominationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'nom-1',
    election_id: 'el-1',
    election_name: { en: 'Election', fi: 'Vaalit' },
    constituency_id: 'co-1',
    constituency_name: { en: 'Constituency', fi: 'Vaalipiiri' },
    election_round: 2,
    election_symbol: '42',
    confirmed: true,
    custom_data: { requestedParentOrganization: 'A party' },
    updated_at: '2026-10-01T12:00:00.123456+00:00',
    writable: true,
    confirmed_under: 0,
    parent: {
      entity_type: 'organization',
      entity_id: 'org-1',
      name: { en: 'The Party', fi: 'Puolue' },
      short_name: { en: 'TP', fi: 'P' }
    },
    ...overrides
  };
}

/**
 * One candidate entry as `get_user_entities` lists it.
 * @param id - The candidate's id.
 * @returns The entry.
 */
function listedCandidate(id: string) {
  return {
    entity_type: 'candidate',
    id,
    first_name: 'Test',
    last_name: 'Candidate',
    short_name: null,
    image: null,
    color: null,
    confirmed: true
  };
}

/**
 * One organization entry as `get_user_entities` lists it.
 * @param id - The organization's id.
 * @returns The entry.
 */
function listedOrganization(id: string) {
  return {
    entity_type: 'organization',
    id,
    name: { en: 'Test Organization' },
    short_name: null,
    image: null,
    color: null,
    confirmed: true
  };
}

describe('SupabaseDataWriter', () => {
  let writer: SupabaseDataWriter;
  let mockSupabase: MockClient;

  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    const config: SupabaseAdapterConfig = {
      fetch: vi.fn(),
      client: asSupabaseMock(mockSupabase),
      projectId: TEST_PROJECT_ID
    };
    writer = new SupabaseDataWriter(config);
    // Mock global fetch for _logout's server-side cookie clearing call
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true });
  });

  describe('logout (via backendLogout)', () => {
    it('calls signOut with scope local and returns success', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });

      const result = await writer.backendLogout();

      expect(mockSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(result).toEqual({ type: 'success' });
    });

    it('throws Error on Supabase signOut failure', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({
        error: { message: 'Session not found' }
      });

      await expect(writer.backendLogout()).rejects.toThrow('Session not found');
    });
  });

  describe('logout (public override)', () => {
    beforeEach(() => {
      i18nMocks.getLocale.mockReturnValue('en');
    });

    it('calls signOut directly without posting to universal logout route', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });

      const result = await writer.logout();

      expect(mockSupabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(result).toEqual({ type: 'success' });
    });

    it('rejects without signing the browser out when the server could not clear the session cookies', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });
      globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 502 });

      await expect(writer.logout()).rejects.toThrow(/502/);
      expect(mockSupabase.auth.signOut).not.toHaveBeenCalled();
    });

    it('posts the cookie-clear request to the endpoint the route map names', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });

      await writer.logout();

      expect(globalThis.fetch).toHaveBeenCalledWith(ROUTE.AuthLogout, { method: 'POST' });
      expect(globalThis.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' });
    });

    it('does not assemble the endpoint from the current locale (regression guard for the doubled-prefix bug)', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });
      // The endpoint clears httpOnly cookies and answers json; it is the same endpoint in every locale. An implementation that reached for the current locale would emit a different URL here than in the case above, and the two assertions together are what pins that it does not.
      i18nMocks.getLocale.mockReturnValue('fi');

      await writer.logout();

      expect(globalThis.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' });
    });

    it('does not derive the endpoint from window.location.pathname (regression guard for the /contestant-prefix bug)', async () => {
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });
      // Simulate an unprefixed candidate route URL. Reading the locale from the first path segment would take "contestant" for a locale and put it in front of the endpoint from exactly this input.
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { pathname: '/contestant/auth/logout', origin: 'http://localhost' }
      });

      await writer.logout();

      expect(globalThis.fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' });
    });
  });

  describe('onSignOut', () => {
    it('reports a sign-out the auth library announces while this writer signs out as made here', async () => {
      mockSupabase.auth.signOut.mockImplementation(async () => {
        mockSupabase._emitAuthEvent('SIGNED_OUT');
        return { error: null };
      });
      const handler = vi.fn();
      writer.onSignOut(handler);

      await writer.logout();

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith('here');
    });

    it('reports a sign-out announced while another writer of the same document signs out as made here', async () => {
      mockSupabase.auth.signOut.mockImplementation(async () => {
        mockSupabase._emitAuthEvent('SIGNED_OUT');
        return { error: null };
      });
      const otherWriter = new SupabaseDataWriter({
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID
      });
      const handler = vi.fn();
      writer.onSignOut(handler);

      await otherWriter.logout();

      expect(handler).toHaveBeenCalledWith('here');
    });

    it('reports a sign-out announced while no sign-out of this document runs as made elsewhere', async () => {
      const handler = vi.fn();
      writer.onSignOut(handler);

      mockSupabase._emitAuthEvent('SIGNED_OUT');

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith('elsewhere');
    });

    it('reports a sign-out announced after this document’s sign-out ended, or failed, as made elsewhere', async () => {
      mockSupabase.auth.signOut.mockResolvedValueOnce({ error: null });
      mockSupabase.auth.signOut.mockResolvedValueOnce({ error: { message: 'Session not found' } });
      const handler = vi.fn();
      writer.onSignOut(handler);

      await writer.logout();
      mockSupabase._emitAuthEvent('SIGNED_OUT');
      await expect(writer.logout()).rejects.toThrow('Session not found');
      mockSupabase._emitAuthEvent('SIGNED_OUT');

      expect(handler.mock.calls).toEqual([['elsewhere'], ['elsewhere']]);
    });

    it('does not report an auth event other than a sign-out', () => {
      const handler = vi.fn();
      writer.onSignOut(handler);

      for (const event of ['INITIAL_SESSION', 'SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED', 'PASSWORD_RECOVERY'])
        mockSupabase._emitAuthEvent(event);

      expect(handler).not.toHaveBeenCalled();
    });

    it('returns the function that ends the subscription', () => {
      const handler = vi.fn();
      const unsubscribe = writer.onSignOut(handler);

      unsubscribe();
      mockSupabase._emitAuthEvent('SIGNED_OUT');

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('setPassword', () => {
    it('calls updateUser with the new password, then ends the other sessions', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
      mockSupabase.auth.signOut.mockResolvedValue({ error: null });

      const result = await writer.setPassword({
        password: 'newpass'
      });

      expect(mockSupabase.auth.updateUser).toHaveBeenCalledWith({ password: 'newpass' });
      expect(mockSupabase.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'others' });
      expect(result).toEqual({ type: 'success' });
    });

    it('sends the current password when one is given', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
      await writer.setPassword({ password: 'newpass', currentPassword: 'oldpass' });
      expect(mockSupabase.auth.updateUser).toHaveBeenCalledWith({ password: 'newpass', current_password: 'oldpass' });
    });

    it('keeps the new password when the other sessions cannot be ended', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
      mockSupabase.auth.signOut.mockRejectedValue(new Error('offline'));
      expect(await writer.setPassword({ password: 'newpass' })).toEqual({ type: 'success' });
    });

    it.each([
      ['current_password_required', 'current-password-required'],
      ['current_password_invalid', 'current-password-wrong']
    ])('answers a refusal naming its reason for %s, and ends no session', async (code, reason) => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: { code, message: 'x' } });
      expect(await writer.setPassword({ password: 'newpass' })).toEqual({ type: 'refused', reason });
      expect(mockSupabase.auth.signOut).not.toHaveBeenCalled();
    });

    it('throws Error on Supabase failure', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({
        data: {},
        error: { message: 'Password too short' }
      });

      await expect(writer.setPassword({ password: 'x' })).rejects.toThrow('Password too short');
    });
  });

  describe('deleteAccount', () => {
    it('calls delete_own_account and answers a success', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
      expect(await writer.deleteAccount()).toEqual({ type: 'success' });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_own_account');
    });

    it('answers a failure when the database refuses the caller', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
      expect(await writer.deleteAccount()).toEqual({ type: 'failure' });
    });

    it('throws on any other error', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'down' } });
      await expect(writer.deleteAccount()).rejects.toThrow('deleteAccount: down');
    });
  });

  describe('getSecondFactor', () => {
    it('answers the three facts the database gives for the caller', async () => {
      const state = { enrolled: true, owed: false, required: true };
      mockSupabase.rpc.mockResolvedValue({ data: state, error: null });
      expect(await writer.getSecondFactor()).toEqual(state);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_caller_second_factor', {});
    });

    it('names the project and answers whether the caller owes it a second factor when asked for it', async () => {
      const state = { enrolled: false, owed: false, required: false };
      mockSupabase.rpc.mockResolvedValue({ data: { ...state, contestant_owed: true }, error: null });
      expect(await writer.getSecondFactor({ contestant: true })).toEqual({ ...state, contestantOwed: true });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_caller_second_factor', { p_project_id: PROJECT_ID });
    });

    it('throws when what a contestant owes is no boolean', async () => {
      const data = { enrolled: false, owed: false, contestant_owed: 'sometimes' };
      mockSupabase.rpc.mockResolvedValue({ data, error: null });
      await expect(writer.getSecondFactor({ contestant: true })).rejects.toThrow();
    });

    it('reads an answer that does not say whether the factor is required as not requiring it', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { enrolled: true, owed: false }, error: null });
      expect(await writer.getSecondFactor()).toEqual({ enrolled: true, owed: false, required: false });
    });

    it('throws on an answer that lacks whether the factor is set up or owed, or says it in another type', async () => {
      for (const data of [{ enrolled: true }, { owed: false }, { enrolled: true, owed: false, required: 'yes' }]) {
        mockSupabase.rpc.mockResolvedValue({ data, error: null });
        await expect(writer.getSecondFactor()).rejects.toThrow();
      }
    });
  });

  describe('verifySecondFactor', () => {
    /** The writer's own `fetch`, through which the refusal is posted. */
    let post: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      post = vi.fn().mockResolvedValue(new Response('{"type":"success"}', { status: 200 }));
      writer = new SupabaseDataWriter({
        fetch: post as unknown as typeof fetch,
        client: asSupabaseMock(mockSupabase),
        projectId: null
      });
    });

    it('answers a success for a right code of the factor given, and posts nothing', async () => {
      mockSupabase.auth.mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
      expect(await writer.verifySecondFactor({ code: '123456', factorId: 'f-1' })).toEqual({ type: 'success' });
      expect(mockSupabase.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f-1', code: '123456' });
      expect(mockSupabase.auth.mfa.listFactors).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
    });

    it("checks the code against the account's verified factor when none is given", async () => {
      mockSupabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'f-2' }], all: [] }, error: null });
      mockSupabase.auth.mfa.challengeAndVerify.mockResolvedValue({ data: {}, error: null });
      await writer.verifySecondFactor({ code: '123456' });
      expect(mockSupabase.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f-2', code: '123456' });
    });

    it.each([
      [422, 'wrong', '/api/auth/second-factor-refused'],
      [429, 'throttled', '/api/auth/second-factor-refused?throttled']
    ])(
      'answers a failure for a %i naming the reason %s, and posts the refusal to the server',
      async (status, reason, url) => {
        mockSupabase.auth.mfa.challengeAndVerify.mockResolvedValue({ data: null, error: { status, message: 'x' } });
        expect(await writer.verifySecondFactor({ code: '123456', factorId: 'f-1' })).toEqual({
          type: 'failure',
          reason
        });
        expect(post).toHaveBeenCalledExactlyOnceWith(url, expect.objectContaining({ method: 'POST' }));
      }
    );

    it('answers the failure when the post of the refusal fails', async () => {
      post.mockRejectedValue(new Error('offline'));
      mockSupabase.auth.mfa.challengeAndVerify.mockResolvedValue({ data: null, error: { status: 422, message: 'x' } });
      expect(await writer.verifySecondFactor({ code: '123456', factorId: 'f-1' })).toEqual({
        type: 'failure',
        reason: 'wrong'
      });
    });

    it('throws on any other error, and posts nothing', async () => {
      mockSupabase.auth.mfa.challengeAndVerify.mockResolvedValue({
        data: null,
        error: { status: 500, message: 'down' }
      });
      await expect(writer.verifySecondFactor({ code: '123456', factorId: 'f-1' })).rejects.toThrow(
        'verifySecondFactor: down'
      );
      expect(post).not.toHaveBeenCalled();
    });
  });

  describe('updateUserSettings', () => {
    it("stores a supported locale as the preferred_locale of the user's own metadata", async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });

      const result = await writer.updateUserSettings({ settings: { preferredLocale: 'sv' } });

      expect(mockSupabase.auth.updateUser).toHaveBeenCalledTimes(1);
      expect(mockSupabase.auth.updateUser).toHaveBeenCalledWith({ data: { preferred_locale: 'sv' } });
      expect(result).toEqual({ preferredLocale: 'sv' });
    });

    it.each([
      ['a code that is not a supported locale', 'xx'],
      ['an empty string', ''],
      ['no locale', undefined]
    ])('refuses %s and writes nothing', async (_, preferredLocale) => {
      await expect(writer.updateUserSettings({ settings: { preferredLocale } })).rejects.toThrow('updateUserSettings');
      expect(mockSupabase.auth.updateUser).not.toHaveBeenCalled();
    });

    it('rejects naming the method when the auth service refuses the write', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ data: {}, error: { message: 'Session expired' } });

      const call = writer.updateUserSettings({ settings: { preferredLocale: 'fi' } });
      await expect(call).rejects.toThrow('updateUserSettings: Session expired');
    });
  });

  describe('acceptTermsOfUse', () => {
    // Both arguments are pinned, and exactly. A payload naming the user or the time is refused by the column privilege, and an upsert without the ignore-duplicates option is refused on a repeat, a failure no mocked client can show.
    it('issues one ignore-duplicates upsert stating nothing but the project', async () => {
      const result = await writer.acceptTermsOfUse();

      expect(upsertCallsFor(mockSupabase, 'terms_of_use_acceptances')).toEqual([
        [{ project_id: PROJECT_ID }, { ignoreDuplicates: true }]
      ]);
      expect(tablesReached(mockSupabase)).toEqual(['terms_of_use_acceptances']);
      expect(result).toEqual({ type: 'success' });
    });

    it('rejects with the method named when the write fails', async () => {
      mockSupabase._mockResponses['terms_of_use_acceptances'] = {
        data: null,
        error: { message: 'permission denied for table terms_of_use_acceptances' }
      };

      await expect(writer.acceptTermsOfUse()).rejects.toThrow(
        /^acceptTermsOfUse: permission denied for table terms_of_use_acceptances$/
      );
    });
  });

  describe('updateAnswers (merge mode)', () => {
    it('calls upsert_answers RPC with overwrite=false', async () => {
      const mockAnswers = { q1: { value: 3 }, q2: { value: 'text' } };
      const returnedAnswers = { q1: { value: 3 }, q2: { value: 'text' }, q3: { value: 1 } };
      mockSupabase.rpc.mockResolvedValue({ data: { answers: returnedAnswers, updated_at: NEW_VERSION }, error: null });

      const result = await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: mockAnswers
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('upsert_answers', {
        p_entity_type: 'candidate',
        p_entity_id: 'entity-1',
        p_answers: mockAnswers,
        p_expected_version: VERSION,
        p_overwrite: false
      });
      expect(result).toEqual({ type: 'saved', answers: returnedAnswers, version: NEW_VERSION });
    });
  });

  describe('overwriteAnswers (overwrite mode)', () => {
    it('calls upsert_answers RPC with overwrite=true', async () => {
      const mockAnswers = { q1: { value: 5 } };
      mockSupabase.rpc.mockResolvedValue({ data: { answers: mockAnswers, updated_at: NEW_VERSION }, error: null });

      const result = await writer.overwriteAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: mockAnswers
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('upsert_answers', {
        p_entity_type: 'candidate',
        p_entity_id: 'entity-1',
        p_answers: mockAnswers,
        p_expected_version: VERSION,
        p_overwrite: true
      });
      expect(result).toEqual({ type: 'saved', answers: mockAnswers, version: NEW_VERSION });
    });
  });

  describe('updateAnswers with File upload', () => {
    it('uploads File objects to Storage and replaces with path in answers', async () => {
      const mockFile = new File(['image-data'], 'photo.png', { type: 'image/png' });
      const mockAnswers = {
        'q-text': { value: 'hello' },
        'q-image': { value: mockFile, info: { en: 'My photo' } }
      };

      // Mock storage upload
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });

      // Mock upsert_answers RPC
      const expectedAnswers = {
        'q-text': { value: 'hello' },
        'q-image': {
          value: { path: expect.stringMatching(new RegExp(`^${PROJECT_ID}/candidates/entity-1/.*\\.png$`)) },
          info: { en: 'My photo' }
        }
      };
      mockSupabase.rpc.mockResolvedValue({ data: { answers: expectedAnswers, updated_at: NEW_VERSION }, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: mockAnswers
      });

      // Verify storage upload was called
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('public-assets');
      expect(uploadMock).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`^${PROJECT_ID}/candidates/entity-1/.*\\.png$`)),
        mockFile,
        { cacheControl: '31536000, immutable', upsert: false }
      );

      // Verify RPC was called with path object instead of File
      expect(mockSupabase.rpc).toHaveBeenCalledWith('upsert_answers', {
        p_entity_type: 'candidate',
        p_entity_id: 'entity-1',
        p_answers: expectedAnswers,
        p_expected_version: VERSION,
        p_overwrite: false
      });
    });

    // `file.name` is fully controlled by the uploading candidate. Taking `name.split('.').pop()` verbatim would turn `a.b/c/d` into the extension `"/d"` and a path of `…/<uuid>./d` — an uploader-chosen sub-path inside the prefix, copied on into the stored `{ path }` and from there into a public URL. Each case below is a shape that derivation admits and the whitelist does not.
    it.each([
      ['a slash-bearing name that placed objects at a chosen sub-path', 'evil.png/../../elsewhere/x'],
      ['a name whose suffix is not an image extension at all', 'payload.svg'],
      ['a name carrying no extension', 'no-extension-here'],
      ['a name whose suffix carries control and URL-significant characters', 'photo.p%3Fng#frag']
    ])('sanitizes the Storage object path for %s', async (_case, fileName) => {
      const mockFile = new File(['image-data'], fileName, { type: 'image/png' });
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      mockSupabase.rpc.mockResolvedValue({ data: {}, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-image': { value: mockFile } }
      });

      const [storagePath] = uploadMock.mock.calls[0];
      // The whole path is a member of the known language: prefix, one UUID, one whitelisted extension, nothing else.
      expect(storagePath).toMatch(
        new RegExp(`^${PROJECT_ID}/candidates/entity-1/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|gif|avif)$`)
      );
    });

    it('keeps a legitimate whitelisted extension, case-insensitively', async () => {
      const mockFile = new File(['image-data'], 'Portrait.WEBP', { type: 'image/webp' });
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      mockSupabase.rpc.mockResolvedValue({ data: {}, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-image': { value: mockFile } }
      });

      expect(uploadMock.mock.calls[0][0]).toMatch(/\.webp$/);
    });

    it.each([
      ['changed', { code: 'OV007', message: 'upsert_answers: the entity has changed since it was read' }],
      ['locked', { code: 'OV002', message: 'upsert_answers: answers are locked in this project' }],
      ['any other error', { message: 'RPC failed' }]
    ])('removes the uploaded file when the write is refused as %s', async (_case, error) => {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock, remove: removeMock });
      mockSupabase.rpc.mockResolvedValue({ data: null, error });

      await writer
        .updateAnswers({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'entity-1' },
          answers: { 'q-image': { value: new File(['image-data'], 'photo.png', { type: 'image/png' }) } }
        })
        .catch(() => undefined);

      expect(removeMock).toHaveBeenCalledWith([uploadMock.mock.calls[0][0]]);
    });

    it('keeps the uploaded file when the write lands', async () => {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock, remove: removeMock });
      mockSupabase.rpc.mockResolvedValue({ data: { answers: {}, updated_at: NEW_VERSION }, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-image': { value: new File(['image-data'], 'photo.png', { type: 'image/png' }) } }
      });

      expect(removeMock).not.toHaveBeenCalled();
    });
  });

  describe('updateAnswers error handling', () => {
    it('throws on RPC error', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'RPC failed' } });

      await expect(
        writer.updateAnswers({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'entity-1' },
          answers: { q1: { value: 1 } }
        })
      ).rejects.toThrow('setAnswers: RPC failed');
    });

    it('answers answersLocked when the database refuses the write because answers are locked', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { code: 'OV002', message: 'upsert_answers: answers are locked in this project' }
      });

      const result = await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { q1: { value: 1 } }
      });

      expect(result).toEqual({ type: 'answersLocked' });
    });

    it('answers answersLocked for an overwrite the lock refuses', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { code: 'OV002', message: 'upsert_answers: answers are locked in this project' }
      });

      const result = await writer.overwriteAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { q1: { value: 1 } }
      });

      expect(result).toEqual({ type: 'answersLocked' });
    });

    it.each([
      ['a refused privilege', { code: '42501', message: 'permission denied for function upsert_answers' }],
      [
        'another code with the same text',
        { code: '42501', message: 'upsert_answers: answers are locked in this project' }
      ],
      ['the same text with no code', { message: 'upsert_answers: answers are locked in this project' }],
      ['another of the refusal codes', { code: 'OV003', message: 'upsert_answers: answers are locked in this project' }]
    ])('throws the method error, and does not answer answersLocked, for %s', async (_shape, error) => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error });

      const write = writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { q1: { value: 1 } }
      });

      await expect(write).rejects.toThrow(/^setAnswers: /);
    });

    it('answers storageFull when a file has no room, and removes the files uploaded before it', async () => {
      const uploadMock = vi
        .fn()
        .mockResolvedValueOnce({ data: { path: 'uploaded' }, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'new row violates row-level security policy' } });
      const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock, remove: removeMock });
      mockSupabase.rpc.mockResolvedValue({ data: false, error: null });
      const file = new File(['data'], 'img.jpg', { type: 'image/jpeg' });

      const result = await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-first': { value: file }, 'q-second': { value: file } }
      });

      expect(result).toEqual({ type: 'storageFull' });
      expect(removeMock).toHaveBeenCalledWith([uploadMock.mock.calls[0][0]]);
      expect(mockSupabase.rpc.mock.calls.map(([name]) => name)).toEqual(['storage_has_room']);
    });

    it("answers fileTooLarge with the limit when a file is over its question's, and removes the files uploaded before it", async () => {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock, remove: removeMock });
      const file = new File(['data'], 'img.jpg', { type: 'image/jpeg' });
      const tooLarge = new File(['data'], 'large.jpg', { type: 'image/jpeg' });
      Object.defineProperty(tooLarge, 'size', { value: 20971521 });

      const result = await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-first': { value: file }, 'q-second': { value: tooLarge } }
      });

      expect(result).toEqual({ type: 'fileTooLarge', maxBytes: 20971520 });
      expect(uploadMock).toHaveBeenCalledTimes(1);
      expect(removeMock).toHaveBeenCalledWith([uploadMock.mock.calls[0][0]]);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it('throws on Storage upload error', async () => {
      const mockFile = new File(['data'], 'img.jpg', { type: 'image/jpeg' });

      // Mock storage upload failure
      const uploadMock = vi.fn().mockResolvedValue({ data: null, error: { message: 'Bucket full' } });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });

      await expect(
        writer.updateAnswers({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'entity-1' },
          answers: { 'q-img': { value: mockFile } }
        })
      ).rejects.toThrow('Image upload failed: Bucket full');
    });
  });

  /**
   * The post-upsert read-back, which is a status BRANCH rather than a collapse.
   *
   * The write itself is never in doubt in any of these cases — the RPC resolves without an error. What is under test is what the adapter REPORTS about a write whose result it could not validate. A collapse to `parseAnswersColumn(...).value ?? {}` would turn a malformed read-back into a truthy empty answers map that the candidate store would treat as a verified save.
   */
  describe('_setAnswers read-back', () => {
    const target = { type: 'candidate', id: 'entity-1' } as const;
    const answers = { q1: { value: 3 } };

    it('returns the parsed answers and emits no record when the read-back is clean', async () => {
      const readBack = { q1: { value: 3 }, q2: { value: 'text' } };
      mockSupabase.rpc.mockResolvedValue({ data: { answers: readBack, updated_at: NEW_VERSION }, error: null });

      const { result, records } = await withCapturedLogs(() =>
        writer.updateAnswers({ expectedVersion: VERSION, target, answers })
      );

      expect(result).toEqual({ type: 'saved', answers: readBack, version: NEW_VERSION });
      expect(records).toHaveLength(0);
    });

    it('returns the unverified result when the read-back is malformed, and reports it exactly once', async () => {
      // Every entry is malformed, so partial preserve keeps nothing — the case a collapse would report as a truthy `{}`.
      mockSupabase.rpc.mockResolvedValue({
        data: { answers: { q1: 'not-an-answer-object' }, updated_at: NEW_VERSION },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.updateAnswers({ expectedVersion: VERSION, target, answers })
      );

      // NOT `{}`: an unverified write and an entity with no answers are different facts and must not be the same value.
      expect(result).toEqual({ type: 'unverified', version: NEW_VERSION });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.column).toBe('upsert_answers.result');
      expect(records[0].attributes?.id).toBe('entity-1');
      expect(records[0].attributes?.issues).toEqual(['q1']);
    });

    it('returns the unverified result when the read-back is genuinely absent', async () => {
      // An absent read-back leaves the write exactly as unverified as a malformed one, so it resolves to the same result. Absence is not a parse failure, so no record is emitted for it.
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });

      const { result, records } = await withCapturedLogs(() =>
        writer.updateAnswers({ expectedVersion: VERSION, target, answers })
      );

      expect(result).toEqual({ type: 'unverified', version: undefined });
      expect(records).toHaveLength(0);
    });

    it('never carries any part of the answers payload into the record', async () => {
      // A candidate's answer text is author-supplied content that may carry personal data. The refused KEY name is disclosed; what was stored under and beside it is not.
      const secret = 'MY_SECRET_ANSWER_TEXT';
      mockSupabase.rpc.mockResolvedValue({
        data: { answers: { q1: { value: secret, bogusAnswerKey: 1 } }, updated_at: NEW_VERSION },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.updateAnswers({ expectedVersion: VERSION, target, answers })
      );

      expect(result).toEqual({ type: 'unverified', version: NEW_VERSION });
      expect(records).toHaveLength(1);
      // The exhaustive assertion is what proves nothing else rode along.
      expect(records[0].attributes).toEqual({
        column: 'upsert_answers.result',
        id: 'entity-1',
        issues: ['q1'],
        rejectedKeys: ['bogusAnswerKey'],
        preserved: true
      });
      expect(JSON.stringify(records[0])).not.toContain(secret);
    });

    it('reports a stored write whose reply holds no version as unverified, with no version', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { answers: { q1: { value: 3 } } }, error: null });

      const result = await writer.updateAnswers({ expectedVersion: VERSION, target, answers });

      expect(result).toEqual({ type: 'unverified', version: undefined });
    });

    it('passes the version on exactly as it was given, never reformatted', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { answers: {}, updated_at: NEW_VERSION }, error: null });

      await writer.updateAnswers({ expectedVersion: VERSION, target, answers });

      expect(onlyRpcArguments(mockSupabase)).toMatchObject({ p_expected_version: VERSION });
    });

    it.each(['updateAnswers', 'overwriteAnswers'] as const)(
      '%s resolves to the changed result when the row has been written since the version, and does not throw',
      async (method) => {
        mockSupabase.rpc.mockResolvedValue({
          data: null,
          error: { code: 'OV007', message: 'upsert_answers: the entity has changed since it was read' }
        });

        const result = await writer[method]({ expectedVersion: VERSION, target, answers });

        expect(result).toEqual({ type: 'changed' });
      }
    );

    it('resolves to the questions-changed result when an answered question has been made a draft since it was read', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { code: 'OV011', message: 'Question q1 is a draft and takes no answers' }
      });

      const result = await writer.updateAnswers({ expectedVersion: VERSION, target, answers });

      expect(result).toEqual({ type: 'questionsChanged' });
    });

    it('names the question whose answer is outside its limit, from the detail of the refusal', async () => {
      const questionId = '00000000-0000-0000-0000-0000000000a1';
      mockSupabase.rpc.mockResolvedValue({
        data: null,
        error: { code: 'OV025', message: 'outside its limit', details: JSON.stringify({ questionId, limit: 'max' }) }
      });

      const result = await writer.updateAnswers({ expectedVersion: VERSION, target, answers });

      expect(result).toEqual({ type: 'answerOutsideLimit', questionId });
    });

    it.each([null, 'max', '{"limit":"max"}'])(
      'throws when the refusal of an answer outside its limit names no question: %s',
      async (details) => {
        mockSupabase.rpc.mockResolvedValue({
          data: null,
          error: { code: 'OV025', message: 'outside its limit', details }
        });

        await expect(writer.updateAnswers({ expectedVersion: VERSION, target, answers })).rejects.toThrow(
          'The answer of validate_answers_jsonb did not match its schema'
        );
      }
    );

    it('still throws on an RPC error — a failed write is not an unverified one', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'RPC failed' } });

      await expect(writer.updateAnswers({ expectedVersion: VERSION, target, answers })).rejects.toThrow(
        'setAnswers: RPC failed'
      );
    });
  });

  describe('getBasicUserData', () => {
    /**
     * Stub the two RPCs the method may make, answered by name: `get_caller_account_state`, whose answer carries the caller's password and pending-address facts, and `get_user_entities`, whose answer carries the organization the identity registered and which it calls only for an account an identity provider made.
     * @param options.state - What `get_caller_account_state` resolves with. Defaults to the answer for a user who has a password and no taken pending address.
     * @param options.list - What `get_user_entities` resolves with. Defaults to a user who edits nothing and registered nothing.
     */
    function mockAccountReads({
      state = { data: { password_set: true, pending_email_taken: false }, error: null },
      list = { data: { entities: [] }, error: null }
    }: { state?: { data: unknown; error: unknown }; list?: { data: unknown; error: unknown } } = {}): void {
      mockSupabase.rpc.mockImplementation((name: string) => {
        if (name === 'get_caller_account_state') return Promise.resolve(state);
        if (name === 'get_user_entities') return Promise.resolve(list);
        throw new Error(`Unexpected RPC in this test: ${name}`);
      });
    }

    beforeEach(() => mockAccountReads());

    it('extracts user data from the verified session and its JWT claims', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-1', email: 'cand@test.com', user_metadata: { preferred_locale: 'fi' } },
        grants: [{ scope: 'entity', target_type: 'candidate', target_id: 'uuid1', role: 'editor' }]
      });

      const result = await writer.getBasicUserData();
      // The verifying round-trip runs, and it runs BEFORE any claim is read.
      expect(mockSupabase.auth.getUser).toHaveBeenCalled();
      expect(result.id).toBe('user-1');
      expect(result.email).toBe('cand@test.com');
      expect(result.username).toBe('cand@test.com');
      expect(result.role).toBe('contestant');
      expect(result.settings.preferredLocale).toBe('fi');
      expect(result.passwordSet).toBe(true);
    });

    it('returns admin role for a project-scope admin grant', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-2', email: 'admin@test.com', user_metadata: {} },
        grants: [{ scope: 'project', target_type: null, target_id: 'proj1', role: 'admin' }]
      });

      const result = await writer.getBasicUserData();
      expect(result.role).toBe('admin');
    });

    // An admin grant is never masked by an entity editor grant: the Admin App admits the `'admin'` role alone, so an administrator who also edits an entity must still be read as one. The entity grant comes first in each token, so the outcome cannot follow from the order of the claims.
    it.each(['candidate', 'organization'])(
      'returns the admin role for an admin grant held beside an editor grant on a %s',
      async (target_type) => {
        mockVerifiedSession(mockSupabase, {
          user: { id: 'user-2c', email: 'both@test.com', user_metadata: {} },
          grants: [
            { scope: 'entity', target_type, target_id: 'entity-1', role: 'editor' },
            { scope: 'project', target_type: null, target_id: 'proj1', role: 'admin' }
          ]
        });

        expect((await writer.getBasicUserData()).role).toBe('admin');
      }
    );

    it('returns the contestant role for an editor grant on an organization alone', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-2d', email: 'org@test.com', user_metadata: {} },
        grants: [{ scope: 'entity', target_type: 'organization', target_id: 'org-1', role: 'editor' }]
      });

      expect((await writer.getBasicUserData()).role).toBe('contestant');
    });

    // The app serves neither factions nor alliances, so their editors hold neither app's role.
    it.each(['faction', 'alliance'])('returns a null role for an editor grant on a %s alone', async (target_type) => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-2e', email: 'other@test.com', user_metadata: {} },
        grants: [{ scope: 'entity', target_type, target_id: 'entity-2', role: 'editor' }]
      });

      expect((await writer.getBasicUserData()).role).toBeNull();
    });

    // The shape the database's CHECK constraints admit and the user-type mapping never produces, given the empty permission set by the matrix. It is neither app's principal, and reading it as an admin because its role says `admin` is the fail-open direction this normalisation must not take.
    it('returns a null role for an entity-scope admin grant, which the matrix maps to nothing', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-2b', email: 'nobody@test.com', user_metadata: {} },
        grants: [{ scope: 'entity', target_type: 'candidate', target_id: 'cand-x', role: 'admin' }]
      });

      expect((await writer.getBasicUserData()).role).toBeNull();
    });

    it('returns null role when the token carries no grants at all', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-3', email: 'nobody@test.com', user_metadata: {} },
        grants: []
      });

      const result = await writer.getBasicUserData();
      expect(result.role).toBeNull();
    });

    // A token carrying only the retired claim key and no `grants` claim confers nothing here, exactly as it confers nothing in the database.
    it('returns a null role for a token carrying only the retired claim shape', async () => {
      const retiredToken = `header.${btoa(JSON.stringify({ user_roles: [{ role: 'super_admin', scope_type: 'global', scope_id: null }] }))}.signature`;
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user-3b', email: 'stale@test.com', user_metadata: {} } },
        error: null
      });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: { user: { id: 'user-3b' }, access_token: retiredToken } },
        error: null
      });

      expect((await writer.getBasicUserData()).role).toBeNull();
    });

    it('answers no preferred locale when no preferred_locale is stored', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-4', email: 'test@test.com', user_metadata: {} },
        grants: []
      });

      const result = await writer.getBasicUserData();
      expect(result.settings.preferredLocale).toBeUndefined();
    });

    it.each([
      ['a code that is not a supported locale', 'xx'],
      ['a value that is not a string', 7]
    ])('answers no preferred locale when the stored preferred_locale is %s', async (_, stored) => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-4b', email: 'test@test.com', user_metadata: { preferred_locale: stored } },
        grants: []
      });

      expect((await writer.getBasicUserData()).settings.preferredLocale).toBeUndefined();
    });

    it('does not read a locale stored under any other key', async () => {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-4c', email: 'test@test.com', user_metadata: { language: 'fi' } },
        grants: []
      });

      expect((await writer.getBasicUserData()).settings.preferredLocale).toBeUndefined();
    });

    it('throws when no active session', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: { session: null },
        error: null
      });

      await expect(writer.getBasicUserData()).rejects.toThrow('No active session');
    });

    // THE FORGED-TOKEN CASE. A self-minted JWT in an `sb-*` cookie is what `getSession()` hands back unchallenged: the blob is well-formed, its self-reported `expires_at` is in the future, and its grant claim says global admin. Only the `getUser()` round-trip rejects it, which is why `_getBasicUserData` makes that call first and why this spec asserts the claim is never reached.
    it('rejects a forged, unexpired session whose token fails the verification round-trip', async () => {
      const forgedGrants = [{ scope: 'global', target_type: null, target_id: null, role: 'admin' }];
      const forgedToken = `header.${btoa(JSON.stringify({ grants: forgedGrants }))}.forged-signature`;
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'invalid JWT: unable to parse or verify signature' }
      });
      mockSupabase.auth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'attacker', email: 'attacker@test.com', user_metadata: {} },
            access_token: forgedToken,
            expires_at: Math.floor(Date.now() / 1000) + 3600
          }
        },
        error: null
      });

      await expect(writer.getBasicUserData()).rejects.toThrow('No active session');
      // The claim must never be reached: had the decode run first, this caller would have been an admin.
      expect(mockSupabase.auth.getSession).not.toHaveBeenCalled();
    });

    // A writer given the request's own verification, `locals.safeGetSession` on the server, reads the claim from the session of the pair it returns and makes no auth call of its own. Storage holds a forged global-admin token in every case, so a claim read from `getSession()` would make the caller an admin.
    describe('with the request verification configured', () => {
      const forgedAdminToken = `header.${btoa(
        JSON.stringify({ grants: [{ scope: 'global', target_type: null, target_id: null, role: 'admin' }] })
      )}.forged-signature`;
      const candidateToken = `header.${btoa(
        JSON.stringify({ grants: [{ scope: 'entity', target_type: 'candidate', target_id: 'uuid1', role: 'editor' }] })
      )}.signature`;
      const verifiedUser = { id: 'user-1', email: 'cand@test.com', app_metadata: {}, user_metadata: {} };

      /**
       * A writer over the shared mock client whose verification resolves `pair`, with storage holding the forged admin token.
       * @param pair - What the request's verification resolves.
       * @returns The writer and the verification stub.
       */
      function writerVerifyingWith(pair: {
        session: Record<string, unknown> | null;
        user: Record<string, unknown> | null;
      }) {
        mockSupabase.auth.getSession.mockResolvedValue({
          data: { session: { user: { id: 'attacker' }, access_token: forgedAdminToken } },
          error: null
        });
        const verifySession = vi.fn(async () => pair);
        // reason: the stub stands in for `locals.safeGetSession`, whose session and user types carry members no case reads.
        const config = {
          fetch: vi.fn(),
          client: asSupabaseMock(mockSupabase),
          projectId: TEST_PROJECT_ID,
          verifySession
        } as unknown as SupabaseAdapterConfig;
        return { verifiedWriter: new SupabaseDataWriter(config), verifySession };
      }

      it('rejects when the verification found no session, and reads no grants from storage', async () => {
        const { verifiedWriter, verifySession } = writerVerifyingWith({ session: null, user: null });

        await expect(verifiedWriter.getBasicUserData()).rejects.toThrow('No active session');
        expect(verifySession).toHaveBeenCalledTimes(1);
        expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
        expect(mockSupabase.auth.getSession).not.toHaveBeenCalled();
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it("reads the role from the verified session's token, not from the forged token in storage", async () => {
        const { verifiedWriter } = writerVerifyingWith({
          session: { user: verifiedUser, access_token: candidateToken },
          user: verifiedUser
        });

        const result = await verifiedWriter.getBasicUserData();
        expect(result.role).toBe('contestant');
        expect(result.id).toBe('user-1');
        expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
      });

      it('rejects a verification that answers a user without a session', async () => {
        const { verifiedWriter } = writerVerifyingWith({ session: null, user: verifiedUser });

        await expect(verifiedWriter.getBasicUserData()).rejects.toThrow('No active session');
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });
    });

    describe('terms-of-use acceptance', () => {
      /** A verified session of a user holding no grant, which is all the acceptance read needs. */
      function setupSession() {
        mockVerifiedSession(mockSupabase, {
          user: { id: 'user-5', email: 'user@test.com', user_metadata: {} },
          grants: []
        });
      }

      it('returns the stamped time of the acceptance row as termsOfUseAccepted', async () => {
        setupSession();
        mockSupabase._mockResponses['terms_of_use_acceptances'] = {
          data: { accepted_at: '2026-01-02T03:04:05.678+00:00' },
          error: null
        };

        const result = await writer.getBasicUserData();

        expect(result.termsOfUseAccepted).toBe('2026-01-02T03:04:05.678+00:00');
      });

      it('returns null when the user has no acceptance row', async () => {
        setupSession();
        mockSupabase._mockResponses['terms_of_use_acceptances'] = { data: null, error: null };

        const { result, records } = await withCapturedLogs(() => writer.getBasicUserData());

        expect(result.termsOfUseAccepted).toBeNull();
        expect(records).toHaveLength(0);
      });

      // A read that failed is neither "accepted" nor "not accepted". Read as not accepted, it would show the gate again after every acceptance for as long as the read keeps failing.
      it('rejects, naming the acceptance read, when the read fails', async () => {
        setupSession();
        mockSupabase._mockResponses['terms_of_use_acceptances'] = {
          data: null,
          error: { message: 'connection refused', code: '08006' }
        };

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^getBasicUserData: could not read the terms-of-use acceptance: connection refused$/
        );
      });

      it('reads the acceptance of this adapter’s project in one round-trip', async () => {
        setupSession();

        await writer.getBasicUserData();

        expect(eqCallsFor(mockSupabase, 'terms_of_use_acceptances')).toEqual([['project_id', PROJECT_ID]]);
        expect(tablesReached(mockSupabase)).toEqual(['terms_of_use_acceptances']);
      });
    });

    describe("the account's address and the identity's own organization", () => {
      const PLACEHOLDER = 'a-subject@bank-auth.placeholder';
      const TYPED = 'typed@example.test';
      const PROVIDER = 'idura-ftn';
      const OWN_ORGANIZATION = '6f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';
      const OTHER_ORGANIZATION = '8b3c4d5e-6f70-4a81-9c92-b3d4e5f60718';

      /**
       * A verified user an identity provider made.
       * @param overrides - Members of the verified user to state otherwise.
       * @returns The user.
       */
      function providerUser(overrides: Record<string, unknown> = {}): Record<string, unknown> {
        return {
          id: 'user-ip',
          email: PLACEHOLDER,
          user_metadata: {},
          app_metadata: { identity_provider: PROVIDER },
          ...overrides
        };
      }

      /**
       * The answers of `get_caller_account_state` with the given pending-address fact and of `get_user_entities` with the given entries and registered organization.
       * @param entities - The listed entries.
       * @param pendingEmailTaken - The `pending_email_taken` member.
       * @param organization - The organization the identity registered, or `null` for none.
       * @returns The two answers, as `mockAccountReads` takes them.
       */
      function listed(
        entities: Array<unknown> = [],
        pendingEmailTaken: unknown = false,
        organization: string | null = OWN_ORGANIZATION
      ) {
        return {
          state: { data: { password_set: false, pending_email_taken: pendingEmailTaken }, error: null },
          list: { data: { entities, ...(organization && { organization }) }, error: null }
        };
      }

      /**
       * An organization entry with the given name, unconfirmed.
       * @param id - The organization's id.
       * @param name - Its stored name.
       * @returns The entry.
       */
      function organizationNamed(id: string, name: unknown) {
        return { ...listedOrganization(id), name, confirmed: false };
      }

      it('reads an account no identity provider made as proved, with its address in email and username', async () => {
        mockVerifiedSession(mockSupabase, {
          user: { id: 'user-1', email: TYPED, new_email: 'other@example.test', user_metadata: {}, app_metadata: {} },
          grants: []
        });
        mockAccountReads(listed([], false, null));

        expect(await writer.getBasicUserData()).toMatchObject({
          email: TYPED,
          username: TYPED,
          address: { state: 'proved' },
          ownOrganizationId: null,
          ownOrganizationUnnamed: false
        });
      });

      it('reads a provider account on its placeholder with nothing pending as none, with no address anywhere', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed());

        const result = await writer.getBasicUserData();
        expect(result).toMatchObject({
          email: '',
          username: '',
          address: { state: 'none', pendingTaken: false }
        });
        expect(JSON.stringify(result)).not.toContain('bank-auth.placeholder');
      });

      it('reads a provider account on its placeholder with an address pending as pending, with that address as the pending one alone', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser({ new_email: TYPED }), grants: [] });
        mockAccountReads(listed());

        const result = await writer.getBasicUserData();
        expect(result).toMatchObject({
          email: '',
          username: '',
          address: { state: 'pending', email: TYPED }
        });
        expect(JSON.stringify(result)).not.toContain('bank-auth.placeholder');
      });

      it('reads a pending address that is now another account’s as none, saying it is taken and naming no pending address', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser({ new_email: TYPED }), grants: [] });
        mockAccountReads(listed([], true));

        expect(await writer.getBasicUserData()).toMatchObject({
          email: '',
          username: '',
          address: { state: 'none', pendingTaken: true }
        });
      });

      it('reads a provider account on a real address as proved, with that address in email and username', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser({ email: TYPED }), grants: [] });
        mockAccountReads(listed([], true));

        expect(await writer.getBasicUserData()).toMatchObject({
          email: TYPED,
          username: TYPED,
          address: { state: 'proved' }
        });
      });

      it('reads the facts from the verified user, never from the session object', async () => {
        mockVerifiedSession(mockSupabase, {
          user: { id: 'user-1', email: TYPED, user_metadata: {}, app_metadata: {} },
          grants: []
        });
        const accessToken = `header.${btoa(JSON.stringify({ grants: [] }))}.signature`;
        mockSupabase.auth.getSession.mockResolvedValue({
          data: { session: { user: providerUser({ new_email: 'session@example.test' }), access_token: accessToken } },
          error: null
        });
        mockAccountReads(listed([organizationNamed(OWN_ORGANIZATION, {})], false, null));

        expect(await writer.getBasicUserData()).toMatchObject({
          email: TYPED,
          address: { state: 'proved' },
          ownOrganizationUnnamed: false
        });
      });

      it.each<[string, unknown, boolean]>([
        ['no name at all', {}, true],
        ['a name in another locale only', { fi: 'Puolue' }, true],
        ['a blank name in the default locale', { en: '  ' }, true],
        ['a name in the default locale', { en: 'The Party' }, false]
      ])('says whether the own organization is unnamed when it has %s', async (_label, name, unnamed) => {
        mockVerifiedSession(mockSupabase, { user: providerUser({ new_email: TYPED }), grants: [] });
        mockAccountReads(listed([listedCandidate('cand-1'), organizationNamed(OWN_ORGANIZATION, name)]));

        expect((await writer.getBasicUserData()).ownOrganizationUnnamed).toBe(unnamed);
      });

      it.each<[string, string | null]>([
        ['granted otherwise, with no registration', null],
        ['not the registered one', OWN_ORGANIZATION]
      ])('never asks about an unnamed organization %s', async (_label, organization) => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed([organizationNamed(OTHER_ORGANIZATION, {})], false, organization));

        expect((await writer.getBasicUserData()).ownOrganizationUnnamed).toBe(false);
      });

      it('names the organization the answer says the identity registered, whether or not the list holds it', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed([]));

        expect((await writer.getBasicUserData()).ownOrganizationId).toBe(OWN_ORGANIZATION);
      });

      it('takes no organization from the verified user’s app metadata', async () => {
        mockVerifiedSession(mockSupabase, {
          user: providerUser({
            app_metadata: {
              identity_provider: PROVIDER,
              registered_entities: { [PROJECT_ID]: { organization: OWN_ORGANIZATION } }
            }
          }),
          grants: []
        });
        mockAccountReads(listed([organizationNamed(OWN_ORGANIZATION, {})], false, null));

        expect(await writer.getBasicUserData()).toMatchObject({
          ownOrganizationId: null,
          ownOrganizationUnnamed: false
        });
      });

      it('rejects an answer whose registered organization is malformed', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads({ list: { data: { entities: [], organization: 'org-1' }, error: null } });

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^The answer of get_user_entities did not match its schema at: organization$/
        );
      });

      it('reads the own organization as named when the list does not hold it', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed([]));

        expect((await writer.getBasicUserData()).ownOrganizationUnnamed).toBe(false);
      });

      it('lists the entities, for this adapter’s project, for an account an identity provider made', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed([]));

        await writer.getBasicUserData();

        expect(mockSupabase.rpc.mock.calls).toEqual([
          ['get_caller_account_state'],
          ['get_user_entities', { p_project_id: PROJECT_ID }]
        ]);
      });

      it('rejects a list it must read for the own organization when the list is malformed', async () => {
        mockVerifiedSession(mockSupabase, { user: providerUser(), grants: [] });
        mockAccountReads(listed([{ entity_type: 'organization', id: OWN_ORGANIZATION }]));

        await expect(writer.getBasicUserData()).rejects.toThrow(/did not match its schema/);
      });

      it.each([
        ['holds no pending_email_taken', { password_set: true }],
        ['holds a null pending_email_taken', { password_set: true, pending_email_taken: null }],
        ['holds a string for pending_email_taken', { password_set: true, pending_email_taken: 'false' }]
      ])('rejects when the answer %s', async (_label, data) => {
        mockVerifiedSession(mockSupabase, { user: providerUser({ new_email: TYPED }), grants: [] });
        mockAccountReads({ state: { data, error: null } });

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^The answer of get_caller_account_state did not match its schema at: pending_email_taken/
        );
      });
    });

    describe('password fact', () => {
      /** A verified session of a user holding no grant, which is all the read of the fact needs. */
      function setupSession() {
        mockVerifiedSession(mockSupabase, {
          user: { id: 'user-6', email: 'user@test.com', user_metadata: {} },
          grants: []
        });
      }

      it.each([true, false])('returns passwordSet as the answer holds it: %s', async (password_set) => {
        setupSession();
        mockAccountReads({ state: { data: { password_set, pending_email_taken: false }, error: null } });

        expect((await writer.getBasicUserData()).passwordSet).toBe(password_set);
      });

      it('reads the fact on every call, with one call of get_caller_account_state and no argument, and lists no entities for an account no identity provider made', async () => {
        setupSession();

        await writer.getBasicUserData();

        expect(mockSupabase.rpc.mock.calls).toEqual([['get_caller_account_state']]);

        await writer.getBasicUserData();

        expect(mockSupabase.rpc.mock.calls).toEqual([['get_caller_account_state'], ['get_caller_account_state']]);
      });

      it('rejects, naming the method and the failure, when the read of the entities fails', async () => {
        mockVerifiedSession(mockSupabase, {
          user: {
            id: 'user-6',
            email: 'user@test.com',
            user_metadata: {},
            app_metadata: { identity_provider: 'idura-ftn' }
          },
          grants: []
        });
        mockAccountReads({
          list: { data: null, error: { message: 'permission denied for function get_user_entities' } }
        });

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^getBasicUserData: could not read the user's entities: permission denied for function get_user_entities/
        );
      });

      it('rejects, naming the method and the failure, when the read of the fact fails', async () => {
        setupSession();
        mockAccountReads({
          state: { data: null, error: { message: 'permission denied for function get_caller_account_state' } }
        });

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^getBasicUserData: could not read the account state: permission denied for function get_caller_account_state/
        );
      });

      it.each([
        ['holds no password_set', { pending_email_taken: false }],
        ['holds a null password_set', { password_set: null, pending_email_taken: false }],
        ['holds a string for password_set', { password_set: 'true', pending_email_taken: false }],
        ['is null', null]
      ])('rejects when the answer %s', async (_label, data) => {
        setupSession();
        mockAccountReads({ state: { data, error: null } });

        await expect(writer.getBasicUserData()).rejects.toThrow(
          /^The answer of get_caller_account_state did not match its schema/
        );
      });
    });
  });

  describe('getEntityUserData for a candidate', () => {
    /** Helper to set up a mock session with candidate role JWT. */
    function setupContestantSession() {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-1', email: 'cand@test.com', user_metadata: { language: 'fi' } },
        grants: [{ scope: 'entity', target_type: 'candidate', target_id: 'cand-1', role: 'editor' }]
      });
    }

    it('reads the candidate and returns structured data', async () => {
      setupContestantSession();

      const entityRow = {
        id: 'cand-1',
        project_id: PROJECT_ID,
        name: { en: 'Test Candidate' },
        short_name: null,
        info: null,
        color: null,
        image: null,
        sort_order: 1,
        subtype: null,
        custom_data: null,
        answers: { q1: { value: 3 } },
        first_name: 'Test',
        last_name: 'Candidate',
        updated_at: VERSION
      };

      mockEntityRpcs(mockSupabase, { row: { data: entityRow, error: null } });

      const result = await writer.getEntityUserData({
        type: 'candidate',
        id: 'cand-1',
        loadNominations: false,
        locale: 'en'
      });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        ['get_entity_user_data', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }]
      ]);
      // The entity data carries no user, and reading it looks the user up nowhere: no verification round-trip, no session read and no table.
      expect(Object.keys(result ?? {}).sort()).toEqual(['entity', 'nominations', 'version']);
      // The version is the row's `updated_at` exactly as it was received.
      expect(result?.version).toBe(VERSION);
      expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
      expect(mockSupabase.auth.getSession).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
      expect(result?.entity).toMatchObject({
        type: 'candidate',
        id: 'cand-1',
        firstName: 'Test',
        lastName: 'Candidate'
      });
      expect(result?.entity.answers).toEqual({ q1: { value: 3 } });
      expect(result?.nominations).toBeUndefined();
    });

    it('names the columns it reads by hand as the shared column map names them', async () => {
      setupContestantSession();
      const row = { ...candidateRow(), sort_order: 7, subtype: 'independent' };
      mockEntityRpcs(mockSupabase, { row: { data: row, error: null } });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false });

      const expected = mapRow({ first_name: 'Test', last_name: 'Candidate', sort_order: 7, subtype: 'independent' });
      expect(result?.entity).toMatchObject(expected);
    });

    /** The row the one-entity read answers with for the candidate `cand-1` of this adapter's project. */
    function candidateRow() {
      return {
        id: 'cand-1',
        project_id: PROJECT_ID,
        name: { en: 'Test Candidate' },
        short_name: null,
        info: null,
        color: null,
        image: null,
        sort_order: 1,
        subtype: null,
        custom_data: null,
        answers: {},
        first_name: 'Test',
        last_name: 'Candidate',
        updated_at: VERSION
      };
    }

    /**
     * Read the candidate with its nominations, the function answering with `answer`.
     * @param answer - What `get_entity_nominations` resolves with.
     * @param locale - The locale to read in.
     * @returns The pending read.
     */
    function readWithNominations(answer: { data: unknown; error: unknown }, locale = 'en') {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, { row: { data: candidateRow(), error: null }, nominations: answer });
      return writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true, locale });
    }

    it('reads the nominations through get_entity_nominations, naming the project, the type and the id', async () => {
      await readWithNominations({ data: [nominationRow()], error: null });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        ['get_entity_user_data', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }],
        ['get_entity_nominations', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }]
      ]);
    });

    it('issues no query on the nominations table, or on any table, when it loads an entity with its nominations', async () => {
      const result = await readWithNominations({ data: [nominationRow()], error: null });

      expect(result?.nominations).toHaveLength(1);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('returns a flat list of nominations, each with its names in the requested locale, its state and its parent', async () => {
      const result = await readWithNominations({ data: [nominationRow()], error: null }, 'fi');

      expect(result?.nominations).toEqual([
        {
          id: 'nom-1',
          electionId: 'el-1',
          electionName: 'Vaalit',
          constituencyId: 'co-1',
          constituencyName: 'Vaalipiiri',
          electionRound: 2,
          electionSymbol: '42',
          confirmed: true,
          customData: { requestedParentOrganization: 'A party' },
          updatedAt: '2026-10-01T12:00:00.123456+00:00',
          writable: true,
          confirmedUnder: 0,
          parent: { entityType: 'organization', entityId: 'org-1', name: 'Puolue', shortName: 'P' }
        }
      ]);
    });

    it('falls back to the default locale for a name the requested locale does not hold', async () => {
      const result = await readWithNominations(
        {
          data: [
            nominationRow({
              election_name: { en: 'Election' },
              constituency_name: { en: 'Constituency' },
              parent: {
                entity_type: 'alliance',
                entity_id: 'all-1',
                name: { en: 'The Alliance' },
                short_name: { en: 'TA' }
              }
            })
          ],
          error: null
        },
        'fi'
      );

      expect(result?.nominations).toMatchObject([
        {
          electionName: 'Election',
          constituencyName: 'Constituency',
          parent: { entityType: 'alliance', entityId: 'all-1', name: 'The Alliance', shortName: 'TA' }
        }
      ]);
    });

    it('reads a round that is not stored as 1, a symbol that is not stored as empty, and states no parent for a row without one', async () => {
      const result = await readWithNominations({
        data: [
          nominationRow({
            election_round: null,
            election_symbol: null,
            confirmed: false,
            custom_data: null,
            parent: null
          })
        ],
        error: null
      });

      expect(result?.nominations).toEqual([
        {
          id: 'nom-1',
          electionId: 'el-1',
          electionName: 'Election',
          constituencyId: 'co-1',
          constituencyName: 'Constituency',
          electionRound: 1,
          electionSymbol: '',
          confirmed: false,
          customData: null,
          updatedAt: '2026-10-01T12:00:00.123456+00:00',
          writable: true,
          confirmedUnder: 0
        }
      ]);
      expect(Object.hasOwn(result?.nominations[0] ?? {}, 'parent')).toBe(false);
    });

    it('states no short name for a parent that stores none', async () => {
      const result = await readWithNominations({
        data: [
          nominationRow({
            parent: { entity_type: 'organization', entity_id: 'org-1', name: { en: 'The Party' }, short_name: null }
          })
        ],
        error: null
      });

      expect(result?.nominations[0]?.parent).toEqual({
        entityType: 'organization',
        entityId: 'org-1',
        name: 'The Party'
      });
    });

    it('keeps the order the function listed the nominations in', async () => {
      const result = await readWithNominations({
        data: [nominationRow({ id: 'nom-b' }), nominationRow({ id: 'nom-a' }), nominationRow({ id: 'nom-c' })],
        error: null
      });

      expect(result?.nominations).toHaveLength(3);
      expect(result?.nominations).toMatchObject([{ id: 'nom-b' }, { id: 'nom-a' }, { id: 'nom-c' }]);
    });

    it('returns the entity with an empty list for an entity that has no nomination', async () => {
      const result = await readWithNominations({ data: [], error: null });

      expect(result?.entity).toMatchObject({ type: 'candidate', id: 'cand-1' });
      expect(result?.nominations).toEqual([]);
    });

    it('resolves to no user data for a refused nominations read, and not to an entity with an empty list', async () => {
      await expect(readWithNominations({ data: null, error: null })).resolves.toBeUndefined();
    });

    it('rejects when the nominations call fails', async () => {
      await expect(readWithNominations({ data: null, error: { message: 'permission denied' } })).rejects.toThrow(
        'Failed to load nominations: permission denied'
      );
    });

    it('rejects a malformed nominations answer instead of reading it as an empty list, and repeats no stored value', async () => {
      const secret = 'value-that-must-not-be-in-the-message';
      const error = await readWithNominations({
        data: [nominationRow({ confirmed: secret })],
        error: null
      }).catch((e: Error) => e);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('0.confirmed');
      expect((error as Error).message).not.toContain(secret);
    });

    it('rejects a nominations answer that is not a list', async () => {
      await expect(readWithNominations({ data: { nominations: [] }, error: null })).rejects.toThrow(
        /did not match its schema/
      );
    });

    it('makes no nominations call when the entity read answers with no row', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, { row: { data: null, error: null }, nominations: { data: [], error: null } });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true })
      ).resolves.toBeUndefined();
      expect(mockSupabase.rpc.mock.calls.map(([name]) => name)).toEqual(['get_entity_user_data']);
    });

    it.each([
      ['false', false],
      ['left out', undefined]
    ])('makes no nominations call and returns no list when loadNominations is %s', async (_name, loadNominations) => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: candidateRow(), error: null },
        nominations: { data: [], error: null }
      });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations });

      expect(mockSupabase.rpc.mock.calls.map(([name]) => name)).toEqual(['get_entity_user_data']);
      expect(result?.entity.id).toBe('cand-1');
      expect(result?.nominations).toBeUndefined();
    });

    it('rejects a row that holds no version, since no write of the entity could be made from it', async () => {
      setupContestantSession();
      const { updated_at: _omitted, ...row } = candidateRow();
      mockEntityRpcs(mockSupabase, { row: { data: row, error: null } });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false, locale: 'en' })
      ).rejects.toThrow(/version/);
    });

    it('rejects when the one-entity read fails', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, { row: { data: null, error: { message: 'Not found' } } });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false, locale: 'en' })
      ).rejects.toThrow('Failed to load entity data: Not found');
    });
  });

  describe('getEntityUserData as an administrator', () => {
    /**
     * The row the one-entity read answers an administrator with for the candidate `cand-1`, its confirmation included.
     * @param overrides - Members to state otherwise.
     * @returns The row.
     */
    function adminCandidateRow(overrides: Record<string, unknown> = {}) {
      return {
        id: 'cand-1',
        project_id: PROJECT_ID,
        name: { en: 'Test Candidate' },
        short_name: null,
        info: null,
        color: null,
        image: null,
        sort_order: 1,
        subtype: null,
        custom_data: null,
        answers: { q1: { value: 2 } },
        first_name: 'Test',
        last_name: 'Candidate',
        updated_at: VERSION,
        confirmed: false,
        ...overrides
      };
    }

    /**
     * Stub the two reads an administrator makes, the editor's own: the one-entity read, awaited through `maybeSingle()`, and the nominations, awaited directly. Any other RPC fails the test.
     * @param row - What `get_entity_user_data` resolves with.
     * @param nominations - What `get_entity_nominations` resolves with.
     */
    function mockAdminRpcs(row: { data: unknown; error: unknown }, nominations?: { data: unknown; error: unknown }) {
      const maybeSingle = vi.fn().mockResolvedValue(row);
      mockSupabase.rpc.mockImplementation((name: string) => {
        if (name === 'get_entity_user_data') return { maybeSingle };
        if (name === 'get_entity_nominations' && nominations) return Promise.resolve(nominations);
        throw new Error(`Unexpected RPC in this test: ${name}`);
      });
    }

    it('reads the entity through get_entity_user_data, the editor read, and carries its confirmation', async () => {
      mockAdminRpcs({ data: adminCandidateRow(), error: null });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', locale: 'en' });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        ['get_entity_user_data', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }]
      ]);
      expect(result?.entity).toMatchObject({ type: 'candidate', id: 'cand-1', firstName: 'Test', confirmed: false });
      expect(result?.entity.answers).toEqual({ q1: { value: 2 } });
      expect(result?.version).toBe(VERSION);
    });

    it('reads the nominations through get_entity_nominations, the editor read', async () => {
      mockAdminRpcs(
        { data: adminCandidateRow({ confirmed: true }), error: null },
        { data: [nominationRow()], error: null }
      );

      const result = await writer.getEntityUserData({
        type: 'candidate',
        id: 'cand-1',
        loadNominations: true
      });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        ['get_entity_user_data', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }],
        ['get_entity_nominations', { p_project_id: PROJECT_ID, p_entity_type: 'candidate', p_entity_id: 'cand-1' }]
      ]);
      expect(result?.entity.confirmed).toBe(true);
      expect(result?.nominations).toHaveLength(1);
    });

    it('resolves undefined when the read answers an administrator with no row', async () => {
      mockAdminRpcs({ data: null, error: null }, { data: [], error: null });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true })
      ).resolves.toBeUndefined();
      expect(mockSupabase.rpc.mock.calls.map(([name]) => name)).toEqual(['get_entity_user_data']);
    });

    it('resolves undefined when the nominations read answers an administrator NULL', async () => {
      mockAdminRpcs({ data: adminCandidateRow(), error: null }, { data: null, error: null });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true })
      ).resolves.toBeUndefined();
    });

    it('rejects a row of another project', async () => {
      mockAdminRpcs({ data: adminCandidateRow({ project_id: '00000000-0000-0000-0000-000000000099' }), error: null });

      await expect(writer.getEntityUserData({ type: 'candidate', id: 'cand-1' })).rejects.toThrow(
        /^getEntityUserData: the authenticated entity belongs to a different project/
      );
    });

    it('rejects a row that holds no version', async () => {
      mockAdminRpcs({ data: adminCandidateRow({ updated_at: null }), error: null });

      await expect(writer.getEntityUserData({ type: 'candidate', id: 'cand-1' })).rejects.toThrow(/version/);
    });
  });

  describe('the generic entity path', () => {
    /**
     * The row the one-entity read answers with for the organization `org-1` of this adapter's project.
     * @returns The row.
     */
    function organizationRow() {
      return {
        id: 'org-1',
        project_id: PROJECT_ID,
        name: { en: 'Test Organization', fi: 'Testijärjestö' },
        short_name: { en: 'TO' },
        info: null,
        color: null,
        image: null,
        sort_order: 1,
        subtype: null,
        custom_data: null,
        answers: { q1: { value: 'stored' } },
        first_name: null,
        last_name: null,
        updated_at: VERSION
      };
    }

    /** Stub a verified session of a user who edits the organization `org-1`. */
    function setupOrganizationSession() {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-2', email: 'org@test.com', user_metadata: { language: 'en' } },
        grants: [{ scope: 'entity', target_type: 'organization', target_id: 'org-1', role: 'editor' }]
      });
    }

    /** A small image file, in the file-carrying shape the profile form produces. */
    function imageFile() {
      return new File(['x'], 'logo.png', { type: 'image/png' });
    }

    /**
     * Answer the Storage upload a write makes.
     * @returns The upload mock.
     */
    function mockUpload() {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      return uploadMock;
    }

    it('getUserEntities narrows a mixed answer and returns it in the listed order', async () => {
      mockEntityRpcs(mockSupabase, {
        list: {
          data: {
            entities: [
              { ...listedOrganization('org-1'), name: { en: 'Org', fi: 'Järjestö' }, short_name: { fi: 'J' } },
              { ...listedCandidate('cand-1'), confirmed: false, image: { path: 'p/candidates/cand-1/a.png' } }
            ]
          },
          error: null
        },
        row: { data: null, error: null }
      });

      const result = await writer.getUserEntities({ locale: 'fi' });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_user_entities', { p_project_id: PROJECT_ID });
      expect(result).toEqual([
        { type: 'organization', id: 'org-1', name: 'Järjestö', shortName: 'J', confirmed: true },
        {
          type: 'candidate',
          id: 'cand-1',
          firstName: 'Test',
          lastName: 'Candidate',
          image: {
            url: 'http://localhost:54321/storage/v1/object/public/public-assets/p/candidates/cand-1/a.png',
            formats: {
              thumbnail: {
                url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/p/candidates/cand-1/a.png?width=100&height=100&resize=cover'
              }
            }
          },
          confirmed: false
        }
      ]);
    });

    it('getUserEntities hands on a stored colour parsed and adjusted for contrast, with a dark colour beside it', async () => {
      mockEntityRpcs(mockSupabase, {
        list: {
          data: {
            entities: [
              { ...listedOrganization('org-1'), color: { normal: '#FFFFFF' } },
              { ...listedOrganization('org-2'), color: { normal: '#000', dark: '#FFF' } }
            ]
          },
          error: null
        },
        row: { data: null, error: null }
      });

      const [adjusted, kept] = await writer.getUserEntities();

      // White has too little contrast on the light background, so it is not handed on as stored.
      expect(adjusted.color?.normal).toMatch(/^#[0-9a-f]{6}$/);
      expect(adjusted.color?.normal).not.toBe('#ffffff');
      expect(adjusted.color?.dark).toMatch(/^#[0-9a-f]{6}$/);
      expect(kept.color).toEqual({ normal: '#000000', dark: '#ffffff' });
    });

    it.each([
      ['a hex code followed by further CSS', { normal: '#fff; background: url(x)' }],
      ['a colour name', { normal: 'red', dark: '#000000' }],
      ['a string', '#000000']
    ])('getUserEntities hands on no colour for a stored colour that is %s', async (_label, color) => {
      mockEntityRpcs(mockSupabase, {
        list: {
          data: {
            entities: [
              { ...listedOrganization('org-1'), color },
              { ...listedCandidate('cand-1'), color }
            ]
          },
          error: null
        },
        row: { data: null, error: null }
      });

      const { result, records } = await withCapturedLogs(() => writer.getUserEntities());

      expect(result).toHaveLength(2);
      for (const entity of result) expect(entity.color).toBeUndefined();
      expect(JSON.stringify(result)).not.toContain('url(');
      // Each malformed column is reported with its column and row, and never its value.
      expect(records).toHaveLength(2);
      expect(JSON.stringify(records)).not.toContain('url(');
    });

    // The database accepts a colour object with no default-theme colour. It is no colour, and no failure.
    it('getUserEntities hands on no colour, and reports nothing, for a stored colour without a normal colour', async () => {
      mockEntityRpcs(mockSupabase, {
        list: { data: { entities: [{ ...listedOrganization('org-1'), color: { dark: '#000000' } }] }, error: null },
        row: { data: null, error: null }
      });

      const { result, records } = await withCapturedLogs(() => writer.getUserEntities());

      expect(result[0].color).toBeUndefined();
      expect(records).toHaveLength(0);
    });

    it('getUserEntities resolves to an empty array for a user who edits nothing', async () => {
      mockEntityRpcs(mockSupabase, { list: { data: { entities: [] }, error: null }, row: { data: null, error: null } });

      await expect(writer.getUserEntities()).resolves.toEqual([]);
    });

    it('getUserEntities rejects a malformed answer instead of reading it as an empty list', async () => {
      mockEntityRpcs(mockSupabase, {
        list: { data: { entities: [{ entity_type: 'organization', id: 'org-1' }] }, error: null },
        row: { data: null, error: null }
      });

      await expect(writer.getUserEntities()).rejects.toThrow(/did not match its schema at: /);
    });

    it('getUserEntities rejects when the list read fails', async () => {
      mockEntityRpcs(mockSupabase, {
        list: { data: null, error: { message: 'permission denied' } },
        row: { data: null, error: null }
      });

      await expect(writer.getUserEntities()).rejects.toThrow("Failed to list the user's entities: permission denied");
    });

    it('getEntityUserData for an organization stamps its type, carries its name and reads its nominations under its type', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: organizationRow(), error: null },
        nominations: { data: [nominationRow({ election_round: 1, election_symbol: null, parent: null })], error: null }
      });

      const result = await writer.getEntityUserData({
        type: 'organization',
        id: 'org-1',
        loadNominations: true,
        locale: 'en'
      });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        ['get_entity_user_data', { p_project_id: PROJECT_ID, p_entity_type: 'organization', p_entity_id: 'org-1' }],
        ['get_entity_nominations', { p_project_id: PROJECT_ID, p_entity_type: 'organization', p_entity_id: 'org-1' }]
      ]);
      expect(result?.entity.type).toBe('organization');
      expect(result?.entity.id).toBe('org-1');
      expect(result?.entity.name).toBe('Test Organization');
      expect(result?.entity.answers).toEqual({ q1: { value: 'stored' } });
      expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
      expect(result?.nominations).toEqual([
        {
          id: 'nom-1',
          electionId: 'el-1',
          electionName: 'Election',
          constituencyId: 'co-1',
          constituencyName: 'Constituency',
          electionRound: 1,
          electionSymbol: '',
          confirmed: true,
          customData: { requestedParentOrganization: 'A party' },
          updatedAt: '2026-10-01T12:00:00.123456+00:00',
          writable: true,
          confirmedUnder: 0
        }
      ]);
    });

    it('getEntityUserData reads an organization row with no person names, subtype or order as empty, never null', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: {
          data: { ...organizationRow(), first_name: null, last_name: null, subtype: null, sort_order: null },
          error: null
        },
        nominations: { data: [], error: null }
      });

      const result = await writer.getEntityUserData({ type: 'organization', id: 'org-1', locale: 'en' });

      expect(result?.entity).not.toHaveProperty('firstName');
      expect(result?.entity).not.toHaveProperty('lastName');
      expect(result?.entity).not.toHaveProperty('order');
      expect(result?.entity.subtype).toBe('');
    });

    it('getEntityUserData carries a candidate row whose person names, subtype and order are all stored', async () => {
      mockEntityRpcs(mockSupabase, {
        row: {
          data: {
            ...organizationRow(),
            id: 'cand-1',
            name: null,
            first_name: 'Ann',
            last_name: 'Bee',
            subtype: 'independent',
            sort_order: 3
          },
          error: null
        }
      });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', locale: 'en' });

      expect(result?.entity).toMatchObject({
        type: 'candidate',
        firstName: 'Ann',
        lastName: 'Bee',
        subtype: 'independent',
        order: 3
      });
    });

    // The store compares and stages the colour it is given, so it is handed a validated one: a stored value that is no colour reads as no colour.
    it.each([
      ['a dark-theme colour alone', { dark: '#123456' }, null],
      ['a value that is no colour object', 'red', null],
      ['a colour pair', { normal: '#2546a8', dark: '#6b8dd6' }, { normal: '#2546a8', dark: '#6b8dd6' }]
    ])('getEntityUserData hands on %s of the stored colour as parsed', async (_form, stored, expected) => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: { ...organizationRow(), color: stored }, error: null },
        nominations: { data: [], error: null }
      });

      const result = await writer.getEntityUserData({ type: 'organization', id: 'org-1', loadNominations: false });

      expect(result?.entity.color ?? null).toEqual(expected);
    });

    it('getEntityUserData for a candidate stamps its type and reads its nominations under its type', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: {
          data: { ...organizationRow(), id: 'cand-1', name: null, first_name: 'Test', last_name: 'Candidate' },
          error: null
        },
        nominations: { data: [], error: null }
      });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true });

      expect(result?.entity.type).toBe('candidate');
      expect(result?.entity).toMatchObject({ firstName: 'Test', lastName: 'Candidate' });
      expect(mockSupabase.rpc).toHaveBeenLastCalledWith('get_entity_nominations', {
        p_project_id: PROJECT_ID,
        p_entity_type: 'candidate',
        p_entity_id: 'cand-1'
      });
      expect(result?.nominations).toEqual([]);
    });

    it('getEntityUserData resolves undefined when the read answers with no row', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, { row: { data: null, error: null } });

      await expect(writer.getEntityUserData({ type: 'organization', id: 'org-9' })).resolves.toBeUndefined();
    });

    it('getEntityUserData rejects when the read fails', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, { row: { data: null, error: { message: 'boom' } } });

      await expect(writer.getEntityUserData({ type: 'organization', id: 'org-1' })).rejects.toThrow(
        'Failed to load entity data: boom'
      );
    });

    it('getEntityUserData rejects a row of another project', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: { ...organizationRow(), project_id: '11111111-1111-1111-1111-111111111111' }, error: null }
      });

      await expect(writer.getEntityUserData({ type: 'organization', id: 'org-1' })).rejects.toThrow(
        /^getEntityUserData: the authenticated entity belongs to a different project/
      );
    });

    it('updateAnswers for an organization calls upsert_answers with its type and uploads under its folder', async () => {
      const uploadMock = mockUpload();
      const file = imageFile();
      mockSupabase.rpc.mockResolvedValue({ data: { 'q-text': { value: 'hello' } }, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'organization', id: 'org-1' },
        answers: { 'q-text': { value: 'hello' }, 'q-image': { value: file } }
      });

      expect(uploadMock.mock.calls[0][0]).toMatch(new RegExp(`^${PROJECT_ID}/organizations/org-1/.*\\.png$`));
      expect(mockSupabase.rpc).toHaveBeenCalledWith(
        'upsert_answers',
        expect.objectContaining({ p_entity_type: 'organization', p_entity_id: 'org-1', p_overwrite: false })
      );
    });

    it('updateEntityProperties for an organization writes through update_entity_properties under its type', async () => {
      const uploadMock = mockUpload();
      const storedPath = `${PROJECT_ID}/organizations/org-1/logo.png`;
      mockPropertiesRpc(mockSupabase, { image: { path: storedPath } }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'organization', id: 'org-1' },
        properties: { image: { file: imageFile() } }
      });

      const [uploadedPath] = uploadMock.mock.calls[0];
      expect(uploadedPath).toMatch(new RegExp(`^${PROJECT_ID}/organizations/org-1/.*\\.png$`));
      expect(tablesReached(mockSupabase)).toEqual([]);
      expect(propertiesSent(mockSupabase)).toEqual([[{ image: { path: uploadedPath } }]]);
      expect(mockSupabase.rpc).toHaveBeenCalledWith(
        'update_entity_properties',
        expect.objectContaining({ p_entity_type: 'organization', p_entity_id: 'org-1' })
      );
      expect(result).toEqual({
        type: 'saved',
        properties: {
          image: {
            url: `http://localhost:54321/storage/v1/object/public/public-assets/${storedPath}`,
            formats: {
              thumbnail: {
                url: `http://localhost:54321/storage/v1/render/image/public/public-assets/${storedPath}?width=100&height=100&resize=cover`
              }
            }
          }
        },
        localizedNames: {},
        version: NEW_VERSION
      });
    });

    it('getEntityUserData for an organization carries its name and short name as stored, by locale', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, { row: { data: organizationRow(), error: null } });

      const result = await writer.getEntityUserData({ type: 'organization', id: 'org-1', locale: 'fi' });

      expect(result?.localizedNames).toEqual({
        name: { en: 'Test Organization', fi: 'Testijärjestö' },
        shortName: { en: 'TO' }
      });
      // The localized strings the pages and the preview read are beside them.
      expect(result?.entity.name).toBe('Testijärjestö');
      expect(result?.entity.shortName).toBe('TO');
    });

    it('getEntityUserData for an organization carries null for a stored name column that holds nothing', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, { row: { data: { ...organizationRow(), short_name: null }, error: null } });

      const result = await writer.getEntityUserData({ type: 'organization', id: 'org-1', locale: 'en' });

      expect(result?.localizedNames).toEqual({
        name: { en: 'Test Organization', fi: 'Testijärjestö' },
        shortName: null
      });
    });

    it('getEntityUserData for a candidate carries no names by locale', async () => {
      mockEntityRpcs(mockSupabase, {
        row: {
          data: { ...organizationRow(), id: 'cand-1', name: null, short_name: null, first_name: 'A', last_name: 'B' },
          error: null
        }
      });

      const result = await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', locale: 'en' });

      expect(result).toBeDefined();
      expect(Object.keys(result ?? {})).not.toContain('localizedNames');
    });

    it('getEntityUserData reports a stored name that is not a localized string, and does not pass it through', async () => {
      setupOrganizationSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: { ...organizationRow(), name: 'A plain string', short_name: { en: 'TO', fi: 42 } }, error: null }
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.getEntityUserData({ type: 'organization', id: 'org-1', locale: 'en' })
      );

      // A scalar holds no entry to keep; an object keeps the entries that are text.
      expect(result?.localizedNames).toEqual({ name: null, shortName: { en: 'TO' } });
      const reported = records.filter((record) => record.severityText === 'ERROR');
      expect(reported.map((record) => record.attributes?.column).sort()).toEqual([
        'organizations.name',
        'organizations.short_name'
      ]);
      // The record names the column and the row, never the stored value.
      expect(JSON.stringify(reported)).not.toContain('A plain string');
    });

    // reason: a target type outside the public option types is the state under test.
    const FACTION = { type: 'faction' as never, id: 'f-1' };
    it.each([
      ['updateAnswers', () => writer.updateAnswers({ expectedVersion: VERSION, target: FACTION, answers: {} })],
      ['overwriteAnswers', () => writer.overwriteAnswers({ expectedVersion: VERSION, target: FACTION, answers: {} })],
      [
        'updateEntityProperties',
        () =>
          writer.updateEntityProperties({
            expectedVersion: VERSION,
            target: FACTION,
            properties: { image: { file: imageFile() } }
          })
      ]
    ])('%s rejects a target of a type the application does not serve, naming the type', async (_name, write) => {
      const uploadMock = mockUpload();

      await expect(write()).rejects.toThrow(/faction/);
      // Refused before anything is sent: no upload, no RPC, no table access.
      expect(uploadMock).not.toHaveBeenCalled();
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });
  });

  describe('the invitation contract', () => {
    /** The body of the one `account-access` invocation a test made. */
    function invokedBody(): Record<string, unknown> {
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
      const [name, options] = mockSupabase.functions.invoke.mock.calls[0] as [
        string,
        { body: Record<string, unknown> }
      ];
      expect(name).toBe('account-access');
      expect(Object.keys(options)).toEqual(['body']);
      return options.body;
    }

    describe('checkInvitationCode', () => {
      it('sends the operation, this adapter project and the code, and resolves to the status', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { status: 'used' }, error: null });

        const status = await writer.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' });

        expect(status).toBe('used');
        expect(invokedBody()).toStrictEqual({
          code: 'ABCD-EFGH-JKLM',
          operation: 'check-code',
          project_id: PROJECT_ID
        });
      });

      it('throws when the function cannot be reached', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request' } });

        await expect(writer.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' })).rejects.toThrow(
          'account-access check-code: Failed to send a request'
        );
      });

      it.each<[string | null, number]>([
        ['42', 42],
        [' 7 ', 7],
        ['0', 1],
        [null, 60],
        ['soon', 60],
        ['Wed, 21 Oct 2026 07:28:00 GMT', 60]
      ])('throws a TooManyRequestsError for a 429 with Retry-After %j, waiting %i s', async (retryAfter, seconds) => {
        const headers = retryAfter === null ? undefined : { 'Retry-After': retryAfter };
        mockSupabase.functions.invoke.mockResolvedValue({
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(JSON.stringify({ error: 'too-many-requests' }), { status: 429, headers })
          }
        });

        const rejection = await writer.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' }).catch((error: unknown) => error);

        expect(rejection).toBeInstanceOf(TooManyRequestsError);
        expect((rejection as TooManyRequestsError).retryAfterSeconds).toBe(seconds);
      });

      it.each<[number, string, boolean]>([
        [422, 'bot-check-failed', true],
        [503, 'bot-check-unavailable', true],
        [422, 'invalid', false],
        [503, 'unavailable', false]
      ])('for a %i answering %j, throws a BotCheckRefusedError: %j', async (status, error, refused) => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(JSON.stringify({ error }), { status })
          }
        });

        const rejection = await writer
          .requestPasswordRecovery({ email: 'a@example.com', locale: 'en' })
          .catch((thrown: unknown) => thrown);

        expect(rejection instanceof BotCheckRefusedError).toBe(refused);
      });

      it('throws a plain error naming the operation for any other error status', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response('{}', { status: 500, headers: { 'Retry-After': '42' } })
          }
        });

        const rejection = await writer.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' }).catch((error: unknown) => error);

        expect(rejection).not.toBeInstanceOf(TooManyRequestsError);
        expect((rejection as Error).message).toBe(
          'account-access check-code: Edge Function returned a non-2xx status code'
        );
      });

      it('throws for an answer that carries no known status', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { status: 'expired' }, error: null });

        await expect(writer.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' })).rejects.toThrow(
          /^The answer of account-access check-code did not match its schema/
        );
      });
    });

    describe('requestSignInLink', () => {
      it('sends an address and the locale, and nothing for the code that was not given', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        const result = await writer.requestSignInLink({ email: 'invited@example.com', locale: 'fi' });

        expect(result).toStrictEqual({ type: 'success' });
        expect(invokedBody()).toStrictEqual({
          email: 'invited@example.com',
          locale: 'fi',
          operation: 'request-link',
          project_id: PROJECT_ID
        });
      });

      it('sends a code and the locale, and nothing for the address that was not given', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestSignInLink({ code: 'ABCD-EFGH-JKLM', locale: 'en' });

        expect(invokedBody()).toStrictEqual({
          code: 'ABCD-EFGH-JKLM',
          locale: 'en',
          operation: 'request-link',
          project_id: PROJECT_ID
        });
      });

      it('sends the token of the bot check when one is given', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestSignInLink({ email: 'invited@example.com', locale: 'fi', botCheckToken: 'token' });

        expect(invokedBody()).toStrictEqual({
          bot_check_token: 'token',
          email: 'invited@example.com',
          locale: 'fi',
          operation: 'request-link',
          project_id: PROJECT_ID
        });
      });

      it('sends both an address and a code when both are given', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestSignInLink({ email: 'invited@example.com', code: 'ABCD-EFGH-JKLM', locale: 'sv' });

        expect(invokedBody()).toStrictEqual({
          code: 'ABCD-EFGH-JKLM',
          email: 'invited@example.com',
          locale: 'sv',
          operation: 'request-link',
          project_id: PROJECT_ID
        });
      });

      it('throws when the function answers with an error status', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: null,
          error: { message: 'Edge Function returned a non-2xx status code' }
        });

        await expect(writer.requestSignInLink({ email: 'invited@example.com', locale: 'en' })).rejects.toThrow(
          'account-access request-link: Edge Function returned a non-2xx status code'
        );
      });

      it('throws for an answer that is not the acceptance', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: false }, error: null });

        await expect(writer.requestSignInLink({ email: 'invited@example.com', locale: 'en' })).rejects.toThrow(
          /^The answer of account-access request-link did not match its schema/
        );
      });
    });

    describe('a request the edge runtime refused before the function ran', () => {
      /** The error `functions.invoke` gives for an answer of `status` with `body`. */
      function httpError(status: number, body: unknown) {
        return {
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
          }
        };
      }

      /** The runtime's answer for a request it could hand to no worker, as when the worker had retired. */
      const RUNTIME_REFUSAL = httpError(500, {
        code: 'Internal Server Error',
        message: 'Request failed due to an internal server error'
      });

      it('sends a recovery request again once, and resolves to the answer of the second', async () => {
        mockSupabase.functions.invoke
          .mockResolvedValueOnce(RUNTIME_REFUSAL)
          .mockResolvedValueOnce({ data: { accepted: true }, error: null });

        const result = await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en', app: 'admin' });

        expect(result).toStrictEqual({ type: 'success' });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
        const [first, second] = mockSupabase.functions.invoke.mock.calls;
        expect(second).toStrictEqual(first);
      });
    });

    describe('requestPasswordRecovery', () => {
      it('sends the operation, this adapter project, the address and the locale, and nothing else', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'fi' });

        expect(invokedBody()).toStrictEqual({
          email: 'user@example.com',
          locale: 'fi',
          operation: 'request-recovery',
          project_id: PROJECT_ID
        });
      });

      it('adds the app to the body of a request made in the Admin App, and nothing else', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'fi', app: 'admin' });

        expect(invokedBody()).toStrictEqual({
          app: 'admin',
          email: 'user@example.com',
          locale: 'fi',
          operation: 'request-recovery',
          project_id: PROJECT_ID
        });
      });

      it('sends the token of the bot check when one is given', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'fi', botCheckToken: 'token' });

        expect(invokedBody()).toStrictEqual({
          bot_check_token: 'token',
          email: 'user@example.com',
          locale: 'fi',
          operation: 'request-recovery',
          project_id: PROJECT_ID
        });
      });

      it('resolves to a bare success for the accepted answer', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        const result = await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' });

        expect(result).toStrictEqual({ type: 'success' });
      });

      it('resolves to the same bare success when the accepted answer holds more than the acceptance', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true, mail: 'recovery' }, error: null });

        const result = await writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' });

        expect(result).toStrictEqual({ type: 'success' });
      });

      it('throws when the function cannot be reached', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request' } });

        await expect(writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' })).rejects.toThrow(
          'account-access request-recovery: Failed to send a request'
        );
      });

      it('throws when the function answers with an error status', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: null,
          error: { message: 'Edge Function returned a non-2xx status code' }
        });

        await expect(writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' })).rejects.toThrow(
          'account-access request-recovery: Edge Function returned a non-2xx status code'
        );
      });

      it('throws for an answer that is not the acceptance', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: false }, error: null });

        await expect(writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' })).rejects.toThrow(
          /^The answer of account-access request-recovery did not match its schema/
        );
      });

      it('throws for an empty answer', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: null });

        await expect(writer.requestPasswordRecovery({ email: 'user@example.com', locale: 'en' })).rejects.toThrow(
          /^The answer of account-access request-recovery did not match its schema/
        );
      });
    });

    describe('a projectless writer', () => {
      /** A writer built for a page that names no project, over the same mock client. */
      function projectlessWriter(): SupabaseDataWriter {
        return new SupabaseDataWriter({ fetch: vi.fn(), client: asSupabaseMock(mockSupabase), projectId: null });
      }

      it('sends an Admin App recovery with no project, and nothing else', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { accepted: true }, error: null });

        const result = await projectlessWriter().requestPasswordRecovery({
          email: 'user@example.com',
          locale: 'fi',
          app: 'admin'
        });

        expect(result).toStrictEqual({ type: 'success' });
        const body = invokedBody();
        expect(body).toStrictEqual({
          app: 'admin',
          email: 'user@example.com',
          locale: 'fi',
          operation: 'request-recovery'
        });
        expect(Object.keys(body)).not.toContain('project_id');
      });

      it('refuses a Contestant App recovery before any request', async () => {
        await expect(
          projectlessWriter().requestPasswordRecovery({ email: 'user@example.com', locale: 'fi' })
        ).rejects.toThrow('No project for this page');
        expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
      });

      it('refuses every other account-access operation before any request', async () => {
        const projectless = projectlessWriter();
        await expect(projectless.checkInvitationCode({ code: 'ABCD-EFGH-JKLM' })).rejects.toThrow(
          'No project for this page'
        );
        await expect(projectless.requestSignInLink({ email: 'user@example.com', locale: 'fi' })).rejects.toThrow(
          'No project for this page'
        );
        await expect(projectless.requestAddressConfirmation({ email: 'user@example.com', locale: 'fi' })).resolves.toBe(
          'refused'
        );
        expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
      });
    });

    describe('requestAddressConfirmation', () => {
      it('sends the operation, this adapter project, the address and the locale, and nothing else', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { result: 'sent' }, error: null });

        await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'fi' });

        expect(mockSupabase.functions.invoke.mock.calls[0][0]).toBe('account-access');
        expect(invokedBody()).toStrictEqual({
          email: 'typed@example.test',
          locale: 'fi',
          operation: 'confirm-address',
          project_id: PROJECT_ID
        });
      });

      it('sends no header of its own, so the call carries the session of the client it is made on', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { result: 'sent' }, error: null });

        await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' });

        expect(Object.keys(mockSupabase.functions.invoke.mock.calls[0][1])).toEqual(['body']);
      });

      it.each(['sent', 'in-use', 'refused'] as const)('answers %s as the function answers it', async (result) => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { result }, error: null });

        expect(await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' })).toBe(result);
      });

      it.each([
        ['an unknown result', { result: 'accepted' }],
        ['the unauthenticated body', { error: 'unauthenticated' }],
        ['an empty body', null],
        ['a result that is not a string', { result: true }]
      ])('answers refused for %s', async (_label, data) => {
        mockSupabase.functions.invoke.mockResolvedValue({ data, error: null });

        expect(await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' })).toBe('refused');
      });

      it.each([
        ['a 401', { message: 'Edge Function returned a non-2xx status code', context: { status: 401 } }],
        ['a function that cannot be reached', { message: 'Failed to send a request' }]
      ])('answers refused, never a rejection, for %s', async (_label, error) => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error });

        expect(await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' })).toBe('refused');
      });

      it('answers refused when the call itself rejects', async () => {
        mockSupabase.functions.invoke.mockRejectedValue(new Error('network down'));

        expect(await writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' })).toBe('refused');
      });

      it('logs a failure without the address', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request' } });

        const { result, records } = await withCapturedLogs(() =>
          writer.requestAddressConfirmation({ email: 'typed@example.test', locale: 'en' })
        );

        expect(result).toBe('refused');
        expect(records.length).toBeGreaterThan(0);
        expect(JSON.stringify(records)).not.toContain('typed@example.test');
      });
    });

    describe('signInWithInvitationCode', () => {
      const ACCESS_TOKEN = 'access-token-that-must-stay-inside-the-auth-client';
      const REFRESH_TOKEN = 'refresh-token-that-must-stay-inside-the-auth-client';

      it('sends the operation, this adapter project, the code and the password', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { result: 'invalid-credentials' }, error: null });

        await writer.signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'a password' });

        expect(invokedBody()).toStrictEqual({
          code: 'ABCD-EFGH-JKLM',
          password: 'a password',
          operation: 'code-sign-in',
          project_id: PROJECT_ID
        });
      });

      it('sets the session once with the two tokens, and its result and its log hold neither', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: { result: 'signed-in', access_token: ACCESS_TOKEN, refresh_token: REFRESH_TOKEN },
          error: null
        });
        mockSupabase.auth.setSession.mockResolvedValue({ data: { session: {}, user: {} }, error: null });

        // Captured from the lowest level, so a token in a debug line would be seen.
        const records: Array<LogRecord> = [];
        configureLogger({ level: 'debug', sink: (record) => records.push(record) });
        const result = await writer
          .signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'a password' })
          .finally(() => configureLogger({ level: 'silent', sink: undefined }));

        expect(mockSupabase.auth.setSession).toHaveBeenCalledTimes(1);
        expect(mockSupabase.auth.setSession.mock.calls[0]).toStrictEqual([
          { access_token: ACCESS_TOKEN, refresh_token: REFRESH_TOKEN }
        ]);
        expect(result).toStrictEqual({ type: 'success' });
        expect(JSON.stringify(result)).not.toContain(ACCESS_TOKEN);
        expect(JSON.stringify(result)).not.toContain(REFRESH_TOKEN);
        expect(JSON.stringify(records)).not.toContain(ACCESS_TOKEN);
        expect(JSON.stringify(records)).not.toContain(REFRESH_TOKEN);
      });

      it('resolves to a failure for the refusal, and sets no session', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: { result: 'invalid-credentials' }, error: null });

        const result = await writer.signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'wrong' });

        expect(result).toStrictEqual({ type: 'failure' });
        expect(mockSupabase.auth.setSession).not.toHaveBeenCalled();
      });

      it('throws when the session cannot be set, and the message holds neither token', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: { result: 'signed-in', access_token: ACCESS_TOKEN, refresh_token: REFRESH_TOKEN },
          error: null
        });
        mockSupabase.auth.setSession.mockResolvedValue({
          data: { session: null, user: null },
          error: { message: 'Auth session missing!' }
        });

        const error = await writer
          .signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'a password' })
          .catch((e: Error) => e);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('signInWithInvitationCode: Auth session missing!');
        expect((error as Error).message).not.toContain(ACCESS_TOKEN);
        expect((error as Error).message).not.toContain(REFRESH_TOKEN);
      });

      it('throws for a signed-in answer with an empty token, sets no session and repeats no token', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: { result: 'signed-in', access_token: ACCESS_TOKEN, refresh_token: '' },
          error: null
        });

        const error = await writer
          .signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'a password' })
          .catch((e: Error) => e);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toMatch(/^The answer of account-access code-sign-in did not match its schema/);
        expect((error as Error).message).not.toContain(ACCESS_TOKEN);
        expect(mockSupabase.auth.setSession).not.toHaveBeenCalled();
      });

      it('throws when the function cannot be reached, and sets no session', async () => {
        mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: { message: 'Failed to send a request' } });

        await expect(
          writer.signInWithInvitationCode({ code: 'ABCD-EFGH-JKLM', password: 'a password' })
        ).rejects.toThrow('account-access code-sign-in: Failed to send a request');
        expect(mockSupabase.auth.setSession).not.toHaveBeenCalled();
      });
    });

    describe('getProjectGrants', () => {
      const projectAdmin: StoredGrantClaim = {
        scope: 'project',
        target_type: null,
        target_id: PROJECT_ID,
        role: 'admin'
      };
      const candidateEditor: StoredGrantClaim = {
        scope: 'entity',
        target_type: 'candidate',
        target_id: 'cand-1',
        role: 'editor'
      };

      it('names this adapter project and passes nothing else', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [], error: null });

        await writer.getProjectGrants();

        expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
        const [name, args] = mockSupabase.rpc.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('get_user_project_grants');
        expect(Object.keys(args)).toEqual(['p_project_id']);
        expect(args.p_project_id).toBe(PROJECT_ID);
      });

      it('answers the grants the database names, renamed, and drops an entry that is not a grant', async () => {
        mockSupabase.rpc.mockResolvedValue({
          data: [projectAdmin, null, { role: 'admin' }, candidateEditor],
          error: null
        });

        expect(await writer.getProjectGrants()).toStrictEqual([
          { scope: 'project', targetType: null, targetId: PROJECT_ID, role: 'admin' },
          { scope: 'entity', targetType: 'candidate', targetId: 'cand-1', role: 'editor' }
        ]);
      });

      it('answers no grant for an answer that is not a list', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { grants: [projectAdmin] }, error: null });

        expect(await writer.getProjectGrants()).toStrictEqual([]);
      });

      it('throws the database error, so a failed read is never an empty one', async () => {
        mockSupabase.rpc.mockResolvedValue({
          data: null,
          error: { message: 'permission denied for function get_user_project_grants' }
        });

        await expect(writer.getProjectGrants()).rejects.toThrow(
          'getProjectGrants: permission denied for function get_user_project_grants'
        );
      });
    });

    describe('isOpenWithoutPreview', () => {
      it.each([true, false])('names this adapter project alone and answers %s', async (open) => {
        mockSupabase.rpc.mockResolvedValue({ data: open, error: null });

        expect(await writer.isOpenWithoutPreview()).toBe(open);
        expect(mockSupabase.rpc.mock.calls).toEqual([['project_open_without_preview', { p_project_id: PROJECT_ID }]]);
      });

      it('throws on a database error and on an answer that is not a boolean', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'no' } });
        await expect(writer.isOpenWithoutPreview()).rejects.toThrow('isOpenWithoutPreview: no');
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.isOpenWithoutPreview()).rejects.toThrow(
          'isOpenWithoutPreview: the answer is not a boolean'
        );
      });
    });

    describe('the preview links', () => {
      it('tell a request with a link of this project from one with another link or none', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: PROJECT_ID, error: null });
        expect(await writer.previewsByLink()).toBe(true);
        mockSupabase.rpc.mockResolvedValueOnce({ data: '00000000-0000-4000-8000-0000000000ff', error: null });
        expect(await writer.previewsByLink()).toBe(false);
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        expect(await writer.previewsByLink()).toBe(false);
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'no' } });
        await expect(writer.previewsByLink()).rejects.toThrow('previewsByLink: no');
      });

      it('open a link of this project alone, and answer when it runs out', async () => {
        const expires_at = '2027-02-01T10:00:00+00:00';
        mockSupabase.rpc.mockResolvedValueOnce({ data: { expires_at }, error: null });
        expect(await writer.openPreviewLink('s'.repeat(64))).toEqual(new Date(expires_at));
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('open_preview_link', {
          p_project_id: PROJECT_ID,
          p_secret: 's'.repeat(64)
        });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        expect(await writer.openPreviewLink('s'.repeat(64))).toBeNull();
        mockSupabase.rpc.mockResolvedValueOnce({ data: 'x', error: null });
        await expect(writer.openPreviewLink('s'.repeat(64))).rejects.toThrow('openPreviewLink: the answer is not');
      });
    });

    describe('claimInvitations', () => {
      const claimed: StoredGrantClaim = {
        scope: 'entity',
        target_type: 'candidate',
        target_id: 'cand-1',
        role: 'editor'
      };
      const skipped: StoredGrantClaim = {
        scope: 'entity',
        target_type: 'candidate',
        target_id: 'cand-2',
        role: 'editor'
      };

      it('names this adapter project and passes nothing else', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { claimed: [], skipped: [] }, error: null });

        await writer.claimInvitations();

        expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
        const [name, args] = mockSupabase.rpc.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('claim_invitations');
        expect(Object.keys(args)).toEqual(['p_project_id']);
        expect(args.p_project_id).toBe(PROJECT_ID);
        expect(mockSupabase.rpc.mock.calls[0]).toHaveLength(2);
      });

      it('narrows the answer to the grants written and the promises left open', async () => {
        mockSupabase.rpc.mockResolvedValue({
          data: {
            claimed: [claimed],
            skipped: [{ ...skipped, reason: 'candidate_has_editor' }]
          },
          error: null
        });

        expect(await writer.claimInvitations()).toStrictEqual({
          claimed: [{ scope: 'entity', targetType: 'candidate', targetId: 'cand-1', role: 'editor' }],
          skipped: [
            {
              scope: 'entity',
              targetType: 'candidate',
              targetId: 'cand-2',
              role: 'editor',
              reason: 'candidate_has_editor'
            }
          ]
        });
      });

      it('throws the database error, so a failed claim is never an empty one', async () => {
        mockSupabase.rpc.mockResolvedValue({
          data: null,
          error: { message: 'permission denied for function claim_invitations' }
        });

        await expect(writer.claimInvitations()).rejects.toThrow(
          'claimInvitations: permission denied for function claim_invitations'
        );
      });

      it('throws for an answer of another shape', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { claimed: [] }, error: null });

        await expect(writer.claimInvitations()).rejects.toThrow(
          /^The answer of claim_invitations did not match its schema/
        );
      });
    });
  });

  describe('updateEntityProperties', () => {
    // The stored form of an image, and the application `Image` the adapter derives from it.
    const STORED_IMAGE = { path: `${PROJECT_ID}/candidates/entity-1/portrait.png` };
    const DERIVED_IMAGE = {
      url: `http://localhost:54321/storage/v1/object/public/public-assets/${STORED_IMAGE.path}`,
      formats: {
        thumbnail: {
          url: `http://localhost:54321/storage/v1/render/image/public/public-assets/${STORED_IMAGE.path}?width=100&height=100&resize=cover`
        }
      }
    };

    /**
     * Answer the Storage upload the image write makes.
     * @returns The upload mock.
     */
    function mockUpload() {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      return uploadMock;
    }

    it('uploads the image file, writes the image column alone and returns the image alone', async () => {
      const uploadMock = mockUpload();
      mockPropertiesRpc(mockSupabase, { image: STORED_IMAGE }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        properties: { image: { file: new File(['x'], 'p.png', { type: 'image/png' }) } }
      });

      const [storagePath] = uploadMock.mock.calls[0];
      const updateCalls = propertiesSent(mockSupabase);
      expect(updateCalls).toEqual([[{ image: { path: storagePath } }]]);
      expect(result).toEqual({
        type: 'saved',
        properties: { image: DERIVED_IMAGE },
        localizedNames: {},
        version: NEW_VERSION
      });
    });

    it.each([
      ['changed', { code: 'OV007', message: 'update_entity_properties: the entity has changed since it was read' }],
      ['locked', { code: 'OV002', message: 'update_entity_properties: answers are locked in this project' }],
      ['an error', { message: 'RPC failed' }]
    ])('removes the uploaded image when the write answers %s', async (_case, error) => {
      const uploadMock = mockUpload();
      const removeMock = vi.fn().mockResolvedValue({ data: [], error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock, remove: removeMock });
      mockPropertiesRpc(mockSupabase, null, error);

      await writer
        .updateEntityProperties({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'entity-1' },
          properties: { image: { file: new File(['x'], 'p.png', { type: 'image/png' }) } }
        })
        .catch(() => undefined);

      expect(removeMock).toHaveBeenCalledWith([uploadMock.mock.calls[0][0]]);
    });

    it('answers storageFull when the image has no room, and writes nothing', async () => {
      const uploadMock = vi.fn().mockResolvedValue({ data: null, error: { message: 'refused' } });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      mockSupabase.rpc.mockResolvedValue({ data: false, error: null });

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        properties: { image: { file: new File(['x'], 'p.png', { type: 'image/png' }) } }
      });

      expect(result).toEqual({ type: 'storageFull' });
      expect(mockSupabase.rpc.mock.calls.map(([name]) => name)).toEqual(['storage_has_room']);
    });

    it("answers fileTooLarge with the limit when the image is over the field's, and writes nothing", async () => {
      const uploadMock = vi.fn();
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      const image = new File(['x'], 'p.png', { type: 'image/png' });
      Object.defineProperty(image, 'size', { value: 20971521 });

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        properties: { image: { file: image } }
      });

      expect(result).toEqual({ type: 'fileTooLarge', maxBytes: 20971520 });
      expect(uploadMock).not.toHaveBeenCalled();
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it('clears the image column on null, uploads nothing and returns no image', async () => {
      const uploadMock = mockUpload();
      mockPropertiesRpc(mockSupabase, { image: null }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        properties: { image: null }
      });

      expect(uploadMock).not.toHaveBeenCalled();
      const updateCalls = propertiesSent(mockSupabase);
      expect(updateCalls).toEqual([[{ image: null }]]);
      expect(result).toEqual({ type: 'saved', properties: { image: null }, localizedNames: {}, version: NEW_VERSION });
    });

    it('throws on PostgREST error', async () => {
      mockUpload();
      mockPropertiesRpc(mockSupabase, null, { message: 'Row not found' });

      await expect(
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'bad-id' },
          properties: { image: { file: new File(['x'], 'p.png', { type: 'image/png' }) } }
        })
      ).rejects.toThrow('updateEntityProperties: Row not found');
    });

    it('refuses an image whose file is not a File, and uploads and writes nothing', async () => {
      const uploadMock = mockUpload();

      await expect(
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: { type: 'candidate', id: 'entity-1' },
          // reason: a non-`File` `file` is the state under test and the public option type cannot name it.
          properties: { image: { file: 'not-a-File-instance' } as never }
        })
      ).rejects.toThrow(/^updateEntityProperties: the image carries no file$/);

      expect(uploadMock).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it.each([
      ['no property at all', {}],
      ['properties that are all undefined', { image: undefined, name: undefined }]
    ])('refuses a call that carries %s, naming the method', (_shape, properties) => {
      expect(() =>
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: { type: 'organization', id: 'entity-1' },
          properties
        })
      ).toThrow(/^updateEntityProperties: /);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('refuses an image that carries no file, whatever else the call carries', () => {
      const uploadMock = mockUpload();

      expect(() =>
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: { type: 'organization', id: 'entity-1' },
          // reason: an image with no file is the state under test and the public option type cannot name it.
          properties: { image: { url: 'https://example.test/logo.png' } as never, name: { en: 'Name' } }
        })
      ).toThrow(/^updateEntityProperties: .*image/);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });
  });

  describe('updateEntityProperties, the properties of each entity type', () => {
    const ORGANIZATION = { type: 'organization', id: 'org-1' } as const;
    const CANDIDATE = { type: 'candidate', id: 'cand-1' } as const;
    /** How the database's refusal of a changed name on a confirmed row begins. */
    const NAME_REFUSAL =
      'Entity name is immutable once confirmed: column public.organizations.name on row org-1 cannot be changed (current: {"en": "Old"}, attempted: {"en": "New"}); changing it requires the entity.edit_immutable permission';

    /**
     * Answer the Storage upload the image write makes.
     * @returns The upload mock.
     */
    function mockUpload() {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      return uploadMock;
    }

    /**
     * The properties every property write sent.
     * @returns One entry per call, each holding the properties it sent.
     */
    function updateCalls(): Array<Array<unknown>> {
      return propertiesSent(mockSupabase);
    }

    it('writes an organization name given alone as one update of the name column, and returns it in both forms', async () => {
      const name = { en: 'New name', fi: 'Uusi nimi' };
      mockPropertiesRpc(mockSupabase, { name }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { name },
        locale: 'fi'
      });

      expect(tablesReached(mockSupabase)).toEqual([]);
      expect(updateCalls()).toEqual([[{ name }]]);
      expect(result).toEqual({
        type: 'saved',
        properties: { name: 'Uusi nimi' },
        localizedNames: { name },
        version: NEW_VERSION
      });
    });

    it('returns the written name in the default locale when the call names none', async () => {
      const name = { en: 'New name', fi: 'Uusi nimi' };
      mockPropertiesRpc(mockSupabase, { name }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { name }
      });

      expect(result).toEqual({
        type: 'saved',
        properties: { name: 'New name' },
        localizedNames: { name },
        version: NEW_VERSION
      });
    });

    it('writes a colour as lowercase #rrggbb under normal and nothing else', async () => {
      mockPropertiesRpc(mockSupabase, { color: { normal: '#2546a8' } }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { color: { normal: '#2546A8' } }
      });

      expect(updateCalls()).toEqual([[{ color: { normal: '#2546a8' } }]]);
      expect(result).toEqual({
        type: 'saved',
        properties: { color: { normal: '#2546a8' } },
        localizedNames: {},
        version: NEW_VERSION
      });
    });

    it('writes a three-digit colour in its six-digit form', async () => {
      mockPropertiesRpc(mockSupabase, { color: { normal: '#00aa00' } }, null);

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { color: { normal: '#0A0' } }
      });

      expect(updateCalls()).toEqual([[{ color: { normal: '#00aa00' } }]]);
    });

    it('clears the colour when the colour given is null', async () => {
      mockPropertiesRpc(mockSupabase, { color: null }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { color: null }
      });

      expect(updateCalls()).toEqual([[{ color: null }]]);
      expect(result).toEqual({ type: 'saved', properties: { color: null }, localizedNames: {}, version: NEW_VERSION });
    });

    it('does not name the colour column when no colour is given, so a stored pair is left as it is', async () => {
      mockPropertiesRpc(mockSupabase, { short_name: { en: 'NN' } }, null);

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { shortName: { en: 'NN' }, color: undefined }
      });

      expect(updateCalls()).toEqual([[{ short_name: { en: 'NN' } }]]);
      expect(Object.keys(updateCalls()[0][0] as object)).toEqual(['short_name']);
    });

    it('writes a name, a short name, a colour and a logo as one update of four columns, after the upload', async () => {
      const uploadMock = mockUpload();
      const name = { en: 'New name' };
      const shortName = { en: 'NN' };
      const storedPath = `${PROJECT_ID}/organizations/org-1/logo.png`;
      mockPropertiesRpc(
        mockSupabase,
        { name, short_name: shortName, color: { normal: '#2546a8' }, image: { path: storedPath } },
        null
      );

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: {
          name,
          shortName,
          color: { normal: '#2546a8' },
          image: { file: new File(['x'], 'logo.png', { type: 'image/png' }) }
        }
      });

      const [uploadedPath] = uploadMock.mock.calls[0];
      expect(updateCalls()).toEqual([
        [{ name, short_name: shortName, color: { normal: '#2546a8' }, image: { path: uploadedPath } }]
      ]);
      expect(uploadMock.mock.invocationCallOrder[0]).toBeLessThan(mockSupabase.rpc.mock.invocationCallOrder[0]);
      expect(result).toEqual({
        type: 'saved',
        properties: {
          name: 'New name',
          shortName: 'NN',
          color: { normal: '#2546a8' },
          image: {
            url: `http://localhost:54321/storage/v1/object/public/public-assets/${storedPath}`,
            formats: {
              thumbnail: {
                url: `http://localhost:54321/storage/v1/render/image/public/public-assets/${storedPath}?width=100&height=100&resize=cover`
              }
            }
          }
        },
        localizedNames: { name, shortName },
        version: NEW_VERSION
      });
    });

    it('trims the entries of a name and drops the blank ones', async () => {
      mockPropertiesRpc(mockSupabase, { name: { en: 'New name' } }, null);

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { name: { en: '  New name ', fi: '', sv: '   ' } }
      });

      expect(updateCalls()).toEqual([[{ name: { en: 'New name' } }]]);
    });

    it('stores a short name with no entry left as null', async () => {
      mockPropertiesRpc(mockSupabase, { short_name: null }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { shortName: { en: '', fi: '  ' } }
      });

      expect(updateCalls()).toEqual([[{ short_name: null }]]);
      expect(result).toEqual({
        type: 'saved',
        properties: { shortName: null },
        localizedNames: { shortName: null },
        version: NEW_VERSION
      });
    });

    it('stores a short name given as null as null', async () => {
      mockPropertiesRpc(mockSupabase, { short_name: null }, null);

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { shortName: null }
      });

      expect(updateCalls()).toEqual([[{ short_name: null }]]);
    });

    it('writes a candidate first and last name as one update of the two columns, trimmed', async () => {
      mockPropertiesRpc(mockSupabase, { first_name: 'Ada', last_name: 'Lovelace' }, null);

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: CANDIDATE,
        properties: { firstName: ' Ada ', lastName: 'Lovelace' }
      });

      expect(tablesReached(mockSupabase)).toEqual([]);
      expect(updateCalls()).toEqual([[{ first_name: 'Ada', last_name: 'Lovelace' }]]);
      expect(result).toEqual({
        type: 'saved',
        properties: { firstName: 'Ada', lastName: 'Lovelace' },
        localizedNames: {},
        version: NEW_VERSION
      });
    });

    it.each([
      ['a colour for a candidate', CANDIDATE, { color: { normal: '#2546a8' } }, /color.*candidate/],
      ['a name for a candidate', CANDIDATE, { name: { en: 'Name' } }, /name.*candidate/],
      ['a first name for an organization', ORGANIZATION, { firstName: 'Ada' }, /firstName.*organization/],
      ['a subtype', ORGANIZATION, { subtype: 'party' }, /subtype.*organization/],
      ['the confirmation flag', CANDIDATE, { confirmed: true }, /confirmed.*candidate/],
      ['a property every object inherits', ORGANIZATION, { constructor: 'x' }, /constructor.*organization/]
    ])('refuses %s by name, before any request', async (_shape, target, properties, message) => {
      const uploadMock = mockUpload();

      await expect(
        // reason: a property outside the public option type is the state under test.
        writer.updateEntityProperties({ expectedVersion: VERSION, target, properties } as never)
      ).rejects.toThrow(message);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('refuses a property outside the map even when a property inside it is given too, and uploads nothing', async () => {
      const uploadMock = mockUpload();

      await expect(
        // reason: a candidate's colour is outside the public option type, and is the state under test.
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: CANDIDATE,
          properties: {
            color: { normal: '#2546a8' },
            image: { file: new File(['x'], 'p.png', { type: 'image/png' }) }
          }
        } as never)
      ).rejects.toThrow(/color.*candidate/);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it.each([
      ['a colour name', { normal: 'red' }],
      ['functional notation', { normal: 'rgb(37, 70, 168)' }],
      ['a hex code followed by further text', { normal: '#fff; background: url(x)' }],
      ['a hex code without its hash', { normal: '2546a8' }],
      ['four digits', { normal: '#2546' }],
      ['surrounding whitespace', { normal: ' #2546a8 ' }],
      ['an empty string', { normal: '' }],
      ['a pair with a dark colour', { normal: '#2546a8', dark: '#ffffff' }],
      ['an object without normal', {}],
      ['a bare string', '#2546a8']
    ])('refuses a colour that is %s, naming the property, before any request', async (_shape, color) => {
      const uploadMock = mockUpload();

      await expect(
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: ORGANIZATION,
          properties: {
            // reason: a colour outside the public option type is the state under test.
            color: color as never,
            image: { file: new File(['x'], 'logo.png', { type: 'image/png' }) }
          }
        })
      ).rejects.toThrow(/^updateEntityProperties: .*color/);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it.each([
      ['a name that is a string', { name: 'Name' }, /name/],
      ['a short name that is a list', { shortName: ['NN'] }, /shortName/]
    ])('refuses %s, naming the property, before any request', async (_shape, properties, message) => {
      await expect(
        // reason: a name outside the public option type is the state under test.
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: ORGANIZATION,
          properties: properties as never
        })
      ).rejects.toThrow(message);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('refuses a first name that is not text, naming the property, before any request', async () => {
      await expect(
        // reason: a name outside the public option type is the state under test.
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: CANDIDATE,
          properties: { firstName: 42 } as never
        })
      ).rejects.toThrow(/firstName/);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('resolves to the name-refused result when the database refuses a changed name, and does not throw', async () => {
      mockPropertiesRpc(mockSupabase, null, { code: 'OV001', message: NAME_REFUSAL, details: null, hint: null });

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { name: { en: 'New' } }
      });

      expect(result).toEqual({ type: 'nameRefused' });
      // The raised text names the row and both values, and none of it is in the result.
      expect(JSON.stringify(result)).not.toContain('org-1');
    });

    it.each([
      [
        'another raised exception',
        { code: 'P0001', message: 'Invalid entity color: column public.organizations.color on row org-1' }
      ],
      ['another code with the same text', { code: 'P0001', message: NAME_REFUSAL }],
      ['the same text with no code', { message: NAME_REFUSAL }],
      ['another of the refusal codes', { code: 'OV003', message: NAME_REFUSAL }]
    ])('throws for %s, naming the method', async (_shape, error) => {
      mockPropertiesRpc(mockSupabase, null, error);

      await expect(
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: ORGANIZATION,
          properties: { name: { en: 'New' } }
        })
      ).rejects.toThrow(/^updateEntityProperties: /);
    });

    it('reports a read-back name that is not a localized string, and returns nothing for it', async () => {
      mockPropertiesRpc(mockSupabase, { name: 42 });

      const { result, records } = await withCapturedLogs(() =>
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: ORGANIZATION,
          properties: { name: { en: 'New name' } }
        })
      );

      expect(result).toEqual({
        type: 'saved',
        properties: { name: '' },
        localizedNames: { name: null },
        version: NEW_VERSION
      });
      expect(
        records.filter((record) => record.severityText === 'ERROR').map((record) => record.attributes?.column)
      ).toEqual(['organizations.name']);
    });

    it('reports a read-back colour that is not a hex colour, and returns nothing for it', async () => {
      mockPropertiesRpc(mockSupabase, { color: { normal: 'red' } }, null);

      const { result, records } = await withCapturedLogs(() =>
        writer.updateEntityProperties({
          expectedVersion: VERSION,
          target: ORGANIZATION,
          properties: { color: { normal: '#2546a8' } }
        })
      );

      expect(result).toEqual({ type: 'saved', properties: { color: null }, localizedNames: {}, version: NEW_VERSION });
      expect(
        records.filter((record) => record.severityText === 'ERROR').map((record) => record.attributes?.column)
      ).toEqual(['organizations.color']);
    });

    it('calls update_entity_properties once with the type, the id, the stored properties and the version as given', async () => {
      mockPropertiesRpc(mockSupabase, { name: { en: 'New name' } });

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { name: { en: ' New name ' } }
      });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        [
          'update_entity_properties',
          {
            p_entity_type: 'organization',
            p_entity_id: 'org-1',
            p_properties: { name: { en: 'New name' } },
            p_expected_version: VERSION
          }
        ]
      ]);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('resolves to the changed result when the row has been written since the version, and does not throw', async () => {
      mockPropertiesRpc(mockSupabase, null, {
        code: 'OV007',
        message: 'update_entity_properties: the entity has changed since it was read'
      });

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: CANDIDATE,
        properties: { firstName: 'Ada' }
      });

      expect(result).toEqual({ type: 'changed' });
    });

    it('answers answersLocked when editing is locked', async () => {
      mockPropertiesRpc(mockSupabase, null, {
        code: 'OV002',
        message: 'update_entity_properties: editing is locked in this project'
      });

      const result = await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: ORGANIZATION,
        properties: { color: { normal: '#2546a8' } }
      });

      expect(result).toEqual({ type: 'answersLocked' });
    });

    it('throws for a stored write whose reply holds no version, naming the method', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { first_name: 'Ada' }, error: null });

      await expect(
        writer.updateEntityProperties({ expectedVersion: VERSION, target: CANDIDATE, properties: { firstName: 'Ada' } })
      ).rejects.toThrow(/^updateEntityProperties: /);
    });
  });

  /**
   * The project this writer works in comes from configuration, once, and every table access names it.
   *
   * Each case here has two halves, and both matter. The POSITIVE half asserts the project filter or the project id actually reached the call. The NEGATIVE half counts the tables reached, because an extra round-trip is observable only as an extra table reached — an assertion that merely checked the filter would still pass with an extra query in place.
   */
  describe('setEntityNominations', () => {
    const CANDIDATE = { type: 'candidate', id: 'cand-1' } as const;
    const ORGANIZATION = { type: 'organization', id: 'org-1' } as const;
    const COUNTS = { inserted: 1, updated: 2, deleted: 3, unchanged: 4, parents_created: 5 };
    /** The whole text the database raises when a removed nomination has nominations listed under it. */
    const LISTED_UNDER_REFUSAL =
      'set_entity_nominations: a nomination the set removes or moves has other nominations listed under it';
    /** The text of the parent foreign key, which the listed-under check raises its own code ahead of. */
    const PARENT_FOREIGN_KEY_TEXT =
      'update or delete on table "nominations" violates foreign key constraint "nominations_parent_nomination_id_fkey" on table "nominations"';
    /** The whole text the database raises for one unconfirmed parent nomination too many. */
    const PENDING_CAP_REFUSAL =
      'A caller may originate at most 10 unconfirmed parent nominations; this caller already holds 10. An administrator must confirm or reject some before more can be created.';
    /** The whole text the database raises when the nominations a set was computed from are no longer those stored. */
    const CHANGED_REFUSAL = 'set_entity_nominations: the nominations have changed since they were read';
    /** The whole text the database raises when the project's contestant editing is locked. */
    const EDITING_LOCKED_REFUSAL = 'set_entity_nominations: editing is locked in this project';
    /** The whole text the database raises when the project's nominations alone are locked. */
    const NOMINATIONS_LOCKED_REFUSAL = 'set_entity_nominations: nominations are locked in this project';

    /**
     * One nomination of the kind a page hands the writer: not stored yet, under no parent.
     * @param overrides - Members to state otherwise.
     * @returns The nomination.
     */
    function desired(overrides: Record<string, unknown> = {}) {
      return {
        electionId: 'el-1',
        constituencyId: 'co-1',
        electionSymbol: '7',
        parent: { kind: 'none' as const },
        ...overrides
      };
    }

    /**
     * Answer the next call of the write function.
     * @param answer - What the function resolves with.
     */
    function mockWrite(answer: { data: unknown; error: unknown }) {
      mockSupabase.rpc.mockResolvedValue(answer);
    }

    it('calls set_entity_nominations once, with the type, the id and one object for each nomination', async () => {
      mockWrite({ data: COUNTS, error: null });

      await writer.setEntityNominations({
        readFrom: [],
        target: CANDIDATE,
        nominations: [desired(), desired({ electionId: 'el-2', constituencyId: 'co-2', electionSymbol: '' })]
      });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        [
          'set_entity_nominations',
          {
            p_entity_type: 'candidate',
            p_entity_id: 'cand-1',
            p_nominations: [
              { election_id: 'el-1', constituency_id: 'co-1', election_symbol: '7', parent: { kind: 'none' } },
              { election_id: 'el-2', constituency_id: 'co-2', election_symbol: '', parent: { kind: 'none' } }
            ],
            p_expected_versions: {}
          }
        ]
      ]);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('states the writable nominations the set was computed from as the expected versions, each id with the time it was last updated', async () => {
      mockWrite({ data: COUNTS, error: null });

      await writer.setEntityNominations({
        target: CANDIDATE,
        nominations: [desired({ id: 'nom-1' })],
        readFrom: [
          { id: 'nom-1', updatedAt: '2026-10-01T12:00:00.123456+00:00', writable: true },
          { id: 'nom-2', updatedAt: '2026-10-02T08:30:00+00:00', writable: true },
          { id: 'nom-3', updatedAt: '2026-10-03T08:30:00+00:00', writable: false }
        ]
      });

      expect(onlyRpcArguments(mockSupabase).p_expected_versions).toEqual({
        'nom-1': '2026-10-01T12:00:00.123456+00:00',
        'nom-2': '2026-10-02T08:30:00+00:00'
      });
    });

    it('resolves to the changed refusal when the nominations have changed since they were read, and returns none of the raised text', async () => {
      mockWrite({ data: null, error: { code: 'OV003', message: CHANGED_REFUSAL, details: null, hint: null } });

      const result = await writer.setEntityNominations({ target: CANDIDATE, nominations: [desired()], readFrom: [] });

      expect(result).toEqual({ type: 'refused', reason: 'changed' });
      expect(JSON.stringify(result)).not.toContain('set_entity_nominations');
    });

    it('states an id only for a nomination that has one', async () => {
      mockWrite({ data: COUNTS, error: null });

      await writer.setEntityNominations({
        readFrom: [],
        target: CANDIDATE,
        nominations: [desired({ id: 'nom-1' }), desired({ electionId: 'el-2', id: undefined })]
      });

      const sent = onlyRpcArguments(mockSupabase).p_nominations as Array<Record<string, unknown>>;
      expect(sent[0].id).toBe('nom-1');
      expect(Object.hasOwn(sent[1], 'id')).toBe(false);
    });

    it.each([
      ['none', { kind: 'none' }, { kind: 'none' }],
      [
        'entity',
        { kind: 'entity', entityType: 'organization', entityId: 'org-9' },
        { kind: 'entity', entity_type: 'organization', entity_id: 'org-9' }
      ],
      ['other', { kind: 'other', name: 'A party' }, { kind: 'other', name: 'A party' }],
      ['keep', { kind: 'keep' }, { kind: 'keep' }]
    ])(
      'states a parent of the kind %s in the keys of the function, and no other key',
      async (_kind, parent, stated) => {
        mockWrite({ data: COUNTS, error: null });

        await writer.setEntityNominations({
          readFrom: [],
          target: CANDIDATE,
          // reason: the table states each member of the parent union as a plain object.
          nominations: [desired({ id: 'nom-1', parent }) as never]
        });

        expect(onlyRpcArguments(mockSupabase).p_nominations[0].parent).toEqual(stated);
        expect(Object.keys(onlyRpcArguments(mockSupabase).p_nominations[0].parent).sort()).toEqual(
          Object.keys(stated).sort()
        );
      }
    );

    it("writes an organization's nominations under its own type, an alliance named as the parent", async () => {
      mockWrite({ data: COUNTS, error: null });

      await writer.setEntityNominations({
        readFrom: [],
        target: ORGANIZATION,
        nominations: [desired({ parent: { kind: 'entity', entityType: 'alliance', entityId: 'all-1' } })]
      });

      expect(onlyRpcArguments(mockSupabase)).toMatchObject({
        p_entity_type: 'organization',
        p_entity_id: 'org-1',
        p_nominations: [{ parent: { kind: 'entity', entity_type: 'alliance', entity_id: 'all-1' } }]
      });
    });

    it('sends an empty list as an empty array, which removes every nomination', async () => {
      mockWrite({ data: { ...COUNTS, inserted: 0 }, error: null });

      await writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [] });

      expect(onlyRpcArguments(mockSupabase).p_nominations).toEqual([]);
    });

    it('resolves to the saved result with the five counts of the answer', async () => {
      mockWrite({ data: COUNTS, error: null });

      await expect(
        writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] })
      ).resolves.toEqual({
        type: 'saved',
        inserted: 1,
        updated: 2,
        deleted: 3,
        unchanged: 4,
        parentsCreated: 5
      });
    });

    it('resolves to the has-candidates refusal when a removed nomination has nominations listed under it, and returns none of the raised text', async () => {
      mockWrite({
        data: null,
        error: {
          code: 'OV005',
          message: LISTED_UNDER_REFUSAL,
          details: 'nom-secret',
          hint: null
        }
      });

      const result = await writer.setEntityNominations({ readFrom: [], target: ORGANIZATION, nominations: [] });

      expect(result).toEqual({ type: 'refused', reason: 'hasCandidates' });
      expect(JSON.stringify(result)).not.toContain('nominations');
      expect(JSON.stringify(result)).not.toContain('nom-secret');
    });

    it('resolves to the too-many-pending refusal when the cap refuses the write, and returns none of the raised text', async () => {
      mockWrite({ data: null, error: { code: 'OV004', message: PENDING_CAP_REFUSAL, details: null, hint: null } });

      const result = await writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] });

      expect(result).toEqual({ type: 'refused', reason: 'tooManyPending' });
      expect(JSON.stringify(result)).not.toContain('10');
    });

    it('resolves to the answers-locked refusal when the database refuses the write because editing is locked, and returns none of the raised text', async () => {
      mockWrite({
        data: null,
        error: { code: 'OV002', message: EDITING_LOCKED_REFUSAL, details: null, hint: null }
      });

      const result = await writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] });

      expect(result).toEqual({ type: 'refused', reason: 'answersLocked' });
      expect(JSON.stringify(result)).not.toContain('set_entity_nominations');
    });

    it('resolves to the nominations-locked refusal when the database refuses the write because nominations are locked, and returns none of the raised text', async () => {
      mockWrite({
        data: null,
        error: { code: 'OV006', message: NOMINATIONS_LOCKED_REFUSAL, details: null, hint: null }
      });

      const result = await writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] });

      expect(result).toEqual({ type: 'refused', reason: 'nominationsLocked' });
      expect(JSON.stringify(result)).not.toContain('set_entity_nominations');
    });

    it('recognises the cap by its code alone, whatever limit and count its message names', async () => {
      mockWrite({
        data: null,
        error: {
          code: 'OV004',
          message:
            'A caller may originate at most 25 unconfirmed parent nominations; this caller already holds 31. An administrator must confirm or reject some before more can be created.'
        }
      });

      await expect(
        writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] })
      ).resolves.toEqual({
        type: 'refused',
        reason: 'tooManyPending'
      });
    });

    it.each([
      [
        'a caller who does not edit the entity',
        {
          code: '42501',
          message: 'set_entity_nominations: the caller does not hold nomination.edit on the named entity'
        }
      ],
      [
        'the lock on an update or a delete',
        {
          code: '42501',
          message:
            "set_entity_nominations: a nomination could not be written; nominations are locked or the rows are no longer the caller's"
        }
      ],
      [
        'the lock on an insert',
        { code: '42501', message: 'new row violates row-level security policy for table "nominations"' }
      ],
      ['a refused privilege', { code: '42501', message: 'permission denied for function set_entity_nominations' }],
      ['a required parent that is missing', { code: '23514', message: 'Nomination parent required: nomination nom-1' }],
      ['an entity type the election refuses', { code: '23514', message: 'Nomination shape refused: candidate' }],
      [
        'a malformed argument',
        { code: '22023', message: 'set_entity_nominations: p_nominations[0] needs an election_id that is a uuid' }
      ],
      [
        'two callers creating one parent nomination at once',
        {
          code: '23505',
          message: 'duplicate key value violates unique constraint "nominations_entity_parent_contest_key"'
        }
      ],
      ['an error with no code', { message: 'fetch failed' }],
      [
        'another serialization failure',
        { code: '40001', message: 'could not serialize access due to concurrent update' }
      ],
      ['another code with the changed text', { code: '40001', message: CHANGED_REFUSAL }],
      ['a foreign-key violation of another key', { code: '23503', message: 'violates "nominations_election_id_fkey"' }],
      ['the parent foreign key itself', { code: '23503', message: PARENT_FOREIGN_KEY_TEXT }],
      ['another code with the listed-under text', { code: 'P0001', message: LISTED_UNDER_REFUSAL }],
      ['the listed-under text with no code', { message: LISTED_UNDER_REFUSAL }],
      ['another code with the editing lock text', { code: '42501', message: EDITING_LOCKED_REFUSAL }],
      ['the editing lock text with no code', { message: EDITING_LOCKED_REFUSAL }],
      ['another code with the nominations lock text', { code: '42501', message: NOMINATIONS_LOCKED_REFUSAL }],
      ['the nominations lock text with no code', { message: NOMINATIONS_LOCKED_REFUSAL }],
      ['another code with the cap text', { code: 'P0001', message: PENDING_CAP_REFUSAL }],
      ['the cap text with no code', { message: PENDING_CAP_REFUSAL }],
      ['a refusal code this write never raises', { code: 'OV001', message: PENDING_CAP_REFUSAL }],
      [
        'another raised exception',
        { code: 'P0001', message: 'Faction nominations must have a parent organization nomination' }
      ]
    ])('throws for %s, naming the method', async (_shape, error) => {
      mockWrite({ data: null, error });

      await expect(
        writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] })
      ).rejects.toThrow(/^setEntityNominations: /);
    });

    it.each([
      ['no answer', null],
      ['an answer without a count', { inserted: 1, updated: 0, deleted: 0, unchanged: 0 }],
      ['an answer that is a list', [COUNTS]]
    ])('rejects %s instead of reporting a write it cannot read as saved', async (_shape, data) => {
      mockWrite({ data, error: null });

      await expect(
        writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: [desired()] })
      ).rejects.toThrow(/did not match its schema at: /);
    });

    it.each([
      ['no id', { type: 'candidate', id: '' }],
      ['no id member', { type: 'candidate' }]
    ])('refuses a target with %s before any request', (_shape, target) => {
      // reason: a target outside the public option type is the state under test.
      expect(() =>
        writer.setEntityNominations({ readFrom: [], target: target as never, nominations: [desired()] })
      ).toThrow(/^setEntityNominations: /);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['absent', undefined],
      ['null', null],
      ['one nomination outside a list', { electionId: 'el-1' }],
      ['text', 'el-1']
    ])('refuses nominations that are %s and not a list, before any request', (_shape, nominations) => {
      // reason: a value outside the public option type is the state under test.
      expect(() =>
        writer.setEntityNominations({ readFrom: [], target: CANDIDATE, nominations: nominations as never })
      ).toThrow(/^setEntityNominations: /);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['absent', undefined],
      ['null', null],
      ['one nomination outside a list', { id: 'nom-1', updatedAt: '2026-10-01T12:00:00+00:00' }]
    ])('refuses a read that is %s and not a list, before any request', (_shape, readFrom) => {
      // reason: a value outside the public option type is the state under test.
      expect(() =>
        writer.setEntityNominations({ target: CANDIDATE, nominations: [desired()], readFrom: readFrom as never })
      ).toThrow(/^setEntityNominations: /);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it('refuses an entity type the application does not serve before any request', async () => {
      await expect(
        // reason: a target type outside the public option type is the state under test.
        writer.setEntityNominations({
          readFrom: [],
          target: { type: 'faction' as never, id: 'fac-1' },
          nominations: []
        })
      ).rejects.toThrow(/Unsupported entity type: faction/);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe('getNominationParentOptions', () => {
    const CANDIDATE = { type: 'candidate', id: 'cand-1' } as const;
    const ORGANIZATION = { type: 'organization', id: 'org-1' } as const;
    const CONTESTS = [
      { electionId: 'el-1', constituencyId: 'co-1' },
      { electionId: 'el-2', constituencyId: 'co-2' }
    ];

    /**
     * One organization as `get_nomination_parent_options` states it, with nothing stored in its optional columns.
     * @param overrides - Members to state otherwise.
     * @returns The element.
     */
    function optionRow(overrides: Record<string, unknown> = {}) {
      return {
        id: 'org-9',
        entity_type: 'organization',
        name: { en: 'Second Party', fi: 'Toinen puolue' },
        short_name: null,
        color: null,
        image: null,
        nominated: [],
        ...overrides
      };
    }

    /**
     * Read the candidate's options, the function answering with `answer`.
     * @param answer - What `get_nomination_parent_options` resolves with.
     * @param locale - The locale to read in.
     * @returns The pending read.
     */
    function readOptions(answer: { data: unknown; error: unknown }, locale = 'en') {
      mockSupabase.rpc.mockResolvedValue(answer);
      return writer.getNominationParentOptions({ target: CANDIDATE, contests: CONTESTS, locale });
    }

    it('calls get_nomination_parent_options once, naming the project, the entity and the contests', async () => {
      await readOptions({ data: [], error: null });

      expect(mockSupabase.rpc.mock.calls).toEqual([
        [
          'get_nomination_parent_options',
          {
            p_project_id: PROJECT_ID,
            p_entity_type: 'candidate',
            p_entity_id: 'cand-1',
            p_contests: [
              { election_id: 'el-1', constituency_id: 'co-1' },
              { election_id: 'el-2', constituency_id: 'co-2' }
            ]
          }
        ]
      ]);
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('resolves to undefined for a refused read', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });

      await expect(
        writer.getNominationParentOptions({ target: CANDIDATE, contests: CONTESTS, locale: 'en' })
      ).resolves.toBeUndefined();
    });

    it("reads an organization's options under its own type", async () => {
      mockSupabase.rpc.mockResolvedValue({ data: [], error: null });

      await writer.getNominationParentOptions({ target: ORGANIZATION, contests: [], locale: 'en' });

      expect(onlyRpcArguments(mockSupabase)).toEqual({
        p_project_id: PROJECT_ID,
        p_entity_type: 'organization',
        p_entity_id: 'org-1',
        p_contests: []
      });
    });

    it('resolves to undefined for a refused read, and not to an empty list', async () => {
      await expect(readOptions({ data: null, error: null })).resolves.toBeUndefined();
    });

    it('resolves to an empty list for a project that lists nothing the entity may be nominated under', async () => {
      await expect(readOptions({ data: [], error: null })).resolves.toEqual([]);
    });

    it('returns each option as an entity with its names in the requested locale and the contests it is nominated at', async () => {
      const result = await readOptions(
        {
          data: [
            optionRow({
              short_name: { en: 'SP', fi: 'TP' },
              nominated: [
                { election_id: 'el-2', constituency_id: 'co-2' },
                { election_id: 'el-1', constituency_id: 'co-1' }
              ]
            }),
            optionRow({ id: 'org-8', name: { en: 'Third Party' } })
          ],
          error: null
        },
        'fi'
      );

      expect(result).toEqual([
        {
          entity: { type: 'organization', id: 'org-9', name: 'Toinen puolue', shortName: 'TP' },
          nominatedIn: [
            { electionId: 'el-2', constituencyId: 'co-2' },
            { electionId: 'el-1', constituencyId: 'co-1' }
          ]
        },
        // A name the requested locale does not hold is read in the default locale.
        { entity: { type: 'organization', id: 'org-8', name: 'Third Party' }, nominatedIn: [] }
      ]);
    });

    it('states nothing for a short name, a colour and an image that are not stored, and an empty name when no locale holds one', async () => {
      const result = await readOptions({ data: [optionRow({ name: null })], error: null });

      expect(result?.[0]?.entity).toEqual({ type: 'organization', id: 'org-9', name: '' });
      expect(Object.keys(result?.[0]?.entity ?? {}).sort()).toEqual(['id', 'name', 'type']);
    });

    it('returns an alliance as an alliance', async () => {
      mockSupabase.rpc.mockResolvedValue({
        data: [optionRow({ id: 'all-1', entity_type: 'alliance', name: { en: 'The Alliance' } })],
        error: null
      });

      const result = await writer.getNominationParentOptions({
        target: ORGANIZATION,
        contests: CONTESTS,
        locale: 'en'
      });

      expect(result).toEqual([{ entity: { type: 'alliance', id: 'all-1', name: 'The Alliance' }, nominatedIn: [] }]);
    });

    it('hands on a stored image as a public address with its text, and a stored colour parsed and adjusted for contrast', async () => {
      const result = await readOptions({
        data: [
          optionRow({
            image: { path: 'p/organizations/org-9/logo.png', alt: 'Logo of the second party' },
            color: { normal: '#000', dark: '#FFF' }
          }),
          optionRow({ id: 'org-8', color: { normal: '#FFFFFF' } })
        ],
        error: null
      });

      expect(result?.[0]?.entity.image).toEqual({
        url: 'http://localhost:54321/storage/v1/object/public/public-assets/p/organizations/org-9/logo.png',
        formats: {
          thumbnail: {
            url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/p/organizations/org-9/logo.png?width=100&height=100&resize=cover'
          }
        },
        alt: 'Logo of the second party'
      });
      expect(result?.[0]?.entity.color).toEqual({ normal: '#000000', dark: '#ffffff' });
      // White has too little contrast on the light background, so it is not handed on as stored.
      expect(result?.[1]?.entity.color?.normal).toMatch(/^#[0-9a-f]{6}$/);
      expect(result?.[1]?.entity.color?.normal).not.toBe('#ffffff');
    });

    it('hands on no colour and no image for stored values that are neither, and reports each without its value', async () => {
      const { result, records } = await withCapturedLogs(() =>
        readOptions({
          data: [optionRow({ color: { normal: '#fff; background: url(x)' }, image: { alt: 'url(y)' } })],
          error: null
        })
      );

      expect(result?.[0]?.entity).toEqual({ type: 'organization', id: 'org-9', name: 'Second Party' });
      expect(records).toHaveLength(2);
      expect(JSON.stringify(records)).not.toContain('url(');
    });

    it('rejects when the read fails, naming the method', async () => {
      await expect(readOptions({ data: null, error: { code: '42501', message: 'permission denied' } })).rejects.toThrow(
        /^getNominationParentOptions: /
      );
    });

    it('rejects a malformed answer instead of reading it as an empty list, and repeats no stored value', async () => {
      const secret = 'value-that-must-not-be-in-the-message';
      const read = readOptions({ data: [optionRow({ nominated: secret })], error: null });

      await expect(read).rejects.toThrow(/did not match its schema at: 0\.nominated$/);
      await expect(read).rejects.not.toThrow(secret);
    });

    it('rejects an answer that is not a list', async () => {
      await expect(readOptions({ data: { options: [] }, error: null })).rejects.toThrow(
        /did not match its schema at: \(root\)$/
      );
    });

    it.each([
      ['no id', { type: 'candidate', id: '' }],
      ['no id member', { type: 'candidate' }]
    ])('refuses a target with %s before any request', (_shape, target) => {
      expect(() =>
        // reason: a target outside the public option type is the state under test.
        writer.getNominationParentOptions({ target: target as never, contests: CONTESTS, locale: 'en' })
      ).toThrow(/^getNominationParentOptions: /);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });

    it.each([
      ['absent', undefined],
      ['one contest outside a list', { electionId: 'el-1', constituencyId: 'co-1' }]
    ])('refuses contests that are %s and not a list, before any request', (_shape, contests) => {
      expect(() =>
        // reason: a value outside the public option type is the state under test.
        writer.getNominationParentOptions({ target: CANDIDATE, contests: contests as never, locale: 'en' })
      ).toThrow(/^getNominationParentOptions: /);
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe('project scoping', () => {
    /** A verified candidate session, which the candidate-facing reads below all require. */
    function setupContestantSession() {
      mockVerifiedSession(mockSupabase, {
        user: { id: 'user-1', email: 'cand@test.com', user_metadata: { language: 'fi' } },
        grants: [{ scope: 'entity', target_type: 'candidate', target_id: 'cand-1', role: 'editor' }]
      });
    }

    /**
     * The row the one-entity read answers with, in the project this adapter is configured for unless a test says otherwise.
     * @param projectId - The project the returned candidate belongs to.
     * @returns The row.
     */
    function candidateRow(projectId: string) {
      return {
        id: 'cand-1',
        project_id: projectId,
        name: { en: 'Test Candidate' },
        short_name: null,
        info: null,
        color: null,
        image: null,
        sort_order: 1,
        subtype: null,
        custom_data: null,
        answers: {},
        first_name: 'Test',
        last_name: 'Candidate',
        updated_at: VERSION
      };
    }

    it('getEntityUserData throws when the read answers with another project row', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: candidateRow('11111111-1111-1111-1111-111111111111'), error: null }
      });

      await expect(
        writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false, locale: 'en' })
      ).rejects.toThrow(/^getEntityUserData: /);
    });

    it('does not name either project in the mismatch message', async () => {
      setupContestantSession();
      const otherProject = '11111111-1111-1111-1111-111111111111';
      mockEntityRpcs(mockSupabase, { row: { data: candidateRow(otherProject), error: null } });

      // A uuid in a thrown message travels into logs and error reporters. The message names the CONDITION so an operator knows what to fix; the two values are exactly the pair a mis-provisioned deployment should not be broadcasting.
      const error = await writer
        .getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false, locale: 'en' })
        .catch((e: Error) => e);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(otherProject);
      expect((error as Error).message).not.toContain(PROJECT_ID);
    });

    it('getEntityUserData accepts a row belonging to the configured project', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, { row: { data: candidateRow(PROJECT_ID), error: null } });

      const result = await writer.getEntityUserData({
        type: 'candidate',
        id: 'cand-1',
        loadNominations: false,
        locale: 'en'
      });

      expect(result?.entity.id).toBe('cand-1');
    });

    it('the list and the one-entity read each name the configured project in their RPC call', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, { row: { data: candidateRow(PROJECT_ID), error: null } });

      await writer.getUserEntities();
      await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: false, locale: 'en' });

      const calls = mockSupabase.rpc.mock.calls as Array<[string, { p_project_id?: string }]>;
      expect(calls.map(([name]) => name)).toEqual(['get_user_entities', 'get_entity_user_data']);
      for (const [, args] of calls) expect(args.p_project_id).toBe(PROJECT_ID);
    });

    it('the nominations read names the configured project in its RPC call and reaches no table', async () => {
      setupContestantSession();
      mockEntityRpcs(mockSupabase, {
        row: { data: candidateRow(PROJECT_ID), error: null },
        nominations: { data: [], error: null }
      });

      await writer.getEntityUserData({ type: 'candidate', id: 'cand-1', loadNominations: true, locale: 'en' });

      const calls = mockSupabase.rpc.mock.calls as Array<[string, { p_project_id?: string }]>;
      expect(calls.map(([name]) => name)).toEqual(['get_entity_user_data', 'get_entity_nominations']);
      for (const [, args] of calls) expect(args.p_project_id).toBe(PROJECT_ID);
      // Both reads are function calls that carry the project, so the entity read with its nominations reaches no table.
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('setAnswers builds the Storage path from the configured project and reaches no table', async () => {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      mockSupabase.rpc.mockResolvedValue({ data: {}, error: null });

      await writer.updateAnswers({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        answers: { 'q-image': { value: new File(['x'], 'p.png', { type: 'image/png' }) } }
      });

      expect(uploadMock.mock.calls[0][0]).toMatch(new RegExp(`^${PROJECT_ID}/candidates/entity-1/`));
      // No `candidates` lookup is issued to answer the same question.
      expect(tablesReached(mockSupabase)).toEqual([]);
    });

    it('updateEntityProperties builds the image path from the configured project and reaches no table', async () => {
      const uploadMock = vi.fn().mockResolvedValue({ data: { path: 'uploaded' }, error: null });
      mockSupabase.storage.from.mockReturnValue({ upload: uploadMock });
      mockPropertiesRpc(mockSupabase, { image: null }, null);

      await writer.updateEntityProperties({
        expectedVersion: VERSION,
        target: { type: 'candidate', id: 'entity-1' },
        properties: { image: { file: new File(['x'], 'p.png', { type: 'image/png' }) } }
      });

      expect(uploadMock.mock.calls[0][0]).toMatch(new RegExp(`^${PROJECT_ID}/candidates/entity-1/`));
      // The path prefix comes from configuration, not from a `candidates` lookup.
      expect(tablesReached(mockSupabase)).toEqual([]);
    });
  });

  describe('name-change requests and notices', () => {
    const ENTITY = '11111111-1111-4111-8111-111111111111';
    const REQUEST = '55555555-5555-4555-8555-555555555555';
    const NOTICES = {
      pending: { id: REQUEST, updated_at: NEW_VERSION, requested: { first_name: 'Anna', last_name: 'Berg' } },
      notices: [
        {
          id: 'r0',
          kind: 'parent',
          status: 'rejected',
          nomination_id: 'n1',
          details: { requested: 'Green' },
          reason: null,
          decided_at: NEW_VERSION
        }
      ]
    };

    describe('requestNameChange', () => {
      it('records the request with the project and answers its id and exact version', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { id: REQUEST, updated_at: NEW_VERSION }, error: null });
        await expect(
          writer.requestNameChange({
            type: 'organization',
            id: ENTITY,
            names: { name: { en: 'Green Party' }, short_name: { en: 'GP' } }
          })
        ).resolves.toEqual({ type: 'success', id: REQUEST, version: NEW_VERSION });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('request_entity_name_change', {
          p_project_id: PROJECT_ID,
          p_entity_type: 'organization',
          p_entity_id: ENTITY,
          p_names: { name: { en: 'Green Party' }, short_name: { en: 'GP' } }
        });
      });

      it.each([
        ['OV002', { type: 'locked' }],
        ['OV009', { type: 'notConfirmed' }],
        ['42501', { type: 'forbidden' }],
        ['22023', { type: 'failure' }]
      ])('maps SQLSTATE %s', async (code, expected) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'refused' } });
        await expect(
          writer.requestNameChange({ type: 'candidate', id: ENTITY, names: { first_name: 'A', last_name: 'B' } })
        ).resolves.toEqual(expected);
      });

      it('answers failure for a malformed reply, and logs no name', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { id: REQUEST }, error: null });
        const { result, records } = await withCapturedLogs(() =>
          writer.requestNameChange({
            type: 'candidate',
            id: ENTITY,
            names: { first_name: 'Sentinel', last_name: 'Name' }
          })
        );
        expect(result).toEqual({ type: 'failure' });
        expect(records.length).toBeGreaterThan(0);
        expect(JSON.stringify(records)).not.toContain('Sentinel');
      });
    });

    describe('getNotices', () => {
      it("reads the editor's notices with the project", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: NOTICES, error: null });
        await expect(writer.getNotices({ type: 'candidate', id: ENTITY })).resolves.toEqual(NOTICES);
        expect(mockSupabase.rpc).toHaveBeenCalledWith('get_entity_notices', {
          p_project_id: PROJECT_ID,
          p_entity_type: 'candidate',
          p_entity_id: ENTITY
        });
      });

      it('answers the empty notices for a caller who may read none, and throws for an error, a null and a malformed answer without a value', async () => {
        const EMPTY = { pending: null, notices: [] };
        mockSupabase.rpc.mockResolvedValueOnce({ data: EMPTY, error: null });
        await expect(writer.getNotices({ type: 'candidate', id: ENTITY })).resolves.toEqual(EMPTY);
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.getNotices({ type: 'candidate', id: ENTITY })).rejects.toThrow('get_entity_notices');
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } });
        await expect(writer.getNotices({ type: 'candidate', id: ENTITY })).rejects.toThrow('getNotices');
        mockSupabase.rpc.mockResolvedValueOnce({
          data: { pending: { ...NOTICES.pending, requested: { first_name: 'Sentinel' } }, notices: [] },
          error: null
        });
        const rejection = writer.getNotices({ type: 'candidate', id: ENTITY });
        await expect(rejection).rejects.toThrow('get_entity_notices');
        await expect(rejection).rejects.not.toThrow('Sentinel');
      });
    });

    describe('dismissNotice', () => {
      it('dismisses the notice in the project and answers ok, or failure for an error', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.dismissNotice(REQUEST)).resolves.toEqual({ type: 'success' });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('dismiss_contestant_notice', {
          p_project_id: PROJECT_ID,
          p_request_id: REQUEST
        });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.dismissNotice(REQUEST)).resolves.toEqual({ type: 'failure' });
      });
    });
  });
});
