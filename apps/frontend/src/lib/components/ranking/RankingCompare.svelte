<!--
@component Another side's ranking, such as an entity's, beside the voter's, as a table: a row per rank, the other side's choice on the left and the voter's on the right, under the headings `QuestionChoices` uses in display mode, `otherLabel` and `questions.answers.yourAnswer`. The rank numbers are on the left only, in a column as wide as the largest rank.

- A rank both sides gave the same choice is one cell spanning both sides.
- A side with fewer ranks leaves its cells empty below its last one.
- When either side leaves a choice unranked, a last row lists each side's unranked choices.
- The range labels, when given and not blank, are one-cell rows over all columns: the top one first, the bottom one after the last rank.
- The layout is fixed with both sides one width; the choices wrap and align to the top of their cells.

### Properties
- `options`: The choices of the ranking question, in the order each side's unranked ones are listed. Their number sets the width of the rank column.
- `ranked`: The voter's ranked choices, best first.
- `otherRanked`: The other side's ranked choices, best first.
- `otherLabel`: The heading of the other side's column.
- `caption`: The table's name, read by screen readers only.
- `rangeLabels`: The labels of the two ends of the ranking.
- Any valid attributes of a `<table>` element.

### Accessibility
- The table is named by its visually hidden caption. Each rank is a row header and each side a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and both sides' headers in `headers` and starts with visually hidden text naming both sides, with the message `QuestionChoices` uses, `questions.answers.yourAndOtherAnswer`.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage
```tsx
<RankingCompare
  options={question.choices}
  ranked={question.getChoices(voterAnswer)}
  otherRanked={question.getChoices(entityAnswer)}
  otherLabel={entity.shortName}
  caption={question.text} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { shownRangeLabels } from './rangeLabels';
  import { RANGE_LABEL_CLASS, rankCardClass } from './rankingClasses';
  import RankNumber from './RankNumber.svelte';
  import type { AnyChoice } from '@openvaa/data';
  import type { RankingCompareProps } from './RankingCompare.type';

  let {
    options,
    ranked,
    otherRanked,
    otherLabel,
    caption,
    rangeLabels,
    onShadedBg = false,
    ...restProps
  }: RankingCompareProps = $props();

  const { t } = getComponentContext();

  const uid = $props.id();
  const otherHeader = `${uid}-other`;
  const ownHeader = `${uid}-own`;
  function rankHeader(index: number): string {
    return `${uid}-rank-${index}`;
  }

  /** The labels of the choices a ranking leaves out, joined into the not-ranked line, or `undefined` if it ranks all. */
  function notRankedList(choices: Array<AnyChoice>): string | undefined {
    const labels = options
      .filter((option) => !choices.some((choice) => choice.id === option.id))
      .map((option) => option.label);
    return labels.length
      ? t('components.ranking.notRankedList', { options: labels.join(t('common.multipleAnswerSeparator')) })
      : undefined;
  }

  const rows = $derived(
    Array.from({ length: Math.max(otherRanked.length, ranked.length) }, (_, index) => ({
      other: otherRanked[index],
      own: ranked[index]
    }))
  );
  const range = $derived(shownRangeLabels(rangeLabels));
  const otherUnranked = $derived(notRankedList(otherRanked));
  const ownUnranked = $derived(notRankedList(ranked));
  const sharedPrefix = $derived(
    `${t('components.ranking.sharedCell', { both: t('questions.answers.yourAndOtherAnswer', { other: otherLabel }) })} `
  );

  const headingClass = 'text-secondary text-xs font-normal uppercase text-start align-bottom';
</script>

{#snippet card(choice: AnyChoice | undefined, hiddenPrefix?: string)}
  {#if choice}
    <div class={cn(rankCardClass(onShadedBg), 'break-words')} data-testid="ranking-compare-item">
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
      <th class={headingClass} scope="col" id={otherHeader}>{otherLabel}</th>
      <th class={headingClass} scope="col" id={ownHeader}>{t('questions.answers.yourAnswer')}</th>
    </tr>
  </thead>
  <tbody>
    {#if range.top}
      <tr data-testid="ranking-compare-range-top">
        <td class={RANGE_LABEL_CLASS} colspan="3">{range.top}</td>
      </tr>
    {/if}
    {#each rows as row, index}
      <tr data-testid="ranking-compare-row">
        <th class="py-xs align-top" scope="row" id={rankHeader(index)}>
          <span class="sr-only">{index + 1}</span><RankNumber rank={index + 1} max={options.length} />
        </th>
        {#if row.other && row.other.id === row.own?.id}
          <td
            class="align-top"
            colspan="2"
            headers="{rankHeader(index)} {otherHeader} {ownHeader}"
            data-testid="ranking-compare-shared">
            {@render card(row.other, sharedPrefix)}
          </td>
        {:else}
          <td class="align-top">{@render card(row.other)}</td>
          <td class="align-top">{@render card(row.own)}</td>
        {/if}
      </tr>
    {/each}
    {#if range.bottom}
      <tr data-testid="ranking-compare-range-bottom">
        <td class={RANGE_LABEL_CLASS} colspan="3">{range.bottom}</td>
      </tr>
    {/if}
    {#if otherUnranked || ownUnranked}
      <tr class="text-secondary text-sm wrap-anywhere" data-testid="ranking-compare-unranked">
        <th class="align-top" scope="row"><span class="sr-only">{t('components.ranking.notRanked')}</span></th>
        <td class="align-top">{otherUnranked ?? ''}</td>
        <td class="align-top">{ownUnranked ?? ''}</td>
      </tr>
    {/if}
  </tbody>
</table>
