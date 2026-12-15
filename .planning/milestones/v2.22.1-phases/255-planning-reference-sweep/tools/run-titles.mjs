#!/usr/bin/env node
/**
 * Phase 255 run titles (255-CONTEXT.md D-31, D-32).
 *
 * Usage: run-titles.mjs <run-dir>
 *
 * Reads the run's Playwright `results.json` and prints one sorted line per test,
 * `<project> › <spec file> › <title path>`, without line or column, so the title
 * multisets of two runs compare with `diff`. The title path is every describe title
 * below the file's own suite, then the test's title, joined by ` › `.
 *
 * Exit: 0 printed, 2 usage error or unreadable results.json.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SEP = ' › ';

function main(argv) {
  if (argv.length !== 1 || argv[0].startsWith('-')) {
    process.stderr.write('usage: run-titles.mjs <run-dir>\n');
    return 2;
  }
  let report;
  try {
    report = JSON.parse(readFileSync(join(argv[0], 'results.json'), 'utf8'));
  } catch (err) {
    process.stderr.write(`run-titles: cannot read ${join(argv[0], 'results.json')}: ${err.message}\n`);
    return 2;
  }
  const lines = [];
  const walk = (suite, file, path) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        lines.push([test.projectName, spec.file ?? file, ...path, spec.title].join(SEP));
      }
    }
    for (const child of suite.suites ?? []) walk(child, file, [...path, child.title]);
  };
  for (const fileSuite of report.suites ?? []) walk(fileSuite, fileSuite.file, []);
  lines.sort();
  process.stdout.write(lines.map((l) => `${l}\n`).join(''));
  return 0;
}

process.exitCode = main(process.argv.slice(2));
