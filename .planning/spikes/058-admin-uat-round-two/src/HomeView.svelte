<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { ACCESS } from './labels';
  import PageGroups from './PageGroups.svelte';
  import { GROUPS } from './pages';
  import PageTitle from './PageTitle.svelte';
  import { service } from './projects.svelte';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  const fresh = $derived(bed.knobs.stage === 'new');
  const access = $derived(ACCESS[fresh && !['suspended', 'maintenance'].includes(bed.knobs.access) ? 'closed' : bed.knobs.access]);
</script>

<div class="home">
  {#if !service.one}<p class="project-name">{service.project.name}</p>{/if}
  <PageTitle view="home" title="Home" />
  <p>Set up the election, look after its people and content, and follow how it goes.</p>
  <button class="access {access.tone}" title="Who can use the application. Changed in the settings."><Icon name={access.icon} size="sm" />{access.text}</button>
  <Button variant="main" class="w-auto" text={fresh ? 'Set up the project' : 'Getting started'} onclick={() => go('start')} />
  {#if fresh}<p class="small-info">The other pages open once the languages, the elections and the kind of constituencies are set.</p>{/if}
  <PageGroups groups={GROUPS} {go} closed={(page) => fresh && !page.early} />
</div>
