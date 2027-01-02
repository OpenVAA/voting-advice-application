import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ListSort } from '#lib/admin/utils/listQuery.ts';
import type { ActionItem } from '../actionMenu';
import type { ListFilters } from '../filterBar';
import type { SortValues } from './ColumnMenu.type';
import type { PaginationProps } from './Pagination.type';

/**
 * One column of an `AdminTable`.
 */
export type AdminColumn<TRow> = {
  /**
   * The column's key, unique among the table's columns.
   */
  id: string;
  /**
   * The text of the column's header.
   */
  header: string;
  /**
   * Whether the column's cells are row headers, `<th scope="row">`, rather than data cells. Such a column is always shown. @default false
   */
  rowHeader?: boolean;
  /**
   * The content of the column's cell in a row, called with the row and the column's `id`, so one snippet can serve several columns. The table renders the cell element around it.
   */
  cell: Snippet<[TRow, string]>;
  /**
   * The `data-testid` of the column's header.
   */
  headerTestId?: string;
  /**
   * The `data-testid` of the column's cells.
   */
  cellTestId?: string;
  /**
   * Classes of the column's cells.
   */
  cellClass?: string;
  /**
   * Whether the rows can be sorted by the column, from the menu of its header. @default false
   */
  sortable?: boolean;
  /**
   * What the values are, for the words of the two directions. @default 'number' for a `numeric` column, else 'text'
   */
  sortAs?: SortValues;
  /**
   * The name of the `select` field of the table's `filters` that the menu of the header offers.
   */
  filter?: string;
  /**
   * Whether the cells hold numbers, set at the end of the cell with digits of one width. @default false
   */
  numeric?: boolean;
  /**
   * The width the table must have for the column to show, unless the user has chosen it: 38, 52, 66 or 80 rem. @default any
   */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
  /**
   * Whether the column shows only once the user has chosen it. @default false
   */
  optional?: boolean;
};

/**
 * The order of an `AdminTable`'s rows, which the caller applies.
 */
export type AdminTableSort = {
  /**
   * The column and the direction the rows are in, or undefined for their own order.
   */
  current?: ListSort;
  /**
   * The address of the list sorted by a column, or in its own order.
   */
  href: (sort?: ListSort) => string;
};

/**
 * A group of rows, as its heading shows it.
 */
export type AdminTableGroup = {
  /**
   * The group's id, unique among the groups.
   */
  id: string;
  /**
   * The group's name, shown in its heading.
   */
  name: string;
};

/**
 * The groups that the rows of an `AdminTable` are listed in.
 */
export type AdminTableGroups<TRow> = {
  /**
   * The groups, in the order they are shown.
   */
  items: ReadonlyArray<AdminTableGroup>;
  /**
   * The id of the group a row is in.
   */
  of: (row: TRow) => string;
  /**
   * What the heading shows after the group's name, called with the group's id and the number of its rows.
   */
  summary?: Snippet<[string, number]>;
  /**
   * Where a group is edited, linked by a button after its name. `undefined` for a group that is not edited.
   */
  edit?: (id: string) => { href: string; label: string } | undefined;
  /**
   * The actions of a group's own menu.
   */
  actions?: (id: string) => ReadonlyArray<ActionItem>;
  /**
   * Whether a group with no rows is shown. @default false
   */
  showEmpty?: boolean;
};

/**
 * Where something was dropped: a row at an index among the other rows of a group, or a group at an index among the other groups.
 */
export type AdminTableDrop =
  { type: 'row'; id: string; group?: string; index: number } | { type: 'group'; id: string; index: number };

/**
 * The dragging of an `AdminTable`'s rows and groups.
 */
export type AdminTableDrag = {
  /**
   * Whether anything can be dragged now. The handles stay in view and say why not.
   */
  enabled: boolean;
  /**
   * Called when a row or a group is dropped somewhere else than it was.
   */
  onDrop: (drop: AdminTableDrop) => void;
};

/**
 * The row selection of an `AdminTable`, which the caller holds.
 */
export type AdminTableSelection<TRow> = {
  /**
   * The ids of the selected rows. It may hold ids of rows on other pages.
   */
  selected: ReadonlySet<string>;
  /**
   * The accessible name of a row's checkbox.
   */
  label: (row: TRow) => string;
  /**
   * The accessible name of the header's checkbox, which selects every row in view on the page.
   */
  selectAllLabel: string;
  /**
   * Called with the new set of selected ids when a checkbox is toggled.
   */
  onChange: (selected: Set<string>) => void;
  /**
   * Whether a row may be selected. A row it refuses has no checkbox, and the header's checkbox leaves it out. @default every row may be selected
   */
  isSelectable?: (row: TRow) => boolean;
};

export type AdminTableProps<TRow> = SvelteHTMLElements['div'] & {
  /**
   * The rows, in the order they are shown.
   */
  rows: ReadonlyArray<TRow>;
  /**
   * The unique id of a row, which keys it and names it in the selection.
   */
  rowId: (row: TRow) => string;
  /**
   * The name of a row, for its menu and its handle. @default its id
   */
  rowName?: (row: TRow) => string;
  /**
   * The columns, in the order they are shown.
   */
  columns: ReadonlyArray<AdminColumn<TRow>>;
  /**
   * The table's caption, for assistive technology alone.
   */
  caption: string;
  /**
   * The accessible name of the region around the table.
   */
  regionLabel: string;
  /**
   * The `data-testid` of the region.
   */
  regionTestId?: string;
  /**
   * The `data-testid` of the `<table>`.
   */
  tableTestId?: string;
  /**
   * The `data-testid` of each body row.
   */
  rowTestId?: string;
  /**
   * The row selection. Without it, the table has no checkboxes.
   */
  selection?: AdminTableSelection<TRow>;
  /**
   * The order of the rows and the addresses of the other orders. Without it, no column can be sorted by.
   */
  sort?: AdminTableSort;
  /**
   * The fields the list is narrowed by, some of which the columns' menus offer.
   */
  filters?: ListFilters;
  /**
   * The actions of a row, in the menu at its end. A row with none has no menu.
   */
  actions?: (row: TRow) => ReadonlyArray<ActionItem>;
  /**
   * The groups the rows are listed in. Without it, the rows are one list.
   */
  groups?: AdminTableGroups<TRow>;
  /**
   * The dragging of rows and groups. Without it, there are no handles.
   */
  drag?: AdminTableDrag;
  /**
   * The key the user's choice of columns is kept under. Without it, the columns cannot be chosen.
   */
  columnsKey?: string;
  /**
   * Called with the names of the `filters` fields that the shown columns offer at any width, when the table is first shown and whenever they change.
   */
  onShownFilters?: (names: ReadonlyArray<string>) => void;
  /**
   * The pagination rendered below the table.
   */
  pagination?: PaginationProps;
  /**
   * Rendered in one row below the column headers when there are no rows and no empty group to show.
   */
  empty?: Snippet;
};
