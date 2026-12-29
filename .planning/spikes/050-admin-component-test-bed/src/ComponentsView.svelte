<script lang="ts">
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { DateField } from '#lib/admin/components/dateField/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import { PARTS } from './inventory';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import type { Column } from './types';
  import type { Part } from './inventory';

  let dialog: AdminDialog | undefined = $state();
  let confirm: ConfirmDialog | undefined = $state();
  const PLAN = { Changes: 'create', Merges: 'share', Stays: 'check' } as const;
  const parties = ['Harbour Party', 'Rural Union', 'New Left', 'Civic Alliance'].map((p) => ({ value: p, label: p }));
  const columns: Array<Column<Part>> = [
    { id: 'name', header: 'Component', cell: name, value: (p) => p.name, main: true },
    { id: 'group', header: 'Kind', cell: group, value: (p) => p.group, filter: 'choice', hideBelow: 'sm' },
    { id: 'purpose', header: 'What it is for', cell: purpose, value: (p) => p.purpose, hideBelow: 'md' },
    { id: 'files', header: 'Used in files', cell: files, value: (p) => p.files, end: true },
    { id: 'plan', header: 'Suggestion', cell: plan, value: (p) => p.plan, filter: 'choice' },
    { id: 'note', header: 'How', cell: note, value: (p) => p.note, hideBelow: 'md' }
  ];
</script>

{#snippet name(p: Part)}{p.name}{/snippet}
{#snippet group(p: Part)}{p.group}{/snippet}
{#snippet purpose(p: Part)}{p.purpose}{/snippet}
{#snippet files(p: Part)}{p.files}{/snippet}
{#snippet plan(p: Part)}<Adaptive icon={PLAN[p.plan]} text={p.plan} />{/snippet}
{#snippet note(p: Part)}{p.note}{/snippet}

<Page title="Shared components" intro="Everything the Admin App’s pages are built from, and what would happen to it.">
  <div class="wide flow">
    <DataTable plain label="Shared components" noun={['component', 'components']} rows={PARTS} rowId={(p) => p.name} rowName={(p) => p.name} {columns} pageSize={50} />
  </div>
  <h2>As they are today</h2>
  <section class="flow" aria-label="Fields">
    <h3>Fields</h3>
    <FormField type="text" label="Name" hint="Shown to voters." value="Harbour Party" />
    <FormField type="email" label="Email" error="Write a full address" value="aino@" />
    <Picker label="Party" options={parties} />
    <DateField label="Election day" value="2027-04-18" />
    <CheckboxGroup legend="Constituencies" options={['North', 'South', 'East'].map((v) => ({ value: v, label: v }))} selected={['North']} />
  </section>
  <section class="flow" aria-label="Messages and dialogs">
    <h3>Messages and dialogs</h3>
    <StatusBanner mode="static" tone="success" message="The party was saved." />
    <StatusBanner mode="static" tone="info" message="Voters see the change in a few minutes." />
    <StatusBanner mode="static" tone="warning" message="The site opens in two days." />
    <StatusBanner mode="static" tone="error" message="The file could not be read." />
    <EmptyState icon="candidates" message="No candidates yet." />
    <div class="row"><Button class="w-auto" text="Open a dialog" onclick={() => dialog?.openModal()} /><Button class="w-auto" text="Ask before deleting" onclick={() => confirm?.openModal()} /></div>
  </section>
</Page>
<AdminDialog bind:this={dialog} title="Rename the category" confirmLabel="Rename" onConfirm={() => {}}><FormField type="text" label="Name" value="Economy" /></AdminDialog>
<ConfirmDialog bind:this={confirm} destructive title="Delete the party?" confirmLabel="Delete" onConfirm={() => {}}><p>Its candidates stay, without a party.</p></ConfirmDialog>
