<!--@component

# Admin constituencies

The constituencies of the project as one table, by constituency group. Where the constituencies of one group lie inside those of another, the two groups are one band and the smaller ones are listed, indented, under their larger one, which folds them.

- A search narrows the list by name and short name, and shows the larger one of a smaller one found.
- A smaller constituency is moved to another larger one of its band from its menu, and several selected ones together.
- A group is edited from the button after its name, and added from the page's secondary actions, which also export and import the electoral structure.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { CollectionTransferDialogs } from '#lib/admin/collections/components/index.ts';
  import { takeOutcome } from '#lib/admin/collections/components/outcomeParameter.ts';
  import { transferTools } from '#lib/admin/collections/transferTools.ts';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { moveTargets, searchTree, UNGROUPED_BAND } from '#lib/admin/structure/constituencyTree.ts';
  import { CONSTITUENCIES, STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TreeBand, TreeRow } from '#lib/admin/structure/constituencyTree.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t`, `getRoute`, `commands` and `track` are stable references.
  const { t, getRoute, commands, track } = getAdminContext();

  const TEST_ID = CONSTITUENCIES.testId;
  const REFUSAL_KEYS: Readonly<Record<string, TranslationKey>> = {
    changed: 'adminApp.structure.tree.move.changed',
    cycle: 'adminApp.structure.tree.move.cycle',
    nominations: 'adminApp.structure.tree.move.nominations'
  };

  let status = $state<{ message: string; tone: 'success' | 'error' }>({ message: '', tone: 'success' });
  let search = $state('');
  let transferDialogs = $state<CollectionTransferDialogs | undefined>();
  let moveDialog = $state<AdminDialog | undefined>();
  /** The rows being moved, and the larger constituency chosen for them. */
  let moving = $state<Array<TreeRow>>([]);
  let target = $state('');
  /** The larger constituencies whose smaller ones are hidden, and the selected rows, both by the key of {@link keyOf}. */
  const folded = new SvelteSet<string>();
  const selected = new SvelteSet<string>();

  const all = $derived(data.tree?.rows ?? []);
  const bands = $derived(data.tree?.bands ?? []);
  const shown = $derived(
    searchTree(all, search).filter(
      (row) => !row.parentId || search.trim() || !folded.has(`${row.band}/${row.parentId}`)
    )
  );
  const chosen = $derived(all.filter((row) => selected.has(keyOf(row))));
  const chosenTargets = $derived(moveTargets(all, new Set(chosen.map(({ id }) => id))));
  /** The larger constituencies offered for the rows being moved: not the one they all lie in already. */
  const targets = $derived(
    moveTargets(all, new Set(moving.map(({ id }) => id))).filter(
      ({ id }) => !moving.every(({ parentId }) => parentId === id)
    )
  );

  const columns: Array<AdminColumn<TreeRow>> = [
    { id: 'name', header: t('adminApp.structure.fields.name'), cell: nameCell, rowHeader: true },
    { id: 'short_name', header: t('adminApp.structure.fields.shortName'), cell: shortNameCell, hideBelow: 'sm' }
  ];

  onMount(() => {
    const outcome = takeOutcome();
    if (outcome === 'created' || outcome === 'deleted')
      status = { message: t(`adminApp.collections.list.${outcome}`), tone: 'success' };
  });

  /** A row's key: a constituency of two groups is listed in both. */
  function keyOf(row: TreeRow): string {
    return `${row.band}/${row.id}`;
  }

  function bandName({ id, groups }: TreeBand): string {
    if (id === UNGROUPED_BAND) return t('adminApp.structure.tree.ungrouped');
    const [larger, ...smaller] = groups.map(({ name }) => name || t('adminApp.structure.constituencyGroups.untitled'));
    return smaller.reduce(
      (joined, name) => t('adminApp.structure.tree.joined', { larger: joined, smaller: name }),
      larger
    );
  }

  function bandSummary(band: TreeBand): string {
    const [larger, smaller] = band.counts;
    const counts =
      smaller === undefined
        ? t('adminApp.structure.tree.counts.one', { count: larger })
        : t('adminApp.structure.tree.counts.nested', { larger, smaller });
    if (band.id === UNGROUPED_BAND) return counts;
    const held = band.elections.length
      ? t('adminApp.structure.tree.held', { elections: band.elections.join(', ') })
      : t('adminApp.structure.tree.notHeld');
    return `${counts} · ${held}`;
  }

  function fold(row: TreeRow): void {
    if (!folded.delete(keyOf(row))) folded.add(keyOf(row));
  }

  function askMove(rows: Array<TreeRow>): void {
    moving = rows;
    target = '';
    moveDialog?.openModal();
  }

  /**
   * Move the rows to the chosen larger constituency and read the list again.
   * @returns A refusal for the dialog, or nothing when the move was made.
   */
  async function move(): Promise<string | undefined> {
    const parent = targets.find(({ id }) => id === target);
    if (!parent) return t('adminApp.structure.tree.move.failed');
    const result = await commands.moveConstituencies({
      rows: moving
        .filter(({ parentId }) => parentId !== parent.id)
        .map(({ id, version }) => ({ id, expectedVersion: version })),
      parent: parent.id
    });
    await refreshAll();
    if (result.type === 'success') {
      track('adminConstituencies_moved', { moved: result.data.moved });
      selected.clear();
      status = {
        message: t('adminApp.structure.tree.move.done', { parent: parent.name, count: result.data.moved }),
        tone: 'success'
      };
      return undefined;
    }
    const reply = result.type === 'failure' ? result.data : undefined;
    const refusal = reply && 'reason' in reply ? REFUSAL_KEYS[reply.reason] : undefined;
    const moved = reply && 'moved' in reply && reply.moved > 0 ? reply.moved : 0;
    return [
      t(refusal ?? 'adminApp.structure.tree.move.failed'),
      ...(moved ? [t('adminApp.structure.tree.move.partly', { moved })] : [])
    ].join(' ');
  }
