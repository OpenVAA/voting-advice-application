---
phase: 255-planning-reference-sweep
plan: 09
subsystem: repository gates (scripts/)
tags: [comment-hygiene, rule-3, report-only, self-test, red-first]
requires:
  - phase: 255
    plan: 01
    provides: "the canonical rows as census.mjs implements them, the D-25 hash opener rule"
  - phase: 255
    plan: 08
    provides: "the census at zero over apps, packages, tests and infra"
provides:
  - "scripts/report-planning-refs.mjs: rule 3, the comments-only planning-reference check, report-only"
  - "yarn report:planning-refs (not in lint:check)"
  - "scripts/fixtures/report-planning-refs/: seven fixtures, one comment occurrence per rule-3 row"
  - "scripts/tests/reportPlanningRefs.test.ts: the self-test in the repo-gates unit suite"
  - "the chain-d-n1 todo's resolution note"
affects: [255-10]
tech-stack:
  added: []
  patterns:
    - "a report-only check beside the chained guard, importing the shared classifier without changing it"
    - "hash-family comments open only at line start or after whitespace or `;`: the offending `#` is masked and the line reclassified"
key-files:
  created:
    - scripts/report-planning-refs.mjs
    - scripts/tests/reportPlanningRefs.test.ts
    - scripts/fixtures/report-planning-refs/ (7 inputs, 7 expected files)
  modified:
    - package.json (the report:planning-refs script)
    - .planning/todos/pending/2026-09-02-chain-d-n1-planning-reference-scan.md (resolution note)
key-decisions:
  - "The expected files list `<row id>\\t<line>\\t<matched text>`; allowlisted hits are not findings and are printed in the report's summary only"
  - "A stale exclusion (vendored name or migrations prefix matching no tracked file) and an unenumerable tree exit 2 in report mode, like an unreadable file: the report fails closed on an incomplete scan, and only on that"
  - "The whole-tree unit case gets a 60 s timeout: about 1 s alone, over 5 s while turbo runs every workspace's unit suite in parallel"
requirements-completed: [SC-1]
metrics:
  duration: "about 35 min"
  completed: 2026-12-15
---

# Phase 255 Plan 09: The report-only planning-reference check Summary

**Rule 3 exists as `scripts/report-planning-refs.mjs` (`yarn report:planning-refs`): the fourteen `rule 3` rows of the canonical table, matched inside comment spans only, reporting 0 findings on the tree, red first against a stub, proven on every `yarn test:unit`, and observed to detect a planted comment reference; it is not in `lint:check`.**

## What was built

- `scripts/report-planning-refs.mjs`, Node built-ins only, importing `commentSpans`, `inSpans`, `extensionOf` and `FAMILY_BY_EXT` from `scripts/lib/comment-spans.mjs`:
  - `ROWS`: G1-G10 and E1-E4, the regexes copied from CONTEXT D-23. `--print-rows` prints `<row>\t<source>\t<flags>`, and the plan's verify finds the 14 lines equal to the canonical `rule 3` lines.
  - Comment spans only, `toml` read as the hash family locally, and the D-25 opener rule (a hash comment opens only at line start or after whitespace or `;`).
  - `ALLOWLIST`, a named `Map` with one entry: `UTF-16`, "a character-encoding name the task-id pattern cannot tell from an id".
  - Enumeration as the guard does it: `globSync` intersected with `git ls-files` under `apps packages tests infra`, the same `SKIP_PATH_RE`, the two vendored files excluded by name and `apps/supabase/supabase/migrations/` by prefix, all counted in the summary.
  - Output: every finding as `path:line row matched-text`, then `planning-reference report: N findings`, the files scanned, each allowlist entry with its hits, and the two exclusion counts.
  - Exit codes: 0 after a complete scan whatever it finds; 2 on an unknown argument, an unenumerable tree, a stale exclusion or an unreadable file; `--self-test` exits 1 on a fixture mismatch. There is no `--enforce`.
  - The docblock states what the check enforces, what it does not see and why, that it is report-only until the parallel branches have restacked and swept, and how a token is excused. It contains no ids.
