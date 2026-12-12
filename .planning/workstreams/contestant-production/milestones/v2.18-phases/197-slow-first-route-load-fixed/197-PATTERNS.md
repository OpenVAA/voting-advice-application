# Phase 197: Slow First Route Load Fixed - Pattern Map

**Mapped:** 2026-11-28
**Files analyzed:** 9 (5 modified, 4 new; 2 of the modifications are conditional on the named cause)
**Analogs found:** 9 / 9 (one is a partial match)

Source of the file list: `197-RESEARCH.md` § Recommended file touch-points, § Instrumentation, § Negative control design, § Fix catalogue, § Don't Hand-Roll, § Wave 0 Gaps. There is no CONTEXT.md.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `tests/scripts/e2e-run.sh` (MODIFY: in-run host sampler `host-state.log` + PSI) | harness orchestration (bash) | batch / background sampling to file | the same file's `suspend_heartbeat` (lines 191-213) + `host_snapshot` (lines 218-224) | exact (in-file) |
| `tests/scripts/e2e-run.sh` (MODIFY: `DEBUG=vite:time,vite:deps` for the dev server) | harness orchestration (bash) | config / env into child process | the same file's dev-server subshell (lines 1243-1259) | exact (in-file) |
| `tests/scripts/<analysis>.mjs` (NEW: duration ratio by phase, first-request latency, crawl end, reloads, PSI windows, `cold-reopen` count) | utility (post-run analysis CLI) | file-I/O / transform | `tests/scripts/e2e-evidence.mjs` + `tests/scripts/e2e-report.mjs` | exact |
| `tests/tests/utils/<analysis>.test.ts` (NEW: unit tests of the analysis script) | test (vitest) | file-I/O via child process | `tests/tests/utils/e2eSpecVerdict.test.ts` | exact |
| `tests/scripts/<cold-burst control>` (NEW: K contexts fire first loads at t=0 after a fresh dev server) | utility / measurement script (Playwright) | request-response, timed | `tests/tests/specs/_probes/defaultTemplateResults.probe.spec.ts` (probe convention) + `tests/global-setup.ts` (raw `fetch` against `baseURL`) | partial (no standalone Playwright script exists under `tests/scripts/`) |
| `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` (MODIFY: `signInFromCold` emits a `cold-reopen` annotation per reopen) | test fixture | event (annotation) | in-repo `test.info().annotations.push` uses: `tests/tests/specs/voter/voter-prefs-tracking.spec.ts:509`, `eperm07-term-trigger.spec.ts:207` | role-match |
| `tests/scripts/determinism-batch.sh` (MODIFY: refresh `EXPECTED_EXECUTED`, pass `--no-watch`/`--no-db-reset`) | harness orchestration (bash) | batch | the same file (lines 59, 372-380) | exact (in-file) |
| `tests/global-setup.ts` (CONDITIONAL MODIFY: warm step after both gates, only if class 4 is named) | config / harness hook | request-response | the same file's `assertServedProject` (lines 31-71) and gate ordering (lines 73-91) | exact (in-file) |
| `apps/frontend/vite.config.ts` (CONDITIONAL MODIFY: `server.warmup` / `optimizeDeps.*`, only if class 4/4b is named) | config | config | the same file (lines 23-35) | exact (in-file) |

## Pattern Assignments

### `tests/scripts/e2e-run.sh` — in-run host sampler (harness, background sampling)

**Analog:** the heartbeat in the same file. The sampler must start and stop like it, write one line per beat into the run directory, and change no exit code.

