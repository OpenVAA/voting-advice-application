<!--@component

# Admin table

A table of the Admin App: a caption, a column header per column and a row per item, each cell rendered by its column's snippet, with an optional selection of rows.

- The table sits in one region with an accessible name that can take focus, so a keyboard user can scroll it sideways when it is wider than the page. A sticky column stays in view while it scrolls.
- A row-header column's cells are `<th scope="row">`, the others `<td>`.
- With a selection, each row's first cell is a native checkbox named by the selection's `label`, and the header's first cell a checkbox that selects or clears every row on the page. It is indeterminate while only some of them are selected. Ids of rows on other pages stay as they are. The caller holds the selection and gets each new set through `onChange`.
- With a pagination, a `Pagination` is rendered below the table, also when there are no rows.
- With a `sort`, the header of each `sortable` column is a link to the list sorted by it, ascending first and, on the column it is sorted by, in the other direction. That column's header carries `aria-sort` and an arrow.
- With no rows and an `empty` snippet, the snippet is rendered in place of the table.
- A row the selection's `isSelectable` refuses has an empty first cell and no checkbox. The header's checkbox counts, selects and clears only the selectable rows on the page, and is disabled when there are none.

### Properties

- `rows`: the rows, in the order they are shown.
- `rowId`: the unique id of a row.
- `columns`: the columns, each with an `id`, a `header` and a `cell` snippet called with the row and the column's `id`, and optionally `rowHeader`, `sticky`, `headerTestId`, `cellTestId`, `cellClass` and `sortable`.
- `caption`: the table's caption.
- `regionLabel`: the accessible name of the scroll region.
- `regionTestId`, `tableTestId`, `rowTestId`: the `data-testid`s of the region, the table and each body row.
- `selection`: `{ selected, label, selectAllLabel, onChange, isSelectable? }`. Without it, the table has no checkboxes.
- `sort`: `{ current?, href }`, the order the caller put the rows in and the address of each order.
- `pagination`: the properties of the `Pagination` below the table.
- `empty`: rendered in place of the table when there are no rows.
- Any valid attributes of a `<div>` element, given to the region.

### Usage

```tsx
<AdminTable
  rows={page.rows}
  rowId={(row) => row.id}
  {columns}
  caption={t('adminApp.pendingTasks.title')}
  regionLabel={t('adminApp.pendingTasks.regionLabel')}
  selection={{ selected, label: (row) => row.name, selectAllLabel, onChange: (next) => (selected = next) }}
  pagination={{ page: query.page, pageCount, href: (page) => listHref({ ...query, page }) }}>
  {#snippet empty()}
    <EmptyState message={t('adminApp.pendingTasks.empty')} />
  {/snippet}
</AdminTable>
```
-->

<script lang="ts" generics="TRow">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import Pagination from './Pagination.svelte';
  import type { ListSort } from '#lib/admin/utils/listQuery.ts';
  import type { AdminColumn, AdminTableProps } from './AdminTable.type';

  let {
    rows,
    rowId,
    columns,
    caption,
    regionLabel,
    regionTestId,
    tableTestId,
    rowTestId,
    selection,
    sort,
    pagination,
    empty,
    ...restProps
  }: AdminTableProps<TRow> = $props();

  const stickyClass = 'sticky start-0 z-10 bg-base-100';

  const selectableRows = $derived(selection ? rows.filter(isSelectable) : []);
  const selectedOnPage = $derived(
    selection ? selectableRows.filter((row) => selection.selected.has(rowId(row))).length : 0
  );
  const allOnPageSelected = $derived(selectableRows.length > 0 && selectedOnPage === selectableRows.length);
  const someOnPageSelected = $derived(selectedOnPage > 0 && selectedOnPage < selectableRows.length);

  let selectAllBox: HTMLInputElement | undefined = $state();

  // `indeterminate` is a property only, with no attribute to bind.
  $effect(() => {
    if (selectAllBox) selectAllBox.indeterminate = someOnPageSelected;
  });

  function cellClassOf(column: AdminColumn<TRow>): string | undefined {
    return [column.sticky ? stickyClass : '', column.cellClass ?? ''].filter(Boolean).join(' ') || undefined;
  }

  function isSelectable(row: TRow): boolean {
    return !selection?.isSelectable || selection.isSelectable(row);
  }

  function directionOf(column: AdminColumn<TRow>): ListSort['direction'] | undefined {
    return column.sortable && sort?.current?.column === column.id ? sort.current.direction : undefined;
  }

  function toggleRow(row: TRow): void {
    if (!selection || !isSelectable(row)) return;
    const next = new Set(selection.selected);
    const id = rowId(row);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  }

  function toggleAll(): void {
    if (!selection) return;
    const next = new Set(selection.selected);
    const clear = allOnPageSelected;
    for (const row of selectableRows) {
      if (clear) next.delete(rowId(row));
      else next.add(rowId(row));
    }
    selection.onChange(next);
  }
</script>

{#if rows.length === 0 && empty}
  {@render empty()}
{:else}
  <!-- svelte-warning: accepted — a region that scrolls sideways must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    {...concatClass(restProps, 'overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary')}
    role="region"
    tabindex="0"
    aria-label={regionLabel}
    data-testid={regionTestId}>
    <table class="table" data-testid={tableTestId}>
      <caption class="text-start font-bold">{caption}</caption>
      <thead class="text-base-content">
        <tr>
          {#if selection}
            <th scope="col">
              <input
                bind:this={selectAllBox}
                type="checkbox"
                class="checkbox checkbox-primary"
                aria-label={selection.selectAllLabel}
                checked={allOnPageSelected}
                disabled={selectableRows.length === 0}
                onchange={toggleAll} />
            </th>
          {/if}
          {#each columns as column (column.id)}
            {@const direction = directionOf(column)}
            <th
              scope="col"
              class={column.sticky ? stickyClass : undefined}
              aria-sort={direction}
              data-testid={column.headerTestId}>
              {#if sort && column.sortable}
                <a
                  class="link gap-xs inline-flex items-center"
                  href={sort.href({
                    column: column.id,
                    direction: direction === 'ascending' ? 'descending' : 'ascending'
                  })}
                  data-sveltekit-reset="false">
                  {column.header}
                  {#if direction}
                    <Icon name={direction === 'ascending' ? 'moveUp' : 'moveDown'} size="sm" />
                  {/if}
                </a>
              {:else}
                {column.header}
              {/if}
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row (rowId(row))}
          <tr data-testid={rowTestId}>
            {#if selection}
              <td>
                {#if isSelectable(row)}
                  <input
                    type="checkbox"
                    class="checkbox checkbox-primary"
                    aria-label={selection.label(row)}
                    checked={selection.selected.has(rowId(row))}
                    onchange={() => toggleRow(row)} />
                {/if}
              </td>
            {/if}
            {#each columns as column (column.id)}
              {#if column.rowHeader}
                <th scope="row" class={cellClassOf(column)} data-testid={column.cellTestId}
                  >{@render column.cell(row, column.id)}</th>
              {:else}
                <td class={cellClassOf(column)} data-testid={column.cellTestId}
                  >{@render column.cell(row, column.id)}</td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

{#if pagination}
  <Pagination {...pagination} />
{/if}
