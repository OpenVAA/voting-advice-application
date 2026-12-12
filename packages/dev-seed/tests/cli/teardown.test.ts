/**
 * teardown.ts + supabaseAdminClient storage-cleanup tests.
 *
 * Covers:
 *   - `SupabaseAdminClient.listCandidatePortraitPaths()` — 2-level enumeration of `${projectId}/candidates/` directory in `public-assets` bucket.
 *   - `SupabaseAdminClient.removePortraitStorageObjects(paths)` — bulk remove via the Storage API.
 *   - `runTeardown(prefix, client)` pure orchestrator:
 *       1. bulkDelete of exactly the 10 allowed tables (the guardrail).
 *       2. Explicit Storage Path 2 cleanup AFTER bulkDelete.
 *       3. `--prefix` override.
 *       4. Prefix length guard — mass-delete prevention.
 *       5. Error rephrasing for `fetch failed` (parity).
 *   - `TEARDOWN_USAGE` constant.
 *
 * pattern: all Supabase side-effects go through a mocked client — tests are fully offline. The integration test exercises the live path.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mock surface for SupabaseAdminClient tests (list/remove)
// ---------------------------------------------------------------------------

interface StorageMockState {
  // Per-path list results: paths requested → { data, error }
  listResults: Map<string, { data: unknown; error: unknown }>;
  removeResult: { data: unknown; error: unknown };
  // Recorded calls
  storageFromCalls: Array<string>;
  listCalls: Array<[string, Record<string, unknown>]>;
  removeCalls: Array<Array<string>>;
}

const storageState: StorageMockState = {
  listResults: new Map(),
  removeResult: { data: [], error: null },
  storageFromCalls: [],
  listCalls: [],
  removeCalls: []
};

vi.mock('@supabase/supabase-js', () => {
  // `any` reason: the object faked here is supabase-js's PostgrestFilterBuilder, a deep generic over the Database schema with no nameable exported form, and the fake is a thenable whose chain methods return `this`. Naming its type would restate the whole builder to satisfy a mock these tests never read a typed value out of.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeBuilder(): any {
    return {
      // The portrait-surface tests rely on the builder terminals, but the list/remove tests only touch the storage facade below. Provide a harmless always-resolving builder for completeness.
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      like: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null })
    };
  }

  return {
    createClient: vi.fn(() => ({
      from: vi.fn(() => makeBuilder()),
      storage: {
        from: vi.fn((bucket: string) => {
          storageState.storageFromCalls.push(bucket);
          return {
            list: vi.fn(async (path: string, opts: Record<string, unknown>) => {
              storageState.listCalls.push([path, opts]);
              return storageState.listResults.get(path) ?? { data: [], error: null };
            }),
            remove: vi.fn(async (paths: Array<string>) => {
              storageState.removeCalls.push(paths);
              return storageState.removeResult;
            })
          };
        })
      }
    }))
  };
});

// Import AFTER vi.mock so `createClient` is the mocked version.
// eslint-disable-next-line import-x/first
import { SupabaseAdminClient } from '../../src/supabaseAdminClient';

function resetStorageMockState(): void {
  storageState.listResults = new Map();
  storageState.removeResult = { data: [], error: null };
  storageState.storageFromCalls = [];
  storageState.listCalls = [];
  storageState.removeCalls = [];
}

// ---------------------------------------------------------------------------
// SupabaseAdminClient.listCandidatePortraitPaths + removePortraitStorageObjects
// ---------------------------------------------------------------------------

describe('SupabaseAdminClient storage cleanup surface', () => {
  beforeEach(() => {
    resetStorageMockState();
    vi.clearAllMocks();
  });

  describe('listCandidatePortraitPaths', () => {
    it('returns flat array of `${projectId}/candidates/${uuid}/${filename}` for every file under the candidates dir', async () => {
      storageState.listResults.set('proj-xyz/candidates', {
        data: [{ name: 'cand-1' }, { name: 'cand-2' }],
        error: null
      });
      storageState.listResults.set('proj-xyz/candidates/cand-1', {
        data: [{ name: '3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg' }],
        error: null
      });
      storageState.listResults.set('proj-xyz/candidates/cand-2', {
        data: [{ name: '9e8d7c6b-5a49-4382-a716-0f1e2d3c4b5a.jpg' }],
        error: null
      });

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const paths = await client.listCandidatePortraitPaths();

      expect(paths).toEqual([
        'proj-xyz/candidates/cand-1/3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg',
        'proj-xyz/candidates/cand-2/9e8d7c6b-5a49-4382-a716-0f1e2d3c4b5a.jpg'
      ]);
      expect(storageState.storageFromCalls).toContain('public-assets');
    });

    it('returns empty array when candidates dir is empty or missing (initial state)', async () => {
      storageState.listResults.set('proj-xyz/candidates', { data: [], error: null });

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const paths = await client.listCandidatePortraitPaths();
      expect(paths).toEqual([]);
    });

    it('returns empty array when the bucket/path is not found (treats as empty)', async () => {
      storageState.listResults.set('proj-xyz/candidates', {
        data: null,
        error: { message: 'The resource was not found' }
      });

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const paths = await client.listCandidatePortraitPaths();
      expect(paths).toEqual([]);
    });

    it('throws with prefixed message on non-not-found list error', async () => {
      storageState.listResults.set('proj-xyz/candidates', {
        data: null,
        error: { message: 'connection refused' }
      });

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      await expect(client.listCandidatePortraitPaths()).rejects.toThrow(
        /listCandidatePortraitPaths: list dirs failed: connection refused/
      );
    });

    it('skips the `.emptyFolderPlaceholder` entry Supabase Storage creates', async () => {
      storageState.listResults.set('proj-xyz/candidates', {
        data: [{ name: '.emptyFolderPlaceholder' }, { name: 'cand-1' }],
        error: null
      });
      storageState.listResults.set('proj-xyz/candidates/cand-1', {
        data: [{ name: '.emptyFolderPlaceholder' }, { name: '3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg' }],
        error: null
      });

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const paths = await client.listCandidatePortraitPaths();
      expect(paths).toEqual(['proj-xyz/candidates/cand-1/3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg']);
    });
  });

  describe('removePortraitStorageObjects', () => {
    it('calls `.storage.from("public-assets").remove(paths)` and returns the count removed', async () => {
      storageState.removeResult = {
        data: [{ name: 'a' }, { name: 'b' }, { name: 'c' }],
        error: null
      };

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const count = await client.removePortraitStorageObjects(['a', 'b', 'c']);

      expect(count).toBe(3);
      expect(storageState.removeCalls).toEqual([['a', 'b', 'c']]);
      expect(storageState.storageFromCalls).toContain('public-assets');
    });

    it('returns 0 without hitting the API when paths is empty', async () => {
      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      const count = await client.removePortraitStorageObjects([]);
      expect(count).toBe(0);
      expect(storageState.removeCalls).toHaveLength(0);
    });

    it('throws with prefixed message on remove error', async () => {
      storageState.removeResult = { data: null, error: { message: 'forbidden' } };

      const client = new SupabaseAdminClient('http://localhost', 'key', 'proj-xyz');
      await expect(client.removePortraitStorageObjects(['x'])).rejects.toThrow(
        /removePortraitStorageObjects failed: forbidden/
      );
    });
  });
});

// ---------------------------------------------------------------------------
// runTeardown orchestrator
// ---------------------------------------------------------------------------

// eslint-disable-next-line import-x/first
import { BULK_CALL_MAX_ROWS } from '../../src/bulkCalls';
// eslint-disable-next-line import-x/first
import {
  ALLOWED_TEARDOWN_TABLES,
  createTeardownClient,
  resolveTeardownTarget,
  runTeardown
} from '../../src/cli/teardown';
// eslint-disable-next-line import-x/first
import { TEARDOWN_USAGE } from '../../src/cli/teardown-help';

interface FakeClient {
  bulkDelete: ReturnType<typeof vi.fn>;
  listCandidateIdsByPrefix: ReturnType<typeof vi.fn>;
  listTeardownRows: ReturnType<typeof vi.fn>;
  listCandidatePortraitPaths: ReturnType<typeof vi.fn>;
  removePortraitStorageObjects: ReturnType<typeof vi.fn>;
  setProjectOpenForVoters: ReturnType<typeof vi.fn>;
}

function makeFakeClient(overrides: Partial<FakeClient> = {}): FakeClient {
  return {
    bulkDelete: vi.fn().mockResolvedValue({
      nominations: { deleted: 0 },
      questions: { deleted: 0 },
      question_categories: { deleted: 0 },
      candidates: { deleted: 0 },
      factions: { deleted: 0 },
      alliances: { deleted: 0 },
      organizations: { deleted: 0 },
      constituencies: { deleted: 0 },
      constituency_groups: { deleted: 0 },
      elections: { deleted: 0 }
    }),
    listCandidateIdsByPrefix: vi.fn().mockResolvedValue([]),
    listTeardownRows: vi.fn().mockResolvedValue([]),
    listCandidatePortraitPaths: vi.fn().mockResolvedValue([]),
    removePortraitStorageObjects: vi.fn().mockResolvedValue(0),
    setProjectOpenForVoters: vi.fn().mockResolvedValue(undefined),
    ...overrides
  };
}

describe('runTeardown (CLI-03)', () => {
  it('calls bulkDelete exactly once with the 10 allowed tables (no accounts/projects/feedback/app_settings)', async () => {
    const client = makeFakeClient();
    await runTeardown('seed_', client as unknown as SupabaseAdminClient);

    expect(client.bulkDelete).toHaveBeenCalledTimes(1);
    const collections = client.bulkDelete.mock.calls[0][0];
    expect(Object.keys(collections).sort()).toEqual([
      'alliances',
      'candidates',
      'constituencies',
      'constituency_groups',
      'elections',
      'factions',
      'nominations',
      'organizations',
      'question_categories',
      'questions'
    ]);
    // Guardrail: none of the forbidden names are present.
    expect(Object.keys(collections)).not.toContain('accounts');
    expect(Object.keys(collections)).not.toContain('projects');
    expect(Object.keys(collections)).not.toContain('feedback');
    // app_settings is also NOT in the teardown call (writer merges, doesn't insert).
    expect(Object.keys(collections)).not.toContain('app_settings');
  });

  it('passes the given prefix into every table entry (default seed_)', async () => {
    const client = makeFakeClient();
    await runTeardown('seed_', client as unknown as SupabaseAdminClient);

    const collections = client.bulkDelete.mock.calls[0][0];
    for (const spec of Object.values(collections) as Array<{ prefix: string }>) {
      expect(spec.prefix).toBe('seed_');
    }
  });

  it('honors a custom prefix override (e.g. test_)', async () => {
    const client = makeFakeClient();
    await runTeardown('test_', client as unknown as SupabaseAdminClient);

    const collections = client.bulkDelete.mock.calls[0][0];
    for (const spec of Object.values(collections) as Array<{ prefix: string }>) {
      expect(spec.prefix).toBe('test_');
    }
  });

  it('collects candidate UUIDs BEFORE bulkDelete, lists+removes portraits AFTER', async () => {
    const order: Array<string> = [];
    const client = makeFakeClient({
      listCandidateIdsByPrefix: vi.fn().mockImplementation(async () => {
        order.push('listCandidateIdsByPrefix');
        return [];
      }),
      bulkDelete: vi.fn().mockImplementation(async () => {
        order.push('bulkDelete');
        return {};
      }),
      listCandidatePortraitPaths: vi.fn().mockImplementation(async () => {
        order.push('listCandidatePortraitPaths');
        return [];
      }),
      removePortraitStorageObjects: vi.fn().mockImplementation(async () => {
        order.push('removePortraitStorageObjects');
        return 0;
      })
    });

    await runTeardown('seed_', client as unknown as SupabaseAdminClient);
    expect(order).toEqual([
      'listCandidateIdsByPrefix',
      'bulkDelete',
      'listCandidatePortraitPaths',
      'removePortraitStorageObjects'
    ]);
  });

  it('scopes listCandidatePortraitPaths to the UUIDs returned by listCandidateIdsByPrefix (prefix isolation)', async () => {
    const client = makeFakeClient({
      listCandidateIdsByPrefix: vi.fn().mockResolvedValue(['uuid-1', 'uuid-2'])
    });

    await runTeardown('uat_', client as unknown as SupabaseAdminClient);

    expect(client.listCandidateIdsByPrefix).toHaveBeenCalledWith('uat_');
    expect(client.listCandidatePortraitPaths).toHaveBeenCalledWith(['uuid-1', 'uuid-2']);
  });

  it('passes the listed paths through to removePortraitStorageObjects', async () => {
    const client = makeFakeClient({
      listCandidatePortraitPaths: vi
        .fn()
        .mockResolvedValue([
          'proj/candidates/c1/3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg',
          'proj/candidates/c2/9e8d7c6b-5a49-4382-a716-0f1e2d3c4b5a.jpg'
        ]),
      removePortraitStorageObjects: vi.fn().mockResolvedValue(2)
    });

    await runTeardown('seed_', client as unknown as SupabaseAdminClient);
    expect(client.removePortraitStorageObjects).toHaveBeenCalledWith([
      'proj/candidates/c1/3f2b8c1e-5a4d-4e7f-9b6a-1c2d3e4f5a6b.jpg',
      'proj/candidates/c2/9e8d7c6b-5a49-4382-a716-0f1e2d3c4b5a.jpg'
    ]);
  });

  it('returns { rowsDeleted, storageRemoved } summing bulkDelete deleted counts + removed count', async () => {
    const client = makeFakeClient({
      bulkDelete: vi.fn().mockResolvedValue({
        candidates: { deleted: 100 },
        nominations: { deleted: 150 },
        questions: { deleted: 24 }
      }),
      listCandidatePortraitPaths: vi.fn().mockResolvedValue(['a', 'b']),
      removePortraitStorageObjects: vi.fn().mockResolvedValue(2)
    });

    const result = await runTeardown('seed_', client as unknown as SupabaseAdminClient);
    expect(result).toEqual({ rowsDeleted: 274, storageRemoved: 2 });
  });

  it('handles a bulkDelete result shape that omits `deleted` fields (returns 0 for missing entries)', async () => {
    const client = makeFakeClient({
      bulkDelete: vi.fn().mockResolvedValue({ candidates: { something: 'else' } })
    });

    const result = await runTeardown('seed_', client as unknown as SupabaseAdminClient);
    expect(result.rowsDeleted).toBe(0);
  });

  it('throws T-58-07-02 mass-delete guard when prefix is empty string', async () => {
    const client = makeFakeClient();
    await expect(runTeardown('', client as unknown as SupabaseAdminClient)).rejects.toThrow(
      /prefix must be at least 2 characters/
    );
    expect(client.bulkDelete).not.toHaveBeenCalled();
  });

  it('throws T-58-07-02 mass-delete guard when prefix is a single char', async () => {
    const client = makeFakeClient();
    await expect(runTeardown('s', client as unknown as SupabaseAdminClient)).rejects.toThrow(
      /prefix must be at least 2 characters/
    );
    expect(client.bulkDelete).not.toHaveBeenCalled();
  });

  it('re-throws bulkDelete errors verbatim (CLI wrapper rephrases at process boundary)', async () => {
    const client = makeFakeClient({
      bulkDelete: vi.fn().mockRejectedValue(new Error('bulkDelete failed: Unknown collection for deletion: feedback'))
    });

    await expect(runTeardown('seed_', client as unknown as SupabaseAdminClient)).rejects.toThrow(
      /Unknown collection for deletion: feedback/
    );
  });

  describe('splitting an election-scale teardown', () => {
    /** A fake whose `listTeardownRows` serves the given rows per table and whose `bulkDelete` reports each call's ids as deleted. */
    function clientWithRows(rowsByTable: Record<string, Array<{ id: string; parent_nomination_id?: string | null }>>) {
      return makeFakeClient({
        listTeardownRows: vi.fn(async (table: string) => rowsByTable[table] ?? []),
        bulkDelete: vi.fn(async (collections: Record<string, { ids?: Array<string> }>) =>
          Object.fromEntries(
            Object.entries(collections).map(([table, spec]) => [table, { deleted: spec.ids?.length ?? 0 }])
          )
        )
      });
    }

    function rows(prefix: string, count: number): Array<{ id: string }> {
      return Array.from({ length: count }, (_, i) => ({ id: `${prefix}-${i}` }));
    }

    it('reads every allowed table and keeps a dataset of BULK_CALL_MAX_ROWS rows in the one prefix call', async () => {
      const client = clientWithRows({ candidates: rows('cand', BULK_CALL_MAX_ROWS - 2), questions: rows('q', 2) });

      await runTeardown('load_', client as unknown as SupabaseAdminClient);

      expect(client.listTeardownRows.mock.calls.map(([table]) => table).sort()).toEqual(
        [...ALLOWED_TEARDOWN_TABLES].sort()
      );
      expect(client.listTeardownRows.mock.calls.every(([, prefix]) => prefix === 'load_')).toBe(true);
      expect(client.bulkDelete).toHaveBeenCalledTimes(1);
      expect(client.bulkDelete.mock.calls[0][0]).toEqual(
        Object.fromEntries(ALLOWED_TEARDOWN_TABLES.map((table) => [table, { prefix: 'load_' }]))
      );
    });

    it('deletes a larger dataset by ids in calls of at most BULK_CALL_MAX_ROWS, candidates before questions, and sums the counts', async () => {
      const nominations = rows('nom', 2500);
      const candidates = rows('cand', 2500);
      const questions = rows('q', 22);
      const client = clientWithRows({ nominations, candidates, questions });

      const result = await runTeardown('load_', client as unknown as SupabaseAdminClient);

      const calls = client.bulkDelete.mock.calls.map(
        ([collections]) => collections as Record<string, { ids: Array<string> }>
      );
      expect(calls.map((call) => Object.keys(call))).toEqual([
        ['nominations'],
        ['nominations'],
        ['nominations'],
        ['candidates'],
        ['candidates'],
        ['candidates'],
        ['questions']
      ]);
      for (const call of calls) expect(Object.values(call)[0].ids.length).toBeLessThanOrEqual(BULK_CALL_MAX_ROWS);
      expect(calls.flatMap((call) => call.candidates?.ids ?? [])).toEqual(candidates.map((row) => row.id));
      expect(result.rowsDeleted).toBe(2500 + 2500 + 22);
    });
  });

  describe('reopening the project (162.1 D-19)', () => {
    it('reopens the project exactly once, after the portrait cleanup, when the caller passes reopenProject: true', async () => {
      const order: Array<string> = [];
      const client = makeFakeClient({
        removePortraitStorageObjects: vi.fn().mockImplementation(async () => {
          order.push('removePortraitStorageObjects');
          return 0;
        }),
        setProjectOpenForVoters: vi.fn().mockImplementation(async () => {
          order.push('setProjectOpenForVoters');
        })
      });

      await runTeardown('e2e-perm-closed-project-', client as unknown as SupabaseAdminClient, {
        reopenProject: true
      });

      expect(client.setProjectOpenForVoters).toHaveBeenCalledTimes(1);
      expect(client.setProjectOpenForVoters).toHaveBeenCalledWith(true);
      expect(order).toEqual(['removePortraitStorageObjects', 'setProjectOpenForVoters']);
    });

    it('never touches project openness when the caller does not ask, as the E2E teardowns do', async () => {
      const client = makeFakeClient();

      await runTeardown('e2e-perm-closed-project-', client as unknown as SupabaseAdminClient);
      await runTeardown('e2e-perm-closed-project-', client as unknown as SupabaseAdminClient, {});

      expect(client.setProjectOpenForVoters).not.toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------
// TEARDOWN_USAGE
// ---------------------------------------------------------------------------

describe('TEARDOWN_USAGE (CLI-04)', () => {
  it('starts with Usage: line', () => {
    expect(TEARDOWN_USAGE).toMatch(/^Usage: yarn workspace @openvaa\/dev-seed seed:teardown/);
  });

  it('documents --prefix flag', () => {
    expect(TEARDOWN_USAGE).toContain('--prefix');
  });

  /**
   * `seed` spells this concept `--external-id-prefix`. Carrying that spelling over to teardown used to be ERR_PARSE_ARGS_UNKNOWN_OPTION under `strict: true` — an error naming no alternative, which reads as "teardown cannot target this prefix" rather than "teardown spells the flag differently". The alias is now accepted; this keeps it documented, because an undocumented alias is how the next reader concludes the trap is still there.
   */
  it('documents the --external-id-prefix alias and that it is an alias', () => {
    expect(TEARDOWN_USAGE).toContain('--external-id-prefix');
    expect(TEARDOWN_USAGE).toMatch(/Alias for --prefix/);
  });

  it('documents --help / -h flag', () => {
    expect(TEARDOWN_USAGE).toMatch(/-h, --help/);
  });

  it('documents SUPABASE_URL + SUPABASE_SECRET_KEY env vars', () => {
    expect(TEARDOWN_USAGE).toContain('SUPABASE_URL');
    expect(TEARDOWN_USAGE).toContain('SUPABASE_SECRET_KEY');
  });

  it('mentions the default seed_ prefix', () => {
    expect(TEARDOWN_USAGE).toMatch(/seed_/);
  });

  it('states that the CLI reopens the targeted project to voters', () => {
    expect(TEARDOWN_USAGE).toMatch(/reopens the targeted project/);
    expect(TEARDOWN_USAGE).toContain('open_for_voters = true');
  });

  it('mentions that teardown is permissive on the prefix', () => {
    expect(TEARDOWN_USAGE).toMatch(/[Pp]ermissive/);
  });
});

// ---------------------------------------------------------------------------
// Project-scoped teardown (--project-id)
// ---------------------------------------------------------------------------

describe('the teardown target', () => {
  const LOAD_PROJECT = '7d1f6a2e-5b3c-4e8a-9f10-2b4c6d8e0a1b';

  it('targets the default project and reopens it when no --project-id is given', () => {
    expect(resolveTeardownTarget({ supabaseUrl: 'http://127.0.0.1:54321' })).toEqual({
      projectId: undefined,
      reopenProject: true
    });
    expect(resolveTeardownTarget({})).toEqual({ projectId: undefined, reopenProject: true });
  });

  it('targets the named project and never reopens it when --project-id is given', () => {
    expect(resolveTeardownTarget({ projectId: LOAD_PROJECT, supabaseUrl: 'http://127.0.0.1:54321' })).toEqual({
      projectId: LOAD_PROJECT,
      reopenProject: false
    });
  });

  it('refuses a --project-id that is not a UUID', () => {
    expect(() => resolveTeardownTarget({ projectId: 'staging' })).toThrow(
      "--project-id must be a UUID (got 'staging')"
    );
  });

  it('refuses a non-local Supabase URL without --project-id', () => {
    expect(() => resolveTeardownTarget({ supabaseUrl: 'https://guard-probe.invalid' })).toThrow(
      'a non-local Supabase host requires --project-id'
    );
  });

  it('admits a non-local Supabase URL with --project-id, leaving the locality guard to the client', () => {
    expect(resolveTeardownTarget({ projectId: LOAD_PROJECT, supabaseUrl: 'https://guard-probe.invalid' })).toEqual({
      projectId: LOAD_PROJECT,
      reopenProject: false
    });
  });

  it('builds the client for the named project, and for the default project without one', () => {
    const scoped = createTeardownClient({}, LOAD_PROJECT) as unknown as { projectId: string };
    const unscoped = createTeardownClient() as unknown as { projectId: string };
    expect(scoped.projectId).toBe(LOAD_PROJECT);
    expect(unscoped.projectId).toBe('00000000-0000-0000-0000-000000000001');
  });
});

describe('TEARDOWN_USAGE documents --project-id', () => {
  it('names --project-id, says it never reopens a project and that a non-local host requires it', () => {
    expect(TEARDOWN_USAGE).toContain('--project-id <uuid>');
    expect(TEARDOWN_USAGE).toMatch(/never reopens/);
    expect(TEARDOWN_USAGE).toMatch(/Required for a non-local host/);
  });
});
