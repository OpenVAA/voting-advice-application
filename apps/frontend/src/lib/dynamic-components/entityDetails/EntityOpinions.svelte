<!--
@component Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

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
-->

<script lang="ts">
  import { DEFAULT_QUESTION_WEIGHT, getCustomData } from '@openvaa/app-shared';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { OpinionQuestionInput, QuestionOpenAnswer, QuestionWeightInput } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import type { AnyEntityVariant } from '@openvaa/data';
  import type { EntityOpinionsProps } from './EntityOpinions.type';

  let { entity, questions, answers, questionWeights }: EntityOpinionsProps = $props();

  const ctx = getAppContext();
  const { appType, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);

  const unwrapped = $derived(unwrapEntity(entity));
  let nakedEntity: AnyEntityVariant = $derived(unwrapped.entity);
  let shortName: string = $derived(nakedEntity.shortName);
</script>

<div class="mt-xl gap-xxl px-lg pb-safelgb grid">
  {#each questions as question}
    {@const { id, text, category } = question}
    {@const answer = nakedEntity.getAnswer(question)}
    {@const voterAnswer = question.ensureAnswer(answers?.answers?.[id])}
    {@const customData = getCustomData(question)}

    <div class="grid" data-testid="entity-opinion-question">
      <HeadingGroup class="mb-lg text-center">
        {#if appSettings.questions.showCategoryTags && category}
          <PreHeading><CategoryTag {category} /></PreHeading>
        {/if}
        <h3>{text}</h3>
      </HeadingGroup>

      {#if questionWeights?.enabled && questionWeights.getWeight(id) !== DEFAULT_QUESTION_WEIGHT}
        <QuestionWeightInput
          mode="display"
          options={questionWeights.options}
          selected={questionWeights.getWeight(id)}
          name="entityWeight-{id}"
          data-testid="entity-opinion-weight"
          class="mb-md justify-self-center" />
      {/if}

      {#if appType.current === 'contestant'}
        {#if answer == null}
          <div class="small-label mb-16 text-center" data-testid="entity-opinion-missing-notice">
            {t('questions.answers.entityHasntAnswered', { entity: shortName })}
          </div>
        {/if}
      {:else if voterAnswer == null && answer == null}
        <div class="small-label mb-16 text-center" data-testid="entity-opinion-missing-notice">
          {t('questions.answers.bothHaventAnswered', { entity: shortName })}
        </div>
      {:else if voterAnswer == null}
        <div class="small-label mb-16 text-center" data-testid="entity-opinion-missing-notice">
          {t('questions.answers.youHaventAnswered')}
        </div>
      {:else if answer == null}
        <div class="small-label mb-16 text-center" data-testid="entity-opinion-missing-notice">
          {t('questions.answers.entityHasntAnswered', { entity: shortName })}
        </div>
      {/if}

      {#if voterAnswer != null || answer != null}
        <OpinionQuestionInput
          {question}
          mode="display"
          answer={voterAnswer}
          otherAnswer={answer}
          otherLabel={shortName} />
        {#if answer?.info && customData?.allowOpen !== false}
          <QuestionOpenAnswer content={answer.info} class="mt-md" data-testid="entity-opinion-open-answer" />
        {/if}
      {/if}
    </div>
  {/each}
</div>
