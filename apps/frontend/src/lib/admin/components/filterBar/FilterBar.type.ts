import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { PickerOption } from '../picker';

type FilterFieldBase = {
  /**
   * The URL parameter the field sets, unique in the bar.
   */
  name: string;
  /**
   * The value applied now. Empty or undefined for a field that does not narrow the list.
   */
  value?: string;
  /**
   * The `data-testid` of the control. @default `{testIdPrefix}-filter-{name}`, or `{testIdPrefix}-search-input` for a search
   */
  testId?: string;
};

/**
 * A text the list is searched for.
 */
export type SearchFilterField = FilterFieldBase & {
  type: 'search';
  /**
   * The field's label. @default t('adminApp.common.search.label')
   */
  label?: string;
  /**
   * What the search reads, shown in the empty text box.
   */
  placeholder?: string;
};

/**
 * An option of a filter.
 */
export type FilterOption = PickerOption & {
  /**
   * How many rows the option would show, listed beside it in a column's menu.
   */
  count?: number;
};

/**
 * A choice of one value, or of several.
 */
export type SelectFilterField = FilterFieldBase & {
  type: 'select';
  /**
   * The field's label.
   */
  label: string;
  /**
   * The options, in the order they are listed. A function is given the values chosen in the bar by field name, applied or not, so one field's choice can narrow another's options.
   */
  options: ReadonlyArray<FilterOption> | ((chosen: Readonly<Record<string, string>>) => ReadonlyArray<FilterOption>);
  /**
   * The value the list has when the address names none. With it the field has no option for any value, and it narrows the list only at another value.
   */
  defaultValue?: string;
  /**
   * Whether several values can be chosen. The `value` then lists them with commas between. @default false
   */
  multiple?: boolean;
};

export type FilterField = SearchFilterField | SelectFilterField;

/**
 * The fields a list is narrowed by, and the addresses of its other views.
 */
export type ListFilters = {
  /**
   * The fields, in the order they are shown.
   */
  fields: ReadonlyArray<FilterField>;
  /**
   * Parameters that are not fields and that every address keeps, such as the chosen tab. The page is not one of them: a changed filter starts at the first page.
   */
  kept?: Readonly<Record<string, string>>;
  /**
   * The address of the list for a set of parameters.
   */
  href: (params: URLSearchParams) => string;
};

export type FilterBarProps = Omit<SvelteHTMLElements['div'], 'children'> &
  ListFilters & {
    /**
     * The sentence that says how many rows there are, before the search. A change of it is announced politely.
     */
    count?: string;
    /**
     * The names of the fields that a column header in view offers. With every choice among them, the bar has no Filters button.
     */
    inColumns?: ReadonlyArray<string>;
    /**
     * Shown in place of the count, the button and the search, such as the actions on the selected rows.
     */
    replacement?: Snippet;
    /**
     * The start of the `data-testid`s of the form, its controls and its buttons.
     */
    testIdPrefix: string;
  };
