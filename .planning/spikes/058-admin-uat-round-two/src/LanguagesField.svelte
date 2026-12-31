<!--@component Chooses languages: a picker, and below it one line for each chosen language, where the default one is marked once there are several. -->
<script lang="ts">
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { LOCALES } from './bed.svelte';

  let { id, hint, error, only, locales = $bindable(), defaultLocale = $bindable() }: { id: string; hint?: string; error?: string; /** The languages offered. All of them by default. */ only?: Array<string>; locales: Array<string>; defaultLocale: string } = $props();
  const nameOf = (code: string) => LOCALES.find((l) => l.code === code)?.name ?? code;

  function choose(codes: Array<string>) {
    locales = codes;
    if (!codes.includes(defaultLocale)) defaultLocale = codes[0] ?? '';
  }
  function remove(code: string) {
    choose(locales.filter((l) => l !== code));
    document.getElementById(id)?.focus();
  }
</script>

<div class="languages">
  <Picker type="multiple" {id} label="Languages" {hint} {error} options={LOCALES.filter((l) => !only || only.includes(l.code)).map((l) => ({ value: l.code, label: l.name }))} bind:value={() => locales, choose} />
  {#if locales.length}
    <ul aria-label="Chosen languages">
      {#each locales as code (code)}
        <li>
          <span>{nameOf(code)}</span>
          <!-- One of them is always the default, so these are radio buttons that look like checkboxes. -->
          {#if locales.length > 1}<label><input type="radio" class="checkbox checkbox-primary" name="{id}-default" value={code} bind:group={defaultLocale} aria-label="{nameOf(code)} is the default language" />Default</label>{/if}
          <button type="button" class="more" aria-label="Remove {nameOf(code)}" title="Remove" onclick={() => remove(code)}><Icon name="close" size="sm" /></button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
