import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_GRANTS, CONTESTANT_GRANTS } from '#lib/auth/roles.ts';
import { runAdminCommand } from '#lib/server/commands/admin/index.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { requireAdminAction } from './requireAdminAction';
import { requireAdminIdentity } from './requireAdminIdentity';
import { requireVerifiedAdmin } from './requireVerifiedAdmin';
import type { GrantShape } from '#lib/auth/roles.ts';

/**
 * The admin-identity decision and its two presentations, plus a Command that starts a job.
 *
 * ## What this spec is a control for
 *
 * A Command that verified a session and tested nothing about it would let an authenticated non-admin's POST start an LLM job, stopped only by the `admin_jobs` row-level security, and the refusal would reach the caller as a database error rather than as an authorization status. The cases of the Commands below assert the refusal AND that no privileged call was made, because a gate that refuses after doing the work is not a gate.
 *
 * ## Why the fixtures name no role
 *
 * The token claims below are built from `ADMIN_GRANTS` and `CONTESTANT_GRANTS` in `#lib/auth/roles.ts`, the single declaration of those grant shapes, rather than from grant-shape literals. A transcribed literal would keep passing after a rename in the schema the declaration follows.
 *
 * ## Why `safeGetSession` is transcribed rather than imported
 *
 * The adapter-boundary lint rule forbids importing `#lib/supabase/*` from here, so `locals.safeGetSession` below follows `createSafeGetSession` in `#lib/supabase/safeGetSession.ts` by hand: `getSession()` first, then the verifying `getUser()`, and both values discarded when it errors. It leaves out the per-token memo and the re-read that confirms `getUser()` verified the token just read, which no case here exercises. The forged-cookie case — a session `getSession()` accepts and `getUser()` rejects — is expressible only because the two calls are stubbed separately.
 */

const featureMocks = vi.hoisted(() => ({
  condenseArguments: vi.fn(async () => ({ type: 'success' })),
  generateQuestionInfo: vi.fn(async () => ({ type: 'success' }))
}));
vi.mock('#lib/server/admin/features/condenseArguments.ts', () => ({
  condenseArguments: featureMocks.condenseArguments
}));
vi.mock('#lib/server/admin/features/generateQuestionInfo.ts', () => ({
  generateQuestionInfo: featureMocks.generateQuestionInfo
}));

/**
 * The `admin_jobs` insert a Command makes to start its job, through the admin writer over the request's client: `insert(row).select(columns).single()`, resolving to `result`. A case sets `result` to the answer it needs; `insert` records the row the Command sent.
 */
const jobStart = vi.hoisted(() => {
  const state: {
    result: { data: unknown; error: { code: string; message: string } | null };
    insert: ReturnType<typeof vi.fn>;
  } = { result: { data: null, error: null }, insert: undefined as never };
  return state;
});

/**
 * A well-formed, unexpired access token carrying whatever grant shapes it is given. Its signature is meaningless — that is the whole point.
 *
 * The two coordinates a gate reads come from the shape; the two it does not are filled in consistently with the table's CHECK constraints, so the fixture is a token the database could actually have issued.
 */
function accessTokenFor(shapes: ReadonlyArray<GrantShape>): string {
  return `header.${btoa(
    JSON.stringify({
      grants: shapes.map((shape) => ({
        scope: shape.scope,
        target_type: shape.scope === 'entity' ? (shape.targetType ?? 'candidate') : null,
        target_id: shape.scope === 'global' ? null : 'proj-1',
        role: shape.role
      }))
    })
  )}.signature`;
}

/** A stand-in for the client's `rpc`, which a case passes to record the `user_can` calls made on it. */
type RpcStub = (name: string, args?: unknown) => Promise<{ data: unknown; error: unknown }>;

/**
 * Build the `locals` a server entry point receives, over a client stub whose two auth calls are set independently.
 *
 * Separating them is what lets the forged case be expressed: a forged cookie is precisely a session `getSession()` accepts and `getUser()` does not.
 * @param options.session - What `getSession()` returns; `null` for a request carrying no auth cookie at all.
 * @param options.verifiedUser - What `getUser()` returns; `null` means the token failed verification.
 * @returns A `locals` object shaped as `App.Locals`.
 */
