# OpinionQuestionInput

Display an opinion `Question`'s answering input. Shows an error if the question is of an unsupported type.

NB. The layout differs from the `QuestionInput` component, which is used for info questions.

A preference-order question renders `RankingInput` with its choices and effective bounds, centred, and passes it `onShadedBg`. In answer mode the input keeps its in-progress ranking per question, so a parent that clears an incomplete answer does not take the picks with it. In display mode both rankings are shown side by side with `RankingCompare` when `answer` and `otherAnswer` both hold one, and otherwise the one there is with `RankingDisplay`. When `otherLabel` is given, that one ranking is headed by whose it is: `questions.answers.yourAnswer` for `answer`, `otherLabel` for `otherAnswer`.

### Properties

- `question`: The opinion `Question` for which to show the input. Not reactive.
- `answer`: The `Answer` object to the question. Not reactive.
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `otherAnswer`:The `Answer` of the other entity in `display` mode. @default undefined
- `otherLabel`: The label for the entity's answer. Be sure to supply this if `otherSelected` is supplied.
- `valid`: Bindable: whether the current selection is a saveable answer. The multiple-choice and ranking branches compute it with `isMultiChoiceCountValid` from `@openvaa/app-shared`, which checks the number chosen against the question's effective bounds, and assign it synchronously before the bubbled `onChange`. Every other type leaves it `true`. @default `true`
- `onConfirm`: Called with the question when a single-choice or boolean answer is confirmed by a pointer selection, `Enter` or `Space`; never by the arrow keys or by the other input types. @default undefined
- `fillingInfo`: Instructions for filling in the answer, shown in answer mode only: for a preference-order question after the ranking's hint while nothing is ranked, for any other type below the input. Pass it only where a contestant answers, such as a question's `customData.fillingInfo`. @default undefined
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
  otherAnswer={entity.getAnswer(question)}
  otherLabel={entity.shortName} />
```

## Source

- Component: [apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte)
- Types: [apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/OpinionQuestionInput.type.ts)
