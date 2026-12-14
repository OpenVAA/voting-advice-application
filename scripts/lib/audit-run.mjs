/**
 * Classify one finished `yarn npm audit --json` run, merge its findings with those of the Edge Functions' pins, and
 * partition the merged findings against the accepted baseline.
 *
 * Node built-ins only, no build step: `scripts/assert-dependency-audit.mjs` imports it before anything is built,
 * and `packages/dev-seed/tests/auditBaselineShape.test.ts` unit-tests it.
 */

/**
 * Decide what one `yarn npm audit --json` run says, from its exit status AND its stdout.
 *
 * Stdout alone cannot tell a clean audit from one that never ran: both print nothing. The audit exits 0 when it
 * found nothing, and non-zero (or with no status at all, when a signal killed it) when it could not reach the
 * registry. Findings arrive one JSON object per line, and the audit exits non-zero whenever it prints any, so
 * non-blank output is findings whatever the status. The three outcomes:
 *
 * - `findings` -- at least one non-blank line; `lines` holds them, blank lines dropped.
 * - `clean` -- no output and exit status 0.
 * - `did-not-run` -- no output and any other status, `null` included. Never a pass.
 *
 * @param {{ status: number | null, stdout: string }} run - The audit's exit status (`null` when killed by a signal) and its stdout.
 * @returns {{ kind: 'clean' } | { kind: 'did-not-run', status: number | null } | { kind: 'findings', lines: Array<string> }}
 */
export function classifyAuditRun({ status, stdout }) {
  const lines = stdout.split('\n').filter((line) => line.trim().length > 0);
  if (lines.length > 0) return { kind: 'findings', lines };
  if (status === 0) return { kind: 'clean' };
  return { kind: 'did-not-run', status };
}

/**
 * @typedef {{ id: number, package: string, severity: string, ghsa: string, issue: string, url: string, dependents: Array<string>, pinnedIn?: Array<string> }} Finding
 * One advisory of either source, in the gate's shape. `pinnedIn` names the Edge Function pins it was found in.
 */

/**
 * Merge the Edge Function pins' findings into the lockfile audit's, one row per advisory id. An advisory both sources
 * report keeps the lockfile row and gains the pinning files, so the baseline is never handed the same id twice.
 *
 * @param {Array<Finding>} lockfileFindings - From the `yarn npm audit` run.
 * @param {Array<Finding>} denoFindings - From the Edge Functions' `npm:` pins.
 * @returns {Array<Finding>}
 */
export function mergeFindings(lockfileFindings, denoFindings) {
  const byId = new Map(lockfileFindings.map((finding) => [finding.id, { ...finding }]));
  for (const finding of denoFindings) {
    const known = byId.get(finding.id);
    if (!known) {
      byId.set(finding.id, { ...finding });
      continue;
    }
    known.dependents = [...new Set([...known.dependents, ...finding.dependents])];
    known.pinnedIn = [...new Set([...(known.pinnedIn ?? []), ...(finding.pinnedIn ?? [])])];
  }
  return [...byId.values()];
}

/**
 * Split the merged findings against the baseline's accepted ids. Run over both sources at once, so an accepted id only
 * the Edge Function pins report is accepted rather than stale.
 *
 * - `accepted` -- findings whose id the baseline accepts.
 * - `fresh` -- findings whose id it does not: the gate's red.
 * - `stale` -- accepted ids no finding carries, which a reviewed baseline update could drop.
 *
 * @template {{ id: number }} Finding
 * @param {Set<number>} acceptedIds - The baseline's advisory ids.
 * @param {Array<Finding>} findings - Both sources' findings, merged.
 * @returns {{ accepted: Array<Finding>, fresh: Array<Finding>, stale: Array<number> }}
 */
export function partitionFindings(acceptedIds, findings) {
  const found = new Set(findings.map((finding) => finding.id));
  return {
    accepted: findings.filter((finding) => acceptedIds.has(finding.id)),
    fresh: findings.filter((finding) => !acceptedIds.has(finding.id)),
    stale: [...acceptedIds].filter((id) => !found.has(id))
  };
}
