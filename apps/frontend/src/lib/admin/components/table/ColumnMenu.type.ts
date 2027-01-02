import type { ListSort } from '#lib/admin/utils/listQuery.ts';
import type { ListFilters, SelectFilterField } from '../filterBar';

/** What the values of a column are, for the words of its two directions. */
export type SortValues = 'text' | 'number' | 'date';

export type ColumnMenuProps = {
  /**
   * The text of the column's header.
   */
  header: string;
  /**
   * The sorting by the column. Without it, the menu has none.
   */
  sort?: {
    /**
     * The direction the list is sorted in by this column, or undefined when it is not.
     */
    current?: ListSort['direction'];
    /**
     * The address of the list sorted by the column in a direction, or in its own order.
     */
    href: (direction?: ListSort['direction']) => string;
    /**
     * What the values are. @default 'text'
     */
    as?: SortValues;
  };
  /**
   * The filter of the column. Without it, the menu has none.
   */
  filter?: {
    /**
     * The field whose values the menu lists.
     */
    field: SelectFilterField;
    /**
     * The fields of the list and the address of each choice of them.
     */
    filters: ListFilters;
  };
  /**
   * The `data-testid` of the button. The menu has it with `-menu`.
   */
  testId?: string;
};
