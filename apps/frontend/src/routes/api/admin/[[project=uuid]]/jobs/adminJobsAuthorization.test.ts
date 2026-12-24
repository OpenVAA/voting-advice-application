import { configureLogger, log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './active/+server';

/**
 * The `/api/admin/[[project=uuid]]/jobs/**` authorization gate, exercised END TO END through a real endpoint.
 *
 * ## What this spec is a control for
 *
 * A gate on `getUserData(...)?.role !== 'admin'` alone is not enough. That role is decoded from the access token in the request's `sb-*` cookies, and `supabase.auth.getSession()` returns that token WITHOUT checking its signature — it validates only the session's self-reported `expires_at`. An unauthenticated caller could therefore mint their own JWT carrying a global admin grant, park it in an `sb-*` cookie with a future expiry, and pass such a check: aborting running jobs and reading the job records (author e-mail addresses, pipeline messages).
 *
 * The forged-cookie case below is that attack, expressed at the only layer where it is observable: `locals.safeGetSession` is implemented here BYTE FOR BYTE as `hooks.server.ts` implements it, over a client stub that behaves as the real one does against a forged token — `getSession()` hands the blob back happily, `getUser()` rejects it. The rest of the spec is the discrimination that makes the rejection meaningful: a genuine admin still gets 200, and a genuine NON-admin still gets 403.
 *
 * `active` is the endpoint under test because it is a plain GET with no body and no path parameters, so nothing but the gate stands between the request and the `admin_jobs` read. All five endpoints route through the same `requireVerifiedAdmin`, which is why one endpoint is enough to hold the property and why the helper exists rather than five transcriptions.
 */

/**
 * The `admin_jobs` read the endpoint makes through the admin writer: a query builder whose every filter returns itself and which resolves to no row. `select` is the observation point for whether the endpoint reached the job records at all.
 */
const jobsTable = {
  select: vi.fn(),
  in: vi.fn(),
  eq: vi.fn(),
  not: vi.fn(),
  order: vi.fn(),
  limit: vi.fn(),
  then: (resolve: (result: { data: Array<never>; error: null }) => unknown) => resolve({ data: [], error: null })
};
for (const method of ['select', 'in', 'eq', 'not', 'order', 'limit'] as const)
  jobsTable[method].mockReturnValue(jobsTable);

/** A well-formed, unexpired access token carrying whatever grants it is given. Its signature is meaningless — that is the whole point. */
function accessTokenFor(
  grants: Array<{ scope: string; target_type: string | null; target_id: string | null; role: string }>
): string {
  return `header.${btoa(JSON.stringify({ grants }))}.signature`;
}

/**
 * Build the `locals` an endpoint receives, over a client stub whose two auth calls are set independently.
 *
 * Separating them is what lets the forged case be expressed at all: a forged cookie is precisely a session `getSession()` accepts and `getUser()` does not. `safeGetSession` below is the production implementation, transcribed rather than imported because `hooks.server.ts` builds it inside a `Handle` that cannot be invoked from a unit test.
 * @param options.session - What `getSession()` returns; `null` for a request carrying no auth cookie at all.
 * @param options.verifiedUser - What `getUser()` returns; `null` means the token failed verification.
 * @returns A `locals` object shaped as `App.Locals`.
 */
function localsWith({
  session,
  verifiedUser,
  userCan = { data: true, error: null }
}: {
  session: { user: Record<string, unknown>; access_token: string; expires_at: number } | null;
  verifiedUser: Record<string, unknown> | null;
  userCan?: { data: unknown; error: unknown };
}): App.Locals {
  // The one table read the identity read makes: the caller's terms-of-use acceptance. It answers with no row, the answer for a user who has not accepted, and the gate does not depend on it.
  const acceptanceRead = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: null, error: null }))
  };
  // Only `auth`, `rpc`, that one table read and the `admin_jobs` read are stubbed: that is all the gate and the endpoint reach, and the adapter-boundary guard bans naming the client's own type outside `src/lib/api/adapters/**`, so the object stays structural and is cast once, at the `App.Locals` boundary below.
  const supabase = {
    from: vi.fn((table: string) => (table === 'admin_jobs' ? jobsTable : acceptanceRead)),
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      getUser: vi.fn(async () =>
        verifiedUser
          ? { data: { user: verifiedUser }, error: null }
          : { data: { user: null }, error: { message: 'invalid JWT: unable to parse or verify signature' } }
      )
    },
    // The RPCs the gate and the endpoint reach, answered by name. `fail_stale_admin_jobs`, which the endpoint calls before it reads, takes the default answer and reports no error. `get_caller_account_state` is the identity read's own call, for the caller's password fact, answered as for a user who has a password. `get_user_entities`, which the identity read makes only for an account an identity provider made, answers as for a user who edits nothing. Every other name is the database's `user_can` for this caller on the deployment's project, which defaults to `true` so the cases about the SESSION and the ROLE keep measuring those; the cases about the project set it explicitly.
    rpc: vi.fn(async (name: string) => {
      if (name === 'get_caller_account_state')
        return { data: { password_set: true, pending_email_taken: false }, error: null };
      if (name === 'get_user_entities') return { data: { entities: [] }, error: null };
      return userCan;
    })
  };

  return {
    supabase,
    // Transcribed from `hooks.server.ts`: `getSession()` first, then the verifying `getUser()` round-trip, and BOTH values discarded when it errors.
    safeGetSession: async () => {
      const {
        data: { session: current }
      } = await supabase.auth.getSession();
      if (!current) return { session: null, user: null };
      const {
        data: { user },
        error
      } = await supabase.auth.getUser();
      if (error) return { session: null, user: null };
      return { session: current, user };
    },
    currentLocale: 'en',
    projectId: '00000000-0000-0000-0000-000000000001'
  } as unknown as App.Locals;
}

