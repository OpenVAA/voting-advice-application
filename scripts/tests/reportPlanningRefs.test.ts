/**
 * The planning-reference report, `scripts/report-planning-refs.mjs`, detects what it claims to and blocks nothing.
 *
 * The self-test compares the committed fixtures under `scripts/fixtures/report-planning-refs/` with the scan: every row the report counts has one comment occurrence among them, beside the shapes it must not count (strings, test titles, markup text, bare `see` pointers, the allowlisted encoding name, a `#` that is shell code). Running it here proves detection on every unit run. The report mode runs on the real tree and must exit 0 whatever it finds, since the report is not a gate.
 */

import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { SpawnSyncReturns } from 'node:child_process';

/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REPORT = 'scripts/report-planning-refs.mjs';

/**
 * Run the report from the repository root.
 * @param args - The report's arguments.
 * @returns The spawn result.
 */
function runReport(...args: Array<string>): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [REPORT, ...args], { cwd: REPO_ROOT, encoding: 'utf8' });
}

describe('the planning-reference report', () => {
  it('finds exactly the expected comment occurrences in every fixture', () => {
    const result = runReport('--self-test');
    expect(result.stdout).toContain('0 failing');
    expect(result.status).toBe(0);
  });

  it('prints its fourteen rows', () => {
    const result = runReport('--print-rows');
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split('\n')).toHaveLength(14);
  });

  // The scan reads every tracked source file: about a second alone, several when `yarn test:unit` runs the workspaces in parallel.
  it('reports on the tree and exits 0', { timeout: 60_000 }, () => {
    const result = runReport();
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^planning-reference report: \d+ findings/m);
  });

  it('exits 2 on an unknown argument', () => {
    expect(runReport('--enforce').status).toBe(2);
  });
});
