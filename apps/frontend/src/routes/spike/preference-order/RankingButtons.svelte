<!--
@component Spike 041a: the ranking with a Move up and a Move down button on each row, as the ordered `select-multiple` has today.

Rows are rendered by position, so a move changes the rows' text and the pressed button keeps focus.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { OrderedSelection } from './orderedSelection.svelte';
  import RankingPool from './RankingPool.svelte';
  import { createNativeSortable, createPointerSortable } from './sortable.svelte';
  import { log } from './spikeLog.svelte';
  import type { Id } from '@openvaa/core';

  type Item = { id: Id; label: string };

  let {
    id,
    label,
    items,
    value = $bindable([]),
    variant = '041a',
    drag
  }: {
    id: string;
    label: string;
    items: Array<Item>;
    value?: Array<Id>;
    variant?: string;
    drag?: 'native' | 'pointer';
  } = $props();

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

  /** Not reactive: the drag kind is fixed for the component's life. */
  // svelte-warning: accepted — spike: the variant never changes after mount
  const sortable = drag && (drag === 'native' ? createNativeSortable : createPointerSortable)(selection, (itemId, rank, from) => {
    const item = items.find((i) => i.id === itemId)!;
    log(variant, from === 'pool' ? 'drag-add' : 'drag-move', `${item.label} → ${rank}`);
    announce(`${item.label}, ${position(rank - 1)}.${from === 'pool' && selection.pool.length ? ` ${selection.pool.length} left to rank.` : ''}`);
  });
  const dragHandle = sortable ? sortable.handle : undefined;
  const dropZone = sortable ? sortable.zone : undefined;

  const position = (index: number) => `rank ${index + 1} of ${items.length}`;

  async function handleAdd(item: Item, rank: number): Promise<void> {
    log(variant, 'add', `${item.label} → ${rank}`);
    const left = selection.pool.length;
    announce(`${item.label} ranked ${rank} of ${items.length}. ${left ? `${left} left to rank.` : 'All ranked.'}`);
    if (!left) {
      await tick();
      const target =
        root?.querySelector<HTMLButtonElement>(`[data-move="up"][data-index="${rank - 1}"]`) ??
        root?.querySelector<HTMLElement>(`#${id}-ranking-heading`);
      target?.focus();
    }
  }

  async function handleMove(item: Item, index: number, direction: 'up' | 'down'): Promise<void> {
    const to = selection.moveBy(item.id, direction === 'up' ? -1 : 1);
    if (to < 0) return;
    log(variant, 'move', `${item.label} ${index + 1} → ${to + 1}`);
    await tick();
    const same = root?.querySelector<HTMLButtonElement>(`[data-move="${direction}"][data-index="${to}"]`);
    const other = root?.querySelector<HTMLButtonElement>(
      `[data-move="${direction === 'up' ? 'down' : 'up'}"][data-index="${to}"]`
    );
    (same && !same.disabled ? same : other)?.focus();
    announce(`${item.label}, ${position(to)}`);
  }
</script>

<div bind:this={root} data-testid="ranking-{variant}" class="max-w-md">
  <h3 id="{id}-ranking-heading" tabindex="-1" class="text-md mb-sm">{label}: your ranking</h3>
  <div class="min-h-[3rem] rounded-md border-2 border-dashed border-base-300 p-xs" data-testid="ranking-list" {@attach dropZone}>
  <ol class="flex flex-col gap-xs">
    {#each selection.selected as item, index}
      {#if sortable?.gap === index}<li class="h-1 rounded bg-primary" aria-hidden="true" data-testid="drop-cue"></li>{/if}
      <li class="flex items-center gap-sm rounded-md bg-base-200 px-sm py-xs" class:opacity-40={sortable?.draggingId === item.id} data-ranked-item data-item-id={item.id} data-index={index}>
        {#if dragHandle}
          <span class="cursor-grab touch-none select-none px-xs text-secondary" aria-hidden="true" data-item-id={item.id} {@attach dragHandle}>⠿</span>
        {/if}
        <span class="w-8 shrink-0 text-right font-bold" aria-hidden="true">{index + 1}.</span>
        <span class="grow" data-testid="ranked-label">{item.label}</span>
        <button
          type="button"
          class="btn btn-ghost btn-xs"
          data-move="up"
          data-index={index}
          aria-label="Move {item.label} up, {position(index)}"
          disabled={index === 0}
          onclick={() => handleMove(item, index, 'up')}>▲</button>
        <button
          type="button"
          class="btn btn-ghost btn-xs"
          data-move="down"
          data-index={index}
          aria-label="Move {item.label} down, {position(index)}"
          disabled={index === selection.selected.length - 1}
          onclick={() => handleMove(item, index, 'down')}>▼</button>
      </li>
    {/each}
    {#if sortable && sortable.gap === selection.selected.length}<li class="h-1 rounded bg-primary" aria-hidden="true" data-testid="drop-cue"></li>{/if}
  </ol>
  {#if !selection.selected.length}
    <p class="p-sm text-secondary">Choose the items below in your order of preference.</p>
  {/if}
  </div>
  <RankingPool {id} {selection} onAdd={handleAdd} {dragHandle} />
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
</div>
