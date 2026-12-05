/**
 * Read the npm releases the Edge Functions load, as Deno itself resolves them: `deno info --json <function>/index.ts`
 * for every function directory, whose `npmPackages` map names every npm release the function's module graph pulls in,
 * the pinned packages and their own dependencies alike.
 *
 * Node built-ins only, no build step: `scripts/assert-dependency-audit.mjs` imports it before anything is built, and
 * `scripts/tests/denoNpmPinsAudit.test.ts` unit-tests it with an injected `deno info` run.
 *
 * The read fails closed: a `deno info` that exits non-zero or prints something other than its JSON, a function graph
 * with no npm package, a module Deno could not resolve, or a `jsr:` or `http(s):` module, whose code the npm audit
 * cannot see, makes the whole read `did-not-run` rather than a tree with one release fewer.
 */

import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

/** A module scheme whose code comes from outside npm, so the bulk advisory endpoint knows nothing about it. */
const UNAUDITED_MODULE = /^(?:jsr|https?):/;

/**
 * @typedef {{ status: number | null, stdout: string, stderr: string }} DenoInfoRun
 * One finished `deno info --json` run.
 * @typedef {(entry: string, cwd: string) => DenoInfoRun} RunDenoInfo
 * Runs `deno info --json <entry>` in `cwd`, the functions directory, so Deno reads the functions' `deno.json`.
 */

/**
 * Read every npm release the functions load.
 *
 * @param {string} functionsDir - The functions directory, `apps/supabase/supabase/functions` in the repository.
 * @param {{ runDenoInfo?: RunDenoInfo }} [options] - The `deno info` runner, injectable for tests.
 * @returns {{ kind: 'pins', pins: Array<{ name: string, version: string, file: string, direct: boolean }> } | { kind: 'did-not-run', reason: string }}
 *   `file` is the function's entry point, `<function>/index.ts`, relative to `functionsDir`. `direct` is true for a
 *   release the function's own code imports as an `npm:` specifier, false for one only those releases depend on. A
 *   tree with no function directory is `did-not-run`: the repository always has functions, so an empty read means the
 *   wrong directory.
 */
export function readDenoNpmPins(functionsDir, { runDenoInfo = denoInfo } = {}) {
  let functions;
  try {
    functions = functionDirs(functionsDir);
  } catch (error) {
    return {
      kind: 'did-not-run',
      reason: `${functionsDir} could not be read (${error instanceof Error ? error.message : String(error)}).`
    };
  }
  if (functions.length === 0) {
    return { kind: 'did-not-run', reason: `${functionsDir} holds no function directory.` };
  }

  /** @type {Array<{ name: string, version: string, file: string, direct: boolean }>} */
  const pins = [];
  for (const fn of functions) {
    const file = `${fn}/index.ts`;
    const run = runDenoInfo(file, functionsDir);
    if (run.status !== 0) {
      return {
        kind: 'did-not-run',
        reason: `deno info --json ${file} exited ${run.status}: ${run.stderr.trim().slice(0, 400)}`
      };
    }
    /** @type {{ modules?: Array<{ kind?: string, specifier?: string, npmPackage?: string, error?: string }>, npmPackages?: Record<string, { name: string, version: string }> } | null} */
    let info;
    try {
      info = JSON.parse(run.stdout);
    } catch (error) {
      return {
        kind: 'did-not-run',
        reason: `deno info --json ${file} printed something other than JSON (${error instanceof Error ? error.message : String(error)}).`
      };
    }
    const modules = Array.isArray(info?.modules) ? info.modules : [];
    const unresolved = modules.find((module) => typeof module?.error === 'string');
    if (unresolved) {
      return {
        kind: 'did-not-run',
        reason: `${file} reaches ${unresolved.specifier}, which Deno could not resolve: ${unresolved.error}`
      };
    }
    const unaudited = modules.find((module) => UNAUDITED_MODULE.test(String(module?.specifier)));
    if (unaudited) {
      return {
        kind: 'did-not-run',
        reason: `${file} loads ${unaudited.specifier}, which this audit cannot see: only npm releases are audited.`
      };
    }
    const packages = Object.entries(info?.npmPackages ?? {});
    if (packages.length === 0) {
      return { kind: 'did-not-run', reason: `deno info --json ${file} names no npm package.` };
    }
    const imported = new Set(modules.filter((module) => module?.kind === 'npm').map((module) => module.npmPackage));
    for (const [key, { name, version }] of packages) pins.push({ name, version, file, direct: imported.has(key) });
  }
  return { kind: 'pins', pins };
}

/**
 * The function directories under `dir`, in a stable order. A directory whose name starts with `_`, such as `_shared`,
 * is a module the functions import, not a function.
 *
 * @param {string} dir - The functions directory.
 * @returns {Array<string>}
 */
function functionDirs(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();
}

/**
 * Run the workspace's pinned Deno, the devDependency of `@openvaa/supabase`.
 *
 * @type {RunDenoInfo}
 */
function denoInfo(entry, cwd) {
  let denoBin;
  try {
    denoBin = createRequire(import.meta.url).resolve('deno/bin.cjs');
  } catch (error) {
    return {
      status: null,
      stdout: '',
      stderr: `the deno package is not installed (${error instanceof Error ? error.message : String(error)}); run yarn install.`
    };
  }
  const run = spawnSync(process.execPath, [denoBin, 'info', '--json', resolve(cwd, entry)], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  });
  return {
    status: run.status,
    stdout: run.stdout ?? '',
    stderr: run.stderr || (run.error ? run.error.message : '')
  };
}
