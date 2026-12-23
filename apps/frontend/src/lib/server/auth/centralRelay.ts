/**
 * The central relay's decision: whether the identity provider's return to the central host is sent on to the tenant host its state names, and where. See phase 272.
 *
 * The query is attacker-controlled, so the return target is rebuilt from checked parts and never taken from the raw state. The decision is a list of named checks run in order. This module reads no environment and does no network work: the caller passes the state verifier and the host lookup.
 */

import { ROUTE } from '#lib/routes/index.ts';
import { siblingOrigin } from '#lib/server/project/appOrigins.ts';
import { normaliseHost } from '#lib/server/project/hostName.ts';
import { isBareOrigin } from './oidcState';
import type { HostProjectAnswer } from '#lib/server/project/hostProjectMemo.ts';
import type { OidcStateVerification } from './oidcState';

/**
 * The checks, in the order they run:
 *
 * - `signature`: the state verifies under the server's secret; an expired but authentic state passes, so the tenant can show its own error screen for it.
 * - `origin-shape`: the state's origin is a bare origin with the request's own scheme and port.
 * - `not-deployment-host`: the origin's host is not one of the deployment's own.
 * - `host-lookup`: the project the host serves could be read; otherwise 503.
 * - `host-project`: the host serves the state's project.
 */
export type CentralRelayCheckName =
  'signature' | 'origin-shape' | 'not-deployment-host' | 'host-lookup' | 'host-project';

/** What the decision reads. */
export type CentralRelayInput = {
  /** The central request's own URL: its scheme, port and query. */
  requestUrl: URL;
  /** The deployment's own hosts, normalised. */
  deploymentHosts: ReadonlySet<string>;
  /** Verify a state; an expired but authentic state answers `ok: true`. */
  verify: (state: string) => Promise<OidcStateVerification>;
  /** The project a normalised host serves. */
  resolveHost: (host: string) => Promise<HostProjectAnswer>;
};

/** The decision: a relay to the tenant's callback, or a refusal naming the check that refused. `host` is the return host once known; `projectId` is the state's once it verified. */
export type CentralRelayDecision =
  | { kind: 'relay'; location: string; host: string; projectId: string }
  | { kind: 'refuse'; status: 400 | 503; reason: CentralRelayCheckName; host?: string; projectId?: string };

/**
 * Decide the central relay of one request.
 * @param input - The request URL, the deployment's hosts, the state verifier and the host lookup.
 * @returns The relay, or the refusal of the first check that failed.
 */
export async function decideCentralRelay({
  requestUrl,
  deploymentHosts,
  verify,
  resolveHost
}: CentralRelayInput): Promise<CentralRelayDecision> {
  const state = requestUrl.searchParams.get('state');
  const verification = state ? await verify(state) : { ok: false as const };
  if (!verification.ok) return { kind: 'refuse', status: 400, reason: 'signature' };
  const { origin, projectId } = verification.claims;

  if (!isBareOrigin(origin)) return { kind: 'refuse', status: 400, reason: 'origin-shape', projectId };
  const target = new URL(origin);
  if (target.protocol !== requestUrl.protocol || target.port !== requestUrl.port)
    return { kind: 'refuse', status: 400, reason: 'origin-shape', projectId };

  const host = normaliseHost(target.host);
  if (deploymentHosts.has(host)) return { kind: 'refuse', status: 400, reason: 'not-deployment-host', host, projectId };

  const served = await resolveHost(host);
  if (served.type === 'unavailable') return { kind: 'refuse', status: 503, reason: 'host-lookup', host, projectId };
  if (served.type !== 'project' || served.projectId !== projectId)
    return { kind: 'refuse', status: 400, reason: 'host-project', host, projectId };

  const location = new URL(ROUTE.ContestantAppIdentityProviderCallback, siblingOrigin(target, host));
  for (const name of RELAYED_PARAMETERS) {
    const value = requestUrl.searchParams.get(name);
    if (value !== null) location.searchParams.set(name, value);
  }
  return { kind: 'relay', location: location.href, host, projectId };
}

/** The only parameters of the provider's return that travel to the tenant. A provider's `error_description` is free text it chose, so it is never relayed. */
const RELAYED_PARAMETERS = ['code', 'state', 'error'] as const;
