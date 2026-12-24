/**
 * The pre-commit hook's ESLint task: lints the staged files exactly as the repo-wide lint (`yarn lint:check`) would.
 *
 * The repo-wide lint runs each workspace's `lint` script from that workspace's directory and the root `lint:check`'s own
 * `eslint <paths>` commands from the root. A staged file is linted with `--fix` by the scope that contains it, from that
 * scope's directory; a staged file no scope contains is left alone, as the repo-wide lint leaves it. Node built-ins only.
 *
 * Usage (lint-staged appends the staged paths): `node scripts/lint-staged-eslint.mjs <path>...`
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * One scope of the repo-wide lint.
 *
 * @typedef {object} LintScope
 * @property {string} name - The workspace's package name, or `(root lint:check)` for the root's own commands.
 * @property {string} dir - The directory ESLint runs in, relative to the repository root with `/`; `''` for the root.
 * @property {Array<string>} paths - The paths the lint names, relative to `dir`.
 */

const ROOT_SCOPE_NAME = '(root lint:check)';

/**
 * The paths of an `eslint <paths>` command, or `undefined` when the command has any other form.
 *
 * @param {string} command - One shell command.
 * @returns {Array<string> | undefined} The paths, at least one.
 */
function eslintPaths(command) {
  const words = command.trim().split(/\s+/);
  if (words[0] !== 'eslint' || words.length < 2) return undefined;
  const paths = words.slice(1);
  if (paths.some((word) => !/^[\w./@-]+$/.test(word) || word.startsWith('-'))) return undefined;
  return paths.map((path) => path.replace(/\/+$/, '') || '.');
}

/**
 * The workspace directories the root `package.json` declares, relative to the root. A pattern is a literal directory or
 * one ending in `/*`.
 *
 * @param {string} rootDir - The repository root.
 * @param {Array<string>} patterns - The root `package.json` `workspaces`.
 * @returns {Array<string>} The directories holding a `package.json`.
 */
function workspaceDirs(rootDir, patterns) {
  const dirs = [];
  for (const pattern of patterns) {
    if (pattern.endsWith('/*')) {
      const parent = pattern.slice(0, -2);
      if (!existsSync(join(rootDir, parent))) continue;
      for (const entry of readdirSync(join(rootDir, parent), { withFileTypes: true }))
        if (entry.isDirectory()) dirs.push(`${parent}/${entry.name}`);
    } else if (pattern.includes('*')) {
      throw new Error(`lint-staged-eslint: unsupported workspaces pattern "${pattern}"`);
    } else {
      dirs.push(pattern);
    }
  }
  return dirs.filter((dir) => existsSync(join(rootDir, dir, 'package.json')));
}

/**
 * Reads the scopes of the repo-wide lint: every workspace's `lint` script and the `eslint <paths>` commands of the root
 * `lint:check`.
 *
 * @param {string} rootDir - The repository root.
 * @returns {Array<LintScope>} The scopes.
 * @throws {Error} When a workspace's `lint` script is not of the form `eslint <paths>`, naming the workspace.
 */
export function readLintScopes(rootDir) {
  const rootPackage = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
  /** @type {Array<LintScope>} */
  const scopes = [];
  for (const dir of workspaceDirs(rootDir, rootPackage.workspaces ?? [])) {
    const workspace = JSON.parse(readFileSync(join(rootDir, dir, 'package.json'), 'utf8'));
    const lint = workspace.scripts?.lint;
    if (lint === undefined) continue;
    const paths = eslintPaths(lint);
    if (!paths)
      throw new Error(
        `lint-staged-eslint: the lint script of ${workspace.name ?? dir} ("${lint}") is not of the form "eslint <paths>"; teach scripts/lint-staged-eslint.mjs its scope`
      );
    scopes.push({ name: workspace.name ?? dir, dir, paths });
  }
  /** @type {string} */
  const lintCheck = rootPackage.scripts?.['lint:check'] ?? '';
  const rootPaths = lintCheck.split('&&').flatMap((command) => eslintPaths(command) ?? []);
  if (rootPaths.length > 0) scopes.push({ name: ROOT_SCOPE_NAME, dir: '', paths: rootPaths });
  return scopes;
}

/**
 * Whether `path` is `base` or lies under it; both relative with `/`, `.` standing for everything.
 *
 * @param {string} path - The path.
 * @param {string} base - The containing path.
 * @returns {boolean} Whether `base` contains `path`.
 */
function contains(path, base) {
  return base === '.' || base === '' || path === base || path.startsWith(`${base}/`);
}

/**
 * The scope that lints a path, and the path relative to that scope's directory.
 *
 * @param {string} path - A path relative to the repository root, with `/`.
 * @param {Array<LintScope>} scopes - The scopes of {@link readLintScopes}.
 * @returns {{ scope: LintScope, path: string } | undefined} The scope with the deepest directory that contains the path, or
 *   `undefined` when no scope lints it.
 */
export function scopeFor(path, scopes) {
  let found;
  for (const scope of scopes) {
    if (!contains(path, scope.dir)) continue;
    const inDir = scope.dir === '' ? path : path.slice(scope.dir.length + 1);
    if (!scope.paths.some((base) => contains(inDir, base))) continue;
    if (!found || scope.dir.length > found.scope.dir.length) found = { scope, path: inDir };
  }
  return found;
}

/**
 * The ESLint binary a script run in `dir` would find: the nearest `node_modules/.bin/eslint` from `dir` up to the root.
 *
 * @param {string} rootDir - The repository root.
 * @param {string} dir - The scope's directory, absolute.
 * @returns {string} The binary's path.
 */
function eslintBinary(rootDir, dir) {
  for (let current = dir; ; current = dirname(current)) {
    const candidate = join(current, 'node_modules', '.bin', 'eslint');
    if (existsSync(candidate)) return candidate;
    if (current === rootDir || dirname(current) === current) break;
  }
  throw new Error(`lint-staged-eslint: no eslint binary between ${dir} and ${rootDir}`);
}

/**
 * Lints the given files with `--fix`, one ESLint process per scope, and returns the exit status: 1 when any process
 * failed, otherwise 0.
 *
 * @param {string} rootDir - The repository root.
 * @param {Array<string>} files - The staged paths, absolute or relative to the current directory.
 * @returns {number} The exit status.
 */
export function lintStaged(rootDir, files) {
  const scopes = readLintScopes(rootDir);
  /** @type {Map<LintScope, Array<string>>} */
  const byScope = new Map();
  for (const file of files) {
    const fromRoot = relative(rootDir, isAbsolute(file) ? file : resolve(file))
      .split(sep)
      .join('/');
    const hit = scopeFor(fromRoot, scopes);
    if (!hit) continue;
    byScope.set(hit.scope, [...(byScope.get(hit.scope) ?? []), hit.path]);
  }
  let status = 0;
  for (const [scope, paths] of byScope) {
    const cwd = join(rootDir, scope.dir);
    const result = spawnSync(eslintBinary(rootDir, cwd), ['--fix', '--no-warn-ignored', ...paths], {
      cwd,
      stdio: 'inherit'
    });
    if (result.status !== 0) {
      console.error(`lint-staged-eslint: ESLint failed for ${scope.name} (in ${scope.dir || '.'})`);
      status = 1;
    }
  }
  return status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = lintStaged(resolve(dirname(fileURLToPath(import.meta.url)), '..'), process.argv.slice(2));
}
