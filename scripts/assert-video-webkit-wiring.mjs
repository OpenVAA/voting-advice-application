#!/usr/bin/env node

/**
 * VIDEO WEBKIT WIRING GUARD.
 *
 * The video player's WebKit evidence (the autoplay rejection, the waiting loop and the reduced-motion paths in Desktop
 * Safari) comes from one Playwright project, `perm-question-video-webkit`, which runs only in CI: WebKit cannot be
 * installed in every development environment, so the project is declared only when `PLAYWRIGHT_WEBKIT` is set. Without
 * the gate, every local run declares a project whose browser is missing. The other half, the `e2e-video-webkit` job of
 * `.github/workflows/main.yaml` that sets the variable, is held by `infra/scripts/main-e2e-workflow.test.ts`.
 *
 * TWO checks:
 *
 *   Check 1 — `tests/playwright.config.ts` declares `perm-question-video-webkit` exactly once, inside the
 *     `process.env.PLAYWRIGHT_WEBKIT ? [ ... ] : []` conditional, with the `perm-question-video` spec as its
 *     `testMatch` and Desktop Safari as its device. This is a plain text read of a hand-authored file with one
 *     occurrence of each pattern.
 *   Check 2 — the project list `tests/scripts/e2e-project-graph.mjs` prints, run with `PLAYWRIGHT_WEBKIT` removed from
 *     the environment, holds no project named `perm-question-video-webkit`. This is the gate observed at config load
 *     rather than read from the source, and it also fails when the root `.env` sets the variable, because the config
 *     loads that file.
 *
 * Usage:
 *   node scripts/assert-video-webkit-wiring.mjs
 *
 * Exit codes:
 *   0 - both checks clean
 *   1 - at least one violation, or a named precondition failure (the config unreadable or failing to load)
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeOnly, projectGraph } from './lib/playwright-config.mjs';

const SELF = 'scripts/assert-video-webkit-wiring.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

const PROJECT = 'perm-question-video-webkit';
const GATE_VARIABLE = 'PLAYWRIGHT_WEBKIT';
const PLAYWRIGHT_CONFIG = 'tests/playwright.config.ts';

/** Run both checks, print each violation and set the exit code. */
function main() {
  const configSrc = readSource(PLAYWRIGHT_CONFIG);
  if (configSrc === null) {
    process.exitCode = 1;
    return;
  }

  let violations = 0;
  function violate(message) {
    violations++;
    console.error(`[ERROR] ${SELF}: ${message}`);
  }

  // --- Check 1: the project is declared once, inside the PLAYWRIGHT_WEBKIT conditional ---
  const config = codeOnly(configSrc);
  const nameDeclaration = `name: '${PROJECT}'`;
  const declarations = config.split(nameDeclaration).length - 1;
  const gate = config.match(/process\.env\.PLAYWRIGHT_WEBKIT\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[\]/);
  if (declarations !== 1) {
    violate(
      `${PLAYWRIGHT_CONFIG} declares '${PROJECT}' ${declarations} times; it must be declared exactly once, inside ` +
        `the ${GATE_VARIABLE} conditional.`
    );
  }
  if (!gate || !gate[1].includes(nameDeclaration)) {
    violate(
      `'${PROJECT}' is no longer inside a 'process.env.${GATE_VARIABLE} ? [ ... ] : []' conditional in ` +
        `${PLAYWRIGHT_CONFIG}. Without the gate every local run declares a WebKit project, and WebKit cannot be ` +
        'installed in every development environment.'
    );
  } else {
    const block = gate[1];
    if (!/testMatch:\s*fileMatch\('perm-question-video\.spec\.ts'\)/.test(block)) {
      violate(
        `'${PROJECT}' no longer matches the perm-question-video spec (testMatch: fileMatch('perm-question-video.spec.ts')).`
      );
    }
    if (!/devices\['Desktop Safari'\]/.test(block)) {
      violate(`'${PROJECT}' no longer runs in devices['Desktop Safari'], so it is no longer WebKit evidence.`);
    }
  }

  // --- Check 2: without the variable, the config declares no such project ---
  const env = { ...process.env };
  delete env[GATE_VARIABLE];
  const declared = projectGraph(SELF, env);
  if (declared === null) {
    violations++;
  } else if (declared.some(({ name }) => name === PROJECT)) {
    violate(
      `${PLAYWRIGHT_CONFIG} declares '${PROJECT}' with ${GATE_VARIABLE} unset. ` +
        `Either the gate is gone or the root .env sets ${GATE_VARIABLE}; a local run must not declare it.`
    );
  }

  console.info(`Video WebKit wiring guard: ${violations} violation(s).`);
  process.exitCode = violations > 0 ? 1 : 0;
}

function readSource(relativePath) {
  try {
    return readFileSync(path.resolve(REPO_ROOT, relativePath), 'utf8');
  } catch (error) {
    console.error(
      `[ERROR] ${SELF}: could not read '${relativePath}' (${error.message}). ` +
        'A file this guard cannot read is wiring it cannot verify, so this fails closed.'
    );
    return null;
  }
}

main();
