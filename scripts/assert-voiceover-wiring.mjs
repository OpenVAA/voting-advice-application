#!/usr/bin/env node
// KEEP-GUARD: a VoiceOver project in a default run takes over the Mac's screen reader or replaces the settings row during the permutation chain.

/**
 * VOICEOVER WIRING GUARD.
 *
 * The VoiceOver projects (`voiceover-warmup`, `voiceover`, `voiceover-video-setup`, `voiceover-video-teardown`, `voiceover-video`,
 * `voiceover-tools-setup`, `voiceover-tools-teardown` and `voiceover-tools`) need macOS, a set-up VoiceOver and a Mac left alone while they run, and the setups of the last two walks replace the `app_settings` row
 * outside the perm serial chain. So they are declared only when `PLAYWRIGHT_VOICEOVER` is set, and a run with the
 * variable must name exactly one project. A project that leaks out of the gate would be scheduled in every default run, where
 * it can only fail, or would re-seed the settings in the middle of the perm chain.
 *
 * TWO checks, both observed at config load rather than read from the source:
 *
 *   Check 1 — `playwright test -c tests/playwright.config.ts --list`, run with `PLAYWRIGHT_VOICEOVER` set, is refused by
 *     the config's own message both when it names no project and when it names two.
 *   Check 2 — the project list `tests/scripts/e2e-project-graph.mjs` prints, run with `PLAYWRIGHT_VOICEOVER` removed from
 *     the environment, holds no project whose name starts with `voiceover`. It also fails when the root `.env` sets the
 *     variable, because the config loads that file.
 *
 * Usage:
 *   node scripts/assert-voiceover-wiring.mjs
 *
 * Exit codes:
 *   0 - both checks clean
 *   1 - at least one violation, or a named precondition failure (the config failing to load)
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectGraph } from './lib/playwright-config.mjs';

const SELF = 'scripts/assert-voiceover-wiring.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

const PROJECT_PREFIX = 'voiceover';
const GATE_VARIABLE = 'PLAYWRIGHT_VOICEOVER';
const REFUSAL = `${GATE_VARIABLE} is set`;
const PLAYWRIGHT_CONFIG = 'tests/playwright.config.ts';
const PLAYWRIGHT_CLI = path.resolve(REPO_ROOT, 'node_modules', '@playwright', 'test', 'cli.js');

/** Run both checks, print each violation and set the exit code. */
function main() {
  let violations = 0;
  function violate(message) {
    violations++;
    console.error(`[ERROR] ${SELF}: ${message}`);
  }

  // --- Check 1: the config refuses the variable in a run that does not name exactly one project ---
  for (const projects of [[], ['voiceover', 'voiceover-video']]) {
    const { status, output } = listWithGate(projects);
    if (!status || !output.includes(REFUSAL)) {
      violate(
        `${PLAYWRIGHT_CONFIG} must refuse ${GATE_VARIABLE} in a run that does not name exactly one project, but a ` +
          `listing that names ${projects.length} exited ${status} without that refusal. Two walks would share one ` +
          'screen reader, and a full run would replace the app_settings row in the middle of the perm chain. The ' +
          `listing's last lines:\n${output.trim().split('\n').slice(-10).join('\n')}`
      );
    }
  }

  // --- Check 2: without the variable, the config declares no voiceover project ---
  const env = { ...process.env };
  delete env[GATE_VARIABLE];
  const declared = projectGraph(SELF, env);
  if (declared === null) {
    violations++;
  } else {
    const leaked = declared.map(({ name }) => name).filter((name) => name.startsWith(PROJECT_PREFIX));
    if (leaked.length > 0) {
      violate(
        `${PLAYWRIGHT_CONFIG} declares ${leaked.join(', ')} with ${GATE_VARIABLE} unset. ` +
          `Either the gate is gone or the root .env sets ${GATE_VARIABLE}; a default run must not declare them.`
      );
    }
  }

  console.info(`VoiceOver wiring guard: ${violations} violation(s).`);
  process.exitCode = violations > 0 ? 1 : 0;
}

/**
 * List the tests of the given projects with the gate variable set, as the runner loads the config: the refusal applies
 * only where `TEST_WORKER_INDEX` is unset.
 */
function listWithGate(projects) {
  const env = { ...process.env, [GATE_VARIABLE]: '1' };
  delete env.TEST_WORKER_INDEX;
  const { status, error, stdout, stderr } = spawnSync(
    process.execPath,
    [
      PLAYWRIGHT_CLI,
      'test',
      '-c',
      PLAYWRIGHT_CONFIG,
      '--list',
      ...projects.flatMap((project) => ['--project', project])
    ],
    { cwd: REPO_ROOT, env, encoding: 'utf8', maxBuffer: 1 << 28 }
  );
  return { status, output: `${stdout ?? ''}${stderr ?? ''}${error?.message ?? ''}` };
}

main();
