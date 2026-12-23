import type { SvelteHTMLElements } from 'svelte/elements';
import type { FieldChange } from '../fieldChanges';
import type { TransferDescription } from '../importDescription.type';

export type ImportChangeTableProps = SvelteHTMLElements['table'] & {
  /**
   * The field-level changes of one row, in the order they are listed: for an update only the changed values, for a create every value it sets.
   */
  changes: ReadonlyArray<FieldChange>;
  /**
   * Whether the row is created, which shows each value alone, or updated, which shows each value now and after the import.
   */
  mode: 'create' | 'update';
  /**
   * The row's name, which the table's caption names.
   */
  name: string;
  /**
   * The row's kind, which its fields are labelled for.
   */
  kind: string;
  /**
   * The import.
   */
  description: TransferDescription;
};
