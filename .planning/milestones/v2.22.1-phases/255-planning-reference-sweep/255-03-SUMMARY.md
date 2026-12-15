---
phase: 255-planning-reference-sweep
plan: 03
subsystem: frontend comments (lib/_guards, lib/api)
tags: [comment-hygiene, sweep, ledger, comments-only]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
provides:
  - "zero canonical-row comment references under apps/frontend/src/lib/_guards and apps/frontend/src/lib/api"
  - "ledger/255-03.json: 144 entries in 15 files, verified against 129b5d94f..HEAD"
  - "a path-scoped census allowlist entry for the singleton guard's D1..D5 fixture names"
affects: [255-04, 255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "every rewrite keeps the block's line count (146 lines in, 146 out), so no line citation moved"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-03.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-03-reading.txt
  modified:
    - 15 source files under apps/frontend/src/lib/_guards and apps/frontend/src/lib/api (comments only)
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/tools/census.mjs (allowlist entry)
    - .planning/todos/pending/comment-hygiene-whole-tree-pass.md (progress note)
key-decisions:
  - "D1..D5 in eslint-adapter-singleton-guard.test.ts are fixture names, allowlisted by path (D-24), in their own commit"
  - "simulate's raw equals normalised in every row, so raw minus normalised does not measure the sweep's share; the pre-sweep raw count (merge-file against 129b5d94f) does, and it shows one added conflict, on the multi-tenant branch"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 45 min"
  completed: 2026-12-15
---

# Phase 255 Plan 03: frontend lib/_guards and lib/api sweep Summary

**The 76 gate-row occurrences and 125 escape-row hits (66 lines) in 14 files are rewritten as the constraints they stood for. The boundary guard's narrative is rewritten too. Every changed file compares equal under `comments-only.mjs`, the census is at zero for both subtrees, and the ledger verifies. No served file compiled differently, so no E2E run was needed.**

- **Base:** `129b5d94f` (`BASE`, the commit before the first `style(255-03)` commit)
- **Head of the sweep:** `3558d4b4b`

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | Rewrite the batch's comments | `634b0053d` | `comments-only.mjs --base 129b5d94f --nonempty --expect-files 15 -- apps/frontend`: 15 equal. `census.mjs --assert-zero` over both subtrees: 0. `--citations --check`: 3 citations checked, 0 broken |
| 1a | Allowlist the fixture names (D-24) | `3558d4b4b` | `census.mjs --self-test` passes. The entry is scoped to `eslint-adapter-singleton-guard.test.ts` |
| 2 | Gates, ledger and overlap | the docs commit | See below |

## The work queue and the result

`census.mjs --list -- apps/frontend/src/lib/_guards apps/frontend/src/lib/api` at the base returned 203 genuine comment hits: 76 from the gate rows and 127 from the escape rows, the escape hits on 66 distinct lines. That gives the 14 files RESEARCH lists. No file was added and none dropped out.

| File (under `apps/frontend/src/lib/`) | Gate before | Escape hits before | After |
|---|---|---|---|
| `_guards/eslint-adapter-singleton-guard.test.ts` | 20 | 16 | 0 (2 allowlisted: `D1`, `D4` fixture names) |
| `_guards/eslint-parse-posture-guard.test.ts` | 17 | 18 | 0 |
| `_guards/eslint-adapter-boundary-guard.test.ts` | 0 | 0 | 0 (read in full; narrative rewritten) |
| `api/adapters/supabase/supabaseAdapter.concurrency.test.ts` | 13 | 20 | 0 |
| `api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` | 7 | 3 | 0 |
| `api/adapters/supabase/utils/parseJsonbColumn.ts` | 2 | 21 | 0 |
| `api/adapters/supabase/utils/parseJsonbColumn.test.ts` | 0 | 13 | 0 |
| `api/adapters/supabase/utils/parseOutcome.test.ts` | 3 | 17 | 0 |
| `api/adapters/supabase/utils/parseOutcome.type.ts` | 1 | 0 | 0 |
| `api/adapters/supabase/utils/convertFilterValue.test.ts` | 1 | 0 | 0 |
| `api/adminWriter.ts` | 4 | 0 | 0 |
| `api/dataProvider.test.ts` | 2 | 2 | 0 |
| `api/utils/auth/fetchJwksLeakSafe.ts` | 1 | 1 | 0 |
| `api/utils/isValidResult.ts` | 2 | 8 | 0 |
| `api/utils/isValidResult.test.ts` | 3 | 8 | 0 |
| **Total** | **76** | **127 (66 lines)** | **0** |

15 files changed: 146 lines in, 146 lines out. `api/README.md` was read and left unchanged, because it is Markdown (D-02).

## Rewrite patterns

1. **An id that stood for a constraint becomes the constraint.**
   - Before: `the ADAPTER-SINGLETON ESLint guard (criterion **C6**, decisions **D1(a)** and **D2(a)**, requirement **D11**)`
   - After: `the ADAPTER-SINGLETON ESLint guard: no adapter instance shared across requests, and no two-step `init` construction protocol on an adapter class`
2. **A measurement keeps its numbers and loses where it was taken.**
   - Before (parse-posture guard): `WHAT WAS MEASURED WHEN THIS FILE WENT LIVE, recorded in `157.1-NEGATIVE-CONTROL-LEDGER.md` rows 6 and 7 ... were **silent 0/36** ... before the block existed and fire **36/36** after it`
   - After: `WHAT WAS MEASURED. The twelve violation fixtures below are **silent 0/36** across the three guarded directories without the block and fire **36/36** with it`
   - Likewise `D-08: ... (spike 030 measured 768 of 36,056 rows swapped for duplicates)` became `(measured: 768 of 36,056 rows swapped for duplicates)`. The `see spike N` pointer was dropped because the number states the evidence.
3. **History becomes a present-tense statement or a conditional.**
   - Before (`adminWriter.ts`, a served TSDoc): ``157.2-06` gave each job its own writer and `157.2-07` deleted the singleton, so the window no longer exists`
   - After: `A shared admin writer would be the worst-consequence instance ... so each job gets its own writer`
   - The same treatment applied to `dataProvider.test.ts` (`Until this spec the third arm was an unguarded else` became `Were the third arm an unguarded else ...`), `isValidResult.ts`'s `isEmpty` note, `convertFilterValue.test.ts`, and the parse-outcome headers.
4. **Planning-path pointer (D-03 e).**
   - `fetchJwksLeakSafe.ts`: `See .planning/debug/resolved/idura-bank-auth-empty-client.md, finding 2.` was removed. The observed log line, which is the evidence itself, stays in the sentence before it.
5. **Repository-documentation pointer (D-03 i).**
   - `parseOutcome.type.ts`: `CLAUDE.md § "Instance Checks"` became `the Instance Checks note of CLAUDE.md`.

## Citations handled (D-04, D-26)

- `parseOutcome.test.ts` is cited by line from `isValidResult.test.ts` (`:38`, `:158`).
- `parseJsonbColumn.test.ts:1-17` is cited from `parseOutcome.test.ts:16`.
- Every rewrite in these files keeps its line count, so lines 38 and 158 of `parseOutcome.test.ts` still hold the cited content.
- The citation `parseJsonbColumn.test.ts:1-17` sat in a block that only told history ("copied verbatim from"). The block was rewritten, and the citation went with it. The rewritten line still names `parseJsonbColumn.test.ts`.
- The singleton guard's `universalAdapter.ts:22` / `supabaseAdapter.ts:27` citations sat in a comment describing code that was removed. Those citations went with that comment. The same two locations remain in the fixture `name:` strings, which are untouched.
- `census.mjs --citations --check 129b5d94f`: 3 citations into changed files checked, 0 broken.

## Found by reading (D-35)

These planning references and narrative were not flagged by any row. All of them sit in files already in the batch, so `artefacts/255-03-reading.txt` is empty and N stays 15.

- **Singleton guard:**
  - `ledger row 4` appeared in the three clause `describe` comments and in invariant 4 (`ledger row 4's blind half`).
  - Six instances of `research scored` / `research measured` / `research's original` / `keyed by the research ids` referred to the planning research document.
  - `this phase moves the tree TO` appeared twice.
  - `the cases that would have caught this phase's own worst mistake`.
  - The transcription check's `THIS BLOCK USED TO BE VACUOUS` paragraph was narrative and is restated as the present constraint.
  - `The operator asked whether ... once **B3** removes it`.
- **Parse-posture guard:**
  - `fact 5's exact line`.
  - `plans 04 through 06` and `plans 04-06`. G7 matched only one of the two.
  - `Wave 0 found ...`.
  - `ACTIVATED (..., wave 6)`.
  - `research's own scored table`.
  - `An earlier draft that also banned`.
- **Concurrency test:**
  - `Fact 7 describes the window`.
  - `the plan's own acceptance criterion is a grep for them`.
  - `which is the observation 157.2-02 reads` and similar forward references to plans.
- **`supabaseDataProvider.test.ts`:**
  - `162-07b removed candidates.organization_id`. G10 misses the `b` suffix.
  - `fact 3`.
  - `Ledger row 2, cell 2-NEW-E2E`.
  - Narrative at four tests: "used to map that to `{}`", "This assertion read `toEqual({})`", "the deleted `.in('category_id', ...)` narrowing used to make unreachable", and "The previous ... narrowing".
  - `the plan's prohibitions forbid`.
  - `is now applied by the RPC`.
- **Boundary, parse-posture and singleton guards, together:**
  - The warm-up comment's `from a measured gate failure recorded in ...` / `Measured there` / `the fix is to ...`. It is restated as `Measured: ... so the warm-up removes the cost from the budget`.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14 tasks, 13 cached) |
| `yarn workspace @openvaa/frontend check` | exit 0: 3935 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend lint` | exit 0. One warning, which is out of scope: it is in `IdentityProviderGate.svelte.test.ts:612`, a file this plan does not touch |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend test:unit` | exit 0: 459 files passed and 1 skipped; 12259 tests passed and 33 skipped |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations |
| `census.mjs --assert-zero -- apps/frontend/src/lib/_guards apps/frontend/src/lib/api` | 0 |
| `comments-only.mjs --base 634b0053d^ --nonempty --expect-files 15 -- apps/frontend` | 15 equal |
| `ledger.mjs verify --ledger ledger/255-03.json --base 634b0053d^ --head HEAD` | `verify: OK`: 144 applied, 15 identical |

## E2E position

The five served files are `adminWriter.ts`, `parseJsonbColumn.ts`, `isValidResult.ts`, `fetchJwksLeakSafe.ts` and `parseOutcome.type.ts`. Each compared equal (TypeScript printer, comment-free), and no `.svelte` file changed. Under D-06 and D-15, no targeted run was needed and none was made.

Against `254-final` the expectations are:
- per-project deltas 0;
- 1034 tests in 139 projects;
- the title multiset unchanged, because no string or title was edited.

## Overlap (simulate)

`git fetch` of the three branches, then `ledger.mjs simulate --ledger ledger/255-03.json --branch ...` at `3558d4b4b`. The table also gives "pre-sweep raw": the same `git merge-file` count with `129b5d94f`, the sweep's base, as the HEAD side.

| Branch | Path | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| `origin/feat/voter-production-readiness` | `supabaseDataProvider.test.ts` | 3 | 3 | 3 |
| `origin/feat/admin-content-editing` | `adminWriter.ts` | 0 | 0 | 0 |
| `origin/feat/multi-tenant-foundations` | `supabaseDataProvider.test.ts` | 6 | 6 | 6 |
| `origin/feat/multi-tenant-foundations` | `supabaseAdapter.concurrency.test.ts` | 1 | 1 | 0 |

The paths and totals per branch are:
- V: 1 of the 15 ledger paths, raw 3, normalised 3.
- A: 1 path, raw 0, normalised 0.
- M: 2 paths, raw 7, normalised 7.

The sweep adds one genuine conflict hunk. On the multi-tenant branch, `supabaseAdapter.concurrency.test.ts`'s `taggedClient` docblock was itself rewritten: the branch dropped the same `(162.1-07 moved that read ...)` parenthetical and added an `rpc` clause. The ledger entry for that line therefore drifts on the branch, and the conflict stays marked for a person to resolve, as designed. Its resolution is the branch's text, which carries no planning reference. Every other conflict in these files predates the sweep.

Raw equals normalised in every row, so "raw minus normalised" is 0 everywhere and does not show this added hunk. The pre-sweep raw count does. Plans 04-08 should record it beside raw and normalised.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references and narrative rewritten**
- **Found during:** Task 1
- **Issue:** The canonical rows do not flag `ledger row N`, `fact N`, `research ...`, `wave N`, `plans 04 through 06` or `162-07b`, or narrative such as "used to" and "this block USED TO BE VACUOUS".
- **Fix:** Each one was rewritten within the blocks read. See "Found by reading" above.
- **Files:** already in the batch, so N is unchanged (15)
- **Commit:** `634b0053d`

**2. [D-24] Path-scoped allowlist entry**
- **Issue:** `D1`/`D4` (E6) on the singleton guard's line 284 are fixture-shape names, as the plan's research note says.
- **Fix:** Added `{ token: /^D[1-5]$/, path: ['apps/frontend/src/lib/_guards/eslint-adapter-singleton-guard.test.ts'] }` in its own commit. The census self-test still passes.
- **Commit:** `3558d4b4b`

### Notes

- simulate's raw-minus-normalised reading, from 255-02-SUMMARY, does not isolate the sweep's share; see the overlap section. The tool was not changed. The pre-sweep count is recorded here instead.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-03.json (144 entries), artefacts/255-03-reading.txt (empty, by design)
- FOUND: commits `634b0053d`, `3558d4b4b`
