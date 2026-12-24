/**
 * What the wiring guards share when they check `tests/playwright.config.ts`: a source with its comments removed, and
 * the projects the config declares in a given environment.
 *
 * Node built-ins only, no build step: the guards that import it run before anything is built.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GRAPH_SCRIPT = 'tests/scripts/e2e-project-graph.mjs';

/**
 * A source with its block comments and whole-line `//` comments removed, so a doc mention is not read as code.
 *
 * @param src - The source text.
 * @returns The text without those comments.
 */
export function codeOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * The projects `tests/playwright.config.ts` declares when it is loaded in the given environment.
 *
 * @param self - The guard's own path, the prefix of the lines printed when the config cannot be loaded.
 * @param env - The environment to load the config in.
 * @returns The `projects` of `tests/scripts/e2e-project-graph.mjs`, or null when the script fails, its stderr printed.
 */
export function projectGraph(self, env) {
  const { status, error, stdout, stderr } = spawnSync(process.execPath, [GRAPH_SCRIPT], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
    maxBuffer: 1 << 28
  });
  if (status !== 0) {
    console.error(
      `[ERROR] ${self}: '${GRAPH_SCRIPT}' failed (${error?.message ?? `exit ${status}`}). Without the project list ` +
        `the gate cannot be observed, so this fails closed. Its stderr:\n${(stderr ?? '').trim()}`
    );
    return null;
  }
  return JSON.parse(stdout).projects;
}
