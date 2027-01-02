<!--@component An area that waits for data. The sign comes only after a grace period, so that a quick answer shows none, and it fades in and out. By option the old content stays, faded, or is hidden. -->
<script lang="ts" module>
  const GRACE = 300;
</script>

<script lang="ts">
  import { fade } from 'svelte/transition';
  import { Loading } from '#lib/components/loading/index.ts';
  import { bed } from './bed.svelte';
  import type { Snippet } from 'svelte';

  let { waiting, children }: { waiting: boolean; children: Snippet } = $props();
  let shown = $state(false);
  $effect(() => {
    if (!waiting) {
      shown = false;
      return;
    }
    const timer = setTimeout(() => (shown = true), GRACE);
    return () => clearTimeout(timer);
  });
</script>

<div class="waits" aria-busy={waiting}>
  <div class="waits-content {bed.knobs.waiting}" class:faded={shown} inert={shown}>{@render children()}</div>
  <div class="waits-sign" role="status">
    {#if shown}<div transition:fade={{ duration: 200 }}><Loading size="lg" /></div>{/if}
  </div>
</div>
