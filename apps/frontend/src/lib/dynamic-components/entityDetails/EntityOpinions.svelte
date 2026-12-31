<!--
@component Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

The questions are shown by `OpinionQuestionList`, with the voter's answer and the entity's marked by its initials. In the Contestant App, whose preview renders this component, it shows the entity's own answers alone.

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
- Any valid attributes of a `<div>` element

### Settings

- `questions.showCategoryTags`: Whether the questions stand under the names of their categories.

### Usage

```tsx
<EntityOpinions entity={candidate} questions={opinionQuestions} />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { OpinionQuestionList } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { EntityOpinionsProps } from './EntityOpinions.type';

  let {
    entity,
    questions,
    answers,
    questionWeights,
    pinnedQuestions,
    editable = false,
    ...restProps
  }: EntityOpinionsProps = $props();

  const ctx = getAppContext();
</script>

<div {...concatClass(restProps, 'mt-lg pb-safelgb')}>
  <OpinionQuestionList
    {questions}
    entities={[entity]}
    {answers}
    {questionWeights}
    {pinnedQuestions}
    {editable}
    categories={ctx.appSettings.questions.showCategoryTags ? 'headings' : 'none'} />
</div>
