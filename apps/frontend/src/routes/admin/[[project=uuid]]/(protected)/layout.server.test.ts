/**
 * The server load of the Admin App's protected group, driven directly with a fake request context.
 *
 * The load decides in five steps: the session, the request with no project, the admission, the user-level data, the gate. What this file holds:
 *
 * 1. **No session** redirects to the login page with no error, and nothing is read.
 * 2. **Admission is a match of the grants that reach this project against the Admin App's grant shapes.** A session whose token holds neither an admin nor a contestant grant is answered `{ admitted: false }` with no read and no gate, and the project's grants are not asked for. One whose token holds an admin grant is admitted only when the writer's read of the grants that reach this project holds one: an admin of another project only is answered `{ admitted: false }`, and an admin grant beside an editor grant is admitted, and so is a project editor of this project. A read of those grants that fails is answered as a failed read of the user-level data is (5).
 * 3. **A refused user at home in the Contestant App alone** is answered `{ admitted: false, home: 'contestant' }`, with no user-level data read: a candidate editor here, and an admin of another project whose only grant here is a candidate editor grant. A contestant token whose grants here open neither app, and one whose read of those grants fails, which is logged, are answered `{ admitted: false }`.
 * 4. **The gate.** An admitted user whose account has no password, on a proved address, gets the set-password gate; one with a password gets none. Either way the answer holds the user-level data and no part of the session. A caller who may create a project, on a request with no project, whose session owes a second factor is answered that gate with no user-level data, before the accounts are asked for. One who owes none is served their own settings with no gate, and redirected to the start page from any other page.
 * 5. **A failed read signs nobody out.** A read that answers nothing, of the user-level data or of the second factor, or user-level data that does not say as a boolean whether the account has a password, asks the request's client whether a session is left: none redirects to the login page with `loginFailed`; one left ends on a 503 in the reader's language.
 * 6. **The preferred locale.** An admitted user whose stored preferred locale differs from the request's is stored the request's, before the gate; one whose stored locale is the request's is written nothing, and nobody is while the project's locales are not known.
 * 7. **The load reads `params.project` and no other part of the URL.** It reads the param first, so SvelteKit reruns it when the URL names another project and not on a navigation within one; the event's getter for `url`, and for any other param, throws in every case, and the one for `route.id` in every case with a project.
 * 8. **The project choices.** The caller's projects are read for an admitted caller alone: the permissions on the request's project are answered as `permissions`, `null` when the read failed. The projects are answered as `projectChoices`: those whose role is an admin shape, in `single` mode only the request's project and in `host` mode every one, archived ones with their status, ordered by name then id, the request's project marked `current`. A failed read answers `null` and logs one line.
 * 9. **Three admins of two projects in `host` mode** each see only their own Admin App projects: an admin of A who is a candidate editor in B is offered A alone, an admin of B is offered B alone, and an admin of both is offered both, the request's project marked `current` whichever it is.
 * 10. **The disabled features.** An admitted answer names each feature keyword answered `disabled` for the project, and none that is enabled or whose state could not be read. A refused caller's are not asked for.
 *
 * 11. **The setup.** An admitted answer says whether the project's setup waits, asked with the caller's permissions, and that it does not when the read throws.
 *
 * `#lib/api/dataWriter`, `#lib/api/sessionWriter`, `listCallerProjects`, `featureEnabled` and `projectResolution` are replaced, so no Supabase client is built; the session check is the session writer's. The grant reading is the real one, running on the fake event's session.
 */

import { log } from '@openvaa/app-shared';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseGrantClaims } from '#lib/auth/index.ts';
import { buildRoute, ROUTE } from '#lib/routes/index.ts';
import { load } from './+layout.server';
import type { BasicUserData } from '#lib/api/base/dataWriter.type.ts';
import type { GrantShape, StoredGrantClaim } from '#lib/auth/index.ts';

const {
  createDataWriter,
  createSessionWriter,
  getBasicUserData,
  getProjectGrants,
  getSecondFactor,
  isSignedOut,
  updateUserSettings,
  listAccounts,
  listCallerProjects,
  projectResolution,
  featureEnabled,
  getAllowedFeatures,
  setupPending,
  privateEnv
} = vi.hoisted(() => ({
  createDataWriter: vi.fn(),
  createSessionWriter: vi.fn(),
  getBasicUserData: vi.fn(),
  getProjectGrants: vi.fn(),
  getSecondFactor: vi.fn(),
  isSignedOut: vi.fn(),
  updateUserSettings: vi.fn(),
  listAccounts: vi.fn(),
  listCallerProjects: vi.fn(),
  projectResolution: vi.fn(),
  featureEnabled: vi.fn(),
  getAllowedFeatures: vi.fn(),
  setupPending: vi.fn(),
  privateEnv: {} as Record<string, string | undefined>
}));

