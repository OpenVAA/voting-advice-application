#!/usr/bin/env node
/**
 * e2e-evidence.mjs -- derive the two AUDITABLE verdict artifacts, `summary.json` and `provenance.txt`, from the raw files `e2e-run.sh` leaves in a run directory.
 *
 * Usage: node tests/scripts/e2e-evidence.mjs <run-dir> [--note "<free text>"]
 *
 * WHY THIS EXISTS: `e2e-run.sh` writes the RAW evidence (`results.json`, `head`, `worktree-status.txt`, `started`, `ended`, `exit`, `preflight-failures`, `preflight-successes`, `env-posture.txt`) but no rolled-up verdict. The phase-147-era runs under `tests/e2e-runs/` carry a `summary.json` and a `provenance.txt` produced by tooling that no longer exists, and every later plan's acceptance instrument still reads those two names. This script closes that gap MECHANICALLY: every number it emits is computed from `results.json` or copied verbatim from a file the wrapper wrote, so the rolled-up verdict is derived evidence rather than a second, hand-maintained claim.
 *
 * It is deliberately a SEPARATE, after-the-fact step rather than a block inside `e2e-run.sh`: it can be re-run against any historical run directory without re-running the suite, and a bug here can never change a run's outcome.
 *
 * A VOID RUN IS NOT A RED RUN. When the wrapper is not scheduled for its heartbeat's threshold or more during a run, as a rule because the host was suspended, `e2e-run.sh` ends it with exit 8 and leaves `VOID-host-suspend.txt` in the run directory. Such a run usually still has a `results.json`, full of interrupted and never-started tests, and its counts are not a verdict about the tree. The marker is therefore carried into both artifacts (`void` in `summary.json`, a `void:` line in `provenance.txt`) and into the console line, so that no reader of the counts can take them for one. A test that failed before the gap is not the gap's doing, though: every test with a result that ended `failed` before the marker's last beat is listed in `summary.json` (`failedBeforeGap`) and in `provenance.txt`, so that an intermittent failure is not lost with the void run.
 *
 * STATUS 9 IS NOT A GREEN RUN. `e2e-run.sh` prepares the identity provider's test environment before the dev server starts and restores the checkout's stack at its end. When either fails it exits 9 whatever Playwright reported, and records its own status in `wrapper-exit`, the preparation in `idp-env.txt` and the restore in `restore.txt`. The status and the last line of each record are carried into both artifacts (`wrapperExit` and `identityProvider` in `summary.json`, `wrapper-exit:`, `idp-prepare:` and `restore:` lines in `provenance.txt`) and a status 9 into the console line, so that no reader of the counts can take such a run for a green one.
 *
 * The report is read, and every test classified, by `e2e-report.mjs`, the module `e2e-spec-verdict.mjs` reads it with; a test that did not run is counted as `didNotRun`, never as `skipped`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { readReport, repoRoot, ReportError, resolveFromRepo, TITLE_SEPARATOR } from './e2e-report.mjs';

const args = process.argv.slice(2);
let runDir = '';
let note = '';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--note') {
    if (i + 1 >= args.length) {
      console.error('e2e-evidence.mjs: --note requires a value');
      process.exit(2);
    }
    note = args[i + 1];
    i += 1;
  } else if (runDir === '') {
    runDir = args[i];
  } else {
    console.error(`e2e-evidence.mjs: unexpected argument '${args[i]}'`);
    process.exit(2);
  }
}
if (runDir === '') {
  console.error('e2e-evidence.mjs: <run-dir> is required');
  process.exit(2);
}

const dir = resolveFromRepo(runDir);

/** Read a wrapper-written file, trimmed. Returns `fallback` when the file is absent, so a partial run still produces a readable record rather than a crash. */
function readOr(name, fallback) {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8').trim();
  } catch {
    return fallback;
  }
}

