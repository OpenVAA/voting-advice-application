#!/usr/bin/env node
/**
 * e2e-timing.mjs -- turn a run directory into `timing.json`: the timing numbers that tell a slow first route load caused by outside load from one caused by cold dev-server work.
 *
 * Usage: node tests/scripts/e2e-timing.mjs <run-dir> [--reference <run-dir>] [--graph <project-graph.json>] [--schedule]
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
 * - `schedule`: where the wall time went. Per project, its window, busy time and test count; the worker slots used (`parallelIndex`) and the worker processes started (`workerIndex`); the slots' utilisation; the wall seconds spent with exactly k results running; the slowest thirty results; the spans between the wrapper's `started` stamp and the first test and between the last test and its `ended` stamp; and the `db:stop` and `db:start` seconds of `restore.txt`. With `--graph` (the project graph `e2e-project-graph.mjs` emits) it also gives the scheduling phases: Playwright runs a run's projects in phases, each phase to its end before the next starts, so a run's critical path is the sum of its phase makespans. Per phase it gives the makespan, the busy worker-seconds, the straggler (the project that ended last) with its start offset in the phase, and the lower bound max(longest serial group, busy / slots), where a serial group is a whole project with `workers: 1`, a spec file of a project that is not `fullyParallel` (with the tests a helper declares in it), or else one test. That understates what Playwright keeps in one worker: it also keeps together the tests of a describe that `test.describe.configure({ mode: 'serial' })` or `{ mode: 'default' }` sets, and in a `fullyParallel` project the tests under a `beforeAll` or `afterAll` hook outside such a describe, and `results.json` records neither a describe's mode nor its hooks. For a phase that holds such a describe the longest serial group and the lower bound are too low and the slack too high, so the bound there is a floor, not a tight estimate. Phases are computed over the full graph and those with no result in the run are left out, so a `--project` run lists only its own and each keeps its index in the full graph. Playwright computes a teardown's waiting closure over the run's projects only, so in a `--project` run the projects grouped into one phase here can differ from the phases the run had. Without `--graph`, `phases` is `null`. `--schedule` also prints these as tables.
 *
 * A VOID RUN IS LABELLED, NOT JUDGED. When the run directory holds `VOID-host-suspend.txt`, `timing.json` carries `"void": true` and the console line says the run is not evidence. Whether a run is void is the wrapper's decision alone.
 */

import fs from 'node:fs';
import path from 'node:path';
import { COLOUR, readReport, ReportError, resolveFromRepo, VOID_MARKER } from './e2e-report.mjs';

