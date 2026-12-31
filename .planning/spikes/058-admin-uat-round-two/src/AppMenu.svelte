<!--@component The navigation menu, with the groups of the home page. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { GROUPS } from './pages';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  let drawer: HTMLDialogElement | undefined = $state();
  const fresh = $derived(bed.knobs.stage === 'new');
  function open(...to: Parameters<Go>) {
    drawer?.close();
    go(...to);
  }
</script>

{#snippet entry(label: string, icon: Parameters<typeof Icon>[1]['name'], run: () => void, disabled = false)}
  <li><button {disabled} onclick={run}><Icon name={icon} />{label}</button></li>
{/snippet}

<button class="menu-button" onclick={() => drawer?.showModal()}><Icon name="menu" /><span>Menu</span></button>
<dialog class="app-menu" aria-label="Menu" bind:this={drawer} onclick={(e) => e.target === drawer && drawer?.close()}>
  <nav aria-label="The app’s pages">
    <ul>
      {@render entry('Close the menu', 'close', () => drawer?.close())}
      {@render entry('Home', 'home', () => open('home'))}
      {@render entry('Getting started', 'checkAll', () => open('start'))}
    </ul>
    {#each GROUPS as { title, pages } (title)}
      <h2>{title}</h2>
      <ul>{#each pages as { label, icon, view, id, early } (label)}{@render entry(label, icon, () => (view ? open(view, id) : drawer?.close()), fresh && !early)}{/each}</ul>
    {/each}
  </nav>
</dialog>
