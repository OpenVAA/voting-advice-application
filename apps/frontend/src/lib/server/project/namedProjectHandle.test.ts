/**
 * The named-project handle: a project the URL names becomes the request's project only for a caller whose grants on it are accepted, and a projectless protected request lands on the caller's first accepted project.
 *
 * @vitest-environment node
 */

import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN_GRANTS, CONTESTANT_GRANTS } from '#lib/auth/index.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { adminHomePath, createNamedProjectHandle, landingPath } from './namedProjectHandle';
import type { UserProject } from '@openvaa/app-shared';
import type { Redirect, RequestEvent } from '@sveltejs/kit';
import type { GrantClaim } from '#lib/auth/index.ts';
import type { HostClass } from './projectResolutionHandle';
import type { ProjectResolutionConfig } from './resolution';

const PINNED = '00000000-0000-0000-0000-000000000001';
const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';
const PROJECT_E = '00000000-0000-0000-0000-00000000000e';
const PROJECT_Z = '00000000-0000-0000-0000-00000000000f';

const SINGLE: ProjectResolutionConfig = { mode: 'single', pinnedProjectId: PINNED };
const HOST: ProjectResolutionConfig = { mode: 'host', deploymentHosts: new Set(['admin.z.test']) };

const PROTECTED_ROUTE = '/admin/[[project=uuid]]/(protected)/questions';
const LOGIN_ROUTE = '/admin/login';

function claim(scope: GrantClaim['scope'], role: GrantClaim['role']): GrantClaim {
  return { scope, role, targetType: null, targetId: null };
}

function project(
  id: string,
  name: string,
  scope: UserProject['role']['scope'],
  role: UserProject['role']['role'],
  status: UserProject['status'] = 'active'
) {
  return {
    project_id: id,
    account_id: PINNED,
    name,
    status,
    default_locale: 'en',
    role: { scope, role },
    permissions: []
  } as UserProject;
}

const GRANTS: Record<string, Array<GrantClaim>> = {
  [PROJECT_A]: [claim('project', 'admin')],
  [PROJECT_B]: [claim('entity', 'editor')]
};

type Request = {
  config?: ProjectResolutionConfig;
  routeId?: string | null;
  pathname?: string;
  search?: string;
  project?: string;
  session?: boolean;
  hostClass?: HostClass;
  projectId?: string;
  grants?: (projectId: string) => Promise<ReadonlyArray<GrantClaim> | undefined>;
  projects?: ReadonlyArray<UserProject>;
  /** The caller's projects cannot be read. */
  projectsUnreadable?: boolean;
  acceptedGrants?: Parameters<typeof createNamedProjectHandle>[0]['acceptedGrants'];
};

/** Run the handle on one request, recording the reads, what `resolve` saw and the redirect it threw, if any. */
async function run({
  config = HOST,
  routeId = PROTECTED_ROUTE,
  pathname = '/admin/questions',
  search = '',
  project: named,
  session = true,
  hostClass = config.mode === 'single' ? 'single' : 'deployment',
  projectId = config.mode === 'single' ? config.pinnedProjectId : undefined,
  grants = async (id) => GRANTS[id] ?? [],
  projects = [],
  projectsUnreadable = false,
  acceptedGrants = { deployment: ADMIN_GRANTS }
}: Request = {}) {
  const readGrants = vi.fn(async (_event: RequestEvent, id: string) => grants(id));
  const listCallerProjects = vi.fn(async () => (projectsUnreadable ? undefined : projects));
  const safeGetSession = vi.fn(async () => ({ session: session ? { access_token: 'x' } : null, user: null }));
  const handle = createNamedProjectHandle({
    config: () => config,
    acceptedGrants,
    readGrants,
    listCallerProjects
  });
  const event = {
    url: new URL(`https://admin.z.test${pathname}${search}`),
    route: { id: routeId },
    params: named === undefined ? {} : { project: named },
    locals: { hostClass, projectId, safeGetSession }
  } as unknown as RequestEvent;
  let seenProjectId: string | undefined = 'not resolved';
  const resolve = vi.fn(async (e: RequestEvent) => {
    seenProjectId = e.locals.projectId;
    return new Response('page');
  });
  let response = new Response();
  let redirected: Redirect | undefined;
  try {
    response = await handle({ event, resolve });
  } catch (error) {
    if (!isRedirect(error)) throw error;
    redirected = error;
  }
  return {
    response,
    redirected,
    resolve,
    readGrants,
    listCallerProjects,
    safeGetSession,
    seenProjectId: () => seenProjectId
  };
}

