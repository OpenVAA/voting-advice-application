# Roadmap: v2.28 Admin App — Shared Components, Tables and Layout

Branch `claude/project-thread-h0zeo4`, with the new `Input` (#1034) merged in. Migration number taken here: 00107.

| Phase | Goal | Requirements |
|---|---|---|
| 340 Page and save bar | Every page has the new layout, tools and save bar | PAGE-01/02, SAVE-01, IND-01 |
| 341 Table | Every list sorts, filters, selects and acts the new way | TAB-01–05 |
| 342 Questions table | One table with categories, dragging, moving, duplicating | QST-01–04, TAB-06 |
| 343 Fields and choices | The shared Input in the Admin forms, the choice table, the value rule | FLD-01, CHO-01–04 |
| 344 Close | Remaining pages, downstream pages, E2E, accessibility, pictures for the operator's checks | GEN-01, A11Y-01 |

Each phase's plan and what was done are in `phases/<nr>/PLAN.md`. Tests: a plan runs the unit tests it touches; a phase its targeted E2E; the milestone the full suite.