const args = process.argv.slice(2);
let runDir = '';
let referenceDir = '';
let graphFile = '';
let printSchedule = false;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--schedule') {
    printSchedule = true;
  } else if (args[i] === '--graph') {
    if (i + 1 >= args.length) {
      console.error('e2e-timing.mjs: --graph requires a value');
      process.exit(2);
    }
    graphFile = args[i + 1];
    i += 1;
  } else if (args[i] === '--reference') {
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

/** The project graph of `--graph`, validated, or exit 2 naming what is wrong with it. */
function readGraph(file) {
  function fail(why) {
    console.error(`e2e-timing.mjs: the graph ${file} ${why}`);
    process.exit(2);
  }
  let graph;
  try {
    graph = JSON.parse(fs.readFileSync(resolveFromRepo(file), 'utf8'));
  } catch (error) {
    fail(`cannot be read: ${error.message}`);
  }
  if (graph === null || typeof graph !== 'object' || Array.isArray(graph) || !Array.isArray(graph.projects)) {
    fail('is not an object with a projects array');
  }
  const names = new Set(graph.projects.map((p) => p?.name));
  for (const p of graph.projects) {
    const valid =
      p !== null &&
      typeof p === 'object' &&
      typeof p.name === 'string' &&
      Array.isArray(p.deps) &&
      p.deps.every((d) => typeof d === 'string' && names.has(d)) &&
      (p.teardown === null || (typeof p.teardown === 'string' && names.has(p.teardown))) &&
      (p.workers === null || Number.isFinite(p.workers)) &&
      (p.fullyParallel === null || typeof p.fullyParallel === 'boolean');
    if (!valid)
      fail(
        `holds a project that is not { name, deps, teardown, workers, fullyParallel } over known names: ${JSON.stringify(p)}`
      );
  }
  if (names.size !== graph.projects.length) fail('names a project twice');
  return graph;
}

/**
 * The scheduling phases of a project graph, as lists of project names, built as Playwright 1.63 builds them: breadth-first, a project joining the first phase after every one of its dependencies, and a teardown project after every project of its setups' dependent closure (the setups, every project that depends on them transitively, and their teardowns).
 */
function phasesOf(projects) {
  const byName = new Map(projects.map((p) => [p.name, p]));
  const dependents = new Map(projects.map((p) => [p.name, []]));
  for (const p of projects) for (const dep of p.deps) dependents.get(dep).push(p.name);
  const setupsOf = new Map();
  for (const p of projects) if (p.teardown) setupsOf.set(p.teardown, [...(setupsOf.get(p.teardown) ?? []), p.name]);
  const teardownWaitsFor = new Map();
  for (const [teardown, setups] of setupsOf) {
    const closure = new Set();
    function visit(name) {
      if (closure.has(name)) return;
      closure.add(name);
      for (const dependent of dependents.get(name)) visit(dependent);
      if (byName.get(name).teardown) visit(byName.get(name).teardown);
    }
    for (const setup of setups) visit(setup);
    closure.delete(teardown);
    teardownWaitsFor.set(teardown, [...closure]);
  }
  const processed = new Set();
  const phases = [];
  while (processed.size < projects.length) {
    const phase = projects
      .filter((p) => !processed.has(p.name))
      .filter((p) => [...p.deps, ...(teardownWaitsFor.get(p.name) ?? [])].every((name) => processed.has(name)))
      .map((p) => p.name);
    if (phase.length === 0) return null;
    for (const name of phase) processed.add(name);
    phases.push(phase);
  }
  return phases;
}

const graph = graphFile === '' ? null : readGraph(graphFile);
const graphPhases = graph === null ? null : phasesOf(graph.projects);
if (graph !== null && graphPhases === null) {
  console.error(`e2e-timing.mjs: the graph ${graphFile} has a dependency cycle`);
  process.exit(2);
}

const isVoid = fs.existsSync(path.join(dir, VOID_MARKER));

const tests = testsOf(dir, 'the run');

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

// schedule
/** Milliseconds as seconds, to the millisecond. */
function sec(ms) {
  return Math.round(ms) / 1000;
}
const ranResults = tests.flatMap((test) =>
  test.results
    .filter((r) => Number.isFinite(r.startMs) && Number.isFinite(r.endMs))
    .map((r) => ({ test, ...r, ms: r.endMs - r.startMs }))
);
const lastEndMs = ranResults.length > 0 ? Math.max(...ranResults.map((r) => r.endMs)) : Number.NaN;
const wallMs = lastEndMs - runStartMs;
const busyMs = ranResults.reduce((sum, r) => sum + r.ms, 0);
function indexCount(field) {
  const values = ranResults.map((r) => r[field]).filter(Number.isFinite);
  return values.length > 0 ? Math.max(...values) + 1 : null;
}
const slots = indexCount('parallelIndex');
const workerProcesses = indexCount('workerIndex');

/** Per project: its window, its busy time and its test count. */
const windows = new Map();
for (const r of ranResults) {
  const w = windows.get(r.test.project) ?? { startMs: r.startMs, endMs: r.endMs, busyMs: 0, tests: new Set() };
  w.startMs = Math.min(w.startMs, r.startMs);
  w.endMs = Math.max(w.endMs, r.endMs);
  w.busyMs += r.ms;
  w.tests.add(r.test);
  windows.set(r.test.project, w);
}
const projectRows = [...windows.entries()]
  .sort((a, b) => a[1].startMs - b[1].startMs)
  .map(([project, w]) => ({
    project,
    startS: sec(w.startMs - runStartMs),
    endS: sec(w.endMs - runStartMs),
    spanS: sec(w.endMs - w.startMs),
    busyS: sec(w.busyMs),
    n: w.tests.size
  }));

/** The wall milliseconds spent with exactly k results running, k from 0 to the slots (or the highest k seen). */
const events = ranResults.flatMap((r) => [
  [r.startMs, 1],
  [r.endMs, -1]
]);
events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const atConcurrency = new Array(Math.max(slots ?? 0, 0) + 1).fill(0);
let running = 0;
for (let i = 0; i < events.length; i += 1) {
  running += events[i][1];
  const next = events[i + 1];
  if (next === undefined) break;
  while (atConcurrency.length <= running) atConcurrency.push(0);
  atConcurrency[running] += next[0] - events[i][0];
}

/** The serial group a result belongs to, as far as the project graph and the report show it; the header says what this misses. */
function serialGroupOf(r, graphProject) {
  if (graphProject?.workers === 1) return r.test.project;
  const fullyParallel = graphProject?.fullyParallel ?? graph?.globalFullyParallel ?? false;
  return fullyParallel
    ? `${r.test.project}\u0000${r.test.file}\u0000${r.test.title}`
    : `${r.test.project}\u0000${r.test.specFile}`;
}
let phases = null;
if (graph !== null) {
  const graphByName = new Map(graph.projects.map((p) => [p.name, p]));
  phases = [];
  graphPhases.forEach((names, i) => {
    const present = names.filter((name) => windows.has(name));
    if (present.length === 0) return;
    const inPhase = ranResults.filter((r) => present.includes(r.test.project));
    const startMs = Math.min(...present.map((name) => windows.get(name).startMs));
    const endMs = Math.max(...present.map((name) => windows.get(name).endMs));
    const straggler = present.reduce((a, b) => (windows.get(b).endMs > windows.get(a).endMs ? b : a));
    const phaseBusyMs = inPhase.reduce((sum, r) => sum + r.ms, 0);
    const groups = new Map();
    for (const r of inPhase) {
      const key = serialGroupOf(r, graphByName.get(r.test.project));
      groups.set(key, (groups.get(key) ?? 0) + r.ms);
    }
    const longestSerialMs = Math.max(...groups.values());
    const lowerBoundMs = Math.max(longestSerialMs, slots ? phaseBusyMs / slots : phaseBusyMs);
    phases.push({
      index: i + 1,
      projects: present,
      startS: sec(startMs - runStartMs),
      endS: sec(endMs - runStartMs),
      makespanS: sec(endMs - startMs),
      busyS: sec(phaseBusyMs),
      straggler: { project: straggler, startOffsetS: sec(windows.get(straggler).startMs - startMs) },
      longestSerialS: sec(longestSerialMs),
      lowerBoundS: sec(lowerBoundMs),
      slackS: sec(endMs - startMs - lowerBoundMs)
    });
  });
}

/** An epoch-millisecond stamp read from a wrapper file, or `NaN`. */
function stampOf(name) {
  return Date.parse(readOr(name, '').trim());
}
const startedMs = stampOf('started');
const endedMs = stampOf('ended');
const restoreText = readOr('restore.txt', null);
function restoreSeconds(step) {
  const match = new RegExp(`yarn ${step}: exit \\d+ after (\\d+) s`).exec(restoreText ?? '');
  return match ? Number(match[1]) : null;
}
function orNull(value) {
  return Number.isFinite(value) ? value : null;
}
const schedule = {
  slots,
  workerProcesses,
  wallS: orNull(sec(wallMs)),
  busyS: sec(busyMs),
  utilisation: slots && wallMs > 0 ? Math.round((busyMs / (slots * wallMs)) * 1000) / 1000 : null,
  concurrency: atConcurrency.map((ms, k) => ({ k, seconds: sec(ms) })),
  preFirstTestS: orNull(sec(runStartMs - startedMs)),
  postLastTestS: orNull(sec(endedMs - lastEndMs)),
  wrapperWallS: orNull(sec(endedMs - startedMs)),
  restore: restoreText === null ? null : { dbStopS: restoreSeconds('db:stop'), dbStartS: restoreSeconds('db:start') },
  slowest: [...ranResults]
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 30)
    .map((r) => ({ project: r.test.project, file: r.test.file, title: r.test.title, durationS: sec(r.ms) })),
  projects: projectRows,
  phases
};

