# Phase 375, part 2: the question from parts over one question state

Built 2027-01-02. Commits 5659c09d2, c1236a9e1, bc9eea1cb.

## Built

- `lib/voterFlow/questionState.svelte.ts`: `QuestionState`, on the controller as `voterCtx.flow.question`. It holds the question the controller shows (none while a forward or the data is pending), its block, the voter's answer, whether the input is valid, and the acts: `setAnswer`, `confirm`, `deleteAnswer`, `next`, `skip`, `previous`, `startFromHere`, and the preview of an entity.
- `lib/voterFlow/parts/question/`: the question screen as parts, each reading that one state: `QuestionSetup`, `QuestionMatchesSoFar`, `QuestionHero`, `QuestionTitle`, `QuestionBackground`, `QuestionImportance`, `QuestionAnswer`, `QuestionSteps`.
- `lib/voterFlow/PartsScreen.svelte` draws a view listed as parts (`title`, `setup`, `note`, `hero`, `heading`, `body`, `actions`); a part is a component, or one with `when(ctx)`. The table's `question` entry lists its parts; the results preview and the importance part are drawn only when their setting is on.
- `QuestionsFrame` keeps only what the answering views share. `NotFoundScreen` answers an address of no question.
- The host follows the controller's forward (past an intro the project does not show; from a question outside the chosen categories) and draws the loading screen meanwhile.

## Found by the tests

- A function binding that called the state's setter from the input's effect looped without end. The answer part binds a local value and reports it from its own effect.
- `previous` with no step went to `next` (a default parameter). `take` has no default.
- The question was drawn at `/questions` before the forward set its address (`perm-front-page`). The state shows no forwarded question and the host waits.
- One browser test still expected the selection in the comparison's address, which phase 374 removed; it had not run since (it sits at place 807 of its chain). Corrected.

## Choices made for the operator

- The parts are named by their place on the screen and the table lists them; a deployment cannot yet replace one. That seam is left for a later phase if wanted.
- The category intro, the pickers and the questions intro stay one component each.

## Evidence

- Unit: `src/lib` and `src/routes/(voters)` 21,620 passed, 60 skipped; typecheck 0 errors; lint clean.
- Browser on c1236a9e1 and bc9eea1cb, each wrapper exit 0: `voter-journey` 5 of 5, `voter-journey-mobile` 3 of 3, `perm-org-matching` chain 848 of 848, `perm-question-weights` chain 885 of 885.

## Left

- Part 3: the results' place as a fact of the controller, and the shared-link notice mounted by the host.
