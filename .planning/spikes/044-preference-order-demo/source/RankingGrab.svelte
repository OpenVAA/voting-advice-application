<!--
@component Spike 041b: the ranking as one tab stop. Arrow keys move between rows; Space or Enter grabs a row, the arrow keys (and Home/End) then move it, Space or Enter drops it and Escape returns it to where it was grabbed.

Each row is a button with `aria-roledescription="sortable item"`, `aria-pressed` while grabbed, and the instructions in its `aria-describedby` (the dnd-kit / react-beautiful-dnd pattern; `aria-grabbed` is deprecated). Rows are keyed, so the grabbed row's node moves; focus is restored to it after each move.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';
  import RankingPool from './RankingPool.svelte';
  import { log } from './spikeLog.svelte';
  import type { Id } from '@openvaa/core';

  type Item = { id: Id; label: string };

  let {
    id,
    label,
    items,
    value = $bindable([]),
    variant = '041b'
  }: { id: string; label: string; items: Array<Item>; value?: Array<Id>; variant?: string } = $props();

  const selection = new OrderedSelection<Item>({
    items: () => items,
    value: () => value,
    onChange: (v) => (value = v),
    options: () => ({ ordered: true, removable: false })
  });

  const announcer = createLiveAnnouncer();
  function announce(text: string): void {
    log(variant, 'announce', text);
    announcer.announce(text);
  }

  let root: HTMLElement | undefined = $state();
  /** The row in the tab order. */
  let activeIndex = $state(0);
  /** The grabbed item and where it was grabbed. */
  let grabbed = $state<{ id: Id; from: number }>();

  function position(index: number) {
    return `rank ${index + 1} of ${items.length}`;
  }

  async function focusRow(index: number): Promise<void> {
    activeIndex = index;
    await tick();
    const row = root?.querySelectorAll<HTMLButtonElement>('[data-ranked-item]')[index];
    row?.focus();
    log(
      variant,
      'focus',
      `row ${index + 1} ${document.activeElement === row ? 'ok' : 'LOST → ' + document.activeElement?.tagName}`
    );
  }

  async function handleKeydown(event: KeyboardEvent, item: Item, index: number): Promise<void> {
    const last = selection.selected.length - 1;
    const target =
      event.key === 'ArrowUp'
        ? index - 1
        : event.key === 'ArrowDown'
          ? index + 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined;

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!grabbed) {
        grabbed = { id: item.id, from: index };
        log(variant, 'grab', item.label);
        announce(
          `Grabbed ${item.label}, ${position(index)}. Up and down arrows move it, Space drops it, Escape cancels.`
        );
      } else {
        log(variant, 'drop', `${item.label} @ ${index + 1}`);
        announce(`Dropped ${item.label} at ${position(index)}.`);
        grabbed = undefined;
      }
      return;
    }
    if (event.key === 'Escape' && grabbed) {
      event.preventDefault();
      const { from } = grabbed;
      selection.move(item.id, from);
      grabbed = undefined;
      log(variant, 'cancel', `${item.label} → ${from + 1}`);
      await focusRow(from);
      announce(`Move cancelled. ${item.label} returned to ${position(from)}.`);
      return;
    }
    if (target === undefined || target < 0 || target > last) return;
    event.preventDefault();
    if (grabbed) {
      const to = selection.move(item.id, target);
      if (to < 0) return;
      log(variant, 'move', `${item.label} ${index + 1} → ${to + 1}`);
      await focusRow(to);
      announce(`${item.label}, ${position(to)}.`);
    } else {
      await focusRow(target);
    }
  }

  async function handleAdd(item: Item, rank: number): Promise<void> {
    log(variant, 'add', `${item.label} → ${rank}`);
    const left = selection.pool.length;
    announce(
      `${item.label} ranked ${rank} of ${items.length}. ${left ? `${left} left to rank.` : 'All ranked. Reorder in the list above.'}`
    );
    if (!left) await focusRow(rank - 1);
  }
</script>

<div bind:this={root} data-testid="ranking-{variant}" class="max-w-md">
  <h3 id="{id}-ranking-heading" class="text-md mb-sm">{label}: your ranking</h3>
  <p id="{id}-instructions" class="sr-only">
    Press Space to grab. Up and down arrows move it, Space drops it, Escape cancels.
  </p>
  <div class="border-base-300 p-xs min-h-[3rem] rounded-md border-2 border-dashed" data-testid="ranking-list">
    <ol class="gap-xs flex flex-col" aria-labelledby="{id}-ranking-heading">
      {#each selection.selected as item, index (item.id)}
        <li>
          <button
            type="button"
            class="gap-sm bg-base-200 px-sm py-xs flex w-full items-center rounded-md text-left"
            class:ring-2={grabbed?.id === item.id}
            class:ring-primary={grabbed?.id === item.id}
            data-ranked-item
            data-item-id={item.id}
            tabindex={index === Math.min(activeIndex, selection.selected.length - 1) ? 0 : -1}
            aria-roledescription="sortable item"
            aria-describedby="{id}-instructions"
            aria-pressed={grabbed?.id === item.id}
            onfocus={() => (activeIndex = index)}
            onblur={() => grabbed?.id === item.id && log(variant, 'blur-while-grabbed', item.label)}
            onkeydown={(e) => handleKeydown(e, item, index)}>
            <span class="w-6 text-right font-bold">{index + 1}.</span>
            <span class="grow" data-testid="ranked-label">{item.label}</span>
          </button>
        </li>
      {/each}
    </ol>
    {#if !selection.selected.length}
      <p class="p-sm text-secondary">Choose the items below in your order of preference.</p>
    {/if}
  </div>
  <RankingPool {id} {selection} max={items.length} onAdd={handleAdd} />
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
</div>
