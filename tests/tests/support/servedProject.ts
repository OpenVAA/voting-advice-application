import { FAILURE_HEADLINE } from './preflight';

/**
 * The harness's reading of the project id a served application publishes.
 *
 * The attribute and the placeholder are the harness's half of a two-sided contract whose other half is `apps/frontend/src/app.html` plus the `transformPageChunk` in `apps/frontend/src/hooks.server.ts`. An UNSUBSTITUTED placeholder is therefore not an edge case to tolerate: it is the exact signature of a substitution that stopped happening, and every caller treats it, like an absent attribute, as a mismatch.
 */

/** The attribute the served application publishes its configured project id on. */
export const SERVED_PROJECT_ATTRIBUTE = 'data-project-id';

/** The placeholder `app.html` declares the attribute with. */
export const SERVED_PROJECT_PLACEHOLDER = '%projectId%';

/** What a served document says about its project: the id it serves, no attribute at all, or the unsubstituted placeholder. */
export type ServedProjectReading = { kind: 'served'; projectId: string } | { kind: 'absent' } | { kind: 'placeholder' };

/**
 * Reads the project a served document publishes.
 *
 * @param html - The served document.
 * @returns The served id, trimmed and lower-cased, or the absent or placeholder reading.
 */
export function describeServedProject(html: string): ServedProjectReading {
  const served = extractServedProjectId(html);
  if (served === null) return { kind: 'absent' };
  if (served === SERVED_PROJECT_PLACEHOLDER.toLowerCase()) return { kind: 'placeholder' };
  return { kind: 'served', projectId: served };
}

/**
 * Extracts the served project id from the {@link SERVED_PROJECT_ATTRIBUTE} attribute.
 *
 * @param html - The served document.
 * @returns The attribute value, trimmed and lower-cased, or `null` when the document carries no such attribute.
 */
export function extractServedProjectId(html: string): string | null {
  const match = new RegExp(`${SERVED_PROJECT_ATTRIBUTE}="([^"]*)"`).exec(html);
  return match ? match[1].trim().toLowerCase() : null;
}

/**
 * SERVED-PROJECT GATE — asserts the application under test queries the project this suite seeds.
 *
 * Separate from {@link assertServedApp} on purpose, and deliberately AFTER it. That function's contract is the served CHECKOUT, it has its own drift guard in `tests/scripts/e2e-run.sh` keyed to its headline literals, and a run that is against the wrong checkout should be diagnosed as that first — the project it happens to serve is then beside the point.
 *
 * What it prevents: the harness creates and seeds its own project, while a dev server started without an explicit project serves the DEFAULT one. Those two facts are individually correct and jointly produce an application with no elections, no questions and no nominations — every spec then fails on an assertion about missing content, and not one line of the output names the cause. This gate converts that wall of failures into a single abort before any spec body runs.
 *
 * It reuses {@link FAILURE_HEADLINE} rather than minting a second one, so the wrapper's preflight verdict counts this failure too: a run whose served project disagrees with its seeded project is not evidence, in exactly the sense the wrapper already means by that word.
 */
export async function assertServedProject(args: { baseURL: string; expectedProjectId: string }): Promise<void> {
  const { baseURL, expectedProjectId } = args;
  const port = new URL(baseURL).port;

  const res = await fetch(baseURL, { redirect: 'follow' });
  const html = await res.text();
  const reading = describeServedProject(html);
  const served =
    reading.kind === 'served' ? reading.projectId : reading.kind === 'placeholder' ? SERVED_PROJECT_PLACEHOLDER : null;

  const reason =
    reading.kind === 'absent'
      ? `the served document carries no ${SERVED_PROJECT_ATTRIBUTE} attribute, so the project it queries cannot be established`
      : reading.kind === 'placeholder'
        ? `the served document still carries the literal ${SERVED_PROJECT_PLACEHOLDER} placeholder, so the server never substituted its configured project id`
        : reading.projectId === expectedProjectId
          ? null
          : 'the served application queries a different project than this suite seeds';

  if (reason === null) {
    console.log(`E2E SERVED PROJECT OK ${expectedProjectId}`);
    return;
  }

  // Field-by-field, in the same shape the served-checkout failure uses, and front-loaded for the same reason: Playwright appends a code frame and a stack trace immediately after this text, so the remedy has to be inside the block rather than trailing it.
  throw new Error(
    [
      `${FAILURE_HEADLINE} — the server on port ${port} serves a different project than this suite seeds.`,
      `  reason:            ${reason}`,
      `  observed project:  ${served ?? '(attribute absent)'}`,
      `  expected project:  ${expectedProjectId}`,
      `  expected port:     ${port} (${baseURL})`,
      '  remedies:',
      '    - run the suite through `tests/scripts/e2e-run.sh`, which spawns a dev server on the project the suite seeds; or',
      '    - if you are driving your own server, start it with PUBLIC_PROJECT_ID set to the expected project above'
    ].join('\n')
  );
}