/** The marker `e2e-run.sh` writes when it ends a run as void; its `key=value` lines record the gap the heartbeat measured. */
const VOID_MARKER = 'VOID-host-suspend.txt';
const voidText = readOr(VOID_MARKER, '');
const voidFields = Object.fromEntries(
  voidText
    .split('\n')
    .map((line) => /^(\w+)=(.*)$/.exec(line))
    .filter(Boolean)
    .map((m) => [m[1], m[2]])
);
const voidRun =
  voidText === ''
    ? null
    : {
        reason: 'the wrapper was not scheduled for SUSPEND_THRESHOLD_MS or more during the run',
        marker: VOID_MARKER,
        gapMs: Number(voidFields.gap_ms ?? Number.NaN),
        lastBeatBeforeGapUtc: voidFields.last_beat_before_gap_utc ?? '',
        firstBeatAfterGapUtc: voidFields.first_beat_after_gap_utc ?? ''
      };

/** The wrapper's own exit status, and what status 9 means. */
const WRAPPER_STATUS_9 =
  "the identity provider's environment could not be prepared, or the checkout's stack could not be restored afterwards; not evidence of a green suite";
const wrapperExitText = readOr('wrapper-exit', '');
const wrapperExit = /^\d+$/.test(wrapperExitText) ? Number(wrapperExitText) : null;

/** The last non-empty line of a wrapper record, or null when the record is absent. */
function lastLine(name) {
  const text = readOr(name, '');
  if (text === '') return null;
  return (
    text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .at(-1) ?? null
  );
}
const identityProvider = {
  prepare: lastLine('idp-env.txt'),
  restore: lastLine('restore.txt')
};

let report;
let tests;
try {
  ({ report, tests } = readReport(dir));
} catch (error) {
  if (!(error instanceof ReportError)) throw error;
  const consequence = error.code === 'missing' ? 'there are no counts to summarise' : 'its counts cannot be summarised';
  console.error(
    voidRun
      ? `e2e-evidence.mjs: ${error.message} -- the run is VOID (${voidRun.reason}; see ${VOID_MARKER}), so ${consequence}`
      : `e2e-evidence.mjs: ${error.message} -- ${consequence}`
  );
  process.exit(3);
}

/** A zero-filled tally, used for the run total and for each per-project bucket. */
function blank() {
  return { total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0, didNotRun: 0, durationMs: 0 };
}
const counts = blank();
const byProject = {};
for (const test of tests) {
  byProject[test.project] = byProject[test.project] ?? blank();
  for (const bucket of [counts, byProject[test.project]]) {
    bucket.total += 1;
    bucket[test.kind] += 1;
    bucket.durationMs += test.durationMs;
  }
}
delete counts.durationMs;

/** In a void run, every test with a result that ended `failed` before the last beat before the gap, named `project › file › title`. */
const lastBeatMs = voidRun ? Date.parse(voidRun.lastBeatBeforeGapUtc) : Number.NaN;
const failedBeforeGap = voidRun
  ? tests
      .filter((t) => t.results.some((r) => r.status === 'failed' && r.endMs <= lastBeatMs))
      .map((t) => [t.project, t.file, t.title].join(TITLE_SEPARATOR))
  : null;
if (voidRun && Number.isNaN(lastBeatMs)) {
  console.error(
    `e2e-evidence.mjs: ${VOID_MARKER} records no readable last_beat_before_gap_utc, so no failure can be placed before the gap`
  );
}

