#!/usr/bin/env node

/**
 * VIDEO WEBKIT WIRING GUARD.
 *
 * The video player's WebKit evidence (the autoplay rejection, the waiting loop and the reduced-motion paths in Desktop
 * Safari) comes from one Playwright project, `perm-question-video-webkit`, which runs only in CI: WebKit cannot be
 * installed in every development environment, so the project is declared only when `PLAYWRIGHT_WEBKIT` is set, and the
 * `webkit-video` job of `.github/workflows/main.yaml` sets it. Either half can disappear without a red test. Without
 * the gate, every local run declares a project whose browser is missing; without the CI step, the WebKit tests stop
 * running and nothing reports that they did not run.
 *
 * THREE checks:
 *
 *   Check 1 — `tests/playwright.config.ts` declares `perm-question-video-webkit` exactly once, inside the
 *     `...(process.env.PLAYWRIGHT_WEBKIT ? [ ... ] : [])` conditional, with the `perm-question-video` spec as its
 *     `testMatch`, Desktop Safari as its device and the Chromium `perm-question-video` project among its
 *     dependencies.
 *   Check 2 — `.github/workflows/main.yaml` has a job with a step whose `run` sets `PLAYWRIGHT_WEBKIT=1` and passes
 *     `--project perm-question-video-webkit`; the same job runs `yarn playwright install --with-deps`, has no
 *     `continue-on-error` and no job-level `if:`, so it blocks and runs on every event the workflow runs on.
 *   Check 3 — `playwright test -c tests/playwright.config.ts --list`, run with `PLAYWRIGHT_WEBKIT` removed from the
 *     environment, declares no project named `perm-question-video-webkit`. This is the gate observed at config load
 *     rather than read from the source, and it also fails when the root `.env` sets the variable, because the config
 *     loads that file.
 *
 * Checks 1 and 2 are plain text reads of hand-authored files with one occurrence of each pattern, in the house style of
 * `scripts/assert-a11y-scan-wiring.mjs` (Node built-ins only, no build step, exit 1 naming the problem).
 *
 * Usage:
 *   node scripts/assert-video-webkit-wiring.mjs
 *
 * Exit codes:
 *   0 - all three checks clean
 *   1 - at least one violation, or a named precondition failure (a file missing or unreadable, or the Playwright
 *       listing failing)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = 'scripts/assert-video-webkit-wiring.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

const PROJECT = 'perm-question-video-webkit';
const GATE_VARIABLE = 'PLAYWRIGHT_WEBKIT';
const PLAYWRIGHT_CONFIG = 'tests/playwright.config.ts';
const WORKFLOW = '.github/workflows/main.yaml';
const PLAYWRIGHT_CLI = path.resolve(REPO_ROOT, 'node_modules', '@playwright', 'test', 'cli.js');

/** A source with its block comments and whole-line `//` comments removed, so a doc mention is not read as code. */
function codeOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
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

/** Each top-level job of a workflow, with its lines down to the next job key, whole-line comments dropped. */
function workflowJobs(text) {
  const lines = text.split('\n').filter((line) => !/^\s*#/.test(line));
  const start = lines.indexOf('jobs:');
  if (start === -1) return [];
  const found = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\S/.test(lines[i])) break;
    const key = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(lines[i]);
    if (!key) continue;
    const after = lines.slice(i + 1);
    const next = after.findIndex((line) => /^ {0,2}\S/.test(line));
    found.push({ name: key[1], lines: next === -1 ? after : after.slice(0, next) });
  }
  return found;
}

/**
 * The errors a JSON listing reports, such as a test file that fails to load, which leave the listing's exit status non-zero with nothing on stderr.
 *
 * @param stdout - The listing's standard output.
 * @returns The first 2000 characters of each error's message; none when the output is not a JSON report.
 */
function listingErrors(stdout) {
  try {
    const errors = JSON.parse(typeof stdout === 'string' ? stdout : '').errors ?? [];
    return errors.map((reported) =>
      String(reported.message ?? reported.value ?? JSON.stringify(reported)).slice(0, 2000)
    );
  } catch {
    return [];
  }
}

