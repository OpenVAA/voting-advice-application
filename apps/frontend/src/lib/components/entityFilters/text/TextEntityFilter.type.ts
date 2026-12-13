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
   * The placeholder text. @default t('components.entityFilters.text.placeholder')
   */
  placeholder?: string;
  /**
   * The styling variant for the text field. @default 'default'
   */
  variant?: 'default' | 'discrete';
};
