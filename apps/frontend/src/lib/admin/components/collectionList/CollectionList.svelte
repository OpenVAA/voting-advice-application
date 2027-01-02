<!--@component

# Collection list

The list of one collection in the Admin App: the total, the search and the filters, the actions on the selected rows, the table and its pages, and what is said when there is nothing to show.

- A list that could not be read says so, in place of the total and the table; the filter bar stays.
- With no rows it says one of three things: that the page is past the last one, with a link to the first; that nothing matches the search and the filters, with a link that clears them; or that the collection is empty, with `emptyAction`.
- The total is announced politely when it changes, and so is the number of selected rows.
- While another page, order or narrowing of the list is fetched, the table stays, and after a moment it fades under a sign that it waits.
- While rows are selected, their actions take the place of the total and the search. When the selection ends, focus that was on them goes to the table's first checkbox.
- The columns can be chosen by the user, and a filter that a shown column offers at any width is left out of the bar.

### Properties

- `testIdPrefix`: the start of the `data-testid`s: those of the `FilterBar`, and `-selected`, `-load-failed`, `-total`, `-scroll-region`, `-table`, `-row`, `-pager`, `-previous`, `-next`, `-out-of-range`, `-first-page`, `-no-result`, `-clear-all` and `-empty`.
- `filters`: the `fields`, `kept` and `href` of the `FilterBar`.
- `rows`, `total`, `totalText`: the rows of the page shown, how many there are on every page, and the sentence that says so.
- `loadError`: what to say when the list could not be read.
- `rowId`, `rowName`, `columns`, `caption`, `regionLabel`, `selection`, `sort`, `actions`, `groups`, `drag`: the properties of the `AdminTable`. Make the selection with `createRowSelection`.
- `pagination`: `{ page, pageCount, href }`.
- `bulk`: the `SelectionBar`, shown while rows are selected.
- `emptyText`, `noResultsText`, `emptyAction`: the texts of an empty list, and an action offered with the first.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<CollectionList
  testIdPrefix="admin-elections"
  filters={{ fields, href: (params) => QUERY.href(page.url.pathname, QUERY.parse(params)) }}
  rows={data.page?.rows}
  total={data.page?.total}
  totalText={t('adminApp.elections.total', { total: data.page?.total ?? 0 })}
  loadError={data.error ? t('adminApp.elections.loadFailed') : undefined}
  rowId={(row) => row.id}
  {columns}
  caption={t('adminApp.elections.title')}
  regionLabel={t('adminApp.elections.regionLabel')}
  emptyText={t('adminApp.elections.empty')}
  noResultsText={t('adminApp.elections.noResults')} />
```
-->

<script lang="ts" generics="TRow">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { navigating, page } from '$app/state';
  import { EmptyState } from '../emptyState';
  import { FilterBar, hrefWith, isNarrowed } from '../filterBar';
  import { StatusBanner } from '../statusBanner';
  import { AdminTable, Waiting } from '../table';
  import type { CollectionListProps } from './CollectionList.type';

  let {
    testIdPrefix,
    filters,
    rows,
    total = rows?.length ?? 0,
    totalText,
    loadError,
    emptyText,
    noResultsText,
    rowId,
    rowName,
    columns,
    caption,
    regionLabel,
    selection,
    sort,
    actions,
    groups,
    drag,
    pagination,
    bulk,
    emptyAction,
    ...restProps
  }: CollectionListProps<TRow> = $props();

  const { t } = getAppContext();

  const narrowed = $derived(!!filters && isNarrowed(filters.fields));
  /** The fields a column in view at any width offers, as the table reports them. */
  let inColumns = $state<ReadonlyArray<string>>([]);
  const hasSelected = $derived(!!bulk && !!rows?.length && !!selection?.selected.size);

  /** Whether another page, order or narrowing of this list is being fetched. */
  const isFetching = $derived(navigating.to?.url.pathname === page.url.pathname);

  let list = $state<HTMLElement>();
  let hadSelected = false;
  $effect(() => {
    if (hadSelected && !hasSelected) void restoreFocus();
    hadSelected = hasSelected;
  });

  async function restoreFocus(): Promise<void> {
    await tick();
    if (document.activeElement && document.activeElement !== document.body) return;
    list?.querySelector<HTMLElement>('thead input[type="checkbox"]:enabled')?.focus();
  }
</script>

<div {...concatClass(restProps, 'flex w-full min-w-0 grow flex-col gap-xs')} bind:this={list}>
  <!-- Always mounted: a live region inserted together with its text is not reliably announced -->
  <p class="sr-only" role="status" data-testid="{testIdPrefix}-selected">
    {hasSelected ? t('adminApp.components.table.selected', { count: selection?.selected.size ?? 0 }) : ''}
  </p>
  {#if filters}
    <FilterBar
      {...filters}
      {testIdPrefix}
      {inColumns}
      count={loadError || !rows ? undefined : totalText}
      replacement={hasSelected ? bulk : undefined} />
  {:else if hasSelected}
    {@render bulk?.()}
  {:else if totalText && rows && !loadError}
    <p class="page-wide small-info" role="status" data-testid="{testIdPrefix}-total">{totalText}</p>
  {/if}

  {#if loadError}
    <StatusBanner mode="alert" tone="error" message={loadError} data-testid="{testIdPrefix}-load-failed" />
  {:else if rows}
    <Waiting waiting={isFetching}>
      <AdminTable
        {rows}
        {rowId}
        {rowName}
        {columns}
        {caption}
        {regionLabel}
        {selection}
        {sort}
        {filters}
        {actions}
        {groups}
        {drag}
        columnsKey={testIdPrefix}
        onShownFilters={(names) => (inColumns = names)}
        regionTestId="{testIdPrefix}-scroll-region"
        tableTestId="{testIdPrefix}-table"
        rowTestId="{testIdPrefix}-row"
        pagination={pagination && {
          ...pagination,
          navTestId: `${testIdPrefix}-pager`,
          previousTestId: `${testIdPrefix}-previous`,
          nextTestId: `${testIdPrefix}-next`
        }}>
        {#snippet empty()}
          {#if pagination && pagination.page > pagination.pageCount}
            <EmptyState
              message={t('adminApp.components.collectionList.outOfRange')}
              data-testid="{testIdPrefix}-out-of-range">
              {#snippet action()}
                <Button
                  href={pagination.href(1)}
                  text={t('adminApp.components.collectionList.firstPage')}
                  data-testid="{testIdPrefix}-first-page" />
              {/snippet}
            </EmptyState>
          {:else if narrowed || total > 0}
            <EmptyState message={noResultsText} data-testid="{testIdPrefix}-no-result">
              {#snippet action()}
                {#if filters && narrowed}
                  <Button
                    href={hrefWith(filters, Object.fromEntries(filters.fields.map(({ name }) => [name, ''])))}
                    data-sveltekit-reset={false}
                    text={t('adminApp.components.collectionList.clearAll')}
                    data-testid="{testIdPrefix}-clear-all" />
                {/if}
              {/snippet}
            </EmptyState>
          {:else}
            <EmptyState message={emptyText} action={emptyAction} data-testid="{testIdPrefix}-empty" />
          {/if}
        {/snippet}
      </AdminTable>
    </Waiting>
  {/if}
</div>