/**
 * Invoke the `active` endpoint with the given `locals`.
 * @param locals - The request's locals.
 * @returns The endpoint's response.
 */
function callActive(locals: App.Locals): Promise<Response> {
  return GET({
    url: new URL('http://localhost/api/admin/jobs/active'),
    fetch: globalThis.fetch,
    locals
    // reason: the endpoint destructures exactly these three members of the event; the parameter type is read off the handler itself so a route-generated `RequestEvent` shape cannot drift from this call.
  } as unknown as Parameters<typeof GET>[0]) as Promise<Response>;
}

describe('/api/admin/jobs authorization — a VERIFIED identity, then the role (CR-01)', () => {
  beforeEach(() => {
    // `getUserData` swallows the adapter's throw into a structured `error` record; keep the suite's stdout clean without silencing the assertions.
    configureLogger({ level: 'silent' });
    jobsTable.select.mockClear();
  });

  it('rejects a forged, unexpired session cookie claiming a global admin grant — and never reaches the job records', async () => {
    const response = await callActive(
      localsWith({
        session: {
          user: { id: 'attacker', email: 'attacker@example.com', user_metadata: {} },
          access_token: accessTokenFor([{ scope: 'global', target_type: null, target_id: null, role: 'admin' }]),
          expires_at: Math.floor(Date.now() / 1000) + 3600
        },
        verifiedUser: null
      })
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
    // The disclosure half of the defect: the job records carry author e-mail addresses and pipeline messages.
    expect(jobsTable.select).not.toHaveBeenCalled();
  });

  it('rejects a request carrying no session at all', async () => {
    const response = await callActive(localsWith({ session: null, verifiedUser: null }));

    expect(response.status).toBe(401);
    expect(jobsTable.select).not.toHaveBeenCalled();
  });

  it('still answers a verified NON-admin with the unchanged 403', async () => {
    const user = { id: 'cand-1', email: 'candidate@example.com', user_metadata: {} };
    const response = await callActive(
      localsWith({
        session: {
          user,
          access_token: accessTokenFor([
            { scope: 'entity', target_type: 'candidate', target_id: 'cand-1', role: 'editor' }
          ]),
          expires_at: Math.floor(Date.now() / 1000) + 3600
        },
        verifiedUser: user
      })
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden' });
    expect(jobsTable.select).not.toHaveBeenCalled();
  });

  it('admits a verified admin — the control that makes the rejections discriminating', async () => {
    const user = { id: 'admin-1', email: 'admin@example.com', user_metadata: {} };
    const response = await callActive(
      localsWith({
        session: {
          user,
          access_token: accessTokenFor([{ scope: 'project', target_type: null, target_id: 'proj-1', role: 'admin' }]),
          expires_at: Math.floor(Date.now() / 1000) + 3600
        },
        verifiedUser: user
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([]);
    expect(jobsTable.select).toHaveBeenCalled();
  });

  it('answers a job read that throws with the fixed 500 and logs it under the endpoint’s route', async () => {
    const err = new Error('internal detail');
    const logged = vi.spyOn(log, 'error').mockImplementation(() => {});
    jobsTable.select.mockImplementationOnce(() => {
      throw err;
    });
    const user = { id: 'admin-1', email: 'admin@example.com', user_metadata: {} };
    const response = await callActive(
      localsWith({
        session: {
          user,
          access_token: accessTokenFor([{ scope: 'project', target_type: null, target_id: 'proj-1', role: 'admin' }]),
          expires_at: Math.floor(Date.now() / 1000) + 3600
        },
        verifiedUser: user
      })
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: 'Failed to get active jobs' });
    expect(logged).toHaveBeenCalledWith('Admin job request failed', { route: 'active', err });
    logged.mockRestore();
  });
});
