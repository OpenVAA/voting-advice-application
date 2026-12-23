/**
 * Tests for the central relay's decision: each refusal, the relay and the parameters it carries, and, for every check, the case it refuses seen relaying once that check is removed from the list.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { CENTRAL_RELAY_CHECKS, decideCentralRelay } from './centralRelay';
import { signOidcState } from './oidcState';
import type { HostProjectAnswer } from '#lib/server/project/hostProjectMemo.ts';
import type { CentralRelayCheckName, CentralRelayInput } from './centralRelay';
import type { OidcStateClaims } from './oidcState';

const PROJECT = '0b4f6a1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b';
const OTHER_PROJECT = '7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f';
/** The lookup's answer for a host that serves {@link PROJECT}. */
const SERVES_PROJECT: HostProjectAnswer = { type: 'project', projectId: PROJECT };
/** The lookup's answer for a host that serves {@link OTHER_PROJECT}. */
const SERVES_OTHER: HostProjectAnswer = { type: 'project', projectId: OTHER_PROJECT };
const CENTRAL = 'https://admin.zone';
const DEPLOYMENT_HOSTS: ReadonlySet<string> = new Set(['admin.zone']);
const STATE = 'the-state';

/** The claims a verified state carries, for an origin. */
function claims(origin: string, projectId = PROJECT): OidcStateClaims {
  return { origin, projectId, flowId: 'AAAAAAAAAAAAAAAAAAAAAA' };
}

/** A decision input: a request to the central callback with `query`, a `verify` that answers `verified` and a `resolveHost` that answers `answer`. */
function input({
  query = `code=C&state=${STATE}`,
  verified = { ok: true, claims: claims('https://t1.zone'), expired: false },
  answer = SERVES_PROJECT,
  requestOrigin = CENTRAL
}: {
  query?: string;
  verified?: Awaited<ReturnType<CentralRelayInput['verify']>>;
  answer?: HostProjectAnswer;
  requestOrigin?: string;
} = {}): CentralRelayInput & { resolveHost: ReturnType<typeof vi.fn>; verify: ReturnType<typeof vi.fn> } {
  return {
    requestUrl: new URL(`${requestOrigin}/api/oidc/central-callback?${query}`),
    deploymentHosts: DEPLOYMENT_HOSTS,
    verify: vi.fn(async () => verified),
    resolveHost: vi.fn(async () => answer)
  };
}

/** The checks with one removed. */
function without(name: CentralRelayCheckName): ReadonlyArray<CentralRelayCheckName> {
  return CENTRAL_RELAY_CHECKS.filter((check) => check !== name);
}

