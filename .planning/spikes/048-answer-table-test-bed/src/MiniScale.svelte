<!-- An ordinal answer as a small scale: the candidate's dot in their colour, and how it stands to the voter's answer. The voter's own has no colour given. -->
<script lang="ts">
  import { bed } from './bed.svelte';

  let { steps, at, you, own = false, large = false, color }: { steps: number; at: number; you?: number; own?: boolean; large?: boolean; color?: string } = $props();
  const joined = $derived(bed.knobs.mini !== 'line');
  const linked = $derived(bed.knobs.mini !== 'dots');
  const same = $derived(own || at === you);
  const x = (i: number) => `${((i + 0.5) / steps) * 100}%`;
</script>

<span class="mini" class:same class:signed={color} class:large style:--c={color} aria-hidden="true" data-mini={own ? 'you' : same ? 'same' : you === undefined ? 'alone' : 'apart'}>
  {#if joined}<span class="line all" style:left={x(0)} style:right={x(0)}></span>{/if}
  {#each { length: steps }, i}<i style:left={x(i)}></i>{/each}
  {#if you !== undefined && !same}
    {#if linked}<span class="line link" style:left={x(Math.min(at, you))} style:width="{(Math.abs(at - you) / steps) * 100}%"></span>{/if}
    <i class="yours" class:ring={!joined} style:left={x(you)}></i>
  {/if}
  <i class="on" style:left={x(at)}></i>
</span>

<style>
  .mini { position: relative; display: block; width: 100%; max-width: 110px; height: calc(var(--on) + 2px); --off: 6px; --on: 14px; --ring: 12px; color: var(--color-base-content); }
  .mini.large { max-width: 200px; --off: 10px; --on: 22px; --ring: 18px; }
  .mini.signed { color: light-dark(var(--c), color-mix(in srgb, var(--c) 55%, white)); }
  .mini.same { color: var(--color-primary); }
  i { position: absolute; top: 50%; width: var(--off); height: var(--off); border-radius: 99px; background: var(--dot, var(--color-base-300)); translate: -50% -50%; }
  i.on { width: var(--on); height: var(--on); background: currentColor; }
  i.yours { background: var(--color-primary); }
  i.ring { width: var(--ring); height: var(--ring); background: var(--around, var(--color-base-100)); border: 2px solid var(--color-primary); }
  .line { position: absolute; top: calc(50% - 1px); height: 2px; background: currentColor; }
  .line.all { background: var(--dot, var(--color-base-300)); }
</style>
