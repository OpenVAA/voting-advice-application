<!--@component

# Collection list

The list of one collection in the Admin App: the filter bar, the total, the actions on the selected rows, the table and its pages, and what is said when there is nothing to show.

- A list that could not be read says so, in place of the total and the table; the filter bar stays.
- With no rows it says one of three things: that the page is past the last one, with a link to the first; that nothing matches the search and the filters; or that the collection is empty, with `emptyAction`.
- The total is announced politely when it changes.

### Properties

- `testIdPrefix`: the start of the `data-testid`s: those of the `FilterBar`, and `-load-failed`, `-total`, `-scroll-region`, `-table`, `-row`, `-pager`, `-previous`, `-next`, `-out-of-range`, `-first-page`, `-no-result` and `-empty`.
- `filters`: the `fields`, `kept` and `href` of the `FilterBar`.
- `rows`, `total`, `totalText`: the rows of the page shown, how many there are on every page, and the sentence that says so.
- `loadError`: what to say when the list could not be read.
- `rowId`, `columns`, `caption`, `regionLabel`, `selection`, `sort`: the properties of the `AdminTable`. Make the selection with `createRowSelection`.
- `pagination`: `{ page, pageCount, href }`.
- `bulk`: the `SelectionBar`, shown while there are rows.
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
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { EmptyState } from '../emptyState';
  import { FilterBar, isNarrowed } from '../filterBar';
  import { StatusBanner } from '../statusBanner';
  import { AdminTable } from '../table';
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
    columns,
    caption,
    regionLabel,
    selection,
    sort,
    pagination,
    bulk,
    emptyAction,
    ...restProps
  }: CollectionListProps<TRow> = $props();

  const { t } = getAppContext();

  const narrowed = $derived(!!filters && isNarrowed(filters.fields));
</script>

<div {...concatClass(restProps, 'flex w-full flex-col gap-md')}>
  {#if filters}
    <FilterBar {...filters} {testIdPrefix} />
  {/if}

  {#if loadError}
    <StatusBanner mode="alert" tone="error" message={loadError} data-testid="{testIdPrefix}-load-failed" />
  {:else if rows}
    {#if totalText}
      <p aria-live="polite" data-testid="{testIdPrefix}-total">{totalText}</p>
    {/if}
    {#if rows.length > 0}{@render bulk?.()}{/if}
    <AdminTable
      {rows}
      {rowId}
      {columns}
      {caption}
      {regionLabel}
      {selection}
      {sort}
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
                class="w-auto"
                data-testid="{testIdPrefix}-first-page" />
            {/snippet}
          </EmptyState>
        {:else if narrowed || total > 0}
          <EmptyState message={noResultsText} data-testid="{testIdPrefix}-no-result" />
        {:else}
          <EmptyState message={emptyText} action={emptyAction} data-testid="{testIdPrefix}-empty" />
        {/if}
      {/snippet}
    </AdminTable>
  {/if}
</div>
