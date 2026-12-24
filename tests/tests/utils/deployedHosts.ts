import {
  CANONICAL_UUID_PATTERN,
  dedicatedSupabaseTfvars,
  describeRequestError,
  DNS_LABEL_PATTERN,
  extractServedEnv,
  failedChecksMessage,
  fetchDocument,
  fromTarget,
  originCheck,
  projectIdCheck,
  readDedicatedTarget,
  readDeploymentTfvars,
  readPublicOrigin,
  readSmokeDeployment,
  shaCheck,
  SUPABASE_HOST_SUFFIX
} from './deployedTarget';
import { describeServedProject, SERVED_PROJECT_PLACEHOLDER } from '../support/servedProject';
import type { DedicatedTarget, FetchedDocument, GateCheck, GateEnv, TargetReading } from './deployedTarget';

/**
 * The per-host gate of a deployed smoke run: the checks of each host `SMOKE_HOSTS` lists besides the base URL, run after the gate of `deployedTarget.ts` has passed.
 *
 * Like that module it is pure. A host is admitted only when the deployment's committed files already name it: the host of its `public_origin`, or one label under the `tenant_zone` of its entry in the deployment map.
 */

/** The hosts a deployment's committed files let `SMOKE_HOSTS` name. */
export type SmokeHostAllowance = {
  /** The `tenant_zone` of the deployment's entry in the deployment map, or `null` when it commits none. */
  tenantZone: string | null;
  /** The host of the `public_origin` of the deployment's Supabase tfvars. */
  publicOriginHost: string;
  /** The label of the central host under the tenant zone. */
  centralLabel: string;
};

/** What a listed host is: a tenant host under the zone, the central host under the zone, or the host of `public_origin`. */
export type SmokeHostKind = 'tenant' | 'central' | 'public';

/** One host `SMOKE_HOSTS` lists, normalised, and what it is. */
export type SmokeHost = { host: string; kind: SmokeHostKind };

/** The central host's label under the tenant zone: the default of the Terraform modules' `central_host_label`, which no root sets. */
const DEFAULT_CENTRAL_HOST_LABEL = 'admin';

/** The deployment map, relative to the repository root. */
const DEPLOYMENT_MAP = 'infra/bootstrap/deployments.auto.tfvars.json';

/**
 * Reads the hosts a smoke run checks besides its base URL, `SMOKE_HOSTS`, a comma list of bare hosts.
 *
 * Each entry is trimmed, lower-cased and stripped of one trailing dot. It is admitted only as the host of `public_origin` (`public`), as the central label under the committed tenant zone (`central`) or as any other single label under it (`tenant`), so the list can name no target the deployment's committed files do not.
 *
 * @param env - The environment to read.
 * @param allowed - What the deployment's committed files allow, as {@link readSmokeHostAllowance} reads it.
 * @returns The hosts in the order listed, empty when the variable is unset or blank.
 * @throws `SMOKE INPUT INVALID: …` for an empty entry, an entry that is not a bare host (a scheme, port, path or user info included) and a host listed twice; `SMOKE TARGET REFUSED: …`, naming the host, for a host the committed files do not name. Every refusal comes before any request.
 */
export function readSmokeHosts(env: GateEnv, allowed: SmokeHostAllowance): Array<SmokeHost> {
  const value = env.SMOKE_HOSTS ?? '';
  if (value.trim() === '') return [];
  const hosts: Array<SmokeHost> = [];
  for (const entry of value.split(',')) {
    const trimmed = entry.trim();
    if (trimmed === '') throw new Error('SMOKE INPUT INVALID: SMOKE_HOSTS holds an empty entry');
    const host = trimmed.toLowerCase().replace(/\.$/, '');
    if (!isDnsName(host)) {
      throw new Error(
        `SMOKE INPUT INVALID: SMOKE_HOSTS entry ${JSON.stringify(trimmed)} is not a bare host: one or more lower-case DNS labels joined by dots, with no scheme, port, path or user info`
      );
    }
    if (hosts.some((listed) => listed.host === host)) {
      throw new Error(`SMOKE INPUT INVALID: SMOKE_HOSTS names ${host} more than once`);
    }
    hosts.push({ host, kind: admitSmokeHost(host, allowed) });
  }
  return hosts;
}

