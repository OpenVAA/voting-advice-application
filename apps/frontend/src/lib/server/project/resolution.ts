/**
 * How this deployment chooses the project a request is served for, and the start-up rule that refuses a configuration it cannot use.
 *
 * This module is the only reader of `PUBLIC_PROJECT_ID`, `PROJECT_RESOLUTION` and `DEPLOYMENT_HOSTS` outside `src/env.ts`. It reads `ORIGIN` and `HOST_HEADER` only as start-up rules: the Node adapter reads them itself.
 *
 * - `single` (the default, `PROJECT_RESOLUTION` unset): every request is served for the one project `PUBLIC_PROJECT_ID` names, and the public origin is `ORIGIN`.
 * - `host`: each request's project is looked up from its host; the hosts `DEPLOYMENT_HOSTS` lists belong to no project. The public origin is the request's own, so `ORIGIN` must be unset and `HOST_HEADER` names the header the deployment's proxy writes the host into. `PUBLIC_PROJECT_ID` is not read.
 */

import { env as privateEnv } from '#lib/server/privateEnv.ts';
import { isBareHost, normaliseHost } from '#lib/server/project/hostName.ts';
import { isUnset } from '#lib/server/startup/isUnset.ts';
import { normaliseProjectId, projectIdProblem } from '#lib/utils/projectId.ts';
import { env as publicEnv } from '#lib/utils/publicEnv.ts';
import type { StartupEnv } from '#lib/server/startup/requiredEnv.ts';

/** A usable configuration: the pinned project in `single` mode, the normalised deployment hosts in `host` mode. */
export type ProjectResolutionConfig =
  { mode: 'single'; pinnedProjectId: string } | { mode: 'host'; deploymentHosts: ReadonlySet<string> };

/** A configuration that cannot be used. The message names the variables and the remedy, never a value. */
export type ProjectResolutionUnusable = { mode: 'unusable'; variables: ReadonlyArray<string>; message: string };

let memo: ProjectResolutionConfig | ProjectResolutionUnusable | undefined;

/**
 * This server's configuration, read from `#lib/server/privateEnv.ts` and `#lib/utils/publicEnv.ts` on the first call and kept for the life of the process.
 * @returns The same value on every call.
 */
export function projectResolution(): ProjectResolutionConfig | ProjectResolutionUnusable {
  memo ??= readProjectResolution({ ...privateEnv, ...publicEnv });
  return memo;
}

/**
 * Whether administrators sign in on a project's own host, on the Contestant App's sign-in page: in `host` mode the Admin App is served on another host, and a session belongs to one host.
 * @returns `true` in `host` mode.
 */
export function adminsSignInOnProjectHost(): boolean {
  return projectResolution().mode === 'host';
}

/**
 * Read the project-resolution configuration from an environment. It reads nothing but its argument and never throws.
 * @param env - The environment, variable names mapped to their raw values.
 * @returns The usable configuration, or an `unusable` value naming the variable at fault.
 */
export function readProjectResolution(env: StartupEnv): ProjectResolutionConfig | ProjectResolutionUnusable {
  const mode = declaredMode(env);
  if (mode === 'single') {
    const raw = env.PUBLIC_PROJECT_ID;
    const problem = projectIdProblem(raw);
    if (problem === 'missing') return unusable('PUBLIC_PROJECT_ID', PROJECT_ID_MISSING_MESSAGE);
    if (problem === 'invalid' || typeof raw !== 'string')
      return unusable('PUBLIC_PROJECT_ID', PROJECT_ID_INVALID_MESSAGE);
    return { mode: 'single', pinnedProjectId: normaliseProjectId(raw) };
  }
  if (mode === 'host') {
    const deploymentHosts = readDeploymentHosts(env.DEPLOYMENT_HOSTS);
    if (!deploymentHosts) return unusable('DEPLOYMENT_HOSTS', DEPLOYMENT_HOSTS_MESSAGE);
    return { mode: 'host', deploymentHosts };
  }
  return unusable('PROJECT_RESOLUTION', UNKNOWN_MODE_MESSAGE);
}

/**
 * The central host of a `host`-mode deployment: the first `DEPLOYMENT_HOSTS` entry, normalised. It serves the Admin App and the identity provider's one registered callback, and is the label `reserved_subdomains` lists first.
 * @param config - A `host`-mode configuration.
 * @returns The central host.
 */
