<!-- The best matches in one row, drawn by the app's own component. -->
<script lang="ts">
  import TopMatches from '#lib/dynamic-components/resultsPreview/TopMatches.svelte';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { bed } from './bed.svelte';
  import { partyShortName } from './data';
  import Marker from './Marker.svelte';

  let { onOpen }: { onOpen: (id: string) => void } = $props();
  const top = $derived(bed.matches.slice(0, Number(bed.knobs.count)));
</script>

{#if bed.answeredCount < 5}
  <p class="more">Answer {5 - bed.answeredCount} more to see the results.</p>
{:else}
  <TopMatches matches={top as never} layout="row" onOpenEntity={(m) => onOpen(unwrapEntity(m).entity.id)} data-strip>
    {#snippet picture(m)}<Marker entity={unwrapEntity(m).entity} size={36} />{/snippet}
    {#snippet caption(m)}
      {@const { entity } = unwrapEntity(m)}
      {#if bed.knobs.under === 'party'}
        <span class="under">{partyShortName(entity.id)}</span>
      {:else if bed.knobs.under === 'short' && bed.knobs.picture === 'portrait' && entity.image}
        <span class="under">{entity.shortName}</span>
      {/if}
    {/snippet}
  </TopMatches>
{/if}

<style>
  .under { font-size: 11px; line-height: 1.1; color: var(--color-secondary); }
  .more { margin: 0; padding: 14px; text-align: center; font-size: 14px; color: var(--color-secondary); }
</style>
