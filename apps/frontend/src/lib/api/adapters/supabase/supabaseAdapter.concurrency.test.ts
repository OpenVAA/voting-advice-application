import { describe, expect, it, vi } from 'vitest';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDataProvider } from './dataProvider/supabaseDataProvider';
import type { SupabaseDataWriter } from './dataWriter/supabaseDataWriter';
import type { SupabaseAdapterConfig } from './supabaseAdapter.type';

// Mock the public environment record before any imports that depend on it. Mandatory: the factories below import the browser client source, which reads `constants.PUBLIC_SUPABASE_*` at module load, and every sibling adapter spec carries the same block.
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

/**
 * The concurrency negative control — two logical requests, one shared adapter. Each request must get an adapter of its own.
 *
 * This file is a concurrency test that FAILS on a module-scope adapter singleton and passes on per-request adapters; the seam below decides which of the two it measures.
 *
 * ## Two facts the shape depends on, recorded because neither is visible from the code under test
 *
 * **1. The contamination window is wider than "two awaits in one function."** The NARROWEST instance is the writer obtained at `contestant/(protected)/+layout.server.ts:30`, then `await locals.safeGetSession()` at `:33`, then the awaited user-data read at `:44` — three statements inside one load. Two voter universal loads return UNAWAITED promises (`(voters)/(located)/+layout.ts:102-112` and `(voters)/nominations/+layout.ts:32-42`), so the adapter is captured by a promise that outlives the load's own return and is settled long after the request that configured it has finished. A per-request instance that looks correct at the call site is still wrong if the promise it produced was created against a rebound singleton. The interleaving below models the narrow window because that is the one that can be driven deterministically; the wide one is why the fix has to be a fresh instance rather than a save-and-restore around the await.
 *
 * **2. The ordering here is program control flow, not an observed interleaving — which is what makes this a negative control rather than a race.** Every ordering constraint comes from an explicit `await` on an externally-resolved promise built by `deferred()`. There is no timer of any kind, no fake-timer harness, no promise-race, no zero-delay scheduling, and no dependence on microtask-queue depth or on how busy the machine is. The literal names of those constructs are deliberately absent from this file, even in prose, so a grep for them proves they are unused. The sequence `configure A → park A → configure B → complete B → resume A` is written down rather than hoped for, so this spec fails on the singleton BY CONSTRUCTION. A test that failed because it lost a race would be a flake, and `CLAUDE.md`'s cardinal rule forbids shipping one — which is also why this is not a Playwright test with two overlapping authenticated sessions.
 *
 * ## Why a single method call cannot reproduce the defect
 *
 * `SupabaseDataProvider._getAppSettings` reads `this.supabase` SYNCHRONOUSLY, on its first line, before its first `await`. An interleave placed inside one adapter method therefore cannot show the bleed at all. The defect lives at the CALL SITE: the window sits between two operations of one logical request, with the request's own `await` in between. Every case below models two adapter operations per request, never one.
 *
 * ## The read-back carrier, and why it is not a bare `tag` key
 *
 * A fake resolving `{ data: { settings: { tag } }, error: null }` and an assertion on `.tag` would not work: `StoredSettingsSchema` is a `z.strictObject`, so a bare `tag` key is an unrecognised top-level member, `parseWithPartialPreserve` refuses it and preserves nothing, and `.tag` comes back undefined for BOTH requests — which would make the GREEN pass vacuously and the RED fail ambiguously. The tag therefore rides on `survey.linkTemplate`, a real optional string member of the schema that reaches `getAppSettings`'s caller unchanged. The apparatus exposes the same identity at three points: the client's own `tag` field, the `tables` array recording every `from()` it served, and the payload it resolves.
 */

/** The projects of the two logical requests of {@link driveTwoRequests}. */
const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

/** The two adapter kinds the two vectors exercise. The provider carries `#supabase`; the writer carries `#fetch` through its inherited, un-overridden `registerIdentityProviderAccount`. */
type AdapterKind = 'provider' | 'writer';

/** The concrete adapter each kind resolves to. Declared against the CLASSES rather than against `typeof dataProvider`, so it holds whether the seam returns a shared singleton or a factory's per-request instance. */
type AdapterFor<TKind extends AdapterKind> = TKind extends 'provider' ? SupabaseDataProvider : SupabaseDataWriter;

