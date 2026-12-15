---
phase: 247-question-import-and-export
plan: 01
subsystem: preparation
tags: [phase-scripts, baseline, numbers, planning-records, body-size-limit, i18n]
requires:
  - phase: 246-question-editor
    provides: "the 246 phase scripts; tests/e2e-runs/246-full (1114/1114); INTERCHANGE_ERROR_CODES (38 codes)"
provides:
  - "Phase-247 e2e-hold, applied-gate, project-pins (baseline 246-full), measure and voter-grep scripts"
  - "247-baseline.md (246-full, 1114, 140 projects; admin-questions 66 the only project expected to change)"
  - "247-01-measure-pre.json bundle measure before any phase code"
  - "Migration 00039 and pgTAP 84 reserved on evidence; no new SQLSTATE"
  - "ROADMAP/REQUIREMENTS carry D-02/D-03 and D-18; STATE names 246-full as last full run"
  - "BODY_SIZE_LIMIT=16M in the frontend task environment, both AWS roots, the module test, docker-compose.dev.yml, .env.example and the docs"
  - "adminApp.import.* catalogue: 185 keys in seven locales, registered with inlang, typed in TranslationKey"
affects: [247-02, 247-03, 247-04, 247-05, 247-06, 247-07, 247-08, 247-09, 247-10, 247-11, 247-12, 247-13, 247-14, 247-15, 247-16]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/e2e-hold.sh
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/applied-gate.sh
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/project-pins.mjs
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/measure.mjs
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/scripts/voter-grep.mjs
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-baseline.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-numbers.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-01-measure-pre.json
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.import.json
  modified:
    - .planning/workstreams/admin-content/ROADMAP.md
    - .planning/workstreams/admin-content/REQUIREMENTS.md
    - .planning/workstreams/admin-content/STATE.md
    - infra/modules/frontend-service/task-environment.json
    - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
    - infra/envs/example/aws/terraform.tfvars
    - infra/envs/staging/aws/terraform.tfvars
    - docker-compose.dev.yml
    - .env.example
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "BODY_SIZE_LIMIT is a value entry with required false, like HEADERS_TIMEOUT: the task-list spec ties required entries to the start-up check's four names, and adapter-node has a default"
  - "Migration 00039 and pgTAP 84 taken (free on HEAD, origin, v2.20, akita); origin/feat/multi-tenant-foundations, rebased onto 246-18, now collides on 00038-00041 and pgTAP 84-94, an operator merge-order item"
  - "Clear token stays out of every message: {token} placeholder in emptyOverStored, clearOnEmptyStored and near_clear_token"
requirements-completed: []
duration: 14min
completed: 2026-12-15
---

# Phase 247 Plan 01: Phase preparation, body limit and import catalogue Summary

**Phase 247 now has its scripts bound to the `246-full` baseline (1114/1114), migration 00039 and pgTAP 84 reserved on evidence, the D-02/D-03/D-18 record amendments, a 16M server body limit wherever the production build runs, and a 185-key `adminApp.import` catalogue in seven locales.**

## Performance

- Started 2026-12-15T14:23Z, completed 2026-12-15T14:37Z (about 14 min)
- 3 tasks, 3 commits; 26 files created or modified

## Task Commits

1. **Task 1: phase scripts, baseline, number check, record amendments** `3617e103f`
2. **Task 2: request-body limit (D-20)** `cfecd056a`
3. **Task 3: `adminApp.import` catalogue** `785d470ae`

## What was done

### Task 1
- **Scripts** copied from 246, with only these paths changed: `246-applied-versions.txt` became `247-applied-versions.txt`, `246-question-editor` became `247-question-import-and-export`, and `DEFAULT_BASELINE` is now `.../tests/e2e-runs/246-full`. `command grep -c "246-question-editor\|246-applied"` prints 0 for each of the 5 files. `bash -n` exits 0 for both shell scripts and `node --check` exits 0 for all three mjs files. The modes match 246's (`e2e-hold.sh`, `applied-gate.sh` and `project-pins.mjs` are executable).
- **Baseline** (`247-baseline.md`), generated with `node` from `summary.json`: `246-full` at `f297d2c68`, wrapper exit 0, not void. 1114 total (1114 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run) across 140 projects, one line per project. The only project expected to change is `admin-questions` (66).
- **Bundle measure**: `yarn build` exited 0 and `measure.mjs apps/frontend` exited 0, giving `247-01-measure-pre.json` (73 nodes, 20 voter, 22 admin; voter JS 2,134,629 B raw / 631,018 B gzip).
- **Numbers** (`247-numbers.md`): `Migration: 00039` and `pgTAP: 84`. HEAD and origin are at `76ac620e0` and end at `00038_question_order_keys_finite.sql` and `83-admin-reorder-questions.test.sql`. v2.20 `690a2949a` reaches 00028 / 78, and akita `7822821c0` reaches 00032 / 79. The phase raises no new SQLSTATE: staleness reuses OV007 and answer breakage reuses OV012. For multi-tenant see Deviations.
- **Amendments**:
  - ROADMAP SC3 now says "drafts unless the file says `draft: false` and the question is ready (D-02 …, D-03)".
  - Both D6 texts carry the D-02/D-03 amendment and both D5 texts carry the D-18 amendment.
  - REQUIREMENTS has the D-18 note directly under the D2 formats line.
  - ROADMAP SC1 and REQUIREMENTS IO-03 now read "choice structure in one JSON cell (per-choice label columns by default, D-18)". `choices in one JSON cell` counts 0 in REQUIREMENTS and 1 in ROADMAP, the remaining one being Phase 244's SC3.
  - The per-choice CSV columns entry moved out of Future Requirements into a note "(brought in by Phase 247 D-18)".
  - STATE's last full run is now `246-full`, with 245-full and the older runs kept as "Previous:".

