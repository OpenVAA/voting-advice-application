<script lang="ts">
  import EntityList from '#lib/dynamic-components/entityList/EntityList.svelte';
  import { OpinionQuestionList } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
  import { answers, bed, questions, questionWeights } from './bed.svelte';
  import { KNOBS } from './knobs';
  import List from './List.svelte';

  // The same order and props as on the results page
  let search = $state('');
  const cards = $derived(bed.matches.filter((m) => ((m as any).target ?? m).entity.name.toLowerCase().includes(search.toLowerCase())).toSorted(compareMaybeWrappedEntities('en') as never).map((entity) => ({ entity })));
</script>

<header class="bg-base-300 px-lg py-sm sticky top-0 z-20 flex flex-wrap items-end gap-8">
  <h1 class="m-0 me-md text-start text-base font-bold">Moving results list</h1>
  {#each KNOBS.flatMap((g) => g.knobs) as knob (knob.id)}
    <label class="flex flex-col text-xs">
      {knob.name}
      <select class="bg-base-100 text-base-content min-h-32 rounded px-4 text-sm" data-knob={knob.id} value={bed.knobs[knob.id]} onchange={(e) => bed.choose(knob.id, e.currentTarget.value)}>
        {#each knob.options as [value, label] (value)}<option {value}>{label}</option>{/each}
      </select>
    </label>
  {/each}
  <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={() => bed.reset()}>Start over</button>
</header>
<div class="split">
  <section aria-label="Your answers" class="answers bg-base-100">
    <h2 class="p-md m-0 text-start text-base font-bold">Your answers: change one and watch the list</h2>
    <OpinionQuestionList {questions} {answers} {questionWeights} variant="compact" editable showCategories />
  </section>
  <main class="bg-base-300 p-md">
    <input type="search" aria-label="Search" placeholder="Search by name" bind:value={search} class="bg-base-100 mb-md min-h-touch w-full rounded-lg px-12" />
    {#key bed.knobs.list + bed.knobs.count}
      {#if bed.knobs.list === 'today'}<EntityList cards={cards as never} />{:else}<List {cards} />{/if}
    {/key}
  </main>
</div>

<style>
  .split { display: grid; grid-template-columns: minmax(0, 476px) minmax(0, 576px); justify-content: center; gap: 24px; align-items: start; }
  .answers { position: sticky; top: 72px; max-height: calc(100vh - 72px); overflow: auto; }
  main { overflow-anchor: none; min-width: 0; }
  @media (max-width: 899px) {
    .split { display: block; }
    .answers { position: fixed; inset: auto 0 0; z-index: 10; max-height: 45vh; box-shadow: 0 -4px 20px rgb(0 0 0 / 0.25); }
    main { padding-bottom: 48vh; }
  }
</style>
