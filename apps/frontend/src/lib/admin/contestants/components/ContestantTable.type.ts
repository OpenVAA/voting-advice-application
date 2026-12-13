import type { ContestantListNomination, ContestantListRow, ServedEntityType } from '@openvaa/app-shared';
import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { PaginationProps } from '#lib/admin/components/table/index.ts';
import type { TranslationKey } from '#types/index.ts';
import type { ContestantColumn } from '../columns';

export type ContestantTableProps = SvelteHTMLElements['div'] & {
  /**
   * The entity type the rows are, which the link to each contestant's page names.
   */
  type: ServedEntityType;
  /**
   * The rows of one page of the list, in the order they are shown.
   */
  rows: ReadonlyArray<ContestantListRow>;
  /**
   * The columns, as `contestantColumns` makes them for the page.
   */
  columns: ReadonlyArray<ContestantColumn>;
  /**
   * The table's caption.
   */
  caption: string;
  /**
   * The properties of the pager below the table.
   */
  pagination?: PaginationProps;
  /**
   * Rendered in place of the table when there are no rows.
   */
  empty?: Snippet;
};

export type NominationCellProps = {
  /**
   * The row's nominations in the column's election.
   */
  nominations: ReadonlyArray<ContestantListNomination>;
  /**
   * What the nomination's parent is: a candidate's party or a party's alliance.
   */
  parentLabel: TranslationKey;
};
