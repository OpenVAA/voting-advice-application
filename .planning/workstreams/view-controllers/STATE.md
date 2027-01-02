---
milestone: v2.30
milestone_name: View Controllers and Commands
workstream: view-controllers
status: built, waiting for the operator's review
current_phase: 381
last_updated: "2027-01-02"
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
- Phase 373 built 2027-01-01 (10eb2d768): see `phases/373-voter-app-controller/373-SUMMARY.md`. Browser on that commit: `voter-journey` 5 of 5, `voter-results-redraw` 7 of 7, `perm-startfromcg` with its whole chain 675 of 675 (every project before the settings chain), `perm-optional-features` with its whole chain 895 of 895 (the front page, all nominations hidden and the voter tools among them). `perm-closed-project` is left to the close.
- Browser runs in the cloud: a `perm-*` project runs only with its chain (each setup replaces the settings row; `--no-deps` leaves the setting unset and the run says nothing). `perm-startfromcg` is 675 tests (about 50 minutes), `perm-optional-features` 895, `perm-closed-project` 1,468, which is nearly the full suite and is left to the close. A background command is stopped after its time limit: give a long run the longest one.
- Choices made for the operator in 373, his to overrule: see the summary.

## Agreements with other workstreams

- `sign-in-protection` (2027-01-01): the contestant second factor is one more entry of `CONTESTANT_GATES` with its view in `GATE_VIEWS`; sign-in limits and CAPTCHA are on the forms. No new route or redirect. Turning a factor on or off is on the shared "Your settings" page.
- `admin-components` (2027-01-01, a plan that may shift): the root server load hands down one fact `preview` (`null`, or `{ by, entity? }`); a closed app becomes "closed and no preview". The controllers read `preview !== null`.
- The loop fix for a user's only entity (PR 1050) is merged and taken in.
- Confirmed again at the start of the build (2027-01-01): `sign-in-protection` changes `routes/contestant/(protected)/+layout.server.ts` in PR 1048 (whoever lands second merges the other's change; the gated load returns `secondFactorEnrolled` too, which must reach the gate's view); `admin-components` will change `routes/+layout.server.ts`, `hooks.server.ts`, the actAs line of `routes/contestant/+layout.svelte`, the projectClosed line of `routes/(voters)/+layout.svelte`, `lib/auth/actAs.ts` and the two apps' Layout components in its phases 366 to 368, and the Contestant App's settings page in its phase 365, and writes before it starts.
- `admin-components` phase 366 (2027-01-01, on h0zeo4): the fact is `page.data.preview = { by: 'grant', voterAppOpen, adminHref } | null`, with `previewReason(preview, app, appSettings)` in `#lib/preview/preview.ts`; the root layout lets a previewer past maintenance and mounts `PreviewButton`. `routes/contestant/+layout.svelte` calls `isAdminSignInPage(...)` from `#lib/routes/index.ts`: keep that condition if the contestant flow takes over the closed branch. Told it: both controllers read `page.data.preview` once it is on `akita-ship-wip`; this workstream leaves the root layout files alone until phase 377 and writes first.

- 2027-01-02, from the SaaS/Admin thread (h0zeo4, 2751dad56): `page.data.preview` has two shapes, `{ by: 'grant', voterAppOpen, adminHref }` and `{ by: 'link', voterAppOpen }` (cookie `openvaa-preview`, `lib/preview/preview.ts`); `previewReason` treats both alike. No `by: 'testAccount'`. Read it as one `preview` fact in both controllers when it reaches akita-ship-wip.

- 2027-01-02: phase 374 closed (selection kept in the cookie `openvaa-voter-selection`, shared-link notice). Summary and the choices made for the operator: `phases/374-selection-out-of-the-address/374-SUMMARY.md`. Next: 375 (screens from one table); 372 part 2 still waits for PR 1048.
- 2027-01-02: phase 375 part 1 built (one host, one table, screens under `lib/voterFlow/screens`; f18158189). Summary and choices: `phases/375-voter-app-screens-from-one-table/375-01-SUMMARY.md`. Parts 2 (question state) and 3 (results' place) follow.
- 2027-01-02: phase 375 part 2 built (the question from parts over `flow.question`; bc9eea1cb). Summary and choices: `phases/375-voter-app-screens-from-one-table/375-02-SUMMARY.md`. Part 3 (results' place) follows.
- 2027-01-02: phase 375 closed (the results' place, e8b489db4). Summary and choices: `phases/375-voter-app-screens-from-one-table/375-03-SUMMARY.md`. Next: 376 (voter Commands and port).
- 2027-01-02: phases 376 to 380 closed; summaries and choices under `phases/`. Left: 381 (the full browser suite, the visual project, the audit) and 372 part 2.
- 2027-01-02: PR 1048 taken in from `akita-ship-wip` (a57fbb87e); the short ids' migration is now `00122`. Phase 372 closed: `phases/372-contestant-app-commands/372-02-SUMMARY.md`. Of PR 1051 and PR 1052, the one that lands second renumbers its migrations and joins `get_nominations`.
- 2027-01-02: PR 1052 now holds migrations `00122` to `00130`. If it lands first, this branch's `00122_short_ids` becomes `00131`.
- 2027-01-02: phase 381 closed: `phases/381-close/381-SUMMARY.md` and `v2.30-MILESTONE-AUDIT.md`. Left: CCON-07, once PR 1052 is on `akita-ship-wip`.
