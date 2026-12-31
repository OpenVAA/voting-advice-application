<!-- The part of the app's `Layout` that hosts the drawers: beside the page where there is room, and over it where there is not. -->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { DrawerHost, drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { bed } from './bed.svelte';
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  const MIN_COLUMN = 29.75;
  let width = $state(document.documentElement.clientWidth);
  let windowHeight = $state(0);
  let scrollY = $state(0);
  let top = $state<HTMLElement>();
  const minWidth = $derived(bed.comparing ? 44 : 22);
  const maxWidth = $derived(bed.comparing ? 56 : 36);
  const above = $derived.by(() => {
    void [scrollY, windowHeight, drawerHost.placedSide];
    return Math.max(0, top?.getBoundingClientRect().top ?? 0);
  });
  $effect.pre(() => {
    drawerHost.hasRoom = width >= Math.max(900, (minWidth + MIN_COLUMN + 4) * 16);
  });
  $effect(() => {
    const next = drawerHost.columnSide;
    untrack(() => {
      if (next === drawerHost.placedSide) return;
      // The pressed element stays at its height on the screen
      const held = document.activeElement;
      const before = held?.getBoundingClientRect().top ?? 0;
      void tick().then(async () => {
        drawerHost.placedSide = next;
        await tick();
        if (held?.isConnected && held !== document.body) scrollBy({ top: held.getBoundingClientRect().top - before, behavior: 'instant' });
      });
    });
  });
</script>

<svelte:window bind:innerHeight={windowHeight} bind:scrollY />

<div bind:clientWidth={width} bind:this={top} class="overflow-x-clip">
  <div
    class={drawerHost.placedSide ? 'mx-auto grid w-full max-w-(--two-columns) grid-cols-[minmax(0,1fr)_var(--column)] pe-24 [grid-template-areas:"main_column"]' : 'contents'}
    style:--column="clamp({MIN_COLUMN}rem, min(50% - 1.25rem, 100% - {minWidth + 2.5}rem), 36rem)"
    style:--two-columns="{maxWidth + 40}rem"
    style:--column-height="{windowHeight - above}px">
    <DrawerHost side="start" />
    <main class="flex min-w-0 flex-col [grid-area:main]">{@render children()}</main>
    <DrawerHost side="end" />
  </div>
</div>