// Hoisted because `vi.mock`'s factory is lifted above every import and cannot close over an ordinary module-scope binding.
vi.mock('#lib/server/privateEnv.ts', () => ({ env: privateEnv }));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter }));
vi.mock('#lib/api/sessionWriter.ts', () => ({ createSessionWriter }));
vi.mock('#lib/api/adminWriter.ts', () => ({
  createAccountAdminWriter: () => ({ listAccounts }),
  createAdminWriter: () => ({ getAllowedFeatures }),
  listCallerProjects
}));
vi.mock('#lib/server/admin/requireFeature.ts', () => ({ featureEnabled }));
vi.mock('#lib/server/admin/projectSetup.ts', () => ({ setupPending }));
vi.mock('#lib/server/admin/setupOptions.ts', () => ({ setupOptions: () => SETUP_OPTIONS }));
vi.mock('#lib/server/project/resolution.ts', () => ({ projectResolution }));

const SETUP_OPTIONS = { pool: ['en'] };
const LOGIN_FAILED_ROUTE = buildRoute({ route: 'AdminAppLogin', locale: 'en', errorMessage: 'loginFailed' });

const ADMIN_GRANT: GrantShape = { scope: 'project', role: 'admin' };
const ACCOUNT_ADMIN_GRANT: GrantShape = { scope: 'account', role: 'admin' };
const GLOBAL_ADMIN_GRANT: GrantShape = { scope: 'global', role: 'admin' };
const CANDIDATE_EDITOR_GRANT: GrantShape = { scope: 'entity', role: 'editor', targetType: 'candidate' };
const PROJECT_EDITOR_GRANT: GrantShape = { scope: 'project', role: 'editor' };

/** What the load answers an admitted caller beside the user: no gate, nothing disabled or withheld, and no project read or offered. */
const ADMITTED = {
  admitted: true,
  gate: null,
  secondFactor: { enrolled: false, owed: false, required: false },
  disabledFeatures: [],
  withheldFeatures: [],
  permissions: null,
  projectStatus: null,
  connectedProgramsEnabled: false,
  setupPending: false,
  projectChoices: []
};

/**
 * A well-formed access token carrying the given grant shapes. Its signature is meaningless: the load reads the grants of a session `safeGetSession` has already verified.
 * @param shapes - The grant shapes the token claims.
 * @returns The token.
 */
function accessTokenFor(shapes: ReadonlyArray<GrantShape>): string {
  return `header.${btoa(JSON.stringify({ grants: claimsFor(shapes) }))}.signature`;
}

/**
 * The grant claims of the given shapes, as the token states them.
 * @param shapes - The grant shapes.
 * @returns The claims.
 */
function claimsFor(shapes: ReadonlyArray<GrantShape>): Array<StoredGrantClaim> {
  return shapes.map((shape) => ({
    scope: shape.scope,
    target_type: shape.scope === 'entity' ? (shape.targetType ?? 'candidate') : null,
    target_id: 'proj-1',
    role: shape.role
  }));
}

/** The generated event type names this route's own id and locals; the erased signature below is the surface the load may touch. */
type FakeEvent = {
  fetch: typeof fetch;
  locals: {
    safeGetSession: () => Promise<{ session: unknown; user: unknown }>;
    projectId: string | undefined;
    localesKnown: boolean;
  };
  params: { project?: string };
  route: { readonly id: string };
};

/** The names of the params the last event made was read for, in order. */
let paramReads: Array<string> = [];
const runLoad = load as unknown as (event: FakeEvent) => Promise<unknown>;

/**
 * A request context exposing only what the load may touch, whose `url` throws when read, as `route.id` does unless the request has no project, and whose `params` answer `project` alone, recording each read, and throw for any other param. The writer's read of the grants that reach this project answers `projectGrants`, and its store of the preferred locale answers the settings it was given.
 * @param grants - The grant shapes of the session's token, or `null` for a request with no session.
 * @param projectGrants - The grant shapes that reach this project. The token's by default.
 * @param projectless - Whether the request has no project, as on the central host before one is named.
 * @param projectId - The request's project, both the URL's `project` param and `locals.projectId`.
 * @param routeId - The route of a request with no project.
 * @returns The fake event.
 */
