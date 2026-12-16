/**
 * The pre-commit hook's ESLint runner, `scripts/lint-staged-eslint.mjs`: which repo-wide lint scope a staged path falls in,
 * and how the scopes are read from the workspaces' `lint` scripts and the root `lint:check`.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readLintScopes, scopeFor } from '../lint-staged-eslint.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

describe('scopeFor on the repository scopes', () => {
  const scopes = readLintScopes(REPO_ROOT);

  it('maps a frontend source file to @openvaa/frontend, relative to its directory', () => {
    expect(scopeFor('apps/frontend/src/x.ts', scopes)).toEqual({
      scope: expect.objectContaining({ name: '@openvaa/frontend', dir: 'apps/frontend' }),
      path: 'src/x.ts'
    });
  });

  it('maps an Edge Function to @openvaa/supabase and leaves the rest of that workspace unscoped', () => {
    expect(scopeFor('apps/supabase/supabase/functions/a/index.ts', scopes)).toEqual({
      scope: expect.objectContaining({ name: '@openvaa/supabase', dir: 'apps/supabase' }),
      path: 'supabase/functions/a/index.ts'
    });
    expect(scopeFor('apps/supabase/scripts/lint-schema.mjs', scopes)).toBeUndefined();
  });

  it('maps only the linted fixtures of @openvaa/repo-gates, and nothing under .planning', () => {
    expect(scopeFor('scripts/fixtures/project-scoped-queries/x.ts', scopes)).toEqual({
      scope: expect.objectContaining({ name: '@openvaa/repo-gates', dir: 'scripts' }),
      path: 'fixtures/project-scoped-queries/x.ts'
    });
    expect(scopeFor('scripts/assert-x.mjs', scopes)).toBeUndefined();
    expect(scopeFor('scripts/fixtures/declared-imports/x.ts', scopes)).toBeUndefined();
    expect(scopeFor('.planning/x.mjs', scopes)).toBeUndefined();
    expect(scopeFor('.claude/x.mjs', scopes)).toBeUndefined();
    expect(scopeFor('eslint.config.mjs', scopes)).toBeUndefined();
  });

  it('maps an E2E spec to the root tests scope', () => {
    expect(scopeFor('tests/tests/specs/x.spec.ts', scopes)).toEqual({
      scope: expect.objectContaining({ dir: '' }),
      path: 'tests/tests/specs/x.spec.ts'
    });
  });

  it('does not take a sibling directory sharing a prefix for the scope', () => {
    expect(scopeFor('apps/frontend-old/src/x.ts', scopes)).toBeUndefined();
    expect(scopeFor('tests-old/x.ts', scopes)).toBeUndefined();
  });
});

describe('readLintScopes on a synthetic tree', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'lint-scopes-'));
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function pkg(dir: string, content: object) {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify(content));
  }

  it('reads each workspace lint script and the root lint:check eslint commands', () => {
    pkg('.', {
      workspaces: ['packages/*', 'tools'],
      scripts: { 'lint:check': 'turbo run lint && eslint tests e2e && yarn x' }
    });
    pkg('packages/a', { name: '@x/a', scripts: { lint: 'eslint .' } });
    pkg('packages/b', { name: '@x/b', scripts: {} });
    pkg('tools', { name: '@x/tools', scripts: { lint: 'eslint fixtures/one fixtures/two' } });
    expect(readLintScopes(root)).toEqual(
      expect.arrayContaining([
        { name: '@x/a', dir: 'packages/a', paths: ['.'] },
        { name: '@x/tools', dir: 'tools', paths: ['fixtures/one', 'fixtures/two'] },
        { name: '(root lint:check)', dir: '', paths: ['tests', 'e2e'] }
      ])
    );
    expect(readLintScopes(root)).toHaveLength(3);
  });

  it('throws naming the workspace whose lint script is not of the form eslint <paths>', () => {
    pkg('.', { workspaces: ['packages/*'], scripts: { 'lint:check': 'turbo run lint' } });
    pkg('packages/odd', { name: '@x/odd', scripts: { lint: 'eslint --max-warnings 0 .' } });
    expect(() => readLintScopes(root)).toThrow(/@x\/odd/);
  });
});
