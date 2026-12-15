---
phase: 255-planning-reference-sweep
plan: 06
subsystem: pgTAP suite comments (apps/supabase/supabase/tests/database)
tags: [comment-hygiene, sweep, ledger, comments-only, pgtap]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
  - phase: 255
    plan: 05
    provides: "the rewrite patterns and the pre-sweep simulate column"
provides:
  - "zero canonical-row comment references in the whole of apps/supabase"
  - "ledger/255-06.json: 85 entries in 13 files, verified against 7a9ee3589..HEAD"
  - "artefacts/255-06-pgtap-base.txt: the base pgTAP totals, equal after the sweep"
affects: [255-07, 255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "a pgTAP comment that recorded which plan changed a case now states the property the case pins and why it is a pair"
    - "a header that justified the file's ordinal from a planning registry is deleted, not rewritten"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-06.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-06-pgtap-base.txt
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-06-reading.txt
  modified:
    - 13 pgTAP files under apps/supabase/supabase/tests/database (comments only)
key-decisions:
  - "Cross-file pointers replace phase-plan provenance: where a comment said a property was established by a plan (162-12 on the candidate), it now names the pgTAP file that asserts it (23-nominations-write.test.sql), checked by grep"
  - "15-visibility-flags section 6 was stale (it called factions/alliances a grant gap that 303-column-grants.sql now closes); the section now describes the bound as it stands"
  - "The pgTAP descriptions that carry D-NN and 162-NN ids (31-storage-cleanup's D-20(a)/(b)/(c) and others) stay byte-identical (D-02); the section comments above them use (a)/(b)/(c) so they still line up"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 45 min"
  completed: 2026-12-15
---

# Phase 255 Plan 06: pgTAP comments Summary

**The 87 gate-row occurrences and 8 escape-row hits (7 lines) in 13 pgTAP files are rewritten as the properties they stood for, with the history in the blocks read restated in the present tense. All 13 changed files compare equal under `comments-only.mjs`, and the census for the whole of `apps/supabase` is zero. `supabase test db` gives the same totals before and after: 87 files, 3934 tests, PASS. No migration or schema file was touched, and the ledger verifies.**

- **Base:** `7a9ee3589` (`BASE`, the commit before the `style(255-06)` commit)
- **Head of the sweep:** `9d7d0f126`

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | Base pgTAP run, rewrite the comments | `9d7d0f126` | `comments-only.mjs --base 7a9ee3589 --nonempty --expect-files 13 -- apps/supabase`: 13 equal. `census.mjs --assert-zero -- apps/supabase`: 0. Migrations and schema: `git diff --quiet` clean. `--citations --check`: 0 citations into changed files, 0 broken |
| 2 | pgTAP after, gates, ledger | the docs commit | See below |

## pgTAP before and after (D-31)

| Measure | Base `7a9ee3589` | After `9d7d0f126` |
|---|---|---|
| Normalised totals (`artefacts/255-06-pgtap-base.txt`) | `Files=87, Tests=3934` / `Result: PASS` | identical (`diff` empty) |
| Files reported `ok` | 87 | 87 |
| Per-file result list | 87 `ok` lines | identical (`diff` empty) |
| Sum of `plan (N)` in the sources | 3925 | 3925 |
| Failures | 0 | 0 |

The `plan (N)` sum (3925) is lower than `Tests=3934` because a few files declare their count in a form other than a line-start `plan (N)`. The difference is the same on both sides, since no SQL token changed.

## The work queue and the result

`census.mjs --list -- apps/supabase/supabase/tests/database` at the base returned 95 genuine comment hits: 87 from the gate rows and 8 from the escape rows, on 7 escape lines. They fall in exactly RESEARCH's 13 files. No file was added and none dropped out. The rest of `apps/supabase` was already at 0 after plan 05. After the sweep: 0.

| File | Gate before | Escape hits before | After |
|---|---|---|---|
| `16-anon-visibility` | 18 | 0 | 0 |
| `15-visibility-flags` | 17 | 1 (E1 `162-CHECKPOINT-DECISIONS.md`) | 0 |
| `30-closed-project` | 9 | 0 | 0 |
| `31-storage-cleanup` | 9 | 0 | 0 |
| `27-parent-nomination-queue` | 7 | 0 | 0 |
| `04-admin-crud` | 6 | 1 (E1 `162-CHECKPOINT-DECISIONS.md`) | 0 |
| `26-uniqueness-keys` | 6 | 1 (E1 `03-SUMMARY.md`) | 0 |
| `01-tenant-isolation` | 4 | 2 (E5 `criterion 2` ×2) | 0 |
| `08-triggers` | 4 | 0 | 0 |
| `06-storage-rls` | 2 | 0 | 0 |
| `23-nominations-write` | 2 | 1 (E1 `162-CONTEXT.md`) | 0 |
| `32-level1-confirmation-flow` | 2 | 2 (E5 `criterion 7`, E1 `162-SPEC.md`) | 0 |
| `11-question-rpcs` | 1 | 0 | 0 |
| **Total** | **87** | **8 (7 lines)** | **0** |

13 files changed: 94 lines in, 87 out. No `path:line` citation points into a pgTAP file, so the line counts were free (D-04). Three blocks were deleted outright, each holding only planning content:
- the ordinal justifications in `23-nominations-write` and `32-level1-confirmation-flow`;
- the `162-07's ORIGINAL assertion` paragraph in `15-visibility-flags`.

Left as written (D-02, strings): every pgTAP description. That includes the 45 `'D-20(a): ...'`/`'D-12: ...'` descriptions in `31-storage-cleanup`, and the ids in descriptions in `15-visibility-flags` (`D-21`, `162-13`, `162-07`), `16-anon-visibility` (`162-16`), `23-nominations-write` (`162-04`, `section 11.5 fact 35`) and `30-closed-project` (`D-16`). The census still classifies these as non-comment.

## Rewrite patterns

1. **Provenance becomes a pointer to the file that asserts it.**
   - Before (`26-uniqueness-keys`): `162-12 ESTABLISHED THE NOMINATION KEY ON THE CANDIDATE; this file is the POPULATION. That plan's SUMMARY records the split in those words, ...`
   - After: `23-nominations-write.test.sql ESTABLISHES THE NOMINATION KEY ON THE CANDIDATE; this file is the POPULATION. ...`
   - The same was done in `27-parent-nomination-queue` for the confirmation guard. Both pointers were checked by grep.
2. **A "transformed, not deleted" history becomes the guarantee.**
   - Before (`16-anon-visibility`): `⚠ TRANSFORMED BY 162-12, NOT DELETED, ... This assertion used to read: ... D-11c makes the column NOT NULL ... One claim became another and the file's assertion count did not drop.`
   - After: `⚠ THE NULL CASE IS GONE BY CONSTRUCTION, NOT HANDLED BY A WRAPPER. The column is NOT NULL, so ... The assertion below states that guarantee structurally, ...`
3. **A twice-re-pointed assertion keeps its measured reason and loses its story.**
   - Before (`16-anon-visibility` section 10): `THE ONE ASSERTION IN THIS FILE THAT HAS BEEN RE-POINTED ... by 162-10 and again by D-36 ... V-6(A) ...`
   - After: the policies are judged by the helpers they call directly, because a composing function cost 271.9 ms anon against 39.4. The "what it does not do" paragraph now points to `25-matrix-conformance.test.sql`, which holds the eight-assembly identity guard (checked).
4. **A ruling becomes the rule.**
   - Before (`04-admin-crud`): `162-CHECKPOINT-DECISIONS.md section 1's NOTE under S-3 rules "account read = any role on account OR ITS PROJECTS" ... the operator sanctioned the rewrite on 2026-09-17.`
   - After: `Account read is granted by any role on the account OR ON ONE OF ITS PROJECTS, ...`
5. **Decision-id section headers become plain headers that line up with the kept descriptions.**
   - `-- D-20(a): shapes ...` became `-- (a) Shapes ...`.
   - `-- D-11: replacing ...` became `-- Replacing ...`.
   - `-- D-20 AT THE EDGES` became `-- THE UNTRUSTED PATH AT THE EDGES`.
6. **Spec section numbers become what the section holds.**
   - `section 3.3` became `the permission matrix`.
   - `section 11.5` became `the child nominee's parent insert` or `the free-text and the independent branches`.
   - `162-SPEC.md section 6` was removed, because the sentence already states the definition.

## Found by reading (D-35)

Every item sits in a file already in the batch, so `artefacts/255-06-reading.txt` is empty and N stays 13.

- **Planning references no row flags:**
  - `06-storage-rls:85`: `Added by 162-14:`. G10's lookahead excludes a following colon, so this one escaped the census.
  - `08-triggers` 6b: `162-07b` (twice), and `section 11.8`.
  - `15-visibility-flags:167`: `162-07b`.
  - `15-visibility-flags`: `P-3(a)`, `V-6(A)`, and `section 3.3`.
  - `16-anon-visibility`: `the operator was asked to accept at task 2 Q4`, and `a later plan inlines`.
  - `23-nominations-write`: `D-11c`, `D-12a`, `D-12b`, `D-12d`, `task 2 Q2 = A`, `Measured at Task 1` (twice), `section 11.5` (four places), `section 3.3`, `fact 34`, `Fact 19`, and `wave 4`.
  - `26-uniqueness-keys`: `Control K2`, `Section 11.7`, and `the phase's uniqueness keys`.
  - `27-parent-nomination-queue`: `SECTION 11.5`, `(M8)`, and `which is the split that plan recorded`.
  - `30-closed-project`: `162-17's G8A/G8B guard replay`.
- **Historical narrative in the blocks read:**
  - `01-tenant-isolation`: `the description string is kept, the reason it holds has changed`, `The fixture's polarity is unchanged`, and `no longer fall back on the retired per-row published column`.
  - `04-admin-crud`: `The original reason ... never held` and `It is INVERTED rather than flipped, and is strictly stronger than what it asserted before`.
  - `06-storage-rls`: `used to hold`, `used to be "always accessible"`, `hardcoded candidates ... were reachable`.
  - `08-triggers`: the duplicate-fixture story (`This block used to INSERT ... 162-08 later added ...`), and `has always required`.
  - `16-anon-visibility`: the a7/a9 row stories, `reproduced deliberately before this design was chosen`.
  - `31-storage-cleanup`: `THE ESTATE'S FIRST ASSERTIONS`, `From 11f877913 (2026-08-17) until 162.1 ...`.
  - `32-level1-confirmation-flow`: `says nobody wrote it down before; until this file no assertion ...`.
- **Stale claims:**
  - `15-visibility-flags` section 6 called factions and alliances "the two entity tables 303-column-grants.sql does not cover". The file now has a `factions`/`alliances` REVOKE/GRANT pair, so the section now describes the bound.
  - Section 3 spoke of "all ten publication columns", which are gone. It now describes the open/closed and confirmed/unconfirmed split.

The `factions` claim kept in `08-triggers` ("NO seed template and NO E2E fixture emits a faction row") was rechecked. Every template that names factions sets `count: 0`.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn workspace @openvaa/supabase test:db` (base and after) | exit 0 both times. Normalised totals identical (`Files=87, Tests=3934`, `Result: PASS`). Per-file list identical |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations. The first draft joined a forced line break in `08-triggers` 6b, and the commit was amended before push |
| `census.mjs --assert-zero -- apps/supabase` | 0 |
| `comments-only.mjs --base 9d7d0f126^ --nonempty --expect-files 13 -- apps/supabase` | 13 equal |
| `census.mjs --citations --check 9d7d0f126^` | 0 citations into changed files, 0 broken |
| `git diff --quiet 9d7d0f126^ HEAD -- apps/supabase/supabase/migrations apps/supabase/supabase/schema` | clean |
| `ledger.mjs verify --ledger ledger/255-06.json --base 9d7d0f126^ --head HEAD` | `verify: OK`: 85 applied, 13 identical |

`yarn build`, typecheck, lint and unit tests were not rerun. No TypeScript, Svelte or ESLint-scoped file changed: `.sql` under `tests/database` is outside every workspace's lint and typecheck. The stack was not restarted.

## E2E position

No served file changed: pgTAP files are run only by `supabase test db`, inside a rolled-back transaction. Under D-06, D-13 and D-15, no targeted run was made.

Against `254-final` the expectations are:
- per-project deltas 0;
- 1034 tests in 139 projects;
- the title multiset unchanged.

## Overlap (simulate)

`git fetch` of the three branches gave these tips:
- V `f34976390`, moved since plan 05's `6d773006b`;
- A `d45f3556f`, moved since `93b14db25`;
- M `4a95dcd7c`, unchanged.

`ledger.mjs simulate --ledger ledger/255-06.json` then ran against the three at `9d7d0f126`.

| Branch | Ledger paths changed by the branch | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| V | 0 of 13 | 0 | 0 | 0 |
| A | 0 of 13 | 0 | 0 | 0 |
| M | 0 of 13 | 0 | 0 | 0 |

No branch changes any of the 13 files, so no per-path rows exist. The pre-sweep raw count is 0 for every branch and path, and **the sweep adds no conflict hunks**, as RESEARCH § 3 predicted.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references, narrative and stale claims rewritten**
- **Found during:** Task 1
- **Issue:** The canonical rows do not flag `162-14:` (G10 lookahead), `162-07b`, `D-11c`/`D-12a`/`D-12b`/`D-12d`, `section 11.5`/`3.3`/`11.7`/`11.8`, `fact 34`, `Control K2`, `G8A/G8B`, `M8`, `P-3(a)`, `V-6(A)`, `task 2 Q2`/`Q4`, `Measured at Task 1`, or narrative such as "used to", "until 162.1" and "before this design was chosen". Two blocks of `15-visibility-flags` were also stale.
- **Fix:** Each one was rewritten within the batch's files. See "Found by reading" above.
- **Files:** already in the batch, so N is unchanged (13)
- **Commit:** `9d7d0f126`

**2. [Rule 1 - Bug] Forced line break introduced by a rewrite**
- **Found during:** Task 2 (`assert:comment-hygiene`)
- **Issue:** The rewritten `08-triggers` section 6b ended a comment line mid-sentence, which violates rule 2 of the guard.
- **Fix:** The two lines were joined. The fix was folded into the unpushed style commit by amend, and every proof was rerun on the amended commit.
- **Commit:** `9d7d0f126`

**3. [Rule 3 - Blocking] The plan's Task 2 verify uses `yarn -s`, which Yarn 4 rejects**
- **Issue:** `yarn -s workspace @openvaa/supabase test:db` exits 1 with `Unsupported option name ("-s")`, so the verify's `diff` compares an empty output.
- **Fix:** The same command without `-s` was run, and its normalised totals diff empty against the artefact. The plan was not edited. Plans 07 and 08, and plan 10's whole-set verify, should be checked for the same flag.

### Notes

- No census allowlist entry was needed.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-06.json (85 entries), artefacts/255-06-pgtap-base.txt, artefacts/255-06-reading.txt (empty, by design)
- FOUND: commit `9d7d0f126`
