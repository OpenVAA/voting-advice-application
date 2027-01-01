---
milestone: v2.30
milestone_name: View Controllers and Commands
workstream: view-controllers
status: planned
current_phase: 370
last_updated: "2027-01-01"
---

# State

- Asked by the operator 2027-01-01 17:17 Helsinki, after spike 057 (steps 1 to 7, tip 868c6b7d5 on `claude/project-thread-jbgoge`).
- Planned the same day: requirements and roadmap, phases 370 to 379. Nothing built.
- Open with the operator: which parts of the spike the milestone takes (selection out of the address, server rendering; short ids proposed for later), and where the spike's branch is kept once the build starts from `akita-ship-wip`.

## Agreements with other workstreams

- `sign-in-protection` (2027-01-01): the contestant second factor is one more entry of `CONTESTANT_GATES` with its view in `GATE_VIEWS`; sign-in limits and CAPTCHA are on the forms. No new route or redirect. Turning a factor on or off is on the shared "Your settings" page.
- `admin-components` (2027-01-01, a plan that may shift): the root server load hands down one fact `preview` (`null`, or `{ by, entity? }`); a closed app becomes "closed and no preview". The controllers read `preview !== null`.
- The loop fix for a user's only entity is its own thread and PR; phase 371 lands after it.
