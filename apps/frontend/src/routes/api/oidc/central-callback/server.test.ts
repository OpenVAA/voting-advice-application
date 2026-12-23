/**
 * Tests for the central callback route: inert outside `host` mode, off a deployment host and without the server secret; a 303 relay to the tenant's callback; a bare, uncached refusal; one log line per answer.
 *
 * The real state signer and the real relay decision run; the configuration, the host lookup and the server constants are replaced.
 *
 * @vitest-environment node
 */

import { hkdfSync } from 'node:crypto';
import { log } from '@openvaa/app-shared';
import { isRedirect } from '@sveltejs/kit';
import * as jose from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOidcState, verifyOidcState } from '#lib/server/auth/oidcState.ts';
import { GET } from './+server';
import type * as OidcStateModule from '#lib/server/auth/oidcState.ts';
import type { HostProjectAnswer } from '#lib/server/project/hostProjectMemo.ts';
import type { ProjectResolutionConfig } from '#lib/server/project/resolution.ts';

const { mockServerConstants, resolution, resolve } = vi.hoisted(() => ({
  mockServerConstants: { IDENTITY_CALLBACK_SERVER_SECRET: 'test-server-secret' },
  resolution: { current: undefined as unknown },
  resolve: vi.fn()
}));

vi.mock('#lib/utils/publicEnv.ts', () => ({ env: {} }));
vi.mock('#lib/server/privateEnv.ts', () => ({ env: {} }));
vi.mock('#lib/server/constants.ts', () => ({
  get constants() {
    return mockServerConstants;
  }
}));
vi.mock('#lib/server/project/resolution.ts', () => ({ projectResolution: () => resolution.current }));
vi.mock('#lib/server/project/hostProjectMemo.ts', () => ({ hostProjects: { resolve } }));
vi.mock('#lib/server/auth/oidcState.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof OidcStateModule>();
  return { ...actual, verifyOidcState: vi.fn(actual.verifyOidcState) };
});

const SECRET = 'test-server-secret';
const PROJECT = '0b4f6a1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b';
/** The lookup's answer for a host that serves {@link PROJECT}. */
const SERVES_PROJECT: HostProjectAnswer = { type: 'project', projectId: PROJECT };
const HOST_MODE: ProjectResolutionConfig = { mode: 'host', deploymentHosts: new Set(['admin.zone']) };
const SINGLE_MODE: ProjectResolutionConfig = { mode: 'single', pinnedProjectId: PROJECT };

/** A request event for the central callback with `query`, on `origin`, with the host class `hostClass`. */
function createEvent(query: string, { hostClass = 'deployment', origin = 'https://admin.zone' } = {}) {
  const url = new URL(`${origin}/api/oidc/central-callback?${query}`);
  return {
    url,
    request: new Request(url),
    setHeaders: vi.fn(),
    locals: { hostClass, projectId: undefined }
  } as unknown as Parameters<typeof GET>[0] & { setHeaders: ReturnType<typeof vi.fn> };
}

/** Run the route, answering a thrown redirect as `{ status, location }`. */
async function run(event: Parameters<typeof GET>[0]): Promise<Response | { status: number; location: string }> {
  try {
    return await GET(event);
  } catch (thrown) {
    if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
    throw thrown;
  }
}

/** A state signed with the server's secret for a tenant origin. */
function stateFor(origin = 'https://t1.zone', secret = SECRET): Promise<string> {
  return signOidcState(secret, { origin, projectId: PROJECT });
}

let info: ReturnType<typeof vi.spyOn>;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resolution.current = HOST_MODE;
  mockServerConstants.IDENTITY_CALLBACK_SERVER_SECRET = SECRET;
  resolve.mockReset();
  resolve.mockImplementation(async (): Promise<HostProjectAnswer> => SERVES_PROJECT);
  vi.mocked(verifyOidcState).mockClear();
  info = vi.spyOn(log, 'info').mockImplementation(() => undefined);
  warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Assert a bare 404 that read no state and looked up no host. */
function expectInert(response: Response | { status: number; location: string }): void {
  expect(response).toBeInstanceOf(Response);
  expect((response as Response).status).toBe(404);
  expect(verifyOidcState).not.toHaveBeenCalled();
  expect(resolve).not.toHaveBeenCalled();
}

