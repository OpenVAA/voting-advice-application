/**
 * Unit tests for `tests/scripts/e2e-timing.mjs`, the after-the-fact analysis that turns a run directory into `timing.json`.
 *
 * The script is run as a caller runs it: as a process, with the running Node binary, against a run directory written into a fresh temporary directory. The fixture logs use the line formats the wrapper and Vite write: `results.json` in the shape of Playwright's JSON reporter, `devserver.log` with `vite:time` and `vite:deps` debug lines, `heartbeat.log` with `<epoch ms> <late ms>` lines and `host-state.log` with `key=value` samples.
 *
 * The schedule analysis reads a project graph in the shape `e2e-project-graph.mjs` emits, and the `started`, `ended` and `restore.txt` files the wrapper writes.
 *
 * Run: yarn test:unit:tests e2eTiming
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../scripts/e2e-timing.mjs');

/** The run's zero: the earliest result start of the fixture reports. */
const T0 = Date.parse('2026-11-28T10:00:00.000Z');
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();

type ResultFixture = {
  status: string;
  startOffsetMs: number;
  duration: number;
  annotations?: Array<{ type: string; description?: string }>;
  workerIndex?: number;
  parallelIndex?: number;
};

type TestFixture = {
  title: string;
  file?: string;
  /** The file the test is declared in, when a helper outside the spec file declares it. */
  declaredIn?: string;
  project?: string;
  status: 'expected' | 'unexpected' | 'flaky' | 'skipped';
  results: Array<ResultFixture>;
};

/** A report in the shape of Playwright's JSON reporter, one top-level suite per spec file, `stats` counted from the tests. */
function buildReport(tests: Array<TestFixture>): Record<string, unknown> {
  const stats = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
  const byFile = new Map<string, Array<TestFixture>>();
  for (const t of tests) {
    stats[t.status] += 1;
    const file = t.file ?? 'a.spec.ts';
    byFile.set(file, [...(byFile.get(file) ?? []), t]);
  }
  const suites = [...byFile.entries()].map(([file, fileTests]) => ({
    title: file,
    file,
    specs: fileTests.map((t) => ({
      title: t.title,
      file: t.declaredIn ?? file,
      tests: [
        {
          projectName: t.project ?? 'chromium',
          status: t.status,
          annotations: [],
          results: t.results.map((r) => ({
            status: r.status,
            startTime: iso(r.startOffsetMs),
            duration: r.duration,
            annotations: r.annotations ?? [],
            ...(r.workerIndex === undefined ? {} : { workerIndex: r.workerIndex }),
            ...(r.parallelIndex === undefined ? {} : { parallelIndex: r.parallelIndex })
          }))
        }
      ]
    })),
    suites: []
  }));
  return { suites, stats, errors: [] };
}

const passed = (title: string, startOffsetMs: number, duration: number): TestFixture => ({
  title,
  status: 'expected',
  results: [{ status: 'passed', startOffsetMs, duration }]
});

const tempDirs: Array<string> = [];

/** A fresh run directory holding `results.json` (unless null) and the other files given. */
function runDir(report: Record<string, unknown> | string | null, files: Record<string, string> = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-timing-'));
  tempDirs.push(dir);
  if (report !== null) {
    fs.writeFileSync(path.join(dir, 'results.json'), typeof report === 'string' ? report : JSON.stringify(report));
  }
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

function timing(args: Array<string>) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, out: `${r.stdout}${r.stderr}` };
}

function timingOf(dir: string) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'timing.json'), 'utf8'));
}

/** A host-state sample in the wrapper's line contract. */
function sample(offsetMs: number, load1: number, psiCpu: string, psiMem: string, top: string): string {
  return `ms=${T0 + offsetMs} load1=${load1} load5=1.00 load15=0.50 mem_avail_kb=1000000 swap_used_kb=0 psi_cpu_some_avg10=${psiCpu} psi_cpu_full_avg10=0.00 psi_mem_some_avg10=${psiMem} psi_mem_full_avg10=na psi_io_some_avg10=0.10 psi_io_full_avg10=0.00 top=${top}`;
}

