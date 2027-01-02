<!--@component
One table for every list: search, sorting and filters from the column headers, selection with bulk actions, a "…" menu per row, and optionally rows grouped under heading rows that can be dragged.
-->
<script lang="ts" generics="T">
  import { SvelteSet } from 'svelte/reactivity';
  import { Icon } from '#lib/components/icon/index.ts';
  import { createPointerDrag } from '#lib/utils/pointerSortable.svelte.ts';
  import Adaptive from './Adaptive.svelte';
  import { bed } from './bed.svelte';
  import ColumnPicker from './ColumnPicker.svelte';
  import HeaderMenu from './HeaderMenu.svelte';
  import More from './More.svelte';
  import Pager from './Pager.svelte';
  import Waiting from './Waiting.svelte';
  import type { Snippet } from 'svelte';
  import type { Bulk, Column, Group, Item } from './types';

  let {
    label, noun, rows, rowId, rowName, columns: all, actions, bulk = [], plain = false, selects = !plain, slow = false, groups, groupOf, groupHead, groupActions, onDrop, allows, parentOf, empty, groupEdit, pageSize = 25
  }: {
    label: string;
    noun: [one: string, many: string];
    rows: Array<T>;
    rowId: (row: T) => string;
    rowName: (row: T) => string;
    columns: Array<Column<T>>;
    actions?: (row: T) => Array<Item>;
    bulk?: Array<Bulk>;
    /** Without selection and actions, for a list that is only read. */
    plain?: boolean;
    /** Whether rows can be selected. @default not `plain` */
    selects?: boolean;
    /** Whether another page takes time to come, as from a server. */
    slow?: boolean;
    groups?: Array<Group>;
    groupOf?: (row: T) => string;
    groupHead?: Snippet<[Group, number]>;
    groupActions?: (group: Group) => Array<Item>;
    onDrop?: (id: string, gap: number, entries: Array<string>) => void;
    /** Whether the row or heading may be dropped before the entry at `gap`. @default anywhere */
    allows?: (id: string, gap: number, entries: Array<string>) => boolean;
    /** The row that a row lies inside. Such a row is indented under it, and sorting orders only the outer ones. Only with `groups`. */
    parentOf?: (row: T) => string | undefined;
    /** Said in the only row of a table that holds nothing. */
    empty?: Snippet;
    /** Opens the editing of a group, from its heading row. */
    groupEdit?: (group: Group) => void;
    pageSize?: number;
  } = $props();

  /** The widest table, in rem, that a column is hidden from. */
  const HIDDEN_BELOW = { sm: 38, md: 52, lg: 66, xl: 80 };
  /** The least a table needs besides its other columns, and each of those, in rem. */
  const ROOM = { main: 15, column: 8 };
  let width = $state(2000);
  const storeKey = `openvaa-admin-columns-${label}`;
  /** What the user has chosen of the columns, kept for the browser session. */
  let choice = $state<Record<string, boolean>>(storedChoice());
  const columns = $derived.by(() => {
    const wide = width / 16;
    const wanted = all.filter((c) => !c.main && (choice[c.id] ?? (!c.hideBelow || wide > HIDDEN_BELOW[c.hideBelow])));
    const fixed = wanted.filter((c) => !c.hideBelow && !c.bare);
    const others = wanted.filter((c) => c.hideBelow).toSorted((a, b) => Number(!!choice[b.id]) - Number(!!choice[a.id]));
    const kept = new Set([...fixed, ...others.slice(0, Math.max(0, Math.floor((wide - ROOM.main) / ROOM.column) - fixed.length))]);
    return all.filter((c) => c.main || c.bare || kept.has(c));
  });

  function storedChoice(): Record<string, boolean> {
    try {
      return JSON.parse(sessionStorage.getItem(storeKey) ?? '{}');
    } catch {
      return {};
    }
  }
  function choose(next: Record<string, boolean>) {
    choice = next;
    if (sort && next[sort.id] === false) sort = undefined;
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      // Without storage the choice lasts until the page is closed.
    }
  }

  function valuesOf(column: Column<T>, row: T): Array<string> {
    const value = column.value(row);
    return Array.isArray(value) ? (value.length ? value : ['']) : [String(value)];
  }
  function wordsOf(column: Column<T>, value: string): string {
    return column.words?.(value) ?? (value || '— (not limited)');
  }
  function textOf(column: Column<T>, row: T): string {
    return valuesOf(column, row).map((v) => (v ? wordsOf(column, v) : '')).join(', ');
  }

  let search = $state('');
  let sort = $state<{ id: string; direction: 'ascending' | 'descending' }>();
  let filters = $state<Record<string, Array<string>>>({});
  let page = $state(1);
  /** The page asked for, which is on screen once it has come. */
  let asked = $state(1);
  let coming: ReturnType<typeof setTimeout> | undefined;
  /** The place on the screen stays: only the rows change. */
  function turn(to: number) {
    asked = to;
    clearTimeout(coming);
    if (slow) coming = setTimeout(() => (page = asked), Number(bed.knobs.speed));
    else page = to;
  }
  const selected = new SvelteSet<string>();
  const folded = new SvelteSet<string>();
  let last: string | undefined;

  const columnById = $derived(new Map(all.map((c) => [c.id, c])));
  function passes(row: T, except?: string): boolean {
    const text = search.trim().toLowerCase();
    if (text && !all.some((c) => textOf(c, row).toLowerCase().includes(text))) return false;
    return Object.entries(filters).every(([id, picked]) => {
      const column = columnById.get(id);
      if (!column || id === except || !picked.length) return true;
      const values = valuesOf(column, row);
      return column.filter === 'text' ? values.some((v) => v.toLowerCase().includes(picked[0].toLowerCase())) : values.some((v) => picked.includes(v));
    });
  }
  const shown = $derived(sorted(rows.filter((row) => passes(row))));
  function sorted(list: Array<T>): Array<T> {
    const column = sort && columnById.get(sort.id);
    if (!column) return list;
    const by = sort!.direction === 'ascending' ? 1 : -1;
    return list.toSorted((a, b) => {
      const [x, y] = [column.value(a), column.value(b)];
      return by * (typeof x === 'number' && typeof y === 'number' ? x - y : textOf(column, a).localeCompare(textOf(column, b)));
    });
  }
  const chips = $derived(
    Object.entries(filters).flatMap(([id, picked]) => {
      const column = columnById.get(id);
      return column ? picked.map((value) => ({ id, value, text: `${column.header}: ${wordsOf(column, value)}` })) : [];
    })
  );
  const narrowed = $derived(chips.length > 0 || search.trim() !== '');
  const pages = $derived(groups ? 1 : Math.max(1, Math.ceil(shown.length / pageSize)));
  const at = $derived(Math.min(page, pages));

  type Entry = { key: string; group?: Group; count?: number; row?: T; /** It lies inside another. */ inner?: boolean; /** How many lie inside it. */ holds?: number };
  const entries = $derived(listed(true));
  /** The rows with their headings; without `folds` also those under a folded one. */
  function listed(folds: boolean): Array<Entry> {
    if (!groups || !groupOf) return shown.slice((at - 1) * pageSize, at * pageSize).map((row) => ({ key: rowId(row), row }));
    return groups.flatMap((group) => {
      const own = shown.filter((row) => groupOf(row) === group.id);
      if (narrowed && !own.length) return [];
      return [{ key: `cat:${group.id}`, group, count: own.length }, ...(folds && folded.has(group.id) ? [] : parentOf ? nested(group, folds) : own.map((row) => ({ key: rowId(row), row })))];
    });
  }
  /** The outer rows of a group in the chosen order, each with those inside it in their own. An outer one also stands for a match inside it. */
  function nested(group: Group, folds: boolean): Array<Entry> {
    const own = rows.filter((row) => groupOf?.(row) === group.id);
    const inside = Map.groupBy(own.filter((row) => parentOf!(row) && passes(row)), (row) => parentOf!(row));
    return sorted(own.filter((row) => !parentOf!(row) && (passes(row) || inside.has(rowId(row))))).flatMap((row) => {
      const key = rowId(row);
      const inner = inside.get(key) ?? [];
      return [{ key, row, holds: inner.length }, ...(folds && folded.has(key) ? [] : inner.map((r) => ({ key: rowId(r), row: r, inner: true })))];
    });
  }
  const onPage = $derived(entries.flatMap((e) => (e.row ? [e.key] : [])));
  const chosen = $derived(shown.map(rowId).filter((id) => selected.has(id)));
  const allChosen = $derived(onPage.length > 0 && onPage.every((id) => selected.has(id)));

  function set(ids: Array<string>, on: boolean) {
    for (const id of ids) if (on) selected.add(id); else selected.delete(id);
  }
  /** Shift extends the selection from the last box ticked. */
  function pick(id: string, event: MouseEvent & { currentTarget: HTMLInputElement }) {
    const on = event.currentTarget.checked;
    const from = last ? onPage.indexOf(last) : -1;
    const to = onPage.indexOf(id);
    if (event.shiftKey && from >= 0) set(onPage.slice(Math.min(from, to), Math.max(from, to) + 1), on);
    else set([id], on);
    last = id;
  }
  function filter(id: string, picked: Array<string>) {
    filters = { ...filters, [id]: picked };
    page = 1;
  }
  function optionsOf(column: Column<T>) {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const counted = passes(row, column.id) ? 1 : 0;
      for (const value of valuesOf(column, row)) counts.set(value, (counts.get(value) ?? 0) + counted);
    }
    return [...counts].map(([value, count]) => ({ value, count, label: wordsOf(column, value) })).toSorted((a, b) => a.label.localeCompare(b.label));
  }
  function run(action: Bulk) {
    action.run(chosen);
    selected.clear();
  }

  const canDrag = $derived(!!onDrop && !sort && !narrowed);
  const keys = $derived(entries.map((e) => e.key));
  const drag = createPointerDrag({
    ids: () => keys,
    idOf: (handle) => handle.dataset.dragId,
    items: (zone) => [...zone.querySelectorAll<HTMLElement>('tr[data-entry]')],
    sourceSelector: '.drag-source',
    ghostStripped: ['data-drag-id', 'data-entry'],
    allows: (id, gap) => !allows || allows(id, ...unfolded(gap)),
    onDrop: (id, gap) => onDrop?.(id, ...unfolded(gap))
  });
  /** A gap among all entries. Rows under a folded one are not on screen, and stay with it. */
  function unfolded(gap: number): [gap: number, entries: Array<string>] {
    const all = listed(false).map((e) => e.key);
    return [gap === keys.length ? all.length : all.indexOf(keys[gap]), all];
  }
  function fold(id: string) {
    if (!folded.delete(id)) folded.add(id);
  }
  const totalColumns = $derived(columns.length + (plain ? 0 : 2));