describe('decideCentralRelay', () => {
  it('lists the five checks in order', () => {
    expect(CENTRAL_RELAY_CHECKS).toEqual([
      'signature',
      'origin-shape',
      'not-deployment-host',
      'host-lookup',
      'host-project'
    ]);
  });

  describe('refuses', () => {
    it('a state that does not verify, 400 signature', async () => {
      const relayInput = input({ verified: { ok: false } });
      expect(await decideCentralRelay(relayInput)).toEqual({ kind: 'refuse', status: 400, reason: 'signature' });
      expect(relayInput.resolveHost).not.toHaveBeenCalled();
    });

    it('a request with no state, 400 signature, without verifying anything', async () => {
      const relayInput = input({ query: 'code=C' });
      expect(await decideCentralRelay(relayInput)).toMatchObject({ kind: 'refuse', status: 400, reason: 'signature' });
      expect(relayInput.verify).not.toHaveBeenCalled();
    });

    it.each([
      ['a port other than the request’s', 'https://t1.zone:8443', CENTRAL],
      ['a scheme other than the request’s', 'http://t1.zone', CENTRAL],
      ['https where the request is http', 'https://t1.zone', 'http://admin.zone'],
      ['credentials', 'https://user:pass@t1.zone', CENTRAL],
      ['a user name alone', 'https://user@t1.zone', CENTRAL],
      ['a path', 'https://t1.zone/x', CENTRAL],
      ['a query', 'https://t1.zone/?a=1', CENTRAL],
      ['a fragment', 'https://t1.zone/#a', CENTRAL],
      ['an unparseable origin', 'not a url', CENTRAL]
    ])('an origin with %s, 400 origin-shape', async (_label, origin, requestOrigin) => {
      const relayInput = input({ verified: { ok: true, claims: claims(origin), expired: false }, requestOrigin });
      expect(await decideCentralRelay(relayInput)).toMatchObject({
        kind: 'refuse',
        status: 400,
        reason: 'origin-shape',
        projectId: PROJECT
      });
      expect(relayInput.resolveHost).not.toHaveBeenCalled();
    });

    it.each(['https://admin.zone', 'https://ADMIN.zone.'])(
      'a deployment host %s, 400 not-deployment-host',
      async (origin) => {
        const relayInput = input({ verified: { ok: true, claims: claims(origin), expired: false } });
        expect(await decideCentralRelay(relayInput)).toEqual({
          kind: 'refuse',
          status: 400,
          reason: 'not-deployment-host',
          host: 'admin.zone',
          projectId: PROJECT
        });
        expect(relayInput.resolveHost).not.toHaveBeenCalled();
      }
    );

    it('an unreadable host lookup, 503 host-lookup', async () => {
      expect(await decideCentralRelay(input({ answer: { type: 'unavailable' } }))).toEqual({
        kind: 'refuse',
        status: 503,
        reason: 'host-lookup',
        host: 't1.zone',
        projectId: PROJECT
      });
    });

    it('a host that serves no project, 400 host-project', async () => {
      expect(await decideCentralRelay(input({ answer: { type: 'none' } }))).toEqual({
        kind: 'refuse',
        status: 400,
        reason: 'host-project',
        host: 't1.zone',
        projectId: PROJECT
      });
    });

    it('a host that serves another project, 400 host-project', async () => {
      expect(await decideCentralRelay(input({ answer: SERVES_OTHER }))).toMatchObject({
        kind: 'refuse',
        status: 400,
        reason: 'host-project'
      });
    });
  });

  describe('relays', () => {
    it('a verified state to its tenant’s callback with the code and the state', async () => {
      const relayInput = input();
      expect(await decideCentralRelay(relayInput)).toEqual({
        kind: 'relay',
        location: `https://t1.zone/api/oidc/callback?code=C&state=${STATE}`,
        host: 't1.zone',
        projectId: PROJECT
      });
      expect(relayInput.verify).toHaveBeenCalledWith(STATE);
      expect(relayInput.resolveHost).toHaveBeenCalledWith('t1.zone');
    });

    it('only the error and the state of a provider error, never its description or another parameter', async () => {
      const decision = await decideCentralRelay(
        input({ query: `error=access_denied&error_description=x&foo=1&state=${STATE}` })
      );
      expect(decision).toMatchObject({ kind: 'relay' });
      const location = new URL((decision as { location: string }).location);
      expect([...location.searchParams.keys()].sort()).toEqual(['error', 'state']);
      expect(location.searchParams.get('error')).toBe('access_denied');
      expect(location.searchParams.get('state')).toBe(STATE);
    });

    it('to the normalised host', async () => {
      const relayInput = input({ verified: { ok: true, claims: claims('https://T1.Zone.'), expired: false } });
      expect(await decideCentralRelay(relayInput)).toMatchObject({
        kind: 'relay',
        location: `https://t1.zone/api/oidc/callback?code=C&state=${STATE}`,
        host: 't1.zone'
      });
      expect(relayInput.resolveHost).toHaveBeenCalledWith('t1.zone');
    });

    it('with the request’s own port when the origin carries the same one', async () => {
      const decision = await decideCentralRelay(
        input({
          verified: { ok: true, claims: claims('http://e2e.localhost:5173'), expired: false },
          requestOrigin: 'http://admin.localhost:5173'
        })
      );
      expect(decision).toMatchObject({
        kind: 'relay',
        location: `http://e2e.localhost:5173/api/oidc/callback?code=C&state=${STATE}`,
        host: 'e2e.localhost'
      });
    });

    it('an expired but authentic state', async () => {
      expect(
        await decideCentralRelay(input({ verified: { ok: true, claims: claims('https://t1.zone'), expired: true } }))
      ).toMatchObject({ kind: 'relay', host: 't1.zone' });
    });
  });

  describe('with one check removed, the case that check refuses', () => {
    it('signature off: a state that does not verify relays on its decoded claims', async () => {
      const forged = await signOidcState('another-secret', { origin: 'https://t1.zone', projectId: PROJECT });
      const relayInput = input({ query: `code=C&state=${forged}`, verified: { ok: false } });
      expect(await decideCentralRelay(relayInput)).toMatchObject({ kind: 'refuse', reason: 'signature' });
      const decision = await decideCentralRelay(relayInput, without('signature'));
      expect(decision).toMatchObject({ kind: 'relay', host: 't1.zone', projectId: PROJECT });
      expect((decision as { location: string }).location.startsWith('https://t1.zone/api/oidc/callback?')).toBe(true);
    });

    it('origin-shape off: another port relays to the rebuilt origin with that port', async () => {
      const relayInput = input({ verified: { ok: true, claims: claims('https://t1.zone:8443'), expired: false } });
      expect(await decideCentralRelay(relayInput)).toMatchObject({ kind: 'refuse', reason: 'origin-shape' });
      expect(await decideCentralRelay(relayInput, without('origin-shape'))).toMatchObject({
        kind: 'relay',
        location: `https://t1.zone:8443/api/oidc/callback?code=C&state=${STATE}`
      });
      expect(relayInput.resolveHost).toHaveBeenCalledWith('t1.zone');
    });

    it('not-deployment-host off: the deployment host relays when the lookup names the project', async () => {
      const relayInput = input({ verified: { ok: true, claims: claims('https://admin.zone'), expired: false } });
      expect(await decideCentralRelay(relayInput)).toMatchObject({ kind: 'refuse', reason: 'not-deployment-host' });
      expect(await decideCentralRelay(relayInput, without('not-deployment-host'))).toMatchObject({
        kind: 'relay',
        location: `https://admin.zone/api/oidc/callback?code=C&state=${STATE}`
      });
      expect(relayInput.resolveHost).toHaveBeenCalledWith('admin.zone');
    });

    it.each<[string, HostProjectAnswer]>([
      ['another project', SERVES_OTHER],
      ['no project', { type: 'none' }]
    ])('host-project off: a host that serves %s relays', async (_label, answer) => {
      const relayInput = input({ answer });
      expect(await decideCentralRelay(relayInput)).toMatchObject({ kind: 'refuse', reason: 'host-project' });
      expect(await decideCentralRelay(relayInput, without('host-project'))).toMatchObject({
        kind: 'relay',
        location: `https://t1.zone/api/oidc/callback?code=C&state=${STATE}`
      });
    });

    it('host-lookup off: an unreadable lookup is refused 400 by host-project instead of 503, so the redirect stays closed', async () => {
      const relayInput = input({ answer: { type: 'unavailable' } });
      expect(await decideCentralRelay(relayInput)).toMatchObject({
        kind: 'refuse',
        status: 503,
        reason: 'host-lookup'
      });
      expect(await decideCentralRelay(relayInput, without('host-lookup'))).toMatchObject({
        kind: 'refuse',
        status: 400,
        reason: 'host-project'
      });
    });
  });
});