**Background loop owned by the wrapper, stopped by SIGTERM, dies with its owner** (lines 191-213):
```bash
# The heartbeat loop. Run it in a background subshell: `( suspend_heartbeat <owner pid> <directory> ) &`.
#
# $1 = the process that is signalled with SIGUSR1 on a suspend, and whose death ends the loop, so a wrapper that was killed outright leaves no heartbeat behind.
# $2 = the directory the marker and the lateness log are written into.
#
# The sleep runs in the background and is waited for, so that SIGTERM interrupts the wait at once instead of being held until the sleep returns.
suspend_heartbeat() {
  set +e
  HB_OWNER="$1"
  HB_DIR="$2"
  HB_SLEEPER=""
  HB_LAST_MS="$(now_ms)"
  trap heartbeat_stop TERM
  while kill -0 "$HB_OWNER" 2> /dev/null; do
    sleep "$HEARTBEAT_INTERVAL_S" &
    HB_SLEEPER=$!
    wait "$HB_SLEEPER"
    heartbeat_measure
    echo "$HB_NOW_MS $HB_LATE_MS" >> "$HB_DIR/$HEARTBEAT_LOG"
    heartbeat_void_if_late
    HB_LAST_MS="$HB_NOW_MS"
  done
}
```
Copy the `while kill -0 "$OWNER"` + backgrounded `sleep` + `wait` shape and a `trap ... TERM` that only kills its sleeper and exits 0. The sampler must NOT call anything like `heartbeat_void_if_late` and must never signal the owner (it is verdict-neutral; a judgement void is forbidden).

**Host snapshot: executables only, never arguments** (lines 216-224) — reuse the `ps` line verbatim for the top-10 CPU field:
```bash
# A snapshot of the host, ... The executable alone is listed, never its arguments, which can hold secrets of other processes on the host.
host_snapshot() {
  echo "host_${1}_utc=$(date -u +%FT%TZ)"
  echo "host_${1}_uptime=$(uptime 2> /dev/null | sed 's/^ *//')"
  echo "# host_${1}_top_cpu, as %cpu pid command:"
  { LC_ALL=C ps -Ao pcpu=,pid=,comm= 2> /dev/null | LC_ALL=C sort -rn | head -n "$HOST_SNAPSHOT_TOP" | cut -c1-200 | sed 's/^ */#   /'; } || true
}
```
Clock helper to reuse for the per-sample stamp: `now_ms()` (lines 137-140). PSI guard from RESEARCH § Code Examples: `[ -r /proc/pressure/cpu ]`, then `sed -n 1p /proc/pressure/{cpu,memory,io}`; on macOS emit nothing (or `psi=none`), mirroring `host_sleep_log_in_gap`'s `command -v pmset` guard (lines 226-231).

**Start point** (lines 1132-1136) — start the sampler right beside the heartbeat, before DB prep, clearing a stale log first:
```bash
rm -f "$RUN_DIR/$VOID_MARKER" "$RUN_DIR/.void-marker.tmp"
: > "$RUN_DIR/$HEARTBEAT_LOG"
(suspend_heartbeat "$$" "$RUN_DIR") &
HEARTBEAT_PID=$!
```

**Stop point** (lines 927-942, in `cleanup()`) — stop it like the heartbeat, but AFTER the `host_snapshot end` line if the sampler should cover teardown (RESEARCH: "from before DB prep to the end of teardown"), i.e. near the end of `cleanup()` before the sleep-assertion release (line ~1057):
```bash
  if [ -n "$HEARTBEAT_PID" ]; then
    kill -TERM "$HEARTBEAT_PID" 2> /dev/null
    wait "$HEARTBEAT_PID" 2> /dev/null
  fi
```
Declare a `HOST_STATE_LOG='host-state.log'` constant beside `HEARTBEAT_LOG` (line 83) and a `HOST_STATE_INTERVAL_S` default beside `DEVSERVER_TIMEOUT_S` (line 71). Record `host_state_interval_s=` in `env-posture.txt` (block at lines 1088-1107), as `heartbeat_interval_s` is recorded. Add a header bullet to the step list (lines 28-34) and, if the self-test should cover it, a case in `--self-test` (lines 289+, `st_cleanup` removes files by name only; never `rm -r`).

Proof runs (RESEARCH § Instrumentation 1): one green run with samples spanning start to teardown, and one void path (`--self-test`-style SIGSTOP or a real exit-8 path) with no orphan sampler afterwards.

