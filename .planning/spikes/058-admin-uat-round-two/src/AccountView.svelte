<!--@component An account: its name, its limits and the people who administer all its projects. Whoever runs the service also changes the limits and suspends it. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import Adaptive from './Adaptive.svelte';
  import DataTable from './DataTable.svelte';
  import { Form } from './guard.svelte';
  import Page from './Page.svelte';
  import { service } from './projects.svelte';
  import SaveBar from './SaveBar.svelte';
  import Toggle from './Toggle.svelte';
  import type { Go } from './guard.svelte';
  import type { Account } from './projects.svelte';
  import type { Column } from './types';

  let { id, go }: { id: string; go: Go } = $props();
  const account = untrack(() => service.accountOf(service.operates ? id : 'meridian'));
  const form = new Form(
    { name: account.name, maxProjects: account.maxProjects as number | null, maxArchived: account.maxArchived as number | null, suspended: account.suspended },
    (d) => Object.assign(account, d),
    (d) => (d.name.trim() ? [] : [{ fieldId: 'account-name', message: 'Write the name' }])
  );
  let done = $state<{ text: string }>();
  const say = (text: string) => (done = { text });
  type Admin = Account['admins'][number];
  const columns: Array<Column<Admin>> = [
    { id: 'name', header: 'Name', cell: nameCell, value: (a) => a.name, main: true },
    { id: 'email', header: 'Email', cell: emailCell, value: (a) => a.email, hideBelow: 'sm' },
    { id: 'account', header: 'Account', cell: stateCell, value: (a) => a.state }
  ];
</script>

{#snippet nameCell(a: Admin)}{a.name}{/snippet}
{#snippet emailCell(a: Admin)}{a.email}{/snippet}
{#snippet stateCell(a: Admin)}<Adaptive icon={a.state === 'in' ? 'login' : 'mail'} text={a.state === 'in' ? 'Has signed in' : 'Invited'} />{/snippet}

<Page
  view={service.operates ? undefined : 'account'}
  back={service.operates ? { label: 'Customers', run: () => go('customers') } : { label: 'Your projects', run: () => go('projects') }}
  title={service.operates ? account.name : 'Account'}
  intro={service.operates ? undefined : 'What all the projects of your organisation share.'}>
  {#key form.version}
    <Input type="text" id="account-name" label="Name of the organisation" required commitOn="input" bind:value={form.draft.name} error={form.problems[0]?.message} />
    <h2>Limits</h2>
    {#if service.operates}
      <Input type="number" label="Most projects at a time" min={0} info="{service.count(account.id)} in use." bind:value={form.draft.maxProjects} />
      <Input type="number" label="Most archived projects" min={0} info="{service.count(account.id, 'archived')} in use." bind:value={form.draft.maxArchived} />
      <Toggle id="account-suspended" label="Suspended" hint="While suspended, the customer’s projects are closed to candidates and voters." bind:checked={form.draft.suspended} />
    {:else}
      <dl class="limits">
        <div><dt>Projects</dt><dd>{service.count(account.id)} of {account.maxProjects}</dd></div>
        <div><dt>Archived projects</dt><dd>{service.count(account.id, 'archived')} of {account.maxArchived}</dd></div>
      </dl>
      <p class="small-info">Ask the people who run the service when you need more.</p>
    {/if}
  {/key}
  <h2>Administrators</h2>
  <p>They administer every project of the organisation. People for one project are added in the project’s own settings.</p>
  <div><Button class="w-auto" icon="add" iconPos="left" text="Invite an administrator" onclick={() => say('The invitation would open here.')} /></div>
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <DataTable label="Administrators" noun={['administrator', 'administrators']} rows={account.admins} rowId={(a) => a.id} rowName={(a) => a.name} {columns} actions={() => [{ label: 'Remove…', icon: 'trash', danger: true, run: () => say('A confirmation would open here.') }]} selects={false} />
  </div>
  {#snippet bar()}<SaveBar {form} />{/snippet}
</Page>
