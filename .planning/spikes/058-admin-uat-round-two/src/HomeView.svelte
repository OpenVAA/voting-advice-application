<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { GROUPS } from './pages';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  const ACCESS: Record<string, { text: string; icon: IconName; tone: string }> = {
    closed: { text: 'Not open yet', icon: 'locked', tone: 'plain' },
    candidates: { text: 'Open to candidates', icon: 'show', tone: 'open' },
    both: { text: 'Open to candidates and voters', icon: 'show', tone: 'open' },
    voters: { text: 'Open to voters', icon: 'show', tone: 'open' },
    suspended: { text: 'Suspended', icon: 'warning', tone: 'stopped' }
  };
  const fresh = $derived(bed.knobs.stage === 'new');
  const access = $derived(ACCESS[fresh && bed.knobs.access !== 'suspended' ? 'closed' : bed.knobs.access]);
</script>

<div class="home">
  <h1 tabindex="-1">Home</h1>
  <p>Set up the election, look after its people and content, and follow how it goes.</p>
  <button class="access {access.tone}" title="Who can use the application. Changed in the settings."><Icon name={access.icon} size="sm" />{access.text}</button>
  <Button variant="main" class="w-auto" text={fresh ? 'Set up the project' : 'Getting started'} onclick={() => go('start')} />
  {#if fresh}<p class="small-info">The other pages open once the languages, the elections and the kind of constituencies are set.</p>{/if}
  <div class="home-lists">
    {#each GROUPS as { title, pages } (title)}
      <section aria-labelledby="home-{title}">
        <h2 id="home-{title}">{title}</h2>
        <ul>{#each pages as { label, icon, view, id, early } (label)}<li><Button text={label} {icon} iconPos="left" disabled={fresh && !early} onclick={() => view && go(view, id)} /></li>{/each}</ul>
      </section>
    {/each}
  </div>
</div>
