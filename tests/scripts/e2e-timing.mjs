#!/usr/bin/env node
/**
 * e2e-timing.mjs -- turn a run directory into `timing.json`: the timing numbers that tell a slow first route load caused by outside load from one caused by cold dev-server work.
 *
 * Usage: node tests/scripts/e2e-timing.mjs <run-dir> [--reference <run-dir>]
 *
 * It is a separate, after-the-fact step: it reads what `e2e-run.sh` left in the run directory and writes `timing.json` and nothing else, so a bug here can never change a run's outcome. It never writes `results.json`, `exit`, `wrapper-exit` or a void marker.
 *
 * WHY THIS EXISTS: a run that went red on a slow first load leaves its evidence spread over four files -- `results.json` (when each test ran and how long it took), `devserver.log` (with `--vite-debug`, how long each request took Vite to answer and when the dependency crawl ended), `heartbeat.log` (how late the wrapper's own beats were) and `host-state.log` (load, pressure and the busiest executables every few seconds). This script reads them together, by run phase:
 *
 * - `ratioByPhase`: with `--reference`, the median of each test's duration over its duration in the reference run, per run phase (0-150 s, 150-300 s, the rest, by the test's start), over the tests that passed in the reference. A stretch confined to the first phase points at cold dev-server work; a stretch across every phase points at the host. `null` without a reference.
 * - `devserver`: the number of `vite:time` and `vite:deps` lines, the offset of `static imports crawl ended` from the log's first timestamp, the counts of optimizer reload and rerun lines, and the first-request latency of every path -- the slowest twenty, every route document (a path without a file extension) and every client node (`nodes/N.js`). Query strings and fragments are removed before a path is recorded: a confirm link carries a token in its query.
 * - `heartbeat`: per run phase, the beats and their maximum and 95th-percentile lateness, plus the number of beats before the first test started (database preparation and dev-server start).
 * - `failedWindows`: for each failed or timed-out result, the host samples inside its window -- the highest load and pressure, and every executable that appeared among the busiest.
 * - `coldReopens`: how many `cold-reopen` annotations the sign-in helper left, and on which tests.
 *
 * A VOID RUN IS LABELLED, NOT JUDGED. When the run directory holds `VOID-host-suspend.txt`, `timing.json` carries `"void": true` and the console line says the run is not evidence. Whether a run is void is the wrapper's decision alone.
 */

import fs from 'node:fs';
import path from 'node:path';
import { readReport, ReportError, resolveFromRepo } from './e2e-report.mjs';

const args = process.argv.slice(2);
let runDir = '';
let referenceDir = '';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--reference') {
    if (i + 1 >= args.length) {
      console.error('e2e-timing.mjs: --reference requires a value');
      process.exit(2);
    }
    referenceDir = args[i + 1];
    i += 1;
  } else if (runDir === '') {
    runDir = args[i];
  } else {
    console.error(`e2e-timing.mjs: unexpected argument '${args[i]}'`);
    process.exit(2);
  }
}
if (runDir === '') {
  console.error('e2e-timing.mjs: <run-dir> is required');
  process.exit(2);
}

const dir = resolveFromRepo(runDir);

/** Read a file of the run directory, or `fallback` when it is absent. */
function readOr(name, fallback) {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8');
  } catch {
    return fallback;
  }
}

/** Read and classify a run directory's report, or exit 3 naming why it cannot be read. */
function testsOf(runDirectory, role) {
  try {
    return readReport(runDirectory).tests;
  } catch (error) {
    if (!(error instanceof ReportError)) throw error;
    console.error(`e2e-timing.mjs: ${role} report unreadable (${error.code}): ${error.message}`);
    process.exit(3);
  }
}

const VOID_MARKER = 'VOID-host-suspend.txt';
const isVoid = fs.existsSync(path.join(dir, VOID_MARKER));

const tests = testsOf(dir, 'the run');

/** Colour sequences, removed before a log line is parsed. */
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g');