/**
 * THE SEAM, and the load-bearing piece of this entire file.
 *
 * THIS ONE FUNCTION'S BODY is the whole difference between the RED run and the GREEN run. Bound to a module-scope adapter that every request shares, the isolation cases below fail; bound, as here, to the per-call factories `createDataProvider` / `createDataWriter` through their universal arm, they pass. Nothing else in this file constructs or configures an adapter, and no case reaches one except through here — so the two runs are the same test observed twice rather than two different tests, which is why the seam is a single named function with a one-expression body.
 *
 * Restoring a module singleton here reproduces the RED exactly, which is the cheapest way to re-measure it.
 * @param kind - Which adapter the logical request needs.
 * @param config - The request's own fetch, its own Supabase client and its own project.
 * @returns An adapter constructed for that request.
 */
function obtain<TKind extends AdapterKind>(kind: TKind, config: SupabaseAdapterConfig): AdapterFor<TKind> {
  return (kind === 'provider'
    ? createDataProvider({
        fetch: config.fetch,
        client: config.client,
        projectId: config.projectId
      })
    : createDataWriter({
        fetch: config.fetch,
        client: config.client,
        projectId: config.projectId
      })) as unknown as AdapterFor<TKind>;
}

/**
 * The only ordering mechanism this file may contain: a promise resolved from the outside.
 * @returns The gate promise and the function that opens it.
 */
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** An identity-tagged fake Supabase client. Purpose-built rather than extracted from `dataProvider/supabaseDataProvider.test.ts`, whose `createMockSupabaseClient` is file-local and not exported; extracting it would touch four test files for no gain. */
type TaggedClient = {
  /** Which logical request this client belongs to. */
  tag: string;
  /** Every table this client was asked for, in order. It stays empty on a client whose request never reached it, which is the observation the `#supabase` vector reads. */
  tables: Array<string>;
  /** The arguments of every `eq()` made on a table this client served, in order. */
  filters: Array<[column: string, value: unknown]>;
  /** The name and arguments of every `rpc()` made on this client, in order. */
  rpcs: Array<[name: string, args: unknown]>;
  from: (table: string) => unknown;
  rpc: (name: string, args: unknown) => Promise<{ data: null; error: null }>;
};

/**
 * Build a fake Supabase client that reports its own identity through the data it returns.
 *
 * It needs the chain `.from().select().eq().maybeSingle()`, which is what `_getAppSettings` issues through the adapter's project-scoped table access, and `.single()` for the direct client read below. Its `rpc` answers nothing, which `_getAppSettings` reads as no applied editing lock. The tag rides on `survey.linkTemplate` because `StoredSettingsSchema` is strict and would refuse a bare `tag` key; see the file docstring.
 * @param tag - The logical request's identity.
 * @returns The tagged fake.
 */
function taggedClient(tag: string): TaggedClient {
  const tables: Array<string> = [];
  const filters: TaggedClient['filters'] = [];
  const rpcs: TaggedClient['rpcs'] = [];
  const chain = {
    select: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    eq: vi.fn(function (this: unknown, column: string, value: unknown) {
      filters.push([column, value]);
      return this;
    }),
    single: vi.fn(() => Promise.resolve({ data: { settings: { survey: { linkTemplate: tag } } }, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: { settings: { survey: { linkTemplate: tag } } }, error: null }))
  };
  return {
    tag,
    tables,
    filters,
    rpcs,
    from: vi.fn((table: string) => {
      tables.push(table);
      return chain;
    }),
    rpc: vi.fn((name: string, args: unknown) => {
      rpcs.push([name, args]);
      return Promise.resolve({ data: null, error: null });
    })
  };
}

/**
 * Bridge the fake onto the adapter's declared client type.
 * @param client - The tagged fake.
 * @returns The same object, typed as the adapter expects.
 */
function asServerClient(client: TaggedClient): SupabaseClient<Database> {
  return client as unknown as SupabaseClient<Database>;
}

/**
 * A per-request `fetch` spy for the `#fetch` vector. Each logical request gets its own, and the `#fetch` vector asserts that each records exactly one call.
 * @param tag - The logical request's identity.
 * @returns The spy.
 */
function taggedFetch(tag: string) {
  return vi.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify({ result: tag }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )
  );
}

