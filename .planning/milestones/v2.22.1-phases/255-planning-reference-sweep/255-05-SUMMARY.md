---
phase: 255-planning-reference-sweep
plan: 05
subsystem: Supabase comments (Edge Functions, scripts/lint-schema.mjs, config.toml)
tags: [comment-hygiene, sweep, ledger, comments-only]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
  - phase: 255
    plan: 04
    provides: "the rewrite patterns and the pre-sweep simulate column"
provides:
  - "zero canonical-row comment references under apps/supabase/scripts, apps/supabase/supabase/functions and apps/supabase/supabase/config.toml"
  - "ledger/255-05.json: 51 entries in 7 files, verified against 46c49f0ac..HEAD"
affects: [255-06, 255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "every rewrite keeps the block's line count (58 lines in, 58 out), so no line citation moved"
    - "a stale claim inside a swept block is restated as the code and configuration stand now (config.toml max_rows)"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-05.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-05-reading.txt
  modified:
    - 7 source files under apps/supabase (comments only)
key-decisions:
  - "config.toml's max_rows comment described an unpaged adapter, a dashboard-set hosted limit and a pending todo; the todo is completed, the provider pages, and the hosted value comes from infra/modules/supabase/hosted-settings.json, so the block now states that, with the measured truncation kept as the evidence"
  - "lint-schema.mjs:405's runtime message naming 162-IMPLEMENTATION-BRIEF.md and the three test titles with review and decision ids are strings and stay (D-02)"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 25 min"
  completed: 2026-12-15
---

# Phase 255 Plan 05: Supabase functions, lint-schema.mjs and config.toml Summary

**The 50 gate-row occurrences and 21 escape-row hits (20 lines) in 7 files are rewritten as the constraints they stood for. The history in the blocks read is restated in the present tense, and the stale `max_rows` comment in `config.toml` now describes the paged reads and the hosted-settings source. All 7 changed files compare equal under `comments-only.mjs`. The census is zero for the batch's scope, no migration was touched, and the ledger verifies. The two served Edge Function modules compare equal, so no E2E run was needed.**

- **Base:** `46c49f0ac` (`BASE`, the commit before the first `style(255-05)` commit)
- **Head of the sweep:** `77e4280a4`

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | Rewrite the batch's comments | `77e4280a4` | `comments-only.mjs --base 46c49f0ac --nonempty --expect-files 7 -- apps/supabase`: 7 equal. `census.mjs --assert-zero` over the three paths: 0. `git diff --quiet` on the migrations: clean. `--citations --check`: 0 citations into changed files, 0 broken |
| 2 | Gates, ledger and overlap | the docs commit | See below |

## The work queue and the result

`census.mjs --list -- apps/supabase/scripts apps/supabase/supabase/functions apps/supabase/supabase/config.toml` at the base returned 71 genuine comment hits: 50 from the gate rows and 21 from the escape rows, the escape hits on 20 distinct lines. They fall in exactly RESEARCH's 7 files. No file was added and none dropped out. After the sweep: 0.

| File (under `apps/supabase/`) | Gate before | Escape hits before | After | Overlap |
|---|---|---|---|---|
| `scripts/lint-schema.mjs` | 19 | 3 (E5 `criterion 2`, E1 ×2) | 0 | A, M |
| `supabase/functions/send-email/flowConformance.test.ts` | 18 | 11 (E1 `162-REVIEW` ×10, `162-IMPLEMENTATION-BRIEF.md`) | 0 | |
| `supabase/functions/send-email/index.ts` | 4 | 2 (E1 `162-REVIEW`) | 0 | |
| `supabase/functions/send-email/templateVars.test.ts` | 3 | 2 (E6 `D4`) | 0 | |
| `supabase/functions/send-email/templateVars.ts` | 3 | 2 (E6 `D4`, E1 `162-REVIEW`) | 0 | |
| `supabase/config.toml` | 2 | 1 (E5 `finding F1`) | 0 | M |
| `supabase/functions/identity-callback/verificationLogPrivacy.test.ts` | 1 | 0 | 0 | |
| **Total** | **50** | **21 (20 lines)** | **0** | |

7 files changed: 58 lines in, 58 out.

Left as written (D-02, strings):
- `lint-schema.mjs:405`, the message `'(162-IMPLEMENTATION-BRIEF.md § 3.2, ratified at 162-03).\n'`.
- The test titles `'... (D-30, operator S-3 NOTE)'`, `'... (SPEC section 9, 162-REVIEW WR-09)'`, `'... (162-REVIEW WR-02)'`, and the `describe` titles `'renderTemplate (REVIEW-EDGE-03)'` and `'renderTemplateHtml (162-REVIEW WR-02)'`.

The raw-text assertions of `flowConformance.test.ts` read `send-email/index.ts` with its comments: no permission literal outside the enum, none of the retired claim keys, one `secretClient(`, one `mayBulkSend =`. The `index.ts` rewrites add no such token, and the unit run confirms it.

## Rewrite patterns

Plan 03's and 04's patterns held. What this batch added:

1. **An exemption list keeps its reasons and loses its provenance.**
   - Before (`lint-schema.mjs`): `// 162-14's storage visibility helper, D-27's named exception: anon carries no grants claim ...`
   - After: `// The storage visibility helper, the one named exception: anon carries no grants claim ...`
   - Before: `Every entry was approved individually, with the reason written beside it, at 162-17 Task 2 (`162-CHECKPOINT-DECISIONS.md` § 1 S-5 / S-3 and § 8 C-11).`
   - After: `Every entry is approved individually, with its reason written beside it.`
   - `§ 3.2` (a section of the implementation brief, the permission matrix) became `the permission matrix` in three places. `the SPEC` became `the matrix`.
2. **A roadmap criterion becomes the property it asked for.**
   - Before: `It closes ROADMAP criterion 2 of phase 162 -- "a test that fails if the two predicates ever collapse back into one" -- as a PERMANENT gate rather than a plan-time scan`, ending `Both of those are planted as controls and recorded in .planning/phases/.../162-NEGATIVE-CONTROL-LEDGER.md.`
   - After: `It is the PERMANENT gate that fails if the read and write predicates ever collapse back into one`, ending `This check goes red on both.`
3. **A review finding's history becomes the guard it is.**
   - Before (`flowConformance.test.ts`): `THE KEY, NOT ONE ACCESS FORM OF IT (162-REVIEW WR-01). These three assertions used to be not.toContain('payload.' + key) ... the gate has read no claim at all since WR-09 ...`
   - After: `THE KEY, NOT ONE ACCESS FORM OF IT. Assertions such as not.toContain('payload.' + key) ... could only redden if ... -- the gate reads no claim at all -- so ... would slip through them untouched.`
   - The same treatment applied to `WHAT THAT PIN ACTUALLY GUARDS` (`This docblock used to claim`), `AND "BEFORE" IS NOW TRUE` (now `AND THE PIN RUNS BEFORE THEM`), `TIGHTENED BY 162-18` (now `THE GATE'S ANSWER IS ASSERTED AS USED, NOT ONLY AS PRESENT`) and `THE SENDER ACTUALLY USED, POSITIVELY` (`The negative half of this test used to be`).
4. **A decision id becomes the contract it named.**
   - `D-D4` (three places) became `the flat lookup` / `the flat-lookup contract`. The flat-lookup reasoning in `templateVars.ts` already spelled it out.
5. **A spike and a planning path in TOML (D-03 b, e) become the evidence and the current state.**
   - Before (`config.toml:22-28`): `Raised from Supabase's default 1000: the frontend adapter reads each collection in ONE request and does not paginate ... (...; spike 026, finding F1) ... A hosted Supabase project sets the same limit in its dashboard ... and keeps 1000 until someone changes it. See .planning/todos/pending/2026-09-18-document-supabase-api-limits-for-deployments.md.`
   - After: `Supabase's default is 1000, and a response over the cap is truncated silently with HTTP 200 (measured: an unpaged read of a Helsinki-sized constituency returned 1000 of 1510 nominations). The frontend's data provider reads page by page, and its page size (staticSettings.dataAdapter.pageSize) must equal this value. ... A hosted project takes the same value from group api of infra/modules/supabase/hosted-settings.json, and the two must agree; see the hosted-settings page of the deployment guide.`
   - The planner's note asked for the open issue to be stated ("document the API limits for deployments"). It is no longer open: that todo is in `.planning/todos/completed/`, and the deployment guide's hosted-settings page documents `max_rows`. The rewrite therefore states the present arrangement, checked against `supabaseDataProvider.ts` (`fetchAllRows` with `staticSettings.dataAdapter.pageSize`), `staticSettings.ts` (`pageSize: 50000`) and `hosted-settings.json` (`"max_rows": 50000`). The comment stays 7 lines.

## Citations handled (D-04, D-26)

- `census.mjs --citations --check 46c49f0ac`: 0 citations into changed files, 0 broken. No `path:line` citation points into the 7 files.
- Every block kept its line count anyway.
- Found by reading: `flowConformance.test.ts:79` cited ``index.ts`'s line 114``, a prose citation the census's `path:line` shape does not match. It was already stale, because the comment it meant sits at `index.ts:96`. The rewritten comment says `the comment above the gate in index.ts`, which does not move when lines do.

## Found by reading (D-35)

Every item below sits in a file already in the batch, so `artefacts/255-05-reading.txt` is empty and N stays 7.

- **Planning references no row flags:**
  - `send-email/index.ts:96`: `That is the operator's ruling of 2026-09-16`. Removed. The sentence keeps the reason: an existing member of the vocabulary, so nothing is widened.
  - `templateVars.test.ts:17`: `since 162-07b`. G10 misses the `b` suffix, as in plan 03.
  - `templateVars.test.ts`: `which no example in the plan or the research covers`, `no gate in this phase would catch it`, `The plan's own worked example`, `which is what the reviewer asked for`, `The plan's flagged assumption records that no source artefact decided ...`, and `criterion` used for the planning criterion (three places).
  - `lint-schema.mjs`: `The operator ticked S-4 selecting ...` and `the operator's S-3 NOTE`. These are one-letter-prefix ids left to reading.
  - `lint-schema.mjs:74`: `ratified at that plan's Task 2 Q2`.
  - `flowConformance.test.ts:14`: `evidence/162-18/flow-controls.txt`, a planning evidence path.
- **Historical narrative in the blocks read:**
  - `send-email/index.ts:268`: `This arm now receives`, `which is what this arm did until Phase 155 -- would have turned ...`.
  - `templateVars.ts:16`: `The only change from the expression this replaced ... byte-identical to the previous one`.
  - `templateVars.test.ts`: `Today's behaviour`, `the change under test`, `The five keys are unchanged: only the provenance of one of them moved`, `what the code has ALWAYS done`.
  - `verificationLogPrivacy.test.ts`: `passed the whole error` / `that meant ... wrote`, `Observed 2026-09-21 while debugging` (with the `.planning/debug/` path), `was a single-quoted string before the fix`, `made this spec fail against the FIXED code`.
  - `flowConformance.test.ts`: `when the claim changed under 162-06 the pre-change reader ... would have`, `a module no plan named`.
- **Stale claim:** `config.toml`'s `max_rows` block. See pattern 5.

The SQL comments inside `lint-schema.mjs`'s query template literals (lines 144-158) are part of a string, so they are not comments under D-02. No row flags them, and they were left alone.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14 tasks, 14 cached) |
| `yarn workspace @openvaa/supabase typecheck` (`deno check .` in `supabase/functions`) | exit 0 |
| `yarn workspace @openvaa/supabase lint` (`eslint supabase/functions`) | exit 0, no findings |
| `yarn workspace @openvaa/supabase test:unit` | exit 0: 44 files, 1802 tests passed (includes `flowConformance.test.ts`, `templateVars.test.ts`, `verificationLogPrivacy.test.ts`) |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations |
| `yarn db:lint:sql` (stack up) | exit 0. `supabase db lint`: no schema errors. `lint-schema.mjs`: 0 errors, 3 warnings (the three unindexed foreign keys present at the base). 9001 census: 112 policies, 23 tables, 23 members, 35 RLS tables |
| `census.mjs --assert-zero` over the three paths | 0 |
| `comments-only.mjs --base 77e4280a4^ --nonempty --expect-files 7 -- apps/supabase` | 7 equal |
| `git diff --quiet 77e4280a4^ HEAD -- apps/supabase/supabase/migrations` | clean |
| `ledger.mjs verify --ledger ledger/255-05.json --base 77e4280a4^ --head HEAD` | `verify: OK`: 51 applied, 7 identical |

`db:lint:sql` ran against the running stack, which was not restarted. `config.toml` compares equal with its comments stripped (whole-line hash rule, D-25), so a restart would read identical settings.

## E2E position

The Edge runtime serves `send-email/index.ts` and `send-email/templateVars.ts`, and both compare equal (TypeScript printer, comment-free). `config.toml` is read by `supabase start`, and it compares equal with comments stripped. `lint-schema.mjs` is a CLI script and is not served. Under D-06, D-13 and D-15, no targeted run was needed and none was made, and nothing was written under `apps/supabase/supabase/functions` during any run.

Against `254-final` the expectations are:
- per-project deltas 0;
- 1034 tests in 139 projects;
- the title multiset unchanged, because no string or title was edited.

## Overlap (simulate)

`git fetch` of the three branches (V `6d773006b`, A `93b14db25`, M `4a95dcd7c`), then `ledger.mjs simulate --ledger ledger/255-05.json --branch ...` at `77e4280a4`. "Pre-sweep raw" is the same `git merge-file` count with `46c49f0ac`, this plan's base, as the HEAD side. A recount with HEAD as that side reproduced simulate's raw column in every row.

| Branch | Path | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| A | `scripts/lint-schema.mjs` | 0 | 0 | 0 |
| M | `scripts/lint-schema.mjs` | 0 | 0 | 0 |
| M | `supabase/config.toml` | 1 | 1 | 1 |

The paths and totals per branch are:
- V: 0 of the 7 ledger paths, raw 0, normalised 0, pre-sweep 0.
- A: 1 path, raw 0, normalised 0, pre-sweep 0.
- M: 2 paths, raw 1, normalised 1, pre-sweep 1.

**The sweep adds no conflict hunks.** The multi-tenant branch's one hunk in `config.toml` is at `additional_redirect_urls` (that branch's `*.localhost` pair against this branch's stack-slot ports), about 160 lines below the `max_rows` block, and predates the sweep. Both branches' `lint-schema.mjs` changes merge cleanly with the sweep's.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references, narrative and a stale claim rewritten**
- **Found during:** Task 1
- **Issue:** The canonical rows do not flag `the operator's ruling of 2026-09-16`, `162-07b`, `S-4`/`S-3`, `Task 2 Q2`, `evidence/162-18/...`, `the plan`/`the research`/`the reviewer`, or narrative such as "used to", "until Phase 155", "before the fix" and "now". The `max_rows` block in `config.toml` was stale on three counts: paging, the hosted source and the todo.
- **Fix:** Each one was rewritten within the blocks read. See "Found by reading" above.
- **Files:** already in the batch, so N is unchanged (7)
- **Commit:** `77e4280a4`

**2. [Rule 1 - Bug] Stale prose line citation**
- **Found during:** Task 1
- **Issue:** `flowConformance.test.ts` pointed at `index.ts`'s line 114, but the comment it meant is at line 96.
- **Fix:** The citation now names the comment by position ("above the gate"), not by line number.
- **Commit:** `77e4280a4`

### Notes

- No census allowlist entry was needed.
- The stack was not restarted for `db:lint:sql`. See the Gates section.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-05.json (51 entries), artefacts/255-05-reading.txt (empty, by design)
- FOUND: commit `77e4280a4`