function localsWith({
  session,
  verifiedUser,
  userCan = { data: true, error: null },
  passwordFact = { data: { password_set: true, pending_email_taken: false }, error: null },
  rpc
}: {
  session: { user: Record<string, unknown>; access_token: string; expires_at: number } | null;
  verifiedUser: Record<string, unknown> | null;
  userCan?: { data: unknown; error: unknown };
  passwordFact?: { data: unknown; error: unknown };
  rpc?: RpcStub;
}): App.Locals {
  // The one table read the identity read makes: the caller's terms-of-use acceptance. It answers with no row, the answer for a user who has not accepted, and the decision does not depend on it.
  const acceptanceRead = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: null, error: null }))
  };
  // The project's stored settings, read by the condensation Command: the project tells candidates that AI tools process their texts.
  const settingsRead = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: { settings: { privacy: { aiProcessing: true } } }, error: null }))
  };
  // Only `auth`, `rpc` and those table reads are stubbed: that is all the decision reaches, and the adapter-boundary guard bans naming the client's own type outside `src/lib/api/adapters/**`, so the object stays structural and is cast once, at the `App.Locals` boundary below.
  const supabase = {
    from: vi.fn((table: string) => {
      if (table === 'admin_jobs') return { insert: jobStart.insert };
      return table === 'app_settings' ? settingsRead : acceptanceRead;
    }),
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      getUser: vi.fn(async () =>
        verifiedUser
          ? { data: { user: verifiedUser }, error: null }
          : { data: { user: null }, error: { message: 'invalid JWT: unable to parse or verify signature' } }
      )
    },
    // The RPCs the decision reaches, answered by name. `get_caller_account_state` is the identity read's own call, for the caller's password fact; it defaults to the answer for a user who has a password. `get_user_entities`, which the identity read makes only for an account an identity provider made, answers no entity and no registered organization. Every other name is the database's `user_can` for this caller on the deployment's project, which defaults to `true` so the cases about the SESSION and the ROLE keep measuring those; the cases about the project set it explicitly, and a case that passes `rpc` records those calls on it.
    rpc: vi.fn(async (name: string, args?: unknown) => {
      if (name === 'get_caller_account_state') return passwordFact;
      if (name === 'get_user_entities') return { data: { entities: [] }, error: null };
      return rpc ? rpc(name, args) : userCan;
    })
  };

  const locals = {
    supabase,
    // Follows `createSafeGetSession`: `getSession()` first, then the verifying `getUser()` round-trip, and BOTH values discarded when it errors.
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
    projectId: TEST_PROJECT_ID
  } as unknown as App.Locals;
  return locals;
}

/** A verified session carrying the given grant shapes. `grants` empty is a genuine identity holding no grant at all. */
function verifiedLocals({
  grants,
  userId = 'user-1',
  userCan,
  passwordFact,
  rpc
}: {
  grants: ReadonlyArray<GrantShape>;
  userId?: string;
  userCan?: { data: unknown; error: unknown };
  passwordFact?: { data: unknown; error: unknown };
  rpc?: RpcStub;
}): App.Locals {
  const user = { id: userId, email: `${userId}@example.com`, user_metadata: {} };
  return localsWith({
    session: { user, access_token: accessTokenFor(grants), expires_at: Math.floor(Date.now() / 1000) + 3600 },
    verifiedUser: user,
    userCan,
    passwordFact,
    rpc
  });
}

/** A verified session whose access token cannot be decoded, so the identity read throws and `getUserData` swallows it into `undefined`. */
function verifiedLocalsWithUnreadableIdentity(): App.Locals {
  const user = { id: 'user-x', email: 'user-x@example.com', user_metadata: {} };
  return localsWith({
    session: { user, access_token: 'not.a.jwt', expires_at: Math.floor(Date.now() / 1000) + 3600 },
    verifiedUser: user
  });
}

/** The row the database answers a started job with. */
const STARTED_JOB_ROW = {
  job_id: 'job-1',
  job_type: 'ArgumentCondensation',
  author: 'user-1@example.com',
  end_status: 'running',
  progress: 0,
  start_time: '2026-01-01T00:00:00.000Z',
  end_time: null,
  heartbeat_at: '2026-01-01T00:00:00.000Z',
  messages: null,
  created_at: '2026-01-01T00:00:00.000Z'
};