/** What one run of the interleaving exposes to its assertions. Both vectors share it, because both vectors are the same driver with a different operation. */
type Interleaving<TResult> = {
  /** The recorded control flow, which the two driver cases assert so a broken gate cannot masquerade as an isolated adapter. */
  order: Array<string>;
  /** Request A's own tagged client, and request B's. `tables` stays empty on a client whose request never reached it. */
  clientA: TaggedClient;
  clientB: TaggedClient;
  /** Request A's own fetch spy, and request B's. Each must record exactly one call. */
  fetchA: ReturnType<typeof taggedFetch>;
  fetchB: ReturnType<typeof taggedFetch>;
  /** What each logical request's operation resolved to. */
  resultA: TResult;
  resultB: TResult;
};

/**
 * Drive the one interleaving both vectors use: configure A, park A, configure B, complete B, resume A.
 *
 * Request A's `await` on the gate models `await locals.safeGetSession()` at `contestant/(protected)/+layout.server.ts:33` — the request's OWN await, between configuring the adapter and using it, which is the narrowest measured instance of the shared-adapter defect. Request B configures and completes entirely inside that window. Every ordering constraint below is an `await` on an externally-resolved promise; see the file docstring for why no other ordering mechanism appears anywhere in this file.
 * @param kind - Which adapter both logical requests need.
 * @param operate - The adapter operation each logical request performs. It is the ONLY difference between the two vectors.
 * @returns Everything the assertions read: the recorded order, both tagged clients, both fetch spies and both results.
 */
async function driveTwoRequests<TKind extends AdapterKind, TResult>(
  kind: TKind,
  operate: (adapter: AdapterFor<TKind>) => Promise<TResult>
): Promise<Interleaving<TResult>> {
  const order: Array<string> = [];
  const gate = deferred();
  const clientA = taggedClient('A');
  const clientB = taggedClient('B');
  const fetchA = taggedFetch('A');
  const fetchB = taggedFetch('B');

  const requestA = (async () => {
    const adapter = obtain(kind, {
      fetch: fetchA,
      client: asServerClient(clientA),
      projectId: PROJECT_A,
      locale: 'en',
      defaultLocale: 'en'
    });
    order.push('A configures');
    await gate.promise;
    order.push('A resumes');
    return operate(adapter);
  })();

  const requestB = (async () => {
    const adapter = obtain(kind, {
      fetch: fetchB,
      client: asServerClient(clientB),
      projectId: PROJECT_B,
      locale: 'en',
      defaultLocale: 'en'
    });
    order.push('B configures');
    const result = await operate(adapter);
    order.push('B completes');
    return result;
  })();

  const resultB = await requestB;
  gate.resolve();
  const resultA = await requestA;

  return { order, clientA, clientB, fetchA, fetchB, resultA, resultB };
}

/** The order every run of `driveTwoRequests` must record. Asserting it is the positive control for the two isolation assertions: an interleaving that did not actually interleave would let a shared adapter look isolated. */
const EXPECTED_ORDER = ['A configures', 'B configures', 'B completes', 'A resumes'];

