/**
 * Tests for the origins of the two apps, in both project-resolution modes.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRoute } from '#lib/routes/index.ts';
import { adminAppHost, adminAppHref, contestantAppOrigin, redirectToAdminApp } from './appOrigins';
import type { ProjectResolutionConfig } from '#lib/server/project/resolution.ts';

const PROJECT = '00000000-0000-4000-8000-00000000000a';
const ENTITY = '11111111-1111-4111-8111-111111111111';

const mocks = vi.hoisted(() => ({ resolution: { mode: 'single' } as unknown }));

vi.mock('#lib/server/project/resolution.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  projectResolution: () => mocks.resolution
}));

const HOST_MODE: ProjectResolutionConfig = {
  mode: 'host',
  deploymentHosts: new Set(['admin.zone.example', 'other.example'])
};

/** A load's event whose URL may be read inside `untrack` only. */
function eventAt(href: string, projectId: string | undefined = PROJECT) {
  let untracked = false;
  const url = new Proxy(new URL(href), {
    get(target, prop) {
      if (!untracked) throw new Error(`url.${String(prop)} was read tracked`);
      return Reflect.get(target, prop, target);
    }
  });
  return {
    url,
    locals: { projectId },
    untrack: <TValue>(fn: () => TValue): TValue => {
      untracked = true;
      try {
        return fn();
      } finally {
        untracked = false;
      }
    }
  };
}

beforeEach(() => {
  mocks.resolution = { mode: 'single', pinnedProjectId: PROJECT };
});

describe('adminAppHost', () => {
  it.each([
    ['single', { mode: 'single', pinnedProjectId: PROJECT }],
    ['unusable', { mode: 'unusable', variables: [], message: '' }]
  ])('answers no other host in the %s mode', (_, resolution) => {
    mocks.resolution = resolution;
    expect(adminAppHost(eventAt('https://vaa.example/contestant'))).toBeUndefined();
  });

  it.each([
    ['https://t1.zone.example/contestant', 'https://admin.zone.example'],
    ['http://t1.zone.example:5173/contestant', 'http://admin.zone.example:5173']
  ])("answers the central host with the request's scheme and port, and the project, for %s", (href, origin) => {
    mocks.resolution = HOST_MODE;
    expect(adminAppHost(eventAt(href))).toEqual({ origin, project: PROJECT });
  });

  it('answers no other host for a request with no project', () => {
    mocks.resolution = HOST_MODE;
    expect(adminAppHost({ ...eventAt('https://admin.zone.example/admin'), locals: { projectId: undefined } })).toBe(
      undefined
    );
  });
});

describe('adminAppHref and redirectToAdminApp', () => {
  const options = { route: 'AdminAppContestant', locale: 'en', entityType: 'candidate', entityId: ENTITY } as const;
  const HOST = { origin: 'https://admin.zone.example', project: PROJECT };

  function redirectOf(host?: typeof HOST): unknown {
    try {
      return redirectToAdminApp(303, host, options);
    } catch (e) {
      return e;
    }
  }

  it('are the path of the route with no other host', () => {
    expect(adminAppHref(undefined, options)).toBe(buildRoute(options));
    expect(redirectOf()).toMatchObject({ status: 303, location: buildRoute(options) });
  });

  it('are on the other host with the project named in the path', () => {
    const location = `https://admin.zone.example/admin/${PROJECT}/contestants/candidate/${ENTITY}`;
    expect(adminAppHref(HOST, options)).toBe(location);
    expect(redirectOf(HOST)).toMatchObject({ status: 303, location });
  });
});

describe('contestantAppOrigin', () => {
  const event = eventAt('http://admin.zone.example:5173/admin');

  it('is empty in single mode, and reads no host', async () => {
    const readHost = vi.fn();
    await expect(contestantAppOrigin(event, readHost)).resolves.toBe('');
    expect(readHost).not.toHaveBeenCalled();
  });

  it("is the project host's origin in host mode", async () => {
    mocks.resolution = HOST_MODE;
    await expect(contestantAppOrigin(event, async () => ({ type: 'success', host: 't1.zone.example' }))).resolves.toBe(
      'http://t1.zone.example:5173'
    );
  });

  it.each([
    ['the project has no host', { type: 'success', host: null }],
    ['the read failed', { type: 'failure' }]
  ] as const)('is null when %s', async (_, read) => {
    mocks.resolution = HOST_MODE;
    await expect(contestantAppOrigin(event, async () => read)).resolves.toBeNull();
  });

  it.each(['evil.example/x', 'a@b.example', 'b.example:80', 'https://b.example', 'B.example', ''])(
    'is null, and logged, for the malformed host %j',
    async (host) => {
      mocks.resolution = HOST_MODE;
      const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
      await expect(contestantAppOrigin(event, async () => ({ type: 'success', host }))).resolves.toBeNull();
      expect(error).toHaveBeenCalledTimes(1);
      error.mockRestore();
    }
  );
});
