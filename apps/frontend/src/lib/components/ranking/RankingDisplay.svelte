<!--
@component A ranking, read-only: the ranked choices in rank order, each with its rank number, then, when some choice is unranked, a line listing the unranked ones.

Ids in `answer` that are not among `options`, and repeats of an id, are skipped, and the ranks of the others follow on without a gap.

### Properties
- `options`: The choices of the ranking question, in the order the unranked ones are listed.
- `answer`: The ids of the ranked choices, best first.
- Any valid attributes of a `<div>` element.

### Accessibility
- The ranking is an ordered list. Its own numbering is off, so `role="list"` keeps its semantics in WebKit, which drops them from a list styled `list-none`.
- Each rank number is hidden from assistive technology and the row states its rank in visually hidden text, so the number is read once.

### Usage
```tsx
<RankingDisplay options={question.choices} answer={['b', 'a']} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import RankNumber from './RankNumber.svelte';
  import type { RankingDisplayProps } from './RankingDisplay.type';

  let { options, answer, ...restProps }: RankingDisplayProps = $props();

  const { t } = getComponentContext();

  const ranked = $derived([...new Set(answer)].flatMap((id) => options.find((option) => option.id === id) ?? []));
  const unranked = $derived(options.filter((option) => !ranked.includes(option)));
</script>

<div {...concatClass(restProps, '')}>
  <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
  <ol
    role="list"
    class="gap-x-sm m-0 grid list-none grid-cols-[max-content_1fr] gap-y-8 p-0"
    data-testid="ranking-display">
    {#each ranked as choice, index (choice.id)}
      <li class="col-span-2 grid grid-cols-subgrid items-center">
        <RankNumber n={index + 1} max={options.length} />
        <div class="bg-base-200 px-sm py-xs rounded-md break-words">
          <span class="sr-only">{index + 1}</span>
          <span data-testid="ranking-display-label">{choice.label}</span>
        </div>
      </li>
    {/each}
  </ol>
  {#if unranked.length}
    <p class="small-label mt-md text-secondary" data-testid="ranking-display-unranked">
      {t('components.ranking.notRankedList', {
        options: unranked.map((choice) => choice.label).join(t('common.multipleAnswerSeparator'))
      })}
    </p>
  {/if}
</div>
