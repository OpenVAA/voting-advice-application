import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_GRANTS, CONTESTANT_GRANTS } from '#lib/auth/roles.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { requireAdminAction } from './requireAdminAction';
import { requireAdminIdentity } from './requireAdminIdentity';
import { requireVerifiedAdmin } from './requireVerifiedAdmin';
import type { GrantShape } from '#lib/auth/roles.ts';

/**
 * The admin-identity decision and its two presentations, plus the two admin form actions, each of which carries a gate of its own.
 *
 * ## What this spec is a control for
 *
 * An admin form action that verified a session and tested nothing about it would let an authenticated non-admin's POST start an LLM job, stopped only by the `admin_jobs` row-level security, and the refusal would reach the caller as a database error rather than as an authorization status. The form-action cases below assert the refusal AND that no privileged call was made, because a gate that refuses after doing the work is not a gate.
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
  condenseArguments: vi.fn(async () => true),
  generateQuestionInfo: vi.fn(async () => true)
}));
vi.mock('#lib/server/admin/features/condenseArguments.ts', () => ({
  condenseArguments: featureMocks.condenseArguments
}));
vi.mock('#lib/server/admin/features/generateQuestionInfo.ts', () => ({
  generateQuestionInfo: featureMocks.generateQuestionInfo
}));

/**
 * The `admin_jobs` insert a form action makes to start its job, through the admin writer over the request's client: `insert(row).select(columns).single()`, resolving to `result`. A case sets `result` to the answer it needs; `insert` records the row the action sent.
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
        target_type: shape.scope === 'entity' ? (shape.target_type ?? 'candidate') : null,
        target_id: shape.scope === 'global' ? null : 'proj-1',
        role: shape.role
      }))
    })
  )}.signature`;
}

/** The `rpc` stub of each `locals` built by `localsWith`, so a case can read which RPCs a request asked without reaching through the client. */
const RPC_STUBS = new WeakMap<App.Locals, { mock: { calls: Array<Array<unknown>> } }>();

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
  features = { data: ['llm'], error: null },
  rpc
}: {
  session: { user: Record<string, unknown>; access_token: string; expires_at: number } | null;
  verifiedUser: Record<string, unknown> | null;
  userCan?: { data: unknown; error: unknown };
  passwordFact?: { data: unknown; error: unknown };
  features?: { data: unknown; error: unknown };
  rpc?: RpcStub;
}): App.Locals {
  // The one table read the identity read makes: the caller's terms-of-use acceptance. It answers with no row, the answer for a user who has not accepted, and the decision does not depend on it.
  const acceptanceRead = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: null, error: null }))
  };
  // Only `auth`, `rpc` and that one table read are stubbed: that is all the decision reaches, and the adapter-boundary guard bans naming the client's own type outside `src/lib/api/adapters/**`, so the object stays structural and is cast once, at the `App.Locals` boundary below.
  const supabase = {
    from: vi.fn((table: string) => (table === 'admin_jobs' ? { insert: jobStart.insert } : acceptanceRead)),
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      getUser: vi.fn(async () =>
        verifiedUser
          ? { data: { user: verifiedUser }, error: null }
          : { data: { user: null }, error: { message: 'invalid JWT: unable to parse or verify signature' } }
      )
    },
    // The RPCs the decision reaches, answered by name. `get_caller_account_state` is the identity read's own call, for the caller's password fact; it defaults to the answer for a user who has a password. `get_user_entities`, which the identity read makes only for an account an identity provider made, answers no entity and no registered organization. `project_features` is the feature gate's read of the project's enabled features, and defaults to the deployment default `['llm']`. Every other name is the database's `user_can` for this caller on the deployment's project, which defaults to `true` so the cases about the SESSION and the ROLE keep measuring those; the cases about the project set it explicitly, and a case that passes `rpc` records those calls on it.
    rpc: vi.fn(async (name: string, args?: unknown) => {
      if (name === 'get_caller_account_state') return passwordFact;
      if (name === 'get_user_entities') return { data: { entities: [] }, error: null };
      if (name === 'project_features') return features;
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
  RPC_STUBS.set(locals, supabase.rpc);
  return locals;
}

/** A verified session carrying the given grant shapes. `grants` empty is a genuine identity holding no grant at all. */
function verifiedLocals({
  grants,
  userId = 'user-1',
  userCan,
  passwordFact,
  features,
  rpc
}: {
  grants: ReadonlyArray<GrantShape>;
  userId?: string;
  userCan?: { data: unknown; error: unknown };
  passwordFact?: { data: unknown; error: unknown };
  features?: { data: unknown; error: unknown };
  rpc?: RpcStub;
}): App.Locals {
  const user = { id: userId, email: `${userId}@example.com`, user_metadata: {} };
  return localsWith({
    session: { user, access_token: accessTokenFor(grants), expires_at: Math.floor(Date.now() / 1000) + 3600 },
    verifiedUser: user,
    userCan,
    passwordFact,
    features,
    rpc
  });
}

/**
 * The names of every RPC a request's client was asked, in call order.
 * @param locals - The locals built by {@link localsWith}.
 */
function rpcNamesOf(locals: App.Locals): Array<string> {
  const rpc = RPC_STUBS.get(locals);
  if (!rpc) throw new Error('locals not built by localsWith');
  return rpc.mock.calls.map(([name]) => String(name));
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
  it.each(CONTESTANT_GRANTS.map((shape) => [shape.target_type, shape] as const))(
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

describe('requireAdminAction — the form-action presentation, differing from its sibling ONLY in the rejection shape', () => {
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
 * THE ROUND TRIP. Each action gates itself before it reads the form or starts the job, so an authenticated non-admin's POST never reaches the `admin_jobs` insert.
 */
describe('the two admin form actions refuse an authenticated non-admin THEMSELVES, before any privileged work', () => {
  /**
   * POST a form to an action.
   * @param action - The action under test.
   * @param locals - The request's locals.
   * @param fields - The form fields to submit.
   * @returns The action's return value.
   */
  async function post(
    action: (event: never) => unknown,
    locals: App.Locals,
    fields: Record<string, string>
  ): Promise<unknown> {
    return (await postWatchingForm(action, locals, fields)).result;
  }

  /**
   * POST a form to an action, spying on the read of the request's body.
   * @param action - The action under test.
   * @param locals - The request's locals.
   * @param fields - The form fields to submit.
   * @returns The action's return value and the spy on `request.formData`.
   */
  async function postWatchingForm(
    action: (event: never) => unknown,
    locals: App.Locals,
    fields: Record<string, string>
  ): Promise<{ result: unknown; formData: ReturnType<typeof vi.fn> }> {
    // URL-encoded rather than `FormData`: jsdom's `Request` does not derive a `Content-Type` boundary header from a `FormData` body, so `request.formData()` rejects it before the action reaches its own first line — which would make the refusal cases below a property of the harness instead of a property of the gate.
    // reason: serialised with `.toString()` because undici's `Request` validates `init.body` with `instanceof URLSearchParams` against its own realm, which vitest's global does not reliably satisfy across Node releases; the serialised form is byte-identical on the wire and the content-type is set explicitly just below, so nothing about this request changes.
    const body = new URLSearchParams(Object.entries(fields)).toString();
    const request = new Request('http://localhost/admin/x', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/x-www-form-urlencoded' }
    });
    const formData = vi.spyOn(request, 'formData');
    const result = await action({
      fetch: vi.fn(),
      locals,
      request
      // reason: the actions destructure exactly these three members of the event; the parameter type is read off the handler itself so a route-generated `RequestEvent` shape cannot drift from this call.
    } as unknown as never);
    return { result, formData: formData as unknown as ReturnType<typeof vi.fn> };
  }

  it('argument-condensation refuses a verified non-admin with 403 and never starts a job', async () => {
    const { actions } =
      await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server');
    const locals = verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] });
    const result = await post(actions.default, locals, {
      electionId: 'election-1',
      questionIds: 'q1'
    });

    expect((result as { status: number }).status).toBe(403);
    expect((result as { data: unknown }).data).toEqual({ type: 'error', error: 'Administrator access required' });
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(featureMocks.condenseArguments).not.toHaveBeenCalled();
    expect(rpcNamesOf(locals)).not.toContain('project_features');
  });

  it('argument-condensation refuses a language it has no prompts for with 400 and never starts a job', async () => {
    const { actions } =
      await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server');
    const result = await post(actions.default, verifiedLocals({ grants: [ADMIN_GRANTS[0]] }), {
      electionId: 'election-1',
      questionIds: 'q1',
      language: 'sv'
    });

    expect((result as { status: number }).status).toBe(400);
    expect((result as { data: unknown }).data).toEqual({ type: 'error', error: 'Unsupported language' });
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(featureMocks.condenseArguments).not.toHaveBeenCalled();
  });

  it('question-info refuses a verified non-admin with 403 and never starts a job', async () => {
    const { actions } = await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
    const locals = verifiedLocals({ grants: [CONTESTANT_GRANTS[0]] });
    const result = await post(actions.default, locals, {
      electionId: 'election-1',
      questionIds: 'q1',
      operations: 'terms'
    });

    expect((result as { status: number }).status).toBe(403);
    expect((result as { data: unknown }).data).toEqual({ type: 'error', error: 'Administrator access required' });
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(featureMocks.generateQuestionInfo).not.toHaveBeenCalled();
    expect(rpcNamesOf(locals)).not.toContain('project_features');
  });

  it.each(['argument-condensation', 'question-info'] as const)(
    '%s refuses a request with no session with 401 before the feature check',
    async (which) => {
      const { actions } =
        which === 'argument-condensation'
          ? await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server')
          : await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
      const locals = localsWith({ session: null, verifiedUser: null });
      const result = await post(actions.default, locals, {
        electionId: 'election-1',
        questionIds: 'q1',
        operations: 'terms'
      });

      expect((result as { status: number }).status).toBe(401);
      expect(jobStart.insert).not.toHaveBeenCalled();
      expect(rpcNamesOf(locals)).not.toContain('project_features');
    }
  );

  it('argument-condensation refuses a verified admin of a project without `llm` with 403, before the form or any job', async () => {
    const { actions } =
      await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server');
    const locals = verifiedLocals({ grants: [ADMIN_GRANTS[0]], features: { data: [], error: null } });
    const { result, formData } = await postWatchingForm(actions.default, locals, {
      electionId: 'election-1',
      questionIds: 'q1'
    });

    expect((result as { status: number }).status).toBe(403);
    expect((result as { data: unknown }).data).toEqual({ type: 'error', error: 'Feature not enabled' });
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(formData).not.toHaveBeenCalled();
    expect(featureMocks.condenseArguments).not.toHaveBeenCalled();
  });

  it('question-info refuses a verified admin of a project without `llm` with 403, before the form or any job', async () => {
    const { actions } = await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
    const locals = verifiedLocals({ grants: [ADMIN_GRANTS[0]], features: { data: [], error: null } });
    const { result, formData } = await postWatchingForm(actions.default, locals, {
      electionId: 'election-1',
      questionIds: 'q1',
      operations: 'terms'
    });

    expect((result as { status: number }).status).toBe(403);
    expect((result as { data: unknown }).data).toEqual({ type: 'error', error: 'Feature not enabled' });
    expect(jobStart.insert).not.toHaveBeenCalled();
    expect(formData).not.toHaveBeenCalled();
    expect(featureMocks.generateQuestionInfo).not.toHaveBeenCalled();
  });

  it('argument-condensation ADMITS a verified admin and starts the job as that admin — the control that makes the refusal discriminating', async () => {
    const { actions } =
      await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server');
    const result = await post(actions.default, verifiedLocals({ grants: [ADMIN_GRANTS[0]] }), {
      electionId: 'election-1',
      questionIds: 'q1'
    });

    expect(result).toEqual({ type: 'success' });
    // The author is the verified session's address; the form names none.
    expect(jobStart.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        job_type: 'ArgumentCondensation',
        author: 'user-1@example.com',
        election_id: 'election-1',
        end_status: 'running'
      })
    );
    expect(featureMocks.condenseArguments).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'job-1' }));
  });

  it('question-info ADMITS a verified admin and starts the job as that admin — the control that makes the refusal discriminating', async () => {
    const { actions } = await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
    const result = await post(actions.default, verifiedLocals({ grants: [ADMIN_GRANTS[0]] }), {
      electionId: 'election-1',
      questionIds: 'q1',
      operations: 'terms'
    });

    expect(result).toEqual({ type: 'success' });
    expect(jobStart.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        job_type: 'QuestionInfoGeneration',
        author: 'user-1@example.com',
        election_id: 'election-1',
        end_status: 'running'
      })
    );
    expect(featureMocks.generateQuestionInfo).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'job-1' }));
  });
});

