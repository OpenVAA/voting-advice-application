<script lang="ts">
  import { EntityCard } from '#lib/dynamic-components/entityCard/index.ts';
  import { OpinionQuestionList } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { TopMatches } from '#lib/dynamic-components/resultsPreview/index.ts';
  import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
  import { answers, bed, questions, questionWeights } from './bed.svelte';
  import { KNOBS } from './knobs';
  import List from './List.svelte';

  const cards = $derived(bed.matches.toSorted(compareMaybeWrappedEntities('en') as never).map((entity) => ({ entity })));
  const top = $derived(cards.slice(0, 5).map(({ entity }) => entity) as never);
  const chosen = $derived(cards.find(({ entity }) => ((entity as any).target ?? entity).entity.id === 'c0')!.entity as never);
  const shows = (place: string) => bed.knobs.shown === 'all' || bed.knobs.shown === place;
  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(bed.summary);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<header class="bg-base-300 px-lg py-sm z-20 flex flex-wrap items-end gap-8 md:sticky md:top-0">
  <h1 class="m-0 me-md text-start text-base font-bold">Rotating match scores</h1>
  {#each KNOBS.flatMap((g) => g.knobs) as knob (knob.id)}
    <label class="flex flex-col text-xs">
      {knob.name}
      <select class="bg-base-100 text-base-content min-h-32 rounded px-4 text-sm" data-knob={knob.id} value={bed.knobs[knob.id]} onchange={(e) => bed.choose(knob.id, e.currentTarget.value)}>
        {#each knob.options as [value, label] (value)}<option {value}>{label}</option>{/each}
      </select>
    </label>
  {/each}
  <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={() => bed.reset()}>Start over</button>
  <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={copy}>{copied ? 'Copied' : 'Copy my choices'}</button>
</header>
<div class="split" class:three={bed.knobs.shown === 'all'}>
  <section aria-label="Your answers" class="answers bg-base-100">
    <h2 class="p-md m-0 text-start text-base font-bold">Your answers: change one and watch the scores</h2>
    <OpinionQuestionList {questions} {answers} {questionWeights} variant="compact" editable showCategories />
  </section>
  {#if bed.knobs.shown !== 'list'}
    <aside class="gap-md p-md flex flex-col" aria-label="Quick results and a candidate">
      {#if shows('quick')}
        <div class="bg-base-100 p-md rounded-lg">
          <h2 class="mb-sm m-0 text-start text-sm font-bold">Quick results</h2>
          <TopMatches matches={top} onOpenEntity={() => {}} />
          <h2 class="my-sm m-0 text-start text-sm font-bold">Quick results in a row</h2>
          <TopMatches matches={top} layout="row" onOpenEntity={() => {}} />
        </div>
      {/if}
      {#if shows('details')}
        <div class="bg-base-100 rounded-lg">
          <EntityCard entity={chosen} variant="details" />
        </div>
      {/if}
    </aside>
  {/if}
  {#if shows('list')}
    <main class="bg-base-300 p-md">
      {#key bed.knobs.count}<List {cards} />{/key}
    </main>
  {/if}
</div>

<style>
  .split { display: grid; grid-template-columns: minmax(0, 420px) minmax(0, 480px); justify-content: center; gap: 16px; align-items: start; }
  .three { grid-template-columns: minmax(0, 400px) minmax(0, 380px) minmax(0, 480px); }
  .answers, aside { position: sticky; top: 72px; max-height: calc(100vh - 72px); overflow: auto; }
  main { overflow-anchor: none; min-width: 0; }
  @media (max-width: 1099px) {
    .split { display: block; }
    .answers { position: fixed; inset: auto 0 0; z-index: 10; max-height: 45vh; box-shadow: 0 -4px 20px rgb(0 0 0 / 0.25); }
    aside { position: static; max-height: none; }
    .split { padding-bottom: 48vh; }
  }
</style>