/** A served answer as the host-mode check reads it: the status and the body. */
export type HtmlAnswer = { status: number; html: string };

/** One failed host-mode check, rendered by {@link hostModeFailure}. */
type HostModeFailure = {
  check: 'database-mapping' | 'served-project' | 'resolution-by-host';
  reason: string;
  host: string;
  observed: string;
  expected: string;
};

/**
 * HOST-MODE SERVED-PROJECT GATE — asserts that the server under test decides the project by the request's host, and that the run's tenant host decides the project this suite seeds.
 *
 * Runs only in a run that serves the frontend in host mode, in place of {@link assertServedProject}. A server pinned to one project with `PUBLIC_PROJECT_ID` serves that project on every host, the tenant host included, so reading the tenant host's project alone cannot tell a host-mode server from a single-mode one. Three checks, in order, the first failing one aborting:
 *
 * - `database-mapping`: the database maps the tenant host to the expected project, read as an anonymous caller through `project_for_host`. A failure here is a fixture problem, not a server problem. It is read before the served-checkout check, which it does not depend on: a correct host-mode server answers 404 on a tenant host the database does not map, and the checkout check would report that 404 as a foreign server.
 * - the served-checkout check, `servedCheckout`, which runs before anything reads the project the server serves, for the reason {@link assertServedProject} runs after it.
 * - `served-project`: the tenant host serves the expected project on its `data-project-id`, following redirects; a non-2xx answer, an absent attribute, the placeholder and another id each fail.
 * - `resolution-by-host`: a fresh host no project holds and the central host's `/` each answer 404 with no project, read without following redirects. A server that serves a project there does not resolve projects by host.
 *
 * Every failure reuses {@link FAILURE_HEADLINE}, so the wrapper's preflight verdict counts it, and names the check, the host asked, the observed and expected projects and the database's answer for the tenant host.
 *
 * @param args.baseURL - The run's origin on the tenant host, as the specs use it.
 * @param args.centralOrigin - The origin of the deployment's central host.
 * @param args.expectedProjectId - The project this suite seeds.
 * @param args.getHtml - Reads a URL's status and body, following redirects or not.
 * @param args.projectForHost - The database's project for a host, or `null` when it maps none.
 * @param args.freshLabel - A host label no project holds, new on every call.
 * @param args.servedCheckout - The served-checkout check on the tenant host; its failure propagates unchanged.
 * @returns Once every check holds, after printing `E2E SERVED PROJECT OK <id> (host <hostname>)`.
 * @throws Error whose message starts with {@link FAILURE_HEADLINE} at the first check that fails.
 */
