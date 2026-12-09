<!--
@component Spike 041a: the ranking with a Move up and a Move down button on each row, as the ordered `select-multiple` has today.

Rows are rendered by position, so a move changes the rows' text and the pressed button keeps focus.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { OrderedSelection } from './orderedSelection.svelte';
  import RankingPool from './RankingPool.svelte';
  import { log } from './spikeLog.svelte';
  import type { Id } from '@openvaa/core';
  import type { Attachment } from 'svelte/attachments';

  type Item = { id: Id; label: string };

  let {
    id,
    label,
    items,
    value = $bindable([]),
    variant = '041a',
    dragHandle,
    dropZone
  }: {
    id: string;
    label: string;
    items: Array<Item>;
    value?: Array<Id>;
    variant?: string;
    dragHandle?: Attachment<HTMLElement>;
    dropZone?: Attachment<HTMLElement>;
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
      <li class="flex items-center gap-sm rounded-md bg-base-200 px-sm py-xs" data-ranked-item data-item-id={item.id} data-index={index}>
        {#if dragHandle}
          <span class="cursor-grab touch-none select-none px-xs text-secondary" aria-hidden="true" data-item-id={item.id} {@attach dragHandle}>⠿</span>
        {/if}
        <span class="w-6 text-right font-bold" aria-hidden="true">{index + 1}.</span>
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
  </ol>
  {#if !selection.selected.length}
    <p class="p-sm text-secondary">Choose the items below in your order of preference.</p>
  {/if}
  </div>
  <RankingPool {id} {selection} onAdd={handleAdd} {dragHandle} />
  <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="ranking-status">{announcer.message}</div>
</div>