function makeEvent(
  grants: ReadonlyArray<GrantShape> | null,
  projectGrants: ReadonlyArray<GrantShape> = grants ?? [],
  projectless = false,
  projectId = 'proj-1',
  routeId: string = ROUTE.AdminAppHome
): FakeEvent {
  getProjectGrants.mockResolvedValue(parseGrantClaims(claimsFor(projectGrants)));
  updateUserSettings.mockImplementation(async ({ settings }) => settings);
  paramReads = [];
  const params = new Proxy({} as { project?: string }, {
    get(_target, name) {
      if (name !== 'project') throw new Error(`The load read event.params.${String(name)}`);
      paramReads.push(name);
      return projectless ? undefined : projectId;
    }
  });
  const event: FakeEvent = {
    fetch: vi.fn() as unknown as typeof fetch,
    locals: {
      safeGetSession: async () =>
        grants === null
          ? { session: null, user: null }
          : { session: { access_token: accessTokenFor(grants), expires_at: 1893456000 }, user: { id: 'admin-1' } },
      projectId: projectless ? undefined : projectId,
      localesKnown: true
    },
    params,
    // SvelteKit tracks a read of `route.id`, not one of `route`.
    route: {
      get id() {
        if (!projectless) throw new Error('The load read event.route.id');
        return routeId;
      }
    }
  };
  Object.defineProperty(event, 'url', {
    get: () => {
      throw new Error('The load read event.url');
    }
  });
  return event;
}

/**
 * User-level data of an admin.
 * @param passwordSet - Whether the account has a password.
 * @returns The user.
 */
function adminWith(passwordSet: boolean): BasicUserData {
  return {
    id: 'admin-1',
    email: 'admin@example.test',
    username: 'admin@example.test',
    role: 'admin',
    settings: {},
    termsOfUseAccepted: null,
    passwordSet,
    address: { state: 'proved' },
    ownOrganizationId: null,
    ownOrganizationUnnamed: false
  };
}

/**
 * Run the load and read what it throws.
 * @param event - The event to run it with.
 * @returns What it threw, or `undefined` when it returned.
 */
async function thrownBy(event: FakeEvent): Promise<unknown> {
  return runLoad(event).then(
    () => undefined,
    (e: unknown) => e
  );
}

