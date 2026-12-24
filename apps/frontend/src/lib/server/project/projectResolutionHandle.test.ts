/**
 * The project-resolution handle: one decision per request on which project it is served for and whether its host serves its route, in `single` mode, in `host` mode and under an unusable configuration.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHostProjectSource } from './hostProjectMemo';
import { createProjectResolutionHandle } from './projectResolutionHandle';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { HostProjectAnswer } from './hostProjectMemo';
import type { ProjectResolutionConfig, ProjectResolutionUnusable } from './resolution';

const PINNED = '00000000-0000-0000-0000-000000000001';
const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

const SINGLE: ProjectResolutionConfig = { mode: 'single', pinnedProjectId: PINNED };
const HOST: ProjectResolutionConfig = { mode: 'host', deploymentHosts: new Set(['admin.z.test']) };
const UNUSABLE: ProjectResolutionUnusable = {
  mode: 'unusable',
  variables: ['PUBLIC_PROJECT_ID'],
  message: 'PUBLIC_PROJECT_ID is required but not set. Set PUBLIC_PROJECT_ID in the repo-root `.env`.'
};

const LOOKUP: Record<string, HostProjectAnswer> = {
  'a.z.test': { type: 'project', projectId: PROJECT_A },
  'b.z.test': { type: 'project', projectId: PROJECT_B },
  'down.z.test': { type: 'unavailable' }
};

/** The members of `locals` the handle sets. */
type ResolvedLocals = Pick<App.Locals, 'projectId' | 'hostClass'>;

/**
 * A request event whose `locals` throws on any access other than to the two members the handle sets, so a test fails if the handle touches the session or anything else.
 */
function makeEvent(host: string, routeId: string | null): { event: RequestEvent; locals: Partial<ResolvedLocals> } {
  const store: Partial<ResolvedLocals> = {};
  const allowed = new Set<PropertyKey>(['projectId', 'hostClass']);
  const locals = new Proxy(store, {
    get(target, key) {
      if (!allowed.has(key)) throw new Error(`locals.${String(key)} was read`);
      return target[key as keyof ResolvedLocals];
    },
    set(target, key, value) {
      if (!allowed.has(key)) throw new Error(`locals.${String(key)} was written`);
      (target as Record<PropertyKey, unknown>)[key] = value;
      return true;
    }
  });
  const event = {
    url: new URL(`https://${host}/some/path`),
    route: { id: routeId },
    locals
  } as unknown as RequestEvent;
  return { event, locals: store };
}

/** A handle over a fixed configuration and the fake lookup, with spies on both. */
function makeHandle(config: ProjectResolutionConfig | ProjectResolutionUnusable) {
  const hostProject = vi.fn(async (host: string): Promise<HostProjectAnswer> => LOOKUP[host] ?? { type: 'none' });
  const handle = createProjectResolutionHandle({ config: () => config, hostProject });
  return { handle, hostProject };
}

/** Run a handle on one request, recording what `resolve` saw. */
async function run(handle: Handle, host: string, routeId: string | null) {
  const { event, locals } = makeEvent(host, routeId);
  const seen: Array<ResolvedLocals> = [];
  const resolve = vi.fn(async (e: RequestEvent) => {
    seen.push({ projectId: e.locals.projectId, hostClass: e.locals.hostClass });
    return new Response('page');
  });
  const response = await handle({ event, resolve });
  return { response, resolve, seen, locals };
}

/** Assert a bare refusal: the status, no body and no call to `resolve`. */
function expectRefused(result: Awaited<ReturnType<typeof run>>, status: number): void {
  expect(result.response.status).toBe(status);
  expect(result.response.body).toBeNull();
  expect(result.resolve).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createProjectResolutionHandle in single mode', () => {
  it.each(['/(voters)', '/admin/login', '/api/health', '/new-root', null])(
    'serves %s with the pinned project and looks up no host',
    async (routeId) => {
      const { handle, hostProject } = makeHandle(SINGLE);
      const result = await run(handle, 'anything.example', routeId);
      expect(result.resolve).toHaveBeenCalledTimes(1);
      expect(result.seen).toEqual([{ projectId: PINNED, hostClass: 'single' }]);
      expect(hostProject).not.toHaveBeenCalled();
    }
  );
});

