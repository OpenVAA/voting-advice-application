<!--
@component Rankings beside each other, such as the voter's and those of entities, as a table: a column for each ranking and a row for each rank, with the rank numbers on the left.

- Neighbouring rankings with the same choice at a rank share one cell.
- A ranking with fewer ranks leaves its cells empty below its last one.
- A ranking of nothing has the mark of a missing answer at the first rank.
- The range labels, when given and not blank, are one-cell rows over all columns: the top one first, the bottom one after the last rank.
- The columns are of one width; the choices wrap and align to the top of their cells.
- With one ranking besides the voter's, the columns are headed by `questions.answers.yourAnswer` and the answerer's short name. With several, the answerers are headed by their markers, the choices in the voter's place have the primary colour, and the table scrolls sideways when the columns do not fit, with the rank numbers kept in view.

### Properties
- `options`: The choices of the ranking question, whose number sets the width of the rank column.
- `rankings`: The rankings in the order to show them, each as `{ answerer, ranked }`. The voter's own has no `answerer`.
- `caption`: The table's name, read by screen readers only.
- `rangeLabels`: The labels of the two ends of the ranking.
- `hideHeadings`: Whether only assistive technology gets the columns' headings, for a table under columns headed already.
- `onShadedBg`: Whether the ranking is on a shaded background.
- Any valid attributes of a `<table>` element.

### Accessibility
- The table is named by its visually hidden caption. Each rank is a row header and each ranking a column header, so a screen reader names every cell by its rank and side.
- A screen reader names a spanned cell by its first column header only, so a shared cell lists the rank's and all its sides' headers in `headers` and starts with visually hidden text naming the sides.
- Each rank number is hidden from assistive technology and its row header states the rank in visually hidden text, so the number is read once.
- The element ids come from `$props.id()`, so two tables on one page share none.

### Usage
```tsx
<RankingCompare
  options={question.choices}
  rankings={[
    { answerer: { entity }, ranked: question.getChoices(entityAnswer) },
    { ranked: question.getChoices(voterAnswer) }
  ]}
  caption={question.text} />
```
-->

<script lang="ts">
  import { SidewaysScroll } from '#lib/components/sidewaysScroll/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { shownRangeLabels } from './rangeLabels';
  import { RANGE_LABEL_CLASS, rankCardClass } from './rankingClasses';
  import RankNumber from './RankNumber.svelte';
  import AnswerMarker from '../questions/AnswerMarker.svelte';
  import type { AnyChoice } from '@openvaa/data';
  import type { ComparedRanking, RankingCompareProps } from './RankingCompare.type';

  let {
    options,
    rankings,
    caption,
    rangeLabels,
    hideHeadings = false,
    onShadedBg = false,
    ...restProps
  }: RankingCompareProps = $props();

  const { t } = getComponentContext();

  /** The narrowest a column can be, in pixels. */
  const MIN_COLUMN_WIDTH = 84;

  const uid = $props.id();
  function sideHeader(index: number): string {
    return `${uid}-side-${index}`;
  }
  function rankHeader(index: number): string {
    return `${uid}-rank-${index}`;
  }

  /** Whether several others are compared, so that there is no room for their names. */
  const crowded = $derived(rankings.filter(({ answerer }) => answerer).length > 1);
  const own = $derived(rankings.find(({ answerer }) => !answerer)?.ranked);
  const ranks = $derived(Math.max(0, ...rankings.map(({ ranked }) => ranked.length)));
  const range = $derived(shownRangeLabels(rangeLabels));
  const rankWidth = $derived(`${String(options.length).length * 1.2}ch`);

  /** The cells of a rank, one for all neighbouring rankings with the same choice there. */
  function cellsAt(rank: number): Array<{ sides: Array<number>; choice: AnyChoice | undefined }> {
    const cells = new Array<{ sides: Array<number>; choice: AnyChoice | undefined }>();
    for (const [index, { ranked }] of rankings.entries()) {
      const choice = ranked[rank];
      const last = cells.at(-1);
      if (choice && last?.choice?.id === choice.id) last.sides.push(index);
      else cells.push({ sides: [index], choice });
    }
    return cells;
  }

  function headingOf({ answerer }: ComparedRanking): string {
    if (!answerer) return t('questions.answers.yourAnswer');
    return crowded ? answerer.entity.name : answerer.entity.shortName;
  }

  /** The text that names the sides of a shared cell. */
  function sharedPrefix(sides: Array<number>): string {
    const others = sides
      .map((index) => rankings[index])
      .filter(({ answerer }) => answerer)
      .map(headingOf)
      .join(', ');
    const both =
      others && sides.some((index) => !rankings[index].answerer)
        ? t('questions.answers.yourAndOtherAnswer', { other: others })
        : others;
    return `${t('components.ranking.sharedCell', { both })} `;
  }

  /** Whether the choice is the voter's at the rank, which is marked where they are compared with several others. */
  function isMarked(rank: number, choice: AnyChoice): boolean {
    return crowded && own?.[rank]?.id === choice.id;
  }

  const rankCellClass = $derived(['sticky start-0 z-1', onShadedBg ? 'bg-base-300' : 'bg-base-100']);