describe('GET /api/oidc/central-callback', () => {
  describe('answers 404', () => {
    it('in single mode, whatever the query', async () => {
      resolution.current = SINGLE_MODE;
      expectInert(await run(createEvent(`code=C&state=${await stateFor()}`, { hostClass: 'single' })));
    });

    it('on a tenant host in host mode', async () => {
      expectInert(await run(createEvent(`code=C&state=${await stateFor()}`, { hostClass: 'tenant' })));
    });

    it.each(['', '   '])('with the server secret %j, before the state is read', async (secret) => {
      mockServerConstants.IDENTITY_CALLBACK_SERVER_SECRET = secret;
      expectInert(await run(createEvent('code=C&state=anything')));
    });

    it('with an empty server secret, for a state signed under the key derived from the empty string', async () => {
      mockServerConstants.IDENTITY_CALLBACK_SERVER_SECRET = '';
      const key = new Uint8Array(hkdfSync('sha256', '', 'openvaa', 'oidc-state/v1', 32));
      const state = await new jose.SignJWT({ v: 1, o: 'https://t1.zone', p: PROJECT, f: 'AAAAAAAAAAAAAAAAAAAAAA' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('600s')
        .sign(key);
      expectInert(await run(createEvent(`code=C&state=${state}`)));
    });
  });

  describe('on the central host in host mode', () => {
    it('relays a valid state with 303 to the tenant’s callback, uncached, and logs the relay', async () => {
      const state = await stateFor();
      const event = createEvent(`code=C&state=${state}&error_description=x`);
      expect(await run(event)).toEqual({
        status: 303,
        location: `https://t1.zone/api/oidc/callback?code=C&state=${state}`
      });
      expect(event.setHeaders).toHaveBeenCalledWith({ 'cache-control': 'no-store' });
      expect(resolve).toHaveBeenCalledWith('t1.zone');
      expect(info).toHaveBeenCalledTimes(1);
      expect(info.mock.calls[0][1]).toEqual({
        outcome: 'relay',
        host: 'admin.zone',
        returnHost: 't1.zone',
        project: PROJECT
      });
      expect(warn).not.toHaveBeenCalled();
    });

    it('verifies with the server secret and admits an expired state', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
      const state = await stateFor();
      vi.setSystemTime(new Date('2026-12-20T11:00:00Z'));
      const response = await run(createEvent(`code=C&state=${state}`));
      expect(response).toMatchObject({ status: 303 });
      expect(verifyOidcState).toHaveBeenCalledWith(SECRET, state, { allowExpired: true });
    });

    it.each<[string, number, string, () => Promise<string>, HostProjectAnswer]>([
      [
        'a state signed with another secret',
        400,
        'signature',
        () => stateFor('https://t1.zone', 'another-secret'),
        SERVES_PROJECT
      ],
      ['an origin on another port', 400, 'origin-shape', () => stateFor('https://t1.zone:8443'), SERVES_PROJECT],
      [
        'the deployment host as the return host',
        400,
        'not-deployment-host',
        () => stateFor('https://admin.zone'),
        SERVES_PROJECT
      ],
      ['an unreadable host lookup', 503, 'host-lookup', () => stateFor(), { type: 'unavailable' }],
      ['a host that serves no project', 400, 'host-project', () => stateFor(), { type: 'none' }]
    ])('refuses %s with a bare, uncached %i (%s) and logs it', async (_label, status, reason, makeState, answer) => {
      resolve.mockImplementation(async () => answer);
      const response = await run(createEvent(`code=C&state=${await makeState()}`));
      expect(response).toBeInstanceOf(Response);
      const refused = response as Response;
      expect(refused.status).toBe(status);
      expect(refused.headers.get('cache-control')).toBe('no-store');
      expect(refused.headers.get('location')).toBeNull();
      expect(await refused.text()).toBe('');
      expect(warn).toHaveBeenCalledTimes(1);
      const fields = warn.mock.calls[0][1] as Record<string, unknown>;
      expect(fields).toMatchObject({ outcome: 'refuse', reason, status, host: 'admin.zone' });
      if (reason === 'signature') expect(fields).not.toHaveProperty('project');
      else expect(fields.project).toBe(PROJECT);
      expect(info).not.toHaveBeenCalled();
    });

    it('refuses a request with no state as signature', async () => {
      const response = (await run(createEvent('code=C'))) as Response;
      expect(response.status).toBe(400);
      expect(warn.mock.calls[0][1]).toMatchObject({ reason: 'signature', host: 'admin.zone' });
    });
  });
});