describe('the named-project handle in host mode', () => {
  it('admits a named project the caller holds an admin grant on', async () => {
    const { response, resolve, readGrants, seenProjectId } = await run({ project: PROJECT_A });
    expect(await response.text()).toBe('page');
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(seenProjectId()).toBe(PROJECT_A);
    expect(readGrants).toHaveBeenCalledWith(expect.anything(), PROJECT_A);
  });

  it('refuses with a bare 404 a named project the caller holds no admin grant on', async () => {
    for (const grants of [async () => [], async () => [claim('entity', 'editor')]]) {
      const { response, resolve } = await run({ project: PROJECT_B, grants });
      expect(response.status).toBe(404);
      expect(await response.text()).toBe('');
      expect(resolve).not.toHaveBeenCalled();
    }
  });

  it('reads the grants of the normalised id', async () => {
    const { readGrants, seenProjectId } = await run({ project: PROJECT_A.toUpperCase() });
    expect(readGrants).toHaveBeenCalledWith(expect.anything(), PROJECT_A);
    expect(seenProjectId()).toBe(PROJECT_A);
  });

  it('leaves the project unset with no session, reading no grants', async () => {
    const { resolve, readGrants, seenProjectId } = await run({ project: PROJECT_A, session: false });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(seenProjectId()).toBeUndefined();
    expect(readGrants).not.toHaveBeenCalled();
  });

  it('answers 503 when the grant read fails', async () => {
    const { response, resolve } = await run({ project: PROJECT_A, grants: async () => undefined });
    expect(response.status).toBe(503);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("redirects a projectless protected request to the caller's first admin project by name", async () => {
    const projects = [
      project(PROJECT_Z, 'Zeta', 'project', 'editor'),
      project(PROJECT_A, 'Alpha', 'project', 'admin'),
      project(PROJECT_E, 'Aardvark', 'entity', 'editor')
    ];
    const { redirected, resolve } = await run({ projects });
    expect(redirected).toMatchObject({ status: 303, location: `/admin/${PROJECT_A}/questions` });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('keeps the requested page and search string when it lands', async () => {
    const projects = [project(PROJECT_A, 'Alpha', 'project', 'admin')];
    const { redirected } = await run({ projects, pathname: '/admin/ext/overview', search: '?x=1' });
    expect(redirected?.location).toBe(`/admin/${PROJECT_A}/ext/overview?x=1`);
  });

  it("lands a program's request, which names no project, on a project with the request kept", async () => {
    const { redirected } = await run({
      projects: [project(PROJECT_A, 'Alpha', 'project', 'admin')],
      routeId: ROUTE.AdminAppPrograms,
      pathname: '/admin/programs',
      search: '?authorization_id=aB3_-9'
    });
    expect(redirected).toMatchObject({
      status: 303,
      location: `/admin/${PROJECT_A}/programs?authorization_id=aB3_-9`
    });
  });

  it('prefers a project that is not archived', async () => {
    const projects = [
      project(PROJECT_A, 'Alpha', 'project', 'admin', 'archived'),
      project(PROJECT_B, 'Beta', 'project', 'admin')
    ];
    const { redirected } = await run({ projects });
    expect(redirected?.location).toBe(`/admin/${PROJECT_B}/questions`);
  });

  it('lands on an archived project when no other is admitted', async () => {
    const projects = [
      project(PROJECT_A, 'Alpha', 'project', 'admin', 'archived'),
      project(PROJECT_B, 'Beta', 'entity', 'editor')
    ];
    const { redirected } = await run({ projects });
    expect(redirected?.location).toBe(`/admin/${PROJECT_A}/questions`);
  });

  it('orders projects of the same name by id', async () => {
    const projects = [project(PROJECT_B, 'Same', 'project', 'admin'), project(PROJECT_A, 'Same', 'global', 'admin')];
    const { redirected } = await run({ projects });
    expect(redirected?.location).toBe(`/admin/${PROJECT_A}/questions`);
  });

  it('does not loop: the landing target, naming a project the caller administers, resolves', async () => {
    const first = await run({ projects: [project(PROJECT_A, 'Alpha', 'project', 'admin')] });
    const location = first.redirected!.location;
    const second = await run({ pathname: location, project: location.split('/')[2] });
    expect(second.resolve).toHaveBeenCalledTimes(1);
    expect(second.seenProjectId()).toBe(PROJECT_A);
  });

  it.each([
    [ROUTE.AdminAppHome, '/admin'],
    [ROUTE.AdminAppUserSettings, '/admin/your-settings'],
    [ROUTE.AdminAppSecondFactor, '/admin/second-factor']
  ])('lets a projectless request for %s through when the caller has no admin project', async (routeId, pathname) => {
    for (const projects of [[], [project(PROJECT_E, 'Aardvark', 'entity', 'editor')]]) {
      const { resolve, redirected, seenProjectId } = await run({ projects, routeId, pathname });
      expect(redirected).toBeUndefined();
      expect(resolve).toHaveBeenCalledTimes(1);
      expect(seenProjectId()).toBeUndefined();
    }
  });

  it('redirects a projectless request for any other protected page to the Admin home when the caller has no admin project', async () => {
    for (const projects of [[], [project(PROJECT_E, 'Aardvark', 'entity', 'editor')]]) {
      const { resolve, redirected } = await run({ projects, search: '?x=1' });
      expect(redirected).toMatchObject({ status: 303, location: '/admin' });
      expect(resolve).not.toHaveBeenCalled();
    }
    const localised = await run({ pathname: '/fi/admin/questions' });
    expect(localised.redirected?.location).toBe('/fi/admin');
  });

  it('does not loop: the Admin home it redirects to resolves', async () => {
    const first = await run();
    const second = await run({ routeId: ROUTE.AdminAppHome, pathname: first.redirected!.location });
    expect(second.redirected).toBeUndefined();
    expect(second.resolve).toHaveBeenCalledTimes(1);
  });

  it('leaves the start page, which is not protected, alone', async () => {
    const { resolve, listCallerProjects } = await run({ routeId: ROUTE.AdminAppStart, pathname: '/admin/start' });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(listCallerProjects).not.toHaveBeenCalled();
  });

  it("answers 503 to a projectless protected request when the caller's projects cannot be read", async () => {
    const { response, resolve } = await run({ projectsUnreadable: true });
    expect(response.status).toBe(503);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('lets a projectless protected request with no session through, listing nothing', async () => {
    const { resolve, listCallerProjects } = await run({ session: false });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(listCallerProjects).not.toHaveBeenCalled();
  });

  it('leaves the login page alone', async () => {
    const { resolve, safeGetSession, listCallerProjects } = await run({
      routeId: LOGIN_ROUTE,
      pathname: '/admin/login'
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(safeGetSession).not.toHaveBeenCalled();
    expect(listCallerProjects).not.toHaveBeenCalled();
  });

  it('does nothing for a route whose hosts have no accepted grants', async () => {
    const { resolve, readGrants, seenProjectId } = await run({ project: PROJECT_B, acceptedGrants: {} });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(readGrants).not.toHaveBeenCalled();
    expect(seenProjectId()).toBeUndefined();
  });

  it('takes its accepted grants by the hosts a route is served on, so another set can be passed', async () => {
    const { response } = await run({ project: PROJECT_A, acceptedGrants: { deployment: CONTESTANT_GRANTS } });
    expect(response.status).toBe(404);
  });

  it('does nothing on a tenant host', async () => {
    const { resolve, readGrants, seenProjectId } = await run({
      project: PROJECT_B,
      hostClass: 'tenant',
      projectId: PROJECT_A
    });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(readGrants).not.toHaveBeenCalled();
    expect(seenProjectId()).toBe(PROJECT_A);
  });
});

describe('the named-project handle in single mode', () => {
  it('serves a URL naming the pinned project as if unnamed', async () => {
    const { resolve, readGrants, seenProjectId } = await run({ config: SINGLE, project: PINNED });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(seenProjectId()).toBe(PINNED);
    expect(readGrants).not.toHaveBeenCalled();
  });

  it('refuses with 404 a URL naming any other project', async () => {
    const { response, resolve } = await run({ config: SINGLE, project: PROJECT_A });
    expect(response.status).toBe(404);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('serves a URL naming no project', async () => {
    const { resolve, listCallerProjects } = await run({ config: SINGLE });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(listCallerProjects).not.toHaveBeenCalled();
  });
});

describe('landingPath', () => {
  it.each([
    ['/admin', '', `/admin/${PROJECT_A}`],
    ['/admin/', '', `/admin/${PROJECT_A}`],
    ['/admin/questions/new', '', `/admin/${PROJECT_A}/questions/new`],
    ['/admin/ext/overview', '?x=1', `/admin/${PROJECT_A}/ext/overview?x=1`],
    ['/admin/ext/people/a/b', '', `/admin/${PROJECT_A}/ext/people/a/b`],
    ['/admin', '?created=1', `/admin/${PROJECT_A}?created=1`],
    ['/fi/admin/questions', '', `/fi/admin/${PROJECT_A}/questions`],
    ['/fi/admin', '', `/fi/admin/${PROJECT_A}`],
    ['/FI/admin', '', `/fi/admin/${PROJECT_A}`],
    ['/admin//evil.example', '', `/admin/${PROJECT_A}`],
    ['/admin/..%2F..', '', `/admin/${PROJECT_A}`],
    ['/admin/../x', '', `/admin/${PROJECT_A}`],
    ['/admin/%5C%5Cevil.example', '', `/admin/${PROJECT_A}`],
    ['/admin/https:/evil.example', '', `/admin/${PROJECT_A}`],
    ['/admin/questions', '?next=//evil.example', `/admin/${PROJECT_A}`],
    ['//evil.example/admin', '', `/admin/${PROJECT_A}`],
    ['/x/admin', '', `/admin/${PROJECT_A}`],
    ['/fi/x/admin', '', `/admin/${PROJECT_A}`],
    ['/%2F%2Fevil.example/admin', '', `/admin/${PROJECT_A}`],
    ['/no-admin-segment', '', `/admin/${PROJECT_A}`],
    ['/no-admin-segment', '?x=1', `/admin/${PROJECT_A}`]
  ])('maps %s%s to %s', (pathname, search, expected) => {
    expect(landingPath(pathname, search, PROJECT_A)).toBe(expected);
  });

  it('throws for an id that is not a canonical uuid', () => {
    expect(() => landingPath('/admin', '', 'not-a-uuid')).toThrow();
  });
});

describe('adminHomePath', () => {
  it.each([
    ['/admin/questions', '/admin'],
    ['/fi/admin/questions/new', '/fi/admin'],
    ['/FI/admin', '/fi/admin'],
    ['/x/admin/questions', '/admin'],
    ['/fi/x/admin', '/admin'],
    ['//evil.example/admin', '/admin'],
    ['/no-admin-segment', '/admin']
  ])('maps %s to %s', (pathname, expected) => {
    expect(adminHomePath(pathname)).toBe(expected);
  });
});
