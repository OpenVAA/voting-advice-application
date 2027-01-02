import type { SvelteHTMLElements } from 'svelte/elements';

/**
 * A locale a `LocalizedField` has an input for.
 */
export type LocalizedFieldLocale = {
  /**
   * The locale's code, which names its input and sets its `lang`.
   */
  code: string;
  /**
   * The language's name, shown in the input's label.
   */
  name: string;
};

export type LocalizedFieldProps = Omit<SvelteHTMLElements['fieldset'], 'id' | 'children'> & {
  /**
   * The field's name, shown in the legend and in every input's label.
   */
  label: string;
  /**
   * The form name the inputs are named after: each is `{name}.{locale code}`.
   */
  name: string;
  /**
   * The locales, one input each, in the order shown: the default locale first.
   */
  locales: ReadonlyArray<LocalizedFieldLocale>;
  /**
   * The initial text of each locale's input, by locale code.
   */
  values?: Partial<Record<string, string>>;
  /**
   * Called on every input with all of `values`, the changed locale's text replaced. The caller passes the new texts back as `values`.
   */
  onChange?: (values: Record<string, string>) => void;
  /**
   * Whether each input is a `textarea`. @default false
   */
  multiline?: boolean;
  /**
   * Whether the first locale's input must be filled. The other locales' inputs never are. @default false
   */
  required?: boolean;
  /**
   * Whether every translation is expected, which shows them all at first. Otherwise a button shows them. @default `required`
   */
  translationsExpected?: boolean;
  /**
   * The maximum length of each input's text.
   */
  maxlength?: number;
  /**
   * The prefix of each input's `data-testid`, `{testIdPrefix}-{locale code}`. Without it, the inputs carry none.
   */
  testIdPrefix?: string;
  /**
   * A sentence that helps to fill the field, shown below the inputs and tied to the fieldset by `aria-describedby`.
   */
  hint?: string;
  /**
   * The field's error, shown below the inputs and tied to the fieldset by `aria-describedby`.
   */
  error?: string;
  /**
   * The base of the ids: each input's is `{id}-{locale code}`, the hint's `{id}-hint` and the error's `{id}-error`. @default $props.id()
   */
  id?: string;
};
