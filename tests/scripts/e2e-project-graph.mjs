#!/usr/bin/env node
/**
 * e2e-project-graph.mjs -- print the project graph of `tests/playwright.config.ts` as JSON, for `e2e-timing.mjs --graph`.
 *
 * Usage: node tests/scripts/e2e-project-graph.mjs [--out <file>]
 *
 * WHY THIS EXISTS: Playwright's JSON reporter writes each project's name and settings but not its `dependencies` or `teardown`, and those decide the scheduling phases a run is cut into. The graph can only be read from the configuration itself, so this script loads it, through tsx, and writes `{ globalWorkers, globalFullyParallel, projects: [{ name, deps, teardown, workers, fullyParallel }] }`: `deps` is the project's `dependencies` or `[]`, and `teardown`, `workers` and `fullyParallel` are the project's own or `null`.
 *
 * It loads the configuration only: it starts no browser, no server and no test. The configuration reads the environment when it is loaded (`E2E_SLOW_HOST` sets the global worker count; the `PLAYWRIGHT_*` opt-in variables add projects), so the graph is the one the current environment would run. This script sets and unsets no variable. Whatever the configuration prints while it loads goes to standard error, so standard output holds the JSON alone. A configuration that throws exits 1 with its message.
 */

import fs from 'node:fs';
import path from 'node:path';
import { tsImport } from 'tsx/esm/api';
import { repoRoot, resolveFromRepo } from './e2e-report.mjs';

const args = process.argv.slice(2);
let outFile = '';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--out') {
    if (i + 1 >= args.length) {
      console.error('e2e-project-graph.mjs: --out requires a value');
      process.exit(2);
    }
    outFile = args[i + 1];
    i += 1;
  } else {
    console.error(`e2e-project-graph.mjs: unexpected argument '${args[i]}'`);
    process.exit(2);
  }
}

const configPath = path.join(repoRoot, 'tests', 'playwright.config.ts');
const { log, info } = console;
// reason: the configuration's dotenv load prints through console.log, which would put a line ahead of the JSON on standard output; it is sent to standard error while the configuration loads.
// eslint-disable-next-line no-console
console.log = console.error;
console.info = console.error;
let config;
try {
  config = (await tsImport(configPath, import.meta.url)).default;
} catch (error) {
  console.error(`e2e-project-graph.mjs: loading ${configPath} failed: ${error?.message ?? error}`);
  process.exit(1);
} finally {
  // eslint-disable-next-line no-console
  console.log = log;
  console.info = info;
}

/** A value, or `null` when it is undefined. */
function orNull(value) {
  return value === undefined ? null : value;
}

const graph = {
  globalWorkers: orNull(config.workers),
  globalFullyParallel: orNull(config.fullyParallel),
  projects: (config.projects ?? []).map((project) => ({
    name: project.name,
    deps: project.dependencies ?? [],
    teardown: orNull(project.teardown),
    workers: orNull(project.workers),
    fullyParallel: orNull(project.fullyParallel)
  }))
};
const json = `${JSON.stringify(graph, null, 2)}\n`;
if (outFile === '') process.stdout.write(json);
else fs.writeFileSync(resolveFromRepo(outFile), json);
