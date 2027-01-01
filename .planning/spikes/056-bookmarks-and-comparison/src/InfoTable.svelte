<!--
@component The basic information of several entities, with a row for each thing told and a column for each entity: the party or alliance that nominated them, their election symbol and their answers to the info questions.

The entities' markers and names stand in a row that sticks to the top while the rows are in view. When the columns do not fit, the rows scroll sideways and the markers follow them. A long answer is cut to three lines, with a button that opens all of it in a drawer. Rankings share one column of rank numbers on the left.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext` and opens the app's drawer.

### Properties

- `entities`: The entities to compare.
- `questions`: The info questions whose answers to show.
- Any valid attributes of a `<div>` element
- The CSS variable `--table-top`: How far from the top of the scrolled view the row of markers sticks. Default: `0px`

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
  import { onDestroy } from 'svelte';
  import { MatchScore } from '#lib/components/matchScore/index.ts';
  import { ScoreGauge } from '#lib/components/scoreGauge/index.ts';
  import { ElectionSymbol } from '#lib/components/electionSymbol/index.ts';
  import { EntityTag } from '#lib/components/entityTag/index.ts';
  import { InfoAnswer } from '#lib/components/infoAnswer/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { AnswerMarker, entityAnswerer } from '#lib/components/questions/index.ts';
  import { RankingCompare } from '#lib/components/ranking/index.ts';
  import { SidewaysScroll } from '#lib/components/sidewaysScroll/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { ucFirst } from '#lib/utils/text/ucFirst.ts';
  import CutText from '../../../../apps/frontend/src/lib/dynamic-components/entityComparison/CutText.svelte';
  import type {
    AnyEntityVariant,
    AnyNominationVariant,
    AnyQuestionVariant,
    PreferenceOrderQuestion
  } from '@openvaa/data';
  import type { Snippet } from 'svelte';
  type EntityInfoTableProps = { entities: Array<MaybeWrappedEntityVariant>; questions?: Array<AnyQuestionVariant>; /** The scores instead of the information. */ scores?: boolean; [k: string]: unknown };

  let { entities, questions = [], scores = false, ...restProps }: EntityInfoTableProps = $props();

  const { t } = getAppContext();

  type Compared = { entity: AnyEntityVariant; nomination?: AnyNominationVariant; match?: EntityVariantMatch };
  const compared = $derived(
    entities.map((item): Compared & { answerer: ReturnType<typeof entityAnswerer> } => ({
      ...(unwrapEntity(item) as Compared),
      answerer: entityAnswerer(item)
    }))
  );
  const type = $derived(compared[0]?.entity.type);

  const answered = $derived(questions.filter((question) => compared.some(({ entity }) => entity.getAnswer(question))));

  const subMatchesOf = ({ match }: Compared) => match?.subMatches ?? [];
  /** The categories of the scores, none when there is only one, whose score is the whole. */
  const categories = $derived.by(() => {
    const groups = [...new Map(compared.flatMap(subMatchesOf).map(({ questionGroup }) => [questionGroup.id, questionGroup])).values()];
    return groups.length > 1 ? groups : [];
  });

  let header = $state<HTMLElement>();

  const detailKey = drawerHost.newKey('info-answer');
  onDestroy(() => drawerHost.close(detailKey));

  function openAnswer(entity: AnyEntityVariant, question: AnyQuestionVariant): void {
    drawerHost.open({
      key: detailKey,
      title: () => `${entity.name}: ${question.text}`,
      component: InfoAnswer,
      props: () => ({ answer: entity.getAnswer(question), question, class: 'block p-lg' })
    });
  }

  // As `OpinionQuestion`: the text above the answers, or beside them in two fifths of the width
  const GRID_CLASS = 'px-(--pad) @min-[700px]:grid @min-[700px]:grid-cols-[2fr_minmax(calc(var(--columns)*7rem),3fr)] @min-[700px]:gap-16';
  const CELLS_CLASS = 'grid min-w-0 grid-cols-[repeat(var(--columns),minmax(6.5rem,1fr))] gap-x-8';
  const ROW_CLASS = `border-base-300 border-t py-20 text-sm ${GRID_CLASS}`;
  // Stays in the middle of the view while the columns scroll under it
  const LABEL_CLASS =
    'sticky start-12 mb-8 w-[calc(100cqi-1.5rem)] py-4 text-center text-lg font-bold @min-[700px]:static @min-[700px]:mb-0 @min-[700px]:w-auto @min-[700px]:text-start';
  const TAG_CLASS = 'text-xs flex-col gap-0! @min-[700px]:flex-row @min-[700px]:gap-xs! @min-[700px]:text-sm';
