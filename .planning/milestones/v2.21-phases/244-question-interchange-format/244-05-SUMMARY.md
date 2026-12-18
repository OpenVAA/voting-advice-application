---
phase: 244-question-interchange-format
plan: 05
subsystem: docs, verification
tags: [skills, migrations, numbering, e2e, full-run, interchange]
requires: [244-01, 244-02, 244-03, 244-04]
provides:
  - "database and data skills describing the scope link keys and the interchange format's place in adding a question type"
  - "number re-check against v2.20, v2.18, akita-ship-wip and Phase 243, and forbidden-key re-check against HEAD's columns"
  - "244-full: the phase's full E2E run, 1028/1028, the new last full run on record"
affects: [restack on akita-ship-wip (renumbering, category type `default`), 245, 247, 248 (CLOSE-04)]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-05-number-recheck.md
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-05-full-run.md
  modified:
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/data/extension-patterns.md
    - packages/app-shared/README.md
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-applied-versions.txt
decisions:
  - "No forbidden-key fix: questions / question_categories have the same columns on HEAD as at 244-01; 243's concurrency guard is updated_at, already forbidden"
  - "akita-ship-wip holds 00027-00032 and pgTAP 78-79: this branch's 00027-00029 and 78-80 renumber at the restack (to 00033-00035 and 80-82 per the restack todo); recorded, not changed"
  - "244-full is judged at its own HEAD bc2547025; 241-09's commits landed on origin after the run and are covered by 241's closing run"
metrics:
  duration: "~1 h 20 min (14:15-15:35 UTC), 54 min of it the full run"
  completed: 2026-12-13
---

# Phase 244 Plan 05: Phase close (skills, number re-check, full E2E run) Summary

The database and data skills now describe what Phase 244 committed. The phase's numbers were checked against v2.20, v2.18, `akita-ship-wip` and Phase 243. The forbidden keys still cover every database-owned column on HEAD. The phase's one full E2E run, `244-full`, was green at 1028/1028, exactly the expected total, and matched `243-full` in all 138 projects and every title.

## Tasks

| # | Task | Commit(s) |
|---|---|---|
| 1 | Database and data skill listings | `fb0166ad1` |
| 2 | Number re-check, forbidden-key re-check, fixture check | `db7c99de5`, `e382b2219` (correction after a stale-ref finding) |
| 3 | Full E2E run `244-full` | `bc2547025` (expected total, committed before the run), `42c5859ac` (run evidence) |

## Task 1: skill listings

- **`database/SKILL.md`, Service Patterns § 2:** a new bullet states the scope link keys beside the join link keys:
  - `elections` / `constituencies` on `question_categories` and `questions` (`scope_link_keys` on `scope_link_collections`);
  - resolution in the item's project before the upsert into `election_ids` / `constituency_ids`, in reference order;
  - `[]` = all, absent = unchanged;
  - the three P0001 refusals with their exact messages;
  - the gate that keeps `constituencies` a join key on constituency groups;
  - `80-bulk-import-question-scope-links.test.sql`;
  - the interchange format's `toBulkImportItems` writing through the keys.

  Another bullet names `BULK_IMPORT_LINK_KEYS` and its parity test (`packages/dev-seed/tests/template/permittedKeys.test.ts`).
- **The census line and the Freshness Record:** Backend Overview's pgTAP census line was re-measured, and a Freshness Record "Updated 2026-12-13 (Phase 244, plan 244-05)" entry was added, ending "No other count was re-measured."
- **`database/schema-reference.md`:** the `bulk_import(jsonb)` row now names the scope link keys `elections` and `constituencies` on question categories and questions.
- **`data/extension-patterns.md`, "Adding a New Question Type":** a new step 11:
  - add the type to `INTERCHANGE_QUESTION_TYPES` (and to `INTERCHANGE_CHOICE_QUESTION_TYPES` for a choice type);
  - give it its preflight in `choiceIssues` / `selectionBoundIssues`;
  - the two-way compile-time parity with `QuestionType` (schema file) and with the `question_type` enum (`interchangeTypeParity.type-test.ts`, dev-seed typecheck) fails until that is done;
  - the XC-55 statement on `custom_data` (below).
