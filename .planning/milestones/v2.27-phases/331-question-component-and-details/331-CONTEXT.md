# Phase 331: Settings, One Question Component and Editing in the Details - Context

**Gathered:** 2026-12-29, from the operator's twelve rounds on the test bed and his go-ahead to plan
**Status:** planned; building waits for his go-ahead

## Boundary

The seven settings of the milestone, the question component every later phase reuses, and its first use: an entity's opinions, edited in place. Not here: the quick edit (332), bookmarks (333), the comparison (334), two columns (336). The answering flow keeps its page; it gets only the new props' defaults.

## Decisions

- **D-01 The design is the test bed's defaults** (spike 048). `Question.svelte`, `AnswerTable.svelte`, `Answer.svelte` and `Comments.svelte` there are the source to read, not to copy: their options are fixed to the defaults and the code of the other options is left out.
- **D-02 Settings** as in REQUIREMENTS.md § Settings. They come all at once, so that one migration serves the milestone. A setting whose feature is not built yet is in the Admin App only once it does something: 332, 333 and 334 each add their fields to the group.
- **D-03 One resolver**, `resolveVoterTools`, turns the settings into what is on, with the dependencies applied. The voter context exposes it as the reactive accessor `voterTools`.
- **D-04 `compare` replaces `otherAnswer` and `otherLabel`** on `OpinionQuestionInput`, and `otherSelected`, `otherSelectedIds`, `otherValue` and `otherLabel` on the inputs under it. It is a list from the start. A ranking takes its first entry only, through the present `RankingCompare`; more come in 334, since another thread owns that folder now.
- **D-05 The pins are the voter's data**, kept by `answerSaving.persisted` beside the answers and the weights, so they follow the choice about saving and expire with them. Starting over clears them.
- **D-06 The drawer host gets a second level.** It holds one payload today, so opening a question's info from an entity's details would replace the details while the URL still names the entity. A payload opened over another one goes on top, and closing it shows the one below as it was: mounted, scrolled, with focus on the button that opened it.
- **D-07 The questions** of the opinions are the nomination's `applicableQuestions`, which are those of its election, constituency and entity type. EDIT-05 is then a test, not new code. An entity without a nomination keeps `answeredQuestions`.
- **D-08 Contestant App:** its preview of the details uses the same list with nothing editable and no pins.

## Things that break easily

- `answers.answers` is deep-frozen and an unfinished multiple choice or ranking is no answer: the question component must keep the unfinished selection itself, as the voter's question page does (`valid`, bound).
- `results_ranked_entity` is sent from an effect that reads `drawerEntity`, so every edit would send it again. Send it when a drawer opens, not when its entity's score changes.
- `context.X` is read, never destructured, and `dataRoot` is never aliased (`CLAUDE.md`).
- A sticky row cannot leave the box it is in: the categories have no box of their own except while they fold.
- `QuestionChoices` and `NumberScaleInput` draw `onShadedBg` for base-200. The opened question is base-300.

## Testing

Unit tests with each plan. In the browser one throwaway spec for the phase (331-06) and the existing specs that read the opinions (`voter-journey`, `perm-disable-allow-open`). No full suite before 337. Nothing is done while a test is red.