beforeEach(() => {
  createSessionWriter.mockReturnValue({ isSignedOut });
  getAllowedFeatures.mockResolvedValue({ type: 'success', features: null });
  listCallerProjects.mockResolvedValue({ type: 'success', projects: [] });
  projectResolution.mockReturnValue({ mode: 'single', pinnedProjectId: 'proj-1' });
  getSecondFactor.mockResolvedValue({ enrolled: false, owed: false, required: false });
  setupPending.mockResolvedValue(false);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("the Admin App's protected server load", () => {
  it('redirects to the login page with no error when the request has no session, and reads nothing', async () => {
    const thrown = await thrownBy(makeEvent(null));

    expect(isRedirect(thrown) && { status: thrown.status, location: thrown.location }).toEqual({
      status: 307,
      location: buildRoute({ route: 'AdminAppLogin', locale: 'en' })
    });
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it.each([
    [ACCOUNT_ADMIN_GRANT, { may_operate: false, total: 1 }],
    [GLOBAL_ADMIN_GRANT, { may_operate: true, total: 0 }]
  ])(
    'redirects a caller who may create a project to the start page on a request with no project: %o',
    async (grant, page) => {
      listAccounts.mockResolvedValue({ type: 'success', page });
      createDataWriter.mockReturnValue({ getSecondFactor });
      const event = makeEvent([grant], undefined, true);
      const thrown = await thrownBy(event);

      expect(isRedirect(thrown) && { status: thrown.status, location: thrown.location }).toEqual({
        status: 303,
        location: buildRoute({ route: 'AdminAppStart', locale: 'en' })
      });
      // The one writer built reads the second factor, and is built for no project.
      expect(createDataWriter.mock.calls).toEqual([[{ fetch: event.fetch, locals: event.locals, projectId: null }]]);
      expect(getBasicUserData).not.toHaveBeenCalled();
    }
  );

  it.each([
    [ACCOUNT_ADMIN_GRANT, { enrolled: false, owed: true, required: true }],
    [GLOBAL_ADMIN_GRANT, { enrolled: true, owed: true, required: true }]
  ])(
    'gives a caller who may create a project, on a request with no project, the second-factor gate the session owes, before the accounts are asked for: %o',
    async (grant, secondFactor) => {
      createDataWriter.mockReturnValue({ getSecondFactor });
      getSecondFactor.mockResolvedValue(secondFactor);

      // A request that names no project is offered none.
      const { projectChoices: _, ...withoutChoices } = ADMITTED;
      await expect(runLoad(makeEvent([grant], undefined, true))).resolves.toEqual({
        ...withoutChoices,
        gate: 'secondFactor',
        user: null,
        secondFactor
      });
      expect(listAccounts).not.toHaveBeenCalled();
      expect(listCallerProjects).not.toHaveBeenCalled();
    }
  );

  it.each([
    [true, 307],
    [false, 503]
  ])(
    'answers a failed read of the second factor on a request with no project as a failed read, signed out %s: %i',
    async (signedOut, status) => {
      vi.spyOn(log, 'error').mockImplementation(() => undefined);
      createDataWriter.mockReturnValue({ getSecondFactor });
      getSecondFactor.mockRejectedValue(new Error('no answer'));
      isSignedOut.mockResolvedValue(signedOut);

      const thrown = await thrownBy(makeEvent([ACCOUNT_ADMIN_GRANT], undefined, true));

      expect((isRedirect(thrown) || isHttpError(thrown)) && thrown.status).toBe(status);
      if (isRedirect(thrown)) expect(thrown.location).toBe(LOGIN_FAILED_ROUTE);
      expect(listAccounts).not.toHaveBeenCalled();
    }
  );

  it('serves an administrator of an account their own settings on a request with no project, with no gate and no user-level data', async () => {
    listAccounts.mockResolvedValue({ type: 'success', page: { may_operate: false, total: 1 } });
    createDataWriter.mockReturnValue({ getSecondFactor });

    const { projectChoices: _, ...withoutChoices } = ADMITTED;
    await expect(
      runLoad(makeEvent([ACCOUNT_ADMIN_GRANT], undefined, true, undefined, ROUTE.AdminAppUserSettings))
    ).resolves.toEqual({ ...withoutChoices, user: null });
    expect(setupPending).not.toHaveBeenCalled();
  });

  it.each([ROUTE.AdminAppHome, ROUTE.AdminAppUserSettings])(
    'refuses a caller on a request with no project whose token alone still says they administer an account: %s',
    async (routeId) => {
      listAccounts.mockResolvedValue({ type: 'success', page: { may_operate: false, total: 0 } });
      createDataWriter.mockReturnValue({ getSecondFactor });
      await expect(runLoad(makeEvent([ACCOUNT_ADMIN_GRANT], undefined, true, undefined, routeId))).resolves.toEqual({
        admitted: false
      });
    }
  );

  it('answers a failed read of the accounts with a 503', async () => {
    listAccounts.mockResolvedValue({ type: 'failure' });
    createDataWriter.mockReturnValue({ getSecondFactor });
    const thrown = await thrownBy(makeEvent([ACCOUNT_ADMIN_GRANT], undefined, true));
    expect(isHttpError(thrown) && thrown.status).toBe(503);
  });

  it('answers a signed-in caller on a request with no project with admitted false, and builds no writer', async () => {
    createDataWriter.mockImplementation(() => {
      throw new Error('No project for this request: the request names no project, so no adapter is built for it.');
    });

    await expect(runLoad(makeEvent([ADMIN_GRANT], undefined, true))).resolves.toEqual({ admitted: false });
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it('redirects a request with no project and no session to the login page, with no error', async () => {
    const thrown = await thrownBy(makeEvent(null, undefined, true));

    expect(isRedirect(thrown) && thrown.location).toBe(buildRoute({ route: 'AdminAppLogin', locale: 'en' }));
    expect(createDataWriter).not.toHaveBeenCalled();
  });

  it("sends a candidate editor of this project to the Contestant App's home, and reads no user-level data", async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([CANDIDATE_EDITOR_GRANT]))).resolves.toEqual({
      admitted: false,
      home: 'contestant'
    });
    expect(getProjectGrants).toHaveBeenCalledTimes(1);
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('answers a candidate editor of another project only with admitted false', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([CANDIDATE_EDITOR_GRANT], []))).resolves.toEqual({ admitted: false });
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('answers a candidate editor whose read of the grants that reach this project fails with admitted false, and logs it', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    const event = makeEvent([CANDIDATE_EDITOR_GRANT]);
    getProjectGrants.mockRejectedValue(new Error('The read failed.'));

    await expect(runLoad(event)).resolves.toEqual({ admitted: false });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(isSignedOut).not.toHaveBeenCalled();
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('answers an admin of another project only with admitted false, and reads no user-level data', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([ADMIN_GRANT], []))).resolves.toEqual({ admitted: false });
    expect(getProjectGrants).toHaveBeenCalledTimes(1);
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it("sends an admin whose only grant here is a candidate editor grant to the Contestant App's home", async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([ADMIN_GRANT, CANDIDATE_EDITOR_GRANT], [CANDIDATE_EDITOR_GRANT]))).resolves.toEqual({
      admitted: false,
      home: 'contestant'
    });
    expect(getProjectGrants).toHaveBeenCalledTimes(1);
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('answers a failed read of the grants that reach this project, with a session left, with a 503, and signs nobody out', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    const event = makeEvent([ADMIN_GRANT]);
    getProjectGrants.mockRejectedValue(new Error('The read failed.'));
    isSignedOut.mockResolvedValue(false);

    const thrown = await thrownBy(event);

    expect(isHttpError(thrown) && { status: thrown.status, body: thrown.body }).toEqual({
      status: 503,
      body: { status: 503, message: 'error.default' }
    });
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('redirects a failed read of the grants that reach this project, with no session left, to the login page with loginFailed', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    const event = makeEvent([ADMIN_GRANT]);
    getProjectGrants.mockRejectedValue(new Error('The read failed.'));
    isSignedOut.mockResolvedValue(true);

    const thrown = await thrownBy(event);

    expect(isRedirect(thrown) && { status: thrown.status, location: thrown.location }).toEqual({
      status: 307,
      location: LOGIN_FAILED_ROUTE
    });
  });

  it('answers a session with no grants with admitted false, and reads nothing', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([]))).resolves.toEqual({ admitted: false });
    expect(getProjectGrants).not.toHaveBeenCalled();
    expect(getBasicUserData).not.toHaveBeenCalled();
  });

  it('admits a session with an admin grant beside a candidate editor grant', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));

    await expect(runLoad(makeEvent([CANDIDATE_EDITOR_GRANT, ADMIN_GRANT]))).resolves.toEqual({
      ...ADMITTED,
      user: adminWith(true)
    });
  });

  it('admits a project editor of this project', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));

    await expect(runLoad(makeEvent([PROJECT_EDITOR_GRANT]))).resolves.toEqual({
      ...ADMITTED,
      user: adminWith(true)
    });
  });

  it('gives an admitted user whose account has no password the set-password gate', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(false));

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toEqual({
      ...ADMITTED,
      gate: 'setPassword',
      user: adminWith(false)
    });
  });

  it('gives an admitted user whose session owes a second factor that gate', async () => {
    createDataWriter.mockReturnValue({
      getBasicUserData,
      getProjectGrants,
      getSecondFactor,
      updateUserSettings
    });
    getBasicUserData.mockResolvedValue(adminWith(true));
    getSecondFactor.mockResolvedValue({ enrolled: true, owed: true, required: true });

    expect(await runLoad(makeEvent([ADMIN_GRANT]))).toMatchObject({
      admitted: true,
      gate: 'secondFactor',
      secondFactor: { enrolled: true, owed: true, required: true }
    });
  });

  it.each([
    [true, 307],
    [false, 503]
  ])(
    'answers a failed read of the second factor as a failed read and decides no gate, signed out %s: %i',
    async (signedOut, status) => {
      const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
      createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
      getBasicUserData.mockResolvedValue(adminWith(true));
      getSecondFactor.mockRejectedValue(new Error('no answer'));
      isSignedOut.mockResolvedValue(signedOut);

      const thrown = await thrownBy(makeEvent([ADMIN_GRANT]));

      expect((isRedirect(thrown) || isHttpError(thrown)) && thrown.status).toBe(status);
      if (isRedirect(thrown)) expect(thrown.location).toBe(LOGIN_FAILED_ROUTE);
      expect(logged).toHaveBeenCalledTimes(1);
    }
  );

  it('asks a passwordless user for a factor the account has before the password, on a session that has not given it', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(false));
    getSecondFactor.mockResolvedValue({ enrolled: true, owed: true, required: false });
    const event = makeEvent([ADMIN_GRANT]);
    const { session } = await event.locals.safeGetSession();
    event.locals.safeGetSession = async () => ({
      session,
      user: { id: 'admin-1', factors: [{ status: 'verified' }] }
    });

    expect(await runLoad(event)).toMatchObject({ gate: 'secondFactor' });
  });

  it('gives an admitted user with a password no gate, and returns no part of the session', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));

    const data = await runLoad(makeEvent([ADMIN_GRANT]));

    expect(data).toEqual({
      ...ADMITTED,
      user: adminWith(true)
    });
    expect(JSON.stringify(data)).not.toContain('access_token');
    expect(JSON.stringify(data)).not.toContain('header.');
  });

  it('stores the request locale as the preferred locale of an admitted user whose stored one differs, and writes nothing when it is the same', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue({ ...adminWith(true), settings: { preferredLocale: 'fi' } });

    await runLoad(makeEvent([ADMIN_GRANT]));
    expect(updateUserSettings).toHaveBeenCalledExactlyOnceWith({ settings: { preferredLocale: 'en' } });

    updateUserSettings.mockClear();
    getBasicUserData.mockResolvedValue({ ...adminWith(true), settings: { preferredLocale: 'en' } });
    await runLoad(makeEvent([ADMIN_GRANT]));
    expect(updateUserSettings).not.toHaveBeenCalled();
  });

  it("stores nothing while the project's locales are not known, and answers as before", async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    const user = { ...adminWith(true), settings: { preferredLocale: 'fi' } };
    getBasicUserData.mockResolvedValue(user);
    const event = makeEvent([ADMIN_GRANT]);
    event.locals.localesKnown = false;

    const data = await runLoad(event);

    expect(updateUserSettings).not.toHaveBeenCalled();
    expect(data).toEqual({
      ...ADMITTED,
      user
    });
  });

  it('says that programs may act for the user only while the deployment allows it', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
    for (const [value, expected] of [
      ['true', true],
      ['false', false],
      [undefined, false]
    ] as const) {
      privateEnv.CONNECTED_PROGRAMS = value;
      const data = (await runLoad(makeEvent([ADMIN_GRANT]))) as { connectedProgramsEnabled: boolean };
      expect(data.connectedProgramsEnabled, `${value}`).toBe(expected);
    }
  });

  it('answers a failed read with a session left with a 503 in the reader’s language, and signs nobody out', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockRejectedValue(new Error('The read failed.'));
    isSignedOut.mockResolvedValue(false);

    const event = makeEvent([ADMIN_GRANT]);
    const thrown = await thrownBy(event);

    expect(isHttpError(thrown) && { status: thrown.status, body: thrown.body }).toEqual({
      status: 503,
      body: { status: 503, message: 'error.default' }
    });
    expect(createSessionWriter).toHaveBeenCalledExactlyOnceWith({ locals: event.locals });
    expect(isSignedOut).toHaveBeenCalledTimes(1);
  });

  it('redirects a failed read with no session left to the login page with loginFailed', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(undefined);
    isSignedOut.mockResolvedValue(true);

    const thrown = await thrownBy(makeEvent([ADMIN_GRANT]));

    expect(isRedirect(thrown) && { status: thrown.status, location: thrown.location }).toEqual({
      status: 307,
      location: LOGIN_FAILED_ROUTE
    });
  });

  it('reads user-level data whose password fact is not a boolean as a failed read', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue({ ...adminWith(true), passwordSet: undefined });
    isSignedOut.mockResolvedValue(false);

    const thrown = await thrownBy(makeEvent([ADMIN_GRANT]));

    expect(isHttpError(thrown) && thrown.status).toBe(503);
  });

  it('reaches its end with no read of url, route or any param but project', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(false));

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('gate', 'setPassword');
  });

  it('reads params.project before anything else, so a change of project reruns it', async () => {
    const event = makeEvent(null);
    let readsAtSession: Array<string> = [];
    event.locals.safeGetSession = async () => {
      readsAtSession = [...paramReads];
      return { session: null, user: null };
    };

    await thrownBy(event);
    expect(readsAtSession).toEqual(['project']);
  });

  it('reads params.project on a refused path too, and on a request that names no project', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    await runLoad(makeEvent([]));
    expect(paramReads).toEqual(['project']);
    await runLoad(makeEvent([ADMIN_GRANT], undefined, true));
    expect(paramReads).toEqual(['project']);
  });
});

