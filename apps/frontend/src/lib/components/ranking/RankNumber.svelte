<!--
@component A rank number, aligned to the end of a cell as wide as the largest rank `max`, so every number column has one width however many digits a rank has. Without `n` it is an empty cell of that width.

The number is hidden from assistive technology: the rank is part of the name of the row's controls.

### Properties
- `n`: The rank to show. @default undefined
- `max`: The largest rank in the column, which sets the cell's width.
- Any valid attributes of a `<span>` element.

### Usage
```tsx
<RankNumber n={2} max={12} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { RankNumberProps } from './RankNumber.type';

  let { n, max, ...restProps }: RankNumberProps = $props();
</script>

<span {...concatClass(restProps, 'grid justify-items-end font-bold tabular-nums')} aria-hidden="true">
  <span class="col-start-1 row-start-1">{n ?? ''}</span>
  <span class="invisible col-start-1 row-start-1">{max}</span>
</span>
