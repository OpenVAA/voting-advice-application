# Phase 376: Voter App Commands

Built 2027-01-02. Commits 1871e7190, 45bcbf69a and the test commit after them.

## Built

- `lib/commands/voter`: 21 Commands with one payload schema each: moves (`goTo`, `takeStep`), the selection, answers, weights, pins, the saving choice, clearing, the saved list, comparison, orders, filters, search and the results preview.
- `lib/commands/app`: `sendFeedback` and `fileSupportTicket`, which every app's context holds as `appCommands`.
- `lib/voterFlow/commandHandlers.ts` alone gets the states that hold the voter's data. What the voter context offers for changing it (`answers.setAnswer`, `bookmarks.toggle` and so on) calls the Commands, so a button, a test and a program go the same way.
- `voterCtx.port`: `guide`, `describe`, `tools`, `commands`, in plain data. On a dev server it is `window.__voterFlow`.
- `@openvaa/filters`: a filter has an `id`.
- The controller gives the election and constituency views a next step.

## Choices made for the operator

- Consent to usage data, the survey's status and the locale are not Commands: consent is the person's own press.
- A support ticket is a Command but not a program's tool, because its form measures that a person fills it in.
- The search over questions in the details, and which answer is open for editing, are not Commands.
- A Command refuses an answer its question does not take, and an entity that is not nominated where it says. The controls offer none of these, so nothing changes for a voter.
- Deleting an answer in a list keeps its weight, as before.

## Found on the way

- Resetting the filters did nothing in the first version: the voter context looked its filter context up at each read, which only works inside a component. `voter-journey` caught it; a unit test holds it now.

## Left

- Nothing. Phase 377 shows the steps of the selection in place of the asked view, so a program that asked for the results gets them after the last step.

## Evidence

- Unit: the whole frontend, 24,467 passed, 60 skipped, on 1871e7190; `voterFlow`, `contexts` and the guards again on 45bcbf69a, 1,769 passed. Typecheck 0 errors, lint clean.
- Browser, each wrapper exit 0: `voter-commands` (new: the Commands alone lead from the front page to the results), `voter-journey` 5 of 5, `voter-results-redraw` and `voter-journey-mobile` (both on 1871e7190).
- Again with phase 377 on top, each wrapper exit 0: `voter-commands` 3, `voter-journey` 5, `voter-journey-mobile` 3, `voter-results-redraw` 7, `voter-locale-prefix` 5, `voter-nominations` 5, `voter-alliance` 3, `contestant-entity-selection` 58, `admin-questions` 106. With phases 377 to 379: `perm-question-weights` 15.
