import type { AnyEntityVariant } from '@openvaa/data';
import type { ChoiceQuestionFilter, ObjectFilter } from '@openvaa/filters';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { FilterRules } from '#lib/utils/filterRules.ts';

export type EnumeratedEntityFilterProps = SvelteHTMLElements['fieldset'] & {
  /**
   * The object filter object.
   */
  filter: ObjectFilter<MaybeWrappedEntityVariant, AnyEntityVariant> | ChoiceQuestionFilter<MaybeWrappedEntityVariant>;
  /**
   * The name of the filter, read to assistive technology as the name of the group of options.
   */
  label: string;
  /**
   * The targets of the filter objects.
   */
  targets: Array<MaybeWrappedEntityVariant>;
  /**
   * Called with how the user sets the filter, in place of setting it here. The callback must set it.
   */
  onSet?: (rules: FilterRules) => void;
};