---

### `tests/scripts/e2e-run.sh` — Vite debug timing (env into the dev server)

**Analog:** the dev-server subshell (lines 1243-1259). The env must be exported **inside** this subshell so it reaches only the dev-server process tree:
```bash
set -m # job control: the background job gets its own process group, so the trap can kill the tree
(
  cd "$REPO_ROOT"
  export FRONTEND_PORT PUBLIC_PROJECT_ID="$E2E_PROJECT_ID_RESOLVED"
  # The identity provider's test environment, for this process tree alone, and trust in the mock issuer's one committed certificate.
  # shellcheck source=/dev/null
  . "$IDP_DIR/frontend.env"
  export NODE_EXTRA_CA_CERTS="$MOCK_CERT"
  # The stack is already up (step 4) and root `yarn dev` would start it again, printing its keys into devserver.log; `_dev:concurrent` is that script without the start.
  if [ "$WATCH" = true ]; then
    yarn _dev:concurrent
  else
    yarn dev:clean && yarn workspace @openvaa/frontend dev
  fi
) > "$RUN_DIR/devserver.log" 2>&1 &
```
Add `export DEBUG='vite:time,vite:deps'` after `NODE_EXTRA_CA_CERTS` (behind a wrapper flag parsed like `--no-watch` at the argument loop near line 534, or always — RESEARCH leaves this to the plan after the overhead measurement). Record its state in `env-posture.txt` (as `package_watcher=$WATCH` is, line 1097). Never switch to root `yarn dev` (stack-key print, Security § V7).

---

### `tests/scripts/<analysis>.mjs` (utility, file-I/O / transform)

**Analog:** `tests/scripts/e2e-evidence.mjs` (whole file, 212 lines), reading via `tests/scripts/e2e-report.mjs`.

**Header docblock convention** (e2e-evidence.mjs lines 1-15): shebang, `Usage:`, a WHY paragraph, and the explicit statement that it is a separate after-the-fact step so "a bug here can never change a run's outcome". Copy that sentence's intent.

**Imports** (lines 17-19):
```js
import fs from 'node:fs';
import path from 'node:path';
import { readReport, repoRoot, ReportError, resolveFromRepo, TITLE_SEPARATOR } from './e2e-report.mjs';
```

**Arg parsing with exit 2 on usage errors** (lines 21-43): manual loop over `process.argv.slice(2)`, `console.error('<script>.mjs: ...'); process.exit(2);`. A reference run dir (for the duration ratio) is a natural `--reference <dir>` flag in the same style as `--note`.

**Tolerant file read** (lines 47-54) — use for `devserver.log`, `host-state.log`, `heartbeat.log`:
```js
function readOr(name, fallback) {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8').trim();
  } catch {
    return fallback;
  }
}
```

**Report read with ReportError handling, exit 3** (lines 98-111):
```js
let report;
let tests;
try {
  ({ report, tests } = readReport(dir));
} catch (error) {
  if (!(error instanceof ReportError)) throw error;
  ...
  process.exit(3);
}
```

**Void awareness** (lines 56-76): parse `VOID-host-suspend.txt` `key=value` lines and label the analysis as non-verdict when present; never invent a void.

**Output** (lines 155, 202-212): write a derived artifact into the run dir (`fs.writeFileSync(path.join(dir, '<name>.json'), JSON.stringify(x, null, 2) + '\n')`) plus one `console.info('<script>.mjs: ...')` summary line.

**Gap to note for the planner:** `classifyTests` in `e2e-report.mjs` (lines 50-76) exposes per-result `status` and `endMs` but **not** `startTime` and **not** annotation objects (it only reads annotation types for skip detection, line 31). The ratio-by-phase needs each test's start (or `endMs - durationMs`), and the `cold-reopen` count needs `test.annotations[]` (Playwright puts runtime annotations on `results[].annotations` in recent versions as well as `test.annotations`; confirm on a real `results.json`). Either extend `classifyTests` (it is shared with `e2e-spec-verdict.mjs`, so add fields, change none; `tests/tests/utils/e2eReport.test.ts` covers it) or walk `report.suites` locally in the new script. `endOf()` (lines 39-43) is the existing start+duration arithmetic to mirror.

