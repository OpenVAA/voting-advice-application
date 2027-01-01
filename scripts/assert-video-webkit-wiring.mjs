#!/usr/bin/env node

/**
 * VIDEO WEBKIT AND OTHER BROWSERS WIRING GUARD.
 *
 * The video player's WebKit evidence (the autoplay rejection, the waiting loop and the reduced-motion paths in Desktop
 * Safari) comes from one Playwright project, `perm-question-video-webkit`. It and the projects that run the
 * `perm-org-matching` specs in the engines of Safari and Firefox are declared only when `PLAYWRIGHT_OTHER_BROWSERS` is
 * set. Without the gate, every local run declares projects whose browsers may be missing, since WebKit cannot be
 * installed in every development environment, and their setups replace the `app_settings` row outside the perm serial
 * chain, under other specs. The other half, the `e2e-other-browsers` job of `.github/workflows/main.yaml` that sets the
 * variable, is held by `infra/scripts/main-e2e-workflow.test.ts`.
 *
 * TWO checks:
 *
 *   Check 1 — `tests/playwright.config.ts` declares `perm-question-video-webkit` exactly once, inside the
 *     `process.env.PLAYWRIGHT_OTHER_BROWSERS ? [ ... ] : []` conditional, with the `perm-question-video` spec as its
 *     `testMatch` and Desktop Safari as its device. This is a plain text read of a hand-authored file with one
 *     occurrence of each pattern in the project's declaration.
 *   Check 2 — the project list `tests/scripts/e2e-project-graph.mjs` prints, run with `PLAYWRIGHT_OTHER_BROWSERS`
 *     removed from the environment, holds none of the gated projects, their setups and teardowns included. This is the
 *     gate observed at config load rather than read from the source, and it also fails when the root `.env` sets the
 *     variable, because the config loads that file.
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
/** Every project the variable declares. */
const GATED_PROJECTS = [
  'data-setup-perm-question-video-webkit',
  'data-teardown-perm-question-video-webkit',
  PROJECT,
  'data-setup-perm-org-matching-other-browsers',
  'data-teardown-perm-org-matching-other-browsers',
  'perm-org-matching-webkit',
  'perm-org-matching-firefox'
];
const GATE_VARIABLE = 'PLAYWRIGHT_OTHER_BROWSERS';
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

  // --- Check 1: the project is declared once, inside the PLAYWRIGHT_OTHER_BROWSERS conditional ---
  const config = codeOnly(configSrc);
  const nameDeclaration = `name: '${PROJECT}'`;
  const declarations = config.split(nameDeclaration).length - 1;
  const gate = config.match(/process\.env\.PLAYWRIGHT_OTHER_BROWSERS\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[\]/);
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
    // The conditional holds other projects too, so only this one's declaration, up to the next project's name, is read.
    const block = gate[1].split(nameDeclaration)[1].split(/\bname: '/)[0];
    if (!/testMatch:\s*fileMatch\('perm-question-video\.spec\.ts'\)/.test(block)) {
      violate(
        `'${PROJECT}' no longer matches the perm-question-video spec (testMatch: fileMatch('perm-question-video.spec.ts')).`
      );
    }
    if (!/devices\['Desktop Safari'\]/.test(block)) {
      violate(`'${PROJECT}' no longer runs in devices['Desktop Safari'], so it is no longer WebKit evidence.`);
    }
  }

  // --- Check 2: without the variable, the config declares none of the gated projects ---
  const env = { ...process.env };
  delete env[GATE_VARIABLE];
  const declared = projectGraph(SELF, env);
  if (declared === null) {
    violations++;
  } else {
    for (const { name } of declared.filter(({ name }) => GATED_PROJECTS.includes(name))) {
      violate(
        `${PLAYWRIGHT_CONFIG} declares '${name}' with ${GATE_VARIABLE} unset. Either the gate is gone or the root ` +
          `.env sets ${GATE_VARIABLE}; a default run must not declare it, because the family's setup replaces the ` +
          'app_settings row outside the perm serial chain and its browser may not be installed.'
      );
    }
  }

  console.info(`Video WebKit and other browsers wiring guard: ${violations} violation(s).`);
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
