<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { bed } from './bed.svelte';
  import Page from './Page.svelte';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { Go } from './guard.svelte';
  import type { View } from './knobs';

  let { go }: { go: Go } = $props();
  const GROUPS: Array<{ title: string; pages: Array<[string, IconName, View?]> }> = [
    { title: 'People', pages: [['Candidates and parties', 'candidates', 'contestants'], ['Alliances', 'alliance', 'alliances'], ['Factions', 'organization'], ['Emails', 'mail'], ['Official candidate list', 'checkAll'], ['Pending tasks', 'info'], ['Support requests', 'feedback']] },
    { title: 'Content', pages: [['Elections', 'election'], ['Constituency groups', 'list'], ['Constituencies', 'constituency'], ['Questions', 'opinion', 'questions'], ['Texts', 'language']] },
    { title: 'Tools', pages: [['Look', 'photo'], ['Settings', 'settings'], ['Project file', 'download'], ['Jobs', 'replay']] }
  ];
</script>

<Page title="Home" intro="Set up the election, look after its people and content, and follow how it goes.">
  {#snippet actions()}<Button variant="main" class="w-auto" text="Getting started" onclick={() => go('start')} />{/snippet}
  <div class="wide home-lists {bed.knobs.lists}">
    {#each GROUPS as { title, pages } (title)}
      <section aria-labelledby="home-{title}">
        <h2 id="home-{title}">{title}</h2>
        <ul>{#each pages as [label, icon, view] (label)}<li><Button text={label} {icon} iconPos="left" onclick={() => view && go(view)} /></li>{/each}</ul>
      </section>
    {/each}
  </div>
</Page>
