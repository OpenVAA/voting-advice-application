import type { Filter, FilterGroup } from '@openvaa/filters';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { FilterRules } from '#lib/utils/filterRules.ts';

export type EntityFiltersProps<TEntity extends MaybeWrappedEntityVariant = MaybeWrappedEntityVariant> =
  SvelteHTMLElements['div'] & {
    /**
     * The filters applied to the contents
     */
    filterGroup: FilterGroup<TEntity>;
    /**
     *  The target entitiess of the filter objects. Note that these will only be used to get value options, not for actual filtering.
     */
    targets: Array<TEntity>;
    /**
     * Called with the filter the user sets and how, in place of setting it here. The callback must set it.
     */
    onSet?: (filter: Filter<TEntity, unknown>, rules: FilterRules) => void;
  };
