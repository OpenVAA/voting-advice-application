<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import DataTable from './DataTable.svelte';
  import { districts } from './districts.svelte';
  import Page from './Page.svelte';
  import type { District } from './districts.svelte';
  import type { Go } from './guard.svelte';
  import type { Bulk, Column, Group, Item } from './types';

  let { go }: { go: Go } = $props();
  let done = $state<{ text: string }>();
  let moving = $state<Array<string>>([]);
  let moveDialog: AdminDialog | undefined = $state();
  const say = (text: string) => (done = { text });
  const bandOf = (id: string) => districts.bands.find((b) => b.id === id)!;
  const named = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;

  const columns: Array<Column<District>> = [
    { id: 'name', header: 'Constituency', cell: nameCell, value: (d) => d.name, main: true },
    { id: 'short', header: 'Short name', cell: shortCell, value: (d) => d.short, hideBelow: 'md' },
    { id: 'candidates', header: 'Candidates', cell: candidatesCell, value: (d) => d.candidates, end: true, hideBelow: 'sm' },
    { id: 'parties', header: 'Parties', cell: partiesCell, value: (d) => d.parties, end: true, hideBelow: 'md' }
  ];
  function askMove(ids: Array<string>) {
    moving = ids.filter((id) => districts.find(id)?.parent);
    if (moving.length) moveDialog?.openModal();
    else say('Only the smaller constituencies can be moved to another larger one.');
  }
  function move(parent: string) {
    districts.move(moving, parent);
    say(`${moving.length === 1 ? districts.find(moving[0])!.name : `${moving.length} constituencies`} moved to ${districts.find(parent)!.name}.`);
    moveDialog?.closeModal();
  }
  const rowActions = (d: District): Array<Item> => {
    const { levels } = bandOf(d.group);
    const peers = districts.peers(d);
    return [
      { label: 'Edit', icon: 'create', run: () => say(`The page of ${d.name} would open here.`) },
      ...(levels[1] && !d.parent ? [{ label: `Add a ${levels[1][0]} here`, icon: 'add' as const, run: () => say(`The page of a new ${levels[1][0]} in ${d.name} would open here.`) }] : []),
      { label: 'Move up', icon: 'moveUp', disabled: peers[0] === d, run: () => districts.step(d, -1), line: true },
      { label: 'Move down', icon: 'moveDown', disabled: peers.at(-1) === d, run: () => districts.step(d, 1) },
      ...(d.parent ? [{ label: `Move to another ${levels[0][0]}…`, icon: 'list' as const, run: () => askMove([d.id]) }] : []),
      { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => say('A confirmation would open here.') }
    ];
  };
  const groupActions = (g: Group): Array<Item> => {
    const { levels } = bandOf(g.id);
    return [
      { label: `Add a ${levels[0][0]}`, icon: 'add', run: () => say(`The page of a new ${levels[0][0]} would open here.`) },
      { label: levels[1] ? 'Edit the groups' : 'Edit the group', icon: 'create', run: () => edit(g) },
      { label: 'Delete…', icon: 'trash', danger: true, line: true, run: () => say('A confirmation would open here.') }
    ];
  };
  const edit = (g: Group) => say(`The names of ${g.name} and the elections held there would open here.`);
  const bulk: Array<Bulk> = [
    { label: 'Move under another…', icon: 'list', run: askMove },
    { label: 'Delete…', icon: 'trash', danger: true, run: (ids) => say(`A confirmation to delete ${ids.length} would open here.`) }
  ];
</script>

{#snippet nameCell(d: District)}
  <button class="name" onclick={() => say(`The page of ${d.name} would open here.`)}>{d.name}</button>
  {#if d.missing}<Adaptive icon="warning" text="{d.missing} missing" tone="warning" />{/if}
{/snippet}
{#snippet shortCell(d: District)}{d.short}{/snippet}
{#snippet candidatesCell(d: District)}{d.candidates}{/snippet}
{#snippet partiesCell(d: District)}{d.parties}{/snippet}
{#snippet groupHead(g: Group)}
  {@const { levels, held } = bandOf(g.id)}
  {@const own = districts.rows.filter((r) => r.group === g.id)}
  <small>{levels.map((l, i) => named(own.filter((r) => !!r.parent === (i === 1)).length, l)).join(', ')}</small>
  <span class="held"><Adaptive icon="election" text={held} tip="The elections held here: {held}" /></span>
{/snippet}

<Page view="districts"
  back={{ label: 'Home', run: () => go('home') }}
  title="Constituencies"
  intro="Where the elections are held, by constituency group. Where smaller constituencies lie inside larger ones, drag one to move it to another."
  tools={[
    { label: 'Add group', icon: 'add', worded: true, run: () => say('The page of a new group would open here.') },
    { label: 'Export constituencies', icon: 'download', run: () => say('The export would open here.') },
    { label: 'Import constituencies', icon: 'upload', run: () => say('The import would open here.') }
  ]}>
  {#snippet actions()}<Button variant="main" class="w-auto" icon="add" iconPos="left" text="Add constituency" onclick={() => say('The page of a new constituency would open here.')} />{/snippet}
  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    <DataTable
      label="Constituencies"
      noun={['constituency', 'constituencies']}
      rows={districts.rows}
      rowId={(d) => d.id}
      rowName={(d) => d.name}
      {columns}
      actions={rowActions}
      {bulk}
      groups={districts.bands}
      groupOf={(d) => d.group}
      groupEdit={edit}
      parentOf={(d) => d.parent}
      {groupHead}
      {groupActions}
      allows={(id, gap, entries) => districts.allows(id, gap, entries)}
      onDrop={(id, gap, entries) => districts.drop(id, gap, entries)} />
  </div>
</Page>

<AdminDialog bind:this={moveDialog} title="Move {moving.length === 1 ? districts.find(moving[0])?.name : `${moving.length} constituencies`} to">
  <div class="picks">{#each districts.parents(districts.find(moving[0])?.group ?? '') as p (p.id)}<button onclick={() => move(p.id)}>{p.name}</button>{/each}</div>
  {#snippet actions()}<Button text="Cancel" onclick={() => moveDialog?.closeModal()} />{/snippet}
</AdminDialog>