- **XC-55:** the data skill step and `packages/app-shared/README.md` state that the format carries `custom_data` whole. They show `arguments`, `terms` and `infoSections` as locale-keyed records of lists (`{ "fi": [{ "title": "…", "content": "…" }], "sv": [...] }`). The fixture `allQuestionTypes.v1.json` already used that shape. The check `grep -rn '"title": { "en"\|title: { en' packages/app-shared/src/data/interchange .claude/skills/data` prints nothing.

Counts re-measured, each with a command (not incremented):

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 88, 87 with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" …` (only `00-helpers.test.sql`) |
| planned assertions | 3972 | `grep -h -E "^  plan \(" …/*.test.sql`, summed |
| pgTAP lines | 83,074 | `cat …/*.test.sql \| wc -l` |
| migration files, manifest entries | 29, 29 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; `yarn assert:migrations-frozen` census line |
| `80-…` plan | 25 | `grep -E "^  plan \(" …/80-*.sql` |

`prettier --check` passed on the three skill files.

## Task 2: re-check verdicts (`evidence/244-05-number-recheck.md`)

| Number | v2.20 (`1c33f31aa`; first checked at `544e60fef`) | v2.18 (`6c5d6bf6f`) | Phase 243 here | `akita-ship-wip` (`42560169a`) |
|---|---|---|---|---|
| migration `00029` | free | free | free (243 = `00028`) | **taken** (`00029_ranking_choice_id_blank_trimmed`) |
| pgTAP `80` | free | free | free (243 = `79`) | free; but akita's `78`/`79` take this branch's `78`/`79` |
| new OV code | none (`git grep -c OV013` prints nothing; no 244 commit touches an `OV0nn`) | | | |

- **`akita-ship-wip` today:** it holds `00026`–`00032`:
  - `feedback_limit_on_access_throttle`
  - `contestant_production_review`
  - `preference_order_questions`
  - `ranking_choice_id_blank_trimmed`
  - `category_type_info_or_opinion`
  - `admin_jobs_job_store`
  - `merge_question_custom_data_locale`

  It also holds pgTAP `78-category-type` and `79-admin-job-store`. The retro-review fixes there take `00030` onward. The restack todo (`.planning/todos/pending/2026-12-13-restack-on-akita-ship-wip.md`, pulled during this plan) sets the renumbering: `00027`–`00029` become `00033`–`00035`, and pgTAP `78`–`80` become `80`–`82`. This is recorded and nothing was changed here.
- **Phase 243 on HEAD:** `00028_question_integrity_guards.sql` and `79-…` are committed. The manifest lists `00028` before `00029`.
- **Forbidden keys: no new column.**
  - The `Row` types and `103-questions.sql` on HEAD hold 19 columns on `question_categories` and 24 on `questions`. These are the same lists as at 244-01's first commit `9ad6c80c0`.
  - 243's `7d66f39eb` added only functions and triggers. Its concurrency guard (`enforce_row_version`, OV007) is on `updated_at`, which is already in `INTERCHANGE_FORBIDDEN_KEYS`.
  - No fix commit was needed.
- **Fixtures:** `git log --format=%h --name-only --grep='(244-0' 146c14b1d..HEAD -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates` printed nothing.

## Task 3: `244-full` (`evidence/244-05-full-run.md`)

- **Expected total, committed before the run in `bc2547025`:**
  - Baseline: `243-full`, read at `/home/user/wt-243/tests/e2e-runs/243-full/summary.json`: 1028, skipped 0.
  - Summed deltas of 244-01..05 and 241-01..08 on HEAD: +0. 241-02 and 241-03 were already inside `243-full`.
  - 241-09 was not on HEAD (no `admin-a11y-scan` project).
  - **Expected 1028, skipped 0.**
- **Hold:** one hold from `/home/user/wt-244`, acquired at 14:32:46Z with the lock free. It ran edge-runtime check → `db:stop`/`db:start` → `db:reset` → gate → wrapper. Gate line: `2026-12-13T14:33:05Z bc2547025 05-full applied=[00001 … 00029] PASS`.
- **Result:**
  - Run dir: **`/home/user/wt-244/tests/e2e-runs/244-full`**.
  - HEAD: **`bc2547025a1d0f90481922b373fd0e17e952a3eb`**.
  - Wrapper exit 0; preflight 0 failures; restore ok; not void.
  - **total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0**. This equals the expected total.
