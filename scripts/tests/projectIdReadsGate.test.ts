/**
 * The project-id-reads guard's teeth, shown on planted reads.
 *
 * Each case copies the frontend's source tree, the guard, the two shared modules it imports and its fixture pair into a temporary directory with the repository's layout, plants one change, and runs the guard there as a child process. The guard resolves every path from its own location, so the copy is the tree it scans.
 */

import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { SpawnSyncReturns } from 'node:child_process';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const GUARD_PATH = 'scripts/assert-project-id-reads.mjs';

const COPIED_PATHS = [
  'apps/frontend/src',
  GUARD_PATH,
  'scripts/lib/comment-spans.mjs',
  'scripts/lib/text-guard.mjs',
  'scripts/fixtures/assert-project-id-reads.input.ts',
  'scripts/fixtures/assert-project-id-reads.expected.ts.violations'
];

/** The files the guard requires in its corpus. */
const ANCHOR_FILES = [
  'apps/frontend/src/hooks.server.ts',
  'apps/frontend/src/env.ts',
  'apps/frontend/src/lib/api/dataProvider.ts',
  'apps/frontend/src/lib/server/project/resolution.ts'
];

let copyRoot: string | undefined;

afterEach(() => {
  if (copyRoot) rmSync(copyRoot, { recursive: true, force: true });
  copyRoot = undefined;
});

/**
 * Copy the guarded tree into a fresh temporary directory.
 * @returns The copy's root.
 */
function makeCopy(): string {
  copyRoot = mkdtempSync(join(tmpdir(), 'project-id-reads-'));
  for (const rel of COPIED_PATHS) cpSync(resolve(REPO_ROOT, rel), join(copyRoot, rel), { recursive: true });
  return copyRoot;
}

/**
 * Append a line to a file of the copy.
 * @param root - The copy's root.
 * @param rel - The file, relative to the root.
 * @param text - The line to append.
 * @returns The appended line's 1-based number.
 */
function plant(root: string, rel: string, text: string): number {
  const path = join(root, rel);
  let existing = '';
  try {
    existing = readFileSync(path, 'utf8');
  } catch {
    existing = '';
  }
  const prefix = existing.length === 0 || existing.endsWith('\n') ? '' : '\n';
  appendFileSync(path, `${prefix}${text}\n`);
  return (existing + prefix).split('\n').length;
}

/**
 * Run the guard in a copy.
 * @param root - The copy's root.
 * @returns The spawn result, with stdout and stderr as text.
 */
function runGuard(root: string): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [GUARD_PATH], { cwd: root, encoding: 'utf8' });
}

describe('wiring', () => {
  it('the script runs the guard and lint:check runs the script', () => {
    const { scripts } = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(scripts['assert:project-id-reads']).toBe(`node ${GUARD_PATH}`);
    expect(scripts['lint:check'].split('&&').map((link) => link.trim())).toContain('yarn assert:project-id-reads');
  });
});

describe('the project-id-reads guard', { timeout: 30_000 }, () => {
  it('passes on a clean copy and prints its corpus size', () => {
    const result = runGuard(makeCopy());
    expect(result.stderr).not.toContain('[ERROR]');
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/corpus: [1-9]\d* files under apps\/frontend\/src/);
  });

  it('fails on a `constants.PUBLIC_PROJECT_ID` read in a route, naming the file and line', () => {
    const root = makeCopy();
    const file = 'apps/frontend/src/routes/+layout.server.ts';
    const line = plant(root, file, 'export const p = constants.PUBLIC_PROJECT_ID;');
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${file}:${line} reads PUBLIC_PROJECT_ID`);
  });

  it("fails on a `'PUBLIC_PROJECT_ID'` string in a new server module", () => {
    const root = makeCopy();
    const file = 'apps/frontend/src/lib/server/planted.ts';
    writeFileSync(join(root, file), "export const p = env['PUBLIC_PROJECT_ID'];\n");
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${file}:1 reads PUBLIC_PROJECT_ID`);
  });

  it('fails on a read in a `.svelte` file', () => {
    const root = makeCopy();
    const file = 'apps/frontend/src/routes/+layout.svelte';
    const line = plant(root, file, '<p>{constants.PUBLIC_PROJECT_ID}</p>');
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${file}:${line} reads PUBLIC_PROJECT_ID`);
  });

  it('passes on a comment naming the variable in a route file', () => {
    const root = makeCopy();
    plant(root, 'apps/frontend/src/routes/+layout.server.ts', '// PUBLIC_PROJECT_ID is resolved per request.');
    const result = runGuard(root);
    expect(result.stderr).not.toContain('[ERROR]');
    expect(result.status).toBe(0);
  });

  it('passes on a read in a test file', () => {
    const root = makeCopy();
    writeFileSync(join(root, 'apps/frontend/src/lib/foo.test.ts'), 'export const p = constants.PUBLIC_PROJECT_ID;\n');
    const result = runGuard(root);
    expect(result.stderr).not.toContain('[ERROR]');
    expect(result.status).toBe(0);
  });

  it('fails when the resolution module, an anchor, is missing from the corpus', () => {
    const root = makeCopy();
    rmSync(join(root, 'apps/frontend/src/lib/server/project/resolution.ts'));
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("the anchor 'apps/frontend/src/lib/server/project/resolution.ts'");
    expect(result.stderr).toContain('CHECK 0 FAILED');
  });

  it('fails when its corpus falls below its floor', () => {
    const root = makeCopy();
    rmSync(join(root, 'apps/frontend/src'), { recursive: true });
    for (const rel of ANCHOR_FILES) cpSync(resolve(REPO_ROOT, rel), join(root, rel));
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/yields 4 file\(s\), below the floor/);
    expect(result.stderr).not.toContain('the anchor');
  });

  it('fails when its scanner does not flag the fixture exactly as committed', () => {
    const root = makeCopy();
    const line = plant(
      root,
      'scripts/fixtures/assert-project-id-reads.input.ts',
      'export const p = constants.PUBLIC_PROJECT_ID;'
    );
    const result = runGuard(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('[ERROR]');
    expect(result.stdout).toContain(
      `reported but not expected: scripts/fixtures/assert-project-id-reads.input.ts:${line}`
    );
  });
});