describe("the Admin App's protected server load: the withheld features", () => {
  it.each([
    [
      { type: 'success', features: ['llm', 'branding'] },
      ['hide_credit', 'identity_provider', 'try_apps', 'connected_programs']
    ],
    [{ type: 'success', features: null }, []],
    [{ type: 'failure' }, []]
  ])('answers the features the plan leaves out for %j', async (outcome, withheldFeatures) => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
    getAllowedFeatures.mockResolvedValue(outcome);

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('withheldFeatures', withheldFeatures);
  });
});

describe("the Admin App's protected server load: the disabled features", () => {
  it.each([
    ['disabled', ['llm', 'connected_programs']],
    ['enabled', []],
    ['unknown', []]
  ])('answers for a feature that is %s the list %j', async (verdict, disabledFeatures) => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
    featureEnabled.mockResolvedValue(verdict);
    const event = makeEvent([ADMIN_GRANT]);

    await expect(runLoad(event)).resolves.toHaveProperty('disabledFeatures', disabledFeatures);
    for (const keyword of ['llm', 'connected_programs'])
      expect(featureEnabled).toHaveBeenCalledWith({ fetch: event.fetch, locals: event.locals }, keyword);
  });

  it('asks for none for a refused caller', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([ADMIN_GRANT], []))).resolves.toEqual({ admitted: false });
    expect(featureEnabled).not.toHaveBeenCalled();
  });
});