/**
 * THE FAILURE SHAPE.
 *
 * The gate above keeps a non-admin from the job start. Past it, the start can still be refused: by the one-live-job index when the feature already has a live job, or by any other database error. Both siblings must answer each the same way, and the second with a generic body: the adapter's message names the writer method and the table, which a caller can act on neither of.
 *
 * These cases run the SAME drive against both actions, as a verified ADMIN, so what is under test is the failure shape and not the gate.
 */
describe('the two admin form actions answer a refused job start with ONE shape, carrying no internal detail', () => {
  /** Anything that would identify the internals to a caller: the writer method, the table, the adapter class or an internal API route. */
  const INTERNAL_DETAIL = /startJobRecord|admin_jobs|UniversalAdapter|\/api\/admin\//;

  /**
   * Drive one action as a verified admin against a job start the database refuses.
   * @param which - Which of the two sibling actions to drive.
   * @param code - The SQLSTATE the insert is refused with.
   * @returns The action's return value.
   */
  async function driveAgainstRefusal(which: 'argument-condensation' | 'question-info', code: string): Promise<unknown> {
    jobStart.result = {
      data: null,
      error: { code, message: 'new row violates row-level security policy for table "admin_jobs"' }
    };
    const fields =
      which === 'argument-condensation'
        ? { electionId: 'election-1', questionIds: 'q1' }
        : { electionId: 'election-1', questionIds: 'q1', operations: 'terms' };
    const { actions } =
      which === 'argument-condensation'
        ? await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server')
        : await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
    // reason: serialised with `.toString()` because undici's `Request` validates `init.body` with `instanceof URLSearchParams` against its own realm and vitest's global comes from a different one, so whether the object form throws depends on the Node release; the wire form is identical and the content-type is set explicitly below rather than inferred from the body type.
    const body = new URLSearchParams(Object.entries(fields)).toString();
    return actions.default({
      fetch: vi.fn(),
      locals: verifiedLocals({ grants: [ADMIN_GRANTS[0]] }),
      request: new Request('http://localhost/admin/x', {
        method: 'POST',
        body,
        headers: { 'content-type': 'application/x-www-form-urlencoded' }
      })
      // reason: the actions destructure exactly these three members of the event; the parameter type is read off the handler itself so a route-generated `RequestEvent` shape cannot drift from this call.
    } as unknown as never);
  }

  it('both actions answer 409 when the feature already has a live job, and start nothing', async () => {
    const condensation = (await driveAgainstRefusal('argument-condensation', '23505')) as {
      status: number;
      data: unknown;
    };
    const questionInfo = (await driveAgainstRefusal('question-info', '23505')) as { status: number; data: unknown };

    expect(condensation.status).toBe(409);
    expect(questionInfo.status).toBe(409);
    expect(condensation.data).toEqual(questionInfo.data);
    expect(condensation.data).toEqual({ type: 'error', error: 'A job of this feature is already running' });
    expect(featureMocks.condenseArguments).not.toHaveBeenCalled();
    expect(featureMocks.generateQuestionInfo).not.toHaveBeenCalled();
  });

  it('the pattern that stands for "internal detail" DOES match the message the adapter actually produces', () => {
    // The self-test for the case below: a non-match there is the action withholding the detail, not a pattern that could never have seen it.
    expect('startJobRecord: new row violates row-level security policy for table "admin_jobs"').toMatch(
      INTERNAL_DETAIL
    );
  });

  it('both actions return the identical generic 500 when the start fails otherwise', async () => {
    const condensation = (await driveAgainstRefusal('argument-condensation', '42501')) as {
      status: number;
      data: unknown;
    };
    const questionInfo = (await driveAgainstRefusal('question-info', '42501')) as { status: number; data: unknown };

    expect(condensation.status).toBe(500);
    expect(questionInfo.status).toBe(500);
    // Not "both are 500" — the same status can carry two different bodies. The bodies themselves must agree.
    expect(condensation.data).toEqual(questionInfo.data);
    expect(condensation.data).toEqual({ type: 'error', error: 'Internal server error' });
    expect(JSON.stringify(condensation.data)).not.toMatch(INTERNAL_DETAIL);
  });
});