---

### `tests/tests/utils/<analysis>.test.ts` (vitest, file-I/O via child process)

**Analog:** `tests/tests/utils/e2eSpecVerdict.test.ts`. It is picked up by `tests/vitest.config.ts` (`include: ['tests/utils/**/*.test.ts']`), run by `yarn test:unit:tests <name>`.

**Header + imports** (lines 1-15):
```ts
/**
 * Unit tests for `tests/scripts/e2e-spec-verdict.mjs`, ...
 *
 * The script is run as a caller runs it: as a process, with the running Node binary, against a `results.json` written into a fresh temporary directory. Every case asserts the exact exit status, ...
 *
 * Run: yarn test:unit:tests e2eSpecVerdict
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPTS_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../scripts');
const SCRIPT = path.join(SCRIPTS_DIR, 'e2e-spec-verdict.mjs');
```
**Fixture builder** (lines 44-60+): `buildReport(files, stats?)` produces a Playwright-JSON-shaped report; copy it and add `startTime`/`duration`/`annotations` per result, plus synthetic `devserver.log` lines in the `DEBUG` ISO-date format and `host-state.log` lines. Assert exact exit status and the printed reason line for each failure case.

---

### `tests/scripts/<cold-burst control>` (measurement script, timed request-response)

**Analog (partial):** no standalone Playwright script lives under `tests/scripts/` (the only `chromium.launch` is inline in `tests/scripts/visual-container.sh:360-368`). Two shapes are available:

1. **Probe spec under `tests/tests/specs/_probes/`** — `defaultTemplateResults.probe.spec.ts` lines 1-60: header declaring it is NOT a gate guard, every test tagged `@probe`, outside the gate by `--grep-invert @probe`, run one at a time via `yarn test:e2e:probes <file>`. If chosen, the file **must** be added to `PROBE_TEST_MATCH` in `tests/playwright.config.ts` line 28 (`/(defaultTemplateResults)\.probe\.spec\.ts$/`), or the orphan-probe guard (lines 33-50) throws at config load. Probe-only helpers stay in the probe file ("Nothing under `tests/tests/fixtures/`, `helpers/` or `utils/` is modified"). Note: a probe run through Playwright goes through `globalSetup`, which is fine (it does not warm beyond `/`), but `--grep-invert` is not applied to `--project _probes` runs.
2. **Standalone `.mjs`/`.ts` under `tests/scripts/`** launching `chromium` from `@playwright/test` (as `visual-container.sh:360` does: `const { chromium } = require("@playwright/test"); const browser = await chromium.launch();`). Gives exact control of t=0 (K contexts created, then `Promise.all` of first `goto`s) without Playwright's worker scheduler. Read `baseURL` as `global-setup.ts` lines 75-77 does:
```ts
  const baseURL =
    config.projects[0]?.use?.baseURL ??
    (process.env.FRONTEND_PORT ? `http://localhost:${process.env.FRONTEND_PORT}` : 'http://localhost:5173');
