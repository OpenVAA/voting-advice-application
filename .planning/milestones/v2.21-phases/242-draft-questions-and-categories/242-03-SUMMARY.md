---
phase: 242-draft-questions-and-categories
plan: 03
subsystem: docs, testing
tags: [database-skill, e2e, full-run, numbering]
requires:
  - phase: 242-01
    provides: the drafted schema, migration 00027, OV011
  - phase: 242-02
    provides: local adapter draft parity
provides:
  - "database skill listings for draft questions and categories (SKILL.md, extension-patterns.md, rls-policy-map.md, schema-reference.md)"
  - "the v2.20 re-check of 00027 / 78 / OV011"
  - "tests/e2e-runs/242-full, 1028/1028 — the new last full run on record"
affects: [243, 248]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/242-draft-questions-and-categories/evidence/242-03-v2.20-recheck.md
    - .planning/workstreams/admin-content/phases/242-draft-questions-and-categories/evidence/242-03-full-run.md
  modified:
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/extension-patterns.md
    - .claude/skills/database/rls-policy-map.md
    - .claude/skills/database/schema-reference.md
key-decisions:
  - "The full run is judged against 240-full (1028, the latest full run on record, which already contained 242's code), not v2.19-debt-full (1027)"
  - "A second 00027 exists on origin/feat/v2.18-contestant-production (00027_contestant_production_review.sql); recorded for renumbering at merge, not changed"
requirements-completed: [MODEL-01, MODEL-02, MODEL-03, MODEL-04]
completed: 2026-12-13
---

# Phase 242 Plan 03: Skill listings, number re-check, full E2E run Summary

**The database skill describes the drafted schema; `00027`, `78` and `OV011` are free on v2.20 (a `00027` exists on the v2.18 review-stack branch and is recorded); no 242 commit touched a fixture; `242-full` is green, 1028/1028, equal to `240-full` project by project and title by title. `242-full` is the new last full run on record.**

## Task 1 — database skill (`12255afd2`)

- `SKILL.md`: Backend Overview pgTAP line re-measured; Schema Conventions § 3 (answer storage) gains the OV011 refusal; the policy-only helper census is eleven (`'11/0/11'`) with `question_is_draft` beside it; check 9001's five exemptions; the refusal-code list gains `OV011`; Reviewing item 1 names the `draft` exception; a new "Updated 2026-12-12 (Phase 242)" entry.
- `extension-patterns.md`: the no-publication-column sentence names the `draft` exception.
- `rls-policy-map.md`: the same-permission section covers `questions` / `question_categories` with the four policy predicates; the helper table lists both helpers.
- `schema-reference.md`: the `draft` column of both tables and a paragraph on the rule; rows for both helpers and `get_questions`; the `validate_answers_jsonb` row names OV011.

Counts re-measured (commands as written in the SKILL.md entry): pgTAP files 86 (`ls … | wc -l`), 85 with a plan (`grep -L`), planned assertions 3911 (summed), lines 81,264 (`cat … | wc -l`), migrations 27 and manifest 27 (`ls`, `assert:migrations-frozen` census), schema files 35. No other count was re-measured.

## Task 2 — v2.20 re-check and fixtures

`origin/feat/voter-production-readiness` at `b2dbd66c7`: last migration `00026`, no pgTAP file from 78, codes `OV001`–`OV010` → `00027`, `78`, `OV011` all **free**. Outside that check, `origin/feat/v2.18-contestant-production` (`3a1a776fc`) ends at `00027_contestant_production_review.sql` → renumber `00027_question_drafts.sql` at merge if that branch lands first. The fixture query over `146c14b1d..HEAD` printed nothing. Evidence: `evidence/242-03-v2.20-recheck.md`.

## Task 3 — full run

- Expected, written before the run: `240-full` 1028 + 0 (242-01: 0, 242-02: 0, 242-03: 0) = **1028**, skipped 0.
- `tests/e2e-runs/242-full` at `32d4a3a23`: wrapper exit 0, not void, restore ok; total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0; 138 projects, 0 per-project differences and 0 title differences against `240-full`.
- Evidence: `evidence/242-03-full-run.md`.

**`242-full` is the new last full run on record** (for STATE.md).

## Deviations

- Command form: the run used `flock -o /tmp/claude-0/openvaa-stack.lock …` (the stack lock shared with Phase 240's session).
