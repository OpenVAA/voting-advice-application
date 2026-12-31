<script lang="ts">
  import { bed } from './bed.svelte';
  import { KNOBS } from './knobs';
  import Page from './Page.svelte';
  import Shell from './Shell.svelte';

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(bed.summary);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<header class="bg-base-300 px-lg py-sm flex flex-wrap items-end gap-8" data-bed>
  <strong class="me-md text-base">Bookmarks and comparison</strong>
  {#each KNOBS as knob (knob.id)}
    <label class="flex flex-col text-xs">
      {knob.name}
      <select class="bg-base-100 text-base-content min-h-32 max-w-full rounded px-4 text-sm" data-knob={knob.id} value={bed.knobs[knob.id]} onchange={(e) => bed.choose(knob.id, e.currentTarget.value)}>
        {#each knob.options as [value, label] (value)}<option {value}>{label}</option>{/each}
      </select>
    </label>
  {/each}
  <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={() => bed.reset()}>Start over</button>
  <button type="button" class="min-h-32 cursor-pointer px-8 text-sm underline" onclick={copy}>{copied ? 'Copied' : 'Copy my choices'}</button>
</header>
<Shell>{#key bed.resets}<Page />{/key}</Shell>
