---
gsd_state_version: 1.0
milestone: v2.28.1
milestone_name: Admin App — second round
current_phase: 369
status: phase 369 closed; pull request open; migration numbering awaits the operator
last_updated: "2027-01-02T00:05:00.000Z"
progress:
  total_phases: 10
  completed_phases: 8
---

# Project State

See `REQUIREMENTS.md`, `ROADMAP.md` and `CHOICES.md` beside this file. Go-ahead: operator, 2026-12-29 22:34 ("good to go. Start planning and executing").

All five phases are built. Phase 344 closed 2026-12-30: full browser suite 1,465 passed, 0 failed (at the commit before a documentation-only one); unit tests, types, lint and the gates pass. Next: the operator's checks, then the pull requests against `akita-ship-wip`.

v2.28.1 (2027-01-01): the operator accepted spike 058 as the plan, upstream first. Phases 360 (merge of `akita-ship-wip`) and 361 (shared kit) are built; phase 362 (pages) is next and also moves each page's fields to the shared `Input`; see the second table of `ROADMAP.md` and `phases/361/PLAN.md`.

2027-01-01 late: phases 362 (pages), 363 (settings on one page) and 364 (setup as steps of Getting started, picture tools) are built; each has its `phases/36x/PLAN.md`. Next: phase 365 (Your settings, account and service-admin views). Next free migration: 00118.
2027-01-01 night: phase 365 (Your settings shared with the Contestant App, the project chooser) is built; `phases/365/PLAN.md`. The account and service-administrator pages stay downstream. Next: phase 366 (closed apps and the Preview button; write to the view-controller thread first). Next free migration: 00119.
2027-01-02: phase 366 (closed apps open to administrators and editors, also under maintenance; the Preview button; `/preview`) is built; `phases/366/PLAN.md`. No migration. Next: phase 367 (test candidates, `is_test`). Next free migration: 00119.

2027-01-02: phase 367 (test candidates and parties, `is_test`, the page `/admin/try`) is built; `phases/367/PLAN.md`. Migration 00119. Next: phase 368 (preview links, test accounts, the plan feature keyword). Next free migration: 00120.