/** The run phases, by offset from the run's start. */
const BUCKETS = [
  { name: '0-150s', from: 0, to: 150_000 },
  { name: '150-300s', from: 150_000, to: 300_000 },
  { name: '300s+', from: 300_000, to: Number.POSITIVE_INFINITY }
];
function bucketOf(offsetMs) {
  return BUCKETS.find((b) => offsetMs >= b.from && offsetMs < b.to)?.name ?? null;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The nearest-rank percentile of a non-empty list. */
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

/** A request path with its query string and fragment removed. */
function bare(url) {
  return url.split(/[?#]/)[0];
}

/** The earliest result start of the run: the zero every offset is read from. */
const startTimes = tests.flatMap((t) => t.results.map((r) => r.startMs)).filter(Number.isFinite);
const runStartMs = startTimes.length > 0 ? Math.min(...startTimes) : Number.NaN;
/** The earliest start of a test's results, or `NaN` when none has one. */
function firstStartOf(test) {
  const starts = test.results.map((r) => r.startMs).filter(Number.isFinite);
  return starts.length > 0 ? Math.min(...starts) : Number.NaN;
}
/** A test's identity across two runs: project, file and title. */
function keyOf(test) {
  return `${test.project}\u0000${test.file}\u0000${test.title}`;
}

// ratioByPhase
let ratioByPhase = null;
if (referenceDir !== '') {
  const reference = new Map(
    testsOf(resolveFromRepo(referenceDir), 'the reference')
      .filter((t) => t.kind === 'passed' && t.durationMs > 0)
      .map((t) => [keyOf(t), t.durationMs])
  );
  const ratios = Object.fromEntries(BUCKETS.map((b) => [b.name, []]));
  for (const test of tests) {
    const refMs = reference.get(keyOf(test));
    const bucket = bucketOf(firstStartOf(test) - runStartMs);
    if (refMs === undefined || bucket === null || test.results.length === 0) continue;
    ratios[bucket].push(test.durationMs / refMs);
  }
  ratioByPhase = Object.fromEntries(
    Object.entries(ratios).map(([name, values]) => [name, { n: values.length, median: median(values) }])
  );
}

// devserver
const DURATION = /^(\d+(?:\.\d+)?)(ms|s)$/;
const devLines = readOr('devserver.log', '').replace(COLOUR, '').split('\n');
let firstLogMs = Number.NaN;
let viteTimeLines = 0;
let viteDepsLines = 0;
let crawlEndedOffsetMs = null;
const counts = { depsChanged: 0, newDepsOptimized: 0, reloading: 0, forcedReoptimization: 0 };
const firstRequests = new Map();
for (const line of devLines) {
  const debug = /^(\d{4}-\d\d-\d\dT\S+)\s+(vite:\w+)\s+(.*)$/.exec(line.trim());
  const atMs = debug ? Date.parse(debug[1]) : Number.NaN;
  if (Number.isFinite(atMs) && Number.isNaN(firstLogMs)) firstLogMs = atMs;
  if (line.includes('optimized dependencies changed')) counts.depsChanged += 1;
  if (line.includes('new dependencies optimized')) counts.newDepsOptimized += 1;
  if (line.includes('reloading')) counts.reloading += 1;
  if (line.includes('Forced re-optimization')) counts.forcedReoptimization += 1;
  if (!debug) continue;
  if (debug[2] === 'vite:deps') {
    viteDepsLines += 1;
    if (debug[3].includes('static imports crawl ended') && crawlEndedOffsetMs === null) {
      crawlEndedOffsetMs = atMs - firstLogMs;
    }
  } else if (debug[2] === 'vite:time') {
    viteTimeLines += 1;
    const [duration, ...rest] = debug[3].split(' ');
    const parsed = DURATION.exec(duration ?? '');
    const requestPath = bare(rest.join(' ').trim());
    if (!parsed || requestPath === '' || firstRequests.has(requestPath)) continue;
    const ms = Number(parsed[1]) * (parsed[2] === 's' ? 1000 : 1);
    firstRequests.set(requestPath, { path: requestPath, firstMs: ms, firstAtOffsetMs: atMs - firstLogMs });
  }
}
const requests = [...firstRequests.values()];
const devserver = {
  viteTimeLines,
  viteDepsLines,
  crawlEndedOffsetMs,
  counts,
  slowestFirstRequests: [...requests].sort((a, b) => b.firstMs - a.firstMs).slice(0, 20),
  documents: Object.fromEntries(
    requests.filter((r) => !/\.[A-Za-z0-9]+$/.test(r.path.split('/').at(-1) ?? '')).map((r) => [r.path, r.firstMs])
  ),
  nodes: Object.fromEntries(requests.filter((r) => /nodes\/\d+\.js$/.test(r.path)).map((r) => [r.path, r.firstMs]))
};

// heartbeat
const lateness = Object.fromEntries(BUCKETS.map((b) => [b.name, []]));
let beatsBeforeRunStart = 0;
for (const line of readOr('heartbeat.log', '').split('\n')) {
  const beat = /^(\d+)\s+(-?\d+)/.exec(line.trim());
  if (!beat) continue;
  const bucket = bucketOf(Number(beat[1]) - runStartMs);
  if (bucket !== null) lateness[bucket].push(Number(beat[2]));
  else beatsBeforeRunStart += 1;
}
const heartbeat = {
  ...Object.fromEntries(
    Object.entries(lateness).map(([name, values]) => [
      name,
      {
        beats: values.length,
        maxLateMs: values.length > 0 ? Math.max(...values) : null,
        p95LateMs: values.length > 0 ? percentile(values, 95) : null
      }
    ])
  ),
  beforeRunStart: { beats: beatsBeforeRunStart }
};

// failedWindows
const samples = readOr('host-state.log', '')
  .split('\n')
  .map((line) => Object.fromEntries([...line.matchAll(/(\w+)=(\S*)/g)].map((m) => [m[1], m[2]])))
  .filter((s) => /^\d+$/.test(s.ms ?? ''))
  .map((s) => ({ ...s, ms: Number(s.ms) }));
/** The highest numeric value of a field over some samples, or `na` when none is numeric. */
function maxOf(windowSamples, field) {
  const values = windowSamples
    .map((sampleInWindow) => sampleInWindow[field])
    .filter((raw) => raw !== undefined && raw !== 'na')
    .map(Number)
    .filter(Number.isFinite);
  return values.length > 0 ? Math.max(...values) : 'na';
}
const failedWindows = [];
for (const test of tests) {
  for (const result of test.results) {
    if (result.status !== 'failed' && result.status !== 'timedOut') continue;
    const inWindow = samples.filter((x) => x.ms >= result.startMs && x.ms <= result.endMs);
    const top = [];
    for (const sampleInWindow of inWindow) {
      for (const entry of (sampleInWindow.top ?? '').split(',')) {
        const comm = entry.slice(entry.indexOf(':') + 1);
        if (entry.includes(':') && comm !== '' && !top.includes(comm)) top.push(comm);
      }
    }
    failedWindows.push({
      project: test.project,
      title: test.title,
      startOffsetMs: result.startMs - runStartMs,
      endOffsetMs: result.endMs - runStartMs,
      samples: inWindow.length,
      maxLoad1: maxOf(inWindow, 'load1'),
      maxPsiCpuSome: maxOf(inWindow, 'psi_cpu_some_avg10'),
      maxPsiMemSome: maxOf(inWindow, 'psi_mem_some_avg10'),
      topExecutables: top
    });
  }
}

// coldReopens
const coldTests = tests.filter((t) => t.annotations.some((a) => a.type === 'cold-reopen'));
const coldReopens = {
  count: tests.reduce((sum, t) => sum + t.annotations.filter((a) => a.type === 'cold-reopen').length, 0),
  tests: coldTests.map((t) => t.title)
};

const timing = {
  runDir: path.basename(dir),
  void: isVoid,
  runStartUtc: Number.isFinite(runStartMs) ? new Date(runStartMs).toISOString() : null,
  reference: referenceDir === '' ? null : path.basename(resolveFromRepo(referenceDir)),
  ratioByPhase,
  devserver,
  heartbeat,
  failedWindows,
  coldReopens
};
fs.writeFileSync(path.join(dir, 'timing.json'), `${JSON.stringify(timing, null, 2)}\n`);

const ratioNote = ratioByPhase ? `, 0-150s median ratio ${ratioByPhase['0-150s'].median ?? 'n/a'}` : '';
console.info(
  `e2e-timing.mjs: ${dir} -- ${isVoid ? `VOID (${VOID_MARKER}): not evidence` : 'not void'}, vite:time lines ${viteTimeLines}, crawl ended at ${crawlEndedOffsetMs ?? 'n/a'} ms, deps changed ${counts.depsChanged}, reloading ${counts.reloading}, forced re-optimization ${counts.forcedReoptimization}, cold-reopen ${coldReopens.count}${ratioNote}`
);
