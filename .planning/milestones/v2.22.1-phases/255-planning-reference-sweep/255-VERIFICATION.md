---
phase: 255-planning-reference-sweep
verified: 2026-12-15T08:50:00Z
status: passed
score: 8/8 must-haves verified
overrides_applied: 0
advisories:
  - item: "Found-after-close todo omits two concrete comment residuals that its own listed shapes find"
    severity: warning
    files:
      - "packages/dev-seed/tests/template/permittedKeys.test.ts:246 — `organization` joined `email` here in 162-07b ... it used to be a `RELATIONSHIP_REFS` entry (plan id + history narrative)"
      - "apps/frontend/src/lib/layouts/main/MainContent.svelte:90 — HTML comment ending `— NAVA11Y-02 app-wide.` (requirement id)"
    action: "Append both to .planning/todos/pending/2026-12-15-planning-references-found-after-close.md (or sweep them with the todo's method). Not a gap: D-35 explicitly admits unflagged references in unread blocks and routes them to that todo."
---

# Phase 255: Planning-Reference Comment Sweep and Close Verification Report

**Phase Goal:** No comment under `apps/`, `packages/`, `tests/` or `infra/` cites a planning path, plan number, decision id or milestone tag beyond the bare `see phase N` / `see spike N` form
**Verified:** 2026-12-15T08:50:00Z (HEAD `7ae0423f9`)
**Status:** passed (with one advisory)
**Re-verification:** No (initial verification)

SC1 is judged by the operator's rulings D-19, D-20 and D-35. It is met when rule 3 and the census are at zero, the raw residue is classified, and the sweep satisfies the completeness standard (every canonical row at zero plus every flagged block read). It is not judged by literal exhaustiveness. Measured against the literal goal, two unflagged comment residuals remain (see Advisory). D-35 anticipates this kind of residual and routes it to the found-after-close todo.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence (run by the verifier) |
|---|-------|--------|--------------------------------|
| 1 | SC1: rule 3 (the chain-d-n1 scan) and the census report zero planning references in comments; raw residue classified (D-12/D-19/D-35) | VERIFIED | `census.mjs --assert-zero -- apps packages tests infra` → `0 comment occurrence(s) of gate or escape rows`, exit 0. `yarn report:planning-refs` → `0 findings`, 2968 files, `UTF-16` ×2 allowlisted, 32 migrations + 2 vendored excluded. Raw `hygiene-grep-report.sh --assert-clean` → exit 1, `Gate rows failing: 8` (expected; residue classified row by row in 255-10-SUMMARY) |
| 2 | SC2a: only comments changed | VERIFIED | `comments-only.mjs --base 634b0053d^ --nonempty -- apps packages tests infra` → `122 file(s): 122 equal, 0 different, 0 refused` (96 ts, 13 sql, 8 svelte, 2 mjs, 2 sh, 1 toml). `git diff --name-only 04b6fd763 HEAD` under the four roots = exactly 122 files. Outside them: only `package.json` (+1 script line), `scripts/report-planning-refs.mjs`, its fixtures and test. No non-comment SQL line changed in `tests/database` |
| 3 | SC2b: build, typecheck and unit gates green | VERIFIED | `yarn test:unit`: 27/27 turbo tasks; frontend 12259 passed/33 skipped, supabase 1802, dev-seed 1376, repo-gates 379/1 skipped, tests 599, infra 1050 (equal to SUMMARY). `yarn typecheck` exit 0, `yarn lint:check` exit 0 (includes `assert:comment-hygiene`) |
| 4 | SC2c: the full E2E run is green against phase 254's | VERIFIED | `e2e-evidence.mjs tests/e2e-runs/255-final` → total 1034, passed 1034, failed/flaky/skipped/didNotRun 0. `wrapper-exit` 0, no VOID marker, `worktree-status.txt` 0 bytes, head `e7033ba1a`; `git diff --quiet e7033ba1a HEAD -- . ':!.planning'` holds. Independent title extraction from both `results.json` (verifier's own script, not `run-titles.mjs`): 1034 vs 1034 lines, 139 vs 139 projects, `diff` identical; `summary.json` byProject: 0 differing projects |
| 5 | Ledgers replay byte-identically for the parallel branches' restack | VERIFIED | `ledger.mjs verify --ledger ledger/*.json --base 634b0053d^ --head HEAD` → 562 entries, 122 files, applied 562, drifted 0, ambiguous 0, 122 identical, `verify: OK` |
| 6 | Rule 3 exists as a report-only, unchained check that detects violations (D-11/D-20) | VERIFIED | `report:planning-refs` in package.json and absent from `lint:check`. `--self-test`: 7 fixtures, 0 failing; `scripts/tests/reportPlanningRefs.test.ts` 4/4. Verifier planted `// per 162-07 decision D-08 (see .planning/foo.md)` in `packages/core/src/index.ts`: report went to 3 findings (decision-id-bare, planning-path, phase-plan-id), file restored (clean status) |
| 7 | Exempt trees and migrations untouched since `04b6fd763` | VERIFIED | `git diff --quiet 04b6fd763 HEAD -- .claude .agents CLAUDE.md apps/supabase/supabase/migrations` → exit 0 |
| 8 | Records: SC1 claims no more than D-35; todos closed/filed; akita fast-forwarded | VERIFIED | 255-10-SUMMARY "SC1's record" states the completeness standard and its non-exhaustiveness. `completed/` holds `2026-09-02-chain-d-n1-planning-reference-scan.md` and `comment-hygiene-whole-tree-pass.md`. The three follow-ups are in `pending/`. `origin/akita-ship-wip` = `250cfc550`, equal to HEAD outside `.planning` |

