<!--@component Chooses languages with the `Input` for several choices: one row for each, where the default one is marked once there are several. -->
<script lang="ts">
  import { setContext } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { LOCALES } from './bed.svelte';

  let { id, info, error, only, onShadedBg, locales = $bindable(), defaultLocale = $bindable() }: { id: string; info?: string; error?: string; /** The languages offered. All of them by default. */ only?: Array<string>; onShadedBg?: boolean; locales: Array<string>; defaultLocale: string } = $props();

  // What `Input` puts at the end of each chosen row, before its own buttons. In the app this would be a prop, as `imageAction` is.
  setContext('option-action', defaultMark);

  function choose(codes: Array<string>) {
    locales = codes;
    if (!codes.includes(defaultLocale)) defaultLocale = codes[0] ?? '';
  }
</script>

{#snippet defaultMark({ id: code, label }: { id: string; label: string })}
  {#if locales.length > 1}<label class="default-mark"><input type="radio" class="radio radio-primary border" name="{id}-default" checked={code === defaultLocale} onchange={() => (defaultLocale = code)} aria-label="{label} is the default language" />Default</label>{/if}
{/snippet}

<div class="languages">
  <Input type="select-multiple" {id} label="Languages" {info} {error} {onShadedBg} options={LOCALES.filter((l) => !only || only.includes(l.code)).map((l) => ({ id: l.code, label: l.name }))} bind:value={() => $state.snapshot(locales), (next) => choose(next ?? [])} />
</div>
