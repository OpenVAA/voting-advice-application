<script lang="ts">
  import { untrack } from 'svelte';
  import { bed } from './bed.svelte';
  import Cases from './Cases.svelte';
  import { KNOBS } from './knobs';

  $effect(() => {
    document.documentElement.dataset.theme = bed.knobs.theme;
  });
  // A change of shape draws the buttons anew, as `variant` and the placement are fixed for a button's life.
  const key = $derived([bed.knobs.show, bed.knobs.app].join());
  untrack(() => key);
</script>

<header class="bg-base-300 px-lg py-sm sticky top-0 z-20">
  <div class="gap-sm flex flex-wrap items-end">
    <h1 class="m-0 me-md text-start text-base font-bold">Button icon placement</h1>
    {#each KNOBS as knob (knob.id)}
      <label class="flex flex-col text-xs">
        {knob.name}
        <select class="bg-base-100 text-base-content min-h-32 rounded px-4 text-sm" data-knob={knob.id} value={bed.knobs[knob.id]} onchange={(e) => bed.set(knob.id, e.currentTarget.value)}>
          {#each knob.options as [value, label] (value)}<option {value}>{label}</option>{/each}
        </select>
      </label>
    {/each}
    <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={() => bed.reset()}>Defaults</button>
  </div>
</header>
<main class="p-lg bg-base-200">
  {#key key}<Cases />{/key}
</main>