function admitSmokeHost(
  host: string,
  { tenantZone, publicOriginHost, centralLabel }: SmokeHostAllowance
): SmokeHostKind {
  if (host === publicOriginHost) return 'public';
  if (tenantZone === null) {
    throw new Error(
      `SMOKE TARGET REFUSED: SMOKE_HOSTS names ${host}, which is not ${publicOriginHost}, the host of public_origin, and no tenant_zone is committed for the deployment in ${DEPLOYMENT_MAP}`
    );
  }
  const label = host.endsWith(`.${tenantZone}`) ? host.slice(0, -tenantZone.length - 1) : null;
  if (label === null || !DNS_LABEL_PATTERN.test(label)) {
    throw new Error(
      `SMOKE TARGET REFUSED: SMOKE_HOSTS names ${host}, which is neither a one-label subdomain of the committed tenant_zone ${tenantZone} nor ${publicOriginHost}, the host of public_origin`
    );
  }
  return label === centralLabel ? 'central' : 'tenant';
}

/**
 * Reads what `SMOKE_HOSTS` may name for a deployment from its committed files.
 *
 * @param repoRoot - The repository root.
 * @param deployment - The deployment key, as {@link readSmokeDeployment} returns it.
 * @returns The `tenant_zone` of the deployment's entry in the deployment map, the host of the `public_origin` of its Supabase tfvars, and {@link DEFAULT_CENTRAL_HOST_LABEL}.
 * @throws When the Supabase tfvars or the deployment map cannot be read, or when a value they hold is malformed.
 */
export function readSmokeHostAllowance(repoRoot: string, deployment: string): SmokeHostAllowance {
  const supabaseTfvars = dedicatedSupabaseTfvars(deployment);
  const publicOrigin = readPublicOrigin(readDeploymentTfvars(repoRoot, supabaseTfvars), supabaseTfvars);
  return {
    tenantZone: readCommittedTenantZone(
      readDeploymentTfvars(repoRoot, DEPLOYMENT_MAP, 'the deployment map'),
      DEPLOYMENT_MAP,
      deployment
    ),
    publicOriginHost: new URL(publicOrigin).hostname,
    centralLabel: DEFAULT_CENTRAL_HOST_LABEL
  };
}

/**
 * The hosts a smoke run checks besides its base URL.
 *
 * @param env - The environment to read.
 * @param repoRoot - The repository root.
 * @param deployment - The deployment key, as {@link readSmokeDeployment} returns it.
 * @returns The hosts {@link readSmokeHosts} admits against {@link readSmokeHostAllowance}; empty, with no file read, when `SMOKE_HOSTS` is unset or blank.
 * @throws As {@link readSmokeHosts} and {@link readSmokeHostAllowance} do.
 */
export function smokeHostsFor(env: GateEnv, repoRoot: string, deployment: string): Array<SmokeHost> {
  if ((env.SMOKE_HOSTS ?? '').trim() === '') return [];
  return readSmokeHosts(env, readSmokeHostAllowance(repoRoot, deployment));
}

/**
 * Reads a deployment's committed tenant zone from the text of the deployment map.
 *
 * @param mapText - The text of `infra/bootstrap/deployments.auto.tfvars.json`.
 * @param mapPath - The file's path relative to the repository root, named in every error.
 * @param deployment - The deployment key.
 * @returns The entry's `tenant_zone`, or `null` when the entry sets none or the map has no entry for the key.
 * @throws When the text is not a deployment map, or when the zone is not a lower-case DNS name of two labels or more.
 */
