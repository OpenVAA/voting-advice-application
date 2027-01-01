<!--@component The lists of pages on a home page, and below a divider the person's own settings. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { OWN } from './pages';
  import type { Snippet } from 'svelte';
  import type { Go } from './guard.svelte';
  import type { AppPage, Group } from './pages';

  let { groups, go, closed = () => false, more }: { groups: Array<Group>; go: Go; closed?: (page: AppPage) => boolean; /** Blocks after the lists. */ more?: Snippet } = $props();
</script>

<div class="home-lists">
  {#each groups as { title, pages } (title)}
    <section aria-labelledby="home-{title}">
      <h2 id="home-{title}">{title}</h2>
      <ul>{#each pages as page (page.label)}<li><Button text={page.label} icon={page.icon} iconPos="left" disabled={closed(page)} onclick={() => page.view && go(page.view, page.id)} /></li>{/each}</ul>
    </section>
  {/each}
  {@render more?.()}
</div>
<div class="home-own"><Button class="w-auto" text={OWN.label} icon={OWN.icon} iconPos="left" onclick={() => go(OWN.view!)} /></div>
