---
phase: 243-question-integrity-guards
plan: 02
subsystem: database
tags: [skills, documentation, migration-numbering, e2e, full-run]
requires: [243-01]
provides:
  - "Database skill describing the guarded schema: OV012, OV007 widened to enforce_row_version on questions and categories (exact updated_at string, A2 open for 245), two triggers, four functions, the count RPC's gate"
  - "Pending todo: multiple-choice answer bounds at write time (operator decision)"
  - "Number re-check: 00028, 79, OV012 free on v2.20 and v2.18; no clash with Phase 244"
  - "243-full: 1028/1028 at ee1234fa1, the new last full run on record"
affects: [244, 245, 246, 247, 248]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/todos/pending/2026-12-13-multiple-choice-answer-bounds-at-write.md
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-02-number-recheck.md
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-02-full-run.md
  modified:
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-applied-versions.txt
key-decisions:
  - "243-full (1028/1028 at ee1234fa1, /home/user/wt-243/tests/e2e-runs/243-full) is the new last full run on record"
  - "Migration 00028, pgTAP 79 and OV012 are free on v2.20 (91aabba8c) and v2.18 (c70cfd001); nothing of 243's renumbers at merge"
requirements-completed: [MODEL-05, MODEL-06]
duration: 64min
completed: 2026-12-13
---

# Phase 243 Plan 02: Skill listings, number re-check and the phase's full run Summary

**The database skill now describes the four question integrity guards and the answer-count RPC as committed, the deferred multiple-choice write-time bound check is a pending todo, `00028`/`79`/`OV012` are confirmed free on v2.20 and v2.18 and distinct from Phase 244's numbers, and the phase closes on `243-full`: 1028/1028, equal to `242-full` in every project and title.**

## Performance

- **Started:** 2026-12-13T10:01Z
- **Completed:** 2026-12-13T11:05Z (about 64 min, 50 of them the full run including the wait for the stack lock)
- **Tasks:** 3
- **Files:** 7 (3 skill files, 1 todo, 3 evidence files)

## Task Commits

1. **Task 1: database-skill listings; todo** — `eab996fed` `docs(243-02): database skill listings for question integrity guards; todo for multiple-choice answer bounds at write`
2. **Task 2: number re-check** — `ee1234fa1` `docs(243-02): migration-number and refusal-code re-check`
3. **Task 3: full run** — `15645c79d` `docs(243-02): phase 243 full E2E run`

All three are pushed to `origin/feat/admin-content-editing` (no rebase conflicts).

## Skill listings changed

- `SKILL.md`:
  - Refusal codes: `OV007` widened from "the entity row" to "the row" and names the trigger `enforce_row_version` on `questions` and `question_categories`. The entry covers BEFORE UPDATE OF updated_at, sorting before `set_updated_at`, NULL giving 22023, and writers that leave `updated_at` out going unchecked (`bulk_import`, `merge_question_custom_data`). It also covers the exact-string rule: a version passed through a JavaScript `Date` gives a false OV007. It marks A2 as open, for Phase 245 to check with one call. `OV012` is added.
  - Schema Conventions § 3: the edit protection now covers ranking and multiple-choice bounds (OV012). It also gains a bullet on the multiple-choice "newly broken" rule, which notes that answers are not bound-checked at write time and links the todo, and a bullet on category tenancy (`validate_question_category_project`, 23514).
  - § 8: the two new triggers.
  - Backend Overview pgTAP line re-measured.
  - "Updated 2026-12-13 (Phase 243, plan 243-02)" entry ending "No other count was re-measured."
- `schema-reference.md`:
  - A questions-section note on tenancy and the version.
  - The `custom_data` paragraph: bound edits now give OV012.
  - Three Triggers rows: `validate_question_category_project` ×2 and `enforce_row_version`.
  - Function rows for `multiple_choice_selection_fits`, `validate_question_category_project`, `enforce_row_version` and `admin_question_answer_counts`. The `admin_question_answer_counts` row says an "answer entry" (an empty array included) counts, unlike `isAnswered`, and that A4 is open for the operator.
  - The `validate_question_type_change` row now covers the multiple-choice arm and OV012.
