<script lang="ts">
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import Adaptive from './Adaptive.svelte';
  import { bed } from './bed.svelte';
  import { data } from './data.svelte';
  import DataTable from './DataTable.svelte';
  import More from './More.svelte';
  import Page from './Page.svelte';
  import type { Question, Status } from './data.svelte';
  import type { Bulk, Column, Group, Item } from './types';

  let { onOpen }: { onOpen: (id: string) => void } = $props();

  const STATUS: Record<Status, { icon: 'show' | 'hide' | 'create'; text: string; tip: string }> = {
    visible: { icon: 'show', text: 'Visible', tip: 'Voters see the question' },
    draft: { icon: 'create', text: 'Draft', tip: 'Not published yet' },
    hidden: { icon: 'hide', text: 'Hidden', tip: 'Its category is a draft' }
  };
  const mode = $derived(bed.knobs.categories);
  let tab = $state('all');
  let done = $state<{ text: string }>();
  let doomed = $state<Array<string>>([]);
  let moving = $state<Array<string>>([]);
  /** The name of a category being made in the move dialog. */
  let fresh = $state<string>();
  let deleteDialog: ConfirmDialog | undefined = $state();
  let moveDialog: AdminDialog | undefined = $state();
  let categoryDialog: AdminDialog | undefined = $state();

  const nameOf = (id: string) => data.categories.find((c) => c.id === id)?.name ?? '';
  const count = (n: number) => (n === 1 ? '1 question' : `${n} questions`);
  const inOrder = $derived(data.categories.flatMap((c) => data.questions.filter((q) => q.category === c.id)));
  const rows = $derived(mode === 'tabs' && tab !== 'all' ? inOrder.filter((q) => q.category === tab) : inOrder);

  function publish(ids: Array<string>, draft: boolean) {
    const ready = data.questions.filter((q) => ids.includes(q.id) && (draft || !q.missing));
    for (const q of ready) q.draft = draft;
    const left = ids.length - ready.length;
    done = { text: `${count(ready.length)} ${draft ? 'unpublished' : 'published'}.${left ? ` ${count(left)} not published: a translation is missing.` : ''}` };
  }
  function askDelete(ids: Array<string>) {
    doomed = ids;
    deleteDialog?.openModal();
  }
  function askMove(ids: Array<string>) {
    moving = ids;
    fresh = undefined;
    moveDialog?.openModal();
  }
  function move(to: string) {
    for (const q of data.questions) if (moving.includes(q.id)) q.category = to;
    done = { text: `${count(moving.length)} moved to ${nameOf(to)}.` };
    moveDialog?.closeModal();
  }
  function moveToNew(event: SubmitEvent) {
    event.preventDefault();
    const name = fresh?.trim();
    if (!name) return;
    const same = data.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    const id = same?.id ?? `new${data.categories.length}-${Date.now()}`;
    if (!same) data.categories.push({ id, name, type: 'Opinion', draft: false });
    move(id);
  }
  function toggleCategory(id: string) {
    const c = data.categories.find((x) => x.id === id)!;
    c.draft = !c.draft;
    done = { text: `Category ${c.name} ${c.draft ? 'unpublished' : 'published'}.` };
  }
  function moveCategory(id: string, by: number) {
    const from = data.categories.findIndex((c) => c.id === id);
    const [c] = data.categories.splice(from, 1);
    data.categories.splice(from + by, 0, c);
  }

  const columns: Array<Column<Question>> = $derived([
    { id: 'name', header: 'Question', cell: nameCell, value: (q) => q.name, main: true },
    ...(mode === 'bands' ? [] : [{ id: 'category', header: 'Category', cell: categoryCell, value: (q: Question) => q.category, words: nameOf, filter: 'choice' as const, hideBelow: 'sm' as const }]).filter(() => mode === 'column' || tab === 'all'),
    { id: 'type', header: 'Type', cell: typeCell, value: (q) => q.type, filter: 'choice', hideBelow: 'sm' },
    // Each of the three only where the project has several of them.
    { id: 'elections', header: 'Election', cell: electionsCell, value: (q) => q.elections, filter: 'choice', hideBelow: 'xl' },
    { id: 'districts', header: 'Constituency', cell: districtsCell, value: (q) => q.districts, filter: 'choice', hideBelow: 'xl' },
    { id: 'entities', header: 'Entity type', cell: entitiesCell, value: (q) => q.entities, filter: 'choice', hideBelow: 'xl' },
    { id: 'candidates', header: 'Candidate answers', cell: candidatesCell, value: (q) => q.candidates, end: true, hideBelow: 'md' },
    { id: 'parties', header: 'Party answers', cell: partiesCell, value: (q) => q.parties, end: true, hideBelow: 'lg' },
    { id: 'status', header: 'Status', cell: statusCell, value: (q) => data.status(q), words: (s) => STATUS[s as Status].text, filter: 'choice' }
  ]);
  const rowActions = (q: Question): Array<Item> => {
    const peers = data.questions.filter((x) => x.category === q.category);
    return [
      { label: 'Edit', icon: 'create', run: () => onOpen(q.id) },
      { label: q.draft ? 'Publish' : 'Unpublish', icon: q.draft ? 'show' : 'hide', run: () => publish([q.id], !q.draft) },
      { label: 'Duplicate', icon: 'addToList', run: () => (done = { text: `“${data.duplicate(q.id).name}” was added as a draft, below the original.` }) },
      { label: 'Move up', icon: 'moveUp', disabled: peers[0] === q, run: () => data.step(q.id, -1), line: true },
      { label: 'Move down', icon: 'moveDown', disabled: peers.at(-1) === q, run: () => data.step(q.id, 1) },
      { label: 'Move to a category…', icon: 'list', run: () => askMove([q.id]) },
      { label: 'Delete…', icon: 'trash', danger: true, run: () => askDelete([q.id]), line: true }
    ];
  };
  const categoryActions = (g: Group): Array<Item> => {
    const at = data.categories.findIndex((c) => c.id === g.id);
    const c = data.categories[at];
    const empty = !data.questions.some((q) => q.category === g.id);
    return [
      { label: 'Add a question here', icon: 'addToList', run: () => onOpen('') },
      { label: 'Edit category', icon: 'create', run: () => (done = { text: 'The category’s own page would open here.' }) },
      { label: c?.draft ? 'Publish category' : 'Unpublish category', icon: c?.draft ? 'show' : 'hide', run: () => toggleCategory(g.id) },
      { label: 'Move up', icon: 'moveUp', disabled: at === 0, run: () => moveCategory(g.id, -1), line: true },
      { label: 'Move down', icon: 'moveDown', disabled: at === data.categories.length - 1, run: () => moveCategory(g.id, 1) },
      { label: empty ? 'Delete category…' : 'Delete category (only when empty)', icon: 'trash', danger: true, disabled: !empty, run: () => (data.categories = data.categories.filter((x) => x.id !== g.id)), line: true }
    ];
  };
  const bulk: Array<Bulk> = [
    { label: 'Publish', icon: 'show', run: (ids) => publish(ids, false) },
    { label: 'Unpublish', icon: 'hide', run: (ids) => publish(ids, true) },
    { label: 'Move to a category…', icon: 'list', run: askMove },
    { label: 'Delete…', icon: 'trash', danger: true, run: askDelete }
  ];
