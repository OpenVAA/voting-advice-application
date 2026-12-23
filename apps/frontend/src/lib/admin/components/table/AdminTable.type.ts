import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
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
   * Whether the column's cells are row headers, `<th scope="row">`, rather than data cells. @default false
   */
  rowHeader?: boolean;
  /**
   * Whether the column stays in view while the table scrolls sideways. @default false
   */
  sticky?: boolean;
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
   * Whether the rows can be sorted by the column. Its header is then a link of the table's `sort`. @default false
   */
  sortable?: boolean;
};

/**
 * The order of an `AdminTable`'s rows, which the caller applies.
 */
export type AdminTableSort = {
  /**
   * The column and the direction the rows are in, or undefined for their own order.
   */
  current?: { column: string; direction: 'ascending' | 'descending' };
  /**
   * The address of the list sorted by a column.
   */
  href: (sort: { column: string; direction: 'ascending' | 'descending' }) => string;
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
   * The accessible name of the header's checkbox, which selects every row on the page.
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
   * The columns, in the order they are shown.
   */
  columns: ReadonlyArray<AdminColumn<TRow>>;
  /**
   * The table's caption.
   */
  caption: string;
  /**
   * The accessible name of the scroll region around the table.
   */
  regionLabel: string;
  /**
   * The `data-testid` of the scroll region.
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
   * The order of the rows and the addresses of the other orders. Without it, no header is a link.
   */
  sort?: AdminTableSort;
  /**
   * The pagination rendered below the table.
   */
  pagination?: PaginationProps;
  /**
   * Rendered in place of the table when there are no rows.
   */
  empty?: Snippet;
};
