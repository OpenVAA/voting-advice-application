<!-- Stands in for the app's `Layout`: the header above, the page and the second column below it. -->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { bed } from './bed.svelte';
  import { column } from './column.svelte';
  import ColumnHost from './ColumnHost.svelte';
  import { page } from './page.svelte';
  import type { Side } from './column.svelte';
  import type { Snippet } from 'svelte';

  let { header, children }: { header: Snippet; children: Snippet } = $props();

  let main = $state<HTMLElement>();
  let columns = $state<HTMLElement>();
  let headerHeight = $state(0);
  let height = $state(innerHeight);
  let scrollY = $state(0);

  const areas = $derived(bed.knobs.scroll === 'areas' && column.isOpen);
  /** The header is not sticky, so the column is shorter by what shows of it. */
  const columnHeight = $derived(areas ? '100%' : `${height - Math.max(0, headerHeight - scrollY)}px`);

  /** What the page keeps in its place while its column changes width: what was pressed last, or the open card. */
  function anchor(): HTMLElement | undefined {
    const element = main?.querySelector<HTMLElement>('[aria-current="true"]') ?? document.activeElement;
    return element instanceof HTMLElement && main?.contains(element) ? (element.closest<HTMLElement>('li') ?? element) : undefined;
  }

  let offset = $state(0);

  // The layout follows in a second step, so that what is on the screen is measured before it changes.
  let shownView = page.view;
  $effect(() => {
    const next = column.wants;
    untrack(() => {
      if (!main || next === column.side) return;
      const isSamePage = shownView === page.view;
      const scroller = () => (areas ? main! : window);
      const element = anchor();
      const [left, top] = [main.getBoundingClientRect().left, element?.getBoundingClientRect().top ?? 0];
      const focused = document.activeElement;
      column.side = next;
      void tick().then(() => {
        if (!main || !isSamePage) return;
        if (element?.isConnected) scroller().scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' });
        // A card drawn in another way is a new element.
        if (focused && !focused.isConnected) element?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
        const dx = left - main.getBoundingClientRect().left;
        if (dx && !prefersReducedMotion())
          main.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      });
    });
  });
  $effect(() => {
    shownView = page.view;
  });
  $effect.pre(() => drawerHost.register());
  // With one scroll for everything, the column starts where the user is.
  $effect(() => {
    if (!drawerHost.levels.length) offset = 0;
    else if (columns) offset = Math.max(0, -columns.getBoundingClientRect().top);
  });
</script>

{#snippet content(side: Side)}
  {#if column.isOpen && column.content?.side === side}
    <aside aria-label={column.content.title()} hidden={column.hasPopup}>
      {@render column.content.children()}
    </aside>
  {/if}
{/snippet}

<svelte:window bind:innerHeight={height} bind:scrollY />

<div class="shell" class:areas data-scroll={bed.knobs.scroll} data-view={page.view} bind:clientWidth={column.width}>
  <div bind:clientHeight={headerHeight}>{@render header()}</div>
  <div
    bind:this={columns}
    class={['columns', column.isOpen && 'two', column.side]}
    style:--equal="{bed.knobs.equal}px"
    style:--column-height={columnHeight}
    style:--column-offset="{offset}px">
    <!-- At the start both in the document and on the screen, so that Tab goes the way the eye does. -->
    <ColumnHost side="start" />
    {@render content('start')}
    <main bind:this={main} tabindex="-1">{@render children()}</main>
    {@render content('end')}
    <ColumnHost side="end" />
  </div>
</div>

<style>
  .shell { min-height: 100dvh; background: var(--color-base-300); overflow-x: clip; }
  main { min-width: 0; grid-area: main; width: 100%; max-width: var(--main-max, 36rem); margin-inline: auto; outline: none; }
  /* The list narrows first, down to 22 rem; the column beside it keeps the width it has where the two become equal. */
  .columns { --main: minmax(22rem, 1fr); --second: minmax(0, max(min(36rem, (var(--equal) - 72px) / 2), 50% - 12px)); --both: 73.5rem; }
  [data-view='compare'] .columns { --main-max: 56rem; --main: minmax(0, 7fr); --second: minmax(0, 5fr); --both: 92rem; }
  .two { display: grid; grid-template: 'main second' auto / var(--main) var(--second); column-gap: 24px; align-items: start; max-width: calc(var(--both) + 48px); margin-inline: auto; padding-inline: 24px; }
  .two.start { grid-template: 'second main' auto / var(--second) var(--main); }
  .two > main { max-width: none; }
  aside { grid-area: second; position: sticky; top: 0; height: var(--column-height); min-width: 0; overflow-y: auto; padding-block: 16px; }
  aside { animation: fade 280ms; }
  [data-scroll='one'] aside { position: static; height: auto; }
  .areas { height: 100dvh; display: flex; flex-direction: column; }
  .areas .columns { flex: 1; min-height: 0; width: 100%; grid-template-rows: minmax(0, 1fr); align-items: stretch; }
  .areas main { overflow-y: auto; }
  @keyframes fade { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { aside { animation: none !important; } }
</style>