export async function assertServedProjectByHost(args: {
  baseURL: string;
  centralOrigin: string;
  expectedProjectId: string;
  getHtml: (url: string, redirect: 'follow' | 'manual') => Promise<HtmlAnswer>;
  projectForHost: (host: string) => Promise<string | null>;
  freshLabel: () => string;
  servedCheckout: () => Promise<void>;
}): Promise<void> {
  const { baseURL, centralOrigin, expectedProjectId, getHtml, projectForHost, freshLabel, servedCheckout } = args;
  const tenantHost = new URL(baseURL).hostname;
  const centralHost = new URL(centralOrigin).hostname;
  const databaseAnswer = await projectForHost(tenantHost);
  const fail = (failure: HostModeFailure): never => {
    throw new Error(hostModeFailure({ ...failure, baseURL, tenantHost, centralHost, databaseAnswer }));
  };

  if (databaseAnswer !== expectedProjectId)
    fail({
      check: 'database-mapping',
      reason:
        databaseAnswer === null
          ? `the database maps no project to ${tenantHost}`
          : `the database maps ${tenantHost} to a different project than this suite seeds`,
      host: tenantHost,
      observed: databaseAnswer ?? '(no project)',
      expected: expectedProjectId
    });

  await servedCheckout();

  const tenant = await getHtml(baseURL, 'follow');
  const reading = describeServedProject(tenant.html);
  const tenantServed = tenant.status >= 200 && tenant.status < 300;
  if (!tenantServed || reading.kind !== 'served' || reading.projectId !== expectedProjectId)
    fail({
      check: 'served-project',
      reason: !tenantServed
        ? `${tenantHost} answers ${tenant.status}: the server serves no project there`
        : reading.kind === 'absent'
          ? `the served document carries no ${SERVED_PROJECT_ATTRIBUTE} attribute, so the project it queries cannot be established`
          : reading.kind === 'placeholder'
            ? `the served document still carries the literal ${SERVED_PROJECT_PLACEHOLDER} placeholder, so the server never substituted the project`
            : `${tenantHost} serves a different project than the database maps it to`,
      host: tenantHost,
      observed: !tenantServed ? `(status ${tenant.status})` : servedLabel(reading),
      expected: expectedProjectId
    });

  const unmapped = new URL(baseURL);
  unmapped.hostname = `${freshLabel()}.localhost`;
  unmapped.pathname = '/';
  const central = new URL(centralOrigin);
  central.pathname = '/';
  for (const [url, holder] of [
    [unmapped.href, 'a host no project holds'],
    [central.href, 'the central host']
  ] as const) {
    const answer = await getHtml(url, 'manual');
    const answerReading = describeServedProject(answer.html);
    if (answer.status !== 404 || answerReading.kind !== 'absent')
      fail({
        check: 'resolution-by-host',
        reason: `${holder} answers ${answer.status} rather than a bare 404: the server does not resolve projects by host (a single-mode server?)`,
        host: new URL(url).hostname,
        observed:
          answerReading.kind === 'absent' ? `(attribute absent, status ${answer.status})` : servedLabel(answerReading),
        expected: `(none: a 404) on this host; this suite seeds ${expectedProjectId}`
      });
  }

  console.log(`E2E SERVED PROJECT OK ${expectedProjectId} (host ${tenantHost})`);
}

function servedLabel(reading: ServedProjectReading): string {
  return reading.kind === 'served'
    ? reading.projectId
    : reading.kind === 'placeholder'
      ? SERVED_PROJECT_PLACEHOLDER
      : '(attribute absent)';
}

function hostModeFailure(
  failure: HostModeFailure & { baseURL: string; tenantHost: string; centralHost: string; databaseAnswer: string | null }
): string {
  const port = new URL(failure.baseURL).port;
  return [
    `${FAILURE_HEADLINE} — the server on port ${port} does not serve, by host, the project this suite seeds on ${failure.tenantHost}.`,
    `  check:             ${failure.check}`,
    `  reason:            ${failure.reason}`,
    `  host:              ${failure.host}`,
    `  observed project:  ${failure.observed}`,
    `  expected project:  ${failure.expected}`,
    `  database answer:   ${failure.databaseAnswer ?? '(no project)'} (for ${failure.tenantHost})`,
    `  expected port:     ${port} (${failure.baseURL})`,
    '  remedies:',
    `    - run the suite through \`tests/scripts/e2e-run.sh\` with PLAYWRIGHT_FRONTEND_HOST_MODE=1, whose step 5a maps ${failure.tenantHost} to the project the suite seeds through \`test_project_subdomain_set\`; or`,
    `    - if you are driving your own server, start it with PROJECT_RESOLUTION=host and DEPLOYMENT_HOSTS naming the central host (${failure.centralHost}), and map ${failure.tenantHost} to the expected project above`
  ].join('\n');
}