export function centralHostOf(config: Extract<ProjectResolutionConfig, { mode: 'host' }>): string {
  const [first] = config.deploymentHosts;
  return first;
}

/**
 * The start-up rule over project resolution. In `single` mode it requires a usable `PUBLIC_PROJECT_ID` and `ORIGIN`. In `host` mode it requires `HOST_HEADER` and well-formed `DEPLOYMENT_HOSTS`, and requires `ORIGIN` to be unset, because the Node adapter would otherwise give every host that one origin.
 * @param env - The environment to check.
 * @returns The names of the variables at fault, never a value.
 */
export function projectResolutionStartupProblems(env: StartupEnv): Array<string> {
  const resolution = readProjectResolution(env);
  const faults = resolution.mode === 'unusable' ? [...resolution.variables] : [];
  const mode = declaredMode(env);
  if (mode === 'single') return [...faults, ...(isUnset(env.ORIGIN) ? ['ORIGIN'] : [])];
  if (mode === 'host') {
    return [
      ...(isUnset(env.HOST_HEADER) ? ['HOST_HEADER'] : []),
      ...(isUnset(env.ORIGIN) ? [] : ['ORIGIN']),
      ...faults
    ];
  }
  return faults;
}

/**
 * The mode an environment selects, `single` when `PROJECT_RESOLUTION` is unset or empty.
 * @param env - The environment.
 * @returns The trimmed mode, whether or not the rest of the configuration is usable; any value other than `single` or `host` is unusable.
 */
export function declaredMode(env: StartupEnv): string {
  const raw: unknown = env.PROJECT_RESOLUTION;
  const mode = typeof raw === 'string' ? raw.trim() : '';
  return mode === '' ? 'single' : mode;
}

/**
 * Build an `unusable` answer for one variable.
 * @param variable - The variable at fault.
 * @param message - The message naming it and the remedy.
 * @returns The answer.
 */
function unusable(variable: string, message: string): ProjectResolutionUnusable {
  return { mode: 'unusable', variables: [variable], message };
}

/**
 * Parse `DEPLOYMENT_HOSTS`: comma-separated host names, each normalised as the database normalises a host.
 * @param raw - The raw value.
 * @returns The normalised hosts, or `undefined` when the value is unset, lists no host or lists a malformed one.
 */
function readDeploymentHosts(raw: unknown): ReadonlySet<string> | undefined {
  if (typeof raw !== 'string') return undefined;
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
  if (entries.length === 0) return undefined;
  const hosts = new Set<string>();
  for (const entry of entries) {
    const host = normaliseHost(entry);
    if (!HOST_WITH_OPTIONAL_PORT.test(entry) || !isBareHost(host)) return undefined;
    hosts.add(host);
  }
  return hosts;
}

/** The shape of a `DEPLOYMENT_HOSTS` entry: a host with at most a port. */
const HOST_WITH_OPTIONAL_PORT = /^[^:]+(:\d+)?$/;

/** The project id created by `apps/supabase/supabase/seed.sql`, quoted in the messages so an operator knows what to set. It is a message ingredient only, never used as a value. */
const DOCUMENTED_DEFAULT_PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/** The remedy every project-id message ends with. */
const PROJECT_ID_REMEDY =
  'Set PUBLIC_PROJECT_ID in the repo-root `.env`, copied from `.env.example`. ' +
  `For a normal local stack the value is ${DOCUMENTED_DEFAULT_PROJECT_ID}.`;

const PROJECT_ID_MISSING_MESSAGE = `PUBLIC_PROJECT_ID is required but not set. ${PROJECT_ID_REMEDY}`;

const PROJECT_ID_INVALID_MESSAGE = `PUBLIC_PROJECT_ID must be a canonical 8-4-4-4-12 hexadecimal uuid. ${PROJECT_ID_REMEDY}`;

const UNKNOWN_MODE_MESSAGE =
  'PROJECT_RESOLUTION must be `single` or `host`; leave it unset for `single`, which serves the one project PUBLIC_PROJECT_ID names.';

const DEPLOYMENT_HOSTS_MESSAGE =
  'DEPLOYMENT_HOSTS is required when PROJECT_RESOLUTION is `host`: set it to the comma-separated host names that belong to no project, ' +
  'each a bare host name with no scheme, path, wildcard, whitespace or IPv6 literal.';