const DEVSERVER_LOG = [
  'VITE v8.3.1  ready in 900 ms',
  `${iso(-5000)} vite:deps scanning for dependencies...`,
  `${iso(-4000)} vite:deps static imports crawl ended`,
  `${iso(1000)} vite:time 8207.27ms /`,
  `${iso(1100)} vite:time 54.33ms src/routes/+layout.svelte`,
  `${iso(2000)} vite:time 600.46ms /`,
  `${iso(2100)} vite:time 1.50s /en/contestant/login?token_hash=SECRET123#frag`,
  `${iso(2200)} vite:time 12.00ms /.svelte-kit/generated/client/nodes/3.js?v=abc`,
  `${iso(2300)} vite:time 3.00ms /.svelte-kit/generated/client/nodes/3.js`,
  '10:00:03 AM [vite] Forced re-optimization of dependencies',
  '10:00:04 AM [vite] optimized dependencies changed. reloading',
  '10:00:05 AM [vite] ✨ new dependencies optimized: foo',
  `${iso(6000)} vite:deps new dependencies found: foo`
].join('\n');

const HEARTBEAT_LOG = [
  `${T0 - 1000} 5`,
  `${T0 + 1000} 10`,
  `${T0 + 2000} 30`,
  `${T0 + 3000} 20`,
  `${T0 + 160_000} 400`,
  `${T0 + 170_000} 100`,
  `${T0 + 400_000} 7`
].join('\n');

/** `alpha` passed at 0 s, `beta` failed between 10 s and 20 s, `gamma` passed at 200 s; `alpha` and `beta` carry cold-reopen annotations. */
function mainReport() {
  return buildReport([
    {
      title: 'alpha',
      status: 'expected',
      results: [
        {
          status: 'passed',
          startOffsetMs: 0,
          duration: 4000,
          annotations: [{ type: 'cold-reopen', description: 'opening 1 of /x showed no sign-in form within 10000 ms' }]
        }
      ]
    },
    {
      title: 'beta',
      status: 'unexpected',
      results: [
        {
          status: 'failed',
          startOffsetMs: 10_000,
          duration: 10_000,
          annotations: [{ type: 'cold-reopen', description: 'opening 2 of /y showed no sign-in form within 10000 ms' }]
        }
      ]
    },
    passed('gamma', 200_000, 3000)
  ]);
}

const HOST_STATE_LOG = [
  sample(5000, 1.5, '10.00', '0.00', '90.0:node,10.0:chrome'),
  sample(12_000, 3.25, 'na', '1.50', '50.0:node,40.0:beam.smp'),
  sample(18_000, 2.0, '30.50', 'na', '20.0:edge-runtime'),
  sample(30_000, 9.9, '99.00', '99.00', '99.0:outside')
].join('\n');