### Task 2
- **The value is `16M`.** A commit posts the normalised patch of a file of at most 5 MB and 5,000 rows plus per-row version evidence. JSON escaping can grow that, and the check action posts the same patch. There is no UI guard and no `tooManyChanges` key (`grep -rn tooManyChanges apps/frontend/messages` prints nothing).
- **Where it is set:**
  - `task-environment.json`: a `value` entry after `HEADERS_TIMEOUT`.
  - `infra/envs/{example,staging}/aws/terraform.tfvars`: `BODY_SIZE_LIMIT = "16M"`.
  - Both `environment_values` maps of `frontend_service.tftest.hcl`.
  - `docker-compose.dev.yml`: `${BODY_SIZE_LIMIT:-16M}` after `XFF_DEPTH`.
  - `.env.example`: a commented line.
  - The docs reference: a new "Request size" section with the same four-column table shape as `KEEP_ALIVE_TIMEOUT` (default "512K, adapter-node's"; "Task environment, `value` (`16M` on AWS)"). It is its own section because the Timeouts table opens with "All three are in seconds".
- **The Dockerfile is unchanged** because it sets no server environment.
- **Gates:**

  | Gate | Exit |
  |------|------|
  | `assert:env-pair-registry` | 0 |
  | `assert:env-names-current` | 0 |
  | prettier on the json, yml and md | 0 |
  | `docker compose -f docker-compose.dev.yml config -q` | 0 |
  | `vitest run src/lib/server/startup` (89 tests, including the task-list and docs-reference specs) | 0 |
  | Node parity check that every non-IdP `value` name is in both tfvars and the tftest | 0 |

  `terraform test` did not run because neither `tofu` nor `terraform` is installed here.
- **The env asserts do not apply.** `assert-env-pair-registry` only pairs Edge Function and frontend twins, and `assert-env-names-current` only covers Supabase key names, so neither registers server variables.
- **No E2E run.** The E2E suite runs against the Vite dev server, which does not read `BODY_SIZE_LIMIT` (RESEARCH A3).

### Task 3
- **Seven files** `apps/frontend/messages/<locale>/adminApp.import.json`, each with the top key `"adminApp.import"`. Each has 185 keys and 215 strings once variants are counted. Key sets, declarations, selectors, variant keys and per-message placeholder sets are identical across locales; this was checked per message and per variant.
- **Issue keys:** all 38 `INTERCHANGE_ERROR_CODES`, plus `issues.unknown`. The UI-SPEC's new codes `conflicting_value`, `unknown_choice_id`, `clear_required`, `clear_not_allowed`, `not_ready`, `refused_answers`, `refused_invalid` and `refused_category` are there too, as is `issues.invalid_number`, which was owed since 246.
- **Planner-added keys:** `issues.near_clear_token`, `issues.range_empty`, `issues.scale_flat`, `issues.min_above_max`, `issues.ranking_ids_not_text`, `notices.scientificId`, `notices.sortOrderAppendedCategory` and `notices.clearOnEmptyStored`.
- **12 variant messages**, each with `=0`, `=1` and a final all-`*` variant: `export.scope` (3x3 on `categories` and `questions`), `export.imagesOmitted`, `export.doneImages`, `summary.absent`, `notices.categoryPublishes`, `acknowledge.label`, `commit.reasonErrors`, `commit.stale`, `result.created`, `result.updated`, `result.draftCategories` and `result.drafts`.
- **Clear token:** `{token}` appears in `notices.emptyOverStored`, `notices.clearOnEmptyStored` and `issues.near_clear_token` in every locale, and no message contains `#CLEAR`.
- **No non-English string equals its English one**, so the allowlist was not touched. French values that would have equalled English ("Question", "questions") were rephrased.
- **Registered in `project.inlang/settings.json`** before `adminApp.jobs`. `generate:translation-key-type` added 185 `'adminApp.import.*'` lines and nothing else (the diff filter prints 0). `paraglide:compile` exited 0.
- **Gates:**

  | Gate | Result |
  |------|--------|
  | `assert:i18n-catalog-namespaces` | exit 0 (adminApp.* 941) |
  | `vitest run src/lib/i18n` | exit 0, 8 files / 4032 tests |
  | `@openvaa/frontend check` | exit 0, 4502 files, 0 errors, 0 warnings |
  | prettier on the seven files | exit 0 |