**Score:** 8/8 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tools/census.mjs` | comment-scoped census of the canonical table | VERIFIED | self-test exit 0; `--assert-zero` exit 0 |
| `tools/comments-only.mjs` | comments-only proof | VERIFIED | self-test exit 0; whole range 122 equal |
| `tools/ledger.mjs` + `ledger/255-03..08.json` | replayable rewrite ledger | VERIFIED | self-test exit 0; verify OK |
| `scripts/report-planning-refs.mjs` | rule 3, report-only | VERIFIED | wired as `yarn report:planning-refs`; self-test and unit test green; planted violation detected |
| `artefacts/254-final-titles.txt`, `255-final-titles.txt` | title multisets | VERIFIED | identical; also reproduced independently from `results.json` |
| `tests/e2e-runs/255-final` | the phase's full run | VERIFIED | 1034/1034, 139 projects |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `tests/e2e-runs/255-final` | `tests/e2e-runs/254-final` | title multiset + `summary.json` byProject | WIRED (identical, 0 differing projects) |
| `package.json` `report:planning-refs` | `scripts/report-planning-refs.mjs` | yarn script | WIRED (not chained into `lint:check`, per D-20) |
| ledgers | swept files at HEAD | `ledger.mjs verify` | WIRED (122 identical) |

### Data-Flow Trace (Level 4)

Not applicable. The phase changed comments only and renders no dynamic data.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Rule 3 catches a real violation | plant comment, `node scripts/report-planning-refs.mjs`, restore | 3 findings, then restored | PASS |
| Tool self-tests | `census/comments-only/ledger.mjs --self-test` | all exit 0 | PASS |
| Rule 3 unit test | `npx vitest run scripts/tests/reportPlanningRefs.test.ts` | 4 passed | PASS |

### Rewrite quality spot-check (batches 03, 04, 05, 06, 08)

The diffs of `634b0053d` (parseJsonbColumn.ts, adminWriter), `e238ee482` (hooks.client.ts, routes loaders), `77e4280a4` (lint-schema.mjs, config.toml), `9d7d0f126` (pgTAP SQL) and `43b285d39` (tests harness) were read. In each, the id is replaced by what it stood for (`decision **A2**` → `partial preserve`, `§ 3.2` → `the permission matrix`). History is restated in the present tense or as a conditional (`This function used to answer…` → `Answering an absent column and a malformed column with the same value would make…`). Planning-only clauses are dropped, and stale names are corrected (`Inbucket` → `Mailpit`). The rewritten comments read correctly cold. The comments-only proof shows that no string, test title or pgTAP description was touched, and the independent title diff confirms it for E2E titles.

### Residual-shape grep (honesty of the found-after-close todo)

| Pattern (PCRE, comments read by eye) | Comment hits remaining | In todo? |
|---|---|---|
| `\b\d{3}-\d{2}[a-z:]` | `packages/dev-seed/tests/template/permittedKeys.test.ts:246` (`in 162-07b`, plus `it used to be a RELATIONSHIP_REFS entry` narrative). Other hits are strings (pgTAP descriptions, `console.log('[145-03] …')` in a probe, a lint-schema message), out of scope under D-02 | Shape listed, occurrence **not** listed |
| `NAVA11Y` | `apps/frontend/src/lib/layouts/main/MainContent.svelte:90` (`— NAVA11Y-02 app-wide.`) | Shape listed, occurrence **not** listed |
| `\bper —` | none | — |
| `MOVED here`, `pre-fix (aliased)` | `collectionNames.ts:17`, `cold-entry-dataroot.spec.ts:6` | Listed |
| `pre-fix` in `identity-callback/verifyConfig.test.ts:4,87` | describes a permanent negative control (the defective options object); explanatory rather than narrative | Info only |

The two unlisted residuals are outside every block the batches read. `permittedKeys.test.ts` was in batch 07, but line 246 is a separate block that no canonical row flagged. `MainContent.svelte` was in no batch. This is consistent with D-35. Even so, the todo is the declared carrier for such finds and does not name them, so it understates what is known to be left.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| SC-1 | 255-01..10 | zero planning references beyond the bare form (by rule 3 / census, D-19/D-35) | SATISFIED | Truths 1, 6, 8 |
| SC-2 | 255-03..10 | only comments change; gates green; full run green against 254's | SATISFIED | Truths 2, 3, 4 |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `packages/dev-seed/tests/template/permittedKeys.test.ts` | 246 | phase-plan id `162-07b` + "used to be" narrative in a comment | Warning | Literal goal residual; not recorded in the found-after-close todo |
| `apps/frontend/src/lib/layouts/main/MainContent.svelte` | 90 | requirement id `NAVA11Y-02` in an HTML comment | Warning | Same |

No `TBD`/`FIXME`/`XXX` was added in the phase's diff under `apps packages tests infra scripts`.

### Known and recorded (not gaps)

- The raw `hygiene-grep-report.sh --assert-clean` exits 1 on strings and Markdown (D-19). Re-run here: exit 1, 8 gate rows failing, as recorded.
- Rule 3 is report-only (D-20). Its enforcement is filed as `2026-12-15-enforce-planning-reference-check-after-restacks.md`.
- The four CI-only proofs carried over from v2.22 are still owed.
- The pre-commit hook is not installed in this checkout.

### Human Verification Required

None.

### Gaps Summary

No gaps. Both roadmap success criteria hold as the rulings define them, and the evidence was reproduced here and not taken from the SUMMARYs. The census and rule 3 are at zero, and rule 3 demonstrably detects a planted violation. The whole range is comments-only (122/122) and every ledger replays byte-identically. The unit, typecheck and lint gates are green. `255-final` is 1034/1034 with a title multiset identical to `254-final`'s. The exempt trees and migrations are unchanged.

One advisory: `permittedKeys.test.ts:246` (`162-07b` plus narrative) and `MainContent.svelte:90` (`NAVA11Y-02`) are comment residuals that the found-after-close todo's own shape list finds but its list of concrete finds omits. They should be appended to that todo, or swept by its method.

---

_Verified: 2026-12-15T08:50:00Z_
_Verifier: Claude (gsd-verifier)_
