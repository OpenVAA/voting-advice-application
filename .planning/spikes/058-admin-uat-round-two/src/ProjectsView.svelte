<!--@component The projects a person administers. For whoever runs the service these are all of them, with their customers. -->
<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import DataTable from './DataTable.svelte';
  import { ACCESS, STATUS } from './labels';
  import Page from './Page.svelte';
  import { service } from './projects.svelte';
  import type { Go } from './guard.svelte';
  import type { Project } from './projects.svelte';
  import type { Column, Item } from './types';

  let { go }: { go: Go } = $props();
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });
  const account = $derived(service.accountOf('meridian'));
  const used = $derived(service.count(account.id));
  const full = $derived(!service.operates && used >= account.maxProjects);

  const columns = $derived<Array<Column<Project>>>([
    { id: 'name', header: 'Project', cell: nameCell, value: (p) => p.name, filter: 'text', main: true },
    ...(service.operates ? [{ id: 'customer', header: 'Customer', cell: customerCell, value: (p: Project) => service.accountOf(p.account).name, filter: 'choice', hideBelow: 'sm' } as const] : []),
    { id: 'day', header: 'Election day', cell: dayCell, value: (p) => p.day, hideBelow: 'sm' },
    { id: 'access', header: 'Open to', cell: accessCell, value: (p) => p.access, words: (v) => ACCESS[v].text, filter: 'choice' },
    { id: 'tasks', header: 'Pending tasks', cell: tasksCell, value: (p) => p.tasks, end: true, hideBelow: 'sm' },
    { id: 'address', header: 'Address', cell: addressCell, value: (p) => p.address, filter: 'text', hideBelow: 'lg' },
    { id: 'status', header: 'Status', cell: statusCell, value: (p) => p.status, words: (v) => STATUS[v].text, filter: 'choice', hideBelow: 'md' }
  ]);
  const actions = (p: Project): Array<Item> => [
    { label: 'Open', icon: 'next', run: () => open(p) },
    { label: 'Copy to a new project', icon: 'copy', disabled: full, run: () => say('The new project’s page would open here.') },
    ...(service.operates ? [{ label: 'Open the customer', icon: 'organization', run: () => go('account', p.account) } as Item] : []),
    { label: p.status === 'archived' ? 'Bring back' : 'Archive…', icon: 'removeFromList', line: true, run: () => say('A confirmation would open here.') }
  ];
  function open(p: Project) {
    service.current = p.id;
    go('home');
  }
</script>

{#snippet nameCell(p: Project)}<button class="name" onclick={() => open(p)}>{p.name}</button>{/snippet}
{#snippet customerCell(p: Project)}{service.accountOf(p.account).name}{/snippet}
{#snippet dayCell(p: Project)}{p.day ? new Date(p.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Not set'}{/snippet}
{#snippet accessCell(p: Project)}<Adaptive icon={ACCESS[p.access].icon} text={ACCESS[p.access].text} />{/snippet}
{#snippet tasksCell(p: Project)}{p.tasks || '–'}{/snippet}
{#snippet addressCell(p: Project)}{p.address}{/snippet}
{#snippet statusCell(p: Project)}<Adaptive icon={STATUS[p.status].icon} text={STATUS[p.status].text} tone={p.status === 'suspended' ? 'warning' : 'quiet'} />{/snippet}

<Page
  view="projects"
  back={service.operates ? { label: 'Service', run: () => go('service') } : undefined}
  title={service.operates ? 'Projects' : 'Your projects'}
  intro={service.operates ? 'Every project of every customer.' : `Open a project to work on it. ${used} of the ${account.maxProjects} projects of ${account.name} are in use.`}>
  {#snippet actions()}<Button variant="main" class="w-auto" icon="add" iconPos="left" text="New project" disabled={full} onclick={() => say('The new project’s page would open here.')} />{/snippet}
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <DataTable label={service.operates ? 'Projects' : 'Your projects'} noun={['project', 'projects']} rows={service.mine} rowId={(p) => p.id} rowName={(p) => p.name} {columns} {actions} selects={false} />
  </div>
</Page>