- **Native review pending.** The da, et, fi, fr, lb and sv texts are executor drafts awaiting the project's usual native review.
- **No E2E run.** No route, spec or fixture changed and no key is rendered yet (246-01 precedent).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `BODY_SIZE_LIMIT` is `required: false`, not `true`**
- **Found during:** Task 2
- **Issue:** The `taskEnvironment.test.ts` spec requires the list's required entries to be exactly the names the start-up check reports for an empty environment (the four `REQUIRED_ENV` names). Marking it required would fail that spec, and making the server refuse to start without it would be wrong, because adapter-node has a default.
- **Fix:** `required: false`, the same as `HEADERS_TIMEOUT` and `KEEP_ALIVE_TIMEOUT`. Both roots still set it, because the module requires a value for every `value` entry whether or not it is required.
- **Commit:** `cfecd056a`

**2. [Rule 3 - Blocking] `.env.example` gained a `# BODY_SIZE_LIMIT=16M` line**
- **Found during:** Task 2
- **Issue:** The same spec requires every task-list name to appear in the root `.env.example`, live or commented. The file was not in the plan's list.
- **Fix:** A commented entry after `HEADERS_TIMEOUT`.
- **Commit:** `cfecd056a`

**3. [Rule 1 - Bug] The docs row is in its own "Request size" section**
- **Found during:** Task 2
- **Issue:** The table that holds `KEEP_ALIVE_TIMEOUT` opens with "All three are in seconds", which a byte-size row would make false.
- **Fix:** A new section with the same four-column shape.
- **Commit:** `cfecd056a`

**4. [Rule 1 - Bug] Task 3's automated verify command throws on any nested catalogue**
- **Found during:** Task 3
- **Issue:** Its `keys` helper returns a joined string, so the recursive `keys(v).map` raises a TypeError on any nested object, and the plan requires a nested catalogue.
- **Fix:** I ran the same checks with the helper returning an array that is joined only at the top level. It exits 0 with 38 codes covered and 185 keys. The plan file was not edited.

**5. [Recorded] multi-tenant collision has moved**
- **Found during:** Task 1
- **Issue:** `origin/feat/multi-tenant-foundations` was force-updated (`4a95dcd7c` to `68e4de9e2`) and rebased onto `f297d2c68` (246-18). The 00029–00032 / pgTAP 80–89 collision that 246-18 recorded is gone. The branch now appends `00038`–`00041` and pgTAP `84`–`94`. HEAD's `00038` (246 review fix `b8bae6cd5`) already collides with its `00038`, and this phase's `00039` / `84` add to the same overlap.
- **Fix:** None in this plan. Per the plan, `00039` / `84` are taken because they are free on HEAD, and the collision is recorded in `247-numbers.md` as an operator merge-order item. 247-16 re-checks it.

**6. [Recorded] STATE.md was dirty at start**
- **Issue:** The orchestrator's "Phase 247 execution started" update was uncommitted in the working tree when this plan began.
- **Fix:** Task 1 edits STATE.md anyway, so the update was committed with Task 1 rather than treated as a checkpoint.

## E2E

None in this plan, as the plan specifies. Task 1 makes no tree change, Task 2's limit is not read by the Vite dev server the suite runs against, and Task 3 renders nothing yet. Project test-count deltas against `246-full` are 0 in every project, with no title changes.

## Known Stubs

None. The catalogue keys are intentionally unrendered until 247-09 onward.

## Threat Flags

None beyond the plan's register. T-247-01 (the 16M limit) is accepted as planned, and T-247-03 and T-247-04 are mitigated by the number check and the rebound scripts.

## Self-Check: PASSED

- All 8 Task 1 files, the 7 catalogue files and the 3 modified infra files exist (checked with `test -f`).
- Commits `3617e103f`, `cfecd056a` and `785d470ae` are in `git log` and on `origin/feat/admin-content-editing`.
