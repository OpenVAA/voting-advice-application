/**
 * A protected request makes one verifying round trip, `auth.getUser()`, shared by the request hook's gate, the app's session projection and the protected layout's user-level read.
 *
 * The request is composed from the real parts: `createSafeGetSession` builds `locals.safeGetSession` with its per-token memo, `sessionProjectionLoad` is the outer layout's load, and the protected layout's `load` runs with the real `createDataWriter` and `createDataProvider`. Only the Supabase client is a fake, and it counts the calls made on it. The load must reach its ungated answer, so a load that stopped early cannot pass the count.
 *
 * The file lives inside the adapter directory because the adapter-boundary lint rule lets only files there import `#lib/supabase/safeGetSession.ts`, and the memo it builds is what is counted.
 */

import { describe, expect, it, vi } from 'vitest';
import { getDefaultLocale } from '#lib/i18n/init.ts';
import { sessionProjectionLoad } from '#lib/server/auth/accountLoads.ts';
import { createSafeGetSession } from '#lib/supabase/safeGetSession.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { load as adminProtectedLoad } from '../../../../routes/admin/[[project=uuid]]/(protected)/+layout.server';
import { load as contestantProtectedLoad } from '../../../../routes/contestant/(protected)/+layout.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GrantShape, StoredGrantClaim } from '#lib/auth/index.ts';
import type { SupabaseDatabase } from './supabaseAdapter.type';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

const CANDIDATE_EDITOR: GrantShape = { scope: 'entity', role: 'editor', targetType: 'candidate' };
const PROJECT_ADMIN: GrantShape = { scope: 'project', role: 'admin' };

/**
 * The grant claims of the given shapes, as the token and the database's answer of the project's grants both state them.
 * @param shapes - The grant shapes.
 * @returns The claims.
 */
function claimsFor(shapes: ReadonlyArray<GrantShape>): Array<StoredGrantClaim> {
  return shapes.map((shape) => ({
    scope: shape.scope,
    target_type: shape.scope === 'entity' ? (shape.targetType ?? 'candidate') : null,
    target_id: 'target-1',
    role: shape.role
  }));
}

/**
 * A chain of the PostgREST builder that resolves `response` at `maybeSingle`, whatever filters were put on it.
 * @param response - What the read answers.
 * @returns The chain.
 */
function readAnswering(response: { data: unknown; error: unknown }) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => response)
  };
  return chain;
}

/**
 * A client of one signed-in user whose access token claims `grants`, answering every read the protected layouts make. The auth calls are counted.
 * @param grants - The grant shapes the session's token claims, and the read of the project's grants answers.
 * @param userMetadata - The user's metadata. By default it stores the request's locale as the preferred locale, so the load has nothing to store.
 * @returns The fake client.
 */
function fakeClient(
  grants: ReadonlyArray<GrantShape>,
  userMetadata: Record<string, unknown> = { preferred_locale: 'en' }
) {
  const user = { id: 'user-1', email: 'user-1@example.com', app_metadata: {}, user_metadata: userMetadata };
  const session = {
    access_token: `header.${btoa(JSON.stringify({ grants: claimsFor(grants) }))}.signature`,
    expires_at: 1893456000,
    user
  };
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      getUser: vi.fn(async () => ({ data: { user }, error: null })),
      updateUser: vi.fn(async () => ({ data: { user }, error: null }))
    },
    from: vi.fn((table: string) => {
      if (table === 'terms_of_use_acceptances')
        return readAnswering({ data: { accepted_at: '2026-01-02T03:04:05.678+00:00' }, error: null });
      if (table === 'app_settings') return readAnswering({ data: { settings: {} }, error: null });
      throw new Error(`Unexpected table in this test: ${table}`);
    }),
    rpc: vi.fn(async (name: string) => {
      if (name === 'get_caller_account_state')
        return { data: { password_set: true, pending_email_taken: false }, error: null };
      if (name === 'get_user_entities') return { data: { entities: [] }, error: null };
      if (name === 'get_caller_second_factor')
        return { data: { enrolled: false, owed: false, required: false }, error: null };
      if (name === 'get_user_project_grants') return { data: claimsFor(grants), error: null };
      if (name === 'project_allowed_features') return { data: null, error: null };
      throw new Error(`Unexpected RPC in this test: ${name}`);
    })
  };
}

/** The surface of the request event the protected layouts touch. */
type FakeEvent = {
  cookies: { get: (name: string) => string | undefined; delete: () => void };
  fetch: typeof fetch;
  locals: App.Locals;
  params: Record<string, string>;
  request: Request;
  url: URL;
};
type LoadFn = (event: FakeEvent) => Promise<unknown>;

/**
 * Run one request through the hook's gate, the session projection and the given protected layout load, over a fresh client and a fresh `safeGetSession`.
 * @param grants - The grant shapes the session's token claims.
 * @param load - The protected layout's load.
 * @param path - The request's path.
 * @param userMetadata - The user's metadata, as `fakeClient` takes it.
 * @returns The client, for its call counts, and what the load resolved.
 */
async function runProtectedRequest(
  grants: ReadonlyArray<GrantShape>,
  load: LoadFn,
  path: string,
  userMetadata?: Record<string, unknown>
) {
  const client = fakeClient(grants, userMetadata);
  // reason: the fake answers only the calls the request makes; the client type has dozens of members the request never reaches.
  const supabase = client as unknown as SupabaseClient<SupabaseDatabase>;
  const { safeGetSession, endRequest } = createSafeGetSession(supabase);
  // reason: App.Locals also declares members this request never reads.
  const locals = {
    supabase,
    safeGetSession,
    currentLocale: getDefaultLocale(),
    localesKnown: true,
    projectId: TEST_PROJECT_ID
  } as unknown as App.Locals;
  try {
    // The request hook's gate.
    await locals.safeGetSession();
    // The app's outermost server load.
    await sessionProjectionLoad({ locals });
    const result = await load({
      cookies: { get: () => undefined, delete: () => undefined },
      fetch: vi.fn() as unknown as typeof fetch,
      locals,
      params: {},
      request: new Request(`http://localhost${path}`),
      url: new URL(`http://localhost${path}`)
    });
    return { client, result };
  } finally {
    endRequest();
  }
}

describe('a protected request verifies its token once', () => {
  it('makes one getUser() round trip for a Contestant App protected page', async () => {
    const { client, result } = await runProtectedRequest(
      [CANDIDATE_EDITOR],
      contestantProtectedLoad as unknown as LoadFn,
      '/contestant'
    );
    expect(result).toMatchObject({ gate: null, entities: [] });
    expect(client.auth.getUser).toHaveBeenCalledTimes(1);
    expect(client.auth.updateUser).toHaveBeenCalledTimes(0);
  });

  it('still makes one getUser() round trip when a Contestant App protected page stores the preferred locale', async () => {
    const { client, result } = await runProtectedRequest(
      [CANDIDATE_EDITOR],
      contestantProtectedLoad as unknown as LoadFn,
      '/contestant',
      {}
    );
    expect(result).toMatchObject({ gate: null, entities: [] });
    expect(client.auth.updateUser).toHaveBeenCalledTimes(1);
    expect(client.auth.getUser).toHaveBeenCalledTimes(1);
  });

  it('makes one getUser() round trip for an Admin App protected page', async () => {
    const { client, result } = await runProtectedRequest(
      [PROJECT_ADMIN],
      adminProtectedLoad as unknown as LoadFn,
      '/admin'
    );
    expect(result).toMatchObject({ admitted: true, gate: null });
    expect(client.auth.getUser).toHaveBeenCalledTimes(1);
  });
});
