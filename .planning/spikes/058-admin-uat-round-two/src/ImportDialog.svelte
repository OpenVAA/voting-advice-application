<!--@component Imports a whole project into an empty one. What the file holds is shown before anything is saved. -->
<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import LanguagesField from './LanguagesField.svelte';
  import { SAMPLE, setup } from './setup.svelte';

  let { onDone }: { onDone: () => void } = $props();
  let dialog: AdminDialog | undefined = $state();
  let read = $state(false);
  let saving = $state(false);
  let locales = $state<Array<string>>([]);
  let defaultLocale = $state('');

  export function open() {
    read = false;
    dialog?.openModal();
  }
  function readFile() {
    read = true;
    locales = [...SAMPLE.locales];
    defaultLocale = SAMPLE.locales[0];
  }
  async function save() {
    saving = true;
    await new Promise((r) => setTimeout(r, 700));
    saving = false;
    setup.import(locales, defaultLocale);
    dialog?.closeModal();
    onDone();
  }
</script>

<AdminDialog bind:this={dialog} title="Import a project">
  <div class="setup import">
    {#if read}
      <div class="found">
        <p><strong>{SAMPLE.name}</strong> <button type="button" class="text-button" onclick={() => (read = false)}>Choose another</button></p>
        <ul>{#each SAMPLE.holds as h (h)}<li><Icon name="check" size="sm" />{h}</li>{/each}</ul>
      </div>
      <LanguagesField id="import-locales" hint="The languages of the file. Text in a language you take away is not imported." only={SAMPLE.locales} error={locales.length ? undefined : 'Choose at least one language.'} bind:locales bind:defaultLocale />
    {:else}
      <p>An Excel workbook or a JSON file of a whole project. It brings the languages, elections, constituencies, questions, candidates and parties. You see what the file holds before anything is saved.</p>
      <div><Button class="w-auto" icon="upload" iconPos="left" text="Choose a file" onclick={readFile} /></div>
    {/if}
  </div>
  {#snippet actions()}<div class="stacked">
    {#if read}<Button variant="main" text="Import the project" loading={saving} disabled={!locales.length} onclick={save} />{/if}
    <Button text="Cancel" color="secondary" disabled={saving} onclick={() => dialog?.closeModal()} />
  </div>{/snippet}
</AdminDialog>
