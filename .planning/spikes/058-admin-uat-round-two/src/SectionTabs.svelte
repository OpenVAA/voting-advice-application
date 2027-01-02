<!--@component The parts of a page as a full-width bar of tabs that stays at the top. By option a tab shows its part alone, or scrolls to it. A dot marks a tab with unsaved changes or something to fix. -->
<script lang="ts" module>
  import type { Snippet } from 'svelte';
  export type SectionTab = { id: string; label: string; content: Snippet; mark?: 'changed' | 'problem' };
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { rovingIndex } from '#lib/utils/aria/rovingIndex.ts';
  import { bed } from './bed.svelte';

  let { tabs, active = $bindable(), label }: { tabs: Array<SectionTab>; active: string; label: string } = $props();

  const TOP = 56 + 56;
  const alone = $derived(bed.knobs.sections === 'one');
  const current = $derived(tabs.some((t) => t.id === active) ? active : tabs[0].id);
  let bar: HTMLElement | undefined = $state();
  let jumping = false;

  export async function show(id: string) {
    active = id;
    await tick();
    const top = alone ? bar!.offsetTop - 56 : document.getElementById(`part-${id}`)!.getBoundingClientRect().top + scrollY - TOP - 8;
    if (alone && scrollY <= top) return;
    jumping = true;
    scrollTo({ top });
    requestAnimationFrame(() => requestAnimationFrame(() => (jumping = false)));
  }
  function keys(e: KeyboardEvent & { currentTarget: HTMLElement }) {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button')];
    const next = rovingIndex(e, all.indexOf(e.target as HTMLElement), all.length, 'horizontal');
    if (next === undefined) return;
    e.preventDefault();
    all[next].focus();
    if (alone) void show(tabs[next].id);
  }
  /** The part being read is the last whose top has gone under the bar; at the end of the page, the last one. */
  function follow() {
    if (alone || jumping) return;
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    active = (end ? tabs.at(-1) : tabs.findLast((t) => (document.getElementById(`part-${t.id}`)?.getBoundingClientRect().top ?? 0) < TOP + 40))?.id ?? tabs[0].id;
  }
</script>

<svelte:window onscroll={follow} />

<div class="section-tabs wide" role={alone ? 'tablist' : 'navigation'} aria-label={label} bind:this={bar} onkeydown={keys} tabindex="-1">
  {#each tabs as tab (tab.id)}
    {@const on = tab.id === current}
    <button
      type="button"
      role={alone ? 'tab' : undefined}
      id="tab-{tab.id}"
      aria-selected={alone ? on : undefined}
      aria-current={!alone && on ? 'true' : undefined}
      aria-controls={alone ? `part-${tab.id}` : undefined}
      tabindex={on || !alone ? 0 : -1}
      class="btn btn-outline text-md hover:bg-base-100 hover:text-primary focus:bg-base-100 focus:text-primary m-0 h-[2.2rem] min-h-[2.2rem] w-auto flex-grow rounded-sm px-12 font-bold focus-visible:-outline-offset-2"
      class:text-primary={!on}
      class:bg-base-100={on}
      onclick={() => show(tab.id)}>
      <span class="truncate">{tab.label}</span>
      {#if tab.mark}<span class="dot {tab.mark}"><span class="sr-only">, {tab.mark === 'problem' ? 'something to fix' : 'unsaved changes'}</span></span>{/if}
    </button>
  {/each}
</div>
{#each tabs as tab (tab.id)}
  <section class="part wide in-columns" id="part-{tab.id}" role={alone ? 'tabpanel' : undefined} aria-labelledby={alone ? `tab-${tab.id}` : `head-${tab.id}`} hidden={alone && tab.id !== current}>
    {#if !alone}<h2 id="head-{tab.id}">{tab.label}</h2>{/if}
    {@render tab.content()}
  </section>
{/each}