</script>

{#snippet bulkButtons()}
  <strong class="chosen" role="status">{chosen.length} selected</strong>
  {#each bulk as action (action.label)}
    <Adaptive icon={action.icon} text={action.label} tone={action.danger ? 'warning' : 'primary'} onclick={() => run(action)} />
  {/each}
  {#if chosen.length < shown.length}<button class="text-button" onclick={() => set(shown.map(rowId), true)}>Select all {shown.length}</button>{/if}
  <button class="text-button" onclick={() => selected.clear()}>Clear</button>
{/snippet}

{#snippet handle(id: string, name: string)}
  {#if onDrop}
    <span class="grip" class:off={!canDrag} data-drag-id={id} title={canDrag ? `Drag ${name} to move it` : 'Clear the sorting and the filters to change the order'} {@attach canDrag && drag.handle}><Icon name="dragHandle" size="sm" /></span>
  {/if}
{/snippet}

<div class="adapts data-table lines" class:paged={pages > 1} bind:clientWidth={width}>
  <div class="toolbar" class:picked={chosen.length > 0}>
    {#if chosen.length}
      {@render bulkButtons()}
    {:else}
      <span class="total end" role="status">{narrowed ? `${shown.length} of ${rows.length}` : rows.length} {rows.length === 1 ? noun[0] : noun[1]}</span>
      <label class="search vaa-control-edge"><Icon name="search" size="sm" /><input type="search" placeholder="Search {noun[1]}" aria-label="Search {noun[1]}" bind:value={search} oninput={() => { clearTimeout(coming); page = asked = 1; }} /></label>
    {/if}
  </div>
  {#if chips.length}
    <div class="chips">
      {#each chips as chip (chip.id + chip.value)}
        <button onclick={() => filter(chip.id, filters[chip.id].filter((v) => v !== chip.value))} aria-label="Remove the filter {chip.text}">{chip.text}<Icon name="close" size="sm" /></button>
      {/each}
      <button class="text-button" onclick={() => (filters = {})}>Clear filters</button>
    </div>
  {/if}

  <Waiting waiting={asked !== page && asked <= pages}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="region" role="region" aria-label={label} tabindex="0">
    <table>
      <caption class="sr-only">{label}</caption>
      <thead>
        <tr>
          {#if selects}<th scope="col" class="box"><input type="checkbox" class="checkbox checkbox-primary checkbox-sm" aria-label="Select all on this page" disabled={!rows.length} checked={allChosen} indeterminate={!allChosen && onPage.some((id) => selected.has(id))} onchange={() => set(onPage, !allChosen)} /></th>{/if}
          {#each columns as column (column.id)}
            {@const direction = sort?.id === column.id ? sort.direction : undefined}
            {@const on = (filters[column.id]?.length ?? 0) > 0}
            {@const numeric = rows.length > 0 && typeof column.value(rows[0]) === 'number'}
            {@const menu = { header: column.header, numeric, sorted: direction, kind: column.filter, options: column.filter === 'choice' ? optionsOf(column) : [], picked: filters[column.id] ?? [], onSort: (d?: 'ascending' | 'descending') => (sort = d && { id: column.id, direction: d }), onFilter: (v: Array<string>) => filter(column.id, v) }}
            <th scope="col" class:bare={column.bare} class:end={column.end} aria-sort={direction}>
              {#if column.bare}<span class="sr-only">{column.header}</span>{:else}
                <HeaderMenu {...menu} triggerClass="head-button {direction || on ? 'on' : ''}">
                  {column.header}{#if direction}<Icon name={direction === 'ascending' ? 'moveUp' : 'moveDown'} size="sm" />{/if}{#if on}<Icon name="filter" size="sm" />{/if}<span class="caret" aria-hidden="true"></span>
                </HeaderMenu>
              {/if}
            </th>
          {/each}
          {#if !plain}<td class="last"><ColumnPicker
            columns={all.filter((c) => !c.main && !c.bare).map((c) => ({ id: c.id, header: c.header, on: choice[c.id] ?? columns.includes(c), cramped: !!choice[c.id] && !columns.includes(c) }))}
            changed={Object.keys(choice).length > 0}
            onPick={(id, on) => choose({ ...choice, [id]: on })}
            onReset={() => choose({})} /></td>{/if}
        </tr>
      </thead>
      <tbody {@attach drag.zone}>
        {#each entries as entry, index (entry.key)}
          {@const cue = `${drag.gap === index ? 'cue-top' : ''} ${drag.gap === entries.length && index === entries.length - 1 ? 'cue-bottom' : ''} ${drag.draggingId === entry.key ? 'dragged' : ''}`}
          {#if entry.group}
            {@const group = entry.group}
            {@const own = rows.filter((r) => groupOf?.(r) === group.id).map(rowId)}
            <tr class="band {cue}" data-entry>
              <td class="box"><input type="checkbox" class="checkbox checkbox-primary checkbox-sm" aria-label="Select all in {group.name}" checked={own.length > 0 && own.every((id) => selected.has(id))} indeterminate={own.some((id) => selected.has(id)) && !own.every((id) => selected.has(id))} disabled={!own.length} onchange={(e) => set(own, e.currentTarget.checked)} /></td>
              <th scope="rowgroup" colspan={totalColumns - 2}>
                <span class="drag-source">
                  {@render handle(entry.key, group.name)}
                  <button class="fold" aria-expanded={!folded.has(group.id)} onclick={() => fold(group.id)}>
                    <Icon name={folded.has(group.id) ? 'expand' : 'collapse'} size="sm" />{group.name}
                  </button>
                  {#if groupEdit}<button class="more" aria-label="Edit {group.name}" title="Edit {group.name}" onclick={() => groupEdit(group)}><Icon name="create" size="sm" /></button>{/if}
                  {@render groupHead?.(group, entry.count ?? 0)}
                </span>
              </th>
              <td class="last"><More label="Actions of {group.name}" items={groupActions?.(group) ?? []} /></td>
            </tr>
          {:else if entry.row}
            {@const row = entry.row}
            <tr class={cue} class:selected={selected.has(entry.key)} data-entry>
              {#if selects}<td class="box"><input type="checkbox" class="checkbox checkbox-primary checkbox-sm" aria-label="Select {rowName(row)}" checked={selected.has(entry.key)} onclick={(e) => pick(entry.key, e)} /></td>{/if}
              {#each columns as column (column.id)}
                {#if column.main}
                  <th scope="row"><span class="drag-source" class:inner={entry.inner}>{@render handle(entry.key, rowName(row))}{#if entry.holds}<button class="fold-row" aria-expanded={!folded.has(entry.key)} aria-label="Those in {rowName(row)}" onclick={() => fold(entry.key)}><Icon name={folded.has(entry.key) ? 'expand' : 'collapse'} size="sm" /></button>{/if}{@render column.cell(row)}{#if entry.holds}<small class="holds">{entry.holds}</small>{/if}</span></th>
                {:else}
                  <td class:bare={column.bare} class:end={column.end}>{@render column.cell(row)}</td>
                {/if}
              {/each}
              {#if actions}<td class="last"><More label="Actions of {rowName(row)}" items={actions(row)} /></td>{/if}
            </tr>
          {/if}
        {/each}
        {#if !rows.length}<tr class="only"><td colspan={totalColumns} class="nothing">{#if empty}{@render empty()}{:else}No {noun[1]} yet.{/if}</td></tr>
        {:else if !entries.length}<tr class="only"><td colspan={totalColumns} class="nothing">No {noun[1]} match. <button class="text-button" onclick={() => { filters = {}; search = ''; }}>Clear the search and the filters</button></td></tr>{/if}
      </tbody>
    </table>
  </div>
  </Waiting>

  {#if pages > 1}<Pager at={Math.min(asked, pages)} {pages} from={(Math.min(asked, pages) - 1) * pageSize + 1} to={Math.min(asked * pageSize, shown.length)} total={shown.length} noun={noun[1]} onGo={turn} />{/if}
</div>
