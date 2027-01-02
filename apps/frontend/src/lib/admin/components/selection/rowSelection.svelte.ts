import { SvelteSet } from 'svelte/reactivity';
import type { AdminTableSelection } from '../table';

/**
 * What a row selection is made of. Each function is read reactively.
 */
export type RowSelectionOptions<TRow> = {
  /** The rows on the page. */
  rows: () => ReadonlyArray<TRow>;
  /** The unique id of a row. */
  rowId: (row: TRow) => string;
  /** The list's query as text. The selection is dropped when it changes. */
  queryKey: () => string;
  /** The accessible name of a row's checkbox. */
  label: (row: TRow) => string;
  /** The accessible name of the checkbox that selects every row in view on the page. */
  selectAllLabel: () => string;
  /** Whether a row may be selected. @default every row may be selected */
  isSelectable?: (row: TRow) => boolean;
};

/**
 * The selected rows of a list.
 */
export type RowSelection<TRow> = {
  /** The selected ids. */
  readonly ids: ReadonlySet<string>;
  /** The selected rows on the page, in the order they are shown. */
  readonly rows: Array<TRow>;
  /** The selection as an `AdminTable` takes it. */
  readonly table: AdminTableSelection<TRow>;
  /** Select every row on the page that may be selected. */
  selectPage: () => void;
  /** Drop the selection. */
  clear: () => void;
};

/**
 * Hold the selected rows of a list. A row is never selected out of sight: the selection is dropped when the list's query changes, its page included, and a row that has left the page or may not be selected is left out of `rows`.
 *
 * Call it while a component initialises.
 * @param options - The rows, their ids and the texts of the checkboxes.
 * @returns The selection.
 */
export function createRowSelection<TRow>({
  rows,
  rowId,
  queryKey,
  label,
  selectAllLabel,
  isSelectable
}: RowSelectionOptions<TRow>): RowSelection<TRow> {
  const key = $derived(queryKey());
  const ids = $derived.by(() => {
    void key;
    return new SvelteSet<string>();
  });
  const selectedRows = $derived(rows().filter((row) => ids.has(rowId(row)) && (isSelectable?.(row) ?? true)));

  return {
    get ids() {
      return ids;
    },
    get rows() {
      return selectedRows;
    },
    get table() {
      return {
        selected: ids,
        label,
        selectAllLabel: selectAllLabel(),
        isSelectable,
        onChange(next: Set<string>) {
          ids.clear();
          for (const id of next) ids.add(id);
        }
      };
    },
    selectPage() {
      for (const row of rows()) if (isSelectable?.(row) ?? true) ids.add(rowId(row));
    },
    clear: () => ids.clear()
  };
}
