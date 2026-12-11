<!--
@component A rank number, aligned to the end of a cell as wide as the largest rank `max`, so every number column has one width however many digits a rank has. Without `rank` it is an empty cell of that width.

The number is hidden from assistive technology, so the consumer must state the rank another way: in the name of the row's controls, or in visually hidden text.

### Properties
- `rank`: The rank to show. @default undefined
- `max`: The largest rank in the column, which sets the cell's width.
- Any valid attributes of a `<span>` element.

### Usage
```tsx
<RankNumber rank={2} max={12} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { RankNumberProps } from './RankNumber.type';

  let { rank, max, ...restProps }: RankNumberProps = $props();
</script>

<span {...concatClass(restProps, 'grid justify-items-end font-bold tabular-nums')} aria-hidden="true">
  <span class="col-start-1 row-start-1">{rank ?? ''}</span>
  <span class="invisible col-start-1 row-start-1">{max}</span>
</span>