- `scripts/fixtures/report-planning-refs/`: `input.{ts,svelte,sql,sh,toml,yaml,mjs}` with `expected.<ext>.findings`. There are 14 comment occurrences, one per rule-3 row: `phase 152`, `spike 031`, `D-157-03`, `D-08`, `§`, `.planning/`, `plan 12-03`, `SEC-04`, `D-A4`, `157.2-08`, `158-ADMIN-BASELINE.md`, `D10-C12`, `D-8` and `T-157.1-03`. The fixtures also carry shapes that are not counted:
  - the census-only `ruling D9`, `finding F9`, `C5(b)`, `OB-1`, `D4`, `decision D9` and `OB-2`
  - `see phase 12` (ts) and `see spike 3` (sh)
  - `UTF-16`
  - the same shapes in a string, a test title, a template literal holding `// D-08`, two pgTAP descriptions, a quoted shell string, markup text and a TOML string
  - `"${x#D-08}"`, an unquoted `echo ${x#D-08}`, and the code half of `if [ $# -ge 3 ]; then # see phase 4`
- `scripts/tests/reportPlanningRefs.test.ts` has 4 cases: the self-test passes (exit 0, `0 failing`), `--print-rows` prints 14 lines, report mode exits 0 with a summary line, and `--enforce` exits 2.
- The root `package.json` has `"report:planning-refs": "node scripts/report-planning-refs.mjs"`, which is not in `lint:check`.

## Red first (D-27)

Against the stub (argument parsing, fixture comparison, a scan returning nothing), commit `ee6e867fe`:

```
$ node scripts/report-planning-refs.mjs --self-test
  FAIL fixtures/report-planning-refs/input.ts     expected G1 4 phase 152 / G4 8 D-08 / G9 12 D-A4, actual (none)
  FAIL fixtures/report-planning-refs/input.svelte expected G8 7 SEC-04 / G5 11 §, actual (none)
  FAIL fixtures/report-planning-refs/input.sql    expected G3 2 D-157-03 / E2 6 D10-C12, actual (none)
  FAIL fixtures/report-planning-refs/input.sh     expected G2 4 spike 031 / E3 16 D-8, actual (none)
  FAIL fixtures/report-planning-refs/input.toml   expected G6 4 .planning/, actual (none)
  FAIL fixtures/report-planning-refs/input.yaml   expected G7 6 plan 12-03 / G10 9 157.2-08, actual (none)
  FAIL fixtures/report-planning-refs/input.mjs    expected E1 4 158-ADMIN-BASELINE.md / E4 8 T-157.1-03, actual (none)
planning-reference self-test: 7 fixtures, 7 failing
EXIT=1
```

`yarn workspace @openvaa/repo-gates test:unit tests/reportPlanningRefs.test.ts`: 2 failed, 2 passed. The self-test case failed (`7 failing`), as did the fourteen-rows case (1 empty line). The report-mode and usage cases passed against the stub, which is expected, since neither depends on the rule.

Green after the rule (commit `b8a853a62`): `planning-reference self-test: 7 fixtures, 0 failing`, exit 0.

**The hash opener rule is load-bearing.** A scratch copy that bypassed it failed the `.sh` fixture with an extra `G4 13 D-08`, the unquoted `echo ${x#D-08}`.

## The real tree

```
$ yarn report:planning-refs
planning-reference report: 0 findings
  files scanned: 2968
  allowlisted 'UTF-16' (a character-encoding name the task-id pattern cannot tell from an id): 2
    apps/frontend/src/lib/contexts/app/tracking/batchBuilder.test.ts:216 task-id
    packages/core/src/id/compareIds.ts:2 task-id
  excluded by name: 2 (apps/frontend/static/fonts/inter.css, apps/docs/src/lib/layouts/prism-vs.css)
  excluded by prefix: 32 (apps/supabase/supabase/migrations/)
EXIT=0
```

