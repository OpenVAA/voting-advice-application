---
gsd_state_version: 1.0
milestone: v2.28.1
milestone_name: Admin App — second round
current_phase: 362
status: executing
last_updated: "2027-01-01T14:30:00.000Z"
progress:
  total_phases: 10
  completed_phases: 2
---

# Project State

See `REQUIREMENTS.md`, `ROADMAP.md` and `CHOICES.md` beside this file. Go-ahead: operator, 2026-12-29 22:34 ("good to go. Start planning and executing").

All five phases are built. Phase 344 closed 2026-12-30: full browser suite 1,465 passed, 0 failed (at the commit before a documentation-only one); unit tests, types, lint and the gates pass. Next: the operator's checks, then the pull requests against `akita-ship-wip`.

v2.28.1 (2027-01-01): the operator accepted spike 058 as the plan, upstream first. Phases 360 (merge of `akita-ship-wip`) and 361 (shared kit) are built; phase 362 (pages) is next and also moves each page's fields to the shared `Input`; see the second table of `ROADMAP.md` and `phases/361/PLAN.md`.
