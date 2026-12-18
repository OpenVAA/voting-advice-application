import { filtersApplyTo } from './filter';
import { FILTER_NONE_APPLICABLE, isFilterNoneApplicable } from '../core/filter';
import type { FilterTargets, FilterValue, QuestionFilters } from '../internal';

/**
 * Intersects two filter values, combining restrictions from parent and child.
 *
 * Logic:
 * - If both filters are empty/null (no restrictions), returns empty array
 * - If only one has restrictions, returns those restrictions
 * - If both have restrictions, returns the intersection
 * - If intersection is empty (conflicting restrictions), returns FILTER_NONE_APPLICABLE
 *
 * @param childFilter - The child's filter value
 * @param parentFilter - The parent's filter value
 * @param compareFn - Optional comparison function for complex types (default: ===)
 * @returns The intersected filter value or FILTER_NONE_APPLICABLE
 */
export function intersectFilters<TValue>(
  childFilter: FilterValue<TValue> | null | undefined,
  parentFilter: FilterValue<TValue> | null | undefined,
  compareFn = (a: TValue, b: TValue) => a === b
): Array<TValue> | typeof FILTER_NONE_APPLICABLE {
  const childArray = childFilter == null ? [] : Array.isArray(childFilter) ? childFilter : [childFilter];
  const parentArray = parentFilter == null ? [] : Array.isArray(parentFilter) ? parentFilter : [parentFilter];

  if (childArray.length === 0) return parentArray;
  if (parentArray.length === 0) return childArray;

  const intersection = childArray.filter((childVal) => parentArray.some((parentVal) => compareFn(childVal, parentVal)));

  return intersection.length === 0 ? FILTER_NONE_APPLICABLE : intersection;
}

/**
 * Check whether a question applies to the given targets under its effective filters: in each dimension, the intersection of its category's filter and its own (see `intersectFilters`). This is the rule the `get_questions` RPC applies. Ids are intersected as given, so an id that no object in the `DataRoot` has simply matches nothing. A dimension in which the two filters share no value makes the question apply to nothing.
 * @param category - The filters of the question's category.
 * @param question - The question's own filters.
 * @param targets - The targets to check for.
 * @returns True if the question applies to the targets.
 */
export function effectiveFiltersApplyTo(
  { category, question }: { category: QuestionFilters; question: QuestionFilters },
  targets: FilterTargets
): boolean {
  const electionIds = intersectFilters(question.electionIds, category.electionIds);
  const electionRounds = intersectFilters(question.electionRounds, category.electionRounds);
  const constituencyIds = intersectFilters(question.constituencyIds, category.constituencyIds);
  const entityType = intersectFilters(question.entityType, category.entityType);
  if (
    isFilterNoneApplicable(electionIds) ||
    isFilterNoneApplicable(electionRounds) ||
    isFilterNoneApplicable(constituencyIds) ||
    isFilterNoneApplicable(entityType)
  )
    return false;
  return filtersApplyTo({ electionIds, electionRounds, constituencyIds, entityType }, targets);
}
