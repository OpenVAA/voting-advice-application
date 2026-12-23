#!/usr/bin/env node

/**
 * VOICEOVER WIRING GUARD.
 *
 * The VoiceOver projects (`voiceover-warmup`, `voiceover`, `voiceover-video-setup`, `voiceover-video-teardown` and `voiceover-video`) need
 * macOS, a set-up VoiceOver and a Mac left alone while they run, and the video walk's setup replaces the `app_settings` row
 * outside the perm serial chain. So they are declared only when `PLAYWRIGHT_VOICEOVER` is set, and a run with the
 * variable must name exactly one project. A project that leaks out of the gate would be scheduled in every default run, where
 * it can only fail, or would re-seed the settings in the middle of the perm chain.
 *
 * THREE checks:
 *
 *   Check 1 — every `name: 'voiceover…'` declaration in `tests/playwright.config.ts` sits inside the one
 *     `process.env.PLAYWRIGHT_VOICEOVER ? [ ... ] : []` conditional, the conditional declares the `voiceover` project
 *     with the `*.voiceover.spec.ts` match and the `voiceover-video` project, and their shared `VOICEOVER_WALK` runs in
 *     Desktop Safari.
 *   Check 2 — the config keeps the guard that refuses `PLAYWRIGHT_VOICEOVER` in a run that does not name exactly one project.
 *   Check 3 — `playwright test -c tests/playwright.config.ts --list`, run with `PLAYWRIGHT_VOICEOVER` removed from the
 *     environment, declares no project whose name starts with `voiceover`. This is the gate observed at config load
 *     rather than read from the source, and it also fails when the root `.env` sets the variable, because the config
 *     loads that file.
 *
 * Usage:
 *   node scripts/assert-voiceover-wiring.mjs
 *
 * Exit codes:
 *   0 - all three checks clean
 *   1 - at least one violation, or a named precondition failure (the config unreadable, or the Playwright listing
 *       failing)
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = 'scripts/assert-voiceover-wiring.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

const PROJECT_PREFIX = 'voiceover';
const GATE_VARIABLE = 'PLAYWRIGHT_VOICEOVER';
const PLAYWRIGHT_CONFIG = 'tests/playwright.config.ts';
const PLAYWRIGHT_CLI = path.resolve(REPO_ROOT, 'node_modules', '@playwright', 'test', 'cli.js');

/** A source with its block comments and whole-line `//` comments removed, so a doc mention is not read as code. */
function codeOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/** The names of the projects the config declares with the gate variable unset, or null when the listing fails. */
function projectsDeclaredWithoutGate() {
  const env = { ...process.env };
  delete env[GATE_VARIABLE];
  let output;
  try {
    output = execFileSync(
      process.execPath,
      [PLAYWRIGHT_CLI, 'test', '-c', PLAYWRIGHT_CONFIG, '--list', '--reporter=json'],
      { cwd: REPO_ROOT, env, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch (error) {
    console.error(
      `[ERROR] ${SELF}: 'playwright test -c ${PLAYWRIGHT_CONFIG} --list' failed (${error.message.split('\n')[0]}). ` +
        'Without the listing the gate cannot be observed, so this fails closed.'
    );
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
  let configSrc;
  try {
    configSrc = readFileSync(path.resolve(REPO_ROOT, PLAYWRIGHT_CONFIG), 'utf8');
  } catch (error) {
    console.error(
      `[ERROR] ${SELF}: could not read '${PLAYWRIGHT_CONFIG}' (${error.message}). ` +
        'A file this guard cannot read is wiring it cannot verify, so this fails closed.'
    );
    process.exitCode = 1;
    return;
  }

  let violations = 0;
  function violate(message) {
    violations++;
    console.error(`[ERROR] ${SELF}: ${message}`);
  }

  // --- Check 1: every voiceover project is inside the one PLAYWRIGHT_VOICEOVER conditional ---
  const config = codeOnly(configSrc);
  const gates = [...config.matchAll(/process\.env\.PLAYWRIGHT_VOICEOVER\s*\?\s*\[([\s\S]*?)\]\s*:\s*\[\]/g)];
  const declarations = config.match(/name:\s*'voiceover[^']*'/g) ?? [];
  if (gates.length !== 1) {
    violate(
      `${PLAYWRIGHT_CONFIG} has ${gates.length} '${GATE_VARIABLE} ? [ ... ] : []' conditionals; the VoiceOver ` +
        'projects must be declared in exactly one.'
    );
  } else {
    const block = gates[0][1];
    const inside = block.match(/name:\s*'voiceover[^']*'/g) ?? [];
    if (inside.length !== declarations.length) {
      violate(
        `${PLAYWRIGHT_CONFIG} declares ${declarations.length} project(s) named '${PROJECT_PREFIX}…' but only ` +
          `${inside.length} inside the ${GATE_VARIABLE} conditional. Every VoiceOver project must stay behind it.`
      );
    }
    for (const name of ['voiceover', 'voiceover-video']) {
      if (!inside.includes(`name: '${name}'`)) {
        violate(`the ${GATE_VARIABLE} conditional no longer declares the '${name}' project.`);
      }
    }
    if (!/testMatch:\s*\/\\\.voiceover\\\.spec\\\.ts\$\//.test(block)) {
      violate("the 'voiceover' project no longer matches the *.voiceover.spec.ts files.");
    }
    const walk = config.match(/const VOICEOVER_WALK = \{[\s\S]*?\n\};/)?.[0] ?? '';
    if (!/devices\['Desktop Safari'\]/.test(walk) || (block.match(/\.\.\.VOICEOVER_WALK/g) ?? []).length !== 2) {
      violate("the VoiceOver walks no longer both run in devices['Desktop Safari'], the WebKit VoiceOver reads.");
    }
  }

  // --- Check 2: the config refuses the variable in a run that names no projects ---
  if (
    !/if\s*\(\s*process\.env\.PLAYWRIGHT_VOICEOVER\s*&&\s*process\.env\.TEST_WORKER_INDEX\s*===\s*undefined\s*\)/.test(
      config
    )
  ) {
    violate(
      `${PLAYWRIGHT_CONFIG} no longer refuses ${GATE_VARIABLE} in a run that does not name its projects. Without ` +
        'that guard a full run with the variable re-seeds the app_settings row in the middle of the perm chain.'
    );
  }

  // --- Check 3: without the variable, the config declares no voiceover project ---
  const declared = projectsDeclaredWithoutGate();
  if (declared === null) {
    violations++;
  } else {
    const leaked = declared.filter((name) => name.startsWith(PROJECT_PREFIX));
    if (leaked.length > 0) {
      violate(
        `'playwright test -c ${PLAYWRIGHT_CONFIG} --list' declares ${leaked.join(', ')} with ${GATE_VARIABLE} ` +
          `unset. Either the gate is gone or the root .env sets ${GATE_VARIABLE}; a default run must not declare them.`
      );
    }
  }

  console.info(`VoiceOver wiring guard: ${violations} violation(s).`);
  process.exitCode = violations > 0 ? 1 : 0;
}

main();
