<!--@component A multilingual field of an Admin form. The joined look is that of the updated `Input`. Says which languages are missing where all are expected. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import JoinedTexts from './JoinedTexts.svelte';

  type Texts = Record<string, string>;
  let { label, hint, value = $bindable(), multiline = false, expected = false, error, onEdit, id, locales = bed.locales }: { label: string; hint?: string; value: Texts; multiline?: boolean; expected?: boolean; error?: string; onEdit?: () => void; id: string; /** @default the project's */ locales?: Array<{ code: string; name: string }> } = $props();

  // svelte-ignore state_referenced_locally
  let open = $state(expected);
  const missing = $derived(locales.filter((l) => !value[l.code]?.trim()));
  const filled = $derived(locales.length - missing.length);

  function write(code: string, text: string) {
    value = { ...value, [code]: text };
    onEdit?.();
  }
</script>

  <div class="field" class:invalid={error}>
    <div class="field-head">
      <span id="{id}-label" class="font-bold">{label}{#if expected}<small> Required</small>{/if}</span>
      <button class="text-button" aria-expanded={open} aria-label="{open ? 'Hide' : 'Show'} translations of {label}" onclick={() => (open = !open)}><Icon name="language" size="sm" />{open ? 'Hide translations' : `Translations ${filled} / ${locales.length}`}</button>
    </div>
    {#if hint}<p class="small-info" id="{id}-hint">{hint}</p>{/if}
    <JoinedTexts {id} {label} {multiline} {value} locales={open ? locales : locales.slice(0, 1)} required={expected ? locales[0]?.code : undefined} describedBy={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined} invalid={!!error} onWrite={write} />
    {#if error}<p class="problem" id="{id}-error"><Icon name="warning" size="sm" />{error}</p>
    {:else if expected && missing.length}<p class="problem"><Icon name="warning" size="sm" />Missing in {missing.map((l) => l.name).join(' and ')}</p>{/if}
  </div>
