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
 * A choice of one value.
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
  options: ReadonlyArray<PickerOption> | ((chosen: Readonly<Record<string, string>>) => ReadonlyArray<PickerOption>);
  /**
   * The value the list has when the address names none. With it the field has no option for any value, and it narrows the list only at another value.
   */
  defaultValue?: string;
};

export type FilterField = SearchFilterField | SelectFilterField;

export type FilterBarProps = Omit<SvelteHTMLElements['div'], 'children'> & {
  /**
   * The fields, in the order they are shown.
   */
  fields: ReadonlyArray<FilterField>;
  /**
   * Parameters that are not fields and that every address of the bar keeps, such as the chosen tab. The page is not one of them: a changed filter starts at the first page.
   */
  kept?: Readonly<Record<string, string>>;
  /**
   * The address of the list for the parameters of a submitted form.
   */
  href: (params: URLSearchParams) => string;
  /**
   * The start of the `data-testid`s of the form, its controls and its buttons.
   */
  testIdPrefix: string;
};
