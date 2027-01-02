<script lang="ts">
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import DataTable from './DataTable.svelte';
  import { STATUS } from './labels';
  import Page from './Page.svelte';
  import { service } from './projects.svelte';
  import type { Go } from './guard.svelte';
  import type { Account } from './projects.svelte';
  import type { Column } from './types';

  let { go }: { go: Go } = $props();
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });
  const stateOf = (a: Account) => (a.suspended ? 'suspended' : 'active');
  const columns: Array<Column<Account>> = [
    { id: 'name', header: 'Customer', cell: nameCell, value: (a) => a.name, filter: 'text', main: true },
    { id: 'projects', header: 'Projects', cell: projectsCell, value: (a) => service.count(a.id), end: true },
    { id: 'admins', header: 'Administrators', cell: adminsCell, value: (a) => a.admins.length, end: true, hideBelow: 'sm' },
    { id: 'status', header: 'Status', cell: statusCell, value: stateOf, words: (v) => STATUS[v].text, filter: 'choice' }
  ];
</script>

{#snippet nameCell(a: Account)}<button class="name" onclick={() => go('account', a.id)}>{a.name}</button>{/snippet}
{#snippet projectsCell(a: Account)}{service.count(a.id)} of {a.maxProjects}{/snippet}
{#snippet adminsCell(a: Account)}{a.admins.length}{/snippet}
{#snippet statusCell(a: Account)}<Adaptive icon={STATUS[stateOf(a)].icon} text={STATUS[stateOf(a)].text} tone={a.suspended ? 'warning' : 'quiet'} />{/snippet}

<Page view="customers" back={{ label: 'Service', run: () => go('service') }} title="Customers" intro="The organisations that have projects in the service.">
  {#snippet actions()}<Button variant="main" class="w-auto" icon="add" iconPos="left" text="New customer" onclick={() => say('The new customer’s page would open here.')} />{/snippet}
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <DataTable label="Customers" noun={['customer', 'customers']} rows={service.accounts} rowId={(a) => a.id} rowName={(a) => a.name} {columns} actions={(a) => [{ label: 'Open', icon: 'next', run: () => go('account', a.id) }]} selects={false} />
  </div>
</Page>
