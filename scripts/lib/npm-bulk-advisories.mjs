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
 * @returns {Promise<{ kind: 'clean' } | { kind: 'findings', advisories: Array<{ package: string, id: number, severity: string, url: string, title: string, vulnerableVersions: string }> } | { kind: 'did-not-run', reason: string }>}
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
        title: advisory.title,
        vulnerableVersions: String(advisory.vulnerable_versions ?? '')
      });
    }
  }

  return advisories.length === 0 ? { kind: 'clean' } : { kind: 'findings', advisories };
}

/**
 * `x.y.z` with an optional prerelease, as its three numbers and its prerelease identifiers.
 *
 * @param {string} text - The version.
 * @returns {{ core: Array<number>, pre: Array<string> } | undefined}
 */
function parseVersion(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text);
  if (!match) return undefined;
  return { core: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] ? match[4].split('.') : [] };
}

/**
 * Semver precedence of two parsed versions: negative, zero or positive.
 *
 * @param {{ core: Array<number>, pre: Array<string> }} a - The left version.
 * @param {{ core: Array<number>, pre: Array<string> }} b - The right version.
 * @returns {number}
 */
function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
  if (a.pre.length === 0 || b.pre.length === 0) return b.pre.length - a.pre.length;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    if (a.pre[i] === b.pre[i]) continue;
    const [x, y] = [a.pre[i], b.pre[i]];
    const [xNum, yNum] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (xNum && yNum) return Number(x) - Number(y);
    if (xNum !== yNum) return xNum ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Whether `version` falls in an advisory's `vulnerable_versions` range: `||`-joined sets of space-joined `<`, `<=`,
 * `>`, `>=` or `=` comparators, or `*`. `undefined` when the range uses any other syntax.
 *
 * @param {string} version - An exact `x.y.z` release.
 * @param {string} range - The advisory's `vulnerable_versions`.
 * @returns {boolean | undefined}
 */
export function inVulnerableRange(version, range) {
  const target = parseVersion(version);
  if (!target) return undefined;
  let matched = false;
  for (const set of range.split('||')) {
    const comparators = set.trim().split(/\s+/).filter(Boolean);
    if (comparators.length === 0) return undefined;
    let all = true;
    for (const comparator of comparators) {
      if (comparator === '*') continue;
      const parts = /^(<=|>=|<|>|=)?\s*(.+)$/.exec(comparator);
      const bound = parts && parseVersion(parts[2]);
      if (!bound) return undefined;
      const order = compareVersions(target, bound);
      const holds = { '<': order < 0, '<=': order <= 0, '>': order > 0, '>=': order >= 0, '=': order === 0 }[
        parts[1] ?? '='
      ];
      if (!holds) all = false;
    }
    if (all) matched = true;
  }
  return matched;
}

/**
 * The advisories at or above `threshold`, in the gate's finding shape. `dependents` names every file that pins a
 * release of the advisory's package in its `vulnerable_versions`, and `pinnedIn` the same files with the release each
 * pins, for the gate's report. The endpoint answers per package, not per release, so the range decides which pins are
 * named; when it cannot be read, or names none of the pins, every pin of the package is named and the finding is kept.
 *
 * @param {Array<{ package: string, id: number, severity: string, url: string, title: string, vulnerableVersions?: string }>} advisories - From `queryBulkAdvisories`.
 * @param {Array<{ name: string, version: string, file: string }>} pins - From `readDenoNpmPins`.
 * @param {string} threshold - The baseline's threshold severity.
 * @returns {Array<{ id: number, package: string, severity: string, ghsa: string, issue: string, url: string, dependents: Array<string>, pinnedIn: Array<string> }>}
 */
export function advisoriesToFindings(advisories, pins, threshold) {
  const floor = SEVERITIES.indexOf(threshold);
  return advisories
    .filter((advisory) => SEVERITIES.indexOf(advisory.severity) >= floor)
    .map((advisory) => {
      const ofPackage = pins.filter((pin) => pin.name === advisory.package);
      const inRange = ofPackage.filter(
        (pin) => inVulnerableRange(pin.version, advisory.vulnerableVersions ?? '') !== false
      );
      const pinning = inRange.length > 0 ? inRange : ofPackage;
      return {
        id: advisory.id,
        package: advisory.package,
        severity: advisory.severity,
        ghsa: advisory.url.replace('https://github.com/advisories/', ''),
        issue: advisory.title,
        url: advisory.url,
        dependents: [...new Set(pinning.map((pin) => pin.file))],
        pinnedIn: [...new Set(pinning.map((pin) => `${pin.file} (${pin.name}@${pin.version})`))]
      };
    });
}
