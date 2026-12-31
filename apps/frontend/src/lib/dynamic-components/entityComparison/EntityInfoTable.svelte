<!--
@component The basic information of several entities, with a row for each thing told and a column for each entity: the party or alliance that nominated them, their election symbol and their answers to the info questions. Or their scores: the match as a whole, and that of each category when there are several.

It is laid out as `OpinionQuestionList`, below which it can stand.

The entities' markers and names stand in a row that sticks to the top while the rows are in view. When the columns do not fit, the rows scroll sideways and the markers follow them. A long answer is cut to three lines, with a button that opens all of it in a drawer. Rankings share one column of rank numbers on the left.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext` and opens the app's drawer.

### Properties

- `entities`: The entities to compare.
- `questions`: The info questions whose answers to show. Default: `[]`
- `content`: `'info'` for the basic information, `'scores'` for the scores. Default: `'info'`
- Any valid attributes of a `<div>` element
- The CSS variable `--table-top`: How far from the top of the scrolled view the row of markers sticks. Default: `0px`
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines as wide as the table. Default: `0.75rem`

### Accessibility

- The row of markers is hidden from assistive technology, which hears the entity's name in each cell instead.

### Usage

```tsx
<EntityInfoTable {entities} questions={infoQuestions} />
```
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { isPreferenceOrderQuestion } from '@openvaa/data';
  import { ElectionSymbol } from '#lib/components/electionSymbol/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { InfoAnswer } from '#lib/components/infoAnswer/index.ts';
  import { MatchScore } from '#lib/components/matchScore/index.ts';
  import { unroutedDrawer } from '#lib/components/modal/drawerHost/index.ts';
  import { AnswerMarker, entityAnswerer } from '#lib/components/questions/index.ts';
  import { RankingCompare } from '#lib/components/ranking/index.ts';
  import { ScoreGauge } from '#lib/components/scoreGauge/index.ts';
  import { SidewaysScroll } from '#lib/components/sidewaysScroll/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
  import { ucFirst } from '#lib/utils/text/ucFirst.ts';
  import CutText from './CutText.svelte';
  import type { Id } from '@openvaa/core';
  import type {
    AnyEntityVariant,
    AnyNominationVariant,
    AnyQuestionVariant,
    PreferenceOrderQuestion,
    QuestionCategory
  } from '@openvaa/data';
  import type { SubMatch } from '@openvaa/matching';
  import type { Snippet } from 'svelte';
  import type { EntityInfoTableProps } from './EntityInfoTable.type';

  let { entities, questions = [], content = 'info', ...restProps }: EntityInfoTableProps = $props();

  const { t } = getAppContext();

  type Compared = { id: Id; entity: AnyEntityVariant; nomination?: AnyNominationVariant; match?: EntityVariantMatch };
  const compared = $derived(
    entities.map((item): Compared & { answerer: ReturnType<typeof entityAnswerer> } => ({
      ...(unwrapEntity(item) as Omit<Compared, 'id'>),
      id: nominationOrEntityId(item),
      answerer: entityAnswerer(item)
    }))
  );
  const type = $derived(compared[0]?.entity.type);

  const answered = $derived(questions.filter((question) => compared.some(({ entity }) => entity.getAnswer(question))));

  const isScores = $derived(content === 'scores');
  /** The categories with scores, none when there is only one, whose score is the whole. */
  const categories = $derived.by(() => {
    const all = compared.flatMap(({ match }) => match?.subMatches ?? []).map(({ questionGroup }) => questionGroup);
    const distinct = [...new Map(all.map((group) => [group.id, group])).values()];
    return distinct.length > 1 ? distinct : [];
  });

  let header = $state<HTMLElement>();

  const answerDrawer = unroutedDrawer('info-answer');

  function openAnswer(entity: AnyEntityVariant, question: AnyQuestionVariant): void {
    answerDrawer.open({
      title: () => t('common.labelAndValue', { label: entity.name, value: question.text }),
      component: InfoAnswer,
      props: () => ({ answer: entity.getAnswer(question), question, class: 'block p-lg' })
    });
  }

  // As `OpinionQuestion`: the text above the answers, or beside them in two fifths of the width
  const GRID_CLASS =
    'px-(--table-pad,0.75rem) @answers:grid @answers:grid-cols-[2fr_minmax(calc(var(--columns)*7rem),3fr)] @answers:gap-16';
  const CELLS_CLASS = 'grid min-w-0 grid-cols-[repeat(var(--columns),minmax(6.5rem,1fr))] gap-x-8';
  const ROW_CLASS = `border-base-300 border-t py-20 text-sm ${GRID_CLASS}`;
  // Stays in the middle of the view while the columns scroll under it
  const LABEL_CLASS =
    'sticky start-12 mb-8 w-[calc(100cqi-1.5rem)] py-4 text-center text-lg font-bold @answers:static @answers:mb-0 @answers:w-auto @answers:text-start';
  const TAG_CLASS = 'text-xs flex-col gap-0! @answers:flex-row @answers:gap-xs! @answers:text-sm';
</script>