const stats = report.stats ?? {};
const wallClockMs = Math.round(stats.duration ?? 0);
const summary = {
  runDir: path.relative(repoRoot, dir),
  void: voidRun,
  failedBeforeGap,
  wrapperExit,
  identityProvider,
  counts,
  playwrightStats: {
    expected: stats.expected ?? 0,
    unexpected: stats.unexpected ?? 0,
    flaky: stats.flaky ?? 0,
    skipped: stats.skipped ?? 0,
    durationMs: stats.duration ?? 0,
    startTime: stats.startTime ?? ''
  },
  wallClockMs,
  wallClockHuman: `${(wallClockMs / 60000).toFixed(1)} min`,
  byProject: Object.fromEntries(Object.entries(byProject).sort(([a], [b]) => a.localeCompare(b)))
};
fs.writeFileSync(path.join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

const head = readOr('head', '');
const worktreeStatus = readOr('worktree-status.txt', '');
const posture = readOr('env-posture.txt', '');
const dbResetLine = /^db_reset=(\S+)/m.exec(posture);
// The Playwright argument line is what proves a run was the FULL gate suite rather than a `--project` or `--grep` slice, so it is load-bearing evidence rather than decoration. `e2e-run.sh` echoes it on its OWN stdout, which the run directory does not capture -- `stdout.log` is a tee of the Playwright subshell alone -- so the caller is expected to drop that line into a `command` file in the run directory. Falling back to a scan of `stdout.log` keeps a run directory produced by some other wrapper readable.
const stdout = readOr('stdout.log', '');
const commandFile = readOr('command', '');
const commandLine = commandFile || (/^e2e-run\.sh: (npx playwright .*)$/m.exec(stdout)?.[1] ?? '');
const branchFile = readOr('branch', '');

const provenance = [
  `run-dir:        ${dir}`,
  `note:           ${note || '(none)'}`,
  `started-utc:    ${readOr('started', '(not recorded)')}`,
  `head:           ${head || '(not recorded)'}`,
  `head-short:     ${head ? head.slice(0, 9) : '(not recorded)'}`,
  `branch:         ${branchFile || '(not recorded by the wrapper)'}`,
  `project:        ${/--project/.test(commandLine) ? 'restricted' : '<full default suite>'}`,
  `db-reset:       ${dbResetLine ? (dbResetLine[1] === 'true' ? 'yes' : 'no') : '(not recorded)'}`,
  '--- git status --porcelain (tracked working tree at run start) ---',
  worktreeStatus,
  '--- end git status ---',
  `command:        ${commandLine || '(not recorded)'}`,
  `playwright-exit: ${readOr('exit', '(not recorded)')}`,
  `ended-utc:      ${readOr('ended', '(not recorded)')}`,
  `preflight-ok:   ${readOr('preflight-successes', '(not recorded)')}`,
  `preflight-fail: ${readOr('preflight-failures', '(not recorded)')}`,
  `void:           ${voidRun ? `YES -- ${voidRun.reason}, gap ${voidRun.gapMs} ms (${VOID_MARKER}); the counts are not a verdict` : 'no'}`,
  ...(failedBeforeGap === null
    ? []
    : [
        `failed-before-gap: ${failedBeforeGap.length}${failedBeforeGap.length > 0 ? ' -- diagnose each like any red test' : ''}`,
        ...failedBeforeGap.map((id) => `  ${id}`)
      ]),
  `wrapper-exit:   ${wrapperExit === null ? '(not recorded)' : wrapperExit === 9 ? `9 -- ${WRAPPER_STATUS_9}` : wrapperExit}`,
  `idp-prepare:    ${identityProvider.prepare ?? '(not recorded)'}`,
  `restore:        ${identityProvider.restore ?? '(not recorded)'}`
].join('\n');
fs.writeFileSync(path.join(dir, 'provenance.txt'), `${provenance}\n`);

console.info(
  `e2e-evidence.mjs: ${summary.runDir} -- total ${counts.total}, passed ${counts.passed}, failed ${counts.failed}, flaky ${counts.flaky}, skipped ${counts.skipped}, didNotRun ${counts.didNotRun}${
    voidRun
      ? ` -- VOID: ${voidRun.reason} (gap ${voidRun.gapMs} ms); these counts are not a verdict, but ${failedBeforeGap.length} failed before the gap`
      : ''
  }${wrapperExit === 9 ? ` -- wrapper status 9: ${WRAPPER_STATUS_9}` : ''}`
);
