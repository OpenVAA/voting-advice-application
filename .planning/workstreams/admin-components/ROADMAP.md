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

# Roadmap: v2.28.1 Admin App — second round

The operator's second round (spike 058, `.planning/spikes/058-admin-uat-round-two/`: `README.md` holds every ruling, `BUILD-OUTLINE.md` the order and the database design). Go-ahead 2027-01-01 14:01 Helsinki: "the plan looks good", upstream changes first. Test candidates and previews are open source and sold through plans (his choice, 14:11). Phases 350–359 belong to the workstream `sign-in-protection`.

| Phase | Goal | Database |
|---|---|---|
| 360 Base | `akita-ship-wip` merged in; its migrations 00107–00112 are 00108–00113 here | None of its own |
| 361 Shared kit | Centred page frame with back link and title icon, one form guard, save bar, section tabs, table additions, the shared `Input` everywhere, switches, radio groups | None |
| 362 Pages | Home and menu in five groups, access badge, Candidates and Parties, one candidate's page, questions, constituencies as one nested table | A question no wider than its category; a command that moves several constituencies |
| 363 Project settings | One page, groups folded, search, one save | None |
| 364 Setup and Getting started | The setup's questions as steps of Getting started, import, "Mark as completed"; picture tools | The mark, per project |
| 365 Your settings, accounts | One settings component for the Admin and Candidate Apps; an account with several projects; the service administrator's views | An administrator deletes their own account, never an account's last |
| 366 Closed apps | Maintenance lets administrators, editors and test accounts in; sign-in on a project's own host; the Preview button | `preview` fact in the root load |
| 367 Test candidates and parties | Try the apps page, many or one at a time, sign in as | `is_test`, read rules, refusals, exclusions |
| 368 Preview links | Make, copy, withdraw; `/preview/<secret>` | `preview_links`, `pre_request` |
| 369 Close | Pull requests against `akita-ship-wip`, full browser suite, pictures | |

Phases 366–368 start in the database, each with its pgTAP tests before any screen, and 367–368 with a measurement on the entity path's benchmark before the screens. Agreed with `sign-in-protection`: it owns the second-factor rule, setting and floor, the Contestant gate and the remove-lost-factor command, and places that button in Your settings after phase 365; its gate skips `is_test` accounts through a helper phase 367 names; whoever lands second renumbers migrations.
