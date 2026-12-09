/**
 * The no-inline-IAM-policies guard's WIRING and TEETH, asserted rather than described.
 *
 * The guard reads the Terraform under `infra/` and fails when an AWS identity would get a permission through an inline policy. It is only worth anything on the days it runs and on the days it can still fail: a guard deleted from the `lint:check` chain keeps passing when run by hand, and a guard whose patterns stopped matching keeps reporting green on a clean tree. This spec holds both properties, wiring by reading `package.json`, teeth by running the guard against its violating fixture root.
 *
 * The guard is run as a child process and never imported, so no copy of its patterns exists here to drift from the real ones.
 *
 * The invariant on the chain is MEMBERSHIP of the `&&` chain, never position, never the whole string, never the link count. Guards are appended to the chain freely, and an assertion on position or length reddens a correct append.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type { SpawnSyncReturns } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');

const GUARD_PATH = 'scripts/assert-no-inline-iam-policies.mjs';
const FIXTURE_VIOLATIONS = 'scripts/fixtures/no-inline-iam-policies/violations';
const FIXTURE_OK = 'scripts/fixtures/no-inline-iam-policies/ok';
const FIXTURE_EXPECTED = 'scripts/fixtures/no-inline-iam-policies/expected.violations';

/** The finding names the guard prints on the violating fixture root, one per banned form. */
const FINDING_NAMES = [
  'aws_iam_user_policy',
  'aws_iam_role_policy',
  'aws_iam_group_policy',
  'inline_policy',
  'aws_ssoadmin_permission_set_inline_policy',
  'aws_iam_policy_attachment',
  'aws_iam_*_policies_exclusive not empty',
  'module source outside the root',
  'awscc_iam_*_policy',
  'awscc_iam_* policies',
  'cloudformation stack',
  'path matches .tf.json file',
  'path matches symbolic link'
];

/** The directories the tests below build, removed after the run. */
const TEMP_DIRS: Array<string> = [];
afterAll(() => {
  for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

const ROOT_PACKAGE_JSON = JSON.parse(readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};

/**
 * Run the guard from the repository root.
 * @param args - The guard's arguments.
 * @returns The spawn result, with stdout and stderr as text.
 */
function runGuard(args: Array<string>): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [GUARD_PATH, ...args], { cwd: REPO_ROOT, encoding: 'utf8' });
}

describe('the no-inline-IAM-policies guard is wired so it actually runs', () => {
  it('keeps `yarn assert:no-inline-iam-policies` a blocking link of lint:check', () => {
    const links = ROOT_PACKAGE_JSON.scripts['lint:check'].split('&&').map((link) => link.trim());
    expect(links).toContain('yarn assert:no-inline-iam-policies');
  });

  it('points the registered script at the guard it claims to run', () => {
    // A chain link naming a script key that no longer exists fails with a bare "command not found", which names no invariant.
    expect(ROOT_PACKAGE_JSON.scripts['assert:no-inline-iam-policies']).toBe(
      'node scripts/assert-no-inline-iam-policies.mjs'
    );
  });

  it('keeps the guard file itself present and recognisable', () => {
    expect(readFileSync(resolve(REPO_ROOT, GUARD_PATH), 'utf8')).toContain('NO-INLINE-IAM-POLICIES GUARD');
  });
});

describe('the no-inline-IAM-policies guard still has teeth', () => {
  it('passes on the repository tree and says how many files it read', () => {
    const result = runGuard([]);
    expect(result.status).toBe(0);
    expect(result.stderr).toMatch(/[1-9]\d* \.tf file\(s\) read under 'infra'/);
  });

  it('fails on the violating fixture root and names every banned form', () => {
    const result = runGuard(['--root', FIXTURE_VIOLATIONS]);
    expect(result.status).toBe(1);
    // Matched on the whole line ending: `inline_policy` is also a substring of the permission-set finding's line.
    const lines = result.stdout.split('\n');
    for (const name of FINDING_NAMES)
      expect(
        lines.filter((line) => line.endsWith(`: ${name}`)),
        name
      ).not.toEqual([]);
  });

  it('passes on the clean fixture root', () => {
    const result = runGuard(['--root', FIXTURE_OK]);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
  });

  it('reports a symbolic link to an inline policy outside the root, which Terraform would follow', () => {
    const dir = mkdtempSync(join(tmpdir(), 'no-inline-iam-policies-'));
    TEMP_DIRS.push(dir);
    mkdirSync(join(dir, 'root'));
    mkdirSync(join(dir, 'outside'));
    writeFileSync(join(dir, 'root/main.tf'), 'resource "aws_iam_user" "u" {\n  name = "u"\n}\n');
    writeFileSync(join(dir, 'outside/iam.tf'), 'resource "aws_iam_role_policy" "p" {\n  role = "r"\n}\n');
    symlinkSync('../outside/iam.tf', join(dir, 'root/linked.tf'));
    const result = runGuard(['--root', join(dir, 'root')]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('linked.tf: path matches symbolic link');
  });

  it('reports exactly the committed findings on the violating fixture root, and reads both fixture roots', () => {
    const expected = readFileSync(resolve(REPO_ROOT, FIXTURE_EXPECTED), 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.startsWith('#'));
    const bad = runGuard(['--root', FIXTURE_VIOLATIONS]);
    expect(
      bad.stdout
        .split('\n')
        .filter((line) => line !== '')
        .sort()
    ).toEqual([...expected].sort());
    expect(bad.stderr).toMatch(/ [1-9]\d* \.tf file\(s\) read under /);
    expect(runGuard(['--root', FIXTURE_OK]).stderr).toMatch(/ [1-9]\d* \.tf file\(s\) read under /);
  });

  it('fails on a root that holds no .tf file, since it examined nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'no-inline-iam-policies-'));
    TEMP_DIRS.push(dir);
    const result = runGuard(['--root', dir]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('so nothing was examined');
  });

  it('fails on a root that cannot be read', () => {
    const dir = mkdtempSync(join(tmpdir(), 'no-inline-iam-policies-'));
    TEMP_DIRS.push(dir);
    const result = runGuard(['--root', join(dir, 'missing')]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/cannot read '[^']*missing'; nothing was examined/);
  });

  it('refuses an unknown argument with a usage error', () => {
    const result = runGuard(['--no-such-flag']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('usage:');
  });
});
