import { describe, expect, it, vi } from 'vitest';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { locales } from '#lib/i18n/index.ts';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseDataProvider } from './dataProvider/supabaseDataProvider';
import { SupabaseDataWriter } from './dataWriter/supabaseDataWriter';
import { supabaseAdapterMixin } from './supabaseAdapter';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseAdapterConfig } from './supabaseAdapter.type';

/** The value the `$app/env/public` test stub carries; an adapter never reads it. */
const ENVIRONMENT_PROJECT_UUID = '00000000-0000-0000-0000-000000000001';

/** A project other than the environment's, so a case can tell which of the two an adapter scoped to. */
const OTHER_PROJECT_UUID = '00000000-0000-0000-0000-000000000002';

const DEFAULT_PROJECT_UUID = TEST_PROJECT_ID;

const fakeFetch = (() => Promise.resolve(new Response())) as Fetch;

/** A concrete adapter over the mixin. The mixin is abstract, and every real adapter is reached through a subclass, so the subject under test is the same shape production uses. */
class TestAdapter extends supabaseAdapterMixin(UniversalAdapter) {
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }
}

/** Records every filter and payload the adapter hands to the query builder, so a test can assert on the scope the adapter applied rather than on a network round trip. */
function createRecordingClient(): {
  client: SupabaseClient<Database>;
  calls: Array<{ table: string; method: string; filters: Array<[string, unknown]>; payload?: unknown }>;
} {
  const calls: Array<{ table: string; method: string; filters: Array<[string, unknown]>; payload?: unknown }> = [];

  function chainFor(entry: { table: string; method: string; filters: Array<[string, unknown]>; payload?: unknown }) {
    const chain = {
      eq: vi.fn((column: string, value: unknown) => {
        entry.filters.push([column, value]);
        return chain;
      }),
      select: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: (onFulfilled: (value: { data: null; error: null }) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(onFulfilled)
    };
    return chain;
  }

  const client = {
    from: vi.fn((table: string) => ({
      select: vi.fn((columns?: string) => {
        const entry = { table, method: 'select', filters: [] as Array<[string, unknown]>, payload: columns };
        calls.push(entry);
        return chainFor(entry);
      }),
      insert: vi.fn((payload: unknown) => {
        const entry = { table, method: 'insert', filters: [] as Array<[string, unknown]>, payload };
        calls.push(entry);
        return chainFor(entry);
      }),
      update: vi.fn((payload: unknown) => {
        const entry = { table, method: 'update', filters: [] as Array<[string, unknown]>, payload };
        calls.push(entry);
        return chainFor(entry);
      }),
      delete: vi.fn(() => {
        const entry = { table, method: 'delete', filters: [] as Array<[string, unknown]>, payload: undefined };
        calls.push(entry);
        return chainFor(entry);
      })
    }))
  } as unknown as SupabaseClient<Database>;

  return { client, calls };
}

function build(overrides: Partial<SupabaseAdapterConfig> = {}): {
  adapter: TestAdapter;
  calls: ReturnType<typeof createRecordingClient>['calls'];
} {
  const { client, calls } = createRecordingClient();
  const adapter = new TestAdapter({ fetch: fakeFetch, client, projectId: DEFAULT_PROJECT_UUID, ...overrides });
  return { adapter, calls };
}

describe('supabaseAdapterMixin project scoping', () => {
  /**
   * Build a data provider for a project and return the message its construction throws.
   * @param projectId - The project to build for.
   * @returns The thrown message, or `''` when nothing was thrown.
   */
  function constructionMessage(projectId: string): string {
    try {
      new SupabaseDataProvider({ fetch: fakeFetch, client: createRecordingClient().client, projectId });
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
    return '';
  }

  it('scopes to the project it is given', () => {
    const { adapter } = build({ projectId: DEFAULT_PROJECT_UUID });
    expect(adapter.projectId).toBe(DEFAULT_PROJECT_UUID);
    expect(adapter.hasProject).toBe(true);
  });

  it('throws for an empty or blank project, naming no environment variable', () => {
    for (const projectId of ['', '  ']) {
      const message = constructionMessage(projectId);
      expect(message).toContain('This adapter was constructed with no project');
      expect(message).not.toContain('PUBLIC_PROJECT_ID');
    }
  });

  it('throws on a value that is not a canonical 8-4-4-4-12 hexadecimal uuid, naming no environment variable', () => {
    const message = constructionMessage('not-a-uuid');
    expect(message).toContain('canonical 8-4-4-4-12');
    expect(message).not.toContain('PUBLIC_PROJECT_ID');
  });

  it('trims and lower-cases a whitespace-padded, upper-case value', () => {
    const provider = new SupabaseDataProvider({
      fetch: fakeFetch,
      client: createRecordingClient().client,
      projectId: ' 00000000-0000-0000-0000-00000000000A '
    });
    expect(provider.projectId).toBe('00000000-0000-0000-0000-00000000000a');
  });

  it('does not consult the environment: an adapter built for another project scopes to that project', async () => {
    const environment = await import('$app/env/public');
    expect((environment as Record<string, unknown>).PUBLIC_PROJECT_ID).toBe(ENVIRONMENT_PROJECT_UUID);
    const { adapter, calls } = build({ projectId: OTHER_PROJECT_UUID });
    expect(adapter.projectId).toBe(OTHER_PROJECT_UUID);
    adapter.scopedFrom('feedback').select('*');
    expect(calls[0].filters).toContainEqual(['project_id', OTHER_PROJECT_UUID]);
  });

  it('rejects a malformed project with the same shape check', () => {
    expect(() => build({ projectId: 'zzzzzzzz-0000-0000-0000-000000000001' })).toThrow(/8-4-4-4-12/);
  });

  it('filters a scopedFrom read by the resolved project id', () => {
    const { adapter, calls } = build();
    adapter.scopedFrom('feedback').select('*');
    expect(calls).toHaveLength(1);
    expect(calls[0].table).toBe('feedback');
    expect(calls[0].method).toBe('select');
    expect(calls[0].filters).toContainEqual(['project_id', DEFAULT_PROJECT_UUID]);
  });

  it('filters a scopedFrom delete by the resolved project id', () => {
    const { adapter, calls } = build();
    adapter.scopedFrom('feedback').delete();
    expect(calls[0].filters).toContainEqual(['project_id', DEFAULT_PROJECT_UUID]);
  });

  it('stamps the resolved project id onto a scopedFrom insert', () => {
    const { adapter, calls } = build();
    adapter.scopedFrom('feedback').insert({ date: '2026-09-04', rating: 5 });
    expect(calls[0].method).toBe('insert');
    expect(calls[0].payload).toMatchObject({ project_id: DEFAULT_PROJECT_UUID, rating: 5 });
  });
});

describe("a projectless page's session-only writer (projectId null)", () => {
  /** A client whose every member is a spy, so a case can tell which of them a method reached. */
  function createSpyClient() {
    const unsubscribe = vi.fn();
    const client = {
      from: vi.fn(),
      rpc: vi.fn(),
      functions: { invoke: vi.fn() },
      auth: {
        signOut: vi.fn(async () => ({ error: null })),
        updateUser: vi.fn(async () => ({ data: { user: null }, error: null })),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe } } }))
      }
    };
    return { client, typed: client as unknown as SupabaseClient<Database> };
  }

  /**
   * Build the session-only writer over a spy client.
   * @returns The writer and the spies.
   */
  function buildProjectless() {
    const { client, typed } = createSpyClient();
    const fetchSpy = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const writer = new SupabaseDataWriter({ fetch: fakeFetch, client: typed, projectId: null });
    return { writer, client, fetchSpy };
  }

  /** Assert the spy client made no request of any kind. */
  function expectNoRequest(client: ReturnType<typeof createSpyClient>['client']): void {
    expect(client.from).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
    expect(client.functions.invoke).not.toHaveBeenCalled();
  }

  it('constructs without throwing and without a client request', () => {
    const { client } = buildProjectless();
    expectNoRequest(client);
    expect(client.auth.signOut).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('throws `No project for this page` when its project is read', () => {
    const { writer } = buildProjectless();
    expect(() => writer.projectId).toThrow('No project for this page');
    vi.unstubAllGlobals();
  });

  it('says it has no project, without throwing', () => {
    const { writer } = buildProjectless();
    expect(writer.hasProject).toBe(false);
    vi.unstubAllGlobals();
  });

  it('rejects a project-scoped call before any network call', () => {
    const { writer, client } = buildProjectless();
    expect(() => writer.scopedFrom('feedback')).toThrow('No project for this page');
    expectNoRequest(client);
    vi.unstubAllGlobals();
  });

  it('subscribes to sign-out, logs out and sets a password without reading the project', async () => {
    const { writer, client } = buildProjectless();
    const handler = vi.fn();
    const unsubscribe = writer.onSignOut(handler);
    expect(client.auth.onAuthStateChange).toHaveBeenCalledTimes(1);
    unsubscribe();
    await expect(writer.logout()).resolves.toEqual({ type: 'success' });
    expect(client.auth.signOut).toHaveBeenCalledTimes(1);
    await expect(writer.setPassword({ password: 'a-new-password' })).resolves.toEqual({ type: 'success' });
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: 'a-new-password' });
    expectNoRequest(client);
    vi.unstubAllGlobals();
  });
});

describe("the adapter's offered locales", () => {
  it("are the scope's list when the adapter is built inside it", () => {
    runInI18nScope({ overrides: {}, defaultLocale: 'en', locales: ['en', 'fi'] }, () => {
      expect(build().adapter.locales).toEqual(['en', 'fi']);
    });
  });

  it('are the pool when the scope names none', () => {
    runInI18nScope({ overrides: {} }, () => {
      expect(build().adapter.locales).toEqual(locales);
    });
  });

  it("are carried by the options of every localized read, with the adapter's locale unless another is asked for", () => {
    runInI18nScope({ overrides: {}, defaultLocale: 'en', locales: ['en', 'fi'] }, () => {
      const { adapter } = build({ locale: 'fi' });
      expect(adapter.localeOptions()).toEqual({ locale: 'fi', defaultLocale: 'en', locales: ['en', 'fi'] });
      expect(adapter.localeOptions('en')).toEqual({ locale: 'en', defaultLocale: 'en', locales: ['en', 'fi'] });
    });
  });
});
