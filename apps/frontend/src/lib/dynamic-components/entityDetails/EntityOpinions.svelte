<!--
@component Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

A ranking question shows the entity's ranking beside the voter's as a table when both have ranked, and otherwise the one ranking there is, under the notice naming the side that has not answered. In the Contestant App, whose preview renders this component, it shows the entity's own ranking.

An answer the question does not accept, such as a ranking of choices the question no longer has, counts as no answer on either side.

### Properties

- `entity`: A possibly ranked entity, e.g. candidate or a party.
- `questions`: An array of `opinion` questions.
- `answers`: An optional `AnswerState` with the Voter's answers to the questions.
- Any valid attributes of a `<div>` element

### Usage

```tsx
<EntityOpinions entity={candidate} questions={opinionQuestions} />
```
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { isPreferenceOrderQuestion } from '@openvaa/data';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { OpinionQuestionInput, QuestionOpenAnswer } from '#lib/components/questions/index.ts';
  import { RankingCompare, RankingDisplay } from '#lib/components/ranking/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import type { AnyEntityVariant } from '@openvaa/data';
  import type { EntityOpinionsProps } from './EntityOpinions.type';

  let { entity, questions, answers }: EntityOpinionsProps = $props();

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

      {#if appType.current === 'contestant'}
        {#if answer == null}
          <div class="small-label mb-16 text-center">
            {t('questions.answers.entityHasntAnswered', { entity: shortName })}
          </div>
        {/if}
      {:else if voterAnswer == null && answer == null}
        <div class="small-label mb-16 text-center">
          {t('questions.answers.bothHaventAnswered', { entity: shortName })}
        </div>
      {:else if voterAnswer == null}
        <div class="small-label mb-16 text-center">{t('questions.answers.youHaventAnswered')}</div>
      {:else if answer == null}
        <div class="small-label mb-16 text-center">
          {t('questions.answers.entityHasntAnswered', { entity: shortName })}
        </div>
      {/if}

      {#if voterAnswer != null || answer != null}
        {#if isPreferenceOrderQuestion(question)}
          {@const entityRanking = question.ensureValue(answer?.value)}
          {@const voterRanking = question.ensureValue(voterAnswer?.value)}
          {#if appType.current === 'contestant'}
            {#if Array.isArray(entityRanking)}
              <RankingDisplay options={question.choices} answer={entityRanking} />
            {/if}
          {:else if Array.isArray(entityRanking) && Array.isArray(voterRanking)}
            <RankingCompare
              options={question.choices}
              entityAnswer={entityRanking}
              voterAnswer={voterRanking}
              entityLabel={shortName}
              caption={text} />
          {:else if Array.isArray(entityRanking)}
            <RankingDisplay options={question.choices} answer={entityRanking} />
          {:else if Array.isArray(voterRanking)}
            <RankingDisplay options={question.choices} answer={voterRanking} />
          {/if}
        {:else}
          <OpinionQuestionInput
            {question}
            mode="display"
            answer={voterAnswer}
            otherAnswer={answer}
            otherLabel={shortName} />
        {/if}
        {#if answer?.info && customData?.allowOpen !== false}
          <QuestionOpenAnswer content={answer.info} class="mt-md" data-testid="entity-opinion-open-answer" />
        {/if}
      {/if}
    </div>
  {/each}
</div>
