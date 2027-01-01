<!-- The order of the questions as a pill that names it in short: it opens a menu of the app, or the device's own picker. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { bed } from './bed.svelte';
  import type { Order } from './order';

  let { options, value, onPick, class: className }: { options: Array<[Order, string]>; value: Order; onPick: (order: Order) => void; class?: string } = $props();

  const { t } = getAppContext();
  const label = t('bookmarks.compare.order.label');
  const SHORT: Record<Order, string> = { app: 'By category', differ: 'By difference', distance: 'By disagreement', weight: 'By importance' };
  const short = $derived(SHORT[value]);
  const id = $props.id();

  let open = $state(false);
  let root: HTMLElement;
  let button = $state<HTMLButtonElement>();
  let menu = $state<HTMLElement>();
  const PILL = 'small-label bg-base-300 flex h-[1.75rem] items-center gap-4 rounded-full ps-12 pe-8 whitespace-nowrap outline-offset-2 outline-primary-content';
  const items = () => [...(menu?.querySelectorAll<HTMLButtonElement>('button') ?? [])];

  $effect(() => {
    if (open) menu?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus();
  });
  function close(): void {
    open = false;
    button?.focus();
  }
  function keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') return close();
    if (event.key === 'Tab') return void (open = false);
    const next = rovingIndex(event, items().indexOf(document.activeElement as HTMLButtonElement), options.length, 'vertical');
    if (next === undefined) return;
    event.preventDefault();
    items()[next].focus();
  }
</script>

<svelte:window onpointerdown={(e) => { if (open && !root.contains(e.target as Node)) open = false; }} />

{#snippet pill()}{short}<Icon name="expand" size="sm" />{/snippet}

<div bind:this={root} class={['relative z-5', className]}>
  {#if bed.knobs.menu === 'device'}
    <select
      class="peer absolute -inset-y-8 inset-x-0 z-1 cursor-pointer opacity-0"
      aria-label={label}
      title={label}
      {value}
      data-testid="sort"
      onchange={(e) => onPick(e.currentTarget.value as Order)}>
      {#each options as [id, text] (id)}<option value={id}>{text}</option>{/each}
    </select>
    <span class="{PILL} peer-focus-visible:outline-2" aria-hidden="true">{@render pill()}</span>
  {:else}
    <!-- As tall to the finger as any button -->
    <button
      bind:this={button}
      type="button"
      class="{PILL} relative cursor-pointer before:absolute before:-inset-y-8 before:inset-x-0 focus-visible:outline-2"
      aria-label="{label}: {short}"
      title={label}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      data-testid="sort"
      onclick={() => (open = !open)}>{@render pill()}</button>
    {#if open}
      <!-- Takes the press that closes the menu, so that nothing under it does -->
      <div class="fixed inset-0" role="presentation" onclick={() => (open = false)} data-testid="sort-backdrop"></div>
      <div
        bind:this={menu}
        {id}
        role="menu"
        tabindex="-1"
        aria-label={label}
        class="bg-base-100 text-base-content border-base-300 absolute start-0 top-full mt-8 w-max max-w-[min(80vw,calc(100vw-8.5rem))] overflow-hidden rounded-lg border py-4 shadow-xl"
        onkeydown={keydown}>
        {#each options as [option, text] (option)}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={option === value}
            tabindex="-1"
            class={['hover:bg-base-300 focus-visible:bg-base-300 min-h-touch flex w-full cursor-pointer items-center gap-8 px-12 text-start text-sm outline-none', option === value && 'text-primary font-bold']}
            onclick={() => { onPick(option); close(); }}>
            <span class="w-16" aria-hidden="true">{option === value ? '✓' : ''}</span>{text}
          </button>
        {/each}
      </div>
    {/if}
  {/if}
</div>
