---
milestone: v2.30
milestone_name: View Controllers and Commands
workstream: view-controllers
status: building
current_phase: 373
last_updated: "2027-01-01"
---

# State

- Asked by the operator 2027-01-01 17:17 Helsinki, after spike 057 (steps 1 to 7, tip 868c6b7d5 on `claude/project-thread-jbgoge`).
- Planned the same day: requirements and roadmap, phases 370 to 381. Nothing built.
- The operator chose on 2027-01-01 (decision card): everything of the spike, short ids included. Phases are 370 to 381.
- The build runs in its own thread on `claude/project-thread-ibc32z`, from `akita-ship-wip` b531c6069 (2027-01-01); the spike stays on `claude/project-thread-jbgoge` as the reference. One draft PR against `akita-ship-wip`; nothing merges without the operator's word.
- Phase 370 built 2027-01-01: `#lib/flow` (types, `showsAsked`, `availabilityOf`, `followForwards`, `localTransport` with `refuse`), the guard `_guards/view-controllers-guard.test.ts` (two lists that only shrink: loads that redirect, pages that move with `goto`), and `phases/370-shared-ground/370-FACTS.md`.
- Phase 371 built 2027-01-01: see `phases/371-contestant-app-controller/371-SUMMARY.md`. Browser projects on the final code: `contestant-journey` 7 of 7, `contestant-code-registration` 8 of 8; `contestant-entity-selection` 58 of 58 before the flow moved onto the context. CCON-07 (closed app, `preview`) waits for `admin-components` 366 to 368.
- Choices made for the operator, his to overrule: the Contestant App's menu keeps reading the task state (371-02).
- Phase 372 is split: moves, the port and the guard now; the sign-in, registration and password Commands after PR 1048 (`sign-in-protection`) lands, which changes those calls.
- Phase 372, plan 01 built 2027-01-01: see `phases/372-contestant-app-commands/372-01-SUMMARY.md`. Plan 02 waits for PR 1048.
- Phase 373 started 2027-01-01 (the coordinator knows of no thread changing the Voter App's loads and layouts). Its shape: the pure controller first (`lib/voterFlow`), then the loads, the layouts, the menu and the buttons that continue ask it. No visible change: a step of the selection shown in place of a located view is still reached by a redirect with `next=` until phase 374 takes the selection out of the address; the results' place (tabs, drawer) stays with its loads until phase 375.

## Agreements with other workstreams

- `sign-in-protection` (2027-01-01): the contestant second factor is one more entry of `CONTESTANT_GATES` with its view in `GATE_VIEWS`; sign-in limits and CAPTCHA are on the forms. No new route or redirect. Turning a factor on or off is on the shared "Your settings" page.
- `admin-components` (2027-01-01, a plan that may shift): the root server load hands down one fact `preview` (`null`, or `{ by, entity? }`); a closed app becomes "closed and no preview". The controllers read `preview !== null`.
- The loop fix for a user's only entity (PR 1050) is merged and taken in.
- Confirmed again at the start of the build (2027-01-01): `sign-in-protection` changes `routes/contestant/(protected)/+layout.server.ts` in PR 1048 (whoever lands second merges the other's change; the gated load returns `secondFactorEnrolled` too, which must reach the gate's view); `admin-components` will change `routes/+layout.server.ts`, `hooks.server.ts`, the actAs line of `routes/contestant/+layout.svelte`, the projectClosed line of `routes/(voters)/+layout.svelte`, `lib/auth/actAs.ts` and the two apps' Layout components in its phases 366 to 368, and the Contestant App's settings page in its phase 365, and writes before it starts.
