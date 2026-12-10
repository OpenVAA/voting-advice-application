<!--
Spike 041–044 demo: /spike/preference-order?v=041a|041b|042a|042b|044. Deleted with the spike.
-->
<script lang="ts">
  import { page } from '$app/state';
  import RankingButtons from './RankingButtons.svelte';
  import RankingCompare from './RankingCompare.svelte';
  import RankingDisplay from './RankingDisplay.svelte';
  import RankingGrab from './RankingGrab.svelte';
  import { exportLog, spikeLog } from './spikeLog.svelte';
  import type { Id } from '@openvaa/core';

  const ITEMS = [
    { id: 'climate', label: 'Climate' },
    { id: 'economy', label: 'Economy' },
    { id: 'health', label: 'Healthcare' },
    { id: 'education', label: 'Education, research and lifelong learning for all ages' },
    { id: 'security', label: 'Security' }
  ];
  const CANDIDATE = ['economy', 'security', 'health'];
  const VARIANTS = ['041a', '041b', '042a', '042b', '044'];

  const variant = $derived(page.url.searchParams.get('v') ?? '041a');
  let value = $state<Array<Id>>([]);
  let poolRows = $state(false);
  let removable = $state(false);
  const poolStyle = $derived<'rows' | 'chips'>(poolRows ? 'rows' : 'chips');
</script>

<main class="p-lg mx-auto max-w-xl">
  <h1 class="mb-md text-xl">Preference order spike</h1>
  <nav class="mb-lg gap-sm flex">
    {#each VARIANTS as v}
      <a class="btn btn-sm" class:btn-primary={v === variant} href="?v={v}" data-sveltekit-reload>{v}</a>
    {/each}
  </nav>

  <fieldset class="mb-lg gap-lg flex flex-wrap text-sm" data-testid="spike-toggles">
    <legend class="sr-only">Spike options</legend>
    <label class="gap-sm flex items-center"
      ><input type="checkbox" class="toggle toggle-sm" bind:checked={poolRows} /> Pool as rows</label>
    <label class="gap-sm flex items-center"
      ><input type="checkbox" class="toggle toggle-sm" bind:checked={removable} /> Removable (partial ranking)</label>
  </fieldset>

  {#key variant}
    {#if variant === '041a'}
      <RankingButtons id="q1" label="Policy priorities" items={ITEMS} bind:value {poolStyle} {removable} />
    {:else if variant === '041b'}
      <RankingGrab id="q1" label="Policy priorities" items={ITEMS} bind:value />
    {:else if variant === '042a'}
      <RankingButtons
        id="q1"
        label="Policy priorities"
        items={ITEMS}
        bind:value
        {poolStyle}
        {removable}
        variant="042a"
        drag="native" />
    {:else if variant === '042b'}
      <RankingButtons
        id="q1"
        label="Policy priorities"
        items={ITEMS}
        bind:value
        {poolStyle}
        {removable}
        variant="042b"
        drag="pointer" />
    {:else}
      <RankingButtons
        id="q1"
        label="Policy priorities"
        items={ITEMS}
        bind:value
        {poolStyle}
        {removable}
        variant="044"
        drag="pointer" />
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
    {/if}
  {/key}

  <section class="mt-xl text-sm">
    <p>value: <code data-testid="ranking-value">{JSON.stringify(value)}</code></p>
    <button type="button" class="btn btn-xs mt-sm" onclick={exportLog}>Export log ({spikeLog.events.length})</button>
    <ol class="mt-sm max-h-48 overflow-auto font-mono text-xs" data-testid="spike-log">
      {#each spikeLog.events.slice(-12) as e}
        <li>{e.at.slice(11, 23)} [{e.variant}] {e.kind}: {e.detail}</li>
      {/each}
    </ol>
  </section>
  <div class="h-[150vh]" aria-hidden="true"></div>
</main>
