---
gsd_state_version: 1.0
milestone: v2.19
milestone_name: Preference-Order Question Type
current_plan: 1
status: ready_to_plan
stopped_at: Phase 215 complete (2/2) — ready to discuss Phase 216
last_updated: 2026-12-11T06:00:35.280Z
last_activity: 2026-12-11
progress:
  total_phases: 6
  completed_phases: 5
  total_plans: 13
  completed_plans: 13
  percent: 83
---

# Project State

## Project Reference

See: `.planning/workstreams/preference-order/REQUIREMENTS.md` (defined 2026-12-09) and `ROADMAP.md` in the same directory. `.planning/PROJECT.md` has no v2.19 section yet.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 216 — ranking questions end to end — seed data, specs, sign off and docs

## Current Position

Phase: 216
Plan: 2 of 2
Status: Ready to plan
Last activity: 2026-12-11

Progress: [██████████] 100%

## Progress

**Phases Complete:** 0 of 6
**Current Plan:** Not started
**Last full run on record:** `tests/e2e-runs/215-full`, 1018/1018 at `f798cb43a` (Phase 215's closing run, made after its review fixes). It is the baseline the next phase's closing run is judged against.

## Performance Metrics

**Velocity:**

- Total plans completed: 13

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 211 | 4 | - | - |
| Phase 212 P01 | 55min | 3 tasks | 18 files |
| Phase 212 P02 | 85min | 3 tasks | 10 files |
| 212 | 2 | - | - |
| Phase 213 P01 | 67min | 3 tasks | 8 files |
| Phase 213 P02 | 75min | 4 tasks | 26 files |
| Phase 213 P03 | 155min | 3 tasks | 30 files |
| 213 | 3 | - | - |
| 214 | 2 | - | - |
| Phase 215 P01 | 28min | 3 tasks | 24 files |
| Phase 215 P02 | 300min | 4 tasks | 10 files |
| 215 | 2 | - | - |

## Accumulated Context

| Phase 211 P01 | 10 min | 2 tasks | 3 files |
| Phase 211 P02 | 60 min | 3 tasks | 22 files |
| Phase 211 P03 | 25 min | 3 tasks | 9 files |
| Phase 211 P04 | 75min | 3 tasks | 15 files |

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
- [Phase 211]: 211-01: core barrel exports preferenceOrder in alphabetical position (after missingValue.type), as simple-import-sort/exports requires
- [Phase 211]: 211-02: PreferenceOrderQuestion bounds reach only isAnswered via getEffectiveRankingBounds; isMultipleChoiceQuestion stays categorical-only, isChoiceQuestion includes rankings
- [Phase 211]: 211-03: the matching reference filter drops a question whose voter answer normalises to all-missing; normalizeValue errors propagate and partly missing vectors still throw
- [Phase 211]: 211-03: RankedPreferenceQuestion rejects unknown, repeated and non-string ids before delegating to normalizePreferenceOrder
- [Phase 211]: 211-04: party ranking imputation is a bucket-average Borda count (unranked share the mean of remaining positions, ties by choice order, truncated to effectiveMax)
- [Phase 211]: review WR-01 operator ruling (2026-12-10): the imputed party ranking is the partial order the Borda scores support. It ends before the first tie and before choices scoring no more than an unranked choice; ties are never broken by choice order, and a tie at the top imputes nothing
- [Phase 211]: 211-04: /spike/preference-order listed in PAGES_WITHOUT_PAGEVIEW; remove the entry with the route
- [Phase 212]: 212-02: the Supabase provider lifts numeric custom_data.min/max onto number and preferenceOrder rows; dev-seed's rankingBoundsOf delegates to getEffectiveRankingBounds of @openvaa/data
- [Phase 213]: 213-01: OrderedSelection lives in apps/frontend/src/lib/utils; Input's select-multiple holds no selection arrays of its own
- [Phase 213]: 213-01: max refuses add on every path (append and drop index), addAll fills only up to max, full is false with no max, clear() ignores removable
- [Phase 213]: 213-01: the spike source was already stashed in .planning/spikes/044-preference-order-demo/source; the class moved from there, so 213-02 has no spike route left to trim
- [Phase 213]: 213-03: Input's ranking kind renders RankingInput directly (not a part under ./parts), held as focusablePart for focus()
- [Phase 213]: 213-03: OpinionQuestionInput labels the ranking by question.shortName and drives it from a per-question currentRanking, never from answer; valid from isAnswered({ value }) assigned before onChange
- [Phase 213]: 213-03: the exhaustive top-k matching unit test carries an explicit 30 s timeout (6.8 s under the parallel yarn test:unit)
- [Phase 213]: 213-03: tests/e2e-runs/213-full (1018/1018 at f8431f4b7) is the last full run on record, the baseline for Phases 214 and 215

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

Last session: 2026-12-11T05:59:03.925Z
Stopped at: Completed 215-02-PLAN.md
Resume file: None
