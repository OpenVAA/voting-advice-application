---
gsd_state_version: "1.0"
milestone: v2.19
milestone_name: Preference-Order Question Type
status: planning
stopped_at: Phases 211-213 planned and plan-checked; nothing executed; awaiting operator review
last_updated: "2026-12-09T19:58:28.000Z"
last_activity: 2026-12-09 -- roadmap created, 6 phases (211-216) in 4 waves, 25/25 requirements mapped
progress:
  total_phases: 6
  completed_phases: 0
  total_plans: 9
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: `.planning/workstreams/preference-order/REQUIREMENTS.md` (defined 2026-12-09) and `ROADMAP.md` in the same directory. `.planning/PROJECT.md` has no v2.19 section yet.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 211 — Ranking Answers in the Data Model and Matching

## Current Position

Phase: 211 of 211-216 (Ranking Answers in the Data Model and Matching)
Plan: 211-01 of 4 (not started)
Status: Ready to execute (after operator review of the 211-213 discussion points)
Last activity: 2026-12-09 — Phases 211 (4 plans), 212 (2), 213 (3) researched, planned and plan-checked

Progress: [░░░░░░░░░░] 0%

## Progress

**Phases Complete:** 0 of 6
**Current Plan:** N/A
**Last full run on record:** `tests/e2e-runs/206-full`, 1018/1018 at `d8666e2dd` (v2.18 Phase 206's closing run), the last full run in this branch's history. It is the baseline for Phase 211's deltas.

## Performance Metrics

**Velocity:**
- Total plans completed: 0

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

## Accumulated Context

### Roadmap Evolution

- 2026-12-09: roadmap created, Phases 211-216. Waves: A 211; B 212, 213; C 214, 215; D 216.

### Decisions

- Phase numbering starts at 211 (210 is the highest phase in any workstream, v2.18's).
- The base E2E dataset and the demo template gain ranking questions only in Phase 216 (DEV-01), once both apps can answer the type; until then phases prove their behaviour with unit and component tests and targeted runs of existing projects. DEV-02's specs and INPUT-05's route-level axe scan and VoiceOver walk sit in Phase 216 for the same reason.
- Phase 213 owns the ranking branch of `OpinionQuestionInput` (shared by the contestant's opinion pages and the voter's flow) and the ranking kind of `QuestionInput`, so Phases 214 and 215 run in parallel without editing the same file.
- MATCH-05 (Borda imputation in `apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts`) sits in Phase 211 as a unit-tested pure function; its effect in the results is observed in Phase 215.
- Every phase closes on one full-suite run (CLAUDE.md); phases of one wave make their closing runs one after the other on the shared stack. Phase 216's run closes the milestone.
- 2026-12-09 (orchestrator, operator away): the discussion points for 211-213 (`v2.19-211-213-DISCUSSION-POINTS.md`) were applied as their ★ recommended options; the operator may overrule any tomorrow, which re-plans the affected phase. Research clarifications are recorded as later D-numbers in each CONTEXT (211 D-14..D-17, 212 D-11..D-14, 213 D-16..D-20).
- 2026-12-09: wave B executes serially on this host — 211, then 212, then 213 (212 closes with its SUMMARY and full run before 213-01 starts), so no phase's builds or E2E runs overlap another's; each closing full run is judged against the previous phase's.

### Pending Todos

- [2026-11-28] [frontend] Implement preference-order (ranked) question type — `.planning/todos/pending/2026-11-28-preference-order-question-type.md` — the milestone's source todo (GitHub issue #98); closed at milestone end.

### Blockers/Concerns

- Two code changes since `206-full` have no full run: the tracked spike route `apps/frontend/src/routes/spike/preference-order/` and the move icons in `SelectMultiplePart` and `MultipleTextPart` (`7456f4d03`). Phase 211's closing run is the first to cover them; Phase 215 removes the spike route.
- Phase 216 needs the operator once, at its end: the VoiceOver walk on macOS and iOS (INPUT-05).

## Deferred Items

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| *(none)* | | | | |

## Session Continuity

Last session: 2026-12-09 19:58
Stopped at: Phases 211-213 planned; next is `/gsd-execute-phase 211 --ws=preference-order` once the operator has reviewed the discussion points
Resume file: None
