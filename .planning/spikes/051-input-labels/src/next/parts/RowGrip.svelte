<!--
@component The handle a row is dragged by. Shows where a dragged row would land.
-->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import type { Attachment } from 'svelte/attachments';

  type Props = { index: number; count: number; rowId: string; gap?: number; handle: Attachment<HTMLElement> };
  let { index, count, rowId, gap, handle }: Props = $props();
</script>

{#snippet cue(position: string)}
  <span class="bg-primary pointer-events-none absolute inset-x-0 z-4 h-4 rounded-full {position}" aria-hidden="true"></span>
{/snippet}

{#if gap === index}{@render cue('-top-2')}{/if}
{#if gap === count && index === count - 1}{@render cue('-bottom-2')}{/if}
<span class="text-secondary ms-4 flex h-touch cursor-grab touch-none items-center select-none" aria-hidden="true" data-row-id={rowId} {@attach handle}><Icon name="dragHandle" /></span>
