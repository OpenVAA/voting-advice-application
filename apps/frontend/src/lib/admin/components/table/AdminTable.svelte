<!--@component

# Admin table

A table of the Admin App: a caption, a column header per column and a row per item, each cell rendered by its column's snippet, with an optional selection of rows.

- The table takes the width it is given. A column with `hideBelow` shows only where the table is at least that wide, and an `optional` one once the user chooses it. When the shown columns still need more room, the region around the table scrolls sideways and takes focus. Otherwise the header row stays in view as the page scrolls.
- A row-header column's cells are `<th scope="row">`, the others `<td>`.
- The header of a column that can be sorted or filtered by is a button that opens a `ColumnMenu`. A sorted column's header carries `aria-sort`.
- With `columnsKey`, the header row ends with a `ColumnPicker`, and the user's choice of columns is kept under that key for the browser session.
- With `actions`, each row ends with an `ActionMenu` named by `rowName`.
- With a selection, each row's first cell is a native checkbox named by the selection's `label`, and the header's first cell a checkbox that selects or clears every row in view on the page, which leaves out the rows of a folded group. It is indeterminate while only some of them are selected. A click with Shift extends the selection from the last row clicked. Ids of rows on other pages stay as they are. The caller holds the selection and gets each new set through `onChange`.
- A row the selection's `isSelectable` refuses has an empty first cell and no checkbox. The header's checkbox counts, selects and clears only the selectable rows in view, and is disabled when there are none.
- With `groups`, the rows are listed in a `<tbody>` of their group, below its heading, which folds them, selects them together, folded or not, and has its own actions.
- With `drag`, a row or a group is moved by its handle, and a line shows where it would land, only where it may be dropped. A drag is for the pointer alone, so `actions` must offer the same moves.
- With a pagination, a `Pagination` is rendered below the table, also when there are no rows.
- With no rows, no empty group to show and an `empty` snippet, the table keeps its columns and shows the snippet in one row.
- A group whose `edit` gives an address has a button after its name that leads there.

### Properties

