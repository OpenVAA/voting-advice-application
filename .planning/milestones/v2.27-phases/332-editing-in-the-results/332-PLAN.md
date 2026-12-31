---
phase: 332-editing-in-the-results
type: execute
depends_on: [331]
autonomous: true
requirements: [QUICK-01, QUICK-02, QUICK-03, QUICK-04, QUICK-05]
---

# Phase 332: Editing Answers in the Results

One plan for the phase, in three steps. The design is the test bed's `ResultsView.svelte` with its defaults.

## Decisions

- **D-01** The button is `EditAnswersAction` in the Voter App's top bar, on the page's `editAnswers` action, which the results layout shows by `voterTools.editInResults`. It is there only while an election and an entity type are in view. The place is for now (operator).
- **D-02** The drawer is a payload of `DrawerHost`: modal on every width until 336. It is not in the URL, so any navigation closes it at once.
- **D-03** A payload has a `shape`: its size, `full` or `content`, and how far it is dragged. At `content` the page behind is not shaded, so the list shows. Only on a phone (below 36 rem) can it be dragged down to one question.
- **D-04** The host takes any number of payloads over one another: the answers, an entity opened from the best matches, a question's info over that.
- **D-05** The questions are those of the election and entity type in view, without the hidden ones, whatever categories the voter chose: matching uses them all.
- **D-06** An answer is set after the next paint, in every `OpinionQuestionList`, and what waits is set before anything else is done with the answers.
- **D-07** Opening an entity from the best matches sends `results_ranked_entity`. One new event: `answerEditor_open`.

## Steps

1. `DrawerHost`: levels and `shape`. `OpinionQuestion`: an answer deleted elsewhere empties the input. `OpinionQuestionList`: D-06. `EntityList`: keeps its page while the set is the same.
2. `getOpinionQuestions` in the voter context; the best matches of `ResultsPreview` as a helper; `AnswerEditor`, `openAnswerEditor`, `EditAnswersAction`; the two settings in the Admin App; strings, event, docs.
3. In the browser: the criteria of ROADMAP.md, axe, keyboard, the speed of QUICK-05 on a production build, `voter-journey`, `voter-journey-mobile` and `perm-results-preview`.
