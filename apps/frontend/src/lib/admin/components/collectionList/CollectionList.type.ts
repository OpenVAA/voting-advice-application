import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ListFilters } from '../filterBar';
import type { AdminTableProps } from '../table';

export type CollectionListProps<TRow> = Omit<SvelteHTMLElements['div'], 'children'> &
  Pick<
    AdminTableProps<TRow>,
    'rowId' | 'rowName' | 'columns' | 'caption' | 'regionLabel' | 'selection' | 'sort' | 'actions' | 'groups' | 'drag'
  > & {
    /**
     * The start of the `data-testid`s of the list's parts.
     */
    testIdPrefix: string;
    /**
     * The fields and the addresses of the search and the filters. Without it, the list has none.
     */
    filters?: ListFilters;
    /**
     * The rows of the page shown. Undefined when the list was not read, and then only the filter bar is shown.
     */
    rows: ReadonlyArray<TRow> | undefined;
    /**
     * How many rows every page has together.
     */
    total?: number;
    /**
     * The sentence that says the total, above the table.
     */
    totalText?: string;
    /**
     * What to say when the list could not be read. Shown in place of the rows while it is set.
     */
    loadError?: string;
    /**
     * What to say when the collection is empty.
     */
    emptyText: string;
    /**
     * What to say when no row matches the search and the filters.
     */
    noResultsText: string;
    /**
     * The page shown, how many there are and the address of each. Without it, the list has one page.
     */
    pagination?: {
      page: number;
      pageCount: number;
      href: (page: number) => string;
    };
    /**
     * The actions on the selected rows, shown in place of the total and the search while rows are selected.
     */
    bulk?: Snippet;
    /**
     * An action offered when the collection is empty, such as adding the first row.
     */
    emptyAction?: Snippet;
  };