describe("the Admin App's protected server load: the setup", () => {
  it("says that the project's setup waits, asked with the caller's permissions", async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
    listCallerProjects.mockResolvedValue({
      type: 'success',
      projects: [{ project_id: 'proj-1', permissions: ['project.edit_structure'] }]
    });
    setupPending.mockResolvedValue(true);

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('setupPending', true);
    expect(setupPending).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      { admitted: true, permissions: ['project.edit_structure'] },
      SETUP_OPTIONS
    );
  });

  it('says that it does not wait, and logs one line, when the read throws', async () => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
    setupPending.mockRejectedValue(new Error('The read failed.'));

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('setupPending', false);
    expect(logged).toHaveBeenCalledTimes(1);
  });
});

describe("the Admin App's protected server load: the permissions", () => {
  const PERMISSIONS = ['project.edit_questions', 'project.edit_entities'];

  function admitted() {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
  }

  it("answers the caller's permissions on the request's project, not on another", async () => {
    admitted();
    listCallerProjects.mockResolvedValue({
      type: 'success',
      projects: [
        { project_id: 'proj-2', permissions: ['feedback.read'] },
        { project_id: 'proj-1', permissions: PERMISSIONS }
      ]
    });
    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('permissions', PERMISSIONS);
  });

  it.each([
    ['fails', () => listCallerProjects.mockResolvedValue({ type: 'failure' })],
    ['throws', () => listCallerProjects.mockRejectedValue(new Error('The read failed.'))]
  ])('answers null, admits the caller and logs one line when the read %s', async (_label, arrange) => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    arrange();
    admitted();
    const data = await runLoad(makeEvent([ADMIN_GRANT]));
    expect(data).toMatchObject({ admitted: true, permissions: null });
    expect(logged).toHaveBeenCalledTimes(1);
  });
});