beforeEach(() => {
  // `getUserData` swallows the adapter's throw into a structured `error` record; keep the suite's stdout clean without silencing the assertions.
  configureLogger({ level: 'silent' });
  featureMocks.condenseArguments.mockClear();
  featureMocks.generateQuestionInfo.mockClear();
  jobStart.result = { data: STARTED_JOB_ROW, error: null };
  jobStart.insert = vi.fn(() => ({ select: () => ({ single: async () => jobStart.result }) }));
});

describe('requireAdminIdentity — the one decision, in its three shapes', () => {
  it('yields the unauthenticated verdict for a request carrying no session at all', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: localsWith({ session: null, verifiedUser: null })
    });

    expect(verdict).toEqual({ outcome: 'unauthenticated' });
  });

  it('yields the unauthenticated verdict for a forged, unexpired cookie claiming an admin role', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: localsWith({
        session: {
          user: { id: 'attacker', email: 'attacker@example.com', user_metadata: {} },
          access_token: accessTokenFor([ADMIN_GRANTS[2]]),
          expires_at: Math.floor(Date.now() / 1000) + 3600
        },
        verifiedUser: null
      })
    });

    // The claim said `super_admin` and the verdict is not `forbidden` but `unauthenticated`: the token never survived the verifying round-trip, so its claims were never read.
    expect(verdict).toEqual({ outcome: 'unauthenticated' });
  });

  it('yields the forbidden verdict for a verified identity holding a non-admin grant shape', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] })
    });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  it('yields the forbidden verdict for a verified identity holding NO role rows at all', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [] })
    });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  it('yields the forbidden verdict when the identity read yields nothing, rather than reading a property of a missing value', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocalsWithUnreadableIdentity()
    });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  it('yields the allowed verdict for a verified admin — the control that makes the four rejections discriminating', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]] })
    });

    expect(verdict).toEqual({ outcome: 'allowed' });
  });

  it('yields the forbidden verdict for a verified admin on a request with no project', async () => {
    const locals = { ...verifiedLocals({ grants: [ADMIN_GRANTS[0]] }), projectId: undefined };
    const verdict = await requireAdminIdentity({ fetch: globalThis.fetch, locals });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  // The coarse role tests the admin shapes first, so an administrator who also edits an entity is still read as one. The entity grant comes first in each token, so the verdict cannot follow from the order of the claims.
  it.each(CONTESTANT_GRANTS.map((shape) => [shape.targetType, shape] as const))(
    'yields the allowed verdict for a verified admin who also holds an editor grant on a %s',
    async (_targetType, entityEditor) => {
      const verdict = await requireAdminIdentity({
        fetch: globalThis.fetch,
        locals: verifiedLocals({ grants: [entityEditor, ADMIN_GRANTS[2]] })
      });

      expect(verdict).toEqual({ outcome: 'allowed' });
    }
  );

  // The identity read makes one more call than the session and the token: the caller's password fact. When that read fails or answers no boolean, the identity read fails whole, so there is no user to decide on.
  it.each([
    ['fails', { data: null, error: { message: 'boom' } }],
    ['answers no boolean', { data: { pending_email_taken: false }, error: null }]
  ])(
    'yields the forbidden verdict for a verified admin when the read of the password fact %s',
    async (_label, passwordFact) => {
      const rpc = vi.fn(async () => ({ data: true, error: null }));
      const verdict = await requireAdminIdentity({
        fetch: globalThis.fetch,
        locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]], passwordFact, rpc })
      });

      expect(verdict).toEqual({ outcome: 'forbidden' });
      // The role is never reached, so the project is never asked about.
      expect(rpc).not.toHaveBeenCalled();
    }
  );

  it('yields the forbidden verdict for a verified admin of ANOTHER project -- user_can answers false for this deployment', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[2]], userCan: { data: false, error: null } })
    });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  it('yields the forbidden verdict when the user_can call errors, rather than failing open', async () => {
    const verdict = await requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]], userCan: { data: null, error: { message: 'boom' } } })
    });

    expect(verdict).toEqual({ outcome: 'forbidden' });
  });

  it("asks user_can about THIS request's project, for the permission the admin job features act under", async () => {
    const rpc = vi.fn(async () => ({ data: true, error: null }));
    await requireAdminIdentity({ fetch: globalThis.fetch, locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]], rpc }) });

    expect(rpc).toHaveBeenCalledWith('user_can', {
      p_scope: 'project',
      p_target_id: TEST_PROJECT_ID,
      p_permission: 'project.edit_questions'
    });
  });

  it('gives two CONCURRENT callers carrying different sessions their own verdicts', async () => {
    // Both promises are created before either is awaited, so the two calls are genuinely interleaved rather than sequential.
    const admin = requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]], userId: 'admin-1' })
    });
    const candidate = requireAdminIdentity({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [CONTESTANT_GRANTS[0]], userId: 'cand-1' })
    });

    expect(await Promise.all([admin, candidate])).toEqual([{ outcome: 'allowed' }, { outcome: 'forbidden' }]);
  });
});

