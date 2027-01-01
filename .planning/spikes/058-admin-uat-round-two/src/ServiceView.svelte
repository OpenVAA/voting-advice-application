<!--@component The home page of whoever runs the service, laid out as a project's Home. -->
<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import PageGroups from './PageGroups.svelte';
  import { SERVICE_GROUPS } from './pages';
  import PageTitle from './PageTitle.svelte';
  import { service } from './projects.svelte';
  import type { Go } from './guard.svelte';

  let { go }: { go: Go } = $props();
  const open = $derived(service.projects.filter((p) => p.status === 'active').length);
  const tasks = $derived(service.projects.reduce((sum, p) => sum + p.tasks, 0));
  const NEWS = [['Harbour referendum', 'Created today'], ['Coast council 2027', 'Opened to voters yesterday'], ['Lakeland municipal 2027', 'Created on 28 December']];
</script>

<div class="home">
  <PageTitle view="service" title="Service" />
  <p>Look after the customers and their projects, and help the people who use them.</p>
  <span class="access plain"><Icon name="info" size="sm" />{open} active projects, {tasks} pending tasks</span>
  <Button variant="main" class="w-auto" icon="list" iconPos="left" text="Open a project" onclick={() => go('projects')} />
  <PageGroups groups={SERVICE_GROUPS} {go}>
    {#snippet more()}
      <section aria-labelledby="service-news">
        <h2 id="service-news">New and newly opened</h2>
        <ul class="news">{#each NEWS as [name, text] (name)}<li><button class="name" onclick={() => { service.current = service.projects.find((p) => p.name === name)!.id; go('home'); }}>{name}</button><small>{text}</small></li>{/each}</ul>
      </section>
    {/snippet}
  </PageGroups>
</div>
