<!--@component What a column header opens: the two sort directions and the column's filter. -->
<script lang="ts">
  import { Popover } from 'bits-ui';
  import { POPUP_CLASS, POPUP_CONTENT_PROPS } from '#lib/admin/components/popup/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import type { Snippet } from 'svelte';

  let {
    header, numeric, sorted, kind, options, picked, sortable = true, onSort, onFilter, children, triggerClass, triggerLabel
  }: {
    header: string; numeric: boolean; sorted?: 'ascending' | 'descending'; kind?: 'choice' | 'text';
    options: Array<{ value: string; label: string; count: number }>; picked: Array<string>; sortable?: boolean;
    onSort: (d?: 'ascending' | 'descending') => void; onFilter: (v: Array<string>) => void;
    children: Snippet; triggerClass: string; triggerLabel?: string;
  } = $props();
  let open = $state(false);
  const directions = $derived([
    ['ascending', numeric ? 'Smallest first' : 'A to Z'],
    ['descending', numeric ? 'Largest first' : 'Z to A']
  ] as const);

  function toggle(value: string) {
    onFilter(picked.includes(value) ? picked.filter((v) => v !== value) : [...picked, value]);
  }
</script>

<Popover.Root bind:open>
  <Popover.Trigger class={triggerClass} aria-label={triggerLabel}>{@render children()}</Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="{POPUP_CLASS} column-menu" align="start" aria-label={header} {...POPUP_CONTENT_PROPS}>
      {#if sortable}
        <div class="sorts" role="group" aria-label="Sort by {header}">
          {#each directions as [direction, words] (direction)}
            <button aria-pressed={sorted === direction} onclick={() => { onSort(sorted === direction ? undefined : direction); open = false; }}>
              <Icon name={direction === 'ascending' ? 'moveUp' : 'moveDown'} size="sm" />{words}
            </button>
          {/each}
        </div>
      {/if}
      {#if kind === 'choice'}
        <fieldset>
          <legend>Show only</legend>
          {#each options as option (option.value)}
            <label><input type="checkbox" class="checkbox checkbox-primary checkbox-sm" checked={picked.includes(option.value)} onchange={() => toggle(option.value)} /><span>{option.label}</span><small>{option.count}</small></label>
          {/each}
        </fieldset>
        {#if picked.length}<button class="clear" onclick={() => onFilter([])}>Show all</button>{/if}
      {:else if kind === 'text'}
        <label class="text">Contains<input class="vaa-control-edge" type="search" value={picked[0] ?? ''} oninput={(e) => onFilter(e.currentTarget.value ? [e.currentTarget.value] : [])} /></label>
      {/if}
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
