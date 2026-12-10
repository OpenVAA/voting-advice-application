<!--
@component The items not yet ranked. Each is a button that appends it to the ranking. Hidden once every item is ranked, because a ranked item cannot return here.

After a click focus goes to the item that took the clicked one's place, else to the previous one; once the pool is empty the parent moves focus into the ranking.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import RankNumber from './RankNumber.svelte';
  import type { Id } from '@openvaa/core';
  import type { Attachment } from 'svelte/attachments';
  import type { OrderedSelection } from '#lib/utils/orderedSelection.svelte.ts';

  let {
    id,
    selection,
    onAdd,
    dragHandle,
    poolStyle = 'chips',
    max
  }: {
    id: string;
    selection: OrderedSelection<{ id: Id; label: string }>;
    onAdd: (item: { id: Id; label: string }, rank: number) => void;
    dragHandle?: Attachment<HTMLElement>;
    /** `rows` draws each item like a ranked row, indented past the rank numbers, without the move buttons. */
    poolStyle?: 'chips' | 'rows';
    /** The largest rank, for the width of the rows' empty rank column. */
    max: number;
  } = $props();

  let list: HTMLElement | undefined = $state();

  async function add(item: { id: Id; label: string }, index: number): Promise<void> {
    const rank = selection.add(item.id) + 1;
    onAdd(item, rank);
    await tick();
    const buttons = list?.querySelectorAll<HTMLButtonElement>('button[data-pool-item]');
    if (buttons?.length) buttons[Math.min(index, buttons.length - 1)].focus();
  }
</script>

{#if !selection.complete}
  <section aria-labelledby="{id}-pool-heading" class="mt-lg">
    <h3 id="{id}-pool-heading" class="text-md mb-sm">Not yet ranked</h3>
    <ul
      bind:this={list}
      class="gap-sm m-0 list-none p-0 {poolStyle === 'rows'
        ? 'gap-x-sm grid grid-cols-[max-content_1fr] gap-y-8'
        : 'flex flex-wrap'}"
      data-testid="ranking-pool">
      {#each selection.pool as item, index (item.id)}
        <li class={poolStyle === 'rows' ? 'col-span-2 grid grid-cols-subgrid items-center' : ''}>
          {#if poolStyle === 'rows'}<RankNumber {max} />{/if}
          <button
            type="button"
            class={poolStyle === 'rows'
              ? 'gap-sm bg-base-200 px-sm py-xs flex min-h-32 grow cursor-pointer items-center rounded-md text-left'
              : 'btn btn-sm border-base-content/40 bg-base-100 border'}
            data-pool-item
            data-drag-source
            data-item-id={item.id}
            aria-label="Rank {item.label} as number {selection.selected.length + 1}"
            {@attach dragHandle}
            onclick={() => add(item, index)}>
            {#if poolStyle === 'rows'}<span class="text-secondary flex" aria-hidden="true"
                ><Icon name="dragHandle" /></span
              >{/if}
            {item.label}
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