if (printSchedule) {
  function pad(value, width) {
    return String(value).padStart(width);
  }
  const lines = ['projects by start (s): start end span busy n project'];
  for (const p of projectRows) {
    lines.push(
      `${pad(p.startS.toFixed(0), 6)} ${pad(p.endS.toFixed(0), 5)} ${pad(p.spanS.toFixed(0), 5)} ${pad(p.busyS.toFixed(0), 5)} ${pad(p.n, 4)} ${p.project}`
    );
  }
  if (phases !== null) {
    lines.push('', 'phases (s): index start end makespan busy lower-bound slack straggler@offset projects');
    for (const ph of phases) {
      lines.push(
        `phase ${pad(ph.index, 3)} ${pad(ph.startS.toFixed(0), 5)} ${pad(ph.endS.toFixed(0), 5)} ${pad(ph.makespanS.toFixed(1), 7)} ${pad(ph.busyS.toFixed(0), 5)} ${pad(ph.lowerBoundS.toFixed(1), 7)} ${pad(ph.slackS.toFixed(1), 6)} ${ph.straggler.project}@${ph.straggler.startOffsetS.toFixed(0)} [${ph.projects.length}: ${ph.projects.join(', ')}]`
      );
    }
    lines.push(
      `phase makespans sum to ${sec(phases.reduce((sum, ph) => sum + ph.makespanS * 1000, 0))} s over ${phases.length} phases`
    );
  }
  lines.push(
    '',
    `concurrency (wall s at k running, ${slots ?? 'n/a'} slots, ${workerProcesses ?? 'n/a'} worker processes):`
  );
  for (const c of schedule.concurrency) lines.push(`  k=${c.k} ${c.seconds.toFixed(1)}`);
  lines.push(
    `wall ${schedule.wallS ?? 'n/a'} s, busy ${schedule.busyS} s, utilisation ${schedule.utilisation ?? 'n/a'}, before first test ${schedule.preFirstTestS ?? 'n/a'} s, after last test ${schedule.postLastTestS ?? 'n/a'} s, wrapper wall ${schedule.wrapperWallS ?? 'n/a'} s, restore ${JSON.stringify(schedule.restore)}`
  );
  lines.push('', 'slowest results (s):');
  for (const r of schedule.slowest)
    lines.push(`${pad(r.durationS.toFixed(1), 7)} ${r.project} › ${r.file} › ${r.title}`);
  console.info(lines.join('\n'));
}

