/**
 * Query the npm bulk advisory endpoint for a set of exact npm releases, and map its answer to the dependency-audit
 * gate's finding shape.
 *
 * The endpoint is the npm registry's proxy over the GitHub Advisory Database. Its advisory ids are the same numeric ids
 * `yarn npm audit` reports, so one baseline subtracts both sources, and it needs no token. Node built-ins only, no build
 * step: `scripts/assert-dependency-audit.mjs` imports it before anything is built, and
 * `scripts/tests/denoNpmPinsAudit.test.ts` unit-tests it with an injected `fetch`.
 */

export const BULK_ADVISORIES_URL = 'https://registry.npmjs.org/-/npm/v1/security/advisories/bulk';

const SEVERITIES = ['info', 'low', 'moderate', 'high', 'critical'];
const TIMEOUT_MS = 30_000;

/**
 * POST every pin's package and version once, and classify the answer. Like `classifyAuditRun`, an answer that cannot
 * be read is never clean: a non-200 status, a network error, a body that is not JSON or an advisory of an unexpected
 * shape is `did-not-run`.
 *
 * @param {Array<{ name: string, version: string }>} pins - The exact releases to query; at least one.
 * @param {{ fetchImpl?: typeof fetch, url?: string }} [options] - The `fetch` to call and the endpoint, both injectable.
 * @returns {Promise<{ kind: 'clean' } | { kind: 'findings', advisories: Array<{ package: string, id: number, severity: string, url: string, title: string }> } | { kind: 'did-not-run', reason: string }>}
 */
export async function queryBulkAdvisories(pins, { fetchImpl = fetch, url = BULK_ADVISORIES_URL } = {}) {
  if (pins.length === 0) return { kind: 'did-not-run', reason: 'there is no pin to query.' };

  /** @type {Record<string, Array<string>>} */
  const body = {};
  for (const { name, version } of pins) {
    body[name] ??= [];
    if (!body[name].includes(version)) body[name].push(version);
  }

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (error) {
    return {
      kind: 'did-not-run',
      reason: `POST ${url} failed (${error instanceof Error ? error.message : String(error)}).`
    };
  }
  if (response.status !== 200) {
    return { kind: 'did-not-run', reason: `POST ${url} answered ${response.status}.` };
  }

  let parsed;
  try {
    parsed = JSON.parse(await response.text());
  } catch (error) {
    return {
      kind: 'did-not-run',
      reason: `POST ${url} answered a body that is not JSON (${error instanceof Error ? error.message : String(error)}).`
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { kind: 'did-not-run', reason: `POST ${url} answered ${JSON.stringify(parsed)}, not an object.` };
  }

  const advisories = [];
  for (const [name, list] of Object.entries(parsed)) {
    if (!Array.isArray(list)) {
      return { kind: 'did-not-run', reason: `POST ${url} answered a non-array for ${name}.` };
    }
    for (const advisory of list) {
      if (
        !advisory ||
        typeof advisory.id !== 'number' ||
        !SEVERITIES.includes(advisory.severity) ||
        typeof advisory.url !== 'string' ||
        typeof advisory.title !== 'string'
      ) {
        return {
          kind: 'did-not-run',
          reason: `POST ${url} answered an advisory for ${name} of an unexpected shape: ${JSON.stringify(advisory).slice(0, 200)}`
        };
      }
      advisories.push({
        package: name,
        id: advisory.id,
        severity: advisory.severity,
        url: advisory.url,
        title: advisory.title
      });
    }
  }

  return advisories.length === 0 ? { kind: 'clean' } : { kind: 'findings', advisories };
}

/**
 * The advisories at or above `threshold`, in the gate's finding shape. The endpoint answers per package, not per
 * release, so `dependents` names every pin of the advisory's package, as `<file> (<name>@<version>)`.
 *
 * @param {Array<{ package: string, id: number, severity: string, url: string, title: string }>} advisories - From `queryBulkAdvisories`.
 * @param {Array<{ name: string, version: string, file: string, direct: boolean }>} pins - From `readDenoNpmPins` or `readVendoredPluginPins`.
 * @param {string} threshold - The baseline's threshold severity.
 * @returns {Array<import('./audit-run.mjs').Finding>}
 */
export function advisoriesToFindings(advisories, pins, threshold) {
  const floor = SEVERITIES.indexOf(threshold);
  return advisories
    .filter((advisory) => SEVERITIES.indexOf(advisory.severity) >= floor)
    .map((advisory) => {
      const pinning = pins.filter((pin) => pin.name === advisory.package);
      return {
        id: advisory.id,
        package: advisory.package,
        severity: advisory.severity,
        ghsa: advisory.url.replace('https://github.com/advisories/', ''),
        issue: advisory.title,
        url: advisory.url,
        dependents: [...new Set(pinning.map((pin) => `${pin.file} (${pin.name}@${pin.version})`))]
      };
    });
}