</script>

{#snippet nameCell(row: TreeRow)}
  <span class={['gap-xs flex items-center', row.parentId && 'ps-xl']}>
    <a href={getRoute.current({ route: 'AdminAppConstituency', id: row.id })} class="link">{row.name}</a>
    {#if row.parentId}
      {@const parentName = all.find(({ id, band }) => id === row.parentId && band === row.band)?.name ?? ''}
      <span class="sr-only">{t('adminApp.structure.tree.inside', { name: parentName })}</span>
    {/if}
    {#if row.children > 0 && !search.trim()}
      {@const isFolded = folded.has(keyOf(row))}
      <Button
        type="button"
        variant="icon"
        icon={isFolded ? 'expand' : 'collapse'}
        text={t(`adminApp.structure.tree.smaller.${isFolded ? 'show' : 'hide'}`, {
          count: row.children,
          name: row.name
        })}
        aria-expanded={!isFolded}
        onclick={() => fold(row)}
        data-testid="{TEST_ID}-fold" />
      <span class="small-info" aria-hidden="true">{row.children}</span>
    {/if}
  </span>
{/snippet}

{#snippet shortNameCell(row: TreeRow)}{row.shortName}{/snippet}

{#snippet summary(id: string)}
  {@const band = bands.find((candidate) => candidate.id === id)}
  {#if band}<span class="small-info" data-testid="{TEST_ID}-band-summary">{bandSummary(band)}</span>{/if}
{/snippet}

<AdminPage
  title={t('adminApp.structure.constituencies.title')}
  secondaryActions={data.tree
    ? [
        {
          label: t('adminApp.structure.tree.addGroup'),
          icon: 'add',
          showLabel: true,
          href: getRoute.current('AdminAppConstituencyGroupNew'),
          testId: 'admin-constituency-groups-add'
        },
        ...transferTools({ t, testId: TEST_ID, dialogs: () => transferDialogs })
      ]
    : undefined}>
  {#snippet ingress()}
    <p>{t('adminApp.structure.tree.intro')}</p>
  {/snippet}
  {#snippet actions()}
    {#if data.tree}
      <Button
        href={getRoute.current('AdminAppConstituencyNew')}
        variant="main"
        icon="add"
        class="w-auto"
        text={t('adminApp.collections.list.add')}
        data-testid="{TEST_ID}-add" />
    {/if}
  {/snippet}

  <div class="gap-md page-wide flex w-full flex-col">
    <StatusBanner tone={status.tone} message={status.message} dismissKey={status} data-testid="{TEST_ID}-status" />
    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.structure.tree.loadFailed')}
        data-testid="{TEST_ID}-load-failed" />
    {:else if data.tree}
      {#if chosen.length > 0}
        <SelectionBar
          label={t('adminApp.structure.tree.selection.label')}
          count={t('adminApp.structure.tree.selection.count', { count: chosen.length })}
          onClear={() => selected.clear()}
          testId="{TEST_ID}-selection">
          <Button
            type="button"
            icon="list"
            text={t('adminApp.structure.tree.actions.move')}
            disabled={chosenTargets.length === 0}
            onclick={() => askMove(chosen)}
            data-testid="{TEST_ID}-move-selected" />
          {#if chosenTargets.length === 0}
            <span class="small-info">{t('adminApp.structure.tree.selection.onlySmaller')}</span>
          {/if}
        </SelectionBar>
      {:else}
        <!-- bind: keep — search is a $state the list is narrowed by as it is typed -->
        <Input
          type="text"
          commitOn="input"
          label={t('adminApp.structure.tree.search')}
          bind:value={search}
          data-testid="{TEST_ID}-search" />
      {/if}
      <AdminTable
        rows={shown}
        rowId={keyOf}
        rowName={(row) => row.name}
        {columns}
        caption={t('adminApp.structure.constituencies.title')}
        regionLabel={t('adminApp.structure.constituencies.title')}
        regionTestId="{TEST_ID}-scroll-region"
        tableTestId="{TEST_ID}-table"
        rowTestId="{TEST_ID}-row"
        selection={{
          selected,
          label: (row) => row.name,
          selectAllLabel: t('adminApp.structure.tree.selection.all'),
          onChange: (next) => {
            selected.clear();
            for (const key of next) selected.add(key);
          },
          isSelectable: (row) => !!row.parentId
        }}
        actions={(row) => [
          {
            label: t('adminApp.structure.tree.actions.edit'),
            icon: 'create',
            href: getRoute.current({ route: 'AdminAppConstituency', id: row.id })
          },
          ...(row.parentId
            ? [
                {
                  label: t('adminApp.structure.tree.actions.move'),
                  icon: 'list' as const,
                  onSelect: () => askMove([row]),
                  testId: `${TEST_ID}-move`
                }
              ]
            : [])
        ]}
        groups={{
          items: bands.map((band) => ({ id: band.id, name: bandName(band) })),
          of: (row) => row.band,
          summary,
          showEmpty: !search.trim(),
          edit: (id) => {
            const group = bands.find((band) => band.id === id)?.groups[0];
            return group
              ? {
                  href: getRoute.current({ route: 'AdminAppConstituencyGroup', id: group.id }),
                  label: t('adminApp.structure.tree.actions.editGroup', { name: group.name })
                }
              : undefined;
          }
        }}>
        {#snippet empty()}
          <EmptyState
            message={t(search.trim() ? 'adminApp.structure.tree.noResults' : 'adminApp.structure.tree.empty')}
            data-testid="{TEST_ID}-{search.trim() ? 'no-result' : 'empty'}" />
        {/snippet}
      </AdminTable>
    {/if}
  </div>
</AdminPage>

<!-- bind: keep — the dialogs are $state single refs, opened from the page -->
<CollectionTransferDialogs
  bind:this={transferDialogs}
  transfer={STRUCTURE_TRANSFER}
  testId={TEST_ID}
  onDone={(message) => (status = { message, tone: 'success' })} />

<!-- bind: keep — target is the $state the dialog's select writes -->
<AdminDialog
  bind:this={moveDialog}
  title={moving.length === 1
    ? t('adminApp.structure.tree.move.title', { name: moving[0].name })
    : t('adminApp.structure.tree.move.titleMany')}
  confirmLabel={t('adminApp.structure.tree.move.confirm')}
  confirmDisabled={!target}
  onConfirm={move}
  data-testid="{TEST_ID}-move-dialog">
  <Input
    type="select"
    label={t('adminApp.structure.tree.move.target')}
    options={targets.map(({ id, name }) => ({ id, label: name }))}
    bind:value={target}
    data-testid="{TEST_ID}-move-target" />
</AdminDialog>