export function readCommittedTenantZone(mapText: string, mapPath: string, deployment: string): string | null {
  let map: unknown;
  try {
    map = JSON.parse(mapText);
  } catch {
    map = null;
  }
  const deployments = isRecord(map) ? map.deployments : undefined;
  if (!isRecord(deployments)) throw new Error(`${mapPath} is not a deployment map: no deployments object`);
  const entry = Object.hasOwn(deployments, deployment) ? deployments[deployment] : undefined;
  const zone = isRecord(entry) ? entry.tenant_zone : undefined;
  if (zone === undefined || zone === null) return null;
  if (typeof zone !== 'string' || !isDnsName(zone) || !zone.includes('.')) {
    throw new Error(
      `tenant_zone of ${deployment} in ${mapPath} is not a lower-case DNS name of two labels or more: ${JSON.stringify(zone)}`
    );
  }
  return zone;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether `value` is one or more lower-case DNS labels joined by dots. */
function isDnsName(value: string): boolean {
  return value.length <= 253 && value.split('.').every((label) => label.length <= 63 && DNS_LABEL_PATTERN.test(label));
}

/**
 * Runs the per-host gate over the hosts {@link readSmokeHosts} admitted.
 *
 * Every host is requested over https. A tenant host is checked for its origin, its build and its project: the `data-project-id` of its `/` must equal what `project_for_host(<host>)` answers when asked anonymously, with the publishable key the page publishes, of the Supabase project the committed tfvars names, never of a URL the page names. The host of `public_origin` is checked the same way against the tfvars' `public_project_id`, as the base gate checks it. The central host is checked for its origin, its build and a 404 on `/`, where it serves no voter route. A refused connection or a timed-out request fails each check that needed it. No request carries a credential but the publishable key, and that only to the committed ref.
 *
 * @param options - `env`, the environment to read; `hosts`, the hosts to check; `repoRoot`, the repository root; `deployment`, the deployment key, by default the one `SMOKE_DEPLOYMENT` of `env` names; `fetchImpl`, the fetch to use; `timeoutMs`, the timeout of each request.
 * @returns The checks in host order, their lines and the number of failures.
 * @throws When the deployment key is invalid, or when its tfvars cannot be read or does not name a valid identity.
 */
export async function runHostGates({
  env,
  hosts,
  repoRoot,
  deployment = readSmokeDeployment(env),
  fetchImpl = globalThis.fetch,
  timeoutMs = 30_000
}: {
  env: GateEnv;
  hosts: ReadonlyArray<SmokeHost>;
  repoRoot: string;
  deployment?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<HostGateResult> {
  const tfvarsPath = dedicatedSupabaseTfvars(deployment);
  const dedicated = readDedicatedTarget(readDeploymentTfvars(repoRoot, tfvarsPath), tfvarsPath);
  const checks: Array<HostGateCheck> = [];
  for (const host of hosts) {
    checks.push(...(await checkHost({ env, host, dedicated, fetchImpl, timeoutMs })));
  }
  return { checks, lines: checks.map(formatHostGateLine), failed: checks.filter((check) => !check.pass).length };
}

/** The outcome of one per-host gate run. */
export type HostGateResult = {
  /** Every check, host by host in the order listed. */
  checks: Array<HostGateCheck>;
  /** One line per check, as {@link formatHostGateLine} writes it. */
  lines: Array<string>;
  /** The number of failed checks. */
  failed: number;
};

/** One evaluated check of one listed host. */
export type HostGateCheck = GateCheck & { host: string };

/**
 * Writes one host check as a line.
 *
 * @param check - The evaluated check.
 * @returns `host=<host> <name> PASS` or `host=<host> <name> FAIL: observed <observed>, expected <expected>`.
 */
export function formatHostGateLine(check: HostGateCheck): string {
  const head = `host=${check.host} ${check.name}`;
  return check.pass ? `${head} PASS` : `${head} FAIL: observed ${check.observed}, expected ${check.expected}`;
}

/**
 * Writes the message a failed per-host gate run throws.
 *
 * @param result - The per-host gate run.
 * @returns The message, as {@link failedChecksMessage} writes it.
 */
export function hostGateFailureMessage(result: HostGateResult): string {
  const failLines = result.checks.filter((check) => !check.pass).map(formatHostGateLine);
  return failedChecksMessage(failLines, result.checks.length, 'host checks');
}

async function checkHost({
  env,
  host,
  dedicated,
  fetchImpl,
  timeoutMs
}: {
  env: GateEnv;
  host: SmokeHost;
  dedicated: DedicatedTarget;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<Array<HostGateCheck>> {
  const url = new URL(`https://${host.host}`);
  const target: TargetReading = { url, refusal: null };
  const [health, page] = await Promise.all([
    fetchDocument(fetchImpl, new URL('/api/health', url), timeoutMs),
    fetchDocument(fetchImpl, new URL('/', url), timeoutMs)
  ]);
  const targetPage = fromTarget(page, target);
  const checks = [
    originCheck(target, health, page),
    shaCheck(env, fromTarget(health, target)),
    host.kind === 'central'
      ? voterNotServedCheck(targetPage)
      : host.kind === 'public'
        ? projectIdCheck(targetPage, dedicated)
        : await resolvedProjectCheck({ host: host.host, page: targetPage, dedicated, fetchImpl, timeoutMs })
  ];
  return checks.map((check) => ({ host: host.host, ...check }));
}

function voterNotServedCheck(page: FetchedDocument): GateCheck {
  const expected = 'status 404, the central host serves no voter route';
  if ('error' in page)
    return { name: 'voter-404', pass: false, observed: `(request to / failed: ${page.error})`, expected };
  return { name: 'voter-404', pass: page.status === 404, observed: `status ${page.status}`, expected };
}

async function resolvedProjectCheck({
  host,
  page,
  dedicated,
  fetchImpl,
  timeoutMs
}: {
  host: string;
  page: FetchedDocument;
  dedicated: DedicatedTarget;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<GateCheck> {
  const supabaseOrigin = `https://${dedicated.projectRef}${SUPABASE_HOST_SUFFIX}`;
  const asked = `project_for_host(${host}) at ${supabaseOrigin}`;
  const fail = (observed: string, expected = `the project ${asked} answers`): GateCheck => ({
    name: 'project-id',
    pass: false,
    observed,
    expected
  });
  if ('error' in page) return fail(`(request to / failed: ${page.error})`);
  const reading = describeServedProject(page.body);
  if (reading.kind === 'absent') return fail('(attribute absent)');
  if (reading.kind === 'placeholder') return fail(`(unsubstituted ${SERVED_PROJECT_PLACEHOLDER} placeholder)`);
  const key = extractServedEnv(page.body)?.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (typeof key !== 'string' || !PUBLISHABLE_KEY_PATTERN.test(key)) {
    return fail('(the page publishes no usable PUBLIC_SUPABASE_PUBLISHABLE_KEY)');
  }
  const answer = await askProjectForHost({ fetchImpl, supabaseOrigin, key, host, timeoutMs });
  if ('error' in answer) return fail(`(project_for_host ${answer.error})`);
  if (answer.projectId === null) return fail(reading.projectId, `a project, but ${asked} answers no project`);
  return {
    name: 'project-id',
    pass: reading.projectId.toLowerCase() === answer.projectId,
    observed: reading.projectId,
    expected: `${answer.projectId} (${asked})`
  };
}

/** Asks `project_for_host` over the public API with the publishable key alone, following no redirect. */
async function askProjectForHost({
  fetchImpl,
  supabaseOrigin,
  key,
  host,
  timeoutMs
}: {
  fetchImpl: typeof fetch;
  supabaseOrigin: string;
  key: string;
  host: string;
  timeoutMs: number;
}): Promise<{ projectId: string | null } | { error: string }> {
  let response: Response;
  let body: string;
  try {
    response = await fetchImpl(new URL('/rest/v1/rpc/project_for_host', supabaseOrigin), {
      method: 'POST',
      redirect: 'error',
      headers: { apikey: key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ p_host: host }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    body = await response.text();
  } catch (error) {
    return { error: `failed: ${describeRequestError(error)}` };
  }
  if (response.status !== 200) return { error: `answered status ${response.status}` };
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { error: 'answered a body that is not JSON' };
  }
  if (parsed === null) return { projectId: null };
  if (typeof parsed === 'string' && CANONICAL_UUID_PATTERN.test(parsed.toLowerCase())) {
    return { projectId: parsed.toLowerCase() };
  }
  return { error: 'answered neither a project id nor null' };
}

const PUBLISHABLE_KEY_PATTERN = /^[A-Za-z0-9._-]+$/;
