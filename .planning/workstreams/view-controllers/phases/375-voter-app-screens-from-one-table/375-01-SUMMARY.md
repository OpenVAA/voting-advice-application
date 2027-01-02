# Phase 375, part 1: one host and one table draw every voter view

Built 2027-01-02 (f7f2989f1, f18158189). Requirements: VSCR-01, VSCR-02, VSCR-06; VSCR-05 held.

## Built

- `lib/voterFlow/screens.ts`: `SCREENS`, one entry per `VoterView`: the screen, the frames it is drawn within (outermost first) and whether it is drawn bare, without the app's layout.
- `lib/voterFlow/VoterViewHost.svelte`: mounted once by `routes/(voters)/+layout.svelte`. Draws `SCREENS[flow.resolution.view]` through `ScreenFrames.svelte`; for a located view it mounts `LocatedData` beside the view and draws the loading mark until the controller says nothing is pending. An address that is no voter view gets the route's own page.
- `lib/voterFlow/screens/`: every view's markup, moved from the route files with its tests. Frames: `QuestionsFrame`, `results/ResultsFrame`, `results/ResultsListsFrame`, `bookmarks/BookmarksFrame`, `NominationsData`. New small screens: `FullScreen`, `LoadErrorScreen`, `NoQuestionsScreen`, `MaintenanceScreen`.
- Route files: every `+page.svelte` under `routes/(voters)` is a one-line stub, and no `+layout.svelte` is left below the voter root. Loads and addresses are unchanged.
- Guard: scans `lib/voterFlow/screens` as well; the list of pages that move the user names the screens.

## Found by the browser

`voter-results-redraw` failed on f7f2989f1: the results list remounted when a drawer opened. The host hands `page.data` on at every address, so the effect in `LocatedData` that feeds the data ran at each move and reset `flow.data`. It now reads the two promises through `$derived`, so it runs only when the `(located)` load returns new ones (f18158189).

## Choices made for the operator

- The pickers, and the redirects of the loads, stay as they are: a view shown in place of the asked one at the same address (the election or constituency step in place of the questions) waits for the server-rendering phase, where the loads change anyway.
- `answerSaving` stays the component `AnswerSavingPage`, drawn within the questions frame as before.

## Left for later

- Part 2: the question from parts over one question state (VSCR-03). Part 3: the results' place as a fact with its moves (VSCR-04), and `LinkedEntityNotice` mounted by the host.
- Skills and the docs site still name the old route files (phase 380).

## Evidence

- Unit: frontend 24,261 passed, 60 skipped; `scripts/tests` 471 passed. Typecheck 0 errors; lint clean.
- Browser on f18158189: `voter-journey` 5 of 5, `voter-results-redraw` 7 of 7, `perm-startfromcg` with its chain 675 of 675 (48 min), each with wrapper exit 0.