{#snippet row(label: string, cell: Snippet<[Compared]>)}
  <li class={ROW_CLASS}>
    <h3 class={LABEL_CLASS}>{label}</h3>
    <div class="{CELLS_CLASS} @answers:pt-6 items-start">
      {#each compared as item (item.id)}
        <div class="flex min-w-0 flex-col items-center text-center wrap-anywhere hyphens-auto">
          <span class="sr-only">{item.entity.name}</span>
          {@render cell(item)}
        </div>
      {/each}
    </div>
  </li>
{/snippet}

{#snippet rankings(question: PreferenceOrderQuestion)}
  <li class={ROW_CLASS}>
    <h3 class={LABEL_CLASS}>{question.text}</h3>
    <!-- Over the empty row of the hidden headings -->
    <div class="-mt-8 min-w-0">
      <RankingCompare
        options={question.choices}
        rankings={compared.map(({ entity, answerer }) => {
          const ids = question.ensureValue(entity.getAnswer(question)?.value);
          return { answerer, ranked: Array.isArray(ids) ? question.getChoices(ids) : [] };
        })}
        caption={question.text}
        rangeLabels={getCustomData(question).rangeLabels}
        hideHeadings />
    </div>
  </li>
{/snippet}

{#snippet missing()}<span class="text-secondary">{t('common.missingAnswer')}</span>{/snippet}

<div {...concatClass(restProps, '@container')} style:--columns={compared.length} data-testid="entity-{content}-table">
  <!-- Outside the part that scrolls sideways, from inside which it could not stick to the top of the page -->
  <div
    bind:this={header}
    aria-hidden="true"
    class="bg-base-100 border-base-300 sticky top-(--table-top,0px) z-3 overflow-hidden border-b">
    <div class="text-secondary @answers:text-sm min-w-min py-8 text-xs {GRID_CLASS}">
      <span class="@answers:block hidden"></span>
      <span class={CELLS_CLASS}>
        {#each compared as { id, entity, answerer } (id)}
          <span class="gap-sm flex min-w-0 flex-col items-center text-center wrap-anywhere hyphens-auto">
            <AnswerMarker {answerer} />{entity.name}
          </span>
        {/each}
      </span>
    </div>
  </div>
  <SidewaysScroll
    label={t(isScores ? 'bookmarks.compare.score' : 'bookmarks.compare.basicInfo')}
    onscroll={({ currentTarget }) => header?.scrollTo({ left: currentTarget.scrollLeft, behavior: 'instant' })}>
    <ul role="list" class="m-0 list-none p-0">
      {#if isScores}
        {#snippet total({ match }: Compared)}
          {#if match}<MatchScore score={match.score} showLabel={false} />{:else}{@render missing()}{/if}
        {/snippet}
        {@render row(ucFirst(t('components.matchScore.label')), total)}
        {#each categories as { id, name, color } (id)}
          {#snippet part({ match }: Compared)}
            {@const own = match?.subMatches?.find(
              ({ questionGroup }: SubMatch<QuestionCategory>) => questionGroup.id === id
            )}
            {#if own}
              <ScoreGauge score={own.score} label={name} showLabel={false} {color} />
            {:else}{@render missing()}{/if}
          {/snippet}
          {@render row(name, part)}
        {/each}
      {/if}
      {#if !isScores && compared.some(({ nomination }) => nomination?.parentNomination)}
        {#snippet parent({ nomination }: Compared)}
          {#if nomination?.parentNomination}
            {@const list = nomination.parentNomination}
            <EntityTag entity={list} hideParent class={TAG_CLASS} />
            {#if list.parentNomination}
              <EntityTag entity={list.parentNomination} variant="short" class="@answers:text-sm mt-4 text-xs" />
            {/if}
          {:else}{@render missing()}{/if}
        {/snippet}
        {@render row(ucFirst(t(type === 'organization' ? 'common.alliance.singular' : 'common.electionList')), parent)}
      {/if}
      {#if !isScores && compared.some(({ nomination }) => nomination?.electionSymbol)}
        {#snippet symbol({ nomination }: Compared)}
          {#if nomination?.electionSymbol}
            <ElectionSymbol text={nomination.electionSymbol} />
          {:else}{@render missing()}{/if}
        {/snippet}
        {@render row(t(`common.electionSymbol.${type}`), symbol)}
      {/if}
      {#each answered as question (question.id)}
        {#snippet answerOf({ entity }: Compared)}
          {@const answer = entity.getAnswer(question)}
          {#if !answer}
            {@render missing()}
          {:else if question.subtype === 'link'}
            <InfoAnswer {answer} {question} />
          {:else}
            <CutText
              label={t('common.labelAndValue', {
                label: t('common.showMore'),
                value: `${entity.name}, ${question.text}`
              })}
              onOpen={() => openAnswer(entity, question)}><InfoAnswer {answer} {question} /></CutText>
          {/if}
        {/snippet}
        {#if isPreferenceOrderQuestion(question)}
          {@render rankings(question)}
        {:else}
          {@render row(question.text, answerOf)}
        {/if}
      {/each}
    </ul>
  </SidewaysScroll>
</div>
