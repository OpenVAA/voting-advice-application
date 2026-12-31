<!-- A box that scrolls sideways once its content is wider, and is then reachable by the keyboard. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let { label, children }: { label: string; children: Snippet } = $props();
  let outer = $state(0);
  let inner = $state(0);
  const scrolls = $derived(inner > outer);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" bind:clientWidth={outer} tabindex={scrolls ? 0 : undefined} role={scrolls ? 'region' : undefined} aria-label={scrolls ? label : undefined}>
  <div class="inner" bind:offsetWidth={inner}>{@render children()}</div>
</div>

<style>
  .scroll { position: relative; overflow-x: auto; }
  .scroll:focus-visible { outline: 2px solid var(--color-base-content); }
  .inner { min-width: min-content; }
</style>
