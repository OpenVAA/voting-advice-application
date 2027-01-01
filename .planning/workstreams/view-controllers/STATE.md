---
milestone: v2.30
milestone_name: View Controllers and Commands
workstream: view-controllers
status: building
current_phase: 370
last_updated: "2027-01-01"
---

# State

- Asked by the operator 2027-01-01 17:17 Helsinki, after spike 057 (steps 1 to 7, tip 868c6b7d5 on `claude/project-thread-jbgoge`).
- Planned the same day: requirements and roadmap, phases 370 to 381. Nothing built.
- The operator chose on 2027-01-01 (decision card): everything of the spike, short ids included. Phases are 370 to 381.
- The build runs in its own thread on `claude/project-thread-ibc32z`, from `akita-ship-wip` b531c6069 (2027-01-01); the spike stays on `claude/project-thread-jbgoge` as the reference. One draft PR against `akita-ship-wip`; nothing merges without the operator's word.
- Phase 370 built 2027-01-01: `#lib/flow` (types, `showsAsked`, `availabilityOf`, `followForwards`, `localTransport` with `refuse`), the guard `_guards/view-controllers-guard.test.ts` (two lists that only shrink: loads that redirect, pages that move with `goto`), and `phases/370-shared-ground/370-FACTS.md`.

## Agreements with other workstreams

- `sign-in-protection` (2027-01-01): the contestant second factor is one more entry of `CONTESTANT_GATES` with its view in `GATE_VIEWS`; sign-in limits and CAPTCHA are on the forms. No new route or redirect. Turning a factor on or off is on the shared "Your settings" page.
- `admin-components` (2027-01-01, a plan that may shift): the root server load hands down one fact `preview` (`null`, or `{ by, entity? }`); a closed app becomes "closed and no preview". The controllers read `preview !== null`.
- The loop fix for a user's only entity is its own thread and PR; phase 371 lands after it.