describe('createProjectResolutionHandle in host mode', () => {
  it.each([
    ['a.z.test', '/(voters)/(located)/results', PROJECT_A],
    ['a.z.test.:8443', '/(voters)/(located)/results', PROJECT_A],
    ['a.z.test', '/auth/confirm', PROJECT_A],
    ['b.z.test', '/contestant/login', PROJECT_B],
    ['a.z.test', null, PROJECT_A]
  ])('serves %s %s with its own project', async (host, routeId, project) => {
    const { handle } = makeHandle(HOST);
    const result = await run(handle, host, routeId);
    expect(result.resolve).toHaveBeenCalledTimes(1);
    expect(result.seen).toEqual([{ projectId: project, hostClass: 'tenant' }]);
  });

  it.each(['/admin/[[project=uuid]]/(protected)/questions', '/admin/login', '/api/admin/jobs', '/new-root'])(
    'refuses %s on a tenant host with a bare 404',
    async (routeId) => {
      const { handle } = makeHandle(HOST);
      expectRefused(await run(handle, 'a.z.test', routeId), 404);
    }
  );

  it.each([
    '/admin/login',
    '/admin/[[project=uuid]]/(protected)/questions',
    '/api/auth/callback',
    '/auth/confirm',
    null
  ])('serves %s on a deployment host with no project and no lookup', async (routeId) => {
    const { handle, hostProject } = makeHandle(HOST);
    const result = await run(handle, 'admin.z.test', routeId);
    expect(result.seen).toEqual([{ projectId: undefined, hostClass: 'deployment' }]);
    expect(hostProject).not.toHaveBeenCalled();
  });

  it('recognises a deployment host reached with a port', async () => {
    const { handle, hostProject } = makeHandle(HOST);
    const result = await run(handle, 'admin.z.test:5173', '/admin/login');
    expect(result.seen).toEqual([{ projectId: undefined, hostClass: 'deployment' }]);
    expect(hostProject).not.toHaveBeenCalled();
  });

  it.each(['/(voters)', '/contestant/login', '/api/contestant/identity-provider', '/new-root'])(
    'refuses %s on a deployment host with a bare 404',
    async (routeId) => {
      const { handle } = makeHandle(HOST);
      expectRefused(await run(handle, 'admin.z.test', routeId), 404);
    }
  );

  it('refuses every route but the health check on a host that serves no project with a bare 404 and reads no other local', async () => {
    const { handle } = makeHandle(HOST);
    for (const routeId of ['/(voters)', '/admin/login', '/auth/confirm', '/api/auth/callback', '/new-root', null]) {
      expectRefused(await run(handle, 'unknown.z.test', routeId), 404);
    }
  });

  it('answers 503 when the host could not be looked up', async () => {
    const { handle } = makeHandle(HOST);
    expectRefused(await run(handle, 'down.z.test', '/(voters)'), 503);
  });

  it('serves the health check on any host with no lookup and no project', async () => {
    const { handle, hostProject } = makeHandle(HOST);
    for (const host of ['unknown.z.test', 'admin.z.test', '10.0.1.17:3000']) {
      const result = await run(handle, host, '/api/health');
      expect(result.seen).toEqual([{ projectId: undefined, hostClass: 'unresolved' }]);
    }
    expect(hostProject).not.toHaveBeenCalled();
  });

  it('serves each of two concurrent requests its own host project when the lookups settle out of order', async () => {
    const reads: Record<string, (value: string | null) => void> = {};
    const read = vi.fn(
      (host: string) =>
        new Promise<string | null>((resolve) => {
          reads[host] = resolve;
        })
    );
    const source = createHostProjectSource({ read });
    const handle = createProjectResolutionHandle({
      config: () => HOST,
      hostProject: (host) => source.resolve(host)
    });

    const first = run(handle, 'a.z.test', '/(voters)');
    const second = run(handle, 'b.z.test', '/(voters)');
    for (let i = 0; i < 20 && Object.keys(reads).length < 2; i++) await Promise.resolve();
    reads['b.z.test'](PROJECT_B);
    await second;
    reads['a.z.test'](PROJECT_A);

    expect((await first).seen).toEqual([{ projectId: PROJECT_A, hostClass: 'tenant' }]);
    expect((await second).seen).toEqual([{ projectId: PROJECT_B, hostClass: 'tenant' }]);
  });
});

describe('createProjectResolutionHandle with an unusable configuration', () => {
  it('fails a request with the message naming the variable and the remedy', async () => {
    const { handle } = makeHandle(UNUSABLE);
    await expect(run(handle, 'localhost:5173', '/(voters)')).rejects.toThrow(UNUSABLE.message);
  });

  it('still serves the health check, with no project', async () => {
    const { handle } = makeHandle(UNUSABLE);
    const result = await run(handle, 'localhost:5173', '/api/health');
    expect(result.seen).toEqual([{ projectId: undefined, hostClass: 'unresolved' }]);
  });
});
