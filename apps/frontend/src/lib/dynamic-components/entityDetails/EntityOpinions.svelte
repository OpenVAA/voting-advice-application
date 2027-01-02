<!--
@component Used to show an entity's answers to `opinion` questions and possibly those of the voter, too, in an `EntityDetails` component.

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
-->

<script lang="ts">
  import { TextEntityFilter } from '#lib/components/entityFilters/text/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { listStatus } from '#lib/dynamic-components/entityList/index.ts';
  import { OpinionQuestionList, QuestionOrderMenu } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { toDistanceMetric } from '#lib/utils/matching/index.ts';
  import { categoriesDisplay, QUESTION_ORDER, questionOrdering } from '#lib/utils/questions/index.ts';
  import { textSearch } from '#lib/utils/textSearch.svelte.ts';
  import type { EntityOpinionsProps } from './EntityOpinions.type';

  let {
    entity,
    questions,
    answers,
    questionWeights,
    pinnedQuestions,
    editable = false,
    pickedOrder = QUESTION_ORDER.Category,
    onOrder,
    ...restProps
  }: EntityOpinionsProps = $props();

  const ctx = getAppContext();
  const { t } = ctx;

  const ordering = questionOrdering({
    picked: () => pickedOrder,
    questions: () => questions,
    entities: () => [unwrapEntity(entity).entity],
    voter: () => answers,
    questionWeights: () => questionWeights,
    distanceMetric: () => toDistanceMetric(ctx.appSettings.matching.distanceMetric)
  });

  const search = textSearch({ getLocale: () => ctx.locale });
  const hasTools = $derived(!!answers && questions.length > 1);
  const listed = $derived(
    hasTools ? ordering.questions.filter(({ text }) => search.filter?.testValue(text) ?? true) : questions
  );
  const isSearching = $derived(hasTools && !!search.filter?.include);
  const status = $derived(listStatus({ numItems: questions.length, numShown: listed.length, hasFilters: false, t }));
  const categories = $derived(
    categoriesDisplay({
      order: ordering.order,
      showCategories: ctx.appSettings.questions.showCategoryTags,
      isSearching
    })
  );
</script>

<div {...concatClass(restProps, 'mt-lg pb-safelgb')}>
  {#if hasTools}
    <div class="gap-x-lg flex flex-wrap items-center gap-y-8 px-12 pb-12">
      {#if search.filter}
        <TextEntityFilter
          filter={search.filter}
          label={t('questions.editing.search')}
          placeholder={t('entityList.controls.searchPlaceholder')}
          {status}
          variant="discrete"
          class="min-w-[10rem] flex-1"
          data-testid="entity-opinions-search" />
      {/if}
      {#if ordering.orders.length > 1}
        <QuestionOrderMenu order={ordering.order} orders={ordering.orders} align="end" {onOrder} class="ms-auto" />
      {/if}
    </div>
    {#if status}
      <p class="text-secondary p-md m-0 text-center" data-testid="entity-opinions-status">{status}</p>
    {/if}
  {/if}
  <OpinionQuestionList
    questions={listed}
    entities={[entity]}
    {answers}
    {questionWeights}
    {pinnedQuestions}
    {editable}
    {categories} />
</div>