- `rls-policy-map.md`: `admin_question_answer_counts` beside `admin_get_entity_user_data`. The entry gives its gate `(SELECT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false))`, evaluated once with no row otherwise. It explains why INVOKER is enough: every `project.edit_questions` holder also holds `project.read_entities` (the matrix rows are identical). It also covers the answer-entry count and A4.

243-01's deviations are reflected where they touch the skill. An empty or non-array selection never refuses (deviation 1), which is in § 3 and the function row. Deviations 2–4 (nullability script, `database.ts` generation, the assertion count) are tooling, so no skill statement changed for them.

### Counts re-measured (Task 1, 2026-12-13)

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 87, 86 with a plan (`00-helpers` without) | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" …` |
| planned assertions | 3947 | `grep -h -E "^  plan \(" … `, summed with `bc` |
| pgTAP lines | 82,451 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 28, 28 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; `yarn assert:migrations-frozen` census line |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

## Todo

`.planning/todos/pending/2026-12-13-multiple-choice-answer-bounds-at-write.md`. `validate_answer_value`'s `multipleChoiceCategorical` branch checks no selection count, and 16 of 327 answers on `seed_q_025` fall outside the bounds. Fixing it means dev-seed's `pickMultipleChoiceIds` and `mapMultiCategorical` must respect the bounds first, and the contract changes for every answer writer. That is an operator decision.

## Re-check verdicts (evidence/243-02-number-recheck.md)

| Number | v2.20 `91aabba8c` | v2.18 `c70cfd001` | this branch beside 244 |
|---|---|---|---|
| `00028` | free (last `00026`) | free (last `00027`) | 243's only; 244 uses `00029` (uncommitted in wt-244 at check time) |
| `79` | free (highest `77`) | free (highest `75`) | 243's only; 244 committed `80` |
| `OV012` | free (highest `OV010`) | free (highest `OV010`) | 243's only; no `OV013` yet |

No 243 commit touched a fixture: the query printed no file. The known v2.18 `00026`/`00027` collision is carried, not caused here.

## Full run: 243-full

- Path: `/home/user/wt-243/tests/e2e-runs/243-full`. HEAD tested: `ee1234fa1a34d4c07b0573a9dca8aa78cca9a8fb`.
- Hold: `yarn db:reset`, then the gate line `2026-12-13T10:09:02Z ee1234fa1 243-full has:00028 … verdict=ok` (versions 00001–00028), then the wrapper.
- Wrapper exit 0, not void. 1028 passed (48.4 min): failed 0, flaky 0, skipped 0, didNotRun 0.
- Expected total, written before the run: 1028 = `242-full` 1028 + deltas 0. The deltas cover 243-01, 243-02, 241-01…04 and 244-01; `git diff 32d4a3a23..HEAD -- tests/` is empty. **Met.**
- Reconciliation: 138 projects in both runs. 0 projects differ in any count; only `durationMs` differs. Titles: 1028 vs 1028, 0 added and 0 removed.
- **`243-full` is the new last full run on record** (1028/1028 at `ee1234fa1`). The orchestrator records it in STATE.md; this plan did not touch STATE.md or ROADMAP.md.

## Deviations from Plan

None. The plan ran as written. The only judgement call was the A2/`Date` wording in OV007, phrased so that one line carries both `OV007` and `Date` as the plan's grep requires.

## Issues Encountered

The full-run hold waited about 1 min for the shared stack lock. The PostHog proxy refusals in the log (eu.i.posthog.com 403) are outbound analytics calls from the dev server; they affected no test.

## Known Stubs

None.

## Next Phase Readiness

- Phase 245: send the exact `updated_at` string, check A2 with one call, and map OV007 → `changed` and OV012 → stored answers would break.
- Phase 244: lands `00029` / `80` on top of `00028`; the manifest order is to be kept.
- Operator: A4 (the answer-count semantics) and the multiple-choice write-time todo.

## Self-Check: PASSED

- FOUND: .claude/skills/database/SKILL.md (OV012, enforce_row_version, A2, Phase 243)
- FOUND: .planning/todos/pending/2026-12-13-multiple-choice-answer-bounds-at-write.md
- FOUND: evidence/243-02-number-recheck.md, evidence/243-02-full-run.md
- FOUND on origin/feat/admin-content-editing: eab996fed, ee1234fa1, 15645c79d
- FOUND: tests/e2e-runs/243-full/wrapper-exit = 0, summary.json counts 1028/1028
