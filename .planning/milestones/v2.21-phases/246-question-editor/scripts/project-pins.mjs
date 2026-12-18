#!/usr/bin/env node
/**
 * project-pins.mjs <run-dir> <project>... [--baseline <run-dir>]
 *
 * For each project: the run's test counts by kind, the baseline's, the total delta,
 * and every `file › title` present in one and not the other (ADDED / REMOVED).
 *
 * Exit 0 when the run's summary.json reports wrapperExit 0 and failed, flaky and
 * didNotRun all 0, and for every project: at least one test in the run, every test
 * passed, no title removed. Exit 1 otherwise (VOID runs included); 2 on usage errors.
 *
 * The baseline defaults to the last full run on record.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_BASELINE = '/home/user/voting-advice-application/tests/e2e-runs/245-full';

function usage(message) {
  if (message) console.error(`project-pins.mjs: ${message}`);
  console.error('usage: project-pins.mjs <run-dir> <project>... [--baseline <run-dir>]');
  process.exit(2);
}

const args = process.argv.slice(2);
let baseline = DEFAULT_BASELINE;
const positional = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--baseline') {
    if (i + 1 >= args.length) usage('--baseline requires a value');
    baseline = args[i + 1];
    i += 1;
  } else {
    positional.push(args[i]);
  }
}
if (positional.length < 2) usage('a run directory and at least one project are required');
const [runArg, ...projects] = positional;

const cwd = process.cwd();
const runDir = path.resolve(cwd, runArg);
const baseDir = path.resolve(cwd, baseline);
for (const dir of [runDir, baseDir]) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) usage(`${dir} is not a directory`);
}

const { readReport, classifyTests, TITLE_SEPARATOR } = await import(
  pathToFileURL(path.join(cwd, 'tests/scripts/e2e-report.mjs')).href
);

let ok = true;

if (fs.existsSync(path.join(runDir, 'VOID-host-suspend.txt'))) {
  console.log(`VOID: ${runDir} holds VOID-host-suspend.txt; the run is not evidence`);
  ok = false;
}

const summaryPath = path.join(runDir, 'summary.json');
let summary = null;
try {
  summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
} catch (error) {
  console.log(`FAIL: ${summaryPath} cannot be read (${error.message})`);
  ok = false;
}
if (summary) {
  const c = summary.counts ?? {};
  const line = `wrapperExit=${summary.wrapperExit} failed=${c.failed} flaky=${c.flaky} didNotRun=${c.didNotRun}`;
  if (summary.wrapperExit !== 0 || c.failed !== 0 || c.flaky !== 0 || c.didNotRun !== 0) {
    console.log(`FAIL: run summary ${line}`);
    ok = false;
  } else {
    console.log(`run summary ${line}`);
  }
}

function load(dir) {
  const { report } = readReport(dir);
  return classifyTests(report);
}

let runTests;
let baseTests;
try {
  runTests = load(runDir);
  baseTests = load(baseDir);
} catch (error) {
  console.log(`FAIL: ${error.message}`);
  process.exit(1);
}

const KINDS = ['passed', 'failed', 'flaky', 'skipped', 'didNotRun'];
function countsOf(tests) {
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const t of tests) counts[t.kind] = (counts[t.kind] ?? 0) + 1;
  return counts;
}
function fmt(counts, total) {
  return `total=${total} ${KINDS.map((k) => `${k}=${counts[k]}`).join(' ')}`;
}

for (const project of projects) {
  const run = runTests.filter((t) => t.project === project);
  const base = baseTests.filter((t) => t.project === project);
  const delta = run.length - base.length;
  console.log(`\n== ${project}`);
  console.log(`  run:      ${fmt(countsOf(run), run.length)}`);
  console.log(`  baseline: ${fmt(countsOf(base), base.length)}`);
  console.log(`  delta: ${delta >= 0 ? '+' : ''}${delta}`);
  const key = (t) => `${t.file}${TITLE_SEPARATOR}${t.title}`;
  const runKeys = new Set(run.map(key));
  const baseKeys = new Set(base.map(key));
  for (const k of [...runKeys].filter((k) => !baseKeys.has(k)).sort()) console.log(`  ADDED   ${k}`);
  const removed = [...baseKeys].filter((k) => !runKeys.has(k)).sort();
  for (const k of removed) console.log(`  REMOVED ${k}`);
  if (run.length === 0) {
    console.log(`  FAIL: no test of ${project} in the run`);
    ok = false;
  }
  const notPassed = run.filter((t) => t.kind !== 'passed');
  for (const t of notPassed) console.log(`  FAIL: ${t.kind} ${key(t)}`);
  if (notPassed.length > 0) ok = false;
  if (removed.length > 0) {
    console.log(`  FAIL: ${removed.length} title(s) removed`);
    ok = false;
  }
}

console.log(`\nverdict: ${ok ? 'OK' : 'FAIL'}`);
process.exit(ok ? 0 : 1);
