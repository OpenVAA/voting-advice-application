# Phase 370: the facts other workstreams own

A view controller never copies a rule another workstream owns. It is given the rule's answer as a fact, read in one place. This is the list; a change to an owner's rule then needs no change to a controller.

| Fact | Owner | Where the rule lives | The one place this workstream reads it | What the controller is given |
| --- | --- | --- | --- | --- |
| The first gate a signed-in contestant must pass | `sign-in-protection` (password and second factor), Contestant App (identity provider, terms of use) | `CONTESTANT_GATES` in `apps/frontend/src/lib/contestant/gates/gates.ts`, decided by `firstNeededGate` of `#lib/auth/gates`; its view in `GATE_VIEWS` (`gateViews.ts`) | the protected layout's server load, `routes/contestant/(protected)/+layout.server.ts` | `gate: string \| null`, an opaque id. A gate added to the list is shown with no change to the controller. |
| Sign-in limits and CAPTCHA | `sign-in-protection` | on the sign-in forms and their Commands | nowhere: they are not conditions of a view | nothing |
| `preview` (who may enter a closed app: by grant, as a test account, by link) | `admin-components` (SaaS thread, phases 366 to 368 on `claude/project-thread-h0zeo4`; not on `akita-ship-wip` yet) | the root server load | the root layout data, once it lands | `preview !== null` as "may enter a closed app". Until it lands the layouts' present checks stay (`page.data.actAs` in `routes/contestant/+layout.svelte`). |
| The Voter App is closed | settings (`projectClosed`, set by the data adapter) | `appSettings.projectClosed` | the voter facts builder | `settings.projectClosed`; closed becomes "closed and no preview" when `preview` lands |
| The Contestant App is closed | settings (`access.contestantApp`) | `appSettings.access.contestantApp`, and `contestantLock` in `#lib/auth/actAs.ts` for an administrator acting as an entity | the contestant facts builder | `closed: boolean`, with the same `preview` rule |
| Maintenance of the whole deployment | settings (`access.underMaintenance`) | `routes/+layout.svelte`, above both apps | nowhere: it is decided before either app is drawn and stays there | nothing |
| What the Voter App keeps about its user, and what clears it | `voter-compare` (closed), `lib/privacy` | `VOTER_DATA` in `apps/frontend/src/lib/privacy/voterData.ts` | phase 374 adds the selection cookie as an item there, with a new `keptIn` value; nothing is kept that is not listed | nothing: the controller reads the selection, not where it is kept |
| Whether the voter has chosen where answers are kept | `lib/privacy` | `answerSavingState.svelte.ts` | the voter facts builder | `answerSavingChosen: boolean` |
| A contestant's next task and what is complete | Contestant App | `#contestant/tasks` (`taskStateOf`) | the contestant controller's `suggest`, and the facts builder for `previewOpen` | the task state as it is |

## Agreed

- `sign-in-protection`, 2027-01-01: the contestant second factor is one more entry of `CONTESTANT_GATES`; no new route or redirect.
- `admin-components`, 2027-01-01: one fact `preview` from the root server load; a plan that may shift.
- `voter-compare`, 2027-01-01: the workstream is closed; phase 374 adds to `VOTER_DATA` and chooses what clears the selection cookie.

The list was sent to the two open threads again on 2027-01-01 at the start of the build; their answers are recorded in STATE.md.
