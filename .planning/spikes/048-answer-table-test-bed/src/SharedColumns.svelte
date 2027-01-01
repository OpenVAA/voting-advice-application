<!-- Rows with a column for each candidate, under one row of their pictures that sticks to the top while the rows are in view and follows them sideways. -->
<script lang="ts">
  import Marker from './Marker.svelte';
  import type { Snippet } from 'svelte';
  import type { AnyEntityVariant } from '@openvaa/data';

  let {
    entities,
    label,
    you = false,
    children
  }: {
    entities: Array<AnyEntityVariant>;
    /** The name of the part that scrolls sideways. */
    label: string;
    /** Whether the first column is the voter's. */
    you?: boolean;
    children: Snippet;
  } = $props();

  let outer = $state(0);
  let inner = $state(0);
  let header = $state<HTMLElement>();
  const scrolls = $derived(inner > outer);
  const n = $derived(entities.length + (you ? 1 : 0));
</script>

<!-- Outside the part that scrolls sideways, since it could not stick to the top of the page from inside it -->
<div class="people" bind:this={header} aria-hidden="true" data-sticky-names>
  <div class="columns-inner grid-row" style:--n={n}>
    <span class="head corner"></span>
    <div class="cells">
      {#if you}<span class="you-cell you">You</span>{/if}
      {#each entities as e (e.id)}<span class="who"><Marker entity={e} /><span>{e.name}</span></span>{/each}
    </div>
  </div>
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="sideways"
  bind:clientWidth={outer}
  onscroll={(e) => header?.scrollTo({ left: e.currentTarget.scrollLeft, behavior: 'instant' })}
  tabindex={scrolls ? 0 : undefined}
  role={scrolls ? 'region' : undefined}
  aria-label={scrolls ? label : undefined}
  data-sideways>
  <div class="columns-inner" style:--n={n} bind:offsetWidth={inner}>{@render children()}</div>
</div>

<style>
  .people { position: sticky; top: var(--table-top, 0px); z-index: 3; overflow: hidden; background: var(--color-base-100); border-bottom: 1px solid var(--color-base-300); }
  .people > div { padding: 8px 12px; align-items: end; }
  .people .cells { align-items: stretch; font-size: 11px; line-height: 1.2; color: var(--color-secondary); overflow-wrap: anywhere; }
  .people .cells > span { justify-content: flex-end; text-align: center; }
  .people .cells > .you { display: flex; flex-direction: column; font-weight: 700; color: var(--color-primary); }
  .corner { display: none; }
  .sideways { position: relative; overflow-x: auto; }
  .sideways:focus-visible { outline: 2px solid var(--color-base-content); outline-offset: -2px; }
  .who { display: flex; flex-direction: column; align-items: center; gap: 2px; }
  @container (min-width: 700px) {
    .corner { display: block; }
    .people .cells { font-size: 13px; }
  }
</style>
