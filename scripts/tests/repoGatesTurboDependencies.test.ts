/**
 * The guards under `scripts/` type-check frontend modules, which resolve the `@openvaa/*` workspace packages from
 * their built `dist/`. `@openvaa/repo-gates` depends on none of them, so `scripts/turbo.json` orders its `test:unit`
 * after each one's build by name. This holds that list to the frontend's own workspace dependencies, so a package the
 * frontend adds cannot be type-checked by a guard while turbo is still building it.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Parses a JSON file under the repository root.
 * @param path - The repository-relative path.
 */
function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(join(REPO_ROOT, path), 'utf8')) as T;
}

interface Manifest {
  name: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/**
 * The names of the workspace packages a manifest depends on.
 * @param manifest - The package manifest.
 */
function workspaceDependencies(manifest: Manifest): Array<string> {
  return Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter(([, range]) => range.startsWith('workspace:'))
    .map(([name]) => name);
}

/**
 * Every workspace package by name, from the root manifest's `workspaces` globs as they are written in this repository.
 */
function workspaceManifests(): Map<string, Manifest> {
  const root = readJson<{ workspaces: Array<string> }>('package.json');
  const manifests = new Map<string, Manifest>();
  for (const pattern of root.workspaces) {
    const dirs = pattern.endsWith('/*')
      ? readdirNames(pattern.slice(0, -2)).map((name) => `${pattern.slice(0, -2)}/${name}`)
      : [pattern];
    for (const dir of dirs) {
      try {
        const manifest = readJson<Manifest>(`${dir}/package.json`);
        manifests.set(manifest.name, manifest);
      } catch {
        // A directory without a manifest is not a workspace.
      }
    }
  }
  return manifests;
}

/**
 * The entry names of a repository directory.
 * @param dir - The repository-relative directory.
 */
function readdirNames(dir: string): Array<string> {
  return readdirSync(join(REPO_ROOT, dir));
}

describe('the order of the repository guards after the package builds', () => {
  it('runs test:unit after the build of every built workspace package the frontend depends on', () => {
    const manifests = workspaceManifests();
    const own = new Set(workspaceDependencies(manifests.get('@openvaa/repo-gates')!));
    const expected = workspaceDependencies(manifests.get('@openvaa/frontend')!)
      .filter((name) => !own.has(name) && manifests.get(name)?.scripts?.build)
      .map((name) => `${name}#build`)
      .sort();

    const turbo = readJson<{ tasks: { 'test:unit': { dependsOn: Array<string> } } }>('scripts/turbo.json');
    const declared = turbo.tasks['test:unit'].dependsOn.filter((task) => task.includes('#')).sort();

    expect(expected.length).toBeGreaterThan(0);
    expect(declared).toEqual(expected);
  });
});
