<!-- Stands in for the app's filters: changes the list at once. -->
<script lang="ts">
  import { nominations } from '../../048-answer-table-test-bed/src/data';
  import type { SvelteSet } from 'svelte/reactivity';

  let { left }: { left: SvelteSet<string> } = $props();
  const parties = [...new Set(nominations.map((n) => n.parentNomination!.entity.name))];
</script>

<div class="filters">
  <h2>Filter the candidates</h2>
  <fieldset>
    <legend>Party</legend>
    {#each parties as party (party)}
      <label>
        <input type="checkbox" class="checkbox checkbox-primary" checked={!left.has(party)} onchange={() => left.delete(party) || left.add(party)} />
        {party}
      </label>
    {/each}
  </fieldset>
</div>

<style>
  .filters { padding: 20px 24px 24px; }
  h2 { text-align: start; margin-bottom: 16px; }
  legend { font-weight: 700; margin-bottom: 8px; }
  label { display: flex; align-items: center; gap: 12px; min-height: 44px; cursor: pointer; }
</style>
