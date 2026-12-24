# EntityOpinions

Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

Every question is shown by `OpinionQuestionInput` in display mode, with the voter's answer and the entity's as the other one. A ranking question thus shows the entity's ranking beside the voter's as a table when both have ranked, and otherwise the one ranking there is, headed by whose it is, under the notice naming the side that has not answered. In the Contestant App, whose preview renders this component, it shows the entity's own ranking.

An answer the question does not accept, such as a ranking of choices the question no longer has, counts as no answer on either side.

### Properties

- `entity`: A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
- `questions`: An array of `opinion` questions.
- `answers`: An optional `AnswerState` with the Voter's answers to the questions.
- `questionWeights`: The voter's optional `QuestionWeightState`. While weights are enabled, a question the voter has given a weight other than the default shows it under its heading, with the same label and explanation as the importance control.
- Any valid attributes of a `<div>` element

### Usage

```tsx
<EntityOpinions entity={candidate} questions={opinionQuestions} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.type.ts)