- **Reconciliation against `243-full`:** `byProject` counts are equal in all 138 projects. The 1028 titles are the same in both runs (0 added, 0 removed).

**`244-full` is the new last full run on record:** `/home/user/wt-244/tests/e2e-runs/244-full`, 1028/1028 at `bc2547025`. The orchestrator records it in STATE.md.

## Unit suites (after `yarn build`, at HEAD `e382b2219`)

| Suite | Result |
|---|---|
| `@openvaa/frontend` | 440 files passed, 1 skipped; 12349 tests passed, 33 skipped; exit 0 (the same before the run at `db7c99de5`) |
| `@openvaa/app-shared` | 23 files, 409/409 tests; exit 0 |
| `@openvaa/dev-seed` (inside a hold: reset, gate `05-devseed-unit … PASS` at `e382b2219`) | 79 files, 1308/1308 tests; exit 0 |

The `labelWrap.test.ts` failure recorded in `deferred-items.md` (from 244-03) no longer reproduces: the frontend suite is green.

## Deviations from Plan

**1. [Rule 2 - XC-55] `custom_data` statement added to `packages/app-shared/README.md`**
- **Why:** the must-have truth requires the format's README to state that `custom_data` is carried whole and to show the locale-keyed record-of-lists shape. The README written by 244-01 and 244-03 did neither.
- **What:** one bullet in its "Question interchange format" section. This file is outside the plan's `files_modified`.
- **Commit:** `fb0166ad1`.

**2. [Rule 1 - Stale count] Backend Overview's pgTAP census line re-measured**
- **Why:** it still read 87 / 3947 / 82,451 from 243, not counting 244-02's `80-…`.
- **What:** it now reads 88 / 3972 / 83,074, with the commands in the Freshness entry.
- **Not touched:** the "30 SQL files" schema count on the next line is also stale (35 on disk). It is outside this plan's lines and was left alone.

**3. [Rule 1 - Evidence error] The `akita-ship-wip` tip was stale in the first re-check**
- **What happened:** `git fetch origin <branches>` wrote `FETCH_HEAD` but left `origin/akita-ship-wip` at `bd439c851` (last migration `00029`). The real tip is `42560169a`, with migrations through `00032` and pgTAP `78`/`79`.
- **Fix:** found after the run, when the restack todo arrived. A second fetch was run and the evidence file now carries a correction section with the current tips of all three refs (`e382b2219`).
- **Effect on verdicts:** v2.20 and v2.18 are unchanged. akita's verdict is stronger: `00027`–`00029` and pgTAP `78`–`79` are all taken there.

**4. [Note] Commits that landed after the run**
- `git pull --rebase` after the run brought in 241-09's `db3edc892` and `f63c3cc83` (frontend contrast fix, markup guard in `lint:check`) and the planning commit `872da96a8` (restack todo).
- They are not in `244-full`, which ran at `bc2547025` and was judged against the expected total for that HEAD. 241's closing run covers 241-09.
- The unit suites above ran at the later HEAD `e382b2219` and are green.

Rebases: every `git pull --rebase` was clean, with no manifest or `supabase-types` conflict.

## Known Stubs

None.

## Deferred / for the restack

- `akita-ship-wip`'s `00030` drops category type `default`. `INTERCHANGE_CATEGORY_TYPES = ['info', 'opinion', 'default']`, its fixture, its round-trip tests and the dev-seed parity must drop it at the restack (set out in the restack todo). The type-parity test will fail until then.
- The stale "30 SQL files" schema count in the database skill's Backend Overview (35 on disk).

## Self-Check: PASSED

- FOUND: `evidence/244-05-number-recheck.md`, `evidence/244-05-full-run.md`, `/home/user/wt-244/tests/e2e-runs/244-full/summary.json`
- FOUND commits: `fb0166ad1`, `db7c99de5`, `bc2547025`, `42c5859ac`, `e382b2219`
- STATE.md and ROADMAP.md not modified by this plan
