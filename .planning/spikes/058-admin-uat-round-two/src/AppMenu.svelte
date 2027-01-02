<!--@component The navigation menu, with the groups of the home page. Who has several projects chooses the open one at the top, and has the pages above the projects too. The person's own settings are last, below a divider. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { bed } from './bed.svelte';
  import { STATUS } from './labels';
  import { ACCOUNT_GROUPS, GROUPS, HOME, OWN, SERVICE, SERVICE_GROUPS, START } from './pages';
  import { service } from './projects.svelte';
  import type { Go } from './guard.svelte';
  import type { View } from './knobs';
  import type { AppPage } from './pages';

  let { go, view }: { go: Go; view: View } = $props();
  let drawer: HTMLDialogElement | undefined = $state();
  const fresh = $derived(bed.knobs.stage === 'new');
  const inside = $derived(service.one || service.inside);
  const above = $derived(service.one ? [] : service.operates ? [{ title: '', pages: [SERVICE] }, ...SERVICE_GROUPS] : ACCOUNT_GROUPS);

  function open(page: AppPage) {
    drawer?.close();
    if (page.view) go(page.view, page.id);
  }
  function choose(id?: string | null) {
    if (!id || (inside && id === service.current)) return;
    service.current = id;
    open(HOME);
  }
</script>

{#snippet entry(page: AppPage, disabled = false)}
  <li><button {disabled} aria-current={page.view === view ? 'page' : undefined} onclick={() => open(page)}><Icon name={page.icon} />{page.label}</button></li>
{/snippet}
{#snippet lists(groups: typeof GROUPS, closes = false)}
  {#each groups as { title, pages } (title)}
    {#if title}<h2>{title}</h2>{/if}
    <ul>{#each pages as page (page.label)}{@render entry(page, closes && fresh && !page.early)}{/each}</ul>
  {/each}
{/snippet}

<button class="menu-button" onclick={() => drawer?.showModal()}><Icon name="menu" /><span>Menu</span></button>
<dialog class="app-menu" aria-label="Menu" bind:this={drawer} onclick={(e) => e.target === drawer && drawer?.close()}>
  <nav aria-label="The app’s pages">
    <ul><li><button onclick={() => drawer?.close()}><Icon name="close" />Close the menu</button></li></ul>
    {#if !service.one}
      <div class="menu-project">
        {#key `${service.current}${inside}${bed.knobs.who}`}
          <Input type="select" id="menu-project" label={inside ? 'Open project' : 'Open a project'} options={service.mine.map((p) => ({ id: p.id, label: p.status === 'active' ? p.name : `${p.name} (${STATUS[p.status].text.toLowerCase()})` }))} bind:value={() => (inside ? service.current : undefined), choose} />
        {/key}
      </div>
    {/if}
    {#if inside}
      <ul>{@render entry(HOME)}{@render entry(START)}</ul>
      {@render lists(GROUPS, true)}
      {#if above.length}<hr />{/if}
    {/if}
    {@render lists(above)}
    <hr />
    <ul>{@render entry(OWN)}</ul>
  </nav>
</dialog>
