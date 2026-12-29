<!--@component One screen the fields are used on, drawn with the new fields, with today's or with both. -->
<script lang="ts">
  import { bed } from './bed.svelte';
  import Pane from './Pane.svelte';
  import type { Snippet } from 'svelte';

  let { title, note, place, tone = 'base-200', children }: { title: string; note?: string; place?: string; tone?: string; children: Snippet<[string]> } = $props();
  const versions = $derived(bed.show === 'both' ? (['today', 'new'] as const) : [bed.show]);
</script>

<section class="case">
  <h2>{title}</h2>
  {#if note}<p class="note">{note}</p>{/if}
  <div class="panes" class:both={bed.show === 'both'} class:narrow={bed.narrow}>
    {#each versions as version (version)}
      <Pane {version} {place} {tone}>{@render children(version)}</Pane>
    {/each}
  </div>
</section>