describe("the Admin App's protected server load: the project choices", () => {
  const PROJECTS = [
    project('proj-2', 'Beta', 'archived', 'project', 'admin'),
    project('proj-1', 'Alpha', 'active', 'project', 'admin'),
    project('proj-4', 'Alpha', 'active', 'account', 'admin'),
    project('proj-3', 'Gamma', 'active', 'entity', 'editor'),
    project('proj-5', 'Delta', 'active', 'project', 'editor'),
    project('proj-6', 'Epsilon', 'suspended', 'global', 'admin'),
    project('proj-7', 'Zeta', 'active', 'entity', 'editor')
  ];

  function project(
    id: string,
    name: string,
    status: 'active' | 'suspended' | 'archived',
    scope: 'global' | 'account' | 'project' | 'entity',
    role: 'admin' | 'editor'
  ) {
    return {
      project_id: id,
      account_id: 'acc-1',
      name,
      status,
      default_locale: 'en',
      role: { scope, role },
      permissions: []
    };
  }

  function admitted() {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));
  }

  it('answers the choices of the projects the caller can administer', async () => {
    listCallerProjects.mockResolvedValue({ type: 'success', projects: PROJECTS });
    admitted();
    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('projectChoices', [
      { id: 'proj-1', name: 'Alpha', status: 'active', current: true }
    ]);
  });

  it("answers in host mode every admin-shaped project, archived ones marked, by name then id, the request's current", async () => {
    projectResolution.mockReturnValue({ mode: 'host', deploymentHosts: new Set(['central.example']) });
    listCallerProjects.mockResolvedValue({ type: 'success', projects: PROJECTS });
    admitted();

    const data = await runLoad(makeEvent([ADMIN_GRANT]));

    expect(data).toEqual({
      ...ADMITTED,
      user: adminWith(true),
      permissions: [],
      projectStatus: 'active',
      projectChoices: [
        { id: 'proj-1', name: 'Alpha', status: 'active', current: true },
        { id: 'proj-4', name: 'Alpha', status: 'active', current: false },
        { id: 'proj-2', name: 'Beta', status: 'archived', current: false },
        { id: 'proj-5', name: 'Delta', status: 'active', current: false },
        { id: 'proj-6', name: 'Epsilon', status: 'suspended', current: false }
      ]
    });
    expect(listCallerProjects).toHaveBeenCalledTimes(1);
    expect(listCallerProjects).toHaveBeenCalledWith({
      fetch: expect.any(Function),
      locals: expect.objectContaining({ projectId: 'proj-1' })
    });
  });

  it("answers in single mode only the request's project", async () => {
    projectResolution.mockReturnValue({ mode: 'single', pinnedProjectId: 'proj-1' });
    listCallerProjects.mockResolvedValue({ type: 'success', projects: PROJECTS });
    admitted();

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('projectChoices', [
      { id: 'proj-1', name: 'Alpha', status: 'active', current: true }
    ]);
  });

  it.each([
    ['a failed read', () => listCallerProjects.mockResolvedValue({ type: 'failure' })],
    ['a read that throws', () => listCallerProjects.mockRejectedValue(new Error('The read failed.'))]
  ])('answers null and logs one line for %s', async (_label, arrange) => {
    const logged = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    projectResolution.mockReturnValue({ mode: 'host', deploymentHosts: new Set(['central.example']) });
    arrange();
    admitted();

    await expect(runLoad(makeEvent([ADMIN_GRANT]))).resolves.toHaveProperty('projectChoices', null);
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('reads nothing for a refused caller or a request that names no project', async () => {
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });

    await expect(runLoad(makeEvent([ADMIN_GRANT], []))).resolves.toEqual({ admitted: false });
    await expect(runLoad(makeEvent([ADMIN_GRANT], undefined, true))).resolves.toEqual({ admitted: false });
    await expect(runLoad(makeEvent([CANDIDATE_EDITOR_GRANT]))).resolves.toEqual({
      admitted: false,
      home: 'contestant'
    });
    expect(listCallerProjects).not.toHaveBeenCalled();
  });
});