The report scans 2968 files and the comment-hygiene guard 2967. The one extra file is TOML (`config.toml`), which the shared map does not cover. The census agrees: `census.mjs --assert-zero` reports `0 comment occurrence(s) of gate or escape rows`. No classifier disagreement and no missed comment, so there is no `style(255-09)` commit and no `ledger/255-09.json`.

## Planted checks

- **Comment.** `// decided in D-08` was appended to `apps/frontend/src/lib/contexts/utils/questionRollup.ts:79`, a comment line. The report printed `apps/frontend/src/lib/contexts/utils/questionRollup.ts:79 decision-id-bare D-08` and `planning-reference report: 1 findings`, and exited 0.
- **String.** `const plantedLabel = 'D-08';` was inserted after line 79. The report printed `planning-reference report: 0 findings` and exited 0.
- Both were restored with `git checkout --` (`git diff --quiet` on the file). The report then showed 0 findings again.

## Gates

| Gate | Result |
| ---- | ------ |
| plan Task 1 verify | exit 1 against the stub (red) |
| plan Task 2 verify, run as `yarn report:planning-refs` (no `-s`) | exit 0 |
| `yarn workspace @openvaa/repo-gates test:unit` | 17 files, 379 passed, 1 skipped |
| `yarn workspace @openvaa/repo-gates typecheck` | green |
| `yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn test:unit` | exit 0: turbo 27/27 tasks, tests suite 599, infra 1050 |
| guard and classifier unchanged since `ee6e867fe^` | `git diff --quiet` green |
| `report:planning-refs` absent from `lint:check` | confirmed |

There was no E2E run because nothing served changed (D-15).

## Deviations from Plan

**1. [Rule 1 - Bug] The whole-tree unit case timed out under `yarn test:unit`.**
- **Found during:** the final `yarn test:unit` gate.
- **Issue:** `reports on the tree and exits 0` failed with `Test timed out in 5000ms`. The scan takes about 0.9 s alone, but turbo runs every workspace's suite and builds in parallel on 4 CPUs.
- **Fix:** the case now has `{ timeout: 60_000 }` and a one-line comment explaining it. The rerun was green.
- **Files modified:** `scripts/tests/reportPlanningRefs.test.ts`
- **Commit:** `71ac716ce`

**2. [Verify adjustment] `yarn -s` not used.** The Task 2 verify ran plain `yarn report:planning-refs`, as instructed. No other command of this plan used `-s`. The only other `yarn -s` under the phase is in 255-06's verify, which 255-06 already recorded.

**3. [Rule 2 - Fail closed] Report mode exits 2 on a stale exclusion or an unenumerable tree,** as well as on an unreadable file. This matches the guard's fail-closed checks: in each case the scan would be incomplete. None of them occurs on the tree.

## Commits

- `ee6e867fe` test(255-09): add the planning-reference check's fixtures and unit test
- `b8a853a62` feat(255-09): add the report-only planning-reference check
- `028c6fa65` docs(255-09): record the chain-d-n1 resolution
- `71ac716ce` fix(255-09): give the whole-tree report case room under the parallel unit run

## TDD Gate Compliance

The RED commit `test(255-09)` `ee6e867fe` precedes the GREEN commit `feat(255-09)` `b8a853a62`. RED was observed as exit status exactly 1.

## Known Stubs

None. The Task 1 stub was replaced by the rule in `b8a853a62`.

## Threat Flags

None. The report reads tracked files and writes nothing except `--emit-fixtures`, which writes only its own expected files.

## Self-Check: PASSED

- FOUND: scripts/report-planning-refs.mjs, scripts/tests/reportPlanningRefs.test.ts, scripts/fixtures/report-planning-refs/ (14 files)
- FOUND: ee6e867fe, b8a853a62, 028c6fa65, 71ac716ce