const timing = {
  runDir: path.basename(dir),
  void: isVoid,
  runStartUtc: Number.isFinite(runStartMs) ? new Date(runStartMs).toISOString() : null,
  reference: referenceDir === '' ? null : path.basename(resolveFromRepo(referenceDir)),
  ratioByPhase,
  devserver,
  heartbeat,
  failedWindows,
  coldReopens,
  schedule
};
fs.writeFileSync(path.join(dir, 'timing.json'), `${JSON.stringify(timing, null, 2)}\n`);

const ratioNote = ratioByPhase ? `, 0-150s median ratio ${ratioByPhase['0-150s'].median ?? 'n/a'}` : '';
console.info(
  `e2e-timing.mjs: ${dir} -- ${isVoid ? `VOID (${VOID_MARKER}): not evidence` : 'not void'}, vite:time lines ${viteTimeLines}, crawl ended at ${crawlEndedOffsetMs ?? 'n/a'} ms, deps changed ${counts.depsChanged}, reloading ${counts.reloading}, forced re-optimization ${counts.forcedReoptimization}, cold-reopen ${coldReopens.count}${ratioNote}, slots ${slots ?? 'n/a'}, util ${schedule.utilisation === null ? 'n/a' : `${Math.round(schedule.utilisation * 100)}%`}, phases ${phases === null ? 'n/a' : phases.length}`
);
