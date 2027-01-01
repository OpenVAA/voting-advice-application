import type { TextFilter } from '@openvaa/filters';
import type { SvelteHTMLElements } from 'svelte/elements';

export type TextEntityFilterProps = SvelteHTMLElements['div'] & {
  /**
   * The text filter object.
   */
  filter: TextFilter<MaybeWrappedEntityVariant>;
  /**
   * The name of the filter, read to assistive technology as the name of the text field.
   */
  label: string;
  /**
   * The placeholder text. @default t('entityFilters.text.placeholder')
   */
  placeholder?: string;
  /**
   * What the text has led to, such as that nothing matches, read to assistive technology once the typing pauses. Show the same text on the page. `undefined` reads nothing.
   */
  status?: string;
  /**
   * The styling variant for the text field. @default 'default'
   */
  variant?: 'default' | 'discrete';
};