describe('supabase adapter concurrency — criteria C1 and C2, D11', () => {
  // APPARATUS PROBES. Both pass whichever adapter the seam returns, and they exist so a broken apparatus cannot masquerade as a silent test: a fake whose chain never resolves, a seam that hands back an unconfigured adapter, or a gate that does not actually park would each let a filled case below pass or fail for a reason that has nothing to do with the subject under proof. Between them the two probes exercise all four pieces of apparatus.
  describe('apparatus', () => {
    it('the seam hands back an adapter reading through the request’s own tagged client', async () => {
      const client = taggedClient('A');
      const fetchSpy = taggedFetch('A');

      const provider = obtain('provider', {
        fetch: fetchSpy,
        client: asServerClient(client),
        projectId: TEST_PROJECT_ID,
        locale: 'en',
        defaultLocale: 'en'
      });
      const result = await provider.supabase.from('app_settings').select('settings').limit(1).single();

      expect(result).toEqual({ data: { settings: { survey: { linkTemplate: 'A' } } }, error: null });
      expect(client.tables).toEqual(['app_settings']);
      // Configuring an adapter must not issue a request of its own, so the per-request fetch spy is still untouched at this point.
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('the gate orders two async functions the way the interleaving assumes', async () => {
      const order: Array<string> = [];
      const gate = deferred();

      const parked = (async () => {
        order.push('A configures');
        await gate.promise;
        order.push('A resumes');
      })();
      const completed = (async () => {
        order.push('B configures');
        order.push('B completes');
      })();

      await completed;
      gate.resolve();
      await parked;

      expect(order).toEqual(['A configures', 'B configures', 'B completes', 'A resumes']);
    });
  });

  // THE `#supabase` VECTOR. Request A obtains an adapter with client A and parks on the gate, request B obtains one with client B and completes, then A resumes and reads back a tagged value. A's own await models `await locals.safeGetSession()` at `contestant/(protected)/+layout.server.ts:33`, the narrowest real window. RED on the singleton: A reads back B's tag.
  describe('the #supabase vector — two requests must not share one client', () => {
    it('drives the interleaving configure A, park A, configure B, complete B, resume A through obtain()', async () => {
      const run = await driveTwoRequests('provider', (adapter) => adapter.getAppSettings());

      expect(run.order).toEqual(EXPECTED_ORDER);
      // Request B is the one that completes INSIDE A's window, so B reading back its own tag is true on the singleton and on the factory alike. This case is the positive control and must pass in BOTH runs; only the next case discriminates.
      expect(run.resultB.survey?.linkTemplate).toBe('B');
    });

    it('asserts request A reads back its own client and never request B’s', async () => {
      const run = await driveTwoRequests('provider', (adapter) => adapter.getAppSettings());

      // RED on the module singleton: A resumes into an object whose `#supabase` request B overwrote, so this reads 'B'.
      expect(run.resultA.survey?.linkTemplate).toBe('A');
      // The same identity, observed at the client rather than at the payload: on the singleton A's client is never asked for a table at all and B's is asked twice.
      expect([run.clientA.tables, run.clientB.tables]).toEqual([['app_settings'], ['app_settings']]);
    });

    it('asserts each request’s client is filtered by that request’s own project only', async () => {
      const run = await driveTwoRequests('provider', (adapter) => adapter.getAppSettings());

      expect(run.clientA.filters).toEqual([['project_id', PROJECT_A]]);
      expect(run.clientB.filters).toEqual([['project_id', PROJECT_B]]);
      expect(run.clientA.rpcs).toEqual([
        ['effective_contestant_editing', { p_project_id: PROJECT_A }],
        ['project_allowed_features', { p_project_id: PROJECT_A }]
      ]);
      expect(run.clientB.rpcs).toEqual([
        ['effective_contestant_editing', { p_project_id: PROJECT_B }],
        ['project_allowed_features', { p_project_id: PROJECT_B }]
      ]);
    });
  });

  // THE `#fetch` VECTOR. Same driver, `registerIdentityProviderAccount()` as the operation, and the assertion is on the two fetch spies. This vector is live even though no Supabase adapter calls `this.fetch` itself: `SupabaseDataWriter` inherits that method from `UniversalDataWriter` un-overridden, and it posts to a same-origin app route, where the forwarded cookie really is the request's own session. The request-scoped fetch does not matter for Supabase itself, which is cross-origin and authenticates on `Authorization`, so this vector rests on the same-origin inheritance. Shared between requests, fetchA records 0 calls and fetchB records 2.
  describe('the #fetch vector — two requests must not share one fetch', () => {
    function registerAccount(adapter: SupabaseDataWriter) {
      return adapter.registerIdentityProviderAccount({ intent: 'resend' });
    }

    it('drives the same interleaving with registerIdentityProviderAccount() as the operation through obtain()', async () => {
      const run = await driveTwoRequests('writer', registerAccount);

      expect(run.order).toEqual(EXPECTED_ORDER);
      // The positive control again: B completes inside A's window, so B's own spy served B's request in both runs.
      expect(run.resultB).toBe('B');
    });

    it('asserts each request’s fetch spy records exactly one call', async () => {
      const run = await driveTwoRequests('writer', registerAccount);

      // Both counts are read in ONE assertion on purpose: the failure message then carries the whole shape a shared fetch produces — A's spy at 0 calls and B's at 2 — rather than only the first of the two numbers.
      expect([run.fetchA.mock.calls.length, run.fetchB.mock.calls.length]).toEqual([1, 1]);
    });
  });
});