function mainRunDir(extra: Record<string, string> = {}) {
  return runDir(mainReport(), {
    'devserver.log': DEVSERVER_LOG,
    'heartbeat.log': HEARTBEAT_LOG,
    'host-state.log': HOST_STATE_LOG,
    ...extra
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('usage', () => {
  it('exits 2 when no run directory is given', () => {
    const r = timing([]);
    expect(r.status).toBe(2);
    expect(r.out).toMatch(/e2e-timing\.mjs: <run-dir> is required/);
  });

  it('exits 2 when --reference has no value', () => {
    expect(timing([mainRunDir(), '--reference']).status).toBe(2);
  });

  it('exits 2 on an unexpected second positional argument', () => {
    expect(timing([mainRunDir(), 'extra']).status).toBe(2);
  });
});

describe('an unreadable report', () => {
  it('exits 3 naming the code when results.json is missing', () => {
    const r = timing([runDir(null)]);
    expect(r.status).toBe(3);
    expect(r.out).toMatch(/missing/);
  });

  it('exits 3 naming the code when results.json is cut off', () => {
    const r = timing([runDir({ suites: [], stats: { expected: 2, unexpected: 0, flaky: 0, skipped: 0 } })]);
    expect(r.status).toBe(3);
    expect(r.out).toMatch(/cut-off/);
  });
});

describe('a complete run directory', () => {
  it('exits 0, writes timing.json and prints one summary line', () => {
    const dir = mainRunDir();
    const r = timing([dir]);
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(dir, 'timing.json'))).toBe(true);
    const lines = r.stdout.split('\n').filter((l) => l.startsWith('e2e-timing.mjs:'));
    expect(lines).toHaveLength(1);
  });

  it('writes ratioByPhase as null without --reference', () => {
    const dir = mainRunDir();
    timing([dir]);
    expect(timingOf(dir).ratioByPhase).toBeNull();
  });

  it('gives the median ratio per bucket against the passed tests of a reference run', () => {
    const reference = runDir(
      buildReport([
        passed('alpha', 0, 2000),
        { title: 'beta', status: 'unexpected', results: [{ status: 'failed', startOffsetMs: 0, duration: 1000 }] },
        passed('gamma', 5000, 3000)
      ])
    );
    const dir = mainRunDir();
    const r = timing([dir, '--reference', reference]);
    expect(r.status).toBe(0);
    const ratio = timingOf(dir).ratioByPhase;
    expect(ratio['0-150s']).toEqual({ n: 1, median: 2 });
    expect(ratio['150-300s']).toEqual({ n: 1, median: 1 });
    expect(ratio['300s+']).toEqual({ n: 0, median: null });
    expect(r.stdout).toMatch(/0-150s median ratio 2/);
  });

  it('reads first-request latencies, the crawl end and the reload counts from devserver.log', () => {
    const dir = mainRunDir();
    timing([dir]);
    const dev = timingOf(dir).devserver;
    expect(dev.viteTimeLines).toBe(6);
    expect(dev.viteDepsLines).toBe(3);
    expect(dev.crawlEndedOffsetMs).toBe(1000);
    expect(dev.counts).toEqual({ depsChanged: 1, newDepsOptimized: 1, reloading: 1, forcedReoptimization: 1 });
    expect(dev.documents['/']).toBe(8207.27);
    expect(dev.documents['/en/contestant/login']).toBe(1500);
    expect(dev.nodes['/.svelte-kit/generated/client/nodes/3.js']).toBe(12);
    expect(dev.slowestFirstRequests[0]).toEqual({ path: '/', firstMs: 8207.27, firstAtOffsetMs: 6000 });
    expect(dev.slowestFirstRequests.filter((r: { path: string }) => r.path === '/')).toHaveLength(1);
  });

  it('never carries a query string or fragment into timing.json or the summary line', () => {
    const dir = mainRunDir();
    const r = timing([dir]);
    const written = fs.readFileSync(path.join(dir, 'timing.json'), 'utf8');
    for (const text of [written, r.out]) {
      expect(text).not.toMatch(/token_hash|SECRET123|\?v=abc|#frag/);
    }
  });

  it('reports zero vite:time lines, not an error, when devserver.log has none', () => {
    const dir = runDir(mainReport(), { 'devserver.log': 'VITE ready\n' });
    expect(timing([dir]).status).toBe(0);
    expect(timingOf(dir).devserver.viteTimeLines).toBe(0);
    expect(timingOf(dir).devserver.crawlEndedOffsetMs).toBeNull();
  });

  it('gives the beats, max and p95 lateness per bucket from the run start', () => {
    const dir = mainRunDir();
    timing([dir]);
    const hb = timingOf(dir).heartbeat;
    expect(hb['0-150s']).toEqual({ beats: 3, maxLateMs: 30, p95LateMs: 30 });
    expect(hb['150-300s']).toEqual({ beats: 2, maxLateMs: 400, p95LateMs: 400 });
    expect(hb['300s+']).toEqual({ beats: 1, maxLateMs: 7, p95LateMs: 7 });
    expect(hb.beforeRunStart).toEqual({ beats: 1 });
  });

  it('lists the host state in the window of each failed result', () => {
    const dir = mainRunDir();
    timing([dir]);
    const windows = timingOf(dir).failedWindows;
    expect(windows).toHaveLength(1);
    expect(windows[0]).toEqual({
      project: 'chromium',
      title: 'beta',
      startOffsetMs: 10_000,
      endOffsetMs: 20_000,
      samples: 2,
      maxLoad1: 3.25,
      maxPsiCpuSome: 30.5,
      maxPsiMemSome: 1.5,
      topExecutables: ['node', 'beam.smp', 'edge-runtime']
    });
  });

  it('writes na for a PSI maximum when every sample in the window is na', () => {
    const dir = runDir(mainReport(), {
      'host-state.log': [sample(12_000, 1, 'na', 'na', '1.0:node'), sample(15_000, 2, 'na', 'na', '1.0:node')].join(
        '\n'
      )
    });
    timing([dir]);
    expect(timingOf(dir).failedWindows[0]).toMatchObject({ samples: 2, maxPsiCpuSome: 'na', maxPsiMemSome: 'na' });
  });

  it('counts the cold-reopen annotations across tests', () => {
    const dir = mainRunDir();
    const r = timing([dir]);
    expect(timingOf(dir).coldReopens).toEqual({ count: 2, tests: ['alpha', 'beta'] });
    expect(r.stdout).toMatch(/cold-reopen 2/);
  });
});

describe('a void run', () => {
  it('labels the run void and not evidence, and writes nothing but timing.json', () => {
    const dir = mainRunDir({ 'VOID-host-suspend.txt': 'gap_ms=60000\n' });
    const before = fs.readFileSync(path.join(dir, 'results.json'), 'utf8');
    const r = timing([dir]);
    expect(r.status).toBe(0);
    expect(timingOf(dir).void).toBe(true);
    expect(r.stdout).toMatch(/not evidence/);
    expect(fs.readFileSync(path.join(dir, 'results.json'), 'utf8')).toBe(before);
    expect(fs.readdirSync(dir).sort()).toEqual(
      [
        'VOID-host-suspend.txt',
        'devserver.log',
        'heartbeat.log',
        'host-state.log',
        'results.json',
        'timing.json'
      ].sort()
    );
  });

  it('writes void false for a run without the marker', () => {
    const dir = mainRunDir();
    timing([dir]);
    expect(timingOf(dir).void).toBe(false);
  });
});

/** One passed result of a project's test, on a given worker process and slot. */
function ran(
  project: string,
  title: string,
  startS: number,
  endS: number,
  workerIndex: number,
  parallelIndex: number,
  file = `${project}.spec.ts`
): TestFixture {
  return {
    title,
    project,
    file,
    status: 'expected',
    results: [
      { status: 'passed', startOffsetMs: startS * 1000, duration: (endS - startS) * 1000, workerIndex, parallelIndex }
    ]
  };
}

type GraphProject = {
  name: string;
  deps: Array<string>;
  teardown: string | null;
  workers: number | null;
  fullyParallel: boolean | null;
};

const graphProject = (name: string, extra: Partial<GraphProject> = {}): GraphProject => ({
  name,
  deps: [],
  teardown: null,
  workers: null,
  fullyParallel: null,
  ...extra
});

/** Setup S with teardown T; A and B depend on S; C depends on A. A runs its files one test at a time. */
const SCHEDULE_GRAPH = {
  globalWorkers: 2,
  globalFullyParallel: true,
  projects: [
    graphProject('S', { teardown: 'T' }),
    graphProject('A', { deps: ['S'], fullyParallel: false }),
    graphProject('B', { deps: ['S'] }),
    graphProject('C', { deps: ['A'] }),
    graphProject('T')
  ]
};

/**
 * S 0-2 s; A's two files 2-10 s and 2-6 s; B 6-12 s; C 12-15 s; T 15-16 s. Two slots, four worker processes.
 * The wrapper started 30 s before the first test and ended 20 s after the last.
 */
function scheduleRunDir(graph: unknown = SCHEDULE_GRAPH, extra: Record<string, string> = {}) {
  const dir = runDir(
    buildReport([
      ran('S', 'seed', 0, 2, 0, 0),
      ran('A', 'a1', 2, 10, 0, 0, 'a1.spec.ts'),
      ran('A', 'a2', 2, 6, 1, 1, 'a2.spec.ts'),
      ran('B', 'b1', 6, 12, 1, 1),
      ran('C', 'c1', 12, 15, 2, 0),
      ran('T', 'teardown', 15, 16, 3, 0)
    ]),
    {
      started: `${new Date(T0 - 30_000).toISOString().replace('.000', '')}\n`,
      ended: `${new Date(T0 + 36_000).toISOString().replace('.000', '')}\n`,
      'restore.txt':
        'restore started: x\nyarn db:stop: exit 0 after 5 s\nyarn db:start: exit 0 after 11 s\nrestore: ok\n',
      ...extra
    }
  );
  if (graph !== null) {
    fs.writeFileSync(path.join(dir, 'graph.json'), typeof graph === 'string' ? graph : JSON.stringify(graph));
  }
  return dir;
}

describe('the schedule analysis: usage', () => {
  it('exits 2 when --graph has no value', () => {
    const r = timing([scheduleRunDir(), '--graph']);
    expect(r.status).toBe(2);
    expect(r.out).toMatch(/--graph requires a value/);
  });

  it('exits 2 naming the file when the graph file is missing', () => {
    const dir = scheduleRunDir();
    const r = timing([dir, '--graph', path.join(dir, 'nope.json')]);
    expect(r.status).toBe(2);
    expect(r.out).toMatch(/nope\.json/);
  });

  it('exits 2 when the graph is not a project graph', () => {
    for (const bad of ['[1,2]', '{"projects":[{"name":1}]}', 'not json', '{"projects":[{"name":"A","deps":["Z"]}]}']) {
      const dir = scheduleRunDir(bad);
      const r = timing([dir, '--graph', path.join(dir, 'graph.json')]);
      expect(r.status).toBe(2);
      expect(r.out).toMatch(/e2e-timing\.mjs: .*graph/);
    }
  });
});

describe('the schedule analysis of a run directory', () => {
  function scheduleOf(dir: string, extraArgs: Array<string> = []) {
    const r = timing([dir, '--graph', path.join(dir, 'graph.json'), ...extraArgs]);
    expect(r.status).toBe(0);
    return { r, schedule: timingOf(dir).schedule };
  }

  it('builds the phases as Playwright does: a teardown waits for the whole dependent closure of its setup', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.phases.map((p: { projects: Array<string> }) => p.projects)).toEqual([
      ['S'],
      ['A', 'B'],
      ['C'],
      ['T']
    ]);
    expect(schedule.phases.map((p: { index: number }) => p.index)).toEqual([1, 2, 3, 4]);
  });

  it('gives each project its window, busy time and test count', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.projects.find((p: { project: string }) => p.project === 'A')).toEqual({
      project: 'A',
      startS: 2,
      endS: 10,
      spanS: 8,
      busyS: 12,
      n: 2
    });
    expect(schedule.projects.map((p: { project: string }) => p.project)).toEqual(['S', 'A', 'B', 'C', 'T']);
  });

  it('gives each phase its makespan, busy time, straggler, lower bound and slack', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.phases[1]).toEqual({
      index: 2,
      projects: ['A', 'B'],
      startS: 2,
      endS: 12,
      makespanS: 10,
      busyS: 18,
      straggler: { project: 'B', startOffsetS: 4 },
      longestSerialS: 8,
      lowerBoundS: 9,
      slackS: 1
    });
  });

  it('counts a test a helper declares in the serial group of the spec file that loads it', () => {
    const dir = scheduleRunDir();
    const report = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
    const scan = buildReport([{ ...ran('A', 'scan', 10, 12, 0, 0, 'a1.spec.ts'), declaredIn: 'utils/scans.ts' }]) as {
      suites: Array<{ specs: Array<unknown> }>;
      stats: { expected: number };
    };
    const a1 = report.suites.find((suite: { file: string }) => suite.file === 'a1.spec.ts');
    a1.specs.push(...scan.suites[0].specs);
    report.stats.expected += 1;
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(report));
    const { schedule } = scheduleOf(dir);
    expect(schedule.phases[1].longestSerialS).toBe(10);
  });

  it('counts the slots and worker processes used and the utilisation of the slots', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.slots).toBe(2);
    expect(schedule.workerProcesses).toBe(4);
    expect(schedule.wallS).toBe(16);
    expect(schedule.busyS).toBe(24);
    expect(schedule.utilisation).toBe(0.75);
  });

  it('gives the wall seconds spent at each concurrency', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.concurrency).toEqual([
      { k: 0, seconds: 0 },
      { k: 1, seconds: 8 },
      { k: 2, seconds: 8 }
    ]);
  });

  it('lists the slowest results, slowest first', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.slowest[0]).toEqual({ project: 'A', file: 'a1.spec.ts', title: 'a1', durationS: 8 });
    expect(schedule.slowest).toHaveLength(6);
  });

  it('reads the spans before the first test and after the last, and the restore seconds', () => {
    const { schedule } = scheduleOf(scheduleRunDir());
    expect(schedule.preFirstTestS).toBe(30);
    expect(schedule.postLastTestS).toBe(20);
    expect(schedule.restore).toEqual({ dbStopS: 5, dbStartS: 11 });
  });

  it('writes null spans and restore when the wrapper files are absent', () => {
    const dir = runDir(buildReport([ran('S', 'seed', 0, 2, 0, 0)]));
    expect(timing([dir]).status).toBe(0);
    const { schedule } = timingOf(dir);
    expect(schedule).toMatchObject({ preFirstTestS: null, postLastTestS: null, restore: null, phases: null });
    expect(schedule.slots).toBe(1);
  });

  it('omits the phases and projects a subset run did not execute', () => {
    const graph = {
      ...SCHEDULE_GRAPH,
      projects: [...SCHEDULE_GRAPH.projects, graphProject('Z', { deps: ['C'] }), graphProject('lone')]
    };
    const { schedule } = scheduleOf(scheduleRunDir(graph));
    expect(schedule.phases.map((p: { index: number; projects: Array<string> }) => [p.index, p.projects])).toEqual([
      [1, ['S']],
      [2, ['A', 'B']],
      [3, ['C']],
      [5, ['T']]
    ]);
  });

  it('carries the schedule without phases when no graph is given', () => {
    const dir = scheduleRunDir();
    expect(timing([dir]).status).toBe(0);
    const { schedule } = timingOf(dir);
    expect(schedule.phases).toBeNull();
    expect(schedule.slots).toBe(2);
    expect(schedule.projects).toHaveLength(5);
  });

  it('prints the schedule tables with --schedule and still one summary line', () => {
    const { r } = scheduleOf(scheduleRunDir(), ['--schedule']);
    expect(r.stdout).toMatch(/phase\s+2 .*B/);
    expect(r.stdout).toMatch(/concurrency/);
    expect(r.stdout).toMatch(/slowest/);
    const lines = r.stdout.split('\n').filter((l) => l.startsWith('e2e-timing.mjs:'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/slots 2, util 75%, phases 4/);
  });

  it('prints no tables without --schedule and writes nothing but timing.json', () => {
    const dir = scheduleRunDir();
    const before = fs.readdirSync(dir).sort();
    const r = timing([dir, '--graph', path.join(dir, 'graph.json')]);
    expect(r.stdout).not.toMatch(/concurrency/);
    expect(fs.readdirSync(dir).sort()).toEqual([...before, 'timing.json'].sort());
  });
});
