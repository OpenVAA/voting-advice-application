<!--
@component The handle a row of an ordered list is dragged by, and the cue at the row's edge that shows where a dragged row would land. The row is the closest positioned ancestor. Hidden from assistive technology: every drag has a button equivalent.

### Properties
See `RowHandle.type.ts`.
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import DropCue from './DropCue.svelte';
  import type { RowHandleProps } from './RowHandle.type';

  let { index, count, itemId, gap, handle, joined = false }: RowHandleProps = $props();
</script>

{#if gap === index}
  <DropCue class={joined ? '-top-2' : '-top-6'} />
{/if}
{#if gap === count && index === count - 1}
  <DropCue class={joined ? '-bottom-2' : '-bottom-6'} />
{/if}
<span
  class="text-secondary h-touch flex cursor-grab touch-none items-center select-none"
  aria-hidden="true"
  data-testid="ranking-drag-handle"
  data-item-id={itemId}
  {@attach handle}><Icon name="dragHandle" /></span>
