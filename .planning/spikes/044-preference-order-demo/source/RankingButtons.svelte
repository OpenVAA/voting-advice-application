<!--
@component Spike 041a: the ranking with a Move up and a Move down button on each row, as the ordered `select-multiple` has today.

Rows are rendered by position, so a move changes the rows' text and the pressed button keeps focus.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';
  import RankingPool from './RankingPool.svelte';
  import RankNumber from './RankNumber.svelte';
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
    drag,
    poolStyle = 'chips',
    removable = false
  }: {
    id: string;
    label: string;
    items: Array<Item>;
    value?: Array<Id>;
    variant?: string;
    drag?: 'native' | 'pointer';
    /** `rows` draws the pool items like the ranked rows, without the move buttons. */
    poolStyle?: 'chips' | 'rows';
    /** Whether a ranked item can be returned to the pool, for a partial ranking. */
    removable?: boolean;
  } = $props();

  const selection = new OrderedSelection<Item>({
    items: () => items,
    value: () => value,
    onChange: (v) => (value = v),
    options: () => ({ ordered: true, removable })
  });

  const announcer = createLiveAnnouncer();
  function announce(text: string): void {
    log(variant, 'announce', text);
    announcer.announce(text);
  }

  let root: HTMLElement | undefined = $state();

  /** Not reactive: the drag kind is fixed for the component's life. */
  // svelte-warning: accepted — spike: the variant never changes after mount
  const sortable =
    drag &&
    (drag === 'native' ? createNativeSortable : createPointerSortable)(selection, (itemId, rank, from) => {
      const item = items.find((i) => i.id === itemId)!;
      log(variant, from === 'pool' ? 'drag-add' : 'drag-move', `${item.label} → ${rank}`);
      announce(from === 'pool' ? added(item, rank) : moved(item, rank - 1));
    });
  const dragHandle = sortable ? sortable.handle : undefined;
  const dropZone = sortable ? sortable.zone : undefined;

  function position(index: number) {
    return `rank ${index + 1} of ${items.length}`;
  }
  function left() {
    return selection.pool.length ? `${selection.pool.length} left to rank.` : 'All ranked.';
  }
  function added(item: Item, rank: number) {
    return `Added ${item.label} at rank ${rank} of ${items.length}. ${left()}`;
  }
  function moved(item: Item, index: number) {
    return `Moved ${item.label} to ${position(index)}.`;
  }
  /** The cue of the insertion point, hidden where a drop would not change the order. */
  const cue = $derived(sortable?.gap);

  async function handleAdd(item: Item, rank: number): Promise<void> {
    log(variant, 'add', `${item.label} → ${rank}`);
    announce(added(item, rank));
    if (selection.complete) {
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
    announce(moved(item, to));
  }

  async function handleRemove(item: Item, index: number): Promise<void> {
    if (!selection.remove(item.id)) return;
    log(variant, 'remove', `${item.label} from ${index + 1}`);
    announce(`Removed ${item.label} from the ranking. ${left()}`);
    await tick();
    const count = selection.selected.length;
    const target = count
      ? root?.querySelector<HTMLButtonElement>(`[data-remove][data-index="${Math.min(index, count - 1)}"]`)
      : root?.querySelector<HTMLElement>(`#${id}-ranking-heading`);
    target?.focus();
  }
</script>

<div bind:this={root} data-testid="ranking-{variant}" class="max-w-md">
  <h3 id="{id}-ranking-heading" tabindex="-1" class="text-md mb-sm">{label}: your ranking</h3>
  <div class="min-h-[3rem]" data-testid="ranking-list" {@attach dropZone}>
    {#if selection.selected.length}
      <!-- The rank numbers sit outside the rows in a column as wide as the largest rank, and stay put while a row is dragged. The cue is absolute in the 8px gap, so it moves no row. -->
      <ol class="gap-x-sm m-0 grid list-none grid-cols-[max-content_1fr] gap-y-8 p-0">
        {#each selection.selected as item, index}
          <li class="col-span-2 grid grid-cols-subgrid items-center">
            <RankNumber n={index + 1} max={items.length} />
            <div
              class="gap-sm bg-base-200 px-sm py-xs relative flex grow items-center rounded-md"
              class:opacity-40={sortable?.draggingId === item.id}
              data-ranked-item
              data-drag-source
              data-item-id={item.id}
              data-index={index}>
              {#if cue === index}
                <span
                  class="bg-primary pointer-events-none absolute inset-x-0 -top-6 h-4 rounded-full"
                  aria-hidden="true"
                  data-testid="drop-cue"></span>
              {/if}
              {#if cue === selection.selected.length && index === selection.selected.length - 1}
                <span
                  class="bg-primary pointer-events-none absolute inset-x-0 -bottom-6 h-4 rounded-full"
                  aria-hidden="true"
                  data-testid="drop-cue"></span>
              {/if}
              {#if dragHandle}
                <span
                  class="text-secondary flex cursor-grab touch-none select-none"
                  aria-hidden="true"
                  data-item-id={item.id}
                  {@attach dragHandle}><Icon name="dragHandle" /></span>
              {/if}
              <span class="grow" data-testid="ranked-label">{item.label}</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                data-move="up"
                data-index={index}
                aria-label="Move {item.label} up, {position(index)}"
                disabled={index === 0}
                onclick={() => handleMove(item, index, 'up')}><Icon name="moveUp" /></button>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                data-move="down"
                data-index={index}
                aria-label="Move {item.label} down, {position(index)}"
                disabled={index === selection.selected.length - 1}
                onclick={() => handleMove(item, index, 'down')}><Icon name="moveDown" /></button>
              {#if removable}
                <button
                  type="button"
                  class="btn btn-ghost btn-xs"
                  data-remove
                  data-index={index}
                  aria-label="Remove {item.label} from the ranking, {position(index)}"
                  onclick={() => handleRemove(item, index)}><Icon name="close" /></button>
              {/if}
            </div>
          </li>
        {/each}
      </ol>
    {:else}
      <p class="p-sm text-secondary relative">
        Choose the items below in your order of preference.
        {#if cue === 0}<span
            class="bg-primary pointer-events-none absolute inset-x-0 bottom-0 h-4 rounded-full"
            aria-hidden="true"
            data-testid="drop-cue"></span
          >{/if}
      </p>
    {/if}
  </div>
  <RankingPool {id} {selection} onAdd={handleAdd} {dragHandle} {poolStyle} max={items.length} />
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
</div>