```

Readiness test ids and budget to reuse (do not copy literals): `testIds.contestant.login.email` / `signInPage` (`tests/tests/utils/testIds`), route strings via `buildRoute({ route: 'ContestantAppLoginEmail', locale: 'en' })` (`tests/tests/utils/buildRoute`), red criterion `TIMEOUTS.slowPage` = 10 000 ms (`tests/tests/helpers/timeouts.ts:36`). Pattern from `contestantLoginPage.fixture.ts` lines 120-124 (`goToPage`) for "open route, wait for readiness id". It must run against a freshly `dev:clean`ed server on the seeded E2E project; the wrapper is the only thing that starts that server, so the plan must say how the control gets one (e.g. a wrapper `--project` run whose project is the probe, or a wrapper flag that stops after LISTEN + preflight).

---

### `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` — `cold-reopen` annotation (fixture, event)

**Analog:** in-repo annotation pushes:
- `tests/tests/specs/voter/voter-prefs-tracking.spec.ts:509` — `test.info().annotations.push({ type: 'drawer-stack-topmost', description: topmost });`
- `tests/tests/specs/voter/eperm07-term-trigger.spec.ts:207` — `test.info().annotations.push({ type: 'eperm07-state', description: JSON.stringify(forensic) });`

**Target code** (lines 108-159):
```ts
/** How many times `signInFromCold` opens the sign-in screen before it gives up. */
const COLD_SIGN_IN_ATTEMPTS = 3;
...
    async signInFromCold(email: string, password: string): Promise<void> {
      const signIn = buildRoute({ route: 'ContestantAppLoginEmail', locale: 'en' });
      let formShown = false;
      for (let attempt = 1; attempt <= COLD_SIGN_IN_ATTEMPTS && !formShown; attempt++) {
        await page.goto(signIn, { waitUntil: 'domcontentloaded' });
        formShown = await page
          .getByTestId(ids.email)
          .waitFor({ state: 'visible', timeout: COLD_SIGN_IN_FORM_WAIT_MS })
          .then(
            () => true,
            () => false
          );
      }
```
Push `{ type: 'cold-reopen', description: \`attempt ${attempt} of ${signIn}\` }` when `attempt > 1` (or when a wait returns false). `test` is not imported here (line 60 imports only `expect` from `@playwright/test`); import `test` from `@playwright/test` to call `test.info()`. The fixture factory takes only `page` (line 114), so `test.info()` is the way in, as the two analogs use it. `COLD_SIGN_IN_ATTEMPTS` and `COLD_SIGN_IN_FORM_WAIT_MS` must not change (criterion 4). Update the method's TSDoc (lines 127-137) to mention the annotation, in present tense (comment hygiene).

---

### `tests/scripts/determinism-batch.sh` — refresh (harness, batch)

**Analog:** same file.
- Line 59: `EXPECTED_EXECUTED=165` → the current listing (750 on `a155d6fc6`, RESEARCH § Prior record; re-list at plan time with `npx playwright test -c tests/playwright.config.ts tests --grep-invert @probe --list`). The ledger text at lines 243 and 251 and the comparison at line 475 read the constant.
- Lines 372-380, the runner args:
```bash
  RUN_ARGS=(--run-dir "$RUN_DIR")
  if [ -n "$PROJECT" ]; then
    RUN_ARGS+=(--project "$PROJECT")
  fi
  ...
  "$RUNNER" "${RUN_ARGS[@]}"
```
Add `--no-db-reset --no-watch` pass-through (new flags parsed like `--project`). The header (lines 7-37) still claims "~11.5 min per full suite" and "16 runs": update the default runs / timing text if the plan uses this script for N = 3. Alternative per RESEARCH: N serial wrapper runs plus `e2e-evidence.mjs` and `e2e-spec-verdict.mjs`, no script change.

---

### `tests/global-setup.ts` — warm step (CONDITIONAL, class 4 only)

**Analog:** same file. A warm step must sit **after both gates** and may sit before or after `ensureProject` (RESEARCH says after preflight, before `ensureProject`; the file's own ordering rule says nothing writes before the gates, which a read-only warm crawl does not violate).

Gate ordering to preserve (lines 87-90):
```ts
  await assertServedApp({ baseURL, repoRoot, deadlineMs });

  // ORDERING: the checkout is established above, the project immediately after it, and only then is anything written. ...
  await assertServedProject({ baseURL, expectedProjectId: resolveE2eProjectId() });
  ...
  await new SupabaseAdminClient().ensureProject();
```
Request style to copy (lines 35-37): plain `fetch(baseURL, { redirect: 'follow' })` + `await res.text()` (awaiting the body is what makes completion deterministic). Put the logic in a module under `tests/tests/support/` (as `preflight.ts` and `servedProject.ts` are) with a unit test in `tests/tests/utils/`, keeping `global-setup.ts` a thin adapter (its docblock lines 13-19). Success line style: `console.log('E2E SERVED PROJECT OK ...')` (line 52) — a `E2E WARM ...` line keeps `stdout.log` greppable.

---

### `apps/frontend/vite.config.ts` — `server.warmup` / `optimizeDeps` (CONDITIONAL, class 4/4b only)

**Analog:** same file, `server` block (lines 30-35):
```ts
    server: {
      port: Number(env.FRONTEND_PORT) || 5173,
      // Refuse a same-address bind ... (see phase 137).
      strictPort: true
    }
```
Add `warmup: { clientFiles, ssrFiles }` inside `server`, and/or a sibling `optimizeDeps: { include: [...] }` beside `resolve` (line 27-29), each with a one-paragraph "why" comment in this file's style (present tense; `see phase 197` at most). `optimizeDeps.holdUntilCrawlEnd: false` only if the scanner provably finds every dep (RESEARCH § Fix catalogue). After the change: `yarn dev` smoke and the frontend unit tests (`cd apps/frontend && yarn test:unit`).

## Shared Patterns

### Secrets never reach a log
**Source:** `tests/scripts/e2e-run.sh` lines 216-224 (`ps -Ao pcpu=,pid=,comm=`, executable only) and lines 1251-1255 (`_dev:concurrent` / `--no-watch`, never root `yarn dev`).
**Apply to:** the sampler, the `DEBUG` wiring, the analysis script's output.

### Verdict-neutral, after-the-fact evidence
**Source:** `tests/scripts/e2e-evidence.mjs` lines 7-9 ("a SEPARATE, after-the-fact step ... a bug here can never change a run's outcome").
**Apply to:** the sampler (changes no exit code), the analysis script, the `cold-reopen` annotation (adds no retry, removes none).

### Void is decided by the marker alone
**Source:** `tests/scripts/e2e-run.sh` lines 163-181 (`heartbeat_void_if_late`), `e2e-evidence.mjs` lines 56-76.
**Apply to:** every new harness piece. Nothing new writes `VOID-host-suspend.txt` or a new void class; reads of it are labelled, not judged.

### Run-directory artifacts, `key=value` lines
**Source:** `env-posture.txt` block, `e2e-run.sh` lines 1088-1107; heartbeat line format `"$HB_NOW_MS $HB_LATE_MS"` (line 209).
**Apply to:** `host-state.log` (one epoch-ms-stamped line per sample, fields as `key=value`) so the analysis script parses it the way `e2e-evidence.mjs` parses the void marker (lines 59-65 regex `^(\w+)=(.*)$`).

### Comment hygiene
**Source:** root `CLAUDE.md` § Comment Hygiene.
**Apply to:** every touched file under `tests/` and `apps/`: present tense, no plan numbers / `.planning/` paths / D-ids, at most `see phase 197`.

### Unit tests of harness scripts
**Source:** `tests/vitest.config.ts` (include `tests/utils/**/*.test.ts`), `tests/tests/utils/e2eSpecVerdict.test.ts`.
**Apply to:** the analysis script and any warm-step module; `yarn test:unit:tests <name>`.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `tests/scripts/<cold-burst control>` (standalone variant) | measurement script | timed request-response | No standalone Playwright script under `tests/scripts/`; closest are the `_probes` convention and the inline `chromium.launch` in `visual-container.sh:360-368`. Use RESEARCH § Negative control design 1 for the measurement logic. |

## Metadata

**Analog search scope:** `tests/scripts/`, `tests/global-setup.ts`, `tests/playwright.config.ts`, `tests/vitest.config.ts`, `tests/tests/{fixtures,utils,support,specs/_probes,helpers}`, `apps/frontend/vite.config.ts`
**Files scanned:** ~20
**Pattern extraction date:** 2026-11-28
