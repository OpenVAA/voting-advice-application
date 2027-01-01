# OpinionQuestionInput

Display an opinion `Question`'s answering input. Shows an error if the question is of an unsupported type.

NB. The layout differs from the `QuestionInput` component, which is used for info questions.

A preference-order question renders `RankingInput` with its choices and effective bounds, centred. In answer mode the input keeps its in-progress ranking per question, so a parent that clears an incomplete answer does not take the picks with it. In display mode the rankings are shown side by side with `RankingCompare`, and a single one with `RankingDisplay`, headed by whose it is when there is someone in `compare`.

### Properties

- `question`: The opinion `Question` for which to show the input. Not reactive.
- `answer`: The `Answer` object to the question. Not reactive.
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `compare`: The answers of others to show with this one, in either mode, each an `Answerer` with its `answer`. An answer the question does not accept counts as none. @default undefined
- `size`: `'compact'` draws smaller texts and choices. @default `'default'`
- `showNames`: Whether the choices of a side-by-side scale are named. Without them, only assistive technology hears the names. @default `true`
- `background`: The colour of the background the component stands on: `'base-100'`, `'base-200'` or `'base-300'`. @default `'base-100'`
- `valid`: Bindable: whether the current selection is a saveable answer. The multiple-choice and ranking branches compute it with `isMultiChoiceCountValid` from `@openvaa/app-shared`, which checks the number chosen against the question's effective bounds, and assign it synchronously before the bubbled `onChange`. Every other type leaves it `true`. @default `true`
- `onConfirm`: Called with the question when a single-choice or boolean answer is confirmed by a pointer selection, `Enter` or `Space`; never by the arrow keys or by the other input types. @default undefined
- `fillingInfo`: Instructions for filling in the answer, shown below the input of every supported type in answer mode only, and named as a description of the control or the group. Pass it only where a contestant answers, such as a question's `customData.fillingInfo`. @default undefined
- `warnUnmetConstraint`: Whether a multiple-choice question's sentence stating how many choices it takes, or a ranking question's sentence stating how many choices to rank, is drawn in the warning colour while the number chosen is outside it. @default `false`
- Any properties of `QuestionInput`.

### Bindable functions

- `focus`: Moves focus to the ranking input of a preference-order question in answer mode, as its own `focus` does: to the first unranked choice, else to the first enabled control of the first ranked row. Does nothing for other types or in display mode.

### Usage

```tsx
<OpinionQuestionInput
  {question}
  answer={answers.answers[question.id]}
  onChange={answerQuestion} />
<OpinionQuestionInput
  {question}
  mode="display"
  answer={answers.answers[question.id]}
  compare={[{ entity, answer: entity.getAnswer(question) }]} />
```

## Source

- Component: [apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte)
- Types: [apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts)
