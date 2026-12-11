<!--
@component An entity's ranking beside the voter's, as a table: a row per rank, the entity's choice on the left and the voter's on the right, under the headings of the Likert answer display, the entity's label and `questions.answers.yourAnswer`. The rank numbers are on the left only, in a column as wide as the largest rank.

- A rank both sides gave the same choice is one cell spanning both sides.
- Ids in either answer that are not among `options`, and repeats of an id, are skipped. A side with fewer ranks leaves its cells empty below its last one.
- When either side leaves a choice unranked, a last row lists each side's unranked choices.
- The layout is fixed with both sides one width; the choices wrap and align to the top of their cells.

### Properties
- `options`: The choices of the ranking question, in the order each side's unranked ones are listed.
- `entityAnswer`: The ids of the entity's ranked choices, best first.
- `voterAnswer`: The ids of the voter's ranked choices, best first.
- `entityLabel`: The heading of the entity's column.
- `caption`: The table's name, read by screen readers only.
- Any valid attributes of a `<table>` element.

### Accessibility
- The table is named by its visually hidden caption. Each rank is a row header and each side a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and both sides' headers in `headers` and starts with visually hidden text naming both sides, in the Likert display's form `{yourAnswer} & {entityLabel}`.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage
```tsx
<RankingCompare
  options={question.choices}
  entityAnswer={['a', 'b']}
  voterAnswer={['b', 'a']}
  entityLabel={entity.shortName}
  caption={question.text} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import RankNumber from './RankNumber.svelte';
  import type { Id } from '@openvaa/core';
  import type { AnyChoice } from '@openvaa/data';
  import type { RankingCompareProps } from './RankingCompare.type';

  let { options, entityAnswer, voterAnswer, entityLabel, caption, ...restProps }: RankingCompareProps = $props();

  const { t } = getComponentContext();

  const uid = $props.id();
  const entityHeader = `${uid}-entity`;
  const voterHeader = `${uid}-voter`;
  function rankHeader(index: number): string {
    return `${uid}-rank-${index}`;
  }

  /** The choices of a ranking that are among the options, each once, best first. */
  function rankedChoices(answer: Array<Id>): Array<AnyChoice> {
    return [...new Set(answer)].flatMap((id) => options.find((option) => option.id === id) ?? []);
  }

  /** The labels of the choices a ranking leaves out, joined into the not-ranked line, or `undefined` if it ranks all. */
  function notRankedList(ranked: Array<AnyChoice>): string | undefined {
    const labels = options.filter((option) => !ranked.includes(option)).map((option) => option.label);
    return labels.length
      ? t('components.ranking.notRankedList', { options: labels.join(t('common.multipleAnswerSeparator')) })
      : undefined;
  }

  const entityRanked = $derived(rankedChoices(entityAnswer));
  const voterRanked = $derived(rankedChoices(voterAnswer));
  const rows = $derived(
    Array.from({ length: Math.max(entityRanked.length, voterRanked.length) }, (_, index) => ({
      entity: entityRanked[index],
      voter: voterRanked[index]
    }))
  );
  const entityUnranked = $derived(notRankedList(entityRanked));
  const voterUnranked = $derived(notRankedList(voterRanked));
  const sharedPrefix = $derived(`${t('questions.answers.yourAnswer')} & ${entityLabel}: `);

  const headingClass = 'text-secondary text-xs font-normal uppercase text-start align-bottom';
</script>

{#snippet card(choice: AnyChoice | undefined, hiddenPrefix?: string)}
  {#if choice}
    <div class="bg-base-200 px-sm py-xs rounded-md break-words" data-testid="ranking-compare-item">
      {#if hiddenPrefix}<span class="sr-only">{hiddenPrefix}</span>{/if}<span data-testid="ranking-compare-label"
        >{choice.label}</span>
    </div>
  {/if}
{/snippet}

<table
  {...concatClass(restProps, 'border-spacing-x-sm w-full table-fixed border-separate border-spacing-y-8')}
  data-testid="ranking-compare">
  <caption class="sr-only">{caption}</caption>
  <colgroup>
    <!-- The fixed layout splits the two sides evenly; the rank column is as wide as the largest rank's digits -->
    <col style:width="{String(options.length).length * 1.2}ch" />
    <col />
    <col />
  </colgroup>
  <thead>
    <tr>
      <th class="sr-only" scope="col">{t('components.ranking.rankHeader')}</th>
      <th class={headingClass} scope="col" id={entityHeader}>{entityLabel}</th>
      <th class={headingClass} scope="col" id={voterHeader}>{t('questions.answers.yourAnswer')}</th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row, index}
      <tr data-testid="ranking-compare-row">
        <th class="py-xs align-top" scope="row" id={rankHeader(index)}>
          <span class="sr-only">{index + 1}</span><RankNumber n={index + 1} max={options.length} />
        </th>
        {#if row.entity && row.entity === row.voter}
          <td
            class="align-top"
            colspan="2"
            headers="{rankHeader(index)} {entityHeader} {voterHeader}"
            data-testid="ranking-compare-shared">
            {@render card(row.entity, sharedPrefix)}
          </td>
        {:else}
          <td class="align-top">{@render card(row.entity)}</td>
          <td class="align-top">{@render card(row.voter)}</td>
        {/if}
      </tr>
    {/each}
    {#if entityUnranked || voterUnranked}
      <tr class="text-secondary text-sm" data-testid="ranking-compare-unranked">
        <th class="align-top" scope="row"><span class="sr-only">{t('components.ranking.notRanked')}</span></th>
        <td class="align-top">{entityUnranked ?? ''}</td>
        <td class="align-top">{voterUnranked ?? ''}</td>
      </tr>
    {/if}
  </tbody>
</table>
