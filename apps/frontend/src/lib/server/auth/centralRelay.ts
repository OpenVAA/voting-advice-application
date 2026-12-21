/**
 * The central relay's decision: whether the identity provider's return to the central host is sent on to the tenant host its state names, and where. See phase 272.
 *
 * The query is attacker-controlled, so the return target is rebuilt from checked parts and never taken from the raw state. The decision is a list of named checks run in order; a caller may pass a shorter list, which the tests do to show that each check is the one that refuses its case. This module reads no environment and does no network work: the caller passes the state verifier and the host lookup.
 */

import * as jose from 'jose';
import { ROUTE } from '#lib/routes/index.ts';
import { normaliseHost } from '#lib/server/project/hostName.ts';
import type { HostProjectAnswer } from '#lib/server/project/hostProjectMemo.ts';
import type { OidcStateClaims, OidcStateVerification } from './oidcState';

/** The checks, in the order they run. */
export type CentralRelayCheckName =
  'signature' | 'origin-shape' | 'not-deployment-host' | 'host-lookup' | 'host-project';

/**
 * Every check, in order:
 *
 * - `signature`: the state verifies under the server's secret; an expired but authentic state passes, so the tenant can show its own error screen for it.
 * - `origin-shape`: the state's origin has the request's own scheme and port and no credentials, path, query or fragment.
 * - `not-deployment-host`: the origin's host is not one of the deployment's own.
 * - `host-lookup`: the project the host serves could be read; otherwise 503.
 * - `host-project`: the host serves the state's project.
 */
export const CENTRAL_RELAY_CHECKS: ReadonlyArray<CentralRelayCheckName> = Object.freeze([
  'signature',
  'origin-shape',
  'not-deployment-host',
  'host-lookup',
  'host-project'
]);

/** What the decision reads. */
export type CentralRelayInput = {
  /** The central request's own URL: its scheme, port and query. */
  requestUrl: URL;
  /** The deployment's own hosts, normalised. */
  deploymentHosts: ReadonlySet<string>;
  /** Verify a state; an expired but authentic state answers `ok: true`. */
  verify: (state: string) => Promise<OidcStateVerification>;
  /** The project a normalised host serves, `null` for none, `'unavailable'` when it could not be read. */
  resolveHost: (host: string) => Promise<HostProjectAnswer>;
};

/** The decision: a relay to the tenant's callback, or a refusal naming the check that refused. `host` is the return host once known; `projectId` is the state's once it verified. */
export type CentralRelayDecision =
  | { kind: 'relay'; location: string; host: string; projectId: string }
  | { kind: 'refuse'; status: 400 | 503; reason: CentralRelayCheckName; host?: string; projectId?: string };

/** The only parameters of the provider's return that travel to the tenant. A provider's `error_description` is free text it chose, so it is never relayed. */
const RELAYED_PARAMETERS = ['code', 'state', 'error'] as const;

/**
 * Decide the central relay of one request.
 * @param input - The request URL, the deployment's hosts, the state verifier and the host lookup.
 * @param checks - The checks to run. Default: {@link CENTRAL_RELAY_CHECKS}.
 * @returns The relay, or the refusal of the first check that failed.
 */
export async function decideCentralRelay(
  input: CentralRelayInput,
  checks: ReadonlyArray<CentralRelayCheckName> = CENTRAL_RELAY_CHECKS
): Promise<CentralRelayDecision> {
  const { requestUrl, deploymentHosts, verify, resolveHost } = input;
  const enabled = new Set(checks);

  const state = requestUrl.searchParams.get('state');
  const verification = state ? await verify(state) : { ok: false as const };
  const verifiedProject = verification.ok ? { projectId: verification.claims.projectId } : {};
  let claims: Pick<OidcStateClaims, 'origin' | 'projectId'> | undefined;
  if (verification.ok) claims = verification.claims;
  else if (!enabled.has('signature') && state) claims = unverifiedClaims(state);
  if (!claims) return { kind: 'refuse', status: 400, reason: 'signature' };

  const target = parseUrl(claims.origin);
  if (!target) return { kind: 'refuse', status: 400, reason: 'origin-shape', ...verifiedProject };
  if (enabled.has('origin-shape') && !isBareOriginOf(target, requestUrl))
    return { kind: 'refuse', status: 400, reason: 'origin-shape', ...verifiedProject };

  const host = normaliseHost(target.host);
  if (enabled.has('not-deployment-host') && deploymentHosts.has(host))
    return { kind: 'refuse', status: 400, reason: 'not-deployment-host', host, ...verifiedProject };

  const served = await resolveHost(host);
  if (enabled.has('host-lookup') && served === 'unavailable')
    return { kind: 'refuse', status: 503, reason: 'host-lookup', host, ...verifiedProject };
  if (enabled.has('host-project') && served !== claims.projectId)
    return { kind: 'refuse', status: 400, reason: 'host-project', host, ...verifiedProject };

  const port = target.port ? `:${target.port}` : '';
  const location = new URL(ROUTE.ContestantAppIdentityProviderCallback, `${target.protocol}//${host}${port}`);
  for (const name of RELAYED_PARAMETERS) {
    const value = requestUrl.searchParams.get(name);
    if (value !== null) location.searchParams.set(name, value);
  }
  return { kind: 'relay', location: location.href, host, projectId: claims.projectId };
}

/**
 * Whether a parsed origin is bare and has the request's own scheme and port.
 * @param target - The parsed origin.
 * @param requestUrl - The request's URL.
 * @returns `true` when the scheme and port match and there are no credentials, path, query or fragment.
 */
function isBareOriginOf(target: URL, requestUrl: URL): boolean {
  return (
    target.protocol === requestUrl.protocol &&
    target.port === requestUrl.port &&
    target.username === '' &&
    target.password === '' &&
    target.pathname === '/' &&
    target.search === '' &&
    target.hash === ''
  );
}

/**
 * Parse a URL.
 * @param value - The value.
 * @returns The URL, or `undefined` when it does not parse.
 */
function parseUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

/**
 * The origin and project a state claims, read without verifying it. Only reached when the signature check is not in the list.
 * @param state - The state.
 * @returns The claims, or `undefined` when they cannot be read.
 */
function unverifiedClaims(state: string): Pick<OidcStateClaims, 'origin' | 'projectId'> | undefined {
  try {
    const { o, p } = jose.decodeJwt(state);
    return typeof o === 'string' && typeof p === 'string' ? { origin: o, projectId: p } : undefined;
  } catch {
    return undefined;
  }
}