</script>

{#snippet row(label: string, cell: Snippet<[Compared]>)}
  <li class={ROW_CLASS}>
    <h4 class={LABEL_CLASS}>{label}</h4>
    <div class="{CELLS_CLASS} items-start @min-[700px]:pt-6">
      {#each compared as item (item.nomination?.id ?? item.entity.id)}
        <div class="flex min-w-0 flex-col items-center text-center wrap-anywhere hyphens-auto">
          <span class="sr-only">{item.entity.name}: </span>{@render cell(item)}
        </div>
      {/each}
    </div>
  </li>
{/snippet}

{#snippet rankings(question: PreferenceOrderQuestion)}
  <li class={ROW_CLASS}>
    <h4 class={LABEL_CLASS}>{question.text}</h4>
    <!-- Over the empty row of the hidden headings -->
    <div class="-mt-8">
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

<div {...concatClass(restProps, '@container')} style:--columns={compared.length} data-testid={scores ? 'score-table' : 'entity-info-table'}>
  <!-- Outside the part that scrolls sideways, from inside which it could not stick to the top of the page -->
  <div
    bind:this={header}
    aria-hidden="true"
    class="bg-base-100 border-base-300 sticky top-(--table-top,0px) z-3 overflow-hidden border-b">
    <div class="text-secondary min-w-min py-8 text-xs {GRID_CLASS}">
      <span class="hidden @min-[700px]:block"></span>
      <span class={CELLS_CLASS}>
        {#each compared as { entity, nomination, answerer } (nomination?.id ?? entity.id)}
          <span class="gap-sm flex min-w-0 flex-col items-center text-center wrap-anywhere hyphens-auto">
            <AnswerMarker {answerer} />{entity.name}
          </span>
        {/each}
      </span>
    </div>
  </div>
  <SidewaysScroll
    label={scores ? 'Score' : t('bookmarks.compare.basicInfo')}
    onscroll={({ currentTarget }) => header?.scrollTo({ left: currentTarget.scrollLeft, behavior: 'instant' })}>
    <ul role="list" class="m-0 list-none p-0">
      {#if scores}
        {#snippet total({ match }: Compared)}
          {#if match}<MatchScore score={match.score} showLabel={false} />{:else}{@render missing()}{/if}
        {/snippet}
        {@render row(ucFirst(t('components.matchScore.label')), total)}
        {#each categories as { id, name, color } (id)}
          {#snippet part(item: Compared)}
            {@const own = subMatchesOf(item).find(({ questionGroup }) => questionGroup.id === id)}
            <!-- The name of the category stands beside the row, and still names the gauge -->
            {#if own}<div class="gauge"><ScoreGauge score={own.score} label={name} {color} /></div>{:else}{@render missing()}{/if}
          {/snippet}
          {@render row(name, part)}
        {/each}
      {/if}
      {#if !scores && compared.some(({ nomination }) => nomination?.parentNomination)}
        {#snippet parent({ nomination }: Compared)}
          {#if nomination?.parentNomination}
            {@const list = nomination.parentNomination}
            <EntityTag entity={list} hideParent class={TAG_CLASS} />
            {#if list.parentNomination}
              <EntityTag entity={list.parentNomination} variant="short" class="mt-4 text-xs @min-[700px]:text-sm" />
            {/if}
          {:else}{@render missing()}{/if}
        {/snippet}
        {@render row(ucFirst(t(type === 'organization' ? 'common.alliance.singular' : 'common.electionList')), parent)}
      {/if}
      {#if !scores && compared.some(({ nomination }) => nomination?.electionSymbol)}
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
              label={t('bookmarks.compare.showAll', { name: entity.name, question: question.text })}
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

<style>
  .gauge :global([data-testid='score-gauge']) { display: block; }
  .gauge :global([data-testid='score-gauge'] > :last-child) { display: none; }
</style>