- `rows`: the rows, in the order they are shown.
- `rowId`, `rowName`: the unique id of a row, and the name its menu and its handle are called by.
- `columns`: the columns, see `AdminColumn`.
- `caption`: the table's caption, for assistive technology alone.
- `regionLabel`: the accessible name of the region around the table.
- `regionTestId`, `tableTestId`, `rowTestId`: the `data-testid`s of the region, the table and each body row.
- `selection`: `{ selected, label, selectAllLabel, onChange, isSelectable? }`. Without it, the table has no checkboxes.
- `sort`: `{ current?, href }`, the order the caller put the rows in and the address of each order.
- `filters`: the fields of the list, which a column's `filter` names one of.
- `actions`: the actions of a row.
- `groups`: `{ items, of, summary?, actions?, showEmpty? }`.
- `drag`: `{ enabled, onDrop }`.
- `columnsKey`: the key the choice of columns is kept under.
- `onShownFilters`: called with the names of the filter fields that the shown columns offer at any width.
- `pagination`: the properties of the `Pagination` below the table.
- `empty`: the content of the one row of a table with nothing to show.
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
  import { SvelteSet } from 'svelte/reactivity';
  import { ActionMenu } from '#lib/admin/components/actionMenu/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
  import { createColumnChoice } from './columnChoice.svelte';
  import ColumnMenu from './ColumnMenu.svelte';
  import ColumnPicker from './ColumnPicker.svelte';
  import Pagination from './Pagination.svelte';
  import { allowsDrop, dropAt, GROUP_PREFIX } from './tableDrop';
  import type { SelectFilterField } from '../filterBar';
  import type { AdminColumn, AdminTableGroup, AdminTableProps } from './AdminTable.type';
  import type { TableEntry } from './tableDrop';

  let {
    rows,
    rowId,
    rowName = rowId,
    columns,
    caption,
    regionLabel,
    regionTestId,
    tableTestId,
    rowTestId,
    selection,
    sort,
    filters,
    actions,
    groups,
    drag,
    columnsKey,
    onShownFilters,
    pagination,
    empty,
    ...restProps
  }: AdminTableProps<TRow> = $props();

  const { t } = getAppContext();

  ////////////////////////////////////////////////////////////////////
  // Columns
  ////////////////////////////////////////////////////////////////////

  /** The narrowest table, in rem, that a column shows in, and the classes that hide it from a narrower one. */
  const WIDTHS = {
    sm: { rem: 38, class: '@max-[38rem]/table:hidden' },
    md: { rem: 52, class: '@max-[52rem]/table:hidden' },
    lg: { rem: 66, class: '@max-[66rem]/table:hidden' },
    xl: { rem: 80, class: '@max-[80rem]/table:hidden' }
  } as const;

  const choice = createColumnChoice(() => columnsKey);
  let regionWidth = $state(0);
  let tableWidth = $state(0);

  const shownColumns = $derived(
    columns.filter((column) => column.rowHeader || (choice.current[column.id] ?? !column.optional))
  );
  /** The fields of `filters` that a shown column offers at any width. */
  const shownFilters = $derived(
    shownColumns.flatMap(({ filter, hideBelow }) => (filter && !hideBelow ? [filter] : []))
  );
  $effect(() => onShownFilters?.(shownFilters));
  /** The shown columns that the table has room for. */
  const visibleColumns = $derived(shownColumns.filter(fits));
  const pickable = $derived(columnsKey ? columns.filter(({ rowHeader }) => !rowHeader) : []);
  const changedColumns = $derived(pickable.filter(({ id }) => choice.current[id] !== undefined).length);
  const hasLastCell = $derived(!!actions || !!groups?.actions || pickable.length > 0);
  /** Whether the table fits its region. Unknown until measured, and the region then scrolls. */
  const isFitting = $derived(regionWidth > 0 && tableWidth <= regionWidth);

  function hasRoom(hideBelow: AdminColumn<TRow>['hideBelow']): boolean {
    return !hideBelow || regionWidth / 16 >= WIDTHS[hideBelow].rem;
  }

  function fits({ id, hideBelow }: AdminColumn<TRow>): boolean {
    return hasRoom(hideBelow) || !!choice.current[id] || !regionWidth;
  }

  function pickColumn(id: string, on: boolean): void {
    const { [id]: _, ...others } = choice.current;
    const column = columns.find((candidate) => candidate.id === id)!;
    const isOwnChoice = on === (!column.optional && hasRoom(column.hideBelow));
    choice.current = isOwnChoice ? others : { ...others, [id]: on };
  }

  /** The classes of a column's header and cells. */
  function classOf({ id, hideBelow, numeric }: AdminColumn<TRow>, ...more: Array<string | undefined>): string {
    return cn(
      CELL_CLASS,
      numeric && 'text-end tabular-nums',
      hideBelow && !choice.current[id] && WIDTHS[hideBelow].class,
      ...more
    );
  }

  function filterFieldOf({ filter }: AdminColumn<TRow>): SelectFilterField | undefined {
    if (!filter) return undefined;
    return filters?.fields.find(
      (field): field is SelectFilterField => field.type === 'select' && field.name === filter
    );
  }

  const CELL_CLASS = 'h-44 px-10 py-6 text-start align-middle font-normal';
  const BOX_CLASS = 'h-44 w-44 ps-10 text-start align-middle';
  const LAST_CLASS = 'h-44 w-48 text-end align-middle';
  const HEAD_CLASS = 'bg-base-100 border-secondary border-b whitespace-nowrap font-bold';
  const LINE_CLASS = 'border-base-300 border-b';
  const BAND_CLASS = 'bg-base-200 h-48 align-middle font-bold';

  ////////////////////////////////////////////////////////////////////
  // Rows in view
  ////////////////////////////////////////////////////////////////////

  const folded = new SvelteSet<string>();
  type Entry = TableEntry & { row?: TRow; heading?: AdminTableGroup; rows?: Array<TRow> };

  const entries = $derived.by((): Array<Entry> => {
    if (!groups) return rows.map((row) => ({ key: rowId(row), row }));
    return groups.items.flatMap((heading) => {
      const own = rows.filter((row) => groups.of(row) === heading.id);
      if (!own.length && !groups.showEmpty) return [];
      return [
        { key: GROUP_PREFIX + heading.id, group: heading.id, size: own.length, heading, rows: own },
        ...(folded.has(heading.id) ? [] : own.map((row) => ({ key: rowId(row), row })))
      ];
    });
  });

  ////////////////////////////////////////////////////////////////////
  // Selection
  ////////////////////////////////////////////////////////////////////

  /** The ids of the selectable rows in view, in the order they are shown. */
  const selectableIds = $derived(entries.flatMap(({ row }) => (row && isSelectable(row) ? [rowId(row)] : [])));
  let lastClicked: string | undefined;

  function isSelectable(row: TRow): boolean {
    return !selection?.isSelectable || selection.isSelectable(row);
  }

  function isAll(ids: ReadonlyArray<string>): boolean {
    return ids.length > 0 && ids.every((id) => selection!.selected.has(id));
  }

  function isSome(ids: ReadonlyArray<string>): boolean {
    return !isAll(ids) && ids.some((id) => selection!.selected.has(id));
  }

  function select(ids: ReadonlyArray<string>, on: boolean): void {
    const next = new Set(selection!.selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    selection!.onChange(next);
  }

  function handleRowClick(event: MouseEvent & { currentTarget: HTMLInputElement }, id: string): void {
    const from = event.shiftKey && lastClicked !== undefined ? selectableIds.indexOf(lastClicked) : -1;
    const to = selectableIds.indexOf(id);
    select(
      from < 0 ? [id] : selectableIds.slice(Math.min(from, to), Math.max(from, to) + 1),
      event.currentTarget.checked
    );
    lastClicked = id;
  }

  ////////////////////////////////////////////////////////////////////
  // Groups and dragging
  ////////////////////////////////////////////////////////////////////

  /** The bodies of the table: one of each group shown, or a single one without a heading. Each entry has its `index` among all the entries. */
  const sections = $derived.by(() => {
    const sections: Array<{ heading?: AdminTableGroup; entries: Array<Entry & { index: number }> }> = [];
    entries.forEach((entry, index) => {
      if (entry.heading || !sections.length) sections.push({ heading: entry.heading, entries: [] });
      sections.at(-1)!.entries.push({ ...entry, index });
    });
    return sections;
  });

  const pointer = createPointerDrag({
    ids: () => entries.map(({ key }) => key),
    idOf: (handle) => handle.dataset.dragId,
    items: (zone) => [...zone.querySelectorAll<HTMLElement>('tr[data-entry]')],
    sourceSelector: '[data-drag-source]',
    ghostStripped: ['data-drag-id', 'data-drag-source'],
    allows: (key, gap) => allowsDrop(entries, key, gap),
    canStart: () => !!drag?.enabled,
    onDrop: (key, gap) => drag?.onDrop(dropAt(entries, key, gap))
  });

  function toggleGroup(id: string): void {
    if (!folded.delete(id)) folded.add(id);
  }

  /** The cue's classes for an entry's row, in which each cell draws its part of the line. */
  function dragClassOf(key: string, index: number): string {
    return cn(
      pointer.gap === index && '[&>*]:shadow-[inset_0_3px_0_var(--color-primary)]',
      pointer.gap === entries.length &&
        index === entries.length - 1 &&
        '[&>*]:shadow-[inset_0_-3px_0_var(--color-primary)]',
      pointer.draggingId === key && 'opacity-40'
    );
  }
</script>

{#snippet handle(key: string, name: string)}
  {#if drag}
    <span
      class={cn(
        'text-secondary h-touch -ms-6 flex w-24 shrink-0 touch-none items-center justify-center select-none',
        drag.enabled ? 'cursor-grab' : 'cursor-not-allowed opacity-40'
      )}
      aria-hidden="true"
      title={drag.enabled ? t('adminApp.components.table.drag', { name }) : t('adminApp.components.table.dragOff')}
      data-drag-id={key}
      data-testid="drag-handle"
      {@attach pointer.handle}><Icon name="dragHandle" size="sm" /></span>
  {/if}
{/snippet}

<!-- svelte-warning: accepted — a region that scrolls sideways must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...concatClass(
    restProps,
    cn(
      'page-wide @container/table focus-visible:outline-primary focus-visible:outline-2',
      isFitting ? 'overflow-x-clip' : 'overflow-x-auto'
    )
  )}
  bind:clientWidth={regionWidth}
  role="region"
  tabindex={isFitting ? -1 : 0}
  aria-label={regionLabel}
  data-testid={regionTestId}>
  <table
    class="w-full border-separate border-spacing-0"
    bind:offsetWidth={tableWidth}
    data-testid={tableTestId}
    {@attach pointer.zone}>
    <caption class="sr-only">{caption}</caption>
    <thead class="text-base-content sticky top-0 z-10 text-sm" data-keep-focus-on-nav>
      <tr>
        {#if selection}
          <th scope="col" class={cn(BOX_CLASS, HEAD_CLASS)}>
            <input
              type="checkbox"
              class="checkbox checkbox-primary checkbox-sm align-middle"
              aria-label={selection.selectAllLabel}
              checked={isAll(selectableIds)}
              indeterminate={isSome(selectableIds)}
              disabled={selectableIds.length === 0}
              onchange={() => select(selectableIds, !isAll(selectableIds))} />
          </th>
        {/if}
        {#each shownColumns as column (column.id)}
          {@const direction =
            column.sortable && sort?.current?.column === column.id ? sort.current.direction : undefined}
          {@const field = filterFieldOf(column)}
          <th scope="col" class={classOf(column, HEAD_CLASS)} aria-sort={direction} data-testid={column.headerTestId}>
            {#if (sort && column.sortable) || field}
              <ColumnMenu
                header={column.header}
                sort={sort && column.sortable
                  ? {
                      current: direction,
                      as: column.sortAs ?? (column.numeric ? 'number' : 'text'),
                      href: (next) => sort.href(next && { column: column.id, direction: next })
                    }
                  : undefined}
                filter={field && { field, filters: filters! }}
                testId={column.headerTestId && `${column.headerTestId}-open`} />
            {:else}
              {column.header}
            {/if}
          </th>
        {/each}
        {#if hasLastCell}
          <td class={cn(LAST_CLASS, HEAD_CLASS)}>
            {#if pickable.length}
              <ColumnPicker
                columns={pickable.map((column) => ({
                  id: column.id,
                  header: column.header,
                  on: visibleColumns.includes(column)
                }))}
                changes={changedColumns}
                onPick={pickColumn}
                onReset={() => (choice.current = {})}
                testId={tableTestId && `${tableTestId}-columns`} />
            {/if}
          </td>
        {/if}
      </tr>
    </thead>
    {#if entries.length === 0 && empty}
      <tbody>
        <tr data-testid={rowTestId && `${rowTestId}-empty`}>
          <td colspan={shownColumns.length + 2} class="px-10">{@render empty()}</td>
        </tr>
      </tbody>
    {/if}
    {#each sections as section (section.heading?.id)}
      <tbody>
        {#each section.entries as { key, row, heading, rows: own, index } (key)}
          {#if heading}
            {@const ids = own!.filter(isSelectable).map(rowId)}
            <tr
              class={cn(index > 0 && '[&>*]:border-t-base-100 [&>*]:border-t-10', dragClassOf(key, index))}
              data-entry={key}
              data-testid={rowTestId && `${rowTestId}-group`}>
              {#if selection}
                <td class={cn(BOX_CLASS, BAND_CLASS)}>
                  <input
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-sm align-middle"
                    aria-label={t('adminApp.components.table.selectGroup', { name: heading.name })}
                    checked={isAll(ids)}
                    indeterminate={isSome(ids)}
                    disabled={!ids.length}
                    onchange={() => select(ids, !isAll(ids))} />
                </td>
              {/if}
              <th scope="rowgroup" colspan={visibleColumns.length} class={cn(BAND_CLASS, 'px-10 text-start')}>
                <div class="flex flex-wrap items-center gap-x-10" data-drag-source>
                  {@render handle(key, heading.name)}
                  <button
                    type="button"
                    class="min-h-touch flex cursor-pointer items-center gap-4 text-start"
                    aria-expanded={!folded.has(heading.id)}
                    onclick={() => toggleGroup(heading.id)}>
                    <Icon name={folded.has(heading.id) ? 'expand' : 'collapse'} size="sm" />
                    {heading.name}
                  </button>
                  {#if groups?.edit}
                    {@const edit = groups.edit(heading.id)}
                    {#if edit}
                      <Button
                        href={edit.href}
                        variant="icon"
                        icon="create"
                        text={edit.label}
                        data-testid={rowTestId && `${rowTestId}-group-edit`} />
                    {/if}
                  {/if}
                  {@render groups?.summary?.(heading.id, own!.length)}
                </div>
              </th>
              {#if hasLastCell}
                <td class={cn(LAST_CLASS, BAND_CLASS)}>
                  {#if groups?.actions}
                    <ActionMenu
                      label={t('adminApp.components.table.rowActions', { name: heading.name })}
                      items={groups.actions(heading.id)}
                      data-testid={rowTestId && `${rowTestId}-group-actions`} />
                  {/if}
                </td>
              {/if}
            </tr>
          {:else if row}
            {@const isSelected = !!selection?.selected.has(key)}
            <tr
              class={cn(isSelected ? 'bg-primary/10' : 'hover:bg-base-200', dragClassOf(key, index))}
              data-entry={key}
              data-testid={rowTestId}>
              {#if selection}
                <td class={cn(BOX_CLASS, LINE_CLASS)}>
                  {#if isSelectable(row)}
                    <input
                      type="checkbox"
                      class="checkbox checkbox-primary checkbox-sm align-middle"
                      aria-label={selection.label(row)}
                      checked={isSelected}
                      onclick={(event) => handleRowClick(event, key)} />
                  {/if}
                </td>
              {/if}
              {#each shownColumns as column (column.id)}
                {#if column.rowHeader}
                  <th scope="row" class={classOf(column, LINE_CLASS, column.cellClass)} data-testid={column.cellTestId}>
                    {#if drag}
                      <div class="flex items-center gap-10" data-drag-source>
                        {@render handle(key, rowName(row))}
                        {@render column.cell(row, column.id)}
                      </div>
                    {:else}
                      {@render column.cell(row, column.id)}
                    {/if}
                  </th>
                {:else}
                  <td
                    class={classOf(column, LINE_CLASS, 'hyphens-none', column.cellClass)}
                    data-testid={column.cellTestId}>{@render column.cell(row, column.id)}</td>
                {/if}
              {/each}
              {#if hasLastCell}
                <td class={cn(LAST_CLASS, LINE_CLASS)}>
                  {#if actions}
                    {@const items = actions(row)}
                    {#if items.length}
                      <ActionMenu
                        label={t('adminApp.components.table.rowActions', { name: rowName(row) })}
                        {items}
                        data-testid={rowTestId && `${rowTestId}-actions`} />
                    {/if}
                  {/if}
                </td>
              {/if}
            </tr>
          {/if}
        {/each}
      </tbody>
    {/each}
  </table>
</div>

{#if pagination}
  <Pagination {...pagination} />
{/if}