describe('requireVerifiedAdmin — the endpoint presentation, unchanged in name, parameters and both statuses', () => {
  it('still answers a request with no session with 401 { error: Unauthorized }', async () => {
    const denied = await requireVerifiedAdmin({
      fetch: globalThis.fetch,
      locals: localsWith({ session: null, verifiedUser: null })
    });

    expect(denied?.status).toBe(401);
    await expect(denied?.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('still answers a verified non-admin with 403 { error: Forbidden }', async () => {
    const denied = await requireVerifiedAdmin({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] })
    });

    expect(denied?.status).toBe(403);
    await expect(denied?.json()).resolves.toEqual({ error: 'Forbidden' });
  });

  it('still returns undefined for a verified admin, so the endpoint proceeds', async () => {
    const denied = await requireVerifiedAdmin({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]] })
    });

    expect(denied).toBeUndefined();
  });
});

describe('requireAdminAction — the presentation of a write, differing from its sibling ONLY in the rejection shape', () => {
  it('refuses a request with no session with a 401 action failure', async () => {
    const denied = await requireAdminAction({
      fetch: globalThis.fetch,
      locals: localsWith({ session: null, verifiedUser: null })
    });

    expect(denied?.status).toBe(401);
    expect(denied?.data).toEqual({ type: 'error', error: 'Authentication required' });
  });

  it('refuses a verified non-admin with a 403 action failure naming AUTHORIZATION', async () => {
    const denied = await requireAdminAction({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] })
    });

    expect(denied?.status).toBe(403);
    expect(denied?.data).toEqual({ type: 'error', error: 'Administrator access required' });
  });

  it('returns undefined for a verified admin, so the action proceeds', async () => {
    const denied = await requireAdminAction({
      fetch: globalThis.fetch,
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]] })
    });

    expect(denied).toBeUndefined();
  });
});

/**
 * THE ROUND TRIP. Every Command of the Admin App passes the gate before its payload is read, so an authenticated non-admin's request never reaches the `admin_jobs` insert.
 */
describe('a Command of the Admin App', () => {
  const PAYLOAD = { electionId: '11111111-1111-4111-8111-111111111111', questionIds: [], language: 'en' };

  /** Run a Command for a caller, watching whether its payload is read. */
  async function run(locals: App.Locals) {
    const readPayload = vi.fn(async () => PAYLOAD);
    const request = { fetch: vi.fn() as unknown as Fetch, locals, origin: 'http://localhost' };
    return { result: await runAdminCommand('condenseArguments', readPayload, request), readPayload };
  }

  it.each([
    ['a request with no session', 401, () => localsWith({ session: null, verifiedUser: null })],
    ['a verified non-admin', 403, () => verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] })]
  ])('is refused to %s with %i, before its payload is read or anything is written', async (_who, status, localsOf) => {
    const { result, readPayload } = await run(localsOf());
    expect(result).toMatchObject({ type: 'failure', status, data: { type: 'error' } });
    expect(readPayload).not.toHaveBeenCalled();
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(featureMocks.condenseArguments).not.toHaveBeenCalled();
  });

  it('runs for a verified admin', async () => {
    const { result } = await run(verifiedLocals({ grants: [ADMIN_GRANTS[0]] }));
    expect(result).toMatchObject({ type: 'success', data: { type: 'done' } });
    expect(jobStart.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        job_type: 'ArgumentCondensation',
        election_id: PAYLOAD.electionId,
        end_status: 'running'
      })
    );
    expect(featureMocks.condenseArguments).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'job-1' }));
  });
});