</script>

{#snippet nameCell(q: Question)}
  <button class="name" onclick={() => onOpen(q.id)}>{q.name}</button>
  {#if q.missing}<Adaptive icon="warning" text="{q.missing} missing" tone="warning" mode={bed.knobs.indicators} />{/if}
{/snippet}
{#snippet categoryCell(q: Question)}{nameOf(q.category)}{/snippet}
{#snippet typeCell(q: Question)}{q.type}{/snippet}
{#snippet limits(names: Array<string>)}{#if names.length}{names.join(', ')}{:else}<span aria-hidden="true">—</span><span class="sr-only">Not limited</span>{/if}{/snippet}
{#snippet electionsCell(q: Question)}{@render limits(q.elections)}{/snippet}
{#snippet districtsCell(q: Question)}{@render limits(q.districts)}{/snippet}
{#snippet entitiesCell(q: Question)}{@render limits(q.entities)}{/snippet}
{#snippet candidatesCell(q: Question)}{q.candidates}{/snippet}
{#snippet partiesCell(q: Question)}{q.parties}{/snippet}
{#snippet statusCell(q: Question)}
  {@const s = STATUS[data.status(q)]}
  <Adaptive icon={s.icon} text={s.text} tip={s.tip} mode={bed.knobs.indicators} />
{/snippet}
{#snippet groupHead(g: Group, n: number)}
  {@const c = data.categories.find((x) => x.id === g.id)}
  <small>{n}</small>
  {#if c?.type === 'Information'}<Adaptive icon="info" text="Information" tip="Not used in matching" mode={bed.knobs.indicators} />{/if}
  {#if c?.draft}<Adaptive icon="create" text="Draft" tip="Its questions are hidden from voters" mode={bed.knobs.indicators} />{/if}
{/snippet}
{#snippet tabs()}
  <div class="tabs-row">
    <div class="pills" role="group" aria-label="Category">
      <button aria-pressed={tab === 'all'} onclick={() => (tab = 'all')}>All<small>{data.questions.length}</small></button>
      {#each data.categories as c (c.id)}
        <button aria-pressed={tab === c.id} onclick={() => (tab = c.id)}>{c.name}<small>{data.questions.filter((q) => q.category === c.id).length}</small></button>
      {/each}
    </div>
    {#if tab !== 'all'}<More label="Actions of {nameOf(tab)}" items={categoryActions({ id: tab, name: '' })} />{/if}
  </div>
{/snippet}

<Page
  title="Questions"
  intro="The questions voters answer, grouped by category."
  tools={[
    { label: 'Add category', icon: 'addToList', worded: true, run: () => (done = { text: 'The new category’s page would open here.' }) },
    { label: 'Export questions', icon: 'download', run: () => (done = { text: 'The export would open here.' }) },
    { label: 'Import questions', icon: 'upload', run: () => (done = { text: 'The import would open here.' }) }
  ]}>
  {#snippet actions()}
    <Button variant="main" class="w-auto" icon="addToList" iconPos="left" text="Add question" onclick={() => onOpen('')} />
    {#if mode !== 'bands'}<Adaptive icon="list" text="Categories" tone="primary" onclick={() => categoryDialog?.openModal()} />{/if}
  {/snippet}

  <div class="wide flow">
    <StatusBanner mode="live" tone="success" message={done?.text ?? ''} dismissKey={done} />
    {#key mode}
      <DataTable
        label="Questions"
        noun={['question', 'questions']}
        {rows}
        rowId={(q) => q.id}
        rowName={(q) => q.name}
        {columns}
        actions={rowActions}
        {bulk}
        above={mode === 'tabs' ? tabs : undefined}
        groups={mode === 'bands' ? data.categories : undefined}
        groupOf={(q) => q.category}
        {groupHead}
        groupActions={categoryActions}
        onDrop={mode === 'bands' || (mode === 'tabs' && tab !== 'all') ? (id, gap, entries) => data.drop(id, gap, entries) : undefined}
        pageSize={50} />
    {/key}
  </div>
</Page>

<ConfirmDialog bind:this={deleteDialog} destructive title="Delete {count(doomed.length)}?" confirmLabel="Delete" onConfirm={() => { data.questions = data.questions.filter((q) => !doomed.includes(q.id)); done = { text: `${count(doomed.length)} deleted.` }; }}>
  <p>The answers candidates and parties have given to {doomed.length === 1 ? 'it' : 'them'} are deleted too: {data.questions.filter((q) => doomed.includes(q.id)).reduce((n, q) => n + q.candidates + q.parties, 0)} answers.</p>
</ConfirmDialog>

<AdminDialog bind:this={moveDialog} title="Move {count(moving.length)} to">
  <div class="picks">{#each data.categories as c (c.id)}<button onclick={() => move(c.id)}>{c.name}</button>{/each}
    {#if fresh === undefined}<button class="new" onclick={() => (fresh = '')}><span aria-hidden="true">+</span> New category</button>{/if}
  </div>
  {#if fresh !== undefined}
    <form class="new-category" onsubmit={moveToNew}>
      <label>Name of the new category<input class="vaa-control-edge" bind:value={fresh} {@attach (input: HTMLInputElement) => input.focus()} /></label>
      <Button type="submit" variant="main" class="w-auto" text="Create and move" disabled={!fresh.trim()} />
    </form>
  {/if}
  {#snippet actions()}<Button text="Cancel" onclick={() => moveDialog?.closeModal()} />{/snippet}
</AdminDialog>

<AdminDialog bind:this={categoryDialog} title="Categories">
  <ul class="category-list">
    {#each data.categories as c (c.id)}
      <li><span>{c.name} <small>{data.questions.filter((q) => q.category === c.id).length}</small></span>{#if c.draft}<Adaptive icon="create" text="Draft" mode="full" />{/if}<More label="Actions of {c.name}" items={categoryActions(c)} /></li>
    {/each}
  </ul>
  {#snippet actions()}<Button variant="main" text="Close" onclick={() => categoryDialog?.closeModal()} />{/snippet}
</AdminDialog>
