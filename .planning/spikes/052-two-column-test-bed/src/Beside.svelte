<!-- Permanent content of the second column: beside the page when there is room, in its own place in the page when there is not. -->
<script lang="ts">
  import { column } from './column.svelte';
  import type { Side } from './column.svelte';
  import type { Snippet } from 'svelte';

  let { title, side = 'end', narrow = 'inline', children }: { title: string; side?: Side; narrow?: 'inline' | 'hidden'; children: Snippet } = $props();

  $effect.pre(() => {
    if (!column.hasRoom) return;
    const own = { title: () => title, side, children };
    column.content = own;
    return () => {
      if (column.content === own) column.content = undefined;
    };
  });
</script>

{#if !column.hasRoom && narrow === 'inline'}{@render children()}{/if}