</script>

<SidewaysScroll label={caption}>
  <table
    {...concatClass(
      restProps,
      `w-full table-fixed border-separate border-spacing-y-8 ${crowded ? 'border-spacing-x-4 text-sm' : 'border-spacing-x-sm'}`
    )}
    style:min-width={crowded ? `${rankings.length * MIN_COLUMN_WIDTH}px` : undefined}
    data-testid="ranking-compare">
    <caption class="sr-only">{caption}</caption>
    <colgroup>
      <!-- The fixed layout splits the sides evenly; the rank column is as wide as the largest rank's digits -->
      <col style:width={rankWidth} />
      {#each rankings as _}<col />{/each}
    </colgroup>
    <thead>
      <tr>
        <th class={rankCellClass} scope="col"><span class="sr-only">{t('components.ranking.rankHeader')}</span></th>
        {#each rankings as ranking, index}
          {@const { answerer } = ranking}
          {#if crowded}
            <th class="text-primary align-middle font-bold" scope="col" id={sideHeader(index)}>
              {#if answerer && !hideHeadings}<AnswerMarker {answerer} class="mx-auto" />{/if}
              <span class={[(answerer || hideHeadings) && 'sr-only']}>{headingOf(ranking)}</span>
            </th>
          {:else}
            <th
              class="text-secondary text-start align-bottom text-xs font-normal uppercase"
              scope="col"
              id={sideHeader(index)}><span class={[hideHeadings && 'sr-only']}>{headingOf(ranking)}</span></th>
          {/if}
        {/each}
      </tr>
    </thead>
    <tbody>
      {#if range.top}
        <tr data-testid="ranking-compare-range-top">
          <td class={RANGE_LABEL_CLASS} colspan={rankings.length + 1}>{range.top}</td>
        </tr>
      {/if}
      {#each { length: ranks }, rank}
        <tr data-testid="ranking-compare-row">
          <th class={['py-xs align-top', rankCellClass]} scope="row" id={rankHeader(rank)}>
            <span class="sr-only">{rank + 1}</span><RankNumber rank={rank + 1} max={options.length} />
          </th>
          {#each cellsAt(rank) as { sides, choice }}
            {@const shared = sides.length > 1}
            <td
              class="align-top"
              colspan={shared ? sides.length : undefined}
              headers={shared ? [rankHeader(rank), ...sides.map(sideHeader)].join(' ') : undefined}
              data-testid={shared ? 'ranking-compare-shared' : undefined}>
              {#if choice}
                <div
                  class={cn(
                    rankCardClass(onShadedBg),
                    'break-words',
                    crowded && 'hyphens-label px-6 wrap-anywhere',
                    isMarked(rank, choice) && 'text-primary font-bold'
                  )}
                  data-testid="ranking-compare-item">
                  {#if shared}<span class="sr-only">{sharedPrefix(sides)}</span>{/if}<span
                    data-testid="ranking-compare-label">{choice.label}</span>
                </div>
              {:else if rank === 0}
                <span class="text-secondary block text-center">{t('common.missingAnswer')}</span>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
      {#if range.bottom}
        <tr data-testid="ranking-compare-range-bottom">
          <td class={RANGE_LABEL_CLASS} colspan={rankings.length + 1}>{range.bottom}</td>
        </tr>
      {/if}
    </tbody>
  </table>
</SidewaysScroll>
