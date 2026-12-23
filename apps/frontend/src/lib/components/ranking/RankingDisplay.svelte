<!--
@component A ranking, read-only: the ranked choices in rank order, each with its rank number, then, when some choice is unranked, a line listing the unranked ones.

### Properties
- `options`: The choices of the ranking question, in the order the unranked ones are listed. Their number sets the width of the rank column.
- `ranked`: The ranked choices, best first.
- `rangeLabels`: The labels of the two ends of the ranking, shown above and below the list when given and not blank.
- Any valid attributes of a `<div>` element.

### Accessibility
- The ranking is an ordered list. Its own numbering is off, so `role="list"` keeps its semantics in WebKit, which drops them from a list styled `list-none`.
- Each rank number is hidden from assistive technology and the row states its rank in visually hidden text, so the number is read once.
- The range labels are plain text, read in document order around the list.

### Usage
```tsx
<RankingDisplay options={question.choices} ranked={question.getChoices(['b', 'a'])} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { RANK_CARD_CLASS, RANK_LIST_CLASS, RANK_ROW_CLASS } from './rankingClasses';
  import RankNumber from './RankNumber.svelte';
  import type { RankingDisplayProps } from './RankingDisplay.type';

  let { options, ranked, rangeLabels, ...restProps }: RankingDisplayProps = $props();

  const { t } = getComponentContext();

  const top = $derived(rangeLabels?.top?.trim() || undefined);
  const bottom = $derived(rangeLabels?.bottom?.trim() || undefined);

  const unranked = $derived(options.filter((option) => !ranked.some((choice) => choice.id === option.id)));
</script>

<div {...concatClass(restProps, '')}>
  {#if top}
    <p class="small-label mb-sm text-start wrap-anywhere" data-testid="ranking-display-range-top">{top}</p>
  {/if}
  <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
  <ol role="list" class={RANK_LIST_CLASS} data-testid="ranking-display">
    {#each ranked as choice, index (choice.id)}
      <li class={RANK_ROW_CLASS}>
        <RankNumber rank={index + 1} max={options.length} />
        <div class={cn(RANK_CARD_CLASS, 'wrap-anywhere')}>
          <span class="sr-only">{index + 1}</span>
          <span data-testid="ranking-display-label">{choice.label}</span>
        </div>
      </li>
    {/each}
  </ol>
  {#if bottom}
    <p class="small-label mt-sm text-start wrap-anywhere" data-testid="ranking-display-range-bottom">{bottom}</p>
  {/if}
  {#if unranked.length}
    <p class="small-label mt-md text-secondary wrap-anywhere" data-testid="ranking-display-unranked">
      {t('components.ranking.notRankedList', {
        options: unranked.map((choice) => choice.label).join(t('common.multipleAnswerSeparator'))
      })}
    </p>
  {/if}
</div>