/**
 * THE PAGE LOADS. Each feature page answers 404 when the project's features lack `llm`, and leaves an unreadable list to the admin layout's gate. Each awaits its parent first, so a caller the `(protected)` layout redirects or does not admit never reaches the feature read.
 */
describe('the two feature pages hide themselves when `llm` is not enabled', () => {
  /**
   * Import one page's server module.
   * @param which - The page.
   */
  async function pageOf(which: 'argument-condensation' | 'question-info') {
    return which === 'argument-condensation'
      ? await import('../../../routes/admin/[[project=uuid]]/(protected)/argument-condensation/+page.server')
      : await import('../../../routes/admin/[[project=uuid]]/(protected)/question-info/+page.server');
  }

  /**
   * Run a page's load as SvelteKit would, with the given parent.
   * @param which - The page.
   * @param locals - The request's locals.
   * @param parent - The parent layouts' merged load.
   */
  async function runLoad(
    which: 'argument-condensation' | 'question-info',
    locals: App.Locals,
    parent: () => Promise<unknown> = async () => ({ admitted: true })
  ): Promise<unknown> {
    const { load } = await pageOf(which);
    // reason: the load destructures exactly these three members of the event; the parameter type is read off the handler itself so a route-generated event shape cannot drift from this call.
    return load({ fetch: globalThis.fetch, locals, parent } as unknown as never);
  }

  const PAGES = ['argument-condensation', 'question-info'] as const;

  /** What each page's load answers an admitted caller: argument condensation also answers the project's locales it has prompts for. */
  const ADMITTED_DATA = { 'argument-condensation': { languages: ['en', 'fi'] }, 'question-info': {} } as const;

  /** What each page's load answers a caller the layout does not admit: nothing beyond an empty language list. */
  const UNADMITTED_DATA = { 'argument-condensation': { languages: [] }, 'question-info': {} } as const;

  it.each(PAGES)('%s answers 404 for a project without `llm`', async (which) => {
    const locals = verifiedLocals({ grants: [ADMIN_GRANTS[0]], features: { data: [], error: null } });
    await expect(runLoad(which, locals)).rejects.toMatchObject({ status: 404 });
  });

  it.each(PAGES)('%s resolves for a project with `llm`', async (which) => {
    const locals = verifiedLocals({ grants: [ADMIN_GRANTS[0]] });
    await expect(runLoad(which, locals)).resolves.toEqual(ADMITTED_DATA[which]);
    expect(rpcNamesOf(locals)).toContain('project_features');
  });

  it.each(PAGES)('%s resolves when the list cannot be read, leaving the page to the layout gate', async (which) => {
    const locals = verifiedLocals({
      grants: [ADMIN_GRANTS[0]],
      features: { data: null, error: { code: '42501', message: 'x' } }
    });
    await expect(runLoad(which, locals)).resolves.toEqual(ADMITTED_DATA[which]);
  });

  it.each(PAGES)('%s answers nothing and reads no features for a caller the layout does not admit', async (which) => {
    const locals = verifiedLocals({ grants: [CONTESTANT_GRANTS[0]], features: { data: [], error: null } });
    await expect(runLoad(which, locals, async () => ({ admitted: false }))).resolves.toEqual(UNADMITTED_DATA[which]);
    expect(rpcNamesOf(locals)).not.toContain('project_features');
  });

  it.each(PAGES)("%s rejects with the parent's refusal and never reads the features", async (which) => {
    const locals = verifiedLocals({ grants: [CONTESTANT_GRANTS[0]], features: { data: [], error: null } });
    const refusal = { status: 403, body: { message: 'Forbidden' } };
    await expect(runLoad(which, locals, async () => Promise.reject(refusal))).rejects.toBe(refusal);
    expect(rpcNamesOf(locals)).not.toContain('project_features');
  });
});
