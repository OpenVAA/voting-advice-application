<!--
The preference-order demo page: the shared `RankingInput` over five choices, with a toggle between a complete and a partial ranking, and the answer displays below it. The browser probes drive this page; see spike 044.
-->
<script lang="ts">
  import { RankingInput } from '#lib/components/ranking/index.ts';
  import RankingCompare from './RankingCompare.svelte';
  import RankingDisplay from './RankingDisplay.svelte';
  import type { Id } from '@openvaa/core';

  const ITEMS = [
    { id: 'climate', label: 'Climate' },
    { id: 'economy', label: 'Economy' },
    { id: 'health', label: 'Healthcare' },
    { id: 'education', label: 'Education, research and lifelong learning for all ages' },
    { id: 'security', label: 'Security' }
  ];
  const CANDIDATE = ['economy', 'security', 'health'];

  let value = $state<Array<Id>>([]);
  let removable = $state(false);
</script>

<main class="p-lg mx-auto max-w-xl">
  <h1 class="mb-md text-xl">Preference order demo</h1>

  <fieldset class="mb-lg gap-lg flex flex-wrap text-sm" data-testid="spike-toggles">
    <legend class="sr-only">Demo options</legend>
    <label class="gap-sm flex items-center"
      ><input type="checkbox" class="toggle toggle-sm" bind:checked={removable} /> Removable (partial ranking)</label>
  </fieldset>

  <div data-testid="ranking-demo">
    <RankingInput id="q1" label="Policy priorities" options={ITEMS} bind:value min={removable ? 1 : undefined} />
  </div>

  <section class="mt-xl" data-testid="display-section">
    <h2 class="text-md mb-sm">Comparison (EntityOpinions)</h2>
    <div class="mb-lg max-w-md">
      <RankingCompare
        items={ITEMS}
        entityAnswer={CANDIDATE}
        voterAnswer={value}
        entityLabel="Virtanen"
        caption="Policy priorities: Virtanen’s ranking and yours" />
    </div>
    <h2 class="text-md mb-sm">Candidate's answer (InfoAnswer / entity opinions)</h2>
    <RankingDisplay items={ITEMS} answer={CANDIDATE} otherAnswer={value} />
    <h2 class="text-md mb-sm mt-lg">Your answer as an info answer</h2>
    <RankingDisplay items={ITEMS} answer={value} />
  </section>

  <section class="mt-xl text-sm">
    <p>value: <code data-testid="ranking-value">{JSON.stringify(value)}</code></p>
  </section>
  <div class="h-[150vh]" aria-hidden="true"></div>
</main>