describe("the Admin App's protected server load: the project choices of three admins in host mode", () => {
  const A = { id: 'proj-a', name: 'Project A' };
  const B = { id: 'proj-b', name: 'Project B' };

  function row(of: { id: string; name: string }, scope: 'project' | 'entity', role: 'admin' | 'editor') {
    return {
      project_id: of.id,
      account_id: `acc-${of.id}`,
      name: of.name,
      status: 'active' as const,
      default_locale: 'en',
      role: { scope, role },
      permissions: []
    };
  }

  /**
   * Run the load in host mode, for a caller whose projects are `rows`, on a request for `projectId`.
   * @param rows - The caller's projects, as `listCallerProjects` answers them.
   * @param tokenGrants - The grant shapes of the caller's token.
   * @param projectId - The request's project.
   * @returns The `projectChoices` of the answer.
   */
  async function choicesOf(
    rows: Array<ReturnType<typeof row>>,
    tokenGrants: ReadonlyArray<GrantShape>,
    projectId: string
  ): Promise<unknown> {
    projectResolution.mockReturnValue({ mode: 'host', deploymentHosts: new Set(['central.example']) });
    listCallerProjects.mockReset();
    listCallerProjects.mockResolvedValue({ type: 'success', projects: rows });
    createDataWriter.mockReturnValue({ getBasicUserData, getProjectGrants, getSecondFactor, updateUserSettings });
    getBasicUserData.mockResolvedValue(adminWith(true));

    const data = await runLoad(makeEvent(tokenGrants, [ADMIN_GRANT], false, projectId));

    expect(data).toHaveProperty('admitted', true);
    expect(listCallerProjects).toHaveBeenCalledTimes(1);
    expect(listCallerProjects).toHaveBeenCalledWith({
      fetch: expect.any(Function),
      locals: expect.objectContaining({ projectId })
    });
    return (data as { projectChoices?: unknown }).projectChoices;
  }

  it('offers an admin of A who is a candidate editor in B project A alone', async () => {
    const rows = [row(B, 'entity', 'editor'), row(A, 'project', 'admin')];

    await expect(choicesOf(rows, [ADMIN_GRANT, CANDIDATE_EDITOR_GRANT], A.id)).resolves.toEqual([
      { ...A, status: 'active', current: true }
    ]);
  });

  it('offers an admin of B project B alone', async () => {
    const rows = [row(B, 'project', 'admin')];

    await expect(choicesOf(rows, [ADMIN_GRANT], B.id)).resolves.toEqual([{ ...B, status: 'active', current: true }]);
  });

  it.each([
    ['A', A.id, true, false],
    ['B', B.id, false, true]
  ])(
    'offers an admin of both projects both, by name, on a request for %s marking it current',
    async (_label, projectId, currentA, currentB) => {
      const rows = [row(B, 'project', 'admin'), row(A, 'project', 'admin')];

      await expect(choicesOf(rows, [ADMIN_GRANT], projectId)).resolves.toEqual([
        { ...A, status: 'active', current: currentA },
        { ...B, status: 'active', current: currentB }
      ]);
    }
  );
});