/** The names of the projects the config declares with `PLAYWRIGHT_WEBKIT` unset, or null when the listing fails. */
function projectsDeclaredWithoutGate() {
  const env = { ...process.env };
  delete env[GATE_VARIABLE];
  let output;
  try {
    output = execFileSync(
      process.execPath,
      [PLAYWRIGHT_CLI, 'test', '-c', PLAYWRIGHT_CONFIG, '--list', '--reporter=json'],
      {
        cwd: REPO_ROOT,
        env,
        encoding: 'utf8',
        maxBuffer: 1 << 28,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );
  } catch (error) {
    console.error(
      `[ERROR] ${SELF}: 'playwright test -c ${PLAYWRIGHT_CONFIG} --list' failed (${error.message.split('\n')[0]}). ` +
        'Without the listing the gate cannot be observed, so this fails closed.'
    );
    const stderr = typeof error.stderr === 'string' ? error.stderr.trim() : '';
    if (stderr) {
      console.error(
        `[ERROR] ${SELF}: the listing's stderr, last 40 lines:\n${stderr.split('\n').slice(-40).join('\n')}`
      );
    }
    for (const message of listingErrors(error.stdout))
      console.error(`[ERROR] ${SELF}: the listing reported: ${message}`);
    return null;
  }
  try {
    return JSON.parse(output).config.projects.map((project) => project.name);
  } catch (error) {
    console.error(`[ERROR] ${SELF}: could not read the project list from the JSON listing (${error.message}).`);
    return null;
  }
}

function main() {
  const configSrc = readSource(PLAYWRIGHT_CONFIG);
  const workflowSrc = readSource(WORKFLOW);
  if (configSrc === null || workflowSrc === null) {
    process.exitCode = 1;
    return;
  }

  let violations = 0;
  const violate = (message) => {
    violations++;
    console.error(`[ERROR] ${SELF}: ${message}`);
  };

  // --- Check 1: the project is declared once, inside the PLAYWRIGHT_WEBKIT conditional ---
  const config = codeOnly(configSrc);
  const nameDeclaration = `name: '${PROJECT}'`;
  const declarations = config.split(nameDeclaration).length - 1;
  const gate = config.match(/\.\.\.\(process\.env\.PLAYWRIGHT_WEBKIT\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[\]\)/);
  if (declarations !== 1) {
    violate(
      `${PLAYWRIGHT_CONFIG} declares '${PROJECT}' ${declarations} times; it must be declared exactly once, inside ` +
        `the ${GATE_VARIABLE} conditional.`
    );
  }
  if (!gate || !gate[1].includes(nameDeclaration)) {
    violate(
      `'${PROJECT}' is no longer inside a '...(process.env.${GATE_VARIABLE} ? [ ... ] : [])' conditional in ` +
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
    if (!/dependencies:\s*\[[^\]]*'perm-question-video'[^\]]*\]/.test(block)) {
      violate(
        `'${PROJECT}' no longer depends on the Chromium 'perm-question-video' project. Both projects re-seed the ` +
          "same dataset's app settings, so without the edge they can run at the same time."
      );
    }
  }

  // --- Check 2: a blocking CI job sets the variable and runs the project ---
  const jobs = workflowJobs(workflowSrc);
  const runsProject = (line) =>
    /^\s*(-\s+)?run:/.test(line) &&
    line.includes(`${GATE_VARIABLE}=1`) &&
    new RegExp(`--project[ =]${PROJECT}(\\s|$)`).test(line);
  const ciJobs = jobs.filter(({ lines }) => lines.some(runsProject));
  if (ciJobs.length === 0) {
    violate(
      `${WORKFLOW} has no step whose run sets ${GATE_VARIABLE}=1 and passes '--project ${PROJECT}'. The WebKit ` +
        'video tests would then run nowhere, and nothing would report that they did not run.'
    );
  }
  for (const { name, lines } of ciJobs) {
    if (!lines.some((line) => /^\s*(-\s+)?run:\s*yarn playwright install --with-deps\s*$/.test(line))) {
      violate(`${WORKFLOW} job '${name}' runs '${PROJECT}' but does not run 'yarn playwright install --with-deps'.`);
    }
    if (lines.some((line) => /^\s*continue-on-error:/.test(line))) {
      violate(`${WORKFLOW} job '${name}' sets continue-on-error, so a WebKit failure would not block.`);
    }
    if (lines.some((line) => /^ {4}if:/.test(line))) {
      violate(
        `${WORKFLOW} job '${name}' has a job-level 'if:'. It must run on every event the workflow runs on, ` +
          'the ci-evidence/** pushes included.'
      );
    }
  }

  // --- Check 3: without the variable, the config declares no such project ---
  const declared = projectsDeclaredWithoutGate();
  if (declared === null) {
    violations++;
  } else if (declared.includes(PROJECT)) {
    violate(
      `'playwright test -c ${PLAYWRIGHT_CONFIG} --list' declares '${PROJECT}' with ${GATE_VARIABLE} unset. ` +
        `Either the gate is gone or the root .env sets ${GATE_VARIABLE}; a local run must not declare it.`
    );
  }

  console.log(`Video WebKit wiring guard: ${violations} violation(s).`);
  process.exitCode = violations > 0 ? 1 : 0;
}

main();
