# EntityOpinions

Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

The questions are shown by `OpinionQuestionList`, with the voter's answer and the entity's marked by its initials. In the Contestant App, whose preview renders this component, it shows the entity's own answers alone.

With the voter's answers and more than one question there is a search of the questions and a choice of their order. Editing an answer moves no question. While a search is on, the questions stand under no headings, so that none it finds is hidden in a folded category.

An answer the question does not accept, such as a ranking of choices the question no longer has, counts as no answer on either side.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext`.

### Properties

- `entity`: A possibly wrapped entity, e.g. a candidate or a party, or its `Match`.
- `questions`: An array of `opinion` questions.
- `answers`: An optional `AnswerState` with the Voter's answers to the questions.
- `questionWeights`: The voter's optional `QuestionWeightState`. While weights are enabled, a question the voter has given a weight other than the default shows it.
- `pinnedQuestions`: The voter's optional `PinnedQuestionState`.
- `editable`: Whether the voter can change their answers and weights here. Default: `false`
- `pickedOrder`: The order the voter has picked for the questions. Default: `'category'`
- Any valid attributes of a `<div>` element

### Callbacks

- `onOrder`: Called with the order the voter chooses.

### Settings

- `matching.distanceMetric`: How far two answers are from each other, for the order by disagreement.
- `questions.showCategoryTags`: Whether the questions stand under the names of their categories, or have the tags of theirs when the order goes across them.

### Usage

```tsx
<EntityOpinions entity={candidate} questions={opinionQuestions} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.type.ts)
