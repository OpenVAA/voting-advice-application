<!--@component The pages of a table in one low row. The current page and its neighbours are shown, with the first and the last. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';

  let { at, pages, from, to, total, noun, onGo }: { at: number; pages: number; from: number; to: number; total: number; noun: string; onGo: (page: number) => void } = $props();
  const numbers = $derived.by((): Array<number | string> => {
    const near = Array.from({ length: pages }, (_, i) => i + 1)
      .filter((n) => pages < 8 || n === 1 || n === pages || Math.abs(n - at) <= 1);
    return near.flatMap((n, i) => (i && n - near[i - 1] > 1 ? [`gap${n}`, n] : [n]));
  });
</script>

<nav class="pager" class:many={pages > 4} class:sticks={bed.knobs.sticky === 'yes'} aria-label="Pages of {noun}">
  <span class="pager-range">{from}–{to} of {total}</span>
  <button class="page-step" aria-label="Previous page" disabled={at === 1} onclick={() => onGo(at - 1)}><Icon name="previous" size="sm" /></button>
  {#if bed.knobs.pager === 'numbers'}
    {#each numbers as n (n)}
      {#if typeof n === 'number'}<button class="page-number" aria-label="Page {n}" aria-current={n === at ? 'page' : undefined} onclick={() => onGo(n)}>{n}</button>
      {:else}<span class="page-gap" aria-hidden="true">…</span>{/if}
    {/each}
  {:else}<span>{at} / {pages}</span>{/if}
  <button class="page-step" aria-label="Next page" disabled={at === pages} onclick={() => onGo(at + 1)}><Icon name="next" size="sm" /></button>
</nav>
